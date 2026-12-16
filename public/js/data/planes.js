// Plane designer data. Names, costs, weights and years match the original site.

export const DESIGN_YEARS = [1936, 1937, 1938, 1939, 1940, 1941, 1942, 1943, 1944, 1945];

// engines: number of engines the airframe carries (multiplies engine power, cost, weight)
// maxBomb: heaviest bomb load in tonnes; torpedo: can carry a torpedo
export const AIRFRAMES = [
  { id: 'fighter', label: 'Fighter', name: 'Fighter Airframe', blurb: 'Light, agile and fast. Carries almost no bomb load.',
    ic: 55, wt: 2.35, budget: 6, engines: 1, speedBase: 300, range: 380, agility: 80, strength: 15, org: 60, rel: 0.70, maxBomb: 0, torpedo: false, gaMult: 1 },
  { id: 'heavyfighter', label: 'Heavy fighter', name: 'Heavy Fighter Airframe', blurb: 'Twin engines, long legs and a heavy nose armament.',
    ic: 90, wt: 4.6, budget: 10, engines: 2, speedBase: 250, range: 900, agility: 58, strength: 26, org: 60, rel: 0.68, maxBomb: 1.2, torpedo: false, gaMult: 1 },
  { id: 'cas', label: 'CAS', name: 'Ground Attack Airframe', blurb: 'Slow and sturdy. Made to hit troops and tanks.',
    ic: 70, wt: 3.4, budget: 8, engines: 1, speedBase: 210, range: 500, agility: 50, strength: 24, org: 60, rel: 0.70, maxBomb: 2.2, torpedo: false, gaMult: 1.4 },
  { id: 'tac', label: 'Tactical bomber', name: 'Tactical Bomber Airframe', blurb: 'Twin-engine workhorse for bases, troops and ports.',
    ic: 110, wt: 7, budget: 14, engines: 2, speedBase: 230, range: 1100, agility: 30, strength: 40, org: 60, rel: 0.68, maxBomb: 4, torpedo: true, gaMult: 1 },
  { id: 'strat', label: 'Strategic bomber', name: 'Strategic Bomber Airframe', blurb: 'Four engines and a huge bay. Burns factories.',
    ic: 190, wt: 14, budget: 26, engines: 4, speedBase: 190, range: 2200, agility: 15, strength: 70, org: 60, rel: 0.66, maxBomb: 7, torpedo: false, gaMult: 0.6 },
  { id: 'naval', label: 'Naval bomber', name: 'Naval Bomber Airframe', blurb: 'Hunts ships far out at sea.',
    ic: 75, wt: 4, budget: 9, engines: 1, speedBase: 220, range: 900, agility: 42, strength: 25, org: 60, rel: 0.69, maxBomb: 1.2, torpedo: true, gaMult: 0.8, navalMult: 1.5 },
];

const ENGINE = [
  { id: '800I', name: 'Inline 800 hp', desc: 'A modest liquid-cooled engine.', ic: 20, wt: 0.7, year: 1936, stats: { power: 800, rel: -0.02 } },
  { id: '1100I', name: 'Inline 1,100 hp', desc: 'The classic mid-war fighter engine.', ic: 30, wt: 0.9, year: 1938, stats: { power: 1100, rel: -0.04 } },
  { id: '1500I', name: 'Inline 1,500 hp', desc: 'Serious speed for a single-seat plane.', ic: 44, wt: 1.1, year: 1940, stats: { power: 1500, rel: -0.05 } },
  { id: '2000I', name: 'Inline 2,000 hp', desc: 'The last word in piston power.', ic: 60, wt: 1.3, year: 1943, stats: { power: 2000, rel: -0.07 } },
  { id: '900R', name: 'Radial 900 hp', desc: 'Air-cooled, tolerant of damage and light on the airframe.', ic: 24, wt: 0.8, year: 1936, stats: { power: 900, rel: 0.02, strength: 2, agility: 3 } },
  { id: '1400R', name: 'Radial 1,400 hp', desc: 'Power and agility together.', ic: 38, wt: 1, year: 1939, stats: { power: 1400, rel: 0, strength: 3, agility: 5 } },
  { id: '2000R', name: 'Radial 2,000 hp', desc: 'The big double-row radials that pushed heavies along.', ic: 56, wt: 1.3, year: 1942, stats: { power: 2000, rel: -0.03, strength: 4, agility: 2 } },
  { id: 'JET', name: 'Jet Engine', desc: 'Blistering speed, ruinous fuel burn, and it breaks constantly.', ic: 120, wt: 1.6, year: 1944, stats: { power: 3200, rel: -0.2, fuelMult: 3, rangeMult: 0.6 } },
  { id: 'RKT', name: 'Rocket Engine', desc: 'Minutes of furious speed and nothing afterwards.', ic: 80, wt: 0.9, year: 1943, stats: { power: 4200, rel: -0.25, fuelMult: 5, rangeMult: 0.2 } },
];

