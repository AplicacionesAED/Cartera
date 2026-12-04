// Piezas comunes de los tableros de cartera (rediseño 2026-12-03: Inicio, Dashboard, Resumen, Cartera en gestión y Otrosíes,
// de Baía Kristal y Oliv): franja de cifras, pestañas subrayadas con contador, selector compacto "Etiqueta: valor" que envuelve
// un MultiSelect, buscador de la fila de herramientas y el leyenda de los gráficos.
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import t from './Tablero.module.css';

const TONO_CIFRA = { danger: t.tonoPeligro, warning: t.tonoAviso, success: t.tonoExito };

// Una tarjeta con 4-5 celdas: la primera con la cifra grande. `cifras`: [{ label, valor, nota, tono, to }].
// `tono` ('danger' | 'warning' | 'success') pinta la cifra y la nota. En el celular las celdas pasan a filas.
export function FranjaCifras({ cifras, etiqueta = 'Cifras' }) {
  return (
    <section className={`${p.kpis} ${t.franja}`} aria-label={etiqueta}>
      {cifras.map((c, i) => {
        const contenido = (
          <>
            <span className={p.kpiLabel}>{c.label}</span>
            <span className={`${r.cifra} ${i === 0 ? '' : r.cifraChica} ${TONO_CIFRA[c.tono] ?? ''} ${t.cifra}`}>{c.valor}</span>
            {c.nota && <span className={`${r.kpiNota} ${TONO_CIFRA[c.tono] ?? ''} ${t.nota}`}>{c.nota}</span>}
          </>
        );
        const clase = `${p.kpi} ${t.celda} ${i === 0 ? t.celdaPrincipal : ''}`;
        return c.to ? (
          <Link key={c.label} to={c.to} className={clase}>{contenido}</Link>
        ) : (
          <div key={c.label} className={clase}>{contenido}</div>
        );
      })}
    </section>
  );
}

// Pestañas subrayadas con contador (Cartera: cuota inicial / saldo contraentrega). `opciones`: [{ value, label, cuenta }].
export function PestanasSubrayadas({ opciones, valor, onChange, ariaLabel }) {
  return (
    <div className={t.pestanas} role="tablist" aria-label={ariaLabel}>
      {opciones.map((o) => {
        const activa = o.value === valor;
        return (
          <button key={o.value} type="button" role="tab" aria-selected={activa} className={`${t.pestana} ${activa ? t.pestanaActiva : ''}`} onClick={() => onChange(o.value)}>
            {o.label}
            {o.cuenta != null && <span className={t.pestanaCuenta}>{o.cuenta}</span>}
          </button>
        );
      })}
    </div>
  );
}

// "Etapa: Todas" -- un MultiSelect (u otro control) con su etiqueta adentro, alto 40 px como los selectores de la familia.
export function FiltroCompacto({ etiqueta, activo = false, children, ancho }) {
  return (
    <div className={`${t.compacto} ${activo ? t.compactoActivo : ''}`} style={ancho ? { minWidth: ancho } : undefined}>
      <span className={t.compactoEtiqueta}>{etiqueta}:</span>
      {children}
    </div>
  );
}

export function BuscadorLista({ value, onChange, placeholder, ancho }) {
  return (
    <label className={r.buscador} style={ancho ? { maxWidth: ancho } : undefined}>
      <Search size={16} aria-hidden="true" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </label>
  );
}

// Segmentado con etiqueta a la izquierda ("Ver  Ambos | Proyectado | Recaudado"). `opciones`: [{ value, label }].
export function SegmentoEtiquetado({ etiqueta, opciones, valor, onChange }) {
  return (
    <span className={t.segmentoFila}>
      {etiqueta && <span className={t.segmentoEtiqueta}>{etiqueta}</span>}
      <span className={t.segmento} role="group" aria-label={etiqueta}>
        {opciones.map((o) => (
          <button key={o.value} type="button" aria-pressed={o.value === valor} className={`${t.segmentoBoton} ${o.value === valor ? t.segmentoActivo : ''}`} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </span>
    </span>
  );
}

// Leyenda de un gráfico: [{ color, texto, linea }] (cuadro o línea corta).
export function Leyenda({ items }) {
  return (
    <div className={t.leyenda}>
      {items.map((i) => (
        <span key={i.texto} className={t.leyendaItem}>
          <span className={i.linea ? t.leyendaLinea : t.leyendaCuadro} style={{ background: i.color }} aria-hidden="true" />
          {i.texto}
        </span>
      ))}
    </div>
  );
}
