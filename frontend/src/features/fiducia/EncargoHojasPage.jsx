// Visor de las hojas crudas del Excel de un encargo -- en el legado
// (FiduciaDetalle.jsx, ruta /fiducia/:id) esta pantalla quedaba huérfana,
// sin ningún link real hacia ella (el click de la lista iba directo a
// EncargoNomenclaturasPage); acá se mantiene como vista secundaria,
// enlazada desde el header de esa página ("Ver hojas del Excel"), en vez de
// perderla del todo.
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CargaDetalle, ErrorCarga, RegistroNoEncontrado } from '../../components/estados/index.js';
import { getEncargo } from '../../api/fiducia.js';
import { descripcionProyecto } from '../../utils/proyectos.js';
import { EncargoHojasVista, fechaYHora } from './HojasVistas.jsx';

export function EncargoHojasPage() {
  const { id } = useParams();
  const [encargo, setEncargo] = useState(null);
  const [error, setError] = useState(null);

  const cargar = useCallback(() => {
    setError(null);
    getEncargo(id)
      .then((res) => setEncargo(res.data))
      .catch((err) => setError(err));
  }, [id]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  if (error) {
    if (error.status === 404 || error.status === 400) {
      return <RegistroNoEncontrado titulo="Este encargo no existe o fue eliminado" volverA="/fiducia" textoVolver="Volver a Encargos" />;
    }
    return <ErrorCarga titulo="No se pudo cargar el encargo." mensaje={error.message} onReintentar={cargar} />;
  }
  if (!encargo) return <CargaDetalle />;

  const [fecha, hora] = fechaYHora(encargo.email_fecha);
  return (
    <EncargoHojasVista
      encargo={encargo}
      volverA={`/fiducia/${id}`}
      volverLabel={encargo.nombre}
      rutaHoja={(hojaId) => `/fiducia/${id}/hojas/${hojaId}`}
      meta={[descripcionProyecto(encargo.codigo), encargo.archivo_nombre && `Archivo ${encargo.archivo_nombre}`].filter(Boolean).join(' · ')}
      cifras={[{ label: 'Fecha del correo', valor: fecha ?? '—', nota: hora }]}
      ayuda="Las hojas del archivo sin interpretar, para revisar lo que mandó la fiduciaria. Las unidades ya cruzadas están en la ficha del encargo."
      volverLista="/fiducia"
    />
  );
}
