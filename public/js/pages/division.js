import { h, clear, icon, openPicker, statGroups, pinnedValues, adviceList, toast, fmt } from '../ui.js';
import { BATTALIONS, SUPPORT, BATTALION_GROUPS, DIVISION_TEMPLATES, EQUIPMENT_YEARS, battalionById, supportById } from '../data/division.js';
import { computeDivision, frontageFit, divisionAdvice, emptyGrid, divisionTemplateCode, lineId, supportId } from '../calc/division.js';
import { kindOfFrame } from '../calc/designer.js';
import { EQUIPMENT } from '../data/game.js';
import { TANK_PRESETS } from '../data/presets.js';
import { normalize as normalizeTank } from './equipment.js';
import { doctrineTotals } from '../calc/doctrine.js';
import { doctrineBar, sidebar, toolbar, yearPicker, consumeShare } from '../components.js';
import * as store from '../store.js';
import { gameIcon } from '../gameicons.js';

// Game icon in a picker badge, with the game's abbreviation as a fallback.
const badge = (b) => h('span', { class: 'badge' }, gameIcon('unit', b.id) ?? b.unit.abbreviation ?? '·');

const GROUP_CLASS = {
  Infantry: 'g-Infantry', Mobile: 'g-Mobile', Armor: 'g-Armor', 'Combat support': 'g-Combat',
  'Motorized support': 'g-Mobile', 'Armored support': 'g-Armor', Special: 'g-Combat',
};
const code = (b) => b.unit.abbreviation ?? b.id.slice(0, 4).toUpperCase();
const tooLate = (b, year) => (b.year ?? 0) > year;

/** Chassis archetypes the division's battalions need (the ones a tank design can fill). */
function chassisNeeds(design) {
  const out = new Map();
  for (const id of [...design.grid.flat(), ...design.support]) {
    const b = battalionById(id) ?? supportById(id);
    for (const arch of Object.keys(b?.unit.need ?? {})) if (kindOfFrame(`${arch}_1`) === 'tank' || kindOfFrame(arch) === 'tank') out.set(arch, (out.get(arch) ?? []).concat(b.name));
  }
  return out;
}

export function normalize(d) {
  const grid = emptyGrid();
  (d?.grid ?? []).slice(0, 5).forEach((col, c) => (col ?? []).slice(0, 5).forEach((id, r) => {
    grid[c][r] = lineId(id);
  }));
  const support = Array(5).fill(null);
  const seen = new Set();
  (d?.support ?? []).slice(0, 5).forEach((raw, i) => {
    const id = supportId(raw);
    const kind = id && (supportById(id).unit.same_support_type ?? id);
    if (id && !seen.has(kind)) { support[i] = id; seen.add(kind); }
  });
  const equipment = {};
  for (const [arch, t] of Object.entries(d?.equipment ?? {})) {
    if (!t || typeof t !== 'object' || EQUIPMENT[t.frame]?.archetype !== arch) continue;
    equipment[arch] = normalizeTank('tank', t);
  }
  return {
    name: String(d?.name ?? 'New division').slice(0, 80),
    year: EQUIPMENT_YEARS.includes(d?.year) ? d.year : 1936,
    support, grid, equipment,
  };
}

