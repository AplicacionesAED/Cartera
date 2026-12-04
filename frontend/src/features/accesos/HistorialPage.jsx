// Historial de cambios de administración sobre las cuentas. Backend:
// GET /usuarios/auditoria/historial (últimos 100). Mismo diseño que la lista de
// usuarios del HRMS (migración de diseño 2026-10-05): tabla en tarjeta, con la
// persona (avatar + nombre) y la acción como etiqueta.
// Rediseño 2026-12-03 (mockup "Historial"): una tarjeta de lista con título y ayuda, la fecha en dos líneas, la acción con su
// detalle al lado y el paginador común.
//
// El vocabulario de `accion` es simple a propósito -- AuditoriaUsuario registra
// 3 acciones ('crear'/'editar'/'desactivar', ver usuario.service.js). El detalle
// de QUÉ cambió en un 'editar' vive en el JSONB `detalle` (roles
// antes/después, passwordReseteada, activo) -- describirCambios() lo traduce.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge } from '../../components/ui/Badge.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { AccesosLayout } from '../../components/layout/AccesosLayout.jsx';
import { ErrorCarga, FilaEstado, VacioSinDatos } from '../../components/estados/index.js';
import { historialAuditoriaUsuarios } from '../../api/usuarios.js';
import { FilasEsqueleto } from './FilasEsqueleto.jsx';
import { iniciales, fmtFechaCorta, fmtHora } from './usuarioUtils.js';
import p from '../../components/ui/Pagina.module.css';
import a from '../../components/layout/AccesosLayout.module.css';
import s from './Accesos.module.css';

const PAGE_SIZE = 20;

const ACCION_BADGE = { crear: ['success', 'Creación'], editar: ['info', 'Edición'], desactivar: ['neutral', 'Desactivación'], eliminar_definitivo: ['danger', 'Eliminación'] };

function describirCambios(r) {
  const detalle = r.detalle;
  if (r.accion === 'crear') return `Creó la cuenta${detalle?.roles?.includes('ADMIN') ? ' (como administrador)' : ''}`;
  if (r.accion === 'desactivar') return 'Desactivó la cuenta';
  if (r.accion === 'eliminar_definitivo') return 'Eliminó la cuenta de forma permanente';
  if (r.accion === 'editar') {
    const partes = [];
    if (detalle?.roles) partes.push(`Actualizó los roles (${detalle.roles.despues.join(', ') || 'ninguno'})`);
    if (detalle?.passwordReseteada) partes.push('Restableció la contraseña');
    if (detalle?.activo === true) partes.push('Reactivó la cuenta');
    if (detalle?.activo === false) partes.push('Desactivó la cuenta');
    return partes.length ? partes.join(' · ') : 'Actualizó la cuenta';
  }
  return r.accion;
}

function Persona({ persona }) {
  const nombre = persona?.nombre ?? '—';
  return (
    <span className={s.persona}>
      <span className={`${p.avatar} ${s.avatarChico}`} aria-hidden="true">
        {iniciales(nombre === '—' ? '' : nombre)}
      </span>
      <span className={s.personaNombre}>{nombre}</span>
    </span>
  );
}

const COLUMNAS = 4;

export function HistorialPage() {
  const [registros, setRegistros] = useState(null);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);

  const cargar = useCallback(() => {
    setError(null);
    setRegistros(null);
    historialAuditoriaUsuarios()
      .then((res) => setRegistros(res.data))
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const visibles = useMemo(() => (registros ?? []).slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [registros, page]);

  return (
    <AccesosLayout>
      <section className={p.lista} aria-label="Historial">
        <div className={p.listaCabeza}>
          <div className={a.cabeceraTexto}>
            <h2 className={a.seccionTitulo}>Historial</h2>
            <p className={a.seccionAyuda}>Los últimos 100 cambios que se hicieron sobre las cuentas: quién creó, editó, desactivó o eliminó cada una, y qué cambió.</p>
          </div>
        </div>

        <div className={p.tableWrap} aria-busy={!registros && !error}>
          <table className={p.table}>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Hecho por</th>
                <th>Acción</th>
                <th>Cuenta afectada</th>
              </tr>
            </thead>
            <tbody>
              {error ? (
                <FilaEstado columnas={COLUMNAS}>
                  <ErrorCarga titulo="No se pudo cargar el historial." mensaje={error} onReintentar={cargar} />
                </FilaEstado>
              ) : !registros ? (
                <FilasEsqueleto columnas={COLUMNAS} />
              ) : registros.length === 0 ? (
                <FilaEstado columnas={COLUMNAS}>
                  <VacioSinDatos titulo="Todavía no hay cambios" texto="Cuando alguien cree o edite una cuenta, aparecerá aquí." />
                </FilaEstado>
              ) : (
                visibles.map((r) => {
                  const [variant, etiqueta] = ACCION_BADGE[r.accion] ?? ['neutral', r.accion];
                  return (
                    <tr key={r.id}>
                      <td className={p.nowrap}>
                        <span className={p.dosLineas}>
                          <span>{fmtFechaCorta(r.creado_en) ?? '—'}</span>
                          <span>{fmtHora(r.creado_en)}</span>
                        </span>
                      </td>
                      <td>
                        <Persona persona={r.actor} />
                      </td>
                      <td>
                        <span className={s.accion}>
                          <Badge variant={variant}>{etiqueta}</Badge>
                          <span className={s.accionTexto}>{describirCambios(r)}</span>
                        </span>
                      </td>
                      <td>
                        <Persona persona={r.usuario} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {registros && registros.length > 0 && <Pagination page={page} pageSize={PAGE_SIZE} total={registros.length} onPageChange={setPage} sustantivo="cambios" singular="cambio" />}
      </section>
    </AccesosLayout>
  );
}
