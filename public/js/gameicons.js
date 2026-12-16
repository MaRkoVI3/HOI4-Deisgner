// Icons extracted from the game (scripts/import-icons.mjs). `gameIcon(kind, id)`
// returns an <img> for a game id, or null when the game has no icon for it.

import { UNITS_ICONS, EQUIPMENT_ICONS, MODULES_ICONS, DOCTRINES_ICONS } from './data/hoi4/icons.js';
import { LEGACY_BATTALIONS, LEGACY_SUPPORT, LEGACY_DOCTRINES } from './data/legacy.js';

/** Path of the game icon, or null. Kinds: unit, equipment, module, doctrine. */
export function gameIconSrc(kind, id) {
  if (!id) return null;
  switch (kind) {
    case 'unit': return UNITS_ICONS[id] ?? UNITS_ICONS[LEGACY_BATTALIONS[id] ?? LEGACY_SUPPORT[id]] ?? null;
    case 'equipment': return EQUIPMENT_ICONS[id] ?? null;
    case 'module': return MODULES_ICONS[id] ?? null;
    case 'doctrine': return DOCTRINES_ICONS[id] ?? DOCTRINES_ICONS[LEGACY_DOCTRINES[id]] ?? null;
    default: return null;
  }
}

/** <img> for a game id (decorative unless `alt` is given), or null. */
export function gameIcon(kind, id, { alt = '', cls = '' } = {}) {
  const src = gameIconSrc(kind, id);
  if (!src) return null;
  const img = document.createElement('img');
  img.src = src;
  img.alt = alt;
  img.loading = 'lazy';
  img.decoding = 'async';
  img.className = `gicon${cls ? ` ${cls}` : ''}`;
  img.draggable = false;
  return img;
}
