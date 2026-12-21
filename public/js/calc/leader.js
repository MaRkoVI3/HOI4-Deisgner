// Generals and unit experience for the battle simulator.
//
// A corps commander's attack and defense skills and land traits come from the
// game files (common/unit_leader, imported into data/hoi4/combat.js). Only the
// trait modifiers that matter in a single battle are used: attack and defense,
// per terrain, river and fort attack, per unit type, breakthrough, dig-in,
// planning and out-of-supply. Experience is not scripted in the game; its
// bonus here scales EXPERIENCE_COMBAT_FACTOR by how far the division is
// through the game's experience levels (UNIT_EXP_LEVELS 0.1/0.3/0.75/0.9).

import { LEADER_SKILLS, LEADER_TRAITS, COMBAT_DEFINES as D, SUB_UNITS } from '../data/game.js';

export const EXPERIENCE_LEVELS = [
  { id: 'green', name: 'Green', xp: 0.05 },
  { id: 'trained', name: 'Trained', xp: 0.2 },
  { id: 'regular', name: 'Regular', xp: 0.5 },
  { id: 'seasoned', name: 'Seasoned', xp: 0.82 },
  { id: 'elite', name: 'Elite', xp: 1 },
];

/** Attack and defense bonus from a division's experience level. */
export function experienceBonus(level) {
  const l = EXPERIENCE_LEVELS.find((x) => x.id === level) ?? EXPERIENCE_LEVELS[1];
  return D.EXPERIENCE_COMBAT_FACTOR * l.xp;
}

// Unit categories that trait modifiers name, matched to sub-unit types.
const CATEGORIES = {
  armor: ['armor'], infantry: ['infantry'], cavalry: ['cavalry'], motorized: ['motorized'],
  mechanized: ['mechanized'], artillery: ['artillery'], irregular_infantry: ['irregular_infantry'], militia: ['militia'],
};
const CATEGORY_KEYS = Object.keys(CATEGORIES);
const TERRAIN_IDS = ['plains', 'desert', 'forest', 'hills', 'jungle', 'marsh', 'mountain', 'urban'];

/** Traits a corps commander can have that change a battle, for pickers. */
export function combatTraits() {
  return Object.values(LEADER_TRAITS)
    .filter((t) => t.type !== 'field_marshal' || t.modifier.defence || t.modifier.offence)
    .filter((t) => Object.keys(leaderModifiers({ traits: [t.id] }).describe).length || t.attackSkill || t.defenseSkill)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Total combat modifiers of a general: { attack, defense, breakthrough, terrain: { id: { attack, defence } },
 * river, fort, category: { armor: { attack, defence } }, maxDigIn, planning, outOfSupply, describe }.
 */
export function leaderModifiers(leader = {}) {
  const traits = (leader.traits ?? []).map((id) => LEADER_TRAITS[id]).filter(Boolean);
  const atkLvl = Math.max(0, Math.min(10, (leader.attack ?? 0) + traits.reduce((a, t) => a + (t.attackSkill ?? 0), 0)));
  const defLvl = Math.max(0, Math.min(10, (leader.defense ?? 0) + traits.reduce((a, t) => a + (t.defenseSkill ?? 0), 0)));
  const out = {
    attack: LEADER_SKILLS.attack?.[atkLvl]?.offence ?? 0,
    defense: LEADER_SKILLS.defense?.[defLvl]?.defence ?? 0,
    breakthrough: 0, terrain: {}, river: 0, fort: 0, category: {}, maxDigIn: 0, planning: 0, outOfSupply: 0,
    attackLevel: atkLvl, defenseLevel: defLvl, describe: {},
  };
  const add = (key, v, label) => { if (v) out.describe[label] = (out.describe[label] ?? 0) + v; return v; };
  for (const t of traits) {
    for (const [k, v] of Object.entries(t.modifier)) {
      if (TERRAIN_IDS.includes(k) && v && typeof v === 'object') {
        const cur = out.terrain[k] ?? { attack: 0, defence: 0 };
        cur.attack += add(k, v.attack ?? 0, `Attack in ${k}`);
        cur.defence += add(k, v.defence ?? 0, `Defense in ${k}`);
        out.terrain[k] = cur;
      } else if (k === 'river' && typeof v === 'object') out.river += add(k, v.attack ?? 0, 'River crossing attack');
      else if (k === 'fort' && typeof v === 'object') out.fort += add(k, v.attack ?? 0, 'Attack against forts');
      else if (k === 'offence') out.attack += add(k, v, 'Attack');
      else if (k === 'defence') out.defense += add(k, v, 'Defense');
      else if (k === 'breakthrough_factor') out.breakthrough += add(k, v, 'Breakthrough');
      else if (k === 'max_dig_in') out.maxDigIn += add(k, v, 'Max entrenchment');
      else if (k === 'max_dig_in_factor') out.maxDigIn += add(k, v * D.UNIT_DIGIN_CAP, 'Max entrenchment');
      else if (k === 'max_planning') out.planning += add(k, v, 'Max planning');
      else if (k === 'out_of_supply_factor') out.outOfSupply += add(k, v, 'Out-of-supply penalty');
      else {
        const m = k.match(/^(?:modifier_army_sub_unit_|army_)?([a-z_]+?)_(attack|defence)_factor$/);
        if (m && CATEGORY_KEYS.includes(m[1])) {
          const cur = out.category[m[1]] ?? { attack: 0, defence: 0 };
          cur[m[2]] += add(k, v, `${m[1].replace(/_/g, ' ')} ${m[2] === 'attack' ? 'attack' : 'defense'}`);
          out.category[m[1]] = cur;
        }
      }
    }
  }
  return out;
}

/** Share of a division's battalions in each trait category (0..1). */
export function categoryShares(division) {
  const bats = division?.battalions ?? [];
  const out = {};
  if (!bats.length) return out;
  for (const [cat, types] of Object.entries(CATEGORIES)) {
    const n = bats.filter((b) => {
      const u = SUB_UNITS[b.id];
      const t = u?.type ?? [];
      return types.some((x) => t.includes(x) || u?.categories?.includes?.(`category_${x}`) || b.id === x);
    }).length;
    if (n) out[cat] = n / bats.length;
  }
  return out;
}

/** A general's attack and defense multipliers for one division on a battlefield. */
export function leaderBonusFor(mods, division, { terrain, attacking, river, fort }) {
  const shares = categoryShares(division);
  let attack = mods.attack;
  let defense = mods.defense;
  for (const [cat, share] of Object.entries(shares)) {
    attack += (mods.category[cat]?.attack ?? 0) * share;
    defense += (mods.category[cat]?.defence ?? 0) * share;
  }
  const t = mods.terrain[terrain];
  if (t) { attack += t.attack; defense += t.defence; }
  if (attacking && river) attack += mods.river;
  if (attacking && fort > 0) attack += mods.fort;
  return { attack, defense, breakthrough: mods.breakthrough };
}
