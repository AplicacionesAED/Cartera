// Piezas compartidas de las pantallas de Comercial (Oportunidades y Negocios de Baía Kristal y Oliv), rediseño 2026-12-03:
// selector compacto de selección múltiple ("Etapa: Todas"), badges de estado y de etapa en los 5 tonos de la familia, franja
// de cifras, tarjeta con tabla a ras y lista "etiqueta — valor".
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Badge } from '../../components/ui/Badge.jsx';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import c from './PiezasComercial.module.css';

const normalizar = (o) => (o !== null && typeof o === 'object' ? { value: o.value, label: String(o.label ?? o.value) } : { value: o, label: String(o) });

// Selector compacto "Etiqueta: valor" con casillas (OR dentro del filtro, `[]` = sin filtro). Buscador si hay más de 8 opciones.
export function FiltroMultiple({ etiqueta, opciones, valor = [], onChange, todos = 'Todas' }) {
  const [abierto, setAbierto] = useState(false);
  const [consulta, setConsulta] = useState('');
  const ref = useRef(null);
  const ops = useMemo(() => opciones.map(normalizar), [opciones]);
  const elegidos = new Set(valor.map(String));
  const marcadas = ops.filter((o) => elegidos.has(String(o.value)));

  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => ref.current && !ref.current.contains(e.target) && setAbierto(false);
    const escape = (e) => e.key === 'Escape' && setAbierto(false);
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', fuera);
      document.removeEventListener('keydown', escape);
    };
  }, [abierto]);

  useEffect(() => {
    if (!abierto) setConsulta('');
  }, [abierto]);

  const q = consulta.trim().toLowerCase();
  const visibles = q ? ops.filter((o) => o.label.toLowerCase().includes(q)) : ops;
  const resumen = marcadas.length === 0 ? todos : marcadas.length === 1 ? marcadas[0].label : `${marcadas[0].label} +${marcadas.length - 1}`;

  function alternar(o) {
    onChange(elegidos.has(String(o.value)) ? valor.filter((v) => String(v) !== String(o.value)) : [...valor, o.value]);
  }

  return (
    <div className={c.filtro} ref={ref}>
      <button
        type="button"
        className={`${c.filtroBoton} ${marcadas.length ? c.filtroActivo : ''}`}
        aria-expanded={abierto}
        aria-haspopup="true"
        onClick={() => setAbierto((a) => !a)}
      >
        <span>{etiqueta}:</span>
        <span className={c.filtroValor}>{resumen}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {abierto && (
        <div className={c.filtroPanel} role="group" aria-label={etiqueta}>
          {ops.length > 8 && (
            <input className={c.filtroBuscar} type="search" placeholder="Buscar…" value={consulta} onChange={(e) => setConsulta(e.target.value)} aria-label={`Buscar en ${etiqueta}`} autoFocus />
          )}
          <div className={c.filtroOpciones}>
            {visibles.length === 0 && <span className={c.filtroNada}>Sin coincidencias</span>}
            {visibles.map((o) => (
              <label key={String(o.value)} className={c.filtroOpcion}>
                <input type="checkbox" checked={elegidos.has(String(o.value))} onChange={() => alternar(o)} />
                {o.label}
              </label>
            ))}
          </div>
          {marcadas.length > 0 && (
            <button type="button" className={c.filtroQuitar} onClick={() => onChange([])}>
              Quitar selección
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// Estado de la fiducia en tipo oración ("EN_RETIRO" -> "En retiro").
export function textoEstado(estado) {
  const s = String(estado ?? '').replace(/_/g, ' ').trim().toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// Estados de la fiducia en los 5 tonos de la familia (los Excel exportados conservan sus colores de utils/estadosFiducia.js).
const TONO_ESTADO = { VENDIDO: 'success', PROMETIDO: 'success', OPCIONADO: 'success', ESCRITURA_AUTORIZADA: 'success', LIBRE: 'info', EN_RETIRO: 'warning', CEDIDO: 'neutral', VIP: 'neutral' };
const COMO_VENDIDO = ['PROMETIDO', 'OPCIONADO', 'ESCRITURA_AUTORIZADA', 'VENDIDO'];
const clave = (estado) => String(estado ?? '').trim().toUpperCase().replace(/\s+/g, '_');

// `real`: el estado tal cual (detalle); sin él, la lista agrupa PROMETIDO, OPCIONADO y ESCRITURA_AUTORIZADA como VENDIDO.
export function EstadoNegocio({ estado, real = false }) {
  if (!estado) return null;
  const mostrado = real || !COMO_VENDIDO.includes(clave(estado)) ? estado : 'VENDIDO';
  return <Badge variant={TONO_ESTADO[clave(mostrado)] ?? 'neutral'}>{textoEstado(mostrado)}</Badge>;
}

// Etapa del negocio en el CRM (pipeline de Zoho o de HubSpot): ganada en verde, desistida o vencida en rojo, el resto en azul.
export function tonoEtapaCrm(stage) {
  const s = String(stage ?? '');
  if (/desist|vencid/i.test(s)) return 'danger';
  if (/lost|perdid/i.test(s)) return 'neutral';
  if (/exitos|ganad|won|pagad|firmad/i.test(s)) return 'success';
  return 'info';
}

export function EtapaCrm({ stage }) {
  if (!stage) return <span className={c.vacio}>—</span>;
  return <Badge variant={tonoEtapaCrm(stage)}>{stage}</Badge>;
}

// Franja de cifras: la primera grande (30 px), las demás de 22 px. `tono`: exito | peligro | aviso (cifra y nota).
// `unaColumnaMovil`: en el celular una cifra por fila (montos en pesos); los conteos caben de a dos.
export function Cifras({ items, etiqueta = 'Resumen', unaColumnaMovil = true }) {
  return (
    <section className={`${p.kpis} ${unaColumnaMovil ? c.cifras : ''}`} aria-label={etiqueta}>
      {items.map((it, i) => (
        <div key={it.label} className={p.kpi}>
          <span className={p.kpiLabel}>{it.label}</span>
          <span className={`${r.cifra} ${i === 0 ? '' : r.cifraChica} ${it.tono ? c[`cifra${it.tono[0].toUpperCase()}${it.tono.slice(1)}`] : ''}`}>{it.valor}</span>
          {it.nota && <span className={`${r.kpiNota} ${it.tonoNota ? c[`nota${it.tonoNota[0].toUpperCase()}${it.tonoNota.slice(1)}`] : ''}`}>{it.nota}</span>}
        </div>
      ))}
    </section>
  );
}

// Tarjeta del detalle: título, nota o acción a la derecha, y el contenido a ras (tablas) o con margen (`cuerpo`).
export function TarjetaDetalle({ titulo, nota, accion, pie, children }) {
  return (
    <section className={c.tarjeta}>
      <div className={c.tarjetaCabeza}>
        <h2 className={c.tarjetaTitulo}>{titulo}</h2>
        {(nota || accion) && (
          <span className={c.botonInterior}>
            {nota && <span className={c.tarjetaNota}>{nota}</span>}
            {accion}
          </span>
        )}
      </div>
      {children}
      {pie && <div className={c.tarjetaPie}>{pie}</div>}
    </section>
  );
}

// Datos de solo lectura "etiqueta — valor". `filas`: [[etiqueta, valor]]; las vacías no se muestran.
export function DatosLista({ filas, vacio = 'Sin datos.' }) {
  const visibles = filas.filter(([, v]) => v != null && v !== '' && v !== false);
  if (visibles.length === 0) return <p className={c.tarjetaCuerpo + ' ' + c.vacio}>{vacio}</p>;
  return (
    <dl className={c.datos}>
      {visibles.map(([etq, v]) => (
        <div key={etq}>
          <dt>{etq}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

// Iniciales de una persona ("Baia Kristal - Andrés Felipe Restrepo" -> "AF").
export function iniciales(texto = '') {
  const partes = String(texto).replace(/^(Baia Kristal|Oliv)\s*-\s*/i, '').trim().split(/\s+/).filter(Boolean);
  return `${partes[0]?.[0] ?? ''}${partes.length > 1 ? partes[1][0] : ''}`.toUpperCase() || '?';
}

// Filas grises mientras carga una página de la lista.
export function FilasCarga({ columnas, filas = 8 }) {
  return Array.from({ length: filas }, (_, i) => (
    <tr key={i} aria-hidden="true">
      {Array.from({ length: columnas }, (__, j) => (
        <td key={j}>
          <span className={c.esqueleto} style={{ width: j === 0 ? '70%' : '55%' }} />
        </td>
      ))}
    </tr>
  ));
}
