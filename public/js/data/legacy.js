// Ids used by General Staff before it read the game files, mapped to game ids,
// so designs saved or shared with the old designers keep loading.

import { MODULES } from './game.js';
import { frameForYear, defaultDesign, sanitize } from '../calc/designer.js';

// Division designer battalion codes → sub-unit ids.
export const LEGACY_BATTALIONS = {
  INF: 'infantry', MTN: 'mountaineers', MAR: 'marine', PAR: 'paratrooper', CAV: 'cavalry',
  MOT: 'motorized', MEC: 'mechanized', LT: 'light_armor', MT: 'medium_armor', HT: 'heavy_armor',
  SPG: 'medium_sp_artillery_brigade', TD: 'medium_tank_destroyer_brigade', ART: 'artillery_brigade',
  RKT: 'rocket_artillery_brigade', AT: 'anti_tank_brigade', AA: 'anti_air_brigade',
};
export const LEGACY_SUPPORT = {
  ENG: 'engineer', REC: 'recon', ART: 'artillery', RKT: 'rocket_artillery', AA: 'anti_air', AT: 'anti_tank',
  LOG: 'logistics_company', MNT: 'maintenance_company', SIG: 'signal_company', HOS: 'field_hospital', MP: 'military_police',
};

// Old frame ids → archetypes.
export const LEGACY_FRAMES = {
  tank: {
    light: 'light_tank_chassis', medium: 'medium_tank_chassis', heavy: 'heavy_tank_chassis', superheavy: 'super_heavy_tank_chassis',
    td: 'medium_tank_destroyer_chassis', spg: 'medium_tank_artillery_chassis', aa: 'medium_tank_aa_chassis',
    amphibious: 'amphibious_tank_chassis', flame: 'medium_tank_flame_chassis',
  },
  plane: {
    fighter: 'small_plane_airframe', heavyfighter: 'medium_plane_fighter_airframe', cas: 'small_plane_cas_airframe',
    tac: 'medium_plane_airframe', strat: 'large_plane_airframe', naval: 'small_plane_naval_bomber_airframe',
  },
  ship: { ss: 'ship_hull_submarine', dd: 'ship_hull_light', cl: 'ship_hull_cruiser', ca: 'ship_hull_cruiser', bc: 'ship_hull_heavy', bb: 'ship_hull_heavy', cv: 'ship_hull_carrier' },
};

