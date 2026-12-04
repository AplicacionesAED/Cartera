// Lecturas de la pantalla Configuracion > Sincronizacion (rediseño 2026-12-03): el estado guardado de cada fuente de datos y el
// historial de corridas. Solo lectura. El estado EN VIVO de cada sincronizacion (en curso, progreso, resultado de la ultima corrida
// desde que arranco el servidor) sigue en el /sync/status de cada modulo; aqui va lo que sobrevive a un reinicio.
//
// Historial: solo hay registro por corrida en `sync_logs` (Zoho Oportunidades) y `oliv_sync_logs` (HubSpot Oportunidades), mas las
// cargas de Excel de la fiduciaria (`encargos_fiduciarios`, `oliv_encargos`: cada fila es una carga). Inmuebles, otrosies, planes
// de pago y la reconstruccion de negocios no guardan sus corridas (viven en memoria): de esas solo se sabe la ultima fecha que
// dejaron en sus tablas.
const sequelize = require('../../config/db');
const ApiError = require('../../utils/ApiError');

const PROYECTOS = ['baia', 'oliv'];

function validarProyecto(proyecto) {
  if (!PROYECTOS.includes(proyecto)) throw new ApiError(400, 'Proyecto no válido: usa baia u oliv');
}

async function una(sql, bind = []) {
  const [filas] = await sequelize.query(sql, { bind });
  return filas[0] ?? null;
}

const n = (valor) => (valor == null ? 0 : Number(valor));

function mapLog(fila) {
  if (!fila) return null;
  return {
    status: fila.status,
    iniciadoEn: fila.iniciado_en,
    finalizadoEn: fila.finalizado_en,
    registrosSync: fila.registros_sync,
    errorMsg: fila.error_msg,
  };
}

// Ultima carga de Excel de la fiduciaria del proyecto, con cuantas filas trae.
async function ultimaCargaFiducia(proyecto) {
  if (proyecto === 'baia') {
    const fila = await una(
      `SELECT e.id, e.archivo_nombre, e.creado_en, e.email_fecha, (e.email_id IS NOT NULL) AS automatica,
              (SELECT COALESCE(SUM(h.total_filas), 0) FROM hojas_fiduciarias h WHERE h.encarg_id = e.id) AS filas,
              (SELECT COUNT(*) FROM encargos_fiduciarios) AS total
         FROM encargos_fiduciarios e
        ORDER BY e.creado_en DESC
        LIMIT 1`
    );
    if (!fila) return null;
    return { archivo: fila.archivo_nombre, cargadoEn: fila.creado_en, fechaCorreo: fila.email_fecha, automatica: fila.automatica, filas: n(fila.filas), totalCargas: n(fila.total) };
  }
  const fila = await una(
    `SELECT e.id, e.archivo_nombre, e.creado_en, e.fecha,
            (SELECT COUNT(*) FROM oliv_movimientos m WHERE m.encargo_id = e.id) AS filas,
            (SELECT COUNT(*) FROM oliv_encargos) AS total
       FROM oliv_encargos e
      ORDER BY e.creado_en DESC
      LIMIT 1`
  );
  if (!fila) return null;
  return { archivo: fila.archivo_nombre, cargadoEn: fila.creado_en, fechaArchivo: fila.fecha, automatica: false, filas: n(fila.filas), totalCargas: n(fila.total) };
}

