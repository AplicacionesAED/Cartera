// Puerto de zoho-payment-tracker/frontend -- pagina "Cartera en Gestion"
// (CarteraMora.jsx). Backend: modules/dashboard/dashboard.service.js#
// obtenerCarteraMora (GET /negocios/cartera-mora) -- ya trae conteos/
// porRangoMora/resumen completos, este modulo es 100% de presentacion.
// Comparte con el modulo Dashboard (../dashboard/) el backend y las piezas
// de los tableros (Tablero.jsx).
//
// "Antigüedad de la mora" es la grilla de tarjetas clicables del legado
// (label/count/monto, click filtra la tabla por ese rango) -- portada tal
// cual, no el OrdinalBarChart (ApexCharts) que usan los demas graficos de
// este dashboard.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import ExcelJS from 'exceljs';
import { Briefcase, Warehouse, ExternalLink, Clock, Repeat, Check, Download } from 'lucide-react';
import { MultiSelect } from '../../components/ui/MultiSelect.jsx';
import { frentesDisponibles, torresDisponibles, podarSeleccion } from '../../utils/cascadaFiltros.js';
import { SortHeader } from '../../components/ui/SortHeader.jsx';
import { INFO_COLUMNAS_CARTERA_BAIA } from './infoColumnasCarteraBaia.js';
import { Button } from '../../components/ui/Button.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { CargaPantalla, ErrorCarga, FilaEstado, VacioSinResultados, useAvisos } from '../../components/estados/index.js';
import { ariaSort } from '../../hooks/useSortableTable.js';
import { useEstadoRetorno } from '../../hooks/useEstadoRetorno.js';
import { useReflejarVista } from '../../hooks/useVistaEnUrl.js';
import { getCarteraMora } from '../../api/dashboard.js';
import { updateFlagsNegocio } from '../../api/negocios.js';
import { formatCOP, formatDate } from '../../utils/format.js';
import { etiquetaEtapa } from '../../utils/etapas.js';
import { CeldaComprador, ChipDias, BarraMora, ValorVencido } from './CarteraCeldas.jsx';
import { FranjaCifras, PestanasSubrayadas, FiltroCompacto, BuscadorLista } from '../dashboard/Tablero.jsx';
import { RangosMora, CarteraAlDia } from './RangosMora.jsx';
import dashStyles from '../dashboard/Dashboard.module.css';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import styles from './CarteraMoraPage.module.css';
import { rutaApp } from '../../utils/rutas.js';

// Misma paleta que dashboard/DashboardPage.jsx#COLOR_EXCEL -- mismo lenguaje
// visual para cualquier .xlsx que exporte este dashboard, Cartera incluida.
const COLOR_EXCEL = {
  headerFijaBg: 'FF1B21A6',
  headerTexto: 'FFFFFFFF',
  filaImparBg: 'FFF8FAFC',
  filaParBg: 'FFFFFFFF',
  textoPendiente: 'FFB45309',
  textoVencido: 'FFDC2626',
};

