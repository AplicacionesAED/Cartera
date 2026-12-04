// Hojas crudas de un Excel de Oliv subido -- calcada de
// fiducia/EncargoHojasPage.jsx (Baía Kristal). A diferencia de Baía Kristal
// (donde clickear un encargo va primero a una página de Nomenclaturas, que
// cruza con Negocio), acá esta es la página directa al clickear un encargo
// en la lista -- no hay todavía reglas para cruzar estos movimientos con un
// Negocio de Oliv (columnas aún no definidas). Por eso aquí viven también
// Editar y Eliminar el encargo (rediseño 2026-12-03, mockup "Hojas del Excel · Oliv").
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CargaDetalle, ErrorCarga, RegistroNoEncontrado } from '../../components/estados/index.js';
import { getEncargoOliv, updateEncargoOliv, removeEncargoOliv } from '../../api/oliv.js';
import { EncargoHojasVista, fechaCorta, fechaYHora } from '../fiducia/HojasVistas.jsx';
import { AccionesEncargo } from '../fiducia/AccionesEncargo.jsx';

export function OlivEncargoHojasPage() {
  const { id } = useParams();
  const [encargo, setEncargo] = useState(null);
  const [error, setError] = useState(null);

  const cargar = useCallback(() => {
    setError(null);
    getEncargoOliv(id)
      .then((res) => setEncargo(res.data))
      .catch((err) => setError(err));
  }, [id]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  if (error) {
    if (error.status === 404 || error.status === 400) {
      return <RegistroNoEncontrado titulo="Este encargo no existe o fue eliminado" volverA="/oliv/encargos" textoVolver="Volver a Encargos" />;
    }
    return <ErrorCarga titulo="No se pudo cargar el encargo." mensaje={error.message} onReintentar={cargar} />;
  }
  if (!encargo) return <CargaDetalle />;

  const [importado, hora] = fechaYHora(encargo.creado_en);
  return (
    <EncargoHojasVista
      encargo={encargo}
      volverA="/oliv/encargos"
      volverLabel="Encargos"
      rutaHoja={(hojaId) => `/oliv/encargos/${id}/hojas/${hojaId}`}
      meta={[encargo.fecha && `Fecha del Excel ${fechaCorta(encargo.fecha)}`, encargo.archivo_nombre && `Archivo ${encargo.archivo_nombre}`].filter(Boolean).join(' · ')}
      notaFilas="Una por unidad"
      cifras={[
        { label: 'Fecha del Excel', valor: encargo.fecha ? fechaCorta(encargo.fecha) : '—', nota: 'Elegida al importar' },
        { label: 'Importado', valor: importado ?? '—', nota: hora },
      ]}
      acciones={
        <AccionesEncargo
          encargo={encargo}
          api={{ update: updateEncargoOliv, remove: removeEncargoOliv }}
          conFecha
          volverA="/oliv/encargos"
          avisoEliminar="Se borrarán todas sus hojas y movimientos."
          onGuardado={(dato) => setEncargo((prev) => ({ ...prev, ...dato }))}
        />
      }
      ayuda="Las hojas del archivo sin interpretar. Sus filas son los movimientos de Oliv y se cruzan con los negocios por el encargo."
      volverLista="/oliv/encargos"
    />
  );
}
