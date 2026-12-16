// Detalle de una Oportunidad de Oliv -- misma base que
// oportunidades/OportunidadDetallePage.jsx (Baía Kristal/Zoho): header con
// título+StageBadge+sync, body de 2 columnas (izquierda: 2 cards fijas --
// Información general + un FieldGrid; derecha: card de monto + un FieldGrid
// + Accordion(s) al final) -- pedido explícito del usuario (2026-09-11):
// "el diseño debe ser tal cual como en Baía Kristal, solo que en Oliv va a
// mostrar la información que tiene disponible". Los campos de Oliv vienen
// de HubSpot (`propiedades`, con su catálogo de metadatos) en vez de los
// campos fijos de Zoho -- cada FieldGrid se arma con las claves reales que
// sí tienen datos en los negocios de Oliv (ver SECCIONES más abajo).
//
// "Plan de Pagos" (cuando hay una cotización aceptada en el Cotizador de
// Cuotas -- ver utils/centroAplicacionesDb.js en el backend) va como el
// ÚLTIMO Accordion a propósito, no primero -- pedido explícito del usuario.
//
// Card "Inmueble" (Unidad/Torre/Piso/Parqueadero/Depósito/Cuarto útil) sale
// de la cotización aceptada (`op.cotizacionAceptada`), no de propiedades de
// HubSpot -- es la misma información que muestra Centro Aplicaciones
// Comerciales para esa cotización (`quotes.parking_*`/`deposito_*`/
// `cuarto_util_*`) -- pedido explícito del usuario: "debes mostrar también
// toda la información del inmueble, como sale en Centro Aplicaciones
// Comercial, eso tiene el parqueadero asignado, deposito y cuarto util,
// obviamente si no tiene lo vas a dejar como vacio".
//
// Rediseño 2026-12-03 (mockup "OportunidadDetalleOliv"): cabecera, Vinculados, cifras y tres pestañas con tarjetas en dos
// columnas (los datos son los mismos de antes).
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { BackLink } from '../../components/ui/BackLink.jsx';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { Vinculados } from '../../components/Vinculados.jsx';
import { CabeceraFicha } from '../../components/ui/Ficha.jsx';
import { CargaDetalle, ErrorCarga, RegistroNoEncontrado } from '../../components/estados/index.js';
import { getOportunidadOliv, listPropiedadesMetadataOliv } from '../../api/oliv.js';
import { formatCOP, formatDate, formatDateTime } from '../../utils/format.js';
import { Cifras, DatosLista, EtapaCrm, TarjetaDetalle, iniciales } from '../negocios/PiezasComercial.jsx';
import p from '../../components/ui/Pagina.module.css';
import c from '../negocios/PiezasComercial.module.css';
import { useVistaEnUrl } from '../../hooks/useVistaEnUrl';

// Elegidas a mano revisando qué propiedades de HubSpot vienen pobladas de
// verdad en los negocios reales de Oliv (no solo definidas) -- el resto de
// las ~400 propiedades restantes son en su mayoría métricas internas de
// HubSpot (hs_*) sin valor para negocio.
const PREFERENCIAS_INMUEBLE = ['proyecto_interesado', 'proyecto_de_interes', 'piso_de_preferencia', 'no_de_alcobas_de_interes', 'alcobas', 'uso_previsto_del_inmueble', 'destino_del_inmueble'];
const COTIZACIONES = ['numero_de_cotizaciones_enviadas', 'fecha_ultima_cotizacion_enviada', 'fecha_ultima_cotizacion_aceptada', 'ultima_unidad_cotizada', 'unidad_separada_48_horas', 'url_ultima_cotizacion'];
const DOCUMENTOS_Y_NEGOCIACION = [
  'dealtype', 'descuento_especial', 'deal_currency_code', 'comprobante_separacion', 'closed_lost_reason', 'aed_lost_reason_comment', 'razon_de_no_interes', 'segundo_propietario',
  'comentarios_de_perfilamiento', 'comentarios_perfilamiento',
  'plano_acotado', 'especificaciones_oliv_cartagena', 'carta_normatividad_turistica', 'cotizacion', 'anexo_parqueadero', 'carta_remisora', 'cartilla_de_negocios_fiduciarios',
];

function esUrl(value) {
  return typeof value === 'string' && /^https?:\/\//i.test(value);
}

function valorCampo(tipo, value) {
  if (tipo === 'date') return formatDate(value);
  if (tipo === 'datetime') return formatDateTime(value);
  if (tipo === 'number') {
    const n = Number(value);
    return isNaN(n) ? value : n.toLocaleString('es-CO');
  }
  return String(value);
}

