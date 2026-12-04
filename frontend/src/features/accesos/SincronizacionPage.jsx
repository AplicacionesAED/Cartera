// Puerto de zoho-payment-tracker/frontend/src/pages/Ajustes.jsx -- sección
// "Sincronización de datos" (SubformsBackfillCard).
// Backend: POST/GET /oportunidades/backfill-subforms[/status] (ya existía,
// sin frontend hasta ahora).
//
// Rediseño 2026-12-03 (mockup "Sincronización", unificada): una tarjeta con todas las fuentes de datos del proyecto activo y su
// estado (Zoho u HubSpot y la fiduciaria) y otra con el historial de corridas. Los botones son los mismos controles de cada módulo
// (useSyncControl + SyncModoButton + SyncProgreso, mismos endpoints de inicio y estado). El estado en vivo sale del /sync/status de
// cada módulo; lo que sobrevive a un reinicio del servidor (última corrida guardada, fechas, totales) y el historial salen de
// GET /sync/fuentes y GET /sync/historial (solo lectura).
import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { Building2, CalendarClock, FileSpreadsheet, FileText, Handshake, RefreshCw, Target } from 'lucide-react';
import { AccesosLayout } from '../../components/layout/AccesosLayout.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { SyncProgreso, formatearDuracion } from '../../components/SyncProgreso.jsx';
import { SyncModoButton, MODOS_SYNC_OLIV } from '../../components/SyncModoButton.jsx';
import { useSyncControl, normalizarEstadoRunning, normalizarEstadoLog } from '../../hooks/useSyncControl.js';
import { usePersistentState } from '../../hooks/usePersistentState.js';
import { iniciarSyncOportunidades, getSyncStatusOportunidades, iniciarBackfillSubforms, getBackfillSubformsStatus } from '../../api/oportunidades.js';
import { iniciarSyncInventario, getSyncStatusInventario } from '../../api/inventario.js';
import { iniciarSyncOtrosies, getSyncStatusOtrosies } from '../../api/otrosies.js';
import { iniciarBackfillNegocios, getBackfillStatusNegocios } from '../../api/negocios.js';
import { iniciarSyncOportunidadesOliv, getSyncStatusOportunidadesOliv, iniciarSyncInmueblesOliv, getSyncStatusInmueblesOliv } from '../../api/oliv.js';
import { ErrorCarga, FilaEstado, VacioSinDatos, useConfirmar } from '../../components/estados/index.js';
import { FilasEsqueleto } from './FilasEsqueleto.jsx';
import { getFuentesSync, getHistorialSync } from './syncApi.js';
import { fmtMomento } from './usuarioUtils.js';
import p from '../../components/ui/Pagina.module.css';
import a from '../../components/layout/AccesosLayout.module.css';
import btn from '../../components/ui/Button.module.css';
import s from './Accesos.module.css';

// Mismos modos que la lista de Oportunidades de Baía Kristal.
const MODOS_SYNC_ZOHO = [
  { value: 'cambios', label: 'Sincronizar cambios', descripcion: 'Trae solo lo que cambió en Zoho desde la última sincronización (rápido).' },
  { value: 'todo', label: 'Sincronizar todo', descripcion: 'Vuelve a traer todas las oportunidades que cumplen la regla, con toda su información y su plan de pagos (tarda más).' },
];

const HISTORIAL_POR_PAGINA = 10;
const DIA_MS = 24 * 60 * 60 * 1000;
const num = (v) => Number(v ?? 0).toLocaleString('es-CO');

// "12.3s" (resultado en memoria de las tareas) -> "12 s".
const duracionDeTexto = (texto) => (texto ? formatearDuracion(parseFloat(texto)) : null);
const duracionEntre = (inicio, fin) => (inicio && fin ? formatearDuracion((new Date(fin) - new Date(inicio)) / 1000) : null);

// Estado por antigüedad de una fecha guardada: del último día = al día; si no, "Hace N días".
function estadoPorFecha(fecha) {
  if (!fecha) return { variant: 'neutral', label: 'Sin datos' };
  const dias = Math.floor((Date.now() - new Date(fecha).getTime()) / DIA_MS);
  if (dias < 1) return { variant: 'success', label: 'Al día' };
  return { variant: 'warning', label: dias === 1 ? 'Hace 1 día' : `Hace ${dias} días` };
}

