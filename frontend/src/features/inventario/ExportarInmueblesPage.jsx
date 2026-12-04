// Pantalla (ruta propia) para elegir QUÉ columnas se exportan a Excel desde Inmuebles -- la comparten
// Baía Kristal (/inventario/exportar) y Oliv (/oliv/inmuebles/exportar), cada una con su configuración.
// Rediseño 2026-12-03 (mockup "Exportar inmuebles"): cabecera blanca, franja de cifras, los filtros del listado que se aplican,
// una tarjeta con buscador y las columnas separadas por SECCIONES (las mismas del detalle) y una barra fija abajo que muestra
// el progreso, el resultado o el error de la exportación. Al abrir carga los inmuebles con los filtros que tenía el listado
// (llegan por el estado de la navegación), para saber qué columnas existen de verdad y no volver a pedirlos al exportar. Por
// defecto solo viene marcada la que indique `seleccionInicial`.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Download, FileSpreadsheet, Search } from 'lucide-react';
import { BackLink } from '../../components/ui/BackLink.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Checkbox } from '../../components/ui/Checkbox.jsx';
import { CabeceraFicha } from '../../components/ui/Ficha.jsx';
import { ErrorCarga } from '../../components/estados/index.js';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import detalle from './InventarioDetallePage.module.css';
import styles from './ExportarInmueblesPage.module.css';

const sinTildes = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const n = (valor) => Number(valor ?? 0).toLocaleString('es-CO');

