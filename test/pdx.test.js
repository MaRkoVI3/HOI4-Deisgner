import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, tokenize } from '../scripts/pdx/parse.mjs';
import { parseLocalisation, cleanText } from '../scripts/pdx/loc.mjs';

test('parses scalars, blocks, lists and repeated keys', () => {
  const b = parse(`
    # a comment
    unit = {
      combat_width = 2   # trailing comment
      name = "Line \\"A\\""
      categories = { category_front_line category_army }
      limit = { count < 2 }
      limit = { count >= 3 }
      active = no
      date = 1936.1.1
      neg = -0.25
    }
  `);
  const u = b.get('unit');
  assert.equal(u.get('combat_width'), 2);
  assert.equal(u.get('name'), 'Line "A"');
  assert.deepEqual(u.get('categories').list(), ['category_front_line', 'category_army']);
  assert.equal(u.all('limit').length, 2);
  assert.deepEqual(u.all('limit').map((l) => l.entries[0].op), ['<', '>=']);
  assert.equal(u.get('active'), 'no');
  assert.equal(u.get('date'), '1936.1.1');
  assert.equal(u.get('neg'), -0.25);
  assert.deepEqual(u.toObject().limit, [{ count: 2 }, { count: 3 }]);
});

test('substitutes @constants and keeps colour blocks', () => {
  const b = parse('@cost = 5\ntech = { research_cost = @cost color = rgb { 1 2 3 } }');
  assert.equal(b.get('tech').get('research_cost'), 5);
  assert.deepEqual(b.get('tech').get('color').block.list(), [1, 2, 3]);
});

test('tolerates an unclosed block the way the game does', () => {
  const warnings = [];
  const b = parse('a = { b = 1', { file: 'x.txt', warnings });
  assert.equal(b.get('a').get('b'), 1);
  assert.equal(warnings.length, 1);
});

test('tokenizer handles a BOM and operators without spaces', () => {
  const t = tokenize('﻿a=1 b<=2');
  assert.deepEqual(t.map((x) => x.v), ['a', '=', '1', 'b', '<=', '2']);
});

test('reads localisation and strips formatting', () => {
  const loc = parseLocalisation('﻿l_english:\n KEY:0 "§YBold§! $OTHER$"\n OTHER: "text £icon£"\n');
  assert.equal(cleanText(loc.get('KEY'), loc), 'Bold text');
});
