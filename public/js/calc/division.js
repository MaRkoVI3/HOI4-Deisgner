import { battalionById, supportById, YEAR_FACTOR, TERRAIN } from '../data/division.js';

const pct = (b, k) => 1 + (b?.[k] ?? 0) / 100;
const sum = (arr, f) => arr.reduce((a, x) => a + (f(x) ?? 0), 0);

export function emptyGrid() {
  return Array.from({ length: 5 }, () => Array(5).fill(null));
}

export function lineBattalions(design) {
  const out = [];
  for (const col of design.grid ?? []) for (const id of col ?? []) {
    const b = id && battalionById(id);
    if (b) out.push(b);
  }
  return out;
}

export function supportCompanies(design) {
  return (design.support ?? []).map((id) => id && supportById(id)).filter(Boolean);
}

/**
 * Compute division stats. `bonus` is the active doctrine's bonus map.
 * Combat values scale with the equipment year; doctrine bonuses apply on top.
 */
export function computeDivision(design, bonus = {}) {
  const line = lineBattalions(design);
  const sup = supportCompanies(design);
  const all = [...line, ...sup];
  const f = YEAR_FACTOR[design.year] ?? 1;
  const isArt = (u) => (u.tags ?? []).includes('artillery');
  const artMult = pct(bonus, 'artilleryAttack');

  const soft = sum(all, (u) => u.sa * f * (isArt(u) ? artMult : 1)) * pct(bonus, 'softAttack');
  const hardAtk = sum(all, (u) => u.ha * f) * pct(bonus, 'hardAttack');
  const air = sum(all, (u) => u.aa * f);
  const defense = sum(all, (u) => u.def * f) * pct(bonus, 'defense');
  const breakthrough = sum(all, (u) => u.bt * f) * pct(bonus, 'breakthrough');

  const armorVals = line.map((u) => u.armor * f);
  const armored = armorVals.some((a) => a > 0);
  const armor = armored
    ? 0.3 * Math.max(...armorVals) + 0.7 * (sum(armorVals, (a) => a) / armorVals.length)
    : 0;

  const pierceVals = all.map((u) => (u.pierce ?? 0) * f).filter((p) => p > 0);
  const piercing = pierceVals.length
    ? 0.4 * Math.max(...pierceVals) + 0.6 * (sum(pierceVals, (p) => p) / pierceVals.length)
    : 0;

  const hardness = line.length ? sum(line, (u) => u.hard) / line.length : 0;
  const hp = sum(all, (u) => u.hp);
  const org = all.length ? sum(all, (u) => u.org) / all.length + (bonus.org ?? 0) : 0;

  const hasArmor = line.some((u) => (u.tags ?? []).includes('armor'));
  let speed = line.length ? Math.min(...line.map((u) => u.speed)) : 0;
  if (hasArmor) speed *= pct(bonus, 'armorSpeed');

  const width = sum(line, (u) => u.width);
  const manpower = sum(all, (u) => u.mp);
  const yearCost = 1 + 0.12 * Object.keys(YEAR_FACTOR).indexOf(String(design.year));
  const ic = Math.round(sum(all, (u) => u.ic) * yearCost);
  const supplyMod = 1 + sum(sup, (s) => s.supplyMod ?? 0);
  const supply = sum(all, (u) => u.supply) * pct(bonus, 'supplyUse') * supplyMod;
  const fuel = sum(all, (u) => u.fuel ?? 0);
  const recon = sum(sup, (s) => s.recon ?? 0);

  const effects = sup.flatMap((s) => s.effects ?? []);

  return {
    softAttack: soft, hardAttack: hardAtk, airAttack: air, defense, breakthrough,
    armor, piercing, hardness, hp, org, speed,
    width, manpower, ic, supply, fuel, recon,
    lineCount: line.length, supportCount: sup.length,
    effects,
    entrenchBonus: sum(sup, (s) => s.entrench ?? 0),
    riverBonus: sum(all, (u) => u.river ?? 0),
    fortBonus: sum(sup, (s) => s.fort ?? 0),
    casualtyMod: sum(sup, (s) => s.casualtyMod ?? 0),
    terrainBonus: terrainBonus(line),
    hasArmor,
    hasSlowInfantry: line.some((u) => !(u.tags ?? []).includes('mobile') && !(u.tags ?? []).includes('armor') && u.speed < 6),
    softPerWidth: width ? soft / width : 0,
  };
}

function terrainBonus(line) {
  // Average terrain attack bonus across line battalions (e.g. mountaineers in hills).
  const out = {};
  if (!line.length) return out;
  for (const t of TERRAIN) {
    const v = line.reduce((a, u) => a + (u.terrain?.[t.id] ?? 0), 0) / line.length;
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
  if (s.supply > 2.5) tips.push({ level: 'info', text: 'High supply use — make sure the front has the logistics for it.' });
  if (s.hasArmor && s.hardness < 0.5) tips.push({ level: 'info', text: 'Low hardness: soft attack will still hurt this armored division.' });
  if (!tips.length) tips.push({ level: 'ok', text: 'Solid design. No issues found.' });
  return tips;
}

export function divisionTemplateCode(design) {
  // HOI4 script for a division template, ready to paste into a mod or history file.
  const ids = {
    INF: 'infantry', MTN: 'mountaineers', MAR: 'marine', PAR: 'paratrooper', CAV: 'cavalry',
    MOT: 'motorized', MEC: 'mechanized', LT: 'light_armor', MT: 'medium_armor', HT: 'heavy_armor',
    SPG: 'medium_sp_artillery_brigade', TD: 'medium_tank_destroyer_brigade', ART: 'artillery_brigade',
    RKT: 'rocket_artillery_brigade', AT: 'anti_tank_brigade', AA: 'anti_air_brigade',
  };
  const sids = {
    ENG: 'engineer', REC: 'recon', ART: 'artillery', RKT: 'rocket_artillery', AA: 'anti_air', AT: 'anti_tank',
    LOG: 'logistics_company', MNT: 'maintenance_company', SIG: 'signal_company', HOS: 'field_hospital', MP: 'military_police',
  };
  const lines = [];
  lines.push('division_template = {');
  lines.push(`\tname = "${String(design.name ?? 'Division').replace(/"/g, "'")}"`);
  lines.push('\tregiments = {');
  (design.grid ?? []).forEach((col, x) => col.forEach((id, y) => {
    if (id) lines.push(`\t\t${ids[id] ?? id.toLowerCase()} = { x = ${x} y = ${y} }`);
  }));
  lines.push('\t}');
  lines.push('\tsupport = {');
  (design.support ?? []).filter(Boolean).forEach((id, y) => lines.push(`\t\t${sids[id] ?? id.toLowerCase()} = { x = 0 y = ${y} }`));
  lines.push('\t}');
  lines.push('}');
  return lines.join('\n');
}
