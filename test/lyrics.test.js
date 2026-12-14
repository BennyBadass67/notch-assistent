const test = require('node:test'); const assert = require('node:assert'); const { parse } = require('../src/lyrics');
test('parse LRC', () => { const r = parse('[00:01.50] Hei\n[00:05.00]Du\n[01:00.25][01:10.00] Igjen\nx'); assert.equal(r.length, 4); assert.equal(r[0].t, 1.5); assert.equal(r[3].s, 'Igjen'); assert.equal(r[2].t, 60.25); });
test('parse skips blank LRC lines so the island never shows an empty lyric', () => {
  const r = parse('[00:01.00] Første\n[00:02.00]\n[00:03.00]   \n[00:04.00] Siste');
  assert.deepStrictEqual(r.map(x => x.s), ['Første', 'Siste']);
});
