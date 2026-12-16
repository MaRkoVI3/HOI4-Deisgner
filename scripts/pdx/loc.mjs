// Paradox localisation (.yml) reader. The files look like YAML but are not:
//
//   l_english:
//    KEY:0 "Text with §Ycolour§! and £icon£ and $OTHER_KEY$"
//
// `readLocalisation(dir)` returns a Map of key → plain text, with colour codes and
// icons stripped and `$KEY$` references resolved where possible.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const LINE = /^\s*([A-Za-z0-9_.\-]+):\d*\s*"(.*)"\s*(#.*)?$/;

export function parseLocalisation(src, into = new Map()) {
  for (const raw of src.replace(/^﻿/, '').split(/\r?\n/)) {
    const m = LINE.exec(raw);
    if (m) into.set(m[1], m[2].replace(/\\"/g, '"'));
  }
  return into;
}

export function readLocalisation(dir) {
  const map = new Map();
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name.endsWith('.yml')) parseLocalisation(readFileSync(p, 'utf8'), map);
    }
  };
  walk(dir);
  return map;
}

/** Strip formatting and resolve `$KEY$` references (one level deep is enough). */
export function cleanText(text, loc, depth = 0) {
  if (text == null) return text;
  let s = String(text);
  if (depth < 3) s = s.replace(/\$([A-Za-z0-9_.\-]+)(\|[^$]*)?\$/g, (all, k) => (loc?.has(k) ? cleanText(loc.get(k), loc, depth + 1) : all));
  return s
    .replace(/§[A-Za-z0-9]/g, '').replace(/§!/g, '')
    .replace(/£[^£\s]+£?/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();
}