// Un builder compartido para las 2 vistas (inicial/contraentrega) -- misma
// filosofía que `ResumenPage.jsx#handleExportConsolidado`: el Excel es una
// foto fiel de lo que ya se ve en pantalla (mismas columnas, mismo color por
// tono que `tonoWarning`/`tonoDanger` en la tabla), no una re-derivación.
const EXCEL_COLUMNAS_INICIAL = [
  { key: 'etapa', header: 'ETAPA', width: 30, align: 'left', render: (f) => (f.etapa ? etiquetaEtapa(f.etapa) : '—') },
  { key: 'frenteTorre', header: 'FRENTE/TORRE', width: 20, align: 'left', render: (f) => f.frenteTorre || '—' },
  { key: 'unidad', header: 'UNIDAD', width: 16, align: 'left', render: (f) => f.unidad ?? '—' },
  { key: 'comprador', header: 'COMPRADOR', width: 32, align: 'left', render: (f) => f.comprador ?? '—' },
  { key: 'fechaContrato', header: 'FECHA DE CONTRATO', width: 18, isDate: true, render: (f) => (f.fechaContrato ? new Date(f.fechaContrato) : null) },
  { key: 'referencia', header: 'REFERENCIA', width: 16, align: 'left', render: (f) => f.referencia ?? '—' },
  { key: 'area', header: 'ÁREA (M²)', width: 12, numFmt: '#,##0.00', render: (f) => f.area ?? null },
  { key: 'valorInmueble', header: 'VALOR APARTAMENTO', width: 20, numFmt: '#,##0', render: (f) => f.valorInmueble ?? 0 },
  { key: 'valorM2', header: 'VALOR M²', width: 16, numFmt: '#,##0', render: (f) => (f.valorM2 != null ? Math.round(f.valorM2) : null) },
  { key: 'totalAbonado', header: 'VALOR ABONADO (CONCILIACIÓN)', width: 24, numFmt: '#,##0', render: (f) => f.totalAbonado ?? 0 },
  { key: 'cuotasEnMora', header: 'CUOTAS MORA', width: 14, numFmt: '#,##0', render: (f) => f.cuotasEnMora ?? 0 },
  { key: 'maxDiasAtraso', header: 'DÍAS ATRASO', width: 14, numFmt: '#,##0', tono: 'warning', render: (f) => f.maxDiasAtraso ?? 0 },
  { key: 'montoEnMora', header: 'VALOR VENCIDO', width: 20, numFmt: '#,##0', tono: 'danger', render: (f) => f.montoEnMora ?? 0 },
  { key: 'pctEnMora', header: '% EN MORA', width: 13, numFmt: '0.0"%"', tono: 'danger', render: (f) => f.pctEnMora ?? 0 },
];
const EXCEL_COLUMNAS_CONTRAENTREGA = [
  { key: 'etapa', header: 'ETAPA', width: 30, align: 'left', render: (f) => (f.etapa ? etiquetaEtapa(f.etapa) : '—') },
  { key: 'frenteTorre', header: 'FRENTE/TORRE', width: 20, align: 'left', render: (f) => f.frenteTorre || '—' },
  { key: 'unidad', header: 'UNIDAD', width: 16, align: 'left', render: (f) => f.unidad ?? '—' },
  { key: 'comprador', header: 'COMPRADOR', width: 32, align: 'left', render: (f) => f.comprador ?? '—' },
  { key: 'fechaContrato', header: 'FECHA DE CONTRATO', width: 18, isDate: true, render: (f) => (f.fechaContrato ? new Date(f.fechaContrato) : null) },
  { key: 'referencia', header: 'REFERENCIA', width: 16, align: 'left', render: (f) => f.referencia ?? '—' },
  { key: 'fechaSaldoContraentrega', header: 'FECHA VENCIDA', width: 16, isDate: true, tono: 'warning', render: (f) => (f.fechaSaldoContraentrega ? new Date(f.fechaSaldoContraentrega) : null) },
  { key: 'montoEnMora', header: 'VALOR PENDIENTE', width: 20, numFmt: '#,##0', tono: 'danger', render: (f) => f.montoEnMora ?? 0 },
];

function construirLibroCarteraMora(filas, columnas, nombreHoja) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(nombreHoja);
  const fillSolida = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

  columnas.forEach((col, i) => { ws.getColumn(i + 1).width = col.width; });

  const headerRow = ws.getRow(1);
  columnas.forEach((col, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = col.header;
    cell.fill = fillSolida(COLOR_EXCEL.headerFijaBg);
    cell.font = { bold: true, color: { argb: COLOR_EXCEL.headerTexto }, size: 11 };
    cell.alignment = { vertical: 'middle', horizontal: col.align === 'left' ? 'left' : 'center', wrapText: true };
  });
  headerRow.height = 22;

  filas.forEach((fila, idx) => {
    const row = ws.getRow(idx + 2);
    const bgFila = idx % 2 === 1 ? COLOR_EXCEL.filaImparBg : COLOR_EXCEL.filaParBg;
    columnas.forEach((col, i) => {
      const cell = row.getCell(i + 1);
      cell.value = col.render(fila);
      if (col.numFmt) cell.numFmt = col.numFmt;
      if (col.isDate) cell.numFmt = 'dd/mm/yyyy';
      cell.alignment = { vertical: 'middle', horizontal: col.align === 'left' ? 'left' : 'center' };
      cell.fill = fillSolida(bgFila);
      if (col.tono === 'warning') cell.font = { color: { argb: COLOR_EXCEL.textoPendiente } };
      else if (col.tono === 'danger') cell.font = { color: { argb: COLOR_EXCEL.textoVencido } };
    });
  });

  ws.views = [{ state: 'frozen', ySplit: 1 }];
  return wb;
}

