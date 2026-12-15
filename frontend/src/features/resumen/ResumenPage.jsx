// Puerto de zoho-payment-tracker/frontend/src/pages/Resumen.jsx -- "Resumen
// Gerencial". A diferencia del resto de módulos, este puerto no reutiliza
// Recharts (el legado sí lo usa, vía PlanVsRecaudoLineChart/EtapaRecaudoBars)
// sino los charts ApexCharts ya compartidos en features/dashboard/charts/,
// por regla explícita de Cartera (ver CLAUDE.md: "Dashboard con ApexCharts,
// nunca Recharts") -- misma información, otra librería de gráficos. Se omite
// deliberadamente el toggle de ocultar una serie desde la leyenda (ApexCharts
// ya lo da gratis con un clic en la leyenda, sin código extra); la vista
// "Acumulado" del line chart (Ambos/Mensual/Acumulado) sí está portada, ver
// EsperadoRecaudadoChart.jsx.
//
// Backend: modules/dashboard/dashboard.service.js -- #obtenerDashboardRecaudo
// (GET /negocios/dashboard-recaudo, mismos meses/totales/totalesInicial/
// totalesContraentrega/dias/totalesDia* que ya consume DashboardPage.jsx),
// #obtenerResumenPorEtapa (GET /negocios/resumen-etapas[/meses]), y el nuevo
// #obtenerResumenStats (GET /negocios/resumen-stats, agregado en esta misma
// migración -- recaudoAnio/separacionesMes para el encabezado del gráfico de
// tendencia, reutilizando obtenerDashboardRecaudo como única fuente de
// verdad, ver el comentario ahí). El footer de sync usa el también nuevo
// GET /oportunidades/sync/logs.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { exportarConsolidadoPdf } from './consolidadoPdf.js';
import { exportarConsolidadoExcel } from './consolidadoExcel.js';
import { nombreArchivoResumen } from './nombreArchivo.js';
import { deltaTexto, deltaPctTexto } from './comparacion.js';
import { Maximize2, Minimize2, Download } from 'lucide-react';
import { CampoMes } from '../../components/ui/CampoMes.jsx';
import { etiquetaMesLarga } from '../../components/ui/SelectorMes.jsx';
import { SelectorAnio } from '../../components/ui/SelectorAnio.jsx';
import { MultiSelect } from '../../components/ui/MultiSelect.jsx';
import { frentesDisponibles as frentesDisponiblesCascada, torresDisponibles, podarSeleccion } from '../../utils/cascadaFiltros.js';
import { Button } from '../../components/ui/Button.jsx';
import { SyncModoButton } from '../../components/SyncModoButton.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { InfoTooltip } from '../../components/ui/InfoTooltip.jsx';
import { useEstadoRetorno } from '../../hooks/useEstadoRetorno.js';
import { useModoEnfocado } from '../../hooks/useModoEnfocado.js';
import { getMesesResumen, getResumenEtapas, getDesgloseConsolidado, getDashboardRecaudo, getResumenStats } from '../../api/dashboard.js';
import { etiquetaEtapa } from '../../utils/etapas.js';
import { EsperadoRecaudadoChart, fmtDia, fmtMes } from '../dashboard/charts/EsperadoRecaudadoChart.jsx';
import { KpiMatriz } from './KpiMatriz.jsx';
import { FiltroCompacto } from '../dashboard/Tablero.jsx';
import t from '../dashboard/Tablero.module.css';
import r from '../../components/ui/Registro.module.css';
import dashStyles from '../dashboard/Dashboard.module.css';
import styles from './ResumenPage.module.css';

// Formatos de exportación del Consolidado de Baía Kristal (Oliv tiene los suyos, por torre, en OlivResumenPage.jsx).
const FORMATOS_EXPORTAR_BAIA = [
  { value: 'xlsx', label: 'Descargar consolidado Excel', descripcion: 'Hoja de cálculo (.xlsx) con las mismas columnas y valores que ves en pantalla.' },
  { value: 'xlsx-detalle', label: 'Descargar detallado Excel', descripcion: 'Una sola hoja con cada etapa y debajo sus inmuebles (con referencia de recaudo). En el mes en vivo y en los meses cerrados desde diciembre de 2026.' },
  { value: 'pdf', label: 'Exportar PDF', descripcion: 'Documento horizontal (A4) listo para compartir o imprimir.' },
];

function fmtMoney(v) {
  if (v == null) return '—';
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v);
}

// ── Fechas: portadas tal cual de Resumen.jsx (legado) ──────────────────────

