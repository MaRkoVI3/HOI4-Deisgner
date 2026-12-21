// Naval combat simulator: task forces of ship designs in a surface battle.
//
// Built on the game's NNavy defines, simplified. Every hour each ship fires the
// guns that are ready: light guns every hour, heavy guns every 2 hours and
// torpedoes every 4 (the game's gun cooldowns, rounded). A shot hits with
// COMBAT_BASE_HIT_CHANCE scaled by the gun's hit-chance factor and the target's
// visibility, and lowered by the target's speed (COMBAT_EVASION_TO_HIT_CHANCE;
// ten times as much for slow torpedoes). Damage is the gun's attack, rolled
// within COMBAT_DAMAGE_RANDOMNESS and cut when its piercing is below the
// target's armor; criticals (COMBAT_BASE_CRITICAL_CHANCE, more likely when
// piercing beats armor) multiply it. Damage goes to strength and organization
// (COMBAT_DAMAGE_TO_STR/ORG_FACTOR). Screens shield capital ships; submarines
// are only hit by anti-submarine attacks; carriers launch strikes that enemy
// anti-air thins out. A ship sinks at 0 strength and breaks off at 0
// organization; a side that has lost 70% of its fleet retreats.

import { NAVAL_DEFINES as N, EQUIPMENT } from '../data/game.js';
import { mulberry32 } from './battle.js';
import { experienceBonus } from './leader.js';

export const NAVAL_MAX_HOURS = 48;
// Ships' organization: a base before naval doctrines, plus more for bigger hulls
// so a battleship does not break off after a single salvo.
const SHIP_ORG = 40;
const ORG_PER_STRENGTH = 0.6;
const COOLDOWN = { light: 1, heavy: 2, torpedo: 4, carrier: 3, sub: 2 };
const SCREENS_PER_CAPITAL = 3; // full screening needs about three screens per capital ship

/** What a hull is: screen, capital, carrier or submarine. */
export function shipRole(frameId) {
  const arch = EQUIPMENT[frameId]?.archetype ?? frameId ?? '';
  if (/submarine/.test(arch)) return 'submarine';
  if (/carrier/.test(arch)) return 'carrier';
  if (/heavy|cruiser/.test(arch) && !/light/.test(arch)) return 'capital';
  return 'screen';
}

function makeShips(group, gi, side) {
  const s = group.stats ?? {};
  const role = group.role ?? shipRole(group.frame);
  const out = [];
  for (let i = 0; i < group.count; i++) {
    out.push({
      key: `${side}${gi}-${i}`, side, group: gi, name: group.name, role,
      hp: s.max_strength ?? 50, maxHp: s.max_strength ?? 50,
      org: SHIP_ORG + (s.max_strength ?? 50) * ORG_PER_STRENGTH, maxOrg: SHIP_ORG + (s.max_strength ?? 50) * ORG_PER_STRENGTH,
      light: s.lg_attack ?? 0, lightPierce: s.lg_armor_piercing ?? 0,
      heavy: s.hg_attack ?? 0, heavyPierce: s.hg_armor_piercing ?? 0,
      torpedo: s.torpedo_attack ?? 0, subAttack: s.sub_attack ?? 0, aa: s.anti_air_attack ?? 0,
      armor: s.armor_value ?? 0, speed: s.naval_speed ?? 20, reliability: s.reliability ?? 0.8,
      visibility: role === 'submarine' ? (s.sub_visibility ?? s.surface_visibility ?? 5) : (s.surface_visibility ?? 10),
      lightHit: s.naval_light_gun_hit_chance_factor ?? 0, heavyHit: s.naval_heavy_gun_hit_chance_factor ?? 0,
      torpedoHit: s.naval_torpedo_hit_chance_factor ?? 0, carrierSize: s.carrier_size ?? 0,
      torpedoDamageReduction: s.naval_torpedo_damage_reduction_factor ?? 0,
      ic: s.build_cost_ic ?? 0, exp: experienceBonus(group.experience),
      state: 'fighting', damageDealt: 0,
    });
  }
  return out;
}

/** Chance that one shot hits `t` (before randomness). */
export function hitChance(t, hitFactor = 0, torpedo = false) {
  const evasion = t.speed * N.COMBAT_EVASION_TO_HIT_CHANCE * (torpedo ? N.COMBAT_EVASION_TO_HIT_CHANCE_TORPEDO_MULT : 1) * 0.1;
  const vis = Math.sqrt(Math.max(1, t.visibility) / 15);
  const lowOrg = t.org < t.maxOrg * 0.2 ? 1 + N.COMBAT_LOW_ORG_HIT_CHANCE_PENALTY : 1;
  return Math.max(N.COMBAT_MIN_HIT_CHANCE, Math.min(0.9, N.COMBAT_BASE_HIT_CHANCE * 4 * (1 + hitFactor) * vis * (1 - Math.min(0.75, evasion)) * lowOrg));
}

const fighting = (ships) => ships.filter((x) => x.state === 'fighting');

