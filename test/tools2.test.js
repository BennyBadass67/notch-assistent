const test = require('node:test'); const assert = require('node:assert'); const T = require('../src/tools');
test('countdown', () => { const n = new Date(2026, 10, 28, 20, 0); assert.equal(T.countdown('jul', n).days, 27); assert.equal(T.countdown('28. november', n).days, 0); assert.equal(T.countdown('27. november', n).days, 364); assert.equal(T.countdown('31. februar', n), null); assert.equal(T.countdown('24.12', n).days, 26); });
test('parse new tools', () => { assert.equal(T.parseTool('hvor lenge til jul').op, 'countdown'); assert.equal(T.parseTool('spill lofi hip hop på youtube').q, 'lofi hip hop'); assert.deepEqual(T.parseTool('snarvei lekser = classroom.google.com'), { op: 'sc-add', name: 'lekser', target: 'classroom.google.com' }); assert.equal(T.parseTool('hvor lenge til noe rart'), null); });

test('note delete parses with the displayed numbering', () => {
  assert.deepStrictEqual(T.parseTool('slett notat 1'), { op: 'note-del', index: 0 });
  assert.deepStrictEqual(T.parseTool('fjern notat nummer 3'), { op: 'note-del', index: 2 });
});

test('spotify play parses like youtube play', () => {
  assert.deepStrictEqual(T.parseTool('spill kaizers orchestra på spotify'), { op: 'spotify', q: 'kaizers orchestra' });
  assert.deepStrictEqual(T.parseTool('hør lofi i spotify'), { op: 'spotify', q: 'lofi' });
});
