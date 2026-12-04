// Módulo 'Otrosíes' de Baía Kristal -- SOLO LECTURA (tabla de consulta, sin
// formularios ni edición). Muestra los Negocios/Deals con el estado del
// 'Otro sí - Contrato de Fiducia' y quién es el encargado (Encargado_Otro_Si).
//
// El backend filtra duro: GET /otrosies devuelve SIEMPRE solo los negocios
// con archivo=Sí (nunca llegan los 'No' ni los 'Pendiente de verificar'),
// por eso no hay filtro ni columna de Archivo -- si el negocio aparece en
// la tabla, tiene el PDF, y la columna 'Ver PDF' lo deja claro.
//
// Columna/filtro 'Otro sí requerido' QUITADOS (Jefe Gabriel, 2026-09-24): el
// picklist `Otro_si_Requerido` de Zoho no es confiable -- hay casos reales
// marcados 'No' que sí tienen el documento adjunto (`otro_si_tiene_archivo`
// desmiente al picklist), así que mostrarlo/filtrar por él comunicaba una
// señal falsa. El dato sigue existiendo en el modelo/sync/backend
// (`otro_si_requerido`, `otroSiRequerido` en la API) por si se necesita
// después -- solo se dejó de mostrar y de ofrecer como filtro acá.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RefreshCw, CheckCircle2, Circle, FileText } from 'lucide-react';
import { CeldaComprador, CeldaInmueble } from '../cartera-mora/CarteraCeldas.jsx';
import { StageBadge } from '../../components/ui/StageBadge.jsx';
import { MultiSelect } from '../../components/ui/MultiSelect.jsx';
import { frentesDisponibles, torresDisponibles, podarSeleccion } from '../../utils/cascadaFiltros.js';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { ErrorCarga, FilaEstado, VacioSinDatos, VacioSinResultados, useAvisos } from '../../components/estados/index.js';
import { FiltroCompacto, BuscadorLista } from '../dashboard/Tablero.jsx';
import dashStyles from '../dashboard/Dashboard.module.css';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import { SortHeader } from '../../components/ui/SortHeader.jsx';
import { useSortableTable, ariaSort } from '../../hooks/useSortableTable.js';
import {
  listOtrosies,
  listStagesOtrosi,
  iniciarSyncOtrosies,
  getSyncStatusOtrosies,
  archivoOtrosieUrl,
  marcarVerificadoOtrosi,
} from '../../api/otrosies.js';
import { formatDateTime } from '../../utils/format.js';
import { SyncProgreso } from '../../components/SyncProgreso.jsx';
import { useSyncControl, normalizarEstadoLog } from '../../hooks/useSyncControl.js';
import { etiquetaEtapa } from '../../utils/etapas.js';
import styles from './OtrosiesPage.module.css';

// "Baia Kristal - NOMBRE(S) - P4 6-E" -> solo los nombres (la unidad ya va en su columna).
function nombreNegocio(dealName = '') {
  const partes = String(dealName).split(' - ').map((x) => x.trim()).filter(Boolean);
  return partes.length >= 3 ? partes.slice(1, -1).join(' - ') : dealName;
}

// "Etapa 2 - Prive - Torre 4 - 6-E" -> unidad destacada ("6-E") y la ubicación debajo.
function partirInmueble(label) {
  if (!label) return { principal: 'Sin inmueble' };
  const partes = label.split(' - ');
  if (partes.length < 2) return { principal: label };
  return { principal: partes[partes.length - 1], sub: partes.slice(0, -1).join(' · ') };
}

const VERIFICADO_OPCIONES = [
  { value: '', label: 'Todos', conteo: 'todos' },
  { value: 'si', label: 'Verificados', conteo: 'verificados' },
  { value: 'no', label: 'Sin verificar', conteo: 'sinVerificar' },
];

// "Laura Gómez, 28 nov 2026": quién y cuándo verificó, bajo el botón.
function quienVerifico(row) {
  if (!row.verificado || !row.verificadoPor) return null;
  const fecha = row.verificadoEn ? new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(row.verificadoEn)).replace('.', '') : null;
  return [row.verificadoPor.nombre, fecha].filter(Boolean).join(', ');
}

