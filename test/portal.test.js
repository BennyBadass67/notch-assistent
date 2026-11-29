const test = require('node:test'); const assert = require('node:assert'); const os = require('os'), path = require('path'), fs = require('fs');
const { start, safeName } = require('../src/portal'); const { parse } = require('../src/commands');
test('portal: sikkert filnavn', () => { assert.equal(safeName('../../a:b.png'), 'a_b.png'); assert.equal(safeName(''), 'fil'); });
test('portal-kommando', () => assert.equal(parse('portal').type, 'portal'));
test('portal: PIN kreves, fil og tekst mottas', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-')); let got = [], txt = '';
  const p = await start({ dir, port: 47999, onFile: (f) => got.push(f), onText: (t) => { txt = t; } }); assert.ok(p);
  const base = 'http://127.0.0.1:47999';
  assert.equal((await fetch(base + '/ping')).status, 401);
  assert.equal((await fetch(base + '/ping', { headers: { 'x-pin': p.pin } })).status, 200);
  const r = await fetch(base + '/send?name=' + encodeURIComponent('../x.txt'), { method: 'POST', headers: { 'x-pin': p.pin }, body: 'hei' }); assert.equal(r.status, 200);
  assert.equal(got.length, 1); assert.equal(path.dirname(got[0]), dir); assert.equal(fs.readFileSync(got[0], 'utf8'), 'hei');
  await fetch(base + '/text', { method: 'POST', headers: { 'x-pin': p.pin }, body: 'abc' }); assert.equal(txt, 'abc');
  p.stop();
});
