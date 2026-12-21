// Land combat simulator built on the game's own combat rules and numbers
// (NDefines.NMilitary, terrain and combat tactics, imported from the game files).
//
// Every hour each division in the frontline picks an enemy division and fires
// its attacks: soft attack against the target's softness plus hard attack
// against its hardness. The target's defense (breakthrough when it is the
// attacker) blocks attacks: while it lasts, an attack hits 10% of the time,
// after that 40%. Each hit rolls organization and strength dice; piercing below
// the target's armor cuts the damage, armor the target cannot pierce adds dice.
// Every 12 hours both sides pick a tactic; a counter cancels the other side's.
// Divisions out of organization retreat; reserves join as frontage frees up.
// Each side may have a general (attack/defense skill and traits from the game)
// and an experience level; supply runs from 0 (cut off) to 1 (full).

import { TERRAIN } from '../data/division.js';
import { COMBAT_DEFINES as D, TACTICS, SUB_UNITS } from '../data/game.js';
import { leaderModifiers, leaderBonusFor, experienceBonus } from './leader.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const MAX_HOURS = 24 * 10;
const sum = (arr, f) => arr.reduce((a, x) => a + (f(x) ?? 0), 0);

/** Number of successes in n trials (exact for small n, normal approximation above). */
function binomial(rng, n, p) {
  if (n <= 0 || p <= 0) return 0;
  if (n < 40) { let k = 0; for (let i = 0; i < n; i++) if (rng() < p) k++; return k; }
  const mean = n * p;
  const sd = Math.sqrt(n * p * (1 - p));
  return Math.max(0, Math.min(n, Math.round(mean + sd * gauss(rng))));
}
function gauss(rng) {
  const u = Math.max(1e-9, rng());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}
/** Sum of k dice with `sides` faces. */
function dice(rng, k, sides) {
  if (k <= 0) return 0;
  if (k < 20) { let t = 0; for (let i = 0; i < k; i++) t += 1 + Math.floor(rng() * sides); return t; }
  const mean = (k * (sides + 1)) / 2;
  const sd = Math.sqrt((k * (sides * sides - 1)) / 12);
  return Math.max(k, Math.round(mean + sd * gauss(rng)));
}

/** Damage factor for piercing vs armor (PIERCING_THRESHOLDS in the game). */
export function piercingFactor(piercing, armor) {
  if (!(armor > 0)) return 1;
  const ratio = piercing / armor;
  const th = D.PIERCING_THRESHOLDS;
  const val = D.PIERCING_THRESHOLD_DAMAGE_VALUES;
  for (let i = 0; i < th.length; i++) if (ratio >= th[i]) return val[i];
  return val[val.length - 1];
}

/** How much anti-air offsets enemy air superiority (diminishing returns, as in the game). */
export function antiAirShield(airAttack) {
  const xp = Math.max(0, airAttack) ** 1.5;
  return D.ENEMY_AIR_SUPERIORITY_DEFENSE * (xp / (xp + D.ENEMY_AIR_SUPERIORITY_DEFENSE_STEEPNESS));
}

export const terrainOf = (id) => TERRAIN.find((t) => t.id === id) ?? TERRAIN[0];

/** Frontage for the battle: base width plus the extra width of each extra attack direction. */
export function frontageFor(field) {
  const t = terrainOf(field.terrain);
  return t.width + t.supportWidth * Math.max(0, (field.directions ?? 1) - 1);
}

/**
 * Battlefield modifiers on the attacker's attacks and both sides' defenses,
 * before tactics, planning and stacking. `att`/`def` are the lead divisions.
 */
