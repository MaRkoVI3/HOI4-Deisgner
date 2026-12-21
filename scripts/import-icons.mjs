#!/usr/bin/env node
// Extract the icons the site uses from an installed Hearts of Iron IV:
// battalions, equipment, tank/plane/ship modules and doctrines.
//
//   node scripts/import-icons.mjs ["<game folder>"]     (or HOI4_PATH)
//
// Reads sprite definitions from interface/*.gfx, decodes the .dds/.tga
// textures, writes PNGs to public/assets/hoi4/<kind>/ and the id → file map
// to public/js/data/hoi4/icons.js. Run scripts/import-hoi4.mjs first.

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname, basename, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse, Block } from './pdx/parse.mjs';
import { decodeDDS, decodeTGA, encodePNG, crop, trim } from './pdx/image.mjs';
import { findGame } from './import-hoi4.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = join(ROOT, 'public/assets/hoi4');
const DATA = join(ROOT, 'public/js/data/hoi4');

// Interface textures the stylesheet uses (public/css/app.css), as 9-slice
// frames or tiles. [served name, game texture, optional crop x, y, w, h]
const UI_TEXTURES = [
  ['window.png', 'gfx/interface/tiles/tiled_window_2b_border.dds'],
  ['window_small.png', 'gfx/interface/tiles/tiled_window_small.dds'],
  ['bg_tile.png', 'gfx/interface/tiles/tiled_bg.dds', 64, 64, 64, 64],
  ['topbar.png', 'gfx/interface/tiles/tiled_frontend_upper_bar.dds'],
  ['header.png', 'gfx/interface/category_header.dds'],
  ['button.png', 'gfx/interface/button_148x34.dds'],
  ['button_wide.png', 'gfx/interface/button_238x38.dds'],
  ['progress.png', 'gfx/interface/tiles/tiled_progress_bar.dds'],
];

/** name → { file, frames } for every sprite in interface/**.gfx */
export function readSprites(game) {
  const sprites = new Map();
  const walk = (d) => {
    for (const n of readdirSync(d).sort()) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (n.endsWith('.gfx')) collect(parse(readFileSync(p, 'latin1'), { file: p }));
    }
  };
  const collect = (b) => {
    for (const e of b.entries) {
      if (!(e.value instanceof Block)) continue;
      const v = e.value;
      const name = v.get('name');
      const file = v.get('texturefile') ?? v.get('textureFile');
      if (typeof name === 'string' && typeof file === 'string') {
        const frames = Number(v.get('noOfFrames') ?? v.get('noofframes') ?? 1) || 1;
        if (!sprites.has(name)) sprites.set(name, { file: file.replace(/\\/g, '/'), frames });
      } else collect(v);
    }
  };
  walk(join(game, 'interface'));
  return sprites;
}

function loadTexture(game, rel) {
  const candidates = [rel, rel.replace(/\.tga$/i, '.dds'), rel.replace(/\.dds$/i, '.tga'), rel.replace(/\.(dds|tga)$/i, '.png')];
  for (const c of candidates) {
    const p = join(game, c);
    if (!existsSync(p)) continue;
    const buf = readFileSync(p);
    const ext = extname(c).toLowerCase();
    if (ext === '.dds') return { kind: 'img', img: decodeDDS(buf) };
    if (ext === '.tga') return { kind: 'img', img: decodeTGA(buf) };
    if (ext === '.png') return { kind: 'png', buf };
  }
  return null;
}

