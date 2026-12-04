// "Confirmar acción" del estándar (reemplaza window.confirm): dialogo modal nativo (<dialog> con showModal, como Modal.jsx) con
// icono, pregunta, consecuencia y dos botones. Uso:
//   const confirmar = useConfirmar();
//   if (await confirmar({ titulo: '¿Eliminar el rol Auditor?', texto: 'Esta acción no se puede deshacer.', boton: 'Eliminar' })) ...
// `tono`: 'peligro' (por defecto: icono de papelera y boton rojo) o 'normal' (icono de informacion y boton principal).
// Escape, clic fuera o "Cancelar" responden false. El foco arranca en "Cancelar".
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Icono } from './iconos.jsx';
import s from './estados.module.css';

const ConfirmarContext = createContext(null);

export function ConfirmarProvider({ children }) {
  const [pedido, setPedido] = useState(null);
  const dialogRef = useRef(null);
  const resolverRef = useRef(null);

  const confirmar = useCallback(
    (opciones) =>
      new Promise((resolve) => {
        resolverRef.current?.(false);
        resolverRef.current = resolve;
        setPedido({ tono: 'peligro', boton: 'Confirmar', ...opciones });
      }),
    [],
  );

  const responder = useCallback((valor) => {
    resolverRef.current?.(valor);
    resolverRef.current = null;
    setPedido(null);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (pedido && !dialog.open) dialog.showModal();
    else if (!pedido && dialog.open) dialog.close();
  }, [pedido]);

  const peligro = pedido?.tono !== 'normal';

  return (
    <ConfirmarContext.Provider value={confirmar}>
      {children}
      <dialog
        ref={dialogRef}
        className={s.dialogo}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirmar-titulo"
        aria-describedby="confirmar-texto"
        onClose={() => responder(false)}
        onClick={(e) => e.target === dialogRef.current && responder(false)}
      >
        {pedido && (
          <>
            <span className={`${s.circulo} ${s.dialogoCirculo} ${peligro ? s.error : s.info}`}>
              <Icono nombre={peligro ? 'papelera' : 'info'} tamano={22} />
            </span>
            <div className={s.dialogoTextos}>
              <h2 id="confirmar-titulo" className={s.dialogoTitulo}>
                {pedido.titulo}
              </h2>
              {pedido.texto && (
                <p id="confirmar-texto" className={s.cuerpo}>
                  {pedido.texto}
                </p>
              )}
            </div>
            <div className={s.dialogoAcciones}>
              <button type="button" className={`${s.boton} ${s.secundario}`} onClick={() => responder(false)} autoFocus>
                Cancelar
              </button>
              <button type="button" className={`${s.boton} ${peligro ? s.peligro : s.primario}`} onClick={() => responder(true)}>
                {pedido.boton}
              </button>
            </div>
          </>
        )}
      </dialog>
    </ConfirmarContext.Provider>
  );
}

export function useConfirmar() {
  const ctx = useContext(ConfirmarContext);
  if (!ctx) throw new Error('useConfirmar debe usarse dentro de <ConfirmarProvider>');
  return ctx;
}
