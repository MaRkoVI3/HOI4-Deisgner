// Division stats the way the game adds them up (pure functions).
//
// Battalion: each stat is the sum over the equipment it needs (armor, piercing
// and hardness take the best piece), then × (1 + the sub-unit's own modifier).
// Speed comes from the transport, or the slowest piece of equipment.
// Division: attacks, defense, breakthrough, HP, width, manpower and IC are sums;
// organization and hardness are averages; armor = 30% max + 70% average;
// piercing = 40% max + 60% average. Support companies' `battalion_mult`
// boosts the battalions in their category.

import { battalionById, supportById, TERRAIN } from '../data/division.js';
import { SUB_UNITS, equipmentStats, variantsOf } from '../data/game.js';
import { LEGACY_BATTALIONS, LEGACY_SUPPORT } from '../data/legacy.js';
import { kindOfFrame, frameForYear, defaultDesign, autoFill, sanitize, computeDesign } from './designer.js';

const sum = (arr, f) => arr.reduce((a, x) => a + (f(x) ?? 0), 0);
const avg = (arr) => (arr.length ? sum(arr, (x) => x) / arr.length : 0);

const SUM_STATS = ['soft_attack', 'hard_attack', 'air_attack', 'defense', 'breakthrough'];
const MAX_STATS = ['ap_attack', 'armor_value', 'hardness'];

export function emptyGrid() {
  return Array.from({ length: 5 }, () => Array(5).fill(null));
}

/** Map old site codes (INF, ENG…) to sub-unit ids. */
export const lineId = (id) => (id && battalionById(id) ? id : battalionById(LEGACY_BATTALIONS[id])?.id ?? null);
export const supportId = (id) => (id && supportById(id) ? id : supportById(LEGACY_SUPPORT[id])?.id ?? null);

export function lineBattalions(design) {
  const out = [];
  for (const col of design.grid ?? []) for (const id of col ?? []) {
    const b = battalionById(lineId(id));
    if (b) out.push(b);
  }
  return out;
}

export function supportCompanies(design) {
  return (design.support ?? []).map((id) => supportById(supportId(id))).filter(Boolean);
}

// ---------------------------------------------------------------- equipment

const defaultTankCache = new Map();

/** The equipment a battalion fields in `year`: a linked tank design, or the game's model for that year. */
export function equipmentFor(archetype, year, linked = {}) {
  if (kindOfFrame(archetype) === 'tank' || kindOfFrame(`${archetype}_1`) === 'tank') {
    const design = linked[archetype];
    if (design) {
      const r = computeDesign(sanitize(design));
      return { id: r.frame.id, name: design.name || r.frame.name, stats: r.stats, linked: true };
    }
    const key = `${archetype}@${year}`;
    if (!defaultTankCache.has(key)) {
      const frame = frameForYear(archetype, year) ?? variantsOf(archetype)[0];
      if (frame) {
        const r = computeDesign(autoFill(defaultDesign(frame.id, year)));
        defaultTankCache.set(key, { id: frame.id, name: r.frame.name, stats: r.stats, linked: false });
      } else defaultTankCache.set(key, null);
    }
    const hit = defaultTankCache.get(key);
    if (hit) return hit;
  }
  const variants = variantsOf(archetype);
  const v = [...variants].reverse().find((x) => (x.year ?? 0) <= year) ?? variants[0];
  if (!v) return null;
  return { id: v.id, name: v.name, stats: equipmentStats(v.id), linked: false };
}

// ---------------------------------------------------------------- battalions

/**
 * One battalion's stats from its equipment. `mult` holds stat modifiers from
 * support companies and doctrine: attack/defense/speed/supply as fractions,
 * organization, entrenchment, width and recon as flat values.
 */
