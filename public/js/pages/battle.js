// Battle simulator page: stacks of divisions on each side, each with its own
// doctrine and general, on a battlefield from the game's terrain. One detailed
// run (seeded) plus the odds over many runs.

import { h, clear, icon, fmt } from '../ui.js';
import { DIVISION_TEMPLATES, TERRAIN } from '../data/division.js';
import { computeDivision, lineBattalions, supportCompanies } from '../calc/division.js';
import { doctrineTotals, normalizeDoctrine, grandsOf } from '../calc/doctrine.js';
import { simulateBattle, battleOdds, attackModifier, frontageFor } from '../calc/battle.js';
import { COMBAT_DEFINES, LEADER_TRAITS } from '../data/game.js';
import { EXPERIENCE_LEVELS, combatTraits, leaderModifiers } from '../calc/leader.js';
import { battleTabs } from '../components.js';
import * as store from '../store.js';
import { gameIcon } from '../gameicons.js';

const ODDS_RUNS = 100;
const MAX_DIVISIONS = 12;

export function mount(root) {
  const field = { terrain: 'plains', entrenchment: 2, fort: 0, river: false, directions: 1, air: 'none', night: false };
  const sides = {
    attacker: { entries: [{ key: 'preset:2', count: 2 }], doctrine: 'mine', skill: 3, planning: 0.3, supply: 1, experience: 'trained', leader: { attack: 2, defense: 2, traits: [] } },
    defender: { entries: [{ key: 'preset:1', count: 3 }], doctrine: 'mine', skill: 3, supply: 1, experience: 'trained', leader: { attack: 2, defense: 2, traits: [] } },
  };
  let seed = 1941;
  let report = null;
  let odds = null;

  const attackerPanel = h('section', { class: 'panel' });
  const defenderPanel = h('section', { class: 'panel' });
  const fieldPanel = h('section', { class: 'panel' });
  const dicePanel = h('section', { class: 'panel' });
  const result = h('div', { class: 'stack' });
  const sideCol = h('aside', { class: 'stack col-side' });

  root.append(
    battleTabs('land'),
    h('div', { class: 'battle-head' },
      h('div', {},
        h('p', { class: 'eyebrow' }, 'Operations room'),
        h('h2', { class: 'page-title' }, 'Land battle simulator'),
        h('p', { class: 'lead' }, 'Stack divisions on both sides and fight it out with the game’s combat rules, tactics and terrain.')),
      h('div', { class: 'badge-note' }, icon('info'), 'Game combat rules · weather, supply lines and unit movement left out')),
    h('div', { class: 'layout-battle' },
      h('aside', { class: 'stack' }, attackerPanel, defenderPanel, fieldPanel, dicePanel),
      h('div', { class: 'stack' }, result),
      sideCol));

  // ------------------------------------------------------------ data

  function options() {
    const presets = DIVISION_TEMPLATES.map((t, i) => ({ key: `preset:${i}`, name: t.name, blurb: t.blurb, data: t }));
    const saved = store.listDesigns('division').map((d) => ({ key: `saved:${d.id}`, name: d.name, blurb: 'Saved design', data: d.data }));
    return { presets, saved, all: [...presets, ...saved] };
  }
  const find = (key) => options().all.find((o) => o.key === key) ?? options().presets[0];

  function doctrineFor(side) {
    const choice = sides[side].doctrine;
    if (choice === 'mine') return doctrineTotals(store.getDoctrine());
    if (choice === 'none') return doctrineTotals(normalizeDoctrine({ v: 2, grand: { land: null } }), []);
    return doctrineTotals(normalizeDoctrine({ v: 2, grand: { land: choice } }));
  }

  function divisionsFor(side) {
    const doc = doctrineFor(side);
    const out = [];
    for (const e of sides[side].entries) {
      const o = find(e.key);
      const s = { ...computeDivision(o.data, doc), name: o.name, year: o.data.year, data: o.data, maxEntrenchment: doc.bonus.maxEntrenchment ?? 0 };
      for (let i = 0; i < e.count; i++) out.push(s);
    }
    return out;
  }

  function sideInput(side) {
    const doc = doctrineFor(side);
    const s = sides[side];
    return {
      divisions: divisionsFor(side), skill: s.skill, tactics: doc.tactics, supply: s.supply,
      experience: s.experience, leader: s.leader,
      planning: side === 'attacker' ? s.planning : 0, bonus: doc.bonus,
    };
  }

  const changed = () => { report = null; odds = null; renderAll(); };

  // ------------------------------------------------------------ left column

  function divisionSelect(label, key, onPick) {
    const { presets, saved } = options();
    return h('select', { class: 'select select-wide', 'aria-label': label, onchange: (e) => onPick(e.target.value) },
      h('optgroup', { label: 'Templates' }, presets.map((o) => h('option', { value: o.key, selected: o.key === key }, o.name))),
      saved.length > 0 && h('optgroup', { label: 'My designs' }, saved.map((o) => h('option', { value: o.key, selected: o.key === key }, o.name))));
  }

  function renderSidePanel(panel, side) {
    const s = sides[side];
    const total = s.entries.reduce((a, e) => a + e.count, 0);
    const docSelect = h('select', {
      class: 'select select-wide', 'aria-label': `${side} doctrine`,
      onchange: (e) => { s.doctrine = e.target.value; changed(); },
    },
      h('option', { value: 'mine', selected: s.doctrine === 'mine' }, 'My doctrine (doctrines page)'),
      grandsOf('land').map((g) => h('option', { value: g.id, selected: s.doctrine === g.id }, `${g.name} (base only)`)),
      h('option', { value: 'none', selected: s.doctrine === 'none' }, 'No doctrine'));
    clear(panel,
      h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, side === 'attacker' ? 'Attacker' : 'Defender'),
        h('span', { class: 'muted small' }, `${total} division${total === 1 ? '' : 's'}`)),
      h('div', { class: 'stack-list' }, s.entries.map((e, i) => h('div', { class: 'div-entry' },
        divisionSelect(`${side} division ${i + 1}`, e.key, (k) => { e.key = k; changed(); }),
        h('div', { class: 'count' },
          h('button', { class: 'btn btn-ghost', 'aria-label': `One fewer ${find(e.key).name}`, disabled: e.count <= 1 && s.entries.length <= 1, onclick: () => { if (e.count > 1) e.count--; else s.entries.splice(i, 1); changed(); } }, '−'),
          h('span', { class: 'mono' }, `×${e.count}`),
          h('button', { class: 'btn btn-ghost', 'aria-label': `One more ${find(e.key).name}`, disabled: total >= MAX_DIVISIONS, onclick: () => { e.count++; changed(); } }, '+'))))),
      total < MAX_DIVISIONS && h('button', {
        class: 'btn btn-ghost btn-block', onclick: () => { s.entries.push({ key: s.entries[s.entries.length - 1]?.key ?? 'preset:0', count: 1 }); changed(); },
      }, icon('plus'), 'Add a template'),
      h('div', { class: 'field' }, h('label', {}, 'Doctrine'), docSelect),
      slider('General skill', s.skill, 1, 9, 1, (v) => { s.skill = v; changed(); }, String),
      side === 'attacker' && slider('Planning', Math.round(s.planning * 100), 0, Math.round(COMBAT_DEFINES.PLANNING_MAX * 100), 5, (v) => { s.planning = v / 100; changed(); }, (v) => `+${v}%`),
      slider('Supply', Math.round(s.supply * 100), 0, 100, 10, (v) => { s.supply = v / 100; changed(); },
        (v) => (v >= 100 ? 'full' : `${v}% · ${side === 'attacker' ? 'attack' : 'defense'} ${Math.round((1 - v / 100) * (side === 'attacker' ? COMBAT_DEFINES.COMBAT_SUPPLY_LACK_ATTACKER_ATTACK : COMBAT_DEFINES.COMBAT_SUPPLY_LACK_DEFENDER_DEFEND) * 100)}%`)),
      h('div', { class: 'field' },
        h('label', { for: `${side}-exp` }, 'Experience'),
        h('select', { id: `${side}-exp`, class: 'select select-wide', onchange: (e) => { s.experience = e.target.value; changed(); } },
          EXPERIENCE_LEVELS.map((l) => h('option', { value: l.id, selected: l.id === s.experience }, l.name)))),
      generalBox(side, s));
  }

  function generalBox(side, s) {
    const L = s.leader;
    const mods = leaderModifiers(L);
    const owned = new Set(L.traits);
    const options = combatTraits().filter((t) => !owned.has(t.id));
    return h('details', { class: 'general', open: L.traits.length > 0 || undefined },
      h('summary', {}, 'General', h('span', { class: 'muted small' }, ` · attack ${mods.attackLevel}, defense ${mods.defenseLevel}${L.traits.length ? ` · ${L.traits.length} trait${L.traits.length > 1 ? 's' : ''}` : ''}`)),
      slider('Attack skill', L.attack, 0, 9, 1, (v) => { L.attack = v; changed(); }, (v) => `${v} · +${(v * 2.5).toFixed(1)}% attack`),
      slider('Defense skill', L.defense, 0, 9, 1, (v) => { L.defense = v; changed(); }, (v) => `${v} · +${(v * 2.5).toFixed(1)}% defense`),
      L.traits.length > 0 && h('ul', { class: 'trait-list' }, L.traits.map((id) => h('li', {},
        h('span', { title: traitText(id) }, LEADER_TRAITS[id]?.name ?? id),
        h('button', { class: 'btn btn-ghost', 'aria-label': `Remove ${LEADER_TRAITS[id]?.name ?? id}`, onclick: () => { L.traits = L.traits.filter((t) => t !== id); changed(); } }, icon('x'))))),
      L.traits.length < 6 && h('select', {
        class: 'select select-wide', 'aria-label': `Add a trait to the ${side}'s general`,
        onchange: (e) => { if (e.target.value) { L.traits = [...L.traits, e.target.value]; changed(); } },
      }, h('option', { value: '' }, 'Add a trait…'), options.map((t) => h('option', { value: t.id }, `${t.name} — ${traitText(t.id)}`))));
  }

  function renderField() {
    const terrain = TERRAIN.find((t) => t.id === field.terrain);
    const set = (k, v) => { field[k] = v; changed(); };
    clear(fieldPanel,
      h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'Battlefield')),
      h('div', { class: 'field' },
        h('label', { for: 'terrain' }, 'Terrain'),
        h('select', { id: 'terrain', class: 'select select-wide', onchange: (e) => set('terrain', e.target.value) },
          TERRAIN.map((t) => h('option', { value: t.id, selected: t.id === field.terrain }, `${t.name} · width ${t.width} · attack ${t.attack ? `${Math.round(t.attack * 100)}%` : '±0'}`)))),
      slider('Attack directions', field.directions, 1, 4, 1, (v) => set('directions', v), (v) => `${v} · frontage ${terrain.width + terrain.supportWidth * (v - 1)}`),
      // Above the normal cap only counts for defenders whose doctrine or general raises it.
      slider('Entrenchment', field.entrenchment, 0, COMBAT_DEFINES.UNIT_DIGIN_CAP + 5, 1, (v) => set('entrenchment', v), (v) => (v > COMBAT_DEFINES.UNIT_DIGIN_CAP ? `${v} · needs a higher cap` : String(v))),
      slider('Fort level', field.fort, 0, 10, 1, (v) => set('fort', v), (v) => `${v} · ${Math.round(COMBAT_DEFINES.BASE_FORT_PENALTY * v * 100)}%`),
      h('div', { class: 'field' }, h('label', { for: 'river' }, 'River'),
        h('select', { id: 'river', class: 'select select-wide', onchange: (e) => set('river', e.target.value === 'none' ? false : e.target.value === 'large' ? 'large' : true) },
          h('option', { value: 'none', selected: !field.river }, 'No river'),
          h('option', { value: 'small', selected: field.river === true }, `River (${Math.round(COMBAT_DEFINES.RIVER_CROSSING_PENALTY * 100)}%)`),
          h('option', { value: 'large', selected: field.river === 'large' }, `Large river (${Math.round(COMBAT_DEFINES.RIVER_CROSSING_PENALTY_LARGE * 100)}%)`))),
      h('div', { class: 'field' }, h('label', { for: 'air' }, 'Air superiority'),
        h('select', { id: 'air', class: 'select select-wide', onchange: (e) => set('air', e.target.value) },
          h('option', { value: 'none', selected: field.air === 'none' }, 'Contested'),
          h('option', { value: 'attacker', selected: field.air === 'attacker' }, 'Attacker has it'),
          h('option', { value: 'defender', selected: field.air === 'defender' }, 'Defender has it'))),
      h('label', { class: 'check-row' },
        h('span', {}, 'Night', h('span', { class: 'sub' }, `Attacker ${Math.round(COMBAT_DEFINES.BASE_NIGHT_ATTACK_PENALTY * 100)}%`)),
        h('input', { type: 'checkbox', checked: field.night, onchange: (e) => set('night', e.target.checked) })));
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
      h('p', { class: 'note', style: { marginTop: 0 } }, `The same setup and seed always give the same report. The odds come from ${ODDS_RUNS} runs with different dice.`),
      h('button', { class: 'btn btn-primary btn-block', style: { marginTop: '12px' }, onclick: fight }, icon('swords'), 'Fight battle'));
  }

  function fight() {
    const a = sideInput('attacker');
    const d = sideInput('defender');
    report = simulateBattle(a, d, field, seed);
    odds = battleOdds(a, d, field, ODDS_RUNS, seed);
    renderResult();
    if (window.innerWidth < 860) result.scrollIntoView({ behavior: 'smooth' });
  }

  // ------------------------------------------------------------ result

  function renderResult() {
    const terrain = TERRAIN.find((t) => t.id === field.terrain);
    const how = h('section', { class: 'panel' },
      h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'How the simulation works')),
      h('div', { class: 'how' },
        h('p', {}, h('strong', {}, 'Attacks & protection'), 'Each hour every frontline division fires soft and hard attacks at an enemy division, blended by its hardness. Defense (breakthrough for the attacker) stops 90% of attacks while it lasts, then 60%.'),
        h('p', {}, h('strong', {}, 'Damage'), 'Hits roll organization and strength dice. Piercing below the target’s armor cuts the damage; armor the enemy cannot pierce adds dice. Values come from the game’s defines.'),
        h('p', {}, h('strong', {}, 'Tactics & width'), 'Every 12 hours both sides pick a game tactic; a counter cancels it. Divisions over the frontage wait in reserve and join as space frees up. Out of organization means a retreat.')));
    if (!report) {
      clear(result,
        h('section', { class: 'awaiting' },
          h('div', { class: 'icon' }, icon('swords')),
          h('h3', {}, 'Awaiting orders'),
          h('p', {}, 'Set up both sides and the battlefield, then fight to see the odds, a full after-action report and the combat log.'),
          h('div', { class: 'tags' }, h('span', {}, terrain.name), h('span', {}, `Frontage ${frontageFor(field)}`), h('span', {}, `Seed ${seed}`))),
        how);
      return;
    }
    const r = report;
    const pct = (v) => `${Math.round(v * 100)}%`;
    const sideCard = (role, s, won) => h('div', { class: `side-card${won ? ' win' : ''}` },
      h('div', { class: 'role' }, role),
      h('h4', {}, s.name),
      meter('Organization', s.org, s.maxOrg, 'org'),
      meter('Strength', s.hp, s.maxHp, 'hp'),
      h('ul', { class: 'div-states' }, s.divisions.map((d) => h('li', { class: `st-${d.state}` },
        h('span', { class: 'n' }, d.name),
        h('span', { class: 'st' }, d.state === 'retreated' ? `retreated H+${d.leftAt}` : d.state === 'reserve' ? 'in reserve' : `org ${fmt(d.org)}`)))),
      h('div', { class: 'side-foot' },
        h('span', {}, `${s.manpower.toLocaleString('en-US')} casualties`),
        h('span', {}, `${s.ic.toLocaleString('en-US')} IC of equipment`),
        h('span', {}, `${s.attacks.toLocaleString('en-US')} attacks · ${s.hits.toLocaleString('en-US')} hits`)));
    clear(result,
      odds && h('section', { class: 'panel odds' },
        h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, `Odds over ${odds.runs} battles`)),
        h('div', { class: 'odds-bar', role: 'img', 'aria-label': `Attacker wins ${pct(odds.attackerWin)}, defender holds ${pct(odds.defenderWin)}` },
          odds.attackerWin > 0 && h('span', { class: 'a', style: { width: pct(odds.attackerWin) } }, odds.attackerWin >= 0.12 ? `Attacker ${pct(odds.attackerWin)}` : ''),
          odds.stalemate > 0 && h('span', { class: 's', style: { width: pct(odds.stalemate) } }),
          odds.defenderWin > 0 && h('span', { class: 'd', style: { width: pct(odds.defenderWin) } }, odds.defenderWin >= 0.12 ? `Defender ${pct(odds.defenderWin)}` : '')),
        h('div', { class: 'report-strip' },
          kv('Attacker wins', pct(odds.attackerWin)),
          kv('Typical length', `${odds.medianHours} h`),
          kv('Attacker losses', odds.attackerLosses.toLocaleString('en-US')),
          kv('Defender losses', odds.defenderLosses.toLocaleString('en-US'))),
        h('p', { class: 'note', style: { margin: 0 } }, `80% of battles end between ${odds.p10Hours} and ${odds.p90Hours} hours.`)),
      h('section', { class: 'panel' },
        h('div', { class: 'report-head' },
          h('div', {}, h('p', { class: 'eyebrow' }, `After-action report · seed ${seed}`), h('h3', {}, r.headline), h('p', { class: 'muted', style: { margin: 0 } }, r.summary)),
          h('div', { class: 'clock' }, icon('clock'), r.durationText)),
        h('div', { class: 'report-strip' },
          kv('Duration', `${r.hours} h`), kv('Attacker hits', r.attacker.hits.toLocaleString('en-US')), kv('Defender hits', r.defender.hits.toLocaleString('en-US')), kv('Frontage', r.frontage)),
        h('div', { class: 'sides' }, sideCard('Attacker', r.attacker, r.outcome === 'attacker'), sideCard('Defender', r.defender, r.outcome === 'defender'))),
      h('section', { class: 'panel chart' },
        h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'Organization over time')),
        h('div', { class: 'legend' },
          h('span', {}, h('i', { style: { background: 'var(--gold)' } }), 'Attacker'),
          h('span', {}, h('i', { style: { background: '#8fa8d8' } }), 'Defender')),
        orgChart(r),
        h('div', { class: 'axis' }, h('span', {}, 'Hour 0'), h('span', {}, `Hour ${r.hours}`))),
      h('section', { class: 'panel' },
        h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'Combat log')),
        h('ul', { class: 'log' }, r.log.map((e) => h('li', {}, h('span', { class: 'h' }, `H+${e.h}`), h('span', { class: `kind ${e.kind}` }, e.kind), h('span', {}, e.text))))),
      how);
  }

  // ------------------------------------------------------------ right column

  function composition(data) {
    const counts = new Map();
    for (const b of [...lineBattalions(data), ...supportCompanies(data)]) counts.set(b.id, { b, n: (counts.get(b.id)?.n ?? 0) + 1 });
    return h('div', { class: 'compo' }, [...counts.values()].map(({ b, n }) => h('span', { class: 'compo-item', title: `${n}× ${b.name}` },
      gameIcon('unit', b.id, { cls: 'compo-icon', alt: b.name }) ?? b.unit.abbreviation, n > 1 && h('span', { class: 'n' }, `×${n}`))));
  }

  function renderSide() {
    const a = divisionsFor('attacker');
    const d = divisionsFor('defender');
    const mod = attackModifier(a[0], d[0], field);
    const card = (role, list) => {
      const unique = [...new Map(list.map((s) => [s.name, s])).values()];
      const total = (k) => list.reduce((acc, s) => acc + (s[k] ?? 0), 0);
      return h('section', { class: 'panel' },
        h('div', { class: 'panel-head', style: { marginBottom: '6px' } }, h('h2', { class: 'h2' }, role), h('span', { class: 'muted small' }, `width ${total('width')}`)),
        unique.map((s) => h('div', { class: 'side-div' },
          h('h3', { class: 'side-name' }, s.name),
          h('p', { class: 'side-sub' }, `${s.year} equipment · width ${s.width} · ${list.filter((x) => x.name === s.name).length}×`),
          composition(s.data))),
        h('dl', { class: 'mini-stats' },
          mini('Organization', list.length ? total('org') / list.length : 0), mini('Strength', total('hp')),
          mini('Soft attack', total('softAttack')), mini('Hard attack', total('hardAttack')),
          mini('Defense', total('defense')), mini('Breakthrough', total('breakthrough')),
          mini('Armor (best)', Math.max(0, ...list.map((s) => s.armor))), mini('Piercing (best)', Math.max(0, ...list.map((s) => s.piercing)))));
    };
    const row = (k, v) => h('li', {}, h('span', {}, k), h('span', { class: 'v' }, v));
    const sign = (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`;
    const frontage = frontageFor(field);
    const aw = a.reduce((x, s) => x + s.width, 0);
    clear(sideCol,
      card('Attacker', a),
      card('Defender', d),
      h('section', { class: 'panel' },
        h('div', { class: 'panel-head', style: { marginBottom: '6px' } }, h('h2', { class: 'h2' }, 'Attack modifier')),
        h('div', { class: 'big-pct' }, `${Math.round(mod.total * 100)}%`),
        h('ul', { class: 'kv' },
          row('Terrain', sign(mod.terrainMod)),
          mod.riverMod !== 0 && row('River crossing', sign(mod.riverMod)),
          mod.fortMod !== 0 && row('Forts', sign(mod.fortMod)),
          row('Entrenchment', `${fmt(mod.entrench)} · ${sign(mod.entrenchMod)}`),
          mod.nightMod !== 0 && row('Night', sign(mod.nightMod)),
          sides.attacker.planning > 0 && row('Planning (decays 1%/h)', `+${Math.round(sides.attacker.planning * 100)}%`),
          row('Attacker general', `+${Math.round(leaderModifiers(sides.attacker.leader).attack * 100)}% attack`),
          row('Defender general', `+${Math.round(leaderModifiers(sides.defender.leader).defense * 100)}% defense`),
          row('Frontage', `${aw} of ${frontage}${aw > frontage * 1.33 ? ' · rest in reserve' : ''}`))));
  }

  function renderAll() {
    renderSidePanel(attackerPanel, 'attacker');
    renderSidePanel(defenderPanel, 'defender');
    renderField(); renderDice(); renderResult(); renderSide();
  }

  const offs = [
    store.on('doctrine', changed),
    store.on('designs', renderAll),
  ];
  renderAll();
  return () => { offs.forEach((f) => f()); };
}

/** One line describing what a trait does in battle. */
function traitText(id) {
  const m = leaderModifiers({ traits: [id] });
  const parts = Object.entries(m.describe).map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${Number.isInteger(v) ? v : `${Math.round(v * 100)}%`}`);
  if (LEADER_TRAITS[id]?.attackSkill) parts.push(`attack skill +${LEADER_TRAITS[id].attackSkill}`);
  if (LEADER_TRAITS[id]?.defenseSkill) parts.push(`defense skill +${LEADER_TRAITS[id].defenseSkill}`);
  return parts.join(', ');
}

