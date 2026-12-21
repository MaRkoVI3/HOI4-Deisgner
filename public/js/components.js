// Pieces shared by the designer pages: doctrine bar, preset/saved sidebar,
// toolbar (save / share / export / clear) and the year picker.

import { h, icon, clear, toast, modal, copyText, download, slug } from './ui.js';
import { doctrineTotals, doctrineSummary, grandsOf, setGrand } from './calc/doctrine.js';
import { gameIcon } from './gameicons.js';
import * as store from './store.js';
import { navigate } from './router.js';

export function doctrineBar() {
  const root = h('section', { class: 'panel doctrine-bar', 'aria-label': 'Doctrine' });
  const render = () => {
    const ds = store.getDoctrine();
    const t = doctrineTotals(ds);
    const select = h('select', {
      class: 'select', 'aria-label': 'Land grand doctrine',
      onchange: (e) => store.setDoctrine(setGrand(ds, 'land', e.target.value)),
    }, grandsOf('land').map((d) => h('option', { value: d.id, selected: d.id === ds.grand.land }, d.name)));
    clear(root,
      h('div', { class: 'doctrine-row' },
        gameIcon('doctrine', ds.grand.land, { cls: 'docbar-icon' }),
        h('span', { class: 'label-caps' }, 'Doctrine'),
        select,
        h('span', { class: 'researched' }, `${t.picked}/${t.total} tracks`),
        h('a', { class: 'link', href: '/doctrines', 'data-link': '' }, 'Subdoctrines & mastery')),
      h('p', { class: 'doctrine-summary' }, doctrineSummary(t) || 'No doctrine effects yet.'));
  };
  render();
  const off = store.on('doctrine', render);
  root.cleanup = off;
  return root;
}

/**
 * Sidebar with presets and the user's saved designs.
 * opts: { title, kind, presets, onLoad(data, name), activeName() }
 */
export function sidebar({ title, kind, presets, onLoad, activeName }) {
  const root = h('aside', { class: 'stack' });
  const presetPanel = h('section', { class: 'panel' });
  const savedPanel = h('section', { class: 'panel' });
  root.append(presetPanel, savedPanel);

  const render = () => {
    const current = activeName();
    clear(presetPanel,
      h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, title)),
      h('ul', { class: 'list' }, presets.map((p) => h('li', {},
        h('button', { class: `list-item${p.name === current ? ' active' : ''}`, onclick: () => onLoad(structuredClone(p), p.name) },
          h('span', { class: 't' }, p.name), h('span', { class: 's' }, p.blurb))))));
    const saved = store.listDesigns(kind);
    const user = store.getUser();
    clear(savedPanel,
      h('div', { class: 'panel-head' }, h('h2', { class: 'h2' }, `My designs (${saved.length})`)),
      saved.length
        ? h('ul', { class: 'list' }, saved.map((d) => h('li', { class: 'saved-row' },
            h('button', { class: `list-item${d.name === current ? ' active' : ''}`, onclick: () => onLoad(structuredClone(d.data), d.name) },
              h('span', { class: 't' }, d.name),
              h('span', { class: 's' }, d.updatedAt ? new Date(d.updatedAt).toLocaleDateString() : '')),
            h('button', {
              class: 'del', title: `Delete ${d.name}`, 'aria-label': `Delete ${d.name}`,
              onclick: async () => {
                if (!confirm(`Delete "${d.name}"? This cannot be undone.`)) return;
                try { await store.deleteDesign(kind, d.id); toast(`Deleted ${d.name}`); } catch (e) { toast(e.message, { error: true }); }
              },
            }, icon('x')))))
        : h('p', { class: 'empty' }, user
          ? 'Designs you save appear here, on every device you sign in on.'
          : 'Designs you save appear here, in this browser. Sign in to keep them on every device.'));
  };
  render();
  const offs = [store.on('designs', render), store.on('user', render)];
  root.refresh = render;
  root.cleanup = () => offs.forEach((f) => f());
  return root;
}

/** Year picker. */
export function yearPicker(years, current, onPick, label) {
  return h('div', { class: 'years', role: 'group', 'aria-label': label },
    years.map((y) => h('button', { type: 'button', 'aria-pressed': String(y === current), onclick: () => onPick(y) }, String(y))));
}

