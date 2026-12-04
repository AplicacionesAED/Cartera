// Marco de la app (rediseno 2026-12-03, mockups aprobados; mismo marco que Recursos Humanos, Bases Presupuestales y Contrataciones):
// menu lateral plano y siempre visible con el logo, el rotulo "CARTERA" y el selector de proyecto (Baía Kristal / Oliv); encabezado
// con buscador (Ctrl K) y la cuenta al pie del menu. Sin migas, sin engranaje (Configuracion es una entrada mas del menu) y sin boton
// principal (Cartera no crea registros). En pantallas angostas el menu se abre encima del contenido con el boton ☰.
//
// Lo propio de Cartera es NAV_GROUPS (modulos de cada proyecto con su permiso): el menu muestra las entradas del proyecto activo, en
// bloques. El proyecto activo sale de la ruta (/oliv/... = Oliv, una pantalla de Baía Kristal = Baía Kristal); en Inicio y en
// Configuracion, que son de los dos, se usa el ultimo elegido. Cambiar de proyecto lleva a la misma seccion del otro (Negocios ->
// Negocios de Oliv) o, si no la tiene o la cuenta no puede abrirla, al inicio.
//
// Sin campana: Cartera no tiene notificaciones en el backend (las alertas por proyecto viven en GET /inicio).
//
// Datos que el marco comparte con las pantallas por el contexto del <Outlet> (`useOutletContext()`):
//   proyecto         -- 'baia' | 'oliv', el proyecto activo del menu
//   cambiarProyecto  -- cambiar de proyecto como el selector del menu
import { Suspense, useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ReactLenis } from 'lenis/react';
import {
  ArrowLeftRight,
  BarChart3,
  Briefcase,
  Building,
  Building2,
  FileText,
  Home,
  Landmark,
  Layers,
  LayoutDashboard,
  Menu,
  SlidersHorizontal,
  Target,
  Wallet,
} from 'lucide-react';
import { UserMenu } from './UserMenu.jsx';
import { Buscador } from './Buscador.jsx';
import { primeraSeccionConfiguracion } from './AccesosLayout.jsx';
import { useAuth } from '../../auth/AuthContext.jsx';
import { tienePermiso } from '../../utils/permisos.js';
import { usePersistentState } from '../../hooks/usePersistentState.js';
import { getModo } from '../../api/auth.js';
import { CargaPantalla, ErrorBoundary, SinConexionUso } from '../estados/index.js';
import styles from './AppShell.module.css';

// Baía Kristal: los 8 módulos que hoy tiene
// zoho-payment-tracker/frontend/src/config/navItems.js (NAV_ITEMS_BAIA_KRISTAL),
// acá agrupados por proyecto (el menu muestra el grupo del proyecto activo), más
// Otrosíes (solo lectura, módulo nuevo sin equivalente en el legado, ver
// features/otrosies/OtrosiesPage.jsx). Cada
// item real lleva su propio `permiso` (misma clave que MODULOS_VALIDOS del
// backend) -- ver "Roles y permisos dinámicos" en ARQUITECTURA-FRONTEND.md:
// un item sin `permiso` nunca se oculta por rol.
//
// Oliv (proyecto nuevo, CRM HubSpot, ver utils/hubspotClient.js del backend)
// reemplaza a Alegra -- que arrancó con los 8 módulos de Baía Kristal
// declarados de una (todos `enDesarrollo`) y nunca llegó a tener ninguno
// real. Con Oliv se agrega un item solo cuando el módulo correspondiente ya
// existe de verdad -- Oportunidades es el primero.
export const NAV_GROUPS = [
  {
    key: 'baia',
    title: 'Baía Kristal',
    icon: Building2,
    items: [
      { label: 'Oportunidades', to: '/oportunidades', permiso: 'oportunidades' },
      { label: 'Negocios', to: '/negocios', permiso: 'negocios' },
      { label: 'Inmuebles', to: '/inventario', permiso: 'inventario' },
      { label: 'Encargos', to: '/fiducia', permiso: 'encargos' },
      { label: 'Movimientos', to: '/fiducia/movimientos', permiso: 'movimientos' },
      { label: 'Resumen', to: '/resumen', permiso: 'resumen' },
      { label: 'Dashboard', to: '/dashboard', permiso: 'dashboard' },
      { label: 'Cartera', to: '/cartera-mora', permiso: 'cartera-mora' },
      { label: 'Otrosíes', to: '/otrosies', permiso: 'otrosies' },
    ],
  },
  {
    key: 'oliv',
    title: 'Oliv',
    icon: Layers,
    items: [
      { label: 'Oportunidades', to: '/oliv/oportunidades', permiso: 'oliv-oportunidades' },
      { label: 'Negocios', to: '/oliv/negocios', permiso: 'oliv-negocios' },
      { label: 'Inmuebles', to: '/oliv/inmuebles', permiso: 'oliv-inmuebles' },
      { label: 'Encargos', to: '/oliv/encargos', permiso: 'oliv-encargos' },
      { label: 'Movimientos', to: '/oliv/encargos/movimientos', permiso: 'oliv-movimientos' },
      { label: 'Resumen', to: '/oliv/resumen', permiso: 'oliv-resumen' },
      { label: 'Dashboard', to: '/oliv/dashboard', permiso: 'oliv-dashboard' },
      { label: 'Cartera', to: '/oliv/cartera-mora', permiso: 'oliv-cartera-mora' },
    ],
  },
];