export function ExportarInmueblesPage({ config }) {
  const {
    titulo, volverA, volverTexto, filtrosVacios, cargarDatos, construirGrupos, exportar, seleccionInicial, subtitulo,
    nombreArchivo, notaFormato, etiquetasFiltros = {}, etiquetaValor = (_campo, v) => v,
  } = config;
  const navigate = useNavigate();
  // Los filtros del listado llegan por el estado de la navegación (ya no se guardan en el navegador).
  const filtros = useLocation().state?.filtros ?? filtrosVacios;
  const filtrosActivos = Object.entries(filtros).filter(([, v]) => (Array.isArray(v) ? v.length > 0 : v !== '' && v != null));
  const hayFiltros = filtrosActivos.length > 0;

  const [items, setItems] = useState(null);
  const [grupos, setGrupos] = useState([]);
  const [seleccion, setSeleccion] = useState(() => new Set(seleccionInicial));
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(null);
  // Exportación: null | 'exportando' | 'listo' | 'error'.
  const [estado, setEstado] = useState(null);
  const [error, setError] = useState(null);
  const [intento, setIntento] = useState(0);
  const filtrosIniciales = useRef(filtros);

  useEffect(() => {
    let vivo = true;
    setCargando(true);
    setErrorCarga(null);
    cargarDatos(filtrosIniciales.current)
      .then((datos) => {
        if (!vivo) return;
        setItems(datos);
        setGrupos(construirGrupos(datos));
      })
      .catch((err) => vivo && setErrorCarga(err.message || 'No se pudo cargar la información.'))
      .finally(() => vivo && setCargando(false));
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intento]);

  const todasLasKeys = useMemo(() => grupos.flatMap((g) => g.columnas.map((c) => c.key)), [grupos]);
  const cantidad = todasLasKeys.filter((k) => seleccion.has(k)).length;

  const gruposVisibles = useMemo(() => {
    const q = sinTildes(busqueda.trim());
    if (!q) return grupos;
    return grupos
      .map((g) => ({ ...g, columnas: g.columnas.filter((c) => sinTildes(c.label).includes(q)) }))
      .filter((g) => g.columnas.length > 0);
  }, [grupos, busqueda]);

  function alternar(key) {
    setEstado(null);
    setSeleccion((prev) => {
      const nuevo = new Set(prev);
      if (nuevo.has(key)) nuevo.delete(key);
      else nuevo.add(key);
      return nuevo;
    });
  }

  function alternarGrupo(g) {
    setEstado(null);
    setSeleccion((prev) => {
      const nuevo = new Set(prev);
      const todas = g.columnas.every((c) => nuevo.has(c.key));
      g.columnas.forEach((c) => (todas ? nuevo.delete(c.key) : nuevo.add(c.key)));
      return nuevo;
    });
  }

  async function handleExportar() {
    setEstado('exportando');
    setError(null);
    try {
      // El orden del Excel es el de las secciones (no el orden en que se fueron marcando).
      await exportar(items, todasLasKeys.filter((k) => seleccion.has(k)));
      setEstado('listo');
    } catch (err) {
      setError(err.message || 'No se pudo exportar.');
      setEstado('error');
    }
  }

  const textoFiltros = filtrosActivos
    .map(([campo, v]) => `${etiquetasFiltros[campo] ?? campo}: ${(Array.isArray(v) ? v : [v]).map((x) => etiquetaValor(campo, x)).join(', ')}`);
  const cifras = [
    { label: 'Inmuebles a exportar', valor: items ? n(items.length) : '…', nota: hayFiltros ? `Los del filtro ${textoFiltros[0]}${textoFiltros.length > 1 ? ` y ${textoFiltros.length - 1} más` : ''}` : 'Todos los inmuebles', grande: true },
    { label: 'Columnas elegidas', valor: n(cantidad), nota: 'Por defecto solo la nomenclatura completa' },
    { label: 'Columnas disponibles', valor: cargando ? '…' : n(todasLasKeys.length), nota: 'Las variables que existen en esos inmuebles' },
    { label: 'Formato', valor: 'Excel (.xlsx)', nota: notaFormato },
  ];
  const resumenColumnas = `${n(cantidad)} ${cantidad === 1 ? 'columna' : 'columnas'}`;

  return (
    <div className={p.page}>
      <BackLink to={volverA}>{volverTexto}</BackLink>

      <CabeceraFicha
        cuadrado
        iniciales={<FileSpreadsheet size={26} strokeWidth={1.75} />}
        titulo={titulo}
        meta={`${subtitulo} · ${hayFiltros ? 'Se exportan los inmuebles con los filtros activos del listado' : 'Se exportan todos los inmuebles'}`}
        lado={
          <Button variant="secondary" onClick={() => navigate(volverA)}>
            Cancelar
          </Button>
        }
      />

      <section className={p.kpis} aria-label="Cifras">
        {cifras.map((c) => (
          <div key={c.label} className={p.kpi}>
            <span className={p.kpiLabel}>{c.label}</span>
            <span className={`${r.cifra} ${c.grande ? '' : r.cifraChica}`}>{c.valor}</span>
            {c.nota && <span className={r.kpiNota}>{c.nota}</span>}
          </div>
        ))}
      </section>

      {hayFiltros && (
        <div className={detalle.filtrosAplicados}>
          Filtros del listado que se aplican:
          {textoFiltros.map((t) => (
            <Badge key={t} variant="info">{t}</Badge>
          ))}
          <Link to={volverA} className={styles.enlace} onClick={(e) => { e.preventDefault(); navigate(-1); }}>
            Cambiar en {volverTexto}
          </Link>
        </div>
      )}

      <section className={detalle.card} aria-label="Columnas a exportar">
        <div className={detalle.cardHeader}>
          <div>
            <h2 className={detalle.cardTitulo}>Columnas a exportar</h2>
            <p className={detalle.ayuda}>Las columnas salen en el Excel en el orden de las secciones, no en el que las marques.</p>
          </div>
          <div className={styles.acciones}>
            <Badge variant="info">{cantidad} / {todasLasKeys.length}</Badge>
            <button type="button" className={styles.enlace} onClick={() => { setEstado(null); setSeleccion(new Set(todasLasKeys)); }} disabled={cargando}>Marcar todas</button>
            <button type="button" className={styles.enlace} onClick={() => { setEstado(null); setSeleccion(new Set()); }} disabled={cargando}>Desmarcar todas</button>
          </div>
        </div>

        <div className={detalle.busquedaContenedor}>
          <label className={`${r.buscador} ${detalle.busqueda}`}>
            <Search size={16} aria-hidden="true" />
            <input type="search" placeholder="Buscar una columna…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} aria-label="Buscar una columna" disabled={cargando} />
          </label>
        </div>

        {cargando && <p className={detalle.sinResultados}>Cargando la información de los inmuebles…</p>}
        {!cargando && errorCarga && (
          <ErrorCarga titulo="No se pudo cargar la información de los inmuebles." mensaje={errorCarga} onReintentar={() => setIntento((i) => i + 1)} />
        )}
        {!cargando && items && gruposVisibles.length === 0 && <p className={detalle.sinResultados}>Ninguna columna coincide con la búsqueda.</p>}

        {!cargando && items && gruposVisibles.length > 0 && (
          <div className={detalle.contenedorGrupos}>
            {gruposVisibles.map((g) => {
              const marcadas = g.columnas.filter((c) => seleccion.has(c.key)).length;
              return (
                <div key={g.id} className={detalle.seccionGrupo}>
                  <div className={styles.tituloSeccion}>
                    <Checkbox label={g.titulo} checked={marcadas === g.columnas.length} onChange={() => alternarGrupo(g)} />
                    <span className={styles.conteoSeccion}>{marcadas} / {g.columnas.length}</span>
                  </div>
                  <div className={styles.columnas}>
                    {g.columnas.map((c) => (
                      <div key={c.key} className={styles.columna}>
                        <Checkbox label={c.label} checked={seleccion.has(c.key)} onChange={() => alternar(c.key)} />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {estado === 'listo' ? (
        <div className={`${styles.barra} ${styles.barraExito}`} role="status">
          <span className={styles.barraTexto}>
            <strong>Excel descargado.</strong>{' '}
            <span className={styles.barraDetalle}>{nombreArchivo} · {n(items?.length)} inmuebles, {resumenColumnas} y la fila de total.</span>
          </span>
          <Button variant="secondary" onClick={() => navigate(volverA)}>Volver a {volverTexto}</Button>
        </div>
      ) : estado === 'error' ? (
        <div className={`${styles.barra} ${styles.barraError}`} role="alert">
          <span className={styles.barraTexto}>
            <strong>No se pudo exportar.</strong> <span className={styles.barraDetalle}>{error} Tus columnas siguen elegidas.</span>
          </span>
          <Button variant="secondary" onClick={handleExportar}>Reintentar</Button>
        </div>
      ) : (
        <div className={styles.barra}>
          <span className={styles.barraTexto}>
            {estado === 'exportando' ? (
              <>
                <strong>Armando el Excel…</strong> {n(items?.length)} inmuebles · {resumenColumnas}. No cierres esta pantalla.
              </>
            ) : cantidad === 0 ? (
              'Elige al menos una columna'
            ) : (
              <>
                <strong>{resumenColumnas} {cantidad === 1 ? 'elegida' : 'elegidas'}</strong> · {items ? `${n(items.length)} inmuebles · ` : ''}{nombreArchivo}
              </>
            )}
          </span>
          <Button variant="secondary" onClick={() => navigate(volverA)} disabled={estado === 'exportando'}>Cancelar</Button>
          <Button onClick={handleExportar} disabled={cargando || !items || estado === 'exportando' || cantidad === 0}>
            <Download size={16} aria-hidden="true" />
            {estado === 'exportando' ? 'Exportando…' : 'Exportar a Excel'}
          </Button>
        </div>
      )}
    </div>
  );
}
