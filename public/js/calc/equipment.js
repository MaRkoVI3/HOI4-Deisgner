// Stat engines for the tank, plane and ship designers. They share one design
// shape: { name, year, frame, modules: { slotId: optionId | null } }.

import { CHASSIS, TANK_SLOTS } from '../data/tanks.js';
import { AIRFRAMES, PLANE_SLOTS } from '../data/planes.js';
import { HULLS, SHIP_SLOTS, BATTERY_ORDER, ARMOR_ORDER } from '../data/ships.js';

const pct = (b, k) => 1 + (b?.[k] ?? 0) / 100;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function resolve(slots, design) {
  const m = {};
  for (const slot of slots) {
    const id = design.modules?.[slot.id];
    m[slot.id] = id ? slot.options.find((o) => o.id === id) ?? null : null;
  }
  return m;
}
const st = (mod, key, dflt = 0) => mod?.stats?.[key] ?? dflt;
const modules = (m) => Object.values(m).filter(Boolean);
const totalWt = (m) => modules(m).reduce((a, x) => a + x.wt, 0);
const totalIc = (m) => modules(m).reduce((a, x) => a + x.ic, 0);
const totalRel = (m) => modules(m).reduce((a, x) => a + st(x, 'rel'), 0);
const moduleEffects = (m) => modules(m).flatMap((x) => x.effects ?? []);

// ---------------------------------------------------------------- availability

/** Why an option cannot be fitted right now, or null if it can. */
export function optionBlocker(kind, slot, option, design) {
  if (option.year > design.year) return `Not available until ${option.year}`;
  if (kind === 'tank') {
    const chassis = CHASSIS.find((c) => c.id === design.frame);
    if (slot.id === 'turret' && option.id !== 'FIX' && option.size > chassis.maxTurret) return 'This chassis cannot turn a turret this heavy';
    if (slot.id === 'gun') {
      const turret = TANK_SLOTS[0].options.find((t) => t.id === design.modules?.turret);
      const cap = Math.min(chassis.maxGun, turret ? turret.gunMax : chassis.maxGun);
      if (option.size > cap) return 'The turret and chassis cannot carry a gun this large';
    }
  }
  if (kind === 'plane') {
    const frame = AIRFRAMES.find((a) => a.id === design.frame);
    if (slot.id === 'bombs' && option.id !== '0') {
      if (option.torpedo ? !frame.torpedo : option.wt > frame.maxBomb) return 'This airframe cannot carry a load that heavy';
    }
    if (slot.id === 'engine' && (option.id === 'JET' || option.id === 'RKT') && frame.engines > 2) return 'This airframe is too big for jet or rocket power';
  }
  if (kind === 'ship') {
    const hull = HULLS.find((h) => h.id === design.frame);
    if (slot.id === 'battery' && BATTERY_ORDER.indexOf(option.id) > hull.maxBattery) return 'This hull cannot mount a battery this heavy';
    if (slot.id === 'armor' && ARMOR_ORDER.indexOf(option.id) > hull.maxArmor) return 'This hull cannot carry armor this heavy';
    if (hull.id === 'ss' && (slot.id === 'secondary' || slot.id === 'asw')) return 'A submarine has no room for this';
    if (hull.id === 'ss' && slot.id === 'machinery' && !['DSL', 'ELE'].includes(option.id)) return 'Submarines need diesel machinery';
  }
  return null;
}

/** Drop modules that are no longer allowed (after a frame or year change). */
export function sanitize(kind, design) {
  const slots = slotsFor(kind);
  const out = { ...design, modules: { ...design.modules } };
  for (const slot of slots) {
    const id = out.modules[slot.id];
    if (!id) continue;
    const opt = slot.options.find((o) => o.id === id);
    if (!opt || optionBlocker(kind, slot, opt, out)) out.modules[slot.id] = null;
  }
  return out;
}

export const slotsFor = (kind) => ({ tank: TANK_SLOTS, plane: PLANE_SLOTS, ship: SHIP_SLOTS }[kind]);
export const framesFor = (kind) => ({ tank: CHASSIS, plane: AIRFRAMES, ship: HULLS }[kind]);

// ---------------------------------------------------------------------- tanks

