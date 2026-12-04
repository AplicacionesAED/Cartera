// Detalle de un inmueble de Oliv (objeto Unidades de HubSpot). Mismo rediseño que Baía Kristal (2026-12-03, mockup "Detalle de
// inmueble · Oliv"): cabecera con el estado de HubSpot y "Ver plano", vinculados, franja de cifras y dos columnas: "Todas las
// variables" (`propiedades`) por sección con buscador y, al lado, los datos clave y los atajos a cada sección.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, Warehouse } from 'lucide-react';
import { EstadoInventarioBadge } from '../../components/ui/EstadoInventarioBadge.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { CabeceraFicha, Tarjeta } from '../../components/ui/Ficha.jsx';
import { CargaDetalle, ErrorCarga, RegistroNoEncontrado } from '../../components/estados/index.js';
import { getInmuebleOliv } from '../../api/oliv.js';
import { formatCOP, formatDateTime } from '../../utils/format.js';
import { PROPIEDADES_OCULTAS, esUrl, etiquetaPropiedad, formatearPropiedad, agruparPropiedades, GRUPOS_TITULOS } from './inmuebleEtiquetas.js';
import { Vinculados } from '../../components/Vinculados.jsx';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import styles from '../inventario/InventarioDetallePage.module.css';

export function OlivInventarioDetalleContenido({ id }) {
  const [item, setItem] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [busqueda, setBusqueda] = useState('');

  const cargar = useCallback(() => {
    setCargando(true);
    setError(null);
    getInmuebleOliv(id)
      .then((res) => setItem(res.data))
      .catch((err) => setError(err))
      .finally(() => setCargando(false));
  }, [id]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const entries = useMemo(
    () => Object.entries(item?.propiedades || {}).filter(([k, v]) => !PROPIEDADES_OCULTAS.has(k) && formatearPropiedad(k, v) !== null),
    [item]
  );

  // Filtrar por búsqueda
  const entriesFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(([k, v]) => `${etiquetaPropiedad(k)} ${esUrl(v) ? '' : formatearPropiedad(k, v)}`.toLowerCase().includes(q));
  }, [entries, busqueda]);

  // Agrupar por secciones
  const { grupos, gruposOrden } = useMemo(() => agruparPropiedades(entriesFiltradas), [entriesFiltradas]);

  if (cargando && !item) return <CargaDetalle />;
  if (error) {
    if (error.status === 404 || error.status === 400) {
      return <RegistroNoEncontrado titulo="Este inmueble no existe o fue eliminado" volverA="/oliv/inmuebles" textoVolver="Volver a Inmuebles" />;
    }
    return <ErrorCarga titulo="No se pudo cargar el inmueble." mensaje={error.message} onReintentar={cargar} />;
  }
  if (!item) return null;

  const torre = item.torre ? `Torre ${item.torre}` : null;
  const piso = item.piso != null && item.piso !== '' ? item.piso : null;
  const cifras = [
    { label: 'Valor comercial', valor: item.valorComercial != null ? formatCOP(item.valorComercial) : '—', nota: 'Desde HubSpot', grande: true },
    { label: 'Torre', valor: item.torre || '—', nota: item.proyecto || null },
    { label: 'Piso', valor: piso ?? '—', nota: item.tipoVista || null },
    {
      label: 'Categoría',
      valor: item.categoria || '—',
      nota: [item.tipoApartamento, item.alcobas != null && item.alcobas !== '' ? `${item.alcobas} ${Number(item.alcobas) === 1 ? 'alcoba' : 'alcobas'}` : null].filter(Boolean).join(' · ') || null,
    },
  ];
  // El código de HubSpot ya trae la torre ("SEIVA - 406"): en la nomenclatura va solo el número.
  const numero = item.codigoUnidad && item.torre && item.codigoUnidad.startsWith(item.torre) ? item.codigoUnidad.slice(item.torre.length).replace(/^\s*-\s*/, '') : item.codigoUnidad;
  const nomenclatura = [item.proyecto, item.torre, piso != null && `Piso ${piso}`, numero].filter(Boolean).join(' ');
  const datosClave = [
    ['Nomenclatura completa', nomenclatura],
    ['ID de unidad', item.idUnidad],
    ['Origen', 'HubSpot · Unidades'],
    ['Última sincronización', item.ultimoSyncEn ? formatDateTime(item.ultimoSyncEn) : null],
  ].filter(([, v]) => v != null && v !== '');

  const irASeccion = (grupo) => document.getElementById(`seccion-${grupo}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className={styles.detalle}>
      <CabeceraFicha
        cuadrado
        iniciales={<Warehouse size={26} strokeWidth={1.75} />}
        titulo={item.codigoUnidad || '—'}
        pildora={<EstadoInventarioBadge estado={item.estado} />}
        meta={[item.proyecto, torre, piso != null && `Piso ${piso}`].filter(Boolean).join(' · ') || 'Unidad'}
        lado={
          item.planoLink ? (
            <Button variant="secondary" onClick={() => window.open(item.planoLink, '_blank', 'noreferrer')}>
              Ver plano
            </Button>
          ) : null
        }
      />

      <Vinculados proyecto="oliv" tipo="inmueble" id={id} />

      <section className={`${p.kpis} ${styles.franja4}`} aria-label="Cifras">
        {cifras.map((c) => (
          <div key={c.label} className={p.kpi}>
            <span className={p.kpiLabel}>{c.label}</span>
            <span className={`${r.cifra} ${c.grande ? '' : r.cifraChica}`}>{c.valor}</span>
            {c.nota && <span className={r.kpiNota}>{c.nota}</span>}
          </div>
        ))}
      </section>

      <div className={p.dosColumnas}>
        <section className={styles.card} aria-label="Todas las variables">
          <div className={styles.cardHeader}>
            <div>
              <h2 className={styles.cardTitulo}>Todas las variables</h2>
              <p className={styles.ayuda}>Las propiedades de la unidad en HubSpot, agrupadas por sección.</p>
            </div>
            <Badge variant="neutral">{entriesFiltradas.length === entries.length ? `${entries.length} variables` : `${entriesFiltradas.length} / ${entries.length}`}</Badge>
          </div>
          <div className={styles.busquedaContenedor}>
            <label className={`${r.buscador} ${styles.busqueda}`}>
              <Search size={16} aria-hidden="true" />
              <input type="search" placeholder="Buscar una variable…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} aria-label="Buscar una variable" />
            </label>
          </div>

          {entriesFiltradas.length === 0 ? (
            <p className={styles.sinResultados}>{busqueda.trim() ? 'Ninguna variable coincide con la búsqueda.' : 'Esta unidad no tiene variables visibles.'}</p>
          ) : (
            <div className={styles.contenedorGrupos}>
              {gruposOrden.map((grupoNombre) => (
                <div key={grupoNombre} id={`seccion-${grupoNombre}`} className={styles.seccionGrupo}>
                  <h3 className={styles.tituloSeccion}>
                    {GRUPOS_TITULOS[grupoNombre] || grupoNombre}
                    <span className={styles.conteo}>{grupos[grupoNombre].length}</span>
                  </h3>
                  <dl className={styles.filas}>
                    {grupos[grupoNombre].map(([k, v]) => (
                      <div key={k} className={styles.fila}>
                        <dt>{etiquetaPropiedad(k)}</dt>
                        <dd>
                          {esUrl(v) ? (
                            <a href={v} target="_blank" rel="noreferrer">
                              Ver documento
                            </a>
                          ) : (
                            formatearPropiedad(k, v)
                          )}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className={p.lateral}>
          <Tarjeta titulo="Datos clave">
            <dl className={p.datosLista}>
              {datosClave.map(([label, valor]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{String(valor)}</dd>
                </div>
              ))}
            </dl>
          </Tarjeta>
          {gruposOrden.length > 0 && (
            <Tarjeta titulo="Secciones">
              <nav className={styles.secciones} aria-label="Secciones del inmueble">
                {gruposOrden.map((g) => (
                  <button key={g} type="button" className={styles.seccionEnlace} onClick={() => irASeccion(g)}>
                    {GRUPOS_TITULOS[g] || g}
                    <span className={styles.conteo}>{grupos[g].length}</span>
                  </button>
                ))}
              </nav>
            </Tarjeta>
          )}
        </aside>
      </div>
    </div>
  );
}
