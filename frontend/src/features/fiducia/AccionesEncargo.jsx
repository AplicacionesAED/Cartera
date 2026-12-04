// Botones "Editar" y "Eliminar" de la ficha de un encargo (Baía Kristal y Oliv). Rediseño 2026-12-03: antes eran iconos en
// cada fila de la lista; ahora viven en la cabecera de la ficha. Editar abre un diálogo con nombre y código (y la fecha del
// Excel en Oliv); eliminar pide confirmación y vuelve a la lista.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Pencil, Trash2 } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { useAvisos, useConfirmar } from '../../components/estados/index.js';
import styles from './Encargos.module.css';

// api: { update, remove }; `avisoEliminar`: qué más se borra; `onGuardado(encargoActualizado)`.
export function AccionesEncargo({ encargo, api, conFecha = false, volverA, avisoEliminar, onGuardado }) {
  const navigate = useNavigate();
  const avisos = useAvisos();
  const confirmar = useConfirmar();
  const [editando, setEditando] = useState(false);
  const [form, setForm] = useState({ nombre: '', codigo: '', fecha: '' });
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);
  const [eliminando, setEliminando] = useState(false);

  function abrirEdicion() {
    setForm({ nombre: encargo.nombre ?? '', codigo: encargo.codigo ?? '', fecha: encargo.fecha ?? '' });
    setError(null);
    setEditando(true);
  }

  async function guardar(e) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      const res = await api.update(encargo.id, conFecha ? form : { nombre: form.nombre, codigo: form.codigo });
      setEditando(false);
      avisos.exito('Encargo guardado.');
      onGuardado?.(res.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  }

  async function eliminar() {
    const ok = await confirmar({
      titulo: `¿Eliminar el encargo "${encargo.nombre}"?`,
      texto: `${avisoEliminar} Esta acción no se puede deshacer.`,
      boton: 'Eliminar',
    });
    if (!ok) return;
    setEliminando(true);
    try {
      await api.remove(encargo.id);
      avisos.exito('Encargo eliminado.');
      navigate(volverA, { replace: true });
    } catch (err) {
      avisos.error(err.message);
      setEliminando(false);
    }
  }

  return (
    <>
      <Button variant="secondary" onClick={abrirEdicion}>
        <Pencil size={16} aria-hidden="true" />
        Editar
      </Button>
      <Button variant="secondary" className={styles.botonPeligro} onClick={eliminar} disabled={eliminando}>
        <Trash2 size={16} aria-hidden="true" />
        {eliminando ? 'Eliminando…' : 'Eliminar'}
      </Button>

      <Modal
        open={editando}
        onClose={() => !guardando && setEditando(false)}
        title="Editar encargo"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditando(false)} disabled={guardando}>
              Cancelar
            </Button>
            <Button type="submit" form="form-editar-encargo" disabled={guardando || !form.nombre.trim()}>
              {guardando ? 'Guardando…' : 'Guardar'}
            </Button>
          </>
        }
      >
        <form id="form-editar-encargo" className={styles.formEditar} onSubmit={guardar}>
          <label>
            Nombre del encargo
            <input className={styles.campo} value={form.nombre} onChange={(e) => setForm((f) => ({ ...f, nombre: e.target.value }))} required />
          </label>
          <label>
            Código
            <input className={styles.campo} value={form.codigo} onChange={(e) => setForm((f) => ({ ...f, codigo: e.target.value }))} />
          </label>
          {conFecha && (
            <label>
              Fecha del Excel
              <input className={styles.campo} type="date" value={form.fecha} onChange={(e) => setForm((f) => ({ ...f, fecha: e.target.value }))} required />
            </label>
          )}
          {error && (
            <p className={styles.formError} role="alert">
              {error}
            </p>
          )}
        </form>
      </Modal>
    </>
  );
}
