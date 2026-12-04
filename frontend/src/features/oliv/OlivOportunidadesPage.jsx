// Primer módulo de Oliv (proyecto nuevo, CRM HubSpot) -- lista + sync,
// calcado de oportunidades/OportunidadesListPage.jsx (Baía Kristal/Zoho).
// Columnas "Negocio"/"Etapa" pedidas explícitamente por el usuario
// (2026-09-11), calcadas 1:1 de cómo las muestra
// Centro-aplicaciones-comerciales-AED (mismo HubSpot) -- "Negocio" es
// `nombre_contacto` (el dealname de Oliv no siempre es útil, a veces es un
// valor en pesos) y "Etapa" ya viene resuelta a su etiqueta legible (no el
// ID interno del pipeline). Sin columna "Proyecto" (quitada 2026-09-16, a
// pedido del usuario): esta lista ya viene filtrada solo a Oliv
// (`proyecto_inmobiliario_cac`, ver olivOportunidad.sync.js), así que esa
// columna siempre mostraba el mismo valor. El resto de cada Deal sigue
// viajando crudo en `propiedades` (ver GET /oliv/oportunidades/:id), listo
// para una vista de detalle cuando haga falta.
//
// Filtros/columna Inmueble/orden por encabezado (Jefe Gabriel, 2026-09-25) --
// mismo patrón que Oportunidades de Baía Kristal, con una diferencia real de
// fondo: acá SÍ hay una FK real entre Oportunidad e Inmueble
// (`inmueble_hubspot_id -> OlivInmueble.hubspot_id`, ver
// olivOportunidad.model.js), así que la columna 'Inmueble' y el orden por
// ella salen de un `include`/`order` de Sequelize normal, no de una subquery
// correlacionada como en Baía Kristal (ahí el cruce es indirecto, por texto
// de `referencia_recaudo`). Tampoco hay jerarquía Etapa->Frente->Torre como
// Baía Kristal -- Oliv es un solo proyecto, los filtros de inmueble son
// planos (Torre + Estado del inmueble), mismo criterio que
// olivNegocio.service.js/olivInmueble.service.js.
// Rediseño 2026-12-03 (mockup "OportunidadesOliv"): mismo marco que Baía Kristal, con la columna Contacto y filtros planos.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Search } from 'lucide-react';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { SortHeader } from '../../components/ui/SortHeader.jsx';
import { useSortableTable, ariaSort } from '../../hooks/useSortableTable.js';
import { usePersistentState } from '../../hooks/usePersistentState.js';
import { useEstadoRetorno } from '../../hooks/useEstadoRetorno.js';
import {
  listOportunidadesOliv,
  listStagesOportunidadesOliv,
  iniciarSyncOportunidadesOliv,
  getSyncStatusOportunidadesOliv,
  getStatusOportunidadesOliv,
} from '../../api/oliv.js';
import { formatDateTime } from '../../utils/format.js';
import { SyncProgreso } from '../../components/SyncProgreso.jsx';
import { SyncModoButton, MODOS_SYNC_OLIV } from '../../components/SyncModoButton.jsx';
import { useSyncControl, normalizarEstadoLog } from '../../hooks/useSyncControl.js';
import { ErrorCarga, FilaEstado, VacioSinDatos, VacioSinResultados, useConfirmar } from '../../components/estados/index.js';
import { FiltroMultiple, EtapaCrm, FilasCarga, iniciales } from '../negocios/PiezasComercial.jsx';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import c from '../negocios/PiezasComercial.module.css';

const FILTROS_VACIOS = { search: '', stage: [], torre: [], estadoInmueble: [] };
const COLUMNAS = 5;
const n = (v) => Number(v ?? 0).toLocaleString('es-CO');

