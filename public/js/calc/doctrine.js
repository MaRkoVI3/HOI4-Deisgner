// The game's doctrine system (1.20): per folder one grand doctrine, per track one
// subdoctrine, and mastery that unlocks the subdoctrine's rewards in order.
// A grand doctrine's milestone for a track unlocks once that track's
// subdoctrine is fully mastered. Pure functions over a plain state object:
//
//   { v: 2, grand: { land: id, … }, sub: { trackId: id|null }, mastery: { subId: n } }

import { DOCTRINE_FOLDERS, DOCTRINE_TRACKS, GRAND_DOCTRINES, SUBDOCTRINES, SUB_UNITS } from '../data/game.js';
import { LEGACY_DOCTRINES } from '../data/legacy.js';

export const FOLDERS = Object.values(DOCTRINE_FOLDERS);
/** Folders whose effects reach land divisions. */
export const DIVISION_FOLDERS = ['land', 'special_forces'];

const visible = (s) => !s.hiddenWithDlc;
export const grandsOf = (folder) => Object.values(GRAND_DOCTRINES).filter((g) => g.folder === folder);
export const tracksOf = (folder) => grandsOf(folder)[0]?.tracks ?? [];
export const trackById = (id) => DOCTRINE_TRACKS[id] ?? { id, name: id };
export const subsForTrack = (track) => Object.values(SUBDOCTRINES).filter((s) => visible(s) && (s.tracks ?? [s.track]).includes(track));
export const grandById = (id) => GRAND_DOCTRINES[id];
export const subById = (id) => SUBDOCTRINES[id];

export function defaultDoctrineState() {
  const grand = {};
  const sub = {};
  for (const f of FOLDERS) {
    grand[f.id] = grandsOf(f.id)[0]?.id ?? null;
    for (const t of tracksOf(f.id)) sub[t] = null;
  }
  grand.land = 'new_mobile_warfare';
  return { v: 2, grand, sub, mastery: {} };
}

/** Clean a stored state; turns the old site's `{ active, research }` into the new shape. */
export function normalizeDoctrine(s) {
  const out = defaultDoctrineState();
  if (!s || typeof s !== 'object') return out;
  if (s.v !== 2) {
    // Old site: one land doctrine with researched tier options.
    const grand = LEGACY_DOCTRINES[s.active];
    if (GRAND_DOCTRINES[grand]) out.grand.land = grand;
    for (const id of (s.research?.[s.active] ?? []).map((o) => LEGACY_DOCTRINES[o])) {
      const sd = SUBDOCTRINES[id];
      if (!sd || !visible(sd) || GRAND_DOCTRINES[id]) continue;
      const track = (sd.tracks ?? [sd.track]).find((t) => out.sub[t] === null);
      if (track) out.sub[track] = id;
    }
    return out;
  }
  for (const f of FOLDERS) if (GRAND_DOCTRINES[s.grand?.[f.id]]?.folder === f.id) out.grand[f.id] = s.grand[f.id];
  const used = new Set();
  for (const t of Object.keys(out.sub)) {
    const id = s.sub?.[t];
    if (id && !used.has(id) && subsForTrack(t).some((x) => x.id === id)) { out.sub[t] = id; used.add(id); }
  }
  for (const id of used) {
    const n = Math.floor(Number(s.mastery?.[id]) || 0);
    if (n > 0) out.mastery[id] = Math.min(n, SUBDOCTRINES[id].rewards.length);
  }
  return out;
}

export const setGrand = (state, folder, id) => ({ ...state, grand: { ...state.grand, [folder]: id } });

/** Pick a subdoctrine for a track (picking the current one clears it). A subdoctrine sits in one track at a time. */
export function setSub(state, track, id) {
  const sub = { ...state.sub };
  const next = sub[track] === id ? null : id;
  for (const t of Object.keys(sub)) if (sub[t] === next) sub[t] = null;
  sub[track] = next;
  return { ...state, sub };
}

