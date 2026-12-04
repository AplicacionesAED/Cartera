// Copiado de plantilla-arquitectura/componentes/auth/frontend/ProtectedRoute.jsx.
// Adaptado: `soloAdmin` compara contra `usuario.esAdmin` -- Cartera AED usa
// el patron de roles dinamicos (ver ARQUITECTURA-BACKEND.md, "Roles y
// permisos dinámicos"), no un enum de rol simple. `usuario.esAdmin` (viene
// de GET /usuarios/me) es distinto del booleano `esAdmin` que tenia la
// columna `usuarios` antes de ese refactor: ahora es un valor RESUELTO en
// cada login/request contra `roles.es_admin` (flag ligado a la fila/id del
// rol, ver rol.model.js/middlewares/auth.js del backend), no una columna
// propia de `usuarios` -- los roles siguen siendo 100% dinamicos/
// renombrables, solo se corrigio que renombrar el rol ADMIN no rompa este
// chequeo (pedido explicito del usuario, 2026-09-18).
import { Navigate, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import { tienePermiso } from '../utils/permisos.js';
import { ArranqueCarga, ContrasenaPendiente, CuentaDesactivada, SesionTerminada, SinAccesoApp, SinConexionArranque, SinPermiso, SinUsuarioApp } from '../components/estados/index.js';
import { detrasDelPortal, tipoBloqueo, urlLoginPortal, urlPortal } from '../components/estados/index.js';

// permiso (string o array, semantica OR para el array): gatea una ruta
// puntual de Accesos (ej. /accesos/usuarios, /accesos/roles) por un modulo
// granular en vez de todo-o-nada por ADMIN -- puerto de HRMS/Contratacion,
// 2026-09-18, pedido explicito del usuario aplicado a los 3 proyectos. El
// backend (requireModulo) es el limite real, esto es solo UX.
export function ProtectedRoute({ soloAdmin = false, permiso = null }) {
  const { usuario, cargando, errorConexion, bloqueo, modo, sesionTerminada, setSesionTerminada, logout, reintentar } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  // Contexto del marco (AppShell: proyecto activo): se reenvía a las pantallas anidadas bajo este guard, si no
  // `useOutletContext()` les llega vacío. Es un hook: va antes de cualquier return.
  const contextoMarco = useOutletContext();
  const conPortal = modo !== 'off' && detrasDelPortal;

  if (cargando) return <ArranqueCarga />;
  // No se pudo leer la sesión por un fallo de conexión (no por falta de sesión):
  // se queda aquí y reintenta solo, en vez de mandar al login.
  if (!usuario && errorConexion) return <SinConexionArranque onReintentar={reintentar} />;

  // La sesión terminó mientras se usaba la app: se avisa y "Entrar de nuevo" vuelve a esta misma página después del login.
  if (!usuario && sesionTerminada) {
    return (
      <SesionTerminada
        onEntrar={() => {
          if (conPortal) {
            window.location.assign(urlLoginPortal());
            return;
          }
          setSesionTerminada(false);
          navigate('/login', { replace: true, state: { from: location } });
        }}
      />
    );
  }

  // Entro por el portal, pero Cartera no lo deja pasar (cambio de contraseña pendiente en el portal, sin acceso en el portal, sin
  // usuario aqui o cuenta desactivada): se explica y se ofrece salir.
  if (!usuario && bloqueo) {
    const tipo = tipoBloqueo(bloqueo);
    if (tipo === 'contrasena') return <ContrasenaPendiente />;
    const cerrarSesion = async () => {
      await logout();
      if (detrasDelPortal) window.location.assign(urlPortal('/login'));
    };
    if (tipo === 'desactivada') return <CuentaDesactivada onCerrarSesion={cerrarSesion} />;
    return tipo === 'sin-usuario' ? <SinUsuarioApp onCerrarSesion={cerrarSesion} /> : <SinAccesoApp onCerrarSesion={cerrarSesion} />;
  }
  if (!usuario) return <Navigate to="/login" state={{ from: location }} replace />;
  // Cambio de contraseña pendiente: no se puede usar ninguna otra pantalla hasta hacerlo.
  if (usuario.debe_cambiar_password && location.pathname !== '/cambiar-password') {
    return <Navigate to="/cambiar-password" replace />;
  }
  // Sin permiso: "No tienes permiso" dentro del marco (antes rebotaba en silencio al inicio).
  if (soloAdmin && !usuario.esAdmin) return <SinPermiso />;
  if (permiso) {
    const permisos = Array.isArray(permiso) ? permiso : [permiso];
    const tieneAlguno = permisos.some((p) => tienePermiso(usuario.roles, p, usuario.permisosPorRol, usuario.esAdmin));
    if (!tieneAlguno) return <SinPermiso />;
  }

  return <Outlet context={contextoMarco} />;
}
