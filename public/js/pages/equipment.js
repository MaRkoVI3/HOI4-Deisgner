// Shared page for the tank, plane and ship designers. Frames, slots, modules,
// upgrades and stats all come from the game (see public/js/calc/designer.js).

import { h, clear, icon, openPicker, statGroups, pinnedValues, adviceList, toast, fmt } from '../ui.js';
import * as ds from '../calc/designer.js';
import { EQUIPMENT, MODULES, equipmentStats } from '../data/game.js';
import { PRESETS, DESIGN_YEARS } from '../data/presets.js';
import { upgradeLegacyDesign } from '../data/legacy.js';
import { sidebar, toolbar, yearPicker, consumeShare } from '../components.js';
import * as store from '../store.js';
import { gameIcon } from '../gameicons.js';

// Display names for game stat keys.
export const STAT_LABELS = {
  soft_attack: 'Soft attack', hard_attack: 'Hard attack', ap_attack: 'Piercing', air_attack: 'Air attack', breakthrough: 'Breakthrough',
  defense: 'Defense', armor_value: 'Armor', hardness: 'Hardness', maximum_speed: 'Max speed', fuel_consumption: 'Fuel use',
  build_cost_ic: 'Production cost', reliability: 'Reliability', manpower: 'Manpower', max_strength: 'Strength',
  air_defence: 'Air defense', air_agility: 'Agility', air_range: 'Range', air_ground_attack: 'Ground attack', naval_strike_attack: 'Naval attack',
  naval_strike_targetting: 'Naval targeting', air_bombing: 'Strategic bombing', air_superiority: 'Air superiority', thrust: 'Thrust', weight: 'Weight',
  surface_detection: 'Surface detection', sub_detection: 'Sub detection', surface_visibility: 'Surface visibility', sub_visibility: 'Sub visibility',
  lg_attack: 'Light attack', lg_armor_piercing: 'Light piercing', hg_attack: 'Heavy attack', hg_armor_piercing: 'Heavy piercing',
  torpedo_attack: 'Torpedo attack', sub_attack: 'Depth charges', anti_air_attack: 'Anti-air', naval_speed: 'Speed', naval_range: 'Range',
  naval_dominance_factor: 'Naval dominance', carrier_size: 'Air wings', mines_planting: 'Mine laying', mines_sweeping: 'Mine sweeping',
};
const PCT_STATS = new Set(['hardness', 'reliability']);
const LOWER_BETTER = new Set(['fuel_consumption', 'build_cost_ic', 'manpower', 'weight', 'surface_visibility', 'sub_visibility']);

const CONFIG = {
  tank: {
    title: 'Tanks', noun: 'tank', frameLabel: 'Chassis', bureau: 'Armor bureau',
    quick: ['soft_attack', 'hard_attack', 'ap_attack', 'maximum_speed'],
    groups: [
      ['Firepower', [['soft_attack', 100], ['hard_attack', 80], ['ap_attack', 250], ['air_attack', 40], ['breakthrough', 120]]],
      ['Protection', [['defense', 30], ['armor_value', 200], ['hardness', 1]]],
      ['Mobility', [['maximum_speed', 15], ['fuel_consumption', 8]]],
      ['Production', [['build_cost_ic', 40], ['reliability', 1.2]]],
    ],
  },
  plane: {
    title: 'Planes', noun: 'plane', frameLabel: 'Airframe', bureau: 'Air command',
    quick: ['maximum_speed', 'air_attack', 'air_agility', 'air_range'],
    groups: [
      ['Combat', [['air_attack', 60], ['air_defence', 60], ['air_agility', 70], ['air_ground_attack', 60], ['naval_strike_attack', 60], ['naval_strike_targetting', 40], ['air_bombing', 40]]],
      ['Performance', [['maximum_speed', 900], ['air_range', 3000], ['thrust', 60], ['weight', 60]]],
      ['Production', [['build_cost_ic', 120], ['reliability', 1], ['fuel_consumption', 2], ['manpower', 100]]],
    ],
  },
  ship: {
    title: 'Ships', noun: 'ship', frameLabel: 'Hull', bureau: 'Naval bureau',
    quick: ['lg_attack', 'hg_attack', 'torpedo_attack', 'naval_speed'],
    groups: [
      ['Gunnery', [['lg_attack', 40], ['lg_armor_piercing', 10], ['hg_attack', 80], ['hg_armor_piercing', 60], ['torpedo_attack', 100], ['sub_attack', 40], ['anti_air_attack', 60]]],
      ['Endurance', [['max_strength', 1200], ['armor_value', 120], ['naval_range', 6000], ['reliability', 1]]],
      ['Sailing', [['naval_speed', 40], ['surface_detection', 80], ['sub_detection', 60], ['surface_visibility', 60], ['sub_visibility', 30]]],
      ['Production', [['build_cost_ic', 25000], ['manpower', 3000], ['fuel_consumption', 60]]],
    ],
  },
};

