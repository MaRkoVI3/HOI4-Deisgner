// Example designs for the tank, plane and ship designers, built from the game's
// own modules (ids from public/js/data/hoi4/modules.js). test/designer.test.js
// checks that every module here is allowed on its frame in its year.

export const DESIGN_YEARS = [1936, 1937, 1938, 1939, 1940, 1941, 1942, 1943, 1944, 1945, 1946, 1947, 1948, 1950];

const tank = (name, blurb, year, frame, m, upgrades = {}) => ({
  name, blurb, year, frame, upgrades,
  modules: {
    turret_type_slot: m[0], main_armament_slot: m[1], suspension_type_slot: m[2], armor_type_slot: m[3], engine_type_slot: m[4],
    special_type_slot_1: m[5] ?? null, special_type_slot_2: m[6] ?? null, special_type_slot_3: m[7] ?? null, special_type_slot_4: m[8] ?? null,
  },
});

export const TANK_PRESETS = [
  tank('Panzer IV G', '1941 medium with a long 75', 1941, 'medium_tank_chassis_2',
    ['tank_medium_three_man_tank_turret', 'tank_medium_cannon_2', 'tank_bogie_suspension', 'tank_welded_armor', 'tank_gasoline_engine', 'tank_radio_1', 'armor_skirts'],
    { tank_nsb_engine_upgrade: 5, tank_nsb_armor_upgrade: 6 }),
  tank('Panzer II', 'Light scout with a 20 mm autocannon', 1936, 'light_tank_chassis_2',
    ['tank_light_two_man_tank_turret', 'tank_auto_cannon', 'tank_bogie_suspension', 'tank_riveted_armor', 'tank_gasoline_engine', 'tank_radio_1']),
  tank('T-34/76', 'Sloped armor, diesel and Christie suspension', 1940, 'medium_tank_chassis_2',
    ['tank_medium_two_man_tank_turret', 'tank_medium_cannon', 'tank_christie_suspension', 'tank_welded_armor', 'tank_diesel_engine', 'sloped_armor'],
    { tank_nsb_engine_upgrade: 8, tank_nsb_armor_upgrade: 8 }),
  tank('M4 Sherman', 'Reliable all-rounder', 1942, 'medium_tank_chassis_2',
    ['tank_medium_three_man_tank_turret', 'tank_medium_cannon', 'tank_bogie_suspension', 'tank_cast_armor', 'tank_gasoline_engine', 'tank_radio_2', 'easy_maintenance', 'wet_ammo_storage'],
    { tank_nsb_engine_upgrade: 8, tank_nsb_armor_upgrade: 6 }),
  tank('Panther', 'Fast medium with a high-velocity 75', 1943, 'medium_tank_chassis_3',
    ['tank_medium_three_man_tank_turret', 'tank_high_velocity_cannon_2', 'tank_interleaved_suspension', 'tank_welded_armor', 'tank_gasoline_engine', 'tank_radio_2', 'sloped_armor'],
    { tank_nsb_engine_upgrade: 12, tank_nsb_armor_upgrade: 12 }),
  tank('Tiger I', '88 mm and a thick welded hull', 1942, 'heavy_tank_chassis_2',
    ['tank_heavy_three_man_tank_turret', 'tank_heavy_cannon_2', 'tank_interleaved_suspension', 'tank_welded_armor', 'tank_gasoline_engine', 'tank_radio_2'],
    { tank_nsb_engine_upgrade: 10, tank_nsb_armor_upgrade: 14 }),
  tank('StuG III', 'Casemate tank destroyer', 1941, 'medium_tank_destroyer_chassis_2',
    ['tank_medium_fixed_superstructure_turret', 'tank_medium_cannon_2', 'tank_bogie_suspension', 'tank_welded_armor', 'tank_gasoline_engine', 'tank_radio_1'],
    { tank_nsb_armor_upgrade: 6 }),
  tank('Wespe', '105 mm howitzer on a light hull', 1942, 'light_tank_artillery_chassis_2',
    ['tank_light_fixed_superstructure_turret', 'tank_medium_howitzer', 'tank_bogie_suspension', 'tank_riveted_armor', 'tank_gasoline_engine', 'tank_radio_1']),
  tank('Flakpanzer', 'Light self-propelled anti-air', 1941, 'light_tank_aa_chassis_2',
    ['tank_light_two_man_tank_turret', 'tank_anti_air_cannon_2', 'tank_bogie_suspension', 'tank_riveted_armor', 'tank_gasoline_engine', 'tank_radio_1']),
  tank('Maus', 'Super-heavy breakthrough tank', 1944, 'super_heavy_tank_chassis_1',
    ['tank_super_heavy_four_man_tank_turret', 'tank_super_heavy_cannon', 'tank_interleaved_suspension', 'tank_welded_armor', 'tank_petrol_electric_engine', 'tank_radio_2'],
    { tank_nsb_armor_upgrade: 18 }),
];