export function mount(root) {
  let design = normalize(store.draft.get('division') ?? DIVISION_TEMPLATES[0]);
  let activeName = design.name;

  const side = sidebar({
    title: 'Templates', kind: 'division', presets: DIVISION_TEMPLATES,
    activeName: () => activeName,
    onLoad: (data, name) => { design = normalize({ ...data, name }); activeName = name; changed(true); },
  });
  const docBar = doctrineBar();
  const editor = h('section', { class: 'panel', 'aria-label': 'Division template' });
  const advisor = h('section', { class: 'panel' });
  const fit = h('section', { class: 'panel' });
  const equipPanel = h('section', { class: 'panel', 'aria-label': 'Tank designs' });
  const statsPanel = h('section', { class: 'panel col-stats', 'aria-label': 'Division stats' });

  const nameInput = h('input', {
    class: 'name-input', 'aria-label': 'Division name', value: design.name, maxLength: 80,
    oninput: (e) => { design.name = e.target.value; activeName = design.name; save(); side.refresh(); },
  });
  const yearsBox = h('div');
  const gridBox = h('div');
  const strip = h('div', { class: 'summary-strip' });
  editor.append(
    h('div', { class: 'designer-head' }, nameInput, yearsBox,
      toolbar({
        kind: 'division', getData: () => structuredClone(design), getName: () => design.name,
        onClear: () => { design = normalize({ name: 'New division', year: design.year }); activeName = ''; changed(true); },
        exportText: { label: 'HOI4 template', ext: 'txt', get text() { return divisionTemplateCode(design); } },
      })),
    gridBox, strip);

  root.append(h('div', { class: 'layout-3' },
    side,
    h('div', { class: 'stack' }, docBar, editor, equipPanel, h('div', { class: 'two-col' }, advisor, fit)),
    statsPanel));

  function save() { store.draft.set('division', design); }

  function changed(full = false) {
    save();
    if (full) nameInput.value = design.name;
    side.refresh();
    renderEditor();
    renderEquipment();
    renderStats();
  }

  function slotButton(id, label, onPick, group) {
    const b = id ? (group === 'Support' ? supportById(id) : battalionById(id)) : null;
    const late = b && tooLate(b, design.year);
    const cls = b ? `slot filled ${group === 'Support' ? 'g-Support' : GROUP_CLASS[b.group]}${late ? ' late' : ''}` : 'slot';
    return h('button', {
      class: cls, 'aria-label': `${label}: ${b ? b.name : 'empty'}`, 'aria-haspopup': 'dialog', onclick: onPick,
      title: late ? `${b.name} needs research from ${b.year}` : b?.name,
    },
      b ? [gameIcon('unit', b.id, { cls: 'slot-icon' }), h('span', { class: 'code' }, code(b)), h('span', { class: 'nm' }, b.name)] : icon('plus'));
  }

  function pickBattalion(anchor, c, r) {
    const current = design.grid[c][r];
    openPicker(anchor, (close) => {
      return h('div', {},
        BATTALION_GROUPS.map((g) => [
          h('div', { class: 'picker-group' }, g),
          BATTALIONS.filter((b) => b.group === g).map((b) => {
            const late = tooLate(b, design.year);
            return h('button', {
              class: `pick ${GROUP_CLASS[g]}${b.id === current ? ' current' : ''}`, disabled: late,
              onclick: () => { design.grid[c][r] = b.id; activeName = ''; close(); changed(); },
            },
              badge(b),
              h('span', {}, h('span', { class: 't' }, b.name, h('span', { class: 'w' }, `w${b.width}`)), h('span', { class: 'd' }, b.desc), late && h('span', { class: 'why' }, `Not available until ${b.year}`)),
              h('span', { class: 'meta' }, code(b)));
          }),
        ]),
        current && h('button', { class: 'btn btn-ghost remove', onclick: () => { design.grid[c][r] = null; close(); changed(); } }, icon('x'), `Remove ${battalionById(current).name}`));
    });
  }

  function pickSupport(anchor, i) {
    const current = design.support[i];
    openPicker(anchor, (close) => h('div', {},
      h('div', { class: 'picker-group' }, 'Support'),
      SUPPORT.map((s) => {
        const type = s.unit.same_support_type ?? s.id;
        const used = design.support.some((x, j) => j !== i && x && (supportById(x).unit.same_support_type ?? x) === type);
        const late = tooLate(s, design.year);
        return h('button', {
          class: `pick g-Support${s.id === current ? ' current' : ''}`, disabled: used || late,
          onclick: () => { design.support[i] = s.id; activeName = ''; close(); changed(); },
        },
          badge(s),
          h('span', {}, h('span', { class: 't' }, s.name), h('span', { class: 'd' }, s.desc),
            (used || late) && h('span', { class: 'why' }, used ? 'A company of this type is already in the division' : `Not available until ${s.year}`)),
          h('span', { class: 'meta' }, code(s)));
      }),
      current && h('button', { class: 'btn btn-ghost remove', onclick: () => { design.support[i] = null; close(); changed(); } }, icon('x'), `Remove ${supportById(current).name}`)));
  }

  function renderEditor() {
    clear(yearsBox, yearPicker(EQUIPMENT_YEARS, design.year, (y) => { design.year = y; changed(); }, 'Equipment year'));
    const cols = [
      h('div', { class: 'grid-col support' },
        h('div', { class: 'col-label' }, h('span', { class: 'long' }, 'Support'), h('span', { class: 'short' }, 'Sup')),
        design.support.map((id, i) => {
          const btn = slotButton(id, `Support slot ${i + 1}`, () => pickSupport(btn, i), 'Support');
          return btn;
        })),
      ...design.grid.map((col, c) => h('div', { class: 'grid-col' },
        h('div', { class: 'col-label' }, h('span', { class: 'long' }, `Col ${c + 1}`), h('span', { class: 'short' }, String(c + 1))),
        col.map((id, r) => {
          const btn = slotButton(id, `Column ${c + 1} row ${r + 1}`, () => pickBattalion(btn, c, r), 'Line');
          return btn;
        }))),
    ];
    clear(gridBox, h('div', { class: 'grid-wrap' }, cols));
  }

  function tankChoices(arch) {
    const fits = (t) => EQUIPMENT[t?.frame]?.archetype === arch;
    const out = [];
    const draft = store.draft.get('tank');
    if (fits(draft)) out.push({ key: 'draft', label: `Open in tank designer: ${draft.name}`, data: draft });
    store.listDesigns('tank').forEach((d, i) => { if (fits(d.data)) out.push({ key: `saved:${i}`, label: `Saved: ${d.name}`, data: { ...d.data, name: d.name } }); });
    TANK_PRESETS.forEach((p, i) => { if (fits(p)) out.push({ key: `preset:${i}`, label: `Example: ${p.name}`, data: p }); });
    return out;
  }

  function renderEquipment() {
    const needs = chassisNeeds(design);
    for (const arch of Object.keys(design.equipment)) if (!needs.has(arch)) delete design.equipment[arch];
    if (!needs.size) { equipPanel.hidden = true; return; }
    equipPanel.hidden = false;
    const s = computeDivision(design);
    const fielded = new Map(s.battalions.flatMap((b) => b.equipment).map((e) => [e.archetype, e]));
    clear(equipPanel,
      h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'Tank designs')),
      h('p', { class: 'note' }, 'Armored battalions use these designs. Make your own in the tank designer and save it to pick it here.'),
      h('div', { class: 'equip-list' }, [...needs].map(([arch, users]) => {
        const choices = tankChoices(arch);
        const current = design.equipment[arch];
        const eq = fielded.get(arch);
        const select = h('select', {
          class: 'select', 'aria-label': `Design for ${users[0]}`,
          onchange: (e) => {
            if (e.target.value === 'current') return;
            const pick = choices.find((x) => x.key === e.target.value);
            if (pick) design.equipment[arch] = normalizeTank('tank', pick.data);
            else delete design.equipment[arch];
            activeName = ''; changed();
          },
        },
          h('option', { value: '', selected: !current }, 'Game default for the year'),
          current && h('option', { value: 'current', selected: true }, `Linked: ${current.name}`),
          choices.map((c) => h('option', { value: c.key }, c.label)));
        return h('div', { class: 'equip-row' },
          gameIcon('equipment', eq?.id ?? arch, { cls: 'equip-icon' }),
          h('div', { class: 'equip-txt' }, h('div', { class: 't' }, [...new Set(users)].join(', ')), h('div', { class: 's' }, eq ? `${eq.name}${eq.linked ? ' · linked design' : ' · game default'}` : '—')),
          select);
      })));
  }

  function renderStats() {
    const { bonus } = doctrineTotals(store.getDoctrine());
    const s = computeDivision(design, bonus);
    clear(strip,
      kv('Combat width', s.width, true),
      kv('Battalions', `${s.lineCount} + ${s.supportCount}`),
      kv('Soft atk / width', fmt(s.softPerWidth)),
      kv('IC per division', fmt(s.ic, 0)));

    clear(advisor, h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'Advisor')), adviceList(divisionAdvice(s)));
    clear(fit,
      h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'Frontage fit (attacking)')),
      h('ul', { class: 'fit' }, frontageFit(s.width).map((f) => h('li', {},
        h('span', {}, f.terrain.name),
        h('div', { class: 'track' }, h('span', { style: { width: `${Math.round(f.usage * 100)}%` } })),
        h('span', { class: 'v' }, s.width ? `${f.count}× · ${Math.round(f.usage * 100)}%` : '—')))),
      h('p', { class: 'note' }, "How many of these divisions fit each terrain's base frontage, and how much of it they use."));

    const groups = [
      { title: 'Combat', rows: [
        { label: 'Soft attack', value: s.softAttack, max: 600 },
        { label: 'Hard attack', value: s.hardAttack, max: 250 },
        { label: 'Air attack', value: s.airAttack, max: 100 },
        { label: 'Defense', value: s.defense, max: 900 },
        { label: 'Breakthrough', value: s.breakthrough, max: 700 },
        { label: 'Armor', value: s.armor, max: 150 },
        { label: 'Piercing', value: s.piercing, max: 150 },
        { label: 'Hardness', value: s.hardness, max: 1, pct: true },
        { label: 'Reliability', value: s.reliability, max: 1, pct: true },
      ] },
      { title: 'Endurance', rows: [
        { label: 'HP', value: s.hp, max: 400 },
        { label: 'Organization', value: s.org, max: 80 },
        { label: 'Speed (km/h)', value: s.speed, max: 15 },
      ] },
      { title: 'Cost', rows: [
        { label: 'Combat width', value: s.width, max: 50, lowerIsBetter: true, digits: 0 },
        { label: 'Manpower', value: s.manpower, max: 25000, lowerIsBetter: true, digits: 0 },
        { label: 'Production (IC)', value: s.ic, max: 8000, lowerIsBetter: true, digits: 0 },
        { label: 'Supply use', value: s.supply, max: 5, lowerIsBetter: true, digits: 2 },
        { label: 'Fuel use', value: s.fuel, max: 60, lowerIsBetter: true },
      ] },
    ];
    const pinned = store.pins.division;
    const pinBtn = h('button', {
      class: 'btn btn-ghost btn-pin', 'aria-pressed': String(Boolean(pinned)),
      onclick: () => {
        store.pins.division = pinned ? null : { name: design.name, values: pinnedValues(groups) };
        if (!pinned) toast('Pinned — changes now show the difference');
        renderStats();
      },
    }, icon('pin'), pinned ? 'Unpin' : 'Compare');
    clear(statsPanel,
      h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'Division stats'), pinBtn),
      pinned && h('p', { class: 'compare-note' }, `Compared with “${pinned.name}”`),
      statGroups(groups, pinned?.values),
      s.effects.length > 0 && h('div', { class: 'stat-group' },
        h('h3', { class: 'h3' }, 'Support effects'),
        h('div', { class: 'chips' }, s.effects.map((e) => h('span', { class: 'chip' }, e)))));
  }

  const offDoc = store.on('doctrine', renderStats);
  const offDesigns = store.on('designs', renderEquipment);
  const onImport = (e) => { design = normalize(e.detail); activeName = design.name; changed(true); };
  window.addEventListener('gs:import', onImport);

  renderEditor();
  renderEquipment();
  renderStats();
  consumeShare('division', (data) => { design = normalize(data); activeName = design.name; changed(true); });

  return () => {
    offDoc();
    offDesigns();
    docBar.cleanup?.();
    side.cleanup?.();
    window.removeEventListener('gs:import', onImport);
  };
}

function kv(k, v, gold = false) {
  return h('div', {}, h('div', { class: 'k' }, k), h('div', { class: `v${gold ? ' gold' : ''}` }, String(v)));
}
