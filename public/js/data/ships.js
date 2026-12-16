// Ship designer data. Names, costs, weights and years match the original site.

export const DESIGN_YEARS = [1936, 1937, 1938, 1939, 1940, 1941, 1942, 1943, 1944, 1945];

// maxBattery / maxArmor: highest option index allowed (see BATTERY / ARMOR order)
// machScale: machinery weight and cost multiplier for the hull size
export const HULLS = [
  { id: 'ss', label: 'Submarine', name: 'Submarine Hull', blurb: 'Hard to find, deadly to merchant shipping.',
    ic: 140, wt: 600, budget: 1400, hp: 25, org: 40, recon: 1, speedBase: 16, range: 4000, supply: 0.2, rel: 0.75, maxBattery: 1, maxArmor: 1, machScale: 0.5, asw: 0, torpMult: 1.3, effects: ['+Submerged: hard to detect'] },
  { id: 'dd', label: 'Destroyer', name: 'Destroyer Hull', blurb: 'Fast, cheap and useful everywhere: escort, screening, torpedo runs.',
    ic: 220, wt: 1500, budget: 3400, hp: 60, org: 40, recon: 4, speedBase: 32, range: 2000, supply: 0.5, rel: 0.7, maxBattery: 3, maxArmor: 2, machScale: 1, asw: 5 },
  { id: 'cl', label: 'Light cruiser', name: 'Light Cruiser Hull', blurb: 'Screens the fleet and raids convoys.',
    ic: 420, wt: 3600, budget: 9000, hp: 160, org: 40, recon: 5, speedBase: 30, range: 3000, supply: 0.8, rel: 0.72, maxBattery: 4, maxArmor: 3, machScale: 2, asw: 2 },
  { id: 'ca', label: 'Heavy cruiser', name: 'Heavy Cruiser Hull', blurb: 'Treaty cruiser with real guns and a real belt.',
    ic: 640, wt: 6000, budget: 13500, hp: 280, org: 40, recon: 5, speedBase: 29, range: 3200, supply: 1, rel: 0.72, maxBattery: 5, maxArmor: 4, machScale: 3, asw: 0 },
  { id: 'bc', label: 'Battlecruiser', name: 'Battlecruiser Hull', blurb: 'Battleship guns on a cruiser’s armor.',
    ic: 1400, wt: 14000, budget: 30000, hp: 600, org: 40, recon: 5, speedBase: 29, range: 3600, supply: 1.6, rel: 0.7, maxBattery: 7, maxArmor: 4, machScale: 6, asw: 0 },
  { id: 'bb', label: 'Battleship', name: 'Battleship Hull', blurb: 'The queen of the sea: slow, huge and hard to sink.',
    ic: 1900, wt: 20000, budget: 42000, hp: 900, org: 40, recon: 5, speedBase: 25, range: 3400, supply: 2, rel: 0.72, maxBattery: 8, maxArmor: 6, machScale: 7, asw: 0 },
  { id: 'cv', label: 'Carrier', name: 'Carrier Hull', blurb: 'A floating airfield. Lives and dies by its air wing.',
    ic: 1600, wt: 16000, budget: 32000, hp: 500, org: 40, recon: 8, speedBase: 30, range: 3800, supply: 1.6, rel: 0.7, maxBattery: 1, maxArmor: 4, machScale: 6, asw: 0, airWing: 60, effects: ['+Air wing: 60 planes'] },
];

const BATTERY = [
  { id: '0', name: 'No Main Battery', desc: 'For hulls that fight with something else.', ic: 0, wt: 0, year: 1936, stats: {} },
  { id: '100', name: '4× 100mm', desc: 'Escort gun. Fine against destroyers, useless against a cruiser.', ic: 40, wt: 150, year: 1936, stats: { surface: 28, pierce: 20 } },
  { id: '120', name: '4× 120mm', desc: 'The standard destroyer gun.', ic: 60, wt: 220, year: 1936, stats: { surface: 40, pierce: 28 } },
  { id: '150', name: '4× 150mm', desc: 'Light cruiser firepower.', ic: 100, wt: 400, year: 1936, stats: { surface: 70, pierce: 50 } },
  { id: '190', name: '4× 190mm', desc: 'A heavy hit for a light hull.', ic: 160, wt: 650, year: 1938, stats: { surface: 105, pierce: 80 } },
  { id: '203', name: '3× 203mm', desc: 'The treaty eight-inch gun.', ic: 190, wt: 800, year: 1936, stats: { surface: 125, pierce: 100 } },
  { id: '280', name: '4× 280mm', desc: 'Real capital-ship fire.', ic: 280, wt: 1400, year: 1936, stats: { surface: 190, pierce: 150 } },
  { id: '330', name: '4× 330mm', desc: 'Fast-burning shells for a fast ship.', ic: 360, wt: 1900, year: 1939, stats: { surface: 240, pierce: 185 } },
  { id: '380', name: '4× 380mm', desc: 'Fourteen inches of argument.', ic: 450, wt: 2400, year: 1938, stats: { surface: 300, pierce: 220 } },
];

