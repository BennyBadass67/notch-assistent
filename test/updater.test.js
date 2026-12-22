const test = require('node:test'); const assert = require('node:assert'); const EE = require('events');
const { Updater } = require('../src/updater');
function fake() { const f = new EE(); f.calls = []; f.checkForUpdates = async () => { f.calls.push('check'); f.emit('checking-for-update'); }; f.quitAndInstall = (s, r) => f.calls.push(['qai', s, r]); return f; }
function mk(extra = {}) { const f = fake(), order = []; const u = new Updater(Object.assign({ autoUpdater: f, currentVersion: '0.1.0', beforeInstall: () => order.push('before'), isPackaged: true }, extra)); return { f, u, order }; }
test('no update', async () => { const { f, u } = mk(); await u.check(); f.emit('update-not-available', { version: '0.1.0' }); assert.strictEqual(u.state, 'uptodate'); assert.strictEqual(u.installNow(), false); });
test('full flow: available -> progress -> downloaded -> install order', async () => {
  const { f, u, order } = mk(); const seen = []; u.on('state', s => seen.push(s.state));
  await u.check(); f.emit('update-available', { version: '0.2.0' }); f.emit('download-progress', { percent: 50.4 }); assert.strictEqual(u.progress, 50);
  assert.strictEqual(u.installNow(), false, 'must not install before downloaded');
  f.emit('update-downloaded', { version: '0.2.0' }); assert.deepStrictEqual(seen, ['checking', 'downloading', 'ready']);
  assert.strictEqual(u.installNow(), true); assert.strictEqual(u.installNow(), true); // idempotent
  await new Promise(r => setTimeout(r, 400));
  assert.deepStrictEqual(order, ['before']); assert.deepStrictEqual(f.calls.filter(c => Array.isArray(c)), [['qai', true, true]]);
});
test('no double check while downloading', async () => { const { f, u } = mk(); await u.check(); f.emit('update-available', { version: '0.2.0' }); await u.check(); assert.strictEqual(f.calls.filter(c => c === 'check').length, 1); });
test('error is reported and app stays usable', async () => { const { f, u } = mk(); f.checkForUpdates = async () => { throw new Error('net down'); }; await u.check(); assert.strictEqual(u.state, 'error'); assert.match(u.error, /net down/); f.checkForUpdates = async () => f.emit('checking-for-update'); await u.check(); assert.strictEqual(u.state, 'checking'); });
test('dev mode refuses politely', async () => { const { u } = mk({ isPackaged: false }); const s = await u.check(); assert.strictEqual(s.state, 'error'); });
test('quitAndInstall failure resets', async () => { const { f, u } = mk(); f.quitAndInstall = () => { throw new Error('boom'); }; await u.check(); f.emit('update-available', { version: '9' }); f.emit('update-downloaded', { version: '9' }); u.installNow(); await new Promise(r => setTimeout(r, 400)); assert.strictEqual(u.state, 'error'); assert.strictEqual(u.installing, false); });

test('stop cancels both scheduled update checks', () => {
  const { u } = mk();
  u.start();
  const { initial, timer } = u;
  assert.ok(initial && timer);
  u.stop();
  assert.strictEqual(u.initial, null);
  assert.strictEqual(u.timer, null);
  u.start();
  try {
    assert.notStrictEqual(u.initial, initial);
    assert.notStrictEqual(u.timer, timer);
  } finally { u.stop(); }
});

test('normal app quit cannot trigger the background downloader’s installer', () => {
  const { f } = mk();
  assert.strictEqual(f.autoInstallOnAppQuit, false);
});
