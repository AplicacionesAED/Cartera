// Estado comercial del inmueble en el CRM (Zoho en Baía Kristal, HubSpot en Oliv): Disponible/Reservado/Separado/Vendido/
// VIP… Vocabulario propio de Inventario, distinto del de Negocios, por eso es un badge aparte. Rediseño 2026-12-03: los 5
// tonos de la familia (mockups de Inmuebles): disponible en verde, reservado/separado/pendiente en ámbar, VIP en azul y
// vendido (y lo demás) en gris.
import { Badge } from './Badge.jsx';

const TONOS = [
  { test: (e) => e.includes('dispon'), variant: 'success' },
  { test: (e) => e.includes('vip'), variant: 'info' },
  { test: (e) => e.includes('reserv') || e.includes('separad') || e.includes('pend') || e.includes('stand'), variant: 'warning' },
];

export function EstadoInventarioBadge({ estado }) {
  if (!estado) return null;
  const e = estado.toLowerCase();
  const tono = TONOS.find((t) => t.test(e));
  return <Badge variant={tono?.variant ?? 'neutral'}>{estado}</Badge>;
}
