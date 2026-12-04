// Tabla del Informe de ventas de Oliv en el Resumen (rediseño 2026-12-03, mockup CarteraMoraOliv): los 20 datos del informe
// en 13 columnas, juntando en dos líneas los que van de la mano (unidad y torre, comprador e identificación, país y
// departamento, teléfono y correo, abonado y % recibido). Cifras a la derecha. Cartera en Gestión usa TablaCarteraOliv, sin cambios.
import { SortHeader } from '../../components/ui/SortHeader.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { ariaSort } from '../../hooks/useSortableTable.js';
import { formatCOP, formatDate } from '../../utils/format.js';
import { CeldaComprador } from '../cartera-mora/CarteraCeldas.jsx';
import { INFO_COLUMNAS_CARTERA_OLIV as INFO } from './infoColumnasCarteraOliv.js';
import styles from '../cartera-mora/CarteraMoraPage.module.css';

export const COLUMNAS_INFORME_VENTAS_OLIV = 13;

const fmtPct = (v) => (v == null ? null : `${v.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`);
const cop = (v) => (v != null ? formatCOP(v) : '—');
const unir = (...partes) => partes.filter(Boolean).join(' · ');

// [etiqueta, llave de orden, alineación, tooltip]
const COLUMNAS = [
  ['Fecha de venta', 'fechaContrato', 'left', INFO.fechaContrato],
  ['Etapa', 'estado', 'left', INFO.estado],
  ['Unidad', 'unidad', 'left', `${INFO.unidad} ${INFO.area}`],
  ['Comprador', 'comprador', 'left', `${INFO.comprador} ${INFO.tipoIdentificacion} ${INFO.identificacion}`],
  ['Residencia', 'paisResidencia', 'left', `${INFO.paisResidencia} ${INFO.departamentoResidencia}`],
  ['Contacto', 'telefono', 'left', `${INFO.telefono} ${INFO.email}`],
  ['Valor total del negocio', 'valorInmueble', 'right', INFO.valorInmueble],
  ['Valor del inmueble', 'valorApartamento', 'right', INFO.valorApartamento],
  ['Parqueadero', 'valorParqueadero', 'right', INFO.valorParqueadero],
  ['Abonado total', 'totalAbonado', 'right', `${INFO.totalAbonado} ${INFO.pctRecaudo}`],
  ['Por recibir', 'porRecibir', 'right', INFO.porRecibir],
  ['Valor de contado', 'valorCuotaInicial', 'right', INFO.valorCuotaInicial],
  ['Valor crédito', 'credito', 'right', INFO.credito],
];

export function EncabezadoInformeVentasOliv({ sort, onSort }) {
  return (
    <tr>
      {COLUMNAS.map(([label, key, align, info]) => (
        <th key={key} aria-sort={ariaSort(sort, key)} className={align === 'right' ? styles.der : undefined}>
          <SortHeader label={label} sortKey={key} info={info} sort={sort} onSort={onSort} align={align} />
        </th>
      ))}
    </tr>
  );
}

function DosLineas({ arriba, abajo, claseArriba = '' }) {
  return (
    <div className={styles.inmueble}>
      <span className={`${styles.inmueblePrincipal} ${claseArriba}`}>{arriba || '—'}</span>
      {abajo && <span className={styles.personaSub}>{abajo}</span>}
    </div>
  );
}

const TONO_ETAPA = { Escriturado: 'success', Separado: 'warning' };

export function FilaInformeVentasOliv({ f, onClick }) {
  return (
    <tr className={styles.fila} onClick={onClick}>
      <td className={styles.muted} style={{ whiteSpace: 'nowrap' }}>{f.fechaContrato ? formatDate(f.fechaContrato) : '—'}</td>
      <td>{f.estado ? <Badge variant={TONO_ETAPA[f.estado] ?? 'info'}>{f.estado}</Badge> : '—'}</td>
      <td><DosLineas arriba={<strong>{f.unidad ?? f.id}</strong>} abajo={unir(f.torre, f.area != null ? `${f.area.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²` : null)} /></td>
      <td><CeldaComprador nombre={f.comprador} sub={unir(f.tipoIdentificacion, f.identificacion)} /></td>
      <td className={styles.muted} style={{ whiteSpace: 'nowrap' }}>{unir(f.paisResidencia, f.departamentoResidencia) || '—'}</td>
      <td><DosLineas arriba={f.telefono} abajo={f.email} /></td>
      <td className={styles.der}><strong>{cop(f.valorInmueble)}</strong></td>
      <td className={styles.der}>{cop(f.valorApartamento)}</td>
      <td className={styles.der}>{f.valorParqueadero ? cop(f.valorParqueadero) : <span className={styles.muted}>—</span>}</td>
      <td className={styles.der}>
        <DosLineas arriba={<span className={styles.tonoExito}>{formatCOP(f.totalAbonado ?? 0)}</span>} abajo={fmtPct(f.pctRecaudo) ? `${fmtPct(f.pctRecaudo)} recibido` : null} />
      </td>
      <td className={`${styles.der} ${f.porRecibir ? styles.tonoWarning : styles.muted}`}>{f.porRecibir ? cop(f.porRecibir) : '—'}</td>
      <td className={styles.der}>{cop(f.valorCuotaInicial)}</td>
      <td className={styles.der}>{cop(f.credito)}</td>
    </tr>
  );
}