const plane = (name, blurb, year, frame, modules) => ({ name, blurb, year, frame, modules, upgrades: {} });

export const PLANE_PRESETS = [
  plane('Bf 109E', 'Cannon-armed 1939 fighter', 1939, 'small_plane_airframe_2', {
    fixed_main_weapon_slot: 'aircraft_cannon_1_2x', fixed_auxiliary_weapon_slot_1: 'light_mg_2x', engine_type_slot: 'engine_2_1x',
  }),
  plane('Spitfire I', 'Eight machine guns', 1939, 'small_plane_airframe_2', {
    fixed_main_weapon_slot: 'light_mg_4x', fixed_auxiliary_weapon_slot_1: 'light_mg_4x', engine_type_slot: 'engine_2_1x', special_type_slot_1: 'radio_navigation_2',
  }),
  plane('Fw 190A', 'Fast, heavily armed 1942 fighter', 1942, 'small_plane_airframe_3', {
    fixed_main_weapon_slot: 'aircraft_cannon_1_2x', fixed_auxiliary_weapon_slot_1: 'heavy_mg_2x', engine_type_slot: 'engine_3_1x', special_type_slot_1: 'armor_plate_small',
  }),
  plane('Ju 87 Stuka', 'Dive bomber for close air support', 1939, 'small_plane_cas_airframe_2', {
    fixed_main_weapon_slot: 'bomb_locks', fixed_auxiliary_weapon_slot_1: 'light_mg_2x', engine_type_slot: 'engine_2_1x', special_type_slot_1: 'dive_brakes_small',
  }),
  plane('Swordfish', 'Carrier-capable torpedo bomber', 1939, 'small_plane_naval_bomber_airframe_2', {
    fixed_main_weapon_slot: 'torpedo_mounting', engine_type_slot: 'engine_1_1x', special_type_slot_1: 'floats',
  }),
  plane('He 111', 'Twin-engine tactical bomber', 1940, 'medium_plane_airframe_2', {
    fixed_main_weapon_slot: 'medium_bomb_bay', engine_type_slot: 'engine_2_2x', special_type_slot_1: 'lmg_defense_turret', special_type_slot_2: 'bomb_sights_2',
  }),
  plane('B-17 Flying Fortress', 'Four-engine heavy bomber', 1942, 'large_plane_airframe_3', {
    fixed_main_weapon_slot: 'large_bomb_bay', fixed_auxiliary_weapon_slot_1: 'large_bomb_bay', engine_type_slot: 'engine_2_4x',
    special_type_slot_1: 'hmg_defense_turret_2x', special_type_slot_2: 'hmg_defense_turret_2x', special_type_slot_3: 'bomb_sights_2', special_type_slot_4: 'self_sealing_fuel_tanks_large',
  }),
  plane('Me 262', 'Jet interceptor', 1944, 'small_plane_airframe_3', {
    fixed_main_weapon_slot: 'large_aircraft_cannon_2x', engine_type_slot: 'jet_engine_2x',
  }),
];

const ship = (name, blurb, year, frame, modules, upgrades = {}) => ({ name, blurb, year, frame, modules, upgrades });

