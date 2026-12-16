// Detalle de un Negocio de Oliv -- calcado del layout de
// negocios/NegocioDetalleContenido.jsx (Baía Kristal): header (Referencia +
// estado + total abonado) + 6 Accordion en el mismo orden (Comprador / Info
// del apartamento / Estructura financiera y abonos / Conciliación /
// Historial de movimientos / Forma y propuesta de pago). Pedido explícito
// del usuario (2026-09-11, con captura de pantalla adjunta del Negocio real
// de Baía Kristal): "debe tener las mismas secciones de Negocios como en
// Baia Kristal.. Todo lo de la imagen completo, todo completo".
//
// "Estructura financiera y abonos" e "Historial de movimientos" ya se
// pueblan (2026-09-14) desde el Excel de Encargos "Saldos Acumulados por
// Concepto y Unidad" -- ver backend/olivNegocio.service.js: se cruza por
// Referencia de Recaudo (columna ENCARGO del Excel = campo de HubSpot), y
// "Aportes" es lo que cuenta como "Total abonado" -- "Rendimientos Brutos"
// no se importa en absoluto (pedido explícito del usuario, 2026-09-15).
// Si el negocio no tiene esa referencia vinculada todavía en HubSpot, o no
// hay ningún Excel subido con esa referencia, quedan vacíos.
// "Historial de movimientos" es expandible por fila (pedido explícito del
// usuario, 2026-09-14: "los movimientos tienen que tener sus detalles tal
// cual como lo hace Baia Kristal") -- el resto de columnas crudas del Excel
// (`movimiento.detalle`, ya sin Concepto/Valor/Propietario duplicados, ver
// olivHelpers.js#detalleSinDuplicar) se muestra al hacer clic, igual que
// `negocios/NegocioDetalleContenido.jsx#MovimientoRow`.
// "Conciliación" (2026-09-14) es APROXIMADA -- el Excel de Encargos es un
// acumulado por Excel subido, no un histórico de transacciones fecha por
// fecha, así que no se puede saber con certeza EN QUÉ CUOTA puntual cayó
// cada peso, solo el orden cronológico real en que se pagó (cada movimiento
// SÍ tiene una fecha real desde 2026-09-24 -- la de `OlivEncargo.fecha`, el
// Excel que lo trajo -- ver backend/olivNegocio.service.js#_conciliacionAproximada,
// que ahora arma un `pago` por movimiento con su fecha real en vez de un
// solo blob sin fecha). "Atrasada"/"días de atraso" y "Fecha de pago"
// (`fechaCubierta`) son confiables; lo aproximado es la asignación
// pago-a-cuota en sí, no las fechas -- de ahí el aviso.
// "Forma y propuesta de pago" sale de la cotización aceptada en Centro
// Aplicaciones Comerciales (mismo dato y misma tabla que ya se muestra en
// OlivOportunidadDetallePage.jsx).
// Rediseño 2026-12-03 (mockup "NegocioDetalleOliv"): cabecera con "Estado de cuenta" (vista previa del PDF), Vinculados,
// cifras y tres pestañas -- Resumen (plan de pagos, pagos, comprador, apartamento y estructura financiera), Conciliación y
// Movimientos. Las secciones de antes siguen todas, en tarjetas.
import { useEffect, useState } from 'react';
import { Briefcase, ChevronRight, FileDown } from 'lucide-react';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { CabeceraFicha } from '../../components/ui/Ficha.jsx';
import { Vinculados } from '../../components/Vinculados.jsx';
import { CargaDetalle, ErrorCarga, RegistroNoEncontrado } from '../../components/estados/index.js';
import { getNegocioOliv } from '../../api/oliv.js';
import { generarEstadoCuentaOliv } from './estadoCuentaPdfOliv.js';
import { EstadoCuentaDialogo } from '../negocios/EstadoCuentaDialogo.jsx';
import { formatCOP, formatDate, formatDateTime } from '../../utils/format.js';
import { formatCelda } from '../../utils/formatCelda.js';
import { Cifras, DatosLista, EtapaCrm, TarjetaDetalle, iniciales } from '../negocios/PiezasComercial.jsx';
import p from '../../components/ui/Pagina.module.css';
import c from '../negocios/PiezasComercial.module.css';
import { useVistaEnUrl } from '../../hooks/useVistaEnUrl';

