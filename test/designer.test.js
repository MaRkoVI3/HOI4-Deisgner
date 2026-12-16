import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as ds from '../public/js/calc/designer.js';
import { PRESETS } from '../public/js/data/presets.js';
import { upgradeLegacyDesign } from '../public/js/data/legacy.js';

const r1 = (n) => Math.round(n * 100) / 100;

test('every preset fits its frame and year, with nothing missing', () => {
  for (const [kind, list] of Object.entries(PRESETS)) {
    for (const p of list) {
      assert.equal(ds.kindOfFrame(p.frame), kind, `${p.name} frame kind`);
      for (const [slot, id] of Object.entries(p.modules)) {
        if (id) assert.equal(ds.moduleBlocker(p, slot, id), null, `${p.name}: ${slot} ${id}`);
      }
      const r = ds.computeDesign(ds.sanitize(p));
      assert.ok(r.valid, `${p.name}: ${r.missing.join(', ')} ${r.problems.join(', ')}`);
    }
  }
});

test('Panzer IV G follows the game formula', () => {
  const s = ds.computeDesign(ds.sanitize(PRESETS.tank[0])).stats;
  // medium_tank_chassis_2 + three-man turret + 75 mm L/43 + upgrades (engine 5, armor 6)
  assert.equal(r1(s.ap_attack), 90);
  assert.ok(s.soft_attack > 30 && s.soft_attack < 40, `soft ${s.soft_attack}`);
  assert.ok(s.armor_value > 60 && s.armor_value < 80, `armor ${s.armor_value}`);
  assert.ok(s.maximum_speed > 6 && s.maximum_speed < 9, `speed ${s.maximum_speed}`);
  assert.ok(s.reliability < 1 && s.reliability > 0.5);
});

test('role rules: an AA gun needs an AA chassis, a fighter needs thrust', () => {
  const td = ds.defaultDesign('medium_tank_chassis_2', 1941);
  assert.match(ds.moduleBlocker(td, 'main_armament_slot', 'tank_anti_air_cannon_2'), /anti-air/);
  const aa = ds.defaultDesign('light_tank_aa_chassis_2', 1941);
  assert.equal(ds.moduleBlocker(aa, 'main_armament_slot', 'tank_anti_air_cannon_2'), null);
  const heavy = ds.sanitize({ ...PRESETS.plane[0], modules: { ...PRESETS.plane[0].modules, engine_type_slot: 'engine_1_1x', fixed_auxiliary_weapon_slot_2: 'aircraft_cannon_1_2x', special_type_slot_1: 'armor_plate_small' } });
  const r = ds.computeDesign(heavy);
  if (r.stats.weight > r.stats.thrust) assert.ok(r.problems.some((p) => /thrust/i.test(p)));
});

test('upgrade levels are capped by the design year', () => {
  const early = ds.sanitize({ ...PRESETS.tank[0], year: 1936, frame: 'medium_tank_chassis_1', upgrades: { tank_nsb_engine_upgrade: 20 } });
  const late = ds.sanitize({ ...PRESETS.tank[0], year: 1945, upgrades: { tank_nsb_engine_upgrade: 20 } });
  assert.ok((early.upgrades.tank_nsb_engine_upgrade ?? 0) < (late.upgrades.tank_nsb_engine_upgrade ?? 0));
});

test('auto-fill completes a bare frame for each kind', () => {
  for (const frame of ['light_tank_destroyer_chassis_2', 'small_plane_airframe_2', 'ship_hull_light_2']) {
    const r = ds.computeDesign(ds.autoFill(ds.defaultDesign(frame, 1940)));
    assert.deepEqual(r.missing, [], frame);
  }
  const fighter = ds.autoFill(ds.defaultDesign('small_plane_airframe_2', 1940));
  assert.match(fighter.modules.fixed_main_weapon_slot, /mg|cannon/);
});

test('designs saved by the old designers still load', () => {
  const tank = upgradeLegacyDesign('tank', { name: 'Old', year: 1941, frame: 'medium', modules: { turret: 'M-TR', gun: '75L', engine: '300', suspension: 'BOG', armor: 'WLD', radio: 'RAD' } });
  assert.equal(tank.frame, 'medium_tank_chassis_2');
  assert.equal(tank.modules.main_armament_slot, 'tank_medium_cannon_2');
  assert.equal(tank.modules.special_type_slot_1, 'tank_radio_1');
  const ship = upgradeLegacyDesign('ship', { name: 'Old DD', year: 1940, frame: 'dd', modules: {} });
  assert.ok(ship.frame.startsWith('ship_hull_light'));
  assert.equal(upgradeLegacyDesign('tank', { frame: 'nope' }), null);
});
