// Tercer módulo de negocio migrado. Sync de Deals de Zoho -- comparte la
// infraestructura OAuth con Inventario (utils/zohoAuth.js). Adaptado de
// zoho-payment-tracker/frontend/src/pages/Dashboard.jsx (estado de sync) y
// components/PaymentPlanTable.jsx (tabla con filtros y paginación) -- en el
// legado esa página se llamaba "Dashboard" mientras que "Oportunidades" era
// solo el título mostrado; acá el nombre del archivo ya es el correcto. Sin
// KPIs ni columna "Última Sync" (quitados 2026-09-16, a pedido del
// usuario) -- solo queda la línea de estado de sync para esa
// información. Tampoco "Pago Separación" (quitada 2026-09-24) -- ese dato ya
// se ve en el detalle de la oportunidad, no hacía falta duplicarlo acá.
// Rediseño 2026-12-03 (mockup "Oportunidades"): una tarjeta con título, herramientas compactas, tabla y pie.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, RefreshCw, Search } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { SortHeader } from '../../components/ui/SortHeader.jsx';
import { useSortableTable, ariaSort } from '../../hooks/useSortableTable.js';
import { frentesDisponibles, torresDisponibles, podarSeleccion } from '../../utils/cascadaFiltros.js';
import { listOportunidades, listStages, iniciarSyncOportunidades, getSyncStatusOportunidades, iniciarBackfillSubforms, getBackfillSubformsStatus } from '../../api/oportunidades.js';
import { SyncProgreso } from '../../components/SyncProgreso.jsx';
import { SyncModoButton } from '../../components/SyncModoButton.jsx';
import { usePersistentState } from '../../hooks/usePersistentState.js';
import { useSyncControl, normalizarEstadoLog, normalizarEstadoRunning } from '../../hooks/useSyncControl.js';
import { formatDateTime } from '../../utils/format.js';
import { etiquetaEtapa } from '../../utils/etapas.js';
import { ErrorCarga, FilaEstado, VacioSinDatos, VacioSinResultados, useConfirmar } from '../../components/estados/index.js';
import { FiltroMultiple, EtapaCrm, FilasCarga, iniciales } from '../negocios/PiezasComercial.jsx';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import c from '../negocios/PiezasComercial.module.css';

const MODOS_SYNC = [
  { value: 'cambios', label: 'Sincronizar cambios', descripcion: 'Trae solo lo que cambió en Zoho desde la última sincronización (rápido).' },
  { value: 'todo', label: 'Sincronizar todo', descripcion: 'Vuelve a traer todas las oportunidades que cumplen la regla, con toda su información y su plan de pagos (tarda más).' },
];

const FILTROS_VACIOS = { search: '', stage: [], etapa: [], frente: [], torre: [] };
const COLUMNAS = 4;
const n = (v) => Number(v ?? 0).toLocaleString('es-CO');

