'use strict';
// Independent fallback updater: reads latest.yml from the GitHub release, downloads the installer, verifies sha512, runs it silently.
// Used when electron-updater fails or when its install does not happen. No dependency on electron-updater internals.
const crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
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
  const dest = path.join(d0, 'NotchUpdate-' + y.version + '.exe');
  const r = await fetchFn(base + encodeURIComponent(y.path), { headers: { 'user-agent': 'Notch-updater' }, signal: AbortSignal.timeout(10 * 60e3) });
  if (!r.ok) throw new Error('nedlasting: HTTP ' + r.status);
  const total = Number(r.headers.get('content-length')) || y.size; const h = crypto.createHash('sha512'); let got = 0;
  const out = fs.createWriteStream(dest);
  for await (const chunk of r.body) { h.update(chunk); got += chunk.length; if (!out.write(chunk)) await new Promise(res => out.once('drain', res)); if (onProgress && total) onProgress(Math.round(got / total * 100)); }
  await new Promise((res, rej) => { out.end(); out.on('finish', res); out.on('error', rej); });
  if (h.digest('base64') !== y.sha512) { try { fs.unlinkSync(dest); } catch {} throw new Error('sjekksum stemmer ikke'); }
  return dest;
}
const HELPER = String.raw`param($procId,$installer,$app,$logf)
function L($m){ Add-Content -Path $logf -Value ((Get-Date -Format s)+' helper: '+$m) }
L "start, waiting for Notch pid $procId"
try { Wait-Process -Id $procId -Timeout 20 -ErrorAction SilentlyContinue } catch {}
Get-Process -Name Notch -ErrorAction SilentlyContinue | ForEach-Object { L ('killing leftover Notch '+$_.Id); Stop-Process -Id $_.Id -Force }
Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -like '*notch-media.ps1*' } | ForEach-Object { L ('killing media child '+$_.ProcessId); Stop-Process -Id $_.ProcessId -Force }
Start-Sleep -Seconds 2
L "running installer $installer"
try { $p = Start-Process -FilePath $installer -ArgumentList '/S','--updated','--force-run' -Wait -PassThru; L ('installer exit code '+$p.ExitCode) } catch { L ('installer failed: '+$_.Exception.Message) }
Start-Sleep -Seconds 3
if (-not (Get-Process -Name Notch -ErrorAction SilentlyContinue)) { L 'Notch not running after install, starting it'; try { Start-Process -FilePath $app } catch { L ('start failed: '+$_.Exception.Message) } } else { L 'Notch is running' }
`;
function runHelper(installer, pid, app, logf) {
  const f = path.join(os.tmpdir(), 'notch-update.ps1'); fs.writeFileSync(f, '\ufeff' + HELPER, 'utf8');
  return new Promise((res, rej) => {
    const c = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', f, String(pid), installer, app, logf], { detached: true, stdio: 'ignore', windowsHide: true });
    c.once('error', rej); c.once('spawn', () => { c.unref(); res(); });
  });
}
function runInstaller(file) { const c = spawn(file, ['/S', '--updated', '--force-run'], { detached: true, stdio: 'ignore' }); c.unref(); }
// Visible install: normal installer window (per-user, no admin). Resolves when the process has really started.
function runVisible(file) {
  return new Promise((res, rej) => {
    const c = spawn(file, [], { detached: true, stdio: 'ignore' });
    c.once('error', (e) => rej(e)); c.once('spawn', () => { c.unref(); res(); });
  });
}
module.exports = { runVisible, runHelper, HELPER, parseYml, newer, latest, download, runInstaller, BASE };
