// Lecturas de Configuracion > Sincronizacion (ver sync.service.js).
const asyncHandler = require('../../utils/asyncHandler');
const { ok } = require('../../utils/ApiResponse');
const service = require('./sync.service');

const fuentes = asyncHandler(async (req, res) => ok(res, await service.fuentes(req.query.proyecto)));

const historial = asyncHandler(async (req, res) => {
  const { filas, meta } = await service.historial(req.query.proyecto, { page: req.query.page, pageSize: req.query.pageSize });
  ok(res, filas, meta);
});

module.exports = { fuentes, historial };