// Línea de estado y botón de sincronización con HubSpot, en el encabezado.
function useSyncHubspot(onTerminado) {
  const confirmar = useConfirmar();
  const [hubspotConfigurado, setHubspotConfigurado] = useState(null);
  const [modo, setModo] = usePersistentState('oliv-oportunidades:sync-modo', 'cambios');
  const sync = useSyncControl({
    iniciar: () => iniciarSyncOportunidadesOliv(modo === 'todo'),
    obtener: getSyncStatusOportunidadesOliv,
    normalizar: normalizarEstadoLog,
    alTerminar: (e) => { if (e.ok || e.cancelada) onTerminado?.(); },
  });
  const status = sync.estado;
  const errorSync = sync.errorInicio;

  useEffect(() => {
    getStatusOportunidadesOliv().then((res) => setHubspotConfigurado(res.data.hubspotConfigurado)).catch(() => {});
  }, []);

  const linea = hubspotConfigurado && sync.corriendo ? null : (
    <p className={c.syncLinea}>
      {hubspotConfigurado === false && <span className={c.syncError}>HubSpot sin configurar (falta HUBSPOT_ACCESS_TOKEN)</span>}
      {hubspotConfigurado && status?.status === 'never' && 'Sin sincronizaciones con HubSpot todavía'}
      {hubspotConfigurado && status?.status === 'success' && (
        <>
          <Check size={14} className={c.syncOk} aria-hidden="true" />
          Última sincronización con HubSpot: <strong>{formatDateTime(status.finalizadoEn)}</strong> · {n(status.registrosSync)} registros
        </>
      )}
      {errorSync && <span className={c.syncError}>No se pudo iniciar la sincronización: {errorSync}</span>}
      {hubspotConfigurado && !errorSync && status?.status === 'cancelled' && <span>Última sincronización cancelada: se conservó lo ya guardado</span>}
      {hubspotConfigurado && !errorSync && status?.status === 'error' && <span className={c.syncError}>Error en la sincronización: {status.errorMsg?.slice(0, 120)}</span>}
    </p>
  );

  const acciones =
    hubspotConfigurado && sync.corriendo ? (
      <SyncProgreso progreso={sync.progreso} recibidoEn={sync.recibidoEn} titulo="Sincronizando con HubSpot…" compacto embebido />
    ) : (
      <SyncModoButton
        opciones={MODOS_SYNC_OLIV}
        modo={modo}
        onModo={setModo}
        disabled={!hubspotConfigurado}
        onEjecutar={async (m) => {
          if (m === 'todo') {
            const ok = await confirmar({
              titulo: '¿Sincronizar todo con HubSpot?',
              texto: 'Se volverán a traer de HubSpot TODAS las oportunidades e inmuebles de Oliv que cumplen la regla, y se quitará lo que ya no la cumple.',
              boton: 'Sincronizar todo',
              tono: 'normal',
            });
            if (!ok) return;
          }
          sync.ejecutar();
        }}
      />
    );

  return { linea, acciones };
}

