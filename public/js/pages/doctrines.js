// Doctrine page: the game's 1.20 doctrine screen. Per folder pick a grand
// doctrine; per track pick a subdoctrine and set how far it is mastered.

import { h, clear, icon } from '../ui.js';
import {
  FOLDERS, DIVISION_FOLDERS, grandsOf, tracksOf, trackById, subsForTrack, subById,
  setGrand, setSub, setMastery, activeEffects, effectLines, doctrineTotals,
} from '../calc/doctrine.js';
import * as store from '../store.js';
import { gameIcon } from '../gameicons.js';

const lines = (e, max = Infinity) => {
  const all = effectLines(e);
  return h('ul', { class: 'eff' },
    all.slice(0, max).map((l) => h('li', { class: l.good ? '' : 'neg' }, l.text)),
    all.length > max && h('li', { class: 'more' }, `+${all.length - max} more`));
};

export function mount(root) {
  let folder = 'land';
  const tabs = h('div', { class: 'doc-tabs', role: 'tablist', 'aria-label': 'Doctrine folders' });
  const grandPanel = h('section', { class: 'panel' });
  const tracksBox = h('div', { class: 'stack' });
  const totals = h('section', { class: 'panel col-stats' });
  root.append(h('div', { class: 'stack' }, tabs, grandPanel, h('div', { class: 'layout-2' }, tracksBox, totals)));

  function render() {
    const ds = store.getDoctrine();
    const set = (next) => store.setDoctrine(next);

    clear(tabs, FOLDERS.map((f) => h('button', {
      class: 'doc-tab', role: 'tab', 'aria-selected': String(f.id === folder),
      onclick: () => { folder = f.id; render(); },
    }, gameIcon('doctrine', `folder:${f.id}`, { cls: 'tab-icon' }), f.name)));

    const grands = grandsOf(folder);
    const grand = grands.find((g) => g.id === ds.grand[folder]) ?? grands[0];
    clear(grandPanel,
      h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'Grand doctrine'),
        !DIVISION_FOLDERS.includes(folder) && h('span', { class: 'muted small' }, 'Shown for reference — it does not change land divisions')),
      h('div', { class: 'doc-choices' }, grands.map((g) => h('button', {
        class: 'doc-choice', 'aria-pressed': String(g.id === grand.id),
        onclick: () => set(setGrand(ds, folder, g.id)),
      }, gameIcon('doctrine', g.id, { cls: 'doc-icon' }), h('span', { class: 't' }, g.name), lines(g, 3)))));

    clear(tracksBox, tracksOf(folder).map((trackId) => {
      const track = trackById(trackId);
      const chosen = subById(ds.sub[trackId]);
      const mastery = chosen ? ds.mastery[chosen.id] ?? 0 : 0;
      const milestone = grand.milestones?.find((m) => m.track === trackId);
      const mastered = chosen && mastery >= chosen.rewards.length;
      return h('section', { class: 'panel doc-track' },
        h('div', { class: 'panel-head' },
          gameIcon('doctrine', `track:${trackId}`, { cls: 'track-icon' }),
          h('h2', { class: 'h2' }, track.name)),
        h('div', { class: 'sub-options' }, subsForTrack(trackId).map((s) => {
          const elsewhere = Object.entries(ds.sub).find(([t, id]) => id === s.id && t !== trackId);
          return h('button', {
            class: 'sub-opt', 'aria-pressed': String(s.id === chosen?.id), disabled: Boolean(elsewhere),
            title: elsewhere ? `Already chosen for ${trackById(elsewhere[0]).name}` : s.desc,
            onclick: () => set(setSub(ds, trackId, s.id)),
          }, gameIcon('doctrine', s.id, { cls: 'opt-icon' }), h('span', { class: 't' }, s.name), s.requiresDlc && h('span', { class: 'dlc' }, s.requiresDlc));
        })),
        chosen
          ? h('div', { class: 'sub-detail' },
            h('p', { class: 'd' }, chosen.desc),
            lines(chosen),
            h('div', { class: 'label-caps' }, `Mastery rewards · ${mastery}/${chosen.rewards.length}`),
            h('ol', { class: 'rewards' }, chosen.rewards.map((r, i) => {
              const on = i < mastery;
              return h('li', { class: `reward${on ? ' on' : ''}` },
                h('button', {
                  class: 'reward-btn', 'aria-pressed': String(on),
                  'aria-label': `${on ? 'Unlearn' : 'Master up to'} ${r.name}`,
                  onclick: () => set(setMastery(ds, chosen.id, on && i === mastery - 1 ? i : i + 1)),
                }, on ? icon('check') : String(i + 1)),
                h('div', {}, h('div', { class: 't' }, r.name), lines(r)));
            })))
          : h('p', { class: 'empty' }, 'Pick a subdoctrine for this track.'),
        milestone && h('div', { class: `milestone${mastered ? ' on' : ''}` },
          h('div', { class: 'label-caps' }, mastered ? 'Milestone reached' : 'Milestone — master this track to unlock'),
          lines(milestone)));
    }));

    const effects = activeEffects(ds, [folder]);
    const t = doctrineTotals(ds);
    clear(totals,
      h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'Active effects'),
        folder === 'land' && h('span', { class: 'muted small' }, `${t.picked}/${t.total} tracks`)),
      effects.length
        ? effects.map((e) => h('div', { class: `eff-group k-${e.kind}` }, h('h3', { class: 'h3' }, e.name), lines(e)))
        : h('p', { class: 'empty' }, 'Nothing chosen yet.'),
      h('p', { class: 'note' }, DIVISION_FOLDERS.includes(folder)
        ? 'Unit modifiers apply to matching battalions in the division designer and the battle simulator.'
        : 'Air and naval doctrines are listed for planning; the land designers do not use them.'));
  }

  const off = store.on('doctrine', render);
  render();
  return off;
}
