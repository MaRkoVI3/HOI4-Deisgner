// Tank designer data. Module names, costs, weights and years match the original
// site. Combat values are approximations tuned so the presets land close to the
// original numbers.

export const DESIGN_YEARS = [1936, 1937, 1938, 1939, 1940, 1941, 1942, 1943, 1944, 1945];

// turret / gun size classes: 1 small, 2 medium, 3 large, 4 huge
export const CHASSIS = [
  { id: 'light', label: 'Light', name: 'Light Tank Chassis', blurb: 'Fast and cheap. Room for a small gun and thin plate.',
    ic: 70, wt: 6, budget: 12, maxTurret: 2, maxGun: 2, armorMult: 0.6, hard: 0.8, hp: 20, org: 46, rel: 0.74, recon: 2, sa: 1, ha: 1, pierce: 2, speedMult: 1.2 },
  { id: 'medium', label: 'Medium', name: 'Medium Tank Chassis', blurb: 'The all-rounder: enough room for a real gun and real armor.',
    ic: 130, wt: 14, budget: 30, maxTurret: 3, maxGun: 3, armorMult: 1, hard: 0.9, hp: 25, org: 40, rel: 0.7, recon: 1, sa: 2, ha: 2, pierce: 3, speedMult: 1 },
  { id: 'heavy', label: 'Heavy', name: 'Heavy Tank Chassis', blurb: 'A slow fortress that can carry the biggest guns.',
    ic: 220, wt: 28, budget: 52, maxTurret: 5, maxGun: 4, armorMult: 1.5, hard: 0.95, hp: 30, org: 36, rel: 0.66, recon: 1, sa: 3, ha: 3, pierce: 5, speedMult: 0.85 },
  { id: 'superheavy', label: 'Super-heavy', name: 'Super-Heavy Chassis', blurb: 'Too heavy for most bridges. Nothing stops it head-on.',
    ic: 380, wt: 60, budget: 100, maxTurret: 5, maxGun: 4, armorMult: 2.1, hard: 0.98, hp: 45, org: 30, rel: 0.55, recon: 0, sa: 4, ha: 4, pierce: 8, speedMult: 0.7 },
  { id: 'td', label: 'Tank destroyer', name: 'Tank Destroyer Chassis', blurb: 'Low, cheap and built around one big anti-tank gun.',
    ic: 110, wt: 13, budget: 30, maxTurret: 2, maxGun: 4, armorMult: 1, hard: 0.9, hp: 22, org: 36, rel: 0.72, recon: 0, sa: 0, ha: 4, pierce: 8, speedMult: 1, casemateBonus: 1 },
  { id: 'spg', label: 'SPG', name: 'Self-Propelled Gun Chassis', blurb: 'Artillery on tracks. Keeps up with the tanks.',
    ic: 110, wt: 13, budget: 30, maxTurret: 2, maxGun: 4, armorMult: 0.7, hard: 0.85, hp: 22, org: 36, rel: 0.72, recon: 0, sa: 6, ha: 0, pierce: 0, speedMult: 1, artillery: true },
  { id: 'aa', label: 'Anti-air', name: 'Anti-Air Chassis', blurb: 'Protects armored columns from air attack.',
    ic: 90, wt: 9, budget: 18, maxTurret: 3, maxGun: 2, armorMult: 0.7, hard: 0.85, hp: 20, org: 40, rel: 0.72, recon: 1, sa: 1, ha: 1, pierce: 2, speedMult: 1.05, aaMult: 1.4 },
  { id: 'amphibious', label: 'Amphibious', name: 'Amphibious Chassis', blurb: 'Floats across rivers and onto beaches.',
    ic: 110, wt: 8, budget: 16, maxTurret: 2, maxGun: 2, armorMult: 0.6, hard: 0.8, hp: 22, org: 44, rel: 0.68, recon: 2, sa: 1, ha: 1, pierce: 2, speedMult: 1.05, effects: ['+Amphibious (no river penalty)'] },
  { id: 'flame', label: 'Flame', name: 'Flame Tank Chassis', blurb: 'Fuel tanks and a nozzle. Clears bunkers and towns.',
    ic: 120, wt: 12, budget: 26, maxTurret: 3, maxGun: 2, armorMult: 1, hard: 0.9, hp: 24, org: 40, rel: 0.66, recon: 1, sa: 4, ha: 0, pierce: 0, speedMult: 0.95, effects: ['+Fort & urban attack'] },
];