export const SHIP_PRESETS = [
  ship('Fletcher DD', 'Fleet destroyer with torpedoes and AA', 1942, 'ship_hull_light_3', {
    fixed_ship_battery_slot: 'dp_light_battery_3', fixed_ship_anti_air_slot: 'ship_anti_air_3', fixed_ship_fire_control_system_slot: 'ship_fire_control_system_2',
    fixed_ship_radar_slot: 'ship_radar_2', fixed_ship_torpedo_slot: 'ship_torpedo_3', fixed_ship_engine_slot: 'light_ship_engine_3',
    front_1_custom_slot: 'ship_depth_charge_3', mid_1_custom_slot: 'ship_torpedo_3', rear_1_custom_slot: 'ship_anti_air_3',
  }),
  ship('Convoy escort', 'Cheap anti-submarine destroyer', 1940, 'ship_hull_light_3', {
    fixed_ship_battery_slot: 'ship_light_battery_2', fixed_ship_fire_control_system_slot: 'ship_sonar_2', fixed_ship_engine_slot: 'light_ship_engine_2',
    front_1_custom_slot: 'ship_depth_charge_2', mid_1_custom_slot: 'ship_depth_charge_2', rear_1_custom_slot: 'ship_depth_charge_2',
  }),
  ship('Cleveland CL', 'Light cruiser screen', 1942, 'ship_hull_cruiser_3', {
    fixed_ship_battery_slot: 'ship_light_medium_battery_3', fixed_ship_anti_air_slot: 'ship_anti_air_3', fixed_ship_fire_control_system_slot: 'ship_fire_control_system_2',
    fixed_ship_radar_slot: 'ship_radar_2', fixed_ship_engine_slot: 'cruiser_ship_engine_3', fixed_ship_secondaries_slot: 'dp_ship_secondaries_2',
    fixed_ship_armor_slot: 'ship_armor_cruiser_2', front_1_custom_slot: 'ship_anti_air_3', mid_1_custom_slot: 'ship_anti_air_3', rear_1_custom_slot: 'ship_anti_air_3',
  }),
  ship('Admiral Hipper CA', 'Heavy cruiser with eight-inch guns', 1940, 'ship_hull_cruiser_3', {
    fixed_ship_battery_slot: 'ship_medium_battery_2', fixed_ship_anti_air_slot: 'ship_anti_air_2', fixed_ship_fire_control_system_slot: 'ship_fire_control_system_2',
    fixed_ship_engine_slot: 'cruiser_ship_engine_3', fixed_ship_secondaries_slot: 'ship_secondaries_2', fixed_ship_armor_slot: 'ship_armor_cruiser_3',
    mid_1_custom_slot: 'ship_airplane_launcher_2', rear_1_custom_slot: 'ship_anti_air_2',
  }),
  ship('Iowa BB', 'Fast battleship', 1944, 'ship_hull_heavy_4', {
    fixed_ship_battery_slot: 'ship_heavy_battery_4', fixed_ship_anti_air_slot: 'ship_anti_air_4', fixed_ship_fire_control_system_slot: 'ship_fire_control_system_3',
    fixed_ship_radar_slot: 'ship_radar_4', fixed_ship_engine_slot: 'heavy_ship_engine_4', fixed_ship_secondaries_slot: 'dp_ship_secondaries_4',
    fixed_ship_armor_slot: 'ship_armor_bb_2', front_1_custom_slot: 'ship_heavy_battery_4', mid_1_custom_slot: 'ship_anti_air_4', rear_1_custom_slot: 'ship_heavy_battery_4',
  }),
  ship('Essex CV', 'Fleet carrier', 1942, 'ship_hull_carrier_2', {
    fixed_ship_deck_slot_1: 'ship_deck_space', fixed_ship_deck_slot_2: 'ship_deck_space', fixed_ship_anti_air_slot: 'ship_anti_air_3',
    fixed_ship_radar_slot: 'ship_radar_2', fixed_ship_engine_slot: 'carrier_ship_engine_3', fixed_ship_secondaries_slot: 'dp_ship_secondaries_2',
    front_1_custom_slot: 'ship_deck_space', mid_1_custom_slot: 'ship_deck_space',
  }),
  ship('Type VII U-boat', 'Convoy raider', 1940, 'ship_hull_submarine_3', {
    fixed_ship_torpedo_slot: 'ship_torpedo_sub_3', fixed_ship_engine_slot: 'sub_ship_engine_3', front_1_custom_slot: 'ship_torpedo_sub_3',
  }),
];

export const PRESETS = { tank: TANK_PRESETS, plane: PLANE_PRESETS, ship: SHIP_PRESETS };
