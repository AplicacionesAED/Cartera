// Adaptado de zoho-payment-tracker/frontend/src/pages/ApartamentoDetalle.jsx
// -- mismas 4 secciones acordeón que la variante de Negocios (Comprador/
// Info del apartamento/Estructura financiera/Historial de movimientos), sin
// Conciliación ni Plan de pagos (acá no hay una Oportunidad de Zoho
// vinculada, es una unidad vista desde el lado de Fiducia). La fila de
// movimiento acá SÍ trae una columna "Estado" (Aplicado/Pendiente/
// Reversado) que la de Negocios no tiene.
// Rediseño 2026-12-03 (mockup "Detalle de apartamento"): cabecera blanca con el estado y el saldo actual, franja de cifras
// (valor venta, cuota inicial, crédito y cuánto de la cuota inicial ya está pagado) y pestañas con tarjetas.
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Building2 } from 'lucide-react';
import { BackLink } from '../../components/ui/BackLink.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { CabeceraFicha, Tarjeta } from '../../components/ui/Ficha.jsx';
import { EstadoFiduciaBadge } from '../../components/ui/EstadoFiduciaBadge.jsx';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { CargaDetalle, ErrorCarga, RegistroNoEncontrado } from '../../components/estados/index.js';
import { ConceptoHint } from '../../components/ui/ConceptoHint.jsx';
import { ListaInfo, ListaFinanciera } from '../../components/ui/DatosFinancieros.jsx';
import { getApartamentoDetalle } from '../../api/fiducia.js';
import { filtrarDatosResumen, filtrarKeysMovimiento } from '../../utils/columnasExcluidas.js';
import { ordenarFinanciero } from '../../utils/ordenColumnas.js';
import { separarUnidadesAdicionales } from '../../utils/unidadesAdicionales.js';
import { formatExcelDate } from '../../utils/format.js';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import l from '../inventario/Listas.module.css';
import detalle from '../inventario/InventarioDetallePage.module.css';
import styles from './ApartamentoDetallePage.module.css';
import { etiquetaCampoMovimiento, valorCampoMovimiento } from '../../utils/movimientoCampos.js';
import { useVistaEnUrl } from '../../hooks/useVistaEnUrl';

function formatCOP(val) {
  if (val == null || val === '') return null;
  const n = parseFloat(String(val).replace(/[^0-9.-]/g, ''));
  if (isNaN(n)) return null;
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(n);
}

function formatCell(key, value) {
  if (value == null || value === '') return null;
  const k = (key || '').toLowerCase();
  if (k.includes('fecha')) {
    const f = formatExcelDate(value);
    return f !== '—' ? f : String(value);
  }
  if (k.includes('valor') || k.includes('monto') || k.includes('saldo') || k.includes('precio') ||
      k.includes('cuota') || k.includes('capital') || k.includes('deuda') || k.includes('abono') ||
      k.includes('descuento') || k.includes('credito') || k.includes('crédito') || k.includes('subsidio') ||
      k.includes('anticipo') || k.includes('importe') || k.includes('acreditacion') || k.includes('acreditación') ||
      k.includes('escritura') || k.includes('factura') || k.includes('aporte') || k.includes('canje') ||
      k.endsWith(' +') || k.endsWith(' (-)') || k.includes('movimiento posterior')) {
    const cop = formatCOP(value);
    return cop !== null ? cop : String(value);
  }
  if (k.includes('area') || k.includes('área')) {
    const n = parseFloat(String(value));
    if (!isNaN(n)) return `${n} m²`;
  }
  return String(value);
}

