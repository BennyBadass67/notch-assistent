// Per-app volume (Windows audio sessions). Own code, PowerShell + C# COM interop.
const PS = `
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices; using System.Collections.Generic; using System.Diagnostics;
[Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface ISimpleAudioVolume { int SetMasterVolume(float l, Guid c); int GetMasterVolume(out float l); int SetMute(bool m, Guid c); int GetMute(out bool m); }
[Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionControl2 { int f0(); int f1(); int f2(); int f3(); int f4(); int f5(); int f6(); int f7(); int f8(); int f9(); int f10(); int f11(); int GetProcessId(out uint pid); }
[Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionEnumerator { int GetCount(out int n); int GetSession(int i, out IAudioSessionControl2 s); }
[Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionManager2 { int f0(); int f1(); int f2(); int f3(); int f4(); int GetSessionEnumerator(out IAudioSessionEnumerator e); }
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice { int Activate(ref Guid id, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator { int f0(); int GetDefaultAudioEndpoint(int a, int b, out IMMDevice d); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorComObject { }
public static class AV { public static string Set(string name, float vol) { try {
  var e = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject()); IMMDevice d; e.GetDefaultAudioEndpoint(0, 1, out d);
  Guid g = typeof(IAudioSessionManager2).GUID; object o; d.Activate(ref g, 23, IntPtr.Zero, out o);
  var m = (IAudioSessionManager2)o; IAudioSessionEnumerator en; m.GetSessionEnumerator(out en); int n; en.GetCount(out n);
  var hit = new List<string>();
  for (int i = 0; i < n; i++) { IAudioSessionControl2 s; en.GetSession(i, out s); uint pid; s.GetProcessId(out pid); if (pid == 0) continue;
    string pn = ""; try { pn = Process.GetProcessById((int)pid).ProcessName; } catch { continue; }
    if (pn.ToLower().Contains(name.ToLower())) { ((ISimpleAudioVolume)s).SetMasterVolume(vol, Guid.Empty); if (!hit.Contains(pn)) hit.Add(pn); } }
  return hit.Count == 0 ? "none" : "ok " + string.Join(",", hit); } catch (Exception ex) { return "err " + ex.Message; } }
  public static string Mute(string name, bool mute) { try {
  var e = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject()); IMMDevice d; e.GetDefaultAudioEndpoint(0, 1, out d);
  Guid g = typeof(IAudioSessionManager2).GUID; object o; d.Activate(ref g, 23, IntPtr.Zero, out o);
  var m = (IAudioSessionManager2)o; IAudioSessionEnumerator en; m.GetSessionEnumerator(out en); int n; en.GetCount(out n);
  var hit = new List<string>();
  for (int i = 0; i < n; i++) { IAudioSessionControl2 s; en.GetSession(i, out s); uint pid; s.GetProcessId(out pid); if (pid == 0) continue;
    string pn = ""; try { pn = Process.GetProcessById((int)pid).ProcessName; } catch { continue; }
    if (pn.ToLower().Contains(name.ToLower())) { ((ISimpleAudioVolume)s).SetMute(mute, Guid.Empty); if (!hit.Contains(pn)) hit.Add(pn); } }
  return hit.Count == 0 ? "none" : "ok " + string.Join(",", hit); } catch (Exception ex) { return "err " + ex.Message; } } }
"@
$r = $env:NOTCH_MUTE ? [AV]::Mute($env:NOTCH_APP, $env:NOTCH_MUTE -eq '1') : [AV]::Set($env:NOTCH_APP, [float]($env:NOTCH_VOL)/100); Write-Output $r
`;
const ALIAS = { 'chrome': 'chrome', 'google chrome': 'chrome', 'spotify': 'spotify', 'discord': 'discord', 'edge': 'msedge', 'firefox': 'firefox', 'youtube': 'chrome', 'netflix': 'msedge', 'vlc': 'vlc', 'steam': 'steam', 'minecraft': 'javaw', 'roblox': 'robloxplayerbeta' };
function appKey(n) { n = String(n || '').toLowerCase().trim(); return (ALIAS[n] || n.replace(/[^a-z0-9æøå]/g, '')) || ''; }
function parseAppVol(t) {
  let m = t.match(/^(?:sett |skru )?(?:volum(?:et)?|lyd(?:en)?) (?:på|til|for|i) ([a-zæøå0-9 ]+?) (?:til |på )?(\d{1,3}) ?(?:%|prosent)?$/) ||
          t.match(/^(?:sett |skru |still )?([a-zæøå0-9]+(?: [a-zæøå0-9]+)?) (?:sitt )?(?:volum(?:et)?|lyd(?:en)?) (?:til |på )?(\d{1,3}) ?(?:%|prosent)?$/);
  if (!m || /^(volum|lyd|volumet|lyden|sett|skru|still)( |$)/.test(m[1])) return null;
  return { app: m[1].trim(), value: Math.max(0, Math.min(100, +m[2])) };
}
module.exports = { PS, appKey, parseAppVol };
