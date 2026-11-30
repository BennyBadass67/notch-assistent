const test = require('node:test'), assert = require('node:assert'); const { parse } = require('../src/volume');
test('volume parse', () => { assert.deepStrictEqual(parse('42 0\r'), { vol: 42, mute: false }); assert.deepStrictEqual(parse('0 1'), { vol: 0, mute: true }); assert.strictEqual(parse('x'), null); });
const { parseAppVol, appKey } = require('../src/appvol'); const { parseIntent } = require('../src/commands');
test('app volume parse', () => { assert.deepStrictEqual(parseAppVol('sett spotify volum til 30'), { app: 'spotify', value: 30 }); assert.deepStrictEqual(parseAppVol('volum på chrome til 20'), { app: 'chrome', value: 20 }); assert.strictEqual(parseAppVol('volum 50'), null); assert.strictEqual(parseAppVol('sett volum til 50'), null); assert.strictEqual(appKey('Edge'), 'msedge'); });
const hello = require('../src/hello');
test('hello parse', () => { assert.strictEqual(hello.parseCmd('slå på hello-lås'), 'på'); assert.strictEqual(hello.parseCmd('windows hello av'), 'av'); assert.strictEqual(hello.parseCmd('hei'), null); });
const ly = require('../src/lyrics'), cv = require('../src/cover');
test('lyrics accept strict', () => {
  const r = { syncedLyrics: '[00:01.00] a', trackName: 'Blinding Lights', artistName: 'The Weeknd', duration: 200 };
  assert.ok(ly.accept(r, 'Blinding Lights', 'The Weeknd', 201));
  assert.ok(!ly.accept(r, 'Blinding Lights', 'The Weeknd', 240), 'duration mismatch');
  assert.ok(!ly.accept(r, 'Blinding Lights', 'Someone Else', 200), 'artist mismatch');
  assert.ok(!ly.accept(r, 'Other Song', 'The Weeknd', 200), 'title mismatch');
  assert.ok(ly.accept(r, 'Blinding Lights - Remastered', 'The Weeknd, Foo', 0));
});
test('cover pick', () => { const l = [{ trackName: 'X', artistName: 'Y' }, { trackName: 'Love Me (feat. Drake)', artistName: 'Lil Wayne' }]; assert.ok(cv.pick(l, 'Love Me', 'Lil Wayne')); assert.ok(!cv.pick(l, 'Love Me', 'Other')); });
