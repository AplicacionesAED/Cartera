// Estados que se ven DENTRO del marco de la app (el menu y el encabezado siguen): sin permiso, pagina no encontrada, registro
// no encontrado, error al cargar y vacios. "Ir al inicio" es el inicio de ESTA app (ruta "/" del router), no el portal.
import { Link } from 'react-router-dom';
import { NOMBRE_APP } from '../../config/app.js';
import { Icono } from './iconos.jsx';
import s from './estados.module.css';

function TarjetaCentrada({ icono, tono, titulo, texto, children, registro = false }) {
  return (
    <div className={`${s.centro} ${registro ? s.centroRegistro : ''}`}>
      <section className={s.tarjetaMarco}>
        <span className={`${s.circulo} ${s[tono]}`}>
          <Icono nombre={icono} />
        </span>
        <div className={s.textosMarco}>
          <h1 className={s.tituloMarco}>{titulo}</h1>
          {texto && <p className={s.cuerpo}>{texto}</p>}
        </div>
        <div className={s.acciones}>{children}</div>
      </section>
    </div>
  );
}

// Reemplaza la redireccion silenciosa de las rutas que exigen un permiso.
export function SinPermiso() {
  return (
    <TarjetaCentrada icono="escudoAlerta" tono="aviso" titulo="No tienes permiso para ver esta pantalla" texto={`Si crees que deberías verla, pide a un administrador de ${NOMBRE_APP} que revise tu rol.`}>
      <Link to="/" className={`${s.boton} ${s.primario}`}>
        Ir al inicio
      </Link>
    </TarjetaCentrada>
  );
}

// Ruta `*` dentro del marco.
export function PaginaNoEncontrada() {
  return (
    <div className={s.centro}>
      <section className={s.tarjetaMarco}>
        <span className={s.numero404} aria-hidden="true">
          404
        </span>
        <div className={s.textosMarco}>
          <h1 className={`${s.tituloMarco} ${s.titulo404}`}>No encontramos esta página</h1>
          <p className={s.cuerpo}>Puede que el enlace esté mal o que la página ya no exista.</p>
        </div>
        <Link to="/" className={`${s.boton} ${s.primario}`}>
          Ir al inicio
        </Link>
      </section>
    </div>
  );
}

// Detalle de un registro que no existe (404 de la API). `titulo`: "Este presupuesto no existe o fue eliminado".
export function RegistroNoEncontrado({ titulo, texto = 'Revisa el enlace o búscalo en la lista.', volverA, textoVolver }) {
  return (
    <TarjetaCentrada icono="archivoX" tono="neutro" titulo={titulo} texto={texto} registro>
      <Link to={volverA} className={`${s.boton} ${s.primario}`}>
        {textoVolver}
      </Link>
    </TarjetaCentrada>
  );
}

// Una lista o un detalle no se pudo cargar (red, 5xx, tiempo agotado). `titulo`: "No se pudo cargar la lista de presupuestos."
// `mensaje`: el mensaje amable del error. Dentro de una tabla, envolverlo con <FilaEstado>.
export function ErrorCarga({ titulo, mensaje, onReintentar }) {
  return (
    <div className={s.bloque} role="alert">
      <span className={`${s.circulo} ${s.error}`}>
        <Icono nombre="circuloX" />
      </span>
      <div className={s.textosMarco}>
        <h2 className={s.tituloMarco}>{titulo}</h2>
        {mensaje && <p className={s.cuerpo}>{mensaje}</p>}
      </div>
      {onReintentar && (
        <div className={s.acciones}>
          <button type="button" className={`${s.boton} ${s.secundario} ${s.compacto}`} onClick={onReintentar}>
            <Icono nombre="reintentar" tamano={16} grosor={2} />
            Reintentar
          </button>
        </div>
      )}
    </div>
  );
}

// La lista nunca ha tenido registros: invita a crear el primero. `accion`: { texto, to } (enlace) u { texto, onClick }.
export function VacioSinDatos({ titulo, texto, accion, icono = 'bandeja' }) {
  return (
    <div className={`${s.bloque} ${s.bloqueAlto}`}>
      <span className={`${s.circulo} ${s.info}`}>
        <Icono nombre={icono} />
      </span>
      <div className={s.textosMarco}>
        <h2 className={s.tituloMarco}>{titulo}</h2>
        {texto && <p className={s.cuerpo}>{texto}</p>}
      </div>
      {accion && (
        <div className={s.acciones}>
          {accion.to ? (
            <Link to={accion.to} className={`${s.boton} ${s.primario}`}>
              <Icono nombre="mas" tamano={16} grosor={2.2} />
              {accion.texto}
            </Link>
          ) : (
            <button type="button" className={`${s.boton} ${s.primario}`} onClick={accion.onClick}>
              <Icono nombre="mas" tamano={16} grosor={2.2} />
              {accion.texto}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// Hay datos, pero los filtros no dejan ver ninguno. `titulo`: "Ningún presupuesto coincide con estos filtros".
export function VacioSinResultados({ titulo, texto = 'Prueba con otro término o quita algún filtro.', onLimpiar }) {
  return (
    <div className={s.bloque}>
      <span className={`${s.circulo} ${s.neutro}`}>
        <Icono nombre="lupa" />
      </span>
      <div className={s.textosMarco}>
        <h2 className={s.tituloMarco}>{titulo}</h2>
        {texto && <p className={s.cuerpo}>{texto}</p>}
      </div>
      {onLimpiar && (
        <div className={s.acciones}>
          <button type="button" className={`${s.boton} ${s.secundario} ${s.compacto}`} onClick={onLimpiar}>
            Limpiar filtros
          </button>
        </div>
      )}
    </div>
  );
}

// Fila de tabla que ocupa todas las columnas, para poner un ErrorCarga o un vacio dentro de <tbody>.
export function FilaEstado({ columnas, children }) {
  return (
    <tr>
      <td colSpan={columnas} className={s.celda}>
        {children}
      </td>
    </tr>
  );
}