function pickTarget(rng, enemies, weapon) {
  const live = fighting(enemies);
  const subs = live.filter((x) => x.role === 'submarine');
  const surface = live.filter((x) => x.role !== 'submarine');
  if (weapon === 'sub') return subs.length ? subs[Math.floor(rng() * subs.length)] : null;
  if (!surface.length) return null;
  const screens = surface.filter((x) => x.role === 'screen');
  const capitals = surface.filter((x) => x.role !== 'screen');
  // Screens soak up fire meant for capital ships (and carriers) when there are enough of them.
  const screening = capitals.length ? Math.min(1, screens.length / (capitals.length * SCREENS_PER_CAPITAL)) : 1;
  const wantsCapital = weapon === 'heavy' || weapon === 'torpedo' || weapon === 'carrier';
  let pool = surface;
  if (capitals.length && screens.length) {
    const pCapital = wantsCapital ? 1 - 0.7 * screening : 0.3 * (1 - screening);
    pool = rng() < pCapital ? capitals : screens;
  }
  return pool[Math.floor(rng() * pool.length)];
}

function damage(rng, attack, pierce, t, { torpedo = false } = {}) {
  let d = attack * (1 - N.COMBAT_DAMAGE_RANDOMNESS * rng());
  if (pierce < t.armor) d *= Math.max(0.1, pierce / Math.max(1, t.armor));
  let crit = N.COMBAT_BASE_CRITICAL_CHANCE * (1 - t.reliability * 0.5) * (pierce >= t.armor ? 1 + N.COMBAT_ARMOR_PIERCING_CRITICAL_BONUS : 1);
  if (torpedo) crit += N.COMBAT_TORPEDO_CRITICAL_CHANCE;
  let critical = false;
  if (rng() < crit) {
    critical = true;
    d *= torpedo ? N.COMBAT_TORPEDO_CRITICAL_DAMAGE_MULT : 1 + (N.COMBAT_CRITICAL_DAMAGE_MULT - 1) * (1 - t.reliability);
  }
  if (torpedo) d *= 1 - t.torpedoDamageReduction;
  return { d, critical };
}

/**
 * Fight: `a`/`b` are { name, ships: [{ name, frame, count, stats, experience }] }.
 * Returns { hours, outcome, headline, summary, timeline: [{ h, a, b }], log, a, b }.
 */
