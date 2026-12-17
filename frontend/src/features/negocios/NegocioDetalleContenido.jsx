// Contenido del detalle de un negocio -- extraído de NegocioDetallePage.jsx
// para poder embeberlo como panel derecho de NegociosPage.jsx (layout
// maestro-detalle: sidebar con todos los negocios a la izquierda, detalle
// completo a la derecha, igual que zoho-payment-tracker/frontend/src/pages/Negocios.jsx).
// Recibe `id` como prop en vez de leerlo de useParams -- se usa tanto desde
// la ruta `/negocios/:id` como desde la selección dentro de `/negocios`.
// Rediseño 2026-12-03 (mockups "NegocioDetalle", "NegocioConciliacion", "NegocioEstadoCuenta" y "MovilNegocioDetalle"):
// cabecera con "Estado de cuenta" (vista previa del PDF antes de descargar), Vinculados, cifras de la conciliación y tres
// pestañas -- Resumen (plan de pagos agrupado, pagos, saldo, compradores, apartamento y estructura financiera), Conciliación
// (cuota a cuota) y Movimientos.
import { useEffect, useState, useCallback } from 'react';
import { Briefcase, ChevronRight, FileDown, RefreshCw } from 'lucide-react';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { Vinculados } from '../../components/Vinculados.jsx';
import { CabeceraFicha } from '../../components/ui/Ficha.jsx';
import { CargaDetalle, ErrorCarga, RegistroNoEncontrado } from '../../components/estados/index.js';
import { getNegocio, getMovimientosNegocio } from '../../api/negocios.js';
import { refrescarSubformsOportunidad } from '../../api/oportunidades.js';
import { MovimientosTabla } from '../fiducia/MovimientosTabla.jsx';
import { ResumenMovimientos } from './ResumenMovimientos.jsx';
import { ConciliacionSinPlan } from './ConciliacionSinPlan.jsx';
import { filtrarDatosResumen } from '../../utils/columnasExcluidas.js';
import { ordenarFinanciero } from '../../utils/ordenColumnas.js';
import { formatFechaUTC } from '../../utils/planDePagos.js';
import { obtenerProyecto, desglosarPiso } from '../../utils/proyectos.js';
import { separarUnidadesAdicionales } from '../../utils/unidadesAdicionales.js';
import { obtenerConciliacionCompleta, resolverValorVenta } from './obtenerConciliacionCompleta.js';
import { generarEstadoCuenta } from './estadoCuentaPdf.js';
import { EstadoCuentaDialogo } from './EstadoCuentaDialogo.jsx';
import { formatExcelDate } from '../../utils/format.js';
import { parseMonto } from '../../utils/conciliacion.js';
import { Cifras, DatosLista, EstadoNegocio, TarjetaDetalle, iniciales } from './PiezasComercial.jsx';
import p from '../../components/ui/Pagina.module.css';
import c from './PiezasComercial.module.css';
import s from './NegocioDetalle.module.css';
import { useVistaEnUrl } from '../../hooks/useVistaEnUrl';

// ── Helpers de presentación (idénticos a Negocios.jsx del legado) ──────────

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
    const formatted = formatExcelDate(value);
    return formatted !== '—' ? formatted : String(value);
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
  'nomenclatura', 'area', 'área', 'm2', 'm²', 'tipo inmueble',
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

// Traduce un subconjunto de campos del Product de Zoho (InventarioItem.datos)
// al mismo formato [etiqueta, valor], para inmuebles que todavía no tienen
// Negocio.datos del cual sacar esta información.
function categorizeInventarioDatos(datosInmueble) {
  if (!datosInmueble) return [];
  const campos = [
    ['Código de inmueble', datosInmueble.C_digo_inmueble],
    ['Categoría', datosInmueble.Product_Category],
    ['Tipo', datosInmueble.Tipo_Apto],
    ['Área privada (m²)', datosInmueble.Area_Privada_en_M2],
    ['Área construida (m²)', datosInmueble.Area_Construida_en_M2],
    ['Piso', datosInmueble.Piso],
    ['Alcobas', datosInmueble.No_Alcobas],
    ['Baños', datosInmueble.No_Ba_os],
    ['Estrato', datosInmueble.Estrato],
  ];
  return campos.filter(([, v]) => v != null && String(v).trim() !== '');
}

function badgeConciliacion(c) {
  if (c.atrasada) return { txt: 'Atrasada', variant: 'danger' };
  if (c.estado === 'pagada') return { txt: 'Pagada', variant: 'success' };
  if (c.estado === 'parcial') return { txt: 'Parcial', variant: 'warning' };
  return { txt: 'Pendiente', variant: 'neutral' };
}

