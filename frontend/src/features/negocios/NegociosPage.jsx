// Negocios de Baía Kristal -- el corazón financiero del sistema. Rediseño
// 2026-10-05 (mismo lenguaje que las listas y fichas del HRMS): ya no es una
// lista lateral con un panel de detalle, sino
//   - `/negocios`      -> página de lista a ancho completo: resumen (KPIs),
//                          filtros con etiqueta y una tabla paginada;
//   - `/negocios/:id`  -> detalle como ruta propia (banner + pestañas, ver
//                          NegocioDetalleContenido.jsx).
// Una sola ruta (`NegociosPage`) decide cuál mostrar según haya `:id` -- así
// Dashboard y Cartera en Gestión siguen enlazando directo a `/negocios/${id}`.
// Rediseño 2026-12-03 (mockups "Negocios" y "MovilNegocios"): franja de cifras, una tarjeta con pestañas por estado (con su
// contador), herramientas compactas, tabla y pie; en el celular la tabla pasa a tarjetas.
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Search, RefreshCw } from 'lucide-react';
import { BackLink } from '../../components/ui/BackLink.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { frentesDisponibles, torresDisponibles, podarSeleccion } from '../../utils/cascadaFiltros.js';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { ExportMenu } from '../../components/ui/ExportMenu.jsx';
import { useEstadoRetorno } from '../../hooks/useEstadoRetorno.js';
import { getStats } from '../../api/dashboard.js';
import { listNegocios, iniciarBackfillNegocios, getBackfillStatusNegocios } from '../../api/negocios.js';
import { SyncProgreso } from '../../components/SyncProgreso.jsx';
import { useSyncControl, normalizarEstadoRunning } from '../../hooks/useSyncControl.js';
import { ErrorCarga, FilaEstado, VacioSinDatos, VacioSinResultados, useConfirmar } from '../../components/estados/index.js';
import { etiquetaEtapa } from '../../utils/etapas.js';
import { formatCOP } from '../../utils/format.js';
import { exportNegociosCsv, exportNegociosExcel, exportNegociosPdf } from './negociosExport.js';
import { NegocioDetalleContenido } from './NegocioDetalleContenido.jsx';
import { Cifras, EstadoNegocio, FiltroMultiple, FilasCarga, textoEstado } from './PiezasComercial.jsx';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import c from './PiezasComercial.module.css';

const PAGE_SIZE = 50;
const COLUMNAS = 6;
const VINCULACION_OPCIONES = [
  { value: 'nomenclatura', label: 'Por nomenclatura y categoría' },
  { value: 'referencia', label: 'Por referencia de recaudo' },
  { value: 'sin', label: 'Sin inmueble vinculado' },
  { value: 'desvinculado', label: 'Desvinculado (la fiducia dejó de reportarlo)' },
];

const FILTROS_VACIOS = { search: '', estado: [], etapa: [], frente: [], torre: [], vinculacion: [] };
const n = (v) => Number(v ?? 0).toLocaleString('es-CO');

function cleanNombre(nombre) {
  if (!nombre) return null;
  return nombre.replace(/^\d+\s+/, '').replace(/\s*\(\d+\.?\d*%\)\s*$/, '');
}

function iniciales(nombre = '') {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  return `${partes[0]?.[0] ?? ''}${partes.length > 1 ? partes[partes.length - 1][0] : ''}`.toUpperCase() || '?';
}

function parseSaldo(val) {
  if (val == null || val === '') return null;
  const n = parseFloat(String(val).replace(/[^0-9.-]/g, ''));
  return Number.isNaN(n) || n === 0 ? null : n;
}

