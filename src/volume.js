// System volume watcher (Windows): persistent PowerShell, prints "vol mute" when it changes.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const PS = `
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume { int f0(); int f1(); int f2(); int f3(); int SetMasterVolumeLevel(float a, Guid b); int SetMasterVolumeLevelScalar(float a, Guid b); int GetMasterVolumeLevel(out float a); int GetMasterVolumeLevelScalar(out float a); int f8(); int f9(); int f10(); int f11(); int SetMute([MarshalAs(UnmanagedType.Bool)] bool a, Guid b); int GetMute(out bool a); }
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice { int Activate(ref Guid id, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator { int f0(); int GetDefaultAudioEndpoint(int a, int b, out IMMDevice d); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorComObject { }
public static class NV { public static string Get() { try { var e = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject()); IMMDevice d; e.GetDefaultAudioEndpoint(0, 1, out d); Guid g = typeof(IAudioEndpointVolume).GUID; object o; d.Activate(ref g, 23, IntPtr.Zero, out o); var v = (IAudioEndpointVolume)o; float f; bool m; v.GetMasterVolumeLevelScalar(out f); v.GetMute(out m); return Math.Round(f * 100) + " " + (m ? 1 : 0); } catch { return "x"; } } }
"@
$last=''
while($true){ $v=[NV]::Get(); if($v -ne 'x' -and $v -ne $last){ Write-Output $v; $last=$v }; Start-Sleep -Milliseconds 250 }
`;
function parse(line) { const m = /^(\d{1,3}) ([01])$/.exec(String(line).trim()); return m ? { vol: Math.min(100, +m[1]), mute: m[2] === '1' } : null; }
function start(onChange, log) {
  if (process.platform !== 'win32') return null;
  let p = null, fails = 0, stopped = false, first = true;
  const run = () => { try {
    const f = path.join(os.tmpdir(), 'notch-vol.ps1'); fs.writeFileSync(f, '\ufeff' + PS, 'utf8');
    p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', f], { windowsHide: true });
    let buf = ''; p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const r = parse(buf.slice(0, i)); buf = buf.slice(i + 1); if (r) { fails = 0; onChange(r, first); first = false; } } });
    p.stderr.on('data', (d) => log && log('vol ps err', String(d).slice(0, 200)));
    p.on('exit', () => { p = null; if (!stopped && ++fails < 4) setTimeout(run, 5000); });
  } catch (e) { log && log('vol start', e.message); } };
  run(); return { stop() { stopped = true; try { p && p.kill(); } catch {} } };
}
module.exports = { start, parse, PS };
