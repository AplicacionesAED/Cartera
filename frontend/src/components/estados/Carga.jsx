// Esqueletos de carga dentro del marco: CargaPantalla (fallback de Suspense de cada ruta y primera carga de una lista) y
// CargaDetalle (paginas de detalle). Solo bloques grises; el lector de pantalla oye "Cargando…".
import s from './estados.module.css';

const Sk = ({ ancho, alto = 12, redondo }) => <span className={s.sk} style={{ width: ancho, height: alto, borderRadius: redondo }} />;

const ANCHOS_FILA = [
  ['88%', '64%'],
  ['72%', '80%'],
];

export function CargaPantalla({ filas = 8 }) {
  return (
    <div className={s.carga} aria-busy="true">
      <span role="status" className={s.srOnly}>
        Cargando…
      </span>
      <div className={s.cargaEncabezado} aria-hidden="true">
        <Sk ancho={220} alto={26} />
        <Sk ancho="min(380px, 80%)" alto={14} />
      </div>
      <section className={s.cargaTarjeta} aria-hidden="true">
        <div className={s.cargaFiltros}>
          <Sk ancho="min(320px, 100%)" alto={40} redondo={8} />
          <Sk ancho={140} alto={40} redondo={8} />
          <Sk ancho={150} alto={40} redondo={8} />
        </div>
        <div className={`${s.cargaFila} ${s.cargaCabecera}`}>
          {[56, 60, 60, 60, 50, 46].map((w, i) => (
            <span key={i}>
              <Sk ancho={w} alto={10} />
            </span>
          ))}
        </div>
        {Array.from({ length: filas }, (_, i) => {
          const [a, b] = ANCHOS_FILA[i % 2];
          return (
            <div key={i} className={s.cargaFila}>
              <span>
                <Sk ancho={70} />
              </span>
              <span>
                <Sk ancho={a} />
              </span>
              <span>
                <Sk ancho={b} />
              </span>
              <span>
                <Sk ancho="70%" />
              </span>
              <span>
                <Sk ancho={84} alto={22} redondo={999} />
              </span>
              <span>
                <Sk ancho="80%" />
              </span>
            </div>
          );
        })}
      </section>
    </div>
  );
}

const SECCIONES = [6, 4, 4, 2];
const ANCHOS_CAMPO = ['80%', '60%', '72%', '50%'];

export function CargaDetalle() {
  return (
    <div className={s.carga} aria-busy="true">
      <span role="status" className={s.srOnly}>
        Cargando…
      </span>
      <div className={s.cargaDetalleCabecera} aria-hidden="true">
        <Sk ancho={96} />
        <div className={s.cargaFilaTitulo}>
          <Sk ancho="min(420px, 70%)" alto={26} />
          <Sk ancho={92} alto={22} redondo={999} />
        </div>
        <Sk ancho="min(300px, 60%)" alto={14} />
      </div>
      <div className={s.cargaTarjetas} aria-hidden="true">
        {SECCIONES.map((campos, i) => (
          <section key={i} className={s.cargaSeccion}>
            <Sk ancho={160} alto={16} />
            <div className={s.cargaCampos}>
              {Array.from({ length: campos }, (_, c) => (
                <div key={c} className={s.cargaCampo}>
                  <Sk ancho={90} alto={10} />
                  <Sk ancho={ANCHOS_CAMPO[c % 4]} alto={14} />
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
