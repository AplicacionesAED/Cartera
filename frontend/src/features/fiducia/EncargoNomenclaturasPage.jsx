// Destino de "click en un encargo" (Baía Kristal): la ficha del encargo con sus unidades (Nomenclatura), resueltas desde
// Negocio -- cada una abre el detalle completo en ApartamentoDetallePage.jsx. El listado de hojas crudas del Excel
// (EncargoHojasPage.jsx) queda como vista secundaria, enlazada desde la cabecera. Rediseño 2026-12-03 (mockup "Ficha del
// encargo"): cabecera con "Ver hojas del Excel", Editar y Eliminar; franja de cifras y la tabla de unidades en tarjeta.
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FileSpreadsheet, Search, Table2 } from 'lucide-react';
import { BackLink } from '../../components/ui/BackLink.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { CabeceraFicha } from '../../components/ui/Ficha.jsx';
import { EstadoFiduciaBadge } from '../../components/ui/EstadoFiduciaBadge.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { CargaDetalle, ErrorCarga, FilaEstado, RegistroNoEncontrado, VacioSinDatos, VacioSinResultados } from '../../components/estados/index.js';
import { getEncargo, getNomenclaturas, updateEncargo, removeEncargo } from '../../api/fiducia.js';
import { formatCOP } from '../../utils/format.js';
import { descripcionProyecto } from '../../utils/proyectos.js';
import { FilasCarga } from '../inventario/FilasCarga.jsx';
import { AccionesEncargo } from './AccionesEncargo.jsx';
import { fechaYHora } from './HojasVistas.jsx';
import bt from '../../components/ui/Button.module.css';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import l from '../inventario/Listas.module.css';

const PAGE_SIZE = 50;
const COLUMNAS = 5;
const n = (valor) => Number(valor ?? 0).toLocaleString('es-CO');

