// Parser for Paradox's Clausewitz script format (the `.txt` files under
// `common/` in Hearts of Iron IV). Zero dependencies.
//
//   key = value          scalar
//   key = { ... }        block
//   key < 3              comparison (kept as the entry's `op`)
//   { a b c }            bare list items
//   rgb { 1 2 3 }        tagged block (value is `{ tag, block }`)
//   @var = 5 / x = @var  file-level constants are substituted
//   # comment
//
// A block keeps every entry in order, because keys repeat a lot in this format
// (module_count_limit, modifier, ...). Use `get`, `all` and `toObject` to read it.

export class Block {
  constructor() {
    /** @type {{ key: string|null, op: string|null, value: any }[]} */
    this.entries = [];
  }

  /** Last value for `key`, or `fallback`. */
  get(key, fallback) {
    for (let i = this.entries.length - 1; i >= 0; i--) {
      if (this.entries[i].key === key) return this.entries[i].value;
    }
    return fallback;
  }

  /** Every value for `key`, in file order. */
  all(key) {
    return this.entries.filter((e) => e.key === key).map((e) => e.value);
  }

  has(key) {
    return this.entries.some((e) => e.key === key);
  }

  /** Keyed entries as [key, value] pairs (bare list items are skipped). */
  pairs() {
    return this.entries.filter((e) => e.key !== null).map((e) => [e.key, e.value]);
  }

  /** Bare list items: `{ a b c }` → ['a', 'b', 'c']. */
  list() {
    return this.entries.filter((e) => e.key === null).map((e) => e.value);
  }

  /** Numeric `key = n` entries as a plain object (last one wins). */
  numbers() {
    const out = {};
    for (const e of this.entries) if (e.key !== null && e.op === '=' && typeof e.value === 'number') out[e.key] = e.value;
    return out;
  }

  /**
   * Plain object form. Repeated keys become arrays; bare items go in `_list`.
   * Handy for debugging and for small, regular blocks.
   */
  toObject() {
    const out = {};
    const multi = new Set();
    for (const e of this.entries) {
      let v = e.value;
      if (v instanceof Block) v = v.toObject();
      else if (v?.block instanceof Block) v = { [v.tag]: v.block.list() };
      if (e.key === null) { (out._list ??= []).push(v); continue; }
      if (!(e.key in out)) out[e.key] = v;
      else if (multi.has(e.key)) out[e.key].push(v);
      else { out[e.key] = [out[e.key], v]; multi.add(e.key); }
    }
    return out;
  }
}

const OPS = ['<=', '>=', '!=', '==', '?=', '=', '<', '>'];
const NUMBER = /^-?(\d+\.?\d*|\.\d+)$/;

/** Split source into tokens: { t: 'word'|'str'|'op'|'{'|'}', v, line }. */
export function tokenize(src) {
  const out = [];
  let i = 0;
  let line = 1;
  const n = src.length;
  if (src.charCodeAt(0) === 0xfeff) i = 1;
  while (i < n) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (c === ' ' || c === '\t' || c === '\r' || c === ';') { i++; continue; }
    if (c === '#') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '{' || c === '}') { out.push({ t: c, v: c, line }); i++; continue; }
    if (c === '"') {
      let j = i + 1;
      let s = '';
      while (j < n && src[j] !== '"') {
        if (src[j] === '\\' && j + 1 < n) { s += src[j + 1]; j += 2; continue; }
        if (src[j] === '\n') line++;
        s += src[j++];
      }
      out.push({ t: 'str', v: s, line });
      i = j + 1;
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (op) { out.push({ t: 'op', v: op, line }); i += op.length; continue; }
    let j = i;
    // `@[ ... ]` inline maths is kept as one word.
    if (src.startsWith('@[', i)) {
      const end = src.indexOf(']', i);
      j = end === -1 ? n : end + 1;
    } else {
      while (j < n && !' \t\r\n{}=<>!?#";'.includes(src[j])) j++;
      if (j === i) j++; // a lone `!` or `?` that is not an operator
    }
    out.push({ t: 'word', v: src.slice(i, j), line });
    i = j;
  }
  return out;
}

/**
 * Parse Paradox script into a Block. `vars` holds `@constants`; pass a shared map
 * to carry constants from one file into another (the game does not, but some
 * mods do).
 */
export function parse(src, { file = '<script>', vars = new Map(), warnings = [] } = {}) {
  const tokens = tokenize(src);
  let p = 0;

  const fail = (msg, tok) => {
    throw new SyntaxError(`${file}:${tok?.line ?? '?'}: ${msg}`);
  };

  const scalar = (tok) => {
    if (tok.t === 'str') return tok.v;
    let v = tok.v;
    if (v.startsWith('@') && !v.startsWith('@[') && vars.has(v.slice(1))) v = vars.get(v.slice(1));
    if (typeof v === 'string' && NUMBER.test(v)) return Number(v);
    return v;
  };

  function block(depth) {
    const b = new Block();
    while (p < tokens.length) {
      const tok = tokens[p];
      if (tok.t === '}') {
        if (depth === 0) { p++; continue; } // stray closing brace: the game ignores it too
        p++;
        return b;
      }
      if (tok.t === '{') {
        p++;
        b.entries.push({ key: null, op: null, value: block(depth + 1) });
        continue;
      }
      if (tok.t === 'op') { p++; continue; } // stray operator
      p++;
      const next = tokens[p];
      if (next?.t === 'op') {
        p++;
        const valTok = tokens[p];
        if (!valTok) fail(`missing value after ${tok.v} ${next.v}`, next);
        let value;
        if (valTok.t === '{') { p++; value = block(depth + 1); }
        else if (valTok.t === '}' || valTok.t === 'op') fail(`missing value after ${tok.v} ${next.v}`, valTok);
        else {
          p++;
          value = scalar(valTok);
          // rgb { 1 2 3 }, hsv { ... }, LIST { ... }
          if (tokens[p]?.t === '{' && valTok.t === 'word' && /^(rgb|hsv|hsv360|LIST)$/i.test(valTok.v)) {
            p++;
            value = { tag: valTok.v, block: block(depth + 1) };
          }
        }
        const key = tok.t === 'str' ? tok.v : String(tok.v);
        if (key.startsWith('@') && next.v === '=' && !(value instanceof Block)) {
          vars.set(key.slice(1), typeof value === 'number' ? String(value) : value);
          continue;
        }
        b.entries.push({ key, op: next.v, value });
      } else if (next?.t === '{' && tok.t === 'word' && /^(rgb|hsv|hsv360)$/i.test(tok.v)) {
        p++;
        b.entries.push({ key: null, op: null, value: { tag: tok.v, block: block(depth + 1) } });
      } else {
        b.entries.push({ key: null, op: null, value: scalar(tok) });
      }
    }
    if (depth > 0) warnings.push(`${file}: unclosed { at end of file`); // the game closes it silently
    return b;
  }

  return block(0);
}

export const yes = (v) => v === 'yes' || v === true;
