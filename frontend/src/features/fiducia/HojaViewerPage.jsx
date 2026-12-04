import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CargaDetalle, ErrorCarga, RegistroNoEncontrado } from '../../components/estados/index.js';
import { getEncargo, getHoja } from '../../api/fiducia.js';
import { HojaVisorVista } from './HojasVistas.jsx';

export function HojaViewerPage() {
  const { id, hojaId } = useParams();
  const [hoja, setHoja] = useState(null);
  const [nombreEncargo, setNombreEncargo] = useState(null);
  const [pagina, setPagina] = useState(1);
  const [error, setError] = useState(null);

  const cargar = useCallback(() => {
    setError(null);
    getHoja(id, hojaId, { page: pagina, limit: 200 })
      .then((res) => setHoja(res.data))
      .catch((err) => setError(err));
  }, [id, hojaId, pagina]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Solo para la frase del subtítulo ("del Excel de P.A. …").
  useEffect(() => {
    getEncargo(id).then((res) => setNombreEncargo(res.data.nombre)).catch(() => {});
  }, [id]);

  if (error) {
    if (error.status === 404 || error.status === 400) {
      return <RegistroNoEncontrado titulo="Esta hoja no existe o fue eliminada" volverA={`/fiducia/${id}/hojas`} textoVolver="Volver a las hojas" />;
    }
    return <ErrorCarga titulo="No se pudo cargar la hoja." mensaje={error.message} onReintentar={cargar} />;
  }
  if (!hoja) return <CargaDetalle />;

  return <HojaVisorVista hoja={hoja} pagina={pagina} onPagina={setPagina} volverA={`/fiducia/${id}/hojas`} nombreEncargo={nombreEncargo} />;
}
