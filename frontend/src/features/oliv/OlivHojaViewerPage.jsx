// Visor de una hoja cruda del Excel de Oliv -- calcado de
// fiducia/HojaViewerPage.jsx (Baía Kristal), tabla genérica columnas+filas
// tal cual llegaron del Excel, sin asumir ningún nombre de columna.
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CargaDetalle, ErrorCarga, RegistroNoEncontrado } from '../../components/estados/index.js';
import { getEncargoOliv, getHojaOliv } from '../../api/oliv.js';
import { HojaVisorVista } from '../fiducia/HojasVistas.jsx';

export function OlivHojaViewerPage() {
  const { id, hojaId } = useParams();
  const [hoja, setHoja] = useState(null);
  const [nombreEncargo, setNombreEncargo] = useState(null);
  const [pagina, setPagina] = useState(1);
  const [error, setError] = useState(null);

  const cargar = useCallback(() => {
    setError(null);
    getHojaOliv(id, hojaId, { page: pagina, limit: 200 })
      .then((res) => setHoja(res.data))
      .catch((err) => setError(err));
  }, [id, hojaId, pagina]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Solo para la frase del subtítulo ("del Excel de …").
  useEffect(() => {
    getEncargoOliv(id).then((res) => setNombreEncargo(res.data.nombre)).catch(() => {});
  }, [id]);

  if (error) {
    if (error.status === 404 || error.status === 400) {
      return <RegistroNoEncontrado titulo="Esta hoja no existe o fue eliminada" volverA={`/oliv/encargos/${id}`} textoVolver="Volver a las hojas" />;
    }
    return <ErrorCarga titulo="No se pudo cargar la hoja." mensaje={error.message} onReintentar={cargar} />;
  }
  if (!hoja) return <CargaDetalle />;

  return <HojaVisorVista hoja={hoja} pagina={pagina} onPagina={setPagina} volverA={`/oliv/encargos/${id}`} nombreEncargo={nombreEncargo} />;
}