function mesKeyDeHoy() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function diaKeyDeHoy() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function restarDias(diaKey, n) {
  const [anio, mes, dia] = diaKey.split('-').map(Number);
  const d = new Date(Date.UTC(anio, mes - 1, dia));
  d.setUTCDate(d.getUTCDate() - n);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
function finDeMes(mesKey) {
  const [anio, mes] = mesKey.split('-').map(Number);
  const d = new Date(Date.UTC(anio, mes, 0));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
function mesesEntre(desdeMes, hastaMes) {
  const [dy, dm] = desdeMes.split('-').map(Number);
  const [hy, hm] = hastaMes.split('-').map(Number);
  const out = [];
  let idx = dy * 12 + (dm - 1);
  const idxFin = hy * 12 + (hm - 1);
  while (idx <= idxFin) {
    const y = Math.floor(idx / 12);
    const m = (idx % 12) + 1;
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    idx += 1;
  }
  return out;
}
function restarMeses(mesKey, n) {
  const [anio, mes] = mesKey.split('-').map(Number);
  const totalMeses = anio * 12 + (mes - 1) - n;
  const anioResultado = Math.floor(totalMeses / 12);
  const mesResultado = (totalMeses % 12) + 1;
  return `${anioResultado}-${String(mesResultado).padStart(2, '0')}`;
}

const RANGOS_TENDENCIA = [
  { key: 'ultimoMes', label: 'Último mes', meses: 1 },
  { key: 'ultimoSemestre', label: 'Último semestre', meses: 6 },
  { key: 'ultimoAnio', label: 'Último año', meses: 12 },
  { key: 'ultimos5Anios', label: 'Últimos 5 años', meses: 60 },
  { key: 'total', label: 'Totalidad', meses: null },
];
const FILTROS_PORCENTAJE = [
  { key: 'ambos', label: 'Ambos' },
  { key: 'inicial', label: 'Cuota inicial' },
  { key: 'contraentrega', label: 'Crédito' },
];
const VISTAS_LINEA = [
  { key: 'ambos', label: 'Ambos' },
  { key: 'mensual', label: 'Mensual' },
  { key: 'acumulado', label: 'Acumulado' },
];

// ── Consolidado de Cartera por Etapa: mismas columnas/grupos EXACTOS que
// ConsolidadoCarteraEtapa.jsx (legado) -- cifras en miles de millones, misma
// convención del Excel manual que reemplaza. ──────────────────────────────

function formatMM(value) {
  if (value == null || isNaN(value)) return '—';
  return `$${(value / 1_000_000_000).toLocaleString('es-CO', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}`;
}
function formatPct(value) {
  if (value == null || isNaN(value)) return '—';
  return `${(value * 100).toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}
function formatInt(value) {
  if (value == null || isNaN(value)) return '—';
  return value.toLocaleString('es-CO');
}
function formatFechaCorte(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

// El span de cada grupo se deriva de COLUMNAS (cuántas columnas declaran ese
// `grupo`) en vez de un número fijo -- un span hardcodeado que no coincide
// con el conteo real desalinea el <th colSpan> del grupo contra las columnas
// de verdad (encontrado como bug real: "Recaudado" tenía span:4 pero son 5
// columnas con grupo:1, así que el encabezado de "Por recaudar" arrancaba un
// puesto antes de lo debido y todo lo de ahí en adelante quedaba corrido).
const GRUPOS_BASE = [
  { label: 'Cifras generales', tono: 'info' },
  { label: 'Recaudado', tono: 'success' },
  { label: 'Por recaudar', tono: 'warning' },
];
const COLUMNAS = [
  { key: 'uniTotales', grupo: 0, label: 'Unidades totales', nota: 'Inmuebles de la etapa en el inventario de Zoho, sin proyectos excluidos ni unidades marcadas con * en el nombre.', render: (e) => formatInt(e.uniTotales) },
  { key: 'uniVendidasFidu', grupo: 0, label: 'Unidades vendidas', nota: 'Inmuebles cuyo estado fiducia es distinto de LIBRE. El estado fiducia es VIP si el inmueble es VIP en Zoho; si no, el estado del negocio de la fiducia vinculado; y LIBRE si no tiene negocio.', render: (e) => formatInt(e.uniVendidasFidu) },
  { key: 'uniDisponible', grupo: 0, label: 'Unidades disponibles', nota: 'Inmuebles con estado fiducia LIBRE. Es igual a las unidades totales menos las vendidas.', render: (e) => formatInt(e.uniDisponible) },
  { key: 'valorTotalUnidadesDisponibles', grupo: 0, label: 'Valor unidades disponibles', nota: 'Suma del precio unitario (Unit_Price de Zoho) de los inmuebles con estado fiducia LIBRE. La fiducia no trae valores para estos inmuebles.', render: (e) => formatMM(e.valorTotalUnidadesDisponibles) },
  { key: 'valorTotalVentasFiduciaria', grupo: 0, label: 'Valor ventas fiduciaria', nota: 'Suma del Valor venta de la fiducia de cada negocio vendido. En las Etapas 1 y 2, si el negocio está VENDIDO, se usa el Valor factura. No usa el plan de pagos de Zoho.', render: (e) => formatMM(e.valorTotalVentasFiduciaria) },
  { key: 'valorCuotasIniciales', grupo: 0, label: 'Valor cuotas iniciales', nota: 'Suma de la cuota inicial de la fiducia de cada negocio vendido. No usa el plan de pagos de Zoho.', render: (e) => formatMM(e.valorCuotasIniciales) },
  { key: 'valorTotalVenta', grupo: 0, label: 'Valor total de venta', nota: 'Valor ventas fiduciaria más valor unidades disponibles.', render: (e) => formatMM(e.valorTotalVenta) },
  { key: 'recaudoReal', grupo: 1, label: 'Recaudado a la fecha', nota: 'Suma del Total pagado de la conciliación de cada negocio vendido, a la fecha de corte. En los negocios sin plan de pagos en Zoho se suman sus movimientos de la fiducia con las mismas reglas de la conciliación (sin el asiento de venta y desde el último desistimiento).', render: (e) => formatMM(e.recaudoReal) },
  { key: 'recaudoCuotaInicial', grupo: 1, label: 'Recaudado cuota inicial', nota: 'Parte de lo recaudado que cubre la cuota inicial de la fiducia: por cada negocio vendido, lo pagado hasta el valor de su cuota inicial.', render: (e) => formatMM(e.recaudoCuotaInicial) },
  { key: 'recaudoCredito', grupo: 1, label: 'Recaudado crédito', nota: 'Parte de lo recaudado que supera la cuota inicial: recaudado a la fecha menos recaudado cuota inicial. Lo pagado se aplica primero a la cuota inicial.', render: (e) => formatMM(e.recaudoCredito) },
  { key: 'pctRecaudoSobreVentasFiduciaria', grupo: 1, label: '% Recaudo / ventas fiduciaria', nota: 'Recaudado a la fecha ÷ valor ventas fiduciaria. Solo de los negocios vendidos.', render: (e) => formatPct(e.pctRecaudoSobreVentasFiduciaria) },
  { key: 'pctRecaudoSobreCuotaInicial', grupo: 1, label: '% Recaudo / cuota inicial', nota: 'Recaudado cuota inicial ÷ valor cuotas iniciales.', render: (e) => formatPct(e.pctRecaudoSobreCuotaInicial) },
  { key: 'pendienteTotalFiduciaria', grupo: 2, label: 'Pendiente por recaudar', nota: 'Valor ventas fiduciaria menos recaudado a la fecha. Solo de los negocios vendidos; nunca es negativo.', render: (e) => formatMM(e.pendienteTotalFiduciaria) },
  { key: 'pendienteCuotaInicial', grupo: 2, label: 'Cuotas iniciales por recaudar', nota: 'Valor cuotas iniciales menos recaudado cuota inicial. Solo de los negocios vendidos.', render: (e) => formatMM(e.pendienteCuotaInicial) },
  { key: 'pendienteCredito', grupo: 2, label: 'Crédito por recaudar', nota: 'Pendiente por recaudar menos cuotas iniciales por recaudar. Solo de los negocios vendidos.', render: (e) => formatMM(e.pendienteCredito) },
  { key: 'carteraMas5Dias', grupo: 2, label: 'Cartera > 5 días', nota: 'Mora de las cuotas iniciales según el plan de pagos de Zoho: suma de lo que falta pagar de las cuotas iniciales vencidas, en los negocios vendidos con más de 5 días de atraso. Usa el mismo criterio de mora de Cartera en Gestión y no excluye trámites pendientes, porque ese marcador no existe en el sistema.', render: (e) => formatMM(e.carteraMas5Dias) },
  { key: 'pctCarteraMas5Dias', grupo: 2, label: '% Cartera > 5 días', nota: 'Cartera > 5 días ÷ lo esperado a la fecha de las cuotas iniciales del plan de pagos de Zoho (las que ya cumplieron su fecha) en los negocios vendidos.', render: (e) => formatPct(e.pctCarteraMas5Dias) },
  { key: 'fechaCorte', grupo: 2, label: 'Fecha de corte', nota: 'Día en que se calcularon las cifras: hoy en el mes en vivo, o el día del cierre en un mes guardado.', render: (e) => formatFechaCorte(e.fechaCorte) },
];
const GRUPOS = GRUPOS_BASE.map((g, i) => ({ ...g, span: COLUMNAS.filter((c) => c.grupo === i).length }));
const INICIO_DE_GRUPO = new Set(GRUPOS.reduce((acc, g, i) => {
  const prevSpan = GRUPOS.slice(0, i).reduce((s, x) => s + x.span, 0);
  acc.push(COLUMNAS[prevSpan]?.key);
  return acc;
}, []));

// Mismos hex que --color-{info,success,warning}-{surface,ink} de tokens.css,
// como ARGB -- para que el PDF exportado (ver handleExportConsolidadoPdf) se
// vea con el mismo código de color por grupo que la tabla en pantalla.
const TONOS_EXCEL = {
  info: { bg: 'FFE8E9FD', ink: 'FF232BED' },
  success: { bg: 'FFDFF3EA', ink: 'FF014145' },
  warning: { bg: 'FFFFF3D6', ink: 'FF8A5A00' },
};

const claseDelta = (n) => (n > 0 ? styles.deltaSube : n < 0 ? styles.deltaBaja : styles.deltaIgual);

function FilasComparacion({ actual, previo, etiquetaPrevio }) {
  return (
    <>
      <tr className={styles.filaPrevio}>
        <td className={`${styles.colSticky} ${styles.colStickyPrevio}`}>TOTAL GENERAL · {etiquetaPrevio}</td>
        {COLUMNAS.map((col) => <td key={col.key} className={`${styles.celda} ${INICIO_DE_GRUPO.has(col.key) ? styles.bordeGrupo : ''}`}>{col.render(previo)}</td>)}
      </tr>
      {[['Variación (Δ)', deltaTexto], ['Variación %', deltaPctTexto]].map(([titulo, fn], i) => (
        <tr key={titulo} className={`${styles.filaDelta} ${i === 0 ? styles.filaDeltaPrimera : ''}`}>
          <td className={`${styles.colSticky} ${styles.colStickyDelta}`}>{titulo}</td>
          {COLUMNAS.map((col) => {
            const d = fn(col.key, actual[col.key], previo[col.key]);
            return <td key={col.key} className={`${styles.celda} ${INICIO_DE_GRUPO.has(col.key) ? styles.bordeGrupo : ''} ${d.n == null ? styles.deltaIgual : claseDelta(d.n)}`}>{d.texto}</td>;
          })}
        </tr>
      ))}
    </>
  );
}

function FilaEtapa({ fila, esTotal, etiquetaTotal }) {
  return (
    <tr className={esTotal ? styles.filaTotal : styles.fila}>
      <td className={`${styles.colSticky} ${esTotal ? styles.colStickyTotal : ''}`}>
        {esTotal ? (etiquetaTotal ?? 'TOTAL GENERAL') : etiquetaEtapa(fila.etapa)}
      </td>
      {COLUMNAS.map((col) => {
        const g = GRUPOS[col.grupo];
        return (
          <td key={col.key} className={`${styles.celda} ${INICIO_DE_GRUPO.has(col.key) ? styles.bordeGrupo : ''}`}>
            {col.render(fila)}
          </td>
        );
      })}
    </tr>
  );
}

function ConsolidadoCarteraEtapa({ data, comparacion }) {
  if (data === null) return <p className={dashStyles.loadingState}>Cargando Consolidado de Cartera…</p>;
  if (!data.etapas?.length) return <p className={dashStyles.emptyHint}>Sin datos.</p>;

  return (
    <div>
      <div className={styles.consolidadoWrap}>
        <table className={styles.consolidadoTable}>
          <colgroup>
            <col className={styles.colEtapaGroup} />
            {COLUMNAS.map((col) => <col key={col.key} className={styles.colDato} />)}
          </colgroup>
          <thead>
            <tr>
              <th className={styles.colSticky} />
              {GRUPOS.map((g) => (
                <th key={g.label} colSpan={g.span} className={`${styles.grupoHeader} ${styles[`tono-${g.tono}`]}`}>{g.label}</th>
              ))}
            </tr>
            <tr>
              <th className={styles.colSticky}>
                <span className={styles.tituloCol}>
                  <span>Etapa</span>
                  <InfoTooltip titulo="Etapa" text="Etapa constructiva del inmueble, según el Proyecto/Torre del inventario de Zoho. La última fila suma todas las etapas." />
                </span>
              </th>
              {COLUMNAS.map((col) => {
                const g = GRUPOS[col.grupo];
                return (
                  <th key={col.key} title={col.label} className={`${styles.colHeader} ${styles[`acento-${g.tono}`]} ${INICIO_DE_GRUPO.has(col.key) ? styles.bordeGrupo : ''}`}>
                    <span className={styles.tituloCol}>
                      <span>{col.label}</span>
                      {col.nota && <InfoTooltip titulo={col.label} text={col.nota} />}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {data.etapas.map((fila) => <FilaEtapa key={fila.etapa} fila={fila} />)}
            <FilaEtapa fila={data.total} esTotal etiquetaTotal={comparacion ? `TOTAL GENERAL · ${comparacion.etiquetaActual}` : undefined} />
            {comparacion && <FilasComparacion actual={data.total} previo={comparacion.previo.total} etiquetaPrevio={comparacion.etiquetaPrevio} />}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Página principal ────────────────────────────────────────────────────

// Porcentaje recaudado (0-100) sobre la totalidad; null si no hay totalidad.
const pctRecaudo = (recaudado, totalidad) => (totalidad > 0 ? (recaudado / totalidad) * 100 : null);

export function ResumenPage() {

  // Consolidado de Cartera por Etapa (navegable mes a mes)
  const [meses, setMeses] = useState([]);
  const [mes, setMes] = useEstadoRetorno('resumen:mes', '');
  const [datos, setDatos] = useState(null);
  const [comparar, setComparar] = useState(false);
  const [datosPrevio, setDatosPrevio] = useState(null);
  const [error, setError] = useState(null);
  const [exportandoPdf, setExportandoPdf] = useState(false);
  const [exportandoExcel, setExportandoExcel] = useState(false);
  const [formatoExport, setFormatoExport] = useState('xlsx');

  // KPIs + tendencia (mismo backend que Dashboard Plan vs. Recaudo)
  const [planRecaudo, setPlanRecaudo] = useState(null);
  const [resumenStats, setResumenStats] = useState(null);
  const [rangoTendencia, setRangoTendencia] = useEstadoRetorno('resumen:rango', 'total');
  const [anioSeleccionado, setAnioSeleccionado] = useState(new Date().getFullYear());
  const [filtroPorcentaje, setFiltroPorcentaje] = useEstadoRetorno('resumen:filtroPorcentaje', 'ambos');
  const [vistaLinea, setVistaLinea] = useEstadoRetorno('resumen:vistaLinea', 'ambos'); // 'ambos' | 'mensual' | 'acumulado'
  const [enfocado, toggleEnfocado] = useModoEnfocado();

  const [etapaFilter, setEtapaFilter] = useState([]);
  const [frenteFilter, setFrenteFilter] = useState([]);
  const [torreFilter, setTorreFilter] = useState([]);
  const [etapasDisponibles, setEtapasDisponibles] = useState([]);
  const [frentesDisponibles, setFrentesDisponibles] = useState([]);
  const [frentesPorEtapa, setFrentesPorEtapa] = useState({});
  const [torresPorFrente, setTorresPorFrente] = useState({});
  const [torresPorEtapaFrente, setTorresPorEtapaFrente] = useState({});

  useEffect(() => {
    getMesesResumen().then((res) => {
      setMeses(res.data);
      setMes((prev) => (prev && res.data.some((m) => m.mes === prev) ? prev : res.data.find((m) => m.enVivo)?.mes ?? res.data[res.data.length - 1]?.mes ?? ''));
    });
    getResumenStats().then((res) => setResumenStats(res.data)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mes) return;
    setDatos(null);
    getResumenEtapas(mes).then((res) => setDatos(res.data)).catch((err) => setError(err.message));
  }, [mes]);

  // Mes inmediatamente anterior (entre los que tienen cierre guardado) para la comparación del Consolidado.
  const mesAnterior = useMemo(() => {
    const orden = meses.map((m) => m.mes).sort();
    const i = orden.indexOf(mes);
    return i > 0 ? orden[i - 1] : null;
  }, [meses, mes]);
  const etiquetaMes = (v) => meses.find((m) => m.mes === v)?.etiqueta ?? etiquetaMesLarga(v);
  useEffect(() => {
    setDatosPrevio(null);
    if (!comparar || !mesAnterior) return;
    getResumenEtapas(mesAnterior).then((res) => setDatosPrevio(res.data)).catch((err) => setError(err.message));
  }, [comparar, mesAnterior]);
  const comparacion = comparar && mesAnterior && datosPrevio?.total
    ? { previo: datosPrevio, etiquetaPrevio: etiquetaMes(mesAnterior), etiquetaActual: etiquetaMes(mes) }
    : null;

  useEffect(() => {
    let vigente = true;
    getDashboardRecaudo({ etapa: etapaFilter, frente: frenteFilter, torre: torreFilter, page: 1, limit: 1 })
      .then((res) => {
        if (!vigente) return;
        setPlanRecaudo(res.data);
        setEtapasDisponibles(res.data.etapasDisponibles ?? []);
        setFrentesDisponibles(res.data.frentesDisponibles ?? []);
        setFrentesPorEtapa(res.data.frentesPorEtapa ?? {});
        setTorresPorFrente(res.data.torresPorFrente ?? {});
        setTorresPorEtapaFrente(res.data.torresPorEtapaFrente ?? {});
      });
    return () => { vigente = false; };
  }, [etapaFilter, frenteFilter, torreFilter]);

  // Cambiar etapas o frentes poda lo que ya no está disponible en los niveles de abajo.
  const opcionesCascada = useMemo(
    () => ({ frentesDisponibles, frentesPorEtapa, torresPorFrente, torresPorEtapaFrente }),
    [frentesDisponibles, frentesPorEtapa, torresPorFrente, torresPorEtapaFrente],
  );
  const actualizarCascada = useCallback((campo, valor) => {
    const sel = podarSeleccion(opcionesCascada, { etapa: etapaFilter, frente: frenteFilter, torre: torreFilter, [campo]: valor });
    setEtapaFilter(sel.etapa);
    setFrenteFilter(sel.frente);
    setTorreFilter(sel.torre);
  }, [opcionesCascada, etapaFilter, frenteFilter, torreFilter]);

  const frenteOptions = frentesDisponiblesCascada(opcionesCascada, etapaFilter);
  const torreOptions = torresDisponibles(opcionesCascada, etapaFilter, frenteFilter);
  const hayFiltrosUbicacion = etapaFilter.length > 0 || frenteFilter.length > 0 || torreFilter.length > 0;
  const limpiarFiltrosUbicacion = () => { setEtapaFilter([]); setFrenteFilter([]); setTorreFilter([]); };

  // Meses y días de la gráfica: los del plan de pagos de Zoho (esperado) más los de los pagos de la fiducia (recaudado),
  // porque los negocios sin plan solo aportan recaudado.
  const mesesSerie = useMemo(
    () => [...new Set([...(planRecaudo?.meses ?? []), ...Object.keys(planRecaudo?.recaudoFiducia?.meses ?? {})])].sort(),
    [planRecaudo]
  );
  const diasSerie = useMemo(
    () => [...new Set([...(planRecaudo?.dias ?? []), ...Object.keys(planRecaudo?.recaudoFiducia?.dias ?? {})])].sort(),
    [planRecaudo]
  );
  // Qué parte del recaudo de la fiducia muestra cada vista: todo, la cuota inicial o el crédito (como el Consolidado).
  const claveRecaudo = filtroPorcentaje === 'inicial' ? 'cuotaInicial' : filtroPorcentaje === 'contraentrega' ? 'credito' : 'total';
  // Esperado y por recaudar siguen siendo los del plan; el recaudado es el de la fiducia.
  const conRecaudoFiducia = (planSerie, fiduciaSerie, claves) => Object.fromEntries(claves.map((k) => [k, {
    esperado: planSerie?.[k]?.esperado ?? 0,
    porRecaudar: planSerie?.[k]?.porRecaudar ?? 0,
    recaudado: fiduciaSerie?.[k]?.[claveRecaudo] ?? 0,
  }]));

  const aniosDisponibles = useMemo(() => {
    const anios = new Set(mesesSerie.map((m) => Number(m.slice(0, 4))));
    return [...anios].sort((a, b) => a - b);
  }, [mesesSerie]);

  const granularidadTendencia = rangoTendencia === 'ultimoMes' ? 'dia' : rangoTendencia === 'ultimoSemestre' ? 'quincena' : 'mes';

  const mesesTendencia = useMemo(() => {
    const listaMeses = mesesSerie;
    if (rangoTendencia === 'anio') return listaMeses.filter((m) => m.startsWith(`${anioSeleccionado}-`));
    const opt = RANGOS_TENDENCIA.find((r) => r.key === rangoTendencia);
    if (!opt?.meses) return listaMeses;
    const desde = restarMeses(mesKeyDeHoy(), opt.meses - 1);
    const hasta = mesKeyDeHoy();
    return listaMeses.filter((m) => m >= desde && m <= hasta);
  }, [mesesSerie, rangoTendencia, anioSeleccionado]);

  const diasTendencia = useMemo(() => {
    if (granularidadTendencia !== 'dia') return [];
    const hasta = diaKeyDeHoy();
    const desde = restarDias(hasta, 29);
    return diasSerie.filter((d) => d >= desde && d <= hasta);
  }, [diasSerie, granularidadTendencia]);

  const quincenas = useMemo(() => {
    if (granularidadTendencia !== 'quincena') return [];
    const hasta = diaKeyDeHoy();
    const desdeMes = restarMeses(mesKeyDeHoy(), 5);
    const buckets = [];
    for (const m of mesesEntre(desdeMes, mesKeyDeHoy())) {
      const q1desde = `${m}-01`;
      const q1hastaCalendario = `${m}-15`;
      if (q1desde <= hasta) buckets.push({ key: q1desde, desde: q1desde, hasta: q1hastaCalendario < hasta ? q1hastaCalendario : hasta });
      const q2desde = `${m}-16`;
      const q2hastaCalendario = finDeMes(m);
      if (q2desde <= hasta) buckets.push({ key: q2desde, desde: q2desde, hasta: q2hastaCalendario < hasta ? q2hastaCalendario : hasta });
    }
    return buckets;
  }, [granularidadTendencia]);

  const totalesQuincena = useMemo(() => {
    if (granularidadTendencia !== 'quincena' || quincenas.length === 0) return {};
    const fuente = filtroPorcentaje === 'inicial' ? planRecaudo?.totalesDiaInicial : filtroPorcentaje === 'contraentrega' ? planRecaudo?.totalesDiaContraentrega : planRecaudo?.totalesDia;
    const out = {};
    for (const q of quincenas) {
      let esperado = 0, recaudado = 0, porRecaudar = 0;
      for (const d of diasSerie) {
        if (d >= q.desde && d <= q.hasta) {
          esperado += fuente?.[d]?.esperado ?? 0;
          recaudado += planRecaudo?.recaudoFiducia?.dias?.[d]?.[claveRecaudo] ?? 0;
          porRecaudar += fuente?.[d]?.porRecaudar ?? 0;
        }
      }
      out[q.key] = { esperado, recaudado, porRecaudar };
    }
    return out;
  }, [planRecaudo, quincenas, filtroPorcentaje, granularidadTendencia, diasSerie, claveRecaudo]);

  const puntosTendencia = granularidadTendencia === 'dia' ? diasTendencia : granularidadTendencia === 'quincena' ? quincenas.map((q) => q.key) : mesesTendencia;

  const totalesElegidos = useMemo(() => {
    if (granularidadTendencia === 'quincena') return totalesQuincena;
    if (granularidadTendencia === 'dia') {
      const plan = filtroPorcentaje === 'inicial' ? planRecaudo?.totalesDiaInicial : filtroPorcentaje === 'contraentrega' ? planRecaudo?.totalesDiaContraentrega : planRecaudo?.totalesDia;
      return conRecaudoFiducia(plan, planRecaudo?.recaudoFiducia?.dias, diasSerie);
    }
    const plan = filtroPorcentaje === 'inicial' ? planRecaudo?.totalesInicial : filtroPorcentaje === 'contraentrega' ? planRecaudo?.totalesContraentrega : planRecaudo?.totales;
    return conRecaudoFiducia(plan, planRecaudo?.recaudoFiducia?.meses, mesesSerie);
  }, [planRecaudo, filtroPorcentaje, granularidadTendencia, totalesQuincena, diasSerie, mesesSerie, claveRecaudo]);

  const kpisActuales = useMemo(() => {
    const t = planRecaudo?.totalesColumnasFijas;
    if (!t) return null;
    // Total / Cuota inicial / Crédito: los mismos valores de la fiducia del Consolidado (el backend los calcula con la
    // misma función), a la fecha y con los filtros de etapa, frente y torre.
    return {
      cuotasEnMora: t.cuotasEnMora, montoEnMora: t.montoEnMora, valorDisponible: t.valorDisponible, cantidadDisponible: t.cantidadDisponible, cuotasEnMoraInicial: t.cuotasEnMoraInicial, montoEnMoraInicial: t.montoEnMoraInicial, valorVendidos: t.valorVendidos, cantidadVendidos: t.cantidadVendidos,
      totalidad100: t.ventasFiducia, recaudado100: t.recaudadoFiducia, porRecaudar100: t.pendienteFiducia,
      totalidad30: t.cuotasInicialesFiducia, recaudado30: t.recaudadoCuotaInicialFiducia, porRecaudar30: t.pendienteCuotaInicialFiducia,
      totalidad70: t.ventasFiducia - t.cuotasInicialesFiducia, recaudado70: t.recaudadoFiducia - t.recaudadoCuotaInicialFiducia, porRecaudar70: t.pendienteCreditoFiducia,
    };
  }, [planRecaudo]);

  const formatLabelTendencia = granularidadTendencia === 'dia' || granularidadTendencia === 'quincena' ? fmtDia : fmtMes;

  // PDF horizontal del consolidado del mes que se está viendo (nombre: mes del consolidado + fecha de exportación).
  async function handleExportConsolidadoPdf() {
    if (!datos) return;
    setExportandoPdf(true);
    try {
      await exportarConsolidadoPdf({
        datos, columnas: COLUMNAS, grupos: GRUPOS, tonos: TONOS_EXCEL, etiquetaEtapa, comparacion,
        nombreArchivo: nombreArchivoResumen({ proyecto: 'Baía Kristal', contenido: 'Consolidado por etapa', datos, comparacion, extension: 'pdf' }),
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setExportandoPdf(false);
    }
  }

  // Excel del consolidado del mes que se está viendo (mismas columnas, valores y colores que el PDF).
  async function handleExportConsolidadoExcel(detallado) {
    if (!datos) return;
    setExportandoExcel(true);
    try {
      // El detallado (una fila por inmueble): en vivo se calcula; un mes cerrado lo trae si se guardó al cerrarlo (desde dic. 2026).
      const unidades = detallado && (datos.enVivo || datos.tieneDesglose) ? (await getDesgloseConsolidado(datos.enVivo ? undefined : datos.mes)).data.unidades : null;
      await exportarConsolidadoExcel({
        datos, columnas: COLUMNAS, grupos: GRUPOS, tonos: TONOS_EXCEL, etiquetaEtapa, unidades, comparacion,
        nombreArchivo: nombreArchivoResumen({ proyecto: 'Baía Kristal', contenido: unidades?.length ? 'Consolidado detallado por inmueble' : 'Consolidado por etapa', datos, comparacion, extension: 'xlsx' }),
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setExportandoExcel(false);
    }
  }

  return (
    <div className={dashStyles.page}>
      <div className={dashStyles.header}>
        <div className={dashStyles.headerText}>
          <h1 className={dashStyles.title}>Resumen gerencial</h1>
          <p className={dashStyles.subtitle}>Cuánto se ha vendido, cuánto se ha recaudado y cuánto falta en Baía Kristal, con el consolidado mensual que arma Gerencia y la tendencia del recaudo.</p>
        </div>
      </div>

      {error && <div className={dashStyles.formError}>{error}</div>}

      {/* Filtros globales de ubicación -- afectan KPIs y tendencia */}
      <section className={`${t.filtros} ${styles.filtrosFijos}`} aria-label="Filtros de ubicación">
        <div className={t.filtrosFila}>
          {etapasDisponibles.length > 0 && (
            <FiltroCompacto etiqueta="Etapa" activo={etapaFilter.length > 0}>
              <MultiSelect options={etapasDisponibles.map((et) => ({ value: et, label: etiquetaEtapa(et) }))} value={etapaFilter} onChange={(v) => actualizarCascada('etapa', v)} placeholder="Todas" />
            </FiltroCompacto>
          )}
          {frentesDisponibles.length > 0 && (
            <FiltroCompacto etiqueta="Frente" activo={frenteFilter.length > 0}>
              <MultiSelect options={frenteOptions} value={frenteFilter} onChange={(v) => actualizarCascada('frente', v)} placeholder="Todos" />
            </FiltroCompacto>
          )}
          {frenteFilter.length > 0 && torreOptions.length > 0 && (
            <FiltroCompacto etiqueta="Torre" activo={torreFilter.length > 0}>
              <MultiSelect options={torreOptions.map((tr) => ({ value: tr, label: `Torre ${tr}` }))} value={torreFilter} onChange={(v) => setTorreFilter(v)} placeholder="Todas" />
            </FiltroCompacto>
          )}
          {hayFiltrosUbicacion && <button type="button" className={r.limpiar} onClick={limpiarFiltrosUbicacion}>Limpiar filtros</button>}
          <span className={t.filtrosNota}>Etapa, frente y torre filtran los KPIs y la tendencia. El consolidado usa su propio mes.</span>
        </div>
      </section>

      {/* KPIs gerenciales */}
      <KpiMatriz
        titulo="KPIs a la fecha"
        alcance="Filtrados por etapa, frente y torre; no cambian con el periodo. Pasa el cursor por una cifra para ver de dónde sale."
        filas={[
        {
          clave: '100',
          label: 'Total (100%)',
          totalidad: { valor: kpisActuales ? fmtMoney(kpisActuales.totalidad100) : '—', descripcion: "Suma del Valor venta de la fiducia de los negocios vendidos. Es el mismo valor de Valor ventas fiduciaria del Consolidado. Respeta los filtros de etapa, frente y torre, pero no el de periodo." },
          recaudado: { valor: kpisActuales ? fmtMoney(kpisActuales.recaudado100) : '—', descripcion: "Suma del Total pagado de los negocios vendidos, a hoy. Es el mismo valor de Recaudado a la fecha del Consolidado." },
          porRecaudar: { valor: kpisActuales ? fmtMoney(kpisActuales.porRecaudar100) : '—', descripcion: "Valor ventas fiduciaria menos recaudado, etapa por etapa y nunca negativo. Es el mismo valor de Pendiente por recaudar del Consolidado." },
          pct: kpisActuales ? pctRecaudo(kpisActuales.recaudado100, kpisActuales.totalidad100) : null,
          vencidas: { cantidad: kpisActuales ? String(kpisActuales.cuotasEnMora) : '—', monto: kpisActuales ? fmtMoney(kpisActuales.montoEnMora) : null, descripcion: "Cuotas del plan de pagos de Zoho (cuota inicial y saldo contraentrega) de todos los negocios con fecha anterior a hoy que no están pagadas completas. El valor es lo que falta por pagar de ellas." },
        },
        {
          clave: '30',
          label: 'Cuota inicial (30%)',
          totalidad: { valor: kpisActuales ? fmtMoney(kpisActuales.totalidad30) : '—', descripcion: "Suma de la cuota inicial de la fiducia de los negocios vendidos. Es el mismo valor de Valor cuotas iniciales del Consolidado." },
          recaudado: { valor: kpisActuales ? fmtMoney(kpisActuales.recaudado30) : '—', descripcion: "Por cada negocio vendido, lo pagado hasta el valor de su cuota inicial. Es el mismo valor de Recaudado cuota inicial del Consolidado." },
          porRecaudar: { valor: kpisActuales ? fmtMoney(kpisActuales.porRecaudar30) : '—', descripcion: "Valor cuotas iniciales menos recaudado cuota inicial. Es el mismo valor de Cuotas iniciales por recaudar del Consolidado." },
          pct: kpisActuales ? pctRecaudo(kpisActuales.recaudado30, kpisActuales.totalidad30) : null,
          vencidas: { cantidad: kpisActuales ? String(kpisActuales.cuotasEnMoraInicial) : '—', monto: kpisActuales ? fmtMoney(kpisActuales.montoEnMoraInicial) : null, descripcion: "Cuotas de cuota inicial del plan de pagos de Zoho de todos los negocios con fecha anterior a hoy que no están pagadas completas. El valor es lo que falta por pagar de ellas." },
        },
        {
          clave: '70',
          label: 'Crédito (70%)',
          totalidad: { valor: kpisActuales ? fmtMoney(kpisActuales.totalidad70) : '—', descripcion: "Valor ventas fiduciaria menos valor cuotas iniciales: la parte de crédito de los negocios vendidos." },
          recaudado: { valor: kpisActuales ? fmtMoney(kpisActuales.recaudado70) : '—', descripcion: "Parte de lo recaudado que supera la cuota inicial de cada negocio. Es el mismo valor de Recaudado crédito del Consolidado." },
          porRecaudar: { valor: kpisActuales ? fmtMoney(kpisActuales.porRecaudar70) : '—', descripcion: "Pendiente por recaudar menos cuotas iniciales por recaudar. Es el mismo valor de Crédito por recaudar del Consolidado." },
          pct: kpisActuales ? pctRecaudo(kpisActuales.recaudado70, kpisActuales.totalidad70) : null,
          vencidas: null,
        },
        ]}
        inventarioTitulo="Inventario y ventas hoy"
        inventarioNota="Foto de hoy, sin filtro de periodo. Un inmueble es disponible si su estado fiducia (módulo Inmuebles) es LIBRE, y vendido en cualquier otro caso."
        inventario={[
          { label: 'Disponibles', valor: kpisActuales ? fmtMoney(kpisActuales.valorDisponible) : '—', sub: kpisActuales ? `${kpisActuales.cantidadDisponible} unidades` : undefined, descripcion: "Cantidad de inmuebles con estado fiducia LIBRE y suma de su precio unitario (Unit_Price de Zoho), a hoy. Es la misma regla de Unidades disponibles y Valor unidades disponibles del Consolidado." },
          { label: 'Vendidos', valor: kpisActuales ? fmtMoney(kpisActuales.valorVendidos) : '—', sub: kpisActuales ? `${kpisActuales.cantidadVendidos} unidades` : undefined, descripcion: "Cantidad de inmuebles con estado fiducia distinto de LIBRE y suma de su Valor venta de la fiducia, a hoy. Es la misma regla de Unidades vendidas y Valor ventas fiduciaria del Consolidado." },
        ]}
      />

      {/* Consolidado de Cartera por Etapa */}
      <div className={styles.consolidadoCard}>
        <div className={styles.consolidadoCabecera}>
          <div>
            <h2 className={styles.consolidadoTitulo}>
              Consolidado de cartera por etapa
              <InfoTooltip text="Réplica en vivo del Excel “CONSOLIDADO DE CARTERA” que Gerencia arma cada mes. Las unidades y el precio de las disponibles salen del inventario de Zoho; las ventas, cuotas iniciales y pagos, de la fiducia; y la cartera, del plan de pagos de Zoho." />
            </h2>
            <p className={styles.consolidadoSubtitulo}>Réplica en vivo del Excel que Gerencia arma cada mes. Cifras en miles de millones de pesos. No cambia con los filtros de arriba; pasa el cursor sobre ⓘ para ver cómo se calcula cada columna.</p>
          </div>
          <div className={styles.consolidadoControles}>
            <div className={styles.selectorMes}>
              <label className={styles.selectorMesEtiqueta} htmlFor="consolidado-mes">Mes</label>
              <CampoMes
                id="consolidado-mes"
                value={mes}
                onChange={setMes}
                disponibles={new Set(meses.map((m) => m.mes))}
                etiqueta={(v) => meses.find((m) => m.mes === v)?.etiqueta ?? etiquetaMesLarga(v)}
              />
            </div>
            <label className={styles.compararCheck} title={mesAnterior ? undefined : 'No hay un mes anterior guardado para comparar.'}>
              <input type="checkbox" checked={comparar && !!mesAnterior} disabled={!mesAnterior} onChange={(e) => setComparar(e.target.checked)} />
              Comparar con {mesAnterior ? etiquetaMes(mesAnterior) : 'mes anterior'}
            </label>
            {datos?.enVivo && <Badge variant="info">En vivo</Badge>}
            <SyncModoButton
              opciones={FORMATOS_EXPORTAR_BAIA}
              modo={formatoExport}
              onModo={setFormatoExport}
              onEjecutar={(fmt) => {
                if (fmt === 'pdf') return handleExportConsolidadoPdf();
                if (fmt === 'xlsx-detalle' && !datos?.enVivo && !datos?.tieneDesglose) return setError('Este mes no tiene detallado guardado: el detallado de los meses cerrados existe desde diciembre de 2026 (los anteriores solo guardaron los totales).');
                return handleExportConsolidadoExcel(fmt === 'xlsx-detalle');
              }}
              disabled={!datos || exportandoExcel || exportandoPdf}
              Icono={Download}
              ariaLabelFlecha="Elegir formato de exportación"
              ejecutarAlElegir
            />
          </div>
        </div>
        <ConsolidadoCarteraEtapa data={datos} comparacion={comparacion} />
        <p className={styles.avisoMeses}>{meses.length <= 1 ? 'Todavía no hay meses cerrados para navegar: se guarda una foto automáticamente al cierre de cada mes.' : 'Los meses cerrados guardan una foto de los totales por etapa. El Excel detallado por negocio existe para el mes en vivo y para los meses cerrados desde diciembre de 2026.'}</p>
      </div>

      {/* Tendencia: plan de pagos vs. recaudo real */}
      <div className={enfocado ? styles.tendenciaEnfocada : styles.tendenciaCard}>
        <div className={styles.tendenciaHeader}>
          <div className={styles.tendenciaHeaderTop}>
            <h2 className={styles.tendenciaTitulo}>
              Plan de pagos vs. recaudo: tendencia
              <InfoTooltip text="Compara lo esperado según el plan de pagos de Zoho (por la fecha de cada cuota) contra lo recaudado según la fiducia (pagos de los negocios vendidos, por la fecha del pago). Las vistas Cuota inicial y Crédito reparten el recaudo igual que el Consolidado: lo pagado cubre primero la cuota inicial. Los negocios sin plan de pagos solo aportan recaudado. Incluye periodos futuros del plan." />
            </h2>
            <div className={styles.tendenciaHeaderAcciones}>
              {resumenStats && (
                <span className={styles.tendenciaStats}>
                  Recaudado en el año <InfoTooltip text="Suma de lo recaudado en los meses del año actual: pagos de la fiducia de los negocios vendidos, por la fecha del pago. No cambia con los filtros de periodo ni de ubicación." /><strong>{fmtMoney(resumenStats.recaudoAnio)}</strong>
                  <span className={styles.puntoSep}>·</span>
                  Separaciones este mes <InfoTooltip text="Cantidad de oportunidades de Zoho cuya fecha de Pago de separación cae dentro del mes actual." /><strong>{resumenStats.separacionesMes}</strong>
                </span>
              )}
              <Button variant="secondary" onClick={toggleEnfocado}>
                {enfocado ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                {enfocado ? 'Salir de pantalla completa' : 'Pantalla completa'}
              </Button>
            </div>
          </div>
          <div className={styles.tendenciaPeriodoActual}>
            <span className={styles.filtroLabel}>Periodo</span>
            <div className={dashStyles.toggleGroup}>
              {RANGOS_TENDENCIA.map((r) => (
                <button key={r.key} type="button" className={`${dashStyles.toggleButton} ${rangoTendencia === r.key ? dashStyles.toggleButtonActive : ''}`} onClick={() => setRangoTendencia(r.key)}>
                  {r.label}
                </button>
              ))}
            </div>
            {aniosDisponibles.length > 0 && (
              <SelectorAnio
                anios={aniosDisponibles}
                value={anioSeleccionado}
                activo={rangoTendencia === 'anio'}
                onSeleccionar={(a) => { setAnioSeleccionado(a); setRangoTendencia('anio'); }}
              />
            )}
          </div>
          <div className={styles.leyendaFila}>
          <div className={styles.tendenciaControles}>
          <div className={dashStyles.toggleGroup}>
            {FILTROS_PORCENTAJE.map((f) => (
              <button key={f.key} type="button" className={`${dashStyles.toggleButton} ${filtroPorcentaje === f.key ? dashStyles.toggleButtonActive : ''}`} onClick={() => setFiltroPorcentaje(f.key)}>
                {f.label}
              </button>
            ))}
          </div>
          <div className={dashStyles.toggleGroup}>
            {VISTAS_LINEA.map((v) => (
              <button key={v.key} type="button" className={`${dashStyles.toggleButton} ${vistaLinea === v.key ? dashStyles.toggleButtonActive : ''}`} onClick={() => setVistaLinea(v.key)}>
                {v.label}
              </button>
            ))}
          </div>
          </div>
          </div>
        </div>

        <EsperadoRecaudadoChart
          meses={puntosTendencia}
          totales={totalesElegidos}
          formatLabel={formatLabelTendencia}
          unidadPeriodo={granularidadTendencia === 'dia' ? 'día' : granularidadTendencia === 'quincena' ? 'quincena' : 'mes'}
          altura={300}
          vista={vistaLinea}
          fill={enfocado}
        />
      </div>
    </div>
  );
}

