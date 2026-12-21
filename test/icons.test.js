import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { decodeDDS, encodePNG, trim } from '../scripts/pdx/image.mjs';
import { UNITS_ICONS, EQUIPMENT_ICONS, MODULES_ICONS, DOCTRINES_ICONS } from '../public/js/data/hoi4/icons.js';
import { gameIconSrc } from '../public/js/gameicons.js';
import { LEGACY_BATTALIONS as BATTALION_UNIT, LEGACY_SUPPORT as SUPPORT_UNIT, LEGACY_DOCTRINES as DOCTRINE_GRAND } from '../public/js/data/legacy.js';
import { PRESETS } from '../public/js/data/presets.js';
import { frameFamilies } from '../public/js/calc/designer.js';
import { BATTALIONS, SUPPORT } from '../public/js/data/division.js';
import { FOLDERS, grandsOf, tracksOf, subsForTrack } from '../public/js/calc/doctrine.js';

function dds({ width, height, fourcc, body }) {
  const h = Buffer.alloc(128);
  h.write('DDS ', 0, 'latin1');
  h.writeUInt32LE(124, 4); h.writeUInt32LE(height, 12); h.writeUInt32LE(width, 16);
  h.writeUInt32LE(32, 76); h.writeUInt32LE(0x4, 80); h.write(fourcc, 84, 'latin1');
  return Buffer.concat([h, body]);
}

test('decodes a DXT1 block', () => {
  // c0 = pure red, c1 = pure blue; indices: row 0 all c0, row 1 all c1, row 2 2/3 red, row 3 1/3 red.
  const block = Buffer.from([0x00, 0xf8, 0x1f, 0x00, 0x00, 0x55, 0xaa, 0xff]);
  const img = decodeDDS(dds({ width: 4, height: 4, fourcc: 'DXT1', body: block }));
  const px = (x, y) => [...img.data.subarray((y * 4 + x) * 4, (y * 4 + x) * 4 + 4)];
  assert.deepEqual(px(0, 0), [255, 0, 0, 255]);
  assert.deepEqual(px(3, 1), [0, 0, 255, 255]);
  assert.deepEqual(px(1, 2), [170, 0, 85, 255]);
  assert.deepEqual(px(2, 3), [85, 0, 170, 255]);
});

test('decodes DXT5 alpha', () => {
  const alpha = Buffer.from([255, 0, 0, 0, 0, 0, 0, 0]); // every index 0 → alpha 255
  const color = Buffer.from([0xff, 0xff, 0xff, 0xff, 0, 0, 0, 0]);
  const img = decodeDDS(dds({ width: 4, height: 4, fourcc: 'DXT5', body: Buffer.concat([alpha, color]) }));
  assert.deepEqual([...img.data.subarray(0, 4)], [255, 255, 255, 255]);
});

test('PNG encoder writes a valid RGBA image', () => {
  const data = new Uint8Array(3 * 2 * 4).map((_, i) => (i * 37) & 255);
  const png = encodePNG({ width: 3, height: 2, data });
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(png.readUInt32BE(16), 3);
  assert.equal(png.readUInt32BE(20), 2);
  const idat = png.indexOf('IDAT');
  const len = png.readUInt32BE(idat - 4);
  const raw = inflateSync(png.subarray(idat + 4, idat + 4 + len));
  assert.equal(raw.length, (3 * 4 + 1) * 2);
});

test('trim drops transparent borders', () => {
  const data = new Uint8Array(4 * 4 * 4);
  data.set([1, 2, 3, 255], (1 * 4 + 2) * 4);
  const t = trim({ width: 4, height: 4, data });
  assert.deepEqual([t.width, t.height], [1, 1]);
});

test('every icon path points at an extracted PNG', () => {
  for (const map of [UNITS_ICONS, EQUIPMENT_ICONS, MODULES_ICONS, DOCTRINES_ICONS]) {
    for (const p of new Set(Object.values(map))) {
      const file = join('public', p);
      assert.ok(existsSync(file), `missing ${file}`);
      assert.equal(readFileSync(file).subarray(1, 4).toString('latin1'), 'PNG');
    }
  }
});

test('the designers have a game icon for every battalion, frame, module and doctrine', () => {
  for (const b of BATTALIONS) assert.ok(gameIconSrc('unit', b.id), `battalion ${b.id} (${BATTALION_UNIT[b.id]})`);
  for (const s of SUPPORT) assert.ok(gameIconSrc('unit', s.id), `support ${s.id} (${SUPPORT_UNIT[s.id]})`);
  for (const id of Object.keys(DOCTRINE_GRAND)) assert.ok(gameIconSrc('doctrine', id), `old doctrine id ${id}`);
  for (const f of FOLDERS) {
    assert.ok(gameIconSrc('doctrine', `folder:${f.id}`), `folder ${f.id}`);
    for (const g of grandsOf(f.id)) assert.ok(gameIconSrc('doctrine', g.id), `grand doctrine ${g.id}`);
    for (const tr of tracksOf(f.id)) {
      assert.ok(gameIconSrc('doctrine', `track:${tr}`), `track ${tr}`);
      for (const s of subsForTrack(tr)) assert.ok(gameIconSrc('doctrine', s.id), `subdoctrine ${s.id}`);
    }
  }
  for (const kind of ['tank', 'plane', 'ship']) {
    for (const f of frameFamilies(kind)) {
      assert.ok(gameIconSrc('equipment', f.archetype), `${kind} archetype ${f.archetype}`);
      for (const v of f.variants) assert.ok(gameIconSrc('equipment', v.id), `${kind} frame ${v.id}`);
    }
    for (const p of PRESETS[kind]) {
      assert.ok(gameIconSrc('equipment', p.frame), `${kind} preset frame ${p.frame}`);
      for (const id of Object.values(p.modules)) if (id) assert.ok(gameIconSrc('module', id), `${kind} module ${id}`);
    }
  }
});

test('air wings show their plane, as in the game', () => {
  for (const id of ['fighter', 'cas', 'nav_bomber', 'tac_bomber', 'strat_bomber', 'cv_fighter']) {
    assert.ok(UNITS_ICONS[id], `air wing ${id}`);
  }
});

test('the web fonts are served from the site, not Google', () => {
  const root = join(import.meta.dirname, '..', 'public');
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  assert.ok(!/fonts\.(googleapis|gstatic)\.com/.test(html));
  const css = readFileSync(join(root, 'css', 'fonts.css'), 'utf8');
  const urls = [...css.matchAll(/url\('([^']+)'\)/g)].map((m) => m[1]);
  assert.ok(urls.length >= 10);
  for (const u of urls) assert.ok(existsSync(join(root, u)), u);
  for (const family of ['Barlow', 'JetBrains Mono', 'Oswald']) assert.ok(css.includes(`'${family}'`), family);
  assert.ok(existsSync(join(root, 'fonts', 'OFL.txt')));
  for (const m of html.matchAll(/href="(\/fonts\/[^"]+)"/g)) assert.ok(existsSync(join(root, m[1])), m[1]);
});