const EN_CURSO = { variant: 'info', label: 'En curso' };
const CON_ERROR = { variant: 'danger', label: 'Con error' };
const CANCELADA = { variant: 'warning', label: 'Cancelada' };

// Estado de una sincronización de forma "log" (oportunidades, otrosíes): { status, iniciadoEn, finalizadoEn, registrosSync, errorMsg }.
function resumenLog(sync, guardado, sustantivo) {
  const e = sync.estado?.status && sync.estado.status !== 'never' ? sync.estado : guardado;
  const estado = sync.corriendo
    ? EN_CURSO
    : e?.status === 'error'
      ? CON_ERROR
      : e?.status === 'cancelled'
        ? CANCELADA
        : e?.status === 'success'
          ? estadoPorFecha(e.finalizadoEn ?? e.iniciadoEn)
          : { variant: 'neutral', label: 'Sin corridas' };
  const duracion = duracionEntre(e?.iniciadoEn, e?.finalizadoEn);
  return {
    estado,
    principal: e?.iniciadoEn ? fmtMomento(e.iniciadoEn) : 'Nunca',
    secundaria: e?.status === 'error' ? (duracion ? `Falló a los ${duracion}` : 'Falló') : e ? `${num(e.registrosSync)} ${sustantivo}${duracion ? ` en ${duracion}` : ''}` : null,
    error: !sync.corriendo && e?.status === 'error' ? e.errorMsg || 'La sincronización falló.' : null,
  };
}

// Estado de una tarea de forma "running" (inventario, negocios, planes): el resultado vive en memoria desde que arrancó el servidor.
function resultadoEnMemoria(sync) {
  const result = sync.estado?.result;
  return result && result.running !== true ? result : null;
}

function FilaFuente({ Icono, titulo, descripcion, resumen, accion, sync, tituloProgreso }) {
  const errorInicio = sync?.errorInicio;
  return (
    <div className={s.fuenteFila}>
      <span className={s.fuenteNombre}>
        <span className={s.fuenteIcono} aria-hidden="true">
          <Icono size={18} strokeWidth={1.75} />
        </span>
        <span>
          <span className={s.fuenteTitulo}>{titulo}</span>
          <span className={s.fuenteDescripcion}>{descripcion}</span>
        </span>
      </span>
      <span>
        <Badge variant={resumen.estado.variant}>{resumen.estado.label}</Badge>
      </span>
      <span className={p.dosLineas}>
        <span>{resumen.principal}</span>
        {resumen.secundaria && <span>{resumen.secundaria}</span>}
      </span>
      <span className={s.fuenteAccion}>{sync?.corriendo ? null : accion}</span>
      {sync?.corriendo && (
        <div className={s.fuenteProgreso}>
          <SyncProgreso progreso={sync.progreso} recibidoEn={sync.recibidoEn} titulo={tituloProgreso} compacto />
        </div>
      )}
      {(errorInicio || resumen.error) && <div className={s.fuenteError}>Error: {errorInicio ? `no se pudo iniciar: ${errorInicio}` : resumen.error}</div>}
    </div>
  );
}

function BotonSync({ onClick, children = 'Sincronizar' }) {
  return (
    <Button variant="secondary" onClick={onClick}>
      <span className={s.botonInterior}>
        <RefreshCw size={14} aria-hidden="true" />
        {children}
      </span>
    </Button>
  );
}

function CabeceraFuentes() {
  return (
    <div className={`${s.fuenteFila} ${s.fuenteCabeza}`} aria-hidden="true">
      <span>Fuente</span>
      <span>Estado</span>
      <span>Última corrida</span>
      <span className={s.alDerecha}>Acción</span>
    </div>
  );
}

// Fiduciaria · Encargos: la última carga de Excel (por correo vía n8n o subida a mano) y el enlace a la pantalla para subir otro.
function FilaFiducia({ fiducia, rutaEncargos }) {
  const resumen = fiducia
    ? {
        estado: estadoPorFecha(fiducia.cargadoEn),
        principal: fmtMomento(fiducia.cargadoEn),
        secundaria: [fiducia.archivo, fiducia.filas > 0 ? `${num(fiducia.filas)} filas` : null, fiducia.automatica ? 'por correo' : null].filter(Boolean).join(' · '),
      }
    : { estado: { variant: 'neutral', label: 'Sin cargas' }, principal: 'Nunca', secundaria: null };
  return (
    <FilaFuente
      Icono={FileSpreadsheet}
      titulo="Fiduciaria · Encargos"
      descripcion="Archivo de la fiduciaria con encargos, hojas y movimientos."
      resumen={resumen}
      accion={
        <Link to={rutaEncargos} className={`${btn.button} ${btn.secondary} ${s.enlaceBoton}`}>
          Cargar archivo
        </Link>
      }
    />
  );
}

