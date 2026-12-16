// Shared page for the tank, plane and ship designers.

import { h, clear, icon, openPicker, statGroups, pinnedValues, adviceList, toast, fmt } from '../ui.js';
import { doctrineTotals } from '../calc/doctrine.js';
import * as eq from '../calc/equipment.js';
import { TANK_PRESETS, DESIGN_YEARS as TANK_YEARS } from '../data/tanks.js';
import { PLANE_PRESETS, DESIGN_YEARS as PLANE_YEARS } from '../data/planes.js';
import { SHIP_PRESETS, DESIGN_YEARS as SHIP_YEARS } from '../data/ships.js';
import { doctrineBar, sidebar, toolbar, yearPicker, consumeShare } from '../components.js';
import * as store from '../store.js';
import { gameIcon } from '../gameicons.js';

const CONFIG = {
  tank: {
    title: 'Tanks', noun: 'tank', frameLabel: 'Chassis', bureau: 'Armor bureau', presets: TANK_PRESETS, years: TANK_YEARS,
    compute: eq.computeTank, advice: eq.tankAdvice, budgetLabel: 'Weight', unit: 't',
    budgetValue: (s) => `${fmt(s.weight)} / ${fmt(s.budget)} t`, budgetFrac: (s) => s.weight / s.budget,
    quick: (s) => [['Soft attack', fmt(s.softAttack)], ['Hard attack', fmt(s.hardAttack)], ['Piercing', fmt(s.piercing)], ['Speed (km/h)', fmt(s.speed)]],
    groups: (s) => [
      { title: 'Firepower', rows: [
        { label: 'Soft attack', value: s.softAttack, max: 80 }, { label: 'Hard attack', value: s.hardAttack, max: 60 },
        { label: 'Piercing', value: s.piercing, max: 160 }, { label: 'Air attack', value: s.airAttack, max: 40 }] },
      { title: 'Protection', rows: [
        { label: 'Armor', value: s.armor, max: 150 }, { label: 'Hardness', value: s.hardness, max: 1, pct: true },
        { label: 'HP', value: s.hp, max: 50 }, { label: 'Organization', value: s.org, max: 70 }] },
      { title: 'Mobility', rows: [
        { label: 'Speed (km/h)', value: s.speed, max: 15 }, { label: 'Recon', value: s.recon, max: 5 },
        { label: 'Fuel use', value: s.fuel, max: 7, lowerIsBetter: true }] },
      { title: 'Production', rows: [
        { label: 'Production cost', value: s.cost, max: 1000, lowerIsBetter: true, digits: 0 },
        { label: 'Weight', value: s.weight, max: 110, lowerIsBetter: true }, { label: 'Weight budget', value: s.budget, max: 110 },
        { label: 'Reliability', value: s.reliability, max: 1, pct: true }] },
    ],
  },
  plane: {
    title: 'Planes', noun: 'plane', frameLabel: 'Airframe', bureau: 'Air command', presets: PLANE_PRESETS, years: PLANE_YEARS,
    compute: eq.computePlane, advice: eq.planeAdvice, budgetLabel: 'Weight', unit: 't',
    budgetValue: (s) => `${fmt(s.weight, 2)} / ${fmt(s.budget)} t`, budgetFrac: (s) => s.weight / s.budget,
    quick: (s) => {
      const out = [['Max speed', fmt(s.speed)], ['Range', fmt(s.range, 0)]];
      if (['strat'].includes(s.frame.id)) out.push(['Strategic', fmt(s.strategic)]);
      else if (s.frame.id === 'naval') out.push(['Naval attack', fmt(s.navalAttack)]);
      else out.push(['Air attack', fmt(s.airAttack)]);
      out.push(['Ground attack', fmt(s.groundAttack)]);
      return out;
    },
    groups: (s) => [
      { title: 'Performance', rows: [
        { label: 'Max speed (km/h)', value: s.speed, max: 900 }, { label: 'Range (km)', value: s.range, max: 3000, digits: 0 },
        { label: 'Agility', value: s.agility, max: 80 }] },
      { title: 'Combat', rows: [
        { label: 'Air attack', value: s.airAttack, max: 55 }, { label: 'Ground attack', value: s.groundAttack, max: 100 },
        { label: 'Naval attack', value: s.navalAttack, max: 50 }, { label: 'Strategic bombing', value: s.strategic, max: 70 },
        { label: 'Defense', value: s.defense, max: 30 }, { label: 'Strength', value: s.strength, max: 90 },
        { label: 'Recon', value: s.recon, max: 5 }] },
      { title: 'Endurance', rows: [
        { label: 'Organization', value: s.org, max: 80 }, { label: 'Fuel use', value: s.fuel, max: 5, lowerIsBetter: true },
        { label: 'Reliability', value: s.reliability, max: 1, pct: true }] },
      { title: 'Production', rows: [
        { label: 'Production cost', value: s.cost, max: 500, lowerIsBetter: true, digits: 0 },
        { label: 'Weight', value: s.weight, max: 26, lowerIsBetter: true, digits: 2 }, { label: 'Weight budget', value: s.budget, max: 26 }] },
    ],
  },
  ship: {
    title: 'Ships', noun: 'ship', frameLabel: 'Hull', bureau: 'Naval bureau', presets: SHIP_PRESETS, years: SHIP_YEARS,
    compute: eq.computeShip, advice: eq.shipAdvice, budgetLabel: 'Displacement', unit: 't',
    budgetValue: (s) => `${s.displacement} / ${s.budget} t`, budgetFrac: (s) => s.displacement / s.budget,
    quick: (s) => [['Surface attack', fmt(s.surface)], ['Torpedo attack', fmt(s.torpedo)], ['Knots', fmt(s.speed)], ['Range', fmt(s.range, 0)]],
    groups: (s) => [
      { title: 'Gunnery', rows: [
        { label: 'Surface attack', value: s.surface, max: 450 }, { label: 'Piercing', value: s.piercing, max: 300 },
        { label: 'Torpedo attack', value: s.torpedo, max: 120 }, { label: 'Anti-air', value: s.antiAir, max: 100 },
        { label: 'Anti-submarine', value: s.asw, max: 50 }] },
      { title: 'Endurance', rows: [
        { label: 'Hull', value: s.hull, max: 1400 }, { label: 'Armor', value: s.armor, max: 280 },
        { label: 'Organization', value: s.org, max: 70 }, { label: 'Range', value: s.range, max: 7000, digits: 0 }] },
      { title: 'Sailing', rows: [
        { label: 'Speed (knots)', value: s.speed, max: 40 }, { label: 'Recon', value: s.recon, max: 14 },
        { label: 'Supply use', value: s.supply, max: 3, lowerIsBetter: true }, { label: 'Reliability', value: s.reliability, max: 1, pct: true }] },
      { title: 'Production', rows: [
        { label: 'Production cost', value: s.cost, max: 5000, lowerIsBetter: true, digits: 0 },
        { label: 'Displacement', value: s.displacement, max: 45000, lowerIsBetter: true, digits: 0 },
        { label: 'Displacement budget', value: s.budget, max: 45000, digits: 0 }] },
    ],
  },
};

