// Vista previa del estado de cuenta antes de descargarlo (mockup "NegocioEstadoCuenta", aprobada 2026-12-03): el PDF lo arma
// el generador de siempre (estadoCuentaPdf.js en Baía Kristal, estadoCuentaPdfOliv.js en Oliv) y aquí solo se muestra; el
// botón "Descargar PDF" guarda ese mismo documento. `generar`: async () => ({ doc, filename }).
import { useEffect, useRef, useState } from 'react';
import { Download, Info, X } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import s from './EstadoCuentaDialogo.module.css';

export function EstadoCuentaDialogo({ generar, fechaCorte, paginas, onCerrar }) {
  const [pdf, setPdf] = useState(null);
  const [error, setError] = useState(null);
  const cerrarRef = useRef(null);

  useEffect(() => {
    let vigente = true;
    let url = null;
    generar()
      .then(({ doc, filename }) => {
        if (!vigente) return;
        url = URL.createObjectURL(doc.output('blob'));
        setPdf({ doc, filename, url, total: doc.getNumberOfPages() });
      })
      .catch((err) => vigente && setError(err.message || 'No se pudo generar el estado de cuenta.'));
    return () => {
      vigente = false;
      if (url) URL.revokeObjectURL(url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    cerrarRef.current?.focus();
    const escape = (e) => e.key === 'Escape' && onCerrar();
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [onCerrar]);

  return (
    <div className={s.velo} onMouseDown={(e) => e.target === e.currentTarget && onCerrar()}>
      <div className={s.dialogo} role="dialog" aria-modal="true" aria-labelledby="estado-cuenta-titulo">
        <div className={s.vista}>
          <div className={s.vistaCabeza}>
            <span>Vista previa</span>
            {pdf && <span>{pdf.total} {pdf.total === 1 ? 'página' : 'páginas'} · A4 vertical</span>}
          </div>
          {error ? (
            <p className={s.error} role="alert">{error}</p>
          ) : pdf ? (
            <iframe className={s.marco} src={`${pdf.url}#toolbar=0&navpanes=0&view=FitH`} title="Vista previa del estado de cuenta" />
          ) : (
            <div className={s.cargando} role="status">Generando el estado de cuenta…</div>
          )}
        </div>

        <aside className={s.panel}>
          <div className={s.panelCabeza}>
            <h2 id="estado-cuenta-titulo" className={s.titulo}>Estado de cuenta</h2>
            <button ref={cerrarRef} type="button" className={s.cerrar} onClick={onCerrar} aria-label="Cerrar">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <p className={s.texto}>PDF para enviarle al comprador con lo pagado, lo pendiente y lo vencido del negocio a la fecha de corte.</p>

          <dl className={s.secciones}>
            {paginas.map(([titulo, texto]) => (
              <div key={titulo}>
                <dt>{titulo}</dt>
                <dd>{texto}</dd>
              </div>
            ))}
            {fechaCorte && (
              <div>
                <dt>Fecha de corte · {fechaCorte}</dt>
                <dd>La de la última hoja de la fiducia que actualizó este negocio.</dd>
              </div>
            )}
          </dl>

          {pdf && (
            <div className={s.archivo}>
              <span>Nombre del archivo</span>
              <strong>{pdf.filename}</strong>
            </div>
          )}

          <p className={s.nota}>
            <Info size={15} aria-hidden="true" />
            Las cuotas son una conciliación estimada con el plan de pagos. Revisa los valores antes de enviarlo.
          </p>

          <div className={s.botones}>
            <Button variant="secondary" onClick={onCerrar}>
              Cancelar
            </Button>
            <Button onClick={() => pdf.doc.save(pdf.filename)} disabled={!pdf}>
              <span className={s.botonInterior}>
                <Download size={16} aria-hidden="true" />
                Descargar PDF
              </span>
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
}
