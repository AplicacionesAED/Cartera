// Ruta /oliv/inmuebles/exportar: elegir las columnas del Excel de Inmuebles de Oliv.
import { ExportarInmueblesPage } from '../inventario/ExportarInmueblesPage.jsx';
import { cargarInmueblesOliv, construirGruposOliv, exportarInmueblesOliv } from './exportarInmueblesOliv.js';

const CONFIG = {
  titulo: 'Exportar inmuebles a Excel',
  subtitulo: 'Unidades de Oliv (HubSpot)',
  volverA: '/oliv/inmuebles',
  volverTexto: 'Inmuebles',
  filtrosVacios: { search: '', torre: '', categoria: '', estado: '' },
  cargarDatos: cargarInmueblesOliv,
  construirGrupos: construirGruposOliv,
  exportar: exportarInmueblesOliv,
  seleccionInicial: ['nomenclaturaCompleta'],
  // Solo para mostrarlo: el nombre real lo pone exportarInmueblesOliv.
  nombreArchivo: `oliv-inmuebles-${new Date().toISOString().slice(0, 10)}.xlsx`,
  notaFormato: 'Una hoja con fila de total del valor comercial',
  etiquetasFiltros: { search: 'Búsqueda', torre: 'Torre', categoria: 'Categoría', estado: 'Estado' },
  etiquetaValor: (campo, v) => (campo === 'torre' ? `Torre ${v}` : v),
};

export function ExportarInmueblesOlivPage() {
  return <ExportarInmueblesPage config={CONFIG} />;
}
