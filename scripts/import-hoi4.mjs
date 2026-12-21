#!/usr/bin/env node
// Generate public/js/data/hoi4/*.js from an installed copy of Hearts of Iron IV.
//
//   node scripts/import-hoi4.mjs ["F:/SteamLibrary/steamapps/common/Hearts of Iron IV"]
//
// The game folder can also come from the HOI4_PATH environment variable. The
// output is committed, so the site (and the Pi) never needs the game installed.
// Re-run this after a game patch.

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, Block, yes } from './pdx/parse.mjs';
import { readLocalisation, cleanText } from './pdx/loc.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public/js/data/hoi4');

export const GAME_CANDIDATES = [
  process.env.HOI4_PATH,
  'C:/Program Files (x86)/Steam/steamapps/common/Hearts of Iron IV',
  'C:/Program Files/Steam/steamapps/common/Hearts of Iron IV',
  'D:/SteamLibrary/steamapps/common/Hearts of Iron IV',
  'E:/SteamLibrary/steamapps/common/Hearts of Iron IV',
  'F:/SteamLibrary/steamapps/common/Hearts of Iron IV',
].filter(Boolean);

export function findGame(arg) {
  const dir = arg ?? GAME_CANDIDATES.find((p) => existsSync(join(p, 'common/units')));
  if (!dir || !existsSync(join(dir, 'common/units'))) {
    throw new Error(`Hearts of Iron IV not found. Pass its folder or set HOI4_PATH. Tried:\n  ${GAME_CANDIDATES.join('\n  ')}`);
  }
  return dir;
}

// ------------------------------------------------------------------ helpers

const warnings = [];
function readScript(path) {
  return parse(readFileSync(path, 'utf8'), { file: path, warnings });
}
function scriptFiles(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...scriptFiles(p));
    else if (name.endsWith('.txt')) out.push(p);
  }
  return out;
}

const TRIGGERS = new Set([
  'can_be_produced', 'can_be_lend_leased', 'can_convert_from', 'upgrade_window_override', 'limit',
  'ai_will_do', 'available', 'visible', 'allowed', 'effect', 'ai_priority', 'sfx', 'model', 'priority',
  'interface_overview_category_index', 'division_3d_model_priority',
]);

/** Block → plain JSON. All-bare blocks become arrays; comparisons keep their operator. */
function plain(v) {
  if (v instanceof Block) {
    if (v.entries.length && v.entries.every((e) => e.key === null)) return v.entries.map((e) => plain(e.value));
    const out = {};
    const multi = new Set();
    for (const e of v.entries) {
      if (e.key === null || TRIGGERS.has(e.key)) continue;
      let val = plain(e.value);
      if (e.op !== '=') val = { op: e.op, value: val };
      if (!(e.key in out)) out[e.key] = val;
      else if (multi.has(e.key)) out[e.key].push(val);
      else { out[e.key] = [out[e.key], val]; multi.add(e.key); }
    }
    return out;
  }
  if (v?.block instanceof Block) return v.block.list();
  if (v === 'yes') return true;
  if (v === 'no') return false;
  return v;
}

const asList = (v) => (v == null ? [] : v instanceof Block ? v.list() : [v]);
const round = (n) => (typeof n === 'number' ? Math.round(n * 1e6) / 1e6 : n);

// ------------------------------------------------------------ technologies

/** Which tech (and year) first unlocks each equipment, module and sub-unit. */
function readUnlocks(game) {
  const unlocks = { equipment: {}, module: {}, subunit: {}, techYear: {} };
  const note = (bucket, id, tech, year) => {
    const cur = unlocks[bucket][id];
    if (!cur || (year ?? 9999) < (cur.year ?? 9999)) unlocks[bucket][id] = { tech, year };
  };
  for (const file of scriptFiles(join(game, 'common/technologies'))) {
    const root = readScript(file);
    for (const techs of root.all('technologies')) {
      for (const [id, t] of techs.pairs()) {
        if (!(t instanceof Block)) continue;
        const year = typeof t.get('start_year') === 'number' ? t.get('start_year') : null;
        unlocks.techYear[id] = year;
        for (const b of t.all('enable_equipments')) for (const x of asList(b)) note('equipment', x, id, year);
        for (const b of t.all('enable_equipment_modules')) for (const x of asList(b)) note('module', x, id, year);
        for (const b of t.all('enable_subunits')) for (const x of asList(b)) note('subunit', x, id, year);
      }
    }
  }
  return unlocks;
}

