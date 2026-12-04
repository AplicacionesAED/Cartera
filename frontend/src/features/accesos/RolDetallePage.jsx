// Mismo diseño que el detalle de rol del HRMS (migración de diseño 2026-10-05):
// banner de detalle, tarjetas por sección, barra de acciones y confirmación de
// borrado en modal. Sin GET /roles/:id -- se busca en memoria sobre listRoles()
// (pocos roles no lo justifican). Identificado por :id (no por :nombre) para
// poder renombrar el rol sin romper la URL -- ver rol.schema.js.
// Rediseño 2026-12-03 (mockup "Detalle de rol"): cabecera de ficha con "Ver las N cuentas", franja de cifras (módulos por proyecto
// y cuentas con el rol, según la selección actual), tarjetas de Ficha.jsx, tarjeta "Eliminar rol" y la barra de acciones abajo;
// el borrado se confirma con useConfirmar.
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Info, ShieldCheck } from 'lucide-react';
import { BackLink } from '../../components/ui/BackLink.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Field, TextInput } from '../../components/ui/Field.jsx';
import { BarraAcciones, CabeceraFicha, Pildora, Tarjeta, campoFicha } from '../../components/ui/Ficha.jsx';
import { listRoles, updateRol, deleteRol } from '../../api/roles.js';
import { MODULOS_POR_PROYECTO } from '../../config/modulosPorProyecto.js';
import { ModuloPermisos } from './ModuloPermisos.jsx';
import { AccesosLayout } from '../../components/layout/AccesosLayout.jsx';
import { CargaDetalle, ErrorCarga, RegistroNoEncontrado, useAvisos, useConfirmar } from '../../components/estados/index.js';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import a from '../../components/layout/AccesosLayout.module.css';
import btn from '../../components/ui/Button.module.css';
import s from './Accesos.module.css';

const TOTAL_MODULOS = MODULOS_POR_PROYECTO.reduce((acc, g) => acc + g.items.length, 0);

// Nota bajo "N de M" de un proyecto: que le falta o que tiene, en pocas palabras.
function notaProyecto(proyecto, items, abiertos) {
  const nombres = (lista) => (lista.length === 1 ? lista[0].label : `${lista[0].label} y ${lista[1].label}`);
  const faltan = items.filter((item) => !abiertos.includes(item));
  if (abiertos.length === 0) return `No entra a ${proyecto}`;
  if (faltan.length === 0) return 'Todos sus módulos';
  if (faltan.length <= 2) return faltan.length === 1 ? `Sin ${faltan[0].label}` : `Sin ${faltan[0].label} ni ${faltan[1].label}`;
  if (abiertos.length <= 2) return `Solo ${nombres(abiertos)}`;
  return `${faltan.length} módulos sin acceso`;
}

