import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeDivision, frontageFit, divisionTemplateCode } from '../public/js/calc/division.js';
import { DIVISION_TEMPLATES } from '../public/js/data/division.js';
import { doctrineTotals, setResearch } from '../public/js/calc/doctrine.js';
import { defaultDoctrineState } from '../public/js/data/doctrines.js';
import * as eq from '../public/js/calc/equipment.js';
import { TANK_PRESETS } from '../public/js/data/tanks.js';
import { PLANE_PRESETS } from '../public/js/data/planes.js';
import { SHIP_PRESETS } from '../public/js/data/ships.js';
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

test('7/2 infantry is close to the original numbers', () => {
  const s = computeDivision(DIVISION_TEMPLATES[0], bonus);
  assert.equal(s.width, 20);
  assert.equal(s.manpower, 8500);
  near(s.softAttack, 98.7, 8);
  near(s.defense, 188, 12);
  near(s.hp, 179.2, 8);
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

test('Panzer IV G matches the original stats', () => {
  const s = eq.computeTank(TANK_PRESETS[0], bonus);
  near(s.softAttack, 25.2, 0.05);
  assert.equal(s.hardAttack, 28);
  assert.equal(s.piercing, 88);
  near(s.speed, 8.3, 0.05);
  assert.equal(s.cost, 384);
  near(s.weight, 27.5, 0.001);
  assert.equal(s.budget, 34);
  near(s.reliability, 0.63, 0.005);
});

test('Bf 109E and Fletcher DD match the original stats', () => {
  const p = eq.computePlane(PLANE_PRESETS[0], bonus);
  near(p.speed, 541.2, 1);
  assert.equal(p.cost, 117);
  near(p.weight, 4.1, 0.001);
  const s = eq.computeShip(SHIP_PRESETS[0], bonus);
  assert.equal(s.displacement, 3380);
  assert.equal(s.cost, 685);
  near(s.speed, 35.2, 0.05);
  assert.equal(s.surface, 50);
  assert.equal(s.antiAir, 44);
});

test('every preset only uses modules it is allowed to fit', () => {
  for (const [kind, presets] of [['tank', TANK_PRESETS], ['plane', PLANE_PRESETS], ['ship', SHIP_PRESETS]]) {
    for (const p of presets) {
      for (const slot of eq.slotsFor(kind)) {
        const id = p.modules[slot.id];
        if (!id) continue;
        const opt = slot.options.find((o) => o.id === id);
        assert.ok(opt, `${p.name}: unknown ${slot.id} ${id}`);
        assert.equal(eq.optionBlocker(kind, slot, opt, p), null, `${p.name}: ${slot.id} ${id} blocked`);
      }
    }
  }
});

test('module availability messages', () => {
  const slots = eq.slotsFor('tank');
  const gun = slots.find((s) => s.id === 'gun');
  const design = TANK_PRESETS[0];
  assert.equal(eq.optionBlocker('tank', gun, gun.options.find((o) => o.id === '88'), design), 'Not available until 1941');
  assert.equal(eq.optionBlocker('tank', gun, gun.options.find((o) => o.id === '105'), design), 'The turret and chassis cannot carry a gun this large');
  const turret = slots.find((s) => s.id === 'turret');
  assert.equal(eq.optionBlocker('tank', turret, turret.options.find((o) => o.id === 'XL-TR'), design), 'This chassis cannot turn a turret this heavy');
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
