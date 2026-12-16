import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeDivision, frontageFit, divisionTemplateCode } from '../public/js/calc/division.js';
import { DIVISION_TEMPLATES } from '../public/js/data/division.js';
import { doctrineTotals, defaultDoctrineState, normalizeDoctrine, setSub, setMastery, unitModifiers, activeEffects } from '../public/js/calc/doctrine.js';
import { SUB_UNITS, SUBDOCTRINES } from '../public/js/data/game.js';
import { TANK_PRESETS } from '../public/js/data/presets.js';
import { simulateBattle } from '../public/js/calc/battle.js';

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

test('frontage fit matches the original site for a 20-width division', () => {
  const fit = Object.fromEntries(frontageFit(20).map((f) => [f.terrain.id, `${f.count}x${Math.round(f.usage * 100)}`]));
  assert.deepEqual(fit, { plains: '3x86', desert: '4x90', forest: '3x100', hills: '3x100', jungle: '3x100', marsh: '2x80', mountain: '2x80', urban: '5x94' });
});

test('HOI4 template export lists every battalion', () => {
  const code = divisionTemplateCode(DIVISION_TEMPLATES[0]);
  assert.equal(code.match(/infantry = /g).length, 7);
  assert.equal(code.match(/artillery_brigade = /g).length, 2);
});

test('battle simulation is deterministic and plausible', () => {
  const mk = (t) => ({ ...computeDivision(t, doctrine), name: t.name });
  const field = { terrain: 'plains', entrenchment: 2, fort: 0, river: false };
  const a = simulateBattle(mk(DIVISION_TEMPLATES[2]), mk(DIVISION_TEMPLATES[1]), field, bonus, 1941);
  const b = simulateBattle(mk(DIVISION_TEMPLATES[2]), mk(DIVISION_TEMPLATES[1]), field, bonus, 1941);
  assert.deepEqual(a, b);
  assert.equal(a.outcome, 'attacker');
  assert.ok(a.hours > 3 && a.hours < 72);
  const weak = simulateBattle(mk(DIVISION_TEMPLATES[6]), mk(DIVISION_TEMPLATES[0]), field, bonus, 1941);
  assert.equal(weak.outcome, 'defender');
});
