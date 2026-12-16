import { h, clear, icon } from '../ui.js';
import { DOCTRINES, doctrineById, BONUS_LABELS } from '../data/doctrines.js';
import { doctrineTotals, bonusList, setResearch } from '../calc/doctrine.js';
import * as store from '../store.js';
import { gameIcon } from '../gameicons.js';

const bonusText = (bonus) => Object.entries(bonus).map(([k, v]) => {
  const meta = BONUS_LABELS[k];
  return `${meta.label} ${v > 0 ? '+' : ''}${v}${meta.pct ? '%' : ''}`;
}).join(' · ');

export function mount(root) {
  const choices = h('section', { class: 'panel' });
  const tiers = h('div', { class: 'stack' });
  const totals = h('section', { class: 'panel' });
  root.append(h('div', { class: 'stack' }, choices, h('div', { class: 'layout-2' }, tiers, totals)));

  function render() {
    const ds = store.getDoctrine();
    const doc = doctrineById(ds.active);
    const research = ds.research[doc.id];
    const t = doctrineTotals(ds);

    clear(choices,
      h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'Land doctrine')),
      h('div', { class: 'doc-choices' }, DOCTRINES.map((d) => h('button', {
        class: 'doc-choice', 'aria-pressed': String(d.id === doc.id),
        onclick: () => store.setDoctrine({ ...ds, active: d.id }),
      }, gameIcon('doctrine', d.id, { cls: 'doc-icon' }), h('span', { class: 't' }, d.name), h('span', { class: 's' }, d.blurb)))));

    let blocked = false;
    clear(tiers, doc.tiers.map((tier, i) => {
      const lockedTier = blocked;
      if (!research[i]) blocked = true;
      return h('section', { class: 'panel' },
        h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, `Tier ${i + 1} · ${tier.name}`)),
        h('div', { class: `tier-options${tier.options.length === 1 ? ' single' : ''}` }, tier.options.map((opt) => {
          const on = research[i] === opt.id;
          return h('div', { class: `tier-opt${on ? ' on' : ''}${lockedTier ? ' locked' : ''}` },
            h('div', { class: 'top' },
              gameIcon('doctrine', opt.id, { cls: 'opt-icon' }),
              h('span', { class: 't' }, opt.name),
              on && h('span', { class: 'check', 'aria-label': 'Researched' }, icon('check')),
              h('button', {
                class: `btn${on ? '' : ''}`, style: on ? { background: 'var(--bg)' } : {},
                onclick: () => store.setDoctrine(setResearch(ds, doc.id, i, opt.id)),
              }, on ? 'Unresearch' : 'Research')),
            h('p', { class: 'd' }, opt.desc),
            h('div', { class: 'b' }, bonusText(opt.bonus)));
        })),
        lockedTier && h('p', { class: 'note' }, 'An earlier tier is not researched, so this tier does not count yet.'));
    }));

    const list = bonusList(t.bonus);
    clear(totals,
      h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, 'Total bonuses'), h('span', { class: 'muted small' }, `${t.researched}/${t.total} tiers`)),
      list.length
        ? h('ul', { class: 'totals' }, orderLike(t.bonus, list).map((b) => h('li', {}, h('span', {}, b.label), h('span', { class: `v${b.good ? '' : ' neg'}` }, b.text))))
        : h('p', { class: 'empty' }, 'Nothing researched yet.'),
      h('p', { class: 'note' }, 'These bonuses are applied in every designer and in the battle simulator. Tiers after an unresearched one do not count.'));
  }

  const off = store.on('doctrine', render);
  render();
  return off;
}

function orderLike(bonus, list) {
  const order = Object.keys(bonus);
  return [...list].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
}