export function battalionStats(unit, year, linked = {}, mult = {}) {
  const pieces = Object.entries(unit.need ?? {}).map(([arch, count]) => ({ arch, count, eq: equipmentFor(arch, year, linked) })).filter((p) => p.eq);
  const s = {};
  for (const k of SUM_STATS) s[k] = sum(pieces, (p) => p.eq.stats[k] ?? 0);
  for (const k of MAX_STATS) s[k] = Math.max(0, ...pieces.map((p) => p.eq.stats[k] ?? 0));
  for (const k of [...SUM_STATS, 'ap_attack', 'armor_value']) s[k] *= 1 + (unit[k] ?? 0) + (mult[k] ?? 0);

  const transport = unit.transport && pieces.find((p) => p.arch === unit.transport);
  const speeds = pieces.map((p) => p.eq.stats.maximum_speed).filter((v) => v > 0);
  const baseSpeed = transport?.eq.stats.maximum_speed ?? (speeds.length ? Math.min(...speeds) : 4);
  s.speed = baseSpeed * (1 + (unit.maximum_speed ?? 0) + (mult.maximum_speed ?? 0));

  s.hp = (unit.max_strength ?? 0) * (1 + (mult.max_strength ?? 0) + (mult.max_strength_factor ?? 0));
  s.org = Math.max(0, (unit.max_organisation ?? 0) + (mult.max_organisation ?? 0));
  s.morale = (unit.default_morale ?? 0) + (mult.default_morale ?? 0);
  s.width = Math.max(0, (unit.combat_width ?? 0) + (mult.combat_width ?? 0));
  s.manpower = unit.manpower ?? 0;
  s.supply = (unit.supply_consumption ?? 0) * (1 + (mult.supply_consumption ?? 0));
  s.recon = (unit.recon ?? 0) + (mult.recon ?? 0);
  s.entrenchment = (unit.entrenchment ?? 0) + (mult.entrenchment ?? 0);
  s.initiative = (unit.initiative ?? 0) + (mult.initiative ?? 0);
  s.ic = sum(pieces, (p) => p.count * (p.eq.stats.build_cost_ic ?? 0));
  s.fuel = unit.own_equipment_fuel_consumption_mult === 0 ? 0 : sum(pieces, (p) => p.eq.stats.fuel_consumption ?? 0);
  s.reliability = (pieces.length ? Math.min(...pieces.map((p) => p.eq.stats.reliability ?? 1)) : 1) + (mult.reliability ?? 0);
  s.equipment = pieces.map((p) => ({ archetype: p.arch, count: p.count, id: p.eq.id, name: p.eq.name, linked: p.eq.linked }));
  return s;
}

/** Support bonuses (battalion_mult) that apply to a battalion. */
function multsFor(unit, support) {
  const out = {};
  for (const s of support) {
    const bm = s.unit.battalion_mult;
    if (!bm || !(unit.categories ?? []).includes(bm.category)) continue;
    for (const [k, v] of Object.entries(bm)) if (typeof v === 'number') out[k] = (out[k] ?? 0) + v;
  }
  return out;
}

// ---------------------------------------------------------------- division

const addMods = (a, b) => { const out = { ...a }; for (const [k, v] of Object.entries(b ?? {})) if (typeof v === 'number') out[k] = (out[k] ?? 0) + v; return out; };

/**
 * Compute division stats. `doctrine` is doctrineTotals() from calc/doctrine.js
 * (its unit modifiers and country modifiers apply); leave it out for none.
 * `design.equipment` may link saved tank designs by chassis archetype.
 */