export function RolDetallePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [rol, setRol] = useState(null);
  const [nombreEditado, setNombreEditado] = useState('');
  const [permisos, setPermisos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [errorCarga, setErrorCarga] = useState(null);
  const [noExiste, setNoExiste] = useState(false);
  const avisos = useAvisos();
  const confirmar = useConfirmar();

  const cargar = useCallback(() => {
    setLoading(true);
    setErrorCarga(null);
    setNoExiste(false);
    listRoles()
      .then((res) => {
        const encontrado = res.data.find((x) => String(x.id) === id);
        if (!encontrado) {
          setNoExiste(true);
          return;
        }
        setRol(encontrado);
        setNombreEditado(encontrado.nombre);
        setPermisos(encontrado.permisos);
      })
      // Un fallo de red o del servidor no es "no existe": se muestra con Reintentar.
      .catch((err) => setErrorCarga(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {};
      // El rol de administrador no se gobierna por modulos: solo se puede renombrar.
      if (!rol.es_admin) payload.permisos = permisos;
      if (nombreEditado.trim() !== rol.nombre) payload.nombre = nombreEditado.trim();
      await updateRol(id, payload);
      avisos.exito('Rol guardado');
      navigate('/configuracion/roles');
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  async function handleBorrar() {
    const ok = await confirmar({
      titulo: `¿Eliminar el rol ${rol.nombre}?`,
      texto: 'Ninguna cuenta lo tiene asignado. Esta acción no se puede deshacer.',
      boton: 'Eliminar rol',
    });
    if (!ok) return;
    setSaving(true);
    try {
      await deleteRol(id);
      avisos.exito('Rol eliminado');
      navigate('/configuracion/roles');
    } catch (err) {
      setError(err.message);
      setSaving(false);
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
        <RegistroNoEncontrado titulo="Este rol no existe o fue eliminado" volverA="/configuracion/roles" textoVolver="Volver a roles" />
      </AccesosLayout>
    );
  }

  if (!rol) {
    return (
      <AccesosLayout>
        <BackLink to="/configuracion/roles">Roles y permisos</BackLink>
        <ErrorCarga titulo="No se pudo cargar el rol." mensaje={errorCarga} onReintentar={cargar} />
      </AccesosLayout>
    );
  }

  const puedeBorrar = !rol.es_admin && rol.total_usuarios === 0;
  const enlaceCuentas = `/configuracion/usuarios?rol=${encodeURIComponent(rol.nombre)}`;
  // Cifras segun la seleccion actual (el admin lo abre todo).
  const abiertosDe = (items) => (rol.es_admin ? items : items.filter((item) => permisos.includes(item.key)));
  const modulosConAcceso = MODULOS_POR_PROYECTO.reduce((acc, g) => acc + abiertosDe(g.items).length, 0);
  const activas = rol.total_activos;
  const notaCuentas =
    rol.total_usuarios === 0
      ? 'Ninguna cuenta lo tiene'
      : activas == null
        ? 'Cuentas que lo tienen asignado'
        : activas === rol.total_usuarios
          ? rol.total_usuarios === 1
            ? 'Activa'
            : `Las ${activas} activas`
          : `${activas} activa(s)`;
  const proyectosKpi = MODULOS_POR_PROYECTO.filter((g) => g.proyecto !== 'Configuración');

  return (
    <AccesosLayout>
      <BackLink to="/configuracion/roles">Roles y permisos</BackLink>

      <CabeceraFicha
        nivel="h2"
        cuadrado
        iniciales={<ShieldCheck size={26} strokeWidth={1.6} aria-hidden="true" />}
        titulo={rol.nombre}
        pildora={<Pildora>{rol.es_admin ? 'Del sistema' : 'Personalizado'}</Pildora>}
        meta={
          rol.es_admin
            ? 'Rol del sistema · Acceso total a todos los módulos'
            : 'Rol personalizado · Lo pueden asignar quienes tengan permiso sobre Roles y permisos'
        }
        lado={
          rol.total_usuarios > 0 ? (
            <Link to={enlaceCuentas} className={`${btn.button} ${btn.secondary} ${s.enlaceBoton}`}>
              {rol.total_usuarios === 1 ? 'Ver la cuenta' : `Ver las ${rol.total_usuarios} cuentas`}
            </Link>
          ) : null
        }
      />

      <section className={p.kpis} aria-label="Resumen">
        <div className={p.kpi}>
          <span className={p.kpiLabel}>Módulos con acceso</span>
          <span className={r.cifra}>{modulosConAcceso}</span>
          <span className={`${r.kpiNota} ${s.notaLibre}`}>De {TOTAL_MODULOS} en total</span>
        </div>
        {proyectosKpi.map(({ proyecto, items }) => {
          const abiertos = abiertosDe(items);
          return (
            <div key={proyecto} className={p.kpi}>
              <span className={p.kpiLabel}>{proyecto}</span>
              <span className={`${r.cifra} ${r.cifraChica}`}>
                {abiertos.length} de {items.length}
              </span>
              <span className={`${r.kpiNota} ${s.notaLibre}`}>{notaProyecto(proyecto, items, abiertos)}</span>
            </div>
          );
        })}
        <div className={p.kpi}>
          <span className={p.kpiLabel}>Cuentas con el rol</span>
          <span className={`${r.cifra} ${r.cifraChica}`}>{rol.total_usuarios}</span>
          <span className={`${r.kpiNota} ${s.notaLibre}`}>{notaCuentas}</span>
        </div>
      </section>

      {error && (
        <div className={p.error} role="alert">
          {error}
        </div>
      )}

      <form className={a.formFicha} onSubmit={handleSubmit}>
        <Tarjeta titulo="Nombre" ayuda="Al renombrar, las cuentas que tienen este rol lo conservan con el nombre nuevo.">
          <Field className={a.campoCorto} label="Nombre del rol" required>
            {(fp) => <TextInput {...fp} className={campoFicha} value={nombreEditado} onChange={(e) => setNombreEditado(e.target.value)} />}
          </Field>
        </Tarjeta>

        <Tarjeta
          titulo="Permisos por módulo"
          ayuda={rol.es_admin ? undefined : 'Marca los módulos que podrán abrir las cuentas con este rol. Marcar el proyecto marca todos sus módulos de una vez.'}
        >
          {rol.es_admin ? (
            <div className={a.avisoInfo} role="status">
              <Info size={18} aria-hidden="true" />
              <span>El rol de administrador tiene acceso total y no se configura por módulos.</span>
            </div>
          ) : (
            <ModuloPermisos value={permisos} onChange={setPermisos} />
          )}
        </Tarjeta>

        {!rol.es_admin && (
          <section className={s.zonaPeligro}>
            <span>
              <strong>Eliminar rol</strong>
              <span>Solo se puede eliminar cuando ninguna cuenta lo tiene asignado.</span>
            </span>
            <Button
              type="button"
              variant="secondary"
              onClick={handleBorrar}
              disabled={!puedeBorrar || saving}
              title={puedeBorrar ? undefined : `Lo tienen ${rol.total_usuarios} cuenta(s)`}
            >
              Eliminar rol
            </Button>
          </section>
        )}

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
            {saving ? 'Guardando...' : 'Guardar cambios'}
          </Button>
        </BarraAcciones>
      </form>
    </AccesosLayout>
  );
}
