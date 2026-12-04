// Adaptado de zoho-payment-tracker/frontend/src/pages/FiduciaMovimientos.jsx.
// Ojo: en el legado esta pantalla NO usa el endpoint propio de Fiducia
// (`/api/fiducia/movimientos`, que de hecho queda huérfano -- ninguna
// página lo llama) sino `/api/negocios/movimientos` (getAllNegocioMovimientos):
// todos los movimientos con el contexto de Negocio ya resuelto (Fideicomiso/
// Nomenclatura/Estado/compradores) -- ver negocio.service.js:listMovimientos,
// portado durante la fase de Negocios. Mismos filtros, misma fila expandible
// con el grid completo de campos crudos, y la misma exportación a Excel
// estilizada (ExcelJS -- xlsx/SheetJS no permite estilos en su build libre),
// con el color de marca de Cartera en vez del teal de Baía Kristal.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Search, Download, FileX2, ChevronDown } from 'lucide-react';
import ExcelJS from 'exceljs';
import { Button } from '../../components/ui/Button.jsx';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { ErrorCarga, FilaEstado, VacioSinDatos, VacioSinResultados } from '../../components/estados/index.js';
import { listMovimientosNegocios, exportMovimientosNegocios } from '../../api/negocios.js';
import { filtrarKeysMovimiento } from '../../utils/columnasExcluidas.js';
import { descripcionProyecto, obtenerProyecto } from '../../utils/proyectos.js';
import { etiquetaCampoMovimiento, valorCampoMovimiento } from '../../utils/movimientoCampos.js';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import l from '../inventario/Listas.module.css';
import styles from './MovimientosPage.module.css';
import { MovimientoRow, MovimientosTarjetas, formatCell, cleanNombre, shortFideicomiso } from './MovimientosTabla.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { SelectorMes, etiquetaMesLarga } from '../../components/ui/SelectorMes.jsx';
import { FiltroMultiple } from '../inventario/FiltroMultiple.jsx';
import { FiltroDesplegable } from '../inventario/FiltroDesplegable.jsx';
import { FilasCarga } from '../inventario/FilasCarga.jsx';
import { fechaCorta } from './HojasVistas.jsx';
import { TIPO_DESISTIMIENTO, etiquetaMes, mesDeFecha, exportarInformeDesistidosExcel, exportarInformeDesistidosPdf } from './informeDesistidos.js';