export function computeDivision(design, doctrine = {}) {
  const unitMods = doctrine.unitMods ?? (() => ({}));
  const country = doctrine.modifiers ?? {};
  const year = Number(design.year) || 1936;
  const linked = design.equipment ?? {};
  const line = lineBattalions(design);
  const sup = supportCompanies(design);
  const units = [...line, ...sup];
  const bats = units.map((b) => {
    const s = battalionStats(b.unit, year, linked, addMods(multsFor(b.unit, sup), unitMods(b.unit)));
    return { b, s, isLine: line.includes(b) };
  });
  const lineBats = bats.filter((x) => x.isLine);

  const soft = sum(bats, (x) => x.s.soft_attack);
  const hardAtk = sum(bats, (x) => x.s.hard_attack);
  const air = sum(bats, (x) => x.s.air_attack);
  const defense = sum(bats, (x) => x.s.defense);
  const breakthrough = sum(bats, (x) => x.s.breakthrough);

  const armorVals = bats.map((x) => x.s.armor_value);
  const armor = armorVals.some((a) => a > 0) ? 0.3 * Math.max(...armorVals) + 0.7 * avg(armorVals) : 0;
  const pierceVals = bats.map((x) => x.s.ap_attack);
  const piercing = pierceVals.length ? 0.4 * Math.max(...pierceVals) + 0.6 * avg(pierceVals) : 0;
  const hardness = avg(bats.map((x) => x.s.hardness));

  const hp = sum(bats, (x) => x.s.hp);
  const org = units.length ? avg(bats.map((x) => x.s.org)) : 0;
  const morale = units.length ? avg(bats.map((x) => x.s.morale)) : 0;

  const isArmor = (b) => (b.unit.type ?? []).includes('armor');
  const hasArmor = line.some(isArmor);
  const movers = bats.filter((x) => x.b.unit.affects_speed !== false);
  const speed = (movers.length ? Math.min(...movers.map((x) => x.s.speed)) : 0) * (1 + (country.army_speed_factor ?? 0));

  const width = sum(lineBats, (x) => x.s.width);
  const manpower = sum(bats, (x) => x.s.manpower);
  const ic = Math.round(sum(bats, (x) => x.s.ic));
  const supplyFactor = 1 + sum(sup, (s) => s.unit.supply_consumption_factor ?? 0);
  const supply = sum(bats, (x) => x.s.supply) * (supplyFactor + (country.supply_consumption_factor ?? 0));
  const fuelFactor = 1 + sum(sup, (s) => s.unit.fuel_consumption_factor ?? 0);
  const fuel = sum(bats, (x) => x.s.fuel) * fuelFactor;
  const recon = sum(bats, (x) => x.s.recon);
  const reliability = bats.length ? Math.min(1, avg(bats.map((x) => x.s.reliability)) + sum(sup, (s) => s.unit.reliability_factor ?? 0)) : 1;

  const entrenchment = sum(bats, (x) => x.s.entrenchment);
  const terrainAvg = (t, key) => (line.length ? sum(line, (b) => b.unit.terrain?.[t]?.[key] ?? 0) / line.length : 0)
    + sum(sup, (s) => s.unit.terrain?.[t]?.[key] ?? 0);

  return {
    softAttack: soft, hardAttack: hardAtk, airAttack: air, defense, breakthrough,
    armor, piercing, hardness, hp, org, speed,
    width, manpower, ic, supply, fuel, recon, reliability,
    lineCount: line.length, supportCount: sup.length,
    effects: sup.flatMap(supportEffects),
    battalions: bats.map((x) => ({ id: x.b.id, name: x.b.name, ...x.s })),
    entrenchment,
    entrenchBonus: entrenchment / 10,
    riverBonus: Math.max(0, terrainAvg('river', 'attack') + 0.2),
    fortBonus: Math.max(0, terrainAvg('fort', 'attack')),
    casualtyMod: -sum(sup, (s) => s.unit.casualty_trickleback ?? 0),
    initiative: sum(bats, (x) => x.s.initiative),
    morale,
    terrainBonus: terrainBonus(line, sup),
    hasArmor,
    hasSlowInfantry: line.some((b) => !isArmor(b) && !b.unit.transport && b.unit.maximum_speed == null),
    softPerWidth: width ? soft / width : 0,
  };
}

function supportEffects(s) {
  const u = s.unit;
  const out = [];
  if (u.entrenchment) out.push(`+${u.entrenchment} entrenchment`);
  if (u.recon) out.push(`+${u.recon} recon`);
  if (u.supply_consumption_factor) out.push(`${Math.round(u.supply_consumption_factor * 100)}% supply use`);
  if (u.reliability_factor) out.push(`+${Math.round(u.reliability_factor * 100)}% reliability`);
  if (u.initiative) out.push(`+${Math.round(u.initiative * 100)}% initiative`);
  if (u.casualty_trickleback) out.push(`${Math.round(u.casualty_trickleback * 100)}% casualties return`);
  if (u.suppression_factor) out.push(`+${Math.round(u.suppression_factor * 100)}% suppression`);
  const bm = u.battalion_mult;
  if (bm) for (const [k, v] of Object.entries(bm)) if (typeof v === 'number') out.push(`${v > 0 ? '+' : ''}${Math.round(v * 100)}% ${k.replace(/_/g, ' ')} (${String(bm.category).replace('category_', '').replace(/_/g, ' ')})`);
  return out.map((t) => `${s.name}: ${t}`);
}

