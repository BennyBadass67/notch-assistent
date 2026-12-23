'use strict';
// Native always-on-top enforcer (Windows only). A PowerShell child calls user32 SetWindowPos(HWND_TOPMOST, NOACTIVATE) every 100 ms and in a burst
// right after the foreground window changes (e.g. user clicks MyDockFinder). It also logs which window covers the notch strip, so the cause is visible in log.txt.
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const SCRIPT = String.raw`param([long]$hwnd,[int]$parentPid)
$ErrorActionPreference='SilentlyContinue'
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices; using System.Text;
public static class Z {
  [StructLayout(LayoutKind.Sequential)] public struct R { public int L, T, Rt, B; }
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int cx, int cy, uint f);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint c);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out R r);
  [DllImport("user32.dll")] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int i);
  public static void Top(long h) { SetWindowPos((IntPtr)h, (IntPtr)(-1), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010 | 0x0040); }
  static string Desc(IntPtr p) { var c = new StringBuilder(128); GetClassName(p, c, 128); var t = new StringBuilder(128); GetWindowText(p, t, 128); R r; GetWindowRect(p, out r); return c + "|" + t + "|" + r.L + "," + r.T + "," + r.Rt + "," + r.B; }
  public static string Fg() { return Desc(GetForegroundWindow()); }
  public static string Cover(long h) {
    R me; if (!GetWindowRect((IntPtr)h, out me)) return "";
    int l = me.L + (me.Rt - me.L) / 2 - 100, rr = l + 200, b = me.T + 32;
    IntPtr p = GetWindow((IntPtr)h, 3); int n = 0;
    while (p != IntPtr.Zero && n++ < 300) {
      if (IsWindowVisible(p)) { R r; GetWindowRect(p, out r); if (r.L < rr && r.Rt > l && r.T < b && r.B > me.T && (r.Rt - r.L) > 40 && (r.B - r.T) > 4) return Desc(p); }
      p = GetWindow(p, 3);
    }
    return "";
  }
}
"@
$lastFg=''; $lastCover=''
while ($true) {
  if (-not (Get-Process -Id $parentPid)) { break }
  [Z]::Top($hwnd)
  $fg=[Z]::Fg()
  if ($fg -ne $lastFg) { $lastFg=$fg; 'fg changed'; for ($i=0;$i -lt 5;$i++) { Start-Sleep -Milliseconds 40; [Z]::Top($hwnd) } }
  $c=[Z]::Cover($hwnd)
  if ($c -ne $lastCover) { $lastCover=$c; if ($c) { 'COVERED by '+$c.Substring(0,[Math]::Min(90,$c.Length)) } else { 'cover cleared' } }
  Start-Sleep -Milliseconds 100
}
`;
function createZOrder({ platform = process.platform, spawnProcess = spawn } = {}) {
  let child = null;
  function stop() {
    const old = child;
    child = null;
    if (old) { try { old.kill(); } catch {} }
  }
  function start(win, log = () => {}) {
    stop();
    if (platform !== 'win32') return false;
    let dir;
    const clean = () => { if (dir) { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} } };
    try {
      const b = win.getNativeWindowHandle();
      const hwnd = b.length >= 8 ? b.readBigUInt64LE(0).toString() : String(b.readUInt32LE(0));
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notch-zorder-'));
      const f = path.join(dir, 'zorder.ps1');
      fs.writeFileSync(f, '\ufeff' + SCRIPT, 'utf8');
      const running = spawnProcess('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', f, hwnd, String(process.pid)], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      child = running;
      const clear = () => { if (child === running) child = null; clean(); };
      running.on('error', e => { clear(); log('zorder start failed', e.message); });
      running.once('exit', clear);
      let buf = '';
      const onData = (data) => {
        if (child !== running) return;
        buf += data;
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (line) log('zorder', line);
        }
      };
      running.stdout.setEncoding('utf8'); running.stdout.on('data', onData);
      running.stderr.setEncoding('utf8'); running.stderr.on('data', data => log('zorder err', String(data).slice(0, 200)));
      running.once('spawn', () => log('zorder started hwnd', hwnd));
      return true;
    } catch (e) { clean(); log('zorder start failed', e.message); return false; }
  }
  return { start, stop };
}
module.exports = { ...createZOrder(), SCRIPT, createZOrder };
