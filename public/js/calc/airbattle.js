// Air combat simulator: wings of plane designs fighting over a region.
//
// Built on the game's NAir defines, simplified to a few dice per engagement.
// Wings meet every HOURS_DELAY_AFTER_EACH_COMBAT hours. In each engagement at
// most COMBAT_MULTIPLANE_CAP planes shoot at each enemy plane; each shooter
// rolls to shoot down a target with a chance set by its air attack against the
// target's air defense, raised when it is faster (COMBAT_BETTER_SPEED_DAMAGE_
// INCREASE, capped by BIGGEST_SPEED_FACTOR_DIFF) and lowered when the target is
// more agile (COMBAT_BETTER_AGILITY_DAMAGE_REDUCTION, capped by
// BIGGEST_AGILITY_FACTOR_DIFF). Fighters (air superiority role) pick enemy
// fighters first. Air superiority is each side's surviving fighter strength.

import { AIR_DEFINES as A } from '../data/game.js';
import { mulberry32 } from './battle.js';
import { experienceBonus } from './leader.js';

export const AIR_ROUNDS_PER_DAY = Math.round(24 / (A.HOURS_DELAY_AFTER_EACH_COMBAT ?? 4));
// Shoot-down chance of one shot when attack equals defense. Tuned so two even
// fighter wings lose two or three percent of their planes per engagement.
const BASE_KILL = 0.025;

/** A wing from a plane design's stats: { name, count, stats, experience }. */
function makeWing(w, i, side) {
  const s = w.stats ?? {};
  return {
    key: `${side}${i}`, side, name: w.name, start: w.count, planes: w.count,
    attack: s.air_attack ?? 0, defense: Math.max(1, s.air_defence ?? 1), agility: Math.max(1, s.air_agility ?? 1),
    speed: Math.max(1, s.maximum_speed ?? 1), superiority: s.air_superiority ?? 0,
    fighter: (s.air_superiority ?? 0) >= 0.5 && (s.air_attack ?? 0) >= 10,
    bombing: s.air_bombing ?? 0, ic: s.build_cost_ic ?? 0,
    exp: experienceBonus(w.experience), kills: 0, withdrawn: 0,
  };
}

/** Chance that one shot from `a` downs a plane of `t`. */
export function killChance(a, t) {
  if (!(a.attack > 0)) return 0;
  const ratio = a.attack / (a.attack + t.defense);
  const speedEdge = Math.min(A.BIGGEST_SPEED_FACTOR_DIFF, a.speed / t.speed) - 1;
  const agilityEdge = Math.min(A.BIGGEST_AGILITY_FACTOR_DIFF, t.agility / a.agility) - 1;
  const speedMult = 1 + Math.max(0, speedEdge) * A.COMBAT_BETTER_SPEED_DAMAGE_INCREASE;
  const agilityMult = 1 - Math.min(0.9, Math.max(0, agilityEdge) * A.COMBAT_BETTER_AGILITY_DAMAGE_REDUCTION);
  return Math.min(0.95, BASE_KILL * 2 * ratio * speedMult * agilityMult * A.COMBAT_DAMAGE_SCALE * (1 + a.exp));
}

const alive = (wings) => wings.filter((w) => w.planes > 0);
const total = (wings, f = (w) => w.planes) => wings.reduce((s, w) => s + f(w), 0);
const fighterPower = (wings) => total(wings, (w) => w.planes * w.superiority * (w.attack + w.agility));

/**
 * Fight for `days`: `a`/`b` are { name, wings: [{ name, count, stats, experience }] }.
 * Returns { rounds, timeline: [{ round, a, b, sup }], log, a, b, superiority, outcome, headline, summary }.
 */
