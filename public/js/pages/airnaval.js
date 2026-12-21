// Air and naval battle simulators: wings of plane designs or task forces of
// ship designs (presets or the user's saved designs) fighting each other.

import { h, clear, icon, fmt } from '../ui.js';
import { PRESETS } from '../data/presets.js';
import { computeDesign } from '../calc/designer.js';
import { EXPERIENCE_LEVELS } from '../calc/leader.js';
import { simulateAirBattle, airOdds, killChance } from '../calc/airbattle.js';
import { simulateNavalBattle, navalOdds, shipRole } from '../calc/navalbattle.js';
import { battleTabs } from '../components.js';
import { gameIcon } from '../gameicons.js';
import * as store from '../store.js';

const ODDS_RUNS = 100;
const MAX_GROUPS = 6;

const CONFIG = {
  air: {
    kind: 'plane', unit: 'plane', units: 'planes', title: 'Air battle simulator', eyebrow: 'Air staff',
    lead: 'Send wings of your plane designs against each other and see who wins the skies.',
    note: 'Game air combat defines · missions, weather and radar left out',
    sides: ['Side A', 'Side B'], max: 500, step: 10,
    start: [[{ key: 'preset:0', count: 100 }], [{ key: 'preset:1', count: 100 }]],
  },
  naval: {
    kind: 'ship', unit: 'ship', units: 'ships', title: 'Naval battle simulator', eyebrow: 'Admiralty',
    lead: 'Put task forces of your ship designs against each other in a surface battle.',
    note: 'Game naval combat defines · positioning, spotting and weather left out',
    sides: ['Side A', 'Side B'], max: 30, step: 1,
    start: [[{ key: 'preset:4', count: 1 }, { key: 'preset:0', count: 4 }], [{ key: 'preset:3', count: 2 }, { key: 'preset:0', count: 4 }]],
  },
};

export function page(mode) {
  return { mount: (root) => mount(root, mode) };
}

