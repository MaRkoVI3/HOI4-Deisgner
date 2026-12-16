// App state: signed-in user, doctrine research and saved designs.
// Guests keep everything in this browser (localStorage). Signed-in users keep
// designs and doctrine on the Pi, so they follow them to every device.

import { api } from './api.js';
import { defaultDoctrineState, DOCTRINES } from './data/doctrines.js';

const listeners = new Map();
export function on(event, fn) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(fn);
  return () => listeners.get(event).delete(fn);
}
function emit(event, payload) {
  for (const fn of listeners.get(event) ?? []) fn(payload);
}

const ls = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
  },
  del(key) { try { localStorage.removeItem(key); } catch { /* ignore */ } },
};

export const KINDS = ['division', 'tank', 'plane', 'ship'];

const state = {
  user: null,
  config: { google: false },
  ready: false,
  doctrine: normalizeDoctrine(ls.get('gs.doctrine', null)),
  serverDesigns: null, // { kind: [...] } when signed in
};

function normalizeDoctrine(s) {
  const base = defaultDoctrineState();
  if (!s || typeof s !== 'object') return base;
  const out = { active: DOCTRINES.some((d) => d.id === s.active) ? s.active : base.active, research: { ...base.research } };
  for (const d of DOCTRINES) {
    const r = s.research?.[d.id];
    if (Array.isArray(r) && r.length === d.tiers.length) {
      out.research[d.id] = r.map((id, i) => (d.tiers[i].options.some((o) => o.id === id) ? id : null));
    }
  }
  return out;
}

export const getUser = () => state.user;
export const getConfig = () => state.config;
export const getDoctrine = () => state.doctrine;

export async function init() {
  try {
    const [me, config] = await Promise.all([api('/auth/me'), api('/config')]);
    state.config = config ?? state.config;
    if (me?.user) await setUser(me.user, { quiet: true });
  } catch {
    // Server unreachable: the app still works with browser storage.
  }
  state.ready = true;
  emit('user', state.user);
}

async function setUser(user, { quiet = false } = {}) {
  state.user = user;
  if (!user) {
    state.serverDesigns = null;
    state.doctrine = normalizeDoctrine(ls.get('gs.doctrine', null));
    emit('user', null);
    emit('designs');
    emit('doctrine', state.doctrine);
    return;
  }
  await loadServerData(quiet);
  emit('user', user);
}

async function loadServerData(quiet) {
  const [designs, doctrine] = await Promise.all([api('/designs'), api('/doctrine')]);
  state.serverDesigns = groupDesigns(designs?.designs ?? []);
  if (doctrine?.doctrine) state.doctrine = normalizeDoctrine(doctrine.doctrine);
  else await api('/doctrine', { method: 'PUT', body: { doctrine: state.doctrine } }).catch(() => {});
  // Move designs saved in this browser before signing in into the account.
  let moved = 0;
  for (const kind of KINDS) {
    const local = ls.get(`gs.designs.${kind}`, []);
    for (const d of local) {
      try {
        const res = await api('/designs', { method: 'POST', body: { kind, name: d.name, data: d.data } });
        state.serverDesigns[kind].unshift(res.design);
        moved++;
      } catch { /* keep it local if the upload fails */ }
    }
    if (local.length) ls.del(`gs.designs.${kind}`);
  }
  emit('designs');
  emit('doctrine', state.doctrine);
  if (moved) emit('notice', `Moved ${moved} design${moved === 1 ? '' : 's'} from this browser into your account.`);
}

function groupDesigns(list) {
  const out = Object.fromEntries(KINDS.map((k) => [k, []]));
  for (const d of list) if (out[d.kind]) out[d.kind].push(d);
  return out;
}

// ---------------------------------------------------------------- auth

export async function login(email, password) {
  const res = await api('/auth/login', { method: 'POST', body: { email, password } });
  await setUser(res.user);
}

