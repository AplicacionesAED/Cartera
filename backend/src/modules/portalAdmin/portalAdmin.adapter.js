// Adaptador de Cartera para la administracion desde el portal (contrato en Plataforma AED/docs/ADMIN-CENTRALIZADA.md).
// Cartera: varios roles por persona (`usuarios.roles`, nombres de la tabla `roles`), permisos = claves de modulo
// (config/modulos.js), sin campos propios ni funcionalidades por persona. La contraseña de Cartera ya no se usa (el ingreso
// es por el portal): a quien se crea aqui se le guarda una aleatoria que nadie conoce.
const crypto = require('crypto');
const { Op } = require('sequelize');
const ApiError = require('../../utils/ApiError');
const { hashPassword } = require('../../utils/security');
const { PERMISOS_DISPONIBLES } = require('../../utils/permisos');
const Usuario = require('../usuario/usuario.model');
const AuditoriaUsuario = require('../usuario/auditoriaUsuario.model');
const Rol = require('../rol/rol.model');

// Mismos nombres y grupos que el menu (frontend/src/components/layout/AppShell.jsx).
const ETIQUETAS = {
  oportunidades: ['Oportunidades', 'Baía Kristal'], negocios: ['Negocios', 'Baía Kristal'], inventario: ['Inmuebles', 'Baía Kristal'],
  encargos: ['Encargos', 'Baía Kristal'], movimientos: ['Movimientos', 'Baía Kristal'], resumen: ['Resumen', 'Baía Kristal'],
  dashboard: ['Dashboard', 'Baía Kristal'], 'cartera-mora': ['Cartera', 'Baía Kristal'], otrosies: ['Otrosíes', 'Baía Kristal'],
  'oliv-oportunidades': ['Oportunidades', 'Oliv'], 'oliv-negocios': ['Negocios', 'Oliv'], 'oliv-inmuebles': ['Inmuebles', 'Oliv'],
  'oliv-encargos': ['Encargos', 'Oliv'], 'oliv-movimientos': ['Movimientos', 'Oliv'], 'oliv-resumen': ['Resumen', 'Oliv'],
  'oliv-dashboard': ['Dashboard', 'Oliv'], 'oliv-cartera-mora': ['Cartera', 'Oliv'],
  'accesos-usuarios': ['Accesos: usuarios', 'Configuración'], 'accesos-roles': ['Accesos: roles', 'Configuración'],
};

async function auditar(actor, usuario, accion, detalle) {
  try {
    await AuditoriaUsuario.create({
      actor_id: null, usuario_id: usuario?.id ?? null, accion, detalle: { ...detalle, viaPortal: true },
      actor_nombre: 'Portal AED', actor_email: actor?.email ?? null, usuario_nombre: usuario?.nombre ?? null, usuario_email: usuario?.email ?? null,
    });
  } catch (err) {
    console.error('No se pudo registrar auditoria de usuario (portal)', err); // eslint-disable-line no-console
  }
}

const contar = (nombre) => Usuario.count({ where: { roles: { [Op.contains]: [nombre] } } });

async function validarRoles(roles) {
  const existentes = await Rol.findAll({ where: { nombre: roles }, attributes: ['nombre'] });
  const faltan = roles.filter((r) => !existentes.some((e) => e.nombre === r));
  if (faltan.length) throw new ApiError(400, `Roles inexistentes en Cartera: ${faltan.join(', ')}`);
}

function validarPermisos(permisos) {
  const invalidos = permisos.filter((p) => !PERMISOS_DISPONIBLES.includes(p));
  if (invalidos.length) throw new ApiError(400, `Funcionalidades inexistentes en Cartera: ${invalidos.join(', ')}`);
}

async function esquema() {
  const roles = await Rol.findAll({ order: [['nombre', 'ASC']] });
  return {
    rolMultiple: true,
    funcionalidadesPorPersona: false,
    rolCampos: [],
    usuarioCampos: [],
    funcionalidades: PERMISOS_DISPONIBLES.map((clave) => ({ clave, nombre: ETIQUETAS[clave]?.[0] ?? clave, grupo: ETIQUETAS[clave]?.[1] ?? null })),
    roles: await Promise.all(roles.map(async (r) => ({ nombre: r.nombre, es_admin: Boolean(r.es_admin), permisos: r.permisos ?? [], campos: {}, total_usuarios: await contar(r.nombre) }))),
  };
}

const publico = (u) => ({ email: u.email, nombre: u.nombre, activo: u.activo, roles: u.roles ?? [], campos: {}, funcionalidades_adicionales: [] });

