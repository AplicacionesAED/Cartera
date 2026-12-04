// Filas grises mientras carga una tabla de Configuracion (conservan la forma de la tabla), como FilasEsqueleto de Recursos Humanos.
// El kit components/estados de Cartera no la trae; vive aqui para no tocar el kit.
import s from './Accesos.module.css';

export function FilasEsqueleto({ columnas, filas = 6 }) {
  return Array.from({ length: filas }, (_, i) => (
    <tr key={i} aria-hidden="true">
      {Array.from({ length: columnas }, (_, c) => (
        <td key={c}>
          <span className={s.esqueleto} style={{ width: `${c === 0 && columnas > 3 ? 40 : 55 + ((i * 7 + c * 13) % 40)}%` }} />
        </td>
      ))}
    </tr>
  ));
}
