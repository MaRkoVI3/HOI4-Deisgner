// Equipment designer engine for tanks, planes and ships, using the game's own
// rules and data (public/js/data/hoi4/).
//
// Design shape: { name, year, frame, modules: { slotId: moduleId|null }, upgrades?: { upgradeId: level } }
// where `frame` is a game equipment variant (medium_tank_chassis_2,
// small_plane_airframe_1, ship_hull_light_2, ...).
//
// Stats follow the equipment designer:
//   stat = (base + Σ add_stats × (1 + frame.module_add_stats_multiplier[stat])
//               + mean(add_average_stats) + Σ level × upgrade.add_stats)
//          × (1 + Σ multiply_stats + Σ level × upgrade stat)

import { EQUIPMENT, MODULES, MODULE_CATEGORIES, UPGRADES, UPGRADE_TECH_YEARS, equipmentStats, variantsOf } from '../data/game.js';

export const KIND_ARCHETYPES = {
  tank: [
    'light_tank_chassis', 'medium_tank_chassis', 'heavy_tank_chassis', 'super_heavy_tank_chassis', 'modern_tank_chassis',
    'light_tank_destroyer_chassis', 'medium_tank_destroyer_chassis', 'heavy_tank_destroyer_chassis', 'super_heavy_tank_destroyer_chassis', 'modern_tank_destroyer_chassis',
    'light_tank_artillery_chassis', 'medium_tank_artillery_chassis', 'heavy_tank_artillery_chassis', 'super_heavy_tank_artillery_chassis', 'modern_tank_artillery_chassis',
    'light_tank_aa_chassis', 'medium_tank_aa_chassis', 'heavy_tank_aa_chassis', 'super_heavy_tank_aa_chassis', 'modern_tank_aa_chassis',
    'light_tank_flame_chassis', 'medium_tank_flame_chassis', 'heavy_tank_flame_chassis',
    'amphibious_tank_chassis', 'light_tank_amphibious_chassis', 'medium_tank_amphibious_chassis', 'heavy_tank_amphibious_chassis',
  ],
  plane: [
    'small_plane_airframe', 'small_plane_cas_airframe', 'small_plane_naval_bomber_airframe', 'small_plane_suicide_airframe',
    'cv_small_plane_airframe', 'cv_small_plane_cas_airframe', 'cv_small_plane_naval_bomber_airframe', 'cv_small_plane_suicide_airframe',
    'medium_plane_airframe', 'medium_plane_fighter_airframe', 'medium_plane_scout_plane_airframe',
    'large_plane_airframe', 'large_plane_maritime_patrol_plane_airframe',
  ],
  ship: ['ship_hull_light', 'ship_hull_cruiser', 'ship_hull_heavy', 'ship_hull_carrier', 'ship_hull_submarine'],
};

/** Families the frame picker offers, in order, with the variants available. */
export function frameFamilies(kind) {
  return KIND_ARCHETYPES[kind]
    .filter((a) => EQUIPMENT[a])
    .map((a) => ({ archetype: a, name: EQUIPMENT[a].name, variants: variantsOf(a).filter((v) => v.module_slots) }))
    .filter((f) => f.variants.length);
}

export function kindOfFrame(frameId) {
  const e = EQUIPMENT[frameId];
  const arch = e?.archetype ?? frameId;
  return Object.keys(KIND_ARCHETYPES).find((k) => KIND_ARCHETYPES[k].includes(arch)) ?? null;
}

/** Newest variant of an archetype available in `year`. */
export function frameForYear(archetype, year) {
  const list = variantsOf(archetype).filter((v) => v.module_slots);
  const ok = list.filter((v) => (v.year ?? 0) <= year);
  return (ok.length ? ok[ok.length - 1] : list[0]) ?? null;
}

const isSlotDef = (d) => d && typeof d === 'object' && Array.isArray(d.allowed_module_categories);