const SECONDARY = [
  { id: 'DP', name: '6× 100mm Dual Purpose', desc: 'Useful against destroyers and against planes.', ic: 50, wt: 180, year: 1936, stats: { surface: 10, aa: 14 } },
  { id: '150S', name: '6× 150mm', desc: 'A broadside in its own right.', ic: 80, wt: 260, year: 1936, stats: { surface: 30 } },
];

const TORPEDO = [
  { id: '2T', name: '2× Torpedo Tubes', desc: 'Two tubes for a surprise hit.', ic: 30, wt: 60, year: 1936, stats: { torpedo: 30 } },
  { id: '4T', name: '4× Torpedo Tubes', desc: 'The classic destroyer spread.', ic: 55, wt: 110, year: 1936, stats: { torpedo: 55 } },
  { id: '6T', name: '6× Torpedo Tubes', desc: 'A full spread that can end a capital ship.', ic: 85, wt: 170, year: 1938, stats: { torpedo: 85 } },
];

const AA = [
  { id: '20A', name: '20mm AA', desc: 'Cheap and only effective at point-blank range.', ic: 20, wt: 40, year: 1936, stats: { aa: 14 } },
  { id: '40A', name: '40mm Bofors', desc: 'The gun that broke the dive bomber.', ic: 40, wt: 90, year: 1938, stats: { aa: 30 } },
  { id: '90A', name: '90mm AA', desc: 'Long-range air defense for a big ship.', ic: 80, wt: 200, year: 1940, stats: { aa: 55 } },
];

const FIRE_CONTROL = [
  { id: 'FC1', name: 'Basic Fire Control', desc: 'Optical rangefinders and a lot of hoping.', ic: 25, wt: 30, year: 1936, stats: { recon: 2, surfaceMult: 1 } },
  { id: 'FC2', name: 'Advanced Fire Control', desc: 'Radar-directed fire: hits at long range, in the dark.', ic: 60, wt: 60, year: 1940, stats: { recon: 4, surfaceMult: 1.25, aaMult: 1.15 } },
];

const ARMOR = [
  { id: '0', name: 'No Armor', desc: 'Nothing but plating over the machinery.', ic: 0, wt: 0, year: 1936, stats: { hp: 0, armor: 0 } },
  { id: 'A1', name: 'Light Armor', desc: 'Keeps shell splinters out.', ic: 60, wt: 300, year: 1936, stats: { hp: 30, armor: 15 } },
  { id: 'A2', name: 'Medium Armor', desc: 'Enough to shrug off a cruiser.', ic: 140, wt: 900, year: 1936, stats: { hp: 80, armor: 60 } },
  { id: 'A3', name: 'Heavy Armor', desc: 'A real belt and deck.', ic: 260, wt: 1800, year: 1936, stats: { hp: 160, armor: 110 } },
  { id: 'A4', name: 'Capital Belt', desc: 'Built to take battleship shells.', ic: 400, wt: 3000, year: 1937, stats: { hp: 260, armor: 170 } },
  { id: 'A5', name: 'Citadel Armor', desc: 'Everything vital buried under a box of steel.', ic: 560, wt: 4500, year: 1939, stats: { hp: 360, armor: 220 } },
  { id: 'A6', name: 'Maximum Armor', desc: 'As much armor as the hull can float.', ic: 760, wt: 6200, year: 1941, stats: { hp: 480, armor: 270 } },
];