function labelCuota(etiqueta) {
  return /^\d+$/.test(etiqueta) ? `Cuota ${etiqueta}` : etiqueta;
}

function limpiarNombreComprador(nombre) {
  return String(nombre || '').replace(/^\|+\s*/, '').replace(/^\d+\s+/, '').replace(/\s*\(\d+\.?\d*%\)\s*$/, '');
}

const fechaUTC = (f) => (f ? formatFechaUTC(new Date(f)) : '—');

// Estado de un grupo de cuotas (la cuota inicial agrupada): atrasada si alguna lo está, pagada si todas, parcial si hay algo.
function estadoGrupo(cuotas) {
  if (cuotas.some((q) => q.atrasada)) return badgeConciliacion({ atrasada: true });
  if (cuotas.every((q) => q.estado === 'pagada')) return badgeConciliacion({ estado: 'pagada' });
  if (cuotas.some((q) => q.cubierto > 0)) return badgeConciliacion({ estado: 'parcial' });
  return badgeConciliacion({});
}

// ── Resumen: plan de pagos agrupado (separación, cuota inicial, saldo contraentrega) ──

function PlanDePagos({ conciliacion, oportunidad, onActualizado, onVerConciliacion }) {
  const [actualizando, setActualizando] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  async function actualizarDesdeZoho() {
    setActualizando(true);
    setMensaje(null);
    try {
      await refrescarSubformsOportunidad(oportunidad.id);
      await onActualizado();
      setMensaje({ ok: true, texto: 'Plan de pagos actualizado desde Zoho.' });
    } catch (err) {
      setMensaje({ ok: false, texto: err.message || 'No se pudo actualizar desde Zoho.' });
    } finally {
      setActualizando(false);
    }
  }

  const accion = oportunidad && (
    <>
      {mensaje && <span className={mensaje.ok ? c.textoExito : c.textoPeligro}>{mensaje.texto}</span>}
      <Button variant="secondary" onClick={actualizarDesdeZoho} disabled={actualizando}>
        <span className={c.botonInterior}>
          <RefreshCw size={14} aria-hidden="true" />
          {actualizando ? 'Actualizando…' : 'Actualizar desde Zoho'}
        </span>
      </Button>
    </>
  );

  if (!conciliacion) {
    return (
      <TarjetaDetalle titulo="Plan de pagos" accion={accion}>
        <p className={`${c.tarjetaCuerpo} ${c.vacio}`}>Cargando el plan de pagos…</p>
      </TarjetaDetalle>
    );
  }
  if (!conciliacion.resumen) {
    return (
      <TarjetaDetalle titulo="Plan de pagos" accion={accion}>
        <p className={`${c.tarjetaCuerpo} ${c.vacio}`}>
          {oportunidad ? 'La oportunidad vinculada no tiene plan de pagos registrado.' : 'Este negocio no tiene una oportunidad de Zoho vinculada, así que no hay plan de pagos.'}{' '}
          <button type="button" className={c.enlace} onClick={onVerConciliacion}>Ver lo que trae la fiducia ›</button>
        </p>
      </TarjetaDetalle>
    );
  }

  const { cuotas, resumen } = conciliacion;
  const separacion = /separ/i.test(cuotas[0]?.etiqueta ?? '') ? cuotas[0] : null;
  const saldo = cuotas.length > 1 ? cuotas[cuotas.length - 1] : null;
  const iniciales_ = cuotas.slice(separacion ? 1 : 0, saldo ? -1 : undefined);
  const valoresIguales = iniciales_.length > 0 && iniciales_.every((q) => Math.abs(q.valorPlan - iniciales_[0].valorPlan) < 1);
  const filas = [
    separacion && { concepto: 'Separación', fecha: fechaUTC(separacion.fechaEstimada), valor: separacion.valorPlan, badge: badgeConciliacion(separacion) },
    iniciales_.length > 0 && {
      concepto: `Cuota inicial`,
      sub: `${iniciales_.length} ${iniciales_.length === 1 ? 'cuota' : 'cuotas'}${valoresIguales ? ` de ${formatCOP(iniciales_[0].valorPlan)}` : ''}`,
      fecha: iniciales_.length === 1 ? fechaUTC(iniciales_[0].fechaEstimada) : `${fechaUTC(iniciales_[0].fechaEstimada)} – ${fechaUTC(iniciales_[iniciales_.length - 1].fechaEstimada)}`,
      valor: iniciales_.reduce((sum, q) => sum + q.valorPlan, 0),
      badge: estadoGrupo(iniciales_),
    },
    saldo && { concepto: 'Saldo contraentrega', fecha: fechaUTC(saldo.fechaEstimada), valor: saldo.valorPlan, badge: badgeConciliacion(saldo) },
  ].filter(Boolean);

  const total = resumen.totalPlan || 0;
  const pagado = Math.min(resumen.totalPagado, total);
  const vencido = Math.min(resumen.montoEnMora || 0, Math.max(0, total - pagado));
  const pct = (v) => (total > 0 ? `${(v / total) * 100}%` : '0%');

  return (
    <TarjetaDetalle
      titulo="Plan de pagos"
      accion={accion}
      pie={
        <>
          Propuesta de pago de la oportunidad en Zoho. Fechas estimadas cada mes desde la separación.
          <br />
          <button type="button" className={c.enlace} onClick={onVerConciliacion}>Ver la conciliación cuota a cuota ›</button>
        </>
      }
    >
      <div className={s.avance}>
        <div className={s.avanceTexto}>
          <span>
            <strong>{formatCOP(resumen.totalPagado) ?? '$ 0'}</strong> pagados de {formatCOP(total) ?? '—'}
          </span>
          <span>{resumen.porcentaje} %</span>
        </div>
        <div className={s.barra} role="img" aria-label={`${resumen.porcentaje} % pagado`}>
          <span className={s.barraPagado} style={{ width: pct(pagado) }} />
          <span className={s.barraVencido} style={{ width: pct(vencido) }} />
        </div>
        <div className={s.leyenda}>
          <span><i className={s.puntoPagado} />Pagado</span>
          {vencido > 0 && <span><i className={s.puntoVencido} />Vencido sin pagar · {formatCOP(vencido)}</span>}
          <span><i className={s.puntoPorVencer} />Por vencer</span>
        </div>
      </div>
      <div className={c.tablaScroll}>
        <table className={c.tabla}>
          <thead>
            <tr>
              <th>Concepto</th>
              <th>Fecha esperada</th>
              <th className={c.num}>Valor</th>
              <th className={c.num}>Estado</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.concepto}>
                <td>
                  {f.concepto}
                  {f.sub && <span className={c.secundario}>{f.sub}</span>}
                </td>
                <td>{f.fecha}</td>
                <td className={`${c.num} ${c.fuerte}`}>{formatCOP(f.valor) ?? '—'}</td>
                <td className={c.num}>
                  <Badge variant={f.badge.variant}>{f.badge.txt}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </TarjetaDetalle>
  );
}

