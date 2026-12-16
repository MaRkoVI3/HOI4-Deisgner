// Division designer data: battalions, support companies, templates and terrain.
// Stats are per battalion with 1936 equipment. `growth` scales attack, defense,
// breakthrough, piercing and armor for later equipment years.

export const EQUIPMENT_YEARS = [1936, 1939, 1942, 1945];
// Multiplier applied to combat stats per equipment year.
export const YEAR_FACTOR = { 1936: 1, 1939: 1.3, 1942: 1.6, 1945: 1.9 };

// sa soft attack, ha hard attack, aa air attack, def defense, bt breakthrough,
// armor, pierce, hard (hardness 0-1), hp, org, speed km/h, width, mp manpower,
// ic production cost, supply, fuel, recon, tags (used by doctrine & advisor)
export const BATTALIONS = [
  // Infantry
  { id: 'INF', group: 'Infantry', name: 'Infantry', width: 2, desc: 'Cheap, tough line infantry. The backbone of every army.',
    sa: 6, ha: 1, aa: 0, def: 20, bt: 3, armor: 0, pierce: 4, hard: 0, hp: 25, org: 60, speed: 4, mp: 1000, ic: 58, supply: 0.07, fuel: 0, tags: ['infantry'] },
  { id: 'MTN', group: 'Infantry', name: 'Mountaineers', width: 2, desc: 'Elite infantry with bonuses in mountains and hills.',
    sa: 7, ha: 1, aa: 0, def: 24, bt: 4, armor: 0, pierce: 4, hard: 0, hp: 20, org: 70, speed: 4, mp: 1000, ic: 72, supply: 0.08, fuel: 0, tags: ['infantry', 'special'], terrain: { mountain: 0.25, hills: 0.15 } },
  { id: 'MAR', group: 'Infantry', name: 'Marines', width: 2, desc: 'Elite infantry for naval invasions and river crossings.',
    sa: 7, ha: 1, aa: 0, def: 22, bt: 4, armor: 0, pierce: 4, hard: 0, hp: 20, org: 70, speed: 4, mp: 1000, ic: 72, supply: 0.08, fuel: 0, tags: ['infantry', 'special'], river: 0.5, terrain: { marsh: 0.2 } },
  { id: 'PAR', group: 'Infantry', name: 'Paratroopers', width: 2, desc: 'Elite infantry that can drop behind enemy lines.',
    sa: 7, ha: 1, aa: 0, def: 22, bt: 4, armor: 0, pierce: 4, hard: 0, hp: 20, org: 70, speed: 4, mp: 1000, ic: 72, supply: 0.08, fuel: 0, tags: ['infantry', 'special'] },
  { id: 'CAV', group: 'Infantry', name: 'Cavalry', width: 2, desc: 'Fast, high-organization horse units. Good for garrison and anti-partisan work.',
    sa: 5, ha: 1, aa: 0, def: 18, bt: 4, armor: 0, pierce: 4, hard: 0, hp: 25, org: 70, speed: 6, mp: 1000, ic: 66, supply: 0.1, fuel: 0, tags: ['infantry'], suppression: 1.5 },
  // Mobile
  { id: 'MOT', group: 'Mobile', name: 'Motorized', width: 2, desc: 'Infantry in trucks. Fast but fuel-hungry.',
    sa: 6, ha: 1, aa: 0, def: 20, bt: 4, armor: 0, pierce: 4, hard: 0.1, hp: 25, org: 60, speed: 12, mp: 1200, ic: 135, supply: 0.12, fuel: 1.2, tags: ['infantry', 'mobile'] },
  { id: 'MEC', group: 'Mobile', name: 'Mechanized', width: 2, desc: 'Infantry in armored carriers. Adds hardness and armor.',
    sa: 8, ha: 3, aa: 1, def: 26, bt: 10, armor: 8, pierce: 12, hard: 0.6, hp: 30, org: 60, speed: 12, mp: 1100, ic: 220, supply: 0.16, fuel: 1.8, tags: ['infantry', 'mobile', 'armor'] },
  // Armor
  { id: 'LT', group: 'Armor', name: 'Light Tanks', width: 2, desc: 'Fast, cheap tanks. Good breakthrough, weak armor.',
    sa: 10, ha: 5, aa: 0, def: 4, bt: 26, armor: 12, pierce: 20, hard: 0.8, hp: 2, org: 10, speed: 10, mp: 500, ic: 240, supply: 0.28, fuel: 2.4, tags: ['armor', 'tank'] },
  { id: 'MT', group: 'Armor', name: 'Medium Tanks', width: 2, desc: 'The all-rounder tank. Strong armor and breakthrough.',
    sa: 14, ha: 11, aa: 0, def: 5, bt: 36, armor: 35, pierce: 45, hard: 0.9, hp: 2, org: 10, speed: 8, mp: 500, ic: 400, supply: 0.32, fuel: 3, tags: ['armor', 'tank'] },
  { id: 'HT', group: 'Armor', name: 'Heavy Tanks', width: 2, desc: 'Slow, expensive steel walls with huge armor.',
    sa: 16, ha: 15, aa: 0, def: 8, bt: 40, armor: 70, pierce: 70, hard: 0.95, hp: 2, org: 10, speed: 4, mp: 500, ic: 620, supply: 0.45, fuel: 4, tags: ['armor', 'tank'] },
  { id: 'SPG', group: 'Armor', name: 'Self-Propelled Artillery', width: 3, desc: 'Artillery on a tank chassis. Massive soft attack for armored divisions.',
    sa: 30, ha: 3, aa: 0, def: 4, bt: 8, armor: 18, pierce: 20, hard: 0.85, hp: 2, org: 10, speed: 8, mp: 500, ic: 360, supply: 0.3, fuel: 2.6, tags: ['armor', 'artillery'] },
  { id: 'TD', group: 'Armor', name: 'Tank Destroyers', width: 2, desc: 'Turretless hunters. Huge hard attack and piercing.',
    sa: 6, ha: 20, aa: 0, def: 6, bt: 6, armor: 30, pierce: 80, hard: 0.9, hp: 2, org: 10, speed: 7, mp: 500, ic: 330, supply: 0.28, fuel: 2.6, tags: ['armor'] },
  // Combat support
  { id: 'ART', group: 'Combat support', name: 'Artillery', width: 3, desc: 'Towed guns. The cheapest way to add soft attack.',
    sa: 22, ha: 1.5, aa: 0, def: 10, bt: 6, armor: 0, pierce: 5, hard: 0, hp: 0.6, org: 0, speed: 4, mp: 500, ic: 96, supply: 0.2, fuel: 0, tags: ['artillery'] },
  { id: 'RKT', group: 'Combat support', name: 'Rocket Artillery', width: 3, desc: 'Even more soft attack and breakthrough than guns.',
    sa: 28, ha: 2, aa: 0, def: 8, bt: 14, armor: 0, pierce: 5, hard: 0, hp: 0.6, org: 0, speed: 4, mp: 500, ic: 120, supply: 0.25, fuel: 0, tags: ['artillery'] },
  { id: 'AT', group: 'Combat support', name: 'Anti-Tank', width: 1, desc: 'Raises piercing so you can hurt enemy tanks.',
    sa: 2, ha: 15, aa: 0, def: 4, bt: 1, armor: 0, pierce: 50, hard: 0, hp: 0.6, org: 0, speed: 4, mp: 500, ic: 60, supply: 0.1, fuel: 0, tags: [] },
  { id: 'AA', group: 'Combat support', name: 'Anti-Air', width: 1, desc: 'Shoots down planes and reduces enemy air superiority.',
    sa: 3, ha: 6, aa: 18, def: 4, bt: 1, armor: 0, pierce: 20, hard: 0, hp: 0.6, org: 0, speed: 4, mp: 500, ic: 55, supply: 0.1, fuel: 0, tags: [] },
];