export function attackModifier(att, def, field) {
  const terrain = terrainOf(field.terrain);
  const terrainMod = terrain.attack + (att?.terrainBonus?.[terrain.id] ?? 0);
  const river = field.river === 'large' ? D.RIVER_CROSSING_PENALTY_LARGE : field.river ? D.RIVER_CROSSING_PENALTY : 0;
  const riverMod = river * (1 - Math.min(1, att?.riverBonus ?? 0) * 0.5);
  const fortMod = D.BASE_FORT_PENALTY * (field.fort ?? 0) * (1 - Math.min(0.6, att?.fortBonus ?? 0));
  const cap = D.UNIT_DIGIN_CAP + (def?.maxEntrenchment ?? 0);
  const entrench = Math.min(cap, (field.entrenchment ?? 0) + (def?.entrenchment ?? 0) * 0.5 * Math.min(1, (field.entrenchment ?? 0) / D.UNIT_DIGIN_CAP));
  const entrenchMod = -D.DIG_IN_FACTOR * entrench;
  const nightMod = field.night ? D.BASE_NIGHT_ATTACK_PENALTY * (1 - Math.min(1, att?.nightAttack ?? 0)) : 0;
  const total = Math.max(0.05, (1 + terrainMod) * (1 + riverMod) * (1 + fortMod) * (1 + entrenchMod) * (1 + nightMod));
  return { terrain, terrainMod, riverMod, fortMod, entrench, entrenchMod, nightMod, frontage: frontageFor(field), total };
}

// ---------------------------------------------------------------- tactics

function compare(a, op, b) {
  switch (op) {
    case '>': return a > b;
    case '<': return a < b;
    case '>=': return a >= b;
    case '<=': return a <= b;
    default: return a === b;
  }
}

/** Evaluate a tactic trigger for `ctx` (the side picking, its enemy and the battle). */
export function checkTrigger(conds, ctx) {
  return conds.every((c) => checkOne(c, ctx));
}
function checkOne(c, ctx) {
  const v = c.value;
  switch (c.key) {
    case 'NOT': return !v.some((x) => checkOne(x, ctx));
    case 'OR': return v.some((x) => checkOne(x, ctx));
    case 'AND': return v.every((x) => checkOne(x, ctx));
    case 'custom_trigger_tooltip': return checkTrigger(v.filter((x) => x.key !== 'tooltip'), ctx);
    case 'is_attacker': return v === ctx.isAttacker;
    case 'phase': return v === false || v === 'no' ? !ctx.phase : ctx.phase === v;
    case 'skill': return compare(ctx.skill, c.op, v);
    case 'skill_advantage': return compare(ctx.skillAdvantage, c.op, v);
    case 'hardness': return compare(ctx.hardness, c.op, v);
    case 'has_artillery_ratio': return compare(ctx.artilleryRatio, c.op, v);
    case 'has_unit_type': return ctx.unitTypes.has(v);
    case 'is_fighting_in_terrain': return ctx.terrain === v;
    case 'has_combat_modifier': return v === 'river_crossing' && Boolean(ctx.river);
    case 'frontage_full': return v === ctx.frontageFull;
    case 'has_reserves': return v === ctx.hasReserves;
    case 'has_tactic': return ctx.currentTactic === v;
    default: return false; // has_trait, tag, OWNER, province_vp…: not modelled, treated as false
  }
}

function tacticWeight(t, ctx) {
  let w = t.weight.factor;
  for (const m of t.weight.modifiers) {
    if (!checkTrigger(m.when, ctx)) continue;
    if (m.add != null) w += m.add;
    if (m.factor != null) w *= m.factor;
  }
  return Math.max(0, w);
}

/** Tactics this side could pick right now, with their weights. */
export function availableTactics(ctx, unlocked = []) {
  const open = new Set(unlocked);
  return Object.values(TACTICS)
    .filter((t) => t.isAttacker === ctx.isAttacker && (t.active || open.has(t.id)) && checkTrigger(t.trigger, ctx))
    .map((t) => ({ tactic: t, weight: tacticWeight(t, ctx) }))
    .filter((x) => x.weight > 0);
}

function pickWeighted(rng, options) {
  const total = sum(options, (o) => o.weight);
  if (!total) return null;
  let r = rng() * total;
  for (const o of options) { r -= o.weight; if (r <= 0) return o.tactic; }
  return options[options.length - 1].tactic;
}

