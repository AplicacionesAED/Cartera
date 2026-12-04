// Estado de la conexion con el servidor durante el uso: api/client.js lo reporta en cada respuesta (o falta de respuesta) y la
// franja SinConexionUso lo lee. Sin conexion = una peticion no obtuvo respuesta (red caida o tiempo agotado).
import { useSyncExternalStore } from 'react';

let sinConexion = false;
const oyentes = new Set();

export function reportarConexion(ok) {
  if (sinConexion === !ok) return;
  sinConexion = !ok;
  oyentes.forEach((fn) => fn());
}

const suscribir = (fn) => {
  oyentes.add(fn);
  return () => oyentes.delete(fn);
};

export const useSinConexion = () => useSyncExternalStore(suscribir, () => sinConexion);
