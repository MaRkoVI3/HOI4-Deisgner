import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeDivision, frontageFit, divisionTemplateCode } from '../public/js/calc/division.js';
import { DIVISION_TEMPLATES } from '../public/js/data/division.js';
import { doctrineTotals, defaultDoctrineState, normalizeDoctrine, setSub, setMastery, unitModifiers, activeEffects } from '../public/js/calc/doctrine.js';
import { SUB_UNITS, SUBDOCTRINES } from '../public/js/data/game.js';
import { TANK_PRESETS } from '../public/js/data/presets.js';
import { simulateBattle, battleOdds, attackModifier, piercingFactor, antiAirShield, availableTactics, MAX_HOURS } from '../public/js/calc/battle.js';

const doctrine = doctrineTotals(defaultDoctrineState());
const { bonus } = doctrine;
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);

test('Mobile Warfare grand doctrine gives planning speed and speed', () => {
  assert.equal(doctrine.grand.id, 'new_mobile_warfare');
  assert.equal(bonus.planningSpeed, 20);
  near(doctrine.modifiers.army_speed_factor, 0.1, 1e-9);
  const s = computeDivision(DIVISION_TEMPLATES[0], doctrine);
  near(s.speed, 4.4, 1e-9);
});

test('subdoctrine rewards unlock in order and milestones need full mastery', () => {
  let st = setSub(defaultDoctrineState(), 'infantry', 'mobile_infantry');
  const inf = SUB_UNITS.infantry;
  assert.deepEqual(unitModifiers(activeEffects(st, ['land']), inf), { breakthrough: 0.1 });
  st = setMastery(st, 'mobile_infantry', 2); // Modernized Cavalry, Infiltration (+10 org for all infantry)
  assert.equal(unitModifiers(activeEffects(st, ['land']), inf).max_organisation, 10);
  assert.ok(!activeEffects(st, ['land']).some((e) => e.kind === 'milestone'));
  st = setMastery(st, 'mobile_infantry', 99);
  assert.equal(st.mastery.mobile_infantry, SUBDOCTRINES.mobile_infantry.rewards.length);
  assert.ok(activeEffects(st, ['land']).some((e) => e.kind === 'milestone'));
  const with7 = computeDivision(DIVISION_TEMPLATES[0], doctrineTotals(st));
  const without = computeDivision(DIVISION_TEMPLATES[0], doctrine);
  assert.ok(with7.org > without.org && with7.breakthrough > without.breakthrough);
});

test('old doctrine state (site tiers) maps onto the new system', () => {
  const old = { active: 'sf', research: { sf: ['sf1', 'sf2a', 'sf2b', null, null] } };
  const st = normalizeDoctrine(old);
  assert.equal(st.grand.land, 'superior_firepower');
  assert.equal(st.sub.infantry, 'large_unit_tactics');
  assert.equal(st.sub.combat_support, 'fire_concentration');
  assert.deepEqual(normalizeDoctrine(st), st);
  assert.deepEqual(normalizeDoctrine(null), defaultDoctrineState());
});

test('7/2 infantry adds up its game equipment', () => {
  const s = computeDivision(DIVISION_TEMPLATES[0], {});
  assert.equal(s.width, 20);
  assert.equal(s.manpower, 8800); // 7×1000 + 2×500 + engineers 300 + recon 500
  // 7 × Infantry Equipment I (SA 6) + 2 × towed artillery (SA 26, +10% from recon) + engineers + recon
  near(s.softAttack, 7 * 6 + 2 * 26 * 1.1 + 3 + 0.6, 0.5);
  near(s.defense, 211.2, 0.5);
  near(s.hp, 7 * 25 + 2 * 1.6 + 2 + 2, 0.01);
  near(s.org, (7 * 60 + 20 + 20) / 11, 0.01);
  assert.equal(s.speed, 4);
  assert.equal(s.ic, 703);
});

test('a linked tank design changes the tank battalions', () => {
  const panzer = DIVISION_TEMPLATES[3];
  const plain = computeDivision(panzer, {});
  const linked = computeDivision({ ...panzer, equipment: { medium_tank_chassis: TANK_PRESETS[0] } }, {});
  assert.ok(linked.armor > plain.armor && linked.softAttack > plain.softAttack);
  assert.ok(linked.battalions.some((b) => b.equipment.some((e) => e.linked && e.name === 'Panzer IV G')));
});

test('old division saves (site codes) still compute', () => {
  const old = { name: 'Old', year: 1936, support: ['ENG', 'REC'], grid: [['INF', 'INF', 'INF', 'INF', 'INF'], ['INF', 'INF'], ['ART', 'ART']] };
  const a = computeDivision(old, {});
  const b = computeDivision(DIVISION_TEMPLATES[0], {});
  assert.equal(a.softAttack, b.softAttack);
  assert.equal(divisionTemplateCode(old), divisionTemplateCode({ ...DIVISION_TEMPLATES[0], name: 'Old' }));
});