function badgeConciliacion(q) {
  if (q.atrasada) return { txt: 'Atrasada', variant: 'danger' };
  if (q.estado === 'pagada') return { txt: 'Pagada', variant: 'success' };
  if (q.estado === 'parcial') return { txt: 'Parcial', variant: 'warning' };
  return { txt: 'Pendiente', variant: 'neutral' };
}

function labelCuota(etiqueta) {
  return /^\d+$/.test(etiqueta) ? `Cuota ${etiqueta}` : etiqueta;
}

const CAMPOS_INMUEBLE = [
  ['codigoUnidad', 'Unidad'],
  ['torre', 'Torre'],
  ['piso', 'Piso'],
  ['categoria', 'Categoría'],
  ['tipoApartamento', 'Tipo de apartamento'],
  ['estado', 'Estado'],
  ['areaConstruida', 'Área construida (m²)'],
  ['areaPrivada', 'Área privada (m²)'],
  ['areaTerraza', 'Área terraza (m²)'],
  ['alcobas', 'Alcobas'],
  ['banos', 'Baños'],
  ['tipoVista', 'Tipo de vista'],
  ['valorComercial', 'Valor comercial'],
  ['valorM2', 'Valor m²'],
  ['bono', 'Bono'],
];
const CAMPOS_MONEDA = new Set(['valorComercial', 'valorM2', 'bono']);

// Parqueadero/Depósito/Cuarto útil salen de la cotización aceptada (Centro
// Aplicaciones Comerciales), no del objeto "Unidades" de HubSpot -- pedido
// explícito del usuario: "eso también lo muestres dentro del negocio en el
// modulo de Negocios en la Info del apartamento" (mismos 3 campos pedidos
// para el detalle de Oportunidad, ver OlivOportunidadDetallePage.jsx).
function InfoApartamento({ inmueble, cotizacion }) {
  const filas = [
    ...CAMPOS_INMUEBLE.map(([key, label]) => [label, inmueble?.[key] == null || inmueble[key] === '' ? null : CAMPOS_MONEDA.has(key) ? formatCOP(inmueble[key]) : String(inmueble[key])]),
    ['Parqueadero asignado', cotizacion?.parqueadero?.nombre],
    ['Depósito', cotizacion?.deposito?.nombre],
    ['Cuarto útil', cotizacion?.cuartoUtil?.nombre],
  ];
  return (
    <TarjetaDetalle
      titulo="Info del apartamento"
      pie={inmueble?.planoLink ? <a href={inmueble.planoLink} target="_blank" rel="noreferrer" className={c.enlace}>Ver plano ›</a> : null}
    >
      <DatosLista filas={filas} vacio="Sin inmueble asociado." />
    </TarjetaDetalle>
  );
}

// Aportes viene del Excel de Encargos, cruzado por Referencia de Recaudo --
// ver el comentario de cabecera. Rendimientos Brutos ya no se importa en
// absoluto (pedido explícito del usuario, 2026-09-15: "esos movimientos no
// debe importarlos... sacarlos de todo el sistema" -- antes se mostraba
// aparte, informativo, sin sumarse a Aportes; ahora ni siquiera se guarda).
function EstructuraFinanciera({ estructura }) {
  return (
    <TarjetaDetalle titulo="Estructura financiera" pie={estructura ? 'Datos del Excel de Encargos (Saldos Acumulados por Concepto y Unidad).' : null}>
      {estructura ? (
        <DatosLista
          filas={[
            ['Aportes (abonado real)', formatCOP(estructura.aportes)],
            ['Valor de la unidad (fiduciaria)', estructura.valorUnidadFiducia != null ? formatCOP(estructura.valorUnidadFiducia) : null],
          ]}
        />
      ) : (
        <p className={`${c.tarjetaCuerpo} ${c.vacio}`}>Sin datos financieros: este negocio todavía no tiene Referencia de Recaudo vinculada en HubSpot que cruce con un Excel de Encargos subido.</p>
      )}
    </TarjetaDetalle>
  );
}