// ---------------------------------------------------------------- sides

const isArtillery = (id) => { const u = SUB_UNITS[id]; return Boolean(u?.is_artillery_brigade || (u?.type ?? []).includes('artillery')); };

function makeDivision(d, i, side) {
  const bats = d.battalions ?? [];
  const types = new Set();
  for (const b of bats) { types.add(b.id); for (const t of SUB_UNITS[b.id]?.type ?? []) types.add(t); }
  return {
    key: `${side}${i}`, d, name: d.name, side,
    org: d.org, maxOrg: d.org, hp: d.hp, maxHp: d.hp,
    state: 'reserve', joinedAt: null, leftAt: null,
    artillery: bats.length ? bats.filter((b) => isArtillery(b.id)).length / bats.length : 0,
    types, attacks: 0, hits: 0, damageDealt: 0,
  };
}

/**
 * Run a battle.
 * `attacker`/`defender`: { divisions: [computeDivision() + { name }], skill, tactics, planning, supplied, supply (0..1),
 *   leader: { attack, defense, traits: [id] }, experience: 'green'…'elite', bonus }.
 * `field`: { terrain, river (false|true|'large'), fort, entrenchment, directions, night }.
 */
export function simulateBattle(attacker, defender, field, seed = 1941, { log: wantLog = true } = {}) {
  const rng = mulberry32(seed);
  const frontageBase = frontageFor(field);
  const terrain = terrainOf(field.terrain);
  const sides = {
    A: { ...attacker, id: 'A', isAttacker: true, divs: attacker.divisions.map((d, i) => makeDivision(d, i, 'A')), tactic: null },
    D: { ...defender, id: 'D', isAttacker: false, divs: defender.divisions.map((d, i) => makeDivision(d, i, 'D')), tactic: null },
  };
  const enemy = (s) => (s.id === 'A' ? sides.D : sides.A);
  for (const s of [sides.A, sides.D]) {
    s.lead = leaderModifiers(s.leader);
    s.supplyLevel = s.supplied === false ? 0 : Math.max(0, Math.min(1, s.supply ?? 1));
    const exp = experienceBonus(s.experience);
    for (const x of s.divs) {
      x.lb = leaderBonusFor(s.lead, x.d, { terrain: terrain.id, attacking: s.isAttacker, river: Boolean(field.river), fort: field.fort ?? 0 });
      x.exp = exp;
    }
  }
  const front = (s) => s.divs.filter((x) => x.state === 'front');
  const reserves = (s) => s.divs.filter((x) => x.state === 'reserve');
  const log = [];
  const note = (h, kind, text) => { if (wantLog) log.push({ h, kind, text }); };
  let phase = null;
  let planning = Math.min(D.PLANNING_MAX + (attacker.bonus?.maxPlanning ?? 0) + sides.A.lead.planning, attacker.planning ?? 0);
  // Tactics such as Encirclement or Tactical Withdrawal widen or narrow the battle.
  const widthMod = () => 1 + sum([sides.A, sides.D], (x) => (x.tactic && !x.countered ? x.tactic.combatWidth : 0));
  const frontage = () => Math.max(10, frontageBase * widthMod());
  const maxWidth = () => frontage() * (1 - D.COMBAT_OVER_WIDTH_PENALTY_MAX);

  function join(s, x, h) {
    x.state = 'front';
    x.joinedAt = h;
    if (h > 0) note(h, 'Reinforce', `${x.name} joins the ${s.isAttacker ? 'attack' : 'defense'}.`);
  }
  function fill(s, h, chance) {
    for (const x of reserves(s)) {
      const used = sum(front(s), (f) => f.d.width);
      if (front(s).length && used + x.d.width > maxWidth()) continue;
      if (chance != null) {
        const speedBonus = D.SPEED_REINFORCEMENT_BONUS * Math.min(2, Math.max(0, (x.d.speed ?? 4) / 4 - 1));
        const p = chance + speedBonus + D.ARMY_INITIATIVE_REINFORCE_FACTOR * (x.d.initiative ?? 0) + (s.bonus?.reinforce ?? 0) / 100;
        if (rng() >= p) continue;
      }
      join(s, x, h);
    }
  }
  // Opening: each side fills its frontage.
  fill(sides.A, 0);
  fill(sides.D, 0);

  const lead = (s) => front(s)[0]?.d ?? s.divs[0]?.d;
  const defLead = lead(sides.D);
  const mod = attackModifier(lead(sides.A), defLead && { ...defLead, maxEntrenchment: (defLead.maxEntrenchment ?? 0) + sides.D.lead.maxDigIn }, field);
  note(0, 'Opening', `${describe(sides.A)} attack ${describe(sides.D)} in ${terrain.name.toLowerCase()} (frontage ${frontageBase}).`);
  for (const s of [sides.A, sides.D]) {
    const bits = [];
    if (s.lead.attackLevel || s.lead.defenseLevel) bits.push(`general with attack ${s.lead.attackLevel}, defense ${s.lead.defenseLevel}`);
    if ((s.leader?.traits ?? []).length) bits.push(`${s.leader.traits.length} trait${s.leader.traits.length > 1 ? 's' : ''}`);
    if (s.experience && s.experience !== 'trained') bits.push(`${s.experience} troops`);
    if (s.supplyLevel < 1) bits.push(`${Math.round(s.supplyLevel * 100)}% supply`);
    if (bits.length) note(0, 'Opening', `${s.isAttacker ? 'Attacker' : 'Defender'}: ${bits.join(', ')}.`);
  }

  // Side-wide multipliers that do not change during the battle.
  const airPenalty = (s) => {
    if (field.air !== (s.isAttacker ? 'defender' : 'attacker')) return 0;
    const aa = Math.max(0, ...front(s).map((x) => x.d.airAttack ?? 0), 0);
    return D.ENEMY_AIR_SUPERIORITY_IMPACT * (1 + terrain.enemyAirSuperiority) * (1 - antiAirShield(aa));
  };
  // Supply penalties scale with how much supply is missing; some traits soften them.
  const lack = (s) => (1 - s.supplyLevel) * Math.max(0, 1 + s.lead.outOfSupply);
  const supplyAttack = (s) => lack(s) * (s.isAttacker ? D.COMBAT_SUPPLY_LACK_ATTACKER_ATTACK : D.COMBAT_SUPPLY_LACK_DEFENDER_ATTACK);
  const supplyDefend = (s) => lack(s) * (s.isAttacker ? D.COMBAT_SUPPLY_LACK_ATTACKER_DEFEND : D.COMBAT_SUPPLY_LACK_DEFENDER_DEFEND);
  const stacking = (s) => {
    const limit = D.COMBAT_STACKING_START + D.COMBAT_STACKING_EXTRA * Math.max(0, (field.directions ?? 1) - 1);
    return Math.max(0, front(s).length - limit) * D.COMBAT_STACKING_PENALTY;
  };
  const overWidth = (s) => {
    const used = sum(front(s), (x) => x.d.width);
    const over = used / frontage() - 1;
    return over > 0 ? Math.max(D.COMBAT_OVER_WIDTH_PENALTY_MAX, D.COMBAT_OVER_WIDTH_PENALTY * over) : 0;
  };

  function ctxFor(s) {
    const e = enemy(s);
    const f = front(s);
    const recon = (x) => sum(front(x), (d) => d.d.recon ?? 0) / Math.max(1, front(x).length);
    const reconEdge = Math.sign(Math.round((recon(s) - recon(e)) * 2) / 2);
    return {
      isAttacker: s.isAttacker, phase, terrain: terrain.id, river: field.river,
      skill: s.skill ?? 3, skillAdvantage: (s.skill ?? 3) - (e.skill ?? 3) + reconEdge,
      hardness: f.length ? sum(f, (x) => x.d.hardness) / f.length : 0,
      artilleryRatio: f.length ? sum(f, (x) => x.artillery) / f.length : 0,
      unitTypes: new Set(f.flatMap((x) => [...x.types])),
      frontageFull: sum(f, (x) => x.d.width) >= frontage(), hasReserves: reserves(s).length > 0,
      currentTactic: s.tactic?.id ?? null,
    };
  }

  function pickTactics(h) {
    // The side with the better general (and recon) picks second and may pick a counter.
    const ca = ctxFor(sides.A);
    const cd = ctxFor(sides.D);
    const first = ca.skillAdvantage >= 0 ? sides.D : sides.A;
    const second = enemy(first);
    const pick = (s, ctx, against) => {
      const opts = availableTactics(ctx, s.tactics ?? []);
      if (against) {
        const adv = Math.max(0, ctx.skillAdvantage);
        const counters = opts.filter((o) => against.counteredBy.includes(o.tactic.id));
        if (counters.length && rng() < adv * D.INITIATIVE_PICK_COUNTER_ADVANTAGE_FACTOR) return pickWeighted(rng, counters);
      }
      return pickWeighted(rng, opts);
    };
    first.tactic = pick(first, first === sides.A ? ca : cd, null);
    second.tactic = pick(second, second === sides.A ? ca : cd, first.tactic);
    const countered = [];
    for (const s of [sides.A, sides.D]) {
      const other = enemy(s);
      if (s.tactic && other.tactic && s.tactic.counteredBy.includes(other.tactic.id)) countered.push(s);
    }
    for (const s of [sides.A, sides.D]) s.countered = countered.includes(s);
    const name = (s) => (s.tactic ? `${s.tactic.name}${s.countered ? ' (countered)' : ''}` : 'no tactic');
    note(h, 'Tactic', `Attacker: ${name(sides.A)} · Defender: ${name(sides.D)}.`);
    // A tactic may move the battle into a new phase (close combat, street fighting, bridges…).
    const next = [sides.A, sides.D].map((s) => (!s.countered ? s.tactic?.phase : null)).find((p) => p !== null && p !== undefined);
    if (next !== undefined) {
      const np = next === 'no' ? null : next;
      if (np !== phase) note(h, 'Phase', np ? `The fighting turns into ${np.replace(/_/g, ' ')}.` : 'The battle returns to open fighting.');
      phase = np;
    }
  }
  // Tactic damage modifiers: `attacker`/`defender` are bonuses to that side's damage.
  const tacticDamage = (s) => {
    let m = 0;
    for (const x of [sides.A, sides.D]) {
      if (!x.tactic || x.countered) continue;
      m += s.isAttacker ? x.tactic.attacker : x.tactic.defender;
    }
    return m;
  };

  const timeline = [];
  const orgPct = (s) => {
    const max = sum(s.divs, (x) => x.maxOrg);
    return max ? (sum(s.divs.filter((x) => x.state !== 'retreated'), (x) => x.org) / max) * 100 : 0;
  };
  timeline.push({ h: 0, a: orgPct(sides.A), d: orgPct(sides.D) });

  let hour = 0;
  let outcome = 'stalemate';
  let critical = false;
  while (hour < MAX_HOURS) {
    hour++;
    if ((hour - 1) % D.TACTIC_SWAP_FREQUENCEY === 0) pickTactics(hour);

    // Fire. Collect every attack aimed at each target first, so a target's defense is shared.
    const incoming = new Map();
    for (const s of [sides.A, sides.D]) {
      const e = enemy(s);
      const targets = front(e);
      if (!targets.length) continue;
      const atkMult = Math.max(0.05,
        (s.isAttacker ? mod.total * (1 + planning) : 1)
        * (1 + stacking(s)) * (1 + overWidth(s)) * (1 + supplyAttack(s)));
      for (const x of front(s)) {
        const t = targets[Math.floor(rng() * targets.length)];
        const h = t.d.hardness ?? 0;
        const raw = ((x.d.softAttack ?? 0) * (1 - h) + (x.d.hardAttack ?? 0) * h) * atkMult * Math.max(0.05, 1 + x.lb.attack + x.exp);
        const attacks = binomial(rng, Math.ceil(raw), raw / Math.max(1, Math.ceil(raw)));
        x.attacks += attacks;
        if (!incoming.has(t)) incoming.set(t, []);
        incoming.get(t).push({ from: x, side: s, attacks });
      }
    }
    for (const [t, shots] of incoming) {
      const ts = t.side === 'A' ? sides.A : sides.D;
      const protectMult = Math.max(0.05, (1 + airPenalty(ts)) * (1 + supplyDefend(ts)));
      const own = ts.isAttacker ? 1 + t.lb.breakthrough + t.exp : 1 + t.lb.defense + t.exp;
      let protection = Math.round((ts.isAttacker ? t.d.breakthrough : t.d.defense) * protectMult * Math.max(0.05, own));
      for (const shot of shots) {
        const blocked = Math.min(protection, shot.attacks);
        protection -= blocked;
        const pBlocked = 1 - D.BASE_CHANCE_TO_AVOID_HIT / 100;
        const pOpen = 1 - D.CHANCE_TO_AVOID_HIT_AT_NO_DEF / 100;
        const hits = binomial(rng, blocked, pBlocked) + binomial(rng, shot.attacks - blocked, pOpen);
        shot.from.hits += hits;
        if (!hits) continue;
        const outclass = (shot.from.d.armor ?? 0) > (t.d.piercing ?? 0);
        const orgDice = D.LAND_COMBAT_ORG_DICE_SIZE + (outclass ? D.LAND_COMBAT_ORG_ARMOR_ON_SOFT_DICE_SIZE : 0);
        const strDice = D.LAND_COMBAT_STR_DICE_SIZE + (outclass ? D.LAND_COMBAT_STR_ARMOR_ON_SOFT_DICE_SIZE : 0);
        const pierce = piercingFactor(shot.from.d.piercing ?? 0, t.d.armor ?? 0);
        const tactic = 1 + tacticDamage(shot.side);
        const orgTactic = 1 + (shot.side.isAttacker ? (shot.side.tactic?.attackerOrgDamage ?? 0) : (shot.side.tactic?.defenderOrgDamage ?? 0));
        const orgDmg = dice(rng, hits, orgDice) * D.LAND_COMBAT_ORG_DAMAGE_MODIFIER * pierce * tactic * orgTactic;
        const strDmg = dice(rng, hits, strDice) * D.LAND_COMBAT_STR_DAMAGE_MODIFIER * pierce * tactic;
        t.org = Math.max(0, t.org - orgDmg);
        t.hp = Math.max(0, t.hp - strDmg);
        shot.from.damageDealt += orgDmg;
      }
    }
    planning = Math.max(0, planning - D.PLANNING_DECAY);

    // Retreats, then reinforcements.
    for (const s of [sides.A, sides.D]) {
      for (const x of front(s)) {
        if (x.org <= 0.01 || x.hp <= 0.01) {
          x.state = 'retreated';
          x.leftAt = hour;
          note(hour, 'Retreat', `${x.name} (${s.isAttacker ? 'attacker' : 'defender'}) is out of organization and ${s.isAttacker ? 'falls back' : 'retreats'}.`);
        }
      }
      fill(s, hour, D.REINFORCE_CHANCE);
      if (!front(s).length && reserves(s).length) join(s, reserves(s)[0], hour); // an empty front is filled at once
    }
    timeline.push({ h: hour, a: orgPct(sides.A), d: orgPct(sides.D) });

    if (!critical && [sides.A, sides.D].some((s) => orgPct(s) < 25)) {
      critical = true;
      note(hour, 'Critical', `${orgPct(sides.A) < 25 ? 'The attacker' : 'The defender'} is below 25% organization and close to breaking.`);
    }
    const aDone = !front(sides.A).length;
    const dDone = !front(sides.D).length;
    if ((aDone || dDone) && hour >= D.COMBAT_MINIMUM_TIME) { outcome = dDone && !aDone ? 'attacker' : 'defender'; break; }
    if (aDone || dDone) { outcome = dDone && !aDone ? 'attacker' : 'defender'; break; }
  }

  const sideReport = (s) => {
    const divs = s.divs.map((x) => {
      const lost = x.maxHp ? (x.maxHp - x.hp) / x.maxHp : 0;
      return {
        name: x.name, state: x.state, org: x.org, maxOrg: x.maxOrg, hp: x.hp, maxHp: x.maxHp,
        joinedAt: x.joinedAt, leftAt: x.leftAt, attacks: x.attacks, hits: x.hits,
        manpower: Math.round(lost * (x.d.manpower ?? 0) * (1 + (x.d.casualtyMod ?? 0))),
        ic: Math.round(lost * (x.d.ic ?? 0) * D.EQUIPMENT_COMBAT_LOSS_FACTOR),
      };
    });
    return {
      divisions: divs, name: describe(s),
      org: sum(divs, (x) => x.org), maxOrg: sum(divs, (x) => x.maxOrg), hp: sum(divs, (x) => x.hp), maxHp: sum(divs, (x) => x.maxHp),
      attacks: sum(divs, (x) => x.attacks), hits: sum(divs, (x) => x.hits),
      manpower: sum(divs, (x) => x.manpower), ic: sum(divs, (x) => x.ic),
      retreated: divs.filter((x) => x.state === 'retreated').length,
      tactic: s.tactic?.name ?? null,
    };
  };
  const A = sideReport(sides.A);
  const Dd = sideReport(sides.D);
  let headline;
  let summary;
  if (outcome === 'attacker') {
    headline = 'Attacker breaks through';
    summary = `The defenders ran out of organization and withdrew after ${hour} hours.`;
  } else if (outcome === 'defender') {
    headline = 'Attack repulsed';
    summary = `The attack ran out of organization and was called off after ${hour} hours.`;
  } else {
    headline = 'Stalemate';
    summary = `Neither side broke after ${Math.round(MAX_HOURS / 24)} days of fighting.`;
  }
  note(hour, 'Result', summary);
  return {
    outcome, headline, summary, hours: hour, durationText: `${Math.floor(hour / 24)}d ${hour % 24}h`,
    modifier: mod, frontage: frontageBase, timeline, log, attacker: A, defender: Dd,
  };
}