const MACHINERY = [
  { id: 'TE', name: 'Triple Expansion', desc: 'Slow, reliable and cheap.', ic: 90, wt: 600, year: 1936, stats: { speedMult: 0.82, rangeMult: 1.1, rel: 0.05 } },
  { id: 'DSL', name: 'Diesel Machinery', desc: 'Enormous range and very dependable.', ic: 110, wt: 700, year: 1936, stats: { speedMult: 0.9, rangeMult: 1.8, rel: 0.04 } },
  { id: 'ELE', name: 'Diesel-Electric', desc: 'Quiet and economical — what submarines want.', ic: 130, wt: 650, year: 1937, stats: { speedMult: 0.88, rangeMult: 1.6, rel: 0.03, subStealth: true } },
  { id: 'GT', name: 'Geared Turbine', desc: 'The standard warship machinery: fast and sane.', ic: 160, wt: 900, year: 1936, stats: { speedMult: 1.1, rangeMult: 1.3, rel: -0.02 } },
  { id: 'HP', name: 'High-Pressure Turbine', desc: 'Very fast, and it needs a workshop in every port.', ic: 220, wt: 1100, year: 1938, stats: { speedMult: 1.2, rangeMult: 1.1, rel: -0.08 } },
];

const ASW = [
  { id: 'DC', name: 'Depth Charges', desc: 'The blunt answer to a submarine.', ic: 15, wt: 50, year: 1936, stats: { asw: 20 } },
  { id: 'HH', name: 'Hedgehog', desc: 'A forward-throwing pattern that keeps contact.', ic: 35, wt: 90, year: 1941, stats: { asw: 40 } },
];

export const SHIP_SLOTS = [
  { id: 'battery', label: 'Main battery', required: true, options: BATTERY },
  { id: 'secondary', label: 'Secondary battery', required: false, options: SECONDARY },
  { id: 'torpedo', label: 'Torpedoes', required: false, options: TORPEDO },
  { id: 'aa', label: 'Anti-air', required: false, options: AA },
  { id: 'fireControl', label: 'Fire control', required: true, options: FIRE_CONTROL },
  { id: 'armor', label: 'Armor', required: true, options: ARMOR },
  { id: 'machinery', label: 'Machinery', required: true, options: MACHINERY },
  { id: 'asw', label: 'Anti-submarine', required: false, options: ASW },
];

export const BATTERY_ORDER = BATTERY.map((b) => b.id);
export const ARMOR_ORDER = ARMOR.map((a) => a.id);

export const SHIP_PRESETS = [
  { name: 'Fletcher DD', blurb: '1942 fleet destroyer', year: 1942, frame: 'dd', modules: { battery: '120', secondary: 'DP', torpedo: '4T', aa: '40A', fireControl: 'FC1', armor: 'A1', machinery: 'GT', asw: 'DC' } },
  { name: 'Atlanta CL', blurb: 'Anti-air cruiser', year: 1941, frame: 'cl', modules: { battery: '120', secondary: 'DP', torpedo: '4T', aa: '90A', fireControl: 'FC2', armor: 'A2', machinery: 'GT', asw: 'DC' } },
  { name: 'Heavy Cruiser', blurb: 'Eight-inch gun line', year: 1938, frame: 'ca', modules: { battery: '203', secondary: 'DP', torpedo: '4T', aa: '40A', fireControl: 'FC1', armor: 'A3', machinery: 'GT', asw: null } },
  { name: 'Fast Battleship', blurb: '380mm, belt armor', year: 1940, frame: 'bb', modules: { battery: '380', secondary: '150S', torpedo: null, aa: '90A', fireControl: 'FC2', armor: 'A5', machinery: 'HP', asw: null } },
  { name: 'Type VII U-boat', blurb: 'Commerce raider', year: 1938, frame: 'ss', modules: { battery: '0', secondary: null, torpedo: '4T', aa: '20A', fireControl: 'FC1', armor: '0', machinery: 'ELE', asw: null } },
  { name: 'Essex Carrier', blurb: 'Armored deck, heavy AA', year: 1942, frame: 'cv', modules: { battery: '0', secondary: 'DP', torpedo: null, aa: '90A', fireControl: 'FC2', armor: 'A3', machinery: 'GT', asw: null } },
  { name: 'Battlecruiser', blurb: 'Fast and thin', year: 1939, frame: 'bc', modules: { battery: '330', secondary: '150S', torpedo: null, aa: '40A', fireControl: 'FC1', armor: 'A3', machinery: 'HP', asw: null } },
];
