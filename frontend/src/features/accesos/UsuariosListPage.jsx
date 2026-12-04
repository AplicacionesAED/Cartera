import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { KeyRound, Plus, Search } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { SortHeader } from '../../components/ui/SortHeader.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Checkbox } from '../../components/ui/Checkbox.jsx';
import { ariaSort, useSortableTable } from '../../hooks/useSortableTable.js';
import { useEstadoRetorno } from '../../hooks/useEstadoRetorno.js';
import { listUsuarios, accionMasivaUsuarios } from '../../api/usuarios.js';
import { listRoles } from '../../api/roles.js';
import { AccesosLayout } from '../../components/layout/AccesosLayout.jsx';
import { ErrorCarga, FilaEstado, VacioSinDatos, VacioSinResultados, useAvisos, useConfirmar } from '../../components/estados/index.js';
import { FilasEsqueleto } from './FilasEsqueleto.jsx';
import { iniciales, fmtAcceso, descargarCsv } from './usuarioUtils.js';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import a from '../../components/layout/AccesosLayout.module.css';
import s from './Accesos.module.css';

const PAGE_SIZE = 20;
const COLUMNAS = 5;

const ACCIONES = {
  'generar-password': {
    titulo: 'Generar contraseñas temporales',
    texto: 'Se reemplazará la contraseña de cada cuenta por una temporal nueva y se les pedirá cambiarla al entrar. Las contraseñas se mostrarán una sola vez.',
    boton: 'Generar contraseñas',
  },
  activar: { titulo: 'Activar cuentas', texto: 'Las cuentas seleccionadas podrán iniciar sesión.', boton: 'Activar' },
  inactivar: { titulo: 'Inactivar cuentas', texto: 'Las cuentas seleccionadas no podrán iniciar sesión hasta que las actives de nuevo.', boton: 'Inactivar' },
};

// Mismo diseño que la lista de usuarios del HRMS (migración de diseño
// 2026-10-05): tarjetas de resumen, filtros con etiqueta (rol, estado, primer
// ingreso), acciones masivas y la tabla con el estilo de Empleados. Cartera
// tiene pocas cuentas, así que a diferencia del HRMS la búsqueda, el orden y la
// paginación se resuelven en el navegador sobre `GET /usuarios` completo.
// Rediseño 2026-12-03 (mockup "Usuarios"): franja de cifras, una tarjeta con título, ayuda y "Crear usuario", filtros compactos,
// barra de acciones masivas, tabla y el paginador común; confirmaciones con useConfirmar y resultados como avisos. Los filtros y la
// página viven en useEstadoRetorno (al volver de una ficha la lista reaparece igual).
const VALORES_ORDEN = {
  nombre: (u) => u.nombre,
  roles: (u) => (u.roles ?? []).join(', '),
  ultimo_acceso: (u) => (u.ultimo_acceso ? new Date(u.ultimo_acceso).getTime() : null),
  estado: (u) => (u.activo ? 0 : 1),
};