function FuentesBaia({ fuentes, onCambio }) {
  const confirmar = useConfirmar();
  const [modo, setModo] = usePersistentState('oportunidades:sync-modo', 'cambios');
  const alTerminar = () => onCambio();
  const oportunidades = useSyncControl({ iniciar: () => iniciarSyncOportunidades(modo === 'todo'), obtener: getSyncStatusOportunidades, normalizar: normalizarEstadoLog, alTerminar });
  const inventario = useSyncControl({ iniciar: iniciarSyncInventario, obtener: getSyncStatusInventario, normalizar: normalizarEstadoRunning, alTerminar });
  const planes = useSyncControl({ iniciar: () => iniciarBackfillSubforms(false), obtener: getBackfillSubformsStatus, normalizar: normalizarEstadoRunning, alTerminar });
  const otrosies = useSyncControl({ iniciar: iniciarSyncOtrosies, obtener: getSyncStatusOtrosies, normalizar: normalizarEstadoLog, alTerminar });
  const negocios = useSyncControl({ iniciar: iniciarBackfillNegocios, obtener: getBackfillStatusNegocios, normalizar: normalizarEstadoRunning, alTerminar });

  // Inmuebles
  const rInv = resultadoEnMemoria(inventario);
  const resumenInventario = {
    estado: inventario.corriendo ? EN_CURSO : rInv?.cancelada ? CANCELADA : rInv && !rInv.ok ? CON_ERROR : estadoPorFecha(fuentes?.inventario.ultimoSyncEn),
    principal: fmtMomento(fuentes?.inventario.ultimoSyncEn) ?? 'Nunca',
    secundaria: rInv?.ok ? `${num(rInv.saved ?? rInv.total)} inmuebles en ${duracionDeTexto(rInv.elapsed)}` : `${num(fuentes?.inventario.total)} inmuebles`,
    error: !inventario.corriendo && rInv && !rInv.ok && !rInv.cancelada ? rInv.error : null,
  };

  // Plan de pagos (solo trae lo pendiente)
  const rPlan = resultadoEnMemoria(planes);
  const pendientes = fuentes?.planesPago.pendientes ?? 0;
  const resumenPlanes = {
    estado: planes.corriendo
      ? EN_CURSO
      : rPlan && !rPlan.ok && !rPlan.cancelada
        ? CON_ERROR
        : pendientes > 0
          ? { variant: 'warning', label: `${num(pendientes)} pendientes` }
          : { variant: 'success', label: 'Al día' },
    principal: `${num(fuentes?.planesPago.conPlan)} con plan`,
    secundaria: rPlan?.ok ? `Última: ${num(rPlan.actualizadas)} de ${num(rPlan.total)} en ${duracionDeTexto(rPlan.elapsed)}` : 'Solo trae lo pendiente',
    error: !planes.corriendo && rPlan && !rPlan.ok && !rPlan.cancelada ? rPlan.error : null,
  };

  // Otrosíes: la última corrida vive en memoria; sin ella, la fecha del último otrosí sincronizado.
  const resumenOtrosies =
    otrosies.estado?.status && otrosies.estado.status !== 'never'
      ? resumenLog(otrosies, null, 'otrosíes')
      : {
          estado: otrosies.corriendo ? EN_CURSO : estadoPorFecha(fuentes?.otrosies.ultimoSyncEn),
          principal: fmtMomento(fuentes?.otrosies.ultimoSyncEn) ?? 'Nunca',
          secundaria: `${num(fuentes?.otrosies.total)} otrosíes`,
        };

  // Negocios: se reconstruyen desde las hojas; si llegó un Excel después de la última reconstrucción, quedan pendientes.
  const rNeg = resultadoEnMemoria(negocios);
  const reconstruidoEn = fuentes?.negocios.reconstruidoEn;
  const excelMasNuevo = fuentes?.fiducia?.cargadoEn && reconstruidoEn && new Date(fuentes.fiducia.cargadoEn) > new Date(reconstruidoEn);
  const resumenNegocios = {
    estado: negocios.corriendo
      ? EN_CURSO
      : rNeg && !rNeg.ok && !rNeg.cancelada
        ? CON_ERROR
        : rNeg?.cancelada
          ? CANCELADA
          : excelMasNuevo
            ? { variant: 'warning', label: 'Pendiente' }
            : reconstruidoEn
              ? { variant: 'success', label: 'Al día' }
              : { variant: 'neutral', label: 'Sin datos' },
    principal: fmtMomento(reconstruidoEn) ?? 'Nunca',
    secundaria: rNeg?.ok ? `${num(rNeg.negocios)} negocios en ${duracionDeTexto(rNeg.elapsed)}` : `${num(fuentes?.negocios.total)} negocios${excelMasNuevo ? ' · hay un Excel más nuevo' : ''}`,
    error: !negocios.corriendo && rNeg && !rNeg.ok && !rNeg.cancelada ? rNeg.error : null,
  };

  async function reconstruir() {
    const ok = await confirmar({
      titulo: '¿Reconstruir los negocios?',
      texto: 'Se vuelven a armar todos los negocios, compradores y movimientos de Baía Kristal a partir de los Excel cargados. Tarda unos minutos.',
      boton: 'Reconstruir',
      tono: 'normal',
    });
    if (ok) negocios.ejecutar();
  }

  return (
    <div className={s.fuentes}>
      <CabeceraFuentes />
      <FilaFuente
        Icono={Target}
        titulo="Zoho · Oportunidades"
        descripcion="Oportunidades, compradores y negocios del CRM."
        resumen={resumenLog(oportunidades, fuentes?.oportunidades.ultimaCorrida, 'cambios')}
        sync={oportunidades}
        tituloProgreso="Sincronizando oportunidades…"
        accion={<SyncModoButton opciones={MODOS_SYNC_ZOHO} modo={modo} onModo={setModo} onEjecutar={() => oportunidades.ejecutar()} />}
      />
      <FilaFuente
        Icono={Building2}
        titulo="Zoho · Inmuebles"
        descripcion="Inventario: torres, pisos, categorías y estado de venta."
        resumen={resumenInventario}
        sync={inventario}
        tituloProgreso="Sincronizando inmuebles…"
        accion={<BotonSync onClick={inventario.ejecutar} />}
      />
      <FilaFuente
        Icono={CalendarClock}
        titulo="Zoho · Plan de pagos"
        descripcion="Forma y propuesta de pago de las oportunidades que aún no lo tienen guardado."
        resumen={resumenPlanes}
        sync={planes}
        tituloProgreso="Trayendo planes de pago…"
        accion={<BotonSync onClick={planes.ejecutar}>Traer los que faltan</BotonSync>}
      />
      <FilaFuente
        Icono={FileText}
        titulo="Zoho · Otrosíes"
        descripcion="Otrosíes y sus documentos adjuntos."
        resumen={resumenOtrosies}
        sync={otrosies}
        tituloProgreso="Sincronizando otrosíes…"
        accion={<BotonSync onClick={otrosies.ejecutar}>{resumenOtrosies.error ? 'Reintentar' : 'Sincronizar'}</BotonSync>}
      />
      <FilaFiducia fiducia={fuentes?.fiducia} rutaEncargos="/fiducia" />
      <FilaFuente
        Icono={Handshake}
        titulo="Fiduciaria · Negocios"
        descripcion="Reconstruye los negocios a partir de los encargos cargados."
        resumen={resumenNegocios}
        sync={negocios}
        tituloProgreso="Reconstruyendo negocios…"
        accion={<BotonSync onClick={reconstruir}>Reconstruir</BotonSync>}
      />
    </div>
  );
}