/** Slots of a frame, with categories widened by fitted modules (turret → gun). */
export function slotsOf(frame, modules = {}) {
  const f = typeof frame === 'string' ? equipmentStats(frame) : frame;
  if (!f?.module_slots) return [];
  const extra = {};
  for (const id of Object.values(modules)) {
    const m = id && MODULES[id];
    if (m?.allowed_module_categories && !Array.isArray(m.allowed_module_categories)) {
      for (const [slot, cats] of Object.entries(m.allowed_module_categories)) (extra[slot] ??= []).push(...[cats].flat());
    }
  }
  return Object.entries(f.module_slots).filter(([, d]) => isSlotDef(d)).map(([id, d]) => ({
    id,
    required: d.required === true,
    categories: [...new Set([...d.allowed_module_categories, ...(extra[id] ?? [])])],
    label: slotLabel(id, d),
  }));
}

const SLOT_LABELS = {
  turret_type_slot: 'Turret', main_armament_slot: 'Main armament', suspension_type_slot: 'Suspension', armor_type_slot: 'Armor',
  engine_type_slot: 'Engine', fixed_main_weapon_slot: 'Main weapon', fixed_auxiliary_weapon_slot_1: 'Auxiliary weapon',
  fixed_auxiliary_weapon_slot_2: 'Auxiliary weapon 2', fixed_ship_battery_slot: 'Main battery', fixed_ship_anti_air_slot: 'Anti-air',
  fixed_ship_fire_control_system_slot: 'Fire control', fixed_ship_radar_slot: 'Radar', fixed_ship_torpedo_slot: 'Torpedoes',
  fixed_ship_engine_slot: 'Engine', fixed_ship_armor_slot: 'Armor', fixed_ship_secondaries_slot: 'Secondary battery',
  fixed_ship_deck_slot_1: 'Flight deck', fixed_ship_deck_slot_2: 'Flight deck 2',
};
function slotLabel(id) {
  if (SLOT_LABELS[id]) return SLOT_LABELS[id];
  let m = /^special_type_slot_(\d+)$/.exec(id);
  if (m) return `Special ${m[1]}`;
  m = /^(front|mid|rear)_(\d+)_custom_slot$/.exec(id);
  if (m) return `${m[1][0].toUpperCase()}${m[1].slice(1)} slot ${m[2]}`;
  return id.replace(/^fixed_/, '').replace(/_slot$/, '').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

export const moduleName = (id) => MODULES[id]?.name ?? id;
export const categoryName = (cat) => MODULE_CATEGORIES[cat]?.name ?? cat;

const ROLE_NAMES = { anti_tank: 'tank destroyer', artillery: 'self-propelled artillery', anti_air: 'self-propelled anti-air', flame: 'flame tank', amphibious: 'amphibious tank' };
const asArr = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
const exactly = (types, t) => types.length === 1 && types[0] === t;

/** The role a tank frame needs its armament to allow (e.g. 'anti_tank'), if any. */
export function frameRole(frame) {
  const types = asArr(frame?.type);
  return types.find((t) => ROLE_NAMES[t]) ?? null;
}

/** Why `moduleId` cannot go in `slotId` right now, or null. */
export function moduleBlocker(design, slotId, moduleId) {
  const frame = equipmentStats(design.frame);
  const m = MODULES[moduleId];
  if (!frame || !m) return 'Unknown module';
  const others = { ...design.modules, [slotId]: null };
  const slot = slotsOf(frame, others).find((s) => s.id === slotId);
  if (!slot) return 'This slot does not exist on this frame';
  if (!slot.categories.includes(m.category)) return 'Does not fit this slot';
  if ((m.year ?? 0) > design.year) return `Not available until ${m.year}`;
  const types = asArr(frame.type);
  if (asArr(m.forbid_equipment_type).some((t) => types.includes(t))) return `Not allowed on a ${roleLabel(frame)}`;
  if (asArr(m.forbid_equipment_type_exact_match).some((t) => exactly(types, t))) return `Needs a specialised chassis (${asArr(m.allow_equipment_type).map((t) => ROLE_NAMES[t] ?? t).join(', ')})`;
  for (const oid of Object.values(others)) {
    const o = oid && MODULES[oid];
    if (!o) continue;
    const ex = o.forbid_equipment_type_exact_match_for_category;
    if (ex && typeof ex === 'object' && asArr(ex[m.category]).some((t) => exactly(types, t))) return `${o.name} cannot carry this on a plain ${roleLabel(frame)}`;
    if (asArr(o.forbid_module_categories).includes(m.category)) return `${o.name} rules this out`;
    if (asArr(m.forbid_module_categories).includes(o.category)) return `Cannot be combined with ${o.name}`;
  }
  const role = frameRole(frame);
  if (role && slotId === 'main_armament_slot' && !asArr(m.allow_equipment_type).includes(role)) return `Does not allow the ${ROLE_NAMES[role]} role`;
  for (const lim of frame.module_count_limit ?? []) {
    const hit = (x) => x && (lim.module ? x.id === lim.module : x.category === lim.category);
    if (!hit(m)) continue;
    const n = Object.values(others).filter((id) => hit(MODULES[id])).length + 1;
    const ok = { '<': n < lim.count, '<=': n <= lim.count, '=': n === lim.count, '>': true, '>=': true }[lim.op] ?? true;
    if (!ok) return `At most ${lim.op === '<' ? lim.count - 1 : lim.count} per design`;
  }
  return null;
}

function roleLabel(frame) {
  const role = frameRole(frame);
  if (role) return ROLE_NAMES[role];
  const k = kindOfFrame(frame.id);
  return k === 'tank' ? 'tank' : k === 'plane' ? 'airframe' : 'hull';
}

/** Modules a slot accepts, each with the reason it is blocked (or null). */
export function slotOptions(design, slotId) {
  const frame = equipmentStats(design.frame);
  const slot = slotsOf(frame, { ...design.modules, [slotId]: null }).find((s) => s.id === slotId);
  if (!slot) return [];
  return Object.values(MODULES)
    .filter((m) => slot.categories.includes(m.category))
    .map((m) => ({ module: m, blocker: moduleBlocker(design, slotId, m.id) }))
    .sort((a, b) => slot.categories.indexOf(a.module.category) - slot.categories.indexOf(b.module.category) || (a.module.year ?? 0) - (b.module.year ?? 0));
}

/** Upgrades of a frame with the max level reachable in the design year. */
export function upgradesOf(design) {
  const frame = equipmentStats(design.frame);
  return asArr(frame?.upgrades).map((id) => UPGRADES[id]).filter(Boolean).map((u) => {
    let max = u.max_level ?? 0;
    for (const [lvl, tech] of Object.entries(u.level_techs ?? {}).sort((a, b) => a[0] - b[0])) {
      if ((UPGRADE_TECH_YEARS[tech] ?? 0) > design.year) { max = Math.min(max, Number(lvl) - 1); break; }
    }
    return { upgrade: u, max };
  });
}

/** Drop modules and upgrade levels that are no longer allowed; fill fixed defaults. */
export function sanitize(design) {
  const frame = equipmentStats(design.frame);
  const out = { ...design, modules: {}, upgrades: {} };
  for (const slot of slotsOf(frame, design.modules ?? {})) out.modules[slot.id] = design.modules?.[slot.id] ?? null;
  // Resolve in slot order so a turret is checked before the gun it allows.
  for (const slot of slotsOf(frame, out.modules)) {
    const id = out.modules[slot.id];
    if (id && moduleBlocker(out, slot.id, id)) out.modules[slot.id] = null;
  }
  for (const { upgrade, max } of upgradesOf(out)) {
    const lvl = Math.max(0, Math.min(max, Math.round(Number(design.upgrades?.[upgrade.id] ?? 0))));
    if (lvl) out.upgrades[upgrade.id] = lvl;
  }
  return out;
}

/** A frame's default modules (as the game ships it), cleaned for the year. */
export function defaultDesign(frameId, year, name) {
  const frame = equipmentStats(frameId);
  const modules = {};
  for (const [slot, id] of Object.entries(frame?.default_modules ?? {})) modules[slot] = id && id !== 'empty' && MODULES[id] ? id : null;
  return sanitize({ name: name ?? frame?.name ?? 'New design', year, frame: frameId, modules, upgrades: {} });
}

const score = (m, role) => {
  const s = m.add_stats ?? {};
  if (role === 'anti_air') return (s.air_attack ?? 0) * 10 + (s.ap_attack ?? 0);
  if (role === 'artillery') return (s.soft_attack ?? 0) * 3 + (s.breakthrough ?? 0);
  return (s.ap_attack ?? 0) + (s.soft_attack ?? 0) * 1.5 + (s.hard_attack ?? 0) * 2;
};

/**
 * Fill every empty required slot with the newest allowed module (the gun is
 * picked for the frame's role). Used for the division designer's default
 * equipment and the "Auto-fill" button.
 */
export function autoFill(design) {
  let d = sanitize(design);
  const frame = equipmentStats(d.frame);
  const role = frameRole(frame);
  for (let pass = 0; pass < 2; pass++) {
    for (const slot of slotsOf(frame, d.modules)) {
      if (!slot.required || d.modules[slot.id]) continue;
      const ok = slotOptions(d, slot.id).filter((o) => !o.blocker).map((o) => o.module);
      if (!ok.length) continue;
      // Prefer the slot's first category (a fighter's guns before bomb racks), then the best gun or newest part.
      const cat = (m) => slot.categories.indexOf(m.category);
      const best = ok.sort((a, b) => cat(a) - cat(b)
        || (slot.id === 'main_armament_slot' ? score(b, role) - score(a, role) : 0)
        || (b.year ?? 0) - (a.year ?? 0))[0];
      d = { ...d, modules: { ...d.modules, [slot.id]: best.id } };
    }
  }
  return sanitize(d);
}

/** Every numeric stat of the finished design. */
export function computeStats(design) {
  const frame = equipmentStats(design.frame);
  if (!frame) return null;
  const add = {};
  const mult = {};
  const avg = {};
  const put = (o, k, v) => { o[k] = (o[k] ?? 0) + v; };
  const addMult = frame.module_add_stats_multiplier ?? {};
  const fitted = Object.values(design.modules ?? {}).map((id) => id && MODULES[id]).filter(Boolean);
  for (const m of fitted) {
    for (const [k, v] of Object.entries(m.add_stats ?? {})) put(add, k, v * (1 + (addMult[k] ?? 0)));
    for (const [k, v] of Object.entries(m.multiply_stats ?? {})) put(mult, k, v);
    for (const [k, v] of Object.entries(m.add_average_stats ?? {})) (avg[k] ??= []).push(v);
  }
  for (const [id, lvl] of Object.entries(design.upgrades ?? {})) {
    const u = UPGRADES[id];
    if (!u || !lvl) continue;
    for (const [k, v] of Object.entries(u.add_stats ?? {})) put(add, k, v * lvl);
    for (const [k, v] of Object.entries(u)) if (typeof v === 'number' && !['max_level'].includes(k)) put(mult, k, v * lvl);
  }
  const keys = new Set([...Object.keys(frame).filter((k) => typeof frame[k] === 'number'), ...Object.keys(add), ...Object.keys(avg), ...Object.keys(mult)]);
  const out = {};
  for (const k of keys) {
    if (['year', 'visual_level', 'priority', 'lend_lease_cost', 'air_map_icon_frame', 'interface_overview_category_index'].includes(k)) continue;
    const base = (typeof frame[k] === 'number' ? frame[k] : 0) + (add[k] ?? 0) + (avg[k] ? avg[k].reduce((a, b) => a + b, 0) / avg[k].length : 0);
    out[k] = base * (1 + (mult[k] ?? 0));
  }
  return out;
}

/** Stats plus validation, ready for the page and the division designer. */
export function computeDesign(design) {
  const frame = equipmentStats(design.frame);
  const stats = computeStats(design) ?? {};
  const slots = slotsOf(frame, design.modules ?? {});
  const missing = slots.filter((s) => s.required && !design.modules?.[s.id]).map((s) => s.label);
  const problems = [];
  const role = frameRole(frame);
  if (role && !Object.values(design.modules ?? {}).some((id) => asArr(MODULES[id]?.allow_equipment_type).includes(role))) {
    problems.push(`A ${ROLE_NAMES[role]} needs armament that allows that role.`);
  }
  if (kindOfFrame(design.frame) === 'plane' && (stats.thrust ?? 0) < (stats.weight ?? 0)) {
    problems.push(`Weight ${round(stats.weight)} is more than thrust ${round(stats.thrust)}: the plane cannot fly. Fit a stronger engine or lighter modules.`);
  }
  return { frame, stats, slots, missing, problems, valid: !missing.length && !problems.length };
}

const round = (v) => Math.round((v ?? 0) * 10) / 10;
