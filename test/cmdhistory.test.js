'use strict';
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const fresh = () => { delete require.cache[require.resolve('../src/cmdhistory')]; return require('../src/cmdhistory'); };

test('cmdhistory: empty before init and when file is missing', () => {
  const h = fresh(); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notch-hist-'));
  h.init(dir); assert.deepStrictEqual(h.get(), []);
});
test('cmdhistory: add trims, skips consecutive duplicates and persists', () => {
  const h = fresh(); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notch-hist-'));
  h.init(dir);
  assert.deepStrictEqual(h.add('  timer 10 min '), ['timer 10 min']);
  assert.deepStrictEqual(h.add('timer 10 min'), ['timer 10 min']);
  h.add('vær'); assert.deepStrictEqual(h.add(''), ['timer 10 min', 'vær']);
  const again = fresh(); again.init(dir);
  assert.deepStrictEqual(again.get(), ['timer 10 min', 'vær']);
});
test('cmdhistory: keeps the newest 50 and survives a corrupt file', () => {
  const h = fresh(); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notch-hist-'));
  h.init(dir);
  for (let i = 0; i < 60; i++) h.add('kommando ' + i);
  assert.strictEqual(h.get().length, 50);
  assert.strictEqual(h.get()[0], 'kommando 10');
  fs.writeFileSync(path.join(dir, 'command-history.json'), '{oops', 'utf8');
  const again = fresh(); again.init(dir); assert.deepStrictEqual(again.get(), []);
});