export async function importIcons(gameDir) {
  const game = findGame(gameDir);
  const load = async (f) => import(pathToFileURL(join(DATA, f)).href);
  const { SUB_UNITS } = await load('units.js');
  const { EQUIPMENT } = await load('equipment.js');
  const { MODULES } = await load('modules.js');
  const { GRAND_DOCTRINES, SUBDOCTRINES, DOCTRINE_TRACKS, DOCTRINE_FOLDERS } = await load('doctrines.js');
  const sprites = readSprites(game);
  const first = (...names) => names.find((n) => n && sprites.has(n)) ?? null;

  // id → sprite name, per kind. Fallback chains follow what the game shows.
  const want = { units: {}, equipment: {}, modules: {}, doctrines: {} };
  for (const u of Object.values(SUB_UNITS)) {
    want.units[u.id] = first(`GFX_unit_${u.id}_icon_medium`, `GFX_unit_${u.sprite}_icon_medium`);
  }
  for (const e of Object.values(EQUIPMENT)) {
    const arch = e.archetype ? EQUIPMENT[e.archetype] : null;
    const pic = e.picture ?? arch?.picture;
    const src = e.duplicate_of ? EQUIPMENT[e.duplicate_of] : null;
    // Variants without a tech of their own (e.g. the modern AA cruiser) use their parent's.
    const parent = e.parent ? EQUIPMENT[e.parent] : null;
    want.equipment[e.id] = first(
      `GFX_${e.id}_medium`, e.tech && `GFX_${e.tech}_medium`, src?.tech && `GFX_${src.tech}_medium`,
      parent?.tech && `GFX_${parent.tech}_medium`,
      pic && `GFX_${pic}_medium`, arch && `GFX_${arch.id}_medium`, `GFX_archetype_${e.archetype}_medium`,
    );
  }
  // Archetypes (ship_hull_light, small_plane_airframe…) show their first
  // variant that has a picture, as the game's production menu does.
  const byYear = Object.values(EQUIPMENT).sort((a, b) => (a.year ?? 0) - (b.year ?? 0));
  for (const e of Object.values(EQUIPMENT)) {
    if (want.equipment[e.id] || !e.is_archetype) continue;
    const variant = byYear.find((v) => v.archetype === e.id && want.equipment[v.id]);
    if (variant) want.equipment[e.id] = want.equipment[variant.id];
  }
  // Air wings have no unit icon: the game shows their plane instead.
  for (const u of Object.values(SUB_UNITS)) {
    if (want.units[u.id]) continue;
    const needs = Object.keys(u.need ?? {});
    const eq = needs.map((n) => want.equipment[n]).find(Boolean);
    if (eq) want.units[u.id] = eq;
  }
  for (const m of Object.values(MODULES)) {
    const g = m.gfx ?? m.id;
    want.modules[m.id] = first(`GFX_EMI_${g}`, `GFX_SMI_${g}`, `GFX_PMI_${g}`, `GFX_EMI_${m.id}`, `GFX_SMI_${m.id}`);
  }
  for (const d of [...Object.values(GRAND_DOCTRINES), ...Object.values(SUBDOCTRINES)]) {
    want.doctrines[d.id] = first(d.icon, d.icon?.replace(/_medium$/, ''), d.icon?.replace(/_medium$/, '_large'));
  }
  for (const t of Object.values(DOCTRINE_TRACKS)) want.doctrines[`track:${t.id}`] = first(t.icon);
  for (const f of Object.values(DOCTRINE_FOLDERS)) want.doctrines[`folder:${f.id}`] = first(f.icon);

  // Decode each texture once; several ids often share one.
  rmSync(ASSETS, { recursive: true, force: true });
  const written = new Map(); // `${kind}|${texture}` → served path
  const icons = {};
  const missing = {};
  const errors = [];
  let bytes = 0;
  for (const [kind, map] of Object.entries(want)) {
    icons[kind] = {};
    missing[kind] = [];
    mkdirSync(join(ASSETS, kind), { recursive: true });
    for (const [id, spriteName] of Object.entries(map)) {
      if (!spriteName) { missing[kind].push(id); continue; }
      const sprite = sprites.get(spriteName);
      const key = `${kind}|${sprite.file}`;
      if (!written.has(key)) {
        let tex;
        try { tex = loadTexture(game, sprite.file); } catch (err) { errors.push(`${sprite.file}: ${err.message}`); }
        if (!tex) { written.set(key, null); }
        else {
          let png;
          if (tex.kind === 'png') png = tex.buf;
          else {
            let img = tex.img;
            if (sprite.frames > 1) img = crop(img, 0, 0, Math.floor(img.width / sprite.frames), img.height);
            png = encodePNG(trim(img));
          }
          const name = `${basename(sprite.file).replace(/\.(dds|tga|png)$/i, '').toLowerCase()}.png`;
          writeFileSync(join(ASSETS, kind, name), png);
          bytes += png.length;
          written.set(key, `/assets/hoi4/${kind}/${name}`);
        }
      }
      const path = written.get(key);
      if (path) icons[kind][id] = path; else missing[kind].push(id);
    }
  }

  mkdirSync(join(ASSETS, 'ui'), { recursive: true });
  for (const [name, file, ...box] of UI_TEXTURES) {
    try {
      let img = decodeDDS(readFileSync(join(game, file)));
      if (box.length) img = crop(img, ...box);
      const png = encodePNG(img);
      writeFileSync(join(ASSETS, 'ui', name), png);
      bytes += png.length;
    } catch (err) { errors.push(`${file}: ${err.message}`); }
  }

  const lines = ['// Generated by scripts/import-icons.mjs. Do not edit by hand.', ''];
  for (const [kind, map] of Object.entries(icons)) {
    lines.push(`export const ${kind.toUpperCase()}_ICONS = ${JSON.stringify(map, null, 0).replace(/,"/g, ',\n  "').replace(/^\{/, '{\n  ').replace(/\}$/, ',\n}')};`, '');
  }
  writeFileSync(join(DATA, 'icons.js'), lines.join('\n'));

  return {
    files: [...written.values()].filter(Boolean).length, bytes,
    found: Object.fromEntries(Object.entries(icons).map(([k, v]) => [k, Object.keys(v).length])),
    missing, errors,
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const r = await importIcons(process.argv[2]);
  console.log(`wrote ${r.files} PNGs (${(r.bytes / 1024).toFixed(0)} KB)`, r.found);
  for (const [k, ids] of Object.entries(r.missing)) if (ids.length) console.log(`no icon for ${ids.length} ${k}: ${ids.slice(0, 12).join(', ')}${ids.length > 12 ? ', ...' : ''}`);
  for (const e of r.errors) console.warn(`error: ${e}`);
}
