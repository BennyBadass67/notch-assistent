'use strict';
const { spawn, execFile } = require('child_process');
const os = require('os'), path = require('path'), fs = require('fs');
const { shell } = require('electron');

function ps(script, env, timeoutMs = 15000) {
  return new Promise((resolve) => {
    const p = execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { env: Object.assign({}, process.env, env || {}), timeout: timeoutMs, windowsHide: true, maxBuffer: 4e6 },
      (err, stdout, stderr) => resolve({ ok: !err, out: String(stdout || '').trim(), err: String(stderr || (err && err.message) || '').trim() }));
    p.on('error', () => resolve({ ok: false, out: '', err: 'spawn failed' }));
  });
}

function keys(code, n) {
  return ps(`$w=New-Object -ComObject WScript.Shell; 1..${Number(n) | 0} | % { $w.SendKeys([char]${Number(code) | 0}) }`);
}

const platform = {
  async openApp(name) {
    if (/^[a-z0-9.\-:]+$/i.test(name) === false) return false;
    const r = await ps('Start-Process -FilePath $env:NOTCH_ARG -ErrorAction Stop', { NOTCH_ARG: name });
    return r.ok;
  },
  async guessApp(name) {
    // search Start Menu shortcuts for a name match, start the best one
    const script = `
$q=$env:NOTCH_ARG.ToLower();
$dirs=@("$env:ProgramData\\Microsoft\\Windows\\Start Menu\\Programs","$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs");
$hit=$dirs | % { Get-ChildItem $_ -Recurse -Filter *.lnk -ErrorAction SilentlyContinue } |
  ? { $_.BaseName.ToLower() -like "*$q*" } | sort { $_.BaseName.Length } | select -First 1;
if($hit){ Start-Process $hit.FullName; "OK" } else { "NO" }`;
    const r = await ps(script, { NOTCH_ARG: name });
    return r.ok && /OK/.test(r.out);
  },
  openUrl: (u) => shell.openExternal(u),
  async appVolume(app, value) {
    const { PS, appKey } = require('./appvol'); const k = appKey(app); if (!k) return 'err';
    const r = await ps(PS, { NOTCH_APP: k, NOTCH_VOL: String(Number(value) | 0) }, 20000); return r.ok ? r.out.split(/\r?\n/).pop() : 'err';
  },
  async appMute(app, mute) {
    const { PS, appKey } = require('./appvol'); const k = appKey(app); if (!k) return 'err';
    const r = await ps(PS, { NOTCH_APP: k, NOTCH_MUTE: mute ? '1' : '0' }, 20000); return r.ok ? r.out.split(/\r?\n/).pop() : 'err';
  },
  async volume(op, value) {
    if (op === 'mute' || op === 'unmute') return keys(173, 1); // toggle mute
    if (op === 'up') return keys(175, Math.max(1, Math.round((value || 10) / 2)));
    if (op === 'down') return keys(174, Math.max(1, Math.round((value || 10) / 2)));
    if (op === 'set') { await keys(174, 50); return keys(175, Math.round(value / 2)); }
  },
  async find(q) {
    const script = `
$q=$env:NOTCH_ARG; $roots=@("$env:USERPROFILE\\Desktop","$env:USERPROFILE\\Documents","$env:USERPROFILE\\Downloads","$env:USERPROFILE\\Pictures","$env:USERPROFILE\\Videos","$env:USERPROFILE\\Music","$env:USERPROFILE\\OneDrive");
$roots | ? { Test-Path $_ } | % { Get-ChildItem $_ -Recurse -Depth 6 -Filter "*$q*" -ErrorAction SilentlyContinue } |
  sort LastWriteTime -Descending | select -First 8 -ExpandProperty FullName`;
    const r = await ps(script, { NOTCH_ARG: q }, 25000);
    return r.out ? r.out.split(/\r?\n/).filter(Boolean) : [];
  },
  async brightGet() {
    const r = await ps('(Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightness -ErrorAction Stop).CurrentBrightness', {}, 8000);
    const n = parseInt(r.out, 10); return r.ok && Number.isFinite(n) ? n : null;
  },
  async brightSet(v) {
    v = Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
    const r = await ps('(Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightnessMethods -ErrorAction Stop).WmiSetBrightness(1,$env:NOTCH_V) | Out-Null; "OK"', { NOTCH_V: String(v) }, 8000);
    return r.ok ? v : null;
  },
  lock: () => new Promise(r => execFile('rundll32.exe', ['user32.dll,LockWorkStation'], () => r())),
  now: () => Date.now(),
  setTimer: (fn, ms) => setTimeout(fn, ms),
  clearTimer: (h) => clearTimeout(h),
  // notify & ask are injected by main
};
module.exports = platform;
