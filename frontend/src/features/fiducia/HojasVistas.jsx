// Vistas compartidas de las hojas crudas de un Excel de encargo (Baía Kristal y Oliv): el listado de hojas de un encargo y el
// visor de una hoja. Cada página hace su propio fetch (API distinta) y delega el dibujo acá. Rediseño 2026-12-03 (mockups
// "Hojas del Excel", "Hojas del Excel · Oliv", "Visor de hoja" y "Encargo sin hojas"): cabecera blanca, franja de cifras y
// tablas en tarjeta.
import { Link, useNavigate } from 'react-router-dom';
import { FileSpreadsheet, Table2 } from 'lucide-react';
import { BackLink } from '../../components/ui/BackLink.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { CabeceraFicha } from '../../components/ui/Ficha.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { formatCelda } from '../../utils/formatCelda.js';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import bt from '../../components/ui/Button.module.css';
import l from '../inventario/Listas.module.css';
import ee from '../../components/estados/estados.module.css';
import styles from './Encargos.module.css';

const n = (valor) => Number(valor ?? 0).toLocaleString('es-CO');

// "2 dic 2026" (es-CO escribe "2 de dic de 2026": se arma con las partes).
function diaMesAnio(d, timeZone) {
  const partes = Object.fromEntries(new Intl.DateTimeFormat('es-CO', { timeZone, day: 'numeric', month: 'short', year: 'numeric' }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${partes.day} ${partes.month.replace('.', '')} ${partes.year}`;
}

// "2 dic 2026" y "7:42 a. m.".
export function fechaYHora(valor) {
  if (!valor) return [null, null];
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) return [null, null];
  return [
    diaMesAnio(d),
    d.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' }),
  ];
}

// Fecha sin hora ('2026-11-30', DATEONLY) como "30 nov 2026", sin correrse de día por la zona horaria.
export function fechaCorta(valor) {
  if (!valor) return null;
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) return null;
  return diaMesAnio(d, 'UTC');
}

// `meta`: línea bajo el título; `cifras`: celdas de la franja después de "Hojas" y "Filas"; `acciones`: botones de la cabecera;
// `ayuda`: texto bajo el título de la lista; `volverLista`: ruta de la lista de encargos (estado "Encargo sin hojas").
export function EncargoHojasVista({ encargo, volverA, volverLabel, rutaHoja, meta, cifras = [], acciones = null, ayuda, notaFilas = 'Sumando todas las hojas', volverLista }) {
  const navigate = useNavigate();
  const hojas = encargo.hojas ?? [];
  const totalFilas = hojas.reduce((suma, h) => suma + (Number(h.total_filas) || 0), 0);
  const todas = [
    { label: 'Hojas en el Excel', valor: n(hojas.length), nota: 'Tal cual llegaron', grande: true },
    { label: 'Filas en total', valor: n(totalFilas), nota: notaFilas },
    ...cifras,
  ];
  return (
    <div className={p.page}>
      <BackLink to={volverA}>{volverLabel}</BackLink>

      <CabeceraFicha
        cuadrado
        iniciales={<FileSpreadsheet size={26} strokeWidth={1.75} />}
        titulo={encargo.nombre}
        pildora={encargo.codigo ? <Badge variant="neutral">Código {encargo.codigo}</Badge> : null}
        meta={meta}
        lado={acciones}
      />

      <section className={p.kpis} aria-label="Cifras">
        {todas.map((c) => (
          <div key={c.label} className={p.kpi}>
            <span className={p.kpiLabel}>{c.label}</span>
            <span className={`${r.cifra} ${c.grande ? '' : r.cifraChica}`}>{c.valor}</span>
            {c.nota && <span className={r.kpiNota}>{c.nota}</span>}
          </div>
        ))}
      </section>

      <section className={p.lista} aria-label="Hojas del Excel">
        <div className={p.listaCabeza}>
          <h2 className={p.listaTitulo}>Hojas del Excel</h2>
          <Badge variant="neutral">{n(hojas.length)} {hojas.length === 1 ? 'hoja' : 'hojas'}</Badge>
        </div>
        {ayuda && <p className={styles.ayudaLista}>{ayuda}</p>}
        <div className={p.tableWrap}>
          <table className={p.table}>
            <thead>
              <tr>
                <th>Hoja</th>
                <th className={p.num}>Filas</th>
              </tr>
            </thead>
            <tbody>
              {hojas.length === 0 ? (
                <tr>
                  <td colSpan={2}>
                    <div className={ee.bloque}>
                      <span className={`${ee.circulo} ${ee.neutro}`}>
                        <FileSpreadsheet size={22} strokeWidth={1.75} aria-hidden="true" />
                      </span>
                      <div className={ee.textosMarco}>
                        <h2 className={ee.tituloMarco}>Este encargo no tiene hojas</h2>
                        <p className={ee.cuerpo}>El archivo se importó pero no traía hojas con datos. Vuelve a importarlo desde Encargos o elimina este encargo.</p>
                      </div>
                      {volverLista && (
                        <div className={ee.acciones}>
                          <Link to={volverLista} className={`${bt.button} ${bt.secondary}`} style={{ textDecoration: 'none' }}>
                            Ir a Encargos
                          </Link>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                hojas.map((hoja) => (
                  <tr key={hoja.id} className={l.filaClicable} tabIndex={0} onClick={() => navigate(rutaHoja(hoja.id))} onKeyDown={(e) => e.key === 'Enter' && navigate(rutaHoja(hoja.id))}>
                    <td>
                      <span className={l.celdaIcono}>
                        <span className={l.icono}>
                          <Table2 size={18} strokeWidth={1.75} aria-hidden="true" />
                        </span>
                        <Link to={rutaHoja(hoja.id)} className={l.enlace} onClick={(e) => e.stopPropagation()}>
                          {hoja.nombre_hoja}
                        </Link>
                      </span>
                    </td>
                    <td className={p.num}>
                      <span className={l.dinero}>{n(hoja.total_filas)}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

// `nombreEncargo`: para la frase del subtítulo (puede llegar después de la hoja).
export function HojaVisorVista({ hoja, pagina, onPagina, volverA, nombreEncargo }) {
  const totalFilas = hoja.pagination ? hoja.pagination.total : hoja.filas.length;
  const limite = hoja.pagination?.limit ?? hoja.filas.length;
  const desde = hoja.filas.length ? (pagina - 1) * limite + 1 : 0;
  const hasta = (pagina - 1) * limite + hoja.filas.length;
  return (
    <div className={p.page}>
      <BackLink to={volverA}>Hojas del Excel</BackLink>

      <div className={p.header}>
        <div className={`${p.headerText} ${l.encabezadoTexto}`}>
          <h1 className={p.title}>{hoja.nombreHoja}</h1>
          <p className={p.subtitle}>
            La hoja {hoja.nombreHoja} del Excel{nombreEncargo ? ` de ${nombreEncargo}` : ''}, tal cual llegó de la fiduciaria: {n(totalFilas)} filas y {n(hoja.columnas.length)} columnas, sin cruzar con los negocios.
          </p>
        </div>
      </div>

      <section className={p.lista} aria-label={`Hoja ${hoja.nombreHoja}`}>
        <div className={p.listaCabeza}>
          <h2 className={p.listaTitulo}>{hoja.filas.length ? `Filas ${n(desde)}–${n(hasta)}` : 'Sin filas'}</h2>
          <span className={l.sub}>Desliza a la derecha para ver todas las columnas</span>
        </div>
        <div className={styles.visorWrap} data-lenis-prevent>
          <table className={p.table}>
            <thead>
              <tr>
                {hoja.columnas.map((c, i) => (
                  <th key={i}>{c || `Col ${i + 1}`}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {hoja.filas.map((fila, i) => (
                <tr key={i}>
                  {hoja.columnas.map((col, ci) => (
                    <td key={ci}>{formatCelda(col, fila[ci]) ?? '—'}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {hoja.pagination && <Pagination page={pagina} pageSize={hoja.pagination.limit} total={hoja.pagination.total} onPageChange={onPagina} sustantivo="filas" singular="fila" />}
      </section>
    </div>
  );
}
