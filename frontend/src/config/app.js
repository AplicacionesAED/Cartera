// Datos de esta app que usan las pantallas de estado (components/estados). Al copiar el kit a otra app del portal, se
// cambia solo este archivo.

// Nombre completo de la app, tal como lo ve la persona ("No puedes entrar a Bases Presupuestales").
export const NOMBRE_APP = 'Cartera';

// Logo de aed que muestran las tarjetas de estado (public/aed-logo.png, con el prefijo del gateway si lo hay).
export const LOGO_APP = `${import.meta.env.BASE_URL}aed-logo.png`;

// Portal AED. Detras del gateway (BASE_URL distinto de "/") el portal vive en el mismo dominio y se usan rutas absolutas
// ("/login", "/cambiar-password"); abierta por su propio dominio se usa esta direccion.
export const URL_PORTAL = 'https://portal.aed-it.com';
