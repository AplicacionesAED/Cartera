// Inmuebles de Oliv (objeto Unidades de HubSpot). Mismo rediseño que Baía Kristal (2026-12-03, mockups "Inmuebles · Oliv" y
// "Detalle de inmueble · Oliv", ver inventario/InventarioPage.jsx):
//   - `/oliv/inmuebles`      -> franja de cifras de todas las unidades y una tarjeta "Unidades" con pestañas por estado de
//                               HubSpot (con su conteo), selectores compactos, la tabla y el pie "Mostrando N de M";
//   - `/oliv/inmuebles/:id`  -> detalle como ruta propia.
// Sin jerarquía Etapa->Frente->Torre: el objeto Unidades de HubSpot ya trae `torre` como propiedad plana, así que los
// filtros son directos (Torre, Categoría, Estado por las pestañas, más búsqueda). Conserva "Exportar a Excel" (respeta los
// filtros aplicados).
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Download, Search } from 'lucide-react';
import { BackLink } from '../../components/ui/BackLink.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { EstadoInventarioBadge } from '../../components/ui/EstadoInventarioBadge.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { ErrorCarga, FilaEstado, VacioSinDatos, VacioSinResultados } from '../../components/estados/index.js';
import { SyncProgreso } from '../../components/SyncProgreso.jsx';
import { SyncModoButton, MODOS_SYNC_OLIV } from '../../components/SyncModoButton.jsx';
import { useSyncControl, normalizarEstadoRunning } from '../../hooks/useSyncControl.js';
import { usePersistentState } from '../../hooks/usePersistentState.js';
import { useEstadoRetorno } from '../../hooks/useEstadoRetorno.js';
import { listInmueblesOliv, iniciarSyncInmueblesOliv, getSyncStatusInmueblesOliv } from '../../api/oliv.js';
import { formatCOP } from '../../utils/format.js';
import { OlivInventarioDetalleContenido } from './OlivInventarioDetalleContenido.jsx';
import { FiltroMultiple } from '../inventario/FiltroMultiple.jsx';
import { FilasCarga } from '../inventario/FilasCarga.jsx';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import l from '../inventario/Listas.module.css';

const PAGE_SIZE = 50;
const COLUMNAS = 5;
const FILTROS_VACIOS = { search: '', torre: [], categoria: [], estado: [] };
// Orden de las pestañas por estado (los que no estén aquí van al final).
const ORDEN_ESTADOS = ['Disponible', 'Reservado', 'Separado', 'Vendido'];

const n = (valor) => Number(valor ?? 0).toLocaleString('es-CO');

