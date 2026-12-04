// Direcciones del portal AED para las pantallas de sesion y acceso.
import { URL_PORTAL } from '../../config/app.js';

// Detras del gateway la app vive bajo un prefijo (/bases/) y el portal en la raiz del mismo dominio.
export const detrasDelPortal = import.meta.env.BASE_URL !== '/';

export const urlPortal = (ruta = '/') => (detrasDelPortal ? ruta : `${URL_PORTAL}${ruta}`);

// Ruta completa de la pagina actual (con el prefijo del gateway): a donde vuelve el portal despues de entrar.
export const rutaActual = () => `${window.location.pathname}${window.location.search}${window.location.hash}`;

export const urlLoginPortal = (siguiente = rutaActual()) => urlPortal(`/login?next=${encodeURIComponent(siguiente)}`);
export const urlCambiarPasswordPortal = (siguiente = rutaActual()) => urlPortal(`/cambiar-password?next=${encodeURIComponent(siguiente)}`);
