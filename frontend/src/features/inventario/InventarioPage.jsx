// Inmuebles de Baía Kristal (Products de Zoho). Rediseño 2026-12-03 (mockups "Inmuebles", "Detalle de inmueble" y
// "Celular · Inmuebles"):
//   - `/inventario`      -> franja de cifras de todo el inventario y una tarjeta "Inventario" con pestañas por estado
//                            fiducia (con su conteo), selectores compactos, la tabla y el pie "Mostrando N de M";
//   - `/inventario/:id`  -> detalle como ruta propia (cabecera, vinculados, cifras y variables por sección).
// Una sola ruta decide cuál mostrar según haya `:id`, para que otras pantallas sigan enlazando directo a `/inventario/${id}`.
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Download, RefreshCw, Search, TriangleAlert } from 'lucide-react';
import { BackLink } from '../../components/ui/BackLink.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { EstadoInventarioBadge } from '../../components/ui/EstadoInventarioBadge.jsx';
import { EstadoFiduciaBadge, etiquetaEstadoFiducia } from '../../components/ui/EstadoFiduciaBadge.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { ErrorCarga, FilaEstado, VacioSinDatos, VacioSinResultados } from '../../components/estados/index.js';
import { frentesDisponibles, torresDisponibles, podarSeleccion } from '../../utils/cascadaFiltros.js';
import { SyncProgreso } from '../../components/SyncProgreso.jsx';
import { useSyncControl, normalizarEstadoRunning } from '../../hooks/useSyncControl.js';
import { useEstadoRetorno } from '../../hooks/useEstadoRetorno.js';
import { listInventario, iniciarSyncInventario, getSyncStatusInventario } from '../../api/inventario.js';
import { etiquetaEtapa } from '../../utils/etapas.js';
import { InventarioDetalleContenido } from './InventarioDetalleContenido.jsx';
import { FiltroMultiple } from './FiltroMultiple.jsx';
import { FilasCarga } from './FilasCarga.jsx';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import l from './Listas.module.css';

const PAGE_SIZE = 50;
const COLUMNAS = 5;
const FILTROS_VACIOS = { search: '', categoria: [], estado: [], estadoFiducia: [], etapa: [], frente: [], torre: [] };
// Orden de las pestañas por estado fiducia (los que no estén aquí van al final).
const ORDEN_PESTANAS = ['LIBRE', 'VENDIDO', 'VIP', 'EN_RETIRO', 'CEDIDO'];

const n = (valor) => Number(valor ?? 0).toLocaleString('es-CO');

// El campo `torre` de Zoho ya trae el proyecto ('Isla Laguna - Torre 1'): no repetirlo.
function proyectoTorre(item) {
  return item.torre && item.proyecto && item.torre.startsWith(item.proyecto) ? item.torre : [item.proyecto, item.torre].filter(Boolean).join(' · ');
}