export function computeTank(design, bonus = {}) {
  const c = CHASSIS.find((x) => x.id === design.frame) ?? CHASSIS[1];
  const m = resolve(TANK_SLOTS, design);
  const weight = c.wt + totalWt(m);
  const budget = c.budget + st(m.suspension, 'budget');
  const power = st(m.engine, 'power');
  const over = weight > budget;

  let speed = power ? (2.6 + 0.34 * power / weight) * st(m.suspension, 'speedMult', 1) * c.speedMult : 0;
  if (over) speed *= 0.7;
  speed *= pct(bonus, 'armorSpeed');

  const artMult = c.artillery ? pct(bonus, 'artilleryAttack') : 1;
  const softAttack = (c.sa + st(m.gun, 'sa') + st(m.turret, 'sa')) * pct(bonus, 'softAttack') * artMult;
  const hardAttack = (c.ha + st(m.gun, 'ha')) * pct(bonus, 'hardAttack');
  const casemate = m.turret?.id === 'FIX' && c.casemateBonus ? 1.1 : 1;
  const piercing = m.gun ? (st(m.gun, 'pierce') + c.pierce) * casemate : 0;
  const airAttack = (st(m.gun, 'aa') + st(m.addon, 'aa')) * (c.aaMult ?? 1);
  const armor = (st(m.armor, 'armor') * c.armorMult + st(m.turret, 'armorBonus')) * (1 + st(m.addon, 'armorPct'));
  const hardness = clamp(c.hard + st(m.armor, 'hard') + st(m.turret, 'hard'), 0, 1);
  const org = c.org + st(m.radio, 'org') + st(m.addon, 'org') + (bonus.org ?? 0);
  const recon = c.recon + st(m.radio, 'recon') + st(m.turret, 'recon');
  const fuel = power / 130 * st(m.engine, 'fuelMult', 1);
  const cost = c.ic + totalIc(m);
  const reliability = clamp(c.rel + totalRel(m), 0.05, 0.99);

  const effects = [...(c.effects ?? []), ...moduleEffects(m)];
  if (st(m.gun, 'fort')) effects.push('+Fort attack');

  const missing = TANK_SLOTS.filter((s) => s.required && !m[s.id]).map((s) => s.label);
  return {
    frame: c, softAttack, hardAttack, piercing, airAttack, armor, hardness, hp: c.hp, org,
    speed, recon, fuel, cost, weight, budget, reliability, over, missing, effects,
  };
}

export function tankAdvice(s) {
  const tips = [];
  if (s.missing.length) tips.push({ level: 'warn', text: `Missing required modules: ${s.missing.join(', ')}.` });
  if (s.over) tips.push({ level: 'bad', text: `Over the weight budget by ${(s.weight - s.budget).toFixed(1)} t — speed and reliability suffer badly.` });
  if (s.reliability < 0.55) tips.push({ level: 'warn', text: 'Low reliability: expect breakdowns and attrition losses.' });
  if (s.speed && s.speed < 5) tips.push({ level: 'warn', text: 'Very slow — it will hold up any division it joins.' });
  if (s.piercing && s.piercing < 40 && s.frame.id !== 'spg') tips.push({ level: 'info', text: 'Low piercing: most enemy tanks will shrug off this gun.' });
  if (!tips.length) tips.push({ level: 'ok', text: 'Solid design. No issues found.' });
  return tips;
}

// --------------------------------------------------------------------- planes

export function computePlane(design, bonus = {}) {
  const a = AIRFRAMES.find((x) => x.id === design.frame) ?? AIRFRAMES[0];
  const m = resolve(PLANE_SLOTS, design);
  const n = a.engines;
  const engWt = (m.engine?.wt ?? 0) * n;
  const engIc = (m.engine?.ic ?? 0) * n;
  const weight = a.wt + totalWt(m) - (m.engine?.wt ?? 0) + engWt;
  const cost = a.ic + totalIc(m) - (m.engine?.ic ?? 0) + engIc;
  const budget = a.budget;
  const over = weight > budget;
  const power = st(m.engine, 'power') * n;

  let speed = power ? a.speedBase + 0.9 * power / weight : 0;
  if (over) speed *= 0.8;
  const range = (a.range + st(m.fuel, 'range')) * st(m.engine, 'rangeMult', 1);
  const agility = clamp(a.agility - 34 * (weight - a.wt) / budget + st(m.engine, 'agility') + st(m.fuel, 'agility'), 5, 100);
  const airAttack = st(m.armament, 'airAttack') * (1 + st(m.radio, 'airAttackPct'));
  const groundAttack = (st(m.armament, 'groundAttack') + st(m.bombs, 'groundAttack')) * a.gaMult;
  const navalAttack = st(m.bombs, 'naval') * (a.navalMult ?? 1);
  const strategic = st(m.bombs, 'strategic') * (a.id === 'strat' ? 1.5 : 1);
  const strength = a.strength + st(m.protection, 'strength') + st(m.engine, 'strength');
  const defense = st(m.armament, 'defense') + (a.engines > 1 ? 4 * a.engines : 0);
  const recon = st(m.radio, 'recon');
  const org = a.org + (bonus.org ?? 0);
  const fuel = power / 2200 * st(m.engine, 'fuelMult', 1);
  const reliability = clamp(a.rel + totalRel(m) + (m.armament ? armamentRel(m.armament.id) : 0), 0.05, 0.99);

  const effects = moduleEffects(m);
  if (m.armament?.stats?.tankBusting) effects.push('+Tank busting');
  const missing = PLANE_SLOTS.filter((s) => s.required && !m[s.id]).map((s) => s.label);
  return {
    frame: a, speed, range, agility, airAttack, groundAttack, navalAttack, strategic, strength, defense,
    recon, org, fuel, reliability, cost, weight, budget, over, missing, effects,
  };
}

