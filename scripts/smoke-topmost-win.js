'use strict';
// Run with Electron on a disposable Windows runner. The second window is a dock stand-in.
const { app, BrowserWindow, desktopCapturer, screen } = require('electron');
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
  const notchColor = '#1f3148', dockColor = '#308763';
  const notch = make(notchColor), dock = make(dockColor);
  const handle = w => w.getNativeWindowHandle().readBigUInt64LE().toString();
  // Leave Electron's GUI message pump free while User32 calls cross process boundaries.
  const call = async (a, b, mode = 'read') => (await runProbe('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ps1, handle(a), handle(b), mode], { windowsHide: true, encoding: 'utf8', timeout: 15000 })).stdout.trim();
  const captures = process.env.NOTCH_SMOKE_CAPTURES;
  const capture = async (name, color) => {
    if (!captures) return;
    await delay(200);
    const display = screen.getPrimaryDisplay();
    const { width, height } = display.bounds;
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width, height } });
    const image = sources.find(source => source.display_id === String(display.id))?.thumbnail || sources[0]?.thumbnail;
    if (!image || image.isEmpty()) throw new Error('Could not capture the runner desktop');
    const img = image.crop({ x: 130, y: 25, width: 225, height: 40 });
    const bitmap = img.toBitmap();
    const expected = color.slice(1).match(/../g).reverse().map(c => parseInt(c, 16));
    // Save only a crop confirmed to show the solid test window (no other desktop content).
    for (let i = 0; i < bitmap.length; i += 4) {
      if (!expected.every((c, ch) => Math.abs(c - bitmap[i + ch]) < 4)) throw new Error('Capture does not show the expected test window');
    }
    writeFileSync(path.join(captures, name + '.png'), img.toPNG());
  };
  try {
    await Promise.all([notch.loadURL('data:text/html,<body style="background:' + notchColor + '">'), dock.loadURL('data:text/html,<body style="background:' + dockColor + '">')]);
    notch.showInactive(); dock.showInactive();
    await call(dock, notch, 'put');
    assert.equal(await call(dock, notch), 'True True True', 'fixture must start above Notch, both topmost');
    await capture('1-competitor-above', dockColor);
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
    await capture('2-notch-raised', notchColor);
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
