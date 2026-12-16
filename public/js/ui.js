// Small DOM helpers shared by every page. No framework: pages build DOM with h()
// and re-render their own sections when state changes.

export function h(tag, props = {}, ...children) {
  const el = tag === 'svg' || props?.svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false || k === 'svg') continue;
    if (k === 'class') el.setAttribute('class', v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && !(el instanceof SVGElement) && k !== 'list' && k !== 'form') {
      try { el[k] = v; } catch { el.setAttribute(k, v); }
    } else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function clear(el, ...children) {
  el.replaceChildren();
  append(el, children);
  return el;
}

const ICONS = {
  save: '<path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M7 3v5h8V3M7 21v-7h10v7"/>',
  share: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  export: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M10 13l-2 2 2 2M14 13l2 2-2 2"/>',
  clear: '<path d="M20 20H9L3.5 14.5a2 2 0 0 1 0-2.8l8-8a2 2 0 0 1 2.8 0l5.2 5.2a2 2 0 0 1 0 2.8L13 18.2M7 10l7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  pin: '<path d="M9 4h6l-1 5 3 3v2H7v-2l3-3zM12 14v7"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V17h5v-1.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  swap: '<path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
  dice: '<rect x="3" y="3" width="13" height="13" rx="2"/><path d="M8 21h11a2 2 0 0 0 2-2V8"/><circle cx="7.5" cy="7.5" r=".8"/><circle cx="11.5" cy="11.5" r=".8"/>',
  swords: '<path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 6.5L18 3h3v3l-3.5 8.5M5 14l-2 2 4 4 2-2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4a3 3 0 0 1 0 6M21 20c0-2.6-1.6-4.8-4-5.6"/>',
  factory: '<path d="M3 21V10l6 4V10l6 4V5h6v16z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  heart: '<path d="M12 20s-8-4.7-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6.3-8 11-8 11z"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
};

export function icon(name) {
  const span = document.createElement('span');
  span.style.display = 'contents';
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] ?? ''}</svg>`;
  return span.firstChild;
}

export function toast(message, { error = false, ms = 2600 } = {}) {
  const box = document.getElementById('toasts');
  const t = h('div', { class: `toast${error ? ' err' : ''}`, role: error ? 'alert' : 'status' }, message);
  box.append(t);
  setTimeout(() => t.remove(), ms);
}

export function fmt(v, digits = 1) {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  if (Math.abs(v) >= 1000) return Math.round(v).toLocaleString('en-US');
  const r = Number(v.toFixed(digits));
  if (Number.isInteger(r)) return String(r);
  return String(r);
}

export const fmtPct = (v) => `${Math.round(v * 100)}%`;

/**
 * Stat panel. groups: [{ title, rows: [{ label, value, max, text?, lowerIsBetter? }] }].
 * `pinned` maps label -> previous value; rows then show the difference.
 */
export function statGroups(groups, pinned = null) {
  return groups.map((g) => h('div', { class: 'stat-group' },
    h('h3', { class: 'h3' }, g.title),
    h('dl', { style: { margin: 0 } }, g.rows.map((r) => {
      const width = r.max ? Math.max(0, Math.min(100, (r.value / r.max) * 100)) : 0;
      let delta = null;
      if (pinned && r.label in pinned && typeof r.value === 'number') {
        const d = r.value - pinned[r.label];
        if (Math.abs(d) > 1e-6) {
          const better = r.lowerIsBetter ? d < 0 : d > 0;
          const shown = r.pct ? `${d > 0 ? '+' : ''}${Math.round(d * 100)}%` : `${d > 0 ? '+' : ''}${fmt(d, r.digits ?? 1)}`;
          delta = h('span', { class: `delta ${better ? 'up' : 'down'}` }, shown);
        }
      }
      return h('div', { class: 'stat' },
        h('dt', {}, r.label),
        h('dd', {}, r.text ?? (r.pct ? fmtPct(r.value) : fmt(r.value, r.digits ?? 1)), delta),
        h('div', { class: 'track' }, h('span', { style: { width: `${width}%` } })));
    }))));
}

export function pinnedValues(groups) {
  const out = {};
  for (const g of groups) for (const r of g.rows) if (typeof r.value === 'number') out[r.label] = r.value;
  return out;
}

export function adviceList(tips) {
  return h('ul', { class: 'advice' }, tips.map((t) => h('li', { class: t.level },
    icon(t.level === 'ok' ? 'check' : t.level === 'info' ? 'bulb' : 'warn'),
    h('span', {}, t.text))));
}

/**
 * Anchored picker popover. `build(close)` returns the content. Closes on Escape,
 * outside click or scroll-resize.
 */
let activePicker = null;
export function openPicker(anchor, build, { onClose } = {}) {
  closePicker();
  const backdrop = h('div', { class: 'picker-backdrop' });
  const panel = h('div', { class: 'picker', role: 'dialog' });
  const close = () => {
    backdrop.remove();
    panel.remove();
    window.removeEventListener('resize', close);
    document.removeEventListener('keydown', onKey, true);
    anchor.setAttribute('aria-expanded', 'false');
    anchor.classList.remove('open');
    activePicker = null;
    onClose?.();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); anchor.focus(); }
  };
  backdrop.addEventListener('click', close);
  panel.append(build(close));
  document.body.append(backdrop, panel);
  anchor.setAttribute('aria-expanded', 'true');
  anchor.classList.add('open');
  // Position below the anchor, flipping up or clamping when out of view.
  const r = anchor.getBoundingClientRect();
  const pw = panel.offsetWidth;
  const ph = panel.offsetHeight;
  let left = Math.min(window.innerWidth - pw - 12, Math.max(12, r.left));
  let top = r.bottom + 6;
  if (top + ph > window.innerHeight - 12) top = Math.max(12, r.top - ph - 6);
  if (top + ph > window.innerHeight - 12) top = Math.max(12, window.innerHeight - ph - 12);
  panel.style.left = `${left}px`;
  panel.style.top = `${top}px`;
  window.addEventListener('resize', close);
  document.addEventListener('keydown', onKey, true);
  const first = panel.querySelector('button:not(:disabled)');
  first?.focus();
  activePicker = close;
  return close;
}
export function closePicker() { activePicker?.(); }

export function modal(build) {
  const backdrop = h('div', { class: 'modal-backdrop' });
  const box = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' });
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => { backdrop.remove(); document.removeEventListener('keydown', onKey); };
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  box.append(build(close));
  backdrop.append(box);
  document.body.append(backdrop);
  document.addEventListener('keydown', onKey);
  box.querySelector('button, input, textarea')?.focus();
  return close;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = h('textarea', { value: text, style: { position: 'fixed', opacity: '0' } });
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

export function download(filename, text, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function slug(s) {
  return String(s || 'design').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'design';
}