// Filas "etiqueta — valor" de las propiedades de HubSpot elegidas (solo las que traen dato); los enlaces van como "Ver documento".
function filasPropiedades(campos, propiedades, metadata) {
  return campos
    .map((key) => [key, propiedades[key]])
    .filter(([, v]) => v != null && v !== '')
    .map(([key, value]) => [
      metadata[key]?.label ?? key,
      esUrl(value) ? (
        <a href={value} target="_blank" rel="noreferrer" className={c.enlace}>Ver documento</a>
      ) : (
        valorCampo(metadata[key]?.tipo, value)
      ),
    ]);
}

// Información financiera de la cotización aceptada: renglones con resta en rojo y el total con raya gruesa.
function InformacionFinanciera({ fin }) {
  const filas = [
    ['Valor apartamento', formatCOP(fin.valorApartamento)],
    fin.descuento && [
      `Descuento ${fin.descuento.tipo ?? ''}${fin.descuento.modo === 'montoFijo' ? ' (Fijo)' : fin.descuento.porcentaje != null ? ` (${fin.descuento.porcentaje} %)` : ''}`.replace(/\s+/g, ' ').trim(),
      <span className={c.textoPeligro}>− {formatCOP(fin.descuento.monto)}</span>,
    ],
    fin.valorParqueadero != null && ['Valor parqueadero', formatCOP(fin.valorParqueadero)],
    fin.valorDeposito != null && ['Valor depósito', formatCOP(fin.valorDeposito)],
    fin.valorCuartoUtil != null && ['Valor cuarto útil', formatCOP(fin.valorCuartoUtil)],
    fin.bonoAplicado != null && ['Bono aplicado', <span className={c.textoPeligro}>− {formatCOP(fin.bonoAplicado)}</span>],
    ...(fin.adicionales ?? []).map((a) => [a.nombre, `+ ${formatCOP(a.monto)}`]),
  ].filter(Boolean);
  return (
    <TarjetaDetalle titulo="Información financiera">
      <table className={c.tabla}>
        <tbody>
          {filas.map(([label, valor], i) => (
            <tr key={i}>
              <td>{label}</td>
              <td className={c.num}>{valor}</td>
            </tr>
          ))}
          <tr className={c.filaTotal}>
            <td className={c.fuerte}>Valor total</td>
            <td className={`${c.num} ${c.fuerte}`}>{formatCOP(fin.valorTotal)}</td>
          </tr>
        </tbody>
      </table>
    </TarjetaDetalle>
  );
}

function PlanDePagos({ cotizacion }) {
  if (!cotizacion?.planDePago) {
    return (
      <TarjetaDetalle titulo="Plan de pagos">
        <p className={`${c.tarjetaCuerpo} ${c.vacio}`}>Sin cotización aceptada: todavía no hay plan de pagos.</p>
      </TarjetaDetalle>
    );
  }
  return (
    <TarjetaDetalle titulo="Plan de pagos" pie={`Cotización aceptada · Unidad ${cotizacion.unitCode} · ${formatDateTime(cotizacion.createdAt)}`}>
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
    </TarjetaDetalle>
  );
}

