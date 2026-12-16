import { h, clear, icon, fmt } from '../ui.js';
import { DIVISION_TEMPLATES, TERRAIN } from '../data/division.js';
import { computeDivision } from '../calc/division.js';
import { doctrineTotals } from '../calc/doctrine.js';
import { simulateBattle, attackModifier } from '../calc/battle.js';
import { doctrineBar } from '../components.js';
import * as store from '../store.js';

export function mount(root) {
  const field = { terrain: 'plains', entrenchment: 2, fort: 0, river: false };
  let attackerKey = 'preset:2';
  let defenderKey = 'preset:1';
  let seed = 1941;
  let report = null;

  const docBar = doctrineBar();
  const orderPanel = h('section', { class: 'panel' });
  const fieldPanel = h('section', { class: 'panel' });
  const dicePanel = h('section', { class: 'panel' });
  const result = h('div', { class: 'stack' });
  const sideCol = h('aside', { class: 'stack col-side' });

  root.append(
    h('div', { class: 'battle-head' },
      h('div', {},
        h('p', { class: 'eyebrow' }, 'Operations room'),
        h('h2', { class: 'page-title' }, 'Land battle simulator'),
        h('p', { class: 'lead' }, 'Pit two division templates against each other and inspect every phase.')),
      h('div', { class: 'badge-note' }, icon('info'), 'Approximate combat, not a patch-perfect prediction')),
    h('div', { class: 'layout-battle' },
      h('aside', { class: 'stack' }, orderPanel, fieldPanel, dicePanel),
      h('div', { class: 'stack' }, docBar, result),
      sideCol));

  function options() {
    const presets = DIVISION_TEMPLATES.map((t, i) => ({ key: `preset:${i}`, name: t.name, blurb: t.blurb, data: t }));
    const saved = store.listDesigns('division').map((d) => ({ key: `saved:${d.id}`, name: d.name, blurb: 'Saved design', data: d.data }));
    return { presets, saved, all: [...presets, ...saved] };
  }
  const find = (key) => options().all.find((o) => o.key === key) ?? options().presets[0];

  function division(key) {
    const o = find(key);
    const { bonus } = doctrineTotals(store.getDoctrine());
    const s = computeDivision(o.data, bonus);
    return { ...s, name: o.name, year: o.data.year };
  }

  function divisionSelect(label, key, onPick) {
    const { presets, saved } = options();
    return h('select', { class: 'select select-wide', 'aria-label': label, onchange: (e) => onPick(e.target.value) },
      h('optgroup', { label: 'Templates' }, presets.map((o) => h('option', { value: o.key, selected: o.key === key }, o.name))),
      saved.length > 0 && h('optgroup', { label: 'My designs' }, saved.map((o) => h('option', { value: o.key, selected: o.key === key }, o.name))));
  }

  function renderOrder() {
    clear(orderPanel,
      h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'Order of battle')),
      h('div', { class: 'field' }, h('label', {}, 'Attacker'), divisionSelect('Attacker', attackerKey, (k) => { attackerKey = k; report = null; renderAll(); }),
        h('span', { class: 'note', style: { margin: 0 } }, find(attackerKey).blurb)),
      h('button', { class: 'btn btn-ghost btn-block', onclick: () => { [attackerKey, defenderKey] = [defenderKey, attackerKey]; report = null; renderAll(); } }, icon('swap'), 'Swap sides'),
      h('div', { class: 'field', style: { marginTop: '10px' } }, h('label', {}, 'Defender'), divisionSelect('Defender', defenderKey, (k) => { defenderKey = k; report = null; renderAll(); }),
        h('span', { class: 'note', style: { margin: 0 } }, find(defenderKey).blurb)),
      h('p', { class: 'note' }, 'Save a division in the designer to use it here.'));
  }

  function renderField() {
    const slider = (label, key, max) => {
      const val = h('span', { class: 'mono' }, String(field[key]));
      return h('div', { class: 'field' },
        h('div', { class: 'lbl' }, h('span', {}, label), val),
        h('input', {
          class: 'range', type: 'range', min: 0, max, step: 1, value: field[key], 'aria-label': label,
          oninput: (e) => { field[key] = Number(e.target.value); val.textContent = e.target.value; report = null; renderResult(); renderSide(); },
        }));
    };
    clear(fieldPanel,
      h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'Battlefield')),
      h('div', { class: 'field' },
        h('label', { for: 'terrain' }, 'Terrain'),
        h('select', {
          id: 'terrain', class: 'select select-wide',
          onchange: (e) => { field.terrain = e.target.value; report = null; renderResult(); renderSide(); },
        }, TERRAIN.map((t) => h('option', { value: t.id, selected: t.id === field.terrain }, `${t.name} · ${t.width} width`)))),
      slider('Entrenchment', 'entrenchment', 5),
      slider('Fort level', 'fort', 10),
      h('label', { class: 'check-row' },
        h('span', {}, 'River crossing', h('span', { class: 'sub' }, 'Attacker −30%')),
        h('input', { type: 'checkbox', checked: field.river, onchange: (e) => { field.river = e.target.checked; report = null; renderResult(); renderSide(); } })));
  }

  function renderDice() {
    const input = h('input', {
      class: 'input mono', type: 'number', value: seed, 'aria-label': 'Seed', min: 0, max: 999999999,
      oninput: (e) => { seed = Math.max(0, Math.floor(Number(e.target.value) || 0)); },
    });
    clear(dicePanel,
      h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'Battle dice')),
      h('div', { class: 'field' }, h('label', {}, 'Seed'),
        h('div', { class: 'seed-row' }, input,
          h('button', { class: 'btn', 'aria-label': 'Randomize battle seed', title: 'Randomize', onclick: () => { seed = Math.floor(Math.random() * 99999); input.value = seed; } }, icon('dice')))),
      h('p', { class: 'note', style: { marginTop: 0 } }, 'The same divisions, settings and seed always produce the same report.'),
      h('button', { class: 'btn btn-primary btn-block', style: { marginTop: '12px' }, onclick: fight }, icon('swords'), 'Fight battle'));
  }

  function fight() {
    const { bonus } = doctrineTotals(store.getDoctrine());
    report = simulateBattle(division(attackerKey), division(defenderKey), field, bonus, seed);
    renderResult();
    renderSide();
    if (window.innerWidth < 860) result.scrollIntoView({ behavior: 'smooth' });
  }

  function renderResult() {
    const terrain = TERRAIN.find((t) => t.id === field.terrain);
    const how = h('section', { class: 'panel' },
      h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'How the simulation works')),
      h('div', { class: 'how' },
        h('p', {}, h('strong', {}, 'Attacks & protection'), 'Soft and hard attack are blended against enemy hardness. Defense blocks attackers; breakthrough protects the attacker.'),
        h('p', {}, h('strong', {}, 'Battlefield'), 'Terrain, forts, rivers, entrenchment and excess combat width modify attacks. Engineers improve entrenchment.'),
        h('p', {}, h('strong', {}, 'Losses & victory'), 'Every hit is diced hourly. Organization decides retreat; HP losses estimate manpower and equipment casualties.')));
    if (!report) {
      clear(result,
        h('section', { class: 'awaiting' },
          h('div', { class: 'icon' }, icon('swords')),
          h('h3', {}, 'Awaiting orders'),
          h('p', {}, 'Choose the opposing divisions and battlefield, then fight to reveal organization, strength, casualties and the combat log.'),
          h('div', { class: 'tags' }, h('span', {}, terrain.name), h('span', {}, `${field.entrenchment} entrenchment`), h('span', {}, `Seed ${seed}`))),
        how);
      return;
    }
    const r = report;
    const sideCard = (role, s, won) => h('div', { class: `side-card${won ? ' win' : ''}` },
      h('div', { class: 'role' }, role),
      h('h4', {}, s.name),
      meter('Organization', s.org, s.maxOrg, 'org'),
      meter('HP', s.hp, s.maxHp, 'hp'),
      h('div', { class: 'side-foot' },
        h('span', {}, `${s.manpower.toLocaleString('en-US')} lost`),
        h('span', {}, `${s.ic} IC`),
        h('span', {}, `${s.attacks.toLocaleString('en-US')} attacks · ${s.recon} recon`)));
    clear(result,
      h('section', { class: 'panel' },
        h('div', { class: 'report-head' },
          h('div', {}, h('p', { class: 'eyebrow' }, 'After-action report'), h('h3', {}, r.headline), h('p', { class: 'muted', style: { margin: 0 } }, r.summary)),
          h('div', { class: 'clock' }, icon('clock'), r.durationText)),
        h('div', { class: 'report-strip' },
          kv('Duration', `${r.hours} h`), kv('Attacker hits', r.attacker.hits), kv('Defender hits', r.defender.hits), kv('Frontage', r.modifier.frontage)),
        h('div', { class: 'sides' }, sideCard('Attacker', r.attacker, r.outcome === 'attacker'), sideCard('Defender', r.defender, r.outcome === 'defender'))),
      h('section', { class: 'panel chart' },
        h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'Organization over time')),
        h('div', { class: 'legend' },
          h('span', {}, h('i', { style: { background: 'var(--gold)' } }), r.attacker.name),
          h('span', {}, h('i', { style: { background: '#8fa8d8' } }), r.defender.name)),
        orgChart(r),
        h('div', { class: 'axis' }, h('span', {}, 'Hour 0'), h('span', {}, `Hour ${r.hours}`))),
      h('section', { class: 'panel' },
        h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'Combat log')),
        h('ul', { class: 'log' }, r.log.map((e) => h('li', {}, h('span', { class: 'h' }, `H+${e.h}`), h('span', { class: `kind ${e.kind}` }, e.kind), h('span', {}, e.text))))),
      how);
  }

  function renderSide() {
    const a = division(attackerKey);
    const d = division(defenderKey);
    const { bonus } = doctrineTotals(store.getDoctrine());
    const mod = attackModifier(a, d, field, bonus);
    const card = (role, s) => h('section', { class: 'panel' },
      h('div', { class: 'panel-head', style: { marginBottom: '6px' } }, h('h2', { class: 'h2' }, role)),
      h('h3', { class: 'side-name' }, s.name),
      h('p', { class: 'side-sub' }, `${s.year} equipment · width ${s.width}`),
      h('dl', { class: 'mini-stats' },
        mini('Organization', s.org), mini('HP', s.hp), mini('Soft attack', s.softAttack), mini('Hard attack', s.hardAttack),
        mini('Defense', s.defense), mini('Breakthrough', s.breakthrough), mini('Armor', s.armor), mini('Piercing', s.piercing)));
    clear(sideCol,
      card('Attacker', a),
      card('Defender', d),
      h('section', { class: 'panel' },
        h('div', { class: 'panel-head', style: { marginBottom: '6px' } }, h('h2', { class: 'h2' }, 'Attack modifier')),
        h('div', { class: 'big-pct' }, `${Math.round(mod.total * 100)}%`),
        h('ul', { class: 'kv' },
          h('li', {}, h('span', {}, 'Terrain'), h('span', { class: 'v' }, `×${mod.terrainMult.toFixed(2)}`)),
          h('li', {}, h('span', {}, 'River / forts'), h('span', { class: 'v' }, `${field.river ? 'River' : 'No river'} · ${field.fort} fort`)),
          h('li', {}, h('span', {}, 'Entrenchment'), h('span', { class: 'v' }, `${fmt(mod.entrench)} · ×${mod.entrenchMult.toFixed(2)}`)),
          h('li', {}, h('span', {}, 'Available frontage'), h('span', { class: 'v' }, String(mod.frontage))),
          mod.widthMult < 1 && h('li', {}, h('span', {}, 'Overstacking'), h('span', { class: 'v' }, `×${mod.widthMult.toFixed(2)}`)))));
  }

  function renderAll() { renderOrder(); renderField(); renderDice(); renderResult(); renderSide(); }

  const offs = [
    store.on('doctrine', () => { report = null; renderResult(); renderSide(); }),
    store.on('designs', () => { renderOrder(); renderSide(); }),
  ];
  renderAll();
  return () => { offs.forEach((f) => f()); docBar.cleanup?.(); };
}

