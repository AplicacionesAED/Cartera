// Negocios de Oliv -- mismo rediseño que Baía Kristal (ver negocios/NegociosPage.jsx):
//   - `/oliv/negocios`      -> página de lista a ancho completo (filtros + tabla);
//   - `/oliv/negocios/:id`  -> detalle como ruta propia (banner + pestañas).
// Sin resumen de KPIs ni reconstruir (sí exporta, igual que Baía Kristal): Negocios de Oliv es una vista
// compuesta en vivo sobre Oportunidad+Inmueble, no algo que se sincronice aparte
// (ver backend/src/modules/olivNegocio/olivNegocio.service.js), y todavía no hay
// endpoint de estadísticas para Oliv. La lista va dirigida por inmueble: la
// mayoría de filas todavía no tienen negocio vinculado, así que el título siempre
// es la unidad y el comprador solo aparece cuando sí hay negocio.
// Rediseño 2026-12-03 (mockup "NegociosOliv"): una tarjeta con herramientas compactas, tabla y pie; en el celular, tarjetas.
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { BackLink } from '../../components/ui/BackLink.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { EstadoInventarioBadge } from '../../components/ui/EstadoInventarioBadge.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { ExportMenu } from '../../components/ui/ExportMenu.jsx';
import { useEstadoRetorno } from '../../hooks/useEstadoRetorno.js';
import { listNegociosOliv } from '../../api/oliv.js';
import { formatCOP } from '../../utils/format.js';
import { traerTodasLasPaginas } from '../../utils/exportarExcelColumnas.js';
import { ErrorCarga, FilaEstado, VacioSinDatos, VacioSinResultados, useAvisos } from '../../components/estados/index.js';
import { EtapaCrm, FiltroMultiple, FilasCarga } from '../negocios/PiezasComercial.jsx';
import { exportNegociosOlivCsv, exportNegociosOlivExcel, exportNegociosOlivPdf } from './negociosOlivExport.js';
import { OlivNegocioDetalleContenido } from './OlivNegocioDetalleContenido.jsx';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import c from '../negocios/PiezasComercial.module.css';

const PAGE_SIZE = 50;
const COLUMNAS = 5;
const FILTROS_VACIOS = { search: '', estado: [], torre: [], estadoInmueble: [] };

function iniciales(nombre = '') {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  return `${partes[0]?.[0] ?? ''}${partes.length > 1 ? partes[partes.length - 1][0] : ''}`.toUpperCase() || '?';
}