async function descargarLibroCarteraMora(wb, nombreArchivo) {
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo;
  a.click();
  URL.revokeObjectURL(url);
}

function fmtPct(v) {
  return v == null ? '—' : `${v.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

const numero = (v) => Number(v ?? 0).toLocaleString('es-CO');
const fmtArea = (v) => v.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// "Etapa 1 · Kabo · Torre 1": la ubicación del inmueble bajo su nomenclatura.
function ubicacion(f) {
  return [...new Set([f.etapa ? etiquetaEtapa(f.etapa) : null, f.frente, f.torre != null ? `Torre ${f.torre}` : null].filter(Boolean))].join(' · ');
}

// "Ref. 10070142 · 14 mar 2024": referencia de recaudo y fecha de contrato bajo el comprador.
function subComprador(f) {
  return [f.referencia ? `Ref. ${f.referencia}` : null, f.fechaContrato ? formatDate(f.fechaContrato) : null].filter(Boolean).join(' · ');
}

const LIMIT = 50;
// El orden principal de Cartera es por Etapa; es también al que se vuelve cuando el
// ciclo asc -> desc de cualquier columna se cierra (nunca queda "sin orden", que
// mostraba la lista por días de atraso).
const ORDEN_POR_DEFECTO = { key: 'etapa', direction: 'asc' };
const OPCIONES_TRAMITE = [
  { value: '', label: 'Todos' },
  { value: 'en_tramite', label: 'En trámite' },
  { value: 'no_en_tramite', label: 'No en trámite' },
  { value: 'canje', label: 'Canjes' },
];

// Misma regla que el backend (obtenerCarteraMora) -- se usa acá para saber,
// apenas se marca/desmarca un flag, si la fila debe seguir visible bajo el
// filtro de trámite actual sin esperar una respuesta del servidor.
function cumpleFiltroTramite(fila, tramite) {
  if (tramite === 'canje') return !!fila.esCanje;
  if (fila.esCanje) return false;
  if (tramite === 'en_tramite') return !!fila.enTramite;
  if (tramite === 'no_en_tramite') return !fila.enTramite;
  return true;
}

export function CarteraMoraPage() {
  const [filtros, setFiltros] = useEstadoRetorno('cartera-mora:filtros', { search: '', etapa: [], frente: [], torre: [], tramite: '', vista: 'inicial', rango: '' });
  const [pagina, setPagina] = useEstadoRetorno('cartera-mora:pagina', 1);

  // Enlaces desde Inicio (?vista=&rango=): aplican esos filtros una vez y limpian la URL. Si solo trae ?vista (la pestaña que
  // useReflejarVista deja en la direccion: recargar, Atras, un enlace copiado), solo elige esa pestaña y respeta los demas filtros.
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    const vista = searchParams.get('vista');
    const rango = searchParams.get('rango');
    const buscar = searchParams.get('buscar');
    const tramite = searchParams.get('tramite');
    if (!vista && !rango && !buscar) return;
    if (!rango && !buscar && !tramite) {
      if (vista === 'contraentrega' || vista === 'inicial') setFiltros((f) => (f.vista === vista ? f : { ...f, vista }));
      return;
    }
    setFiltros(() => ({ search: buscar ?? '', etapa: [], frente: [], torre: [], tramite: tramite ?? '', vista: vista === 'contraentrega' ? 'contraentrega' : 'inicial', rango: rango ?? '' }));
    setPagina(1);
    setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useReflejarVista(filtros.vista, 'inicial');
  const [sort, setSort] = useEstadoRetorno('cartera-mora:sort-v3', ORDEN_POR_DEFECTO);
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [exportando, setExportando] = useState(false);
  const [menuContextual, setMenuContextual] = useState(null);
  const avisos = useAvisos();

  // Contador compartido entre la carga normal y el refresco silencioso tras
  // marcar un flag -- varias peticiones pueden estar en vuelo a la vez y no
  // siempre responden en el mismo orden en que se pidieron.
  const ultimaPeticionRef = useRef(0);

  const cargar = useCallback(async (p, { silencioso = false } = {}) => {
    const miId = ++ultimaPeticionRef.current;
    if (!silencioso) setCargando(true);
    try {
      const res = await getCarteraMora({
        search: filtros.search || undefined,
        etapa: filtros.etapa || undefined,
        frente: filtros.frente || undefined,
        torre: filtros.torre || undefined,
        rango: filtros.rango || undefined,
        vista: filtros.vista,
        tramite: filtros.tramite || undefined,
        sortBy: sort.key ?? undefined,
        sortDir: sort.direction ?? undefined,
        page: p,
        limit: LIMIT,
      });
      if (miId !== ultimaPeticionRef.current) return;
      setResultado(res.data);
      setPagina(p);
      setError(null);
    } catch (err) {
      if (miId !== ultimaPeticionRef.current) return;
      setError(err.message);
    } finally {
      if (miId === ultimaPeticionRef.current && !silencioso) setCargando(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtros, sort]);

  useEffect(() => { cargar(1); }, [cargar]);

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

  function actualizarFiltro(campo, valor) {
    setFiltros((prev) => ({ ...prev, [campo]: valor }));
    setPagina(1);
  }

  function actualizarCascada(campo, valor) {
    setFiltros((prev) => ({ ...prev, ...podarSeleccion(meta, { etapa: prev.etapa, frente: prev.frente, torre: prev.torre, [campo]: valor }) }));
    setPagina(1);
  }

  function toggleSort(key) {
    setSort((prev) => {
      if (prev.key !== key) return { key, direction: 'asc' };
      if (prev.direction === 'asc') return { key, direction: 'desc' };
      return ORDEN_POR_DEFECTO;
    });
  }

  // Clic en la fila abre el registro (negocio o, si no tiene negocio, el inmueble). Se ignora si el
  // clic fue sobre un enlace/botón o si el usuario estaba seleccionando texto.
  function abrirFila(e, fila) {
    if (e.target.closest('a, button, input, select')) return;
    if (window.getSelection()?.toString()) return;
    const destino = fila.negocioId ? `/negocios/inv-${fila.id}` : `/inventario/${fila.id}`;
    if (destino) navigate(destino);
  }

  function abrirMenuContextual(e, fila) {
    e.preventDefault();
    setMenuContextual({ x: e.clientX, y: e.clientY, fila });
  }

  // Marca/quita "en trámite" o "canje" desde el clic derecho -- actualización
  // optimista: la fila cambia (o desaparece, si deja de cumplir el filtro de
  // trámite actual) al toque. El PATCH real y el refresco de los KPIs/
  // contadores pasan de fondo (silencioso). Si algo falla, se recarga de
  // verdad para no quedar en un estado inconsistente.
  async function handleToggleFlag(fila, campo) {
    setMenuContextual(null);
    if (!fila.negocioId) return;
    const nuevoValor = !fila[campo];
    const filaActualizada = { ...fila, [campo]: nuevoValor };
    const siguesCumpliendo = cumpleFiltroTramite(filaActualizada, filtros.tramite);

    setResultado((prev) => {
      if (!prev) return prev;
      const data = siguesCumpliendo
        ? prev.data.map((f) => (f.id === fila.id ? filaActualizada : f))
        : prev.data.filter((f) => f.id !== fila.id);
      const pagination = siguesCumpliendo ? prev.pagination : { ...prev.pagination, total: Math.max(0, prev.pagination.total - 1) };
      return { ...prev, data, pagination };
    });

    try {
      await updateFlagsNegocio(fila.negocioId, { [campo]: nuevoValor });
      cargar(pagina, { silencioso: true });
    } catch (err) {
      cargar(pagina);
      if (err.status === 404) {
        avisos.error('No se pudo actualizar: esta fila quedó desactualizada (probablemente se recargó la cartera desde Excel). Actualiza la página e intenta de nuevo.');
      } else {
        avisos.error(`No se pudo actualizar el negocio: ${err.message}`);
      }
    }
  }

  async function handleExport() {
    setExportando(true);
    try {
      const res = await getCarteraMora({
        search: filtros.search || undefined,
        etapa: filtros.etapa || undefined,
        frente: filtros.frente || undefined,
        torre: filtros.torre || undefined,
        rango: filtros.rango || undefined,
        vista: filtros.vista,
        tramite: filtros.tramite || undefined,
        sortBy: sort.key ?? undefined,
        sortDir: sort.direction ?? undefined,
        page: 1,
        limit: 9999,
      });
      const filas = res.data.data.map((f) => ({ ...f, frenteTorre: [f.frente, f.torre].filter(Boolean).join(' / ') }));
      const columnas = filtros.vista === 'contraentrega' ? EXCEL_COLUMNAS_CONTRAENTREGA : EXCEL_COLUMNAS_INICIAL;
      const wb = construirLibroCarteraMora(filas, columnas, 'Cartera en Gestión');
      await descargarLibroCarteraMora(wb, `cartera-en-gestion-${filtros.vista}-${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (err) {
      setError(err.message);
    } finally {
      setExportando(false);
    }
  }

  const meta = resultado ?? {};
  const resumen = meta.resumen ?? {};
  const porRangoMora = meta.porRangoMora ?? [];
  const conteos = meta.conteos ?? {};
  const conteosTramite = meta.conteosTramite ?? {};
  const frenteOptions = frentesDisponibles(meta, filtros.etapa);
  const torreOptions = torresDisponibles(meta, filtros.etapa, filtros.frente);
  const hasFilters = filtros.search || filtros.etapa.length || filtros.frente.length || filtros.torre.length || filtros.rango || filtros.tramite;

  function clearFilters() {
    setFiltros((prev) => ({ ...prev, search: '', etapa: [], frente: [], torre: [], rango: '', tramite: '' }));
    setPagina(1);
  }

  const esContraentrega = filtros.vista === 'contraentrega';
  const filas = meta.data ?? [];
  const columnas = esContraentrega ? 4 : 7;
  const rangoActivo = porRangoMora.find((x) => x.rango === filtros.rango);
  const sinMora = !esContraentrega && resultado && !hasFilters && (resumen.negociosEnMora ?? 0) === 0;

  return (
    <div className={dashStyles.page}>
      <div className={dashStyles.header}>
        <div className={dashStyles.headerText}>
          <h1 className={dashStyles.title}>Cartera en gestión</h1>
          <p className={dashStyles.subtitle}>
            {esContraentrega
              ? 'Inmuebles cuyo saldo contraentrega ya venció. Puede reflejar que aún no se ha escriturado, no necesariamente mora activa de cobranza.'
              : 'Negocios con cuotas atrasadas de la cuota inicial, calculadas en vivo contra los movimientos de la fiducia. No incluye el saldo contraentrega.'}
          </p>
        </div>
        <Button variant="secondary" onClick={handleExport} disabled={exportando || !resultado || meta.pagination?.total === 0}>
          <Download size={16} /> {exportando ? 'Exportando…' : 'Exportar a Excel'}
        </Button>
      </div>

      <PestanasSubrayadas
        ariaLabel="Vista de cartera"
        valor={filtros.vista}
        onChange={(v) => { setFiltros((prev) => ({ ...prev, vista: v, rango: '' })); setPagina(1); }}
        opciones={[
          { value: 'inicial', label: 'Cuota inicial (mora activa)', cuenta: resultado ? numero(conteos.inicial) : null },
          { value: 'contraentrega', label: 'Saldo contraentrega vencido', cuenta: resultado ? numero(conteos.contraentrega) : null },
        ]}
      />

      {!resultado && error && (
        <section className={p.lista}><ErrorCarga titulo="No se pudo cargar la cartera." mensaje={error} onReintentar={() => cargar(pagina)} /></section>
      )}
      {!resultado && !error && <CargaPantalla filas={6} />}

      {resultado && (sinMora ? (
        <CarteraAlDia contraentrega={conteos.contraentrega ?? 0} onVerContraentrega={() => setFiltros((prev) => ({ ...prev, vista: 'contraentrega', rango: '' }))} />
      ) : (
        <>
          {esContraentrega ? (
            <FranjaCifras cifras={[
              { label: 'Saldo vencido por cobrar', valor: formatCOP(resumen.totalMontoEnMora), nota: 'Lo que falta de la última cuota del plan', tono: (resumen.totalMontoEnMora ?? 0) > 0 ? 'danger' : null },
              { label: 'Inmuebles con el saldo vencido', valor: numero(resumen.negociosEnMora), nota: 'Hay que actualizar su plan de pagos en Zoho' },
            ]} />
          ) : (
            <FranjaCifras cifras={[
              { label: 'Monto en mora', valor: formatCOP(resumen.totalMontoEnMora), nota: 'Lo que falta pagar de las cuotas vencidas', tono: (resumen.totalMontoEnMora ?? 0) > 0 ? 'danger' : null },
              { label: 'Negocios en mora', valor: numero(resumen.negociosEnMora), nota: 'Con al menos una cuota vencida' },
              { label: 'Cuotas en mora', valor: numero(resumen.totalCuotasEnMora), nota: 'Vencidas y no cubiertas del todo' },
              { label: '% mora del portafolio', valor: fmtPct(resumen.pctMoraPortafolio), nota: 'Sobre lo esperado a la fecha', tono: (resumen.pctMoraPortafolio ?? 0) > 0 ? 'warning' : null },
            ]} />
          )}

          {!esContraentrega && porRangoMora.length > 0 && (
            <RangosMora rangos={porRangoMora} activo={filtros.rango} onElegir={(v) => actualizarFiltro('rango', v)} />
          )}

          <section className={p.lista} aria-label={esContraentrega ? 'Inmuebles con saldo vencido' : 'Negocios en mora'}>
            <div className={p.listaCabeza}>
              <h2 className={p.listaTitulo}>{esContraentrega ? 'Inmuebles con saldo vencido' : 'Negocios en mora'}</h2>
              <Tabs
                ariaLabel="Trámite o canje"
                value={filtros.tramite}
                onChange={(v) => actualizarFiltro('tramite', v)}
                tabs={OPCIONES_TRAMITE.map((o) => ({
                  key: o.value,
                  label: o.label,
                  badge: numero({ '': conteosTramite.todos, en_tramite: conteosTramite.enTramite, no_en_tramite: conteosTramite.noEnTramite, canje: conteosTramite.canje }[o.value]),
                }))}
              />
            </div>
            <div className={r.herramientas}>
              <BuscadorLista value={filtros.search} onChange={(v) => actualizarFiltro('search', v)} placeholder="Torre, comprador o referencia…" />
              {(meta.etapasDisponibles?.length ?? 0) > 0 && (
                <FiltroCompacto etiqueta="Etapa" activo={filtros.etapa.length > 0}>
                  <MultiSelect options={meta.etapasDisponibles.map((v) => ({ value: v, label: etiquetaEtapa(v) }))} value={filtros.etapa} onChange={(v) => actualizarCascada('etapa', v)} placeholder="Todas" />
                </FiltroCompacto>
              )}
              {(meta.frentesDisponibles?.length ?? 0) > 0 && (
                <FiltroCompacto etiqueta="Frente" activo={filtros.frente.length > 0}>
                  <MultiSelect options={frenteOptions} value={filtros.frente} onChange={(v) => actualizarCascada('frente', v)} placeholder="Todos" />
                </FiltroCompacto>
              )}
              {filtros.frente.length > 0 && torreOptions.length > 0 && (
                <FiltroCompacto etiqueta="Torre" activo={filtros.torre.length > 0}>
                  <MultiSelect options={torreOptions.map((v) => ({ value: v, label: `Torre ${v}` }))} value={filtros.torre} onChange={(v) => actualizarFiltro('torre', v)} placeholder="Todas" />
                </FiltroCompacto>
              )}
              {rangoActivo && (
                <FiltroCompacto etiqueta="Atraso" activo>
                  <select value={filtros.rango} onChange={(e) => actualizarFiltro('rango', e.target.value)} aria-label="Rango de atraso">
                    <option value="">Todos</option>
                    {porRangoMora.map((x) => <option key={x.rango} value={x.rango}>{x.label}</option>)}
                  </select>
                </FiltroCompacto>
              )}
              {hasFilters && <button type="button" className={r.limpiar} onClick={clearFilters}>Limpiar filtros</button>}
              <span className={styles.notaPie}>Clic derecho: marcar en trámite o canje</span>
            </div>

            {error && <ErrorCarga titulo={`No se pudo cargar la lista de ${esContraentrega ? 'inmuebles' : 'negocios en mora'}.`} mensaje={error} onReintentar={() => cargar(pagina)} />}

            {!error && (
              <div className={`${p.tableWrap} ${cargando ? styles.recargando : ''}`} data-lenis-prevent aria-busy={cargando}>
                <table className={`${p.table} ${styles.tabla}`} style={{ minWidth: esContraentrega ? 760 : 1120 }}>
                  <thead>
                    <tr>
                      <th aria-sort={ariaSort(sort, 'unidad')}><SortHeader label="Inmueble" sortKey="unidad" info={INFO_COLUMNAS_CARTERA_BAIA.unidad} sort={sort} onSort={toggleSort} /></th>
                      <th aria-sort={ariaSort(sort, 'comprador')}><SortHeader label="Comprador" sortKey="comprador" info={INFO_COLUMNAS_CARTERA_BAIA.comprador} sort={sort} onSort={toggleSort} /></th>
                      {esContraentrega ? (
                        <>
                          <th className={styles.der} aria-sort={ariaSort(sort, 'fechaSaldoContraentrega')}><SortHeader label="Fecha vencida" sortKey="fechaSaldoContraentrega" info={INFO_COLUMNAS_CARTERA_BAIA.fechaSaldoContraentrega} sort={sort} onSort={toggleSort} align="right" /></th>
                          <th className={styles.der} aria-sort={ariaSort(sort, 'montoEnMora')}><SortHeader label="Valor pendiente" sortKey="montoEnMora" info={INFO_COLUMNAS_CARTERA_BAIA.montoEnMora} sort={sort} onSort={toggleSort} align="right" /></th>
                        </>
                      ) : (
                        <>
                          <th className={styles.der} aria-sort={ariaSort(sort, 'valorInmueble')}><SortHeader label="Valor apartamento" sortKey="valorInmueble" info={INFO_COLUMNAS_CARTERA_BAIA.valorInmueble} sort={sort} onSort={toggleSort} align="right" /></th>
                          <th className={styles.der} aria-sort={ariaSort(sort, 'totalAbonado')}><SortHeader label="Valor abonado" sortKey="totalAbonado" info={INFO_COLUMNAS_CARTERA_BAIA.totalAbonado} sort={sort} onSort={toggleSort} align="right" /></th>
                          <th className={styles.der} aria-sort={ariaSort(sort, 'maxDiasAtraso')}><SortHeader label="Cuotas · atraso" sortKey="maxDiasAtraso" info={`${INFO_COLUMNAS_CARTERA_BAIA.cuotasEnMora} ${INFO_COLUMNAS_CARTERA_BAIA.maxDiasAtraso}`} sort={sort} onSort={toggleSort} align="right" /></th>
                          <th className={styles.der} aria-sort={ariaSort(sort, 'montoEnMora')}><SortHeader label="Valor vencido" sortKey="montoEnMora" info={INFO_COLUMNAS_CARTERA_BAIA.montoEnMora} sort={sort} onSort={toggleSort} align="right" /></th>
                          <th aria-sort={ariaSort(sort, 'pctEnMora')}><SortHeader label="% en mora" sortKey="pctEnMora" info={INFO_COLUMNAS_CARTERA_BAIA.pctEnMora} sort={sort} onSort={toggleSort} /></th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {filas.length === 0 ? (
                      <FilaEstado columnas={columnas}>
                        <VacioSinResultados titulo={esContraentrega ? 'Ningún inmueble coincide con estos filtros' : 'Ningún negocio en mora coincide con estos filtros'} onLimpiar={hasFilters ? clearFilters : undefined} />
                      </FilaEstado>
                    ) : filas.map((f) => (
                      <tr key={f.id} className={styles.fila} onClick={(e) => abrirFila(e, f)} onContextMenu={(e) => abrirMenuContextual(e, f)}>
                        <td data-movil="ancho">
                          <div className={styles.inmueble}>
                            <span className={styles.inmueblePrincipal}>
                              {f.negocioId ? <Link className={styles.unidad} to={`/negocios/inv-${f.id}`}>{f.unidad ?? f.id}</Link> : <span className={styles.unidad}>{f.unidad ?? '—'}</span>}
                              {f.esCanje ? <span className={styles.marca}><Badge variant="neutral">Canje</Badge></span> : f.enTramite ? <span className={styles.marca}><Badge variant="info">En trámite</Badge></span> : null}
                            </span>
                            <span className={styles.personaSub}>{ubicacion(f) || '—'}</span>
                          </div>
                        </td>
                        <td data-movil="ancho"><CeldaComprador nombre={f.comprador} sub={subComprador(f)} /></td>
                        {esContraentrega ? (
                          <>
                            <td className={`${styles.der} ${styles.tonoWarning}`} data-etiqueta="Fecha vencida">{formatDate(f.fechaSaldoContraentrega)}</td>
                            <td className={styles.der} data-etiqueta="Valor pendiente"><ValorVencido valor={f.montoEnMora} /></td>
                          </>
                        ) : (
                          <>
                            <td className={styles.der} data-movil="oculto">
                              <div className={styles.inmueble}>
                                <span>{f.valorInmueble != null ? formatCOP(f.valorInmueble) : '—'}</span>
                                {(f.area != null || f.valorM2 != null) && (
                                  <span className={styles.personaSub}>{[f.area != null ? `${fmtArea(f.area)} m²` : null, f.valorM2 != null ? `${formatCOP(f.valorM2)}/m²` : null].filter(Boolean).join(' · ')}</span>
                                )}
                              </div>
                            </td>
                            <td className={styles.der} data-movil="oculto">{f.totalAbonado != null ? formatCOP(f.totalAbonado) : '—'}</td>
                            <td className={styles.der} data-etiqueta="Cuotas · atraso"><span className={styles.cuotasAtraso}>{f.cuotasEnMora}<ChipDias dias={f.maxDiasAtraso} /></span></td>
                            <td className={styles.der} data-etiqueta="Valor vencido"><ValorVencido valor={f.montoEnMora} /></td>
                            <td data-etiqueta="% en mora"><BarraMora pct={f.pctEnMora} /></td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {meta.pagination && !error && (
              <Pagination page={pagina} pageSize={meta.pagination.limit} total={meta.pagination.total} onPageChange={cargar} sustantivo={esContraentrega ? 'inmuebles' : 'negocios'} singular={esContraentrega ? 'inmueble' : 'negocio'} />
            )}
          </section>
        </>
      ))}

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
          <div className={styles.contextMenuSep} />
          <button
            className={styles.contextMenuItem}
            disabled={!menuContextual.fila.negocioId}
            onClick={() => handleToggleFlag(menuContextual.fila, 'enTramite')}
          >
            <Clock size={13} className={styles.iconoTramite} />
            {menuContextual.fila.enTramite ? 'Quitar en trámite' : 'Marcar en trámite'}
            {menuContextual.fila.enTramite && <Check size={13} className={styles.checkActivo} />}
          </button>
          <button
            className={styles.contextMenuItem}
            disabled={!menuContextual.fila.negocioId}
            onClick={() => handleToggleFlag(menuContextual.fila, 'esCanje')}
          >
            <Repeat size={13} className={styles.iconoCanje} />
            {menuContextual.fila.esCanje ? 'Quitar canje' : 'Marcar canje'}
            {menuContextual.fila.esCanje && <Check size={13} className={styles.checkActivo} />}
          </button>
        </div>
      )}
    </div>
  );
}
