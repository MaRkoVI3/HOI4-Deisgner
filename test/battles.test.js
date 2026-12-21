import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeDivision } from '../public/js/calc/division.js';
import { computeDesign } from '../public/js/calc/designer.js';
import { DIVISION_TEMPLATES as T } from '../public/js/data/division.js';
import { PRESETS } from '../public/js/data/presets.js';
import { LEADER_TRAITS } from '../public/js/data/game.js';
import { battleOdds, simulateBattle } from '../public/js/calc/battle.js';
import { leaderModifiers, leaderBonusFor, experienceBonus, combatTraits, categoryShares } from '../public/js/calc/leader.js';
import { simulateAirBattle, airOdds, killChance } from '../public/js/calc/airbattle.js';
import { simulateNavalBattle, navalOdds, shipRole } from '../public/js/calc/navalbattle.js';

const div = (i) => ({ ...computeDivision(T[i]), name: T[i].name });
const side = (i, n, extra = {}) => ({ divisions: Array.from({ length: n }, () => div(i)), skill: 3, ...extra });
const field = { terrain: 'plains', entrenchment: 2, directions: 1 };

test('general skills follow the game: +2.5% per attack or defense level', () => {
  const m = leaderModifiers({ attack: 3, defense: 4 });
  assert.equal(m.attack, 0.075);
  assert.equal(m.defense, 0.1);
  assert.equal(leaderModifiers({}).attack, 0);
  // Traits that raise a skill count towards the level.
  assert.equal(leaderModifiers({ attack: 2, traits: ['brilliant_strategist'] }).attackLevel, 3);
});

test('traits apply by terrain and by unit type', () => {
  assert.ok(combatTraits().length >= 20);
  assert.ok(LEADER_TRAITS.panzer_leader && LEADER_TRAITS.desert_fox);
  const m = leaderModifiers({ traits: ['panzer_leader', 'desert_fox'] });
  const panzer = div(3);
  const infantry = div(0);
  assert.ok(categoryShares(panzer).armor > 0);
  assert.equal(categoryShares(infantry).armor, undefined);
  const inDesert = leaderBonusFor(m, panzer, { terrain: 'desert', attacking: true });
  const onPlains = leaderBonusFor(m, panzer, { terrain: 'plains', attacking: true });
  assert.ok(inDesert.attack > onPlains.attack);
  assert.ok(onPlains.attack > leaderBonusFor(m, infantry, { terrain: 'plains', attacking: true }).attack);
});

test('experience, generals and supply move a close battle the right way', () => {
  assert.ok(experienceBonus('elite') > experienceBonus('regular') && experienceBonus('regular') > experienceBonus('green'));
  const base = battleOdds(side(2, 2), side(1, 3), field, 40).attackerWin;
  assert.ok(battleOdds(side(2, 2, { experience: 'elite', leader: { attack: 5 } }), side(1, 3), field, 40).attackerWin > base);
  assert.ok(battleOdds(side(2, 2), side(1, 3, { experience: 'elite', leader: { defense: 5 } }), field, 40).attackerWin < base);
  assert.ok(battleOdds(side(2, 2), side(1, 3, { supply: 0.3 }), field, 40).attackerWin > base);
  const r = simulateBattle(side(2, 1, { leader: { attack: 3, traits: ['panzer_leader'] }, experience: 'elite' }), side(0, 1), field, 5);
  assert.ok(r.log.some((l) => /general with attack 3/.test(l.text)));
});

const planes = Object.fromEntries(PRESETS.plane.map((p) => [p.name.split(' ')[0], { name: p.name, stats: computeDesign(p).stats }]));
const wing = (k, n, extra = {}) => ({ ...planes[k], count: n, ...extra });

test('air battles are deterministic and favour better and more planes', () => {
  const a = { name: 'A', wings: [wing('Fw', 100)] };
  const b = { name: 'B', wings: [wing('Spitfire', 100)] };
  assert.deepEqual(simulateAirBattle(a, b, { seed: 3 }), simulateAirBattle(a, b, { seed: 3 }));
  const better = airOdds(a, b, {}, 40);
  assert.ok(better.superiority > 0.55 && better.bLost > better.aLost);
  const outnumbered = airOdds({ name: 'A', wings: [wing('Bf', 100)] }, { name: 'B', wings: [wing('Spitfire', 200)] }, {}, 40);
  assert.ok(outnumbered.bWin > 0.8);
  // Speed helps the shooter, agility protects the target.
  const base = { attack: 20, defense: 10, agility: 40, speed: 500, exp: 0 };
  assert.ok(killChance({ ...base, speed: 700 }, base) > killChance(base, base));
  assert.ok(killChance(base, { ...base, agility: 60 }) < killChance(base, base));
});

test('air report counts planes that pull back as survivors, not losses', () => {
  const r = simulateAirBattle({ name: 'A', wings: [wing('Bf', 30)] }, { name: 'B', wings: [wing('Fw', 200)] }, { seed: 9, days: 5 });
  for (const s of [r.a, r.b]) assert.equal(s.start, s.planes + s.lost);
});

const ships = Object.fromEntries(PRESETS.ship.map((p) => [p.name.split(' ')[0], { name: p.name, frame: p.frame, stats: computeDesign(p).stats }]));
const group = (k, n) => ({ ...ships[k], count: n });

test('naval battles: roles, determinism and sensible winners', () => {
  assert.equal(shipRole('ship_hull_light_3'), 'screen');
  assert.equal(shipRole('ship_hull_heavy_4'), 'capital');
  assert.equal(shipRole('ship_hull_carrier_2'), 'carrier');
  assert.equal(shipRole('ship_hull_submarine_3'), 'submarine');
  const a = { name: 'A', ships: [group('Iowa', 1), group('Fletcher', 4)] };
  const b = { name: 'B', ships: [group('Admiral', 2), group('Fletcher', 4)] };
  assert.deepEqual(simulateNavalBattle(a, b, { seed: 2 }), simulateNavalBattle(a, b, { seed: 2 }));
  assert.ok(navalOdds({ name: 'A', ships: [group('Iowa', 1), group('Fletcher', 8)] }, b, {}, 30).aWin > 0.8);
  assert.ok(navalOdds({ name: 'A', ships: [group('Essex', 2), group('Fletcher', 8)] }, a, {}, 30).aWin > 0.8);
  // Escorts with depth charges beat a wolfpack.
  assert.ok(navalOdds({ name: 'A', ships: [group('Type', 6)] }, { name: 'B', ships: [group('Convoy', 4)] }, {}, 30).bWin > 0.8);
});
