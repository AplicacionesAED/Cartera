// Textos del estándar "Estados del sistema" que no dependen de una pantalla: los mensajes amables de las peticiones fallidas y
// la lectura de los 403 del portal. Iguales en todas las apps del portal.

export const MENSAJES = {
  sinConexion: 'No se pudo conectar con el servidor. Revisa tu conexión e intenta de nuevo.',
  tiempoAgotado: 'El servidor tardó demasiado en responder. Intenta de nuevo.',
  noDisponible: 'El servidor no está disponible en este momento. Intenta de nuevo en unos segundos.',
  problemaServidor: 'El servidor tuvo un problema. Intenta de nuevo.',
  generico: 'No se pudo completar la acción. Intenta de nuevo.',
};

// Mensaje para una respuesta HTTP sin un mensaje propio de la API (o un 5xx, cuyo detalle no le sirve a la persona).
export function mensajeDeEstadoHttp(status) {
  if (status === 502 || status === 503 || status === 504) return MENSAJES.noDisponible;
  if (status >= 500) return MENSAJES.problemaServidor;
  return MENSAJES.generico;
}

// Los backends de la familia responden 403 al leer el perfil cuando la sesion del portal es valida pero la app no deja pasar
// (middlewares/auth.js, mismos textos en todas las apps). Devuelve la variante de pantalla que corresponde:
// 'contrasena' (cambio pendiente en el portal), 'desactivada' (la app tiene a la persona, pero desactivada: "Tu cuenta de {App}
// está desactivada…" o "Tu cuenta está desactivada…"), 'sin-usuario' (acceso en el portal, sin usuario en la app) o 'sin-acceso'.
export function tipoBloqueo(mensaje = '') {
  if (/contraseña en el portal/i.test(mensaje)) return 'contrasena';
  if (/tu cuenta( de .+)? está desactivada/i.test(mensaje)) return 'desactivada';
  if (/tienes acceso en el portal/i.test(mensaje)) return 'sin-usuario';
  return 'sin-acceso';
}