const ARMAMENT = [
  { id: 'NONE', name: 'No Armament', desc: 'A clean nose for a pure bomber.', ic: 0, wt: 0, year: 1936, stats: {} },
  { id: '4MG', name: '4× Machine Guns', desc: 'Light, cheap and useless against armor.', ic: 8, wt: 0.25, year: 1936, stats: { airAttack: 12, groundAttack: 6 } },
  { id: '8MG', name: '8× Machine Guns', desc: "A fighter's worth of lead for a bomber's defence.", ic: 14, wt: 0.4, year: 1937, stats: { airAttack: 20, groundAttack: 10, defense: 4 } },
  { id: '2C20', name: '2× 20mm Cannons', desc: 'The standard fighter gun from 1938 on.', ic: 20, wt: 0.5, year: 1938, stats: { airAttack: 30, groundAttack: 18 } },
  { id: '4C20', name: '4× 20mm Cannons', desc: 'A gun pod that shreds anything.', ic: 32, wt: 0.8, year: 1941, stats: { airAttack: 48, groundAttack: 28 } },
  { id: '37C', name: '37mm Cannon', desc: 'An anti-tank gun in the nose. Great against armor, awful against planes.', ic: 44, wt: 1, year: 1941, stats: { airAttack: 8, groundAttack: 45, tankBusting: true } },
];

const BOMBS = [
  { id: '0', name: 'No Bombs', desc: 'Nothing in the bay.', ic: 0, wt: 0, year: 1936, stats: {} },
  { id: '100', name: '100 kg Bombs', desc: 'A pinprick. Enough for a convoy or a truck.', ic: 10, wt: 0.4, year: 1936, stats: { groundAttack: 8, naval: 4, strategic: 1 } },
  { id: '500', name: '500 kg Bombs', desc: 'One bomb, one building.', ic: 24, wt: 1.2, year: 1937, stats: { groundAttack: 20, naval: 10, strategic: 4 } },
  { id: '1T', name: '1,000 kg Bombs', desc: 'Serious damage to a base.', ic: 44, wt: 2.2, year: 1939, stats: { groundAttack: 30, naval: 14, strategic: 10 } },
  { id: '2T', name: '2,000 kg Bombs', desc: 'Heavy stuff for a heavy plane.', ic: 80, wt: 4, year: 1941, stats: { groundAttack: 36, naval: 16, strategic: 22 } },
  { id: '4T', name: '4,000 kg Bombs', desc: 'Only a four-engine bomber can lift this.', ic: 140, wt: 7, year: 1943, stats: { groundAttack: 40, naval: 16, strategic: 45 } },
  { id: 'TRP', name: 'Torpedo', desc: 'A slow, low run against a capital ship.', ic: 30, wt: 1, year: 1936, stats: { naval: 30 }, torpedo: true },
];