/**
 * Save / Share / Export / Clear buttons.
 * opts: { kind, getData, getName, onClear, exportText?, exportName? }
 */
export function toolbar({ kind, getData, getName, onClear, exportText }) {
  const save = h('button', {
    class: 'btn btn-primary', onclick: async () => {
      try {
        const { replaced } = await store.saveDesign(kind, getName(), getData());
        toast(`${replaced ? 'Updated' : 'Saved'} “${getName() || 'Untitled'}”${store.getUser() ? '' : ' in this browser'}`);
      } catch (e) { toast(e.message, { error: true }); }
    },
  }, icon('save'), 'Save');
  const share = h('button', {
    class: 'btn', onclick: async () => {
      const url = await store.createShare(kind, getData());
      const ok = await copyText(url);
      toast(ok ? 'Share link copied to clipboard' : url, { ms: ok ? 2600 : 8000 });
    },
  }, icon('share'), 'Share');
  const exp = h('button', { class: 'btn', onclick: () => exportDialog(kind, getData(), getName(), exportText) }, icon('export'), 'Export');
  const clr = h('button', { class: 'btn btn-ghost', onclick: onClear }, icon('clear'), 'Clear');
  return h('div', { class: 'actions' }, save, share, exp, clr);
}

function exportDialog(kind, data, name, exportText) {
  const json = JSON.stringify({ app: 'general-staff', version: 1, kind, design: data }, null, 2);
  const tabs = [];
  if (exportText) tabs.push({ id: 'text', label: exportText.label, text: exportText.text, ext: exportText.ext ?? 'txt' });
  tabs.push({ id: 'json', label: 'JSON', text: json, ext: 'json' });
  let current = tabs[0];
  modal((close) => {
    const pre = h('pre', {}, current.text);
    const tabBar = h('div', { class: 'tabs', role: 'tablist' });
    const renderTabs = () => clear(tabBar, tabs.map((t) => h('button', {
      role: 'tab', 'aria-selected': String(t === current),
      onclick: () => { current = t; pre.textContent = t.text; renderTabs(); },
    }, t.label)));
    renderTabs();
    const importInput = h('input', {
      type: 'file', accept: 'application/json,.json', class: 'sr-only',
      onchange: async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const parsed = JSON.parse(await file.text());
          if (parsed.kind !== kind || !parsed.design) throw new Error('That file is not a design for this designer.');
          close();
          window.dispatchEvent(new CustomEvent('gs:import', { detail: parsed.design }));
          toast('Design imported');
        } catch (err) { toast(err.message || 'Could not read that file', { error: true }); }
      },
    });
    return h('div', {},
      h('h2', { class: 'h2' }, `Export ${name || 'design'}`),
      tabBar, pre,
      h('div', { class: 'modal-actions' },
        h('label', { class: 'btn btn-ghost', style: { marginRight: 'auto' } }, icon('download'), 'Import JSON…', importInput),
        h('button', { class: 'btn', onclick: async () => { toast((await copyText(current.text)) ? 'Copied' : 'Copy failed', {}); } }, icon('copy'), 'Copy'),
        h('button', { class: 'btn', onclick: () => download(`${slug(name)}.${current.ext}`, current.text) }, icon('download'), 'Download'),
        h('button', { class: 'btn btn-primary', onclick: close }, 'Done')));
  });
}

/** Load a shared design from ?share= or #d= if present. */
export async function consumeShare(kind, apply) {
  try {
    const data = await store.loadShare(kind);
    if (data) {
      apply(data);
      toast('Loaded shared design');
      history.replaceState(null, '', location.pathname);
    }
  } catch (e) {
    toast(e.message || 'Could not open that share link', { error: true });
    history.replaceState(null, '', location.pathname);
  }
}

export function goSignIn() { navigate('/auth'); }

/** Land / Air / Naval switcher at the top of the battle simulators. */
export function battleTabs(active) {
  const tab = (id, label, href) => h('a', {
    class: `battle-tab${id === active ? ' active' : ''}`, href, 'data-link': '',
    'aria-current': id === active ? 'page' : undefined,
  }, label);
  return h('nav', { class: 'battle-tabs', 'aria-label': 'Battle type' },
    tab('land', 'Land battle', '/battle'), tab('air', 'Air battle', '/battle/air'), tab('naval', 'Naval battle', '/battle/naval'));
}