// ---------------------------------------------------------------- sub-units

const TERRAINS = ['plains', 'forest', 'hills', 'mountain', 'jungle', 'marsh', 'urban', 'desert', 'river', 'amphibious', 'fort', 'snow'];

function readUnits(game, loc, unlocks) {
  const units = {};
  for (const file of scriptFiles(join(game, 'common/units')).filter((f) => !/names|codenames|critical_parts|unit_modifiers/.test(f))) {
    const root = readScript(file);
    for (const su of root.all('sub_units')) {
      for (const [id, u] of su.pairs()) {
        if (!(u instanceof Block)) continue;
        const o = { id, name: cleanText(loc.get(id), loc) ?? id, desc: cleanText(loc.get(`${id}_desc`), loc) ?? null, file: file.split(/[\\/]/).pop() };
        const terrain = {};
        for (const [k, v] of u.pairs()) {
          if (TRIGGERS.has(k)) continue;
          if (TERRAINS.includes(k) && v instanceof Block) { terrain[k] = v.numbers(); continue; }
          if (k === 'type' || k === 'categories' || k === 'essential') { o[k] = asList(v); continue; }
          if (k === 'need') { o.need = v.numbers(); continue; }
          o[k] = plain(v);
        }
        if (Object.keys(terrain).length) o.terrain = terrain;
        o.year = unlocks.subunit[id]?.year ?? null;
        o.tech = unlocks.subunit[id]?.tech ?? null;
        units[id] = o;
      }
    }
  }
  return units;
}

// ---------------------------------------------------------------- equipment

const ARCHETYPE_ONLY = new Set(['is_archetype', 'is_buildable', 'group_by']);