// Cada fila es Aportes acumulados del Excel de Encargos (Rendimientos
// Brutos no se importa). `fecha` (Jefe Gabriel, 2026-09-24) es la fecha del
// Excel EN SÍ (`OlivEncargo.fecha`), no una fecha por transacción -- el
// archivo sigue siendo un acumulado a la fecha de corte, así que TODOS los
// movimientos de un mismo Excel comparten la misma fecha. Al expandir se ve
// el resto de columnas crudas de esa fila (`detalle`, ya sin Concepto/Valor/
// Propietario duplicados) -- mismo patrón que
// negocios/NegocioDetalleContenido.jsx#MovimientoRow y
// oliv/OlivMovimientosPage.jsx#MovimientoRow.
function MovimientoRow({ m }) {
  const [expanded, setExpanded] = useState(false);
  const detalle = m.detalle || {};
  const campos = Object.keys(detalle);

  return (
    <>
      <tr className={`${c.filaClicable} ${expanded ? c.filaAbierta : ''}`} onClick={() => setExpanded((e) => !e)} aria-expanded={expanded}>
        <td className={c.colChevron}>
          <span className={`${c.chevron} ${expanded ? c.chevronAbierto : ''}`}>
            <ChevronRight size={14} aria-hidden="true" />
          </span>
        </td>
        <td className={p.nowrap}>{m.fecha ? formatDate(m.fecha) : <span className={c.vacio}>—</span>}</td>
        <td>{m.concepto ?? <span className={c.vacio}>—</span>}</td>
        <td>{m.estado ?? <span className={c.vacio}>—</span>}</td>
        <td className={`${c.num} ${c.fuerte}`}>{m.valor != null ? formatCOP(m.valor) : <span className={c.vacio}>—</span>}</td>
      </tr>
      {expanded && (
        <tr className={c.filaDetalle}>
          <td />
          <td colSpan={4}>
            {campos.length === 0 ? (
              <span className={c.vacio}>Esta fila no trae ningún otro dato.</span>
            ) : (
              <dl className={c.detalleGrid}>
                {campos.map((col) => (
                  <div key={col}>
                    <dt>{col}</dt>
                    <dd>{formatCelda(col, detalle[col]) ?? '—'}</dd>
                  </div>
                ))}
              </dl>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

function TablaMovimientos({ movimientos }) {
  return (
    <div className={c.tablaScroll}>
      <table className={c.tabla}>
        <thead>
          <tr>
            <th className={c.colChevron} aria-label="Desplegar" />
            <th>Fecha</th>
            <th>Concepto</th>
            <th>Estado</th>
            <th className={c.num}>Valor</th>
          </tr>
        </thead>
        <tbody>
          {movimientos.map((m) => <MovimientoRow key={m.id} m={m} />)}
        </tbody>
      </table>
    </div>
  );
}

// Aproximada (`aproximada: true`, ver el comentario de cabecera del
// backend): "Fecha de pago" (`c.fechaCubierta`) es la fecha REAL del
// movimiento/Excel que completó esa cuota (Jefe Gabriel, 2026-09-24) -- ya
// no sale vacía. Sigue siendo aproximada porque no sabemos EN QUÉ CUOTA
// puntual cayó cada peso del Excel (solo el orden cronológico de los
// pagos), no porque falte la fecha.
function CuotaRow({ q }) {
  const badge = badgeConciliacion(q);
  return (
    <tr>
      <td>{labelCuota(q.etiqueta)}</td>
      <td className={p.nowrap}>{q.fechaEstimada ? formatDate(q.fechaEstimada) : '—'}</td>
      <td className={p.nowrap}>{q.estado === 'pagada' && q.fechaCubierta ? formatDate(q.fechaCubierta) : '—'}</td>
      <td className={c.num}>{formatCOP(q.valorPlan)}</td>
      <td className={c.num}>
        {q.cubierto > 0 ? <span className={q.estado === 'pagada' ? c.textoExito : c.textoAmbar}>{formatCOP(q.cubierto)}</span> : <span className={c.vacio}>—</span>}
      </td>
      <td className={c.num}>{formatCOP(q.valorPlan - q.cubierto)}</td>
      <td className={c.num}>
        {q.atrasada && q.diasAtraso != null ? <span className={`${c.textoPeligro} ${c.fuerte}`}>{q.diasAtraso}</span> : <span className={c.vacio}>—</span>}
      </td>
      <td className={c.num}>
        <Badge variant={badge.variant}>{badge.txt}</Badge>
      </td>
    </tr>
  );
}

function Conciliacion({ conciliacion }) {
  if (!conciliacion) {
    return (
      <TarjetaDetalle titulo="Cuota a cuota">
        <p className={`${c.tarjetaCuerpo} ${c.vacio}`}>Sin plan de pagos o sin movimientos vinculados a este negocio.</p>
      </TarjetaDetalle>
    );
  }
  const { cuotas, resumen } = conciliacion;
  return (
    <TarjetaDetalle
      titulo="Cuota a cuota"
      nota={`${cuotas.length} cuotas · cotización aceptada${resumen.saldoAFavor > 0 ? ` · saldo a favor ${formatCOP(resumen.saldoAFavor)}` : ''}`}
      pie='* Conciliación aproximada: cada pago se aplica en orden cronológico (según la fecha del Excel que lo trajo) contra el plan de pagos de la cotización aceptada -- las cuotas pagadas/atrasadas y su "Fecha de pago" son un buen estimado, pero no sabemos en qué cuota puntual cayó cada peso del Excel. No representa un estado de cuenta oficial.'
    >
      <div className={c.tablaScroll}>
        <table className={c.tabla}>
          <thead>
            <tr>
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
            {cuotas.map((q, i) => <CuotaRow key={i} q={q} />)}
          </tbody>
        </table>
      </div>
    </TarjetaDetalle>
  );
}

function PlanDePagos({ cotizacion }) {
  if (!cotizacion?.planDePago) {
    return (
      <TarjetaDetalle titulo="Plan de pagos" nota="Cotización aceptada">
        <p className={`${c.tarjetaCuerpo} ${c.vacio}`}>Sin cotización aceptada.</p>
      </TarjetaDetalle>
    );
  }
  return (
    <TarjetaDetalle titulo="Plan de pagos" nota="Cotización aceptada" pie={`Cotización aceptada · Unidad ${cotizacion.unitCode} · ${formatDateTime(cotizacion.createdAt)}`}>
      <div className={c.tablaScroll}>
        <table className={c.tabla}>
          <thead>
            <tr>
              <th>Concepto</th>
              <th>Fecha</th>
              <th className={c.num}>Valor</th>
            </tr>
          </thead>
          <tbody>
            {cotizacion.planDePago.map((cuota) => (
              <tr key={cuota.numero}>
                <td>{cuota.concepto}</td>
                <td>{cuota.fecha_estimada ? formatDate(cuota.fecha_estimada) : '—'}</td>
                <td className={`${c.num} ${c.fuerte}`}>{formatCOP(cuota.valor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </TarjetaDetalle>
  );
}

export function OlivNegocioDetalleContenido({ id }) {
  const [tab, setTab] = useVistaEnUrl(['resumen', 'conciliacion', 'movimientos'], 'resumen');
  const [negocio, setNegocio] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [intento, setIntento] = useState(0);
  const [vistaPrevia, setVistaPrevia] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError(null);
    getNegocioOliv(id)
      .then((res) => setNegocio(res.data))
      .catch((err) => setError(err))
      .finally(() => setLoading(false));
  }, [id, intento]);

  if (loading) return <CargaDetalle />;
  if (error?.status === 404 || error?.status === 400 || (!error && !negocio)) {
    return (
      <RegistroNoEncontrado
        titulo="No encontramos este negocio"
        texto="El enlace puede estar incompleto o el negocio ya no está en HubSpot. Búscalo en la lista por unidad, referencia o comprador."
        volverA="/oliv/negocios"
        textoVolver="Volver a Negocios"
      />
    );
  }
  if (error) return <ErrorCarga titulo="No se pudo cargar el negocio." mensaje={error.message} onReintentar={() => setIntento((i) => i + 1)} />;

  // A diferencia de Baía Kristal (`obtenerConciliacionCompleta`, que hace
  // fetch aparte), acá `negocio.conciliacion`/`historialMovimientos` ya
  // vienen completos en la misma respuesta que cargó la pantalla -- el PDF
  // solo dibuja con lo que ya está en memoria, sin pedir nada más.
  const resumen = negocio.conciliacion?.resumen;
  const movimientos = negocio.historialMovimientos ?? [];
  const meta = [negocio.proyecto, negocio.inmueble?.codigoUnidad && `Unidad ${negocio.inmueble.codigoUnidad}`, negocio.inmueble?.torre && `Torre ${negocio.inmueble.torre}`, `${negocio.totalMovimientos} movimientos`]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <CabeceraFicha
        cuadrado
        iniciales={<Briefcase size={24} aria-hidden="true" />}
        titulo={negocio.referencia ? `Ref. ${negocio.referencia}` : '—'}
        pildora={
          <span className={c.badges}>
            {negocio.estado && <EtapaCrm stage={negocio.estado} />}
            {!negocio.tieneNegocio && <Badge variant="neutral">Sin negocio</Badge>}
          </span>
        }
        meta={meta}
        lado={
          negocio.conciliacion && (
            <Button variant="secondary" onClick={() => setVistaPrevia(true)}>
              <span className={c.botonInterior}>
                <FileDown size={16} aria-hidden="true" />
                Estado de cuenta
              </span>
            </Button>
          )
        }
      />

      <Vinculados proyecto="oliv" tipo="negocio" id={id} />

      <Cifras
        etiqueta="Cifras del negocio"
        items={[
          { label: 'Total abonado', valor: negocio.totalAbonado != null ? formatCOP(negocio.totalAbonado) : '—', tono: 'exito', nota: 'Aportes del Excel de Encargos' },
          { label: 'Total plan', valor: resumen ? formatCOP(resumen.totalPlan) : '—', nota: resumen ? 'Cotización aceptada' : 'Sin cotización aceptada' },
          { label: 'Cuotas pagadas', valor: resumen ? `${resumen.cuotasPagadas} de ${resumen.totalCuotas}` : '—', nota: resumen ? `${resumen.porcentaje} % del plan` : null },
          resumen?.cuotasEnMora > 0
            ? { label: 'En mora', valor: formatCOP(resumen.montoEnMora), tono: 'peligro', tonoNota: 'peligro', nota: `${resumen.cuotasEnMora} ${resumen.cuotasEnMora === 1 ? 'cuota' : 'cuotas'} · hasta ${resumen.maxDiasAtraso} días` }
            : { label: 'En mora', valor: '—', nota: resumen ? 'Ninguna cuota vencida' : null },
        ]}
      />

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
            <PlanDePagos cotizacion={negocio.cotizacionAceptada} />
            <TarjetaDetalle
              titulo="Pagos"
              nota="Excel de Encargos"
              pie={movimientos.length > 4 ? <button type="button" className={c.enlace} onClick={() => setTab('movimientos')}>Ver los {movimientos.length} movimientos ›</button> : null}
            >
              {movimientos.length === 0 ? <p className={`${c.tarjetaCuerpo} ${c.vacio}`}>Sin movimientos registrados.</p> : <TablaMovimientos movimientos={movimientos.slice(0, 4)} />}
            </TarjetaDetalle>
          </div>
          <div className={c.columna}>
            <TarjetaDetalle titulo="Comprador">
              {negocio.comprador?.nombre ? (
                <div className={c.personas}>
                  <div className={c.persona}>
                    <span className={p.avatar}>{iniciales(negocio.comprador.nombre)}</span>
                    <span className={c.personaTexto}>
                      <span className={c.personaNombre}>{negocio.comprador.nombre}</span>
                      {negocio.comprador.cedula && <span className={c.secundario}>C.C. {negocio.comprador.cedula}</span>}
                      {negocio.comprador.email && <a href={`mailto:${negocio.comprador.email}`} className={c.enlace}>{negocio.comprador.email}</a>}
                      {negocio.comprador.telefono && <span className={c.secundario}>{negocio.comprador.telefono}</span>}
                    </span>
                  </div>
                </div>
              ) : (
                <p className={`${c.tarjetaCuerpo} ${c.vacio}`}>Sin comprador registrado.</p>
              )}
            </TarjetaDetalle>
            <InfoApartamento inmueble={negocio.inmueble} cotizacion={negocio.cotizacionAceptada} />
            <EstructuraFinanciera estructura={negocio.estructuraFinanciera} />
          </div>
        </div>
      )}

      {tab === 'conciliacion' && <Conciliacion conciliacion={negocio.conciliacion} />}

      {tab === 'movimientos' && (
        <TarjetaDetalle titulo="Historial de movimientos" nota="Excel de Encargos">
          {movimientos.length === 0 ? <p className={`${c.tarjetaCuerpo} ${c.vacio}`}>Sin movimientos registrados.</p> : <TablaMovimientos movimientos={movimientos} />}
        </TarjetaDetalle>
      )}

      {vistaPrevia && (
        <EstadoCuentaDialogo
          generar={() => generarEstadoCuentaOliv(negocio)}
          fechaCorte={null}
          paginas={[
            ['Página 1 · Resumen y plan de pagos', `Datos del negocio y del comprador, valor consignado, pendiente y vencido, y las ${negocio.conciliacion.cuotas.length} cuotas con su estado.`],
            ['Detalle de aportes', 'Cada aporte del Excel de Encargos con su fecha, concepto y valor, y el total.'],
          ]}
          onCerrar={() => setVistaPrevia(false)}
        />
      )}
    </>
  );
}
