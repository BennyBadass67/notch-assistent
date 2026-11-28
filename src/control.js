'use strict';
// Screen control: keyboard/mouse steps executed through PowerShell (SendKeys + user32). Pure helpers are testable; run() is Windows-only.
const { spawn } = require('child_process');
const MAX_STEPS = 10;
const KEYS = { enter: '{ENTER}', tab: '{TAB}', esc: '{ESC}', escape: '{ESC}', space: ' ', backspace: '{BACKSPACE}', delete: '{DEL}', del: '{DEL}', up: '{UP}', down: '{DOWN}', left: '{LEFT}', right: '{RIGHT}', home: '{HOME}', end: '{END}', pageup: '{PGUP}', pagedown: '{PGDN}', f5: '{F5}', f11: '{F11}', f1: '{F1}', f2: '{F2}', f3: '{F3}', f4: '{F4}', f6: '{F6}', f7: '{F7}', f8: '{F8}', f9: '{F9}', f10: '{F10}', f12: '{F12}' };
function escText(t) { return String(t).replace(/[+^%~(){}\[\]]/g, (c) => '{' + c + '}'); }
function comboToSendKeys(combo) {
  const parts = String(combo).toLowerCase().split('+').map(s => s.trim()).filter(Boolean); if (!parts.length) return null;
  let mods = ''; const key = parts.pop();
  for (const p of parts) { if (p === 'ctrl' || p === 'control') mods += '^'; else if (p === 'alt') mods += '%'; else if (p === 'shift') mods += '+'; else return null; }
  if (KEYS[key]) return mods + KEYS[key]; if (/^[a-z0-9]$/.test(key)) return mods + key; return null;
}
const SECRET = /(passord|password|\bpin\b|kortnummer|card number|cvv|cvc|iban|kontonummer|bankid|personnummer)/i;
const DANGER_KEYS = /^(ctrl\+w|alt\+f4|ctrl\+shift\+delete|ctrl\+shift\+del|delete|del|shift\+delete|enter|ctrl\+enter|ctrl\+shift\+n|win\+.*)$/;
function validate(steps) {
  if (!Array.isArray(steps) || !steps.length || steps.length > MAX_STEPS) return null; const out = [];
  for (const s of steps) {
    if (!s || typeof s !== 'object') return null;
    if (s.type === 'type' && typeof s.text === 'string' && s.text.length <= 400) out.push({ type: 'type', text: s.text });
    else if (s.type === 'key' && comboToSendKeys(s.combo)) out.push({ type: 'key', combo: String(s.combo).toLowerCase() });
    else if (s.type === 'scroll' && ['up', 'down'].includes(s.dir)) out.push({ type: 'scroll', dir: s.dir, amount: Math.max(1, Math.min(20, parseInt(s.amount, 10) || 3)) });
    else if (s.type === 'click') out.push({ type: 'click', button: ['left', 'right'].includes(s.button) ? s.button : 'left', double: !!s.double, x: Number.isFinite(+s.x) && s.x !== undefined ? Math.round(+s.x) : null, y: Number.isFinite(+s.y) && s.y !== undefined ? Math.round(+s.y) : null });
    else if (s.type === 'wait') out.push({ type: 'wait', ms: Math.max(100, Math.min(5000, parseInt(s.ms, 10) || 500)) });
    else return null;
  }
  return out;
}
function risky(steps, aiFlag) { return !!aiFlag || steps.some(s => (s.type === 'type' && SECRET.test(s.text)) || (s.type === 'key' && DANGER_KEYS.test(s.combo)) || (s.type === 'click' && s.double)); }
function describe(steps) { return steps.map((s) => s.type === 'type' ? `skriver «${s.text.slice(0, 40)}»` : s.type === 'key' ? `trykker ${s.combo}` : s.type === 'scroll' ? `ruller ${s.dir === 'down' ? 'ned' : 'opp'}` : s.type === 'click' ? `${s.double ? 'dobbeltklikker' : s.button === 'right' ? 'høyreklikker' : 'klikker'}${s.x != null ? ` på ${s.x},${s.y}` : ' der musa står'}` : 'venter').join(', ') ; }
function parseDirect(text) {
  const t = String(text).trim(); let m;
  if ((m = /^skriv\s+(?:inn\s+)?(.{1,300})$/i.exec(t)) && !/^ut\b/i.test(m[1])) return [{ type: 'type', text: m[1] }];
  if ((m = /^trykk\s+(.{1,30})$/i.exec(t))) { const c = m[1].toLowerCase().replace(/\s+/g, '').replace('kontroll', 'ctrl'); return comboToSendKeys(c) ? [{ type: 'key', combo: c }] : null; }
  if ((m = /^scroll(?:\s+(ned|opp))?(?:\s+(\d{1,2}))?$/i.exec(t))) return [{ type: 'scroll', dir: (m[1] || 'ned').toLowerCase() === 'opp' ? 'up' : 'down', amount: parseInt(m[2], 10) || 5 }];
  if (/^klikk$/i.test(t)) return [{ type: 'click' }]; if (/^dobbeltklikk$/i.test(t)) return [{ type: 'click', double: true }]; if (/^høyreklikk$/i.test(t)) return [{ type: 'click', button: 'right' }];
  return null;
}
const PS = String.raw`
Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class M { [DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y); [DllImport("user32.dll")] public static extern void mouse_event(int f,int dx,int dy,int d,int e); }'
$steps = $env:NOTCH_STEPS | ConvertFrom-Json
foreach($s in $steps){
  switch($s.type){
    'type' { [System.Windows.Forms.SendKeys]::SendWait($s.sk) }
    'key' { [System.Windows.Forms.SendKeys]::SendWait($s.sk) }
    'scroll' { $d = if($s.dir -eq 'down'){-120}else{120}; for($i=0;$i -lt $s.amount;$i++){ [M]::mouse_event(0x0800,0,0,$d,0); Start-Sleep -Milliseconds 40 } }
    'click' {
      if($s.x -ne $null -and $s.y -ne $null){ [M]::SetCursorPos([int]$s.x,[int]$s.y) | Out-Null }
      $down = if($s.button -eq 'right'){0x0008}else{0x0002}; $up = if($s.button -eq 'right'){0x0010}else{0x0004}
      $n = if($s.double){2}else{1}; for($i=0;$i -lt $n;$i++){ [M]::mouse_event($down,0,0,0,0); [M]::mouse_event($up,0,0,0,0); Start-Sleep -Milliseconds 60 }
    }
    'wait' { Start-Sleep -Milliseconds $s.ms }
  }
  Start-Sleep -Milliseconds 120
}`;
let child = null;
function run(steps) {
  return new Promise((res) => {
    if (process.platform !== 'win32') return res({ ok: false, error: 'Bare på Windows.' });
    const payload = steps.map(s => s.type === 'type' ? { ...s, sk: escText(s.text) } : s.type === 'key' ? { ...s, sk: comboToSendKeys(s.combo) } : s);
    try {
      child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-Command', PS], { windowsHide: true, env: Object.assign({}, process.env, { NOTCH_STEPS: JSON.stringify(payload) }) });
      let err = ''; child.stderr.on('data', d => err += d); const to = setTimeout(() => stop(), 40000);
      child.on('exit', (c, sig) => { clearTimeout(to); const killed = sig || child === null; child = null; res(killed ? { ok: false, error: 'Stoppet.' } : c === 0 ? { ok: true } : { ok: false, error: err.slice(0, 200) || 'kode ' + c }); });
      child.on('error', (e) => { child = null; res({ ok: false, error: e.message }); });
    } catch (e) { res({ ok: false, error: e.message }); }
  });
}
function stop() { const c = child; child = null; try { c && c.kill(); } catch {} return !!c; }
module.exports = { escText, comboToSendKeys, validate, risky, describe, parseDirect, run, stop, MAX_STEPS };