function readEquipment(game, loc, unlocks) {
  const raw = {};
  const order = [];
  const duplicates = [];
  for (const file of scriptFiles(join(game, 'common/units/equipment'))) {
    const root = readScript(file);
    for (const eqs of root.all('equipments')) {
      for (const [id, e] of eqs.pairs()) {
        if (!(e instanceof Block) || TRIGGERS.has(id)) continue;
        raw[id] = { block: e, file: file.split(/[\\/]/).pop() };
        order.push(id);
      }
    }
    for (const dups of root.all('duplicate_archetypes')) {
      for (const [id, d] of dups.pairs()) if (d instanceof Block) duplicates.push({ id, d, file: file.split(/[\\/]/).pop() });
    }
  }

  const fields = (id) => {
    const o = {};
    for (const [k, v] of raw[id].block.pairs()) {
      if (TRIGGERS.has(k)) continue;
      if (k === 'type') { o.type = asList(v); continue; }
      if (k === 'module_count_limit') {
        const lim = plain(v);
        const count = lim.count;
        (o.module_count_limit ??= []).push({ module: lim.module ?? null, category: lim.category ?? null, op: count?.op ?? '=', count: count?.value ?? count });
        continue;
      }
      if (k === 'upgrades') { o.upgrades = asList(v); continue; }
      o[k] = plain(v);
    }
    return o;
  };

  const equipment = {};
  for (const id of order) {
    const own = fields(id);
    const archId = own.archetype;
    let merged = own;
    if (archId && raw[archId]) {
      const arch = fields(archId);
      for (const k of ARCHETYPE_ONLY) delete arch[k];
      merged = { ...arch, ...own };
      if (own.module_slots === 'inherit' || own.module_slots === undefined) merged.module_slots = arch.module_slots;
      if (!own.module_count_limit && arch.module_count_limit) merged.module_count_limit = arch.module_count_limit;
    }
    merged.id = id;
    merged.file = raw[id].file;
    equipment[id] = merged;
  }

  // duplicate_archetypes: copy an archetype and its variants under a new name,
  // with a new type and per-variant overrides (e.g. SP anti-air chassis).
  for (const { id: newArch, d, file } of duplicates) {
    const src = d.get('archetype');
    if (!equipment[src]) continue;
    const type = asList(d.get('type'));
    const sets = {};
    let rename = null;
    const each = d.get('for_each');
    if (each instanceof Block) {
      for (const [k, v] of each.pairs()) {
        if (!(v instanceof Block)) continue;
        if (v.has('set')) sets[k] = v.get('set');
        const far = v.get('find_and_replace');
        if (k === 'variant_name' && far instanceof Block) rename = far.list();
      }
    }
    equipment[newArch] = { ...equipment[src], id: newArch, type, file, duplicate_of: src };
    for (const [vid, v] of Object.entries(equipment)) {
      if (v.archetype !== src || v.duplicate_of) continue;
      const nid = vid.replace(src, newArch);
      if (nid === vid) continue;
      const copy = { ...v, ...sets, id: nid, archetype: newArch, type, file, duplicate_of: vid };
      if (v.parent) copy.parent = v.parent.replace(src, newArch);
      delete copy.derived_variant_name;
      if (rename) copy.variant_name = nid.replace(rename[0], rename[1]);
      equipment[nid] = copy;
    }
  }

  for (const e of Object.values(equipment)) {
    const keys = [e.variant_name, e.derived_variant_name, e.id].filter(Boolean);
    const key = keys.find((k) => loc.has(k));
    e.name = key ? cleanText(loc.get(key), loc) : e.id;
    const shortKey = keys.map((k) => `${k}_short`).find((k) => loc.has(k));
    e.short = shortKey ? cleanText(loc.get(shortKey), loc) : null;
    e.desc = keys.map((k) => `${k}_desc`).find((k) => loc.has(k)) ? cleanText(loc.get(keys.map((k) => `${k}_desc`).find((k) => loc.has(k))), loc) : null;
    const un = unlocks.equipment[e.id] ?? (e.duplicate_of ? unlocks.equipment[e.duplicate_of] : null);
    e.tech = un?.tech ?? null;
    for (const [k, v] of Object.entries(e)) e[k] = round(v);
  }

  // Store variants slim: only what differs from their archetype. The front end
  // merges them back with equipmentStats() in public/js/data/game.js.
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const slim = {};
  for (const [id, e] of Object.entries(equipment)) {
    const arch = e.archetype && e.archetype !== id ? equipment[e.archetype] : null;
    if (!arch) { slim[id] = e; continue; }
    const o = {};
    for (const [k, v] of Object.entries(e)) {
      if (['id', 'name', 'archetype', 'year', 'tech'].includes(k) || !same(v, arch[k])) o[k] = v;
    }
    slim[id] = o;
  }
  return slim;
}

// ------------------------------------------------------------------ modules

function readModules(game, loc, unlocks) {
  const modules = {};
  const categories = {};
  for (const file of scriptFiles(join(game, 'common/units/equipment/modules'))) {
    const kind = /plane/.test(file) ? 'plane' : /ship/.test(file) ? 'ship' : /tank/.test(file) ? 'tank' : 'other';
    const root = readScript(file);
    for (const em of root.all('equipment_modules')) {
      for (const [id, m] of em.pairs()) {
        if (!(m instanceof Block) || !m.has('category')) continue;
        const o = { id, kind, name: cleanText(loc.get(id), loc) ?? id, desc: cleanText(loc.get(`${id}_desc`), loc) ?? null };
        for (const [k, v] of m.pairs()) {
          if (TRIGGERS.has(k)) continue;
          o[k] = k.endsWith('_stats') && v instanceof Block ? v.numbers() : plain(v);
        }
        o.year = unlocks.module[id]?.year ?? null;
        o.tech = unlocks.module[id]?.tech ?? null;
        modules[id] = o;
        const cat = o.category;
        categories[cat] ??= {
          id: cat, kind,
          name: cleanText(loc.get(`EQ_MOD_CAT_${cat}_TITLE`), loc) ?? cat,
        };
      }
    }
  }
  return { modules, categories };
}

