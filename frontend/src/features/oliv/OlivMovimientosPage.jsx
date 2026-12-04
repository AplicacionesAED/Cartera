// Lista global de movimientos importados de los Excel de Oliv. Cada fila
// ya trae Propietario/Encargo/Concepto/Valor como columnas directas
// (columnas conocidas del Excel real "Saldos Acumulados por Concepto y
// Unidad", ver backend/olivEncargo.service.js) y el Inmueble vinculado --
// cruzado por esa misma columna Encargo (= Referencia de Recaudo) contra la
// Oportunidad y de ahí a la Unidad de HubSpot. Pedido explícito del usuario
// (2026-09-14): "la idea es que el movimiento te diga todo específicamente";
// columna Encargo agregada aparte (mismo día) porque antes solo se usaba
// internamente para el cruce con Inmueble, sin mostrarse. Propietario e
// Inmueble enlazan AMBOS al mismo Negocio (mov.negocioId, mismo día: "que
// vincule el propietario del negocio [...] igual que vincula el
// inmueble") -- Propietario enlaza siempre que haya negocio (incluso sin
// inmueble vinculado en HubSpot todavía), Inmueble solo cuando además hay
// unidad resuelta.
// Al expandir una fila se sigue viendo el resto de columnas crudas del
// Excel (Identificación, Estado, Valor de la unidad, etc.), con separadores
// de miles cuando el nombre de columna sugiere que es plata (ver
// utils/formatCelda.js) -- antes se mostraban sin ningún formato.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, ChevronRight, Download } from 'lucide-react';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { ErrorCarga, FilaEstado, VacioSinDatos, VacioSinResultados } from '../../components/estados/index.js';
import { listMovimientosOliv } from '../../api/oliv.js';
import { formatCOP } from '../../utils/format.js';
import { formatCelda } from '../../utils/formatCelda.js';
import { traerTodasLasPaginas } from '../../utils/exportarExcelColumnas.js';
import { exportarMovimientosOlivExcel } from './movimientosOlivExport.js';
import { FiltroMultiple } from '../inventario/FiltroMultiple.jsx';
import { FilasCarga } from '../inventario/FilasCarga.jsx';
import { fechaCorta } from '../fiducia/HojasVistas.jsx';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import l from '../inventario/Listas.module.css';
import styles from '../fiducia/MovimientosPage.module.css';

const COLUMNAS = 6;