function FuentesOliv({ fuentes, onCambio }) {
  const [modoOportunidades, setModoOportunidades] = usePersistentState('oliv-oportunidades:sync-modo', 'cambios');
  const [modoInmuebles, setModoInmuebles] = usePersistentState('oliv-inmuebles:sync-modo', 'cambios');
  const alTerminar = () => onCambio();
  const oportunidades = useSyncControl({
    iniciar: () => iniciarSyncOportunidadesOliv(modoOportunidades === 'todo'),
    obtener: getSyncStatusOportunidadesOliv,
    normalizar: normalizarEstadoLog,
    alTerminar,
  });
  const inmuebles = useSyncControl({
    iniciar: () => iniciarSyncInmueblesOliv(modoInmuebles === 'todo'),
    obtener: getSyncStatusInmueblesOliv,
    normalizar: normalizarEstadoRunning,
    alTerminar,
  });

  const rInm = resultadoEnMemoria(inmuebles);
  const resumenInmuebles = {
    estado: inmuebles.corriendo ? EN_CURSO : rInm?.cancelada ? CANCELADA : rInm && !rInm.ok ? CON_ERROR : estadoPorFecha(fuentes?.inmuebles.ultimoSyncEn),
    principal: fmtMomento(fuentes?.inmuebles.ultimoSyncEn) ?? 'Nunca',
    secundaria: rInm?.ok
      ? `${rInm.modo === 'todo' ? 'Completa' : 'Cambios'} · ${num(rInm.saved ?? rInm.total)} inmuebles en ${duracionDeTexto(rInm.elapsed)}`
      : `${num(fuentes?.inmuebles.total)} inmuebles`,
    error: !inmuebles.corriendo && rInm && !rInm.ok && !rInm.cancelada ? rInm.error : null,
  };

  return (
    <div className={s.fuentes}>
      <CabeceraFuentes />
      <FilaFuente
        Icono={Target}
        titulo="HubSpot · Oportunidades"
        descripcion="Negocios del CRM de Oliv con sus compradores."
        resumen={resumenLog(oportunidades, fuentes?.oportunidades.ultimaCorrida, 'cambios')}
        sync={oportunidades}
        tituloProgreso="Sincronizando oportunidades…"
        accion={<SyncModoButton opciones={MODOS_SYNC_OLIV} modo={modoOportunidades} onModo={setModoOportunidades} onEjecutar={() => oportunidades.ejecutar()} />}
      />
      <FilaFuente
        Icono={Building2}
        titulo="HubSpot · Inmuebles"
        descripcion="Unidades de Oliv: torre, tipo y estado de venta."
        resumen={resumenInmuebles}
        sync={inmuebles}
        tituloProgreso="Sincronizando inmuebles…"
        accion={<SyncModoButton opciones={MODOS_SYNC_OLIV} modo={modoInmuebles} onModo={setModoInmuebles} onEjecutar={() => inmuebles.ejecutar()} />}
      />
      <FilaFiducia fiducia={fuentes?.fiducia} rutaEncargos="/oliv/encargos" />
    </div>
  );
}