const FUEL = [
  { id: 'DTK', name: 'Drop Tank', desc: 'Extra range you throw away when the fighting starts.', ic: 8, wt: 0.6, year: 1936, stats: { range: 300 } },
  { id: 'IFU', name: 'Internal Fuel Upgrade', desc: 'Permanent range, permanent drag.', ic: 16, wt: 1.2, year: 1939, stats: { range: 450, agility: -3 } },
];

const PROTECTION = [
  { id: 'PRT', name: 'Pilot Armor', desc: 'A steel plate behind the seat.', ic: 6, wt: 0.25, year: 1936, stats: { strength: 4 } },
  { id: 'SLF', name: 'Self-Sealing Tanks', desc: 'They leak instead of exploding.', ic: 14, wt: 0.5, year: 1940, stats: { strength: 6, rel: 0.03 } },
  { id: 'FUL', name: 'Full Protection', desc: 'Armor, sealed tanks and a fireproof bulkhead.', ic: 22, wt: 0.8, year: 1942, stats: { strength: 10, rel: 0.04 } },
];

const RADIO = [
  { id: 'RAD', name: 'Basic Radio', desc: 'Lets the flight talk to itself.', ic: 6, wt: 0.1, year: 1936, stats: { recon: 2 } },
  { id: 'ARAD', name: 'Advanced Radio', desc: 'Long range and hard to jam.', ic: 14, wt: 0.15, year: 1940, stats: { recon: 3, airAttackPct: 0.05 } },
];

export const PLANE_SLOTS = [
  { id: 'engine', label: 'Engine', required: true, options: ENGINE },
  { id: 'armament', label: 'Armament', required: true, options: ARMAMENT },
  { id: 'bombs', label: 'Bomb load', required: false, options: BOMBS },
  { id: 'fuel', label: 'Fuel', required: false, options: FUEL },
  { id: 'protection', label: 'Protection', required: false, options: PROTECTION },
  { id: 'radio', label: 'Radio', required: false, options: RADIO },
];

export const PLANE_PRESETS = [
  { name: 'Bf 109E', blurb: '1938 cannon fighter', year: 1938, frame: 'fighter', modules: { engine: '1100I', armament: '2C20', bombs: '0', fuel: null, protection: 'PRT', radio: 'RAD' } },
  { name: 'Fw 190A', blurb: 'Radial fighter, four cannons', year: 1941, frame: 'fighter', modules: { engine: '1400R', armament: '4C20', bombs: '0', fuel: null, protection: 'SLF', radio: 'RAD' } },
  { name: 'Bf 110C', blurb: 'Twin-engine heavy fighter', year: 1939, frame: 'heavyfighter', modules: { engine: '1100I', armament: '2C20', bombs: '0', fuel: 'DTK', protection: 'PRT', radio: 'RAD' } },
  { name: 'Il-2 Sturmovik', blurb: 'Armored tank-killer', year: 1941, frame: 'cas', modules: { engine: '1500I', armament: '37C', bombs: '500', fuel: null, protection: 'SLF', radio: 'RAD' } },
  { name: 'Ju 87 Stuka', blurb: 'Dive bomber', year: 1937, frame: 'cas', modules: { engine: '800I', armament: '4MG', bombs: '500', fuel: null, protection: 'PRT', radio: 'RAD' } },
  { name: 'B-17 Fortress', blurb: 'Four-engine heavy', year: 1941, frame: 'strat', modules: { engine: '1100I', armament: '8MG', bombs: '2T', fuel: 'IFU', protection: 'SLF', radio: 'RAD' } },
  { name: 'Ju 88', blurb: 'Fast tactical bomber', year: 1939, frame: 'tac', modules: { engine: '1100I', armament: '4MG', bombs: '1T', fuel: null, protection: 'PRT', radio: 'RAD' } },
  { name: 'Jet Interceptor', blurb: '1944 jet fighter', year: 1944, frame: 'fighter', modules: { engine: 'JET', armament: '4C20', bombs: '0', fuel: null, protection: 'SLF', radio: 'ARAD' } },
];
