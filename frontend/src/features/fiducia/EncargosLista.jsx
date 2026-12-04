// Lista de encargos con importación de Excel -- compartida por Baía Kristal (EncargosListPage) y Oliv (OlivEncargosListPage),
// que solo difieren en la API, las rutas y dos detalles (filtro por proyecto y fecha del Excel). Rediseño 2026-12-03 (mockups
// "Encargos" y "Encargos · Oliv"): zona de importación con arrastrar y soltar, resultado de la última importación y una lista
// en tarjeta cuyas filas abren la ficha del encargo. Editar y eliminar un encargo se hace desde su ficha (AccionesEncargo.jsx).
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, FileSpreadsheet, Search, Upload, X as XIcon } from 'lucide-react';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { ErrorCarga, FilaEstado, VacioSinDatos, VacioSinResultados } from '../../components/estados/index.js';
import { useEstadoRetorno } from '../../hooks/useEstadoRetorno.js';
import { fechaCorta, fechaYHora } from './HojasVistas.jsx';
import { descripcionProyecto } from '../../utils/proyectos.js';
import { FiltroMultiple } from '../inventario/FiltroMultiple.jsx';
import { FilasCarga } from '../inventario/FilasCarga.jsx';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import l from '../inventario/Listas.module.css';
import styles from './Encargos.module.css';

const PAGE_SIZE = 20;
const n = (valor) => Number(valor ?? 0).toLocaleString('es-CO');

