import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { decodeDDS, encodePNG, trim } from '../scripts/pdx/image.mjs';
import { UNITS_ICONS, EQUIPMENT_ICONS, MODULES_ICONS, DOCTRINES_ICONS } from '../public/js/data/hoi4/icons.js';
import { gameIconSrc, BATTALION_UNIT, SUPPORT_UNIT, DOCTRINE_GRAND } from '../public/js/gameicons.js';
import { BATTALIONS, SUPPORT } from '../public/js/data/division.js';
import { DOCTRINES } from '../public/js/data/doctrines.js';
import { TANK_SLOTS, CHASSIS } from '../public/js/data/tanks.js';
import { PLANE_SLOTS, AIRFRAMES } from '../public/js/data/planes.js';
import { SHIP_SLOTS, HULLS } from '../public/js/data/ships.js';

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
  for (const b of BATTALIONS) assert.ok(gameIconSrc('battalion', b.id), `battalion ${b.id} (${BATTALION_UNIT[b.id]})`);
  for (const s of SUPPORT) assert.ok(gameIconSrc('support', s.id), `support ${s.id} (${SUPPORT_UNIT[s.id]})`);
  for (const d of DOCTRINES) {
    assert.ok(gameIconSrc('doctrine', d.id), `doctrine ${d.id} (${DOCTRINE_GRAND[d.id]})`);
    for (const t of d.tiers) for (const o of t.options) assert.ok(gameIconSrc('doctrine', o.id), `doctrine option ${o.id}`);
  }
  for (const [kind, frames, slots] of [['tank', CHASSIS, TANK_SLOTS], ['plane', AIRFRAMES, PLANE_SLOTS], ['ship', HULLS, SHIP_SLOTS]]) {
    for (const f of frames) for (const y of [1936, 1945]) assert.ok(gameIconSrc(kind, f.id, { year: y }), `${kind} frame ${f.id} ${y}`);
    for (const slot of slots) {
      for (const o of slot.options) {
        if (['0', 'NONE'].includes(o.id)) continue;
        assert.ok(gameIconSrc(kind, o.id, { slot: slot.id }), `${kind} ${slot.id} ${o.id}`);
      }
    }
  }
});