function useDebounce(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

function iniciales(nombre = '') {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  return `${partes[0]?.[0] ?? ''}${partes.length > 1 ? partes[partes.length - 1][0] : ''}`.toUpperCase() || '?';
}

export function EncargoNomenclaturasPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [encargo, setEncargo] = useState(null);
  const [errorEncargo, setErrorEncargo] = useState(null);
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState(null);
  // Unidades y movimientos de todo el encargo (la primera carga, sin búsqueda): la franja no cambia al buscar.
  const [resumen, setResumen] = useState(null);
  const [search, setSearch] = useState('');
  const [pagina, setPagina] = useState(1);
  const [cargando, setCargando] = useState(true);
  const debouncedSearch = useDebounce(search);

  const cargarEncargo = useCallback(() => {
    setErrorEncargo(null);
    getEncargo(id)
      .then((res) => setEncargo(res.data))
      .catch((err) => setErrorEncargo(err));
  }, [id]);

  const cargar = useCallback(async (s, pag) => {
    setCargando(true);
    setError(null);
    try {
      const res = await getNomenclaturas(id, { search: s || undefined, page: pag, limit: PAGE_SIZE });
      setResultado(res.data);
      if (!s) setResumen({ unidades: res.data.pagination?.total ?? 0, movimientos: res.data.totalMovimientos ?? 0 });
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, [id]);

  useEffect(() => { cargarEncargo(); }, [cargarEncargo]);
  useEffect(() => { setPagina(1); cargar(debouncedSearch, 1); }, [debouncedSearch, cargar]);

  if (errorEncargo) {
    if (errorEncargo.status === 404 || errorEncargo.status === 400) {
      return <RegistroNoEncontrado titulo="Este encargo no existe o fue eliminado" volverA="/fiducia" textoVolver="Volver a Encargos" />;
    }
    return <ErrorCarga titulo="No se pudo cargar el encargo." mensaje={errorEncargo.message} onReintentar={cargarEncargo} />;
  }
  if (!encargo) return <CargaDetalle />;

  const items = resultado?.data ?? [];
  const total = resultado?.pagination?.total ?? 0;
  const hojas = encargo.hojas ?? [];
  const descripcion = descripcionProyecto(encargo.codigo);
  const [fechaCorreo, horaCorreo] = fechaYHora(encargo.email_fecha);
  const abrir = (item) => navigate(`/fiducia/${id}/apartamento/${encodeURIComponent(item.referencia)}`);

  const cifras = [
    { label: 'Unidades', valor: resumen ? n(resumen.unidades) : '…', nota: 'Resueltas desde Negocios', grande: true },
    { label: 'Movimientos', valor: resumen ? n(resumen.movimientos) : '…', nota: 'En todas las unidades' },
    { label: 'Hojas del Excel', valor: n(hojas.length), nota: hojas.map((h) => h.nombre_hoja).join(' y ') || 'Sin hojas' },
    { label: 'Fecha del correo', valor: fechaCorreo ?? '—', nota: horaCorreo },
  ];

  return (
    <div className={p.page}>
      <BackLink to="/fiducia">Encargos</BackLink>

      <CabeceraFicha
        cuadrado
        iniciales={<FileSpreadsheet size={26} strokeWidth={1.75} />}
        titulo={encargo.nombre}
        pildora={encargo.codigo ? <Badge variant="neutral">Código {encargo.codigo}</Badge> : null}
        meta={[descripcion, encargo.archivo_nombre && `Archivo ${encargo.archivo_nombre}`].filter(Boolean).join(' · ') || 'Encargo fiduciario'}
        lado={
          <>
            <Link to={`/fiducia/${id}/hojas`} className={`${bt.button} ${bt.secondary}`} style={{ textDecoration: 'none' }}>
              <Table2 size={16} aria-hidden="true" />
              Ver hojas del Excel
            </Link>
            <AccionesEncargo
              encargo={encargo}
              api={{ update: updateEncargo, remove: removeEncargo }}
              volverA="/fiducia"
              avisoEliminar="Se borrarán todas sus hojas."
              onGuardado={(dato) => setEncargo((prev) => ({ ...prev, ...dato }))}
            />
          </>
        }
      />

      <section className={p.kpis} aria-label="Cifras">
        {cifras.map((c) => (
          <div key={c.label} className={p.kpi}>
            <span className={p.kpiLabel}>{c.label}</span>
            <span className={`${r.cifra} ${c.grande ? '' : r.cifraChica}`}>{c.valor}</span>
            {c.nota && <span className={r.kpiNota}>{c.nota}</span>}
          </div>
        ))}
      </section>

      <section className={p.lista} aria-label="Unidades del encargo">
        <div className={p.listaCabeza}>
          <h2 className={p.listaTitulo}>Unidades del encargo</h2>
          {resultado && <Badge variant="neutral">{n(total)} {total === 1 ? 'unidad' : 'unidades'}</Badge>}
        </div>
        <div className={r.herramientas}>
          <label className={`${r.buscador} ${l.buscador}`}>
            <Search size={16} aria-hidden="true" />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nomenclatura, inventario o comprador…" aria-label="Buscar unidades" />
          </label>
        </div>

        <div className={p.tableWrap}>
          <table className={`${p.table} ${l.tarjetas}`}>
            <thead>
              <tr>
                <th>Unidad</th>
                <th>Comprador</th>
                <th>Estado</th>
                <th className={p.num}>Saldo actual</th>
                <th className={p.num}>Movimientos</th>
              </tr>
            </thead>
            <tbody>
              {error ? (
                <FilaEstado columnas={COLUMNAS}>
                  <ErrorCarga titulo="No se pudieron cargar las unidades del encargo." mensaje={error} onReintentar={() => cargar(debouncedSearch, pagina)} />
                </FilaEstado>
              ) : cargando && !resultado ? (
                <FilasCarga columnas={COLUMNAS} />
              ) : items.length === 0 ? (
                <FilaEstado columnas={COLUMNAS}>
                  {search ? (
                    <VacioSinResultados titulo="Ninguna unidad coincide con la búsqueda" onLimpiar={() => setSearch('')} />
                  ) : (
                    <VacioSinDatos titulo="Todavía no hay unidades en este encargo" texto='Se cargan al reconstruir los negocios desde la fiducia, en Negocios.' />
                  )}
                </FilaEstado>
              ) : (
                items.map((item) => {
                  const saldoNum = item.saldoActual ? parseFloat(item.saldoActual) : 0;
                  return (
                    <tr key={item.referencia} className={l.filaClicable} tabIndex={0} onClick={() => abrir(item)} onKeyDown={(e) => e.key === 'Enter' && abrir(item)}>
                      <td>
                        <span className={l.dosLineas}>
                          <span className={l.principal}>{item.nomenclatura}</span>
                          {(item.tipo || item.inventario) && <span className={l.sub}>{String(item.tipo || item.inventario).toLowerCase()}</span>}
                        </span>
                      </td>
                      <td data-etiqueta="Comprador" className={l.ancha}>
                        {item.compradorPrincipal ? (
                          <span className={l.persona}>
                            <span className={l.iniciales} aria-hidden="true">{iniciales(item.compradorPrincipal)}</span>
                            <span className={l.dosLineas}>
                              <span className={l.principal}>{item.compradorPrincipal}</span>
                              {item.nroId && <span className={l.sub}>{item.nroId}</span>}
                            </span>
                          </span>
                        ) : (
                          <span className={l.muted}>Sin comprador</span>
                        )}
                      </td>
                      <td data-etiqueta="Estado">{item.estado ? <EstadoFiduciaBadge estado={item.estado} real /> : <span className={l.muted}>—</span>}</td>
                      <td className={p.num} data-etiqueta="Saldo actual">{saldoNum ? <span className={l.dinero}>{formatCOP(saldoNum)}</span> : <span className={l.muted}>—</span>}</td>
                      <td className={`${p.num} ${l.secundario}`} data-etiqueta="Movimientos">{n(item.totalMovimientos)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {!error && total > 0 && (
          <Pagination
            page={pagina}
            pageSize={PAGE_SIZE}
            total={total}
            onPageChange={(pag) => { setPagina(pag); cargar(debouncedSearch, pag); }}
            sustantivo="unidades"
            singular="unidad"
          />
        )}
      </section>
    </div>
  );
}