async function listarUsuarios() {
  return (await Usuario.findAll({ order: [['nombre', 'ASC']] })).map(publico);
}

async function guardarUsuario(email, datos, actor) {
  await validarRoles(datos.roles);
  const usuario = await Usuario.findOne({ where: { email } });
  if (!usuario) {
    const nuevo = await Usuario.create({
      email, nombre: datos.nombre, roles: datos.roles, activo: datos.activo ?? true,
      hashed_password: await hashPassword(crypto.randomBytes(32).toString('base64url')), debe_cambiar_password: false,
    });
    await auditar(actor, nuevo, 'crear', { email, roles: datos.roles });
    return publico(nuevo);
  }
  const cambios = {};
  if (datos.nombre !== usuario.nombre) cambios.nombre = { antes: usuario.nombre, despues: datos.nombre };
  if (JSON.stringify(datos.roles) !== JSON.stringify(usuario.roles ?? [])) cambios.roles = { antes: usuario.roles, despues: datos.roles };
  if (datos.activo !== undefined && datos.activo !== usuario.activo) cambios.activo = datos.activo;
  if (Object.keys(cambios).length) {
    await usuario.update({ nombre: datos.nombre, roles: datos.roles, ...(datos.activo !== undefined && { activo: datos.activo }) });
    await auditar(actor, usuario, 'editar', cambios);
  }
  return publico(usuario);
}

async function desactivarUsuario(email, actor) {
  const usuario = await Usuario.findOne({ where: { email } });
  if (!usuario || !usuario.activo) return { desactivado: false };
  await usuario.update({ activo: false });
  await auditar(actor, usuario, 'desactivar', {});
  return { desactivado: true };
}

// Recupero el acceso en el portal: vuelve con los roles que tenia. Si no existe, no hace nada (crearla exige elegir rol).
async function reactivarUsuario(email, actor) {
  const usuario = await Usuario.findOne({ where: { email } });
  if (!usuario || usuario.activo) return { reactivado: false, existe: Boolean(usuario) };
  await usuario.update({ activo: true });
  await auditar(actor, usuario, 'reactivar', {});
  return { reactivado: true, existe: true };
}

async function crearRol({ nombre, permisos }) {
  if (nombre.length > 30) throw new ApiError(400, 'El nombre del rol admite máximo 30 caracteres en Cartera');
  if (await Rol.findOne({ where: { nombre } })) throw new ApiError(409, `Ya existe un rol con el nombre "${nombre}"`);
  validarPermisos(permisos);
  const rol = await Rol.create({ nombre, permisos });
  return { nombre: rol.nombre, es_admin: false, permisos: rol.permisos, campos: {}, total_usuarios: 0 };
}

async function actualizarRol(nombreActual, datos) {
  const rol = await Rol.findOne({ where: { nombre: nombreActual } });
  if (!rol) throw new ApiError(404, 'Rol no encontrado');
  if (datos.permisos) validarPermisos(datos.permisos);
  if (datos.nombre && datos.nombre !== rol.nombre) {
    if (datos.nombre.length > 30) throw new ApiError(400, 'El nombre del rol admite máximo 30 caracteres en Cartera');
    if (await Rol.findOne({ where: { nombre: datos.nombre } })) throw new ApiError(409, `Ya existe un rol con el nombre "${datos.nombre}"`);
    // usuarios.roles guarda nombres: se renombra en cada cuenta para que nadie pierda el rol.
    const usuarios = await Usuario.findAll({ where: { roles: { [Op.contains]: [rol.nombre] } } });
    await Promise.all(usuarios.map((u) => u.update({ roles: u.roles.map((r) => (r === rol.nombre ? datos.nombre : r)) })));
    rol.nombre = datos.nombre;
  }
  if (datos.permisos) rol.permisos = datos.permisos;
  await rol.save();
  return { nombre: rol.nombre, es_admin: Boolean(rol.es_admin), permisos: rol.permisos, campos: {}, total_usuarios: await contar(rol.nombre) };
}

async function eliminarRol(nombre) {
  const rol = await Rol.findOne({ where: { nombre } });
  if (!rol) throw new ApiError(404, 'Rol no encontrado');
  if (rol.es_admin) throw new ApiError(400, 'El rol de administrador no se puede eliminar');
  const total = await contar(rol.nombre);
  if (total > 0) throw new ApiError(400, `El rol tiene ${total} cuenta(s) asignada(s). Quítaselo primero.`);
  await rol.destroy();
  return { eliminado: true };
}

module.exports = { esquema, listarUsuarios, guardarUsuario, desactivarUsuario, reactivarUsuario, crearRol, actualizarRol, eliminarRol };