// Check manual de "ya comparé este otrosí contra el CRM" (Jefe Gabriel,
// 2026-09-24) -- botón clickeable, no una columna de solo lectura: el
// problema real que resuelve este módulo es que el CRM queda desactualizado
// (se firma el otrosí, se sube el documento, pero nadie refleja el cambio en
// el plan de pagos de Zoho), así que necesita quedar constancia de quién ya
// comparó el documento contra el CRM y cuándo. Título nativo (`title=`) con
// quién/cuándo en vez de un tooltip propio -- info secundaria, no vale la
// pena un componente nuevo para esto.
function BotonVerificado({ row, guardando, onToggle }) {
  const detalle = row.verificado && row.verificadoPor
    ? `Verificado por ${row.verificadoPor.nombre} el ${formatDateTime(row.verificadoEn)}`
    : 'Sin verificar contra el CRM';
  return (
    <button
      type="button"
      className={`${styles.botonVerificado} ${row.verificado ? styles.botonVerificadoActivo : ''}`}
      onClick={() => onToggle(row)}
      disabled={guardando}
      title={detalle}
    >
      {row.verificado ? <CheckCircle2 size={15} /> : <Circle size={15} />}
      {row.verificado ? 'Verificado' : 'Marcar verificado'}
    </button>
  );
}

// Calco de SyncStatusBar en OportunidadesListPage.jsx (mismo look y polling
// cada 15s) pero con los endpoints propios que Carlos está agregando
// (POST /otrosies/sync, GET /otrosies/sync/status -- mismo shape que sus
// pares de Oportunidades).
function SyncStatusBar({ onTerminado }) {
  const sync = useSyncControl({
    iniciar: iniciarSyncOtrosies,
    obtener: getSyncStatusOtrosies,
    normalizar: normalizarEstadoLog,
    alTerminar: (e) => { if (e.ok || e.cancelada) onTerminado?.(); },
  });
  const status = sync.estado;

  return (
    <div className={styles.syncBar}>
      {sync.corriendo ? (
        <SyncProgreso progreso={sync.progreso} recibidoEn={sync.recibidoEn} titulo="Sincronizando con Zoho…" compacto embebido />
      ) : (
        <>
          <div className={styles.syncEstado}>
            {status?.status === 'never' && 'Sin sincronizaciones'}
            {status?.status === 'success' && (
              <span>
                Última sincronización: <strong>{formatDateTime(status.finalizadoEn)}</strong> · {Number(status.registrosSync ?? 0).toLocaleString('es-CO')} registros
              </span>
            )}
            {sync.errorInicio && <span className={styles.syncError}>No se pudo iniciar la sincronización: {sync.errorInicio}</span>}
            {!sync.errorInicio && status?.status === 'cancelled' && <span>Última sync cancelada: se conservó lo ya guardado</span>}
            {!sync.errorInicio && status?.status === 'error' && (
              <span className={styles.syncError}>Error en sync: {status.errorMsg?.slice(0, 120)}</span>
            )}
          </div>
          <button type="button" className={styles.botonSync} onClick={sync.ejecutar}>
            <RefreshCw size={16} />
            Sincronizar ahora
          </button>
        </>
      )}
    </div>
  );
}

