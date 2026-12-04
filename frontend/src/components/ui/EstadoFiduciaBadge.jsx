// ESTADO FIDUCIA: el estado del negocio vinculado en la fiducia, VIP (respeta el del CRM) o LIBRE. En pantalla usa los 5
// tonos de la familia (rediseño 2026-12-03, mockups de Inmuebles y Encargos); los Excel exportados siguen con su color
// propio por estado (utils/estadosFiducia.js). Un LIBRE sin negocio vinculado lleva una alerta pequeña (`libreSinVinculo`):
// puede ser un inmueble realmente libre o uno que no se logró vincular con la fiducia.
import { TriangleAlert } from 'lucide-react';
import { Badge } from './Badge.jsx';
import { estadoVisible } from '../../utils/estadosFiducia.js';

const TONOS = {
  VENDIDO: 'success',
  PROMETIDO: 'success',
  ESCRITURA_AUTORIZADA: 'success',
  LIBRE: 'info',
  OPCIONADO: 'info',
  EN_RETIRO: 'warning',
  DESISTIDO: 'danger',
  CEDIDO: 'neutral',
  VIP: 'neutral',
};

const clave = (estado) => String(estado ?? '').trim().toUpperCase().replace(/\s+/g, '_');

// "ESCRITURA_AUTORIZADA" -> "Escritura autorizada"; "VIP" se queda en mayúsculas.
export function etiquetaEstadoFiducia(estado) {
  const texto = String(estado ?? '').replace(/_/g, ' ').trim();
  if (clave(estado) === 'VIP') return 'VIP';
  return texto.charAt(0).toUpperCase() + texto.slice(1).toLowerCase();
}

export const tonoBadgeFiducia = (estado) => TONOS[clave(estado)] ?? 'neutral';

// `real`: muestra el estado real (el detalle); sin él, los listados agrupan PROMETIDO, OPCIONADO, ESCRITURA_AUTORIZADA y VENDIDO como VENDIDO.
export function EstadoFiduciaBadge({ estado, libreSinVinculo, real = false }) {
  if (!estado) return null;
  const mostrado = real ? estado : estadoVisible(estado);
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <Badge variant={tonoBadgeFiducia(mostrado)}>{etiquetaEstadoFiducia(mostrado)}</Badge>
      {libreSinVinculo && (
        <span
          title="Sin negocio vinculado en la fiducia: se marca como libre."
          aria-label="Sin negocio vinculado en la fiducia"
          style={{ display: 'inline-flex', color: 'var(--color-warning-ink)' }}
        >
          <TriangleAlert size={14} aria-hidden="true" />
        </span>
      )}
    </span>
  );
}