export async function register(email, password, name) {
  const res = await api('/auth/register', { method: 'POST', body: { email, password, name } });
  await setUser(res.user);
}

export async function logout() {
  await api('/auth/logout', { method: 'POST' }).catch(() => {});
  await setUser(null);
}

// ------------------------------------------------------------- doctrine

let doctrineTimer = null;
export function setDoctrine(next) {
  state.doctrine = normalizeDoctrine(next);
  emit('doctrine', state.doctrine);
  if (state.user) {
    clearTimeout(doctrineTimer);
    doctrineTimer = setTimeout(() => {
      api('/doctrine', { method: 'PUT', body: { doctrine: state.doctrine } }).catch(() => emit('notice', 'Could not save doctrine to the server.'));
    }, 400);
  } else {
    ls.set('gs.doctrine', state.doctrine);
  }
}

// -------------------------------------------------------------- designs

export function listDesigns(kind) {
  if (state.user && state.serverDesigns) return state.serverDesigns[kind] ?? [];
  return ls.get(`gs.designs.${kind}`, []);
}

export async function saveDesign(kind, name, data) {
  const cleanName = String(name || 'Untitled').slice(0, 80);
  if (state.user) {
    const list = state.serverDesigns[kind];
    const existing = list.find((d) => d.name === cleanName);
    let saved;
    if (existing) {
      saved = (await api(`/designs/${existing.id}`, { method: 'PUT', body: { name: cleanName, data } })).design;
      list.splice(list.indexOf(existing), 1);
    } else {
      saved = (await api('/designs', { method: 'POST', body: { kind, name: cleanName, data } })).design;
    }
    list.unshift(saved);
    emit('designs');
    return { saved, replaced: Boolean(existing) };
  }
  const list = ls.get(`gs.designs.${kind}`, []);
  const idx = list.findIndex((d) => d.name === cleanName);
  const saved = { id: `local-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, kind, name: cleanName, data, updatedAt: new Date().toISOString() };
  if (idx >= 0) list.splice(idx, 1);
  list.unshift(saved);
  ls.set(`gs.designs.${kind}`, list.slice(0, 200));
  emit('designs');
  return { saved, replaced: idx >= 0 };
}

export async function deleteDesign(kind, id) {
  if (state.user) {
    await api(`/designs/${id}`, { method: 'DELETE' });
    state.serverDesigns[kind] = state.serverDesigns[kind].filter((d) => d.id !== id);
  } else {
    ls.set(`gs.designs.${kind}`, ls.get(`gs.designs.${kind}`, []).filter((d) => d.id !== id));
  }
  emit('designs');
}

// ---------------------------------------------------------------- shares

export async function createShare(kind, data) {
  try {
    const res = await api('/share', { method: 'POST', body: { kind, data } });
    return `${location.origin}${pathFor(kind)}?share=${res.id}`;
  } catch {
    // Fallback: the whole design in the link itself.
    const packed = btoa(unescape(encodeURIComponent(JSON.stringify(data))));
    return `${location.origin}${pathFor(kind)}#d=${packed}`;
  }
}

export async function loadShare(kind) {
  const params = new URLSearchParams(location.search);
  const id = params.get('share');
  if (id) {
    const res = await api(`/share/${encodeURIComponent(id)}`);
    if (res.kind !== kind) throw new Error('That link is for a different designer.');
    return res.data;
  }
  const m = location.hash.match(/^#d=(.+)$/);
  if (m) return JSON.parse(decodeURIComponent(escape(atob(m[1]))));
  return null;
}

export function pathFor(kind) {
  return { division: '/', tank: '/tanks', plane: '/planes', ship: '/ships' }[kind];
}

// Per-page working copy, so leaving a page and coming back keeps your edits.
export const draft = {
  get: (kind) => ls.get(`gs.draft.${kind}`, null),
  set: (kind, data) => ls.set(`gs.draft.${kind}`, data),
};

// Compare pins live for the session only.
export const pins = {};