// Línea de estado y botones de sincronización con Zoho (cambios/todo y "Actualizar planes de pago"), en el encabezado.
function useSyncZoho(onTerminado) {
  const confirmar = useConfirmar();
  const [modo, setModo] = usePersistentState('oportunidades:sync-modo', 'cambios');
  const sync = useSyncControl({
    iniciar: () => iniciarSyncOportunidades(modo === 'todo'),
    obtener: getSyncStatusOportunidades,
    normalizar: normalizarEstadoLog,
    alTerminar: (e) => { if (e.ok || e.cancelada) onTerminado?.(); },
  });
  // "Actualizar planes de pago": vuelve a leer de Zoho el plan de TODAS las oportunidades guardadas y reemplaza lo guardado
  // (5 consultas a la vez; se puede cancelar sin perder lo ya actualizado).
  const syncPlanes = useSyncControl({
    iniciar: () => iniciarBackfillSubforms(true),
    obtener: getBackfillSubformsStatus,
    normalizar: normalizarEstadoRunning,
    alTerminar: (e) => { if (e.ok || e.cancelada) onTerminado?.(); },
  });
  const status = sync.estado;
  const errorSync = sync.errorInicio || syncPlanes.errorInicio;
  const resultadoPlanes = syncPlanes.ejecutado && !syncPlanes.corriendo ? syncPlanes.estado : null;

  const linea = sync.corriendo || syncPlanes.corriendo ? null : (
    <p className={c.syncLinea}>
      {status?.status === 'never' && 'Sin sincronizaciones con Zoho todavía'}
      {status?.status === 'success' && (
        <>
          <Check size={14} className={c.syncOk} aria-hidden="true" />
          Última sincronización con Zoho: <strong>{formatDateTime(status.finalizadoEn)}</strong> · {n(status.registrosSync)} registros
        </>
      )}
      {errorSync && <span className={c.syncError}>No se pudo iniciar la sincronización: {errorSync}</span>}
      {!errorSync && resultadoPlanes?.cancelada && <span>· Actualización de planes cancelada: {resultadoPlanes.result?.actualizadas ?? 0} planes ya quedaron actualizados</span>}
      {!errorSync && resultadoPlanes?.ok === true && <span className={c.syncOk}>· Planes de pago actualizados ({resultadoPlanes.result?.actualizadas ?? 0}{resultadoPlanes.result?.errores > 0 ? `, ${resultadoPlanes.result.errores} con error` : ''})</span>}
      {!errorSync && status?.status === 'cancelled' && <span>Última sincronización cancelada: se conservó lo ya guardado</span>}
      {!errorSync && status?.status === 'error' && <span className={c.syncError}>Error en la sincronización: {status.errorMsg?.slice(0, 120)}</span>}
    </p>
  );

  const acciones = sync.corriendo ? (
    <SyncProgreso progreso={sync.progreso} recibidoEn={sync.recibidoEn} titulo="Sincronizando con Zoho…" compacto embebido />
  ) : syncPlanes.corriendo ? (
    <SyncProgreso progreso={syncPlanes.progreso} recibidoEn={syncPlanes.recibidoEn} titulo="Actualizando planes de pago desde Zoho…" compacto embebido />
  ) : (
    <>
      <Button
        variant="secondary"
        onClick={async () => {
          const ok = await confirmar({
            titulo: '¿Actualizar los planes de pago?',
            texto: 'Se volverá a leer de Zoho el plan de pagos de TODAS las oportunidades (más de 4.000; tarda bastante). Puedes cancelar en cualquier momento sin perder lo ya actualizado.',
            boton: 'Actualizar',
            tono: 'normal',
          });
          if (ok) syncPlanes.ejecutar();
        }}
      >
        <span className={c.botonInterior}>
          <RefreshCw size={14} aria-hidden="true" />
          Actualizar planes de pago
        </span>
      </Button>
      <SyncModoButton
        opciones={MODOS_SYNC}
        modo={modo}
        onModo={setModo}
        onEjecutar={async (m) => {
          if (m === 'todo') {
            const ok = await confirmar({
              titulo: '¿Sincronizar todo con Zoho?',
              texto: 'Se volverán a traer de Zoho TODAS las oportunidades que cumplen la regla, con su información completa y su plan de pagos. Tarda varios minutos y puedes cancelar sin perder lo ya guardado.',
              boton: 'Sincronizar todo',
              tono: 'normal',
            });
            if (!ok) return;
          }
          sync.ejecutar();
        }}
      />
    </>
  );

  return { linea, acciones };
}

