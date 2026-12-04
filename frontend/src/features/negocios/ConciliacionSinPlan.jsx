// Conciliación genérica para un negocio que no tiene plan de pagos en Zoho (sin oportunidad vinculada, o con una oportunidad
// sin plan): no hay cuotas que conciliar, pero la fiducia sí trae el valor de venta, la cuota inicial y los pagos. Se muestra
// lo que se puede decir con eso -- cuánto vale, cuánto se ha pagado, cuánto falta y el detalle de los pagos --, con las mismas
// reglas de pagos de la conciliación normal (sin el asiento de venta).
import { useEffect, useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import { getMovimientosNegocio } from '../../api/negocios.js';
import { normalizarPagos, parseMonto } from '../../utils/conciliacion.js';
import { formatFechaUTC } from '../../utils/planDePagos.js';
import { resolverValorVenta } from './obtenerConciliacionCompleta.js';
import { CargaDetalle, ErrorCarga } from '../../components/estados/index.js';
import { Cifras, TarjetaDetalle } from './PiezasComercial.jsx';
import c from './PiezasComercial.module.css';

function formatCOP(val) {
  if (val == null || Number.isNaN(val)) return null;
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(val);
}

async function cargarMovimientos(negocioId) {
  const movimientos = [];
  let page = 1;
  let totalPages = 1;
  do {
    const res = await getMovimientosNegocio(negocioId, { page, limit: 200 });
    movimientos.push(...(res.data?.data || []));
    totalPages = res.data?.pagination?.totalPages ?? 1;
    page += 1;
  } while (page <= totalPages);
  return movimientos;
}

export function ConciliacionSinPlan({ negocio, motivo }) {
  const [movimientos, setMovimientos] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    cargarMovimientos(negocio.id)
      .then((m) => { if (alive) setMovimientos(m); })
      .catch((err) => { if (alive) setError(err.message); });
    return () => { alive = false; };
  }, [negocio.id]);

  const datos = useMemo(() => {
    if (!movimientos) return null;
    const pagos = normalizarPagos(movimientos);
    const totalPagado = pagos.reduce((s, p) => s + p.valor, 0);
    const valorVenta = resolverValorVenta(negocio);
    const ciKey = Object.keys(negocio.datos || {}).find((k) => k.toLowerCase() === 'cuota inicial');
    const cuotaInicial = ciKey ? parseMonto(negocio.datos[ciKey]) : NaN;
    // normalizarPagos no devuelve el tipo: se toma del movimiento original, como en la tabla del historial.
    const tipoPorId = new Map(movimientos.map((m) => [m.id_movimiento, m.datos?.['Tipo Movimiento'] || m.datos?.Concepto || null]));
    let acumulado = 0;
    const filas = pagos.map((p) => { acumulado += p.valor; return { ...p, tipo: tipoPorId.get(p.id) ?? null, acumulado }; });
    return {
      filas,
      totalPagado,
      valorVenta: valorVenta != null && !Number.isNaN(valorVenta) ? valorVenta : null,
      cuotaInicial: Number.isNaN(cuotaInicial) ? null : cuotaInicial,
    };
  }, [movimientos, negocio]);

  if (error) return <ErrorCarga titulo="No se pudo cargar la conciliación." mensaje={error} />;
  if (!datos) return <CargaDetalle />;

  const { filas, totalPagado, valorVenta, cuotaInicial } = datos;
  const pendiente = valorVenta != null ? Math.max(0, valorVenta - totalPagado) : null;
  const saldoAFavor = valorVenta != null ? Math.max(0, totalPagado - valorVenta) : 0;
  const pctPagado = valorVenta > 0 ? Math.round((totalPagado / valorVenta) * 100) : null;
  const pagadoCuotaInicial = cuotaInicial != null ? Math.min(Math.max(0, totalPagado), cuotaInicial) : null;

  // Rediseño 2026-12-03 (mockup "EstadosComercial", negocio sin plan de pagos): aviso, cifras y la tabla de pagos en una tarjeta.
  return (
    <>
      <p className={c.avisoInfo}>
        <Info size={16} aria-hidden="true" />
        <span>
          {motivo === 'sin-oportunidad'
            ? 'Este negocio no tiene una oportunidad de Zoho vinculada, así que no hay plan de pagos que conciliar.'
            : 'La oportunidad vinculada no tiene plan de pagos registrado, así que no hay cuotas que conciliar.'}
          {' '}Se muestra lo que trae la fiducia: valor de venta, cuota inicial y pagos.
        </span>
      </p>

      <Cifras
        etiqueta="Cifras de la fiducia"
        items={[
          { label: 'Valor de venta', valor: formatCOP(valorVenta) ?? '—', nota: 'Según la fiducia' },
          { label: 'Total pagado', valor: formatCOP(totalPagado) ?? '$ 0', tono: 'exito', nota: saldoAFavor > 0 ? `Saldo a favor: ${formatCOP(saldoAFavor)}` : pctPagado != null ? `${pctPagado} % del valor de venta` : null },
          { label: 'Pendiente por pagar', valor: pendiente != null ? formatCOP(pendiente) : '—', nota: 'Valor de venta menos lo pagado' },
          { label: 'Cuota inicial', valor: formatCOP(cuotaInicial) ?? '—', nota: pagadoCuotaInicial != null ? `Pagado: ${formatCOP(pagadoCuotaInicial)}` : null },
        ]}
      />

      <TarjetaDetalle titulo="Pagos registrados en la fiducia">
        {filas.length === 0 ? (
          <p className={`${c.tarjetaCuerpo} ${c.vacio}`}>Este negocio no tiene pagos registrados en la fiducia.</p>
        ) : (
          <div className={c.tablaScroll}>
            <table className={c.tabla}>
              <thead>
                <tr>
                  <th>Fecha de pago</th>
                  <th>Movimiento</th>
                  <th>Referencia del movimiento</th>
                  <th className={c.num}>Valor</th>
                  <th className={c.num}>Acumulado</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((pago, i) => (
                  <tr key={`${pago.id ?? 'sin-id'}-${i}`}>
                    <td>{pago.fecha ? formatFechaUTC(pago.fecha) : <span className={c.vacio}>Sin fecha</span>}</td>
                    <td>{pago.tipo || <span className={c.vacio}>—</span>}</td>
                    <td>{pago.id ? <span className={c.ref}>{pago.id}</span> : <span className={c.vacio}>—</span>}</td>
                    <td className={`${c.num} ${c.fuerte} ${pago.valor < 0 ? c.textoPeligro : ''}`}>
                      {pago.valor < 0 ? '-' : ''}{formatCOP(Math.abs(pago.valor))}
                    </td>
                    <td className={c.num}>{formatCOP(pago.acumulado)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </TarjetaDetalle>
    </>
  );
}