function kv(k, v) {
  return h('div', {}, h('div', { class: 'k' }, k), h('div', { class: 'v' }, String(v)));
}
function mini(k, v) {
  return h('div', {}, h('dt', {}, k), h('dd', {}, fmt(v)));
}
function meter(label, value, max, cls) {
  return h('div', { class: `meter ${cls}` },
    h('div', { class: 'row' }, h('span', {}, label), h('span', { class: 'mono' }, `${value.toFixed(1)} / ${max.toFixed(1)}`)),
    h('div', { class: 'track' }, h('span', { style: { width: `${max ? Math.max(0, (value / max) * 100) : 0}%` } })));
}

function orgChart(r) {
  const W = 600;
  const H = 180;
  const maxOrg = Math.max(r.attacker.maxOrg, r.defender.maxOrg, 1);
  const n = Math.max(1, r.timeline.length - 1);
  const pt = (i, v) => `${((i / n) * W).toFixed(1)},${(H - 6 - (v / maxOrg) * (H - 16)).toFixed(1)}`;
  const line = (key) => r.timeline.map((p, i) => pt(i, p[key])).join(' ');
  const grid = [0.25, 0.5, 0.75].map((f) => `<line x1="0" x2="${W}" y1="${(H - 6 - f * (H - 16)).toFixed(1)}" y2="${(H - 6 - f * (H - 16)).toFixed(1)}" stroke="#34342a" stroke-dasharray="3 4"/>`).join('');
  const label = `Organization throughout the battle for ${escapeHtml(r.attacker.name)} and ${escapeHtml(r.defender.name)}`;
  return h('div', {
    html: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${label}">${grid}
      <line x1="0" x2="${W}" y1="${H - 6}" y2="${H - 6}" stroke="#45453a"/>
      <polyline fill="none" stroke="#e8b24a" stroke-width="2" vector-effect="non-scaling-stroke" points="${line('a')}"/>
      <polyline fill="none" stroke="#8fa8d8" stroke-width="2" vector-effect="non-scaling-stroke" points="${line('d')}"/></svg>`,
  });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