// Estado guardado de cada fuente del proyecto.
async function fuentes(proyecto) {
  validarProyecto(proyecto);
  if (proyecto === 'baia') {
    const [ultimoLog, oportunidades, inventario, planes, otrosies, negocios, fiducia] = await Promise.all([
      una('SELECT * FROM sync_logs ORDER BY iniciado_en DESC LIMIT 1'),
      una('SELECT COUNT(*) AS total, MAX(ultimo_sync_en) AS ultimo FROM oportunidades'),
      una('SELECT COUNT(*) AS total, MAX(ultimo_sync_en) AS ultimo FROM inventario_items'),
      una(
        `SELECT COUNT(*) FILTER (WHERE fecha_inicio_plan_pagos IS NOT NULL) AS con_plan,
                COUNT(*) FILTER (WHERE fecha_inicio_plan_pagos IS NOT NULL AND forma_pago IS NULL AND propuesta_pago IS NULL) AS pendientes
           FROM oportunidades`
      ),
      una('SELECT COUNT(*) AS total, MAX(sincronizado_en) AS ultimo FROM baia_kristal_otrosies'),
      una('SELECT COUNT(*) AS total, MAX(creado_en) AS ultimo FROM negocios'),
      ultimaCargaFiducia('baia'),
    ]);
    return {
      oportunidades: { ultimaCorrida: mapLog(ultimoLog), total: n(oportunidades.total), ultimoSyncEn: oportunidades.ultimo },
      inventario: { total: n(inventario.total), ultimoSyncEn: inventario.ultimo },
      planesPago: { conPlan: n(planes.con_plan), pendientes: n(planes.pendientes) },
      otrosies: { total: n(otrosies.total), ultimoSyncEn: otrosies.ultimo },
      negocios: { total: n(negocios.total), reconstruidoEn: negocios.ultimo },
      fiducia,
    };
  }
  const [ultimoLog, oportunidades, inmuebles, fiducia] = await Promise.all([
    una('SELECT * FROM oliv_sync_logs ORDER BY iniciado_en DESC LIMIT 1'),
    una('SELECT COUNT(*) AS total FROM oliv_oportunidades'),
    una('SELECT COUNT(*) AS total, MAX(ultimo_sync_en) AS ultimo FROM oliv_inmuebles'),
    ultimaCargaFiducia('oliv'),
  ]);
  return {
    oportunidades: { ultimaCorrida: mapLog(ultimoLog), total: n(oportunidades.total) },
    inmuebles: { total: n(inmuebles.total), ultimoSyncEn: inmuebles.ultimo },
    fiducia,
  };
}

// Historial de corridas del proyecto, de la mas reciente a la mas vieja: sincronizaciones de oportunidades con el CRM y cargas de
// Excel de la fiduciaria. `fuente`: 'oportunidades' | 'fiducia'; `tipo` (solo cargas): 'automatica' | 'manual'.
async function historial(proyecto, { page = 1, pageSize = 10 } = {}) {
  validarProyecto(proyecto);
  const pagina = Math.max(1, parseInt(page, 10) || 1);
  const tamano = Math.min(50, Math.max(1, parseInt(pageSize, 10) || 10));
  const union =
    proyecto === 'baia'
      ? `SELECT 'oportunidades' AS fuente, id, iniciado_en AS fecha, finalizado_en, status, registros_sync AS registros, error_msg, NULL AS archivo, NULL AS tipo
           FROM sync_logs
         UNION ALL
         SELECT 'fiducia', id, creado_en, NULL, 'success', NULL, NULL, archivo_nombre, CASE WHEN email_id IS NOT NULL THEN 'automatica' ELSE 'manual' END
           FROM encargos_fiduciarios`
      : `SELECT 'oportunidades' AS fuente, id, iniciado_en AS fecha, finalizado_en, status, registros_sync AS registros, error_msg, NULL AS archivo, NULL AS tipo
           FROM oliv_sync_logs
         UNION ALL
         SELECT 'fiducia', id, creado_en, NULL, 'success', NULL, NULL, archivo_nombre, 'manual'
           FROM oliv_encargos`;
  const [total, [filas]] = await Promise.all([
    una(`SELECT COUNT(*) AS total FROM (${union}) t`),
    sequelize.query(`SELECT * FROM (${union}) t ORDER BY fecha DESC, id DESC LIMIT $1 OFFSET $2`, { bind: [tamano, (pagina - 1) * tamano] }),
  ]);
  return {
    filas: filas.map((f) => ({
      id: `${f.fuente}-${f.id}`,
      fuente: f.fuente,
      fecha: f.fecha,
      finalizadoEn: f.finalizado_en,
      status: f.status,
      registros: f.registros,
      errorMsg: f.error_msg,
      archivo: f.archivo,
      tipo: f.tipo,
    })),
    meta: { page: pagina, pageSize: tamano, total: n(total?.total) },
  };
}

module.exports = { fuentes, historial };
