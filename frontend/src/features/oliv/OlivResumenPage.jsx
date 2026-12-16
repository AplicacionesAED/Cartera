// Resumen Gerencial de Oliv (Jefe Gabriel, 2026-09-25: "la idea es que sea
// como en Baía Kristal, tal cual") -- puerto de
// resumen/ResumenPage.jsx, con las mismas piezas (KPIs, tendencia
// ApexCharts, Consolidado de Cartera exportable a Excel, cierre de mes
// admin, footer de sync) y las mismas 2 adaptaciones reales que el backend
// (ver olivResumen.service.js):
//   - Sin jerarquía Etapa->Frente->Torre -- los filtros de ubicación son
//     Torre + Estado del inmueble, planos, sin cascada entre sí (decisión
//     confirmada con el usuario).
//   - "Consolidado de Cartera por TORRE", no por Etapa -- mismas 3 secciones
//     de color (Cifras generales/Recaudado/Por recaudar), columnas
//     adaptadas a lo que Oliv realmente tiene (sin distinción Vendidas-Fidu
//     vs Vendidas-CRM, que no existe acá).
// El resto (EsperadoRecaudadoChart, useModoEnfocado, exportar Excel con
// ExcelJS, KpiMatriz) se REUSA tal cual de Baía Kristal -- mismos
// componentes/estilos compartidos, cross-import ya es un patrón establecido
// en los módulos de Oliv (ej. OlivEncargosListPage.jsx reusa
// fiducia/EncargosListPage.module.css).
import { useCallback, useEffect, useMemo, useState } from 'react';
import ExcelJS from 'exceljs';
import { Maximize2, Minimize2, Download } from 'lucide-react';
import { CampoMes } from '../../components/ui/CampoMes.jsx';
import { etiquetaMesLarga } from '../../components/ui/SelectorMes.jsx';
import { SelectorAnio } from '../../components/ui/SelectorAnio.jsx';
import { MultiSelect } from '../../components/ui/MultiSelect.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { SyncModoButton } from '../../components/SyncModoButton.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { InfoTooltip } from '../../components/ui/InfoTooltip.jsx';
import { useEstadoRetorno } from '../../hooks/useEstadoRetorno.js';
import { useModoEnfocado } from '../../hooks/useModoEnfocado.js';
import {
  getMesesResumenOliv, getResumenTorresOliv,
  getDashboardRecaudoOliv, getResumenStatsOliv, getDesgloseConsolidadoOliv,
} from '../../api/olivResumen.js';
import { exportarConsolidadoExcel } from '../resumen/consolidadoExcel.js';
import { EsperadoRecaudadoChart, fmtDia, fmtMes } from '../dashboard/charts/EsperadoRecaudadoChart.jsx';
import { KpiMatriz } from '../resumen/KpiMatriz.jsx';
import { FiltroCompacto } from '../dashboard/Tablero.jsx';
import t from '../dashboard/Tablero.module.css';
import r from '../../components/ui/Registro.module.css';
import { SeccionCarteraOliv } from './SeccionCarteraOliv.jsx';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { exportarConsolidadoPdf } from '../resumen/consolidadoPdf.js';
import { nombreArchivoResumen } from '../resumen/nombreArchivo.js';
import dashStyles from '../dashboard/Dashboard.module.css';
import styles from '../resumen/ResumenPage.module.css';
import { useVistaEnUrl } from '../../hooks/useVistaEnUrl';

function fmtMoney(v) {
  if (v == null) return '—';
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v);
}

// ── Fechas: portadas tal cual de ResumenPage.jsx (Baía Kristal) ────────────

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
  { key: 'inicial', label: 'Cuota inicial (30%)' },
  { key: 'contraentrega', label: 'Saldo final (70%)' },
];
const VISTAS_LINEA = [
  { key: 'ambos', label: 'Ambos' },
  { key: 'mensual', label: 'Mensual' },
  { key: 'acumulado', label: 'Acumulado' },
];

// ── Consolidado de Cartera por Torre: mismo patrón visual que
// ConsolidadoCarteraEtapa (Baía Kristal), columnas adaptadas a lo que Oliv
// realmente tiene (sin distinción Vendidas-Fidu vs Vendidas-CRM). ─────────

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