function useDebounce(value, delay = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

const PRESETS = [
  { label: 'Último mes', months: 1 },
  { label: '3 meses', months: 3 },
  { label: '6 meses', months: 6 },
  { label: 'Último año', months: 12 },
];
const COLUMNAS = 7;

// Ventana del informe mensual de desistidos: elige el mes (solo los que tienen desistidos) y el formato; baja solo los
// movimientos DESISTIMIENTOS de ese mes. Trae todos los desistimientos una vez al abrirse, para saber qué meses tienen
// datos y cuántos movimientos y negocios tiene cada uno.
function ModalInformeDesistidos({ open, onClose }) {
  const [porMes, setPorMes] = useState(null); // Map 'AAAA-MM' -> { movimientos: [...], negocios: n }
  const [errorCarga, setErrorCarga] = useState(null);
  const [mes, setMes] = useState(null);
  const [formato, setFormato] = useState('xlsx');
  const [generando, setGenerando] = useState(false);

  useEffect(() => {
    if (!open || porMes) return;
    setErrorCarga(null);
    exportMovimientosNegocios({ tipoMovimiento: [TIPO_DESISTIMIENTO] })
      .then((res) => {
        const mapa = new Map();
        for (const mov of res.data?.data || []) {
          const m = mesDeFecha(mov.fechaContable);
          if (!m) continue;
          if (!mapa.has(m)) mapa.set(m, { movimientos: [], negocios: new Set() });
          const entrada = mapa.get(m);
          entrada.movimientos.push(mov);
          entrada.negocios.add(mov.negocio?.enlaceId ?? `mov-${mov.id}`);
        }
        setPorMes(mapa);
        setMes([...mapa.keys()].sort().pop() ?? null); // por defecto, el último mes con desistidos
      })
      .catch((err) => setErrorCarga(err.message));
  }, [open, porMes]);

  const seleccionado = mes && porMes?.get(mes);

  async function generar() {
    if (!seleccionado) return;
    setGenerando(true);
    try {
      if (formato === 'xlsx') await exportarInformeDesistidosExcel({ mes, movimientos: seleccionado.movimientos });
      else exportarInformeDesistidosPdf({ mes, movimientos: seleccionado.movimientos });
      onClose();
    } catch (err) {
      window.alert(`Error al generar el informe de desistidos: ${err.message}`);
    } finally {
      setGenerando(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={generando ? () => {} : onClose}
      title="Informe de desistidos"
      footer={(
        <>
          <Button variant="secondary" onClick={onClose} disabled={generando}>Cancelar</Button>
          <Button onClick={generar} disabled={generando || !seleccionado}>{generando ? 'Generando…' : 'Generar'}</Button>
        </>
      )}
    >
      <div className={styles.informeCampos}>
        {errorCarga && <p className={styles.informeNota} role="alert">No se pudieron cargar los desistidos: {errorCarga}</p>}
        {!errorCarga && !porMes && <p className={styles.informeNota}>Cargando meses con desistidos…</p>}
        {porMes && porMes.size === 0 && <p className={styles.informeNota}>Todavía no hay movimientos de desistimiento.</p>}
        {porMes && porMes.size > 0 && (
          <>
            <div className={styles.informeMes}>
              <span className={styles.informeEtiqueta}>Mes</span>
              <SelectorMes value={mes} onChange={setMes} disponibles={new Set(porMes.keys())} />
              <span className={styles.informeResumenMes}>
                {seleccionado
                  ? `${etiquetaMes(mes)} · ${seleccionado.movimientos.length} movimientos, ${seleccionado.negocios.size} negocios`
                  : 'Elige un mes (los meses sin desistidos están deshabilitados).'}
              </span>
            </div>
            <fieldset className={styles.informeFormato}>
              <legend>Formato</legend>
              <label><input type="radio" name="formato-desistidos" checked={formato === 'xlsx'} onChange={() => setFormato('xlsx')} disabled={generando} /> Excel</label>
              <label><input type="radio" name="formato-desistidos" checked={formato === 'pdf'} onChange={() => setFormato('pdf')} disabled={generando} /> PDF</label>
            </fieldset>
            <p className={styles.informeNota}>
              Solo movimientos de desistimiento con fecha contable en ese mes. El Excel trae un resumen por negocio (aportes devueltos, GMF y penalidades) y el detalle de cada movimiento; el PDF, el resumen.
            </p>
          </>
        )}
      </div>
    </Modal>
  );
}

// Un solo botón "Exportar" con menú: los movimientos que se ven en la tabla, e informes.
function MenuExportar({ onExportMovimientos, exportando, sinResultados, total }) {
  const [abierto, setAbierto] = useState(false);
  const [informeAbierto, setInformeAbierto] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!abierto) return undefined;
    function cerrar(e) {
      if (ref.current && !ref.current.contains(e.target)) setAbierto(false);
    }
    document.addEventListener('mousedown', cerrar);
    return () => document.removeEventListener('mousedown', cerrar);
  }, [abierto]);

  return (
    <div className={styles.exportWrap} ref={ref}>
      <Button variant="secondary" onClick={() => setAbierto((a) => !a)} disabled={exportando} aria-haspopup="menu" aria-expanded={abierto}>
        <Download size={16} aria-hidden="true" />
        {exportando ? 'Exportando…' : 'Exportar'}
        <ChevronDown size={14} aria-hidden="true" />
      </Button>
      {abierto && (
        <div className={styles.menuExportar} role="menu">
          <p className={styles.menuSeccion}>Movimientos</p>
          <button type="button" role="menuitem" className={styles.menuOpcion} disabled={sinResultados} onClick={() => { setAbierto(false); onExportMovimientos(); }}>
            <span className={styles.menuTitulo}>Excel con los filtros actuales</span>
            <span className={styles.menuDesc}>{total != null ? `${total.toLocaleString('es-CO')} movimientos` : 'Todos los movimientos filtrados'}</span>
          </button>
          <p className={styles.menuSeccion}>Informes</p>
          <button type="button" role="menuitem" className={styles.menuOpcion} onClick={() => { setAbierto(false); setInformeAbierto(true); }}>
            <span className={styles.menuTitulo}><FileX2 size={14} aria-hidden="true" /> Informe de desistidos del mes…</span>
            <span className={styles.menuDesc}>Resumen por negocio y detalle, en Excel o PDF</span>
          </button>
        </div>
      )}
      <ModalInformeDesistidos open={informeAbierto} onClose={() => setInformeAbierto(false)} />
    </div>
  );
}