function armamentRel(id) {
  return { '4MG': -0.01, '8MG': -0.02, '2C20': -0.03, '4C20': -0.04, '37C': -0.05 }[id] ?? 0;
}

export function planeAdvice(s) {
  const tips = [];
  if (s.missing.length) tips.push({ level: 'warn', text: `Missing required modules: ${s.missing.join(', ')}.` });
  if (s.over) tips.push({ level: 'bad', text: `Over the weight budget by ${(s.weight - s.budget).toFixed(2)} t — the airframe will be sluggish and slow.` });
  if (s.reliability < 0.5) tips.push({ level: 'warn', text: 'Low reliability: many planes will be lost to accidents.' });
  if (s.frame.id === 'fighter' && s.airAttack < 15) tips.push({ level: 'warn', text: 'A fighter with almost no air attack will lose every dogfight.' });
  if (['tac', 'strat', 'naval'].includes(s.frame.id) && !s.groundAttack && !s.navalAttack && !s.strategic) tips.push({ level: 'warn', text: 'A bomber with nothing in the bay.' });
  if (s.range < 300) tips.push({ level: 'info', text: 'Very short range — it can only cover the air zone it is based in.' });
  if (!tips.length) tips.push({ level: 'ok', text: 'Solid design. No issues found.' });
  return tips;
}

// ---------------------------------------------------------------------- ships

export function computeShip(design, bonus = {}) {
  const h = HULLS.find((x) => x.id === design.frame) ?? HULLS[1];
  const m = resolve(SHIP_SLOTS, design);
  const machWt = (m.machinery?.wt ?? 0) * h.machScale;
  const machIc = (m.machinery?.ic ?? 0) * h.machScale;
  const displacement = Math.round(h.wt + totalWt(m) - (m.machinery?.wt ?? 0) + machWt);
  const cost = Math.round(h.ic + totalIc(m) - (m.machinery?.ic ?? 0) + machIc);
  const budget = h.budget;
  const over = displacement > budget;

  let speed = m.machinery ? h.speedBase * st(m.machinery, 'speedMult', 1) : 0;
  if (over) speed *= 0.75;
  const range = m.machinery ? h.range * st(m.machinery, 'rangeMult', 1) : 0;
  const fcSurface = st(m.fireControl, 'surfaceMult', 1);
  const surface = (st(m.battery, 'surface') + st(m.secondary, 'surface')) * fcSurface;
  const piercing = st(m.battery, 'pierce') * fcSurface;
  const torpedo = st(m.torpedo, 'torpedo') * (h.torpMult ?? 1);
  const antiAir = (st(m.aa, 'aa') + st(m.secondary, 'aa')) * st(m.fireControl, 'aaMult', 1);
  const asw = h.asw + st(m.asw, 'asw');
  const hull = h.hp + st(m.armor, 'hp');
  const armor = st(m.armor, 'armor');
  const org = h.org + (bonus.org ?? 0);
  const recon = h.recon + st(m.fireControl, 'recon');
  const supply = h.supply;
  const reliability = clamp(h.rel + totalRel(m), 0.05, 0.99);

  const effects = [...(h.effects ?? []), ...moduleEffects(m)];
  if (m.machinery?.stats?.subStealth && h.id === 'ss') effects.push('+Quiet running');
  const missing = SHIP_SLOTS.filter((s) => s.required && !m[s.id]).map((s) => s.label);
  return {
    frame: h, surface, piercing, torpedo, antiAir, asw, hull, armor, org, range, speed, recon, supply,
    reliability, cost, displacement, budget, over, missing, effects,
  };
}

export function shipAdvice(s) {
  const tips = [];
  if (s.missing.length) tips.push({ level: 'warn', text: `Missing required modules: ${s.missing.join(', ')}.` });
  if (s.over) tips.push({ level: 'bad', text: `Over the displacement budget by ${s.displacement - s.budget} t — the ship will be slow and unstable.` });
  if (s.frame.id !== 'ss' && s.antiAir < 15) tips.push({ level: 'warn', text: 'Weak anti-air — carrier strikes will shred this ship.' });
  if (['dd', 'cl'].includes(s.frame.id) && !s.asw) tips.push({ level: 'info', text: 'No anti-submarine gear — a poor convoy escort.' });
  if (s.frame.id === 'bb' && s.speed < 24) tips.push({ level: 'info', text: 'Slow for a battleship — it will struggle to catch faster fleets.' });
  if (!tips.length) tips.push({ level: 'ok', text: 'Solid design. No issues found.' });
  return tips;
}