function useDebounce(value, delay = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

function iniciales(nombre = '') {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  return `${partes[0]?.[0] ?? ''}${partes.length > 1 ? partes[partes.length - 1][0] : ''}`.toUpperCase() || '?';
}

function MovimientoRow({ mov }) {
  const [expanded, setExpanded] = useState(false);
  const datos = mov.datos || {};
  const campos = Object.keys(datos);
  const negativo = Number(mov.valor) < 0;

  return (
    <>
      <tr className={l.filaClicable} onClick={() => setExpanded((e) => !e)} aria-expanded={expanded}>
        <td className={`${styles.chevronCol} ${l.ocultarMovil}`}>
          <ChevronRight size={14} strokeWidth={2.25} className={`${styles.chevron} ${expanded ? styles.chevronAbierto : ''}`} aria-hidden="true" />
        </td>
        <td className={`${p.nowrap} ${l.secundario}`} data-etiqueta="Fecha">{fechaCorta(mov.fecha) ?? <span className={l.muted}>—</span>}</td>
        <td className={l.ancha}>
          {mov.propietario ? (
            <span className={l.persona}>
              <span className={l.iniciales} aria-hidden="true">{iniciales(mov.propietario)}</span>
              <span className={l.dosLineas}>
                {mov.negocioId ? (
                  <Link to={`/oliv/negocios/${mov.negocioId}`} className={`${styles.enlaceTabla} ${styles.nombreLargo}`} onClick={(e) => e.stopPropagation()}>{mov.propietario}</Link>
                ) : (
                  <span className={`${l.principal} ${styles.nombreLargo}`}>{mov.propietario}</span>
                )}
                {mov.referencia && <span className={styles.subReferencia}>Encargo {mov.referencia}</span>}
              </span>
            </span>
          ) : (
            <span className={styles.subReferencia}>{mov.referencia ?? '—'}</span>
          )}
        </td>
        <td data-etiqueta="Concepto">{mov.concepto ? <span className={styles.tipo} title={mov.concepto}>{mov.concepto}</span> : <span className={l.muted}>—</span>}</td>
        <td className={p.num} data-etiqueta="Valor"><span className={`${styles.valor} ${negativo ? styles.valorNegativo : ''}`}>{mov.valor != null ? formatCOP(mov.valor) : '—'}</span></td>
        <td className={p.nowrap} data-etiqueta="Inmueble">
          {mov.inmueble ? (
            <Link to={`/oliv/negocios/${mov.negocioId}`} className={styles.enlaceTabla} onClick={(e) => e.stopPropagation()}>
              {mov.inmueble.codigoUnidad ?? mov.inmueble.torre ?? 'Ver negocio'}
            </Link>
          ) : (
            <span className={l.muted}>—</span>
          )}
        </td>
      </tr>
      {expanded && (
        <tr className={`${styles.filaExpandida} ${l.filaDetalle}`}>
          <td colSpan={COLUMNAS}>
            <div className={styles.detalle}>
              <p className={styles.detalleTitulo}>Detalle del movimiento</p>
              {campos.length === 0 ? (
                <p className={l.muted}>Esta fila no trae ningún dato.</p>
              ) : (
                <div className={styles.gridExpandido}>
                  {campos.map((col) => {
                    const display = formatCelda(col, datos[col]);
                    return (
                      <div key={col}>
                        <p className={styles.miniLabel}>{col}</p>
                        <p className={styles.miniValor}>{display ?? <span className={styles.sinDato}>—</span>}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

export function OlivMovimientosPage() {
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [pagina, setPagina] = useState(1);
  const [exportando, setExportando] = useState(false);

  const [search, setSearch] = useState('');
  const [hojaFilter, setHojaFilter] = useState('');

  const debouncedSearch = useDebounce(search);
  const filtrosRef = useRef({});
  filtrosRef.current = { debouncedSearch, hojaFilter };

  const cargar = useCallback((p = 1) => {
    const { debouncedSearch: s, hojaFilter: h } = filtrosRef.current;
    setCargando(true);
    setError(null);
    listMovimientosOliv({ search: s, hoja: h, page: p, limit: 50 })
      .then((res) => { setResultado(res.data); setPagina(p); })
      .catch((err) => setError(err.message))
      .finally(() => setCargando(false));
  }, []);

  useEffect(() => { cargar(1); }, [debouncedSearch, hojaFilter, cargar]);

  async function handleExport() {
    const { debouncedSearch: s, hojaFilter: h } = filtrosRef.current;
    setExportando(true);
    try {
      const filas = await traerTodasLasPaginas(listMovimientosOliv, { search: s, hoja: h });
      if (filas.length === 0) return;
      await exportarMovimientosOlivExcel(filas);
    } catch (err) {
      window.alert(`Error al exportar los movimientos: ${err.message}`);
    } finally {
      setExportando(false);
    }
  }

  function clearAll() {
    setSearch('');
    setHojaFilter('');
  }
  const hasFilters = search || hojaFilter;

  const pagination = resultado?.pagination;
  const movimientos = resultado?.data || [];
  const hojas = resultado?.hojas || [];

  return (
    <div className={p.page}>
      <div className={p.header}>
        <div className={`${p.headerText} ${l.encabezadoTexto}`}>
          <h1 className={p.title}>Movimientos de Oliv</h1>
          <p className={p.subtitle}>Las filas de los Excel de saldos de Oliv, con el propietario, el concepto, el valor y la unidad del negocio al que se cruzan por el encargo. Abre una fila para ver todas sus columnas.</p>
        </div>
        <div className={p.actions}>
          <Button variant="secondary" onClick={handleExport} disabled={exportando || !pagination || pagination.total === 0}>
            <Download size={16} aria-hidden="true" />
            {exportando ? 'Exportando…' : 'Exportar a Excel'}
          </Button>
        </div>
      </div>

      <section className={p.lista} aria-label="Movimientos">
        <div className={p.listaCabeza}>
          <h2 className={p.listaTitulo}>Movimientos</h2>
          {pagination && <Badge variant="neutral">{pagination.total.toLocaleString('es-CO')} {pagination.total === 1 ? 'movimiento' : 'movimientos'}</Badge>}
        </div>

        <div className={`${r.herramientas} ${l.herramientasMovil}`}>
          <label className={`${r.buscador} ${l.buscador}`}>
            <Search size={16} aria-hidden="true" />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Propietario o cualquier dato de la fila…" aria-label="Buscar movimientos" />
          </label>
          {hojas.length > 0 && (
            <FiltroMultiple etiqueta="Hoja" todos="Todas las hojas" unico options={hojas} value={hojaFilter ? [hojaFilter] : []} onChange={(v) => setHojaFilter(v[0] ?? '')} />
          )}
          {hasFilters && (
            <button type="button" className={r.limpiar} onClick={clearAll}>
              Limpiar filtros
            </button>
          )}
        </div>

        <div className={p.tableWrap}>
          <table className={`${p.table} ${l.tarjetas}`}>
            <thead>
              <tr>
                <th className={styles.chevronCol} />
                <th>Fecha</th>
                <th>Propietario</th>
                <th>Concepto</th>
                <th className={p.num}>Valor</th>
                <th>Inmueble</th>
              </tr>
            </thead>
            <tbody>
              {error ? (
                <FilaEstado columnas={COLUMNAS}>
                  <ErrorCarga titulo="No se pudo cargar la lista de movimientos." mensaje={error} onReintentar={() => cargar(pagina)} />
                </FilaEstado>
              ) : cargando && !resultado ? (
                <FilasCarga columnas={COLUMNAS} />
              ) : movimientos.length === 0 ? (
                <FilaEstado columnas={COLUMNAS}>
                  {hasFilters ? (
                    <VacioSinResultados titulo="Ningún movimiento coincide con estos filtros" onLimpiar={clearAll} />
                  ) : (
                    <VacioSinDatos titulo="Todavía no hay movimientos" texto="Sube un Excel en Encargos para importar movimientos." />
                  )}
                </FilaEstado>
              ) : (
                movimientos.map((mov) => <MovimientoRow key={mov.id} mov={mov} />)
              )}
            </tbody>
          </table>
        </div>
        {!error && pagination && pagination.total > 0 && (
          <Pagination page={pagina} pageSize={pagination.limit} total={pagination.total} onPageChange={cargar} sustantivo="movimientos" singular="movimiento" />
        )}
      </section>
    </div>
  );
}