export function UsuariosListPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [todos, setTodos] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorCarga, setErrorCarga] = useState(null);
  const [busqueda, setBusqueda] = useEstadoRetorno('configuracion-usuarios:busqueda', '');
  const [filtroRol, setFiltroRol] = useEstadoRetorno('configuracion-usuarios:rol', searchParams.get('rol') ?? '');
  const [filtroEstado, setFiltroEstado] = useEstadoRetorno('configuracion-usuarios:estado', '');
  const [filtroIngreso, setFiltroIngreso] = useEstadoRetorno('configuracion-usuarios:ingreso', '');
  const [page, setPage] = useEstadoRetorno('configuracion-usuarios:pagina', 1);
  const [seleccion, setSeleccion] = useState(() => new Set());
  const [ejecutando, setEjecutando] = useState(false);
  const [resultado, setResultado] = useState(null); // respuesta de "generar-password"
  const avisos = useAvisos();
  const confirmar = useConfirmar();

  useEffect(() => {
    listRoles()
      .then((res) => setRoles(res.data.map((rol) => rol.nombre)))
      .catch(() => {});
  }, []);

  const cargar = useCallback(() => {
    setLoading(true);
    setErrorCarga(null);
    listUsuarios()
      .then((res) => {
        setTodos(res.data);
        setSeleccion(new Set());
      })
      .catch((err) => setErrorCarga(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return todos.filter((u) => {
      if (q && !`${u.nombre} ${u.email}`.toLowerCase().includes(q)) return false;
      if (filtroRol && !(u.roles ?? []).includes(filtroRol)) return false;
      if (filtroEstado && String(u.activo) !== filtroEstado) return false;
      if (filtroIngreso === 'pendiente' && !u.debe_cambiar_password) return false;
      if (filtroIngreso === 'completado' && u.debe_cambiar_password) return false;
      return true;
    });
  }, [todos, busqueda, filtroRol, filtroEstado, filtroIngreso]);

  const { sortedRows, sort, toggleSort } = useSortableTable(filtrados, VALORES_ORDEN);
  const usuarios = sortedRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const todasMarcadas = usuarios.length > 0 && usuarios.every((u) => seleccion.has(u.id));
  const alternar = (id) =>
    setSeleccion((prev) => {
      const siguiente = new Set(prev);
      if (siguiente.has(id)) siguiente.delete(id);
      else siguiente.add(id);
      return siguiente;
    });
  const alternarTodas = () => setSeleccion(todasMarcadas ? new Set() : new Set(usuarios.map((u) => u.id)));

  async function ejecutarAccion(accion) {
    const { titulo, texto, boton } = ACCIONES[accion];
    const ok = await confirmar({
      titulo,
      texto: `${texto} ${seleccion.size} cuenta(s) seleccionada(s). Tu propia cuenta nunca se modifica.`,
      boton,
      tono: accion === 'inactivar' ? 'peligro' : 'normal',
    });
    if (!ok) return;
    setEjecutando(true);
    try {
      const res = await accionMasivaUsuarios([...seleccion], accion);
      if (accion === 'generar-password') setResultado(res.data);
      else avisos.exito(`${res.data.procesados} cuenta(s) ${accion === 'activar' ? 'activadas' : 'inactivadas'}.`);
      cargar();
    } catch (err) {
      avisos.error(err.message);
    } finally {
      setEjecutando(false);
    }
  }

  const cambiarFiltro = (setter) => (event) => {
    setter(event.target.value);
    setPage(1);
  };
  const hayFiltros = busqueda !== '' || filtroRol !== '' || filtroEstado !== '' || filtroIngreso !== '';
  const limpiar = () => {
    setBusqueda('');
    setFiltroRol('');
    setFiltroEstado('');
    setFiltroIngreso('');
    setPage(1);
  };

  const sinPrimerIngreso = todos.filter((u) => u.debe_cambiar_password).length;
  const tarjetas = [
    { valor: todos.length, label: 'Cuentas', nota: 'Con acceso a Cartera' },
    { valor: todos.filter((u) => u.activo).length, label: 'Activas', nota: 'Pueden iniciar sesión' },
    { valor: todos.filter((u) => !u.activo).length, label: 'Inactivas', nota: 'Conservan su historial' },
    { valor: sinPrimerIngreso, label: 'Sin primer ingreso', nota: 'Sin cambiar la clave inicial', aviso: sinPrimerIngreso > 0 },
  ];

  return (
    <AccesosLayout>
      <section className={p.kpis} aria-label="Resumen">
        {tarjetas.map((tarjeta, i) => (
          <div key={tarjeta.label} className={p.kpi}>
            <span className={p.kpiLabel}>{tarjeta.label}</span>
            <span className={`${r.cifra} ${i > 0 ? r.cifraChica : ''} ${tarjeta.aviso ? a.cifraAviso : ''}`}>{loading ? '—' : tarjeta.valor}</span>
            <span className={`${r.kpiNota} ${s.notaLibre}`}>{tarjeta.nota}</span>
          </div>
        ))}
      </section>

      <section className={p.lista} aria-label="Cuentas">
        <div className={p.listaCabeza}>
          <div className={a.cabeceraTexto}>
            <h2 className={a.seccionTitulo}>Cuentas</h2>
            <p className={a.seccionAyuda}>Cada cuenta entra a los módulos que le dan sus roles. Abre una fila para cambiar sus roles o su contraseña.</p>
          </div>
          <Button variant="primary" onClick={() => navigate('/configuracion/usuarios/nuevo')}>
            <Plus size={16} aria-hidden="true" />
            Crear usuario
          </Button>
        </div>

        <div className={r.herramientas}>
          <label className={`${r.buscador} ${a.buscador}`}>
            <Search size={16} aria-hidden="true" />
            <input type="search" placeholder="Nombre o correo…" value={busqueda} onChange={cambiarFiltro(setBusqueda)} aria-label="Buscar usuarios" />
          </label>
          <select className={`${r.selector} ${s.selectorCompacto}`} aria-label="Rol" value={filtroRol} onChange={cambiarFiltro(setFiltroRol)}>
            <option value="">Rol: Todos</option>
            {roles.map((nombre) => (
              <option key={nombre} value={nombre}>
                Rol: {nombre}
              </option>
            ))}
          </select>
          <select className={`${r.selector} ${s.selectorCompacto}`} aria-label="Estado" value={filtroEstado} onChange={cambiarFiltro(setFiltroEstado)}>
            <option value="">Estado: Todos</option>
            <option value="true">Estado: Activos</option>
            <option value="false">Estado: Inactivos</option>
          </select>
          <select className={`${r.selector} ${s.selectorCompacto}`} aria-label="Primer ingreso" value={filtroIngreso} onChange={cambiarFiltro(setFiltroIngreso)}>
            <option value="">Primer ingreso: Todos</option>
            <option value="pendiente">Primer ingreso: Pendiente</option>
            <option value="completado">Primer ingreso: Completado</option>
          </select>
          {hayFiltros && (
            <button type="button" className={r.limpiar} onClick={limpiar}>
              Limpiar filtros
            </button>
          )}
        </div>

        {seleccion.size > 0 && (
          <div className={a.barraMasiva} role="region" aria-label="Acciones masivas">
            <strong>{seleccion.size} seleccionada(s)</strong>
            <button type="button" className={a.botonCompacto} onClick={() => ejecutarAccion('generar-password')} disabled={ejecutando}>
              <KeyRound size={14} aria-hidden="true" />
              Generar contraseñas
            </button>
            <button type="button" className={a.botonCompacto} onClick={() => ejecutarAccion('activar')} disabled={ejecutando}>
              Activar
            </button>
            <button type="button" className={a.botonCompacto} onClick={() => ejecutarAccion('inactivar')} disabled={ejecutando}>
              Inactivar
            </button>
            <span className={a.espacio} />
            <button type="button" className={a.enlaceBoton} onClick={() => setSeleccion(new Set())}>
              Quitar selección
            </button>
          </div>
        )}

        <div className={p.tableWrap} aria-busy={loading}>
          <table className={p.table}>
            <thead>
              <tr>
                <th className={a.colCheck}>
                  <Checkbox checked={todasMarcadas} onChange={alternarTodas} aria-label="Seleccionar todas las cuentas de esta página" />
                </th>
                <th aria-sort={ariaSort(sort, 'nombre')}>
                  <SortHeader label="Usuario" sortKey="nombre" sort={sort} onSort={toggleSort} />
                </th>
                <th aria-sort={ariaSort(sort, 'roles')}>
                  <SortHeader label="Roles" sortKey="roles" sort={sort} onSort={toggleSort} />
                </th>
                <th aria-sort={ariaSort(sort, 'ultimo_acceso')}>
                  <SortHeader label="Último acceso" sortKey="ultimo_acceso" sort={sort} onSort={toggleSort} />
                </th>
                <th aria-sort={ariaSort(sort, 'estado')}>
                  <SortHeader label="Estado" sortKey="estado" sort={sort} onSort={toggleSort} />
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <FilasEsqueleto columnas={COLUMNAS} />
              ) : errorCarga ? (
                <FilaEstado columnas={COLUMNAS}>
                  <ErrorCarga titulo="No se pudo cargar la lista de usuarios." mensaje={errorCarga} onReintentar={cargar} />
                </FilaEstado>
              ) : usuarios.length === 0 ? (
                <FilaEstado columnas={COLUMNAS}>
                  {hayFiltros ? (
                    <VacioSinResultados titulo="Ningún usuario coincide con estos filtros" onLimpiar={limpiar} />
                  ) : (
                    <VacioSinDatos titulo="Todavía no hay usuarios" texto="Cuando crees uno, aparecerá aquí." accion={{ texto: 'Crear usuario', to: '/configuracion/usuarios/nuevo' }} />
                  )}
                </FilaEstado>
              ) : (
                usuarios.map((usuarioFila) => (
                  <tr key={usuarioFila.id} className={p.rowLink} onClick={() => navigate(`/configuracion/usuarios/${usuarioFila.id}/editar`)}>
                    <td className={a.colCheck} onClick={(event) => event.stopPropagation()}>
                      <Checkbox checked={seleccion.has(usuarioFila.id)} onChange={() => alternar(usuarioFila.id)} aria-label={`Seleccionar a ${usuarioFila.nombre}`} />
                    </td>
                    <td>
                      <div className={`${p.celda} ${usuarioFila.activo ? '' : a.inactiva}`}>
                        <span className={`${p.avatar} ${a.avatar}`} aria-hidden="true">
                          {iniciales(usuarioFila.nombre)}
                        </span>
                        <span className={p.dosLineas}>
                          <span>{usuarioFila.nombre}</span>
                          <span>{usuarioFila.email}</span>
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className={a.insignias}>
                        {(usuarioFila.roles ?? []).map((rol) => (
                          <Badge key={rol} variant="info">
                            {rol}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className={p.nowrap}>
                      <span className={a.acceso}>
                        <span>{fmtAcceso(usuarioFila.ultimo_acceso) ?? 'Nunca'}</span>
                        {usuarioFila.debe_cambiar_password && <span className={a.pendiente}>Primer ingreso pendiente</span>}
                      </span>
                    </td>
                    <td>
                      <Badge variant={usuarioFila.activo ? 'success' : 'neutral'}>{usuarioFila.activo ? 'Activo' : 'Inactivo'}</Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {!loading && !errorCarga && (
          <Pagination page={page} pageSize={PAGE_SIZE} total={filtrados.length} onPageChange={setPage} sustantivo="cuentas" singular="cuenta" />
        )}
      </section>

      <Modal
        open={!!resultado}
        onClose={() => setResultado(null)}
        title="Contraseñas temporales generadas"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() =>
                descargarCsv('contrasenas-temporales.csv', [['Nombre', 'Correo', 'Contraseña temporal'], ...(resultado?.resultados ?? []).map((f) => [f.nombre, f.email, f.password])])
              }
            >
              Descargar CSV
            </Button>
            <Button variant="primary" onClick={() => setResultado(null)}>
              Listo
            </Button>
          </>
        }
      >
        {resultado && (
          <div className={a.resultadoModal}>
            <p>
              Cópialas o descárgalas ahora: <strong>no se volverán a mostrar</strong>. A cada persona se le pedirá cambiarla al entrar.
            </p>
            <table className={a.resultadoTabla} aria-label="Contraseñas temporales">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Correo</th>
                  <th>Contraseña</th>
                </tr>
              </thead>
              <tbody>
                {resultado.resultados.map((fila) => (
                  <tr key={fila.id}>
                    <td>{fila.nombre}</td>
                    <td>{fila.email}</td>
                    <td className={a.clave}>{fila.password}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {resultado.omitidos.length > 0 && <p className={a.ayuda}>Omitidas: {resultado.omitidos.map((o) => `${o.email ?? '#' + o.id} (${o.motivo})`).join(', ')}.</p>}
          </div>
        )}
      </Modal>
    </AccesosLayout>
  );
}