// Formatos de exportación del Consolidado por Torre: Excel, detallado por inmueble y PDF.
const FORMATOS_EXPORTAR_OLIV = [
  { value: 'xlsx', label: 'Exportar Excel', descripcion: 'Hoja de cálculo (.xlsx) con las mismas columnas y valores que ves en pantalla.' },
  { value: 'xlsx-detalle', label: 'Descargar detallado Excel', descripcion: 'Una sola hoja con cada torre y debajo sus inmuebles (con referencia de recaudo). En el mes en vivo y en los meses cerrados desde diciembre de 2026.' },
  { value: 'pdf', label: 'Exportar PDF', descripcion: 'Documento horizontal (A4) listo para compartir o imprimir.' },
];

const NOTA_CARTERA_5D ='Cuotas de la Cuota Inicial con más de 5 días de atraso, sobre lo esperado a la fecha -- mismo criterio de mora activa usado en el resto del sistema.';

const GRUPOS_BASE = [
  { label: 'Cifras generales', tono: 'info' },
  { label: 'Recaudado', tono: 'success' },
  { label: 'Por recaudar', tono: 'warning' },
];
const COLUMNAS = [
  { key: 'uniTotales', grupo: 0, label: 'UNI TOTALES', render: (t) => formatInt(t.uniTotales) },
  { key: 'uniVendidas', grupo: 0, label: 'UNIDADES VENDIDAS', render: (t) => formatInt(t.uniVendidas) },
  { key: 'uniDisponible', grupo: 0, label: 'UNIDADES DISPONIBLE', render: (t) => formatInt(t.uniDisponible) },
  { key: 'valorTotalVenta', grupo: 0, label: 'VALOR TOTAL VENTA (VENDIDAS+DISPONIBLES)', render: (t) => formatMM(t.valorTotalVenta) },
  { key: 'valorTotalVentas', grupo: 0, label: 'VALOR TOTAL VENTAS', render: (t) => formatMM(t.valorTotalVentas) },
  { key: 'valorCuotasIniciales', grupo: 0, label: 'VALOR CUOTAS INICIALES', render: (t) => formatMM(t.valorCuotasIniciales) },
  { key: 'valorTotalUnidadesDisponibles', grupo: 0, label: 'VALOR($) UNIDADES DISPONIBLES', render: (t) => formatMM(t.valorTotalUnidadesDisponibles) },
  { key: 'recaudoReal', grupo: 1, label: 'VR. TOTAL RECAUDADO A LA FECHA', render: (t) => formatMM(t.recaudoReal) },
  { key: 'pctRecaudoSobreVentasFiduciaria', grupo: 1, label: '% RECAUDO / VENTAS', render: (t) => formatPct(t.pctRecaudoSobreVentasFiduciaria) },
  { key: 'pctRecaudoSobreCuotaInicial', grupo: 1, label: '% RECAUDO / CUOTA INICIAL', render: (t) => formatPct(t.pctRecaudoSobreCuotaInicial) },
  { key: 'carteraMas5Dias', grupo: 1, label: 'CARTERA > 5 DÍAS', nota: NOTA_CARTERA_5D, render: (t) => formatMM(t.carteraMas5Dias) },
  { key: 'pctCarteraMas5Dias', grupo: 1, label: '% CARTERA > 5 DÍAS', nota: NOTA_CARTERA_5D, render: (t) => formatPct(t.pctCarteraMas5Dias) },
  { key: 'pendienteTotalFiduciaria', grupo: 2, label: 'PENDIENTE POR RECAUDAR', render: (t) => formatMM(t.pendienteTotalFiduciaria) },
  { key: 'pendienteCuotaInicial', grupo: 2, label: 'CUOTAS INICIALES POR RECAUDAR', render: (t) => formatMM(t.pendienteCuotaInicial) },
  { key: 'pendienteCredito', grupo: 2, label: 'CRÉDITO POR RECAUDAR', render: (t) => formatMM(t.pendienteCredito) },
  { key: 'fechaCorte', grupo: 2, label: 'FECHA DE CORTE INFO', render: (t) => formatFechaCorte(t.fechaCorte) },
];
const GRUPOS = GRUPOS_BASE.map((g, i) => ({ ...g, span: COLUMNAS.filter((c) => c.grupo === i).length }));
const INICIO_DE_GRUPO = new Set(GRUPOS.reduce((acc, g, i) => {
  const prevSpan = GRUPOS.slice(0, i).reduce((s, x) => s + x.span, 0);
  acc.push(COLUMNAS[prevSpan]?.key);
  return acc;
}, []));

const TONOS_EXCEL = {
  info: { bg: 'FFE8E9FD', ink: 'FF232BED' },
  success: { bg: 'FFDFF3EA', ink: 'FF014145' },
  warning: { bg: 'FFFFF3D6', ink: 'FF8A5A00' },
};
const EXCEL_BORDE_GRUPO = { left: { style: 'medium', color: { argb: 'FFC3CBD6' } } };
const EXCEL_BG_TOTAL = 'FFEEF1F5';

