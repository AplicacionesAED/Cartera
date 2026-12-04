// Ruta /inventario/exportar: elegir las columnas del Excel de Inmuebles de Baía Kristal.
import { ExportarInmueblesPage } from './ExportarInmueblesPage.jsx';
import { etiquetaEtapa } from '../../utils/etapas.js';
import { etiquetaEstadoFiducia } from '../../components/ui/EstadoFiduciaBadge.jsx';
import { cargarInmueblesBK, construirGruposBK, exportarInmueblesBK } from './exportarInmuebles.js';

const CONFIG = {
  titulo: 'Exportar inmuebles a Excel',
  subtitulo: 'Inventario de Baía Kristal (Zoho)',
  volverA: '/inventario',
  volverTexto: 'Inmuebles',
  filtrosVacios: { search: '', categoria: [], estado: [], estadoFiducia: [], etapa: [], frente: [], torre: [] },
  cargarDatos: cargarInmueblesBK,
  construirGrupos: construirGruposBK,
  exportar: exportarInmueblesBK,
  seleccionInicial: ['nomenclaturaCompleta'],
  // Solo para mostrarlo: el nombre real lo pone exportarInmueblesBK.
  nombreArchivo: `inmuebles-baia-kristal-${new Date().toISOString().slice(0, 10)}.xlsx`,
  notaFormato: 'Una hoja con fila de total del precio unitario',
  etiquetasFiltros: { search: 'Búsqueda', etapa: 'Etapa', frente: 'Frente', torre: 'Torre', categoria: 'Categoría', estado: 'Estado CRM', estadoFiducia: 'Estado fiducia' },
  etiquetaValor: (campo, v) => (campo === 'etapa' ? etiquetaEtapa(v) : campo === 'torre' ? `Torre ${v}` : campo === 'estadoFiducia' ? etiquetaEstadoFiducia(v) : v),
};

export function ExportarInmueblesBKPage() {
  return <ExportarInmueblesPage config={CONFIG} />;
}