const statText = (k, v) => (PCT_STATS.has(k) ? `${Math.round(v * 100)}%` : fmt(v, Math.abs(v) < 10 ? 2 : 1));

/** "SA +32 · Piercing +90 · Speed −15%": the module's main effects. */
export function moduleSummary(m, max = 4) {
  const parts = [];
  for (const [k, v] of Object.entries(m.add_stats ?? {})) if (k !== 'build_cost_ic' && v) parts.push([Math.abs(v), `${STAT_LABELS[k] ?? k} ${v > 0 ? '+' : '−'}${fmt(Math.abs(v), 2)}`]);
  for (const [k, v] of Object.entries(m.multiply_stats ?? {})) if (v) parts.push([Math.abs(v) * 100, `${STAT_LABELS[k] ?? k} ${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}%`]);
  for (const [k, v] of Object.entries(m.add_average_stats ?? {})) parts.push([Math.abs(v), `${STAT_LABELS[k] ?? k} ~${fmt(v, 2)}`]);
  return parts.sort((a, b) => b[0] - a[0]).slice(0, max).map((p) => p[1]).join(' · ');
}

export function page(kind) {
  return { mount: (root) => mountDesigner(root, kind) };
}

const closestYear = (y) => DESIGN_YEARS.reduce((a, b) => (Math.abs(b - y) < Math.abs(a - y) ? b : a), DESIGN_YEARS[0]);

export function normalize(kind, d) {
  const preset = PRESETS[kind][0];
  const name = String(d?.name ?? preset.name).slice(0, 80);
  const year = closestYear(Number(d?.year) || preset.year);
  if (d?.frame && EQUIPMENT[d.frame] && ds.kindOfFrame(d.frame) === kind) {
    const modules = {};
    for (const [k, v] of Object.entries(d.modules ?? {})) modules[k] = typeof v === 'string' && MODULES[v] ? v : null;
    return ds.sanitize({ name, year, frame: d.frame, modules, upgrades: d.upgrades ?? {} });
  }
  const legacy = d ? upgradeLegacyDesign(kind, { ...d, year }) : null;
  if (legacy) return { ...legacy, name };
  return ds.sanitize({ ...structuredClone(preset), name: d ? name : preset.name });
}