// Old slot → [game slot, { old module id → game module id }].
export const LEGACY_MODULES = {
  tank: {
    turret: ['turret_type_slot', { FIX: 'tank_medium_fixed_superstructure_turret', 'S-TR': 'tank_light_one_man_tank_turret', 'O-TR': 'tank_light_two_man_tank_turret', 'M-TR': 'tank_medium_three_man_tank_turret', 'L-TR': 'tank_heavy_three_man_tank_turret', 'XL-TR': 'tank_super_heavy_four_man_tank_turret' }],
    gun: ['main_armament_slot', {
      20: 'tank_auto_cannon', 37: 'tank_small_cannon', 47: 'tank_small_cannon_2', 50: 'tank_high_velocity_cannon', 75: 'tank_medium_cannon',
      '75L': 'tank_medium_cannon_2', 88: 'tank_heavy_cannon_2', 105: 'tank_medium_howitzer', 120: 'tank_heavy_cannon_3', 150: 'tank_medium_howitzer_2',
      210: 'tank_heavy_howitzer', '40AA': 'tank_anti_air_cannon_2', FLM: 'flamethrower',
    }],
    engine: ['engine_type_slot', { 100: 'tank_gasoline_engine', 200: 'tank_gasoline_engine', 300: 'tank_gasoline_engine', 400: 'tank_gasoline_engine', 600: 'tank_gasoline_engine', 800: 'tank_petrol_electric_engine', '400D': 'tank_diesel_engine', ELE: 'tank_petrol_electric_engine' }],
    suspension: ['suspension_type_slot', { BOG: 'tank_bogie_suspension', LEAF: 'tank_bogie_suspension', CHR: 'tank_christie_suspension', TOR: 'tank_torsion_bar_suspension', IND: 'tank_interleaved_suspension' }],
    armor: ['armor_type_slot', { RIV: 'tank_riveted_armor', CST: 'tank_cast_armor', WLD: 'tank_welded_armor', SLP: 'tank_welded_armor', LAY: 'tank_welded_armor' }],
    radio: ['special_type_slot_1', { RAD: 'tank_radio_1', ARAD: 'tank_radio_2' }],
    addon: ['special_type_slot_2', { SMK: 'smoke_launchers', FOG: 'stabilizer', CMP: 'easy_maintenance', SKT: 'armor_skirts', AAMG: 'additional_machine_guns', TRK: 'expanded_fuel_tank' }],
  },
  plane: {
    engine: ['engine_type_slot', { '800I': 'engine_1_1x', '1100I': 'engine_2_1x', '1500I': 'engine_3_1x', '2000I': 'engine_4_1x', '900R': 'engine_1_1x', '1400R': 'engine_2_1x', '2000R': 'engine_3_1x', JET: 'jet_engine_1x', RKT: 'rocket_engine_1' }],
    armament: ['fixed_main_weapon_slot', { '4MG': 'light_mg_4x', '8MG': 'heavy_mg_4x', '2C20': 'aircraft_cannon_1_2x', '4C20': 'aircraft_cannon_2_2x', '37C': 'tank_buster_1' }],
    bombs: ['fixed_auxiliary_weapon_slot_1', { 100: 'bomb_locks', 500: 'small_bomb_bay', '1T': 'medium_bomb_bay', '2T': 'medium_bomb_bay', '4T': 'large_bomb_bay', TRP: 'torpedo_mounting' }],
    fuel: ['special_type_slot_1', { DTK: 'drop_tanks', IFU: 'fuel_tanks_small' }],
    protection: ['special_type_slot_2', { PRT: 'armor_plate_small', SLF: 'self_sealing_fuel_tanks_small', FUL: 'armor_plate_medium' }],
    radio: ['special_type_slot_3', { RAD: 'radio_navigation_1', ARAD: 'radio_navigation_2' }],
  },
  ship: {
    battery: ['fixed_ship_battery_slot', { 100: 'ship_light_battery_1', 120: 'ship_light_battery_2', 150: 'ship_light_medium_battery_1', 190: 'ship_medium_battery_2', 203: 'ship_medium_battery_2', 280: 'ship_heavy_battery_1', 330: 'ship_heavy_battery_2', 380: 'ship_heavy_battery_3' }],
    secondary: ['fixed_ship_secondaries_slot', { DP: 'dp_ship_secondaries_1', '150S': 'ship_secondaries_2' }],
    torpedo: ['fixed_ship_torpedo_slot', { '2T': 'ship_torpedo_1', '4T': 'ship_torpedo_2', '6T': 'ship_torpedo_3' }],
    aa: ['fixed_ship_anti_air_slot', { '20A': 'ship_anti_air_1', '40A': 'ship_anti_air_2', '90A': 'ship_anti_air_3' }],
    fireControl: ['fixed_ship_fire_control_system_slot', { FC1: 'ship_fire_control_system_1', FC2: 'ship_fire_control_system_2' }],
    armor: ['fixed_ship_armor_slot', { A1: 'ship_armor_cruiser_1', A2: 'ship_armor_cruiser_2', A3: 'ship_armor_cruiser_3', A4: 'ship_armor_bb_1', A5: 'ship_armor_bb_2', A6: 'ship_armor_bb_3' }],
    machinery: ['fixed_ship_engine_slot', {}],
    asw: ['front_1_custom_slot', { DC: 'ship_depth_charge_1', HH: 'ship_sonar_2' }],
  },
};

// Old land doctrines and their tier options → grand doctrine / subdoctrine ids.
export const LEGACY_DOCTRINES = {
  mw: 'new_mobile_warfare', sf: 'superior_firepower', gbp: 'grand_battleplan', ma: 'mass_assault',
  mw1: 'new_mobile_warfare', mw2a: 'mobile_defense', mw2b: 'dispersed_operations', mw3: 'armored_spearhead', mw4a: 'mobile_infantry', mw4b: 'mission_type_tactics', mw5: 'rapid_domination',
  sf1: 'superior_firepower', sf2a: 'large_unit_tactics', sf2b: 'fire_concentration', sf3: 'siege_artillery', sf4a: 'self_propelled_support', sf4b: 'flying_batteries', sf5: 'grand_assault',
  gbp1: 'grand_battleplan', gbp2a: 'defensive_postures', gbp2b: 'assault_infantry', gbp3: 'infiltration_tactics', gbp4a: 'last_stand', gbp4b: 'field_engineering', gbp5: 'expeditionary_warfare',
  ma1: 'mass_assault', ma2a: 'mobile_defense', ma2b: 'deep_battle', ma3: 'peoples_war', ma4a: 'guerilla_war', ma4b: 'irregulars', ma5: 'peoples_war',
};

/** Old tank/plane/ship design → game design (or null if it is not an old one). */
export function upgradeLegacyDesign(kind, d) {
  const arch = LEGACY_FRAMES[kind]?.[d?.frame];
  if (!arch) return null;
  const year = Number(d.year) || 1940;
  const frame = frameForYear(arch, year);
  if (!frame) return null;
  const base = defaultDesign(frame.id, year, d.name);
  const modules = { ...base.modules };
  for (const [oldSlot, [slot, map]] of Object.entries(LEGACY_MODULES[kind] ?? {})) {
    const id = map[d.modules?.[oldSlot]];
    if (id && MODULES[id] && slot in modules) modules[slot] = id;
  }
  return sanitize({ ...base, modules });
}