test('frontage fit uses the game terrain widths', () => {
  const fit = Object.fromEntries(frontageFit(20).map((f) => [f.terrain.id, `${f.count}x${Math.round(f.usage * 100)}`]));
  // plains/desert/hills 70, forest/jungle 60, marsh/mountain 50, urban 80
  assert.deepEqual(fit, { plains: '3x86', desert: '3x86', forest: '3x100', hills: '3x86', jungle: '3x100', marsh: '2x80', mountain: '2x80', urban: '4x100' });
});

test('HOI4 template export lists every battalion', () => {
  const code = divisionTemplateCode(DIVISION_TEMPLATES[0]);
  assert.equal(code.match(/infantry = /g).length, 7);
  assert.equal(code.match(/artillery_brigade = /g).length, 2);
});

const side = (ids, extra = {}) => ({ divisions: ids.map((i) => ({ ...computeDivision(DIVISION_TEMPLATES[i], doctrine), name: DIVISION_TEMPLATES[i].name })), skill: 3, tactics: doctrine.tactics, ...extra });
const field = { terrain: 'plains', entrenchment: 2, fort: 0, river: false, directions: 1 };

test('battle simulation is deterministic and plausible', () => {
  const a = simulateBattle(side([2, 2]), side([1, 1, 1]), field, 1941);
  const b = simulateBattle(side([2, 2]), side([1, 1, 1]), field, 1941);
  assert.deepEqual(a, b);
  assert.ok(a.hours >= 4 && a.hours < MAX_HOURS);
  assert.ok(a.log.some((l) => l.kind === 'Tactic'));
  // Equal infantry attacking dug-in infantry fails; a panzer division breaks a 7/2.
  assert.ok(battleOdds(side([0]), side([0]), field, 40).attackerWin < 0.1);
  assert.ok(battleOdds(side([3]), side([0]), field, 40).attackerWin > 0.9);
  assert.ok(battleOdds(side([6]), side([0]), field, 40).attackerWin < 0.1);
});

test('terrain, rivers and forts slow the attacker down', () => {
  const open = battleOdds(side([3]), side([0]), field, 40);
  const hard = battleOdds(side([3]), side([0]), { ...field, terrain: 'forest', river: true, fort: 2, entrenchment: 5 }, 40);
  assert.ok(hard.medianHours > open.medianHours);
  assert.ok(attackModifier({}, {}, { ...field, terrain: 'mountain' }).total < attackModifier({}, {}, field).total);
});

test('overstacked divisions wait in reserve and reinforce later', () => {
  const r = simulateBattle(side([2, 2, 2, 2]), side([0]), { ...field, terrain: 'marsh' }, 7);
  assert.equal(r.frontage, 50);
  assert.ok(r.attacker.divisions.some((d) => d.joinedAt === null || d.joinedAt > 0) || r.log.some((l) => l.kind === 'Reinforce'));
});

test('piercing and air superiority follow the game defines', () => {
  assert.equal(piercingFactor(100, 50), 1);
  assert.equal(piercingFactor(40, 50), 0.8);
  assert.equal(piercingFactor(10, 50), 0.5);
  assert.equal(piercingFactor(10, 0), 1);
  assert.ok(antiAirShield(0) === 0 && antiAirShield(30) > 0.15 && antiAirShield(1e6) <= 0.75);
  const contested = battleOdds(side([2]), side([0]), field, 40);
  const skies = battleOdds(side([2]), side([0]), { ...field, air: 'attacker' }, 40);
  assert.ok(skies.attackerWin >= contested.attackerWin);
});

test('every tactic trigger only uses conditions the simulator understands or treats as false', () => {
  const ctx = { isAttacker: true, phase: null, skill: 3, skillAdvantage: 0, hardness: 0, artilleryRatio: 0.2, unitTypes: new Set(), terrain: 'plains', river: false, frontageFull: true, hasReserves: true, currentTactic: null };
  const opts = availableTactics(ctx);
  assert.ok(opts.some((o) => o.tactic.id === 'tactic_basic_attack'));
  assert.ok(opts.some((o) => o.tactic.id === 'tactic_assault'));
  assert.ok(!opts.some((o) => o.tactic.id === 'tactic_unexpected_thrust'));
  assert.ok(availableTactics(ctx, ['tactic_unexpected_thrust']).some((o) => o.tactic.id === 'tactic_unexpected_thrust'));
  assert.ok(!availableTactics({ ...ctx, isAttacker: false }).some((o) => o.tactic.isAttacker));
});
