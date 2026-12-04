// Pantallas completas (fuera del marco de la app) del estándar "Estados del sistema": arranque y sesion/acceso. Una sola tarjeta
// para todas: logo + nombre de la app, icono de 48 px con tono, titulo, texto y botones de 44 px. El nombre sale de
// config/app.js; los textos son los de los mockups aprobados.
import { useEffect, useState } from 'react';
import { LOGO_APP, NOMBRE_APP } from '../../config/app.js';
import { Icono } from './iconos.jsx';
import { urlCambiarPasswordPortal, urlPortal } from './portal.js';
import s from './estados.module.css';

// `acciones`: [{ texto, onClick | href, variante: 'primario' | 'secundario' }]. `tono`: info | aviso | error | neutro.
export function PantallaEstado({ icono, tono = 'info', titulo, texto, acciones = [], nota, rol = 'alert' }) {
  return (
    <div className={s.pantalla}>
      <main className={s.tarjetaPantalla} role={rol}>
        <div className={s.marca}>
          <img className={s.marcaLogo} src={LOGO_APP} alt="aed" />
          <span className={s.marcaSeparador} aria-hidden="true" />
          <span className={s.eyebrow}>{NOMBRE_APP}</span>
        </div>
        <span className={`${s.circulo} ${s[tono]}`}>
          <Icono nombre={icono} />
        </span>
        <div className={s.textos}>
          <h1 className={s.tituloPantalla}>{titulo}</h1>
          {texto && <p className={s.cuerpo}>{texto}</p>}
        </div>
        {acciones.length > 0 && (
          <div className={s.accionesPantalla}>
            {acciones.map((a) =>
              a.href ? (
                <a key={a.texto} href={a.href} className={`${s.boton} ${s[a.variante ?? 'primario']}`}>
                  {a.texto}
                </a>
              ) : (
                <button key={a.texto} type="button" className={`${s.boton} ${s[a.variante ?? 'primario']}`} onClick={a.onClick} disabled={a.disabled}>
                  {a.texto}
                </button>
              ),
            )}
          </div>
        )}
        {nota && <p className={s.nota}>{nota}</p>}
      </main>
    </div>
  );
}

// Mientras se revisa la sesion (y fallback de Suspense fuera del marco).
export function ArranqueCarga() {
  return (
    <div className={s.arranque} role="status" aria-live="polite">
      <img className={s.arranqueLogo} src={LOGO_APP} alt="aed" />
      <span className={s.arranqueNombre}>{NOMBRE_APP}</span>
      <span className={s.giro} aria-hidden="true" />
      <span>Cargando {NOMBRE_APP}…</span>
    </div>
  );
}

const ESPERA_S = 5;

// No se pudo leer la sesion por un fallo de conexion (no por falta de sesion): reintenta sola cada 5 s con cuenta regresiva.
export function SinConexionArranque({ onReintentar }) {
  const [segundos, setSegundos] = useState(ESPERA_S);

  useEffect(() => {
    const id = setInterval(() => setSegundos((n) => n - 1), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (segundos > 0) return;
    onReintentar();
    setSegundos(ESPERA_S);
  }, [segundos, onReintentar]);

  return (
    <PantallaEstado
      icono="sinWifi"
      tono="aviso"
      titulo="No se pudo conectar con el servidor"
      texto="Tu sesión sigue abierta. Estamos reintentando automáticamente."
      acciones={[
        {
          texto: 'Reintentar ahora',
          onClick: () => {
            setSegundos(ESPERA_S);
            onReintentar();
          },
        },
      ]}
      nota={<span role="status">Próximo intento en {segundos} s</span>}
    />
  );
}

export function SesionTerminada({ onEntrar }) {
  return <PantallaEstado icono="reloj" titulo="Tu sesión terminó" texto="Vuelve a entrar para seguir donde ibas." acciones={[{ texto: 'Entrar de nuevo', onClick: onEntrar }]} />;
}

export function SinAccesoApp({ onCerrarSesion }) {
  return (
    <PantallaEstado
      icono="candado"
      tono="aviso"
      titulo={`No puedes entrar a ${NOMBRE_APP}`}
      texto="Tu cuenta del portal no tiene esta aplicación asignada."
      acciones={[
        { texto: 'Volver al portal', href: urlPortal('/') },
        { texto: 'Cerrar sesión', onClick: onCerrarSesion, variante: 'secundario' },
      ]}
      nota="Si la necesitas, pide acceso a TI."
    />
  );
}

export function SinUsuarioApp({ onCerrarSesion }) {
  return (
    <PantallaEstado
      icono="sinUsuario"
      tono="aviso"
      titulo={`Aún no tienes usuario en ${NOMBRE_APP}`}
      texto={`Tienes acceso en el portal, pero falta crear tu usuario en ${NOMBRE_APP}. Pide a un administrador de la app que lo cree.`}
      acciones={[
        { texto: 'Volver al portal', href: urlPortal('/') },
        { texto: 'Cerrar sesión', onClick: onCerrarSesion, variante: 'secundario' },
      ]}
    />
  );
}

// La app tiene a la persona, pero un administrador de la app la desactivo (403 de /me con "Tu cuenta … está desactivada").
export function CuentaDesactivada({ onCerrarSesion }) {
  return (
    <PantallaEstado
      icono="sinUsuario"
      tono="aviso"
      titulo={`Tu cuenta de ${NOMBRE_APP} está desactivada`}
      texto={`Un administrador de ${NOMBRE_APP} desactivó tu usuario. Si crees que es un error, pídele que la reactive.`}
      acciones={[
        { texto: 'Volver al portal', href: urlPortal('/') },
        { texto: 'Cerrar sesión', onClick: onCerrarSesion, variante: 'secundario' },
      ]}
    />
  );
}

export function NoPudoValidar({ onReintentar }) {
  return (
    <PantallaEstado
      icono="escudoX"
      tono="error"
      titulo={`${NOMBRE_APP} no pudo validar tu sesión`}
      texto={`Tu sesión del portal es válida, pero ${NOMBRE_APP} no pudo verificarla. Intenta de nuevo en unos minutos; si sigue igual, avisa a TI.`}
      acciones={[
        { texto: 'Reintentar', onClick: onReintentar },
        { texto: 'Volver al portal', href: urlPortal('/'), variante: 'secundario' },
      ]}
    />
  );
}

// Cambio de contrasena pendiente en el portal: el boton lleva a cambiarla alli y vuelve a esta misma pagina.
export function ContrasenaPendiente() {
  return (
    <PantallaEstado
      icono="llave"
      titulo="Cambia tu contraseña para continuar"
      texto={`Por seguridad, crea una contraseña nueva en el portal antes de entrar a ${NOMBRE_APP}.`}
      acciones={[{ texto: 'Ir a cambiar contraseña', href: urlCambiarPasswordPortal() }]}
    />
  );
}

export function AbrirDesdePortal() {
  return (
    <PantallaEstado
      icono="abrirFuera"
      titulo={`${NOMBRE_APP} se abre desde el portal`}
      texto="Entra por portal.aed-it.com para usarla."
      acciones={[{ texto: 'Ir al portal', href: urlPortal('/') }]}
    />
  );
}
