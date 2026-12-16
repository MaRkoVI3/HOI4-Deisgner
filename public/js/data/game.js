// Read-side helpers over the data generated from the game files
// (public/js/data/hoi4/, written by scripts/import-hoi4.mjs).

import { SUB_UNITS } from './hoi4/units.js';
import { EQUIPMENT } from './hoi4/equipment.js';
import { MODULES, MODULE_CATEGORIES } from './hoi4/modules.js';
import { UPGRADES } from './hoi4/upgrades.js';
import { GRAND_DOCTRINES, SUBDOCTRINES, DOCTRINE_TRACKS, DOCTRINE_FOLDERS } from './hoi4/doctrines.js';
import { GAME_VERSION } from './hoi4/meta.js';

export { SUB_UNITS, EQUIPMENT, MODULES, MODULE_CATEGORIES, UPGRADES, GRAND_DOCTRINES, SUBDOCTRINES, DOCTRINE_TRACKS, DOCTRINE_FOLDERS, GAME_VERSION };

const ARCHETYPE_ONLY = ['is_archetype', 'is_buildable', 'group_by'];
const cache = new Map();

/** Full stats of an equipment variant: its archetype's fields with its own on top. */
export function equipmentStats(id) {
  if (cache.has(id)) return cache.get(id);
  const own = EQUIPMENT[id];
  if (!own) return null;
  let out = own;
  const arch = own.archetype && own.archetype !== id ? EQUIPMENT[own.archetype] : null;
  if (arch) {
    out = { ...arch, ...own };
    for (const k of ARCHETYPE_ONLY) delete out[k];
  }
  cache.set(id, out);
  return out;
}

/**
 * Variants of an archetype, oldest first. Some archetypes also own premade
 * designs (light_tank_equipment_2 under light_tank_chassis); when variants named
 * after the archetype exist (light_tank_chassis_2), only those are returned.
 */
export function variantsOf(archetype) {
  const all = Object.values(EQUIPMENT).filter((e) => e.archetype === archetype && e.id !== archetype);
  const named = all.filter((e) => e.id.startsWith(`${archetype}_`));
  return (named.length ? named : all)
    .sort((a, b) => (a.year ?? 0) - (b.year ?? 0) || a.id.localeCompare(b.id))
    .map((e) => equipmentStats(e.id));
}

/** Newest variant of an archetype available in `year` (falls back to the oldest). */
export function variantForYear(archetype, year) {
  const list = variantsOf(archetype).filter((v) => v.is_buildable !== false);
  const ok = list.filter((v) => (v.year ?? 0) <= year);
  return ok.length ? ok[ok.length - 1] : list[0] ?? null;
}

/** Modules a slot accepts (by category), optionally limited to a year. */
export function modulesForSlot(slot, year = Infinity) {
  const cats = new Set(slot?.allowed_module_categories ?? []);
  return Object.values(MODULES).filter((m) => cats.has(m.category) && (m.year ?? 0) <= year);
}