function useDebounce(value, delay = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

function OlivInventarioLista() {
  const navigate = useNavigate();
  const [filtros, setFiltros] = useEstadoRetorno('oliv-inventario-list:filtros', FILTROS_VACIOS);
  const [pagina, setPagina] = useEstadoRetorno('oliv-inventario-list:pagina', 1);
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [searchInput, setSearchInput] = useState(filtros.search);
  const debouncedSearch = useDebounce(searchInput);
  const [opciones, setOpciones] = useState({ torres: [], categorias: [], estados: [] });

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
      const res = await listInmueblesOliv({ ...filtros, page: pagina, limit: PAGE_SIZE });
      setResultado(res.data);
      setOpciones((prev) => ({
        torres: res.data.torres ?? prev.torres,
        categorias: res.data.categorias ?? prev.categorias,
        estados: res.data.estados ?? prev.estados,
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

  const [modoSync, setModoSync] = usePersistentState('oliv-inmuebles:sync-modo', 'cambios');
  const sync = useSyncControl({
    iniciar: () => iniciarSyncInmueblesOliv(modoSync === 'todo'),
    obtener: getSyncStatusInmueblesOliv,
    normalizar: normalizarEstadoRunning,
    alTerminar: (e) => { if (e.ok || e.cancelada) cargar(); },
  });
  const syncError = sync.errorInicio || (sync.ejecutado && !sync.corriendo ? sync.estado?.error : null);

  function actualizarFiltro(campo, valor) {
    setFiltros((prev) => ({ ...prev, [campo]: valor }));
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
  const conteos = meta.conteosEstado ?? {};
  const hayFiltros = Object.values(filtros).some((valor) => (Array.isArray(valor) ? valor.length > 0 : valor !== ''));
  const sinInventario = !cargando && !error && resumen?.total === 0;

  // Pestañas: atajos del filtro de estado. "Todos" = sin ese filtro; con varios elegidos (restaurados) ninguna queda activa.
  const estadosPestana = Object.keys(conteos).sort((a, b) => {
    const ia = ORDEN_ESTADOS.indexOf(a);
    const ib = ORDEN_ESTADOS.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
  const totalPestanas = Object.values(conteos).reduce((suma, v) => suma + v, 0);
  const vista = filtros.estado.length === 0 ? 'todos' : filtros.estado.length === 1 ? filtros.estado[0] : null;
  const irAVista = (clave) => actualizarFiltro('estado', clave === 'todos' ? [] : [clave]);

  const porEstado = resumen?.porEstado ?? {};
  const reservadas = (porEstado.Reservado ?? 0) + (porEstado.Separado ?? 0);
  const cifras = resumen
    ? [
        { label: 'Unidades', valor: n(resumen.total), nota: `En ${n(resumen.torres)} ${resumen.torres === 1 ? 'torre' : 'torres'}`, grande: true },
        {
          label: 'Disponibles',
          valor: n(porEstado.Disponible),
          nota: resumen.total ? `${Math.round(((porEstado.Disponible ?? 0) / resumen.total) * 100)} % del total` : null,
          ir: porEstado.Disponible != null ? 'Disponible' : null,
        },
        { label: 'Reservadas', valor: n(reservadas), nota: porEstado.Separado ? `Incluye ${n(porEstado.Separado)} separadas` : 'Con reserva en HubSpot' },
        { label: 'Vendidas', valor: n(porEstado.Vendido), nota: 'Con negocio en HubSpot', ir: porEstado.Vendido != null ? 'Vendido' : null },
      ]
    : [];

  return (
    <div className={p.page}>
      <div className={p.header}>
        <div className={`${p.headerText} ${l.encabezadoTexto}`}>
          <h1 className={p.title}>Inmuebles</h1>
          <p className={p.subtitle}>Las unidades de Oliv que llegan de HubSpot, con su estado comercial y su valor. Oliv no cruza estados con una fiducia: el estado es el de HubSpot.</p>
        </div>
        <div className={p.actions}>
          <Button variant="secondary" onClick={() => navigate('/oliv/inmuebles/exportar', { state: { filtros } })} disabled={sinInventario}>
            <Download size={16} aria-hidden="true" />
            Exportar a Excel
          </Button>
          {sync.corriendo ? (
            <SyncProgreso progreso={sync.progreso} recibidoEn={sync.recibidoEn} titulo="Sincronizando desde HubSpot…" compacto />
          ) : (
            <SyncModoButton opciones={MODOS_SYNC_OLIV} modo={modoSync} onModo={setModoSync} onEjecutar={() => sync.ejecutar()} />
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
                <span className={`${r.cifra} ${c.grande ? '' : r.cifraChica}`}>{c.valor}</span>
                {c.nota && <span className={r.kpiNota}>{c.nota}</span>}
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

      <section className={p.lista} aria-label="Unidades">
        <div className={p.listaCabeza}>
          <h2 className={p.listaTitulo}>Unidades</h2>
          {estadosPestana.length > 0 && (
            <Tabs
              ariaLabel="Estado"
              value={vista}
              onChange={irAVista}
              tabs={[{ key: 'todos', label: 'Todos', badge: n(totalPestanas) }, ...estadosPestana.map((e) => ({ key: e, label: e, badge: n(conteos[e]) }))]}
            />
          )}
        </div>

        <div className={`${r.herramientas} ${l.herramientasMovil}`}>
          <label className={`${r.buscador} ${l.buscador}`}>
            <Search size={16} aria-hidden="true" />
            <input type="search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Código de unidad o torre…" aria-label="Buscar unidades" />
          </label>
          {opciones.torres.length > 0 && (
            <FiltroMultiple etiqueta="Torre" todos="Todas" options={opciones.torres.map((t) => ({ value: t, label: `Torre ${t}` }))} value={filtros.torre} onChange={(v) => actualizarFiltro('torre', v)} />
          )}
          {opciones.categorias.length > 0 && <FiltroMultiple etiqueta="Categoría" todos="Todas" options={opciones.categorias} value={filtros.categoria} onChange={(v) => actualizarFiltro('categoria', v)} />}
          {hayFiltros && (
            <button type="button" className={r.limpiar} onClick={limpiarFiltros}>
              Limpiar filtros
            </button>
          )}
        </div>

        <div className={p.tableWrap}>
          <table className={`${p.table} ${l.tarjetas}`}>
            <thead>
              <tr>
                <th>Unidad</th>
                <th>Torre</th>
                <th>Categoría</th>
                <th>Estado</th>
                <th className={p.num}>Valor comercial</th>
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
                  <VacioSinDatos titulo="Todavía no hay inmuebles" texto="Usa la sincronización con HubSpot para traer todas las unidades de Oliv." />
                </FilaEstado>
              ) : filas.length === 0 ? (
                <FilaEstado columnas={COLUMNAS}>
                  <VacioSinResultados titulo="Ninguna unidad coincide con estos filtros" onLimpiar={limpiarFiltros} />
                </FilaEstado>
              ) : (
                filas.map((item) => (
                  <tr
                    key={item.id}
                    className={l.filaClicable}
                    tabIndex={0}
                    onClick={() => navigate(`/oliv/inmuebles/${item.id}`)}
                    onKeyDown={(e) => e.key === 'Enter' && navigate(`/oliv/inmuebles/${item.id}`)}
                  >
                    <td><span className={l.principal}>{item.codigoUnidad || '(sin código)'}</span></td>
                    <td className={l.secundario} data-etiqueta="Torre">{item.torre ? `Torre ${item.torre}` : <span className={l.muted}>—</span>}</td>
                    <td className={l.secundario} data-etiqueta="Categoría">{item.categoria || <span className={l.muted}>—</span>}</td>
                    <td data-etiqueta="Estado"><EstadoInventarioBadge estado={item.estado} /></td>
                    <td className={p.num} data-etiqueta="Valor comercial">
                      {item.valorComercial != null ? <span className={l.dinero}>{formatCOP(item.valorComercial)}</span> : <span className={l.muted}>—</span>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {!error && total > 0 && <Pagination page={pagina} pageSize={PAGE_SIZE} total={total} onPageChange={setPagina} sustantivo="unidades" singular="unidad" />}
      </section>
    </div>
  );
}

export function OlivInventarioPage() {
  const { id } = useParams();
  if (!id) return <OlivInventarioLista />;
  return (
    <div className={p.page}>
      <BackLink to="/oliv/inmuebles">Inmuebles</BackLink>
      <OlivInventarioDetalleContenido key={id} id={id} />
    </div>
  );
}