// ── Resumen: pagos (resumen del historial y los últimos 5 movimientos) ──

function Pagos({ id, compradores, onVerTodos }) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    getMovimientosNegocio(id, { page: 1, limit: 5 })
      .then((res) => alive && setDatos(res.data))
      .catch((err) => alive && setError(err.message));
    return () => { alive = false; };
  }, [id]);

  const nombrePorId = new Map((compradores ?? []).map((cp) => [String(cp.nro_id ?? cp.nroId ?? ''), limpiarNombreComprador(cp.nombre)]));
  const total = datos?.pagination?.total ?? 0;

  return (
    <TarjetaDetalle titulo="Pagos" nota="Desde la fiducia" pie={total > 5 ? <button type="button" className={c.enlace} onClick={onVerTodos}>Ver los {total} movimientos ›</button> : null}>
      {error ? (
        <p className={`${c.tarjetaCuerpo} ${c.textoPeligro}`}>No se pudieron cargar los pagos: {error}</p>
      ) : !datos ? (
        <p className={`${c.tarjetaCuerpo} ${c.vacio}`}>Cargando pagos…</p>
      ) : total === 0 ? (
        <p className={`${c.tarjetaCuerpo} ${c.vacio}`}>Sin movimientos registrados en la fiducia.</p>
      ) : (
        <>
          <div className={s.resumenPagos}>
            <ResumenMovimientos resumen={datos.resumen} totalMovimientos={total} />
          </div>
          <div className={c.tablaScroll}>
            <table className={c.tabla}>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Tipo de movimiento</th>
                  <th>Comprador</th>
                  <th className={c.num}>Valor</th>
                </tr>
              </thead>
              <tbody>
                {datos.data.map((m) => {
                  const valor = parseFloat(String(m.datos?.Valor ?? '').replace(/[^0-9.-]/g, ''));
                  return (
                    <tr key={m.id}>
                      <td>{m.datos?.['Fecha Contable'] ? formatExcelDate(m.datos['Fecha Contable']) : fechaUTC(m.fechaContable)}</td>
                      <td>{m.datos?.['Tipo Movimiento'] || m.datos?.Concepto || '—'}</td>
                      <td>{nombrePorId.get(String(m.datos?.['Nro ID Propietario'] ?? '')) || <span className={c.vacio}>—</span>}</td>
                      <td className={`${c.num} ${c.fuerte} ${valor < 0 ? c.textoPeligro : c.textoExito}`}>{formatCOP(m.datos?.Valor) ?? '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </TarjetaDetalle>
  );
}

// ── Saldos (saldo inicial = cuota inicial del plan, saldo contraentrega = última cuota) ──

function calcularSaldos(conciliacion) {
  if (!conciliacion?.resumen) return null;
  const { cuotas, resumen } = conciliacion;
  // Saldo inicial = la cuota inicial del plan: todas las cuotas menos el Saldo Contraentrega (la última).
  const cuotasIniciales = cuotas.slice(0, -1);
  const saldoInicial = cuotasIniciales.length > 0
    ? {
        valorPlan: cuotasIniciales.reduce((suma, q) => suma + q.valorPlan, 0),
        cubierto: cuotasIniciales.reduce((suma, q) => suma + q.cubierto, 0),
        fechaEstimada: cuotasIniciales[cuotasIniciales.length - 1].fechaEstimada,
      }
    : null;
  return { saldoInicial, saldoContraentrega: resumen.saldoContraentrega ?? null };
}

// Cuota inicial tal como la reporta el Excel de la fiducia (la que suma el Consolidado en "Valor cuotas iniciales") y lo
// pagado hacia ella con la misma regla del Consolidado: lo pagado cubre primero la cuota inicial. Solo informativo.
function cuotaInicialFiducia(negocio, totalPagado) {
  const clave = Object.keys(negocio?.datos || {}).find((k) => k.toLowerCase() === 'cuota inicial');
  const valor = clave ? parseMonto(negocio.datos[clave]) : NaN;
  if (isNaN(valor)) return null;
  return { valorPlan: valor, cubierto: Math.min(Math.max(totalPagado ?? 0, 0), valor) };
}

function SaldoBloque({ titulo, saldo, notaSinPago, sinFecha = false }) {
  const falta = Math.max(0, saldo.valorPlan - saldo.cubierto);
  return (
    <div className={s.saldo}>
      <div>
        <span className={s.saldoEtiqueta}>{titulo}</span>
        <strong className={s.saldoValor}>{formatCOP(saldo.valorPlan) ?? '—'}</strong>
        {saldo.cubierto > 0 ? (
          <span className={falta > 0 ? c.textoAmbar : c.textoExito}>
            Pagado {formatCOP(saldo.cubierto)}{falta > 0 ? ` · faltan ${formatCOP(falta)}` : ''}
          </span>
        ) : (
          <span className={c.vacio}>{notaSinPago}</span>
        )}
      </div>
      {!sinFecha && (
        <div className={s.saldoFecha}>
          <span className={s.saldoEtiqueta}>Fecha esperada</span>
          <span>{saldo.fechaEstimada ? fechaUTC(saldo.fechaEstimada) : '—'}</span>
        </div>
      )}
    </div>
  );
}

// ── Conciliación cuota a cuota ─────────────────────────────────────────────

function CuotaRow({ c: q }) {
  const [expanded, setExpanded] = useState(false);
  const badge = badgeConciliacion(q);
  const tienePagos = q.pagosAplicados && q.pagosAplicados.length > 0;

  return (
    <>
      <tr className={`${tienePagos ? c.filaClicable : ''} ${expanded ? c.filaAbierta : ''}`} onClick={() => tienePagos && setExpanded((e) => !e)} aria-expanded={tienePagos ? expanded : undefined}>
        <td className={c.colChevron}>
          {tienePagos && (
            <span className={`${c.chevron} ${expanded ? c.chevronAbierto : ''}`}>
              <ChevronRight size={14} aria-hidden="true" />
            </span>
          )}
        </td>
        <td className={expanded ? c.fuerte : ''}>{labelCuota(q.etiqueta)}</td>
        <td className={p.nowrap}>{q.fechaEstimada ? formatFechaUTC(q.fechaEstimada) : '—'}</td>
        <td className={p.nowrap}>{q.estado === 'pagada' && q.fechaCubierta ? formatFechaUTC(q.fechaCubierta) : '—'}</td>
        <td className={c.num}>{formatCOP(q.valorPlan) ?? '—'}</td>
        <td className={c.num}>
          {q.cubierto > 0 ? <span className={q.estado === 'pagada' ? c.textoExito : c.textoAmbar}>{formatCOP(q.cubierto)}</span> : <span className={c.vacio}>—</span>}
        </td>
        <td className={c.num}>{formatCOP(q.valorPlan - q.cubierto) ?? '—'}</td>
        <td className={c.num}>
          {q.atrasada && q.diasAtraso != null ? <span className={`${c.textoPeligro} ${c.fuerte}`}>{q.diasAtraso}</span> : <span className={c.vacio}>—</span>}
        </td>
        <td className={c.num}>
          <span className={s.estadoCuota}>
            <Badge variant={badge.variant}>{badge.txt}</Badge>
            {q.atrasada && q.fechaEstimada && <span className={c.textoPeligro}>venció {formatFechaUTC(q.fechaEstimada)}</span>}
            {q.estado === 'pagada' && q.fechaCubierta && <span className={c.vacio}>pagada el {formatFechaUTC(q.fechaCubierta)}</span>}
          </span>
        </td>
      </tr>
      {expanded && tienePagos && (
        <tr className={c.filaDetalle}>
          <td />
          <td colSpan={8}>
            <span className={s.pagosTitulo}>Pagos aplicados a esta cuota</span>
            <div className={s.listaPagos}>
              {q.pagosAplicados.map((pago, i) => {
                const mismoMonto = Math.abs(pago.destinado - pago.valor) < 1;
                return (
                  <div key={i} className={s.filaPago}>
                    <span className={c.vacio}>{pago.fecha ? formatFechaUTC(pago.fecha) : 'Sin fecha'}</span>
                    {pago.id && <span className={c.ref}>Mov {pago.id}</span>}
                    <span className={s.pagoValor}>
                      <span className={`${c.fuerte} ${pago.valor < 0 ? c.textoPeligro : ''}`}>
                        {pago.valor < 0 ? '-' : ''}{formatCOP(Math.abs(pago.valor))}
                      </span>
                      {!mismoMonto && (
                        <span className={`${c.secundario} ${pago.destinado < 0 ? c.textoPeligro : ''}`}>
                          destinado a esta cuota: {pago.destinado < 0 ? '-' : ''}{formatCOP(Math.abs(pago.destinado))}
                        </span>
                      )}
                    </span>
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

function ConciliacionSection({ negocio, conciliacion, error }) {
  if (!negocio.oportunidad) return <ConciliacionSinPlan negocio={negocio} motivo="sin-oportunidad" />;
  if (error) return <ErrorCarga titulo="No se pudo cargar la conciliación." mensaje={error} />;
  if (!conciliacion) return <CargaDetalle />;
  if (!conciliacion.resumen) return <ConciliacionSinPlan negocio={negocio} motivo="sin-plan" />;

  const { cuotas } = conciliacion;
  const saldos = calcularSaldos(conciliacion);

  return (
    <>
      {(saldos.saldoInicial || saldos.saldoContraentrega) && (
        <div className={s.saldosGrid}>
          {saldos.saldoInicial && (
            <section className={c.tarjeta}>
              <SaldoBloque titulo="Saldo inicial" saldo={saldos.saldoInicial} notaSinPago="Sin pagos todavía" />
            </section>
          )}
          {saldos.saldoContraentrega && (
            <section className={c.tarjeta}>
              <SaldoBloque titulo="Saldo contraentrega" saldo={saldos.saldoContraentrega} notaSinPago="Ajustado para cuadrar con el valor de venta" />
            </section>
          )}
        </div>
      )}

      <TarjetaDetalle
        titulo="Cuota a cuota"
        nota={`${cuotas.length} cuotas · propuesta de pago de Zoho`}
        pie="* Conciliación estimada según fechas calculadas, pagos aplicados y reversas (desistimientos y devoluciones). No es un estado de cuenta oficial. Toca una cuota para ver los pagos que la cubrieron."
      >
        <div className={c.tablaScroll}>
          <table className={c.tabla}>
            <thead>
              <tr>
                <th className={c.colChevron} aria-label="Desplegar" />
                <th>Cuota</th>
                <th>Fecha esperada</th>
                <th>Fecha de pago</th>
                <th className={c.num}>Valor de la cuota</th>
                <th className={c.num}>Valor pagado</th>
                <th className={c.num}>Diferencia</th>
                <th className={c.num}>Días de atraso</th>
                <th className={c.num}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {cuotas.map((q, i) => <CuotaRow key={i} c={q} />)}
            </tbody>
          </table>
        </div>
      </TarjetaDetalle>
    </>
  );
}

// ── Movimientos ──────────────────────────────────────────────────────────

function MovimientosSection({ id }) {
  const [movimientos, setMovimientos] = useState(null);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [resumenMov, setResumenMov] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(
    (pg = 1) => {
      setLoading(true);
      setError(null);
      getMovimientosNegocio(id, { page: pg, limit: 50 })
        .then((res) => {
          setMovimientos(res.data?.data ?? []);
          setPagination(res.data?.pagination ?? null);
          setResumenMov(res.data?.resumen ?? null);
          setPage(pg);
        })
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false));
    },
    [id]
  );

  useEffect(() => { load(1); }, [load]);

  if (error) return <ErrorCarga titulo="No se pudieron cargar los movimientos." mensaje={error} onReintentar={() => load(page)} />;

  return (
    <TarjetaDetalle titulo="Historial de movimientos" nota="Desde la fiducia">
      {loading && <p className={`${c.tarjetaCuerpo} ${c.vacio}`}>Cargando movimientos…</p>}
      {!loading && movimientos && movimientos.length === 0 && <p className={`${c.tarjetaCuerpo} ${c.vacio}`}>Sin movimientos registrados.</p>}
      {!loading && movimientos && movimientos.length > 0 && (
        <>
          <div className={s.resumenPagos}>
            <ResumenMovimientos resumen={resumenMov} totalMovimientos={pagination?.total} />
          </div>
          <div className={s.tablaMovimientos}>
            <MovimientosTabla movimientos={movimientos} />
          </div>
          {pagination && <Pagination page={page} pageSize={pagination.limit} total={pagination.total} onPageChange={load} sustantivo="movimientos" singular="movimiento" />}
        </>
      )}
    </TarjetaDetalle>
  );
}

// ── Contenido principal ──────────────────────────────────────────────────

export function NegocioDetalleContenido({ id }) {
  const [tab, setTab] = useVistaEnUrl(['resumen', 'conciliacion', 'movimientos'], 'resumen');
  const [negocio, setNegocio] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [intento, setIntento] = useState(0);
  const [conciliacion, setConciliacion] = useState(null);
  const [errorConciliacion, setErrorConciliacion] = useState(null);
  const [vistaPrevia, setVistaPrevia] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError(null);
    getNegocio(id)
      .then((res) => setNegocio(res.data))
      .catch((err) => setError(err))
      .finally(() => setLoading(false));
  }, [id, intento]);

  // La conciliación alimenta las cifras de arriba, el plan de pagos, los saldos y la pestaña Conciliación: se calcula una vez.
  const calcularConciliacion = useCallback(async (neg) => {
    setErrorConciliacion(null);
    try {
      setConciliacion(await obtenerConciliacionCompleta(neg));
    } catch (err) {
      setErrorConciliacion(err.message);
    }
  }, []);

  useEffect(() => {
    if (!negocio) return;
    setConciliacion(null);
    calcularConciliacion(negocio);
  }, [negocio, calcularConciliacion]);

  if (loading) return <CargaDetalle />;
  if (error?.status === 404 || error?.status === 400 || (!error && !negocio)) {
    return (
      <RegistroNoEncontrado
        titulo="No encontramos este negocio"
        texto="El enlace puede estar incompleto o el negocio ya no está en la fiducia. Búscalo en la lista por referencia, apartamento o comprador."
        volverA="/negocios"
        textoVolver="Volver a Negocios"
      />
    );
  }
  if (error) return <ErrorCarga titulo="No se pudo cargar el negocio." mensaje={error.message} onReintentar={() => setIntento((i) => i + 1)} />;

  const { apto, financiero } = categorizeDatos(separarUnidadesAdicionales(filtrarDatosResumen(negocio.datos || {})));
  const aptoEntriesBase = negocio.datos ? Object.entries(apto) : categorizeInventarioDatos(negocio.inventarioDatos);
  const finEntries = ordenarFinanciero(Object.entries(financiero));

  const nomenclatura = negocio.datos?.Nomenclatura;

  const fideicomisoRaw = negocio.datos?.Fideicomiso || '';
  const codigoMatch = String(fideicomisoRaw).match(/^(\d+)/);
  const proyectoInfo = codigoMatch ? obtenerProyecto(codigoMatch[1]) : null;

  const pisoRaw = negocio.oportunidad?.seccionInmueble?.Piso || negocio.oportunidad?.seccionInmueble?.Piso_Lista || null;
  const pisoInfo = desglosarPiso(pisoRaw);

  const aptoEntries = [
    ...(proyectoInfo?.etapa ? [['Etapa', proyectoInfo.etapa]] : []),
    ...(negocio.codigoInmueble ? [['Código de inmueble', negocio.codigoInmueble]] : []),
    ...(negocio.nomenclaturaCompleta ? [['Nomenclatura completa', negocio.nomenclaturaCompleta]] : []),
    ...aptoEntriesBase,
  ];

  // Línea de la cabecera: dónde está el inmueble y cuántos movimientos tiene.
  const ubicacion = negocio.nomenclaturaCompleta
    ? [negocio.nomenclaturaCompleta]
    : [proyectoInfo?.etapa && `Etapa ${proyectoInfo.etapa}`, pisoInfo?.torre && `Torre ${pisoInfo.torre}`, pisoInfo?.piso && `Piso ${pisoInfo.piso}`, nomenclatura && `Apto ${nomenclatura}`];
  const meta = [...ubicacion, `${negocio.totalMovimientos} movimientos`].filter(Boolean).join(' · ');

  // Cifras: de la conciliación si hay plan; si no, lo que trae la fiducia.
  const resumen = conciliacion?.resumen;
  const valorVenta = resumen ? resumen.totalPlan : resolverValorVenta(negocio);
  const cifras = resumen
    ? [
        { label: 'Total pagado', valor: formatCOP(resumen.totalPagado) ?? '$ 0', tono: 'exito', nota: resumen.saldoAFavor > 0 ? `Saldo a favor: ${formatCOP(resumen.saldoAFavor)}` : `${resumen.porcentaje} % del valor de venta` },
        { label: 'Valor de venta', valor: formatCOP(resumen.totalPlan) ?? '—', nota: 'Según la fiducia' },
        { label: 'Cuotas pagadas', valor: `${resumen.cuotasPagadas} de ${resumen.totalCuotas}`, nota: 'Según la conciliación' },
        resumen.cuotasEnMora > 0
          ? { label: 'En mora', valor: formatCOP(resumen.montoEnMora) ?? '$ 0', tono: 'peligro', tonoNota: 'peligro', nota: `${resumen.cuotasEnMora} ${resumen.cuotasEnMora === 1 ? 'cuota' : 'cuotas'} · hasta ${resumen.maxDiasAtraso} días` }
          : { label: 'En mora', valor: '—', nota: 'Ninguna cuota vencida' },
      ]
    : [
        // La tarjeta 'Total pagado' es el TOTAL PAGADO de la conciliación (suma de los movimientos), no el 'Saldo Actual' del Excel.
        { label: 'Total pagado', valor: negocio.totalPagado != null ? formatCOP(negocio.totalPagado) ?? '$ 0' : '—', tono: 'exito', nota: 'Suma de los movimientos de la fiducia' },
        { label: 'Valor de venta', valor: formatCOP(valorVenta) ?? '—', nota: 'Según la fiducia' },
        { label: 'Movimientos', valor: String(negocio.totalMovimientos ?? 0), nota: 'Registrados en la fiducia' },
      ];

  const saldos = calcularSaldos(conciliacion);
  const ciFiducia = cuotaInicialFiducia(negocio, conciliacion?.resumen?.totalPagado ?? negocio.totalPagado);
  const fechaCorte = negocio.negocioActualizadoEl ? new Date(negocio.negocioActualizadoEl).toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' }) : null;

  return (
    <>
      <CabeceraFicha
        cuadrado
        iniciales={<Briefcase size={24} aria-hidden="true" />}
        titulo={negocio.referencia ? `Ref. ${negocio.referencia}` : negocio.nomenclaturaCompleta || '—'}
        pildora={
          <span className={c.badges}>
            {negocio.estado && <EstadoNegocio estado={negocio.estado} real />}
            {!negocio.tieneNegocio && <Badge variant="neutral">Sin negocio</Badge>}
          </span>
        }
        meta={meta}
        lado={
          negocio.oportunidad && (
            <Button variant="secondary" onClick={() => setVistaPrevia(true)} disabled={!conciliacion?.resumen} title={conciliacion && !conciliacion.resumen ? 'Este negocio no tiene plan de pagos: no hay estado de cuenta.' : undefined}>
              <span className={c.botonInterior}>
                <FileDown size={16} aria-hidden="true" />
                Estado de cuenta
              </span>
            </Button>
          )
        }
      />

      <Vinculados proyecto="baia" tipo="negocio" id={id} />

      <Cifras items={cifras} etiqueta="Cifras del negocio" />

      <div className={c.pestanasLinea}>
      <Tabs
        ariaLabel="Secciones del negocio"
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'resumen', label: 'Resumen' },
          { key: 'conciliacion', label: 'Conciliación' },
          { key: 'movimientos', label: 'Movimientos', badge: negocio.totalMovimientos },
        ]}
      />
      </div>

      {tab === 'resumen' && (
        <div className={c.columnas}>
          <div className={c.columna}>
            {errorConciliacion ? (
              <ErrorCarga titulo="No se pudo cargar el plan de pagos." mensaje={errorConciliacion} onReintentar={() => calcularConciliacion(negocio)} />
            ) : (
              <PlanDePagos conciliacion={conciliacion} oportunidad={negocio.oportunidad} onActualizado={() => calcularConciliacion(negocio)} onVerConciliacion={() => setTab('conciliacion')} />
            )}
            <Pagos id={id} compradores={negocio.compradores} onVerTodos={() => setTab('movimientos')} />
          </div>
          <div className={c.columna}>
            {((saldos && (saldos.saldoInicial || saldos.saldoContraentrega)) || ciFiducia) && (
              <TarjetaDetalle titulo="Saldo" pie="La fecha del saldo contraentrega sale de Configuración › Frentes. El saldo reportado por la fiducia es informativo: es la cuota inicial del Excel de la fiducia, la que suma el Consolidado.">
                <div className={s.saldos}>
                  {saldos?.saldoInicial && <SaldoBloque titulo="Saldo inicial (cuota inicial)" saldo={saldos.saldoInicial} notaSinPago="Sin pagos todavía" />}
                  {saldos?.saldoContraentrega && <SaldoBloque titulo="Saldo contraentrega" saldo={saldos.saldoContraentrega} notaSinPago="Sin pagos todavía" />}
                  {ciFiducia && <SaldoBloque titulo="Saldo reportado por la fiducia (cuota inicial)" saldo={ciFiducia} notaSinPago="Sin pagos todavía" sinFecha />}
                </div>
              </TarjetaDetalle>
            )}
            <TarjetaDetalle titulo="Compradores" nota={negocio.compradores?.length > 1 ? String(negocio.compradores.length) : null}>
              {negocio.compradores && negocio.compradores.length > 0 ? (
                <div className={c.personas}>
                  {negocio.compradores.map((cp, i) => {
                    const nombre = limpiarNombreComprador(cp.nombre);
                    return (
                      <div key={cp.id ?? i} className={c.persona}>
                        <span className={p.avatar}>{iniciales(nombre)}</span>
                        <span className={c.personaTexto}>
                          <span className={c.personaNombre}>{nombre}</span>
                          {(cp.nro_id ?? cp.nroId) && <span className={c.secundario}>C.C. {cp.nro_id ?? cp.nroId}</span>}
                        </span>
                        {cp.porcentaje != null && <span className={c.personaPct}>{cp.porcentaje} %</span>}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className={`${c.tarjetaCuerpo} ${c.vacio}`}>Sin compradores registrados.</p>
              )}
            </TarjetaDetalle>
            <TarjetaDetalle titulo="Info del apartamento">
              <DatosLista filas={aptoEntries.map(([k, v]) => [k, formatCell(k, v)])} vacio="Sin datos del apartamento." />
            </TarjetaDetalle>
            <TarjetaDetalle titulo="Estructura financiera" pie={fechaCorte ? `Datos del Excel de la fiducia, última hoja recibida el ${fechaCorte}.` : 'Datos del Excel de la fiducia.'}>
              <DatosLista filas={finEntries.map(([k, v]) => [k, formatCell(k, v)])} vacio="Sin datos financieros en este archivo." />
            </TarjetaDetalle>
          </div>
        </div>
      )}

      {tab === 'conciliacion' && <ConciliacionSection key={id} negocio={negocio} conciliacion={conciliacion} error={errorConciliacion} />}

      {tab === 'movimientos' && <MovimientosSection key={id} id={id} />}

      {vistaPrevia && (
        <EstadoCuentaDialogo
          generar={() => generarEstadoCuenta(negocio, conciliacion)}
          fechaCorte={fechaCorte}
          paginas={[
            ['Página 1 · Resumen y plan de pagos', `Datos del negocio y los compradores, valor consignado, pendiente y vencido, y las ${conciliacion.cuotas.length} cuotas con su estado.`],
            ['Página 2 · Detalle de aportes', 'Cada consignación con su fecha y el total. No incluye los asientos de venta.'],
          ]}
          onCerrar={() => setVistaPrevia(false)}
        />
      )}
    </>
  );
}