export function OportunidadesListPage() {
  const navigate = useNavigate();
  // Deliberadamente useState normal (NO usePersistentState) -- pedido explícito
  // del usuario: a diferencia del resto de listados del proyecto, este módulo
  // no debe recordar filtros/página entre visitas, deben arrancar limpios.
  const [filtros, setFiltros] = useState(FILTROS_VACIOS);
  const [pagina, setPagina] = useState(1);
  const [resultado, setResultado] = useState(null);
  const [totalGeneral, setTotalGeneral] = useState(null);
  const [stages, setStages] = useState([]);
  const [opciones, setOpciones] = useState({
    etapasDisponibles: [],
    frentesDisponibles: [],
    frentesPorEtapa: {},
    torresPorFrente: {},
    torresPorEtapaFrente: {},
  });
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);

  // 'remote': el orden se resuelve en el backend ANTES de paginar (ver
  // oportunidad.service.js#list) -- mismo patrón que OtrosiesPage.jsx.
  // `valueGetters` no se usa para comparar en este modo, pero el hook lo
  // exige igual.
  const valueGetters = useMemo(
    () => ({
      dealName: (f) => f.dealName ?? '',
      stage: (f) => f.stage ?? '',
      referenciaRecaudo: (f) => f.referenciaRecaudo ?? '',
      inmueble: (f) => f.inmueble?.label ?? '',
    }),
    []
  );
  const { sortedRows, sort, toggleSort: toggleSortInternal } = useSortableTable(resultado?.data ?? [], valueGetters, { mode: 'remote' });

  function toggleSort(key) {
    toggleSortInternal(key);
    setPagina(1);
  }

  async function cargar() {
    setCargando(true);
    setError(null);
    try {
      const res = await listOportunidades({ ...filtros, sortBy: sort.key ?? undefined, sortDir: sort.direction ?? undefined, page: pagina, limit: 20 });
      setResultado(res.data);
      setOpciones((prev) => ({
        etapasDisponibles: res.data.etapasDisponibles ?? prev.etapasDisponibles,
        frentesDisponibles: res.data.frentesDisponibles ?? prev.frentesDisponibles,
        frentesPorEtapa: res.data.frentesPorEtapa ?? prev.frentesPorEtapa,
        torresPorFrente: res.data.torresPorFrente ?? prev.torresPorFrente,
        torresPorEtapaFrente: res.data.torresPorEtapaFrente ?? prev.torresPorEtapaFrente,
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }

  function cargarTotalGeneral() {
    listOportunidades({ page: 1, limit: 1 })
      .then((res) => setTotalGeneral(res.data.pagination?.total ?? null))
      .catch(() => setTotalGeneral(null));
  }

  useEffect(() => {
    listStages().then((res) => setStages(res.data)).catch(() => {});
    cargarTotalGeneral();
  }, []);

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtros, pagina, sort]);

  const syncZoho = useSyncZoho(() => {
    cargar();
    cargarTotalGeneral();
    listStages().then((res) => setStages(res.data)).catch(() => {});
  });

  function actualizarFiltro(campo, valor) {
    setFiltros((prev) => ({ ...prev, [campo]: valor }));
    setPagina(1);
  }

  // Mismo criterio en cascada que OtrosiesPage.jsx: elegir una etapa limpia
  // el frente/torre si dejan de pertenecer a ella; elegir un frente limpia
  // la torre.
  function actualizarCascada(campo, valor) {
    setFiltros((prev) => ({ ...prev, ...podarSeleccion(opciones, { etapa: prev.etapa, frente: prev.frente, torre: prev.torre, [campo]: valor }) }));
    setPagina(1);
  }

  const frenteOptions = frentesDisponibles(opciones, filtros.etapa);
  const torreOptions = torresDisponibles(opciones, filtros.etapa, filtros.frente);

  const meta = resultado ?? {};
  const total = meta.pagination?.total;
  const hayFiltros = Object.values(filtros).some((valor) => (Array.isArray(valor) ? valor.length > 0 : valor !== ''));
  const limpiarFiltros = () => {
    setFiltros(FILTROS_VACIOS);
    setPagina(1);
  };

  return (
    <div className={p.page}>
      <div className={p.header}>
        <div className={`${p.headerText} ${c.cabeceraTexto}`}>
          <h1 className={p.title}>Oportunidades</h1>
          <p className={`${p.subtitle} ${c.subtituloAncho}`}>
            Los negocios del CRM de Zoho con su etapa, su referencia de recaudo y el inmueble que separan. Se sincronizan solas a las 04:00 y a las 12:30.
          </p>
          {syncZoho.linea}
        </div>
        <div className={`${p.actions} ${c.accionesAbajo}`}>{syncZoho.acciones}</div>
      </div>

      <section className={p.lista} aria-label="Oportunidades de Zoho">
        <div className={p.listaCabeza}>
          <h2 className={p.listaTitulo}>Oportunidades de Zoho</h2>
          {total != null && (
            <span className={c.conteo}>
              {hayFiltros && totalGeneral != null ? `${n(total)} de ${n(totalGeneral)} con los filtros` : `${n(total)} oportunidades`}
            </span>
          )}
        </div>

        <div className={`${r.herramientas} ${c.herramientas}`}>
          <label className={`${r.buscador} ${c.buscador}`}>
            <Search size={16} aria-hidden="true" />
            <input type="search" value={filtros.search} onChange={(e) => actualizarFiltro('search', e.target.value)} placeholder="Nombre, contacto o referencia…" aria-label="Buscar oportunidades" />
          </label>
          <FiltroMultiple etiqueta="Etapa CRM" opciones={stages} valor={filtros.stage} onChange={(v) => actualizarFiltro('stage', v)} />
          {opciones.etapasDisponibles.length > 0 && (
            <FiltroMultiple
              etiqueta="Etapa del inmueble"
              opciones={opciones.etapasDisponibles.map((et) => ({ value: et, label: etiquetaEtapa(et) }))}
              valor={filtros.etapa}
              onChange={(v) => actualizarCascada('etapa', v)}
            />
          )}
          {frenteOptions.length > 0 && <FiltroMultiple etiqueta="Frente" opciones={frenteOptions} valor={filtros.frente} onChange={(v) => actualizarCascada('frente', v)} todos="Todos" />}
          {filtros.frente.length > 0 && torreOptions.length > 0 && (
            <FiltroMultiple etiqueta="Torre" opciones={torreOptions.map((tr) => ({ value: tr, label: `Torre ${tr}` }))} valor={filtros.torre} onChange={(v) => actualizarFiltro('torre', v)} />
          )}
          {hayFiltros && (
            <button type="button" className={r.limpiar} onClick={limpiarFiltros}>
              Limpiar filtros
            </button>
          )}
        </div>

        <div className={p.tableWrap}>
          <table className={p.table}>
            <thead>
              <tr>
                <th aria-sort={ariaSort(sort, 'dealName')}>
                  <SortHeader label="Oportunidad" sortKey="dealName" sort={sort} onSort={toggleSort} />
                </th>
                <th aria-sort={ariaSort(sort, 'stage')}>
                  <SortHeader label="Etapa CRM" sortKey="stage" sort={sort} onSort={toggleSort} />
                </th>
                <th aria-sort={ariaSort(sort, 'referenciaRecaudo')}>
                  <SortHeader label="Ref. recaudo" sortKey="referenciaRecaudo" sort={sort} onSort={toggleSort} />
                </th>
                <th aria-sort={ariaSort(sort, 'inmueble')}>
                  <SortHeader label="Inmueble" sortKey="inmueble" sort={sort} onSort={toggleSort} />
                </th>
              </tr>
            </thead>
            <tbody>
              {error ? (
                <FilaEstado columnas={COLUMNAS}>
                  <ErrorCarga titulo="No se pudo cargar la lista de oportunidades." mensaje={error} onReintentar={cargar} />
                </FilaEstado>
              ) : cargando ? (
                <FilasCarga columnas={COLUMNAS} />
              ) : sortedRows.length === 0 ? (
                <FilaEstado columnas={COLUMNAS}>
                  {hayFiltros ? (
                    <VacioSinResultados titulo="Ninguna oportunidad coincide con estos filtros" onLimpiar={limpiarFiltros} />
                  ) : (
                    <VacioSinDatos titulo="Todavía no hay oportunidades" texto="Aparecerán aquí cuando se sincronicen desde Zoho." />
                  )}
                </FilaEstado>
              ) : (
                sortedRows.map((op) => (
                  <tr key={op.id} className={c.filaClicable} onClick={() => navigate(`/oportunidades/${op.id}`)}>
                    <td>
                      <div className={`${p.celda} ${c.celdaNombre}`} title={op.dealName}>
                        <span className={p.avatar}>{iniciales(op.contactName || op.dealName)}</span>
                        <span className={r.nombre}>{op.dealName}</span>
                      </div>
                    </td>
                    <td>
                      <EtapaCrm stage={op.stage} />
                    </td>
                    <td>{op.referenciaRecaudo ? <span className={c.ref}>{op.referenciaRecaudo}</span> : <span className={c.vacio}>—</span>}</td>
                    <td className={c.nowrap}>{op.inmueble?.label || <span className={c.vacio}>Sin inmueble</span>}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {!error && meta.pagination && meta.pagination.total > 0 && (
          <Pagination page={pagina} pageSize={meta.pagination.limit} total={meta.pagination.total} onPageChange={setPagina} sustantivo="oportunidades" singular="oportunidad" />
        )}
      </section>
    </div>
  );
}