export const SUPPORT = [
  { id: 'ENG', name: 'Engineers', desc: 'Better entrenchment, river crossing and fort attack.',
    sa: 2, ha: 0, aa: 0, def: 10, bt: 1, hp: 5, org: 20, mp: 300, ic: 25, supply: 0.02, effects: ['+25% entrenchment', '+River crossing & fort attack'], entrench: 0.25, river: 0.25, fort: 0.15 },
  { id: 'REC', name: 'Recon', desc: 'Raises recon so you win more tactics.',
    sa: 1, ha: 0, aa: 0, def: 2, bt: 2, hp: 2, org: 20, mp: 200, ic: 18, supply: 0.02, speedFloor: 4, effects: ['+Recon (tactic choice)'], recon: 2 },
  { id: 'ART', name: 'Support Artillery', desc: 'A width-free artillery company.',
    sa: 13, ha: 1, aa: 0, def: 5, bt: 3, hp: 0.2, org: 0, mp: 300, ic: 48, supply: 0.08, tags: ['artillery'] },
  { id: 'RKT', name: 'Support Rocket Art.', desc: 'A width-free rocket artillery company.',
    sa: 16, ha: 1, aa: 0, def: 4, bt: 7, hp: 0.2, org: 0, mp: 300, ic: 60, supply: 0.1, tags: ['artillery'] },
  { id: 'AA', name: 'Support Anti-Air', desc: 'Width-free air defense.',
    sa: 2, ha: 3, aa: 10, def: 2, bt: 0.5, hp: 0.2, org: 0, mp: 300, ic: 30, supply: 0.04, pierce: 15 },
  { id: 'AT', name: 'Support Anti-Tank', desc: 'Width-free piercing boost.',
    sa: 1, ha: 8, aa: 0, def: 2, bt: 0.5, hp: 0.2, org: 0, mp: 300, ic: 32, supply: 0.04, pierce: 40 },
  { id: 'LOG', name: 'Logistics', desc: "Cuts the division's supply use.",
    sa: 0, ha: 0, aa: 0, def: 1, bt: 0, hp: 0.2, org: 10, mp: 300, ic: 20, supply: 0, effects: ['-10% supply use'], supplyMod: -0.1 },
  { id: 'MNT', name: 'Maintenance', desc: 'Repairs and captures more equipment.',
    sa: 0, ha: 0, aa: 0, def: 1, bt: 0, hp: 0.2, org: 10, mp: 300, ic: 26, supply: 0.01, effects: ['+Reliability & equipment capture'] },
  { id: 'SIG', name: 'Signal', desc: 'Better initiative and reinforcement.',
    sa: 0, ha: 0, aa: 0, def: 1, bt: 0, hp: 0.2, org: 10, mp: 200, ic: 22, supply: 0.01, effects: ['+Initiative & reinforce chance'], initiative: 0.15 },
  { id: 'HOS', name: 'Field Hospital', desc: 'Saves manpower and experience on losses.',
    sa: 0, ha: 0, aa: 0, def: 1, bt: 0, hp: 0.2, org: 10, mp: 300, ic: 18, supply: 0.01, effects: ['-30% manpower losses'], casualtyMod: -0.3 },
  { id: 'MP', name: 'Military Police', desc: 'Suppresses resistance in occupied land.',
    sa: 0, ha: 0, aa: 0, def: 2, bt: 0, hp: 0.5, org: 10, mp: 500, ic: 12, supply: 0.01, effects: ['+Suppression'], suppression: 1 },
];

