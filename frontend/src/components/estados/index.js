// Kit "Estados del sistema" (estándar del portal). Ver README.md de esta carpeta.
export { PantallaEstado, ArranqueCarga, SinConexionArranque, SesionTerminada, SinAccesoApp, SinUsuarioApp, CuentaDesactivada, NoPudoValidar, ContrasenaPendiente, AbrirDesdePortal } from './PantallaEstado.jsx';
export { SinPermiso, PaginaNoEncontrada, RegistroNoEncontrado, ErrorCarga, VacioSinDatos, VacioSinResultados, FilaEstado } from './EstadosEnMarco.jsx';
export { CargaPantalla, CargaDetalle } from './Carga.jsx';
export { ErrorBoundary } from './ErrorBoundary.jsx';
export { AvisosProvider, useAvisos } from './Avisos.jsx';
export { ConfirmarProvider, useConfirmar } from './Confirmar.jsx';
export { SinConexionUso } from './SinConexionUso.jsx';
export { MENSAJES, mensajeDeEstadoHttp, tipoBloqueo } from './mensajes.js';
export { reportarConexion, useSinConexion } from './conexion.js';
export { detrasDelPortal, urlPortal, urlLoginPortal, urlCambiarPasswordPortal, rutaActual } from './portal.js';