export function setMastery(state, subId, n) {
  const max = SUBDOCTRINES[subId]?.rewards.length ?? 0;
  return { ...state, mastery: { ...state.mastery, [subId]: Math.max(0, Math.min(max, n)) } };
}

const isMastered = (state, id) => (state.mastery?.[id] ?? 0) >= (SUBDOCTRINES[id]?.rewards.length ?? Infinity);

/**
 * Every effect that is active, as { source, name, kind, modifiers, units, tactics }.
 * `folders` limits which folders count (default: all).
 */
export function activeEffects(state, folders = FOLDERS.map((f) => f.id)) {
  const out = [];
  const push = (kind, name, e) => out.push({ kind, name, modifiers: e.modifiers ?? {}, units: e.units ?? {}, tactics: e.tactics ?? [] });
  for (const folder of folders) {
    const g = GRAND_DOCTRINES[state.grand?.[folder]];
    if (!g) continue;
    push('grand', g.name, g);
    for (const track of g.tracks ?? []) {
      const id = state.sub?.[track];
      const sd = SUBDOCTRINES[id];
      if (!sd) continue;
      push('sub', sd.name, sd);
      sd.rewards.slice(0, state.mastery?.[id] ?? 0).forEach((r) => push('reward', `${sd.name}: ${r.name}`, r));
      const m = g.milestones?.find((x) => x.track === track);
      if (m && isMastered(state, id)) push('milestone', `${g.name}: ${trackById(track).name} milestone`, m);
    }
  }
  return out;
}

const add = (into, obj) => { for (const [k, v] of Object.entries(obj ?? {})) if (typeof v === 'number') into[k] = (into[k] ?? 0) + v; return into; };

/** Stat modifiers that apply to a sub-unit (by its id or any of its categories). */
export function unitModifiers(effects, unit) {
  const keys = new Set([unit.id, ...(unit.categories ?? [])]);
  const out = {};
  for (const e of effects) for (const [k, stats] of Object.entries(e.units)) if (keys.has(k)) add(out, stats);
  return out;
}

/**
 * Doctrine totals for the designers and the battle simulator:
 * `effects` (for unitModifiers), summed country `modifiers`, the `units` table
 * and `bonus`, the keys the battle simulator reads.
 */
export function doctrineTotals(state, folders = DIVISION_FOLDERS) {
  const effects = activeEffects(state, folders);
  const modifiers = {};
  const units = {};
  const tactics = [];
  for (const e of effects) {
    add(modifiers, e.modifiers);
    for (const [k, stats] of Object.entries(e.units)) units[k] = add(units[k] ?? {}, stats);
    tactics.push(...e.tactics);
  }
  const bonus = {
    planningSpeed: Math.round((modifiers.planning_speed ?? 0) * 100),
    maxEntrenchment: (modifiers.max_dig_in ?? 0) + 5 * (modifiers.max_dig_in_factor ?? 0),
    reinforce: Math.round((modifiers.land_reinforce_rate ?? 0) * 100),
    coordination: Math.round((modifiers.coordination_bonus ?? 0) * 100),
  };
  for (const k of Object.keys(bonus)) if (!bonus[k]) delete bonus[k];
  const grand = GRAND_DOCTRINES[state.grand?.land];
  const tracks = grand?.tracks ?? [];
  return {
    grand, effects, modifiers, units, tactics: [...new Set(tactics)], bonus,
    picked: tracks.filter((t) => state.sub?.[t]).length, total: tracks.length,
    unitMods: (unit) => unitModifiers(effects, unit),
  };
}

// ---------------------------------------------------------------- text