// Turret `size` is the turret class (0 casemate). `gunMax` is the largest gun it takes.
const TURRET = [
  { id: 'FIX', name: 'Fixed Casemate', desc: 'A gun mounted in the hull. Cheaper and lower, but it cannot traverse.', ic: 25, wt: 2, year: 1936, size: 1, gunMax: 4, stats: { armorBonus: 4, rel: 0.02 } },
  { id: 'S-TR', name: 'Small Turret', desc: 'Fits one light gun. Barely worth the weight.', ic: 18, wt: 1.2, year: 1936, size: 1, gunMax: 1, stats: {} },
  { id: 'O-TR', name: 'Open-Top Turret', desc: 'Good sight lines and recon, but the crew is exposed.', ic: 15, wt: 0.8, year: 1936, size: 1, gunMax: 2, stats: { recon: 1, hard: -0.05 } },
  { id: 'M-TR', name: 'Medium Turret', desc: 'The standard fit for a medium tank.', ic: 40, wt: 3, year: 1936, size: 2, gunMax: 2, stats: {} },
  { id: 'L-TR', name: 'Large Turret', desc: 'Heavy casting with room for a long gun.', ic: 65, wt: 5.5, year: 1938, size: 3, gunMax: 3, stats: { sa: 1 } },
  { id: 'XL-TR', name: 'Extra-Large Turret', desc: 'A bunker on rings. Only big hulls can carry it.', ic: 100, wt: 9, year: 1940, size: 4, gunMax: 4, stats: { sa: 2, armorBonus: 6 } },
];

const GUN = [
  { id: '20', name: '20mm Autocannon', desc: 'Little more than a rifle, but it shoots down low flyers.', ic: 12, wt: 0.2, year: 1936, size: 1, stats: { sa: 5, ha: 2, pierce: 20, aa: 6 } },
  { id: '37', name: '37mm Gun', desc: 'Standard 1936 anti-tank gun. Hopeless against anything new.', ic: 20, wt: 0.4, year: 1936, size: 1, stats: { sa: 7, ha: 8, pierce: 40 } },
  { id: '47', name: '47mm Gun', desc: 'The first gun that could honestly threaten a tank.', ic: 30, wt: 0.7, year: 1938, size: 1, stats: { sa: 8, ha: 12, pierce: 55 } },
  { id: '50', name: '50mm Gun', desc: 'A decent duellist for the early war.', ic: 36, wt: 0.9, year: 1939, size: 1, stats: { sa: 10, ha: 16, pierce: 65 } },
  { id: '75', name: '75mm Gun', desc: 'The workhorse. Good against infantry, fair against armor.', ic: 48, wt: 1.4, year: 1936, size: 2, stats: { sa: 22, ha: 14, pierce: 60 } },
  { id: '75L', name: '75mm Long Gun', desc: 'A long barrel for a long, hard punch.', ic: 66, wt: 1.8, year: 1940, size: 2, stats: { sa: 22, ha: 26, pierce: 85 } },
  { id: '88', name: '88mm Gun', desc: 'The famous gun. Kills tanks and planes with the same round.', ic: 84, wt: 2.4, year: 1941, size: 3, stats: { sa: 24, ha: 36, pierce: 120, aa: 6 } },
  { id: '105', name: '105mm Howitzer', desc: 'Short and fat. Excellent against soft targets, poor against armor.', ic: 70, wt: 2, year: 1938, size: 3, stats: { sa: 36, ha: 10, pierce: 50 } },
  { id: '120', name: '120mm Gun', desc: 'Heavy shell, heavy weight.', ic: 92, wt: 2.8, year: 1942, size: 3, stats: { sa: 28, ha: 42, pierce: 140 } },
  { id: '150', name: '150mm Howitzer', desc: 'Level a village with it.', ic: 110, wt: 3.6, year: 1940, size: 4, stats: { sa: 48, ha: 12, pierce: 60 } },
  { id: '210', name: '210mm Mortar', desc: 'A siege gun on tracks. Almost no anti-tank value.', ic: 150, wt: 5, year: 1941, size: 4, stats: { sa: 64, ha: 4, pierce: 30, fort: 0.3 } },
  { id: '40AA', name: 'Twin 40mm Flak', desc: 'Fast-firing anti-air. Shreds dive bombers, scratches tanks.', ic: 40, wt: 1.2, year: 1938, size: 1, stats: { sa: 6, ha: 6, pierce: 30, aa: 22 } },
  { id: 'FLM', name: 'Flamethrower', desc: 'Burns defenders out of bunkers and buildings.', ic: 30, wt: 1, year: 1938, size: 1, stats: { sa: 16, ha: 2, pierce: 10, fort: 0.2 } },
];

