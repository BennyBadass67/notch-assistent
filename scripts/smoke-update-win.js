'use strict';
// Installs and replaces a real Notch package. Run only in an empty disposable Windows runner.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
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
async function main() {
  assert.equal(process.platform, 'win32');
  assert.equal(process.env.RUNNER_ENVIRONMENT, 'github-hosted', 'This replaces an app, use a disposable Windows runner');
  assert.ok(process.env.GITHUB_ACTIONS && process.env.RUNNER_TEMP);
  const [from, to] = process.argv.slice(2);
  assert.ok(selfUpdate.newer(to, from));
  const dir = await fs.mkdtemp(path.join(process.env.RUNNER_TEMP, 'notch-update-smoke-'));
  // Electron Builder's per-user oneClick folder uses the npm package name.
  const programs = path.join(process.env.LOCALAPPDATA, 'Programs');
  const candidates = [path.join(programs, 'notch-assistent'), path.join(programs, 'Notch')];
  let installDir;
  const log = path.join(dir, 'update.log');
  const readLog = () => fs.readFile(log, 'utf8').catch(e => { if (e.code === 'ENOENT') return ''; throw e; });
  const version = () => {
    const packagePath = path.join(installDir, 'resources', 'app.asar');
    asar.uncache(packagePath);
    return JSON.parse(asar.extractFile(packagePath, 'package.json')).version;
  };
  let old, launchedPid;
  try {
    const [previousSetup, nextSetup] = await Promise.all([getSetup(from, dir), getSetup(to, dir)]);
    execFileSync(previousSetup, ['/S'], { windowsHide: true, timeout: 60000 });
    installDir = await until(async () => {
      for (const candidate of candidates) {
        if (await fs.access(path.join(candidate, 'resources', 'app.asar')).then(() => true, () => false)) return candidate;
      }
    }, 'the per-user Notch installation to appear');
    assert.equal(version(), from);
    const exe = path.join(installDir, 'Notch.exe');
    console.log('Installed Notch', from);
    // Use a controlled PID to represent the old application quitting, not the old updater code.
    old = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { windowsHide: true, stdio: 'ignore' });
    await selfUpdate.runHelper(nextSetup, old.pid, exe, log);
    await until(async () => (await readLog()).includes('waiting for Notch pid'), 'helper waiting for the old PID');
    assert.equal(version(), from, 'installer must not modify the app while the old PID is running');
    old.kill();
    const helperLog = await until(async () => { const text = await readLog(); return /Notch started with pid \d+/.test(text) && text; }, 'new Notch process to launch');
    launchedPid = Number(helperLog.match(/Notch started with pid (\d+)/)[1]);
    assert.match(helperLog, /installer exit code 0\b/);
    assert.equal(version(), to);
    await delay(8000);
    assert.ok(alive(launchedPid), 'new Notch must stay running');
    console.log(`Verified ${from} → ${to}: installer returned success and Notch started from the same installation directory.`);
  } finally {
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
