const test = require('node:test'); const assert = require('node:assert'); const http = require('http'); const crypto = require('crypto');
const su = require('../src/selfupdate');
test('newer', () => { assert.ok(su.newer('0.5.0', '0.4.9')); assert.ok(!su.newer('0.4.0', '0.4.0')); assert.ok(su.newer('1.0.0', '0.9.9')); });
test('latest + download verifies sha', async () => {
  const body = Buffer.from('fake installer'); const sha = crypto.createHash('sha512').update(body).digest('base64');
  const srv = http.createServer((q, s) => { if (q.url.startsWith('/latest.yml')) s.end(`version: 9.9.9\nfiles:\n  - url: X-9.9.9.exe\n    sha512: ${sha}\n    size: ${body.length}\npath: X-9.9.9.exe\nsha512: ${sha}\n`); else if (q.url.startsWith('/X-9.9.9.exe')) s.end(body); else { s.statusCode = 404; s.end(); } });
  await new Promise(r => srv.listen(0, r)); const base = 'http://127.0.0.1:' + srv.address().port + '/';
  const y = await su.latest(base); assert.equal(y.version, '9.9.9');
  const f = await su.download(y, base); assert.equal(require('fs').readFileSync(f).toString(), 'fake installer');
  y.sha512 = 'bad'; await assert.rejects(su.download(y, base), /sjekksum/); srv.close();
});
test('real latest.yml parses', () => { const y = su.parseYml("version: 0.5.0\nfiles:\n  - url: Notch-Setup-0.5.0.exe\n    sha512: AAA==\n    size: 5\npath: Notch-Setup-0.5.0.exe\nsha512: AAA==\nreleaseDate: 'x'\n"); assert.equal(y.path, 'Notch-Setup-0.5.0.exe'); assert.equal(y.version, '0.5.0'); });

test('runVisible starts the installer and rejects when it cannot start', { skip: process.platform === 'win32' }, async () => {
  const su = require('../src/selfupdate'), fs = require('fs'), os = require('os'), path = require('path');
  const f = path.join(os.tmpdir(), 'fake-installer.sh'); fs.writeFileSync(f, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  await su.runVisible(f);
  await assert.rejects(su.runVisible(path.join(os.tmpdir(), 'does-not-exist-xyz.exe')));
});


test('interrupted update removes partial data and preserves the existing installer', async () => {
  const fs = require('fs'), os = require('os'), path = require('path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notch-update-test-'));
  const old = path.join(dir, 'NotchUpdate-9.0.0.exe');
  fs.writeFileSync(old, 'existing');
  try {
    const fetchFn = async () => new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array([1])); c.error(new Error('connection dropped')); } }));
    await assert.rejects(su.download({version:'9.0.0',path:'Notch-9.0.0.exe',sha512:'unused',size:3}, 'https://example.test/', null, fetchFn, dir), /connection dropped/);
    assert.equal(fs.readFileSync(old, 'utf8'), 'existing');
    assert.deepEqual(fs.readdirSync(dir), ['NotchUpdate-9.0.0.exe']);
  } finally { fs.rmSync(dir, { recursive:true, force:true }); }
});
