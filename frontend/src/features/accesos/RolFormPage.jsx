// Mismo diseño que la creación de rol del HRMS (migración de diseño 2026-10-05):
// tarjetas por sección (Datos del rol / Permisos por módulo) y barra de
// acciones. Cartera identifica el rol por :id (ver rol.schema.js).
// Rediseño 2026-12-03 (mockup "Crear rol"): encabezado de ficha, tarjetas de Ficha.jsx, el árbol de permisos por proyecto y la
// barra de acciones abajo.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BackLink } from '../../components/ui/BackLink.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Field, TextInput } from '../../components/ui/Field.jsx';
import { BarraAcciones, Tarjeta, campoFicha } from '../../components/ui/Ficha.jsx';
import { createRol } from '../../api/roles.js';
import { ModuloPermisos } from './ModuloPermisos.jsx';
import { AccesosLayout } from '../../components/layout/AccesosLayout.jsx';
import { useAvisos } from '../../components/estados/index.js';
import p from '../../components/ui/Pagina.module.css';
import a from '../../components/layout/AccesosLayout.module.css';
import s from './Accesos.module.css';

export function RolFormPage() {
  const navigate = useNavigate();
  const [nombre, setNombre] = useState('');
  const [permisos, setPermisos] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const avisos = useAvisos();

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setFieldErrors({});
    try {
      await createRol({ nombre, permisos });
      avisos.exito('Rol creado');
      navigate('/configuracion/roles');
    } catch (err) {
      setError(err.message);
      setFieldErrors(err.details?.fieldErrors ?? {});
      setSaving(false);
    }
  }

  return (
    <AccesosLayout>
      <BackLink to="/configuracion/roles">Roles y permisos</BackLink>
      <div className={s.encabezadoFicha}>
        <h2>Crear rol</h2>
        <p>Define un conjunto de módulos por proyecto para asignarlo después a las cuentas.</p>
      </div>

      {error && (
        <div className={p.error} role="alert">
          {error}
        </div>
      )}

      <form className={a.formFicha} onSubmit={handleSubmit}>
        <Tarjeta titulo="Datos del rol" ayuda="Así se verá en la lista de roles y al asignarlo a una cuenta.">
          <Field className={a.campoCorto} label="Nombre del rol" required error={fieldErrors.nombre?.[0]}>
            {(fp) => <TextInput {...fp} className={campoFicha} value={nombre} onChange={(e) => setNombre(e.target.value)} />}
          </Field>
        </Tarjeta>

        <Tarjeta titulo="Permisos por módulo" ayuda="Marca los módulos que podrán abrir las cuentas con este rol. Marcar el proyecto marca todos sus módulos de una vez.">
          <ModuloPermisos value={permisos} onChange={setPermisos} />
        </Tarjeta>

        <BarraAcciones
          izquierda={
            <span className={a.obligatorios}>
              Los campos con <span className={a.asterisco}>*</span> son obligatorios
            </span>
          }
        >
          <Button type="button" variant="secondary" onClick={() => navigate('/configuracion/roles')}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Guardando...' : 'Guardar'}
          </Button>
        </BarraAcciones>
      </form>
    </AccesosLayout>
  );
}