export function simulateNavalBattle(a, b, { seed = 1941, log: wantLog = true } = {}) {
  const rng = mulberry32(seed);
  const sides = {
    a: { name: a.name ?? 'Side A', ships: (a.ships ?? []).filter((g) => g.count > 0).flatMap((g, i) => makeShips(g, i, 'a')) },
    b: { name: b.name ?? 'Side B', ships: (b.ships ?? []).filter((g) => g.count > 0).flatMap((g, i) => makeShips(g, i, 'b')) },
  };
  const log = [];
  const note = (h, kind, text) => { if (wantLog) log.push({ h, kind, text }); };
  const strength = (s) => {
    const max = s.ships.reduce((x, y) => x + y.maxHp, 0);
    return max ? (fighting(s.ships).reduce((x, y) => x + y.hp, 0) / max) * 100 : 0;
  };
  const timeline = [{ h: 0, a: strength(sides.a), b: strength(sides.b) }];
  note(0, 'Opening', `${describe(sides.a)} engage ${describe(sides.b)}.`);

  let hour = 0;
  let outcome = 'draw';
  for (hour = 1; hour <= NAVAL_MAX_HOURS; hour++) {
    const hits = [];
    for (const [me, them] of [[sides.a, sides.b], [sides.b, sides.a]]) {
      const enemyAA = fighting(them.ships).reduce((x, y) => x + y.aa, 0);
      for (const x of fighting(me.ships)) {
        const boost = 1 + x.exp;
        const fire = (weapon, attack, pierce, hitFactor) => {
          if (!(attack > 0) || hour % COOLDOWN[weapon] !== 0) return;
          const t = pickTarget(rng, them.ships, weapon);
          if (!t) return;
          const torpedo = weapon === 'torpedo';
          if (rng() >= hitChance(t, hitFactor, torpedo)) return;
          const { d, critical } = damage(rng, attack * boost, pierce, t, { torpedo });
          hits.push({ x, t, d, critical, weapon });
        };
        if (x.role === 'submarine') {
          fire('torpedo', x.torpedo, 999, x.torpedoHit);
          continue;
        }
        fire('light', x.light, x.lightPierce, x.lightHit);
        fire('heavy', x.heavy, x.heavyPierce, x.heavyHit);
        // Torpedoes are fired once the fleets have closed in.
        if (hour >= 3) fire('torpedo', x.torpedo, 999, x.torpedoHit);
        fire('sub', x.subAttack, 999, 0.5);
        if (x.carrierSize > 0 && hour % COOLDOWN.carrier === 0) {
          // A carrier strike: about ten planes per deck size point, thinned out by enemy anti-air.
          const planes = x.carrierSize * 10;
          const survive = 1 / (1 + enemyAA / 150);
          // Naval bombers' bombs and torpedoes mostly ignore armor.
          for (let i = 0; i < Math.round(planes * survive / 4); i++) fire('carrier', 8 * boost, 999, 0.5);
        }
      }
    }
    // Damage lands after everyone has fired.
    for (const { x, t, d, critical, weapon } of hits) {
      if (t.state !== 'fighting') continue;
      t.hp = Math.max(0, t.hp - d * N.COMBAT_DAMAGE_TO_STR_FACTOR);
      t.org = Math.max(0, t.org - d * N.COMBAT_DAMAGE_TO_ORG_FACTOR);
      x.damageDealt += d;
      if (critical && weapon === 'torpedo') note(hour, 'Critical', `Torpedo hit on ${t.name} (${sides[t.side].name}).`);
    }
    for (const s of [sides.a, sides.b]) {
      for (const t of fighting(s.ships)) {
        if (t.hp <= 0.01) { t.state = 'sunk'; t.leftAt = hour; note(hour, 'Sunk', `${t.name} (${s.name}) is sunk.`); }
        else if (t.org <= 0.01) { t.state = 'retreated'; t.leftAt = hour; note(hour, 'Retreat', `${t.name} (${s.name}) breaks off.`); }
      }
    }
    timeline.push({ h: hour, a: strength(sides.a), b: strength(sides.b) });
    const lost = (s) => s.ships.filter((x) => x.state !== 'fighting').length / Math.max(1, s.ships.length);
    const aOut = !fighting(sides.a.ships).length || (hour >= N.COMBAT_MIN_DURATION && lost(sides.a) >= 0.7);
    const bOut = !fighting(sides.b.ships).length || (hour >= N.COMBAT_MIN_DURATION && lost(sides.b) >= 0.7);
    if (aOut || bOut) {
      outcome = aOut && bOut ? 'draw' : bOut ? 'a' : 'b';
      for (const s of [sides.a, sides.b]) for (const t of fighting(s.ships)) if ((s === sides.a && aOut) || (s === sides.b && bOut)) { t.state = 'retreated'; t.leftAt = hour; }
      break;
    }
  }
  hour = Math.min(hour, NAVAL_MAX_HOURS);
  if (outcome === 'draw' && hour >= NAVAL_MAX_HOURS) {
    const sa = strength(sides.a);
    const sb = strength(sides.b);
    if (Math.abs(sa - sb) > 15) outcome = sa > sb ? 'a' : 'b';
  }
  const report = (s) => ({
    name: s.name,
    groups: [...new Set(s.ships.map((x) => x.group))].map((g) => {
      const ships = s.ships.filter((x) => x.group === g);
      return {
        name: ships[0].name, role: ships[0].role, count: ships.length,
        sunk: ships.filter((x) => x.state === 'sunk').length, retreated: ships.filter((x) => x.state === 'retreated').length,
        hp: ships.reduce((x, y) => x + y.hp, 0), maxHp: ships.reduce((x, y) => x + y.maxHp, 0),
      };
    }),
    ships: s.ships.length, sunk: s.ships.filter((x) => x.state === 'sunk').length,
    ic: Math.round(s.ships.filter((x) => x.state === 'sunk').reduce((x, y) => x + y.ic, 0)),
    damage: Math.round(s.ships.reduce((x, y) => x + y.damageDealt, 0)),
  });
  const ra = report(sides.a);
  const rb = report(sides.b);
  const headline = outcome === 'a' ? `${ra.name} win the battle` : outcome === 'b' ? `${rb.name} win the battle` : 'Indecisive battle';
  const summary = `After ${hour} hours ${ra.name} lost ${ra.sunk} of ${ra.ships} ships and ${rb.name} lost ${rb.sunk} of ${rb.ships}.`;
  note(hour, 'Result', summary);
  return { hours: hour, outcome, headline, summary, timeline, log, a: ra, b: rb };
}

function describe(s) {
  const counts = new Map();
  for (const x of s.ships) counts.set(x.name, (counts.get(x.name) ?? 0) + 1);
  return [...counts].map(([n, c]) => `${c}× ${n}`).join(' + ') || 'nothing';
}

/** Many runs: win chances and average ships sunk. */
export function navalOdds(a, b, opts = {}, runs = 100) {
  let wa = 0;
  let wb = 0;
  let sa = 0;
  let sb = 0;
  let hours = 0;
  for (let i = 0; i < runs; i++) {
    const r = simulateNavalBattle(a, b, { ...opts, seed: ((opts.seed ?? 1941) + i * 7919) >>> 0, log: false });
    if (r.outcome === 'a') wa++;
    if (r.outcome === 'b') wb++;
    sa += r.a.sunk;
    sb += r.b.sunk;
    hours += r.hours;
  }
  return { runs, aWin: wa / runs, bWin: wb / runs, draw: (runs - wa - wb) / runs, aSunk: sa / runs, bSunk: sb / runs, hours: hours / runs };
}

