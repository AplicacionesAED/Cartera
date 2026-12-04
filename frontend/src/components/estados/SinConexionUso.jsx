// Franja "Sin conexión" durante el uso: aparece cuando una peticion no obtuvo respuesta (api/client.js -> conexion.js) y
// desaparece sola en cuanto una peticion responde. No bloquea la pantalla. Mientras se ve, prueba la conexion cada 5 s con
// `probar` (una peticion liviana de la app, p. ej. GET /auth/modo); "Reintentar" prueba en el acto.
import { useEffect } from 'react';
import { useSinConexion } from './conexion.js';
import { Icono } from './iconos.jsx';
import s from './estados.module.css';

const CADA_MS = 5000;

export function SinConexionUso({ probar }) {
  const sinConexion = useSinConexion();
  const intentar = () => Promise.resolve(probar()).catch(() => {});

  useEffect(() => {
    if (!sinConexion) return undefined;
    const id = setInterval(() => Promise.resolve(probar()).catch(() => {}), CADA_MS);
    return () => clearInterval(id);
  }, [sinConexion, probar]);

  if (!sinConexion) return null;
  return (
    <div className={s.franja} role="status">
      <Icono nombre="sinWifi" tamano={18} grosor={1.8} />
      <span>Sin conexión con el servidor. Reintentando…</span>
      <button type="button" className={s.franjaBoton} onClick={intentar}>
        Reintentar
      </button>
    </div>
  );
}
