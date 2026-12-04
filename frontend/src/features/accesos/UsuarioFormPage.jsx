// Mismo diseño que el formulario de usuario del HRMS (migración de diseño
// 2026-10-05): banner de detalle (Detail Hero) al editar, secciones en tarjetas
// (Cuenta / Roles y acceso / Contraseña) y barra de acciones. Cartera no tiene
// cuentas de empleado: los roles son siempre de staff y ADMIN es un rol
// asignable más. Se conserva "Eliminar permanentemente" (solo cuentas ya
// desactivadas), que el HRMS no tiene.
// Rediseño 2026-12-03 (mockups "Crear usuario" y "Editar usuario"): cabecera de ficha, tarjetas de Ficha.jsx, roles en chips, lo
// que podrá hacer agrupado por proyecto y barra de acciones abajo; estados de carga/no existe/error del kit.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Info, KeyRound, Trash2 } from 'lucide-react';
import { BackLink } from '../../components/ui/BackLink.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Field, TextInput } from '../../components/ui/Field.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Checkbox } from '../../components/ui/Checkbox.jsx';
import { BarraAcciones, CabeceraFicha, ChipsSeleccion, Tarjeta, campoFicha, gridCampos } from '../../components/ui/Ficha.jsx';
import { createUsuario, generarPasswordUsuario, getUsuario, removeUsuarioDefinitivo, updateUsuario } from '../../api/usuarios.js';
import { listRoles } from '../../api/roles.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { MODULOS_POR_PROYECTO } from '../../config/modulosPorProyecto.js';
import { AccesosLayout } from '../../components/layout/AccesosLayout.jsx';
import { CargaDetalle, ErrorCarga, RegistroNoEncontrado, useAvisos, useConfirmar } from '../../components/estados/index.js';
import { iniciales, fmtFechaCorta, fmtAcceso } from './usuarioUtils.js';
import p from '../../components/ui/Pagina.module.css';
import a from '../../components/layout/AccesosLayout.module.css';
import s from './Accesos.module.css';

const PASSWORD_HELP = 'Mínimo 8 caracteres, con una mayúscula, un número y un carácter especial (!@#$%…).';

const EMPTY_FORM = { nombre: '', email: '', password: '', roles: [], activo: true };

