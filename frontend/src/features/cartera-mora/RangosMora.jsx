// "Antigüedad de la mora" de Cartera en gestión (Baía Kristal y Oliv): una tarjeta por rango de días (los del backend,
// RANGOS_MORA) con cuántos negocios y cuánto suman. Clic en un rango filtra la tabla; otro clic lo quita.
import { formatCOP } from '../../utils/format.js';
import t from '../dashboard/Tablero.module.css';
import styles from './CarteraMoraPage.module.css';

export function RangosMora({ rangos, activo, onElegir }) {
  const maximo = Math.max(0, ...rangos.map((x) => x.monto || 0));
  return (
    <section className={t.tarjeta} aria-label="Antigüedad de la mora">
      <div className={t.tarjetaCabeza}>
        <div>
          <h2 className={t.tarjetaTitulo}>Antigüedad de la mora</h2>
          <p className={t.tarjetaAyuda}>Mismo criterio que las hojas de la fiduciaria. Haz clic en un rango para filtrar la tabla.</p>
        </div>
      </div>
      <div className={`${t.tarjetaCuerpo} ${styles.rangoGrid}`}>
        {rangos.map((x, i) => (
          <button
            key={x.rango}
            type="button"
            aria-pressed={activo === x.rango}
            className={`${styles.rangoCard} ${activo === x.rango ? styles.rangoCardActiva : ''}`}
            onClick={() => onElegir(activo === x.rango ? '' : x.rango)}
          >
            <span className={styles.rangoLabel}>{x.label}</span>
            <span className={styles.rangoCuenta}>
              <span className={styles.rangoNumero}>{x.count.toLocaleString('es-CO')}</span>
              <span className={styles.rangoUnidad}>{x.count === 1 ? 'negocio' : 'negocios'}</span>
            </span>
            <span className={styles.rangoMonto}>{formatCOP(x.monto)}</span>
            <span className={styles.rangoPista}>
              <span
                className={`${styles.rangoRelleno} ${styles[`sev${Math.round((i / Math.max(1, rangos.length - 1)) * 4)}`]}`}
                style={{ width: `${maximo > 0 && x.monto > 0 ? Math.max(4, (x.monto / maximo) * 100) : 0}%` }}
              />
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

// Estado "Todo al día": la vista de cuota inicial no tiene negocios en mora y no hay filtros (mockup EstadosGeneral).
export function CarteraAlDia({ onVerContraentrega, contraentrega }) {
  return (
    <section className={styles.alDia} aria-label="Sin mora">
      <span className={styles.alDiaIcono} aria-hidden="true">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></svg>
      </span>
      <h2 className={styles.alDiaTitulo}>Todo al día</h2>
      <p className={styles.alDiaTexto}>Ningún negocio tiene cuotas vencidas de la cuota inicial con los filtros actuales.</p>
      <dl className={styles.alDiaCifras}>
        <div><dt>Negocios</dt><dd>0</dd></div>
        <div><dt>Cuotas</dt><dd>0</dd></div>
        <div><dt>Monto</dt><dd>$ 0</dd></div>
      </dl>
      {contraentrega > 0 && (
        <button type="button" className={styles.botonSecundario} onClick={onVerContraentrega}>Ver saldo contraentrega vencido</button>
      )}
    </section>
  );
}