function FilaTorre({ fila, esTotal }) {
  return (
    <tr className={esTotal ? styles.filaTotal : styles.fila}>
      <td className={`${styles.colSticky} ${esTotal ? styles.colStickyTotal : ''}`}>
        {esTotal ? 'TOTAL GENERAL' : fila.torre}
      </td>
      {COLUMNAS.map((col) => {
        const g = GRUPOS[col.grupo];
        return (
          <td key={col.key} className={`${styles.celda} ${styles[`tono-${g.tono}`]} ${INICIO_DE_GRUPO.has(col.key) ? styles.bordeGrupo : ''}`}>
            {col.render(fila)}
          </td>
        );
      })}
    </tr>
  );
}

function ConsolidadoCarteraTorre({ data }) {
  if (data === null) return <p className={dashStyles.loadingState}>Cargando Consolidado de Cartera…</p>;
  if (!data.torres?.length) return <p className={dashStyles.emptyHint}>Sin datos.</p>;

  return (
    <div>
      <p className={styles.consolidadoNota}>
        Las columnas con ⓘ usan un criterio aproximado o recién confirmado.
      </p>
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
              <th className={styles.colSticky}>Torre</th>
              {COLUMNAS.map((col) => {
                const g = GRUPOS[col.grupo];
                return (
                  <th key={col.key} title={col.label} className={`${styles.colHeader} ${styles[`tono-${g.tono}`]} ${INICIO_DE_GRUPO.has(col.key) ? styles.bordeGrupo : ''}`}>
                    {col.label}
                    {col.nota && <InfoTooltip text={col.nota} />}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {data.torres.map((fila) => <FilaTorre key={fila.torre} fila={fila} />)}
            <FilaTorre fila={data.total} esTotal />
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Página principal ────────────────────────────────────────────────────

// Porcentaje recaudado (0-100) sobre la totalidad; null si no hay totalidad.
const pctRecaudo = (recaudado, totalidad) => (totalidad > 0 ? (recaudado / totalidad) * 100 : null);

export function OlivResumenPage() {

  // Consolidado de Cartera por Torre (navegable mes a mes)
  const [meses, setMeses] = useState([]);
  const [mes, setMes] = useEstadoRetorno('oliv-resumen:mes', '');
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);
  const [exportandoConsolidado, setExportandoConsolidado] = useState(false);
  const [vistaInferior, setVistaInferior] = useVistaEnUrl(['informe', 'graficas'], 'informe'); // 'informe' (tabla) | 'graficas'
  const [formatoExport, setFormatoExport] = useState('xlsx');
  const [exportandoPdf, setExportandoPdf] = useState(false);

  // KPIs + tendencia (mismo backend que alimentaría un futuro "Dashboard
  // Plan vs. Recaudo" de Oliv, si llega a existir)
  const [planRecaudo, setPlanRecaudo] = useState(null);
  const [resumenStats, setResumenStats] = useState(null);
  const [rangoTendencia, setRangoTendencia] = useEstadoRetorno('oliv-resumen:rango', 'total');
  const [anioSeleccionado, setAnioSeleccionado] = useState(new Date().getFullYear());
  const [filtroPorcentaje, setFiltroPorcentaje] = useEstadoRetorno('oliv-resumen:filtroPorcentaje', 'ambos');
  const [vistaLinea, setVistaLinea] = useEstadoRetorno('oliv-resumen:vistaLinea', 'ambos');
  const [enfocado, toggleEnfocado] = useModoEnfocado();

  // Sin jerarquía Etapa->Frente->Torre (Oliv es un solo proyecto) -- Torre y
  // Estado del inmueble son filtros planos, sin cascada entre sí.
  const [torreFilter, setTorreFilter] = useState([]);
  const [estadoInmuebleFilter, setEstadoInmuebleFilter] = useState([]);
  const [torresDisponibles, setTorresDisponibles] = useState([]);
  const [estadosInmuebleDisponibles, setEstadosInmuebleDisponibles] = useState([]);

  useEffect(() => {
    getMesesResumenOliv().then((res) => {
      setMeses(res.data);
      setMes((prev) => (prev && res.data.some((m) => m.mes === prev) ? prev : res.data.find((m) => m.enVivo)?.mes ?? res.data[res.data.length - 1]?.mes ?? ''));
    });
    getResumenStatsOliv().then((res) => setResumenStats(res.data)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mes) return;
    setDatos(null);
    getResumenTorresOliv(mes).then((res) => setDatos(res.data)).catch((err) => setError(err.message));
  }, [mes]);

  useEffect(() => {
    let vigente = true;
    getDashboardRecaudoOliv({ torre: torreFilter, estadoInmueble: estadoInmuebleFilter, page: 1, limit: 1 })
      .then((res) => {
        if (!vigente) return;
        setPlanRecaudo(res.data);
        setTorresDisponibles(res.data.torresDisponibles ?? []);
        setEstadosInmuebleDisponibles(res.data.estadosInmuebleDisponibles ?? []);
      });
    return () => { vigente = false; };
  }, [torreFilter, estadoInmuebleFilter]);

  const hayFiltrosUbicacion = torreFilter.length > 0 || estadoInmuebleFilter.length > 0;
  const limpiarFiltrosUbicacion = useCallback(() => { setTorreFilter([]); setEstadoInmuebleFilter([]); }, []);

  const aniosDisponibles = useMemo(() => {
    const anios = new Set((planRecaudo?.meses ?? []).map((m) => Number(m.slice(0, 4))));
    return [...anios].sort((a, b) => a - b);
  }, [planRecaudo]);

  const granularidadTendencia = rangoTendencia === 'ultimoMes' ? 'dia' : rangoTendencia === 'ultimoSemestre' ? 'quincena' : 'mes';

  const mesesTendencia = useMemo(() => {
    const listaMeses = planRecaudo?.meses ?? [];
    if (rangoTendencia === 'anio') return listaMeses.filter((m) => m.startsWith(`${anioSeleccionado}-`));
    const opt = RANGOS_TENDENCIA.find((r) => r.key === rangoTendencia);
    if (!opt?.meses) return listaMeses;
    const desde = restarMeses(mesKeyDeHoy(), opt.meses - 1);
    const hasta = mesKeyDeHoy();
    return listaMeses.filter((m) => m >= desde && m <= hasta);
  }, [planRecaudo, rangoTendencia, anioSeleccionado]);

  const diasTendencia = useMemo(() => {
    if (granularidadTendencia !== 'dia') return [];
    const dias = planRecaudo?.dias ?? [];
    const hasta = diaKeyDeHoy();
    const desde = restarDias(hasta, 29);
    return dias.filter((d) => d >= desde && d <= hasta);
  }, [planRecaudo, granularidadTendencia]);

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
    const dias = planRecaudo?.dias ?? [];
    const out = {};
    for (const q of quincenas) {
      let esperado = 0, recaudado = 0, porRecaudar = 0;
      for (const d of dias) {
        if (d >= q.desde && d <= q.hasta) {
          esperado += fuente?.[d]?.esperado ?? 0;
          recaudado += fuente?.[d]?.recaudado ?? 0;
          porRecaudar += fuente?.[d]?.porRecaudar ?? 0;
        }
      }
      out[q.key] = { esperado, recaudado, porRecaudar };
    }
    return out;
  }, [planRecaudo, quincenas, filtroPorcentaje, granularidadTendencia]);

  const puntosTendencia = granularidadTendencia === 'dia' ? diasTendencia : granularidadTendencia === 'quincena' ? quincenas.map((q) => q.key) : mesesTendencia;

  const totalesElegidos = useMemo(() => {
    if (granularidadTendencia === 'quincena') return totalesQuincena;
    if (granularidadTendencia === 'dia') {
      if (filtroPorcentaje === 'inicial') return planRecaudo?.totalesDiaInicial ?? {};
      if (filtroPorcentaje === 'contraentrega') return planRecaudo?.totalesDiaContraentrega ?? {};
      return planRecaudo?.totalesDia ?? {};
    }
    if (filtroPorcentaje === 'inicial') return planRecaudo?.totalesInicial ?? {};
    if (filtroPorcentaje === 'contraentrega') return planRecaudo?.totalesContraentrega ?? {};
    return planRecaudo?.totales ?? {};
  }, [planRecaudo, filtroPorcentaje, granularidadTendencia, totalesQuincena]);

  const kpisRecaudo = useMemo(() => {
    const sumarVentana = (fuenteDia, fuenteMes) => {
      let esperado = 0, recaudado = 0;
      if (granularidadTendencia === 'mes') {
        for (const m of mesesTendencia) {
          const t = fuenteMes?.[m];
          esperado += t?.esperado ?? 0;
          recaudado += t?.recaudado ?? 0;
        }
      } else {
        const dias = granularidadTendencia === 'dia' ? diasTendencia : (quincenas.length > 0 ? (planRecaudo?.dias ?? []).filter((d) => d >= quincenas[0].desde && d <= quincenas[quincenas.length - 1].hasta) : []);
        for (const d of dias) {
          const t = fuenteDia?.[d];
          esperado += t?.esperado ?? 0;
          recaudado += t?.recaudado ?? 0;
        }
      }
      return { esperado, recaudado };
    };
    if (!planRecaudo) return null;
    const total = sumarVentana(planRecaudo.totalesDia, planRecaudo.totales);
    const inicial = sumarVentana(planRecaudo.totalesDiaInicial, planRecaudo.totalesInicial);
    const contraentrega = sumarVentana(planRecaudo.totalesDiaContraentrega, planRecaudo.totalesContraentrega);
    return {
      totalidad100: total.esperado, recaudado100: total.recaudado, porRecaudar100: Math.max(0, total.esperado - total.recaudado),
      totalidad30: inicial.esperado, recaudado30: inicial.recaudado, porRecaudar30: Math.max(0, inicial.esperado - inicial.recaudado),
      totalidad70: contraentrega.esperado, recaudado70: contraentrega.recaudado, pendienteContraentrega: Math.max(0, contraentrega.esperado - contraentrega.recaudado),
    };
  }, [planRecaudo, granularidadTendencia, mesesTendencia, diasTendencia, quincenas]);

  const kpisActuales = useMemo(() => {
    const t = planRecaudo?.totalesColumnasFijas;
    if (!t) return null;
    return { cuotasEnMora: t.cuotasEnMora, montoEnMora: t.montoEnMora, valorDisponible: t.valorDisponible, cantidadDisponible: t.cantidadDisponible, cuotasEnMoraInicial: t.cuotasEnMoraInicial, montoEnMoraInicial: t.montoEnMoraInicial, valorVendidos: t.valorVendidos, cantidadVendidos: t.cantidadVendidos };
  }, [planRecaudo]);

  const labelVentana = rangoTendencia === 'anio' ? `Año ${anioSeleccionado}` : (RANGOS_TENDENCIA.find((r) => r.key === rangoTendencia)?.label ?? '');
  const formatLabelTendencia = granularidadTendencia === 'dia' || granularidadTendencia === 'quincena' ? fmtDia : fmtMes;

  // PDF horizontal del consolidado por torre del mes que se está viendo (mismo formato que el de Baía Kristal).
  async function handleExportConsolidadoPdf() {
    if (!datos) return;
    setExportandoPdf(true);
    try {
      await exportarConsolidadoPdf({
        datos, columnas: COLUMNAS, grupos: GRUPOS, tonos: TONOS_EXCEL,
        titulo: 'Consolidado de Cartera por Torre — Oliv',
        encabezadoPrimera: 'TORRE',
        filasDatos: datos.torres,
        etiquetaFila: (fila) => fila.torre,
        nota: 'Consolidado de cartera de Oliv calculado sobre la conciliación real de sus negocios.',
        nombreArchivo: nombreArchivoResumen({ proyecto: 'Oliv', contenido: 'Consolidado por torre', datos, extension: 'pdf' }),
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setExportandoPdf(false);
    }
  }

  // Detallado: cada torre con sus inmuebles debajo (misma hoja que el detallado de Baía Kristal). En vivo se calcula; un
  // mes cerrado lo trae si se guardó al cerrarlo (desde dic. 2026).
  async function handleExportDetallado() {
    if (!datos) return;
    if (!datos.enVivo && !datos.tieneDesglose) {
      setError('Este mes no tiene detallado guardado: el detallado de los meses cerrados existe desde diciembre de 2026 (los anteriores solo guardaron los totales).');
      return;
    }
    setExportandoConsolidado(true);
    try {
      const { unidades } = (await getDesgloseConsolidadoOliv(datos.enVivo ? undefined : datos.mes)).data;
      await exportarConsolidadoExcel({
        datos, columnas: COLUMNAS, grupos: GRUPOS, tonos: TONOS_EXCEL,
        encabezadoPrimera: 'TORRE',
        filasDatos: datos.torres,
        etiquetaFila: (fila) => fila.torre,
        nombreArchivo: nombreArchivoResumen({ proyecto: 'Oliv', contenido: unidades?.length ? 'Consolidado detallado por inmueble' : 'Consolidado por torre', datos, extension: 'xlsx' }),
        unidades,
        opcionesDetalle: {
          filasDatos: datos.torres,
          claveFila: 'torre',
          etiquetaFila: (fila) => fila.torre,
          encabezadoPrimera: 'Torre / Inmueble',
          etiquetaInmueble: (u) => u.unidad ?? '',
          clavesExtra: ['diasVencimientoActual'],
        },
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setExportandoConsolidado(false);
    }
  }

  async function handleExportConsolidado() {
    if (!datos) return;
    setExportandoConsolidado(true);
    try {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Consolidado');
      const fillSolida = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

      ws.getColumn(1).width = 16;
      COLUMNAS.forEach((_, i) => { ws.getColumn(i + 2).width = 20; });

      ws.mergeCells(1, 1, 2, 1);
      const torreHeader = ws.getCell(1, 1);
      torreHeader.value = 'TORRE';
      torreHeader.font = { bold: true };
      torreHeader.alignment = { vertical: 'middle', horizontal: 'left' };

      let cursor = 2;
      GRUPOS.forEach((g) => {
        const inicio = cursor;
        const fin = cursor + g.span - 1;
        if (fin > inicio) ws.mergeCells(1, inicio, 1, fin);
        const cell = ws.getCell(1, inicio);
        cell.value = g.label.toUpperCase();
        cell.fill = fillSolida(TONOS_EXCEL[g.tono].bg);
        cell.font = { bold: true, color: { argb: TONOS_EXCEL[g.tono].ink } };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cursor = fin + 1;
      });

      COLUMNAS.forEach((col, i) => {
        const g = GRUPOS[col.grupo];
        const cell = ws.getCell(2, i + 2);
        cell.value = col.label;
        cell.fill = fillSolida(TONOS_EXCEL[g.tono].bg);
        cell.font = { bold: true, color: { argb: TONOS_EXCEL[g.tono].ink }, size: 10 };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        if (INICIO_DE_GRUPO.has(col.key)) cell.border = EXCEL_BORDE_GRUPO;
      });
      ws.getRow(1).height = 20;
      ws.getRow(2).height = 34;

      const filas = [...datos.torres, datos.total];
      filas.forEach((fila, idx) => {
        const esTotal = idx === filas.length - 1;
        const row = ws.getRow(idx + 3);
        const torreCell = row.getCell(1);
        torreCell.value = esTotal ? 'TOTAL GENERAL' : fila.torre;
        torreCell.font = { bold: true };
        if (esTotal) torreCell.fill = fillSolida(EXCEL_BG_TOTAL);

        COLUMNAS.forEach((col, i) => {
          const g = GRUPOS[col.grupo];
          const cell = row.getCell(i + 2);
          cell.value = col.render(fila);
          cell.alignment = { horizontal: 'center' };
          if (esTotal) {
            cell.fill = fillSolida(EXCEL_BG_TOTAL);
            cell.font = { bold: true };
          } else {
            cell.fill = fillSolida(TONOS_EXCEL[g.tono].bg);
            cell.font = { color: { argb: TONOS_EXCEL[g.tono].ink } };
          }
          if (INICIO_DE_GRUPO.has(col.key)) cell.border = EXCEL_BORDE_GRUPO;
        });
      });

      ws.views = [{ state: 'frozen', xSplit: 1, ySplit: 2 }];

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = nombreArchivoResumen({ proyecto: 'Oliv', contenido: 'Consolidado por torre', datos, extension: 'xlsx' });
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    } finally {
      setExportandoConsolidado(false);
    }
  }

  return (
    <div className={dashStyles.page}>
      <div className={dashStyles.header}>
        <div className={dashStyles.headerText}>
          <h1 className={dashStyles.title}>Resumen gerencial</h1>
          <p className={dashStyles.subtitle}>Cuánto se ha vendido, cuánto se ha recaudado y cuánto falta en Oliv, con el consolidado mensual por torre, el informe de ventas y la tendencia del recaudo.</p>
        </div>
      </div>

      {error && <div className={dashStyles.formError}>{error}</div>}

      {/* Filtros globales de ubicación y periodo. Sin cascada (Torre y Estado del inmueble son independientes, Oliv no
          tiene jerarquía Etapa->Frente->Torre). */}
      <section className={`${t.filtros} ${vistaInferior === 'informe' ? '' : styles.filtrosFijos}`} aria-label="Filtros">
        <div className={t.filtrosFila}>
          {torresDisponibles.length > 0 && (
            <FiltroCompacto etiqueta="Torre" activo={torreFilter.length > 0}>
              <MultiSelect options={torresDisponibles} value={torreFilter} onChange={setTorreFilter} placeholder="Todas" />
            </FiltroCompacto>
          )}
          {estadosInmuebleDisponibles.length > 0 && (
            <FiltroCompacto etiqueta="Estado del inmueble" activo={estadoInmuebleFilter.length > 0}>
              <MultiSelect options={estadosInmuebleDisponibles} value={estadoInmuebleFilter} onChange={setEstadoInmuebleFilter} placeholder="Todos" />
            </FiltroCompacto>
          )}
          {hayFiltrosUbicacion && <button type="button" className={r.limpiar} onClick={limpiarFiltrosUbicacion}>Limpiar filtros</button>}
          <span className={t.filtrosNota}>Torre y estado filtran los KPIs, el informe de ventas y la gráfica; el periodo, los KPIs y la gráfica. El consolidado usa su propio mes.</span>
        </div>
        <div className={t.filtrosFila}>
          <span className={styles.filtroLabel}>Periodo</span>
          <div className={dashStyles.toggleGroup}>
            {RANGOS_TENDENCIA.map((x) => (
              <button key={x.key} type="button" className={`${dashStyles.toggleButton} ${rangoTendencia === x.key ? dashStyles.toggleButtonActive : ''}`} onClick={() => setRangoTendencia(x.key)}>
                {x.label}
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
      </section>

      {/* KPIs gerenciales */}
      <KpiMatriz
        titulo={`KPIs · ${labelVentana}`}
        alcance="Filtrados por Torre, Estado del inmueble y periodo. Las cuotas vencidas y el inventario son a la fecha."
        filas={[
        {
          clave: '100',
          label: 'Total (100%)',
          totalidad: { valor: kpisRecaudo ? fmtMoney(kpisRecaudo.totalidad100) : '—', descripcion: `Total esperado de todo el plan de pagos (Cuota Inicial más Saldo), dentro del periodo seleccionado (${labelVentana}).` },
          recaudado: { valor: kpisRecaudo ? fmtMoney(kpisRecaudo.recaudado100) : '—', descripcion: `Todo lo realmente recaudado, sin importar a qué cuota se aplicó, dentro del periodo seleccionado (${labelVentana}).` },
          porRecaudar: { valor: kpisRecaudo ? fmtMoney(kpisRecaudo.porRecaudar100) : '—', descripcion: `Plan de pagos esperado menos lo recaudado real, dentro del periodo seleccionado (${labelVentana}).` },
          pct: kpisRecaudo ? pctRecaudo(kpisRecaudo.recaudado100, kpisRecaudo.totalidad100) : null,
          vencidas: { cantidad: kpisActuales ? String(kpisActuales.cuotasEnMora) : '—', monto: kpisActuales ? fmtMoney(kpisActuales.montoEnMora) : null, descripcion: "Cuotas atrasadas de todo el plan de pagos (Cuota Inicial y Saldo), a hoy -- no cambia con el filtro de periodo." },
        },
        {
          clave: '30',
          label: 'Cuota inicial (30%)',
          totalidad: { valor: kpisRecaudo ? fmtMoney(kpisRecaudo.totalidad30) : '—', descripcion: `Total esperado de la Cuota Inicial según el plan de pagos, dentro del periodo seleccionado (${labelVentana}).` },
          recaudado: { valor: kpisRecaudo ? fmtMoney(kpisRecaudo.recaudado30) : '—', descripcion: `Lo realmente recaudado hacia la Cuota Inicial, dentro del periodo seleccionado (${labelVentana}).` },
          porRecaudar: { valor: kpisRecaudo ? fmtMoney(kpisRecaudo.porRecaudar30) : '—', descripcion: `Cuota Inicial esperada menos lo recaudado real, dentro del periodo seleccionado (${labelVentana}).` },
          pct: kpisRecaudo ? pctRecaudo(kpisRecaudo.recaudado30, kpisRecaudo.totalidad30) : null,
          vencidas: { cantidad: kpisActuales ? String(kpisActuales.cuotasEnMoraInicial) : '—', monto: kpisActuales ? fmtMoney(kpisActuales.montoEnMoraInicial) : null, descripcion: "Cuotas atrasadas SOLO de la Cuota Inicial, a hoy -- no cambia con el filtro de periodo." },
        },
        {
          clave: '70',
          label: 'Saldo final (70%)',
          totalidad: { valor: kpisRecaudo ? fmtMoney(kpisRecaudo.totalidad70) : '—', descripcion: `Total esperado del Saldo final según conciliación, dentro del periodo seleccionado (${labelVentana}).` },
          recaudado: { valor: kpisRecaudo ? fmtMoney(kpisRecaudo.recaudado70) : '—', descripcion: `Lo realmente recaudado hacia el Saldo final, dentro del periodo seleccionado (${labelVentana}).` },
          porRecaudar: { valor: kpisRecaudo ? fmtMoney(kpisRecaudo.pendienteContraentrega) : '—', descripcion: `Saldo final según conciliación, menos lo recaudado real, dentro del periodo seleccionado (${labelVentana}).` },
          pct: kpisRecaudo ? pctRecaudo(kpisRecaudo.recaudado70, kpisRecaudo.totalidad70) : null,
          vencidas: null,
        },
        ]}
        inventarioTitulo="Inventario y ventas hoy"
        inventario={[
          { label: 'Disponibles', valor: kpisActuales ? fmtMoney(kpisActuales.valorDisponible) : '—', sub: kpisActuales ? `${kpisActuales.cantidadDisponible} unidades` : undefined, descripcion: "Valor y cantidad de los inmuebles sin negocio vinculado, a hoy." },
          { label: 'Vendidos', valor: kpisActuales ? fmtMoney(kpisActuales.valorVendidos) : '—', sub: kpisActuales ? `${kpisActuales.cantidadVendidos} unidades` : undefined, descripcion: "Valor y cantidad de los inmuebles con Estado = Vendido, a hoy." },
        ]}
      />

      {/* Consolidado de Cartera por Torre */}
      <div className={styles.consolidadoCard}>
        <div className={styles.consolidadoCabecera}>
        <div>
          <h2 className={styles.consolidadoTitulo}>
            Consolidado de cartera por torre
            <InfoTooltip text="Equivalente Oliv del Excel 'CONSOLIDADO DE CARTERA' de Baía Kristal, agrupado por Torre en vez de por Etapa constructiva." />
          </h2>
          <p className={styles.consolidadoSubtitulo}>Cifras por torre del mes elegido. No cambia con los filtros de arriba.</p>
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
          {datos?.enVivo && <Badge variant="info">En vivo</Badge>}
          <SyncModoButton
            opciones={FORMATOS_EXPORTAR_OLIV}
            modo={formatoExport}
            onModo={setFormatoExport}
            onEjecutar={(fmt) => {
              if (fmt === 'pdf') return handleExportConsolidadoPdf();
              if (fmt === 'xlsx-detalle') return handleExportDetallado();
              return handleExportConsolidado();
            }}
            disabled={!datos || exportandoConsolidado || exportandoPdf}
            Icono={Download}
            ariaLabelFlecha="Elegir formato de exportación"
            ejecutarAlElegir
          />
        </div>
        </div>
        <ConsolidadoCarteraTorre data={datos} />
        {meses.length <= 1 && <p className={styles.avisoMeses}>Todavía no hay meses cerrados para navegar: se guarda una foto automáticamente al cierre de cada mes.</p>}
      </div>

      {/* Informe de ventas (tabla) o gráficas: se elige cuál ver, por defecto la tabla */}
      <Tabs
        ariaLabel="Informe de ventas o gráfica"
        value={vistaInferior}
        onChange={setVistaInferior}
        tabs={[{ key: 'informe', label: 'Informe de ventas' }, { key: 'graficas', label: 'Gráfica' }]}
      />

      {vistaInferior === 'informe' && <SeccionCarteraOliv torre={torreFilter} estadoInmueble={estadoInmuebleFilter} />}

      {vistaInferior === 'graficas' && (
        <>
        {/* Tendencia: plan de pagos vs. recaudo real */}
        <div className={enfocado ? styles.tendenciaEnfocada : styles.tendenciaCard}>
          <div className={styles.tendenciaHeader}>
            <div className={styles.tendenciaHeaderTop}>
              <h2 className={styles.tendenciaTitulo}>
                Plan de pagos vs. recaudo: tendencia
                <InfoTooltip text="Compara, para todo el portafolio de Oliv, cuánto se esperaba recaudar según el plan de pagos contra lo efectivamente recaudado. Incluye periodos futuros del plan." />
              </h2>
              <div className={styles.tendenciaHeaderAcciones}>
                {resumenStats && (
                  <span className={styles.tendenciaStats}>
                    Recaudado en el año <strong>{fmtMoney(resumenStats.recaudoAnio)}</strong>
                    <span className={styles.puntoSep}>·</span>
                    Separaciones este mes <strong>{resumenStats.separacionesMes}</strong>
                  </span>
                )}
                <Button variant="secondary" onClick={toggleEnfocado}>
                  {enfocado ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                  {enfocado ? 'Salir de pantalla completa' : 'Pantalla completa'}
                </Button>
              </div>
            </div>
            <div className={styles.tendenciaPeriodoActual}>
              Periodo: <span className={styles.tendenciaPeriodoBadge}>{labelVentana}</span>
              <span className={styles.tendenciaPeriodoNota}>— cambiar arriba, en "Periodo"</span>
            </div>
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
        </>
      )}
    </div>
  );
}

