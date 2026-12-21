// Read-side helpers over the data generated from the game files
// (public/js/data/hoi4/, written by scripts/import-hoi4.mjs).

import { SUB_UNITS } from './hoi4/units.js';
import { EQUIPMENT } from './hoi4/equipment.js';
import { MODULES, MODULE_CATEGORIES } from './hoi4/modules.js';
import { UPGRADES, UPGRADE_TECH_YEARS } from './hoi4/upgrades.js';
import { GRAND_DOCTRINES, SUBDOCTRINES, DOCTRINE_TRACKS, DOCTRINE_FOLDERS } from './hoi4/doctrines.js';
import { GAME_VERSION } from './hoi4/meta.js';
import { COMBAT_DEFINES, TERRAIN_TYPES, TACTICS, TACTIC_PHASES, LEADER_SKILLS, LEADER_TRAITS, AIR_DEFINES, NAVAL_DEFINES } from './hoi4/combat.js';

export { SUB_UNITS, EQUIPMENT, MODULES, MODULE_CATEGORIES, UPGRADES, UPGRADE_TECH_YEARS, GRAND_DOCTRINES, SUBDOCTRINES, DOCTRINE_TRACKS, DOCTRINE_FOLDERS, GAME_VERSION, COMBAT_DEFINES, TERRAIN_TYPES, TACTICS, TACTIC_PHASES, LEADER_SKILLS, LEADER_TRAITS, AIR_DEFINES, NAVAL_DEFINES };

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
    // Slots marked `inherit` (one by one, or all at once) come from the archetype.
    if (own.module_slots && typeof own.module_slots === 'object') {
      out.module_slots = {};
      for (const [slot, def] of Object.entries(own.module_slots)) out.module_slots[slot] = def === 'inherit' ? arch.module_slots?.[slot] : def;
    } else if (own.module_slots === 'inherit' || own.module_slots === undefined) {
      out.module_slots = arch.module_slots;
    }
    if (own.default_modules && arch.default_modules) out.default_modules = { ...arch.default_modules, ...own.default_modules };
  }
  // Upgrades are declared once on the first variant and carry down the parent chain.
  if (!out.upgrades) {
    for (let p = own.parent, guard = 0; p && EQUIPMENT[p] && guard < 20; p = EQUIPMENT[p].parent, guard++) {
      if (EQUIPMENT[p].upgrades) { out = { ...out, upgrades: EQUIPMENT[p].upgrades }; break; }
    }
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