// ----------------------------------------------------------------- upgrades

function readUpgrades(game, loc) {
  const out = {};
  for (const file of scriptFiles(join(game, 'common/units/equipment/upgrades'))) {
    const root = readScript(file);
    for (const ups of root.all('upgrades')) {
      for (const [id, u] of ups.pairs()) {
        if (!(u instanceof Block)) continue;
        const o = { id, name: cleanText(loc.get(id), loc) ?? id };
        for (const [k, v] of u.pairs()) {
          if (TRIGGERS.has(k) || k === 'level_requirements' || k === 'resource_cost_thresholds') continue;
          o[k] = plain(v);
        }
        const req = u.get('level_requirements');
        if (req instanceof Block) o.level_techs = Object.fromEntries(req.pairs().map(([lvl, b]) => [lvl, b instanceof Block ? b.get('has_tech') ?? null : null]));
        out[id] = o;
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- doctrines

const DOCTRINE_META = new Set([
  'folder', 'name', 'description', 'icon', 'xp_cost', 'xp_type', 'tracks', 'track', 'milestones', 'rewards',
  'ai_will_do', 'available', 'visible', 'allowed', 'effect',
]);

/** Pull modifiers, per-unit stat changes and tactics out of an effect block. */
function doctrineEffects(b, unitKeys) {
  const out = { modifiers: {}, units: {}, tactics: [] };
  for (const [k, v] of b.pairs()) {
    if (DOCTRINE_META.has(k)) continue;
    if (k === 'enable_tactic') { out.tactics.push(v); continue; }
    if (typeof v === 'number') { out.modifiers[k] = round(v); continue; }
    if (v instanceof Block && (unitKeys.has(k) || k.startsWith('category_'))) {
      const nums = v.numbers();
      out.units[k] = { ...(out.units[k] ?? {}), ...Object.fromEntries(Object.entries(nums).map(([s, n]) => [s, round(n)])) };
    }
  }
  return out;
}

function readDoctrines(game, loc, units) {
  const dir = join(game, 'common/doctrines');
  const unitKeys = new Set(Object.keys(units));
  for (const u of Object.values(units)) for (const c of u.categories ?? []) unitKeys.add(c);
  const text = (k) => (k && loc.has(k) ? cleanText(loc.get(k), loc) : k ?? null);

  const folders = {};
  for (const file of scriptFiles(join(dir, 'folders'))) {
    for (const [id, f] of readScript(file).pairs()) {
      if (f instanceof Block) folders[id] = { id, name: text(f.get('name')), ledger: f.get('ledger') ?? null, icon: f.get('ledger_gfx') ?? null };
    }
  }
  const tracks = {};
  for (const file of scriptFiles(join(dir, 'tracks'))) {
    for (const [id, t] of readScript(file).pairs()) {
      if (!(t instanceof Block)) continue;
      const m = t.get('mastery');
      tracks[id] = {
        id, name: text(t.get('name')), icon: t.get('icon') ?? null,
        multiplier: m instanceof Block ? m.get('multiplier') ?? 1 : 1,
        categories: m instanceof Block ? asList(m.get('categories')) : [],
        subUnits: m instanceof Block ? asList(m.get('sub_units')) : [],
      };
    }
  }
  const grand = {};
  for (const file of scriptFiles(join(dir, 'grand_doctrines'))) {
    for (const [id, g] of readScript(file).pairs()) {
      if (!(g instanceof Block)) continue;
      const trackIds = asList(g.get('tracks'));
      const ms = g.get('milestones');
      grand[id] = {
        id, folder: g.get('folder'), name: text(g.get('name')), desc: text(g.get('description')), icon: g.get('icon') ?? null,
        xp: g.get('xp_cost') ?? null, tracks: trackIds,
        ...doctrineEffects(g, unitKeys),
        milestones: ms instanceof Block ? ms.list().map((b, i) => ({ track: trackIds[i] ?? null, ...doctrineEffects(b, unitKeys) })) : [],
      };
    }
  }
  const sub = {};
  for (const file of scriptFiles(join(dir, 'subdoctrines'))) {
    for (const [id, s] of readScript(file).pairs()) {
      if (!(s instanceof Block)) continue;
      const vis = s.get('visible');
      const dlc = vis instanceof Block ? vis.get('has_dlc') ?? null : null;
      const notDlc = vis instanceof Block && vis.get('NOT') instanceof Block ? vis.get('NOT').get('has_dlc') ?? null : null;
      const rw = s.get('rewards');
      sub[id] = {
        id, track: asList(s.get('track'))[0] ?? null, tracks: asList(s.get('track')), name: text(s.get('name')), desc: text(s.get('description')), icon: s.get('icon') ?? null,
        xp: s.get('xp_cost') ?? null, requiresDlc: dlc, hiddenWithDlc: notDlc,
        ...doctrineEffects(s, unitKeys),
        rewards: rw instanceof Block ? rw.pairs().filter(([, b]) => b instanceof Block).map(([rid, b]) => ({ id: rid, name: text(`${id}_${rid}`), ...doctrineEffects(b, unitKeys) })) : [],
      };
    }
  }
  return { folders, tracks, grand, sub };
}

// ------------------------------------------------------------------ combat

/** Trigger block → [{ key, op, value }], nested for NOT/OR/AND and other blocks. */
function conditions(b) {
  if (!(b instanceof Block)) return [];
  return b.entries.filter((e) => e.key !== null).map((e) => ({
    key: e.key, op: e.op,
    value: e.value instanceof Block ? conditions(e.value) : e.value === 'yes' ? true : e.value === 'no' ? false : e.value,
  }));
}

/** Combat tactics: who can pick them, how likely, what they do and what counters them. */
function readTactics(game, loc) {
  const root = readScript(join(game, 'common/combat_tactics.txt'));
  const out = {};
  for (const [id, b] of root.pairs()) {
    if (!id.startsWith('tactic_') || !(b instanceof Block)) continue;
    const base = b.get('base');
    const weight = { factor: base instanceof Block ? base.get('factor', 1) : 1, modifiers: [] };
    if (base instanceof Block) {
      for (const m of base.all('modifier')) {
        weight.modifiers.push({ add: m.get('add'), factor: m.get('factor'), when: conditions(m).filter((c) => c.key !== 'add' && c.key !== 'factor') });
      }
    }
    const nums = b.numbers();
    out[id] = {
      id, name: cleanText(loc.get(id) ?? id, loc), desc: cleanText(loc.get(`${id}_desc`) ?? '', loc),
      isAttacker: yes(b.get('is_attacker')), active: b.get('active') !== 'no',
      trigger: conditions(b.get('trigger')), weight,
      phase: b.get('phase') ?? null, displayPhase: b.get('display_phase') ?? null,
      counteredBy: b.all('countered_by'),
      attacker: nums.attacker ?? 0, defender: nums.defender ?? 0, combatWidth: nums.combat_width ?? 0,
      attackerMovementSpeed: nums.attacker_movement_speed ?? 0,
      attackerOrgDamage: nums.attacker_org_damage_modifier ?? 0, defenderOrgDamage: nums.defender_org_damage_modifier ?? 0,
      picture: b.get('picture') ?? null,
    };
  }
  const phases = root.get('phases');
  return { tactics: out, phases: phases instanceof Block ? phases.list() : [] };
}

/** Land terrain types with their combat width and attack penalty. */
function readTerrain(game, loc) {
  const root = readScript(join(game, 'common/terrain/00_terrain.txt'));
  const out = {};
  for (const [id, b] of root.get('categories').pairs()) {
    if (!(b instanceof Block) || yes(b.get('is_water')) || !b.has('combat_width')) continue;
    const units = b.get('units');
    out[id] = {
      id, name: cleanText(loc.get(id) ?? id, loc),
      width: b.get('combat_width'), supportWidth: b.get('combat_support_width') ?? 0,
      attack: units instanceof Block ? units.get('attack', 0) : 0,
      movementCost: b.get('movement_cost', 1),
      enemyAirSuperiority: b.get('enemy_army_bonus_air_superiority_factor', 0),
    };
  }
  return out;
}

/** The NMilitary defines the land combat model reads. */
const COMBAT_DEFINE_KEYS = [
  'LAND_COMBAT_STR_DICE_SIZE', 'LAND_COMBAT_ORG_DICE_SIZE', 'LAND_COMBAT_STR_ARMOR_ON_SOFT_DICE_SIZE', 'LAND_COMBAT_ORG_ARMOR_ON_SOFT_DICE_SIZE',
  'LAND_COMBAT_STR_DAMAGE_MODIFIER', 'LAND_COMBAT_ORG_DAMAGE_MODIFIER', 'LAND_COMBAT_STR_ARMOR_DEFLECTION_FACTOR', 'LAND_COMBAT_ORG_ARMOR_DEFLECTION_FACTOR',
  'BASE_CHANCE_TO_AVOID_HIT', 'CHANCE_TO_AVOID_HIT_AT_NO_DEF', 'TACTIC_SWAP_FREQUENCEY', 'INITIATIVE_PICK_COUNTER_ADVANTAGE_FACTOR',
  'RIVER_CROSSING_PENALTY', 'RIVER_CROSSING_PENALTY_LARGE', 'BASE_FORT_PENALTY', 'MULTIPLE_COMBATS_PENALTY', 'DIG_IN_FACTOR',
  'ENEMY_AIR_SUPERIORITY_IMPACT', 'ENEMY_AIR_SUPERIORITY_DEFENSE', 'ENEMY_AIR_SUPERIORITY_DEFENSE_STEEPNESS', 'BASE_NIGHT_ATTACK_PENALTY',
  'EQUIPMENT_COMBAT_LOSS_FACTOR', 'REINFORCE_CHANCE', 'SPEED_REINFORCEMENT_BONUS', 'ARMY_INITIATIVE_REINFORCE_FACTOR',
  'COMBAT_STACKING_START', 'COMBAT_STACKING_EXTRA', 'COMBAT_STACKING_PENALTY', 'COMBAT_OVER_WIDTH_PENALTY', 'COMBAT_OVER_WIDTH_PENALTY_MAX',
  'PLANNING_DECAY', 'PLANNING_MAX', 'UNIT_DIGIN_CAP', 'COMBAT_MINIMUM_TIME', 'ENCIRCLED_PENALTY', 'COMBAT_SUPPLY_LACK_ATTACKER_ATTACK',
  'COMBAT_SUPPLY_LACK_ATTACKER_DEFEND', 'COMBAT_SUPPLY_LACK_DEFENDER_ATTACK', 'COMBAT_SUPPLY_LACK_DEFENDER_DEFEND',
  'PIERCING_THRESHOLDS', 'PIERCING_THRESHOLD_DAMAGE_VALUES',
];
function readCombatDefines(game) {
  const src = readFileSync(join(game, 'common/defines/00_defines.lua'), 'utf8');
  const start = src.indexOf('NMilitary = {');
  const end = src.indexOf('\nNAir = {', start);
  const body = src.slice(start, end > 0 ? end : undefined).replace(/--[^\n]*/g, '');
  const out = {};
  for (const key of COMBAT_DEFINE_KEYS) {
    const m = body.match(new RegExp(`\\b${key}\\s*=\\s*(\\{[^}]*\\}|-?[\\d.]+)`));
    if (!m) { warnings.push(`define ${key} not found`); continue; }
    out[key] = m[1].startsWith('{') ? m[1].slice(1, -1).split(',').map((x) => x.trim()).filter(Boolean).map(Number) : Number(m[1]);
  }
  return out;
}

// ------------------------------------------------------------------ leaders

/** Corps commander attack/defense skill levels, and the land traits that change combat. */
function readLeaders(game, loc) {
  const dir = join(game, 'common/unit_leader');
  const skills = {};
  for (const [kind, file] of [['attack', '00_attack_skills.txt'], ['defense', '00_defense_skills.txt']]) {
    const root = readScript(join(dir, file)).get(`leader_${kind}_skills`);
    skills[kind] = {};
    for (const [lvl, b] of root.pairs()) {
      if (!(b instanceof Block) || b.get('type') !== 'corps_commander') continue;
      skills[kind][lvl] = plain(b.get('modifier')) ?? {};
    }
  }
  const traits = {};
  const root = readScript(join(dir, '00_traits.txt')).get('leader_traits');
  for (const [id, b] of root.pairs()) {
    if (!(b instanceof Block)) continue;
    const types = asList(b.get('type'));
    if (!types.some((t) => t === 'corps_commander' || t === 'field_marshal' || t === 'land')) continue;
    const modifier = { ...(plain(b.get('modifier')) ?? {}), ...(plain(b.get('field_marshal_modifier')) ?? {}) };
    const t = {
      id, name: cleanText(loc.get(id) ?? id.replace(/^trait_/, '').replace(/_/g, ' '), loc),
      type: types[0], modifier,
      attackSkill: b.get('attack_skill', 0), defenseSkill: b.get('defense_skill', 0), planningSkill: b.get('planning_skill', 0),
      basic: b.get('trait_type') === 'basic_terrain_trait',
    };
    if (Object.keys(modifier).length || t.attackSkill || t.defenseSkill) traits[id] = t;
  }
  return { skills, traits };
}

/** A section of the defines (NAir, NNavy…) as numbers, for the keys asked. */
function readDefineSection(game, section, next, keys) {
  const src = readFileSync(join(game, 'common/defines/00_defines.lua'), 'utf8');
  const start = src.indexOf(`\n${section} = {`);
  const end = src.indexOf(`\n${next} = {`, start);
  const body = src.slice(start, end > 0 ? end : undefined).replace(/--[^\n]*/g, '');
  const out = {};
  for (const key of keys) {
    const m = body.match(new RegExp(`\\b${key}\\s*=\\s*(-?[\\d.]+)`));
    if (m) out[key] = Number(m[1]); else warnings.push(`define ${section}.${key} not found`);
  }
  return out;
}
const AIR_DEFINE_KEYS = [
  'BIGGEST_AGILITY_FACTOR_DIFF', 'BIGGEST_SPEED_FACTOR_DIFF', 'COMBAT_DAMAGE_STATS_MULTILPIER', 'COMBAT_BETTER_AGILITY_DAMAGE_REDUCTION',
  'COMBAT_BETTER_SPEED_DAMAGE_INCREASE', 'COMBAT_MULTIPLANE_CAP', 'COMBAT_DAMAGE_SCALE', 'HOURS_DELAY_AFTER_EACH_COMBAT',
];
const NAVAL_DEFINE_KEYS = [
  'COMBAT_BASE_HIT_CHANCE', 'COMBAT_MIN_HIT_CHANCE', 'COMBAT_EVASION_TO_HIT_CHANCE', 'COMBAT_EVASION_TO_HIT_CHANCE_TORPEDO_MULT',
  'COMBAT_LOW_ORG_HIT_CHANCE_PENALTY', 'COMBAT_DAMAGE_RANDOMNESS', 'COMBAT_TORPEDO_CRITICAL_CHANCE', 'COMBAT_TORPEDO_CRITICAL_DAMAGE_MULT',
  'COMBAT_DAMAGE_TO_STR_FACTOR', 'COMBAT_DAMAGE_TO_ORG_FACTOR', 'COMBAT_MIN_DURATION', 'COMBAT_BASE_CRITICAL_CHANCE', 'COMBAT_CRITICAL_DAMAGE_MULT',
  'COMBAT_ARMOR_PIERCING_CRITICAL_BONUS',
];

// ------------------------------------------------------------------ writing

function gameVersion(game) {
  try {
    return JSON.parse(readFileSync(join(game, 'launcher-settings.json'), 'utf8')).rawVersion ?? null;
  } catch { return null; }
}

function writeModule(name, header, exports) {
  const lines = [`// Generated by scripts/import-hoi4.mjs from Hearts of Iron IV ${header}. Do not edit by hand.`, ''];
  for (const [ident, value] of Object.entries(exports)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      lines.push(`export const ${ident} = {`);
      for (const [k, v] of Object.entries(value)) lines.push(`  ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
      lines.push('};', '');
    } else {
      lines.push(`export const ${ident} = ${JSON.stringify(value)};`, '');
    }
  }
  writeFileSync(join(OUT, name), lines.join('\n'));
  return join(OUT, name);
}

export function importGame(gameDir) {
  const game = findGame(gameDir);
  const version = gameVersion(game);
  const loc = readLocalisation(join(game, 'localisation/english'));
  const unlocks = readUnlocks(game);
  const units = readUnits(game, loc, unlocks);
  const equipment = readEquipment(game, loc, unlocks);
  const { modules, categories } = readModules(game, loc, unlocks);
  const upgrades = readUpgrades(game, loc);
  const upgradeTechs = {};
  for (const u of Object.values(upgrades)) for (const t of Object.values(u.level_techs ?? {})) if (t) upgradeTechs[t] = unlocks.techYear[t] ?? null;
  const doctrines = readDoctrines(game, loc, units);
  const { tactics, phases } = readTactics(game, loc);
  const terrain = readTerrain(game, loc);
  const defines = readCombatDefines(game);
  const leaders = readLeaders(game, loc);
  const airDefines = readDefineSection(game, 'NAir', 'NNavy', AIR_DEFINE_KEYS);
  const navalDefines = readDefineSection(game, 'NNavy', 'NTrade', NAVAL_DEFINE_KEYS);
  const experience = readDefineSection(game, 'NMilitary', 'NAir', ['EXPERIENCE_COMBAT_FACTOR']);

  mkdirSync(OUT, { recursive: true });
  const header = `v${version ?? '?'}`;
  const files = [
    writeModule('meta.js', header, { GAME_VERSION: version }),
    writeModule('units.js', header, { SUB_UNITS: units }),
    writeModule('equipment.js', header, { EQUIPMENT: equipment }),
    writeModule('modules.js', header, { MODULE_CATEGORIES: categories, MODULES: modules }),
    writeModule('upgrades.js', header, { UPGRADES: upgrades, UPGRADE_TECH_YEARS: upgradeTechs }),
    writeModule('doctrines.js', header, {
      DOCTRINE_FOLDERS: doctrines.folders, DOCTRINE_TRACKS: doctrines.tracks,
      GRAND_DOCTRINES: doctrines.grand, SUBDOCTRINES: doctrines.sub,
    }),
    writeModule('combat.js', header, {
      COMBAT_DEFINES: { ...defines, ...experience }, TERRAIN_TYPES: terrain, TACTIC_PHASES: phases, TACTICS: tactics,
      LEADER_SKILLS: leaders.skills, LEADER_TRAITS: leaders.traits, AIR_DEFINES: airDefines, NAVAL_DEFINES: navalDefines,
    }),
  ];
  return {
    game, version, files, warnings: [...warnings],
    counts: {
      units: Object.keys(units).length, equipment: Object.keys(equipment).length, modules: Object.keys(modules).length,
      upgrades: Object.keys(upgrades).length, grandDoctrines: Object.keys(doctrines.grand).length, subdoctrines: Object.keys(doctrines.sub).length,
      tactics: Object.keys(tactics).length, terrain: Object.keys(terrain).length, leaderTraits: Object.keys(leaders.traits).length,
    },
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const r = importGame(process.argv[2]);
  console.log(`HOI4 ${r.version} at ${r.game}`);
  console.log(r.counts);
  for (const w of r.warnings) console.warn(`warning: ${w}`);
  for (const f of r.files) console.log(`wrote ${f.replace(ROOT, '.')}`);
}
