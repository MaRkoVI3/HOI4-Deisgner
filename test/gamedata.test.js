// Sanity checks on the data generated from the game by scripts/import-hoi4.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SUB_UNITS, EQUIPMENT, MODULES, MODULE_CATEGORIES, UPGRADES, GRAND_DOCTRINES, SUBDOCTRINES, DOCTRINE_TRACKS,
  GAME_VERSION, equipmentStats, variantForYear, modulesForSlot,
} from '../public/js/data/game.js';

test('data was generated from a real game install', () => {
  assert.match(GAME_VERSION, /^1\.\d+/);
  assert.ok(Object.keys(SUB_UNITS).length > 100);
  assert.ok(Object.keys(EQUIPMENT).length > 300);
  assert.ok(Object.keys(MODULES).length > 250);
});

test('infantry battalion and its equipment match the game files', () => {
  const inf = SUB_UNITS.infantry;
  assert.equal(inf.name, 'Infantry');
  assert.equal(inf.combat_width, 2);
  assert.equal(inf.max_strength, 25);
  assert.equal(inf.max_organisation, 60);
  assert.equal(inf.manpower, 1000);
  assert.deepEqual(inf.need, { infantry_equipment: 100 });
  const eq = variantForYear('infantry_equipment', 1936);
  assert.equal(eq.id, 'infantry_equipment_1');
  assert.equal(eq.soft_attack, 6);
  assert.equal(eq.defense, 22);
  assert.equal(eq.ap_attack, 4);
  assert.equal(eq.reliability, 0.9, 'inherited from the archetype');
});

test('every unit need points at known equipment', () => {
  for (const u of Object.values(SUB_UNITS)) {
    for (const id of Object.keys(u.need ?? {})) assert.ok(EQUIPMENT[id], `${u.id} needs unknown ${id}`);
  }
});

test('variants inherit module slots; duplicated archetypes exist', () => {
  const mt = equipmentStats('medium_tank_chassis_2');
  assert.ok(mt.module_slots.main_armament_slot.required);
  const aa = equipmentStats('light_tank_aa_chassis_1');
  assert.deepEqual(aa.type, ['armor', 'anti_air']);
  assert.equal(aa.hardness, 0.5);
});

test('modules have categories and unlock years', () => {
  for (const m of Object.values(MODULES)) assert.ok(MODULE_CATEGORIES[m.category], `${m.id}: ${m.category}`);
  const gun = MODULES.tank_medium_cannon_2;
  assert.equal(gun.add_stats.ap_attack, 90);
  assert.equal(gun.year, 1941);
  const slot = equipmentStats('medium_tank_chassis_1').module_slots.engine_type_slot;
  assert.ok(modulesForSlot(slot, 1936).some((m) => m.id === 'tank_gasoline_engine'));
});

test('tank upgrades and new doctrines are present', () => {
  assert.equal(UPGRADES.tank_nsb_engine_upgrade.max_level, 20);
  const mw = GRAND_DOCTRINES.new_mobile_warfare;
  assert.equal(mw.name, 'Mobile Warfare');
  assert.deepEqual(mw.tracks, ['infantry', 'combat_support', 'armor', 'operations']);
  assert.equal(mw.milestones.length, 4);
  for (const s of Object.values(SUBDOCTRINES)) for (const t of s.tracks) assert.ok(DOCTRINE_TRACKS[t], `${s.id}: track ${t}`);
  assert.ok(SUBDOCTRINES.armored_spearhead.rewards.length >= 5);
});
