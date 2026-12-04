// Adaptado de zoho-payment-tracker/frontend/src/pages/OpportunityDetail.jsx --
// traducción de nombres crudos de campo de Zoho a etiquetas en español vía
// /oportunidades/campos/metadata, y Forma/Propuesta de Pago con carga aparte
// (pueden caer a un fallback lento contra Zoho si el sync masivo no las trajo).
// Rediseño 2026-12-03 (mockup "OportunidadDetalle"): cabecera, Vinculados, cifras clave y dos columnas sin pestañas --
// a la izquierda Forma de pago, Propuesta de pago y Campos financieros; a la derecha Información general e Inmueble.
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { BackLink } from '../../components/ui/BackLink.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Vinculados } from '../../components/Vinculados.jsx';
import { CabeceraFicha } from '../../components/ui/Ficha.jsx';
import { CargaDetalle, ErrorCarga, RegistroNoEncontrado } from '../../components/estados/index.js';
import { getOportunidad, getSubformsOportunidad, refrescarSubformsOportunidad, getCamposMetadata } from '../../api/oportunidades.js';
import { formatCOP, formatDate, formatDateTime } from '../../utils/format.js';
import { addFechaEstimada } from '../../utils/planDePagos.js';
import { Cifras, DatosLista, EtapaCrm, TarjetaDetalle, iniciales } from '../negocios/PiezasComercial.jsx';
import p from '../../components/ui/Pagina.module.css';
import c from '../negocios/PiezasComercial.module.css';

function parseAmt(v) {
  if (v == null || v === '') return NaN;
  if (typeof v === 'number') return v;
  const s = String(v).trim();
  if (/^\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}$/.test(s)) return NaN;
  return parseFloat(s.replace(/[^0-9-]/g, ''));
}

const valorTexto = (v) => (typeof v === 'object' && v !== null ? v.name || v.display_value || JSON.stringify(v) : String(v));