const APTO_KEYS = [
  'nomenclatura', 'area', 'área', 'm2', 'm²', 'tipo inmueble', 'categoria', 'categoría',
  'inventario', 'fideicomiso', 'etapa', 'torre', 'bloque', 'edificio',
  'matricula', 'matrícula', 'folio', 'parqueadero', 'garaje', 'parking',
  'deposito', 'depósito', 'bodega', 'notaria', 'notaría', 'escritura',
  'unidad', 'piso', 'interior', 'proyecto', 'fecha contrato', 'número escritura',
  'numero escritura', 'unidades adicionales',
];
const FIN_KEYS = [
  'valor venta', 'cuota inicial', 'credito', 'crédito', 'subsidio', 'descuento',
  'saldo actual', 'saldo inicial', 'valor factura', 'valor escritura', 'aportes',
  'valor acreditacion', 'valor acreditación', 'saldo may', 'saldo jun', 'saldo jul',
  'saldo ago', 'saldo sep', 'saldo oct', 'saldo nov', 'saldo dic', 'saldo ene',
  'saldo feb', 'saldo mar', 'saldo abr', 'saldo ',
  'canje', 'cumple', 'movimiento posterior', 'número factura', 'numero factura',
  ' +', ' (-)', 'fecha autoriz', 'fecha envío', 'fecha factura',
];

function categorizeDatos(datos) {
  const apto = {}, financiero = {}, otros = {};
  for (const [key, value] of Object.entries(datos || {})) {
    if (value == null || String(value).trim() === '') continue;
    const k = key.toLowerCase();
    if (APTO_KEYS.some((ak) => k === ak || k.includes(ak))) apto[key] = value;
    else if (FIN_KEYS.some((fk) => k === fk || k.includes(fk))) financiero[key] = value;
    else otros[key] = value;
  }
  return { apto, financiero, otros };
}

function limpiarNombreComprador(nombre) {
  return String(nombre || '').replace(/^\|+\s*/, '').replace(/^\d+\s+/, '').replace(/\s*\(\d+\.?\d*%\)\s*$/, '');
}

function estadoMovimientoVariant(estado) {
  if (!estado) return null;
  const e = estado.toLowerCase();
  if (e.includes('aplicado')) return 'success';
  if (e.includes('pendiente') || e.includes('reversado')) return 'warning';
  return 'neutral';
}

