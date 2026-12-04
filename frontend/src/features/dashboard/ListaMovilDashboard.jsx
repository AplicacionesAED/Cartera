// Dashboard en el celular (mockup MovilDashboard): en vez de la tabla de meses, una tarjeta por inmueble con lo proyectado y
// lo recaudado del mes en curso (o el último del periodo) y su estado. Baía Kristal y Oliv; cada pantalla dice a dónde
// enlaza la tarjeta y qué texto lleva.
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge.jsx';
import { formatCOP } from '../../utils/format.js';
import styles from './DashboardPage.module.css';

const MESES_ABREV = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function fuente(fila, alcancePlan) {
  if (alcancePlan === 'inicial') return fila.porMesInicial;
  if (alcancePlan === 'contraentrega') return fila.porMesContraentrega;
  return fila.porMes;
}

function estado(fila, valores) {
  if ((fila.montoEnMora ?? 0) > 0) return <Badge variant="danger">En mora</Badge>;
  const esperado = valores?.esperado ?? 0;
  const recaudado = valores?.recaudado ?? 0;
  if (esperado === 0 && recaudado === 0) return null;
  if (recaudado >= esperado) return <Badge variant="success">Al día</Badge>;
  if (recaudado > 0) return <Badge variant="warning">Parcial</Badge>;
  return <Badge variant="neutral">Pendiente</Badge>;
}

export function ListaMovilDashboard({ filas, mes, alcancePlan, enlace, titulo, sub }) {
  if (!mes || filas.length === 0) return null;
  const corto = MESES_ABREV[Number(mes.slice(5, 7)) - 1];
  return (
    <div className={styles.listaMovil}>
      {filas.map((f) => {
        const valores = fuente(f, alcancePlan)?.[mes];
        const destino = enlace(f);
        const contenido = (
          <>
            <div className={styles.tarjetaMovilCabeza}>
              <div>
                <strong>{titulo(f)}</strong>
                {sub(f) && <span className={styles.sub}>{sub(f)}</span>}
              </div>
              {estado(f, valores)}
            </div>
            <dl className={styles.tarjetaMovilCifras}>
              <div><dt>Proyectado {corto}</dt><dd>{formatCOP(valores?.esperado ?? 0)}</dd></div>
              <div><dt>Recaudado {corto}</dt><dd>{formatCOP(valores?.recaudado ?? 0)}</dd></div>
            </dl>
          </>
        );
        return destino ? (
          <Link key={f.id} to={destino} className={styles.tarjetaMovil}>{contenido}</Link>
        ) : (
          <div key={f.id} className={styles.tarjetaMovil}>{contenido}</div>
        );
      })}
    </div>
  );
}

// 'YYYY-MM' del mes en curso (hora local).
export function mesActual() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const MESES_LARGOS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
export function etiquetaMesLarga(mes) {
  return MESES_LARGOS[Number(mes.slice(5, 7)) - 1];
}
export function etiquetaMesConAnio(mes) {
  return `${etiquetaMesLarga(mes)} ${mes.slice(0, 4)}`;
}