function slider(label, value, min, max, step, onChange, show) {
  const val = h('span', { class: 'mono' }, show(value));
  return h('div', { class: 'field' },
    h('div', { class: 'lbl' }, h('span', {}, label), val),
    h('input', {
      class: 'range', type: 'range', min, max, step, value, 'aria-label': label,
      oninput: (e) => { val.textContent = show(Number(e.target.value)); },
      onchange: (e) => onChange(Number(e.target.value)),
    }));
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
  const n = Math.max(1, r.timeline.length - 1);
  const pt = (i, v) => `${((i / n) * W).toFixed(1)},${(H - 6 - (v / 100) * (H - 16)).toFixed(1)}`;
  const line = (key) => r.timeline.map((p, i) => pt(i, p[key])).join(' ');
  const grid = [0.25, 0.5, 0.75].map((f) => `<line x1="0" x2="${W}" y1="${(H - 6 - f * (H - 16)).toFixed(1)}" y2="${(H - 6 - f * (H - 16)).toFixed(1)}" stroke="#34342a" stroke-dasharray="3 4"/>`).join('');
  return h('div', {
    html: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Organization of both sides, as a share of their maximum, through the battle">${grid}
      <line x1="0" x2="${W}" y1="${H - 6}" y2="${H - 6}" stroke="#45453a"/>
      <polyline fill="none" stroke="#e8b24a" stroke-width="2" vector-effect="non-scaling-stroke" points="${line('a')}"/>
      <polyline fill="none" stroke="#8fa8d8" stroke-width="2" vector-effect="non-scaling-stroke" points="${line('d')}"/></svg>`,
  });
}
