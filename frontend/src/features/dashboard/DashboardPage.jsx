// Puerto de zoho-payment-tracker/frontend -- pagina "Dashboard: Plan de pagos
// vs. Recaudo" (ReportePlanRecaudo.jsx). Backend: modules/dashboard/
// dashboard.service.js#obtenerDashboardRecaudo (GET /negocios/dashboard-recaudo),
// que YA trae el desglose completo por mes/inmueble (porMes/porMesInicial/
// porMesContraentrega) -- este modulo es 100% de presentacion, sin cambios de
// backend. A diferencia del legado (que usa @tanstack/react-table para las
// columnas dinamicas por mes), se arma la tabla a mano con <colgroup> de
// anchos fijos: mismo resultado visual, sin agregar una dependencia nueva
// solo para este modulo. La medicion de anchos por DOM del legado SI hizo
// falta portarla (ver stickyRefs/useLayoutEffect en TablaDashboard) -- con
// ~230 columnas, `table-layout:fixed` sin un `width` explícito en la tabla
// NO respeta 1:1 los anchos declarados en <colgroup> (comprobado real: Etapa
// declarada en 70px renderizaba a 93.7px, Nomenclatura declarada en 200px a
// 120.6px, con drift acumulativo distinto por columna) -- mismo problema que
// tenía el legado con react-table, solo que acá pasa incluso sin pasar por
// su algoritmo de layout.
//
// Rediseño 2026-12-03 (mockup Dashboard): franja de 4 cifras, el gráfico de
// barras proyectado vs. recaudado por mes (ApexCharts, con los mismos totales
// mensuales que trae el backend) y la tabla de drill-down por inmueble/mes.
// La tendencia con acumulados sigue siendo del Resumen Gerencial.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, Fragment } from 'react';
import { Link } from 'react-router-dom';
import ExcelJS from 'exceljs';
import { X, Download, Maximize2, Minimize2, Briefcase, Warehouse, ExternalLink, ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react';
import { CampoMes } from '../../components/ui/CampoMes.jsx';
import { MultiSelect } from '../../components/ui/MultiSelect.jsx';
import { ErrorCarga, FilaEstado, VacioSinResultados } from '../../components/estados/index.js';
import { frentesDisponibles, torresDisponibles, podarSeleccion } from '../../utils/cascadaFiltros.js';
import { Button } from '../../components/ui/Button.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { useEstadoRetorno } from '../../hooks/useEstadoRetorno.js';
import { useModoEnfocado } from '../../hooks/useModoEnfocado.js';
import { getDashboardRecaudo } from '../../api/dashboard.js';
import { formatCOP, formatDate } from '../../utils/format.js';
import { etiquetaEtapa } from '../../utils/etapas.js';
import { Checkbox } from '../../components/ui/Checkbox.jsx';
import { FranjaCifras, FiltroCompacto, BuscadorLista, SegmentoEtiquetado, Leyenda } from './Tablero.jsx';
import { ProyectadoRecaudadoBarras, COLOR_PROYECTADO, COLOR_RECAUDADO } from './charts/ProyectadoRecaudadoBarras.jsx';
import { ListaMovilDashboard, mesActual, etiquetaMesLarga, etiquetaMesConAnio } from './ListaMovilDashboard.jsx';
import { InfoTooltip } from '../../components/ui/InfoTooltip.jsx';
import { INFO_COLUMNAS_DASHBOARD_BAIA, INFO_MES_DASHBOARD_BAIA } from './infoColumnasDashboardBaia.js';
import dashStyles from './Dashboard.module.css';
import styles from './DashboardPage.module.css';
import r from '../../components/ui/Registro.module.css';
import t from './Tablero.module.css';
import { rutaApp } from '../../utils/rutas.js';

function claveFila(fila) {
  return fila.nomenclatura || `${fila.etapa}-${fila.frente}-${fila.torre}`;
}

function pendienteDe(fila) {
  return fila.valorInmueble != null && fila.totalAbonado != null ? Math.max(0, fila.valorInmueble - fila.totalAbonado) : null;
}

// Acota la lista de meses (ya calculada por el backend sobre todo el
// portafolio filtrado) a un rango Desde/Hasta -- puramente de presentacion,
// no cambia los totales de cada mes, solo cuales se muestran/exportan.
function filtrarRangoMeses(meses, desde, hasta) {
  return meses.filter((m) => (!desde || m >= desde) && (!hasta || m <= hasta));
}

const MESES_ABREV = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
function formatMesLabel(mes) {
  const [anio, mesNum] = mes.split('-');
  return `${MESES_ABREV[Number(mesNum) - 1]} ${anio}`;
}

// Elige que desglose de cada fila usar segun el filtro Plan (30%/70%/Ambos):
// Cuota Inicial (todo el plan MENOS Saldo Contraentrega), Saldo Contraentrega
// (la ultima cuota), o el total combinado -- mismos tres desgloses que ya
// calcula el backend por fila, reutilizados tal cual sin pedir nada mas.
function fuentePorMes(fila, alcancePlan) {
  if (alcancePlan === 'inicial') return fila.porMesInicial;
  if (alcancePlan === 'contraentrega') return fila.porMesContraentrega;
  return fila.porMes;
}

// Solo se deja la celda vacia cuando Esperado Y Recaudado del mes son AMBOS
// $0 -- con decenas/cientos de columnas de mes, un "$0" repetido en casi
// todas las celdas es puro ruido visual.
function ambosEnCero(fila, mes, alcancePlan) {
  const m = fuentePorMes(fila, alcancePlan)?.[mes];
  return (m?.esperado ?? 0) === 0 && (m?.recaudado ?? 0) === 0;
}

// Columnas fijas (identidad + cifras del inmueble) -- ancho en px para el
// <colgroup> y que costado (izquierda) queda "sticky" al hacer scroll
// horizontal con cientos de columnas de mes a la derecha.
// Columnas del Excel exportado: todas las cifras del inmueble, como antes del rediseño.
const COLUMNAS_EXCEL = [
  { id: 'etapa', header: 'Etapa', width: 70, sortable: true, render: (f) => (f.etapa ? etiquetaEtapa(f.etapa) : '—') },
  { id: 'frente', header: 'Frente', width: 120, sortable: true, render: (f) => f.frente ?? '—' },
  { id: 'torre', header: 'Torre', width: 70, sortable: true, render: (f) => (f.torre != null ? `Torre ${f.torre}` : '—') },
  { id: 'unidad', header: 'Nomenclatura', width: 200, sortable: true, mono: true, render: (f) => f.unidad ?? '—' },
  { id: 'valorInmueble', header: 'Valor del inmueble', width: 150, sortable: true, align: 'right', render: (f) => formatCOP(f.valorInmueble) },
  { id: 'valorCuotaInicial', header: 'Valor cuota inicial', width: 170, sortable: true, align: 'right', render: (f) => formatCOP(f.valorCuotaInicial) },
  { id: 'abonadoCuotaInicial', header: 'Abonado cuota inicial', width: 190, sortable: true, align: 'right', tone: 'success', render: (f) => formatCOP(f.abonadoCuotaInicial) },
  { id: 'fechaSaldoContraentrega', header: 'Terminación de obra', width: 170, sortable: true, render: (f) => formatDate(f.fechaSaldoContraentrega) },
  { id: 'valorSaldoContraentrega', header: 'Valor saldo contraentrega', width: 180, sortable: true, align: 'right', render: (f) => formatCOP(f.valorSaldoContraentrega) },
  { id: 'totalAbonado', header: 'Total abonado del inmueble', width: 200, sortable: true, align: 'right', tone: 'success', render: (f) => formatCOP(f.totalAbonado) },
  { id: 'pendienteRecaudar', header: 'Por recaudar', width: 180, sortable: true, align: 'right', tone: 'warning', render: (f) => formatCOP(pendienteDe(f)) },
  { id: 'cuotasEnMora', header: 'Cuotas vencidas (total)', width: 130, sortable: true, align: 'right', tone: 'danger', render: (f) => (f.cuotasEnMora ? f.cuotasEnMora : '—') },
  { id: 'montoEnMora', header: 'Valor cuotas vencidas (total)', width: 190, sortable: true, align: 'right', tone: 'danger', render: (f) => (f.montoEnMora ? formatCOP(f.montoEnMora) : '—') },
];
// Columnas en pantalla (rediseño 2026-12-03, mockup Dashboard): el inmueble en dos líneas (nomenclatura y su ubicación),
// valor, abonado, por recaudar y lo vencido. Las demás cifras siguen en el Excel.
// Sin repetir: en Isla Laguna o The Plaza la etapa y el frente se llaman igual.
const ubicacionInmueble = (f) => [...new Set([f.etapa ? etiquetaEtapa(f.etapa) : null, f.frente, f.torre != null ? `Torre ${f.torre}` : null].filter(Boolean))].join(' · ');
const COLUMNAS_FIJAS = [
  {
    id: 'unidad', header: 'Inmueble', width: 230, sortable: true, className: styles.celdaInmueble,
    render: (f) => (
      <>
        {f.negocioId
          ? <Link className={styles.unidad} to={`/negocios/inv-${f.id}`} onClick={(e) => e.stopPropagation()}>{f.unidad ?? '—'}</Link>
          : <span className={styles.unidad}>{f.unidad ?? '—'}</span>}
        <span className={styles.sub}>{ubicacionInmueble(f) || '—'}</span>
      </>
    ),
  },
  { id: 'valorInmueble', header: 'Valor del inmueble', width: 170, sortable: true, align: 'right', render: (f) => formatCOP(f.valorInmueble) },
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
const COLUMNAS_STICKY_IDS = ['unidad'];
// Estimado a partir de los anchos declarados en <colgroup> -- solo sirve de
// semilla para el primer render (evita un parpadeo con las columnas
// superpuestas antes de medir). El offset real que se usa para pintar viene
// de `stickyLefts` en TablaDashboard, medido del DOM, porque el ancho
// RENDERIZADO no coincide con el declarado (ver el comentario de cabecera).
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

// Mismos colores que la tabla en pantalla, como ARGB, para que el Excel
// exportado se vea igual (columnas fijas en azul marca, meses pares/impares
// alternados, filas resaltadas en ambar).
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

export function DashboardPage() {
  const [filtros, setFiltros] = useEstadoRetorno('dashboard-recaudo:filtros', {
    search: '', etapa: [], frente: [], torre: [], conMovimientos: false, mesDesde: '', mesHasta: '',
  });
  const [vistaMeses, setVistaMeses] = useEstadoRetorno('dashboard-recaudo:vista', 'ambos'); // 'ambos' | 'esperado' | 'recaudado'
  const [alcancePlan, setAlcancePlan] = useEstadoRetorno('dashboard-recaudo:plan', 'ambos'); // 'ambos' | 'inicial' | 'contraentrega'
  const [pagina, setPagina] = useEstadoRetorno('dashboard-recaudo:pagina', 1);
  const [sort, setSort] = useEstadoRetorno('dashboard-recaudo:sort', { key: null, direction: null });
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [exportando, setExportando] = useState(false);
  const [filasResaltadas, setFilasResaltadas] = useState(() => new Set());
  const [menuContextual, setMenuContextual] = useState(null); // { x, y, fila } | null
  const [enfocado, toggleEnfocado] = useModoEnfocado();

  useEffect(() => {
    setCargando(true);
    setError(null);
    getDashboardRecaudo({
      search: filtros.search || undefined,
      etapa: filtros.etapa || undefined,
      frente: filtros.frente || undefined,
      torre: filtros.torre || undefined,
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

  // Cambiar Etapa limpia el Frente elegido solo si ya no pertenece a la
  // nueva etapa (y Torre se limpia con el); cambiar Frente siempre limpia
  // Torre -- mismo criterio de cascada que Resumen/Negocios/Inventario.
  function actualizarCascada(campo, valor) {
    setFiltros((prev) => ({ ...prev, ...podarSeleccion(meta, { etapa: prev.etapa, frente: prev.frente, torre: prev.torre, [campo]: valor }) }));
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
  const frenteOptions = frentesDisponibles(meta, filtros.etapa);
  const torreOptions = torresDisponibles(meta, filtros.etapa, filtros.frente);
  const hasFilters = filtros.search || filtros.etapa.length || filtros.frente.length || filtros.torre.length || filtros.conMovimientos
    || filtros.mesDesde || filtros.mesHasta || vistaMeses !== 'ambos' || alcancePlan !== 'ambos';

  function clearFilters() {
    setFiltros({ search: '', etapa: [], frente: [], torre: [], conMovimientos: false, mesDesde: '', mesHasta: '' });
    setVistaMeses('ambos');
    setAlcancePlan('ambos');
    setPagina(1);
  }

  async function handleExport() {
    setExportando(true);
    try {
      const res = await getDashboardRecaudo({
        search: filtros.search || undefined,
        etapa: filtros.etapa || undefined,
        frente: filtros.frente || undefined,
        torre: filtros.torre || undefined,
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
          } else if (f.key === 'torre') {
            cell.value = n.torre != null ? `Torre ${n.torre}` : '';
          } else if (f.key === 'etapa') {
            cell.value = n.etapa ? etiquetaEtapa(n.etapa) : '';
          } else if (f.key === 'unidad') {
            cell.value = n.unidad ?? '';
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
        ws.mergeCells(rowNum, 1, rowNum, 4);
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
          if (i < 4) return;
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
      a.download = `dashboard-plan-vs-recaudo${sufijoAlcance}-${new Date().toISOString().slice(0, 10)}.xlsx`;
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
          {!enfocado && <p className={dashStyles.subtitle}>Compara, inmueble por inmueble y mes a mes, lo que espera el plan de pagos de Zoho contra lo que la fiducia registra como pagado.</p>}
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
          <BuscadorLista value={filtros.search} onChange={(v) => actualizarFiltro('search', v)} placeholder="Nomenclatura o frente/torre…" ancho={300} />
          {(meta.etapasDisponibles?.length ?? 0) > 0 && (
            <FiltroCompacto etiqueta="Etapa" activo={filtros.etapa.length > 0}>
              <MultiSelect options={meta.etapasDisponibles.map((et) => ({ value: et, label: etiquetaEtapa(et) }))} value={filtros.etapa} onChange={(v) => actualizarCascada('etapa', v)} placeholder="Todas" />
            </FiltroCompacto>
          )}
          {(meta.frentesDisponibles?.length ?? 0) > 0 && (
            <FiltroCompacto etiqueta="Frente" activo={filtros.frente.length > 0}>
              <MultiSelect options={frenteOptions} value={filtros.frente} onChange={(v) => actualizarCascada('frente', v)} placeholder="Todos" />
            </FiltroCompacto>
          )}
          {filtros.frente.length > 0 && torreOptions.length > 0 && (
            <FiltroCompacto etiqueta="Torre" activo={filtros.torre.length > 0}>
              <MultiSelect options={torreOptions.map((tr) => ({ value: tr, label: `Torre ${tr}` }))} value={filtros.torre} onChange={(v) => actualizarFiltro('torre', v)} placeholder="Todas" />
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
          <SegmentoEtiquetado etiqueta="Plan" valor={alcancePlan} onChange={setAlcancePlan} opciones={[{ value: 'ambos', label: 'Ambos (100%)' }, { value: 'inicial', label: 'Cuota inicial (30%)' }, { value: 'contraentrega', label: 'Contraentrega (70%)' }]} />
          <Checkbox label="Solo con movimientos" checked={Boolean(filtros.conMovimientos)} onChange={(e) => actualizarFiltro('conMovimientos', e.target.checked)} />
        </div>
      </section>

      {error && !resultado && (
        <section className={styles.card}><ErrorCarga titulo="No se pudo cargar el plan de pagos." mensaje={error} onReintentar={() => setSort((s) => ({ ...s }))} /></section>
      )}

      {tf && !enfocado && (
        <FranjaCifras cifras={[
          { label: 'Valor del portafolio filtrado', valor: formatCOP(tf.valorPortafolio ?? 0), nota: `${totalInmuebles.toLocaleString('es-CO')} ${totalInmuebles === 1 ? 'inmueble' : 'inmuebles'}` },
          { label: 'Total abonado', valor: formatCOP(tf.totalAbonado ?? 0), nota: tf.valorPortafolio > 0 ? `${Math.round(((tf.totalAbonado ?? 0) / tf.valorPortafolio) * 100)}% del portafolio` : null, tono: 'success' },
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
              <h2 className={t.tarjetaTitulo}>Detalle por inmueble</h2>
              <p className={t.tarjetaAyuda}>Clic en el inmueble para ver el negocio y en la fila para resaltarla. Las columnas del inmueble quedan fijas al desplazarte por los meses.</p>
            </div>
            <span className={styles.notaCabeza}>Clic derecho: ver negocio, inmueble u oportunidad</span>
          </div>
        )}
        {error && resultado && <ErrorCarga titulo="No se pudo cargar el detalle por inmueble." mensaje={error} onReintentar={() => setSort((s) => ({ ...s }))} />}
        {cargando && !resultado ? (
          <p className={dashStyles.loadingState} style={{ padding: '16px 22px' }}>Cargando…</p>
        ) : !error && (
          <>
            <TablaDashboard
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
              enlace={(f) => (f.negocioId ? `/negocios/inv-${f.id}` : `/inventario/${f.id}`)}
              titulo={(f) => f.unidad ?? '—'}
              sub={(f) => [ubicacionInmueble(f), f.comprador].filter(Boolean).join(' · ')}
            />
          </>
        )}

        {meta.pagination && !error && (
          <Pagination page={pagina} pageSize={meta.pagination.limit} total={meta.pagination.total} onPageChange={setPagina} sustantivo="inmuebles" singular="inmueble" />
        )}
      </section>

      {menuContextual && (
        <div className={styles.contextMenu} style={{ top: menuContextual.y, left: menuContextual.x }} onClick={(e) => e.stopPropagation()}>
          <button
            className={styles.contextMenuItem}
            disabled={!menuContextual.fila.negocioId}
            onClick={() => { window.open(rutaApp(`/negocios/inv-${menuContextual.fila.id}`), '_blank'); setMenuContextual(null); }}
          >
            <Briefcase size={13} /> Ver negocio
          </button>
          <button className={styles.contextMenuItem} onClick={() => { window.open(rutaApp(`/inventario/${menuContextual.fila.id}`), '_blank'); setMenuContextual(null); }}>
            <Warehouse size={13} /> Ver inmueble
          </button>
          <button
            className={styles.contextMenuItem}
            disabled={!menuContextual.fila.opportunityId}
            onClick={() => { window.open(rutaApp(`/oportunidades/${menuContextual.fila.opportunityId}`), '_blank'); setMenuContextual(null); }}
          >
            <ExternalLink size={13} /> Ver oportunidad
          </button>
        </div>
      )}
    </div>
  );
}

function TablaDashboard({ filas, mesesFiltrados, vistaMeses, alcancePlan, totales, totalesColumnasFijas, filasResaltadas, toggleResaltado, abrirMenuContextual, sort, onSort, mesHoy, hayFiltros, onLimpiar }) {
  const scrollRef = useRef(null);
  const stickyRefs = useRef({});
  const [stickyLefts, setStickyLefts] = useState(() => ({ ...STICKY_LEFT_ESTIMADO }));

  // Re-mide despues de cada render que pueda cambiar el ancho real de las
  // columnas fijas (filas nuevas con contenido mas largo, cambio de mes/
  // vista que agrega/quita columnas de mes y puede correr el layout).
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
                    <InfoTooltip text={INFO_COLUMNAS_DASHBOARD_BAIA[col.id]} ajustado>{col.header}</InfoTooltip>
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
                {vistaMeses !== 'recaudado' && <th className={`${styles.thMes} ${mesIdx % 2 === 1 ? styles.thMesImpar : ''} ${mesIdx > 0 ? styles.bordeMes : ''}`}><InfoTooltip text={INFO_MES_DASHBOARD_BAIA.proyectado} ajustado>Proyectado</InfoTooltip></th>}
                {vistaMeses !== 'esperado' && <th className={`${styles.thMes} ${mesIdx % 2 === 1 ? styles.thMesImpar : ''} ${vistaMeses === 'recaudado' && mesIdx > 0 ? styles.bordeMes : ''}`}><InfoTooltip text={INFO_MES_DASHBOARD_BAIA.recaudado} ajustado>Recaudado</InfoTooltip></th>}
                <th className={`${styles.thMes} ${mesIdx % 2 === 1 ? styles.thMesImpar : ''}`}><InfoTooltip text={INFO_MES_DASHBOARD_BAIA.porRecaudar} ajustado>Por recaudar</InfoTooltip></th>
              </Fragment>
            ))}
          </tr>
        </thead>
        {mesesFiltrados.length > 0 && (
          <tfoot>
            <tr className={styles.filaTotal}>
              <td className={`${styles.sticky} ${styles.totalLabel}`} style={{ left: 0 }}>Total del portafolio filtrado</td>
              <td className={styles.numCell}>{formatCOP(totalesColumnasFijas?.valorInmueble ?? 0)}</td>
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
              <VacioSinResultados titulo="Ningún inmueble coincide con estos filtros" onLimpiar={hayFiltros ? onLimpiar : undefined} />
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
