'use strict';
// Run with Electron on a disposable Windows runner. The second window is a dock stand-in.
const { app, BrowserWindow } = require('electron');
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');
const { execFile } = require('node:child_process');
const runProbe = require('node:util').promisify(execFile);
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { raiseIsland } = require('../src/island-display');
const zorder = require('../src/zorder');
const script = String.raw`param([long]$first, [long]$second, [string]$mode)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class Stacking {
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int height, uint flags);
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint mode);
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int index);
  public static bool PutOnTop(long hwnd) { return SetWindowPos((IntPtr)hwnd, (IntPtr)(-1), 0, 0, 0, 0, 19); }
  public static bool Above(long first, long second) {
    IntPtr current = (IntPtr)second;
    for (int i = 0; i < 500 && current != IntPtr.Zero; i++) {
      current = GetWindow(current, 3);
      if (current == (IntPtr)first) return true;
    }
    return false;
  }
  public static bool IsTopmost(long h) { return (GetWindowLong((IntPtr)h, -20) & 8) == 8; }
}
'@
if ($mode -eq 'put') {
  if (-not [Stacking]::PutOnTop($first)) { throw 'SetWindowPos failed for the fixture' }
} else {
  [Console]::WriteLine((([Stacking]::Above($first,$second)).ToString())+' '+(([Stacking]::IsTopmost($first)).ToString())+' '+(([Stacking]::IsTopmost($second)).ToString()))
}
`;
async function main() {
  assert.equal(process.platform, 'win32');
  assert.equal(process.env.RUNNER_ENVIRONMENT, 'github-hosted');
  await app.whenReady();
  const dir = mkdtempSync(path.join(os.tmpdir(), 'notch-stacking-'));
  const ps1 = path.join(dir, 'stack.ps1');
  writeFileSync(ps1, '\ufeff' + script);
  const make = color => new BrowserWindow({ show: false, frame: false, alwaysOnTop: true, x: 100, y: 0, width: 350, height: 90, backgroundColor: color });
  const notch = make('#1f3148'), dock = make('#308763');
  const handle = w => w.getNativeWindowHandle().readBigUInt64LE().toString();
  // Leave Electron's GUI message pump free while User32 calls cross process boundaries.
  const call = async (a, b, mode = 'read') => (await runProbe('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ps1, handle(a), handle(b), mode], { windowsHide: true, encoding: 'utf8', timeout: 15000 })).stdout.trim();
  try {
    notch.showInactive(); dock.showInactive();
    await call(dock, notch, 'put');
    assert.equal(await call(dock, notch), 'True True True', 'fixture must start above Notch, both topmost');
    raiseIsland(notch, true);
    assert.equal(await call(notch, dock), 'True True True', 'Electron re-raise must not drop topmost status');
    await call(dock, notch, 'put');
    let workerError;
    assert.equal(zorder.start(notch, (channel, text) => {
      if (channel === 'zorder err' || channel === 'zorder start failed') workerError = text;
    }), true);
    let raised;
    for (let i = 0; i < 10; i++) {
      await delay(250);
      if (workerError) throw new Error('Z-order helper: ' + workerError);
      raised = await call(notch, dock);
      if (raised === 'True True True') break;
    }
    assert.equal(raised, 'True True True', 'native worker puts Notch back above the competing topmost window');
    zorder.stop();
    await delay(250);
    raiseIsland(notch, false);
    assert.equal(await call(dock, notch), 'True True False', 'disabling topmost lets the competing topmost window stay above');
    console.log('Windows stacking verified against a competing topmost window');
  } finally {
    zorder.stop(); notch.destroy(); dock.destroy();
    rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
}
main().then(() => app.exit(0), e => { console.error(e); app.exit(1); });