const STAT_NAMES = {
  soft_attack: 'Soft attack', hard_attack: 'Hard attack', air_attack: 'Air attack', defense: 'Defense', breakthrough: 'Breakthrough',
  ap_attack: 'Piercing', max_organisation: 'Organization', default_morale: 'Org recovery', maximum_speed: 'Speed',
  supply_consumption: 'Supply use', entrenchment: 'Entrenchment', combat_width: 'Combat width', recon: 'Recon', reliability: 'Reliability',
  initiative: 'Initiative', casualty_trickleback: 'Casualties returned', max_strength: 'Strength', max_strength_factor: 'Strength',
  equipment_capture_factor: 'Equipment capture', suppression_factor: 'Suppression', experience_loss_factor: 'Experience loss',
  planning_speed: 'Planning speed', army_speed_factor: 'Division speed', land_reinforce_rate: 'Reinforce rate', max_planning: 'Max planning',
  supply_consumption_factor: 'Supply use', org_loss_when_moving: 'Org loss when moving', max_dig_in: 'Max entrenchment', max_dig_in_factor: 'Max entrenchment',
  dig_in_speed_factor: 'Entrenchment speed', coordination_bonus: 'Coordination', command_power_gain: 'Command power gain', max_command_power: 'Max command power',
  out_of_supply_factor: 'Out of supply penalty', no_supply_grace: 'No supply grace (h)', additional_brigade_column_size: 'Brigade columns',
  planning_decay_rate_factor: 'Planning decay', mastery: 'Mastery gain', land_night_attack: 'Night attack', army_morale: 'Army morale',
  air_defence: 'Air defense', mobilization_speed: 'Mobilization speed', conscription: 'Recruitable population',
};
// Flat values (not percentages).
const FLAT = new Set(['max_organisation', 'entrenchment', 'combat_width', 'recon', 'max_dig_in', 'no_supply_grace', 'additional_brigade_column_size', 'max_command_power', 'special_forces_cap', 'naval_invasion_plan_cap', 'naval_invasion_division_cap', 'special_forces_no_supply_grace', 'extra_marine_supply_grace', 'extra_paratrooper_supply_grace', 'send_volunteer_divisions_required']);
// Lower is better.
const NEG_GOOD = /(supply_consumption|org_loss|decay|out_of_supply|cost_factor|training_time|experience_loss|penalty|weight_factor|casualties)/;

const titleCase = (s) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
export const statName = (k) => STAT_NAMES[k] ?? titleCase(k.replace(/_factor$/, ''));
export function targetName(k) {
  if (SUB_UNITS[k]) return SUB_UNITS[k].name;
  if (k === 'category_army') return 'All land units';
  return titleCase(k.replace(/^category_/, '').replace(/_and_/g, ' & '));
}
export const tacticName = (t) => titleCase(t.replace(/^tactic_/, ''));

/** "+15%" / "+10" text and whether it helps. */
export function formatValue(k, v) {
  const flat = FLAT.has(k);
  const n = flat ? Math.round(v * 100) / 100 : Math.round(v * 1000) / 10;
  const good = NEG_GOOD.test(k) ? v < 0 : v > 0;
  return { text: `${v > 0 ? '+' : ''}${n}${flat ? '' : '%'}`, good };
}

/** One effect as lines of text: "Soft attack +10% (Artillery)". */
export function effectLines(e) {
  const out = [];
  for (const [k, v] of Object.entries(e.modifiers ?? {})) { const f = formatValue(k, v); out.push({ text: `${statName(k)} ${f.text}`, good: f.good }); }
  for (const [target, stats] of Object.entries(e.units ?? {})) {
    for (const [k, v] of Object.entries(stats)) { const f = formatValue(k, v); out.push({ text: `${statName(k)} ${f.text} · ${targetName(target)}`, good: f.good }); }
  }
  for (const t of e.tactics ?? []) out.push({ text: `Tactic: ${tacticName(t)}`, good: true });
  return out;
}

/** Short one-line summary of the land doctrine for the doctrine bar. */
export function doctrineSummary(totals, max = 8) {
  const lines = [];
  for (const [k, v] of Object.entries(totals.modifiers)) if (STAT_NAMES[k]) lines.push(`${statName(k)} ${formatValue(k, v).text}`);
  for (const [target, stats] of Object.entries(totals.units)) {
    for (const [k, v] of Object.entries(stats)) lines.push(`${statName(k)} ${formatValue(k, v).text} (${targetName(target)})`);
  }
  return lines.slice(0, max).join(' · ') + (lines.length > max ? ` · +${lines.length - max} more` : '');
}