function mount(root, mode) {
  const cfg = CONFIG[mode];
  const sides = cfg.start.map((groups, i) => ({ name: cfg.sides[i], experience: 'trained', groups: groups.map((g) => ({ ...g })) }));
  const opts = { days: 3, seed: 1940 };
  let report = null;
  let odds = null;

  const panels = [h('section', { class: 'panel' }), h('section', { class: 'panel' })];
  const runPanel = h('section', { class: 'panel' });
  const result = h('div', { class: 'stack' });
  const sideCol = h('aside', { class: 'stack col-side' });
  root.append(
    battleTabs(mode),
    h('div', { class: 'battle-head' },
      h('div', {}, h('p', { class: 'eyebrow' }, cfg.eyebrow), h('h2', { class: 'page-title' }, cfg.title), h('p', { class: 'lead' }, cfg.lead)),
      h('div', { class: 'badge-note' }, icon('info'), cfg.note)),
    h('div', { class: 'layout-battle' }, h('aside', { class: 'stack' }, ...panels, runPanel), h('div', { class: 'stack' }, result), sideCol));

  function options() {
    const presets = (PRESETS[cfg.kind] ?? []).map((p, i) => ({ key: `preset:${i}`, name: p.name, data: p }));
    const saved = store.listDesigns(cfg.kind).map((d) => ({ key: `saved:${d.id}`, name: d.name, data: d.data }));
    return { presets, saved, all: [...presets, ...saved] };
  }
  const find = (key) => options().all.find((o) => o.key === key) ?? options().presets[0];
  const statsCache = new Map();
  const statsOf = (o) => {
    const k = `${o.key}|${JSON.stringify(o.data)}`;
    if (!statsCache.has(k)) statsCache.set(k, computeDesign(o.data).stats ?? {});
    return statsCache.get(k);
  };
  const input = (s) => ({
    name: s.name,
    [mode === 'air' ? 'wings' : 'ships']: s.groups.map((g) => {
      const o = find(g.key);
      return { name: o.name, frame: o.data.frame, count: g.count, stats: statsOf(o), experience: s.experience };
    }),
  });
  const changed = () => { report = null; odds = null; render(); };

  function sidePanel(panel, s, i) {
    const { presets, saved } = options();
    const total = s.groups.reduce((a, g) => a + g.count, 0);
    clear(panel,
      h('div', { class: 'panel-head' },
        h('input', { class: 'name-input side-name-input', value: s.name, 'aria-label': `Name of side ${i + 1}`, maxlength: 30, onchange: (e) => { s.name = e.target.value.trim() || cfg.sides[i]; changed(); } }),
        h('span', { class: 'muted small' }, `${total} ${total === 1 ? cfg.unit : cfg.units}`)),
      h('div', { class: 'stack-list' }, s.groups.map((g, gi) => h('div', { class: 'div-entry' },
        h('select', { class: 'select select-wide', 'aria-label': `${s.name} ${cfg.unit} type ${gi + 1}`, onchange: (e) => { g.key = e.target.value; changed(); } },
          h('optgroup', { label: 'Presets' }, presets.map((o) => h('option', { value: o.key, selected: o.key === g.key }, o.name))),
          saved.length > 0 && h('optgroup', { label: 'My designs' }, saved.map((o) => h('option', { value: o.key, selected: o.key === g.key }, o.name)))),
        h('div', { class: 'count' },
          h('button', { class: 'btn btn-ghost', 'aria-label': `Fewer ${find(g.key).name}`, onclick: () => { if (g.count > cfg.step) g.count -= cfg.step; else if (s.groups.length > 1) s.groups.splice(gi, 1); else g.count = Math.max(1, g.count - 1); changed(); } }, '−'),
          h('input', {
            class: 'input mono count-input', type: 'number', min: 1, max: cfg.max, value: g.count, 'aria-label': `How many ${find(g.key).name}`,
            onchange: (e) => { g.count = Math.max(1, Math.min(cfg.max, Math.round(Number(e.target.value) || 1))); changed(); },
          }),
          h('button', { class: 'btn btn-ghost', 'aria-label': `More ${find(g.key).name}`, onclick: () => { g.count = Math.min(cfg.max, g.count + cfg.step); changed(); } }, '+'))))),
      s.groups.length < MAX_GROUPS && h('button', {
        class: 'btn btn-ghost btn-block', onclick: () => { s.groups.push({ key: s.groups[s.groups.length - 1]?.key ?? 'preset:0', count: cfg.step }); changed(); },
      }, icon('plus'), mode === 'air' ? 'Add a wing' : 'Add ships'),
      h('div', { class: 'field' },
        h('label', { for: `${mode}-exp-${i}` }, mode === 'air' ? 'Pilot experience' : 'Crew experience'),
        h('select', { id: `${mode}-exp-${i}`, class: 'select select-wide', onchange: (e) => { s.experience = e.target.value; changed(); } },
          EXPERIENCE_LEVELS.map((l) => h('option', { value: l.id, selected: l.id === s.experience }, l.name)))));
  }

  function runSettings() {
    const seedInput = h('input', { class: 'input mono', type: 'number', value: opts.seed, min: 0, 'aria-label': 'Seed', oninput: (e) => { opts.seed = Math.max(0, Math.floor(Number(e.target.value) || 0)); } });
    clear(runPanel,
      h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'Battle dice')),
      mode === 'air' && h('div', { class: 'field' },
        h('div', { class: 'lbl' }, h('span', {}, 'Days of fighting'), h('span', { class: 'mono' }, String(opts.days))),
        h('input', { class: 'range', type: 'range', min: 1, max: 14, value: opts.days, 'aria-label': 'Days of fighting', onchange: (e) => { opts.days = Number(e.target.value); changed(); } })),
      h('div', { class: 'field' }, h('label', {}, 'Seed'),
        h('div', { class: 'seed-row' }, seedInput,
          h('button', { class: 'btn', 'aria-label': 'Randomize battle seed', onclick: () => { opts.seed = Math.floor(Math.random() * 99999); seedInput.value = opts.seed; } }, icon('dice')))),
      h('button', { class: 'btn btn-primary btn-block', style: { marginTop: '12px' }, onclick: fight }, icon('swords'), 'Fight battle'));
  }

  function fight() {
    const a = input(sides[0]);
    const b = input(sides[1]);
    if (mode === 'air') {
      report = simulateAirBattle(a, b, { days: opts.days, seed: opts.seed });
      odds = airOdds(a, b, { days: opts.days, seed: opts.seed }, ODDS_RUNS);
    } else {
      report = simulateNavalBattle(a, b, { seed: opts.seed });
      odds = navalOdds(a, b, { seed: opts.seed }, ODDS_RUNS);
    }
    renderResult();
    if (window.innerWidth < 860) result.scrollIntoView({ behavior: 'smooth' });
  }

  function renderResult() {
    const how = h('section', { class: 'panel' },
      h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'How the simulation works')),
      mode === 'air'
        ? h('div', { class: 'how' },
          h('p', {}, h('strong', {}, 'Engagements'), 'Wings meet every 4 hours. Up to three planes can shoot at each enemy plane; fighters go after enemy fighters first.'),
          h('p', {}, h('strong', {}, 'Shooting down'), 'Air attack against air defense sets the chance. Being faster raises it, a more agile target lowers it, as the game’s air defines say.'),
          h('p', {}, h('strong', {}, 'Air superiority'), 'Each side’s surviving fighter strength. A wing down to 30% of its planes pulls back.'))
        : h('div', { class: 'how' },
          h('p', {}, h('strong', {}, 'Guns'), 'Light guns fire every hour, heavy guns every 2, torpedoes every 4 once the fleets close in. Speed and a small silhouette make ships harder to hit.'),
          h('p', {}, h('strong', {}, 'Armor'), 'Piercing below the target’s armor cuts the damage; piercing it makes critical hits likelier. Torpedo hits can be critical too.'),
          h('p', {}, h('strong', {}, 'Screens & carriers'), 'About three screens per capital ship keep fire off the big ships. Carriers launch strikes that enemy anti-air thins out.')));
    if (!report) {
      clear(result,
        h('section', { class: 'awaiting' },
          h('div', { class: 'icon' }, icon('swords')),
          h('h3', {}, 'Awaiting orders'),
          h('p', {}, `Pick ${cfg.units} for both sides, then fight to see the odds, the battle report and the log.`)),
        how);
      return;
    }
    const pct = (v) => `${Math.round(v * 100)}%`;
    const [na, nb] = [report.a.name, report.b.name];
    const aWin = odds.aWin;
    const bWin = odds.bWin;
    const mid = mode === 'air' ? odds.contested : odds.draw;
    const lossesA = mode === 'air' ? odds.aLost : odds.aSunk.toFixed(1);
    const lossesB = mode === 'air' ? odds.bLost : odds.bSunk.toFixed(1);
    const groupRows = (side) => (mode === 'air'
      ? side.wings.map((w) => h('li', { class: w.broken ? 'st-retreated' : 'st-front' }, h('span', { class: 'n' }, w.name), h('span', { class: 'st' }, `${w.lost} lost · ${w.kills} kills${w.broken ? ' · pulled back' : ''}`)))
      : side.groups.map((g) => h('li', { class: g.sunk ? 'st-retreated' : 'st-front' }, h('span', { class: 'n' }, `${g.count}× ${g.name}`), h('span', { class: 'st' }, `${g.sunk} sunk · ${g.retreated} broke off`))));
    const card = (role, side, won) => h('div', { class: `side-card${won ? ' win' : ''}` },
      h('div', { class: 'role' }, role), h('h4', {}, side.name),
      mode === 'air'
        ? meter('Planes', side.planes - 0, side.start)
        : meter('Ships afloat', side.ships - side.sunk, side.ships),
      h('ul', { class: 'div-states' }, groupRows(side)),
      h('div', { class: 'side-foot' },
        mode === 'air' ? h('span', {}, `${side.lost} planes lost · ${side.kills} shot down`) : h('span', {}, `${side.sunk} sunk · ${side.damage.toLocaleString('en-US')} damage dealt`),
        h('span', {}, `${side.ic.toLocaleString('en-US')} IC lost`)));
    clear(result,
      h('section', { class: 'panel odds' },
        h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, `Odds over ${odds.runs} battles`)),
        h('div', { class: 'odds-bar', role: 'img', 'aria-label': `${na} wins ${pct(aWin)}, ${nb} wins ${pct(bWin)}` },
          aWin > 0 && h('span', { class: 'a', style: { width: pct(aWin) } }, aWin >= 0.15 ? `${na} ${pct(aWin)}` : ''),
          mid > 0 && h('span', { class: 's', style: { width: pct(mid) } }, mid >= 0.2 ? (mode === 'air' ? 'Contested' : 'Indecisive') : ''),
          bWin > 0 && h('span', { class: 'd', style: { width: pct(bWin) } }, bWin >= 0.15 ? `${nb} ${pct(bWin)}` : '')),
        h('div', { class: 'report-strip' },
          kv(`${na} wins`, pct(aWin)),
          kv(mode === 'air' ? 'Air superiority' : 'Typical length', mode === 'air' ? `${pct(odds.superiority)} ${na}` : `${Math.round(odds.hours)} h`),
          kv(`${na} ${mode === 'air' ? 'planes lost' : 'ships sunk'}`, lossesA),
          kv(`${nb} ${mode === 'air' ? 'planes lost' : 'ships sunk'}`, lossesB))),
      h('section', { class: 'panel' },
        h('div', { class: 'report-head' },
          h('div', {}, h('p', { class: 'eyebrow' }, `Battle report · seed ${opts.seed}`), h('h3', {}, report.headline), h('p', { class: 'muted', style: { margin: 0 } }, report.summary)),
          h('div', { class: 'clock' }, icon('clock'), `${report.hours} h`)),
        h('div', { class: 'sides' }, card('Side A', report.a, report.outcome === 'a'), card('Side B', report.b, report.outcome === 'b'))),
      h('section', { class: 'panel chart' },
        h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, mode === 'air' ? 'Planes in the air' : 'Fleet strength')),
        h('div', { class: 'legend' }, h('span', {}, h('i', { style: { background: 'var(--gold)' } }), na), h('span', {}, h('i', { style: { background: '#8fa8d8' } }), nb)),
        chart(report, mode),
        h('div', { class: 'axis' }, h('span', {}, 'Start'), h('span', {}, `Hour ${report.hours}`))),
      h('section', { class: 'panel' },
        h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'Battle log')),
        h('ul', { class: 'log' }, report.log.map((e) => h('li', {}, h('span', { class: 'h' }, `H+${e.h}`), h('span', { class: `kind ${e.kind}` }, e.kind), h('span', {}, e.text))))),
      how);
  }

  function renderSide() {
    const card = (s, i) => {
      const rows = s.groups.map((g) => {
        const o = find(g.key);
        const st = statsOf(o);
        return h('div', { class: 'side-div' },
          h('div', { class: 'side-row' },
            gameIcon('equipment', o.data.frame, { cls: 'side-icon', alt: '' }),
            h('div', {}, h('h3', { class: 'side-name' }, o.name), h('p', { class: 'side-sub' }, `${g.count}× · ${mode === 'naval' ? shipRole(o.data.frame) : `${Math.round(st.maximum_speed ?? 0)} km/h`}`))),
          h('dl', { class: 'mini-stats' }, ...(mode === 'air'
            ? [mini('Air attack', st.air_attack), mini('Air defense', st.air_defence), mini('Agility', st.air_agility), mini('Speed', st.maximum_speed)]
            : [mini('Light attack', st.lg_attack), mini('Heavy attack', st.hg_attack), mini('Torpedo', st.torpedo_attack), mini('Armor', st.armor_value),
              mini('Strength', st.max_strength), mini('Speed', st.naval_speed), mini('Anti-air', st.anti_air_attack), mini('Anti-sub', st.sub_attack)])));
      });
      return h('section', { class: 'panel' }, h('div', { class: 'panel-head', style: { marginBottom: '6px' } }, h('h2', { class: 'h2' }, s.name)), rows);
    };
    const extra = [];
    if (mode === 'air') {
      // Chance per shot for the first wing of each side against the other's first wing.
      const w = (s) => { const o = find(s.groups[0].key); const st = statsOf(o); return { attack: st.air_attack ?? 0, defense: Math.max(1, st.air_defence ?? 1), agility: Math.max(1, st.air_agility ?? 1), speed: Math.max(1, st.maximum_speed ?? 1), exp: 0 }; };
      const [a, b] = [w(sides[0]), w(sides[1])];
      extra.push(h('section', { class: 'panel' },
        h('div', { class: 'panel-head', style: { marginBottom: '6px' } }, h('h2', { class: 'h2' }, 'Shoot-down chance')),
        h('ul', { class: 'kv' },
          h('li', {}, h('span', {}, `${sides[0].name} → ${sides[1].name}`), h('span', { class: 'v' }, `${(killChance(a, b) * 100).toFixed(1)}%`)),
          h('li', {}, h('span', {}, `${sides[1].name} → ${sides[0].name}`), h('span', { class: 'v' }, `${(killChance(b, a) * 100).toFixed(1)}%`))),
        h('p', { class: 'note' }, 'Per shot, first wing against first wing.')));
    }
    clear(sideCol, card(sides[0], 0), card(sides[1], 1), ...extra);
  }

  function render() {
    sidePanel(panels[0], sides[0], 0);
    sidePanel(panels[1], sides[1], 1);
    runSettings();
    renderResult();
    renderSide();
  }
  const off = store.on('designs', render);
  render();
  return () => off();
}