// Bloques del menu (entre Inicio y Configuracion), por etiqueta del item. Una entrada que el proyecto no tiene (Otrosíes en Oliv) o
// que la cuenta no puede abrir no sale; un bloque sin entradas tampoco.
const BLOQUES = [
  ['Oportunidades', 'Negocios', 'Inmuebles'],
  ['Dashboard', 'Resumen', 'Cartera'],
  ['Encargos', 'Movimientos', 'Otrosíes'],
];

const ICONOS = {
  Dashboard: LayoutDashboard,
  Resumen: BarChart3,
  Cartera: Wallet,
  Oportunidades: Target,
  Negocios: Briefcase,
  Inmuebles: Building,
  Encargos: Landmark,
  Movimientos: ArrowLeftRight,
  Otrosíes: FileText,
};

const calza = (pathname, to) => pathname === to || pathname.startsWith(`${to}/`);

// El item activo es el de `to` más largo que calce con la ruta: con dos items hermanos donde uno es prefijo literal del otro en la
// URL (Encargos "/fiducia" y Movimientos "/fiducia/movimientos", no una relación padre/detalle) solo gana el más específico, así
// que en "/fiducia/movimientos" solo gana Movimientos, y en "/fiducia/abc123" (detalle de un encargo real) solo gana Encargos.
function encontrarItemActivo(pathname) {
  let mejor = null;
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (calza(pathname, item.to) && (!mejor || item.to.length > mejor.item.to.length)) mejor = { item, proyecto: group.key };
    }
  }
  return mejor;
}

const proyectoDeRuta = (pathname) => (calza(pathname, '/oliv') ? 'oliv' : (encontrarItemActivo(pathname)?.proyecto ?? null));

