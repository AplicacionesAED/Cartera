const { Op } = require('sequelize');
const ApiError = require('../../utils/ApiError');
const Rol = require('./rol.model');
const Usuario = require('../usuario/usuario.model');
const { PERMISOS_DISPONIBLES } = require('../../utils/permisos');

// total_usuarios y es_admin alimentan la lista de roles (cuantas cuentas tiene
// cada rol, si es el rol de sistema) -- migracion de diseno 2026-10-05.
function _enrich(rol, totalUsuarios = 0) {
  const data = rol.toJSON();
  return { id: data.id, nombre: data.nombre, permisos: data.permisos, es_admin: Boolean(data.es_admin), total_usuarios: totalUsuarios };
}

async function _contarUsuarios(nombre) {
  return Usuario.count({ where: { roles: { [Op.contains]: [nombre] } } });
}

// total_activos (rediseño 2026-12-03): cuantas de esas cuentas estan activas, para la franja de cifras del detalle del rol.
async function list() {
  const roles = await Rol.findAll({ order: [['nombre', 'ASC']] });
  return Promise.all(
    roles.map(async (rol) => {
      const [total, activos] = await Promise.all([
        _contarUsuarios(rol.nombre),
        Usuario.count({ where: { roles: { [Op.contains]: [rol.nombre] }, activo: true } }),
      ]);
      return { ..._enrich(rol, total), total_activos: activos };
    })
  );
}

async function funcionalidadesDisponibles() {
  return PERMISOS_DISPONIBLES;
}

async function create(data) {
  const existente = await Rol.findOne({ where: { nombre: data.nombre } });
  if (existente) throw new ApiError(409, `Ya existe un rol con el nombre "${data.nombre}"`);
  const rol = await Rol.create({ nombre: data.nombre, permisos: data.permisos ?? [] });
  return _enrich(rol, 0);
}

async function update(id, data) {
  const rol = await Rol.findByPk(id);
  if (!rol) throw new ApiError(404, 'Rol no encontrado');

  if (data.nombre !== undefined && data.nombre !== rol.nombre) {
    const existente = await Rol.findOne({ where: { nombre: data.nombre, id: { [Op.ne]: id } } });
    if (existente) throw new ApiError(409, `Ya existe un rol con el nombre "${data.nombre}"`);

    // Usuario.roles guarda nombres de rol, no ids -- al renombrar hay que
    // actualizar el nombre viejo por el nuevo en cada usuario que lo tenga,
    // si no, esos usuarios pierden ese rol en silencio (el acceso de ADMIN
    // especificamente no depende de esto -- ver roles.es_admin en
    // rol.model.js/middlewares/auth.js -- pero el resto de los permisos del
    // rol si).
    const nombreAnterior = rol.nombre;
    const usuarios = await Usuario.findAll({ where: { roles: { [Op.contains]: [nombreAnterior] } } });
    await Promise.all(
      usuarios.map((u) => u.update({ roles: u.roles.map((r) => (r === nombreAnterior ? data.nombre : r)) }))
    );

    rol.nombre = data.nombre;
  }
  if (data.permisos !== undefined) rol.permisos = data.permisos;
  await rol.save();
  return _enrich(rol, await _contarUsuarios(rol.nombre));
}

// Solo roles personalizados y sin cuentas asignadas: borrar uno en uso dejaria a
// esas cuentas con un nombre de rol que ya no otorga nada.
async function remove(id) {
  const rol = await Rol.findByPk(id);
  if (!rol) throw new ApiError(404, 'Rol no encontrado');
  if (rol.es_admin) throw new ApiError(400, 'El rol de administrador no se puede eliminar');
  const total = await _contarUsuarios(rol.nombre);
  if (total > 0) throw new ApiError(400, `El rol tiene ${total} cuenta(s) asignada(s). Quítaselo primero.`);
  await rol.destroy();
}

module.exports = { list, funcionalidadesDisponibles, create, update, remove };
