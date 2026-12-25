'use strict';
// Installs and replaces a real Notch package. Run only in an empty disposable Windows runner.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const net = require('node:net');
const { spawn, execFileSync } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const asar = require('@electron/asar');
const selfUpdate = require('../src/selfupdate');
const releases = 'https://github.com/BennyBadass67/notch-assistent/releases/download/';

async function getSetup(version, dir) {
  assert.match(version, /^\d+\.\d+\.\d+$/);
  const base = `${releases}v${version}/`;
  const info = await selfUpdate.latest(base);
  assert.equal(info.version, version);
  return selfUpdate.download(info, base, null, fetch, dir);
}
async function until(poll, description) {
  for (let i = 0; i < 240; i++) {
    const value = await poll();
    if (value) return value;
    await delay(250);
  }
  throw new Error('Timed out: ' + description);
}
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { if (e.code === 'ESRCH') return false; throw e; } };
// DevTools is scoped to the throwaway runner and is not present in either release's defaults.
async function rendererPort() {
  const listener = net.createServer();
  await new Promise((resolve, reject) => { listener.once('error', reject); listener.listen(0, '127.0.0.1', resolve); });
  const { port } = listener.address();
  await new Promise((resolve, reject) => listener.close(err => err ? reject(err) : resolve()));
  return port;
}
async function clickReleaseUpdate(port, from, to) {
  const socketUrl = await until(async () => {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(750) });
      if (!res.ok) return false;
      return (await res.json()).find(t => t.type === 'page' && /^file:\/\/.*\/app\.asar\/src\/ui\/index\.html$/i.test(t.url))?.webSocketDebuggerUrl;
    } catch { return false; }
  }, 'the installed Notch renderer');
  const local = new URL(socketUrl);
  assert.equal(local.protocol, 'ws:');
  assert.equal(local.host, `127.0.0.1:${port}`);
  const ws = new WebSocket(local);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('DevTools connection timed out')), 4000);
    ws.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
    ws.addEventListener('error', () => { clearTimeout(timer); reject(new Error('DevTools connection failed')); }, { once: true });
  });
  let nextId = 0;
  const evalPage = expression => new Promise((resolve, reject) => {
    const id = ++nextId;
    const timer = setTimeout(() => { ws.removeEventListener('message', receive); reject(new Error('Notch renderer timed out')); }, 5000);
    function receive(event) {
      const msg = JSON.parse(event.data);
      if (msg.id !== id) return;
      clearTimeout(timer); ws.removeEventListener('message', receive);
      if (msg.error || msg.result.exceptionDetails) reject(new Error('Packaged renderer evaluation failed: ' + JSON.stringify(msg.error || msg.result.exceptionDetails)));
      else resolve(msg.result.result.value);
    }
    ws.addEventListener('message', receive);
    ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }));
  });
  try {
    await until(() => evalPage(`Boolean(window.notch && document.querySelector('#island'))`), 'the installed island to initialize');
    // The release checks its live feed 20 seconds after launch. Wait for this release's real signal.
    await until(() => evalPage(`document.querySelector('#island').classList.contains('updavail')`), 'Notch to find the latest release');
    await evalPage(`(() => {
      const island = document.querySelector('#island');
      if (!island.classList.contains('open')) island.click();
    })()`);
    const card = await until(() => evalPage(`(() => {
      const card = document.querySelector('.upd.ready');
      const btn = card?.querySelector('button.ubtn');
      return btn && !btn.hidden && !btn.disabled && {
        from: card.querySelector('.old').textContent, to: card.querySelector('.new').textContent, label: btn.textContent
      };
    })()`), 'the real update button to be ready');
    assert.deepEqual(card, { from: `v${from}`, to: `v${to}`, label: 'Oppdater nå' });
    await evalPage(`document.querySelector('.upd.ready button.ubtn').click()`);
    console.log('Clicked the unchanged packaged Notch update button.');
  } finally { ws.close(); }
}
async function main() {
  assert.equal(process.platform, 'win32');
  assert.equal(process.env.RUNNER_ENVIRONMENT, 'github-hosted', 'This replaces an app, use a disposable Windows runner');
  assert.ok(process.env.GITHUB_ACTIONS && process.env.RUNNER_TEMP);
  const [from, requested, mode = 'helper', localAsar] = process.argv.slice(2);
  assert.ok(['helper', 'button'].includes(mode));
  const live = mode === 'button' ? (await selfUpdate.latest()).version : null;
  const to = requested === 'latest' && live ? live : requested;
  assert.ok(selfUpdate.newer(to, from));
  assert.match(from, /^\d+\.\d+\.\d+$/);
  assert.match(to, /^\d+\.\d+\.\d+$/);
  if (mode === 'button') assert.equal(live, to, 'The real button uses the live latest release');
  const dir = await fs.mkdtemp(path.join(process.env.RUNNER_TEMP, 'notch-update-smoke-'));
  // Electron Builder's per-user oneClick folder uses the npm package name.
  const programs = path.join(process.env.LOCALAPPDATA, 'Programs');
  const candidates = [path.join(programs, 'notch-assistent'), path.join(programs, 'Notch')];
  let installDir;
  const profiles = ['notch-assistent', 'Notch'].map(name => path.join(process.env.APPDATA, name));
  const logs = mode === 'button' ? profiles.map(profile => path.join(profile, 'update.log')) : [path.join(dir, 'update.log')];
  const readLog = async () => (await Promise.all(logs.map(log => fs.readFile(log, 'utf8').catch(e => { if (e.code === 'ENOENT') return ''; throw e; })))).join('\n');
  const version = () => {
    const packagePath = path.join(installDir, 'resources', 'app.asar');
    asar.uncache(packagePath);
    return JSON.parse(asar.extractFile(packagePath, 'package.json')).version;
  };
  let old, launchedPid;
  try {
    // A locally built package lets CI check the outgoing updater before tagging a release.
    assert.ok(!localAsar || mode === 'button');
    const [previousSetup, nextSetup] = await Promise.all([getSetup(from, dir), mode === 'helper' ? getSetup(to, dir) : null]);
    execFileSync(previousSetup, ['/S'], { windowsHide: true, timeout: 60000 });
    installDir = await until(async () => {
      for (const candidate of candidates) {
        if (await fs.access(path.join(candidate, 'resources', 'app.asar')).then(() => true, () => false)) return candidate;
      }
    }, 'the per-user Notch installation to appear');
    assert.equal(version(), from);
    if (localAsar) await fs.copyFile(path.resolve(localAsar), path.join(installDir, 'resources', 'app.asar'));
    assert.equal(version(), from, 'The outgoing package must be older than latest');
    const exe = path.join(installDir, 'Notch.exe');
    console.log('Installed Notch', from);
    if (mode === 'button') {
      // Disable background auto-install so only the click can exercise the updater.
      for (const profile of profiles) {
        await fs.mkdir(profile, { recursive: true });
        await fs.writeFile(path.join(profile, 'config.json'), JSON.stringify({ autoUpdate: false, autoInstall: false, speak: false, macApplied: 1, seenVer: from }), { flag: 'wx' });
      }
      const port = await rendererPort();
      old = spawn(exe, [`--remote-debugging-port=${port}`, '--remote-debugging-address=127.0.0.1'], { windowsHide: true, stdio: 'ignore' });
      await new Promise((resolve, reject) => { old.once('error', reject); old.once('spawn', resolve); });
      await clickReleaseUpdate(port, from, to);
    } else {
      // Use a controlled PID to represent the old application quitting, not the old updater code.
      old = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { windowsHide: true, stdio: 'ignore' });
      await selfUpdate.runHelper(nextSetup, old.pid, exe, logs[0]);
      await until(async () => (await readLog()).includes('waiting for Notch pid'), 'helper waiting for the old PID');
      assert.equal(version(), from, 'installer must not modify the app while the old PID is running');
      old.kill();
    }
    const helperLog = await until(async () => { const text = await readLog(); return /Notch started with pid \d+/.test(text) && text; }, 'new Notch process to launch');
    launchedPid = Number(helperLog.match(/Notch started with pid (\d+)/)[1]);
    assert.match(helperLog, /installer exit code 0\b/);
    assert.equal(version(), to);
    assert.ok(!alive(old.pid), 'previous process must exit before relaunch');
    assert.notEqual(launchedPid, old.pid);
    await delay(8000);
    assert.ok(alive(launchedPid), 'new Notch must stay running');
    console.log(`Verified ${from} → ${to}: installer returned success and Notch started from the same installation directory.`);
  } finally {
    if (old?.pid) console.log('Previous Notch PID state:', old.pid, { alive: alive(old.pid), exitCode: old.exitCode });
    console.log(await readLog());
    if (old) old.kill();
    if (launchedPid) {
      // The hosted runner is disposable. Stop only the PID we started;
      // its own and the runner's cleanup handle descendants.
      try { process.kill(launchedPid); } catch (e) { if (e.code !== 'ESRCH') console.warn('Runner will clean up the test process:', e.code); }
    }
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