function kv(k, v) { return h('div', {}, h('div', { class: 'k' }, k), h('div', { class: 'v' }, String(v))); }
function mini(k, v) { return h('div', {}, h('dt', {}, k), h('dd', {}, fmt(v ?? 0))); }
function meter(label, value, max) {
  return h('div', { class: 'meter' },
    h('div', { class: 'row' }, h('span', {}, label), h('span', { class: 'mono' }, `${value} / ${max}`)),
    h('div', { class: 'track' }, h('span', { style: { width: `${max ? Math.max(0, (value / max) * 100) : 0}%` } })));
}

function chart(r, mode) {
  const W = 600;
  const H = 180;
  const pts = r.timeline;
  const n = Math.max(1, pts.length - 1);
  const top = mode === 'air' ? Math.max(1, pts[0].a, pts[0].b) : 100;
  const pt = (i, v) => `${((i / n) * W).toFixed(1)},${(H - 6 - (v / top) * (H - 16)).toFixed(1)}`;
  const line = (key) => pts.map((p, i) => pt(i, p[key])).join(' ');
  return h('div', {
    html: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${mode === 'air' ? 'Planes left on each side' : 'Strength of each fleet'} through the battle">
      <line x1="0" x2="${W}" y1="${H - 6}" y2="${H - 6}" stroke="#45453a"/>
      <polyline fill="none" stroke="#e8b24a" stroke-width="2" vector-effect="non-scaling-stroke" points="${line('a')}"/>
      <polyline fill="none" stroke="#8fa8d8" stroke-width="2" vector-effect="non-scaling-stroke" points="${line('b')}"/></svg>`,
  });
}