const SCHEMATIC = {
  tank: '<path d="M14 56h128l8-10H22z"/><path d="M40 46v-10h60v10"/><path d="M60 36v-8h34v8"/><path d="M94 32h70"/><rect x="18" y="56" width="132" height="14" rx="7"/><circle cx="32" cy="63" r="5"/><circle cx="52" cy="63" r="5"/><circle cx="72" cy="63" r="5"/><circle cx="92" cy="63" r="5"/><circle cx="112" cy="63" r="5"/><circle cx="134" cy="63" r="5"/>',
  plane: '<path d="M18 42h120l20 0-14-5H24z"/><path d="M18 42h126"/><path d="M60 40l22-22h14l-10 22M60 44l22 22h14l-10-22"/><path d="M20 40l-6-12h10l12 12M20 44l-6 12h10l12-12"/><path d="M110 38c4-6 12-6 16 0"/><path d="M156 42h12"/>',
  ship: '<path d="M8 58h164l-10 14H24z"/><path d="M8 58h164"/><path d="M50 58v-10h60v10"/><path d="M66 48v-12h24v12"/><path d="M78 36v-12M90 36h30M60 52h-24M120 52h26"/><circle cx="52" cy="65" r="1.6"/><circle cx="72" cy="65" r="1.6"/><circle cx="92" cy="65" r="1.6"/><circle cx="112" cy="65" r="1.6"/><circle cx="132" cy="65" r="1.6"/>',
};

export function page(kind) {
  return { mount: (root) => mountDesigner(root, kind) };
}

function blankDesign(kind, frame, year) {
  const modules = Object.fromEntries(eq.slotsFor(kind).map((s) => [s.id, null]));
  return { name: `New ${CONFIG[kind].noun}`, year, frame, modules };
}