const ENGINE = [
  { id: '100', name: '100 hp Petrol', desc: 'Enough to move a light tank at a brisk walk.', ic: 18, wt: 1, year: 1936, stats: { power: 100, rel: -0.01 } },
  { id: '200', name: '200 hp Petrol', desc: 'Standard early-war powerplant.', ic: 28, wt: 1.4, year: 1936, stats: { power: 200, rel: -0.02 } },
  { id: '300', name: '300 hp Petrol', desc: 'Keeps a medium tank moving.', ic: 38, wt: 1.8, year: 1938, stats: { power: 300, rel: -0.04 } },
  { id: '400', name: '400 hp Petrol', desc: 'The sweet spot for a medium tank.', ic: 48, wt: 2.4, year: 1939, stats: { power: 400, rel: -0.06 } },
  { id: '600', name: '600 hp Petrol', desc: 'Fast, and it drinks.', ic: 66, wt: 3, year: 1941, stats: { power: 600, rel: -0.08 } },
  { id: '800', name: '800 hp Petrol', desc: 'Only heavy hulls need this much.', ic: 84, wt: 3.6, year: 1942, stats: { power: 800, rel: -0.1 } },
  { id: '400D', name: '400 hp Diesel', desc: 'Thirstier to build, far kinder to fuel supplies.', ic: 56, wt: 2.6, year: 1940, stats: { power: 400, rel: -0.02, fuelMult: 0.6 } },
  { id: 'ELE', name: 'Electric Drive', desc: 'Silent and reliable, and just about as fast as a man on foot.', ic: 22, wt: 1.2, year: 1936, stats: { power: 120, rel: 0.08, fuelMult: 0.5 } },
];

const SUSPENSION = [
  { id: 'BOG', name: 'Bogie Suspension', desc: 'Cheap and cheerful. Carries almost nothing extra.', ic: 12, wt: 0.8, year: 1936, stats: { budget: 0, speedMult: 0.92, rel: 0.02 } },
  { id: 'LEAF', name: 'Leaf Spring', desc: 'The standard fit. Some room to grow.', ic: 20, wt: 1.1, year: 1936, stats: { budget: 2, speedMult: 0.96, rel: 0.02 } },
  { id: 'CHR', name: 'Christie Suspension', desc: 'Fast over rough ground and carries more weight.', ic: 32, wt: 1.3, year: 1938, stats: { budget: 3, speedMult: 1.1, rel: -0.02 } },
  { id: 'TOR', name: 'Torsion Bar', desc: 'The late-war answer: carry a lot and stay reliable.', ic: 44, wt: 1.6, year: 1940, stats: { budget: 4, speedMult: 1, rel: 0.02 } },
  { id: 'IND', name: 'Independent Suspension', desc: 'Every wheel moves on its own. Expensive, and worth it.', ic: 62, wt: 2, year: 1942, stats: { budget: 6, speedMult: 1.08, rel: 0.04 } },
];

const ARMOR = [
  { id: 'RIV', name: 'Riveted Armor', desc: 'Cheap plates bolted together — the rivets fly off inside when hit.', ic: 18, wt: 1.6, year: 1936, stats: { armor: 15, rel: -0.02, hard: -0.03 } },
  { id: 'CST', name: 'Cast Armor', desc: 'A single poured shell. Good protection for the weight.', ic: 34, wt: 3, year: 1937, stats: { armor: 28, rel: 0 } },
  { id: 'WLD', name: 'Welded Armor', desc: 'Stronger than rivets and no spall.', ic: 48, wt: 4.5, year: 1939, stats: { armor: 40, rel: -0.01, hard: 0.05 } },
  { id: 'SLP', name: 'Sloped Armor', desc: 'Angled plate that makes shells bounce off.', ic: 66, wt: 6, year: 1941, stats: { armor: 60, rel: -0.01, hard: 0.06 } },
  { id: 'LAY', name: 'Layered Armor', desc: 'Several plates with gaps between. Heavy, and very hard to penetrate.', ic: 96, wt: 9, year: 1943, stats: { armor: 85, rel: -0.03, hard: 0.08 } },
];

const RADIO = [
  { id: 'RAD', name: 'Basic Radio', desc: 'Every tank can call for help.', ic: 8, wt: 0.2, year: 1936, stats: { recon: 1, org: 6, rel: -0.02 }, effects: ['+Initiative'] },
  { id: 'ARAD', name: 'Advanced Radio', desc: 'Better coordination across the battalion.', ic: 18, wt: 0.3, year: 1940, stats: { recon: 2, org: 10, rel: -0.02 }, effects: ['+Initiative', '+Coordination'] },
];

