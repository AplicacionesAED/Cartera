// Configuracion (rediseno 2026-12-03, mismo layout que Recursos Humanos, Bases y Contrataciones): titulo "Configuración" fijo de
// 26 px a todo el ancho con una frase debajo; menu lateral plano (sin grupos ni rotulos) en una tarjeta blanca de 258 px, cada
// seccion con nombre y una linea de descripcion y la activa con fondo gris; el contenido a la derecha (arriba en el celular).
// Configuracion es una ruta normal, nunca un drawer/panel flotante: cada pantalla se envuelve en este layout por separado.
// Rutas bajo /configuracion/* (las viejas /accesos/* redirigen, ver App.jsx).
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext.jsx';
import { tienePermiso } from '../../utils/permisos.js';
import p from '../ui/Pagina.module.css';
import styles from './AccesosLayout.module.css';

// Usuarios/Historial/Roles: gateadas por modulo granular ('accesos-usuarios'/'accesos-roles') -- una cuenta a la que se le dio
// solo uno de los dos no debe ver un link al otro que igual la rebotaria via ProtectedRoute. Frentes y Sincronizacion siguen
// 100% esAdmin.
export const ACCESOS_SECTIONS = [
  { key: 'usuarios', label: 'Usuarios', hint: 'Cuentas y su rol', to: '/configuracion/usuarios', permiso: 'accesos-usuarios' },
  { key: 'roles', label: 'Roles y permisos', hint: 'Qué puede hacer cada rol', to: '/configuracion/roles', permiso: 'accesos-roles' },
  { key: 'frentes', label: 'Frentes', hint: 'Frentes de obra por proyecto', to: '/configuracion/frentes', soloAdmin: true },
  { key: 'sincronizacion', label: 'Sincronización', hint: 'Zoho y fiduciaria', to: '/configuracion/sincronizacion', soloAdmin: true },
  { key: 'historial', label: 'Historial', hint: 'Cambios de las cuentas', to: '/configuracion/historial', permiso: 'accesos-usuarios' },
];

// Primera seccion que la cuenta puede abrir (destino de la entrada "Configuración" del menu); null si no puede abrir ninguna.
export function primeraSeccionConfiguracion(usuario) {
  return ACCESOS_SECTIONS.find((section) => seccionVisible(section, usuario)) ?? null;
}

function seccionVisible(section, usuario) {
  if (section.soloAdmin) return Boolean(usuario?.esAdmin);
  if (section.permiso) return tienePermiso(usuario?.roles, section.permiso, usuario?.permisosPorRol, usuario?.esAdmin);
  return true;
}

export function AccesosLayout({ children }) {
  const { usuario } = useAuth();
  const seccionesVisibles = ACCESOS_SECTIONS.filter((section) => seccionVisible(section, usuario));

  return (
    <div className={p.page}>
      <div className={p.header}>
        <div className={p.headerText}>
          <h1 className={p.title}>Configuración</h1>
          <p className={p.subtitle}>Quién entra a Cartera y qué puede ver, las fechas de entrega de cada frente y la conexión con Zoho y la fiduciaria.</p>
        </div>
      </div>
      <div className={styles.body}>
        <nav className={styles.nav} aria-label="Secciones de Configuración">
          {seccionesVisibles.map((section) => (
            <NavLink key={section.key} to={section.to} className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`}>
              <span className={styles.navLabel}>{section.label}</span>
              <span className={styles.navHint}>{section.hint}</span>
            </NavLink>
          ))}
        </nav>

        <div className={styles.content}>{children}</div>
      </div>
    </div>
  );
}
