// A tiny stand-in for the browser DOM, enough for h() and the pages to mount
// under node --test: elements with attributes, children, events, text and
// simple selectors (tag, #id, .class, [attr], [attr="v"], combined, and the
// descendant combinator). Install it before importing any page module.

class Node {
  constructor() { this.parentNode = null; this.childNodes = []; }
  get children() { return this.childNodes.filter((c) => c instanceof Element); }
  get textContent() { return this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(v) { this.replaceChildren(); if (v !== '' && v != null) this.append(new Text(String(v))); }
  append(...nodes) {
    for (const n of nodes) {
      const node = n instanceof Node ? n : new Text(String(n));
      node.parentNode?.removeChild(node);
      node.parentNode = this;
      this.childNodes.push(node);
    }
  }
  appendChild(n) { this.append(n); return n; }
  prepend(...nodes) { const rest = this.childNodes.splice(0); this.append(...nodes); for (const r of rest) { r.parentNode = null; this.append(r); } }
  removeChild(n) { const i = this.childNodes.indexOf(n); if (i >= 0) this.childNodes.splice(i, 1); n.parentNode = null; return n; }
  replaceChildren(...nodes) { for (const c of this.childNodes) c.parentNode = null; this.childNodes = []; this.append(...nodes); }
  remove() { this.parentNode?.removeChild(this); }
  contains(n) { for (let x = n; x; x = x.parentNode) if (x === this) return true; return false; }
}
class Text extends Node {
  constructor(t) { super(); this.data = t; }
  get textContent() { return this.data; }
  set textContent(v) { this.data = String(v); }
}

const PROPS = ['id', 'value', 'checked', 'disabled', 'selected', 'type', 'href', 'title', 'placeholder', 'min', 'max', 'step', 'name', 'open', 'hidden', 'maxlength', 'tabIndex', 'htmlFor', 'src', 'alt', 'loading', 'decoding', 'role', 'width', 'height'];

class Element extends Node {
  constructor(tag) {
    super();
    this.tagName = tag.toUpperCase();
    this.attributes = new Map();
    this.style = {};
    this.dataset = {};
    this.listeners = new Map();
    this._html = '';
    for (const p of PROPS) this[p] = p === 'value' ? '' : p === 'checked' || p === 'disabled' || p === 'selected' || p === 'open' || p === 'hidden' ? false : undefined;
    const self = this;
    this.classList = {
      add: (...c) => self.setAttribute('class', [...new Set([...self.classes(), ...c])].join(' ')),
      remove: (...c) => self.setAttribute('class', self.classes().filter((x) => !c.includes(x)).join(' ')),
      toggle: (c, on) => { const has = self.classes().includes(c); const want = on ?? !has; if (want) self.classList.add(c); else self.classList.remove(c); return want; },
      contains: (c) => self.classes().includes(c),
    };
  }
  classes() { return (this.getAttribute('class') ?? '').split(/\s+/).filter(Boolean); }
  get className() { return this.getAttribute('class') ?? ''; }
  set className(v) { this.setAttribute('class', v); }
  setAttribute(k, v) { this.attributes.set(k, String(v)); if (k === 'id') this.id = String(v); }
  getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : (k === 'id' && this.id) ? this.id : null; }
  hasAttribute(k) { return this.attributes.has(k); }
  removeAttribute(k) { this.attributes.delete(k); }
  toggleAttribute(k, on) { const want = on ?? !this.attributes.has(k); if (want) this.attributes.set(k, ''); else this.attributes.delete(k); return want; }
  set innerHTML(v) { this._html = String(v); this.replaceChildren(); }
  get innerHTML() { return this._html; }
  get textContent() { return this._html ? this._html.replace(/<[^>]*>/g, '') : super.textContent; }
  set textContent(v) { this._html = ''; super.textContent = v; }
  get innerText() { return this.textContent; }
  addEventListener(type, fn) { if (!this.listeners.has(type)) this.listeners.set(type, []); this.listeners.get(type).push(fn); }
  removeEventListener(type, fn) { const l = this.listeners.get(type); if (l) this.listeners.set(type, l.filter((x) => x !== fn)); }
  dispatchEvent(e) {
    e.target ??= this;
    e.currentTarget = this;
    for (const fn of this.listeners.get(e.type) ?? []) fn.call(this, e);
    if (e.bubbles && !e.stopped && this.parentNode?.dispatchEvent) this.parentNode.dispatchEvent(e);
    return !e.defaultPrevented;
  }
  click() { if (!this.disabled) this.dispatchEvent(new Event('click', { bubbles: true })); }
  focus() {}
  blur() {}
  select() {}
  scrollIntoView() {}
  closest(sel) { for (let x = this; x instanceof Element; x = x.parentNode) if (matches(x, sel)) return x; return null; }
  matches(sel) { return matches(this, sel); }
  querySelectorAll(sel) { const out = []; walk(this, (x) => { if (x !== this && matches(x, sel)) out.push(x); }); return out; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
  getBoundingClientRect() { return { top: 0, left: 0, right: 100, bottom: 20, width: 100, height: 20 }; }
  get options() { return this.querySelectorAll('option'); }
}
class SVGElement extends Element {}

function walk(node, fn) { for (const c of node.childNodes) if (c instanceof Element) { fn(c); walk(c, fn); } }

function matches(el, sel) {
  return sel.split(',').some((part) => {
    // "a b c": el matches c, and some ancestors match b then a.
    const chain = part.trim().split(/\s+(?![^[]*\])/);
    if (chain.some((c) => c === '>')) throw new Error(`fakedom: no child combinator (${part})`);
    if (!matchOne(el, chain[chain.length - 1])) return false;
    let x = el.parentNode;
    for (let i = chain.length - 2; i >= 0; i--) {
      while (x instanceof Element && !matchOne(x, chain[i])) x = x.parentNode;
      if (!(x instanceof Element)) return false;
      x = x.parentNode;
    }
    return true;
  });
}

function matchOne(el, s) {
  const tag = s.match(/^[a-zA-Z][\w-]*/)?.[0];
  if (tag && el.tagName !== tag.toUpperCase()) return false;
  for (const [, id] of s.matchAll(/#([\w-]+)/g)) if (el.getAttribute('id') !== id) return false;
  for (const [, c] of s.matchAll(/\.([\w-]+)/g)) if (!el.classes().includes(c)) return false;
  for (const [, k, op, v] of s.matchAll(/\[([\w-]+)(?:([\^$*]?=)"?([^"\]]*)"?)?\]/g)) {
    const a = el.getAttribute(k);
    if (a === null) return false;
    if (op === '=' && a !== v) return false;
    if (op === '^=' && !a.startsWith(v)) return false;
    if (op === '*=' && !a.includes(v)) return false;
  }
  return true;
}

class Event {
  constructor(type, init = {}) { this.type = type; this.bubbles = Boolean(init.bubbles); this.defaultPrevented = false; this.key = init.key; }
  preventDefault() { this.defaultPrevented = true; }
  stopPropagation() { this.stopped = true; }
}

export function installDom() {
  const document = new Element('#document');
  document.body = new Element('body');
  document.append(document.body);
  document.createElement = (t) => new Element(t);
  document.createElementNS = (_, t) => new SVGElement(t);
  document.createTextNode = (t) => new Text(t);
  document.getElementById = (id) => document.querySelector(`#${id}`);
  document.execCommand = () => true;
  for (const id of ['main', 'toasts', 'account']) {
    const el = new Element('div');
    el.setAttribute('id', id);
    document.body.append(el);
  }
  const store = new Map();
  const g = globalThis;
  Object.assign(g, { document, Node, Element, SVGElement, Text, Event });
  g.window = g;
  g.innerWidth = 1440;
  g.innerHeight = 900;
  g.scrollTo = () => {};
  if (!g.addEventListener) { g.addEventListener = () => {}; g.removeEventListener = () => {}; }
  g.requestAnimationFrame = (fn) => setTimeout(fn, 0);
  g.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), clear: () => store.clear() };
  g.location = { pathname: '/', search: '', hash: '', origin: 'http://localhost', href: 'http://localhost/' };
  g.history = { pushState() {}, replaceState() {} };
  if (!g.navigator?.clipboard) Object.defineProperty(g, 'navigator', { value: { clipboard: { writeText: async () => {} } }, configurable: true });
  g.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  return document;
}

/** Every element under `root` whose text includes `text` (buttons, links, …). */
export function byText(root, tag, text) {
  return root.querySelectorAll(tag).filter((el) => el.textContent.includes(text));
}

/** Set a form control's value and fire its change (and input) event. */
export function change(el, value) {
  if (el.type === 'checkbox') el.checked = value; else el.value = String(value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}