export function OlivOportunidadDetallePage() {
  const { id } = useParams();
  const [tab, setTab] = useVistaEnUrl(['resumen', 'cotizaciones', 'documentos'], 'resumen');
  const [op, setOp] = useState(null);
  const [metadata, setMetadata] = useState({});
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    setCargando(true);
    setError(null);
    Promise.all([getOportunidadOliv(id), listPropiedadesMetadataOliv()])
      .then(([opRes, metaRes]) => {
        setOp(opRes.data);
        const map = {};
        metaRes.data.forEach((m) => { map[m.name] = m; });
        setMetadata(map);
      })
      .catch((err) => setError(err))
      .finally(() => setCargando(false));
  }, [id, intento]);

  if (cargando) return <CargaDetalle />;
  if (error?.status === 404 || error?.status === 400 || (!error && !op)) {
    return <RegistroNoEncontrado titulo="Esta oportunidad no existe o fue eliminada" volverA="/oliv/oportunidades" textoVolver="Volver a Oportunidades" />;
  }
  if (error) return <ErrorCarga titulo="No se pudo cargar la oportunidad." mensaje={error.message} onReintentar={() => setIntento((i) => i + 1)} />;

  const propiedades = op.propiedades ?? {};
  const cot = op.cotizacionAceptada;
  const unidadNota = [cot?.unitTower && `Torre ${cot.unitTower}`, cot?.unitFloor != null && `piso ${cot.unitFloor}`].filter(Boolean).join(' · ');
  const ultimaAceptada = propiedades.fecha_ultima_cotizacion_aceptada;

  return (
    <div className={p.page}>
      <BackLink to="/oliv/oportunidades">Oportunidades</BackLink>

      <CabeceraFicha
        iniciales={iniciales(op.nombreContacto || op.dealName)}
        titulo={op.dealName || op.nombreContacto}
        pildora={<EtapaCrm stage={op.stage} />}
        meta={[op.nombreContacto, op.proyecto, op.referenciaRecaudo && `Ref. ${op.referenciaRecaudo}`, op.ultimoSyncEn && `Sincronizada el ${formatDateTime(op.ultimoSyncEn)}`].filter(Boolean).join(' · ')}
      />

      <Vinculados proyecto="oliv" tipo="oportunidad" id={id} />

      <Cifras
        etiqueta="Cifras de la oportunidad"
        items={[
          { label: 'Monto', valor: op.amount != null ? formatCOP(op.amount) : 'Sin definir', nota: 'Valor del negocio en HubSpot' },
          { label: 'Unidad', valor: cot?.unitCode || '—', nota: unidadNota || 'Sin cotización aceptada' },
          { label: 'Cotizaciones enviadas', valor: propiedades.numero_de_cotizaciones_enviadas ?? '—', nota: ultimaAceptada ? `La última, aceptada el ${valorCampo(metadata.fecha_ultima_cotizacion_aceptada?.tipo, ultimaAceptada)}` : null },
        ]}
      />

      <div className={c.pestanasLinea}>
      <Tabs
        ariaLabel="Secciones de la oportunidad"
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'resumen', label: 'Resumen' },
          { key: 'cotizaciones', label: 'Cotizaciones y pagos' },
          { key: 'documentos', label: 'Documentos y negociación' },
        ]}
      />
      </div>

      {tab === 'resumen' && (
        <div className={c.columnas}>
          <div className={c.columna}>
            <TarjetaDetalle titulo="Información general">
              <DatosLista
                filas={[
                  ['Contacto', op.nombreContacto],
                  ['Email', op.email && <a href={`mailto:${op.email}`} className={c.enlace}>{op.email}</a>],
                  ['Teléfono', op.telefono && <a href={`tel:${op.telefono}`} className={c.enlace}>{op.telefono}</a>],
                  ['Proyecto', op.proyecto],
                  ['Referencia de recaudo', op.referenciaRecaudo && <span className={c.ref}>{op.referenciaRecaudo}</span>],
                  ['Tipo de identificación', propiedades.contacto?.identification_type],
                  ['Identificación', propiedades.contacto?.identification_number],
                  ['País de residencia', propiedades.contacto?.paisdropdown],
                  ['Departamento de residencia', propiedades.contacto?.departamento_de_colombia],
                  ['Ciudad de residencia', propiedades.ciudad_de_residencia],
                  ['País de ciudadanía', propiedades.pais_de_ciudadania],
                  ['Nacionalidad', propiedades.nacionalidad],
                  ['Residencia', propiedades.residencia],
                  ['Método de contacto preferido', propiedades.metodo_de_contacto_preferido],
                ]}
              />
            </TarjetaDetalle>
          </div>
          <div className={c.columna}>
            <TarjetaDetalle titulo="Inmueble">
              {cot ? (
                <DatosLista
                  filas={[
                    ['Unidad', cot.unitCode],
                    ['Torre', cot.unitTower],
                    ['Piso', cot.unitFloor],
                    ['Parqueadero asignado', cot.parqueadero?.nombre || '—'],
                    ['Depósito', cot.deposito?.nombre || '—'],
                    ['Cuarto útil', cot.cuartoUtil?.nombre || '—'],
                  ]}
                />
              ) : (
                <p className={`${c.tarjetaCuerpo} ${c.vacio}`}>Sin cotización aceptada.</p>
              )}
            </TarjetaDetalle>
            <TarjetaDetalle titulo="Preferencias del inmueble">
              <DatosLista filas={filasPropiedades(PREFERENCIAS_INMUEBLE, propiedades, metadata)} vacio="Sin datos disponibles." />
            </TarjetaDetalle>
          </div>
        </div>
      )}

      {tab === 'cotizaciones' && (
        <div className={c.columnas}>
          <div className={c.columna}>
            {cot?.informacionFinanciera && <InformacionFinanciera fin={cot.informacionFinanciera} />}
            <PlanDePagos cotizacion={cot} />
          </div>
          <div className={c.columna}>
            <TarjetaDetalle titulo="Cotizaciones">
              <DatosLista filas={filasPropiedades(COTIZACIONES, propiedades, metadata)} vacio="Sin datos disponibles." />
            </TarjetaDetalle>
          </div>
        </div>
      )}

      {tab === 'documentos' && (
        <TarjetaDetalle titulo="Documentos y negociación">
          <DatosLista filas={filasPropiedades(DOCUMENTOS_Y_NEGOCIACION, propiedades, metadata)} vacio="Sin datos disponibles." />
        </TarjetaDetalle>
      )}
    </div>
  );
}
