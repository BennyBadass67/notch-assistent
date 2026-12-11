'use strict';
// Now-playing via Windows SMTC (GlobalSystemMediaTransportControls), read by a long-lived PowerShell child. Windows only; fails quietly elsewhere.
const { spawn } = require('child_process'); const fs = require('fs'), os = require('os'), path = require('path');
const PS = String.raw`
$ErrorActionPreference='SilentlyContinue'
[Console]::OutputEncoding=[System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime]|Out-Null
[Windows.Storage.Streams.IRandomAccessStreamWithContentType,Windows.Storage.Streams,ContentType=WindowsRuntime]|Out-Null
[Windows.Media.MediaPlaybackAutoRepeatMode,Windows.Media,ContentType=WindowsRuntime]|Out-Null
$asTask=([System.WindowsRuntimeSystemExtensions].GetMethods()|?{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation` + "`1" + String.raw`'})[0]
function Await($op,$type){$t=$asTask.MakeGenericMethod($type).Invoke($null,@($op));$t.Wait(5000)|Out-Null;$t.Result}
$mgr=Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$pref='auto'
$cf=Join-Path $env:TEMP 'notch-media.cmd'
$last=''; $lastKey=''; $lastArt=''; $emitKey=''
while($true){
  $s=$null
  if($pref -ne 'auto'){ foreach($x in $mgr.GetSessions()){ if(([string]$x.SourceAppUserModelId) -match $pref){ $s=$x; break } } }
  if(-not $s){ $s=$mgr.GetCurrentSession() }
  if((Test-Path $cf) -and $s){ $c=(Get-Content $cf -Raw).Trim(); Remove-Item $cf -Force; if($c -eq 'toggle'){$s.TryTogglePlayPauseAsync()|Out-Null} elseif($c -eq 'next'){$s.TrySkipNextAsync()|Out-Null} elseif($c -eq 'prev'){$s.TrySkipPreviousAsync()|Out-Null} elseif($c -eq 'shuffle'){ try{$s.TryChangeShuffleActiveAsync(-not [bool]$s.GetPlaybackInfo().IsShuffleActive)|Out-Null}catch{} } elseif($c -eq 'repeat'){ try{$r=[int]$s.GetPlaybackInfo().AutoRepeatMode; $n=if($r -eq 0){2}elseif($r -eq 2){1}else{0}; $s.TryChangeAutoRepeatModeAsync([Windows.Media.MediaPlaybackAutoRepeatMode]$n)|Out-Null}catch{} } elseif($c -like 'seek *'){ $s.TryChangePlaybackPositionAsync([int64]([double]($c.Substring(5))*10000000))|Out-Null } }
  if($s){
    $p=Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
    $st=[string]$s.GetPlaybackInfo().PlaybackStatus
    $key=[string]$p.Title+'|'+[string]$p.Artist; $art=''
    if($key -ne $lastKey){ $lastKey=$key; $lastArt=''; $artTry=0; $artSent=$false; $loop=0 }
    $loop++
    if(-not $lastArt -and $artTry -lt 10 -and ($artTry -eq 0 -or $loop % 4 -eq 0)){ $artTry++
      try{ if($p.Thumbnail){ $str=Await ($p.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType]); if($str -and $str.Size -gt 0 -and $str.Size -lt 3000000){ $ms=New-Object System.IO.MemoryStream; $rs=[System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($str); $rs.CopyTo($ms); $lastArt=[Convert]::ToBase64String($ms.ToArray()) } } }catch{}
    }
    if($lastArt -and -not $artSent){ $art=$lastArt; $artSent=$true }
    $pos=0;$dur=0;$posx=0; try{$tl=$s.GetTimelineProperties();$pos=[math]::Round($tl.Position.TotalSeconds,1);$dur=[math]::Round($tl.EndTime.TotalSeconds-$tl.StartTime.TotalSeconds,1);$posx=$pos; if($st -eq 'Playing'){ $age=([DateTimeOffset]::UtcNow - $tl.LastUpdatedTime).TotalSeconds; if($age -gt 0 -and $age -lt 900){ $posx=[math]::Round([math]::Min([math]::Max($dur,$pos),$pos+$age),1) } }}catch{}
    $h=@{title=[string]$p.Title;artist=[string]$p.Artist;status=$st;app=[string]$s.SourceAppUserModelId;art=$art;pos=$pos;dur=$dur;shuf=[bool]$s.GetPlaybackInfo().IsShuffleActive;rep=[int]$s.GetPlaybackInfo().AutoRepeatMode}
    $cmp=$h|ConvertTo-Json -Compress; $h.pos=$posx; $o=$h|ConvertTo-Json -Compress
  } else { $o='{"status":"none"}'; $cmp=$o }
  if($cmp -ne $last){Write-Output $o;$last=$cmp}
  Start-Sleep -Milliseconds 400
}`;
const PREFS = { auto: 'auto', spotify: 'spotify', windows: 'zunemusic|wmplayer|media\\.player' };
class Media {
  constructor({ onChange, log, source }) { this.onChange = onChange; this.log = log || (() => {}); this.p = null; this.stopped = false; this.fails = 0; this.source = PREFS[source] ? source : 'auto'; }
  setSource(s) { if (!PREFS[s]) s = 'auto'; if (s === this.source) return; this.source = s; if (this.p) { try { this.p.kill(); } catch {} this.p = null; if (!this.stopped) this.start(); } }
  start() {
    if (process.platform !== 'win32' || this.p) return;
    this.stopped = false;
    try {
      const f = path.join(os.tmpdir(), 'notch-media.ps1'); fs.writeFileSync(f, '\ufeff' + PS.replace("$pref='auto'", "$pref='" + PREFS[this.source] + "'"), 'utf8');
      const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', f], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
      this.p = p; let buf = '';
      p.stdout.on('data', (d) => { buf += d.toString('utf8'); let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue; try { this.fails = 0; this.onChange(JSON.parse(line)); } catch {} } });
      p.stderr.on('data', (d) => this.log('media ps err', String(d).slice(0, 200)));
      p.on('error', (e) => { this.log('media spawn', e.message); this.p = null; });
      p.on('exit', (c) => { this.p = null; if (!this.stopped && ++this.fails < 4) setTimeout(() => this.start(), 5000); else this.onChange({ status: 'none' }); });
    } catch (e) { this.log('media start', e.message); }
  }
  cmd(c) { if (this.p && (['toggle', 'next', 'prev', 'shuffle', 'repeat'].includes(c) || /^seek \d+(\.\d+)?$/.test(c))) try { fs.writeFileSync(path.join(os.tmpdir(), 'notch-media.cmd'), c); } catch {} }
  stop() { this.stopped = true; try { this.p && this.p.kill(); } catch {} this.p = null; this.onChange({ status: 'none' }); }
}
module.exports = { Media, PS };
