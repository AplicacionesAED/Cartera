// Refleja en la direccion (?vista=) la pestaña que se ve. No crea entradas en el historial ni toca su state (ahi viven
// los filtros de useEstadoRetorno): cambia la direccion con history.replaceState. Asi:
//   - el panel de Uso del portal cuenta cada pestaña como una parte de la pagina (gateway/public/actividad.js lee ?vista);
//   - recargar, volver con Atras o abrir un enlace copiado muestra la misma pestaña.
// La pestaña por defecto no se escribe. Uso, igual que useState:
//   const [tab, setTab] = useVistaEnUrl(['resumen', 'conciliacion', 'movimientos'], 'resumen');
// Si la pestaña ya vive en otro estado (p. ej. en los filtros), solo se refleja: useReflejarVista(filtros.vista, 'inicial').
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

export function leerVista(valores, porDefecto, parametro = 'vista') {
  const v = new URLSearchParams(window.location.search).get(parametro);
  return valores.includes(v) ? v : porDefecto;
}

export function useReflejarVista(valor, porDefecto, parametro = 'vista') {
  const { pathname } = useLocation();
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!valor || valor === porDefecto) url.searchParams.delete(parametro);
    else url.searchParams.set(parametro, valor);
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
  }, [valor, porDefecto, parametro, pathname]);
}

export function useVistaEnUrl(valores, porDefecto, parametro = 'vista') {
  const [valor, setValor] = useState(() => leerVista(valores, porDefecto, parametro));
  useReflejarVista(valor, porDefecto, parametro);
  return [valor, setValor];
}