// Primer y último día de un mes 'AAAA-MM' como AAAA-MM-DD, para llenar el rango de fechas.
function rangoDeMes(mes) {
  const [anio, m] = mes.split('-').map(Number);
  return { desde: `${mes}-01`, hasta: `${mes}-${String(new Date(anio, m, 0).getDate()).padStart(2, '0')}` };
}

export function MovimientosPage() {
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [pagina, setPagina] = useState(1);
  const [exportando, setExportando] = useState(false);

  const [search, setSearch] = useState('');
  const [fideicomisoFilter, setFideicomisoFilter] = useState([]);
  const [estadoFilter, setEstadoFilter] = useState([]);
  const [tipoMovFilter, setTipoMovFilter] = useState([]);
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [datePreset, setDatePreset] = useState('');

  const debouncedSearch = useDebounce(search);
  const filtrosRef = useRef({});
  filtrosRef.current = { debouncedSearch, fideicomisoFilter, estadoFilter, tipoMovFilter, fechaDesde, fechaHasta };

  const cargar = useCallback((p = 1) => {
    const { debouncedSearch: s, fideicomisoFilter: f, estadoFilter: e, tipoMovFilter: tm, fechaDesde: fd, fechaHasta: fh } = filtrosRef.current;
    setCargando(true);
    setError(null);
    listMovimientosNegocios({ search: s, fideicomiso: f, estado: e, tipoMovimiento: tm, fechaDesde: fd, fechaHasta: fh, page: p, limit: 50 })
      .then((res) => { setResultado(res.data); setPagina(p); })
      .catch((err) => setError(err.message))
      .finally(() => setCargando(false));
  }, []);

  useEffect(() => { cargar(1); }, [debouncedSearch, fideicomisoFilter, estadoFilter, tipoMovFilter, fechaDesde, fechaHasta, cargar]);

  function clearAll() {
    setSearch(''); setFideicomisoFilter([]); setEstadoFilter([]); setTipoMovFilter([]); setFechaDesde(''); setFechaHasta(''); setDatePreset('');
  }
  // Si las fechas elegidas son justo un mes completo, el selector de mes lo muestra como elegido.
  const mesCompleto = fechaDesde && fechaDesde.endsWith('-01') && fechaHasta === rangoDeMes(fechaDesde.slice(0, 7)).hasta ? fechaDesde.slice(0, 7) : '';
  const hasFilters = search || fideicomisoFilter.length || estadoFilter.length || tipoMovFilter.length || fechaDesde || fechaHasta;

  async function handleExport() {
    const { debouncedSearch: s, fideicomisoFilter: f, estadoFilter: e, tipoMovFilter: tm, fechaDesde: fd, fechaHasta: fh } = filtrosRef.current;
    setExportando(true);
    try {
      const res = await exportMovimientosNegocios({ search: s, fideicomiso: f, estado: e, tipoMovimiento: tm, fechaDesde: fd, fechaHasta: fh });
      const rows = res.data?.data || [];
      if (rows.length === 0) return;

      const datosKeys = [];
      const seen = new Set();
      for (const mov of rows) {
        for (const k of filtrarKeysMovimiento(Object.keys(mov.datos || {}))) {
          if (!seen.has(k)) { seen.add(k); datosKeys.push(k); }
        }
      }

      const headers = ['Referencia', 'Proyecto', 'Nomenclatura', 'Comprador(es)', 'Cédula(s)', 'Estado negocio', ...datosKeys.map(etiquetaCampoMovimiento)];
      const excelRows = rows.map((mov) => {
        const neg = mov.negocio;
        const compradores = (neg?.compradores || []).map((c) => cleanNombre(c.nombre)).filter(Boolean).join(' | ');
        const cedulas = (neg?.compradores || []).map((c) => c.nroId || '').filter(Boolean).join(' | ');
        const fila = [
          mov.referencia ?? '',
          neg?.fideicomiso ? shortFideicomiso(neg.fideicomiso) : '',
          neg?.nomenclatura ?? '',
          compradores,
          cedulas,
          neg?.estado ?? '',
        ];
        const datos = mov.datos || {};
        for (const k of datosKeys) {
          const v = valorCampoMovimiento(k, datos[k]);
          fila.push(v != null && v !== '' ? (formatCell(k, v) ?? String(v)) : '');
        }
        return fila;
      });

      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Movimientos');
      ws.addRow(headers);
      excelRows.forEach((fila) => ws.addRow(fila));

      const headerRow = ws.getRow(1);
      headerRow.eachCell((cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF232BED' } };
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
        cell.alignment = { vertical: 'middle' };
      });
      headerRow.height = 20;

      headers.forEach((h, i) => {
        let maxLen = h.length;
        for (const fila of excelRows) {
          const len = String(fila[i] ?? '').length;
          if (len > maxLen) maxLen = len;
        }
        ws.getColumn(i + 1).width = Math.min(Math.max(maxLen + 4, 12), 60);
      });
      ws.views = [{ state: 'frozen', ySplit: 1 }];
      ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const fecha = new Date().toISOString().slice(0, 10);
      a.download = `movimientos-fiduciarios-${fecha}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      window.alert(`Error al exportar los movimientos: ${err.message}`);
    } finally {
      setExportando(false);
    }
  }

  const pagination = resultado?.pagination;
  const movimientos = resultado?.data || [];
  const fideicomisos = [...(resultado?.fideicomisos || [])].sort((a, b) => {
    const matchA = String(a).match(/^(\d{4,6})/);
    const matchB = String(b).match(/^(\d{4,6})/);
    const etapaA = matchA ? obtenerProyecto(matchA[1])?.etapa : null;
    const etapaB = matchB ? obtenerProyecto(matchB[1])?.etapa : null;
    if (etapaA != null && etapaB != null) return parseInt(etapaA, 10) - parseInt(etapaB, 10);
    if (etapaA != null) return -1;
    if (etapaB != null) return 1;
    const labelA = (matchA && descripcionProyecto(matchA[1])) || shortFideicomiso(a);
    const labelB = (matchB && descripcionProyecto(matchB[1])) || shortFideicomiso(b);
    return String(labelA).localeCompare(String(labelB), 'es');
  });
  const estados = resultado?.estados || [];
  const tiposMov = resultado?.tiposMovimiento || [];

  function aplicarPreset(months) {
    const now = new Date();
    const hasta = now.toISOString().slice(0, 10);
    const desde = new Date(now.getFullYear(), now.getMonth() - months, now.getDate()).toISOString().slice(0, 10);
    setFechaDesde(desde);
    setFechaHasta(hasta);
    setDatePreset(String(months));
  }

  const textoFecha = fechaDesde || fechaHasta ? [fechaCorta(fechaDesde) ?? '…', fechaCorta(fechaHasta) ?? 'hoy'].join(' – ') : 'Todas';
  const sinMovimientos = !error && resultado && !hasFilters && movimientos.length === 0;

  return (
    <div className={p.page}>
      <div className={p.header}>
        <div className={`${p.headerText} ${l.encabezadoTexto}`}>
          <h1 className={p.title}>Movimientos fiduciarios</h1>
          <p className={p.subtitle}>Todos los movimientos de los encargos de Baía Kristal, cada uno con su negocio, su unidad y su comprador. Abre una fila para ver todos los campos que trae la fiducia.</p>
        </div>
        <div className={p.actions}>
          <MenuExportar onExportMovimientos={handleExport} exportando={exportando} sinResultados={!pagination || pagination.total === 0} total={pagination?.total} />
        </div>
      </div>

      <section className={p.lista} aria-label="Movimientos">
        <div className={p.listaCabeza}>
          <h2 className={p.listaTitulo}>Movimientos</h2>
          <Tabs
            ariaLabel="Rango rápido de fecha contable"
            value={datePreset || null}
            onChange={(k) => aplicarPreset(Number(k))}
            tabs={PRESETS.map(({ label, months }) => ({ key: String(months), label }))}
          />
        </div>

        <div className={`${r.herramientas} ${l.herramientasMovil}`}>
          <label className={`${r.buscador} ${l.buscador}`}>
            <Search size={16} aria-hidden="true" />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Referencia, comprador, cédula, ID o nomenclatura…" aria-label="Buscar movimientos" />
          </label>
          {fideicomisos.length > 0 && (
            <FiltroMultiple
              etiqueta="Proyecto"
              options={fideicomisos.map((f) => {
                const match = String(f).match(/^(\d{4,6})/);
                const desc = match ? descripcionProyecto(match[1]) : null;
                return { value: f, label: desc || shortFideicomiso(f) };
              })}
              value={fideicomisoFilter}
              onChange={setFideicomisoFilter}
            />
          )}
          {estados.length > 0 && <FiltroMultiple etiqueta="Estado del negocio" options={estados} value={estadoFilter} onChange={setEstadoFilter} />}
          {tiposMov.length > 0 && <FiltroMultiple etiqueta="Tipo de movimiento" options={tiposMov} value={tipoMovFilter} onChange={setTipoMovFilter} />}
          <FiltroDesplegable etiqueta="Fecha contable" valor={textoFecha} activo={Boolean(fechaDesde || fechaHasta)}>
            {(cerrar) => (
              <div className={styles.rangoFechas}>
                <label>
                  Desde
                  <input type="date" value={fechaDesde} onChange={(e) => { setFechaDesde(e.target.value); setDatePreset(''); }} />
                </label>
                <label>
                  Hasta
                  <input type="date" value={fechaHasta} onChange={(e) => { setFechaHasta(e.target.value); setDatePreset(''); }} />
                </label>
                <div className={styles.rangoAcciones}>
                  <button type="button" className={styles.enlace} onClick={() => { setFechaDesde(''); setFechaHasta(''); setDatePreset(''); }} disabled={!fechaDesde && !fechaHasta}>
                    Quitar fechas
                  </button>
                  <button type="button" className={styles.enlace} onClick={cerrar}>
                    Listo
                  </button>
                </div>
              </div>
            )}
          </FiltroDesplegable>
          <FiltroDesplegable etiqueta="Mes" valor={mesCompleto ? etiquetaMesLarga(mesCompleto) : 'Elegir'} activo={Boolean(mesCompleto)}>
            {(cerrar) => (
              <SelectorMes
                value={mesCompleto}
                maxMes={new Date().toISOString().slice(0, 7)}
                onChange={(m) => { const rg = rangoDeMes(m); setFechaDesde(rg.desde); setFechaHasta(rg.hasta); setDatePreset(''); cerrar(); }}
              />
            )}
          </FiltroDesplegable>
          {hasFilters && (
            <button type="button" className={r.limpiar} onClick={clearAll}>
              Limpiar filtros
            </button>
          )}
        </div>

        <div className={`${p.tableWrap} ${movimientos.length > 0 ? styles.escritorio : ''}`}>
          <table className={p.table}>
            <thead>
              <tr>
                <th className={styles.chevronCol} />
                <th>Fecha</th>
                <th>Referencia de recaudo</th>
                <th>Comprador</th>
                <th>Unidad</th>
                <th>Tipo de movimiento</th>
                <th className={p.num}>Valor</th>
              </tr>
            </thead>
            <tbody>
              {error ? (
                <FilaEstado columnas={COLUMNAS}>
                  <ErrorCarga titulo="No se pudo cargar la lista de movimientos." mensaje={error} onReintentar={() => cargar(pagina)} />
                </FilaEstado>
              ) : cargando && !resultado ? (
                <FilasCarga columnas={COLUMNAS} />
              ) : sinMovimientos ? (
                <FilaEstado columnas={COLUMNAS}>
                  <VacioSinDatos titulo="Todavía no hay movimientos" texto="Se cargan al reconstruir los negocios desde la fiducia, en Negocios." />
                </FilaEstado>
              ) : movimientos.length === 0 ? (
                <FilaEstado columnas={COLUMNAS}>
                  <VacioSinResultados
                    titulo={mesCompleto ? `Sin movimientos en ${etiquetaMesLarga(mesCompleto).toLowerCase()}` : 'Ningún movimiento coincide con estos filtros'}
                    texto="Prueba con otro periodo o quita algún filtro."
                    onLimpiar={clearAll}
                  />
                </FilaEstado>
              ) : (
                movimientos.map((mov) => <MovimientoRow key={mov.id} mov={mov} />)
              )}
            </tbody>
          </table>
        </div>
        {movimientos.length > 0 && (
          <div className={styles.movil}>
            <MovimientosTarjetas movimientos={movimientos} />
          </div>
        )}
        {!error && pagination && pagination.total > 0 && (
          <Pagination page={pagina} pageSize={pagination.limit} total={pagination.total} onPageChange={cargar} sustantivo="movimientos" singular="movimiento" />
        )}
      </section>
    </div>
  );
}