function useDebounce(value, delay = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

function OlivNegociosLista() {
  const navigate = useNavigate();
  const avisos = useAvisos();
  const [filtros, setFiltros] = useEstadoRetorno('oliv-negocios-list:filtros', FILTROS_VACIOS);
  const [pagina, setPagina] = useEstadoRetorno('oliv-negocios-list:pagina', 1);
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [searchInput, setSearchInput] = useState(filtros.search);
  const debouncedSearch = useDebounce(searchInput);
  const [opciones, setOpciones] = useState({ estados: [], torres: [], estadosInmueble: [] });
  const [exportando, setExportando] = useState(false);

  useEffect(() => {
    if (debouncedSearch === filtros.search) return;
    setFiltros((prev) => ({ ...prev, search: debouncedSearch }));
    setPagina(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const res = await listNegociosOliv({ ...filtros, page: pagina, limit: PAGE_SIZE });
      setResultado(res.data);
      setOpciones((prev) => ({
        estados: res.data.estados ?? prev.estados,
        torres: res.data.torres ?? prev.torres,
        estadosInmueble: res.data.estadosInmueble ?? prev.estadosInmueble,
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, [filtros, pagina]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  function actualizarFiltro(campo, valor) {
    setFiltros((prev) => ({ ...prev, [campo]: valor }));
    setPagina(1);
  }

  async function handleExport(fmt) {
    setExportando(true);
    try {
      const filas = await traerTodasLasPaginas(listNegociosOliv, filtros);
      const nombre = `oliv-negocios-${new Date().toISOString().slice(0, 10)}`;
      if (fmt === 'xlsx') exportNegociosOlivExcel(filas, `${nombre}.xlsx`);
      else if (fmt === 'pdf') exportNegociosOlivPdf(filas, `${nombre}.pdf`);
      else exportNegociosOlivCsv(filas, `${nombre}.csv`);
    } catch (err) {
      avisos.error(`No se pudieron exportar los negocios: ${err.message}`);
    } finally {
      setExportando(false);
    }
  }

  function limpiarFiltros() {
    setSearchInput('');
    setFiltros(FILTROS_VACIOS);
    setPagina(1);
  }

  const meta = resultado ?? {};
  const filas = meta.data ?? [];
  const total = meta.pagination?.total;
  const hayFiltros = Object.values(filtros).some((valor) => (Array.isArray(valor) ? valor.length > 0 : valor !== ''));
  const sinNegocios = !cargando && total === 0 && !hayFiltros;

  return (
    <div className={p.page}>
      <div className={p.header}>
        <div className={`${p.headerText} ${c.cabeceraTexto}`}>
          <h1 className={p.title}>Negocios</h1>
          <p className={`${p.subtitle} ${c.subtituloAncho}`}>
            Cada unidad de Oliv con su negocio: sale de las oportunidades de HubSpot en etapa 8 o superior y de los aportes del Excel de Encargos.
          </p>
        </div>
        <div className={p.actions}>
          <ExportMenu onExport={handleExport} disabled={exportando || cargando || sinNegocios} />
        </div>
      </div>

      <section className={p.lista} aria-label="Unidades y negocios">
        <div className={p.listaCabeza}>
          <h2 className={p.listaTitulo}>Unidades y negocios</h2>
        </div>

        <div className={`${r.herramientas} ${c.herramientas}`}>
          <label className={`${r.buscador} ${c.buscador}`}>
            <Search size={16} aria-hidden="true" />
            <input type="search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Unidad, referencia o comprador…" aria-label="Buscar negocios" />
          </label>
          {opciones.torres.length > 0 && (
            <FiltroMultiple etiqueta="Torre" opciones={opciones.torres.map((t) => ({ value: t, label: `Torre ${t}` }))} valor={filtros.torre} onChange={(v) => actualizarFiltro('torre', v)} />
          )}
          {opciones.estadosInmueble.length > 0 && (
            <FiltroMultiple etiqueta="Estado del inmueble" opciones={opciones.estadosInmueble} valor={filtros.estadoInmueble} onChange={(v) => actualizarFiltro('estadoInmueble', v)} todos="Todos" />
          )}
          {opciones.estados.length > 0 && <FiltroMultiple etiqueta="Estado del negocio" opciones={opciones.estados} valor={filtros.estado} onChange={(v) => actualizarFiltro('estado', v)} todos="Todos" />}
          {hayFiltros && (
            <button type="button" className={r.limpiar} onClick={limpiarFiltros}>
              Limpiar filtros
            </button>
          )}
        </div>

        <div className={`${p.tableWrap} ${c.tablaEscritorio}`}>
          <table className={p.table}>
            <thead>
              <tr>
                <th>Unidad</th>
                <th>Comprador</th>
                <th>Estado del negocio</th>
                <th>Estado del inmueble</th>
                <th className={p.num}>Saldo actual</th>
              </tr>
            </thead>
            <tbody>
              {error ? (
                <FilaEstado columnas={COLUMNAS}>
                  <ErrorCarga titulo="No se pudo cargar la lista de negocios." mensaje={error} onReintentar={cargar} />
                </FilaEstado>
              ) : cargando ? (
                <FilasCarga columnas={COLUMNAS} />
              ) : filas.length === 0 ? (
                <FilaEstado columnas={COLUMNAS}>
                  {hayFiltros ? (
                    <VacioSinResultados titulo="Ningún negocio coincide con los filtros" onLimpiar={limpiarFiltros} />
                  ) : (
                    <VacioSinDatos titulo="Todavía no hay negocios" texto="Los negocios se generan a partir de las oportunidades de Oliv en etapa 8 o superior." />
                  )}
                </FilaEstado>
              ) : (
                filas.map((neg) => {
                  const saldo = Number(neg.saldoActual) || null;
                  return (
                    <tr key={neg.id} className={c.filaClicable} onClick={() => navigate(`/oliv/negocios/${neg.id}`)}>
                      <td>
                        <div className={p.dosLineas}>
                          <span>{neg.unidad || neg.referencia}</span>
                          {neg.referencia && neg.unidad && <span>Ref. {neg.referencia}</span>}
                        </div>
                      </td>
                      <td>
                        {neg.comprador ? (
                          <div className={p.celda}>
                            <span className={p.avatar}>{iniciales(neg.comprador)}</span>
                            <span>{neg.comprador}</span>
                          </div>
                        ) : (
                          <span className={c.vacio}>Sin negocio</span>
                        )}
                      </td>
                      <td>{neg.estado ? <EtapaCrm stage={neg.estado} /> : <span className={c.vacio}>—</span>}</td>
                      <td>{neg.estadoInmueble ? <EstadoInventarioBadge estado={neg.estadoInmueble} /> : <span className={c.vacio}>—</span>}</td>
                      <td className={`${p.num} ${c.monto}`}>{saldo ? formatCOP(saldo) : <span className={c.vacio}>—</span>}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!error && !cargando && filas.length > 0 && (
          <div className={c.tarjetasMovil}>
            {filas.map((neg) => {
              const saldo = Number(neg.saldoActual) || null;
              return (
                <button key={neg.id} type="button" className={c.tarjetaMovil} onClick={() => navigate(`/oliv/negocios/${neg.id}`)}>
                  <span className={c.tarjetaMovilCabeza}>
                    <span className={c.tarjetaMovilTitulo}>{neg.unidad || neg.referencia}</span>
                    <span className={c.badges}>
                      {neg.estadoInmueble && <EstadoInventarioBadge estado={neg.estadoInmueble} />}
                      {!neg.tieneNegocio && <Badge variant="neutral">Sin negocio</Badge>}
                    </span>
                  </span>
                  {neg.referencia && neg.unidad && <span className={c.secundario}>Ref. {neg.referencia}</span>}
                  {neg.estado && <span className={c.secundario}>{neg.estado}</span>}
                  <span className={c.tarjetaMovilPie}>
                    <span>{neg.comprador ?? <span className={c.vacio}>Sin comprador</span>}</span>
                    {saldo && (
                      <span className={c.tarjetaMovilSaldo}>
                        Saldo actual
                        <strong>{formatCOP(saldo)}</strong>
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {!error && !cargando && total > 0 && <Pagination page={pagina} pageSize={PAGE_SIZE} total={total} onPageChange={setPagina} sustantivo="unidades" singular="unidad" />}
      </section>
    </div>
  );
}

export function OlivNegociosPage() {
  const { id } = useParams();
  if (!id) return <OlivNegociosLista />;
  return (
    <div className={p.page}>
      <BackLink to="/oliv/negocios">Negocios</BackLink>
      <OlivNegocioDetalleContenido key={id} id={id} />
    </div>
  );
}
