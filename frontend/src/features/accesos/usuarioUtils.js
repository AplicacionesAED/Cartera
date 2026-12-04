// Iniciales para el avatar (primer nombre + ultimo apellido).
export function iniciales(nombre = '') {
  const [primero, ...resto] = nombre.trim().split(/\s+/);
  return `${primero?.[0] ?? ''}${resto.length ? resto[resto.length - 1][0] : ''}`.toUpperCase() || '?';
}

// "14 mar 2026" (fecha corta en la zona del navegador, sin punto en el mes).
export function fmtFechaCorta(valor) {
  if (!valor) return null;
  const d = new Date(valor);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }).replace(/\./g, '').replace(/ de /g, ' ');
}

// "08:41" (hora local de 24 h).
export function fmtHora(valor) {
  if (!valor) return null;
  return new Date(valor).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false });
}

// Momento relativo como los mockups: "Hoy 08:12", "Ayer 18:40" o "2 dic 2026"; null si no hay valor.
export function fmtMomento(valor) {
  if (!valor) return null;
  const d = new Date(valor);
  if (isNaN(d.getTime())) return null;
  const hoy = new Date();
  const ayer = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 1);
  const mismoDia = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (mismoDia(d, hoy)) return `Hoy ${fmtHora(d)}`;
  if (mismoDia(d, ayer)) return `Ayer ${fmtHora(d)}`;
  return fmtFechaCorta(d);
}

// "Nunca" si la cuenta no ha iniciado sesion (null); si no, "Hoy 08:12" / "Ayer 18:40" / "2 dic 2026".
export function fmtAcceso(valor) {
  return fmtMomento(valor);
}

// Descarga un CSV (con BOM para que Excel respete las tildes).
export function descargarCsv(nombre, filas) {
  const celda = (valor) => `"${String(valor ?? '').replace(/"/g, '""')}"`;
  const contenido = '\uFEFF' + filas.map((fila) => fila.map(celda).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([contenido], { type: 'text/csv;charset=utf-8' }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  URL.revokeObjectURL(url);
}
