// Selector compacto "Etiqueta: valor" (mismo botón que FiltroMultiple) que abre un panel libre: rango de fechas, mes, etc.
// `children(cerrar)` dibuja el contenido del panel.
import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import styles from './FiltroMultiple.module.css';

export function FiltroDesplegable({ etiqueta, valor, activo = false, children }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!abierto) return undefined;
    const cerrarFuera = (e) => ref.current && !ref.current.contains(e.target) && setAbierto(false);
    const cerrarEscape = (e) => e.key === 'Escape' && setAbierto(false);
    document.addEventListener('mousedown', cerrarFuera);
    document.addEventListener('keydown', cerrarEscape);
    return () => {
      document.removeEventListener('mousedown', cerrarFuera);
      document.removeEventListener('keydown', cerrarEscape);
    };
  }, [abierto]);

  return (
    <div className={styles.wrap} ref={ref}>
      <button
        type="button"
        className={`${styles.boton} ${activo ? styles.activo : ''}`}
        onClick={() => setAbierto((a) => !a)}
        aria-haspopup="dialog"
        aria-expanded={abierto}
        aria-label={`${etiqueta}: ${valor}`}
      >
        <span className={styles.etiqueta}>{etiqueta}:</span>
        <span className={styles.valor}>{valor}</span>
        <ChevronDown size={14} className={styles.flecha} aria-hidden="true" />
      </button>
      {abierto && (
        <div className={styles.panel} role="dialog" aria-label={etiqueta}>
          {children(() => setAbierto(false))}
        </div>
      )}
    </div>
  );
}
