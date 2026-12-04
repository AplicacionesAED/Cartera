// Informe de ventas de Oliv (todos los negocios con oportunidad) dentro del Resumen, bajo el Consolidado: las mismas
// datos y el mismo cálculo que la pantalla Cartera en Gestión (GET /oliv/resumen/cartera-mora), filtrada por la Torre y
// el Estado del inmueble de la barra del Resumen, en una lista en tarjeta de la familia. Clic en una fila abre el negocio.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { ErrorCarga, FilaEstado, VacioSinResultados } from '../../components/estados/index.js';
import { getCarteraMoraOliv } from '../../api/olivResumen.js';
import { descargarCarteraOliv } from './exportarCarteraOliv.js';
import { EncabezadoInformeVentasOliv, FilaInformeVentasOliv, COLUMNAS_INFORME_VENTAS_OLIV } from './TablaInformeVentasOliv.jsx';
import dashStyles from '../dashboard/Dashboard.module.css';
import p from '../../components/ui/Pagina.module.css';
import styles from '../cartera-mora/CarteraMoraPage.module.css';

const LIMIT = 50;

export function SeccionCarteraOliv({ torre, estadoInmueble }) {
  const navigate = useNavigate();
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [pagina, setPagina] = useState(1);
  const [sort, setSort] = useState({ key: null, direction: null });
  const [exportando, setExportando] = useState(false);
  const ultimaPeticion = useRef(0);

  // Cambiar un filtro vuelve a la primera página.
  const clave = JSON.stringify([torre, estadoInmueble]);
  useEffect(() => { setPagina(1); }, [clave]);

  useEffect(() => {
    const id = ++ultimaPeticion.current;
    setCargando(true);
    getCarteraMoraOliv({
      vista: 'todos',
      torre: torre?.length ? torre : undefined,
      estadoInmueble: estadoInmueble?.length ? estadoInmueble : undefined,
      sortBy: sort.key ?? undefined,
      sortDir: sort.direction ?? undefined,
      page: pagina,
      limit: LIMIT,
    })
      .then((res) => {
        if (id !== ultimaPeticion.current) return;
        setResultado(res.data);
        setError(null);
      })
      .catch((err) => { if (id === ultimaPeticion.current) setError(err.message); })
      .finally(() => { if (id === ultimaPeticion.current) setCargando(false); });
  }, [clave, sort, pagina]); // eslint-disable-line react-hooks/exhaustive-deps

  function toggleSort(key) {
    setSort((prev) => {
      if (prev.key !== key) return { key, direction: 'asc' };
      if (prev.direction === 'asc') return { key, direction: 'desc' };
      return { key: null, direction: null };
    });
    setPagina(1);
  }

  // Excel con TODAS las filas que cumplen los filtros y el orden actuales (no solo la página que se ve).
  async function exportar() {
    setExportando(true);
    try {
      const res = await getCarteraMoraOliv({
        vista: 'todos',
        torre: torre?.length ? torre : undefined,
        estadoInmueble: estadoInmueble?.length ? estadoInmueble : undefined,
        sortBy: sort.key ?? undefined,
        sortDir: sort.direction ?? undefined,
        page: 1,
        limit: 9999,
      });
      await descargarCarteraOliv(res.data.data, `oliv-informe-de-ventas-${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (err) {
      setError(err.message);
    } finally {
      setExportando(false);
    }
  }

  // Clic en la fila abre el negocio, salvo que sea sobre un enlace o que se esté seleccionando texto.
  function abrirFila(e, fila) {
    if (e.target.closest('a, button, input, select')) return;
    if (window.getSelection()?.toString()) return;
    navigate(`/oliv/negocios/${fila.id}`);
  }

  const filas = resultado?.data ?? [];
  const paginacion = resultado?.pagination;

  return (
    <section className={p.lista} aria-label="Informe de ventas">
      <div className={p.listaCabeza}>
        <div>
          <h2 className={p.listaTitulo}>Informe de ventas</h2>
          <p className={styles.ayudaLista}>
            Todos los negocios de Oliv con oportunidad, con los datos del comprador y los valores del negocio. Filtrado por torre y estado del inmueble de la barra de arriba.
          </p>
        </div>
        <Button variant="secondary" onClick={exportar} disabled={exportando || cargando || !paginacion || paginacion.total === 0}>
          <Download size={16} /> {exportando ? 'Exportando…' : 'Exportar a Excel'}
        </Button>
      </div>

      {resultado && resultado.cotizacionesDisponibles === false && <div className={dashStyles.formError}>No se pudo leer el plan de pagos de las cotizaciones (Centro de Aplicaciones Comerciales). Sin ese plan no se calcula la mora y esta tabla sale con la mora en cero. Revisa que esa aplicación esté en línea y vuelve a cargar.</div>}
      {error ? (
        <ErrorCarga titulo="No se pudo cargar el informe de ventas." mensaje={error} onReintentar={() => setSort((s) => ({ ...s }))} />
      ) : (
        <>
          <div className={`${p.tableWrap} ${cargando ? styles.recargando : ''}`} data-lenis-prevent aria-busy={cargando}>
            <table className={p.table} style={{ minWidth: 1900 }}>
              <thead>
                <EncabezadoInformeVentasOliv sort={sort} onSort={toggleSort} />
              </thead>
              <tbody>
                {cargando && !resultado ? (
                  <FilaEstado columnas={COLUMNAS_INFORME_VENTAS_OLIV}><span className={styles.muted}>Cargando…</span></FilaEstado>
                ) : filas.length === 0 ? (
                  <FilaEstado columnas={COLUMNAS_INFORME_VENTAS_OLIV}><VacioSinResultados titulo="Ningún negocio coincide con estos filtros" /></FilaEstado>
                ) : (
                  filas.map((f) => <FilaInformeVentasOliv key={f.id} f={f} onClick={(e) => abrirFila(e, f)} />)
                )}
              </tbody>
            </table>
          </div>
          {paginacion && <Pagination page={pagina} pageSize={paginacion.limit} total={paginacion.total} onPageChange={setPagina} sustantivo="negocios" singular="negocio" />}
        </>
      )}
    </section>
  );
}
