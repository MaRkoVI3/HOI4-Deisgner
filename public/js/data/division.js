// Division designer data. Battalions and support companies are the game's own
// sub-units (public/js/data/hoi4/units.js); this file groups them for the
// picker and holds terrain and example templates.

import { SUB_UNITS } from './game.js';

export const EQUIPMENT_YEARS = [1936, 1939, 1942, 1945];

const LINE_GROUPS = {
  infantry: 'Infantry', mobile: 'Mobile', armor: 'Armor', combat_support: 'Combat support',
  mobile_combat_support: 'Motorized support', armor_combat_support: 'Armored support', support: 'Special',
};
const HIDDEN = /^(hq_|fake_intel|mothership)|railway_gun/;
const isLand = (u) => u.group && u.need && !HIDDEN.test(u.id);
const isSupport = (u) => (u.categories ?? []).includes('category_support_battalions') || u.combat_width === 0;

const entry = (u, group) => ({ id: u.id, name: u.name, group, year: u.year ?? 1918, width: u.combat_width ?? 0, desc: u.desc ?? '', unit: u });

export const BATTALIONS = Object.values(SUB_UNITS)
  .filter((u) => isLand(u) && !isSupport(u) && LINE_GROUPS[u.group])
  .map((u) => entry(u, LINE_GROUPS[u.group]))
  .sort((a, b) => Object.values(LINE_GROUPS).indexOf(a.group) - Object.values(LINE_GROUPS).indexOf(b.group) || a.year - b.year || a.name.localeCompare(b.name));

export const SUPPORT = Object.values(SUB_UNITS)
  .filter((u) => isLand(u) && isSupport(u))
  .map((u) => entry(u, 'Support'))
  .sort((a, b) => a.year - b.year || a.name.localeCompare(b.name));

export const BATTALION_GROUPS = [...new Set(BATTALIONS.map((b) => b.group))];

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
  // cols: up to 5 arrays of sub-unit ids (top to bottom)
  const g = Array.from({ length: 5 }, () => Array(5).fill(null));
  cols.forEach((col, c) => col.forEach((id, r) => { g[c][r] = id; }));
  return g;
};
const rep = (id, n) => Array(n).fill(id);

export const DIVISION_TEMPLATES = [
  { name: '7/2 Infantry', blurb: 'Classic 1936 line holder', year: 1936,
    support: ['engineer', 'recon', null, null, null],
    grid: grid([rep('infantry', 5), rep('infantry', 2), rep('artillery_brigade', 2)]) },
  { name: '10/0 Defensive', blurb: 'Cheap 20-width wall', year: 1936,
    support: ['engineer', 'artillery', null, null, null],
    grid: grid([rep('infantry', 5), rep('infantry', 5)]) },
  { name: '14/4 Assault', blurb: '40-width attacking infantry', year: 1939,
    support: ['engineer', 'recon', 'artillery', 'anti_air', 'logistics_company'],
    grid: grid([rep('infantry', 5), rep('infantry', 5), rep('infantry', 4), rep('artillery_brigade', 4)]) },
  { name: 'Panzer 30w', blurb: 'Medium tank breakthrough', year: 1939,
    support: ['engineer', 'recon', 'anti_air', 'logistics_company', 'maintenance_company'],
    grid: grid([rep('medium_armor', 5), rep('medium_armor', 2), rep('motorized', 4), ['medium_sp_artillery_brigade']]) },
  { name: 'Space Marines', blurb: 'Hard, high-org mech + armor', year: 1942,
    support: ['engineer', 'recon', 'anti_air', 'logistics_company', 'maintenance_company'],
    grid: grid([rep('mechanized', 5), rep('mechanized', 5), rep('medium_armor', 4), rep('medium_sp_artillery_brigade', 2)]) },
  { name: 'Mountain 15w', blurb: 'Hills & mountain fighters', year: 1939,
    support: ['engineer', 'recon', 'artillery', null, null],
    grid: grid([rep('mountaineers', 5), rep('mountaineers', 2)]) },
  { name: 'Garrison', blurb: 'Occupation duty', year: 1936,
    support: ['military_police', null, null, null, null],
    grid: grid([rep('cavalry', 5)]) },
];

const byId = new Map([...BATTALIONS, ...SUPPORT].map((b) => [b.id, b]));
export const battalionById = (id) => { const b = byId.get(id); return b && b.group !== 'Support' ? b : undefined; };
export const supportById = (id) => { const b = byId.get(id); return b && b.group === 'Support' ? b : undefined; };