// config: { titulo, subtitulo, claveFiltros, rutaBase, api: { list, upload }, conProyecto, conFecha }
export function EncargosLista({ config }) {
  const { titulo, subtitulo, claveFiltros, rutaBase, api, conProyecto = false, conFecha = false } = config;
  const navigate = useNavigate();
  const filtrosVacios = conProyecto ? { search: '', proyecto: [] } : { search: '' };
  const [filtros, setFiltros] = useEstadoRetorno(`${claveFiltros}:filtros`, filtrosVacios);
  const [pagina, setPagina] = useEstadoRetorno(`${claveFiltros}:pagina`, 1);
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [subiendo, setSubiendo] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);
  const [resultadosSubida, setResultadosSubida] = useState(null);
  // Fecha del Excel a subir (solo Oliv) -- opcional, vacía = el backend usa hoy.
  const [fechaSubida, setFechaSubida] = useState('');
  const inputRef = useRef(null);

  async function cargar() {
    setCargando(true);
    setError(null);
    try {
      const res = await api.list({ ...filtros, page: pagina, limit: PAGE_SIZE });
      setResultado(res.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtros, pagina]);

  function actualizarFiltro(campo, valor) {
    setFiltros((prev) => ({ ...prev, [campo]: valor }));
    setPagina(1);
  }

  function limpiarFiltros() {
    setFiltros(filtrosVacios);
    setPagina(1);
  }

  async function handleFiles(fileList) {
    const files = [...fileList].filter((f) => /\.xlsx?$/i.test(f.name));
    if (files.length === 0) return;
    setSubiendo(true);
    setResultadosSubida(null);
    const out = [];
    for (const file of files) {
      try {
        const res = await api.upload(file, conFecha ? fechaSubida || undefined : undefined);
        out.push({ file: file.name, hojas: res.data.hojas?.length ?? 0, ok: true });
      } catch (err) {
        out.push({ file: file.name, error: err.message, ok: false });
      }
    }
    setResultadosSubida(out);
    setSubiendo(false);
    if (inputRef.current) inputRef.current.value = '';
    setPagina(1);
    cargar();
  }

  const meta = resultado ?? {};
  const filas = meta.data ?? [];
  const total = meta.pagination?.total ?? 0;
  const hayFiltros = Object.values(filtros).some((v) => (Array.isArray(v) ? v.length > 0 : v !== ''));
  // Oliv tiene su columna Fecha; Baía Kristal, la fecha del correo del que llegó el Excel.
  const conCorreo = !conFecha;
  const columnas = conFecha ? 5 : 4;
  const abrir = (enc) => navigate(`${rutaBase}/${enc.id}`);

  return (
    <div className={p.page}>
      <div className={p.header}>
        <div className={`${p.headerText} ${l.encabezadoTexto}`}>
          <h1 className={p.title}>{titulo}</h1>
          <p className={p.subtitle}>{subtitulo}</p>
        </div>
      </div>

      <section
        className={`${styles.dropzone} ${arrastrando ? styles.dropzoneActiva : ''}`}
        aria-label="Importar archivos de Excel"
        onDragOver={(e) => {
          e.preventDefault();
          setArrastrando(true);
        }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={(e) => {
          e.preventDefault();
          setArrastrando(false);
          handleFiles(e.dataTransfer.files);
        }}
      >
        <span className={styles.dropzoneIcono}>
          <Upload size={22} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <div className={styles.dropzoneTexto}>
          <p className={styles.dropzoneTitulo}>Importar archivos de Excel</p>
          <p className={styles.dropzoneAyuda}>Arrastra uno o varios archivos .xlsx aquí, o elígelos desde tu equipo.</p>
        </div>
        <div className={styles.dropzoneControles}>
          {conFecha && (
            <label className={styles.campoFecha}>
              Fecha del Excel (vacía = hoy)
              <input type="date" value={fechaSubida} onChange={(e) => setFechaSubida(e.target.value)} />
            </label>
          )}
          <Button variant="primary" onClick={() => inputRef.current?.click()} disabled={subiendo}>
            <Upload size={16} aria-hidden="true" />
            {subiendo ? 'Procesando…' : 'Importar Excel'}
          </Button>
        </div>
        <input ref={inputRef} type="file" accept=".xlsx,.xls" multiple className={styles.hiddenInput} onChange={(e) => handleFiles(e.target.files)} />
      </section>

      {resultadosSubida && (
        <div className={styles.resultados} role="status">
          <span className={styles.resultadosTitulo}>Resultado de la última importación</span>
          {resultadosSubida.map((res, i) => (
            <p key={i} className={res.ok ? styles.resultadoOk : styles.resultadoError}>
              {res.ok ? <Check size={14} aria-hidden="true" /> : <XIcon size={14} aria-hidden="true" />}
              <strong>{res.file}</strong>
              <span className={styles.resultadoDetalle}>
                — {res.ok ? `${res.hojas} hoja${res.hojas !== 1 ? 's' : ''} importada${res.hojas !== 1 ? 's' : ''}` : res.error}
              </span>
            </p>
          ))}
        </div>
      )}

      <section className={p.lista} aria-label="Encargos">
        <div className={p.listaCabeza}>
          <h2 className={p.listaTitulo}>Encargos</h2>
          {resultado && <Badge variant="neutral">{n(total)} {total === 1 ? 'encargo' : 'encargos'}</Badge>}
        </div>

        <div className={r.herramientas}>
          <label className={`${r.buscador} ${l.buscador}`}>
            <Search size={16} aria-hidden="true" />
            <input type="search" value={filtros.search} onChange={(e) => actualizarFiltro('search', e.target.value)} placeholder="Nombre, código, archivo…" aria-label="Buscar encargos" />
          </label>
          {conProyecto && (meta.codigos ?? []).length > 0 && (
            <FiltroMultiple
              etiqueta="Proyecto"
              options={meta.codigos.map((c) => ({ value: c, label: descripcionProyecto(c) || c }))}
              value={filtros.proyecto}
              onChange={(v) => actualizarFiltro('proyecto', v)}
            />
          )}
          {hayFiltros && (
            <button type="button" className={r.limpiar} onClick={limpiarFiltros}>
              Limpiar filtros
            </button>
          )}
        </div>

        <div className={p.tableWrap}>
          <table className={`${p.table} ${l.tarjetas}`}>
            <thead>
              <tr>
                {conFecha && <th>Fecha</th>}
                <th>Encargo</th>
                <th>Archivo</th>
                <th>Hojas</th>
                {conCorreo && <th>Fecha del correo</th>}
                {conFecha && <th>Importado</th>}
              </tr>
            </thead>
            <tbody>
              {error ? (
                <FilaEstado columnas={columnas}>
                  <ErrorCarga titulo="No se pudo cargar la lista de encargos." mensaje={error} onReintentar={cargar} />
                </FilaEstado>
              ) : cargando && !resultado ? (
                <FilasCarga columnas={columnas} filas={6} />
              ) : filas.length === 0 ? (
                <FilaEstado columnas={columnas}>
                  {hayFiltros ? (
                    <VacioSinResultados titulo="Ningún encargo coincide con estos filtros" onLimpiar={limpiarFiltros} />
                  ) : (
                    <VacioSinDatos titulo="Todavía no hay encargos" texto='Arrastra un Excel arriba o usa "Importar Excel" para comenzar.' />
                  )}
                </FilaEstado>
              ) : (
                filas.map((enc) => (
                  <tr key={enc.id} className={l.filaClicable} tabIndex={0} onClick={() => abrir(enc)} onKeyDown={(e) => e.key === 'Enter' && abrir(enc)}>
                    {conFecha && <td className={`${l.principal} ${p.nowrap}`}>{fechaCorta(enc.fecha) ?? '—'}</td>}
                    <td className={l.ancha}>
                      <span className={l.celdaIcono}>
                        <span className={l.icono}>
                          <FileSpreadsheet size={18} strokeWidth={1.75} aria-hidden="true" />
                        </span>
                        <span className={l.dosLineas}>
                          <span className={styles.encargoNombre}>
                            {enc.nombre}
                            {enc.codigo && <span className={l.etiqueta}>{enc.codigo}</span>}
                          </span>
                          {conProyecto && descripcionProyecto(enc.codigo) && <span className={l.sub}>{descripcionProyecto(enc.codigo)}</span>}
                        </span>
                      </span>
                    </td>
                    <td data-etiqueta="Archivo">
                      <span className={styles.archivoNombre} title={enc.archivo_nombre}>
                        {enc.archivo_nombre}
                      </span>
                    </td>
                    <td data-etiqueta="Hojas">
                      <span className={l.etiquetas}>
                        {(enc.hojas ?? []).map((h) => (
                          <span key={h.id} className={l.etiqueta}>
                            {h.nombre_hoja} ({n(h.total_filas)})
                          </span>
                        ))}
                      </span>
                    </td>
                    {conCorreo && <td className={`${l.secundario} ${p.nowrap}`} data-etiqueta="Fecha del correo">{enc.email_fecha ? fechaYHora(enc.email_fecha).join(', ') : '—'}</td>}
                    {conFecha && <td className={`${l.secundario} ${p.nowrap}`} data-etiqueta="Importado">{enc.creado_en ? fechaYHora(enc.creado_en).join(', ') : '—'}</td>}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {!error && total > 0 && <Pagination page={pagina} pageSize={PAGE_SIZE} total={total} onPageChange={setPagina} sustantivo="encargos" singular="encargo" />}
      </section>

      <p className={styles.notaPie}>Editar el nombre o el código de un encargo, o eliminarlo, se hace desde su ficha.</p>
    </div>
  );
}