const RESULTADO = {
  success: ['success', 'Correcta'],
  error: ['danger', 'Con error'],
  cancelled: ['warning', 'Cancelada'],
  running: ['info', 'En curso'],
};

function HistorialCorridas({ proyecto, version }) {
  const [page, setPage] = useState(1);
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);
  const crm = proyecto === 'oliv' ? 'HubSpot' : 'Zoho';

  const cargar = useCallback(() => {
    setError(null);
    getHistorialSync(proyecto, page, HISTORIAL_POR_PAGINA)
      .then((res) => setDatos(res))
      .catch((err) => setError(err.message));
  }, [proyecto, page]);

  useEffect(() => {
    cargar();
  }, [cargar, version]);

  useEffect(() => {
    setPage(1);
    setDatos(null);
  }, [proyecto]);

  const filas = datos?.data ?? [];
  return (
    <section className={p.lista} aria-label="Últimas corridas">
      <div className={p.listaCabeza}>
        <div className={a.cabeceraTexto}>
          <h2 className={a.seccionTitulo}>Últimas corridas</h2>
          <p className={a.seccionAyuda}>
            Registro de cada sincronización de oportunidades con {crm}, automática o manual, y de cada Excel de la fiduciaria. Las demás fuentes no
            guardan sus corridas: su última fecha está arriba.
          </p>
        </div>
      </div>
      <div className={p.tableWrap} aria-busy={!datos && !error}>
        <table className={p.table}>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Fuente</th>
              <th>Tipo</th>
              <th>Resultado</th>
              <th className={p.num}>Duración</th>
            </tr>
          </thead>
          <tbody>
            {error ? (
              <FilaEstado columnas={5}>
                <ErrorCarga titulo="No se pudo cargar el historial de corridas." mensaje={error} onReintentar={cargar} />
              </FilaEstado>
            ) : !datos ? (
              <FilasEsqueleto columnas={5} filas={5} />
            ) : filas.length === 0 ? (
              <FilaEstado columnas={5}>
                <VacioSinDatos titulo="Todavía no hay corridas" texto="Cuando se sincronice o se cargue un Excel, aparecerá aquí." icono="bandeja" />
              </FilaEstado>
            ) : (
              filas.map((f) => {
                const esFiducia = f.fuente === 'fiducia';
                const enCurso = f.status === 'running' && !f.finalizadoEn;
                const [variant, etiqueta] = esFiducia ? ['success', 'Cargado'] : (RESULTADO[enCurso ? 'running' : f.status] ?? ['neutral', f.status]);
                return (
                  <tr key={f.id}>
                    <td className={p.nowrap}>{fmtMomento(f.fecha)}</td>
                    <td>
                      <span className={p.dosLineas}>
                        <span>{esFiducia ? 'Fiduciaria · Encargos' : `${crm} · Oportunidades`}</span>
                        {esFiducia && f.archivo && <span>{f.archivo}</span>}
                        {!esFiducia && <span>{f.status === 'error' && f.errorMsg ? f.errorMsg : `${num(f.registros)} cambios`}</span>}
                      </span>
                    </td>
                    <td className={p.nowrap}>{esFiducia ? (f.tipo === 'automatica' ? 'Carga por correo' : 'Carga manual') : 'Sincronización'}</td>
                    <td>
                      <Badge variant={variant}>{etiqueta}</Badge>
                    </td>
                    <td className={`${p.num} ${p.nowrap}`}>{esFiducia ? '—' : (duracionEntre(f.fecha, f.finalizadoEn) ?? '—')}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {datos && !error && filas.length > 0 && (
        <Pagination page={datos.meta.page} pageSize={datos.meta.pageSize} total={datos.meta.total} onPageChange={setPage} sustantivo="corridas" singular="corrida" />
      )}
    </section>
  );
}

export function SincronizacionPage() {
  const { proyecto = 'baia' } = useOutletContext() ?? {};
  const [fuentes, setFuentes] = useState(null);
  const [error, setError] = useState(null);
  const [version, setVersion] = useState(0);
  const esOliv = proyecto === 'oliv';

  const cargar = useCallback(() => {
    setError(null);
    getFuentesSync(proyecto)
      .then((res) => setFuentes({ proyecto, ...res.data }))
      .catch((err) => setError(err.message));
  }, [proyecto]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Al terminar una corrida: se releen las fuentes y el historial.
  const onCambio = useCallback(() => {
    cargar();
    setVersion((v) => v + 1);
  }, [cargar]);

  const datos = fuentes?.proyecto === proyecto ? fuentes : null;

  return (
    <AccesosLayout>
      <section className={p.lista} aria-label="Fuentes de datos">
        <div className={p.listaCabeza}>
          <div className={a.cabeceraTexto}>
            <h2 className={a.seccionTitulo}>Fuentes de datos de {esOliv ? 'Oliv' : 'Baía Kristal'}</h2>
            <p className={a.seccionAyuda}>
              Cartera no crea registros: todo viene de {esOliv ? 'HubSpot' : 'Zoho CRM'} y de los archivos de la fiduciaria. Cada fuente se actualiza sola; usa
              Sincronizar si necesitas los cambios de inmediato.
            </p>
          </div>
        </div>
        {error ? (
          <ErrorCarga titulo="No se pudo cargar el estado de las fuentes." mensaje={error} onReintentar={cargar} />
        ) : !datos ? (
          <table className={p.table} aria-busy="true">
            <tbody>
              <FilasEsqueleto columnas={4} filas={esOliv ? 3 : 6} />
            </tbody>
          </table>
        ) : esOliv ? (
          <FuentesOliv key="oliv" fuentes={datos} onCambio={onCambio} />
        ) : (
          <FuentesBaia key="baia" fuentes={datos} onCambio={onCambio} />
        )}
      </section>

      <HistorialCorridas proyecto={proyecto} version={version} />
    </AccesosLayout>
  );
}
