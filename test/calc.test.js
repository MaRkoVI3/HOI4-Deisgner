import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeDivision, frontageFit, divisionTemplateCode } from '../public/js/calc/division.js';
import { DIVISION_TEMPLATES } from '../public/js/data/division.js';
import { doctrineTotals, setResearch } from '../public/js/calc/doctrine.js';
import { defaultDoctrineState } from '../public/js/data/doctrines.js';
import { TANK_PRESETS } from '../public/js/data/presets.js';
import { simulateBattle } from '../public/js/calc/battle.js';

const { bonus } = doctrineTotals(defaultDoctrineState());
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);

test('default doctrine matches the original site totals', () => {
  assert.deepEqual(bonus, { org: 10, armorSpeed: 10, defense: 5, orgRecovery: 5, breakthrough: 35, softAttack: 5, supplyUse: -5 });
});

test('tiers after an unresearched tier do not count', () => {
  const s = setResearch(defaultDoctrineState(), 'mw', 1, 'mw2a'); // unresearch tier 2
  const t = doctrineTotals(s);
  assert.equal(t.researched, 1);
  assert.deepEqual(t.bonus, { org: 5, armorSpeed: 5 });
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
  const mk = (t) => ({ ...computeDivision(t, bonus), name: t.name });
  const field = { terrain: 'plains', entrenchment: 2, fort: 0, river: false };
  const a = simulateBattle(mk(DIVISION_TEMPLATES[2]), mk(DIVISION_TEMPLATES[1]), field, bonus, 1941);
  const b = simulateBattle(mk(DIVISION_TEMPLATES[2]), mk(DIVISION_TEMPLATES[1]), field, bonus, 1941);
  assert.deepEqual(a, b);
  assert.equal(a.outcome, 'attacker');
  assert.ok(a.hours > 3 && a.hours < 72);
  const weak = simulateBattle(mk(DIVISION_TEMPLATES[6]), mk(DIVISION_TEMPLATES[0]), field, bonus, 1941);
  assert.equal(weak.outcome, 'defender');
});