function MovimientoRow({ mov, fields }) {
  const [expanded, setExpanded] = useState(false);
  const datos = mov.datos || {};
  const fecha = datos['Fecha Contable'] ? formatExcelDate(datos['Fecha Contable']) : null;
  const tipo = datos['Tipo Movimiento'] || datos['Concepto'] || null;
  const valor = datos['Valor'] ? formatCOP(datos['Valor']) : null;
  const estado = datos['Estado'];

  return (
    <>
      <tr className={styles.filaClicable} onClick={() => setExpanded((e) => !e)}>
        <td className={styles.colChevron}>
          <svg className={`${styles.chevronRow} ${expanded ? styles.chevronRowOpen : ''}`} width="12" height="12" viewBox="0 0 24 24" fill="none">
            <path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </td>
        <td className={styles.nowrap}>{fecha ?? <span className={styles.vacio}>—</span>}</td>
        <td className={styles.truncCell}>{tipo ?? <span className={styles.vacio}>—</span>}</td>
        <td className={`${styles.nowrap} ${styles.right} ${styles.strong}`}>{valor ?? <span className={styles.vacio}>—</span>}</td>
        <td className={`${styles.nowrap} ${styles.right}`}>{estado && <Badge variant={estadoMovimientoVariant(estado)}>{estado}</Badge>}</td>
      </tr>
      {expanded && (
        <tr className={styles.filaExpandida}>
          <td colSpan={5}>
            <div className={styles.gridExpandido}>
              {fields.map((col) => {
                const v = valorCampoMovimiento(col, datos[col]);
                const display = v != null && v !== '' ? (formatCell(col, v) ?? String(v)) : null;
                return (
                  <div key={col}>
                    <p className={styles.miniLabel}>
                      {etiquetaCampoMovimiento(col)}
                      <ConceptoHint columna={col} hoja="movimiento" />
                    </p>
                    <p className={styles.miniValor}>{display ?? <span className={styles.vacio}>—</span>}</p>
                  </div>
                );
              })}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

// Número de un campo del Excel de la fiducia ("612400000", "$ 612.400.000").
function numero(val) {
  if (val == null || val === '') return null;
  const n = parseFloat(String(val).replace(/[^0-9.-]/g, ''));
  return Number.isNaN(n) ? null : n;
}

function iniciales(nombre = '') {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  return `${partes[0]?.[0] ?? ''}${partes.length > 1 ? partes[partes.length - 1][0] : ''}`.toUpperCase() || '?';
}

const pct = (parte, total) => (parte != null && total ? `${Math.round((parte / total) * 100)} %` : null);

export function ApartamentoDetallePage() {
  const { id, referencia: rawRef } = useParams();
  const [tab, setTab] = useVistaEnUrl(['resumen', 'financiero', 'movimientos'], 'resumen');
  const referencia = decodeURIComponent(rawRef);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const cargar = useCallback(() => {
    setError(null);
    getApartamentoDetalle(id, referencia)
      .then((res) => setData(res.data))
      .catch((err) => setError(err));
  }, [id, referencia]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  if (error) {
    if (error.status === 404 || error.status === 400) {
      return <RegistroNoEncontrado titulo="Esta unidad no existe o no tiene negocio" texto={error.message} volverA={`/fiducia/${id}`} textoVolver="Volver al encargo" />;
    }
    return <ErrorCarga titulo="No se pudo cargar la unidad." mensaje={error.message} onReintentar={cargar} />;
  }
  if (!data) return <CargaDetalle />;

  const { negocio, movimientos, totalMovimientos, encargo } = data;
  const { apto, financiero } = categorizeDatos(separarUnidadesAdicionales(filtrarDatosResumen(negocio.datos || {})));
  const aptoEntries = Object.entries(apto);
  const finEntries = ordenarFinanciero(Object.entries(financiero));

  const saldo = numero(negocio.saldoActual);
  const movFields = movimientos.length > 0 ? filtrarKeysMovimiento(Object.keys(movimientos[0].datos || {})) : [];
  const datos = negocio.datos || {};
  const valorVenta = numero(datos['Valor venta']);
  const cuotaInicial = numero(datos['Cuota Inicial']);
  const credito = numero(datos['Crédito']);
  // El "Saldo Actual" de la fiducia es lo que hay aportado en el encargo; contra la cuota inicial dice cuánto falta.
  const falta = cuotaInicial != null && saldo != null ? Math.max(0, cuotaInicial - saldo) : null;
  const meta = [datos.Nomenclatura && `Apto ${datos.Nomenclatura}`, datos.Inventario, `${Number(totalMovimientos).toLocaleString('es-CO')} movimientos`].filter(Boolean).join(' · ');

  const cifras = [
    { label: 'Valor venta', valor: formatCOP(valorVenta) ?? '—', nota: 'Según la fiducia', grande: true },
    { label: 'Cuota inicial', valor: formatCOP(cuotaInicial) ?? '—', nota: pct(cuotaInicial, valorVenta) ? `${pct(cuotaInicial, valorVenta)} del valor` : null },
    { label: 'Crédito', valor: formatCOP(credito) ?? '—', nota: pct(credito, valorVenta) ? `${pct(credito, valorVenta)} del valor` : null },
    {
      label: 'Cuota inicial pagada',
      valor: pct(saldo != null ? Math.min(saldo, cuotaInicial ?? saldo) : null, cuotaInicial) ?? '—',
      nota: falta == null ? null : falta > 0 ? `Faltan ${formatCOP(falta)}` : 'Completa',
      aviso: falta > 0,
    },
  ];

  return (
    <div className={p.page}>
      <BackLink to={`/fiducia/${id}`}>{encargo?.nombre ?? 'Encargo'}</BackLink>

      <CabeceraFicha
        cuadrado
        iniciales={<Building2 size={26} strokeWidth={1.75} />}
        titulo={negocio.referencia}
        pildora={negocio.estado ? <EstadoFiduciaBadge estado={negocio.estado} real /> : null}
        meta={meta}
        lado={
          saldo != null ? (
            <div className={styles.saldo}>
              <span className={styles.saldoLabel}>Saldo actual</span>
              <span className={styles.saldoValor}>{formatCOP(saldo)}</span>
            </div>
          ) : null
        }
      />

      <section className={`${p.kpis} ${detalle.franja4}`} aria-label="Cifras">
        {cifras.map((c) => (
          <div key={c.label} className={p.kpi}>
            <span className={p.kpiLabel}>{c.label}</span>
            <span className={`${r.cifra} ${c.grande ? '' : r.cifraChica}`}>{c.valor}</span>
            {c.nota && <span className={`${r.kpiNota} ${c.aviso ? l.notaAviso : ''}`}>{c.nota}</span>}
          </div>
        ))}
      </section>

      <Tabs
        ariaLabel="Secciones de la unidad"
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'resumen', label: 'Resumen' },
          { key: 'financiero', label: 'Financiero' },
          { key: 'movimientos', label: 'Movimientos', badge: totalMovimientos },
        ]}
      />

      {tab === 'resumen' && (
        <div className={p.dosColumnas}>
          <Tarjeta
            titulo="Info del apartamento"
            ayuda="Datos de la unidad tal como los reporta la fiducia."
            accion={<Badge variant="neutral">{aptoEntries.length} campos</Badge>}
          >
            {aptoEntries.length > 0 ? <ListaInfo entries={aptoEntries} hoja="resumen" format={formatCell} /> : <p className={styles.sinDatos}>Sin datos del apartamento</p>}
          </Tarjeta>
          <aside className={p.lateral}>
            <Tarjeta titulo="Compradores" accion={<Badge variant="neutral">{negocio.compradores?.length ?? 0}</Badge>}>
              {negocio.compradores?.length > 0 ? (
                <div className={styles.compradores}>
                  {negocio.compradores.map((c, i) => {
                    const nombre = limpiarNombreComprador(c.nombre);
                    const documento = c.nro_id ?? c.nroId;
                    return (
                      <div key={c.id ?? i} className={styles.comprador}>
                        <span className={styles.avatar} aria-hidden="true">{iniciales(nombre)}</span>
                        <div className={styles.compradorInfo}>
                          <p className={styles.compradorNombre}>{nombre}</p>
                          {documento && <p className={styles.compradorDoc}>C.C. {Number(documento) ? Number(documento).toLocaleString('es-CO') : documento}</p>}
                        </div>
                        {c.porcentaje != null && <span className={styles.compradorPct}>{c.porcentaje} %</span>}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className={styles.sinDatos}>Sin compradores registrados</p>
              )}
            </Tarjeta>
          </aside>
        </div>
      )}

      {tab === 'financiero' && (
        <Tarjeta titulo="Estructura financiera y abonos" ayuda="Valores, saldos por mes y abonos que reporta la fiducia." accion={<Badge variant="neutral">{finEntries.length} campos</Badge>}>
          {finEntries.length > 0 ? <ListaFinanciera entries={finEntries} format={formatCell} /> : <p className={styles.sinDatos}>Sin datos financieros</p>}
        </Tarjeta>
      )}

      {tab === 'movimientos' && (
        <section className={p.lista} aria-label="Historial de movimientos">
          <div className={p.listaCabeza}>
            <h2 className={p.listaTitulo}>Historial de movimientos</h2>
            <Badge variant="neutral">{Number(totalMovimientos).toLocaleString('es-CO')} movimientos</Badge>
          </div>
          {movimientos.length === 0 ? (
            <p className={`${styles.sinDatos} ${styles.sinDatosLista}`}>Sin movimientos registrados</p>
          ) : (
            <div className={p.tableWrap}>
              <table className={p.table}>
                <thead>
                  <tr>
                    <th className={styles.colChevron} />
                    <th><span className={styles.thConcepto}>Fecha<ConceptoHint columna="Fecha Contable" hoja="movimiento" /></span></th>
                    <th><span className={styles.thConcepto}>Tipo de movimiento<ConceptoHint columna="Tipo Movimiento" hoja="movimiento" /></span></th>
                    <th className={p.num}><span className={styles.thConcepto}>Valor<ConceptoHint columna="Valor" hoja="movimiento" /></span></th>
                    <th className={p.num}><span className={styles.thConcepto}>Estado<ConceptoHint columna="Estado" hoja="movimiento" /></span></th>
                  </tr>
                </thead>
                <tbody>
                  {movimientos.map((mov) => <MovimientoRow key={mov.id} mov={mov} fields={movFields} />)}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
