'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { normName, addApp, delApp, colorFor } = require('../src/apps');

test('normName trims, strips html chars and caps length', () => {
  assert.strictEqual(normName('  Roblox   Studio '), 'Roblox Studio');
  assert.strictEqual(normName('<b>hack</b>'), 'bhack/b');
  assert.strictEqual(normName('x'.repeat(40)).length, 20);
  assert.strictEqual(normName(''), '');
  assert.strictEqual(normName(null), '');
});

test('addApp adds and ignores duplicates case-insensitively', () => {
  let l = addApp([], 'Roblox');
  assert.deepStrictEqual(l, [{ name: 'Roblox' }]);
  l = addApp(l, 'roblox');
  assert.strictEqual(l.length, 1);
  l = addApp(l, '  ');
  assert.strictEqual(l.length, 1);
  l = addApp(l, 'Minecraft');
  assert.strictEqual(l.length, 2);
});

test('delApp removes by exact name', () => {
  const l = delApp([{ name: 'Roblox' }, { name: 'Minecraft' }], 'Roblox');
  assert.deepStrictEqual(l, [{ name: 'Minecraft' }]);
});

test('colorFor is deterministic and from palette', () => {
  assert.strictEqual(colorFor('Roblox'), colorFor('Roblox'));
  assert.ok(/^#[0-9a-f]{6}$/.test(colorFor('Roblox')));
});