function useDebounce(value, delay = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

// Franja de cifras de todo Baía Kristal (sin filtros), de /negocios/stats.
function Resumen({ stats }) {
  if (!stats) return null;
  const enRetiro = (stats.porEstado ?? []).filter((e) => String(e.estado).toUpperCase().replace(/\s+/g, '_') === 'EN_RETIRO').reduce((s, e) => s + e.count, 0);
  const pct = stats.totalInmuebles > 0 ? Math.round((stats.totalNegocios / stats.totalInmuebles) * 100) : null;
  return (
    <Cifras
      etiqueta="Resumen de negocios"
      unaColumnaMovil={false}
      items={[
        { label: 'Total inmuebles', valor: n(stats.totalInmuebles), nota: 'Inventario de Zoho' },
        { label: 'Con negocio', valor: n(stats.totalNegocios), nota: pct != null ? `${pct} % del inventario` : null },
        { label: 'Con saldo', valor: n(stats.conSaldo), nota: 'Tienen abonos en la fiducia' },
        { label: 'En retiro', valor: n(enRetiro), nota: 'Negocios que se están retirando', tono: enRetiro > 0 ? 'aviso' : null, tonoNota: enRetiro > 0 ? 'aviso' : null },
      ]}
    />
  );
}

function NegociosLista() {
  const navigate = useNavigate();
  const confirmar = useConfirmar();
  const [filtros, setFiltros] = useEstadoRetorno('negocios-list:filtros', FILTROS_VACIOS);
  const [pagina, setPagina] = useEstadoRetorno('negocios-list:pagina', 1);
  const [resultado, setResultado] = useState(null);
  const [stats, setStats] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [exportando, setExportando] = useState(false);
  const [searchInput, setSearchInput] = useState(filtros.search);
  const debouncedSearch = useDebounce(searchInput);

  // Las opciones de los filtros (estados/etapas/frentes/torres) solo vienen
  // en la respuesta cuando NO hay filtros activos -- se guardan aparte y solo
  // se pisan cuando llegan, para que el selector no se vacíe al aplicar un
  // filtro.
  const [opciones, setOpciones] = useState({
    estados: [], etapasDisponibles: [], frentesDisponibles: [], frentesPorEtapa: {}, torresPorFrente: {}, torresPorEtapaFrente: {},
  });

  useEffect(() => {
    getStats().then((res) => setStats(res.data)).catch(() => {});
  }, []);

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
      const res = await listNegocios({ ...filtros, page: pagina, limit: PAGE_SIZE });
      setResultado(res.data);
      setOpciones((prev) => ({
        estados: res.data.estados ?? prev.estados,
        etapasDisponibles: res.data.etapasDisponibles ?? prev.etapasDisponibles,
        frentesDisponibles: res.data.frentesDisponibles ?? prev.frentesDisponibles,
        frentesPorEtapa: res.data.frentesPorEtapa ?? prev.frentesPorEtapa,
        torresPorFrente: res.data.torresPorFrente ?? prev.torresPorFrente,
        torresPorEtapaFrente: res.data.torresPorEtapaFrente ?? prev.torresPorEtapaFrente,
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

  // Cambiar etapas o frentes poda lo que ya no está disponible en los niveles de abajo.
  function actualizarCascada(campo, valor) {
    setFiltros((prev) => ({ ...prev, ...podarSeleccion(opciones, { etapa: prev.etapa, frente: prev.frente, torre: prev.torre, [campo]: valor }) }));
    setPagina(1);
  }

  const sync = useSyncControl({
    iniciar: iniciarBackfillNegocios,
    obtener: getBackfillStatusNegocios,
    normalizar: normalizarEstadoRunning,
    alTerminar: (e) => {
      cargar();
      getStats().then((r) => setStats(r.data)).catch(() => {});
      return e;
    },
  });
  const syncError = sync.errorInicio || (sync.ejecutado && !sync.corriendo ? sync.estado?.error : null);

  async function reconstruir() {
    const ok = await confirmar({
      titulo: '¿Reconstruir los negocios desde la fiducia?',
      texto: 'Se vuelven a armar todos los negocios, compradores y movimientos de Baía Kristal a partir de la última hoja de cada referencia. Tarda unos minutos.',
      boton: 'Reconstruir',
      tono: 'normal',
    });
    if (ok) sync.ejecutar();
  }

  async function handleExport(fmt) {
    setExportando(true);
    try {
      const res = await listNegocios({ ...filtros, page: 1, limit: 9999 });
      const base = `negocios-${new Date().toISOString().slice(0, 10)}`;
      if (fmt === 'xlsx') exportNegociosExcel(res.data.data, `${base}.xlsx`);
      else if (fmt === 'pdf') exportNegociosPdf(res.data.data, `${base}.pdf`);
      else exportNegociosCsv(res.data.data, `${base}.csv`);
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
  const conteos = meta.conteosEstado ?? null;
  const hayFiltros = Object.values(filtros).some((valor) => (Array.isArray(valor) ? valor.length > 0 : valor !== '' && valor !== false));
  const frenteOptions = frentesDisponibles(opciones, filtros.etapa);
  const torreOptions = torresDisponibles(opciones, filtros.etapa, filtros.frente);

  // Pestañas = atajos del filtro de estado (una sola a la vez), de la más grande a la más chica; "Todos" = sin filtro de estado.
  const vista = filtros.estado.length === 0 ? 'todos' : filtros.estado.length === 1 ? filtros.estado[0] : null;
  const pestanas = [{ key: 'todos', label: 'Todos', badge: conteos ? n(conteos.todos) : null }, ...[...opciones.estados].sort((a, b) => (conteos?.[b] ?? 0) - (conteos?.[a] ?? 0)).map((e) => ({ key: e, label: textoEstado(e), badge: conteos ? n(conteos[e] ?? 0) : null }))];

  const titulo = (neg) => {
    const nomenclatura = neg.datos?.Nomenclatura;
    return (nomenclatura ? `Apto ${nomenclatura}` : neg.referencia) || neg.id;
  };

  return (
    <div className={p.page}>
      <div className={p.header}>
        <div className={`${p.headerText} ${c.cabeceraTexto}`}>
          <h1 className={p.title}>Negocios</h1>
          <p className={`${p.subtitle} ${c.subtituloAncho}`}>
            Cada inmueble de Baía Kristal con su negocio en la fiducia, el comprador y lo que lleva abonado. Abre uno para ver su plan de pagos, la conciliación y los movimientos.
          </p>
        </div>
        <div className={p.actions}>
          <ExportMenu onExport={handleExport} disabled={exportando || cargando} />
          {sync.corriendo ? (
            <SyncProgreso progreso={sync.progreso} recibidoEn={sync.recibidoEn} titulo="Reconstruyendo negocios…" compacto />
          ) : (
            <Button variant="secondary" onClick={reconstruir}>
              <span className={c.botonInterior}>
                <RefreshCw size={14} aria-hidden="true" />
                Reconstruir desde fiducia
              </span>
            </Button>
          )}
        </div>
      </div>

      {syncError && <p className={p.error}>{syncError}</p>}

      <Resumen stats={stats} />

      <section className={p.lista} aria-label="Inmuebles y negocios">
        <div className={p.listaCabeza}>
          <h2 className={p.listaTitulo}>Inmuebles y negocios</h2>
          {opciones.estados.length > 0 && (
            <Tabs
              ariaLabel="Vistas por estado"
              value={vista}
              onChange={(key) => actualizarFiltro('estado', key === 'todos' ? [] : [key])}
              tabs={pestanas}
            />
          )}
        </div>

        <div className={`${r.herramientas} ${c.herramientas}`}>
          <label className={`${r.buscador} ${c.buscador}`} title="Busca por referencia, nomenclatura, nombre del comprador o número de cédula.">
            <Search size={16} aria-hidden="true" />
            <input type="search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Referencia, nomenclatura, comprador o cédula…" aria-label="Buscar negocios" />
          </label>
          <FiltroMultiple etiqueta="Vinculación" opciones={VINCULACION_OPCIONES} valor={filtros.vinculacion} onChange={(v) => actualizarFiltro('vinculacion', v)} />
          {opciones.etapasDisponibles.length > 0 && (
            <FiltroMultiple
              etiqueta="Etapa del inmueble"
              opciones={opciones.etapasDisponibles.map((et) => ({ value: et, label: etiquetaEtapa(et) }))}
              valor={filtros.etapa}
              onChange={(v) => actualizarCascada('etapa', v)}
            />
          )}
          {frenteOptions.length > 0 && <FiltroMultiple etiqueta="Frente" opciones={frenteOptions} valor={filtros.frente} onChange={(v) => actualizarCascada('frente', v)} todos="Todos" />}
          {filtros.frente.length > 0 && torreOptions.length > 0 && (
            <FiltroMultiple etiqueta="Torre" opciones={torreOptions.map((tr) => ({ value: tr, label: `Torre ${tr}` }))} valor={filtros.torre} onChange={(v) => actualizarFiltro('torre', v)} />
          )}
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
                <th>Inmueble</th>
                <th>Nomenclatura</th>
                <th>Comprador</th>
                <th>Estado</th>
                <th>Vínculo</th>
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
                    <VacioSinDatos titulo="Todavía no hay negocios" texto="Los datos se extraen de los archivos Excel subidos a Encargos. Usa «Reconstruir desde fiducia» para cargarlos." />
                  )}
                </FilaEstado>
              ) : (
                filas.map((neg) => {
                  const nombre = titulo(neg);
                  const comprador = cleanNombre(neg.compradores?.[0]?.nombre);
                  const extra = (neg.compradores?.length ?? 0) - 1;
                  const saldoNum = parseSaldo(neg.datos?.['Saldo Actual'] ?? neg.saldoActual);
                  return (
                    <tr key={neg.id} className={c.filaClicable} onClick={() => navigate(`/negocios/${neg.id}`)}>
                      <td>
                        <div className={p.dosLineas}>
                          <span>{nombre}</span>
                          {neg.referencia && neg.referencia !== nombre && <span>Ref. {neg.referencia}</span>}
                        </div>
                      </td>
                      <td>{neg.nomenclaturaCompleta || <span className={c.vacio}>—</span>}</td>
                      <td>
                        {comprador ? (
                          <div className={p.celda}>
                            <span className={p.avatar}>{iniciales(comprador)}</span>
                            <span>
                              {comprador}
                              {extra > 0 && <span className={c.mas}>+{extra}</span>}
                            </span>
                          </div>
                        ) : (
                          <span className={c.vacio}>Sin comprador</span>
                        )}
                      </td>
                      <td>
                        <span className={c.badges}>
                          {neg.estado && <EstadoNegocio estado={neg.estado} />}
                          {!neg.tieneNegocio && <Badge variant="neutral">Sin negocio</Badge>}
                        </span>
                      </td>
                      <td>{neg.desvinculado && <Badge variant="neutral">Desvinculado</Badge>}</td>
                      <td className={`${p.num} ${c.monto}`}>{saldoNum != null ? formatCOP(saldoNum) : <span className={c.vacio}>—</span>}</td>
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
              const comprador = cleanNombre(neg.compradores?.[0]?.nombre);
              const extra = (neg.compradores?.length ?? 0) - 1;
              const saldoNum = parseSaldo(neg.datos?.['Saldo Actual'] ?? neg.saldoActual);
              return (
                <button key={neg.id} type="button" className={c.tarjetaMovil} onClick={() => navigate(`/negocios/${neg.id}`)}>
                  <span className={c.tarjetaMovilCabeza}>
                    <span className={c.tarjetaMovilTitulo}>{titulo(neg)}</span>
                    <span className={c.badges}>
                      {neg.estado && <EstadoNegocio estado={neg.estado} />}
                      {!neg.tieneNegocio && <Badge variant="neutral">Sin negocio</Badge>}
                      {neg.desvinculado && <Badge variant="neutral">Desvinculado</Badge>}
                    </span>
                  </span>
                  {neg.referencia && <span className={c.secundario}>Ref. {neg.referencia}</span>}
                  {neg.nomenclaturaCompleta && <span className={c.secundario}>{neg.nomenclaturaCompleta}</span>}
                  <span className={c.tarjetaMovilPie}>
                    <span>
                      {comprador ?? <span className={c.vacio}>Sin comprador</span>}
                      {extra > 0 && <span className={c.mas}>+{extra}</span>}
                    </span>
                    {saldoNum != null && (
                      <span className={c.tarjetaMovilSaldo}>
                        Saldo actual
                        <strong>{formatCOP(saldoNum)}</strong>
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {!error && !cargando && meta.total > 0 && <Pagination page={pagina} pageSize={PAGE_SIZE} total={meta.total} onPageChange={setPagina} sustantivo="negocios" singular="negocio" />}
      </section>
    </div>
  );
}

export function NegociosPage() {
  const { id } = useParams();
  if (!id) return <NegociosLista />;
  return (
    <div className={p.page}>
      <BackLink to="/negocios">Negocios</BackLink>
      <NegocioDetalleContenido key={id} id={id} />
    </div>
  );
}
