// Lecturas de Configuracion > Sincronizacion (backend modules/sync/sync.service.js). Vive en la feature para no tocar api/.
import client from '../../api/client';
import { toQuery } from '../../api/toQuery.js';

// Estado guardado de cada fuente del proyecto ('baia' | 'oliv').
export function getFuentesSync(proyecto) {
  return client.get(`/sync/fuentes${toQuery({ proyecto })}`);
}

// Historial de corridas del proyecto, paginado ({ data, meta: { page, pageSize, total } }).
export function getHistorialSync(proyecto, page, pageSize) {
  return client.get(`/sync/historial${toQuery({ proyecto, page, pageSize })}`);
}
