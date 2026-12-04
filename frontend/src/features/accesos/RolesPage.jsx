import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, ShieldCheck } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { SortHeader } from '../../components/ui/SortHeader.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { useSortableTable, ariaSort } from '../../hooks/useSortableTable.js';
import { listRoles } from '../../api/roles.js';
import { MODULOS_POR_PROYECTO } from '../../config/modulosPorProyecto.js';
import { AccesosLayout } from '../../components/layout/AccesosLayout.jsx';
import { ErrorCarga, FilaEstado, VacioSinDatos } from '../../components/estados/index.js';
import { FilasEsqueleto } from './FilasEsqueleto.jsx';
import p from '../../components/ui/Pagina.module.css';
import a from '../../components/layout/AccesosLayout.module.css';

const SORT_GETTERS = {
  nombre: (rol) => rol.nombre,
  usuarios: (rol) => rol.total_usuarios,
};

const MAX_MODULOS_VISIBLES = 4;

// "Proyecto · Módulo" para distinguir, por ejemplo, el Dashboard de Baía Kristal
// del de Oliv.
const ETIQUETAS_MODULO = Object.fromEntries(
  MODULOS_POR_PROYECTO.flatMap(({ proyecto, items }) => items.map((item) => [item.key, `${proyecto} · ${item.label}`]))
);

// Mismo diseño que la lista de roles del HRMS (migración de diseño
// 2026-10-05): una fila por rol con su tipo (sistema / personalizado), a qué
// módulos da acceso y cuántas cuentas lo tienen (enlaza a esas cuentas).
// Rediseño 2026-12-03 (mockup "Roles"): la tabla va en una tarjeta de lista con título, ayuda y "Crear rol", las cuentas a la
// derecha y el pie "Mostrando N de M roles".
export function RolesPage() {
  const navigate = useNavigate();
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { sortedRows: sortedRoles, sort, toggleSort } = useSortableTable(roles, SORT_GETTERS);

  const cargar = useCallback(() => {
    setLoading(true);
    setError(null);
    listRoles()
      .then((res) => setRoles(res.data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  return (
    <AccesosLayout>
      <section className={p.lista} aria-label="Roles y permisos">
        <div className={p.listaCabeza}>
          <div className={a.cabeceraTexto}>
            <h2 className={a.seccionTitulo}>Roles y permisos</h2>
            <p className={a.seccionAyuda}>Un rol define qué módulos de cada proyecto puede abrir una cuenta. El rol de administrador es del sistema y lo abre todo.</p>
          </div>
          <Button variant="primary" onClick={() => navigate('/configuracion/roles/nuevo')}>
            <Plus size={16} aria-hidden="true" />
            Crear rol
          </Button>
        </div>

        <div className={p.tableWrap} aria-busy={loading}>
          <table className={p.table}>
            <thead>
              <tr>
                <th aria-sort={ariaSort(sort, 'nombre')}>
                  <SortHeader label="Rol" sortKey="nombre" sort={sort} onSort={toggleSort} />
                </th>
                <th>Acceso</th>
                <th aria-sort={ariaSort(sort, 'usuarios')} className={p.num}>
                  <SortHeader label="Cuentas" sortKey="usuarios" sort={sort} onSort={toggleSort} />
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <FilasEsqueleto columnas={3} filas={4} />
              ) : error ? (
                <FilaEstado columnas={3}>
                  <ErrorCarga titulo="No se pudo cargar la lista de roles." mensaje={error} onReintentar={cargar} />
                </FilaEstado>
              ) : roles.length === 0 ? (
                <FilaEstado columnas={3}>
                  <VacioSinDatos titulo="Todavía no hay roles" texto="Cuando crees uno, aparecerá aquí." accion={{ texto: 'Crear rol', to: '/configuracion/roles/nuevo' }} />
                </FilaEstado>
              ) : (
                sortedRoles.map((rol) => {
                  const visibles = rol.permisos.slice(0, MAX_MODULOS_VISIBLES);
                  return (
                    <tr key={rol.id} className={p.rowLink} onClick={() => navigate(`/configuracion/roles/${rol.id}/editar`)}>
                      <td>
                        <div className={p.celda}>
                          <span className={a.cuadro}>
                            <ShieldCheck size={18} strokeWidth={1.75} aria-hidden="true" />
                          </span>
                          <span className={p.dosLineas}>
                            <span className={a.rolNombre}>{rol.nombre}</span>
                            <span>{rol.es_admin ? 'Rol del sistema' : 'Personalizado'}</span>
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className={a.insignias}>
                          {rol.es_admin ? (
                            <Badge variant="info">Acceso total</Badge>
                          ) : rol.permisos.length === 0 ? (
                            <span className={p.muted}>Sin módulos</span>
                          ) : (
                            <>
                              {visibles.map((clave) => (
                                <Badge key={clave} variant="neutral">
                                  {ETIQUETAS_MODULO[clave] ?? clave}
                                </Badge>
                              ))}
                              {rol.permisos.length > visibles.length && <Badge variant="info">+{rol.permisos.length - visibles.length}</Badge>}
                            </>
                          )}
                        </div>
                      </td>
                      <td className={p.num} onClick={(event) => event.stopPropagation()}>
                        {rol.total_usuarios > 0 ? (
                          <Link to={`/configuracion/usuarios?rol=${encodeURIComponent(rol.nombre)}`} className={a.enlace}>
                            {rol.total_usuarios}
                          </Link>
                        ) : (
                          <span className={p.muted}>0</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!loading && !error && <Pagination page={1} pageSize={Math.max(1, roles.length)} total={roles.length} onPageChange={() => {}} sustantivo="roles" singular="rol" />}
      </section>
    </AccesosLayout>
  );
}
