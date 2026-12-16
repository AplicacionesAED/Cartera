// "Cartera en Gestión" de Oliv (Jefe Gabriel, 2026-09-24: "Ahora el de
// Cartera", mismo pedido "tal cual Baía Kristal" que motivó Resumen/
// Dashboard). Puerto de cartera-mora/CarteraMoraPage.jsx -- backend YA
// existía casi completo (olivResumen.service.js#obtenerCarteraMora, GET
// /oliv/resumen/cartera-mora, montado sobre el mismo cache que Resumen/
// Dashboard) -- este módulo es 100% de presentación.
//
// Adaptaciones reales respecto a Baía Kristal (mismas 2 que Resumen/
// Dashboard, más una tercera propia de este módulo):
// 1. Sin columnas/filtros Etapa/Frente -- Oliv es un solo proyecto, solo
//    Torre (plano, sin cascada, mismo criterio que OlivDashboardPage).
// 2. Sin fila de Trámite/Canje ni el menú contextual para marcarlos --
//    esos 2 flags viven en `Negocio` (tabla real, editable) en Baía
//    Kristal; el "negocio" de Oliv es una vista compuesta calculada en
//    vivo (olivNegocio.service.js), sin ningún lugar donde persistir un
//    flag por negocio.
// 3. El menú contextual usa fila.id/inmuebleId/oportunidadId (mismo
//    contrato que OlivDashboardPage), no negocioId/opportunityId.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import ExcelJS from 'exceljs';
import { Briefcase, Warehouse, ExternalLink, Download } from 'lucide-react';
import { MultiSelect } from '../../components/ui/MultiSelect.jsx';
import { SortHeader } from '../../components/ui/SortHeader.jsx';
import { INFO_COLUMNAS_CARTERA_OLIV, INFO_COLUMNAS_CARTERA_OLIV_MORA } from './infoColumnasCarteraOliv.js';
import { Button } from '../../components/ui/Button.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { CargaPantalla, ErrorCarga, FilaEstado, VacioSinResultados } from '../../components/estados/index.js';
import { ariaSort } from '../../hooks/useSortableTable.js';
import { useEstadoRetorno } from '../../hooks/useEstadoRetorno.js';
import { useReflejarVista } from '../../hooks/useVistaEnUrl.js';
import { getCarteraMoraOliv } from '../../api/olivResumen.js';
import { formatCOP, formatDate } from '../../utils/format.js';
import { CeldaComprador, ChipDias, ValorVencido } from '../cartera-mora/CarteraCeldas.jsx';
import { RangosMora, CarteraAlDia } from '../cartera-mora/RangosMora.jsx';
import { FranjaCifras, PestanasSubrayadas, FiltroCompacto, BuscadorLista } from '../dashboard/Tablero.jsx';
import dashStyles from '../dashboard/Dashboard.module.css';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import styles from '../cartera-mora/CarteraMoraPage.module.css';
import { rutaApp } from '../../utils/rutas.js';
import { descargarInformeCarteraOliv } from './informeCarteraOliv.js';

// Misma paleta que dashboard/OlivDashboardPage.jsx#COLOR_EXCEL -- mismo
// lenguaje visual para cualquier .xlsx que exporte este dashboard, Cartera
// incluida.
const COLOR_EXCEL = {
  headerFijaBg: 'FF1B21A6',
  headerTexto: 'FFFFFFFF',
  filaImparBg: 'FFF8FAFC',
  filaParBg: 'FFFFFFFF',
  textoPendiente: 'FFB45309',
  textoVencido: 'FFDC2626',
};