// Lo que podrán abrir los roles elegidos, una fila por proyecto: "N de M módulos" y los módulos en pastillas.
function ResumenPorProyecto({ permisos, esAdmin }) {
  return (
    <div className={a.resumenPermisos}>
      <div>
        <strong>Lo que podrá hacer con la selección actual</strong>
        <div className={s.resumenNota}>Los permisos van por proyecto: cada rol abre módulos de Baía Kristal, de Oliv o de Configuración.</div>
      </div>
      <div>
        {MODULOS_POR_PROYECTO.map(({ proyecto, items }) => {
          const abiertos = esAdmin ? items : items.filter((item) => permisos.includes(item.key));
          return (
            <div key={proyecto} className={s.resumenFila}>
              <span className={s.resumenProyecto}>
                <span>{proyecto}</span>
                <span>
                  {abiertos.length} de {items.length} módulos
                </span>
              </span>
              {abiertos.length === 0 ? (
                <span className={s.resumenNota}>Sin acceso</span>
              ) : (
                <span className={a.insignias}>
                  {abiertos.map((item) => (
                    <span key={item.key} className={a.pildoraPermiso}>
                      {item.label}
                    </span>
                  ))}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {esAdmin && <span className={a.ayuda}>Acceso total al sistema (rol de administrador).</span>}
    </div>
  );
}

export function UsuarioFormPage({ mode }) {
  const isEdit = mode === 'editar';
  const { id } = useParams();
  const navigate = useNavigate();
  const { usuario: usuarioActual } = useAuth();

  const [form, setForm] = useState(EMPTY_FORM);
  const [usuarioEditado, setUsuarioEditado] = useState(null);
  // Roles asignables vienen en vivo de GET /roles -- un rol creado desde
  // Accesos > Roles queda asignable de inmediato, sin tocar este archivo.
  const [rolesCatalogo, setRolesCatalogo] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [requisitosFaltantes, setRequisitosFaltantes] = useState(null);
  const [generando, setGenerando] = useState(false);
  const [passwordGenerada, setPasswordGenerada] = useState(null);
  // Al editar: la cuenta no existe (404) o no se pudo cargar (red/servidor, con Reintentar).
  const [noExiste, setNoExiste] = useState(false);
  const [errorCarga, setErrorCarga] = useState(null);
  const [intento, setIntento] = useState(0);
  const avisos = useAvisos();
  const confirmar = useConfirmar();

  useEffect(() => {
    listRoles()
      .then((res) => setRolesCatalogo(res.data))
      .catch(() => {
        // Secundario -- si falla, el selector de roles queda vacio.
      });

    if (!isEdit) return;
    setLoading(true);
    setErrorCarga(null);
    setNoExiste(false);
    getUsuario(id)
      .then((res) => {
        setUsuarioEditado(res.data);
        setForm((prev) => ({ ...prev, nombre: res.data.nombre, email: res.data.email, roles: res.data.roles, activo: res.data.activo }));
      })
      .catch((err) => (err.status === 404 || err.status === 400 || err.status === 422 ? setNoExiste(true) : setErrorCarga(err.message)))
      .finally(() => setLoading(false));
  }, [isEdit, id, intento]);

  const opcionesRoles = useMemo(() => rolesCatalogo.map((rol) => ({ value: rol.nombre, label: rol.nombre })), [rolesCatalogo]);
  const permisosPorRol = useMemo(() => Object.fromEntries(rolesCatalogo.map((rol) => [rol.nombre, rol.permisos ?? []])), [rolesCatalogo]);

  function setField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  // Genera y GUARDA de una vez una contraseña temporal nueva (no depende de
  // "Guardar cambios"). Se muestra una sola vez.
  async function handleGenerarPassword() {
    setGenerando(true);
    setError(null);
    setPasswordGenerada(null);
    try {
      const res = await generarPasswordUsuario(id);
      setPasswordGenerada(res.data.password);
      setField('password', '');
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerando(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setFieldErrors({});
    setRequisitosFaltantes(null);

    try {
      if (isEdit) {
        const payload = { nombre: form.nombre, roles: form.roles, activo: form.activo };
        if (form.password) payload.password = form.password;
        await updateUsuario(id, payload);
      } else {
        await createUsuario({ nombre: form.nombre, email: form.email, password: form.password, roles: form.roles });
      }
      avisos.exito(isEdit ? 'Usuario guardado' : 'Usuario creado');
      navigate('/configuracion/usuarios');
    } catch (err) {
      setError(err.message);
      setFieldErrors(err.details?.fieldErrors ?? {});
      setRequisitosFaltantes(err.details?.requisitos_faltantes ?? null);
      setSaving(false);
    }
  }

  async function handleEliminarDefinitivo() {
    const ok = await confirmar({
      titulo: `¿Eliminar permanentemente a ${usuarioEditado?.nombre}?`,
      texto: 'Se borra la cuenta; su historial de cambios se conserva. Esta acción no se puede deshacer.',
      boton: 'Eliminar',
    });
    if (!ok) return;
    setEliminando(true);
    setError(null);
    try {
      await removeUsuarioDefinitivo(id);
      avisos.exito('Usuario eliminado');
      navigate('/configuracion/usuarios');
    } catch (err) {
      setError(err.message);
      setEliminando(false);
    }
  }

  if (loading) {
    return (
      <AccesosLayout>
        <CargaDetalle />
      </AccesosLayout>
    );
  }

  if (noExiste) {
    return (
      <AccesosLayout>
        <RegistroNoEncontrado titulo="Este usuario no existe o fue eliminado" volverA="/configuracion/usuarios" textoVolver="Volver a usuarios" />
      </AccesosLayout>
    );
  }

  if (errorCarga) {
    return (
      <AccesosLayout>
        <BackLink to="/configuracion/usuarios">Usuarios</BackLink>
        <ErrorCarga titulo="No se pudo cargar el usuario." mensaje={errorCarga} onReintentar={() => setIntento((n) => n + 1)} />
      </AccesosLayout>
    );
  }

  const esAdmin = rolesCatalogo.some((rol) => rol.es_admin && form.roles.includes(rol.nombre)) || form.roles.includes('ADMIN');
  const permisosEfectivos = [...new Set(form.roles.flatMap((rol) => permisosPorRol[rol] ?? []))];
  const esMismaCuenta = usuarioActual?.id === usuarioEditado?.id;
  const puedeEliminar = isEdit && usuarioEditado?.activo === false && !esMismaCuenta;

  const ayudaContrasena = isEdit
    ? usuarioEditado?.debe_cambiar_password
      ? 'Esta persona aún no ha cambiado su contraseña inicial. Deja el campo en blanco para conservarla.'
      : 'Deja el campo en blanco para conservar la contraseña actual.'
    : 'La persona deberá cambiarla en su primer inicio de sesión.';

  return (
    <AccesosLayout>
      <BackLink to="/configuracion/usuarios">Usuarios</BackLink>

      {isEdit && usuarioEditado ? (
        <CabeceraFicha
          nivel="h2"
          iniciales={iniciales(usuarioEditado.nombre)}
          titulo={usuarioEditado.nombre}
          pildora={
            <>
              <Badge variant={usuarioEditado.activo ? 'success' : 'neutral'}>{usuarioEditado.activo ? 'Activo' : 'Inactivo'}</Badge>
              <Badge variant={usuarioEditado.debe_cambiar_password ? 'warning' : 'neutral'}>
                {usuarioEditado.debe_cambiar_password ? 'Primer ingreso pendiente' : 'Primer ingreso completado'}
              </Badge>
            </>
          }
          meta={[
            usuarioEditado.email,
            usuarioEditado.creado_en ? `Creada el ${fmtFechaCorta(usuarioEditado.creado_en)}` : null,
            `Último acceso ${fmtAcceso(usuarioEditado.ultimo_acceso)?.replace(/^(Hoy|Ayer)/, (m) => m.toLowerCase()) ?? 'nunca'}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        />
      ) : (
        <div className={s.encabezadoFicha}>
          <h2>Crear usuario</h2>
          <p>Da acceso a Cartera a una persona y elige los roles que definen qué módulos puede abrir en cada proyecto.</p>
        </div>
      )}

      {error && (
        <div className={p.error} role="alert">
          {error}
          {requisitosFaltantes && (
            <ul className={a.errorLista}>
              {requisitosFaltantes.map((req) => (
                <li key={req}>{req}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <form className={a.formFicha} onSubmit={handleSubmit}>
        <Tarjeta titulo="Cuenta" ayuda={isEdit ? 'El correo no se puede cambiar.' : 'Datos con los que la persona inicia sesión.'}>
          <div className={gridCampos}>
            <Field label="Nombre" required error={fieldErrors.nombre?.[0]}>
              {(fp) => <TextInput {...fp} className={campoFicha} value={form.nombre} onChange={(e) => setField('nombre', e.target.value)} />}
            </Field>

            {isEdit ? (
              <Field label="Correo">
                {(fp) => <TextInput {...fp} className={campoFicha} value={usuarioEditado?.email ?? ''} disabled />}
              </Field>
            ) : (
              <Field label="Correo" required error={fieldErrors.email?.[0]}>
                {(fp) => (
                  <TextInput
                    {...fp}
                    className={campoFicha}
                    type="email"
                    placeholder="nombre@aedconstructores.com.co"
                    value={form.email}
                    onChange={(e) => setField('email', e.target.value)}
                  />
                )}
              </Field>
            )}
          </div>
        </Tarjeta>

        <Tarjeta titulo="Roles y acceso" ayuda="Elige uno o varios roles. Lo que la cuenta puede abrir sale de la suma de sus roles.">
          <ChipsSeleccion etiqueta="Roles" opciones={opcionesRoles} valor={form.roles} onChange={(roles) => setField('roles', roles)} vacio="No hay roles para asignar." />
          {fieldErrors.roles?.[0] && (
            <p className={p.error} role="alert">
              {fieldErrors.roles[0]}
            </p>
          )}

          <ResumenPorProyecto permisos={permisosEfectivos} esAdmin={esAdmin} />

          {isEdit && (
            <div className={s.casillaConAyuda}>
              <Checkbox
                label="Cuenta activa"
                checked={form.activo}
                disabled={esMismaCuenta && form.activo}
                title={esMismaCuenta && form.activo ? 'No puedes desactivarte a ti mismo' : undefined}
                onChange={(e) => setField('activo', e.target.checked)}
              />
              <p>Si la desmarcas, la cuenta deja de poder iniciar sesión y conserva su historial.</p>
            </div>
          )}
        </Tarjeta>

        <Tarjeta titulo="Contraseña" ayuda={ayudaContrasena}>
          <div className={a.campoConBoton}>
            <Field label={isEdit ? 'Nueva contraseña' : 'Contraseña'} required={!isEdit} error={fieldErrors.password?.[0]} helper={PASSWORD_HELP}>
              {(fp) => <TextInput {...fp} className={campoFicha} type="password" value={form.password} onChange={(e) => setField('password', e.target.value)} />}
            </Field>
            {isEdit && (
              <div className={s.botonConNota}>
                <Button type="button" variant="secondary" className={a.botonCampo} onClick={handleGenerarPassword} disabled={generando}>
                  <KeyRound size={16} aria-hidden="true" />
                  {generando ? 'Generando...' : 'Generar contraseña aleatoria'}
                </Button>
                <span>Se guarda al momento y se muestra una sola vez.</span>
              </div>
            )}
          </div>

          {passwordGenerada && (
            <div className={a.avisoInfo} role="status">
              <Info size={18} aria-hidden="true" />
              <span>
                Contraseña temporal generada: <code className={a.clave}>{passwordGenerada}</code> — cópiala ahora, no se volverá a mostrar. Se le pedirá
                cambiarla en el primer inicio de sesión.
              </span>
            </div>
          )}
        </Tarjeta>

        <BarraAcciones
          izquierda={
            puedeEliminar ? (
              <button type="button" className={a.botonPeligro} onClick={handleEliminarDefinitivo} disabled={saving || eliminando}>
                <Trash2 size={16} aria-hidden="true" />
                {eliminando ? 'Eliminando...' : 'Eliminar permanentemente'}
              </button>
            ) : (
              <span className={a.obligatorios}>
                Los campos con <span className={a.asterisco}>*</span> son obligatorios
              </span>
            )
          }
        >
          <Button type="button" variant="secondary" onClick={() => navigate('/configuracion/usuarios')}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Guardando...' : isEdit ? 'Guardar cambios' : 'Guardar'}
          </Button>
        </BarraAcciones>
      </form>
    </AccesosLayout>
  );
}