function describe(s) {
  const counts = new Map();
  for (const x of s.divs) counts.set(x.name, (counts.get(x.name) ?? 0) + 1);
  return [...counts].map(([n, c]) => (c > 1 ? `${c}× ${n}` : n)).join(' + ');
}

/** Run the battle many times with different dice: win chance, typical length and losses. */
export function battleOdds(attacker, defender, field, runs = 100, seed = 1941) {
  let wins = 0;
  let stalemates = 0;
  const hours = [];
  let aLoss = 0;
  let dLoss = 0;
  for (let i = 0; i < runs; i++) {
    const r = simulateBattle(attacker, defender, field, (seed + i * 7919) >>> 0, { log: false });
    if (r.outcome === 'attacker') wins++;
    if (r.outcome === 'stalemate') stalemates++;
    hours.push(r.hours);
    aLoss += r.attacker.manpower;
    dLoss += r.defender.manpower;
  }
  hours.sort((a, b) => a - b);
  return {
    runs, attackerWin: wins / runs, stalemate: stalemates / runs, defenderWin: (runs - wins - stalemates) / runs,
    medianHours: hours[Math.floor(runs / 2)], p10Hours: hours[Math.floor(runs * 0.1)], p90Hours: hours[Math.floor(runs * 0.9)],
    attackerLosses: Math.round(aLoss / runs), defenderLosses: Math.round(dLoss / runs),
  };
}
