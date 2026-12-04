// Piezas de las fichas rediseñadas (2026-12-02, mockups "Ficha de usuario", "Detalle de rol", "Frente y aprobadores" y "Mi perfil"):
// cabecera blanca con iniciales, tarjeta con titulo y ayuda, barra de acciones fija abajo y seleccion multiple en chips.
import styles from './Ficha.module.css';

// `cuadrado`: iniciales en un cuadro (roles, frentes) en vez de un circulo (personas). `lado`: lo que va a la derecha.
export function CabeceraFicha({ iniciales, titulo, pildora, meta, cuadrado = false, lado = null, nivel = 'h1' }) {
  const Titulo = nivel;
  return (
    <section className={styles.cabecera}>
      <span className={`${styles.iniciales} ${cuadrado ? styles.cuadrado : ''}`} aria-hidden="true">
        {iniciales}
      </span>
      <div className={styles.cabeceraTexto}>
        <div className={styles.tituloFila}>
          <Titulo className={styles.titulo}>{titulo}</Titulo>
          {pildora}
        </div>
        {meta && <p className={styles.meta}>{meta}</p>}
      </div>
      {lado && <div className={styles.lado}>{lado}</div>}
    </section>
  );
}

// Pildora de estado: tono success | neutral | info | danger.
export function Pildora({ tono = 'neutral', children }) {
  return <span className={`${styles.pildora} ${styles[`pildora_${tono}`]}`}>{children}</span>;
}

export function Tarjeta({ titulo, ayuda, accion = null, children, as: Etiqueta = 'section', ...resto }) {
  return (
    <Etiqueta className={styles.tarjeta} {...resto}>
      {(titulo || accion) && (
        <div className={styles.tarjetaCabeza}>
          <div>
            {titulo && <h2 className={styles.tarjetaTitulo}>{titulo}</h2>}
            {ayuda && <p className={styles.ayuda}>{ayuda}</p>}
          </div>
          {accion}
        </div>
      )}
      {children}
    </Etiqueta>
  );
}

export function BarraAcciones({ izquierda = null, children }) {
  return (
    <div className={styles.barra}>
      {izquierda}
      <span className={styles.espacio} />
      {children}
    </div>
  );
}

// Seleccion multiple en chips (cada chip es un boton con aria-pressed). `opciones`: [{ value, label }].
export function ChipsSeleccion({ etiqueta, ayuda, opciones, valor, onChange, vacio = 'No hay opciones.' }) {
  const alternar = (v) => onChange(valor.includes(v) ? valor.filter((x) => x !== v) : [...valor, v]);
  return (
    <div className={styles.grupo} role="group" aria-label={etiqueta}>
      {etiqueta && (
        <span className={styles.grupoEtiqueta}>
          {etiqueta}
          {ayuda && <span className={styles.grupoAyuda}> · {ayuda}</span>}
        </span>
      )}
      <div className={styles.chips}>
        {opciones.length === 0 && <span className={styles.ayuda}>{vacio}</span>}
        {opciones.map((o) => {
          const elegido = valor.includes(o.value);
          return (
            <button key={o.value} type="button" aria-pressed={elegido} className={`${styles.chip} ${elegido ? styles.chipElegido : ''}`} onClick={() => alternar(o.value)}>
              {elegido && '✓ '}
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Clase para los campos de texto/select de las fichas (blancos de 40 px, como los mockups).
export const campoFicha = styles.campo;
export const gridCampos = styles.gridCampos;
export const enlaceDerecha = styles.enlace;
export const textoPeligro = styles.textoPeligro;

// Seleccion compacta: lo elegido en chips (con x para quitar) y un desplegable "+ Agregar" con lo que falta. Para listas largas
// (personas, roles) donde mostrar todas las opciones como chips ocuparia demasiado. `opciones`: [{ value, label }].
export function ChipsAgregar({ etiqueta, opciones, valor, onChange, textoAgregar = '+ Agregar', vacio = null, prefijo = '' }) {
  const elegidas = opciones.filter((o) => valor.includes(o.value));
  const disponibles = opciones.filter((o) => !valor.includes(o.value));
  return (
    <div className={styles.chips} role="group" aria-label={etiqueta}>
      {elegidas.length === 0 && vacio && <span className={styles.vacioChips}>{vacio}</span>}
      {elegidas.map((o) => (
        <span key={o.value} className={`${styles.chip} ${styles.chipElegido} ${styles.chipQuitable}`}>
          {prefijo}
          {o.label}
          <button type="button" className={styles.quitar} aria-label={`Quitar ${o.label}`} onClick={() => onChange(valor.filter((v) => v !== o.value))}>
            ×
          </button>
        </span>
      ))}
      {disponibles.length > 0 && (
        <select
          className={styles.agregar}
          aria-label={`${etiqueta}: agregar`}
          value=""
          onChange={(e) => {
            const elegido = opciones.find((o) => String(o.value) === e.target.value);
            if (elegido) onChange([...valor, elegido.value]);
          }}
        >
          <option value="">{textoAgregar}</option>
          {disponibles.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