const ADDON = [
  { id: 'SMK', name: 'Smoke Launchers', desc: 'A screen to withdraw behind.', ic: 6, wt: 0.1, year: 1937, stats: { org: 2 }, effects: ['+Safer withdrawal'] },
  { id: 'FOG', name: 'Fog Lamp', desc: 'Sneak up on them in the murk.', ic: 8, wt: 0.1, year: 1939, stats: {}, effects: ['+Night & fog attack'] },
  { id: 'CMP', name: 'Tank Compass', desc: 'Keeps the column pointed the right way in rough country.', ic: 10, wt: 0.1, year: 1938, stats: { rel: 0.02 }, effects: ['+Rough terrain movement'] },
  { id: 'SKT', name: 'Side Skirts', desc: 'Thin plates that detonate shaped charges early.', ic: 12, wt: 0.8, year: 1942, stats: { armorPct: 0.1 }, effects: ['+Protection vs infantry AT'] },
  { id: 'AAMG', name: 'Pintle AA Gun', desc: 'A roof machine gun for strafing aircraft.', ic: 6, wt: 0.1, year: 1938, stats: { aa: 4 } },
  { id: 'TRK', name: 'Wide Tracks', desc: 'Spreads the weight out so the tank does not sink.', ic: 14, wt: 0.6, year: 1939, stats: {}, effects: ['+Marsh & mud movement'] },
];

export const TANK_SLOTS = [
  { id: 'turret', label: 'Turret', required: true, options: TURRET },
  { id: 'gun', label: 'Main gun', required: true, options: GUN },
  { id: 'engine', label: 'Engine', required: true, options: ENGINE },
  { id: 'suspension', label: 'Suspension', required: true, options: SUSPENSION },
  { id: 'armor', label: 'Armor', required: true, options: ARMOR },
  { id: 'radio', label: 'Radio', required: false, options: RADIO },
  { id: 'addon', label: 'Add-on', required: false, options: ADDON },
];

export const TANK_PRESETS = [
  { name: 'Panzer IV G', blurb: '1940 medium with a long 75', year: 1940, frame: 'medium', modules: { turret: 'M-TR', gun: '75L', engine: '400', suspension: 'TOR', armor: 'WLD', radio: 'RAD', addon: null } },
  { name: 'Heavy Tiger', blurb: '88mm, sloped armor, 1942', year: 1942, frame: 'heavy', modules: { turret: 'L-TR', gun: '88', engine: '800', suspension: 'TOR', armor: 'SLP', radio: 'RAD', addon: 'SMK' } },
  { name: 'Medium Panther', blurb: 'Fast medium with sloped plate', year: 1942, frame: 'medium', modules: { turret: 'M-TR', gun: '75L', engine: '600', suspension: 'TOR', armor: 'SLP', radio: 'ARAD', addon: null } },
  { name: 'Casemate TD', blurb: 'Cheap fixed gun hunter', year: 1941, frame: 'td', modules: { turret: 'FIX', gun: '88', engine: '400', suspension: 'LEAF', armor: 'WLD', radio: 'RAD', addon: null } },
  { name: 'Assault Gun', blurb: '105mm howitzer on tracks', year: 1940, frame: 'spg', modules: { turret: 'FIX', gun: '105', engine: '300', suspension: 'LEAF', armor: 'CST', radio: 'RAD', addon: null } },
  { name: 'Recon Light', blurb: 'Cheap fast scout', year: 1938, frame: 'light', modules: { turret: 'S-TR', gun: '20', engine: '200', suspension: 'CHR', armor: 'RIV', radio: 'RAD', addon: null } },
  { name: 'Super-Heavy', blurb: '210mm siege tank', year: 1942, frame: 'superheavy', modules: { turret: 'XL-TR', gun: '210', engine: '800', suspension: 'IND', armor: 'SLP', radio: 'RAD', addon: null } },
  { name: 'Flak Panzer', blurb: 'Twin 40mm on a light AA hull', year: 1939, frame: 'aa', modules: { turret: 'O-TR', gun: '40AA', engine: '200', suspension: 'LEAF', armor: 'RIV', radio: 'RAD', addon: 'AAMG' } },
  { name: 'Flame Tank', blurb: 'Bunker buster', year: 1939, frame: 'flame', modules: { turret: 'S-TR', gun: 'FLM', engine: '300', suspension: 'LEAF', armor: 'WLD', radio: 'RAD', addon: 'SMK' } },
  { name: 'Amphibious Light', blurb: 'River and beach assault', year: 1939, frame: 'amphibious', modules: { turret: 'S-TR', gun: '37', engine: '200', suspension: 'LEAF', armor: 'RIV', radio: 'RAD', addon: 'TRK' } },
];
