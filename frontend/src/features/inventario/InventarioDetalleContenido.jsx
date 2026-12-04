// Detalle de un inmueble de Baía Kristal (rediseño 2026-12-03, mockup "Detalle de inmueble"): cabecera con los dos estados,
// vinculados, franja de cifras y dos columnas: "Todas las variables" por sección (con buscador) y, al lado, los datos clave y
// los atajos a cada sección.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, Warehouse } from 'lucide-react';
import { EstadoInventarioBadge } from '../../components/ui/EstadoInventarioBadge.jsx';
import { EstadoFiduciaBadge } from '../../components/ui/EstadoFiduciaBadge.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { CabeceraFicha, Tarjeta } from '../../components/ui/Ficha.jsx';
import { CargaDetalle, ErrorCarga, RegistroNoEncontrado } from '../../components/estados/index.js';
import { getInventarioItem } from '../../api/inventario.js';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import styles from './InventarioDetallePage.module.css';
import { Vinculados } from '../../components/Vinculados.jsx';
import { formatCOP } from '../../utils/format.js';

import {
  VARIABLES_OCULTAS,
  etiquetaVariable,
  obtenerVariablesOrdenadas,
  GRUPOS_TITULOS,
  esVariableMoneda,
} from './variablesInmueble.js';

function parseMonto(v) {
  if (v == null) return null;

  if (typeof v === 'number') {
    return Number.isFinite(v) ? v : null;
  }

  const s = String(v).trim();

  if (s === '') return null;

  const plano = Number(s);

  if (!Number.isNaN(plano)) {
    return plano;
  }

  const solo = s.replace(/[^0-9.,-]/g, '');

  if (solo === '' || solo === '-') {
    return null;
  }

  const ultimaComa = solo.lastIndexOf(',');

  const n =
    ultimaComa !== -1
      ? parseFloat(
          `${solo
            .slice(0, ultimaComa)
            .replace(/\./g, '')}.${solo.slice(ultimaComa + 1)}`
        )
      : parseFloat(solo.replace(/\./g, ''));

  return Number.isNaN(n) ? null : n;
}

function formatValor(key, v) {
  if (v == null || v === '') return null;

  if (typeof v === 'boolean') {
    return v ? 'Sí' : 'No';
  }

  if (Array.isArray(v)) {
    return v.length
      ? v
          .map((x) =>
            typeof x === 'object'
              ? x.name || JSON.stringify(x)
              : String(x)
          )
          .join(', ')
      : null;
  }

  if (typeof v === 'object') {
    return v.name || v.display_label || JSON.stringify(v);
  }

  if (esVariableMoneda(key)) {
    const n = parseMonto(v);

    return n != null ? formatCOP(n) : String(v);
  }

  return String(v);
}

// Clave sintética para la variable "Nomenclatura completa".
const NOMENCLATURA_COMPLETA_KEY = '__nomenclatura_completa__';

function nomenclaturaCompleta(item) {
  const torreRaw = item?.datos?.Block_Tower || item?.torre || null;

  const torre =
    torreRaw &&
    (!item?.proyecto ||
      !String(torreRaw).startsWith(String(item?.proyecto)))
      ? String(torreRaw).trim()
      : null;

  const partes = [
    item?.proyecto,
    torre,
    item?.piso,
    item?.nombre,
  ]
    .filter((v) => v != null && String(v).trim() !== '')
    .map((v) => String(v).trim());

  return partes.length ? partes.join(' ') : null;
}

// Valor de un campo de Zoho sin importar mayúsculas ni tildes del nombre interno ("Cta_Recaudo", "Meses_Vigentes").
function dato(datos, nombre) {
  const buscado = nombre.toLowerCase();
  const clave = Object.keys(datos || {}).find((k) => k.toLowerCase() === buscado);
  const v = clave ? datos[clave] : null;
  return v == null || v === '' ? null : v;
}

// "84,39" -> "84,39 m²".
function area(v) {
  const n = parseMonto(v);
  return n != null ? `${n.toLocaleString('es-CO', { maximumFractionDigits: 2 })} m²` : null;
}

const esEnlace = (v) => typeof v === 'string' && /^https?:\/\//i.test(v.trim());

