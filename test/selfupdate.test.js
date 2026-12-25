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

test('silent helper is hidden, uses separate arguments and cleans up if spawning fails', async () => {
  const fs = require('fs/promises'), os = require('os'), path = require('path'), { EventEmitter } = require('events');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'notch helper test '));
  try {
    const setup = path.join(dir, 'Notch Setup.exe'), app = path.join(dir, 'Notch App.exe'), log = path.join(dir, "Notch's log [1].log");
    await assert.rejects(su.runHelper(setup, 123, app, log, { tempDir: dir, spawnProcess(exe, args, opts) {
      assert.equal(exe, 'powershell.exe');
      const decode = text => Buffer.from(text, 'base64').toString('utf16le');
      const launcher = decode(args.at(-1));
      assert.match(launcher, /\$info\.CreateNoWindow = \$true/);
      const invocation = decode(launcher.match(/-EncodedCommand ([A-Za-z0-9+/=]+)'/)[1]);
      assert.ok(invocation.endsWith(` '123' '${setup}' '${app}' '${log.replaceAll("'", "''")}'`));
      assert.equal(opts.windowsHide, true);
      assert.notEqual(opts.detached, true, 'The launcher uses no console; Windows starts the helper directly');
      assert.equal(opts.stdio, 'ignore');
      assert.ok(!args.includes('-WindowStyle'));
      const child = new EventEmitter();
      queueMicrotask(() => child.emit('error', new Error('could not start helper')));
      return child;
    } }), /could not start helper/);
    assert.deepEqual(await fs.readdir(dir), []);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});

test('Windows helper waits for the old PID, installs quietly, then launches the app once', { skip: process.platform !== 'win32', timeout: 55000 }, async () => {
  const fs = require('fs/promises'), os = require('os'), path = require('path'), { spawn, execFileSync } = require('child_process');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'notch helper test '));
  let old;
  try {
    const setup = path.join(dir, 'Notch Setup.exe'), app = path.join(dir, 'Notch App.exe');
    const log = path.join(dir, 'update [1].log'), script = path.join(dir, 'build.ps1');
    await fs.writeFile(script, `param($outFile)
$ErrorActionPreference = 'Stop'
Add-Type -OutputType ConsoleApplication -OutputAssembly $outFile -TypeDefinition @'
using System.IO;
public class Launcher {
  public static void Main(string[] args) {
    File.AppendAllText("order.txt", (args.Length == 0 ? "app" : string.Join(" ", args)) + "\\n");
  }
}
'@
`);
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, setup], { windowsHide: true, timeout: 20000 });
    await fs.copyFile(setup, app);
    old = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { windowsHide: true, stdio: 'ignore' });
    let shellOutput = '';
    try {
      await su.runHelper(setup, old.pid, app, log, { tempDir: dir, spawnProcess(exe, args, options) {
        const child = spawn(exe, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] });
        for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { shellOutput += chunk.toString(); });
        return child;
      } });
    } catch (e) { throw new Error(e.message + '\n' + shellOutput); }
    const orderFile = path.join(dir, 'order.txt');
    const waitFor = async (check) => {
      for (let i = 0; i < 80; i++) { if (await check()) return; await new Promise(r => setTimeout(r, 100)); }
      assert.fail('Updater log: ' + await fs.readFile(log, 'utf8').catch(() => '(missing)'));
    };
    await waitFor(async () => (await fs.readFile(log, 'utf8').catch(() => '')).includes('waiting for Notch pid'));
    await new Promise(r => setTimeout(r, 350));
    await assert.rejects(fs.access(orderFile), { code: 'ENOENT' });
    old.kill();
    await waitFor(async () => !(await fs.readdir(dir)).some(n => n.startsWith('notch-update-'))
      && (await fs.readFile(orderFile, 'utf8').catch(() => '')).endsWith('app\n'));
    assert.equal(await fs.readFile(orderFile, 'utf8'), '/S --updated\napp\n');
    assert.match(await fs.readFile(log, 'utf8'), /installer exit code 0[\s\S]*Notch started with pid/);
  } finally {
    if (old) old.kill();
    // The last EXE can still be exiting after writing its marker on Windows.
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

test('a shell that exits without the ready marker does not authorize app shutdown', async () => {
  const fs = require('fs/promises'), os = require('os'), path = require('path'), { EventEmitter } = require('events');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'notch helper early exit '));
  try {
    await assert.rejects(su.runHelper('setup.exe', 123, 'app.exe', 'update.log', { tempDir: dir, spawnProcess() {
      const child = new EventEmitter();
      queueMicrotask(() => { child.emit('spawn'); child.emit('exit', 1); });
      return child;
    } }), /Notch er fortsatt åpen/);
    assert.deepEqual(await fs.readdir(dir), []);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});
