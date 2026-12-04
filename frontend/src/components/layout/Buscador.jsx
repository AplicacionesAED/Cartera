// Buscador del encabezado (Ctrl K; rediseno 2026-12-03, mismo diseno que Recursos Humanos y Bases Presupuestales). Busca en el
// servidor, en el proyecto activo del menu, negocios (por referencia, nomenclatura, comprador o cedula) e inmuebles (GET
// /negocios, /inventario, /oliv/negocios, /oliv/inmuebles con `search`, la misma busqueda de cada listado); cada fuente solo si la
// cuenta tiene su permiso. Con menos de 2 letras no busca.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Briefcase, Search } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext.jsx';
import { tienePermiso } from '../../utils/permisos.js';
import { listNegocios } from '../../api/negocios.js';
import { listInventario } from '../../api/inventario.js';
import { listInmueblesOliv, listNegociosOliv } from '../../api/oliv.js';
import styles from './Topbar.module.css';

const POR_FUENTE = 5;

// Como se lee cada resultado en cada proyecto (mismos datos que muestran las filas de Negocios e Inmuebles).
const FUENTES = {
  baia: {
    negocios: {
      permiso: 'negocios',
      listar: listNegocios,
      ruta: (n) => `/negocios/${n.id}`,
      titulo: (n) => (n.datos?.Nomenclatura ? `Apto ${n.datos.Nomenclatura}` : n.referencia) || n.id,
      detalle: (n) => [n.compradores?.[0]?.nombre?.replace(/^\d+\s+/, '').replace(/\s*\(\d+\.?\d*%\)\s*$/, ''), n.referencia && `Ref. ${n.referencia}`].filter(Boolean),
    },
    inmuebles: {
      permiso: 'inventario',
      listar: listInventario,
      ruta: (i) => `/inventario/${i.id}`,
      titulo: (i) => i.nombre || '(sin nombre)',
      detalle: (i) => [i.proyecto, i.categoria, i.estado].filter(Boolean),
    },
  },
  oliv: {
    negocios: {
      permiso: 'oliv-negocios',
      listar: listNegociosOliv,
      ruta: (n) => `/oliv/negocios/${n.id}`,
      titulo: (n) => n.unidad || n.referencia,
      detalle: (n) => [n.comprador, n.unidad && n.referencia && `Ref. ${n.referencia}`].filter(Boolean),
    },
    inmuebles: {
      permiso: 'oliv-inmuebles',
      listar: listInmueblesOliv,
      ruta: (i) => `/oliv/inmuebles/${i.id}`,
      titulo: (i) => i.codigoUnidad || '(sin código)',
      detalle: (i) => [i.torre && `Torre ${i.torre}`, i.categoria, i.estado].filter(Boolean),
    },
  },
};

export function Buscador({ proyecto }) {
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [resultados, setResultados] = useState({ negocios: [], inmuebles: [] });
  const ref = useRef(null);
  const inputRef = useRef(null);
  const puede = (permiso) => tienePermiso(usuario?.roles, permiso, usuario?.permisosPorRol, usuario?.esAdmin);
  const fuentes = FUENTES[proyecto] ?? FUENTES.baia;
  const verNegocios = puede(fuentes.negocios.permiso);
  const verInmuebles = puede(fuentes.inmuebles.permiso);

  useEffect(() => {
    const atajo = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener('keydown', atajo);
    return () => window.removeEventListener('keydown', atajo);
  }, []);

  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => ref.current && !ref.current.contains(e.target) && setAbierto(false);
    document.addEventListener('mousedown', fuera);
    return () => document.removeEventListener('mousedown', fuera);
  }, [abierto]);

  const q = texto.trim();

  // Se busca en el servidor, con un pequeno retraso mientras se escribe.
  useEffect(() => {
    if (q.length < 2) {
      setResultados({ negocios: [], inmuebles: [] });
      return undefined;
    }
    let vigente = true;
    const pedir = (ver, fuente) =>
      ver
        ? fuente
            .listar({ search: q, page: 1, limit: POR_FUENTE })
            .then((r) => r.data?.data ?? [])
            .catch(() => [])
        : Promise.resolve([]);
    const id = setTimeout(() => {
      Promise.all([pedir(verNegocios, fuentes.negocios), pedir(verInmuebles, fuentes.inmuebles)]).then(([negocios, inmuebles]) => {
        if (vigente) setResultados({ negocios: negocios.slice(0, POR_FUENTE), inmuebles: inmuebles.slice(0, POR_FUENTE) });
      });
    }, 250);
    return () => {
      vigente = false;
      clearTimeout(id);
    };
  }, [q, proyecto, verNegocios, verInmuebles]); // eslint-disable-line react-hooks/exhaustive-deps

  const hay = resultados.negocios.length + resultados.inmuebles.length > 0;

  const ir = (ruta) => {
    setAbierto(false);
    setTexto('');
    inputRef.current?.blur();
    navigate(ruta);
  };

  if (!verNegocios && !verInmuebles) return <span className={styles.buscador} />;

  const grupos = [
    { clave: 'negocios', fuente: fuentes.negocios, Icono: Briefcase, tipo: 'Negocio' },
    { clave: 'inmuebles', fuente: fuentes.inmuebles, Icono: Building2, tipo: 'Inmueble' },
  ];

  return (
    <div ref={ref} className={styles.buscador}>
      <label className={styles.caja}>
        <Search size={16} strokeWidth={2} aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          aria-label="Buscar negocio, cliente o inmueble"
          placeholder="Buscar negocio, cliente o inmueble…"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setAbierto(true);
          }}
          onFocus={() => setAbierto(true)}
          onKeyDown={(e) => e.key === 'Escape' && (setAbierto(false), e.currentTarget.blur())}
        />
        <kbd className={styles.atajo}>Ctrl K</kbd>
      </label>
      {abierto && q.length >= 2 && (
        <div className={styles.resultados} role="listbox" aria-label="Resultados">
          {!hay && <p className={styles.vacio}>Sin resultados para “{q}”.</p>}
          {grupos.map(({ clave, fuente, Icono, tipo }) =>
            resultados[clave].map((fila) => (
              <button key={`${clave}${fila.id}`} type="button" role="option" aria-selected="false" className={styles.resultado} onClick={() => ir(fuente.ruta(fila))}>
                <span className={styles.resultadoIcono}>
                  <Icono size={16} strokeWidth={1.8} aria-hidden="true" />
                </span>
                <span className={styles.avisoTexto}>
                  <strong>{fuente.titulo(fila)}</strong>
                  <span>{[tipo, ...fuente.detalle(fila)].join(' · ')}</span>
                </span>
              </button>
            )),
          )}
        </div>
      )}
    </div>
  );
}
