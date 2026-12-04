// Barras agrupadas "Proyectado vs. recaudado por mes" del Dashboard (Baía Kristal y Oliv, rediseño 2026-12-03). Usa los
// totales mensuales que ya trae GET .../dashboard-recaudo (`totales`, `totalesInicial` o `totalesContraentrega` según el
// filtro Plan), sin pedir nada nuevo. `vista` ('ambos' | 'esperado' | 'recaudado') oculta una de las dos series.
import Chart from 'react-apexcharts';
import { CHART_AXIS_TEXT, CHART_GRID, DATA_INK_ACTIVE } from './palette.js';
import { usePrefersReducedMotion } from './usePrefersReducedMotion.js';
import styles from '../Dashboard.module.css';

const MESES_ABREV = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const etiquetaMes = (mes) => `${MESES_ABREV[Number(mes.slice(5, 7)) - 1]} ${mes.slice(2, 4)}`;

// Eje en millones: "$75M", "$1.250M".
function millones(v) {
  return `$${Math.round(v / 1_000_000).toLocaleString('es-CO')}M`;
}

const formatoCompleto = (v) => new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v);

// Azul claro del proyectado (el mismo tono de la leyenda del mockup).
export const COLOR_PROYECTADO = '#A4BCFD';
export const COLOR_RECAUDADO = DATA_INK_ACTIVE;

export function ProyectadoRecaudadoBarras({ meses, totales, vista = 'ambos', altura = 280 }) {
  const reducedMotion = usePrefersReducedMotion();
  const series = [];
  const colors = [];
  if (vista !== 'recaudado') {
    series.push({ name: 'Proyectado', data: meses.map((m) => Math.round(totales?.[m]?.esperado ?? 0)) });
    colors.push(COLOR_PROYECTADO);
  }
  if (vista !== 'esperado') {
    series.push({ name: 'Recaudado', data: meses.map((m) => Math.round(totales?.[m]?.recaudado ?? 0)) });
    colors.push(COLOR_RECAUDADO);
  }

  const resumen = meses
    .map((m) => `${etiquetaMes(m)}: proyectado ${millones(totales?.[m]?.esperado ?? 0)}, recaudado ${millones(totales?.[m]?.recaudado ?? 0)}`)
    .join('; ');

  const options = {
    chart: { type: 'bar', toolbar: { show: false }, animations: { enabled: !reducedMotion }, fontFamily: 'inherit' },
    colors,
    plotOptions: { bar: { columnWidth: meses.length > 8 ? '62%' : '42%', borderRadius: 3, borderRadiusApplication: 'end' } },
    stroke: { show: true, width: 4, colors: ['transparent'] },
    dataLabels: { enabled: false },
    legend: { show: false },
    xaxis: {
      categories: meses.map(etiquetaMes),
      labels: { style: { colors: CHART_AXIS_TEXT, fontSize: '12px' } },
      axisBorder: { show: false },
      axisTicks: { show: false },
    },
    yaxis: { labels: { style: { colors: CHART_AXIS_TEXT, fontSize: '12px' }, formatter: millones } },
    grid: { borderColor: CHART_GRID, strokeDashArray: 0, xaxis: { lines: { show: false } } },
    tooltip: { theme: 'light', y: { formatter: formatoCompleto } },
  };

  if (meses.length === 0) return null;
  return (
    <>
      <p className={styles.srOnly}>{`Proyectado contra recaudado por mes: ${resumen}`}</p>
      <Chart options={options} series={series} type="bar" height={altura} />
    </>
  );
}
