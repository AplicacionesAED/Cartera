// Encargos fiduciarios de Baía Kristal: buscar + filtro por proyecto/código (con
// descripción legible) y subida de uno o varios Excel a la vez con un resumen de
// resultados. Editar y eliminar un encargo se hace desde su ficha
// (EncargoNomenclaturasPage.jsx). La interfaz vive en EncargosLista.jsx (compartida con Oliv).
import { listEncargos, uploadFiducia } from '../../api/fiducia.js';
import { EncargosLista } from './EncargosLista.jsx';

const CONFIG = {
  titulo: 'Encargos fiduciarios',
  subtitulo: 'Los Excel de movimientos que envía la fiduciaria por cada encargo de Baía Kristal. Abre uno para ver sus unidades, su saldo y las hojas del archivo.',
  claveFiltros: 'fiducia-encargos',
  rutaBase: '/fiducia',
  api: { list: listEncargos, upload: (file) => uploadFiducia(file) },
  conProyecto: true,
  conFecha: false,
};

export function EncargosListPage() {
  return <EncargosLista config={CONFIG} />;
}
