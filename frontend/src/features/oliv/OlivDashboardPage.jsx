// Dashboard: Plan de pagos vs. Recaudo -- Oliv (Jefe Gabriel, 2026-09-25:
// "vamos con el módulo Dashboard", mismo pedido "tal cual Baía Kristal" que
// motivó Resumen). Puerto de dashboard/DashboardPage.jsx -- backend YA
// existía completo (olivResumen.service.js#obtenerDashboardRecaudo, GET
// /oliv/resumen/dashboard-recaudo, construido para Resumen y reusado tal
// cual acá, mismo criterio que Baía Kristal comparte un solo endpoint entre
// Dashboard/Cartera en Gestión/Resumen) -- este módulo es 100% de
// presentación.
//
// Únicas 2 adaptaciones reales (mismas que Resumen): sin columnas Etapa/
// Frente (Oliv es un solo proyecto, solo Torre) y sin cascada de filtros --
// Torre + Estado del inmueble son planos e independientes.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, Fragment } from 'react';
import { Link } from 'react-router-dom';
import ExcelJS from 'exceljs';
import { X, Download, Maximize2, Minimize2, Briefcase, Warehouse, ExternalLink, ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react';
import { CampoMes } from '../../components/ui/CampoMes.jsx';
import { MultiSelect } from '../../components/ui/MultiSelect.jsx';
import { ErrorCarga, FilaEstado, VacioSinResultados } from '../../components/estados/index.js';
import { Button } from '../../components/ui/Button.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { useEstadoRetorno } from '../../hooks/useEstadoRetorno.js';
import { useModoEnfocado } from '../../hooks/useModoEnfocado.js';
import { getDashboardRecaudoOliv } from '../../api/olivResumen.js';
import { formatCOP, formatDate } from '../../utils/format.js';
import { Checkbox } from '../../components/ui/Checkbox.jsx';
import { FranjaCifras, FiltroCompacto, BuscadorLista, SegmentoEtiquetado, Leyenda } from '../dashboard/Tablero.jsx';
import { ProyectadoRecaudadoBarras, COLOR_PROYECTADO, COLOR_RECAUDADO } from '../dashboard/charts/ProyectadoRecaudadoBarras.jsx';
import { ListaMovilDashboard, mesActual, etiquetaMesLarga, etiquetaMesConAnio } from '../dashboard/ListaMovilDashboard.jsx';
import { InfoTooltip } from '../../components/ui/InfoTooltip.jsx';
import { INFO_COLUMNAS_DASHBOARD_OLIV, INFO_MES_DASHBOARD_OLIV } from './infoColumnasDashboardOliv.js';
import dashStyles from '../dashboard/Dashboard.module.css';
import styles from '../dashboard/DashboardPage.module.css';
import r from '../../components/ui/Registro.module.css';
import t from '../dashboard/Tablero.module.css';
import { rutaApp } from '../../utils/rutas.js';

function claveFila(fila) {
  return fila.unidad || fila.id;
}

function pendienteDe(fila) {
  return fila.valorInmueble != null && fila.totalAbonado != null ? Math.max(0, fila.valorInmueble - fila.totalAbonado) : null;
}

function filtrarRangoMeses(meses, desde, hasta) {
  return meses.filter((m) => (!desde || m >= desde) && (!hasta || m <= hasta));
}

const MESES_ABREV = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
function formatMesLabel(mes) {
  const [anio, mesNum] = mes.split('-');
  return `${MESES_ABREV[Number(mesNum) - 1]} ${anio}`;
}

function fuentePorMes(fila, alcancePlan) {
  if (alcancePlan === 'inicial') return fila.porMesInicial;
  if (alcancePlan === 'contraentrega') return fila.porMesContraentrega;
  return fila.porMes;
}

function ambosEnCero(fila, mes, alcancePlan) {
  const m = fuentePorMes(fila, alcancePlan)?.[mes];
  return (m?.esperado ?? 0) === 0 && (m?.recaudado ?? 0) === 0;
}

// Columnas del Excel exportado -- sin Etapa/Frente (Oliv es un solo proyecto, solo Torre).
const COLUMNAS_EXCEL = [
  { id: 'torre', header: 'Torre', width: 90, sortable: true, render: (f) => f.torre ?? '—' },
  { id: 'unidad', header: 'Unidad', width: 160, sortable: true, mono: true, render: (f) => f.unidad ?? '—' },
  { id: 'valorInmueble', header: 'Valor del inmueble', width: 150, sortable: true, align: 'right', render: (f) => formatCOP(f.valorInmueble) },
  { id: 'valorCuotaInicial', header: 'Valor cuota inicial', width: 170, sortable: true, align: 'right', render: (f) => formatCOP(f.valorCuotaInicial) },
  { id: 'abonadoCuotaInicial', header: 'Abonado cuota inicial', width: 190, sortable: true, align: 'right', tone: 'success', render: (f) => formatCOP(f.abonadoCuotaInicial) },
  { id: 'fechaSaldoContraentrega', header: 'Fecha saldo final', width: 150, sortable: true, render: (f) => formatDate(f.fechaSaldoContraentrega) },
  { id: 'valorSaldoContraentrega', header: 'Valor saldo final', width: 160, sortable: true, align: 'right', render: (f) => formatCOP(f.valorSaldoContraentrega) },
  { id: 'totalAbonado', header: 'Total abonado del inmueble', width: 200, sortable: true, align: 'right', tone: 'success', render: (f) => formatCOP(f.totalAbonado) },
  { id: 'pendienteRecaudar', header: 'Por recaudar', width: 180, sortable: true, align: 'right', tone: 'warning', render: (f) => formatCOP(pendienteDe(f)) },
  { id: 'cuotasEnMora', header: 'Cuotas vencidas (total)', width: 130, sortable: true, align: 'right', tone: 'danger', render: (f) => (f.cuotasEnMora ? f.cuotasEnMora : '—') },
  { id: 'montoEnMora', header: 'Valor cuotas vencidas (total)', width: 190, sortable: true, align: 'right', tone: 'danger', render: (f) => (f.montoEnMora ? formatCOP(f.montoEnMora) : '—') },
];
// Columnas en pantalla (rediseño 2026-12-03, mockup DashboardOliv): torre, unidad, valor, saldo final (con su fecha),
// abonado, por recaudar y lo vencido. Las demás cifras siguen en el Excel.
const COLUMNAS_FIJAS = [
  { id: 'torre', header: 'Torre', width: 100, sortable: true, className: styles.celdaInmueble, render: (f) => <span className={styles.vacio}>{f.torre ?? '—'}</span> },
  { id: 'unidad', header: 'Unidad', width: 120, sortable: true, render: (f) => <Link className={styles.unidad} to={`/oliv/negocios/${f.id}`} onClick={(e) => e.stopPropagation()}>{f.unidad ?? '—'}</Link> },
  { id: 'valorInmueble', header: 'Valor del inmueble', width: 170, sortable: true, align: 'right', render: (f) => formatCOP(f.valorInmueble) },
  {
    id: 'valorSaldoContraentrega', header: 'Saldo final', width: 160, sortable: true, align: 'right',
    render: (f) => (
      <>
        <span>{formatCOP(f.valorSaldoContraentrega)}</span>
        {f.fechaSaldoContraentrega && <span className={styles.subDer}>{formatDate(f.fechaSaldoContraentrega)}</span>}
      </>
    ),
  },
  { id: 'totalAbonado', header: 'Total abonado', width: 160, sortable: true, align: 'right', tone: 'success', render: (f) => formatCOP(f.totalAbonado) },
  { id: 'pendienteRecaudar', header: 'Por recaudar', width: 160, sortable: true, align: 'right', tone: 'warning', render: (f) => formatCOP(pendienteDe(f)) },
  {
    id: 'montoEnMora', header: 'Vencido', width: 140, sortable: true, align: 'right',
    render: (f) => (f.montoEnMora ? (
      <>
        <span className={styles['tono-danger']}>{formatCOP(f.montoEnMora)}</span>
        <span className={styles.subDer}>{f.cuotasEnMora} {f.cuotasEnMora === 1 ? 'cuota' : 'cuotas'}</span>
      </>
    ) : <span className={styles.vacio}>—</span>),
  },
];
const COLUMNAS_STICKY_IDS = ['torre', 'unidad'];
const STICKY_LEFT_ESTIMADO = (() => {
  const mapa = {};
  let acumulado = 0;
  for (const id of COLUMNAS_STICKY_IDS) {
    mapa[id] = acumulado;
    acumulado += COLUMNAS_FIJAS.find((c) => c.id === id).width;
  }
  return mapa;
})();
const ANCHO_MES_SUBCOL = 120;

const COLOR_EXCEL = {
  headerFijaBg: 'FF1B21A6',
  headerTexto: 'FFFFFFFF',
  celdaFijaBg: 'FFE4E6F7',
  bordeFuerte: 'FF141969',
  headerMesImparBg: 'FFF1F5F9',
  headerMesParBg: 'FFF8FAFC',
  celdaMesImparBg: 'FFF8FAFC',
  celdaMesParBg: 'FFFFFFFF',
  textoHeaderMes: 'FF64748B',
  resaltadaBg: 'FFFEF3C7',
  bordeSuave: 'FFE2E8F0',
  textoRecaudado: 'FF047857',
  textoPendiente: 'FFB45309',
  textoVencido: 'FFDC2626',
  textoTotalLabel: 'FF475569',
};

export function OlivDashboardPage() {
  const [filtros, setFiltros] = useEstadoRetorno('oliv-dashboard-recaudo:filtros', {
    search: '', torre: [], estadoInmueble: [], conMovimientos: false, mesDesde: '', mesHasta: '',
  });
  const [vistaMeses, setVistaMeses] = useEstadoRetorno('oliv-dashboard-recaudo:vista', 'ambos');
  const [alcancePlan, setAlcancePlan] = useEstadoRetorno('oliv-dashboard-recaudo:plan', 'ambos');
  const [pagina, setPagina] = useEstadoRetorno('oliv-dashboard-recaudo:pagina', 1);
  const [sort, setSort] = useEstadoRetorno('oliv-dashboard-recaudo:sort', { key: null, direction: null });
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [exportando, setExportando] = useState(false);
  const [filasResaltadas, setFilasResaltadas] = useState(() => new Set());
  const [menuContextual, setMenuContextual] = useState(null);
  const [enfocado, toggleEnfocado] = useModoEnfocado();

  useEffect(() => {
    setCargando(true);
    setError(null);
    getDashboardRecaudoOliv({
      search: filtros.search || undefined,
      torre: filtros.torre || undefined,
      estadoInmueble: filtros.estadoInmueble || undefined,
      conMovimientos: filtros.conMovimientos ? 'true' : undefined,
      sortBy: sort.key ?? undefined,
      sortDir: sort.direction ?? undefined,
      page: pagina,
      limit: 50,
    })
      .then((res) => setResultado(res.data))
      .catch((err) => setError(err.message))
      .finally(() => setCargando(false));
  }, [filtros, pagina, sort]);

  function actualizarFiltro(campo, valor) {
    setFiltros((prev) => ({ ...prev, [campo]: valor }));
    setPagina(1);
  }

  function handleSort(campo) {
    setSort((prev) => {
      if (prev.key !== campo) return { key: campo, direction: 'asc' };
      if (prev.direction === 'asc') return { key: campo, direction: 'desc' };
      return { key: null, direction: null };
    });
  }

  const toggleResaltado = useCallback((clave) => {
    setFilasResaltadas((prev) => {
      const next = new Set(prev);
      if (next.has(clave)) next.delete(clave);
      else next.add(clave);
      return next;
    });
  }, []);

  function abrirMenuContextual(e, fila) {
    e.preventDefault();
    setMenuContextual({ x: e.clientX, y: e.clientY, fila });
  }

  useEffect(() => {
    if (!menuContextual) return;
    const cerrar = () => setMenuContextual(null);
    const cerrarConEscape = (e) => { if (e.key === 'Escape') cerrar(); };
    document.addEventListener('click', cerrar);
    document.addEventListener('scroll', cerrar, true);
    document.addEventListener('keydown', cerrarConEscape);
    return () => {
      document.removeEventListener('click', cerrar);
      document.removeEventListener('scroll', cerrar, true);
      document.removeEventListener('keydown', cerrarConEscape);
    };
  }, [menuContextual]);

  const meta = resultado ?? {};
  const meses = meta.meses ?? [];
  const mesesFiltrados = filtrarRangoMeses(meses, filtros.mesDesde, filtros.mesHasta);
  const totalesActivos = alcancePlan === 'inicial' ? meta.totalesInicial : alcancePlan === 'contraentrega' ? meta.totalesContraentrega : meta.totales;
  const hasFilters = filtros.search || filtros.torre.length || filtros.estadoInmueble.length || filtros.conMovimientos
    || filtros.mesDesde || filtros.mesHasta || vistaMeses !== 'ambos' || alcancePlan !== 'ambos';

  function clearFilters() {
    setFiltros({ search: '', torre: [], estadoInmueble: [], conMovimientos: false, mesDesde: '', mesHasta: '' });
    setVistaMeses('ambos');
    setAlcancePlan('ambos');
    setPagina(1);
  }

  async function handleExport() {
    setExportando(true);
    try {
      const res = await getDashboardRecaudoOliv({
        search: filtros.search || undefined,
        torre: filtros.torre || undefined,
        estadoInmueble: filtros.estadoInmueble || undefined,
        conMovimientos: filtros.conMovimientos ? 'true' : undefined,
        sortBy: sort.key ?? undefined,
        sortDir: sort.direction ?? undefined,
        page: 1,
        limit: 9999,
      });
      const payload = res.data;
      const mesesExport = filtrarRangoMeses(payload.meses, filtros.mesDesde, filtros.mesHasta);

      const colsMeses = [];
      mesesExport.forEach((mes, mesIdx) => {
        if (vistaMeses !== 'recaudado') colsMeses.push({ mes, tipo: 'esperado', mesIdx });
        if (vistaMeses !== 'esperado') colsMeses.push({ mes, tipo: 'recaudado', mesIdx });
        colsMeses.push({ mes, tipo: 'porRecaudar', mesIdx });
      });

      const FIJAS = COLUMNAS_EXCEL.map((c) => ({ header: c.header, key: c.id, width: Math.max(10, Math.round(c.width / 8)) }));

      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Dashboard');

      FIJAS.forEach((f, i) => { ws.getColumn(i + 1).width = f.width; });
      colsMeses.forEach((_, i) => { ws.getColumn(FIJAS.length + i + 1).width = 15; });

      const fillSolida = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
      const bordeIzq = { left: { style: 'thin', color: { argb: COLOR_EXCEL.bordeSuave } } };
      const bordeDerFuerte = { right: { style: 'medium', color: { argb: COLOR_EXCEL.bordeFuerte } } };

      const headerRow1 = ws.getRow(1);
      const headerRow2 = ws.getRow(2);

      FIJAS.forEach((f, i) => {
        const col = i + 1;
        ws.mergeCells(1, col, 2, col);
        const cell = headerRow1.getCell(col);
        cell.value = f.header.toUpperCase();
        cell.fill = fillSolida(COLOR_EXCEL.headerFijaBg);
        cell.font = { bold: true, color: { argb: COLOR_EXCEL.headerTexto }, size: 11 };
        cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
        if (f.key === 'montoEnMora') cell.border = bordeDerFuerte;
      });

      let cursor = FIJAS.length + 1;
      mesesExport.forEach((mes, mesIdx) => {
        const hijas = colsMeses.filter((c) => c.mesIdx === mesIdx);
        const inicio = cursor;
        const fin = cursor + hijas.length - 1;
        const esImpar = mesIdx % 2 === 1;
        const bgHeader = esImpar ? COLOR_EXCEL.headerMesImparBg : COLOR_EXCEL.headerMesParBg;

        if (fin > inicio) ws.mergeCells(1, inicio, 1, fin);
        const cellMes = headerRow1.getCell(inicio);
        cellMes.value = formatMesLabel(mes).toUpperCase();
        cellMes.fill = fillSolida(bgHeader);
        cellMes.font = { bold: true, color: { argb: COLOR_EXCEL.textoHeaderMes }, size: 11 };
        cellMes.alignment = { vertical: 'middle', horizontal: 'left' };
        if (mesIdx > 0) cellMes.border = bordeIzq;

        hijas.forEach((h, j) => {
          const col = inicio + j;
          const cell = headerRow2.getCell(col);
          cell.value = h.tipo === 'esperado' ? 'PROYECTADO' : h.tipo === 'recaudado' ? 'RECAUDADO' : 'POR RECAUDAR';
          cell.fill = fillSolida(bgHeader);
          cell.font = { bold: true, color: { argb: COLOR_EXCEL.textoHeaderMes }, size: 10 };
          if (j === 0 && mesIdx > 0) cell.border = bordeIzq;
        });

        cursor = fin + 1;
      });
      headerRow1.height = 20;
      headerRow2.height = 16;

      let rowNum = 3;
      for (const n of payload.data) {
        const row = ws.getRow(rowNum);
        const resaltada = filasResaltadas.has(claveFila(n));
        const bgFija = resaltada ? COLOR_EXCEL.resaltadaBg : COLOR_EXCEL.celdaFijaBg;

        FIJAS.forEach((f, i) => {
          const col = i + 1;
          const cell = row.getCell(col);
          if (f.key === 'fechaSaldoContraentrega') {
            cell.value = n[f.key] ? new Date(n[f.key]) : null;
            cell.numFmt = 'dd/mm/yyyy';
          } else if (f.key === 'torre' || f.key === 'unidad') {
            cell.value = n[f.key] ?? '';
          } else if (f.key === 'pendienteRecaudar') {
            cell.value = pendienteDe(n) ?? 0;
            cell.numFmt = '#,##0';
            cell.font = { color: { argb: COLOR_EXCEL.textoPendiente } };
          } else if (f.key === 'cuotasEnMora') {
            cell.value = n.cuotasEnMora ?? 0;
            cell.font = { color: { argb: COLOR_EXCEL.textoVencido } };
          } else if (f.key === 'montoEnMora') {
            cell.value = n.montoEnMora ?? 0;
            cell.numFmt = '#,##0';
            cell.font = { color: { argb: COLOR_EXCEL.textoVencido } };
          } else if (['valorInmueble', 'valorSaldoContraentrega', 'totalAbonado', 'valorCuotaInicial', 'abonadoCuotaInicial'].includes(f.key)) {
            cell.value = n[f.key] ?? 0;
            cell.numFmt = '#,##0';
            if (f.key === 'totalAbonado' || f.key === 'abonadoCuotaInicial') cell.font = { color: { argb: COLOR_EXCEL.textoRecaudado } };
          } else {
            cell.value = n[f.key] ?? '';
          }
          cell.fill = fillSolida(bgFija);
          if (f.key === 'montoEnMora') cell.border = bordeDerFuerte;
        });

        colsMeses.forEach((c, j) => {
          const col = FIJAS.length + j + 1;
          const cell = row.getCell(col);
          const valorMes = fuentePorMes(n, alcancePlan)?.[c.mes]?.[c.tipo] ?? 0;
          cell.value = valorMes;
          cell.numFmt = '#,##0';
          if (c.tipo === 'recaudado') cell.font = { color: { argb: COLOR_EXCEL.textoRecaudado } };
          else if (c.tipo === 'porRecaudar') cell.font = { color: { argb: COLOR_EXCEL.textoPendiente } };
          const esImpar = c.mesIdx % 2 === 1;
          cell.fill = fillSolida(resaltada ? COLOR_EXCEL.resaltadaBg : (esImpar ? COLOR_EXCEL.celdaMesImparBg : COLOR_EXCEL.celdaMesParBg));
          const esInicioMes = j === 0 || colsMeses[j - 1].mesIdx !== c.mesIdx;
          if (esInicioMes && c.mesIdx > 0) cell.border = bordeIzq;
        });
        rowNum++;
      }

      if (mesesExport.length > 0) {
        const totalRow = ws.getRow(rowNum);
        ws.mergeCells(rowNum, 1, rowNum, 2);
        const bordeArriba = { top: { style: 'medium', color: { argb: COLOR_EXCEL.bordeSuave } } };

        const labelCell = totalRow.getCell(1);
        labelCell.value = 'Total del portafolio filtrado';
        labelCell.font = { bold: true, color: { argb: COLOR_EXCEL.textoTotalLabel } };
        labelCell.fill = fillSolida(COLOR_EXCEL.celdaMesImparBg);
        labelCell.border = bordeArriba;

        const totalesFijos = payload.totalesColumnasFijas || {};
        const colorPorClave = {
          totalAbonado: COLOR_EXCEL.textoRecaudado,
          abonadoCuotaInicial: COLOR_EXCEL.textoRecaudado,
          pendienteRecaudar: COLOR_EXCEL.textoPendiente,
          cuotasEnMora: COLOR_EXCEL.textoVencido,
          montoEnMora: COLOR_EXCEL.textoVencido,
        };
        FIJAS.forEach((f, i) => {
          if (i < 2) return;
          const cell = totalRow.getCell(i + 1);
          cell.fill = fillSolida(COLOR_EXCEL.celdaMesImparBg);
          cell.border = bordeArriba;
          if (f.key === 'fechaSaldoContraentrega') return;
          cell.value = totalesFijos[f.key] ?? 0;
          cell.numFmt = '#,##0';
          cell.font = { bold: true, color: { argb: colorPorClave[f.key] ?? COLOR_EXCEL.textoTotalLabel } };
        });

        const totalesExport = alcancePlan === 'inicial' ? payload.totalesInicial : alcancePlan === 'contraentrega' ? payload.totalesContraentrega : payload.totales;
        colsMeses.forEach((c, j) => {
          const col = FIJAS.length + j + 1;
          const cell = totalRow.getCell(col);
          cell.value = totalesExport[c.mes]?.[c.tipo] ?? 0;
          cell.numFmt = '#,##0';
          cell.font = {
            bold: true,
            color: { argb: c.tipo === 'recaudado' ? COLOR_EXCEL.textoRecaudado : c.tipo === 'porRecaudar' ? COLOR_EXCEL.textoPendiente : COLOR_EXCEL.textoTotalLabel },
          };
          cell.fill = fillSolida(COLOR_EXCEL.celdaMesImparBg);
          cell.border = bordeArriba;
        });
      }

      ws.views = [{ state: 'frozen', xSplit: FIJAS.length, ySplit: 2 }];

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const sufijoAlcance = alcancePlan === 'inicial' ? '-30pct' : alcancePlan === 'contraentrega' ? '-70pct' : '';
      a.href = url;
      a.download = `dashboard-oliv-plan-vs-recaudo${sufijoAlcance}-${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    } finally {
      setExportando(false);
    }
  }

  const mesHoy = mesActual();
  // Sin periodo elegido, el gráfico muestra los 12 meses que terminan en el actual; con periodo, los del periodo.
  // En el celular, 6 meses (los que caben legibles).
  const mesesGrafico = filtros.mesDesde || filtros.mesHasta ? mesesFiltrados : meses.filter((m) => m <= mesHoy).slice(window.matchMedia('(max-width: 720px)').matches ? -6 : -12);
  const tf = meta.totalesColumnasFijas;
  const totalInmuebles = meta.pagination?.total ?? 0;

  return (
    <div className={enfocado ? styles.enfocado : styles.page}>
      <div className={dashStyles.header}>
        <div className={dashStyles.headerText}>
          <h1 className={dashStyles.title}>Plan de pagos vs. recaudo</h1>
          {!enfocado && <p className={dashStyles.subtitle}>En Oliv el plan sale de la cotización aceptada y los pagos del Excel de encargos de la fiducia. Un solo proyecto: se filtra por torre y estado del inmueble.</p>}
        </div>
        <div className={dashStyles.headerActions}>
          {filasResaltadas.size > 0 && (
            <button className={styles.limpiarResaltado} onClick={() => setFilasResaltadas(new Set())}>
              <X size={13} /> Quitar resaltado ({filasResaltadas.size})
            </button>
          )}
          <Button variant="secondary" onClick={toggleEnfocado}>
            {enfocado ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            {enfocado ? 'Salir de pantalla completa' : 'Pantalla completa'}
          </Button>
          <Button variant="secondary" onClick={handleExport} disabled={exportando || !resultado || meta.pagination?.total === 0}>
            <Download size={16} /> {exportando ? 'Exportando…' : 'Exportar a Excel'}
          </Button>
        </div>
      </div>

      <section className={t.filtros} aria-label="Filtros">
        <div className={t.filtrosFila}>
          <BuscadorLista value={filtros.search} onChange={(v) => actualizarFiltro('search', v)} placeholder="Unidad, referencia o comprador…" ancho={320} />
          {(meta.torresDisponibles?.length ?? 0) > 0 && (
            <FiltroCompacto etiqueta="Torre" activo={filtros.torre.length > 0}>
              <MultiSelect options={meta.torresDisponibles} value={filtros.torre} onChange={(v) => actualizarFiltro('torre', v)} placeholder="Todas" />
            </FiltroCompacto>
          )}
          {(meta.estadosInmuebleDisponibles?.length ?? 0) > 0 && (
            <FiltroCompacto etiqueta="Estado del inmueble" activo={filtros.estadoInmueble.length > 0}>
              <MultiSelect options={meta.estadosInmuebleDisponibles} value={filtros.estadoInmueble} onChange={(v) => actualizarFiltro('estadoInmueble', v)} placeholder="Todos" />
            </FiltroCompacto>
          )}
          {meses.length > 0 && (
            <FiltroCompacto etiqueta="Periodo" activo={Boolean(filtros.mesDesde || filtros.mesHasta)}>
              <div className={styles.campoPeriodo}>
                <CampoMes
                  rango
                  value={{ desde: filtros.mesDesde, hasta: filtros.mesHasta }}
                  disponibles={new Set(meses)}
                  placeholder="Todos los meses"
                  onChange={({ desde, hasta }) => { actualizarFiltro('mesDesde', desde); actualizarFiltro('mesHasta', hasta); }}
                  onLimpiar={() => { actualizarFiltro('mesDesde', ''); actualizarFiltro('mesHasta', ''); }}
                />
              </div>
            </FiltroCompacto>
          )}
          {hasFilters && <button type="button" className={r.limpiar} onClick={clearFilters}>Limpiar filtros</button>}
        </div>
        <div className={t.filtrosFila}>
          <SegmentoEtiquetado etiqueta="Ver" valor={vistaMeses} onChange={setVistaMeses} opciones={[{ value: 'ambos', label: 'Ambos' }, { value: 'esperado', label: 'Proyectado' }, { value: 'recaudado', label: 'Recaudado' }]} />
          <SegmentoEtiquetado etiqueta="Plan" valor={alcancePlan} onChange={setAlcancePlan} opciones={[{ value: 'ambos', label: 'Ambos (100%)' }, { value: 'inicial', label: 'Cuota inicial (30%)' }, { value: 'contraentrega', label: 'Saldo final (70%)' }]} />
          <Checkbox label="Solo con movimientos" checked={Boolean(filtros.conMovimientos)} onChange={(e) => actualizarFiltro('conMovimientos', e.target.checked)} />
        </div>
      </section>

      {error && !resultado && (
        <section className={styles.card}><ErrorCarga titulo="No se pudo cargar el plan de pagos." mensaje={error} onReintentar={() => setSort((x) => ({ ...x }))} /></section>
      )}

      {tf && !enfocado && (
        <FranjaCifras cifras={[
          { label: 'Valor del portafolio filtrado', valor: formatCOP(tf.valorInmueble ?? 0), nota: `${totalInmuebles.toLocaleString('es-CO')} ${totalInmuebles === 1 ? 'inmueble' : 'inmuebles'}` },
          { label: 'Total abonado', valor: formatCOP(tf.totalAbonado ?? 0), nota: tf.valorInmueble > 0 ? `${Math.round(((tf.totalAbonado ?? 0) / tf.valorInmueble) * 100)}% del portafolio` : null, tono: 'success' },
          { label: 'Por recaudar', valor: formatCOP(tf.pendienteRecaudar ?? 0), nota: 'Saldo de cuota inicial y crédito' },
          { label: `En mora (${(tf.cuotasEnMora ?? 0).toLocaleString('es-CO')} ${tf.cuotasEnMora === 1 ? 'cuota' : 'cuotas'})`, valor: formatCOP(tf.montoEnMora ?? 0), nota: 'Cuotas vencidas sin pagar completas', tono: (tf.montoEnMora ?? 0) > 0 ? 'danger' : null },
        ]} />
      )}

      {resultado && !enfocado && (
        <section className={t.tarjeta} aria-label="Proyectado vs. recaudado por mes">
          <div className={t.tarjetaCabeza}>
            <div>
              <h2 className={t.tarjetaTitulo}>Proyectado vs. recaudado por mes</h2>
              <p className={t.tarjetaAyuda}>
                Totales del portafolio filtrado, en millones de pesos.{mesesGrafico.includes(mesHoy) ? ` ${etiquetaMesLarga(mesHoy)} va al día ${new Date().getDate()}.` : ''}
              </p>
            </div>
            <Leyenda items={[
              ...(vistaMeses !== 'recaudado' ? [{ color: COLOR_PROYECTADO, texto: 'Proyectado' }] : []),
              ...(vistaMeses !== 'esperado' ? [{ color: COLOR_RECAUDADO, texto: 'Recaudado' }] : []),
            ]} />
          </div>
          {mesesGrafico.length > 0 ? (
            <div className={styles.grafico}>
              <ProyectadoRecaudadoBarras meses={mesesGrafico} totales={totalesActivos ?? {}} vista={vistaMeses} />
            </div>
          ) : (
            <VacioSinResultados
              titulo="No hay cuotas ni pagos en este periodo"
              texto="El plan de pagos no tiene cuotas y la fiducia no registra pagos con los filtros actuales."
              onLimpiar={hasFilters ? clearFilters : undefined}
            />
          )}
        </section>
      )}

      <section className={styles.card} aria-label="Detalle por inmueble">
        {!enfocado && (
          <div className={t.tarjetaCabeza}>
            <div>
              <h2 className={t.tarjetaTitulo}>Detalle por unidad</h2>
              <p className={t.tarjetaAyuda}>Clic en la unidad para ver el negocio y en la fila para resaltarla. La torre y la unidad quedan fijas al desplazarte por los meses.</p>
            </div>
            <span className={styles.notaCabeza}>Clic derecho: ver negocio, inmueble u oportunidad</span>
          </div>
        )}
        {error && resultado && <ErrorCarga titulo="No se pudo cargar el detalle por inmueble." mensaje={error} onReintentar={() => setSort((x) => ({ ...x }))} />}
        {cargando && !resultado ? (
          <p className={dashStyles.loadingState} style={{ padding: '16px 22px' }}>Cargando…</p>
        ) : !error && (
          <>
            <TablaDashboardOliv
              filas={meta.data ?? []}
              mesesFiltrados={mesesFiltrados}
              vistaMeses={vistaMeses}
              alcancePlan={alcancePlan}
              totales={totalesActivos ?? {}}
              totalesColumnasFijas={meta.totalesColumnasFijas}
              filasResaltadas={filasResaltadas}
              toggleResaltado={toggleResaltado}
              abrirMenuContextual={abrirMenuContextual}
              sort={sort}
              onSort={handleSort}
              mesHoy={mesHoy}
              hayFiltros={Boolean(hasFilters)}
              onLimpiar={clearFilters}
            />
            <ListaMovilDashboard
              filas={meta.data ?? []}
              mes={mesesFiltrados.includes(mesHoy) ? mesHoy : mesesFiltrados[mesesFiltrados.length - 1]}
              alcancePlan={alcancePlan}
              enlace={(f) => `/oliv/negocios/${f.id}`}
              titulo={(f) => f.unidad ?? '—'}
              sub={(f) => [f.torre, f.comprador].filter(Boolean).join(' · ')}
            />
          </>
        )}

        {meta.pagination && !error && (
          <Pagination page={pagina} pageSize={meta.pagination.limit} total={meta.pagination.total} onPageChange={setPagina} sustantivo="unidades" singular="unidad" />
        )}
      </section>

      {menuContextual && (
        <div className={styles.contextMenu} style={{ top: menuContextual.y, left: menuContextual.x }} onClick={(e) => e.stopPropagation()}>
          <button
            className={styles.contextMenuItem}
            onClick={() => { window.open(rutaApp(`/oliv/negocios/${menuContextual.fila.id}`), '_blank'); setMenuContextual(null); }}
          >
            <Briefcase size={13} /> Ver negocio
          </button>
          <button
            className={styles.contextMenuItem}
            disabled={!menuContextual.fila.inmuebleId}
            onClick={() => { window.open(rutaApp(`/oliv/inmuebles/${menuContextual.fila.inmuebleId}`), '_blank'); setMenuContextual(null); }}
          >
            <Warehouse size={13} /> Ver inmueble
          </button>
          <button
            className={styles.contextMenuItem}
            disabled={!menuContextual.fila.oportunidadId}
            onClick={() => { window.open(rutaApp(`/oliv/oportunidades/${menuContextual.fila.oportunidadId}`), '_blank'); setMenuContextual(null); }}
          >
            <ExternalLink size={13} /> Ver oportunidad
          </button>
        </div>
      )}
    </div>
  );
}

function TablaDashboardOliv({ filas, mesesFiltrados, vistaMeses, alcancePlan, totales, totalesColumnasFijas, filasResaltadas, toggleResaltado, abrirMenuContextual, sort, onSort, mesHoy, hayFiltros, onLimpiar }) {
  const scrollRef = useRef(null);
  const stickyRefs = useRef({});
  const [stickyLefts, setStickyLefts] = useState(() => ({ ...STICKY_LEFT_ESTIMADO }));

  useLayoutEffect(() => {
    let acumulado = 0;
    const next = {};
    for (const id of COLUMNAS_STICKY_IDS) {
      next[id] = acumulado;
      const el = stickyRefs.current[id];
      acumulado += el ? el.getBoundingClientRect().width : COLUMNAS_FIJAS.find((c) => c.id === id).width;
    }
    setStickyLefts(next);
  }, [filas, mesesFiltrados, vistaMeses]);

  return (
    <div className={styles.tableScroll} ref={scrollRef} data-lenis-prevent>
      <table className={styles.megaTable}>
        <colgroup>
          {COLUMNAS_FIJAS.map((c) => <col key={c.id} style={{ width: c.width }} />)}
          {mesesFiltrados.map((mes) => {
            const n = (vistaMeses === 'ambos' ? 2 : 1) + 1;
            return Array.from({ length: n }, (_, i) => <col key={`${mes}-${i}`} style={{ width: ANCHO_MES_SUBCOL }} />);
          })}
        </colgroup>
        <thead>
          <tr>
            {COLUMNAS_FIJAS.map((col) => {
              const esSticky = COLUMNAS_STICKY_IDS.includes(col.id);
              const activo = sort.key === col.id;
              const Icono = activo ? (sort.direction === 'asc' ? ChevronUp : ChevronDown) : ChevronsUpDown;
              return (
                <th
                  key={col.id}
                  ref={esSticky ? (el) => { if (el) stickyRefs.current[col.id] = el; } : undefined}
                  rowSpan={2}
                  className={`${styles.thFija} ${col.align === 'right' ? styles.numCell : ''} ${col.className ?? ''} ${esSticky ? styles.sticky : ''} ${col.id === 'montoEnMora' ? styles.bordeDerFuerte : ''}`}
                  style={esSticky ? { left: stickyLefts[col.id] } : undefined}
                  onClick={col.sortable ? () => onSort(col.id) : undefined}
                >
                  <span className={styles.thFijaContenido}>
                    <InfoTooltip text={INFO_COLUMNAS_DASHBOARD_OLIV[col.id]} ajustado>{col.header}</InfoTooltip>
                    {col.sortable && <Icono size={12} className={activo ? styles.iconoActivo : styles.iconoInactivo} />}
                  </span>
                </th>
              );
            })}
            {mesesFiltrados.map((mes, mesIdx) => {
              const nSub = (vistaMeses === 'ambos' ? 2 : 1) + 1;
              return (
                <th
                  key={mes}
                  colSpan={nSub}
                  className={`${styles.thMesGrupo} ${mesIdx % 2 === 1 ? styles.thMesImpar : ''} ${mesIdx > 0 ? styles.bordeMes : ''}`}
                >
                  {etiquetaMesConAnio(mes)}{mes === mesHoy ? ' · en curso' : ''}
                </th>
              );
            })}
          </tr>
          <tr>
            {mesesFiltrados.map((mes, mesIdx) => (
              <Fragment key={mes}>
                {vistaMeses !== 'recaudado' && <th className={`${styles.thMes} ${mesIdx % 2 === 1 ? styles.thMesImpar : ''} ${mesIdx > 0 ? styles.bordeMes : ''}`}><InfoTooltip text={INFO_MES_DASHBOARD_OLIV.proyectado} ajustado>Proyectado</InfoTooltip></th>}
                {vistaMeses !== 'esperado' && <th className={`${styles.thMes} ${mesIdx % 2 === 1 ? styles.thMesImpar : ''} ${vistaMeses === 'recaudado' && mesIdx > 0 ? styles.bordeMes : ''}`}><InfoTooltip text={INFO_MES_DASHBOARD_OLIV.recaudado} ajustado>Recaudado</InfoTooltip></th>}
                <th className={`${styles.thMes} ${mesIdx % 2 === 1 ? styles.thMesImpar : ''}`}><InfoTooltip text={INFO_MES_DASHBOARD_OLIV.porRecaudar} ajustado>Por recaudar</InfoTooltip></th>
              </Fragment>
            ))}
          </tr>
        </thead>
        {mesesFiltrados.length > 0 && (
          <tfoot>
            <tr className={styles.filaTotal}>
              <td colSpan={2} className={`${styles.sticky} ${styles.totalLabel}`} style={{ left: 0 }}>Total del portafolio filtrado</td>
              <td className={styles.numCell}>{formatCOP(totalesColumnasFijas?.valorInmueble ?? 0)}</td>
              <td className={styles.numCell}>{formatCOP(totalesColumnasFijas?.valorSaldoContraentrega ?? 0)}</td>
              <td className={`${styles.numCell} ${styles['tono-success']}`}>{formatCOP(totalesColumnasFijas?.totalAbonado ?? 0)}</td>
              <td className={`${styles.numCell} ${styles['tono-warning']}`}>{formatCOP(totalesColumnasFijas?.pendienteRecaudar ?? 0)}</td>
              <td className={`${styles.numCell} ${styles['tono-danger']} ${styles.bordeDerFuerte}`}>{formatCOP(totalesColumnasFijas?.montoEnMora ?? 0)}</td>
              {mesesFiltrados.map((mes) => (
                <Fragment key={mes}>
                  {vistaMeses !== 'recaudado' && <td className={styles.numCell}>{formatCOP(totales[mes]?.esperado ?? 0)}</td>}
                  {vistaMeses !== 'esperado' && <td className={`${styles.numCell} ${styles['tono-success']}`}>{formatCOP(totales[mes]?.recaudado ?? 0)}</td>}
                  <td className={`${styles.numCell} ${styles['tono-warning']}`}>{formatCOP(totales[mes]?.porRecaudar ?? 0)}</td>
                </Fragment>
              ))}
            </tr>
          </tfoot>
        )}
        <tbody>
          {filas.length === 0 ? (
            <FilaEstado columnas={COLUMNAS_FIJAS.length + mesesFiltrados.length * 3}>
              <VacioSinResultados titulo="Ninguna unidad coincide con estos filtros" onLimpiar={hayFiltros ? onLimpiar : undefined} />
            </FilaEstado>
          ) : (
            filas.map((fila) => {
              const clave = claveFila(fila);
              const resaltada = filasResaltadas.has(clave);
              return (
                <tr
                  key={fila.id}
                  className={`${styles.fila} ${resaltada ? styles.filaResaltada : ''}`}
                  onClick={() => toggleResaltado(clave)}
                  onContextMenu={(e) => abrirMenuContextual(e, fila)}
                >
                  {COLUMNAS_FIJAS.map((col) => {
                    const esSticky = COLUMNAS_STICKY_IDS.includes(col.id);
                    return (
                      <td
                        key={col.id}
                        className={`${col.align === 'right' ? styles.numCell : ''} ${col.mono ? styles.monoCell : ''} ${col.className ?? ''} ${col.tone ? styles[`tono-${col.tone}`] : ''} ${esSticky ? styles.sticky : ''} ${col.id === 'montoEnMora' ? styles.bordeDerFuerte : ''}`}
                        style={esSticky ? { left: stickyLefts[col.id] } : undefined}
                      >
                        {col.render(fila)}
                      </td>
                    );
                  })}
                  {mesesFiltrados.map((mes, mesIdx) => {
                    const vacio = ambosEnCero(fila, mes, alcancePlan);
                    const valores = fuentePorMes(fila, alcancePlan)?.[mes];
                    return (
                      <Fragment key={mes}>
                        {vistaMeses !== 'recaudado' && (
                          <td className={`${styles.numCell} ${mesIdx % 2 === 1 ? styles.celdaMesImpar : ''} ${mesIdx > 0 ? styles.bordeMes : ''}`}>
                            {vacio ? null : formatCOP(valores?.esperado ?? 0)}
                          </td>
                        )}
                        {vistaMeses !== 'esperado' && (
                          <td className={`${styles.numCell} ${styles['tono-success']} ${mesIdx % 2 === 1 ? styles.celdaMesImpar : ''} ${vistaMeses === 'recaudado' && mesIdx > 0 ? styles.bordeMes : ''}`}>
                            {vacio ? null : formatCOP(valores?.recaudado ?? 0)}
                          </td>
                        )}
                        <td className={`${styles.numCell} ${styles['tono-warning']} ${mesIdx % 2 === 1 ? styles.celdaMesImpar : ''}`}>
                          {vacio ? null : formatCOP(valores?.porRecaudar ?? 0)}
                        </td>
                      </Fragment>
                    );
                  })}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