export function simulateAirBattle(a, b, { days = 3, seed = 1940, log: wantLog = true } = {}) {
  const rng = mulberry32(seed);
  const sides = {
    a: { name: a.name ?? 'Side A', wings: (a.wings ?? []).filter((w) => w.count > 0).map((w, i) => makeWing(w, i, 'a')) },
    b: { name: b.name ?? 'Side B', wings: (b.wings ?? []).filter((w) => w.count > 0).map((w, i) => makeWing(w, i, 'b')) },
  };
  const log = [];
  const note = (r, kind, text) => { if (wantLog) log.push({ h: r * A.HOURS_DELAY_AFTER_EACH_COMBAT, kind, text }); };
  const superiority = () => {
    const fa = fighterPower(alive(sides.a.wings));
    const fb = fighterPower(alive(sides.b.wings));
    return fa + fb > 0 ? fa / (fa + fb) : 0.5;
  };
  const timeline = [{ round: 0, a: total(sides.a.wings), b: total(sides.b.wings), sup: superiority() }];
  note(0, 'Opening', `${describe(sides.a)} meet ${describe(sides.b)}.`);

  const rounds = Math.max(1, Math.round(days * AIR_ROUNDS_PER_DAY));
  let r = 0;
  for (r = 1; r <= rounds; r++) {
    const losses = new Map();
    for (const [me, them] of [[sides.a, sides.b], [sides.b, sides.a]]) {
      const targets = alive(them.wings);
      if (!targets.length) continue;
      const enemyFighters = targets.filter((w) => w.fighter);
      const enemyPlanes = total(targets);
      // At most COMBAT_MULTIPLANE_CAP shooters per enemy plane take part.
      const cap = enemyPlanes * A.COMBAT_MULTIPLANE_CAP;
      let shootersLeft = cap;
      for (const w of alive(me.wings)) {
        const shooters = Math.min(w.planes, shootersLeft);
        shootersLeft -= shooters;
        if (shooters <= 0 || !(w.attack > 0)) continue;
        const pool = w.fighter && enemyFighters.length ? enemyFighters : targets;
        const poolPlanes = total(pool);
        for (let i = 0; i < shooters; i++) {
          let pick = rng() * poolPlanes;
          const t = pool.find((x) => (pick -= x.planes) < 0) ?? pool[pool.length - 1];
          if (rng() < killChance(w, t)) {
            losses.set(t, (losses.get(t) ?? 0) + 1);
            w.kills++;
          }
        }
      }
    }
    // Losses land after both sides have fired.
    for (const [t, n] of losses) t.planes = Math.max(0, t.planes - n);
    const lostA = total(sides.a.wings, (w) => (losses.get(w) ?? 0));
    const lostB = total(sides.b.wings, (w) => (losses.get(w) ?? 0));
    timeline.push({ round: r, a: total(sides.a.wings), b: total(sides.b.wings), sup: superiority() });
    if (lostA + lostB > 0 && (r <= 2 || (lostA + lostB) >= 0.05 * (timeline[0].a + timeline[0].b))) {
      note(r, 'Engagement', `${sides.a.name} lose ${lostA} plane${lostA === 1 ? '' : 's'}, ${sides.b.name} lose ${lostB}.`);
    }
    for (const s of [sides.a, sides.b]) {
      for (const w of s.wings) {
        if (w.planes > 0 && w.planes < w.start * 0.3 && !w.broken) {
          w.broken = true;
          note(r, 'Retreat', `${w.name} (${s.name}) is down to ${w.planes} planes and pulls back.`);
          w.withdrawn = w.planes;
          w.planes = 0;
        }
      }
    }
    if (!alive(sides.a.wings).length || !alive(sides.b.wings).length) break;
  }
  const done = Math.min(r, rounds);
  const report = (s) => ({
    name: s.name,
    wings: s.wings.map((w) => ({ name: w.name, start: w.start, planes: w.planes + w.withdrawn, lost: w.start - w.planes - w.withdrawn, kills: w.kills, broken: Boolean(w.broken) })),
    start: total(s.wings, (w) => w.start), planes: total(s.wings, (w) => w.planes + w.withdrawn),
    lost: total(s.wings, (w) => w.start - w.planes - w.withdrawn), kills: total(s.wings, (w) => w.kills),
    ic: Math.round(total(s.wings, (w) => (w.start - w.planes - w.withdrawn) * w.ic)),
  });
  const ra = report(sides.a);
  const rb = report(sides.b);
  const sup = superiority();
  let outcome = 'contested';
  if (sup >= 0.65) outcome = 'a';
  else if (sup <= 0.35) outcome = 'b';
  const headline = outcome === 'a' ? `${ra.name} win the skies` : outcome === 'b' ? `${rb.name} win the skies` : 'Contested skies';
  const summary = `After ${Math.round((done * A.HOURS_DELAY_AFTER_EACH_COMBAT) / 24 * 10) / 10} days ${ra.name} lost ${ra.lost} of ${ra.start} planes and ${rb.name} lost ${rb.lost} of ${rb.start}; ${ra.name} hold ${Math.round(sup * 100)}% air superiority.`;
  note(done, 'Result', summary);
  return { rounds: done, hours: done * A.HOURS_DELAY_AFTER_EACH_COMBAT, timeline, log, a: ra, b: rb, superiority: sup, outcome, headline, summary };
}

function describe(s) {
  return s.wings.map((w) => `${w.start}× ${w.name}`).join(' + ') || 'nothing';
}

/** Many runs: how often each side wins the skies and the typical losses. */
export function airOdds(a, b, opts = {}, runs = 100) {
  let wa = 0;
  let wb = 0;
  let la = 0;
  let lb = 0;
  let sup = 0;
  for (let i = 0; i < runs; i++) {
    const r = simulateAirBattle(a, b, { ...opts, seed: ((opts.seed ?? 1940) + i * 7919) >>> 0, log: false });
    if (r.outcome === 'a') wa++;
    if (r.outcome === 'b') wb++;
    la += r.a.lost;
    lb += r.b.lost;
    sup += r.superiority;
  }
  return { runs, aWin: wa / runs, bWin: wb / runs, contested: (runs - wa - wb) / runs, aLost: Math.round(la / runs), bLost: Math.round(lb / runs), superiority: sup / runs };
}