function terrainBonus(line, sup) {
  // Average terrain attack modifier across line battalions, plus support companies.
  const out = {};
  if (!line.length) return out;
  for (const t of TERRAIN) {
    const v = sum(line, (b) => b.unit.terrain?.[t.id]?.attack ?? 0) / line.length + sum(sup, (s) => s.unit.terrain?.[t.id]?.attack ?? 0);
    if (v) out[t.id] = v;
  }
  return out;
}

/**
 * How many copies of the division fit each terrain's base frontage. A small
 * overfill (up to 10%) is allowed but costs efficiency.
 */
export function frontageFit(width) {
  return TERRAIN.map((t) => {
    if (!width) return { terrain: t, count: 0, usage: 0 };
    const n = Math.floor(t.width / width);
    let count = n;
    let usage = (n * width) / t.width;
    const over = (n + 1) * width - t.width;
    if (over / t.width <= 0.1) {
      const overUsage = 1 - 1.5 * (over / t.width);
      if (overUsage > usage) { count = n + 1; usage = overUsage; }
    }
    return { terrain: t, count, usage };
  });
}

export function divisionAdvice(s) {
  const tips = [];
  if (!s.lineCount) return [{ level: 'info', text: 'Add battalions to the grid to start designing.' }];
  if (s.width > 40) tips.push({ level: 'warn', text: `Combat width ${s.width} is over 40 — expect heavy overstacking penalties.` });
  if (s.airAttack === 0) tips.push({ level: 'warn', text: 'No anti-air — enemy air superiority will hurt this division.' });
  if (s.piercing < 30 && s.hardAttack < 30) tips.push({ level: 'warn', text: 'Low hard attack and piercing — vulnerable to tanks. Consider anti-tank.' });
  if (s.org > 0 && s.org < 25) tips.push({ level: 'warn', text: 'Very low organization — this division will break quickly.' });
  if (s.hasArmor && s.hasSlowInfantry) tips.push({ level: 'warn', text: 'Foot infantry drags your tanks down to walking speed. Use motorized or mechanized.' });
  if (s.reliability < 0.8) tips.push({ level: 'info', text: `Equipment reliability ${Math.round(s.reliability * 100)}% — a maintenance company helps.` });
  if (s.supply > 2.5) tips.push({ level: 'info', text: 'High supply use — make sure the front has the logistics for it.' });
  if (s.hasArmor && s.hardness < 0.5) tips.push({ level: 'info', text: 'Low hardness: soft attack will still hurt this armored division.' });
  if (!tips.length) tips.push({ level: 'ok', text: 'Solid design. No issues found.' });
  return tips;
}

/** HOI4 script for a division template, ready to paste into a mod or history file. */
export function divisionTemplateCode(design) {
  const lines = [];
  lines.push('division_template = {');
  lines.push(`\tname = "${String(design.name ?? 'Division').replace(/"/g, "'")}"`);
  lines.push('\tregiments = {');
  (design.grid ?? []).forEach((col, x) => (col ?? []).forEach((id, y) => {
    const u = lineId(id);
    if (u) lines.push(`\t\t${u} = { x = ${x} y = ${y} }`);
  }));
  lines.push('\t}');
  lines.push('\tsupport = {');
  (design.support ?? []).map(supportId).filter(Boolean).forEach((id, y) => lines.push(`\t\t${id} = { x = 0 y = ${y} }`));
  lines.push('\t}');
  lines.push('}');
  return lines.join('\n');
}

export { SUB_UNITS };