export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const [menuAbierto, setMenuAbierto] = useState(false);
  const puede = (permiso) => !permiso || tienePermiso(usuario?.roles, permiso, usuario?.permisosPorRol, usuario?.esAdmin);

  // Proyecto activo: el de la ruta; en Inicio/Configuracion, el ultimo elegido (misma preferencia que el selector de Inicio).
  const [preferido, setPreferido] = usePersistentState('inicio:proyecto', 'baia');
  const deRuta = proyectoDeRuta(location.pathname);
  useEffect(() => {
    if (deRuta && deRuta !== preferido) setPreferido(deRuta);
  }, [deRuta]); // eslint-disable-line react-hooks/exhaustive-deps
  const disponibles = NAV_GROUPS.filter((g) => g.items.some((item) => puede(item.permiso)));
  const proyecto = disponibles.some((g) => g.key === (deRuta ?? preferido)) ? (deRuta ?? preferido) : (disponibles[0]?.key ?? 'baia');
  const grupo = NAV_GROUPS.find((g) => g.key === proyecto);
  const itemActivo = encontrarItemActivo(location.pathname)?.item ?? null;

  // Otro proyecto: la misma seccion si la tiene y la cuenta puede abrirla; si no, el inicio. En Inicio y Configuracion se queda.
  function cambiarProyecto(destino) {
    if (destino === proyecto) return;
    setPreferido(destino);
    if (!deRuta) return;
    const par = NAV_GROUPS.find((g) => g.key === destino)?.items.find((item) => item.label === itemActivo?.label && puede(item.permiso));
    navigate(par?.to ?? '/');
  }

  const configuracion = primeraSeccionConfiguracion(usuario);
  const bloques = [
    [{ label: 'Inicio', to: '/', icon: Home, activo: location.pathname === '/' }],
    ...BLOQUES.map((etiquetas) =>
      etiquetas
        .map((label) => grupo?.items.find((item) => item.label === label && puede(item.permiso)))
        .filter(Boolean)
        .map((item) => ({ label: item.label, to: item.to, icon: ICONOS[item.label], activo: itemActivo === item })),
    ),
    configuracion
      ? [{ label: 'Configuración', to: configuracion.to, icon: SlidersHorizontal, activo: calza(location.pathname, '/configuracion') }]
      : [],
  ].filter((bloque) => bloque.length > 0);

  // El menu flotante se cierra al cambiar de pantalla y con Escape.
  useEffect(() => setMenuAbierto(false), [location.pathname]);
  useEffect(() => {
    if (!menuAbierto) return undefined;
    const alTeclear = (e) => e.key === 'Escape' && setMenuAbierto(false);
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [menuAbierto]);

  // Defensa (igual que el resto de la familia): esta app nunca debe scrollear la pagina nativa -- el unico scroll real vive en
  // `.scrollArea` (Lenis). Si `window` llega a moverse (p. ej. al devolver el foco a un elemento fuera de la vista), se revierte al
  // toque para no desincronizar el menu y el encabezado.
  useEffect(() => {
    function resetStrayScroll() {
      if (window.scrollY !== 0 || window.scrollX !== 0) window.scrollTo(0, 0);
    }
    window.addEventListener('scroll', resetStrayScroll, { passive: true });
    return () => window.removeEventListener('scroll', resetStrayScroll);
  }, []);

  return (
    <div className={styles.shell}>
      <button
        type="button"
        className={`${styles.backdrop} ${menuAbierto ? styles.backdropAbierto : ''}`}
        aria-label="Cerrar menú"
        tabIndex={menuAbierto ? 0 : -1}
        onClick={() => setMenuAbierto(false)}
      />
      <aside className={`${styles.sidebar} ${menuAbierto ? styles.sidebarAbierto : ''}`}>
        <div className={styles.brand}>
          <img className={styles.brandLogo} src={`${import.meta.env.BASE_URL}aed-logo.png`} alt="aed" />
          <span className={styles.brandName}>Cartera</span>
        </div>
        {/* Solo con acceso a los dos proyectos: con uno, el menu ya es el de ese proyecto. */}
        {disponibles.length > 1 && (
          <div className={styles.proyectos} role="group" aria-label="Proyecto">
            {disponibles.map((g) => (
              <button
                key={g.key}
                type="button"
                className={`${styles.proyecto} ${g.key === proyecto ? styles.proyectoActivo : ''}`}
                aria-pressed={g.key === proyecto}
                onClick={() => cambiarProyecto(g.key)}
              >
                {g.title}
              </button>
            ))}
          </div>
        )}
        <nav className={styles.nav} aria-label="Menú principal">
          {bloques.map((bloque, i) => (
            <div key={bloque[0].label} className={`${styles.bloque} ${i > 0 ? styles.bloqueSeparado : ''}`}>
              {bloque.map((item) => {
                const Icono = item.icon;
                return (
                  // Link (no NavLink): la entrada se enciende por el item activo (el mas especifico), no por la ruta exacta.
                  <Link
                    key={item.label}
                    to={item.to}
                    className={`${styles.item} ${item.activo ? styles.itemActivo : ''}`}
                    aria-current={item.activo ? 'page' : undefined}
                  >
                    <Icono size={18} strokeWidth={1.8} aria-hidden="true" />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <UserMenu />
      </aside>
      <main className={styles.main}>
        <div className={styles.topbar}>
          <button type="button" className={styles.menuToggle} onClick={() => setMenuAbierto((v) => !v)} aria-label="Abrir menú" aria-expanded={menuAbierto}>
            <Menu size={20} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <Buscador proyecto={proyecto} />
          <span className={styles.espacio} />
        </div>
        <ReactLenis root={false} className={styles.scrollArea} options={{ smoothWheel: true }}>
          {/* Franja "Sin conexión" (no bloquea), error de una pantalla sin tumbar el marco y esqueleto mientras baja la ruta. */}
          <SinConexionUso probar={getModo} />
          <ErrorBoundary>
            <Suspense fallback={<CargaPantalla />}>
              <Outlet context={{ proyecto, cambiarProyecto }} />
            </Suspense>
          </ErrorBoundary>
        </ReactLenis>
      </main>
    </div>
  );
}