function normalize(kind, d) {
  const cfg = CONFIG[kind];
  const frames = eq.framesFor(kind);
  const preset = cfg.presets[0];
  const out = {
    name: String(d?.name ?? preset.name).slice(0, 80),
    year: cfg.years.includes(d?.year) ? d.year : preset.year,
    frame: frames.some((f) => f.id === d?.frame) ? d.frame : preset.frame,
    modules: {},
  };
  for (const slot of eq.slotsFor(kind)) {
    const id = d?.modules?.[slot.id];
    out.modules[slot.id] = slot.options.some((o) => o.id === id) ? id : null;
  }
  return out;
}

function displayCost(kind, slot, opt, frame) {
  let ic = opt.ic;
  let wt = opt.wt;
  if (kind === 'ship' && slot.id === 'machinery') { ic *= frame.machScale; wt *= frame.machScale; }
  if (kind === 'plane' && slot.id === 'engine' && frame.engines > 1) { ic *= frame.engines; wt *= frame.engines; }
  return { ic: Math.round(ic), wt: Math.round(wt * 100) / 100 };
}

function mountDesigner(root, kind) {
  const cfg = CONFIG[kind];
  let design = normalize(kind, store.draft.get(kind) ?? cfg.presets[0]);
  let activeName = design.name;

  const side = sidebar({
    title: cfg.title, kind, presets: cfg.presets, activeName: () => activeName,
    onLoad: (data, name) => { design = normalize(kind, { ...data, name }); activeName = name; changed(true); },
  });
  const docBar = doctrineBar();
  const editor = h('section', { class: 'panel', 'aria-label': `${cfg.noun} design` });
  const advisor = h('section', { class: 'panel' });
  const statsPanel = h('section', { class: 'panel col-stats', 'aria-label': `${cfg.noun} stats` });

  const nameInput = h('input', {
    class: 'name-input', 'aria-label': `${cfg.noun} name`, value: design.name, maxLength: 80,
    oninput: (e) => { design.name = e.target.value; activeName = design.name; save(); side.refresh(); },
  });
  const yearsBox = h('div', { style: { flex: '1 1 100%' } });
  const body = h('div');
  editor.append(
    h('div', { class: 'designer-head' }, nameInput, yearsBox,
      toolbar({
        kind, getData: () => structuredClone(design), getName: () => design.name,
        onClear: () => { design = blankDesign(kind, design.frame, design.year); activeName = ''; changed(true); },
      })),
    body);

  root.append(h('div', { class: 'layout-3' },
    side,
    h('div', { class: 'stack' }, docBar, editor, advisor),
    statsPanel));

  function save() { store.draft.set(kind, design); }
  function changed(full = false) {
    save();
    if (full) nameInput.value = design.name;
    side.refresh();
    render();
  }

  function pick(anchor, slot) {
    const current = design.modules[slot.id];
    const frame = eq.framesFor(kind).find((f) => f.id === design.frame);
    openPicker(anchor, (close) => h('div', {},
      slot.options.map((opt) => {
        const why = eq.optionBlocker(kind, slot, opt, design);
        const c = displayCost(kind, slot, opt, frame);
        return h('button', {
          class: `pick${opt.id === current ? ' current' : ''}`, disabled: Boolean(why),
          onclick: () => {
            design.modules[slot.id] = opt.id;
            if (slot.id === 'turret') design = eq.sanitize(kind, design);
            activeName = '';
            close();
            changed();
          },
        },
          h('span', { class: 'badge' }, gameIcon(kind, opt.id, { slot: slot.id }) ?? opt.id),
          h('span', {}, h('span', { class: 't' }, opt.name), h('span', { class: 'd' }, opt.desc), why && h('span', { class: 'why' }, why)),
          h('span', { class: 'meta' }, `${c.ic} IC`, h('br'), `${c.wt} t`, h('br'), String(opt.year)));
      }),
      current && h('button', { class: 'btn btn-ghost remove', onclick: () => { design.modules[slot.id] = null; close(); changed(); } },
        icon('x'), `Remove ${slot.options.find((o) => o.id === current)?.name ?? ''}`)));
  }

  function render() {
    const { bonus } = doctrineTotals(store.getDoctrine());
    const s = cfg.compute(design, bonus);
    const frames = eq.framesFor(kind);
    const frame = s.frame;

    clear(yearsBox, yearPicker(cfg.years, design.year, (y) => {
      design = eq.sanitize(kind, { ...design, year: y });
      changed();
    }, 'Design year'));

    const frac = cfg.budgetFrac(s);
    clear(body,
      h('hr', { class: 'divider' }),
      h('figure', { class: 'schematic', style: { margin: 0 } },
        gameIcon(kind, frame.id, { year: design.year, alt: frame.name, cls: 'frame-art' })
          ?? h('span', { html: `<svg viewBox="0 0 180 84" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" role="img" aria-label="${frame.name} schematic">${SCHEMATIC[kind]}</svg>`, style: { display: 'contents' } }),
        h('figcaption', {}, h('div', { class: 't' }, frame.name), h('div', { class: 's' }, cfg.bureau))),
      h('hr', { class: 'divider' }),
      h('div', { class: 'label-caps', style: { marginBottom: '10px' } }, cfg.frameLabel),
      h('div', { class: 'frames', role: 'group', 'aria-label': cfg.frameLabel }, frames.map((f) => h('button', {
        class: 'frame-btn', 'aria-pressed': String(f.id === design.frame),
        onclick: () => {
          if (f.id === design.frame) return;
          const before = Object.values(design.modules).filter(Boolean).length;
          design = eq.sanitize(kind, { ...design, frame: f.id });
          const removed = before - Object.values(design.modules).filter(Boolean).length;
          if (removed > 0) toast(`${removed} module${removed === 1 ? '' : 's'} removed — they do not fit the ${f.name}.`);
          activeName = '';
          changed();
        },
      }, gameIcon(kind, f.id, { year: design.year, cls: 'frame-icon' }), h('span', { class: 'k' }, f.label), h('span', { class: 'n' }, f.name)))),
      h('div', { class: 'mod-grid' }, eq.slotsFor(kind).map((slot) => {
        const id = design.modules[slot.id];
        const opt = id ? slot.options.find((o) => o.id === id) : null;
        const label = `${slot.label}${slot.required ? '' : ' (optional)'}`;
        const c = opt ? displayCost(kind, slot, opt, frame) : null;
        const btn = h('button', {
          class: `mod-btn${opt ? '' : ' empty'}`, 'aria-haspopup': 'dialog',
          'aria-label': `${label}: ${opt ? opt.name : 'empty'}`, onclick: () => pick(btn, slot),
        },
          opt && gameIcon(kind, opt.id, { slot: slot.id, cls: 'mod-icon' }),
          h('span', { class: 'k' }, label),
          h('span', { class: 'n' }, opt ? opt.name : 'Nothing fitted'),
          h('span', { class: 'c' }, c ? `${c.ic} IC · ${c.wt} t` : 'fit'));
        return h('div', { class: 'mod-slot' }, btn,
          opt && h('button', {
            class: 'mod-remove', 'aria-label': `Remove ${opt.name}`, title: `Remove ${opt.name}`,
            onclick: () => { design.modules[slot.id] = null; activeName = ''; changed(); },
          }, icon('x')));
      })),
      h('div', { class: 'budget' },
        h('div', { class: 'budget-row' }, h('span', {}, cfg.budgetLabel), h('span', { class: 'v' }, cfg.budgetValue(s))),
        h('div', { class: `track${s.over ? ' over' : ''}` }, h('span', { style: { width: `${Math.min(100, frac * 100)}%` } })),
        h('p', { class: 'note' }, frame.blurb)),
      h('div', { class: 'summary-strip' }, cfg.quick(s).map(([k, v], i) => h('div', {},
        h('div', { class: 'k' }, k), h('div', { class: `v${i === 0 ? ' gold' : ''}` }, v)))));

    clear(advisor, h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'Advisor')), adviceList(cfg.advice(s)));

    const groups = cfg.groups(s);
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
      s.effects.length > 0 && h('div', { class: 'stat-group' },
        h('h3', { class: 'h3' }, 'Effects'),
        h('div', { class: 'chips' }, [...new Set(s.effects)].map((e) => h('span', { class: 'chip' }, e)))));
  }

  const offDoc = store.on('doctrine', render);
  const onImport = (e) => { design = normalize(kind, e.detail); activeName = design.name; changed(true); };
  window.addEventListener('gs:import', onImport);
  render();
  consumeShare(kind, (data) => { design = normalize(kind, data); activeName = design.name; changed(true); });

  return () => {
    offDoc();
    docBar.cleanup?.();
    side.cleanup?.();
    window.removeEventListener('gs:import', onImport);
  };
}