export function OtrosiesPage() {
  // Deliberadamente useState normal (NO usePersistentState) -- pedido explícito
  // del usuario: a diferencia del resto de listados del proyecto, este módulo
  // no debe recordar filtros/página entre visitas, deben arrancar limpios.
  // Enlace desde Inicio (?verificado=no): arranca con ese filtro y limpia la URL.
  const [searchParams, setSearchParams] = useSearchParams();
  const [filtros, setFiltros] = useState(() => ({
    search: '', stage: [], etapa: [], frente: [], torre: [],
    verificado: ['si', 'no'].includes(searchParams.get('verificado')) ? searchParams.get('verificado') : '',
  }));
  useEffect(() => {
    if (searchParams.has('verificado')) setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [pagina, setPagina] = useState(1);
  const [resultado, setResultado] = useState(null);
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
  const avisos = useAvisos();
  // Id de la fila con un PATCH /verificado en vuelo -- deshabilita SOLO ese
  // botón (no toda la tabla) mientras se confirma, evita doble clic.
  const [guardandoId, setGuardandoId] = useState(null);

  const meta = resultado ?? {};
  const filas = meta.data ?? [];

  const valueGetters = useMemo(
    () => ({
      dealName: (f) => f.dealName ?? '',
      stage: (f) => f.stage ?? '',
      referenciaRecaudo: (f) => f.referenciaRecaudo ?? '',
      inmueble: (f) => f.inmueble?.label ?? '',
      encargadoOtroSi: (f) => f.encargadoOtroSi ?? '',
      otroSiTieneArchivo: (f) => (f.otroSiTieneArchivo === true ? 1 : 0),
      verificado: (f) => (f.verificado === true ? 1 : 0),
    }),
    []
  );
  const { sortedRows, sort, toggleSort: toggleSortInternal } = useSortableTable(filas, valueGetters, { mode: 'remote' });

  function toggleSort(key) {
    toggleSortInternal(key);
    setPagina(1);
  }

  async function cargar() {
    setCargando(true);
    try {
      const { search, stage, etapa, frente, torre, verificado } = filtros;
      const res = await listOtrosies({
        search,
        stage,
        etapa,
        frente,
        torre,
        verificado,
        sortBy: sort.key ?? undefined,
        sortDir: sort.direction ?? undefined,
        page: pagina,
        limit: 20,
      });
      setResultado(res.data);
      setError(null);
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

  useEffect(() => {
    listStagesOtrosi().then((res) => setStages(res.data));
  }, []);

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtros, pagina, sort]);

  function actualizarFiltro(campo, valor) {
    setFiltros((prev) => ({ ...prev, [campo]: valor }));
    setPagina(1);
  }

  function actualizarCascada(campo, valor) {
    setFiltros((prev) => ({ ...prev, ...podarSeleccion(opciones, { etapa: prev.etapa, frente: prev.frente, torre: prev.torre, [campo]: valor }) }));
    setPagina(1);
  }

  // Optimista: refleja el nuevo estado en la fila apenas confirma el backend
  // (no antes -- si el PATCH falla, la fila se queda como estaba, sin
  // necesidad de revertir nada a mano). Si el filtro "Verificado" está
  // activo, la fila puede dejar de calzar con él -- se recarga la página
  // entera en ese caso para no dejar una fila fantasma en la lista filtrada.
  async function handleToggleVerificado(row) {
    setGuardandoId(row.id);
    try {
      const res = await marcarVerificadoOtrosi(row.id, !row.verificado);
      if (filtros.verificado) {
        await cargar();
      } else {
        setResultado((prev) => ({
          ...prev,
          data: prev.data.map((r) => (r.id === row.id ? { ...r, ...res.data } : r)),
        }));
      }
    } catch (err) {
      avisos.error(err.message || 'No se pudo actualizar la verificación');
    } finally {
      setGuardandoId(null);
    }
  }

  const hayFiltros = Object.values(filtros).some((valor) => (Array.isArray(valor) ? valor.length > 0 : Boolean(valor)));
  function limpiarFiltros() {
    setFiltros({ search: '', stage: [], etapa: [], frente: [], torre: [], verificado: '' });
    setPagina(1);
  }

  const frenteOptions = frentesDisponibles(opciones, filtros.etapa);
  const torreOptions = torresDisponibles(opciones, filtros.etapa, filtros.frente);

  const conteos = meta.conteos ?? {};
  const hayBusqueda = Object.entries(filtros).some(([k, v]) => k !== 'verificado' && (Array.isArray(v) ? v.length > 0 : Boolean(v)));

  return (
    <div className={dashStyles.page}>
      <div className={dashStyles.header}>
        <div className={dashStyles.headerText}>
          <h1 className={dashStyles.title}>Otrosíes</h1>
          <p className={dashStyles.subtitle}>Negocios de Baía Kristal con el otrosí del contrato de fiducia firmado y adjunto en Zoho. Márcalo como verificado cuando lo compares con el plan de pagos del CRM.</p>
          <SyncStatusBar
            onTerminado={() => {
              cargar();
              listStagesOtrosi().then((res) => setStages(res.data)).catch(() => {});
            }}
          />
        </div>
      </div>

      <section className={p.lista} aria-label="Otrosíes del contrato de fiducia">
        <div className={p.listaCabeza}>
          <div>
            <h2 className={p.listaTitulo}>Otrosíes del contrato de fiducia</h2>
            <p className={styles.ayuda}>Solo aparecen los negocios con el documento adjunto en Zoho. La verificación es una marca manual del equipo de cartera.</p>
          </div>
          <Tabs
            ariaLabel="Verificación"
            value={filtros.verificado}
            onChange={(v) => actualizarFiltro('verificado', v)}
            tabs={VERIFICADO_OPCIONES.map((o) => ({ key: o.value, label: o.label, badge: resultado ? Number(conteos[o.conteo] ?? 0).toLocaleString('es-CO') : null }))}
          />
        </div>
        <div className={r.herramientas}>
          <BuscadorLista value={filtros.search} onChange={(v) => actualizarFiltro('search', v)} placeholder="Nombre del negocio o referencia…" />
          <FiltroCompacto etiqueta="Etapa CRM" activo={filtros.stage.length > 0}>
            <MultiSelect options={stages} value={filtros.stage} onChange={(v) => actualizarFiltro('stage', v)} placeholder="Todas" />
          </FiltroCompacto>
          {opciones.etapasDisponibles.length > 0 && (
            <FiltroCompacto etiqueta="Etapa" activo={filtros.etapa.length > 0}>
              <MultiSelect options={opciones.etapasDisponibles.map((et) => ({ value: et, label: etiquetaEtapa(et) }))} value={filtros.etapa} onChange={(v) => actualizarCascada('etapa', v)} placeholder="Todas" />
            </FiltroCompacto>
          )}
          {frenteOptions.length > 0 && (
            <FiltroCompacto etiqueta="Frente" activo={filtros.frente.length > 0}>
              <MultiSelect options={frenteOptions} value={filtros.frente} onChange={(v) => actualizarCascada('frente', v)} placeholder="Todos" />
            </FiltroCompacto>
          )}
          {filtros.frente.length > 0 && torreOptions.length > 0 && (
            <FiltroCompacto etiqueta="Torre" activo={filtros.torre.length > 0}>
              <MultiSelect options={torreOptions.map((tr) => ({ value: tr, label: `Torre ${tr}` }))} value={filtros.torre} onChange={(v) => actualizarFiltro('torre', v)} placeholder="Todas" />
            </FiltroCompacto>
          )}
          {hayFiltros && <button type="button" className={r.limpiar} onClick={limpiarFiltros}>Limpiar filtros</button>}
        </div>

        {error ? (
          <ErrorCarga titulo="No se pudo cargar la lista de otrosíes." mensaje={error} onReintentar={cargar} />
        ) : (
          <div className={`${p.tableWrap} ${cargando ? styles.recargando : ''}`} data-lenis-prevent aria-busy={cargando}>
            <table className={`${p.table} ${styles.table}`}>
              <thead>
                <tr>
                  <th aria-sort={ariaSort(sort, 'dealName')}><SortHeader label="Negocio" sortKey="dealName" sort={sort} onSort={toggleSort} /></th>
                  <th aria-sort={ariaSort(sort, 'referenciaRecaudo')}><SortHeader label="Ref. recaudo" sortKey="referenciaRecaudo" sort={sort} onSort={toggleSort} /></th>
                  <th aria-sort={ariaSort(sort, 'inmueble')}><SortHeader label="Inmueble" sortKey="inmueble" sort={sort} onSort={toggleSort} /></th>
                  <th aria-sort={ariaSort(sort, 'stage')}><SortHeader label="Etapa CRM" sortKey="stage" sort={sort} onSort={toggleSort} /></th>
                  <th aria-sort={ariaSort(sort, 'otroSiTieneArchivo')}><SortHeader label="Documento" sortKey="otroSiTieneArchivo" sort={sort} onSort={toggleSort} /></th>
                  <th aria-sort={ariaSort(sort, 'verificado')}><SortHeader label="Verificación" sortKey="verificado" sort={sort} onSort={toggleSort} /></th>
                </tr>
              </thead>
              <tbody>
                {cargando && !resultado ? (
                  <FilaEstado columnas={6}><span className={styles.muted}>Cargando…</span></FilaEstado>
                ) : sortedRows.length === 0 ? (
                  <FilaEstado columnas={6}>
                    {hayFiltros
                      ? <VacioSinResultados titulo={hayBusqueda ? 'Ningún otrosí coincide con estos filtros' : 'No hay otrosíes en esta vista'} onLimpiar={limpiarFiltros} />
                      : <VacioSinDatos titulo="Todavía no hay otrosíes" texto="Cuando un negocio tenga el otrosí adjunto en Zoho y se sincronice, aparecerá aquí." />}
                  </FilaEstado>
                ) : (
                  sortedRows.map((row) => (
                    <tr key={row.id ?? row.dealName}>
                      <td data-movil="ancho"><CeldaComprador nombre={nombreNegocio(row.dealName)} /></td>
                      <td>{row.referenciaRecaudo ? <span className={styles.refBadge}>{row.referenciaRecaudo}</span> : <span className={styles.muted}>—</span>}</td>
                      <td><CeldaInmueble {...partirInmueble(row.inmueble?.label)} /></td>
                      <td className={styles.etapaCrm}><StageBadge stage={row.stage} /></td>
                      <td>
                        {row.otroSiTieneArchivo === true ? (
                          <a href={archivoOtrosieUrl(row.id)} target="_blank" rel="noopener noreferrer" className={styles.linkPdf}>
                            <FileText size={16} /> Ver PDF
                          </a>
                        ) : (
                          <span className={styles.muted}>—</span>
                        )}
                      </td>
                      <td>
                        <BotonVerificado row={row} guardando={guardandoId === row.id} onToggle={handleToggleVerificado} />
                        {quienVerifico(row) && <span className={styles.quien}>{quienVerifico(row)}</span>}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {meta.pagination && !error && (
          <Pagination page={pagina} pageSize={meta.pagination.limit} total={meta.pagination.total} onPageChange={setPagina} sustantivo="negocios" singular="negocio" />
        )}
      </section>
    </div>
  );
}