export const TERRAIN = [
  { id: 'plains', name: 'Plains', width: 70, attack: 1.0 },
  { id: 'desert', name: 'Desert', width: 75, attack: 1.0 },
  { id: 'forest', name: 'Forest', width: 60, attack: 0.85 },
  { id: 'hills', name: 'Hills', width: 60, attack: 0.75 },
  { id: 'jungle', name: 'Jungle', width: 60, attack: 0.7 },
  { id: 'marsh', name: 'Marsh', width: 50, attack: 0.6 },
  { id: 'mountain', name: 'Mountain', width: 50, attack: 0.5 },
  { id: 'urban', name: 'Urban', width: 96, attack: 0.7 },
];

const grid = (cols) => {
  // cols: array of up to 5 arrays of battalion ids (top to bottom)
  const g = Array.from({ length: 5 }, () => Array(5).fill(null));
  cols.forEach((col, c) => col.forEach((id, r) => { g[c][r] = id; }));
  return g;
};

export const DIVISION_TEMPLATES = [
  { name: '7/2 Infantry', blurb: 'Classic 1936 line holder', year: 1936,
    support: ['ENG', 'REC', null, null, null],
    grid: grid([['INF', 'INF', 'INF', 'INF', 'INF'], ['INF', 'INF'], ['ART', 'ART']]) },
  { name: '10/0 Defensive', blurb: 'Cheap 20-width wall', year: 1936,
    support: ['ENG', 'ART', null, null, null],
    grid: grid([['INF', 'INF', 'INF', 'INF', 'INF'], ['INF', 'INF', 'INF', 'INF', 'INF']]) },
  { name: '14/4 Assault', blurb: '40-width attacking infantry', year: 1939,
    support: ['ENG', 'REC', 'ART', 'AA', 'LOG'],
    grid: grid([['INF', 'INF', 'INF', 'INF', 'INF'], ['INF', 'INF', 'INF', 'INF', 'INF'], ['INF', 'INF', 'INF', 'INF'], ['ART', 'ART', 'ART', 'ART']]) },
  { name: 'Panzer 30w', blurb: 'Medium tank breakthrough', year: 1939,
    support: ['ENG', 'REC', 'AA', 'LOG', 'MNT'],
    grid: grid([['MT', 'MT', 'MT', 'MT', 'MT'], ['MT', 'MT'], ['MOT', 'MOT', 'MOT', 'MOT'], ['SPG']]) },
  { name: 'Space Marines', blurb: 'Hard, high-org mech + armor', year: 1942,
    support: ['ENG', 'REC', 'AA', 'LOG', 'MNT'],
    grid: grid([['MEC', 'MEC', 'MEC', 'MEC', 'MEC'], ['MEC', 'MEC', 'MEC', 'MEC', 'MEC'], ['MT', 'MT', 'MT', 'MT'], ['SPG', 'SPG']]) },
  { name: 'Mountain 15w', blurb: 'Hills & mountain fighters', year: 1939,
    support: ['ENG', 'REC', 'ART', null, null],
    grid: grid([['MTN', 'MTN', 'MTN', 'MTN', 'MTN'], ['MTN', 'MTN']]) },
  { name: 'Garrison', blurb: 'Occupation duty', year: 1936,
    support: ['MP', null, null, null, null],
    grid: grid([['CAV', 'CAV', 'CAV', 'CAV', 'CAV']]) },
];

export const battalionById = (id) => BATTALIONS.find((b) => b.id === id);
export const supportById = (id) => SUPPORT.find((s) => s.id === id);
