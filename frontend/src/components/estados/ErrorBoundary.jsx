// Si una pantalla falla al dibujarse, solo esa pantalla muestra el aviso: el menu, la sesion y el resto de la app siguen en pie
// (sin esto React desmonta toda la aplicacion y queda la pantalla en blanco). La ruta actual es la `resetKey`: navegar a otra
// pantalla limpia el error. "Ir al inicio" va al inicio de ESTA app por el router (no a "/" del portal).
import { Component } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { NOMBRE_APP } from '../../config/app.js';
import { Icono } from './iconos.jsx';
import s from './estados.module.css';

class Limite extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null, cuando: null };
  }

  static getDerivedStateFromError(error) {
    return { error, cuando: new Date() };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info?.componentStack); // eslint-disable-line no-console
  }

  componentDidUpdate(prev) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    const { error, cuando } = this.state;
    if (!error) return this.props.children;
    const pila = (error.stack ?? '').split('\n').slice(0, 4).join('\n');
    const fecha = cuando.toLocaleString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
    return (
      <div className={s.centro}>
        <section role="alert" className={`${s.tarjetaMarco} ${s.tarjetaError}`}>
          <span className={`${s.circulo} ${s.aviso}`}>
            <Icono nombre="alerta" />
          </span>
          <div className={s.textosMarco}>
            <h1 className={`${s.tituloMarco} ${s.tituloGrande}`}>Algo salió mal en esta pantalla</h1>
            <p className={s.cuerpo}>Tu sesión sigue abierta. Puedes reintentar o volver al inicio de {NOMBRE_APP}.</p>
          </div>
          <div className={s.acciones}>
            <button type="button" className={`${s.boton} ${s.primario}`} onClick={() => this.setState({ error: null })}>
              <Icono nombre="reintentar" tamano={16} grosor={2} />
              Reintentar
            </button>
            <button
              type="button"
              className={`${s.boton} ${s.secundario}`}
              onClick={() => {
                this.setState({ error: null });
                this.props.irAlInicio();
              }}
            >
              Ir al inicio
            </button>
          </div>
          <details className={s.detalle}>
            <summary>Ver detalle técnico</summary>
            <pre>
              {pila || String(error)}
              {`\nRuta: ${this.props.resetKey} · ${fecha}`}
            </pre>
          </details>
        </section>
      </div>
    );
  }
}

export function ErrorBoundary({ children }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  return (
    <Limite resetKey={pathname} irAlInicio={() => navigate('/')}>
      {children}
    </Limite>
  );
}