// Tabla de un subform de Zoho (Forma o Propuesta de Pago): las columnas salen de las filas (los nombres de campo son crudos);
// se ocultan las filas en cero cuando hay columnas de dinero.
function SubformTabla({ rows }) {
  if (!rows || rows.length === 0) return <p className={`${c.tarjetaCuerpo} ${c.vacio}`}>Sin datos registrados.</p>;

  const SKIP_KEYS = ['id', 'Created_Time', 'Modified_Time', '$line_tax', '$permissions', 'Owner'];
  const allKeys = [...new Set(rows.flatMap(Object.keys))].filter((k) => !SKIP_KEYS.includes(k));
  if (allKeys.length === 0) return <p className={`${c.tarjetaCuerpo} ${c.vacio}`}>Sin datos registrados.</p>;
  // La fecha estimada (que addFechaEstimada pone de primera) va después de la cuota, como en el mockup.
  const iFecha = allKeys.indexOf('Fecha estimada');
  if (iFecha === 0 && allKeys.length > 1) allKeys.splice(1, 0, allKeys.shift());

  const toLabel = (key) => {
    const t = key.replace(/_/g, ' ').toLowerCase();
    return t.charAt(0).toUpperCase() + t.slice(1);
  };
  const moneyKeys = allKeys.filter((k) => rows.some((row) => { const n = parseAmt(row[k]); return !isNaN(n) && n >= 1000; }));
  const filterKeys = moneyKeys.length > 0 ? moneyKeys : null;
  const visibleRows = rows.filter((row) => !filterKeys || filterKeys.some((k) => { const n = parseAmt(row[k]); return !isNaN(n) && n !== 0; }));
  const esNum = (k) => moneyKeys.includes(k);

  return (
    <div className={c.tablaScroll}>
      <table className={c.tabla}>
        <thead>
          <tr>{allKeys.map((key) => <th key={key} className={esNum(key) ? c.num : ''}>{toLabel(key)}{key === 'Fecha estimada' ? ' *' : ''}</th>)}</tr>
        </thead>
        <tbody>
          {visibleRows.map((row, i) => (
            <tr key={i}>
              {allKeys.map((key) => {
                const val = row[key];
                let display = '—';
                if (val != null && val !== '') display = typeof val === 'number' ? formatCOP(val) : valorTexto(val);
                return <td key={key} className={esNum(key) ? `${c.num} ${c.fuerte}` : ''}>{display}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PlanZoho({ oportunidadId, fechaInicioPlanPagos }) {
  const [subforms, setSubforms] = useState(null);
  const [actualizando, setActualizando] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  async function actualizarDesdeZoho() {
    setActualizando(true);
    setMensaje(null);
    try {
      const res = await refrescarSubformsOportunidad(oportunidadId);
      setSubforms(res.data || { formaPago: [], propuestaPago: [] });
      setMensaje({ ok: true, texto: 'Plan de pagos actualizado desde Zoho.' });
    } catch (err) {
      setMensaje({ ok: false, texto: err.message || 'No se pudo actualizar desde Zoho.' });
    } finally {
      setActualizando(false);
    }
  }

  useEffect(() => {
    let alive = true;
    getSubformsOportunidad(oportunidadId)
      .then((res) => { if (alive) setSubforms(res.data || { formaPago: [], propuestaPago: [] }); })
      .catch(() => { if (alive) setSubforms({ formaPago: [], propuestaPago: [] }); });
    return () => { alive = false; };
  }, [oportunidadId]);

  const accion = (
    <>
      {mensaje && <span className={mensaje.ok ? c.textoExito : c.textoPeligro}>{mensaje.texto}</span>}
      <Button variant="secondary" onClick={actualizarDesdeZoho} disabled={actualizando || !subforms}>
        <span className={c.botonInterior}>
          <RefreshCw size={14} aria-hidden="true" />
          {actualizando ? 'Actualizando…' : 'Actualizar desde Zoho'}
        </span>
      </Button>
    </>
  );

  if (!subforms) {
    return (
      <TarjetaDetalle titulo="Forma de pago" accion={accion}>
        <p className={`${c.tarjetaCuerpo} ${c.vacio}`}>Cargando desde Zoho…</p>
      </TarjetaDetalle>
    );
  }

  const forma = addFechaEstimada(subforms.formaPago, fechaInicioPlanPagos);

  return (
    <>
      <TarjetaDetalle
        titulo="Forma de pago"
        accion={accion}
        pie={fechaInicioPlanPagos && subforms.formaPago?.length > 0 ? '* Fechas estimadas cada mes desde la fecha de separación. No son fechas contractuales.' : null}
      >
        <SubformTabla rows={forma} />
      </TarjetaDetalle>
      <TarjetaDetalle titulo="Propuesta de pago" pie="La propuesta es la que se usa para conciliar el negocio; la forma de pago solo si no hay propuesta.">
        <SubformTabla rows={subforms.propuestaPago} />
      </TarjetaDetalle>
    </>
  );
}

export function OportunidadDetallePage() {
  const { id } = useParams();
  const [op, setOp] = useState(null);
  const [fieldMap, setFieldMap] = useState({});
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    setCargando(true);
    setError(null);
    Promise.all([getOportunidad(id), getCamposMetadata()])
      .then(([opRes, camposRes]) => {
        setOp(opRes.data);
        const map = {};
        camposRes.data.forEach((f) => { map[f.apiName] = f.fieldLabel; });
        setFieldMap(map);
      })
      .catch((err) => setError(err))
      .finally(() => setCargando(false));
  }, [id, intento]);

  if (cargando) return <CargaDetalle />;
  if (error?.status === 404 || error?.status === 400 || (!error && !op)) {
    return <RegistroNoEncontrado titulo="Esta oportunidad no existe o fue eliminada" volverA="/oportunidades" textoVolver="Volver a Oportunidades" />;
  }
  if (error) return <ErrorCarga titulo="No se pudo cargar la oportunidad." mensaje={error.message} onReintentar={() => setIntento((i) => i + 1)} />;

  const camposFinancieros = Object.entries(op.camposFinancieros ?? {}).filter(([, value]) => {
    if (value == null || value === '') return false;
    const n = parseFloat(value);
    return isNaN(n) || n !== 0;
  });

  // Cifras clave arriba: se eligen del plan de pagos por su etiqueta (los nombres
  // de campo de Zoho son crudos), solo si vienen con valor.
  const buscar = (patron) => camposFinancieros.find(([key]) => patron.test(fieldMap[key] || key))?.[1];
  const valorFinal = buscar(/valor final/i);
  const cuotaInicial = buscar(/cuota inicial/i);
  const saldoContra = buscar(/saldo contra/i);
  const pct = valorFinal && cuotaInicial ? Math.round((Number(cuotaInicial) / Number(valorFinal)) * 100) : null;
  const cifras = [
    valorFinal != null && { label: 'Valor final de la negociación', valor: formatCOP(valorFinal), nota: 'Plan de pagos en Zoho' },
    cuotaInicial != null && { label: 'Cuota inicial', valor: formatCOP(cuotaInicial), nota: pct != null ? `${pct} % del valor` : null },
    saldoContra != null && { label: 'Saldo contra entrega', valor: formatCOP(saldoContra), nota: 'Se paga al entregar el inmueble' },
  ].filter(Boolean);

  const inmueble = Object.entries(op.seccionInmueble ?? {})
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([key, value]) => [fieldMap[key] || key, valorTexto(value)]);

  return (
    <div className={p.page}>
      <BackLink to="/oportunidades">Oportunidades</BackLink>

      <CabeceraFicha
        iniciales={iniciales(op.contactName || op.dealName)}
        titulo={op.dealName}
        pildora={<EtapaCrm stage={op.stage} />}
        meta={[op.contactName, op.accountName, op.referenciaRecaudo && `Ref. ${op.referenciaRecaudo}`, op.ultimoSyncEn && `Sincronizada el ${formatDateTime(op.ultimoSyncEn)}`].filter(Boolean).join(' · ')}
      />

      <Vinculados proyecto="baia" tipo="oportunidad" id={id} />

      {cifras.length > 0 && <Cifras items={cifras} etiqueta="Cifras de la oportunidad" />}

      <div className={c.columnas}>
        <div className={c.columna}>
          <PlanZoho oportunidadId={id} fechaInicioPlanPagos={op.fechaInicioPlanPagos} />
          <TarjetaDetalle titulo="Campos financieros">
            <DatosLista filas={camposFinancieros.map(([key, value]) => [fieldMap[key] || key, formatCOP(value)])} vacio="Sin datos financieros." />
          </TarjetaDetalle>
        </div>
        <div className={c.columna}>
          <TarjetaDetalle titulo="Información general">
            <DatosLista
              filas={[
                ['Contacto', op.contactName],
                ['Email', op.contactEmail && <a href={`mailto:${op.contactEmail}`} className={c.enlace}>{op.contactEmail}</a>],
                ['Teléfono', op.contactPhone && <a href={`tel:${op.contactPhone}`} className={c.enlace}>{op.contactPhone}</a>],
                ['Empresa / proyecto', op.accountName],
                ['Pago separación', op.pagoSeparacion && formatDate(op.pagoSeparacion)],
                ['Referencia de recaudo', op.referenciaRecaudo && <span className={c.ref}>{op.referenciaRecaudo}</span>],
              ]}
            />
          </TarjetaDetalle>
          <TarjetaDetalle titulo="Inmueble">
            <DatosLista filas={inmueble} vacio="Sin inmueble asociado." />
          </TarjetaDetalle>
        </div>
      </div>
    </div>
  );
}
