import p from './Pagina.module.css';
import r from './Registro.module.css';

// Paginacion unica para toda tabla paginada del producto, con el pie de la familia (Bases, Contratacion): "Mostrando N de M
// <sustantivo>" siempre visible y, solo si hay mas de una pagina, el paginador compacto ("‹ Anterior" / "Pagina X de Y" /
// "Siguiente ›"). `sustantivo` va en plural ("empleados"); `singular` es opcional, para cuando el total es 1.
const n = (valor) => Number(valor ?? 0).toLocaleString('es-CO');

export function Pagination({ page, pageSize, total, onPageChange, sustantivo = 'registros', singular }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const mostrados = Math.max(0, Math.min(pageSize, total - (page - 1) * pageSize));

  return (
    <div className={p.listaPie}>
      <span>
        Mostrando {n(mostrados)} de {n(total)} {total === 1 && singular ? singular : sustantivo}
      </span>
      {totalPages > 1 && (
        <span className={r.paginas}>
          <button type="button" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
            ‹ Anterior
          </button>
          Página {page} de {totalPages}
          <button type="button" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
            Siguiente ›
          </button>
        </span>
      )}
    </div>
  );
}
