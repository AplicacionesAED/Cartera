// Selector compacto de la fila de herramientas (rediseño 2026-12-03, mockups de Inmuebles, Encargos y Movimientos): un botón de
// 40 px "Etiqueta: valor" que abre la misma lista con casillas de MultiSelect (buscador si hay más de 8 opciones, seleccionar
// todas, limpiar). Con algo elegido el botón se tiñe de azul claro. `options`: ['A'] o [{ value, label }]; `value`: arreglo
// (vacío = sin filtro, se lee `todos`). Con `unico` funciona como selección de uno (hoja de Oliv): elegir otra reemplaza.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import ms from '../../components/ui/MultiSelect.module.css';
import styles from './FiltroMultiple.module.css';

const normalizar = (o) => (o !== null && typeof o === 'object' ? { value: String(o.value), label: String(o.label ?? o.value) } : { value: String(o), label: String(o) });

export function FiltroMultiple({ etiqueta, options = [], value = [], onChange, todos = 'Todos', unico = false }) {
  const [abierto, setAbierto] = useState(false);
  const [consulta, setConsulta] = useState('');
  const ref = useRef(null);

  const opciones = useMemo(() => options.map(normalizar), [options]);
  const seleccion = useMemo(() => new Set((Array.isArray(value) ? value : value ? [value] : []).map(String)), [value]);
  const etiquetaDe = useMemo(() => new Map(opciones.map((o) => [o.value, o.label])), [opciones]);

  useEffect(() => {
    if (!abierto) return undefined;
    const cerrarFuera = (e) => ref.current && !ref.current.contains(e.target) && setAbierto(false);
    const cerrarEscape = (e) => e.key === 'Escape' && setAbierto(false);
    document.addEventListener('mousedown', cerrarFuera);
    document.addEventListener('keydown', cerrarEscape);
    return () => {
      document.removeEventListener('mousedown', cerrarFuera);
      document.removeEventListener('keydown', cerrarEscape);
    };
  }, [abierto]);

  useEffect(() => {
    if (!abierto) setConsulta('');
  }, [abierto]);

  const visibles = useMemo(() => {
    const q = consulta.trim().toLowerCase();
    return q ? opciones.filter((o) => o.label.toLowerCase().includes(q)) : opciones;
  }, [opciones, consulta]);

  const marcadas = opciones.filter((o) => seleccion.has(o.value)).map((o) => o.value);
  const todasVisiblesMarcadas = visibles.length > 0 && visibles.every((o) => seleccion.has(o.value));

  function emitir(sig) {
    onChange(opciones.map((o) => o.value).filter((x) => sig.has(x)));
  }

  function alternar(v) {
    if (unico) {
      onChange(seleccion.has(v) ? [] : [v]);
      setAbierto(false);
      return;
    }
    const sig = new Set(seleccion);
    if (sig.has(v)) sig.delete(v);
    else sig.add(v);
    emitir(sig);
  }

  const resumen =
    marcadas.length === 0 ? todos : marcadas.length === 1 ? etiquetaDe.get(marcadas[0]) : `${etiquetaDe.get(marcadas[0])} +${marcadas.length - 1}`;

  return (
    <div className={styles.wrap} ref={ref}>
      <button
        type="button"
        className={`${styles.boton} ${marcadas.length > 0 ? styles.activo : ''}`}
        onClick={() => setAbierto((a) => !a)}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-label={`${etiqueta}: ${resumen}`}
      >
        <span className={styles.etiqueta}>{etiqueta}:</span>
        <span className={styles.valor}>{resumen}</span>
        <ChevronDown size={14} className={styles.flecha} aria-hidden="true" />
      </button>

      {abierto && (
        <div className={ms.panel} role="listbox" aria-multiselectable={!unico}>
          {opciones.length > 8 && (
            <div className={ms.buscador}>
              <input type="text" className={styles.buscar} value={consulta} onChange={(e) => setConsulta(e.target.value)} placeholder="Buscar…" aria-label={`Buscar en ${etiqueta}`} autoFocus />
            </div>
          )}
          {!unico && (
            <div className={ms.acciones}>
              <button
                type="button"
                className={ms.accion}
                onClick={() => {
                  const sig = new Set(seleccion);
                  visibles.forEach((o) => (todasVisiblesMarcadas ? sig.delete(o.value) : sig.add(o.value)));
                  emitir(sig);
                }}
                disabled={visibles.length === 0}
              >
                {todasVisiblesMarcadas ? 'Quitar todas' : 'Seleccionar todas'}
              </button>
              <button type="button" className={ms.accion} onClick={() => onChange([])} disabled={marcadas.length === 0}>
                Limpiar
              </button>
            </div>
          )}
          <div className={ms.lista} data-lenis-prevent>
            {visibles.length === 0 && <div className={ms.vacio}>Sin opciones</div>}
            {visibles.map((o) => {
              const marcada = seleccion.has(o.value);
              return (
                <button key={o.value} type="button" role="option" aria-selected={marcada} className={`${ms.opcion} ${marcada ? ms.opcionMarcada : ''}`} onClick={() => alternar(o.value)}>
                  <span className={`${ms.caja} ${marcada ? ms.cajaMarcada : ''}`} aria-hidden="true">
                    {marcada && <Check size={12} strokeWidth={3} />}
                  </span>
                  <span className={ms.texto}>{o.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
