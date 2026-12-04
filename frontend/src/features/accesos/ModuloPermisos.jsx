// Árbol de permisos por módulo, con el diseño del HRMS (PermisosPorModulo): un
// grupo por proyecto (Baía Kristal / Oliv / Configuración) y un checkbox por
// módulo. El checkbox del grupo marca/desmarca todos sus módulos de una; el
// acceso real depende únicamente de qué módulos tenga marcados -- no existe un
// permiso propio "acceso total a Baía Kristal". Compartido entre RolFormPage y
// RolDetallePage. Las etiquetas salen de config/modulosPorProyecto.js.
// Rediseño 2026-12-03 (mockups "Crear rol" y "Detalle de rol"): cada proyecto en una caja con borde, la cabecera gris con
// "N de M" y los módulos en tres columnas; el proyecto con algunos módulos marcados se ve a medias (guion) y al marcarlo se
// marcan todos.
import { Checkbox } from '../../components/ui/Checkbox.jsx';
import { MODULOS_POR_PROYECTO } from '../../config/modulosPorProyecto.js';
import styles from './PermisosPorModulo.module.css';

export function ModuloPermisos({ value, onChange }) {
  function toggleGrupo(claves) {
    const todosMarcados = claves.every((clave) => value.includes(clave));
    onChange(todosMarcados ? value.filter((clave) => !claves.includes(clave)) : [...new Set([...value, ...claves])]);
  }

  function toggleUno(clave) {
    onChange(value.includes(clave) ? value.filter((item) => item !== clave) : [...value, clave]);
  }

  return (
    <div className={styles.tree} role="tree" aria-label="Permisos por módulo">
      {MODULOS_POR_PROYECTO.map(({ proyecto, items }) => {
        const claves = items.map((item) => item.key);
        const marcados = claves.filter((clave) => value.includes(clave)).length;
        const todos = marcados === claves.length;
        const parcial = marcados > 0 && !todos;
        return (
          <div key={proyecto} className={styles.group} role="treeitem" aria-expanded="true">
            <div className={styles.cabeza}>
              <Checkbox
                className={`${styles.padre} ${parcial ? styles.parcial : ''}`}
                label={proyecto}
                checked={todos}
                aria-checked={parcial ? 'mixed' : undefined}
                onChange={() => toggleGrupo(claves)}
              />
              <span className={styles.conteo}>
                {marcados} de {claves.length}
              </span>
            </div>
            <div className={styles.children} role="group">
              {items.map((item) => (
                <Checkbox key={item.key} className={styles.child} label={item.label} checked={value.includes(item.key)} onChange={() => toggleUno(item.key)} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
