// Seeded land-battle simulator. Approximate HOI4-style combat: every hour each
// side rolls its attacks against the other side's defense (or breakthrough for
// the attacker). Hits cost organization and HP; the first side to run out of
// organization retreats.

import { TERRAIN } from '../data/division.js';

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

const MAX_HOURS = 24 * 7;

/** Modifier on the attacker's attacks from the battlefield. */
export function attackModifier(att, def, field, bonus = {}) {
  const terrain = TERRAIN.find((t) => t.id === field.terrain) ?? TERRAIN[0];
  const terrainMult = terrain.attack + (att.terrainBonus?.[terrain.id] ?? 0);
  const river = field.river ? Math.min(1, 0.7 + 0.3 * Math.min(1, att.riverBonus ?? 0)) : 1;
  const fortMult = 1 - 0.1 * field.fort * (1 - Math.min(0.6, att.fortBonus ?? 0) * 2 / 3);
  const maxEntrench = 5 + (bonus.maxEntrenchment ?? 0);
  const entrench = Math.min(maxEntrench, field.entrenchment * (1 + (def.entrenchBonus ?? 0)));
  const entrenchMult = 1 - 0.02 * entrench;
  const frontage = Math.round(terrain.width * (1 + (bonus.reinforce ?? 0) / 100));
  const widthMult = att.width > frontage ? frontage / att.width : 1;
  const total = Math.max(0.05, terrainMult * river * fortMult * entrenchMult * widthMult);
  return { terrain, terrainMult, river, fortMult, entrench, entrenchMult, frontage, widthMult, total };
}

/**
 * Run a battle. `att`/`def` are computeDivision() results plus { name, manpower, ic }.
 * Returns a full report: outcome, timeline, log and casualties.
 */
export function simulateBattle(att, def, field, bonus = {}, seed = 1941) {
  const rng = mulberry32(seed);
  const roll = (n) => 1 + Math.floor(rng() * n);
  const mod = attackModifier(att, def, field, bonus);
  const orgRegen = 0.1 * (1 + (bonus.orgRecovery ?? 0) / 100);
  const planning = 1 + (bonus.planningSpeed ?? 0) / 100 * 0.2;

  const side = (d, isAtt) => ({
    d, isAtt, org: d.org * 0.9, maxOrg: d.org * 0.9, hp: d.hp, maxHp: d.hp,
    hits: 0, attacks: 0, tacticsWon: 0, tacticMult: 1,
  });
  const A = side(att, true);
  const D = side(def, false);
  const log = [];
  const timeline = [{ h: 0, a: A.org, d: D.org }];
  const terrainName = mod.terrain.name.toLowerCase();
  log.push({ h: 0, kind: 'Opening', text: `${att.name} attacks ${def.name} in ${terrainName}.` });

  const attackValue = (from, to) => from.d.softAttack * (1 - to.d.hardness) + from.d.hardAttack * to.d.hardness;
  const strike = (from, to, mult) => {
    const attacks = Math.max(0, Math.round(attackValue(from, to) * mult));
    const protection = from.isAtt ? to.d.defense : to.d.breakthrough;
    const armored = to.d.armor > from.d.piercing;
    let hits = 0;
    for (let i = 0; i < attacks; i++) {
      const chance = i < protection ? 0.1 : 0.4;
      if (rng() < chance) hits++;
    }
    let orgDmg = 0;
    let hpDmg = 0;
    for (let i = 0; i < hits; i++) {
      orgDmg += roll(4) * 0.053;
      hpDmg += roll(2) * 0.033;
    }
    if (armored) { orgDmg *= 0.5; hpDmg *= 0.5; }
    from.attacks += attacks;
    from.hits += hits;
    return { orgDmg, hpDmg };
  };

  let critical = false;
  let hour = 0;
  let outcome = 'stalemate';
  while (hour < MAX_HOURS) {
    hour++;
    if (hour % 12 === 1) {
      // Tactic roll: recon and tactic choice tip the odds.
      const aScore = (1 + A.d.recon) * (1 + (bonus.tacticChoice ?? 0) / 100) * rng();
      const dScore = (1 + D.d.recon) * rng();
      const winner = aScore >= dScore ? A : D;
      const loser = winner === A ? D : A;
      winner.tacticMult = 1.1;
      loser.tacticMult = 1;
      winner.tacticsWon++;
      if (hour > 1) log.push({ h: hour, kind: 'Tactic', text: `${winner.d.name} wins the tactic roll (+10% attack for 12 h).` });
    }
    const aMult = mod.total * A.tacticMult * (hour <= 12 ? planning : 1);
    const dMult = D.tacticMult;
    const toD = strike(A, D, aMult);
    const toA = strike(D, A, dMult);
    D.org = Math.max(0, D.org - toD.orgDmg);
    D.hp = Math.max(0, D.hp - toD.hpDmg);
    A.org = Math.max(0, A.org - toA.orgDmg);
    A.hp = Math.max(0, A.hp - toA.hpDmg);
    if (D.org > 0) D.org = Math.min(D.maxOrg, D.org + orgRegen * 0.2);
    if (A.org > 0) A.org = Math.min(A.maxOrg, A.org + orgRegen * 0.2);
    timeline.push({ h: hour, a: A.org, d: D.org });

    if (hour === 1) log.push({ h: 1, kind: 'Opening', text: `Organization: ${att.name} ${Math.round(A.org)} / ${def.name} ${Math.round(D.org)}.` });
    if (!critical && (A.org < A.maxOrg * 0.25 || D.org < D.maxOrg * 0.25)) {
      critical = true;
      log.push({ h: hour, kind: 'Critical', text: 'One side is below 25% organization and close to breaking.' });
    }
    if (D.org <= 0 || A.org <= 0) {
      outcome = D.org <= 0 && A.org > 0 ? 'attacker' : 'defender';
      break;
    }
  }

  const days = Math.floor(hour / 24);
  const casualties = (s) => {
    const lostFrac = (s.maxHp - s.hp) / (s.maxHp || 1);
    return {
      manpower: Math.round(lostFrac * s.d.manpower * (1 + (s.d.casualtyMod ?? 0))),
      ic: Math.round(lostFrac * s.d.ic * 0.9),
    };
  };
  let headline;
  let summary;
  if (outcome === 'attacker') {
    headline = 'Attacker breaks through';
    summary = `${def.name} lost its remaining organization and withdrew after ${hour} hours.`;
  } else if (outcome === 'defender') {
    headline = 'Attack repulsed';
    summary = `${att.name} ran out of organization and called off the attack after ${hour} hours.`;
  } else {
    headline = 'Stalemate';
    summary = `Neither side broke after a week of fighting.`;
  }
  log.push({ h: hour, kind: 'Result', text: summary });

  return {
    outcome, headline, summary, hours: hour, durationText: `${days}d ${hour % 24}h`,
    modifier: mod, timeline, log,
    attacker: { ...pickSide(A), ...casualties(A) },
    defender: { ...pickSide(D), ...casualties(D) },
  };
}

function pickSide(s) {
  return {
    name: s.d.name, org: s.org, maxOrg: s.maxOrg, hp: s.hp, maxHp: s.maxHp,
    hits: s.hits, attacks: s.attacks, recon: s.d.recon, tacticsWon: s.tacticsWon,
  };
}
