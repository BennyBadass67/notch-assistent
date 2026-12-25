'use strict';
// Independent fallback updater: reads latest.yml from the GitHub release, downloads the installer, verifies sha512, runs it silently.
// Used when electron-updater fails or when its install does not happen. No dependency on electron-updater internals.
const crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const { Transform } = require('stream');
const { pipeline } = require('stream/promises');
const BASE = 'https://github.com/BennyBadass67/notch-assistent/releases/latest/download/';

function parseYml(t) {
  const g = (k) => { const m = new RegExp('^' + k + ':\\s*(.+)$', 'm').exec(t); return m ? m[1].trim().replace(/^['"]|['"]$/g, '') : null; };
  return { version: g('version'), path: g('path'), sha512: g('sha512'), size: Number(((/size:\s*(\d+)/.exec(t)) || [])[1]) || 0 };
}
function newer(a, b) { const p = (v) => String(v).split(/[.-]/).map(n => parseInt(n, 10) || 0); const x = p(a), y = p(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; }
async function latest(base = BASE, fetchFn = fetch) {
  const r = await fetchFn(base + 'latest.yml?t=' + Date.now(), { headers: { 'user-agent': 'Notch-updater' }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error('latest.yml: HTTP ' + r.status);
  const y = parseYml(await r.text()); if (!y.version || !y.path || !y.sha512) throw new Error('latest.yml uleselig'); return y;
}
async function download(y, base = BASE, onProgress, fetchFn = fetch, dir) {
  let d0 = dir || os.tmpdir(); try { fs.mkdirSync(d0, { recursive: true }); } catch { d0 = os.tmpdir(); }
  if (!/^\d+\.\d+\.\d+$/.test(y.version) || !/^[A-Za-z0-9._-]+\.exe$/i.test(y.path)) throw new Error('Ugyldig oppdateringsfil');
  const dest = path.join(d0, 'NotchUpdate-' + y.version + '.exe');
  const r = await fetchFn(base + encodeURIComponent(y.path), { headers: { 'user-agent': 'Notch-updater' }, signal: AbortSignal.timeout(10 * 60e3) });
  if (!r.ok || !r.body) throw new Error('nedlasting: HTTP ' + r.status);
  const total = y.size || Number(r.headers.get('content-length'));
  const h = crypto.createHash('sha512'); let got = 0;
  const partialDir = await fs.promises.mkdtemp(path.join(d0, '.notch-update-'));
  const partial = path.join(partialDir, 'installer.partial');
  try {
    const meter = new Transform({ transform(chunk, _encoding, done) {
      try {
        h.update(chunk); got += chunk.length;
        if (total && got > total) throw new Error('filstørrelsen stemmer ikke');
        if (onProgress && total) onProgress(Math.min(99, Math.round(got / total * 100)));
        done(null, chunk);
      } catch (e) { done(e); }
    } });
    await pipeline(r.body, meter, fs.createWriteStream(partial, { mode: 0o600 }));
    if (total && got !== total) throw new Error('filstørrelsen stemmer ikke');
    if (h.digest('base64') !== y.sha512) throw new Error('sjekksum stemmer ikke');
    await fs.promises.rename(partial, dest);
    if (onProgress) onProgress(100);
  } finally { await fs.promises.rm(partialDir, { recursive: true, force: true }).catch(() => {}); }
  return dest;
}
// Run the installer directly, then launch the installed executable once. Never use a
// shortcut, file association or a second competing relaunch from the installer.
const HELPER = String.raw`param([int]$procId,$installer,$app,$logf)
$ErrorActionPreference = 'Stop'
function Write-UpdateLog($message) {
  try { [IO.File]::AppendAllText($logf, ((Get-Date -Format s)+' helper: '+$message+[Environment]::NewLine)) } catch {}
}
function Start-Direct($exe, $argsLine) {
  $info = New-Object System.Diagnostics.ProcessStartInfo
  $info.FileName = $exe
  $info.Arguments = $argsLine
  $info.WorkingDirectory = [IO.Path]::GetDirectoryName($exe)
  $info.UseShellExecute = $false
  $info.CreateNoWindow = $true
  [System.Diagnostics.Process]::Start($info)
}
try {
  $ready = $PSCommandPath+'.ready'
  $go = $PSCommandPath+'.go'
  [IO.File]::WriteAllText($ready, 'ready')
  $until = [DateTime]::UtcNow.AddSeconds(18)
  while (-not [IO.File]::Exists($go)) {
    if ([DateTime]::UtcNow -ge $until) { throw 'Notch did not authorize the install' }
    Start-Sleep -Milliseconds 100
  }
  Write-UpdateLog ('waiting for Notch pid '+$procId)
  $old = Get-Process -Id $procId -ErrorAction SilentlyContinue
  if ($old -and -not $old.WaitForExit(40000)) { throw 'Notch did not exit; installer not started' }
  try {
    Write-UpdateLog 'starting silent installer'
    $setup = Start-Direct $installer '/S --updated'
    $setup.WaitForExit()
    Write-UpdateLog ('installer exit code '+$setup.ExitCode)
  } catch { Write-UpdateLog ('installer failed: '+$_.Exception.Message) }
  # Also try to restore the previous app if setup failed or was blocked.
  $reopened = Start-Direct $app ''
  Write-UpdateLog ('Notch started with pid '+$reopened.Id)
} catch { Write-UpdateLog ('update stopped: '+$_.Exception.Message) }
finally { Remove-Item -LiteralPath $PSCommandPath,($PSCommandPath+'.ready'),($PSCommandPath+'.go') -Force -ErrorAction SilentlyContinue }
`;
// libuv kills a non-detached direct child when Notch exits. Start the worker
// as a grandchild with Windows' native no-console option, then let the launcher exit.
// Encode both fixed scripts so Windows never has to quote a file path in Arguments.
function launcherArgs(script, pid, installer, app, log) {
  const literal = value => "'" + String(value).replace(/'/g, "''") + "'";
  const encode = value => Buffer.from(value, 'utf16le').toString('base64');
  const worker = encode('& ' + [script, pid, installer, app, log].map(literal).join(' '));
  const launcher = String.raw`$ErrorActionPreference = 'Stop'
$info = New-Object System.Diagnostics.ProcessStartInfo
$info.FileName = Join-Path $PSHOME 'powershell.exe'
$info.Arguments = '-NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand ${worker}'
$info.UseShellExecute = $false
$info.CreateNoWindow = $true
$p = [System.Diagnostics.Process]::Start($info)
$until = [DateTime]::UtcNow.AddSeconds(12)
while (-not [IO.File]::Exists(${literal(script + '.ready')})) {
  if ($p.HasExited) { exit 1 }
  if ([DateTime]::UtcNow -ge $until) { $p.Kill(); exit 2 }
  Start-Sleep -Milliseconds 100
}`;
  return ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encode(launcher)];
}
async function runHelper(installer, pid, app, logf, { spawnProcess = spawn, tempDir = os.tmpdir() } = {}) {
  const f = path.join(tempDir, 'notch-update-' + crypto.randomUUID() + '.ps1');
  await fs.promises.writeFile(f, '\ufeff' + HELPER, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
  let child, ended = false, exitCode;
  const marker = f + '.ready';
  const go = f + '.go';
  try {
    await new Promise((resolve, reject) => {
      child = spawnProcess('powershell.exe', launcherArgs(f, pid, installer, app, logf), { stdio: 'ignore', windowsHide: true });
      child.once('error', reject);
      child.once('exit', (code) => { ended = true; exitCode = code; });
      child.once('spawn', resolve);
    });
    // A spawned shell is not yet a running helper. Keep Notch open unless the script confirms it loaded.
    for (let i = 0; i < 150; i++) {
      if (await fs.promises.access(marker).then(() => true, () => false)) {
        await fs.promises.writeFile(go, 'go', { flag: 'wx', mode: 0o600 });
        child.unref();
        return;
      }
      if (ended) break;
      await new Promise(r => setTimeout(r, 100));
    }
    const reason = ended ? ` (PowerShell avsluttet med kode ${exitCode})` : '';
    throw new Error('Den skjulte oppdateringshjelperen svarte ikke' + reason + '. Notch er fortsatt åpen.');
  } catch (e) {
    if (child && !ended && child.pid) child.kill();
    await Promise.all([f, marker, go].map(file => fs.promises.rm(file, { force: true }).catch(() => {})));
    throw e;
  }
}
// Visible install: normal installer window (per-user, no admin). Resolves when the process has really started.
function runVisible(file) {
  return new Promise((res, rej) => {
    const c = spawn(file, [], { detached: true, stdio: 'ignore' });
    c.once('error', (e) => rej(e)); c.once('spawn', () => { c.unref(); res(); });
  });
}
module.exports = { runVisible, runHelper, HELPER, parseYml, newer, latest, download, BASE };
