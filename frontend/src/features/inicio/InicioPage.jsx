// Inicio: pantalla de arranque con que mirar primero. Por proyecto (el que esté elegido en el menú, `useOutletContext().proyecto`):
// la franja de 4 cifras, el panel "Requiere atención" con las alertas accionables (ordenadas por gravedad) y los accesos
// rápidos a los módulos que el usuario tiene permitidos. Todo lo calcula GET /inicio (modules/inicio) sobre los mismos caches
// que Dashboard/Cartera/Otrosíes; el backend ya omite lo que el usuario no puede abrir. Rediseño 2026-12-03 (mockups Main y
// MovilInicio).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  Wallet, AlertOctagon, AlertTriangle, Info, CheckCircle2,
  ChevronRight, RefreshCw, FileText, Building2, Briefcase, Warehouse, Landmark, ArrowLeftRight,
  BarChart3, LayoutDashboard, Target,
} from 'lucide-react';
import { useAuth } from '../../auth/AuthContext.jsx';
import { tienePermiso } from '../../utils/permisos.js';
import { formatCOP } from '../../utils/format.js';
import { getInicio } from '../../api/inicio.js';
import { ErrorCarga } from '../../components/estados/index.js';
import { ACCESOS_RAPIDOS } from './accesosRapidos.js';
import { FranjaCifras } from '../dashboard/Tablero.jsx';
import dashStyles from '../dashboard/Dashboard.module.css';
import styles from './Inicio.module.css';

const ICONOS_ALERTA = { danger: AlertOctagon, warning: AlertTriangle, info: Info };

const ICONOS_ACCESO = {
  Oportunidades: Target,
  Negocios: Briefcase,
  Inmuebles: Warehouse,
  Encargos: Landmark,
  Movimientos: ArrowLeftRight,
  Resumen: BarChart3,
  Dashboard: LayoutDashboard,
  Cartera: Wallet,
  'Otrosíes': FileText,
};

// Qué hay en cada módulo, debajo de su nombre en los accesos rápidos.
const DESCRIPCION_ACCESO = {
  Dashboard: 'Plan vs. recaudo',
  Resumen: 'Consolidado gerencial',
  Cartera: 'Negocios en mora',
  Oportunidades: 'Planes de pago',
  Negocios: 'Estado de cuenta',
  Inmuebles: 'Inventario',
  Encargos: 'Fiduciaria',
  Movimientos: 'Pagos recibidos',
  'Otrosíes': 'Contrato de fiducia',
};

// Mismo orden que los bloques del menú.
const ORDEN_ACCESOS = ['Dashboard', 'Resumen', 'Cartera', 'Oportunidades', 'Negocios', 'Inmuebles', 'Encargos', 'Movimientos', 'Otrosíes'];

const TZ = 'America/Bogota';
const numero = (v) => new Intl.NumberFormat('es-CO').format(v);