function useDebounce(value, delay = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

function InventarioLista() {
  const navigate = useNavigate();
  const [filtros, setFiltros] = useEstadoRetorno('inventario-list:filtros', FILTROS_VACIOS);
  const [pagina, setPagina] = useEstadoRetorno('inventario-list:pagina', 1);
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [searchInput, setSearchInput] = useState(filtros.search);
  const debouncedSearch = useDebounce(searchInput);

  const [opciones, setOpciones] = useState({
    categorias: [], estados: [], etapasDisponibles: [], frentesDisponibles: [], frentesPorEtapa: {}, torresPorFrente: {}, torresPorEtapaFrente: {},
  });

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
      const res = await listInventario({ ...filtros, page: pagina, limit: PAGE_SIZE });
      setResultado(res.data);
      setOpciones((prev) => ({
        categorias: res.data.categorias ?? prev.categorias,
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

  const sync = useSyncControl({
    iniciar: iniciarSyncInventario,
    obtener: getSyncStatusInventario,
    normalizar: normalizarEstadoRunning,
    alTerminar: (e) => { if (e.ok || e.cancelada) cargar(); },
  });
  const syncError = sync.errorInicio || (sync.ejecutado && !sync.corriendo ? sync.estado?.error : null);

  function actualizarFiltro(campo, valor) {
    setFiltros((prev) => ({ ...prev, [campo]: valor }));
    setPagina(1);
  }

  function actualizarCascada(campo, valor) {
    setFiltros((prev) => ({ ...prev, ...podarSeleccion(opciones, { etapa: prev.etapa, frente: prev.frente, torre: prev.torre, [campo]: valor }) }));
    setPagina(1);
  }

  function limpiarFiltros() {
    setSearchInput('');
    setFiltros(FILTROS_VACIOS);
    setPagina(1);
  }

  const meta = resultado ?? {};
  const filas = meta.data ?? [];
  const total = meta.pagination?.total;
  const resumen = meta.resumen;
  const conteos = meta.conteosFiducia ?? {};
  const hayFiltros = Object.values(filtros).some((valor) => (Array.isArray(valor) ? valor.length > 0 : valor !== ''));
  const sinInventario = !cargando && !error && resumen?.total === 0;
  const frenteOptions = frentesDisponibles(opciones, filtros.etapa);
  const torreOptions = torresDisponibles(opciones, filtros.etapa, filtros.frente);

  // Pestañas: atajos del filtro de estado fiducia. "Todos" = sin ese filtro; con varios elegidos (restaurados) ninguna queda activa.
  const estadosPestana = Object.keys(conteos).sort((a, b) => {
    const ia = ORDEN_PESTANAS.indexOf(a);
    const ib = ORDEN_PESTANAS.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
  const totalPestanas = Object.values(conteos).reduce((suma, v) => suma + v, 0);
  const vista = filtros.estadoFiducia.length === 0 ? 'todos' : filtros.estadoFiducia.length === 1 ? filtros.estadoFiducia[0] : null;
  const irAVista = (clave) => actualizarFiltro('estadoFiducia', clave === 'todos' ? [] : [clave]);

  const pct = (parte) => (resumen?.total ? `${Math.round((parte / resumen.total) * 100)} % del inventario` : null);
  const cifras = resumen
    ? [
        { label: 'Inmuebles', valor: n(resumen.total), nota: `En ${n(resumen.frentes)} frentes y ${n(resumen.etapas)} etapas`, grande: true },
        { label: 'Disponibles en el CRM', valor: n(resumen.disponiblesCrm), nota: pct(resumen.disponiblesCrm) },
        { label: 'Vendidos en la fiducia', valor: n(resumen.vendidosFiducia), nota: 'Incluye prometidos, opcionados y escriturados', ir: 'VENDIDO' },
        { label: 'Libres en la fiducia', valor: n(resumen.libresFiducia), nota: 'Sin negocio vigente', ir: 'LIBRE' },
        {
          label: 'Libres sin negocio vinculado',
          valor: n(resumen.libresSinVinculo),
          nota: resumen.libresSinVinculo > 0 ? 'Revisa el cruce con la fiducia' : 'Todos cruzados con la fiducia',
          aviso: resumen.libresSinVinculo > 0,
        },
      ]
    : [];

  return (
    <div className={p.page}>
      <div className={p.header}>
        <div className={`${p.headerText} ${l.encabezadoTexto}`}>
          <h1 className={p.title}>Inmuebles</h1>
          <p className={p.subtitle}>El inventario de Baía Kristal que llega de Zoho, con el estado comercial de cada unidad en el CRM y su estado real en la fiducia.</p>
        </div>
        <div className={p.actions}>
          <Button variant="secondary" onClick={() => navigate('/inventario/exportar', { state: { filtros } })} disabled={sinInventario}>
            <Download size={16} aria-hidden="true" />
            Exportar a Excel
          </Button>
          {sync.corriendo ? (
            <SyncProgreso progreso={sync.progreso} recibidoEn={sync.recibidoEn} titulo="Sincronizando desde Zoho…" compacto />
          ) : (
            <Button variant="secondary" onClick={sync.ejecutar}>
              <RefreshCw size={16} aria-hidden="true" />
              Sincronizar desde Zoho
            </Button>
          )}
        </div>
      </div>

      {syncError && <p className={p.error}>{syncError}</p>}

      {cifras.length > 0 && (
        <section className={p.kpis} aria-label="Cifras">
          {cifras.map((c) => {
            const contenido = (
              <>
                <span className={p.kpiLabel}>{c.label}</span>
                <span className={`${r.cifra} ${c.grande ? '' : r.cifraChica} ${c.aviso ? l.cifraAviso : ''}`}>{c.valor}</span>
                {c.nota && <span className={`${r.kpiNota} ${c.aviso ? l.notaAviso : ''}`}>{c.nota}</span>}
              </>
            );
            return c.ir ? (
              <button key={c.label} type="button" className={`${p.kpi} ${l.kpiBoton}`} onClick={() => irAVista(c.ir)}>
                {contenido}
              </button>
            ) : (
              <div key={c.label} className={p.kpi}>
                {contenido}
              </div>
            );
          })}
        </section>
      )}

      <section className={p.lista} aria-label="Inventario">
        <div className={p.listaCabeza}>
          <h2 className={p.listaTitulo}>Inventario</h2>
          {estadosPestana.length > 0 && (
            <Tabs
              ariaLabel="Estado fiducia"
              value={vista}
              onChange={irAVista}
              tabs={[
                { key: 'todos', label: 'Todos', badge: n(totalPestanas) },
                ...estadosPestana.map((e) => ({ key: e, label: etiquetaEstadoFiducia(e), badge: n(conteos[e]) })),
              ]}
            />
          )}
        </div>

        <div className={`${r.herramientas} ${l.herramientasMovil}`}>
          <label className={`${r.buscador} ${l.buscador}`}>
            <Search size={16} aria-hidden="true" />
            <input type="search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Nombre, torre o referencia…" aria-label="Buscar inmuebles" />
          </label>
          {opciones.etapasDisponibles.length > 0 && (
            <FiltroMultiple etiqueta="Etapa" todos="Todas" options={opciones.etapasDisponibles.map((et) => ({ value: et, label: etiquetaEtapa(et) }))} value={filtros.etapa} onChange={(v) => actualizarCascada('etapa', v)} />
          )}
          {frenteOptions.length > 0 && <FiltroMultiple etiqueta="Frente" options={frenteOptions} value={filtros.frente} onChange={(v) => actualizarCascada('frente', v)} />}
          {filtros.frente.length > 0 && torreOptions.length > 0 && (
            <FiltroMultiple etiqueta="Torre" todos="Todas" options={torreOptions.map((tr) => ({ value: tr, label: `Torre ${tr}` }))} value={filtros.torre} onChange={(v) => actualizarFiltro('torre', v)} />
          )}
          {opciones.categorias.length > 0 && <FiltroMultiple etiqueta="Categoría" todos="Todas" options={opciones.categorias} value={filtros.categoria} onChange={(v) => actualizarFiltro('categoria', v)} />}
          {opciones.estados.length > 0 && <FiltroMultiple etiqueta="Estado CRM" options={opciones.estados} value={filtros.estado} onChange={(v) => actualizarFiltro('estado', v)} />}
          {hayFiltros && (
            <button type="button" className={r.limpiar} onClick={limpiarFiltros}>
              Limpiar filtros
            </button>
          )}
        </div>

        <p className={l.leyenda}>
          <TriangleAlert size={14} aria-hidden="true" />
          Libre sin negocio vinculado: puede estar libre de verdad o no haberse cruzado con la fiducia.
        </p>

        <div className={p.tableWrap}>
          <table className={`${p.table} ${l.tarjetas}`}>
            <thead>
              <tr>
                <th>Inmueble</th>
                <th>Proyecto · Torre</th>
                <th>Categoría</th>
                <th>Estado CRM</th>
                <th>Estado fiducia</th>
              </tr>
            </thead>
            <tbody>
              {error ? (
                <FilaEstado columnas={COLUMNAS}>
                  <ErrorCarga titulo="No se pudo cargar la lista de inmuebles." mensaje={error} onReintentar={cargar} />
                </FilaEstado>
              ) : cargando && !resultado ? (
                <FilasCarga columnas={COLUMNAS} />
              ) : sinInventario ? (
                <FilaEstado columnas={COLUMNAS}>
                  <VacioSinDatos titulo="Todavía no hay inmuebles" texto='Usa "Sincronizar desde Zoho" para traer los inmuebles del módulo Products de Zoho.' />
                </FilaEstado>
              ) : filas.length === 0 ? (
                <FilaEstado columnas={COLUMNAS}>
                  <VacioSinResultados titulo="Ningún inmueble coincide con estos filtros" onLimpiar={limpiarFiltros} />
                </FilaEstado>
              ) : (
                filas.map((item) => (
                  <tr
                    key={item.id}
                    className={l.filaClicable}
                    tabIndex={0}
                    onClick={() => navigate(`/inventario/${item.id}`)}
                    onKeyDown={(e) => e.key === 'Enter' && navigate(`/inventario/${item.id}`)}
                  >
                    <td>
                      <span className={l.dosLineas}>
                        <span className={l.principal}>{item.nombre || '(sin nombre)'}</span>
                        {item.piso && <span className={l.sub}>{item.piso}</span>}
                      </span>
                    </td>
                    <td className={l.secundario} data-etiqueta="Proyecto · Torre">{proyectoTorre(item) || <span className={l.muted}>—</span>}</td>
                    <td className={l.secundario} data-etiqueta="Categoría">{item.categoria || <span className={l.muted}>—</span>}</td>
                    <td data-etiqueta="Estado CRM"><EstadoInventarioBadge estado={item.estado} /></td>
                    <td data-etiqueta="Estado fiducia"><EstadoFiduciaBadge estado={item.estadoFiducia} libreSinVinculo={item.libreSinVinculo} /></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {!error && total > 0 && <Pagination page={pagina} pageSize={PAGE_SIZE} total={total} onPageChange={setPagina} sustantivo="inmuebles" singular="inmueble" />}
      </section>
    </div>
  );
}

export function InventarioPage() {
  const { id } = useParams();
  if (!id) return <InventarioLista />;
  return (
    <div className={p.page}>
      <BackLink to="/inventario">Inmuebles</BackLink>
      <InventarioDetalleContenido key={id} id={id} />
    </div>
  );
}