export function OlivOportunidadesPage() {
  const navigate = useNavigate();
  const [filtros, setFiltros] = useEstadoRetorno('oliv-oportunidades:filtros', FILTROS_VACIOS);
  const [pagina, setPagina] = useEstadoRetorno('oliv-oportunidades:pagina', 1);
  const [resultado, setResultado] = useState(null);
  const [stages, setStages] = useState([]);
  const [opciones, setOpciones] = useState({ torresDisponibles: [], estadosInmuebleDisponibles: [] });
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);

  const valueGetters = useMemo(
    () => ({
      dealName: (f) => f.dealName ?? '',
      nombreContacto: (f) => f.nombreContacto ?? '',
      stage: (f) => f.stage ?? '',
      referenciaRecaudo: (f) => f.referenciaRecaudo ?? '',
      inmueble: (f) => f.inmueble?.label ?? '',
    }),
    []
  );
  // 'remote': el orden se resuelve en el backend ANTES de paginar (mismo
  // patrón que oportunidades/OportunidadesListPage.jsx y OtrosiesPage.jsx).
  const { sortedRows, sort, toggleSort: toggleSortInternal } = useSortableTable(resultado?.data ?? [], valueGetters, { mode: 'remote' });

  function toggleSort(key) {
    toggleSortInternal(key);
    setPagina(1);
  }

  async function cargar() {
    setCargando(true);
    setError(null);
    try {
      const res = await listOportunidadesOliv({ ...filtros, sortBy: sort.key ?? undefined, sortDir: sort.direction ?? undefined, page: pagina, limit: 20 });
      setResultado(res.data);
      setOpciones((prev) => ({
        torresDisponibles: res.data.torresDisponibles ?? prev.torresDisponibles,
        estadosInmuebleDisponibles: res.data.estadosInmuebleDisponibles ?? prev.estadosInmuebleDisponibles,
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    listStagesOportunidadesOliv().then((res) => setStages(res.data)).catch(() => {});
  }, []);

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtros, pagina, sort]);

  const syncHubspot = useSyncHubspot(() => {
    cargar();
    listStagesOportunidadesOliv().then((res) => setStages(res.data)).catch(() => {});
  });

  function actualizarFiltro(campo, valor) {
    setFiltros((prev) => ({ ...prev, [campo]: valor }));
    setPagina(1);
  }

  const meta = resultado ?? {};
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
          <p className={`${p.subtitle} ${c.subtituloAncho}`}>Los negocios de Oliv en HubSpot con su contacto, su etapa, la referencia de recaudo y la unidad que separan.</p>
          {syncHubspot.linea}
        </div>
        <div className={`${p.actions} ${c.accionesAbajo}`}>{syncHubspot.acciones}</div>
      </div>

      <section className={p.lista} aria-label="Oportunidades de HubSpot">
        <div className={p.listaCabeza}>
          <h2 className={p.listaTitulo}>Oportunidades de HubSpot</h2>
          {meta.pagination && <span className={c.conteo}>{n(meta.pagination.total)} oportunidades</span>}
        </div>

        <div className={`${r.herramientas} ${c.herramientas}`}>
          <label className={`${r.buscador} ${c.buscador}`}>
            <Search size={16} aria-hidden="true" />
            <input type="search" value={filtros.search} onChange={(e) => actualizarFiltro('search', e.target.value)} placeholder="Negocio, contacto, referencia o unidad…" aria-label="Buscar oportunidades" />
          </label>
          <FiltroMultiple etiqueta="Etapa" opciones={stages} valor={filtros.stage} onChange={(v) => actualizarFiltro('stage', v)} />
          {opciones.torresDisponibles.length > 0 && <FiltroMultiple etiqueta="Torre" opciones={opciones.torresDisponibles} valor={filtros.torre} onChange={(v) => actualizarFiltro('torre', v)} />}
          {opciones.estadosInmuebleDisponibles.length > 0 && (
            <FiltroMultiple etiqueta="Estado del inmueble" opciones={opciones.estadosInmuebleDisponibles} valor={filtros.estadoInmueble} onChange={(v) => actualizarFiltro('estadoInmueble', v)} todos="Todos" />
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
                  <SortHeader label="Negocio" sortKey="dealName" sort={sort} onSort={toggleSort} />
                </th>
                <th aria-sort={ariaSort(sort, 'nombreContacto')}>
                  <SortHeader label="Contacto" sortKey="nombreContacto" sort={sort} onSort={toggleSort} />
                </th>
                <th aria-sort={ariaSort(sort, 'stage')}>
                  <SortHeader label="Etapa" sortKey="stage" sort={sort} onSort={toggleSort} />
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
                    <VacioSinDatos titulo="Todavía no hay oportunidades" texto="Aparecerán aquí cuando se sincronicen desde HubSpot." />
                  )}
                </FilaEstado>
              ) : (
                sortedRows.map((op) => (
                  <tr key={op.id} className={c.filaClicable} onClick={() => navigate(`/oliv/oportunidades/${op.id}`)}>
                    <td>
                      <div className={`${p.celda} ${c.celdaNombre}`} title={op.dealName}>
                        <span className={p.avatar}>{iniciales(op.nombreContacto || op.dealName)}</span>
                        <span className={r.nombre}>{op.dealName}</span>
                      </div>
                    </td>
                    <td>{op.nombreContacto ?? <span className={c.vacio}>—</span>}</td>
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
