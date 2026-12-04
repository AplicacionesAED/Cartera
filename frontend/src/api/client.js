// Wrapper fetch compartido -- credentials:'include' para que las cookies de
// sesion (cartera_access_token/cartera_refresh_token) viajen en cada
// request, mas el refresh automatico del access_token (ver "Login y
// autenticación" en ARQUITECTURA-FRONTEND.md: sin esto la sesion real dura
// 24h, no los 30 dias que promete el refresh_token).
import { MENSAJES, mensajeDeEstadoHttp } from '../components/estados/mensajes.js';
import { reportarConexion } from '../components/estados/conexion.js';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3011/api';

// Exportado para consumidores que construyen URLs directas (ej. abrir un
// archivo en pestaña nueva con el navegador nativo, sin pasar por fetch).
export { API_BASE_URL };

let sessionExpiredHandler = null;
export function setSessionExpiredHandler(fn) {
  sessionExpiredHandler = fn;
}

// Un solo refresh en vuelo aunque varias requests fallen con 401 al mismo tiempo.
// Devuelve 'ok' (cookie renovada), 'invalid' (el servidor RECHAZÓ el refresh:
// la sesión de verdad terminó) o 'error' (red caída, 502/503, timeout: la
// sesión puede seguir viva, así que NO se debe cerrar).
// 'invalid' = cualquier 4xx salvo 408 y 429 (kit de estados v2): fuera del gateway /portal/api/auth/refresh responde 404 y,
// si contara como 'error', la app se quedaria en "No se pudo conectar" para siempre.
// Modo de acceso (off | optional | required), lo fija AuthProvider al arrancar. Con el portal activo la sesion se renueva en el portal
// (ruta absoluta del gateway, mismo dominio); en `optional` si el portal no la renueva se intenta con el login propio.
let modoPortal = 'off';
export function setModoPortal(modo) {
  modoPortal = modo;
}

const renovar = (url) =>
  fetch(url, { method: 'POST', credentials: 'include' })
    .then((res) => {
      if (res.ok) return 'ok';
      return res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429 ? 'invalid' : 'error';
    })
    .catch(() => 'error');

let refreshingPromise = null;
function refreshSession() {
  if (!refreshingPromise) {
    const propia = () => renovar(`${API_BASE_URL}/auth/refresh`);
    refreshingPromise = (
      modoPortal === 'off' ? propia() : renovar('/portal/api/auth/refresh').then((estado) => (estado === 'ok' || modoPortal === 'required' ? estado : propia()))
    ).finally(() => { refreshingPromise = null; });
  }
  return refreshingPromise;
}

// Error de una peticion: mensaje amable (MENSAJES del kit de estados), `status` (0 = sin respuesta) y `details` de la API.
function errorDePeticion(mensaje, status, details) {
  const error = new Error(mensaje);
  error.status = status;
  error.details = details;
  return error;
}

// Sin limite, una peticion atascada deja la pantalla en "cargando" para siempre. Subidas de archivos, exportaciones y
// listados completos (limit=9999, los que arman Cartera y el Dashboard): 2 min; el resto: 30 s.
const TIMEOUT_MS = 30000;
const TIMEOUT_LARGO_MS = 120000;
const esPeticionLarga = (path, isFormData) => isFormData || /\/export\b|[?&]limit=9999\b/.test(path);

async function request(path, options = {}) {
  // FormData (subida de archivos) se manda tal cual -- fetch pone el
  // Content-Type multipart/form-data con boundary solo, nunca a mano.
  const isFormData = options.body instanceof FormData;
  const { _retried, ...fetchOptions } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), esPeticionLarga(path, isFormData) ? TIMEOUT_LARGO_MS : TIMEOUT_MS);
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...fetchOptions,
      signal: controller.signal,
      credentials: 'include',
      headers: isFormData ? { ...(options.headers ?? {}) } : { 'Content-Type': 'application/json', ...(options.headers ?? {}) },
      body: isFormData || options.body === undefined ? options.body : JSON.stringify(options.body),
    });
  } catch (err) {
    // Sin conexión / servidor caído: nunca es motivo para cerrar la sesión.
    // La franja "Sin conexión" (SinConexionUso) se muestra hasta que una petición responda.
    reportarConexion(false);
    throw errorDePeticion(err?.name === 'AbortError' ? MENSAJES.tiempoAgotado : MENSAJES.sinConexion, 0);
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 401 && !_retried && !path.startsWith('/auth/')) {
    const estado = await refreshSession();
    if (estado === 'ok') return request(path, { ...options, _retried: true });
    // Solo si el servidor rechazó el refresh la sesión terminó de verdad.
    if (estado === 'invalid') sessionExpiredHandler?.();
    // No se pudo ni renovar (red/servidor caído): no sabemos si la sesión vive,
    // así que se reporta como fallo de conexión (status 0), nunca como 401.
    if (estado === 'error') throw errorDePeticion(MENSAJES.sinConexion, 0);
  }

  reportarConexion(true);

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    // Un 5xx (o un 502 del gateway, que ni siquiera trae JSON) se muestra con el mensaje amable del estándar; el resto, con el
    // mensaje de la API (en español).
    const mensaje = response.status >= 500 || !payload?.error?.message ? mensajeDeEstadoHttp(response.status) : payload.error.message;
    throw errorDePeticion(mensaje, response.status, payload?.error?.details);
  }

  return payload;
}

const client = {
  get: (path) => request(path, { method: 'GET' }),
  post: (path, body) => request(path, { method: 'POST', body: body ?? {} }),
  put: (path, body) => request(path, { method: 'PUT', body: body ?? {} }),
  patch: (path, body) => request(path, { method: 'PATCH', body: body ?? {} }),
  delete: (path) => request(path, { method: 'DELETE' }),
};

export default client;