export function InventarioDetalleContenido({ id }) {
  const [item, setItem] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [busqueda, setBusqueda] = useState('');

  const cargar = useCallback(() => {
    setCargando(true);
    setError(null);
    getInventarioItem(id)
      .then((res) => setItem(res.data))
      .catch((err) => setError(err))
      .finally(() => setCargando(false));
  }, [id]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const datosCompletos = useMemo(() => {
    const datos = { ...(item?.datos || {}) };
    const completa = nomenclaturaCompleta(item);
    if (completa != null) datos[NOMENCLATURA_COMPLETA_KEY] = completa;
    return datos;
  }, [item]);

  const entries = useMemo(() => {
    const filtradas = Object.entries(datosCompletos).filter(([k, v]) => !VARIABLES_OCULTAS.has(k) && formatValor(k, v) !== null);
    // La nomenclatura completa queda primero y el ID último.
    const completaIdx = filtradas.findIndex(([k]) => k === NOMENCLATURA_COMPLETA_KEY);
    if (completaIdx > 0) filtradas.unshift(...filtradas.splice(completaIdx, 1));
    const idIdx = filtradas.findIndex(([k]) => k === 'id');
    if (idIdx !== -1 && idIdx !== filtradas.length - 1) filtradas.push(...filtradas.splice(idIdx, 1));
    return filtradas;
  }, [datosCompletos]);

  const { grupos, gruposOrden } = useMemo(() => {
    const resultado = usarVariablesOrdenadas(entries, busqueda);
    if (resultado.grupos.identificacion) {
      const identificacion = [...resultado.grupos.identificacion];
      const idxNomenclatura = identificacion.indexOf(NOMENCLATURA_COMPLETA_KEY);
      if (idxNomenclatura !== -1) identificacion.unshift(...identificacion.splice(idxNomenclatura, 1));
      const idxId = identificacion.indexOf('id');
      if (idxId !== -1) identificacion.push(...identificacion.splice(idxId, 1));
      resultado.grupos.identificacion = identificacion;
    }
    return resultado;
  }, [entries, busqueda]);

  const totalVisible = gruposOrden.reduce((suma, grupo) => suma + grupos[grupo].length, 0);

  if (cargando && !item) return <CargaDetalle />;
  if (error) {
    if (error.status === 404 || error.status === 400) {
      return <RegistroNoEncontrado titulo="Este inmueble no existe o fue eliminado" volverA="/inventario" textoVolver="Volver a Inmuebles" />;
    }
    return <ErrorCarga titulo="No se pudo cargar el inmueble." mensaje={error.message} onReintentar={cargar} />;
  }
  if (!item) return null;

  const datos = item.datos || {};
  const precio = parseMonto(dato(datos, 'Unit_Price'));
  const valorM2 = parseMonto(dato(datos, 'Valor_M2'));
  const areaPrivada = area(dato(datos, 'Area_Privada_en_M2'));
  const areaConstruida = area(dato(datos, 'Area_Construida_en_M2'));
  const alcobas = dato(datos, 'No_Alcobas');
  const tipoApto = dato(datos, 'Tipo_Apto');
  const ubicacion = item.torre && item.proyecto && item.torre.startsWith(item.proyecto) ? item.torre : [item.proyecto, item.torre].filter(Boolean).join(' · ');
  const meta = [ubicacion, item.piso, item.referenciaRecaudo && `Ref. recaudo ${item.referenciaRecaudo}`].filter(Boolean).join(' · ') || 'Inmueble';

  const cifras = [
    { label: 'Precio unitario', valor: precio != null ? formatCOP(precio) : '—', nota: valorM2 != null ? `${formatCOP(valorM2)} por m²` : 'Desde Zoho', grande: true },
    { label: 'Área privada', valor: areaPrivada ?? '—', nota: areaConstruida ? `${areaConstruida} construidos` : null },
    { label: 'Categoría', valor: item.categoria || '—', nota: [tipoApto, alcobas != null && /^\d+$/.test(String(alcobas)) ? `${alcobas} alcobas` : null].filter(Boolean).join(' · ') || null },
    { label: 'Estado CRM', badge: <EstadoInventarioBadge estado={item.estado} />, nota: 'Desde Zoho' },
    { label: 'Estado fiducia', badge: <EstadoFiduciaBadge estado={item.estadoFiducia} real libreSinVinculo={item.libreSinVinculo} />, nota: item.libreSinVinculo ? 'Sin negocio vinculado' : 'Estado real del negocio' },
  ];

  const datosClave = [
    ['Referencia de recaudo', item.referenciaRecaudo],
    ['Cuenta de recaudo', dato(datos, 'Cta_Recaudo')],
    ['Código de inmueble', dato(datos, 'C_digo_inmueble')],
    ['Meses vigentes', dato(datos, 'Meses_Vigentes')],
    ['Origen', 'Zoho · Products'],
  ].filter(([, v]) => v != null && v !== '');

  const irASeccion = (grupo) => document.getElementById(`seccion-${grupo}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className={styles.detalle}>
      <CabeceraFicha
        cuadrado
        iniciales={<Warehouse size={26} strokeWidth={1.75} />}
        titulo={item.nombre || '—'}
        pildora={
          <>
            <EstadoInventarioBadge estado={item.estado} />
            <EstadoFiduciaBadge estado={item.estadoFiducia} real libreSinVinculo={item.libreSinVinculo} />
          </>
        }
        meta={meta}
      />

      <Vinculados proyecto="baia" tipo="inmueble" id={id} />

      <section className={`${p.kpis} ${styles.franja5}`} aria-label="Cifras">
        {cifras.map((c) => (
          <div key={c.label} className={p.kpi}>
            <span className={p.kpiLabel}>{c.label}</span>
            {c.badge ? <span className={styles.cifraBadge}>{c.badge}</span> : <span className={`${r.cifra} ${c.grande ? '' : r.cifraChica}`}>{c.valor}</span>}
            {c.nota && <span className={r.kpiNota}>{c.nota}</span>}
          </div>
        ))}
      </section>

      <div className={p.dosColumnas}>
        <section className={styles.card} aria-label="Todas las variables">
          <div className={styles.cardHeader}>
            <div>
              <h2 className={styles.cardTitulo}>Todas las variables</h2>
              <p className={styles.ayuda}>Los campos del inmueble en Zoho, agrupados por sección. Los campos de sistema no se muestran.</p>
            </div>
            <Badge variant="neutral">{totalVisible === entries.length ? `${entries.length} variables` : `${totalVisible} / ${entries.length}`}</Badge>
          </div>
          <div className={styles.busquedaContenedor}>
            <label className={`${r.buscador} ${styles.busqueda}`}>
              <Search size={16} aria-hidden="true" />
              <input type="search" placeholder="Buscar una variable…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} aria-label="Buscar una variable" />
            </label>
          </div>
          {mostrarGruposVariables(grupos, gruposOrden, datosCompletos, busqueda.trim() !== '')}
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

/* --- Helpers internos para renderizado agrupado --- */

/**
 * Filtra `entries` por la búsqueda y las agrupa.
 */
function usarVariablesOrdenadas(entries, busqueda) {
  const q = busqueda.trim().toLowerCase();

  const filtradas = q
    ? entries.filter(([k, v]) =>
        `${etiquetaVariable(k)} ${formatValor(k, v)}`
          .toLowerCase()
          .includes(q)
      )
    : entries;

  return obtenerVariablesOrdenadas(filtradas);
}

/**
 * Renderiza las variables agrupadas en secciones visuales.
 */
function mostrarGruposVariables(grupos, gruposOrden, datos, conBusqueda) {
  if (gruposOrden.length === 0) {
    return <p className={styles.sinResultados}>{conBusqueda ? 'Ninguna variable coincide con la búsqueda.' : 'Este inmueble no tiene variables visibles.'}</p>;
  }

  return (
    <div className={styles.contenedorGrupos}>
      {gruposOrden.map((grupoNombre) => (
        <div key={grupoNombre} id={`seccion-${grupoNombre}`} className={styles.seccionGrupo}>
          <h3 className={styles.tituloSeccion}>
            {GRUPOS_TITULOS[grupoNombre] || grupoNombre}
            <span className={styles.conteo}>{grupos[grupoNombre].length}</span>
          </h3>
          <dl className={styles.filas}>
            {grupos[grupoNombre].map((key) => {
              const valor = formatValor(key, datos[key]);
              if (valor == null) return null;
              return (
                <div key={key} className={styles.fila}>
                  <dt>{etiquetaVariable(key)}</dt>
                  <dd>
                    {esEnlace(datos[key]) ? (
                      <a href={datos[key]} target="_blank" rel="noreferrer">
                        Ver documento
                      </a>
                    ) : (
                      valor
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
      ))}
    </div>
  );
}