function saludo() {
  const hora = Number(new Intl.DateTimeFormat('es-CO', { hour: 'numeric', hour12: false, timeZone: TZ }).format(new Date()));
  if (hora < 12) return 'Buenos días';
  if (hora < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

// "hoy, 7:42 a. m." / "ayer, 4:00 p. m." / "28 nov, 4:00 p. m."
function cuandoSync(iso) {
  const fecha = new Date(iso);
  const dia = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
  const hora = new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit', timeZone: TZ }).format(fecha);
  const hoy = new Date();
  if (dia(fecha) === dia(hoy)) return `hoy, ${hora}`;
  if (dia(fecha) === dia(new Date(hoy.getTime() - 86400000))) return `ayer, ${hora}`;
  return `${new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', timeZone: TZ }).format(fecha)}, ${hora}`;
}

// Estado de la última sincronización del CRM del proyecto, en el encabezado.
function ChipSync({ sync, crm }) {
  if (!sync || sync.status === 'never') return <span className={`${styles.chipSync} ${styles.sinSync}`}><RefreshCw size={14} /> {crm} sin sincronizaciones</span>;
  if (sync.status === 'error') return <span className={`${styles.chipSync} ${styles.errorSync}`}><RefreshCw size={14} /> La última sincronización con {crm} falló</span>;
  return (
    <span className={styles.chipSync}>
      <RefreshCw size={14} /> {crm} sincronizado {cuandoSync(sync.finalizadoEn ?? sync.iniciadoEn)}
    </span>
  );
}

function ContenidoAlerta({ a }) {
  const Icono = ICONOS_ALERTA[a.tipo] ?? Info;
  return (
    <>
      <span className={`${styles.alertaIcono} ${styles[`sev_${a.tipo}`]}`}><Icono size={18} strokeWidth={1.9} /></span>
      <span className={styles.alertaTexto}>
        <span className={styles.alertaTitulo}>{a.titulo}</span>
        <span className={styles.alertaDetalle}>{a.detalle}</span>
      </span>
      <span className={styles.alertaCifras}>
        {a.cuenta != null && <span className={`${styles.alertaCuenta} ${styles[`sev_${a.tipo}`]}`}>{numero(a.cuenta)}</span>}
        {a.monto != null && <span className={styles.alertaMonto}>{formatCOP(a.monto)}</span>}
      </span>
    </>
  );
}

function Alertas({ alertas }) {
  const criticas = alertas.filter((a) => a.tipo === 'danger').length;
  return (
    <section className={styles.panel} aria-label="Requiere atención">
      <header className={styles.panelCabeza}>
        <h2 className={styles.panelTitulo}>Requiere atención</h2>
        {alertas.length > 0 && <span className={`${styles.contador} ${criticas > 0 ? styles.contadorCritico : ''}`}>{alertas.length}</span>}
        {alertas.length > 1 && <span className={styles.panelNota}>Ordenado por gravedad</span>}
      </header>
      {alertas.length === 0 ? (
        <div className={styles.alDia}>
          <span className={styles.alDiaIcono}><CheckCircle2 size={20} /></span>
          <div>
            <p className={styles.alDiaTitulo}>Estás al día</p>
            <p className={styles.alDiaTexto}>No hay alertas pendientes para este proyecto.</p>
          </div>
        </div>
      ) : (
        <ul className={styles.listaAlertas}>
          {alertas.map((a) => (
            <li key={a.id}>
              {a.to ? (
                <Link to={a.to} className={styles.alerta}>
                  <ContenidoAlerta a={a} />
                  <ChevronRight size={16} className={styles.alertaChevron} aria-hidden="true" />
                </Link>
              ) : (
                <div className={styles.alerta}>
                  <ContenidoAlerta a={a} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AccesosRapidos({ grupo, usuario }) {
  const items = useMemo(
    () => grupo.items
      .filter((i) => tienePermiso(usuario?.roles, i.permiso, usuario?.permisosPorRol, usuario?.esAdmin))
      .sort((a, b) => ORDEN_ACCESOS.indexOf(a.label) - ORDEN_ACCESOS.indexOf(b.label)),
    [grupo, usuario]
  );
  if (items.length === 0) return null;
  return (
    <section className={styles.accesos} aria-label="Accesos rápidos">
      <div>
        <h2 className={styles.panelTitulo}>Accesos rápidos</h2>
        <p className={styles.accesosAyuda}>Solo ves los módulos que tu rol puede abrir.</p>
      </div>
      <div className={styles.accesosGrid}>
        {items.map((item) => {
          const Icono = ICONOS_ACCESO[item.label] ?? Building2;
          return (
            <Link key={item.to} to={item.to} className={styles.acceso}>
              <span className={styles.accesoIcono}><Icono size={20} strokeWidth={1.75} /></span>
              <span className={styles.accesoTexto}>
                <span className={styles.accesoLabel}>{item.label}</span>
                {DESCRIPCION_ACCESO[item.label] && <span className={styles.accesoSub}>{DESCRIPCION_ACCESO[item.label]}</span>}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

// "Hay 5 alertas en la cartera de Baía Kristal, 1 crítica. Empieza por …" (la primera alerta, que es la más grave).
function frase(actual) {
  const n = actual.alertas.length;
  if (n === 0) return `Estás al día: no hay alertas pendientes en la cartera de ${actual.nombre}.`;
  const criticas = actual.alertas.filter((a) => a.tipo === 'danger').length;
  const base = `Hay ${n} ${n === 1 ? 'alerta' : 'alertas'} en la cartera de ${actual.nombre}${criticas > 0 ? `, ${criticas} ${criticas === 1 ? 'crítica' : 'críticas'}` : ''}.`;
  const primera = actual.alertas[0];
  if (primera.id === 'mora90') return `${base} Empieza por la mora de más de 90 días.`;
  return base;
}

function formatearValor(kpi) {
  return kpi.tipo === 'moneda' ? formatCOP(kpi.valor) : numero(kpi.valor);
}

export function InicioPage() {
  const { usuario } = useAuth();
  const { proyecto } = useOutletContext();
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);

  const cargar = useCallback(() => {
    let vigente = true;
    setError(null);
    getInicio()
      .then((res) => { if (vigente) setDatos(res.data); })
      .catch((err) => { if (vigente) setError(err.message); });
    return () => { vigente = false; };
  }, []);

  useEffect(() => cargar(), [cargar]);

  const actual = datos?.[proyecto] ?? null;
  const grupo = ACCESOS_RAPIDOS[proyecto] ?? null;
  const crm = proyecto === 'oliv' ? 'HubSpot' : 'Zoho';

  const primerNombre = (usuario?.nombre ?? '').split(' ')[0];
  const hoy = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ }).format(new Date());

  let subtitulo = 'Cargando tu resumen…';
  if (error) subtitulo = 'No se pudo cargar el resumen de la cartera.';
  else if (datos && !actual) subtitulo = 'Tu rol no tiene módulos de cartera en este proyecto.';
  else if (actual) subtitulo = frase(actual);

  return (
    <div className={dashStyles.page}>
      <header className={dashStyles.header}>
        <div className={dashStyles.headerText}>
          <h1 className={dashStyles.title}>{saludo()}{primerNombre ? `, ${primerNombre}` : ''}</h1>
          <p className={dashStyles.subtitle}>{subtitulo}</p>
        </div>
        <div className={styles.headerLado}>
          {actual && <ChipSync sync={actual.sync} crm={crm} />}
          <span className={styles.fecha}>{hoy}</span>
        </div>
      </header>

      {error && <section className={styles.panel}><ErrorCarga titulo="No se pudo cargar el inicio." mensaje={error} onReintentar={cargar} /></section>}

      {!datos && !error && (
        <div className={styles.esqueleto} aria-busy="true" aria-label="Cargando inicio">
          <span className={styles.esqueletoFranja} />
          <div className={styles.cuerpo}>
            <span className={styles.esqueletoPanel} />
            <span className={styles.esqueletoPanel} />
          </div>
        </div>
      )}

      {datos && !actual && (
        <section className={styles.panel}>
          <div className={styles.alDia}>
            <span className={styles.alDiaIcono}><Info size={20} /></span>
            <div>
              <p className={styles.alDiaTitulo}>Sin módulos de cartera</p>
              <p className={styles.alDiaTexto}>Tu rol todavía no tiene acceso a la cartera de este proyecto. Pide a un administrador que te asigne los permisos.</p>
            </div>
          </div>
        </section>
      )}

      {actual && (
        <>
          {actual.kpis.length > 0 && (
            <FranjaCifras
              etiqueta="Cifras del proyecto"
              cifras={actual.kpis.map((k) => ({ label: k.label, valor: formatearValor(k), nota: k.sub, tono: k.tono, to: k.to }))}
            />
          )}
          <div className={styles.cuerpo}>
            <Alertas alertas={actual.alertas} />
            {grupo && <AccesosRapidos grupo={grupo} usuario={usuario} />}
          </div>
        </>
      )}
    </div>
  );
}
