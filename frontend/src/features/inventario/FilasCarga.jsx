// Filas de esqueleto dentro de una tabla mientras la lista carga (el lector de pantalla oye "Cargando…").
import l from './Listas.module.css';

const ANCHOS = ['70%', '55%', '80%', '45%', '60%'];

export function FilasCarga({ columnas, filas = 8 }) {
  return Array.from({ length: filas }, (_, i) => (
    <tr key={i} aria-hidden={i > 0 || undefined}>
      {Array.from({ length: columnas }, (_, c) => (
        <td key={c}>
          {i === 0 && c === 0 && (
            <span role="status" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
              Cargando…
            </span>
          )}
          <span className={l.sk} style={{ width: ANCHOS[(i + c) % ANCHOS.length] }} />
        </td>
      ))}
    </tr>
  ));
}
