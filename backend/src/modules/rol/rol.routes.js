// Montado en /roles (ver routes/index.js). Ya no requireAdmin puro --
// gateado por el modulo 'accesos-roles' (puerto de HRMS, 2026-09-18, mismo
// pedido explicito del usuario que /usuarios). ADMIN sigue pasando siempre
// (tienePermiso hace bypass). Quien tenga este modulo puede editar los
// permisos de CUALQUIER rol, incluido el suyo -- ver la nota de
// auto-escalacion en config/modulos.js#MODULOS_VALIDOS.
const express = require('express');
const validate = require('../../middlewares/validate');
const { requireAuth, requireModulo } = require('../../middlewares/auth');
const controller = require('./rol.controller');
const { createSchema, updateSchema } = require('./rol.schema');

// Con PORTAL_AUTH=required los usuarios y roles se administran SOLO desde el portal (modules/portalAdmin): estas escrituras
// quedan cerradas para no tener una puerta paralela.
const administraPortal = (req, res, next) =>
  require('../../utils/portalAuth').modo() === 'required'
    ? next(new (require('../../utils/ApiError'))(410, 'Los usuarios y roles de esta aplicación se administran en el portal AED (Administración > Aplicaciones).'))
    : next();
const router = express.Router();

// Ruta estatica ANTES de "/:id" -- ver la regla critica de orden de rutas.
router.get('/funcionalidades-disponibles', requireAuth, requireModulo('accesos-roles'), controller.funcionalidadesDisponibles);

router.get('/', requireAuth, requireModulo('accesos-roles'), controller.list);
router.post('/', administraPortal, requireAuth, requireModulo('accesos-roles'), validate(createSchema, 'body'), controller.create);
router.put('/:id', administraPortal, requireAuth, requireModulo('accesos-roles'), validate(updateSchema, 'body'), controller.update);
router.delete('/:id', administraPortal, requireAuth, requireModulo('accesos-roles'), controller.remove);

module.exports = router;
