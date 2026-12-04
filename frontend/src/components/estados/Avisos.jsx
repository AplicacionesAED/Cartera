// Avisos (toasts) del estándar "Estados del sistema": abajo a la derecha (abajo al centro en el celular), maximo 3 a la vez,
// exito e informacion se cierran a los 5 s y error a los 8 s, cada uno con icono y "×". Uso: const avisos = useAvisos();
// avisos.exito('Insumo guardado'). Tambien atrapa las peticiones a la API que fallaron sin que ninguna pantalla las atendiera
// (una promesa rechazada sin catch) y las muestra como aviso de error; los 401 los maneja la sesion.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Icono } from './iconos.jsx';
import s from './estados.module.css';

const DURACION_MS = { exito: 5000, info: 5000, error: 8000 };
const MAXIMO = 3;
const ICONO = { exito: 'exito', info: 'info', error: 'circuloX' };
const TONO = { exito: s.exito, info: s.info, error: s.error };

const AvisosContext = createContext(null);

function Aviso({ aviso, onCerrar }) {
  useEffect(() => {
    const id = setTimeout(() => onCerrar(aviso.id), DURACION_MS[aviso.tipo]);
    return () => clearTimeout(id);
  }, [aviso, onCerrar]);

  return (
    <div className={s.avisoItem} role={aviso.tipo === 'error' ? 'alert' : 'status'}>
      <span className={`${s.circulo} ${s.avisoCirculo} ${TONO[aviso.tipo]}`}>
        <Icono nombre={ICONO[aviso.tipo]} tamano={18} grosor={2} />
      </span>
      <span className={s.avisoTexto}>{aviso.mensaje}</span>
      <button type="button" className={s.avisoCerrar} aria-label="Cerrar aviso" onClick={() => onCerrar(aviso.id)}>
        <Icono nombre="cerrar" tamano={16} grosor={2} />
      </button>
    </div>
  );
}

export function AvisosProvider({ children }) {
  const [avisos, setAvisos] = useState([]);
  const siguienteId = useRef(1);

  const cerrar = useCallback((id) => setAvisos((lista) => lista.filter((a) => a.id !== id)), []);

  const mostrar = useCallback((tipo, mensaje) => {
    if (!mensaje) return;
    setAvisos((lista) => {
      // El mismo mensaje dos veces seguidas (p. ej. varias peticiones que fallan juntas) se muestra una sola vez.
      if (lista.some((a) => a.tipo === tipo && a.mensaje === mensaje)) return lista;
      return [...lista, { id: siguienteId.current++, tipo, mensaje }].slice(-MAXIMO);
    });
  }, []);

  const api = useMemo(
    () => ({
      exito: (mensaje) => mostrar('exito', mensaje),
      info: (mensaje) => mostrar('info', mensaje),
      error: (mensaje) => mostrar('error', mensaje),
    }),
    [mostrar],
  );

  // Errores de la API que ninguna pantalla atrapo: en vez de fallar en silencio, aviso de error. Solo los rechazos del cliente
  // (llevan `status` numerico); el resto se deja al navegador.
  useEffect(() => {
    function alRechazar(event) {
      const razon = event.reason;
      if (!razon || typeof razon.status !== 'number') return;
      event.preventDefault();
      if (razon.status === 401) return;
      mostrar('error', razon.message || 'Ocurrió un error. Intenta de nuevo.');
    }
    window.addEventListener('unhandledrejection', alRechazar);
    return () => window.removeEventListener('unhandledrejection', alRechazar);
  }, [mostrar]);

  return (
    <AvisosContext.Provider value={api}>
      {children}
      <div className={s.avisos} aria-label="Avisos">
        {avisos.map((aviso) => (
          <Aviso key={aviso.id} aviso={aviso} onCerrar={cerrar} />
        ))}
      </div>
    </AvisosContext.Provider>
  );
}

export function useAvisos() {
  const ctx = useContext(AvisosContext);
  if (!ctx) throw new Error('useAvisos debe usarse dentro de <AvisosProvider>');
  return ctx;
}