function mountDesigner(root, kind) {
  const cfg = CONFIG[kind];
  const presets = PRESETS[kind];
  let design = normalize(kind, store.draft.get(kind) ?? presets[0]);
  let activeName = design.name;

  const side = sidebar({
    title: cfg.title, kind, presets, activeName: () => activeName,
    onLoad: (data, name) => { design = normalize(kind, { ...data, name }); activeName = name; changed(true); },
  });
  const editor = h('section', { class: 'panel', 'aria-label': `${cfg.noun} design` });
  const advisor = h('section', { class: 'panel' });
  const statsPanel = h('section', { class: 'panel col-stats', 'aria-label': `${cfg.noun} stats` });

  const nameInput = h('input', {
    class: 'name-input', 'aria-label': `${cfg.noun} name`, value: design.name, maxLength: 80,
    oninput: (e) => { design.name = e.target.value; activeName = design.name; save(); side.refresh(); },
  });
  const yearsBox = h('div', { style: { flex: '1 1 100%' } });
  const body = h('div');
  const autoBtn = h('button', {
    class: 'btn btn-ghost', title: 'Fill empty required slots with the best part available this year',
    onclick: () => { design = ds.autoFill(design); activeName = ''; changed(); },
  }, icon('bulb'), 'Auto-fill');
  editor.append(
    h('div', { class: 'designer-head' }, nameInput, yearsBox,
      toolbar({
        kind, getData: () => structuredClone(design), getName: () => design.name,
        onClear: () => { design = ds.defaultDesign(design.frame, design.year, `New ${cfg.noun}`); activeName = ''; changed(true); },
      }), autoBtn),
    body);

  root.append(h('div', { class: 'layout-3' },
    side,
    h('div', { class: 'stack' }, editor, advisor),
    statsPanel));

  function save() { store.draft.set(kind, design); }
  function changed(full = false) {
    save();
    if (full) nameInput.value = design.name;
    side.refresh();
    render();
  }

  function setFrame(frameId) {
    if (frameId === design.frame) return;
    const before = Object.values(design.modules).filter(Boolean).length;
    // Keep what still fits; start from the new frame's own defaults otherwise.
    const base = ds.defaultDesign(frameId, design.year, design.name);
    const merged = { ...base, modules: { ...base.modules } };
    for (const [slot, id] of Object.entries(design.modules)) if (id && slot in merged.modules) merged.modules[slot] = id;
    merged.upgrades = design.upgrades;
    design = ds.sanitize(merged);
    const after = Object.values(design.modules).filter(Boolean).length;
    if (after < before) toast(`${before - after} module${before - after === 1 ? '' : 's'} removed — they do not fit the ${equipmentStats(frameId).name}.`);
    activeName = '';
    changed();
  }

  function pick(anchor, slot) {
    const current = design.modules[slot.id];
    const options = ds.slotOptions(design, slot.id);
    openPicker(anchor, (close) => {
      let lastCat = null;
      return h('div', {},
        options.map(({ module: m, blocker }) => {
          const head = m.category !== lastCat ? h('div', { class: 'picker-group' }, ds.categoryName(m.category)) : null;
          lastCat = m.category;
          return [head, h('button', {
            class: `pick${m.id === current ? ' current' : ''}`, disabled: Boolean(blocker),
            onclick: () => { design = ds.sanitize({ ...design, modules: { ...design.modules, [slot.id]: m.id } }); activeName = ''; close(); changed(); },
          },
            h('span', { class: 'badge' }, gameIcon('module', m.id) ?? m.abbreviation ?? '·'),
            h('span', {}, h('span', { class: 't' }, m.name), h('span', { class: 'd' }, moduleSummary(m) || m.desc || ''), blocker && h('span', { class: 'why' }, blocker)),
            h('span', { class: 'meta' }, `${fmt(m.add_stats?.build_cost_ic ?? 0, 2)} IC`, h('br'), m.year ? String(m.year) : '—'))];
        }),
        !options.length && h('p', { class: 'empty' }, 'Nothing fits this slot.'),
        current && h('button', { class: 'btn btn-ghost remove', onclick: () => { design.modules = { ...design.modules, [slot.id]: null }; close(); changed(); } },
          icon('x'), `Remove ${ds.moduleName(current)}`));
    });
  }

  function render() {
    const r = ds.computeDesign(design);
    const frame = r.frame;
    const s = r.stats;
    const families = ds.frameFamilies(kind);
    const family = families.find((f) => f.archetype === frame.archetype) ?? families[0];

    clear(yearsBox, yearPicker(DESIGN_YEARS, design.year, (y) => {
      design = ds.sanitize({ ...design, year: y });
      changed();
    }, 'Design year'));

    const familySelect = h('select', {
      class: 'select', 'aria-label': cfg.frameLabel,
      onchange: (e) => {
        const f = families.find((x) => x.archetype === e.target.value);
        const v = ds.frameForYear(f.archetype, design.year) ?? f.variants[0];
        setFrame(v.id);
      },
    }, families.map((f) => h('option', { value: f.archetype, selected: f === family }, f.name)));

    const upgrades = ds.upgradesOf(design);
    clear(body,
      h('hr', { class: 'divider' }),
      h('figure', { class: 'schematic', style: { margin: 0 } },
        gameIcon('equipment', frame.id, { alt: frame.name, cls: 'frame-art' }),
        h('figcaption', {}, h('div', { class: 't' }, frame.name), h('div', { class: 's' }, `${cfg.bureau} · ${frame.year}`))),
      h('hr', { class: 'divider' }),
      h('div', { class: 'frame-row' },
        h('label', { class: 'label-caps' }, cfg.frameLabel), familySelect,
        h('div', { class: 'frames variants', role: 'group', 'aria-label': `${cfg.frameLabel} model` }, family.variants.map((v) => {
          const late = (v.year ?? 0) > design.year;
          return h('button', {
            class: 'frame-btn', 'aria-pressed': String(v.id === design.frame), disabled: late,
            title: late ? `Not available until ${v.year}` : v.name,
            onclick: () => setFrame(v.id),
          }, gameIcon('equipment', v.id, { cls: 'frame-icon' }), h('span', { class: 'k' }, String(v.year)), h('span', { class: 'n' }, v.short ?? v.name));
        }))),
      h('div', { class: 'mod-grid' }, r.slots.map((slot) => {
        const id = design.modules[slot.id];
        const m = id ? MODULES[id] : null;
        const label = `${slot.label}${slot.required ? '' : ' (optional)'}`;
        const btn = h('button', {
          class: `mod-btn${m ? '' : ' empty'}${slot.required && !m ? ' need' : ''}`, 'aria-haspopup': 'dialog',
          'aria-label': `${label}: ${m ? m.name : 'empty'}`, onclick: () => pick(btn, slot),
        },
          m && gameIcon('module', m.id, { cls: 'mod-icon' }),
          h('span', { class: 'k' }, label),
          h('span', { class: 'n' }, m ? m.name : 'Nothing fitted'),
          h('span', { class: 'c' }, m ? `${fmt(m.add_stats?.build_cost_ic ?? 0, 2)} IC` : 'fit'));
        return h('div', { class: 'mod-slot' }, btn,
          m && h('button', {
            class: 'mod-remove', 'aria-label': `Remove ${m.name}`, title: `Remove ${m.name}`,
            onclick: () => { design.modules = { ...design.modules, [slot.id]: null }; activeName = ''; changed(); },
          }, icon('x')));
      })),
      upgrades.length > 0 && h('div', { class: 'upgrades' },
        h('div', { class: 'label-caps' }, 'Upgrades'),
        upgrades.map(({ upgrade: u, max }) => {
          const lvl = design.upgrades?.[u.id] ?? 0;
          const out = h('span', { class: 'v' }, `${lvl} / ${max}`);
          return h('label', { class: 'upgrade' },
            h('span', { class: 'n' }, u.name), out,
            h('input', {
              type: 'range', min: 0, max, step: 1, value: lvl, disabled: max === 0, 'aria-label': `${u.name} upgrade level`,
              oninput: (e) => { out.textContent = `${e.target.value} / ${max}`; },
              onchange: (e) => { design = ds.sanitize({ ...design, upgrades: { ...design.upgrades, [u.id]: Number(e.target.value) } }); activeName = ''; changed(); },
            }));
        })),
      kind === 'plane' && h('div', { class: 'budget' },
        h('div', { class: 'budget-row' }, h('span', {}, 'Weight / thrust'), h('span', { class: 'v' }, `${fmt(s.weight ?? 0)} / ${fmt(s.thrust ?? 0)}`)),
        h('div', { class: `track${(s.weight ?? 0) > (s.thrust ?? 0) ? ' over' : ''}` }, h('span', { style: { width: `${Math.min(100, ((s.weight ?? 0) / Math.max(1, s.thrust ?? 0)) * 100)}%` } }))),
      h('div', { class: 'summary-strip' }, cfg.quick.map((k, i) => h('div', {},
        h('div', { class: 'k' }, STAT_LABELS[k]), h('div', { class: `v${i === 0 ? ' gold' : ''}` }, statText(k, s[k] ?? 0))))));

    clear(advisor, h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'Advisor')), adviceList(advice(kind, r)));

    const groups = cfg.groups.map(([title, rows]) => ({
      title,
      rows: rows.filter(([k]) => k in s || ['build_cost_ic', 'reliability'].includes(k)).map(([k, max]) => ({
        label: STAT_LABELS[k] ?? k, value: s[k] ?? 0, max, pct: PCT_STATS.has(k), lowerIsBetter: LOWER_BETTER.has(k), digits: (s[k] ?? 0) < 10 ? 2 : 1,
      })),
    })).filter((g) => g.rows.length);
    const pinned = store.pins[kind];
    const pinBtn = h('button', {
      class: 'btn btn-ghost btn-pin', 'aria-pressed': String(Boolean(pinned)),
      onclick: () => {
        store.pins[kind] = pinned ? null : { name: design.name, values: pinnedValues(groups) };
        if (!pinned) toast('Pinned — changes now show the difference');
        render();
      },
    }, icon('pin'), pinned ? 'Unpin' : 'Compare');
    clear(statsPanel,
      h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, `${cfg.noun} stats`), pinBtn),
      pinned && h('p', { class: 'compare-note' }, `Compared with “${pinned.name}”`),
      statGroups(groups, pinned?.values),
      kind === 'tank' && h('p', { class: 'note' }, 'Save this design to use it for tank battalions in the division designer.'));
  }

  const onImport = (e) => { design = normalize(kind, e.detail); activeName = design.name; changed(true); };
  window.addEventListener('gs:import', onImport);
  render();
  consumeShare(kind, (data) => { design = normalize(kind, data); activeName = design.name; changed(true); });

  return () => {
    side.cleanup?.();
    window.removeEventListener('gs:import', onImport);
  };
}