// Un builder compartido para las 2 vistas (inicial/contraentrega) -- misma
// filosofía que en CarteraMoraPage.jsx (Baía Kristal): el Excel es una foto
// fiel de lo que ya se ve en pantalla (mismas columnas, mismo color por tono
// que `tonoWarning`/`tonoDanger` en la tabla), sin Etapa/Frente (Oliv es un
// solo proyecto, solo Torre).
const EXCEL_COLUMNAS_CONTRAENTREGA = [
  { key: 'torre', header: 'TORRE', width: 14, align: 'left', render: (f) => f.torre ?? '—' },
  { key: 'unidad', header: 'UNIDAD', width: 16, align: 'left', render: (f) => f.unidad ?? '—' },
  { key: 'comprador', header: 'COMPRADOR', width: 32, align: 'left', render: (f) => f.comprador ?? '—' },
  { key: 'referencia', header: 'REFERENCIA', width: 16, align: 'left', render: (f) => f.referenciaRecaudo ?? '' },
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

const LIMIT = 50;

export function OlivCarteraMoraPage() {
  const [filtros, setFiltros] = useEstadoRetorno('oliv-cartera-mora:filtros', { search: '', torre: [], estadoInmueble: [], vista: 'inicial', rango: '' });
  const [pagina, setPagina] = useEstadoRetorno('oliv-cartera-mora:pagina', 1);

  // Enlaces desde Inicio (?vista=&rango=): aplican esos filtros una vez y limpian la URL. Si solo trae ?vista (la pestaña que
  // useReflejarVista deja en la direccion: recargar, Atras, un enlace copiado), solo elige esa pestaña y respeta los demas filtros.
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    const vista = searchParams.get('vista');
    const rango = searchParams.get('rango');
    const buscar = searchParams.get('buscar');
    if (!vista && !rango && !buscar) return;
    if (!rango && !buscar) {
      if (vista === 'contraentrega' || vista === 'inicial') setFiltros((f) => (f.vista === vista ? f : { ...f, vista }));
      return;
    }
    setFiltros(() => ({ search: buscar ?? '', torre: [], estadoInmueble: [], vista: vista === 'contraentrega' ? 'contraentrega' : 'inicial', rango: rango ?? '' }));
    setPagina(1);
    setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useReflejarVista(filtros.vista, 'inicial');
  const [sort, setSort] = useEstadoRetorno('oliv-cartera-mora:sort', { key: null, direction: null });
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [exportando, setExportando] = useState(false);
  const [menuContextual, setMenuContextual] = useState(null);

  const ultimaPeticionRef = useRef(0);

  const cargar = useCallback(async (p) => {
    const miId = ++ultimaPeticionRef.current;
    setCargando(true);
    try {
      const res = await getCarteraMoraOliv({
        search: filtros.search || undefined,
        torre: filtros.torre || undefined,
        estadoInmueble: filtros.estadoInmueble || undefined,
        rango: filtros.rango || undefined,
        vista: filtros.vista,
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
      if (miId === ultimaPeticionRef.current) setCargando(false);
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

  function toggleSort(key) {
    setSort((prev) => {
      if (prev.key !== key) return { key, direction: 'asc' };
      if (prev.direction === 'asc') return { key, direction: 'desc' };
      return { key: null, direction: null };
    });
  }

  // Clic en la fila abre el registro (negocio o, si no tiene negocio, el inmueble). Se ignora si el
  // clic fue sobre un enlace/botón o si el usuario estaba seleccionando texto.
  function abrirFila(e, fila) {
    if (e.target.closest('a, button, input, select')) return;
    if (window.getSelection()?.toString()) return;
    const destino = `/oliv/negocios/${fila.id}`;
    if (destino) navigate(destino);
  }

  function abrirMenuContextual(e, fila) {
    e.preventDefault();
    setMenuContextual({ x: e.clientX, y: e.clientY, fila });
  }

  async function handleExport() {
    setExportando(true);
    try {
      const res = await getCarteraMoraOliv({
        search: filtros.search || undefined,
        torre: filtros.torre || undefined,
        estadoInmueble: filtros.estadoInmueble || undefined,
        rango: filtros.rango || undefined,
        vista: filtros.vista,
        sortBy: sort.key ?? undefined,
        sortDir: sort.direction ?? undefined,
        page: 1,
        limit: 9999,
      });
      const filas = res.data.data;
      const fecha = new Date().toISOString().slice(0, 10);
      if (filtros.vista === 'contraentrega') {
        const wb = construirLibroCarteraMora(filas, EXCEL_COLUMNAS_CONTRAENTREGA, 'Cartera en Gestión');
        await descargarLibroCarteraMora(wb, `oliv-cartera-en-gestion-${filtros.vista}-${fecha}.xlsx`);
      } else {
        // Vista inicial: formato de la plantilla "Informe de Cartera" (con fórmulas de Excel).
        await descargarInformeCarteraOliv(filas, `oliv-informe-de-cartera-${fecha}.xlsx`);
      }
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
  const hasFilters = filtros.search || filtros.torre.length || filtros.estadoInmueble.length || filtros.rango;

  function clearFilters() {
    setFiltros((prev) => ({ ...prev, search: '', torre: [], estadoInmueble: [], rango: '' }));
    setPagina(1);
  }

  const esContraentrega = filtros.vista === 'contraentrega';
  const filas = meta.data ?? [];
  const columnas = esContraentrega ? 4 : 7;
  const rangoActivo = porRangoMora.find((x) => x.rango === filtros.rango);
  const sinMora = !esContraentrega && resultado && !hasFilters && (resumen.negociosEnMora ?? 0) === 0 && resultado.cotizacionesDisponibles !== false;

  return (
    <div className={dashStyles.page}>
      <div className={dashStyles.header}>
        <div className={dashStyles.headerText}>
          <h1 className={dashStyles.title}>Cartera en gestión</h1>
          <p className={dashStyles.subtitle}>
            {esContraentrega
              ? 'Unidades cuyo saldo final ya venció. Puede reflejar que aún no se ha escriturado, no necesariamente mora activa de cobranza.'
              : 'En Oliv el plan de pagos sale de la cotización aceptada y los datos del negocio de HubSpot. Sin etapa ni frente, y sin marcas de trámite o canje.'}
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

      {resultado && resultado.cotizacionesDisponibles === false && <div className={dashStyles.formError}>No se pudo leer el plan de pagos de las cotizaciones (Centro de Aplicaciones Comerciales). Sin ese plan no se calcula la mora y esta tabla sale vacía. Revisa que esa aplicación esté en línea y vuelve a cargar.</div>}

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
              { label: 'Saldo vencido por cobrar', valor: formatCOP(resumen.totalMontoEnMora), nota: 'Lo que falta del saldo final del plan', tono: (resumen.totalMontoEnMora ?? 0) > 0 ? 'danger' : null },
              { label: 'Unidades con el saldo vencido', valor: numero(resumen.negociosEnMora), nota: 'Con la última cuota del plan vencida' },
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

          <section className={p.lista} aria-label={esContraentrega ? 'Unidades con saldo vencido' : 'Negocios en mora'}>
            <div className={p.listaCabeza}>
              <h2 className={p.listaTitulo}>{esContraentrega ? 'Unidades con saldo vencido' : 'Negocios en mora'}</h2>
              <span className={styles.notaPie}>Sin filtro de trámite o canje en Oliv</span>
            </div>
            <div className={r.herramientas}>
              <BuscadorLista value={filtros.search} onChange={(v) => actualizarFiltro('search', v)} placeholder="Torre, unidad, comprador o referencia…" />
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
              {rangoActivo && (
                <FiltroCompacto etiqueta="Atraso" activo>
                  <select value={filtros.rango} onChange={(e) => actualizarFiltro('rango', e.target.value)} aria-label="Rango de atraso">
                    <option value="">Todos</option>
                    {porRangoMora.map((x) => <option key={x.rango} value={x.rango}>{x.label}</option>)}
                  </select>
                </FiltroCompacto>
              )}
              {hasFilters && <button type="button" className={r.limpiar} onClick={clearFilters}>Limpiar filtros</button>}
            </div>

            {error && <ErrorCarga titulo={`No se pudo cargar la lista de ${esContraentrega ? 'unidades' : 'negocios en mora'}.`} mensaje={error} onReintentar={() => cargar(pagina)} />}

            {!error && (
              <div className={`${p.tableWrap} ${cargando ? styles.recargando : ''}`} data-lenis-prevent aria-busy={cargando}>
                <table className={`${p.table} ${styles.tabla}`} style={{ minWidth: esContraentrega ? 760 : 1120 }}>
                  <thead>
                    <tr>
                      <th aria-sort={ariaSort(sort, 'unidad')}><SortHeader label="Unidad" sortKey="unidad" info={INFO_COLUMNAS_CARTERA_OLIV_MORA.unidad} sort={sort} onSort={toggleSort} /></th>
                      <th aria-sort={ariaSort(sort, 'comprador')}><SortHeader label={esContraentrega ? 'Comprador' : 'Propietarios'} sortKey="comprador" info={INFO_COLUMNAS_CARTERA_OLIV_MORA.comprador} sort={sort} onSort={toggleSort} /></th>
                      {esContraentrega ? (
                        <>
                          <th className={styles.der} aria-sort={ariaSort(sort, 'fechaSaldoContraentrega')}><SortHeader label="Fecha vencida" sortKey="fechaSaldoContraentrega" info={INFO_COLUMNAS_CARTERA_OLIV.fechaSaldoContraentrega} sort={sort} onSort={toggleSort} align="right" /></th>
                          <th className={styles.der} aria-sort={ariaSort(sort, 'montoEnMora')}><SortHeader label="Valor pendiente" sortKey="montoEnMora" info={INFO_COLUMNAS_CARTERA_OLIV.montoEnMora} sort={sort} onSort={toggleSort} align="right" /></th>
                        </>
                      ) : (
                        <>
                          <th className={styles.der} aria-sort={ariaSort(sort, 'valorInmueble')}><SortHeader label="Valor venta" sortKey="valorInmueble" info={INFO_COLUMNAS_CARTERA_OLIV_MORA.valorInmueble} sort={sort} onSort={toggleSort} align="right" /></th>
                          <th className={styles.der} aria-sort={ariaSort(sort, 'valorCuotaInicial')}><SortHeader label="Cuota inicial" sortKey="valorCuotaInicial" info={`${INFO_COLUMNAS_CARTERA_OLIV_MORA.valorCuotaInicial} ${INFO_COLUMNAS_CARTERA_OLIV_MORA.credito}`} sort={sort} onSort={toggleSort} align="right" /></th>
                          <th className={styles.der} aria-sort={ariaSort(sort, 'totalAbonado')}><SortHeader label="Valor abonado" sortKey="totalAbonado" info={`${INFO_COLUMNAS_CARTERA_OLIV_MORA.totalAbonado} ${INFO_COLUMNAS_CARTERA_OLIV_MORA.pctRecaudo}`} sort={sort} onSort={toggleSort} align="right" /></th>
                          <th className={styles.der} aria-sort={ariaSort(sort, 'maxDiasAtraso')}><SortHeader label="Cuotas · días" sortKey="maxDiasAtraso" info={`${INFO_COLUMNAS_CARTERA_OLIV_MORA.cuotasEnMora} ${INFO_COLUMNAS_CARTERA_OLIV_MORA.maxDiasAtraso}`} sort={sort} onSort={toggleSort} align="right" /></th>
                          <th className={styles.der} aria-sort={ariaSort(sort, 'montoEnMora')}><SortHeader label="Valor vencido" sortKey="montoEnMora" info={INFO_COLUMNAS_CARTERA_OLIV_MORA.montoEnMora} sort={sort} onSort={toggleSort} align="right" /></th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {filas.length === 0 ? (
                      <FilaEstado columnas={columnas}>
                        <VacioSinResultados titulo={esContraentrega ? 'Ninguna unidad coincide con estos filtros' : 'Ningún negocio en mora coincide con estos filtros'} onLimpiar={hasFilters ? clearFilters : undefined} />
                      </FilaEstado>
                    ) : filas.map((f) => (
                      <tr key={f.id} className={styles.fila} onClick={(e) => abrirFila(e, f)} onContextMenu={(e) => abrirMenuContextual(e, f)}>
                        <td data-movil="ancho">
                          <div className={styles.inmueble}>
                            <Link className={styles.unidad} to={`/oliv/negocios/${f.id}`}>{f.unidad ?? f.id}</Link>
                            <span className={styles.personaSub}>
                              {esContraentrega
                                ? (f.torre ?? '—')
                                : [f.vista ? `Vista ${String(f.vista).toLowerCase()}` : null, f.area != null ? `${fmtArea(f.area)} m²` : null].filter(Boolean).join(' · ') || '—'}
                            </span>
                          </div>
                        </td>
                        <td data-movil="ancho">
                          <CeldaComprador
                            nombre={f.comprador}
                            sub={[f.referenciaRecaudo ? `Encargo ${f.referenciaRecaudo}` : null, f.fechaContrato ? formatDate(f.fechaContrato) : null].filter(Boolean).join(' · ')}
                          />
                        </td>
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
                                {f.valorM2 != null && <span className={styles.personaSub}>{formatCOP(f.valorM2)}/m²</span>}
                              </div>
                            </td>
                            <td className={styles.der} data-movil="oculto">
                              <div className={styles.inmueble}>
                                <span>{f.valorCuotaInicial != null ? formatCOP(f.valorCuotaInicial) : '—'}</span>
                                {f.credito != null && <span className={styles.personaSub}>Crédito {formatCOP(f.credito)}</span>}
                              </div>
                            </td>
                            <td className={styles.der} data-movil="oculto">
                              <div className={styles.inmueble}>
                                <span>{formatCOP(f.totalAbonado ?? 0)}</span>
                                <span className={styles.personaSub}>{[f.pctRecaudo != null ? fmtPct(f.pctRecaudo) : null, f.fechaSaldoContraentrega ? `pago ${formatDate(f.fechaSaldoContraentrega)}` : null].filter(Boolean).join(' · ')}</span>
                              </div>
                            </td>
                            <td className={styles.der} data-etiqueta="Cuotas · días"><span className={styles.cuotasAtraso}>{f.cuotasEnMora}<ChipDias dias={f.maxDiasAtraso} /></span></td>
                            <td className={styles.der} data-etiqueta="Valor vencido"><ValorVencido valor={f.montoEnMora} /></td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {meta.pagination && !error && (
              <Pagination page={pagina} pageSize={meta.pagination.limit} total={meta.pagination.total} onPageChange={cargar} sustantivo={esContraentrega ? 'unidades' : 'negocios'} singular={esContraentrega ? 'unidad' : 'negocio'} />
            )}
          </section>
        </>
      ))}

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