function advice(kind, r) {
  const s = r.stats;
  const tips = [];
  if (r.missing.length) tips.push({ level: 'warn', text: `Missing required modules: ${r.missing.join(', ')}.` });
  for (const p of r.problems) tips.push({ level: 'bad', text: p });
  if ((s.reliability ?? 1) < 0.8) tips.push({ level: 'warn', text: `Reliability ${Math.round((s.reliability ?? 0) * 100)}%: expect breakdowns and attrition losses.` });
  if (kind === 'tank') {
    if (s.maximum_speed && s.maximum_speed < 5) tips.push({ level: 'warn', text: 'Very slow — it will hold up any division it joins.' });
    if ((s.ap_attack ?? 0) < 60 && !ds.frameRole(r.frame)) tips.push({ level: 'info', text: 'Low piercing: most enemy tanks will shrug off this gun.' });
  }
  if (kind === 'plane' && (s.air_range ?? 0) < 400) tips.push({ level: 'info', text: 'Short range — it can only cover the air zone it is based in.' });
  if (kind === 'ship' && (s.anti_air_attack ?? 0) < 5 && !String(r.frame.archetype).includes('submarine')) tips.push({ level: 'warn', text: 'Little anti-air — carrier strikes will hurt this ship.' });
  if (!tips.length) tips.push({ level: 'ok', text: 'Solid design. No issues found.' });
  return tips;
}
