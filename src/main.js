'use strict';
const { desktopCapturer, clipboard, powerMonitor, app, BrowserWindow, Tray, Menu, screen, ipcMain, globalShortcut, Notification, nativeImage, shell, session } = require('electron');
const path = require('path'), fs = require('fs');
const { parse, execute } = require('./commands');
const platform = require('./platform');
const ai = require('./ai');
const tts = require('./tts');
const { Updater } = require('./updater');
const { islandBounds, islandPointer } = require('./island-display');

const TEST = process.env.NOTCH_TEST === '1';
const WIN_W = 700, WIN_H = 470;
let uioKeys = null, injecting = false;
let win, settingsWin, tray, open = false, hookRef, updater, autoTimer = null, quitting = false, globalFallback = false;
const state = { timers: [] };
const history = [];
let cfgPath;
const DEFAULTS = { showIdle: true, textKey: 'left-ctrl', alwaysOnTop: true, speak: true, voice: 'finn', aiEnabled: true, macApplied: 0, aiMode: 'always', autoUpdate: true, autoInstall: true, closeOnBlur: false, seenVer: '', hello: false, portalKey: '', corners: false, music: true, mediaSource: 'auto', localModel: '', screenAI: false, clipboardHistory: false, control: false, proactive: false, customApps: [], proactiveLevel: 'normal', quietFrom: 22, quietTo: 8, look: { c1: '#5aa0ff', c2: '#b36bff', c3: '#ff6ab0', glow: 100, radius: 32, fs: 20, bg: 'black', width: 620, eyes: 1, es: 16, ec: '#ffffff', ears: 1, iw: 170, ih: 30, ir: 15, ig: 0, breathe: 1, ishow: 'none', snd: 0, speed: 100, op: 100, tc: '#ffffff', font: 'system' } };
let cfg = Object.assign({}, DEFAULTS);

function log(...a) { try { const f = path.join(app.getPath('userData'), 'log.txt'); try { if (fs.statSync(f).size > 512 * 1024) { fs.copyFileSync(f, f + '.old'); fs.writeFileSync(f, ''); } } catch {} fs.appendFileSync(f, new Date().toISOString() + ' ' + a.join(' ') + '\n'); } catch {} }
process.on('uncaughtException', (e) => { log('uncaughtException', e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : e); });
process.on('unhandledRejection', (e) => { log('unhandledRejection', e && e.message ? e.message : e); });
function loadCfg() { try { const j = JSON.parse(fs.readFileSync(cfgPath, 'utf8')); cfg = Object.assign({}, DEFAULTS, j); cfg.look = require('./look').sanitizeLook(Object.assign({}, DEFAULTS.look, j.look || {})); } catch {} }
const MAC_LOOK = { iw: 190, ih: 32, ir: 11, ig: 0, breathe: 0, bg: 'black', radius: 30, glow: 90 };
function saveCfg() { try { fs.writeFileSync(cfgPath + '.tmp', JSON.stringify(cfg)); fs.renameSync(cfgPath + '.tmp', cfgPath); } catch (e) { try { fs.writeFileSync(cfgPath, JSON.stringify(cfg)); } catch {} } }

// Fixed-size transparent window, flush with the display bounds rather than its work area.
let heldDisplayId = null;
function holdDisplay() { heldDisplayId = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).id; }
function targetBounds() { return islandBounds(screen, heldDisplayId, WIN_W, WIN_H); }
function place() { if (win && !win.isDestroyed()) win.setBounds(targetBounds()); }
// MyDockFinder also runs topmost. Whoever was raised last wins, so drop and re-take the topmost band (pushes us above it), then moveTop.
function top(hard = true) { if (!win || win.isDestroyed()) return; try { if (cfg.alwaysOnTop) { if (hard) win.setAlwaysOnTop(false); win.setAlwaysOnTop(true, 'screen-saver', 1); win.moveTop(); } else win.setAlwaysOnTop(false); } catch {} }
function topOld() { if (!win || win.isDestroyed()) return; try { win.setAlwaysOnTop(!!cfg.alwaysOnTop, 'screen-saver'); if (cfg.alwaysOnTop) win.moveTop(); } catch {} }
function pushCfg() { if (win) win.webContents.send('config', { showIdle: cfg.showIdle, speak: cfg.speak, look: cfg.look, media: cfg.music ? lastMedia : { status: 'none' }, customApps: cfg.customApps || [], volume: lastVolume }); }
let lastTimersJson = '';
function timersFile() { return path.join(app.getPath('userData'), 'timers.json'); }
let timersReady = false;
function saveTimers() { if (!timersReady || TEST) return; try { const j = JSON.stringify({ timers: state.timers.map(t => ({ label: t.label, due: t.due })), sw: state.stopwatch ? state.stopwatch.start : 0 }); if (j === lastTimersJson) return; lastTimersJson = j; fs.writeFileSync(timersFile() + '.tmp', j); fs.renameSync(timersFile() + '.tmp', timersFile()); } catch (e) { log('saveTimers', e.message); } }
async function restoreTimers() {
  try {
    const doc = JSON.parse(fs.readFileSync(timersFile(), 'utf8')); const arr = Array.isArray(doc) ? doc : doc && doc.timers; const now = Date.now(); let n = 0;
    if (doc && !Array.isArray(doc) && typeof doc.sw === 'number' && doc.sw > 0 && doc.sw < now) state.stopwatch = { start: doc.sw };
    for (const t of Array.isArray(arr) ? arr.slice(0, 50) : []) {
      if (!t || typeof t.due !== 'number') continue; const label = String(t.label || '').slice(0, 80);
      if (t.due > now) { await execute({ type: 'timer', ms: t.due - now, label: label === 'Timer' ? '' : label }, P, state); n++; }
      else if (now - t.due < 6 * 3600e3) notify('Påminnelse du gikk glipp av', (label && label !== 'Timer' ? label : 'En timer') + ' (gikk av mens Notch var avslått)');
    }
    if (n) log('restored timers', n);
  } catch {}
  timersReady = true; pushTimers();
}
setInterval(() => saveTimers(), 4000);
function pushTimers() { saveTimers(); if (win) { win.webContents.send('timers', state.timers.map(t => ({ id: t.id, label: t.label, due: t.due }))); win.webContents.send('sw', state.stopwatch ? state.stopwatch.start : 0); } }
// Windows refuses to hand keyboard focus to a background process (foreground lock). Our global key hook runs in this process,
// so injecting one harmless key (F24) first makes us "the process that received the last input", which lifts the lock.
let focusRequest = 0;
function grabFocus() {
  const request = ++focusRequest, target = win;
  try { if (hookRef && uioKeys) { injecting = true; hookRef.keyTap(uioKeys.F24); setTimeout(() => { injecting = false; }, 80); } } catch (e) { log('inject failed', e.message); }
  win.setFocusable(true); top(); win.show(); win.focus(); win.webContents.focus();
  win.webContents.send('focus-input');
  for (const ms of [50, 120, 250, 450, 800]) setTimeout(() => {
    if (request !== focusRequest || !open || target !== win || target.isDestroyed() || target.isFocused()) return;
    try { hookRef && uioKeys && hookRef.keyTap(uioKeys.F24); } catch {}
    target.focus(); target.webContents.focus(); target.webContents.send('focus-input');
  }, ms);
}
let nookFocused = false;
function setOpen(v, keepNook = false, nookTab = null) {
  if (v && !open && !nookFocused) holdDisplay();
  if (!v) { focusRequest++; if (!keepNook) heldDisplayId = null; }
  nookFocused = !v && keepNook;
  open = v; passiveOpen = false;
  if (v) {
    place(); win.webContents.send('state', { open: true, speak: cfg.speak }); grabFocus();
  } else {
    win.webContents.send('state', { open: false, nook: nookFocused, nookTab });
    if (nookFocused) { win.setIgnoreMouseEvents(false); return; }
    win.setIgnoreMouseEvents(true, { forward: true }); win.setFocusable(false); place(); // return to the primary display at rest
  }
}
let passiveOpen = false, lastInputAt = Date.now();
const toggle = () => { if (open && passiveOpen) { passiveOpen = false; grabFocus(); return; } setOpen(!open); };

function notify(title, body) {
  setTimeout(pushTimers, 50);
  try { new Notification({ title, body, silent: false }).show(); } catch {}
  shell.beep();
  if (win) { setOpen(true); win.webContents.send('toast', { title, body, speak: true }); }
}

function createWindow() {
  win = new BrowserWindow({
    width: WIN_W, height: WIN_H, x: 0, y: 0, frame: false, transparent: true, resizable: false, movable: false, focusable: false,
    skipTaskbar: true, alwaysOnTop: true, hasShadow: false, show: false, thickFrame: false, fullscreenable: false, minimizable: false, maximizable: false,
    backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
  });
  top();
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  win.webContents.once('did-finish-load', () => pushCfg());
  win.once('ready-to-show', () => { place(); win.setIgnoreMouseEvents(!TEST, { forward: true }); win.showInactive(); try { applyCorners(); } catch {} whatsNew(); startBt(); startVol(); if (cfg.portalKey && !TEST) startPortal().catch(() => {}); top(); pushCfg(); });
  // never hide on focus loss unless the user asks for it
  win.on('blur', () => { if (nookFocused) setOpen(false); else if (open && cfg.closeOnBlur && !TEST) setOpen(false); });
  win.on('hide', () => { if (!quitting && !TEST) setTimeout(() => { try { win.showInactive(); top(); } catch {} }, 50); });
  win.on('always-on-top-changed', (_e, v) => { if (cfg.alwaysOnTop && !v) top(); });
  try { powerMonitor.on('resume', () => { log('resume from sleep'); setTimeout(() => { try { place(); top(true); if (!TEST) require('./zorder').start(win, log); } catch {} }, 1500); }); powerMonitor.on('unlock-screen', () => setTimeout(() => { try { place(); top(true); } catch {} }, 800)); } catch {}
  screen.on('display-metrics-changed', place); screen.on('display-added', place); screen.on('display-removed', place);
  // Glued to the top: other topmost windows (MyDockFinder etc.) can sneak above us, and the window must never stay hidden.
  win.on('minimize', () => { if (!quitting) try { win.restore(); win.showInactive(); top(); } catch {} });
  win.on('closed', () => { if (!quitting && !TEST) { log('window closed unexpectedly, recreating'); setTimeout(() => { try { createWindow(); } catch (e) { log('recreate failed', e.message); } }, 300); } });
  win.webContents.on('render-process-gone', (_e, d) => { log('renderer gone', d && d.reason); if (!quitting) setTimeout(() => { try { win.reload(); } catch {} }, 300); });
  win.on('unresponsive', () => { log('window unresponsive'); try { win.reload(); } catch {} });
  win.on('focus', () => top()); win.on('blur', () => { top(); setTimeout(top, 80); setTimeout(top, 300); });
  if (!TEST) setTimeout(() => { try { if (win && !win.isDestroyed()) require('./zorder').start(win, log); } catch (e) { log('zorder', e.message); } }, 1200);
  if (!watchdogOn) { watchdogOn = true; let n = 0;
    setInterval(() => {
      if (TEST || quitting || !win || win.isDestroyed()) return; n++;
      try {
        if (win.isMinimized()) win.restore();
        if (!win.isVisible()) { log('watchdog: window was hidden, showing'); win.showInactive(); }
        const b = win.getBounds(), ex = targetBounds();
        if (b.y !== ex.y || b.x !== ex.x || b.width !== ex.width || b.height !== ex.height) { log('watchdog: bounds drifted', JSON.stringify(b)); place(); }
        if (cfg.alwaysOnTop) top(n % 3 === 0);   // every 3rd tick drop and retake the topmost band to climb above other topmost windows
      } catch (e) { log('watchdog error', e.message); }
    }, 350); }
  if (!ptrOn) {
    ptrOn = true;
    let target, previous;
    setInterval(() => {
      if (TEST || quitting || !win || win.isDestroyed() || !cfg.look?.eyes) { previous = null; return; }
      try {
        if (target !== win) { target = win; previous = null; }
        const point = islandPointer(screen.getCursorScreenPoint(), win.getBounds(), previous);
        if (!point) return;
        win.webContents.send('pointer', point);
        previous = point;
      } catch (e) { log('eyes pointer err', e.message); }
    }, 40);
  }
}
let ptrOn = false;
let watchdogOn = false;

function openSettings() {
  if (settingsWin && !settingsWin.isDestroyed()) { settingsWin.show(); settingsWin.focus(); return; }
  settingsWin = new BrowserWindow({ width: 860, height: 640, minWidth: 700, minHeight: 480, title: 'Notch innstillinger', backgroundColor: '#0b0b0d', autoHideMenuBar: true, show: false,
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  settingsWin.setMenu(null);
  settingsWin.loadFile(path.join(__dirname, 'ui', 'settings.html'));
  settingsWin.once('ready-to-show', () => settingsWin.show());
  if (open) setOpen(false);
}

function applyCfg(prev) {
  if (!win) return;
  if (!TEST) { try { app.setLoginItemSettings({ openAtLogin: !!cfg.startup }); } catch {} }
  pushCfg(); top();
  if (typeof startMedia === 'function' && media) { if (prev.mediaSource !== cfg.mediaSource) media.setSource(cfg.mediaSource); startMedia(); }
  if (updater) { cfg.autoUpdate ? updater.start() : updater.stop(); }
  if (tray) tray.setContextMenu(buildMenu());
}

const P = Object.assign({}, platform, { openFull: () => openFull(), portal: async () => { const r = await showPair(); return r ? { url: r.url, pin: r.pin } : null; }, notify, nowPlaying: () => lastMedia,
  screenshot: async () => {
    try {
      const d = screen.getPrimaryDisplay(); const scale = d.scaleFactor || 1;
      const srcs = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.max(640, Math.round(d.size.width * scale)), height: Math.max(360, Math.round(d.size.height * scale)) } });
      const s = srcs.find(x => String(x.display_id) === String(d.id)) || srcs[0];
      if (!s || s.thumbnail.isEmpty()) return null;
      const dir = path.join(app.getPath('pictures'), 'Notch-skjermbilder'); fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, 'skjermbilde-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.png');
      fs.writeFileSync(file, s.thumbnail.toPNG());
      try { clipboard.writeImage(s.thumbnail); } catch {}
      log('screenshot saved', file);
      return file;
    } catch (e) { log('screenshot failed', e.message); return null; }
  }, mediaCmd: (c) => { try { if (media) media.cmd(c); } catch {} }, ask: async (t, o) => {
  if (!cfg.aiEnabled) return { ok: false, text: 'AI er slått av i innstillinger. Faste kommandoer virker fortsatt.' };
  const d = new Date(); const ctxParts = ['Brukeren heter Benjamin, 15 år, fra Norge.', 'Nå: ' + d.toLocaleString('nb-NO', { dateStyle: 'full', timeStyle: 'short' }) + '.'];
  if (memory) { const o = memory.open().slice(0, 6).map(n => n.text); const nb = (memory.d.nb || []).slice(-6).map(n => n.t); if (o.length) ctxParts.push('Ting han vil huske: ' + o.join('; ') + '.'); if (nb.length) ctxParts.push('Notater: ' + nb.join('; ') + '.'); }
  const r = await ai.plan(t, history, ctxParts.join(' '), { log });
  log('ai route', r.tier || '-', r.via || (r.fail ? 'fail' : '?'));
  if (r.fail) return { ok: false, text: r.fail };
  if (r.intent.type === 'ask') return { ok: false, text: 'Forstod ikke.' };
  history.push({ role: 'user', content: t }); history.push({ role: 'assistant', content: JSON.stringify(r.intent.type === 'say' ? { action: 'say', text: r.intent.text } : { done: r.intent.type }) });
  if (history.length > 12) history.splice(0, history.length - 12);
  const res = await execute(r.intent, P, state); pushTimers(); return res;
} });

const HELP = 'Prøv:\n• åpne chrome / åpne youtube / gå til vg.no\n• volum 30 · skru opp · demp\n• timer 10 min · avbryt timeren for ovnen · timere\n• minn meg på å spise om 20 min · minn meg på lekser kl 18:30 (eller i morgen kl 8)\n• hva spilles · neste låt · forrige låt · pause · sangtekst\n• finn filen lekser · ta skjermbilde · hva er klokka · klokka i tokyo\n• søk etter … · 12 ganger 7\n• hvilket som helst spørsmål eller ønske (AI)\n• spill lofi på youtube eller spotify · hvor lenge til jul · snarvei lekser = classroom.google.com\n• nook · nook notater · nook timere · bytt stemme til pernille · oppdater · versjon · innstillinger\n• 5 km til miles · 100 f til c · oversett hei til engelsk\n• vær · terning · lekser: … · hva er på skjermen\n• husk at … · huskeliste · ferdig 1 · notat … · fokus 25 · dagen min · utklippstavle\nVenstre Ctrl åpner/lukker.';
function describe(s) {
  return ({ idle: 'ikke sjekket ennå', checking: 'sjekker…', uptodate: 'du har siste versjon', downloading: `laster ned v${s.next || ''} (${s.progress}%)`, ready: `v${s.next} er klar`, error: 'feil: ' + s.error })[s.state] || s.state;
}
const { Media } = require('./media'); let media = null, lastMedia = { status: 'none' }, lastArtK = { k: '', art: '' };
const trayItems = [];
let nextTrayId = 1;
function trayPush(it) { trayItems.unshift({ ...it, ts: Date.now(), id: nextTrayId++ }); trayItems.splice(30); if (win && !win.isDestroyed()) win.webContents.send('tray', trayItems); }
let portalSrv = null, pairWin = null;
async function showPair() {
  const r = await startPortal(); if (!r) return null;
  const link = r.url + '/?k=' + r.key; const q = require('qrcode-generator')(0, 'M'); q.addData(link); q.make();
  const d = { qr: q.createDataURL(8, 2), url: link, send: r.url + '/send?k=' + r.key + '&name=' };
  if (pairWin && !pairWin.isDestroyed()) { pairWin.show(); pairWin.focus(); pairWin.webContents.executeJavaScript('window.setPair(' + JSON.stringify(d) + ')').catch(() => {}); return r; }
  pairWin = new BrowserWindow({ width: 820, height: 560, title: 'Koble til iPhone', autoHideMenuBar: true, backgroundColor: '#0b0c12', webPreferences: { contextIsolation: true, nodeIntegration: false } });
  pairWin.loadFile(path.join(__dirname, 'ui', 'pair.html')); pairWin.webContents.once('did-finish-load', () => pairWin.webContents.executeJavaScript('window.setPair(' + JSON.stringify(d) + ')').catch(() => {}));
  return r;
}
async function sendToPhone() {
  const r = await startPortal(); if (!r) return { ok: true, text: 'Portal startet ikke (porten er opptatt).' };
  const x = await require('electron').dialog.showOpenDialog({ title: 'Velg filer å sende til iPhone', properties: ['openFile', 'multiSelections'] }); if (x.canceled || !x.filePaths.length) return { ok: true, text: 'Avbrutt.' };
  x.filePaths.forEach((f) => { try { r.addOutbox(f); } catch {} }); showPortal({ tr: 'glide', label: x.filePaths.length + ' fil(er)', note: 'Klar til iPhone' });
  return { ok: true, text: x.filePaths.length + ' fil(er) ligger klare. Åpne Portal-appen på iPhone og trykk på filen under «Fra PC-en».' };
}
function showPortal(d) {
  try {
    const dp = screen.getPrimaryDisplay(); const w = new BrowserWindow({ x: dp.bounds.x + dp.bounds.width - 420, y: dp.bounds.y, width: 420, height: dp.bounds.height, frame: false, transparent: true, hasShadow: false, skipTaskbar: true, focusable: false, alwaysOnTop: true, show: false, webPreferences: { contextIsolation: true, nodeIntegration: false } });
    w.setAlwaysOnTop(true, 'screen-saver'); w.setIgnoreMouseEvents(true); w.loadFile(path.join(__dirname, 'ui', 'portal.html'));
    w.webContents.once('did-finish-load', () => { global.__portalWin = w; w.showInactive(); w.webContents.executeJavaScript('window.show(' + JSON.stringify(d) + ')').catch(() => {}); });
  } catch (e) { log('portal show', e.message); }
}
async function startPortal() {
  if (portalSrv) return portalSrv;
  const dir = path.join(app.getPath('downloads'), 'Notch Portal');
  if (!cfg.portalKey) { cfg.portalKey = require('crypto').randomBytes(12).toString('hex'); saveCfg(); }
  portalSrv = await require('./portal').start({ dir, log, key: cfg.portalKey,
    onFile: (f, tr) => { const ext = path.extname(f).toLowerCase(); let img = ''; try { if (['.jpg', '.jpeg', '.png', '.gif', '.webp'].includes(ext) && fs.statSync(f).size < 8e6) img = 'data:image/' + ext.slice(1).replace('jpg', 'jpeg') + ';base64,' + fs.readFileSync(f).toString('base64'); } catch {}
      trayPush({ kind: 'file', v: f, name: path.basename(f) }); showPortal({ tr, img, label: path.basename(f), note: 'Fra iPhone: ' + path.basename(f) }); if (win && !win.isDestroyed()) { setOpen(true); win.webContents.send('toast', { title: 'Portal', body: 'Mottok ' + path.basename(f) + ' (lagret i Nedlastinger/Notch Portal)', ms: 5000 }); } },
    onText: (t, tr) => { trayPush({ kind: 'text', v: String(t).slice(0, 2000), name: String(t).slice(0, 40) }); clipboard.writeText(String(t).slice(0, 100000)); showPortal({ tr, label: String(t).slice(0, 120), note: 'Utklippstavle fra iPhone' }); } });
  return portalSrv;
}
const NEWS = 'Nytt: styr musikken med «neste låt», «forrige låt», «pause» og «sangtekst». «hva spilles» viser cover-kort som åpner spilleren. «ta skjermbilde» lagrer bildet og legger det på utklippstavlen. Kommandofeltet husker historikken etter omstart (pil opp) og viser små tips mens det er tomt. Skriv «hjelp» for alt jeg kan.';
let volW = null, lastVolume = null;
function startVol() {
  if (volW || TEST) return;
  volW = require('./volume').start((r, first) => {
    lastVolume = r;
    if (!win || win.isDestroyed()) return;
    win.webContents.send('volume', r);
    if (!first) win.webContents.send('pop', { kind: 'vol', vol: r.vol, mute: r.mute });
  }, log);
}
let btSet = null, btOn = false;
function startBt() { if (btOn || TEST || process.platform !== 'win32') return; btOn = true;
  const ps = "Get-PnpDevice -Class Bluetooth -Status OK -ErrorAction SilentlyContinue | Where-Object { $_.FriendlyName -and $_.InstanceId -like 'BTHENUM*' -or $_.InstanceId -like 'BTHLE*' } | ForEach-Object { $b=$null; try { $p=Get-PnpDeviceProperty -InstanceId $_.InstanceId -KeyName '{104EA319-6EE2-4701-BD47-8DDBF425BBE5} 2' -ErrorAction Stop; if($null -ne $p.Data){$b=[int]$p.Data} } catch {}; if($null -ne $b){ \"$($_.FriendlyName)|$b\" } else { $_.FriendlyName } }";
  const poll = () => { try { require('child_process').execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', ps], { timeout: 12000, windowsHide: true }, (e, out) => { if (e) return; const cur = new Map(); for (const l of String(out).split(/\r?\n/)) { const t = l.trim(); if (!t || /^(Bluetooth|Generic|Microsoft|Standard|Service|Device|Avrcp|A2DP|Hands)/i.test(t) || /Transport|Enumerator|Protocol|Gatt/i.test(t)) continue; const m = t.match(/^(.*)\|(\d{1,3})$/); if (m) cur.set(m[1].trim(), Math.min(100, +m[2])); else cur.set(t, null); } if (btSet) for (const [n, b] of cur) if (!btSet.has(n) && win && !win.isDestroyed()) win.webContents.send('pop', { kind: 'bt', text: n, val: b != null ? b + '%' : 'Tilkoblet', battery: b }); btSet = cur; }); } catch {} };
  poll(); setInterval(poll, 10000); }
function whatsNew() { try { if (cfg.seenVer === app.getVersion()) return; const first = !cfg.seenVer; cfg.seenVer = app.getVersion(); saveCfg(); if (win && !win.isDestroyed()) setTimeout(() => { if (TEST) return; setOpen(true); win.webContents.send('toast', { title: (first ? 'Velkommen til Notch' : 'Nytt i Notch ' + app.getVersion()), body: first ? 'Venstre Ctrl åpner skrivefeltet. Hold musa over øya når musikk spiller. Skriv «kom i gang» for en rask guide.' : NEWS, ms: 14000, hello: first }); }, 4000); } catch {} }
let cornerWins = [];
function applyCorners() {
  cornerWins.forEach((w) => { try { w.destroy(); } catch {} }); cornerWins = [];
  if (!cfg.corners) return;
  for (const d of screen.getAllDisplays()) {
    try {
      const b = d.bounds; const w = new BrowserWindow({ x: b.x, y: b.y + b.height - 18, width: b.width, height: 18, frame: false, transparent: true, hasShadow: false, skipTaskbar: true, focusable: false, resizable: false, show: false, alwaysOnTop: true, webPreferences: { contextIsolation: true } });
      w.setAlwaysOnTop(true, 'screen-saver'); w.setIgnoreMouseEvents(true); w.loadFile(path.join(__dirname, 'ui', 'corners.html')); w.once('ready-to-show', () => w.showInactive()); cornerWins.push(w);
    } catch (e) { log('corners', e.message); }
  }
}
let fullWin = null;
function openFull() {
  if (fullWin && !fullWin.isDestroyed()) { fullWin.focus(); return; }
  const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  fullWin = new BrowserWindow({ x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height, frame: false, backgroundColor: '#000', show: false, skipTaskbar: true, alwaysOnTop: true, fullscreenable: true, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false } });
  fullWin.setAlwaysOnTop(true, 'screen-saver'); fullWin.setMenu(null);
  fullWin.loadFile(path.join(__dirname, 'ui', 'full.html'));
  fullWin.once('ready-to-show', () => { fullWin.show(); fullWin.focus(); fullWin.webContents.send('media', cfg.music ? lastMedia : { status: 'none' }); });
  fullWin.on('closed', () => { fullWin = null; });
}
let lastLogK = '';
let coverT = null, coverFor = '', coverPend = '';
function coverFallback(k, m) { if (!m.title || coverFor === k || coverPend === k) return; coverPend = k; coverT = setTimeout(async () => { try { if (lastArtK.k === k) return; coverFor = k; const b = await require('./cover').get({ title: m.title, artist: m.artist }, log); if (!b || (lastMedia.title || '') + '|' + (lastMedia.artist || '') !== k) return; lastArtK = { k, art: b }; lastMedia = Object.assign({}, lastMedia, { art: b }); const mm = Object.assign({}, lastMedia); if (win && !win.isDestroyed()) win.webContents.send('media', mm); if (fullWin && !fullWin.isDestroyed()) fullWin.webContents.send('media', mm); } catch (e) { log('cover fb', e.message); } }, 3500); }
function startMedia() { if (!media) media = new Media({ log, source: cfg.mediaSource, onChange: (m) => { const k = (m.title || '') + '|' + (m.artist || ''); if (m.title && (k !== lastLogK)) { lastLogK = k; log('media', JSON.stringify({ title: m.title, artist: m.artist, app: m.app, status: m.status, pos: m.pos, dur: m.dur, art: m.art ? m.art.length + 'b64' : 'none' })); } if (m.status !== 'none' && m.title && !m.art) coverFallback(k, m); if (m.art) lastArtK = { k, art: m.art }; else if (m.status !== 'none' && lastArtK.k === k) m = Object.assign({}, m, { _noart: 1 }); lastMedia = Object.assign({}, m, m.art ? {} : (lastArtK.k === k ? { art: lastArtK.art } : {})); if (!m.art) { /* renderer keeps art for same key */ } if (win && !win.isDestroyed()) win.webContents.send('media', cfg.music ? m : { status: 'none' }); if (fullWin && !fullWin.isDestroyed()) fullWin.webContents.send('media', cfg.music ? m : { status: 'none' }); } }); cfg.music ? media.start() : media.stop(); }
const { Memory, parseMemory } = require('./memory'); const proactive = require('./proactive'); let memory = null, proTimer = null;
// Windows: is something fullscreen/game/presentation/DND running? Anything other than "accepts notifications" counts as busy; failure counts as busy.
function checkBusy() { return new Promise((res) => {
  if (process.platform !== 'win32') return res(undefined);
  const ps = "Add-Type -TypeDefinition 'using System.Runtime.InteropServices; public class Q{[DllImport(\"shell32.dll\")] public static extern int SHQueryUserNotificationState(out int s);}'; $s=0; [Q]::SHQueryUserNotificationState([ref]$s)|Out-Null; $g=Get-Process -Name RobloxPlayerBeta,RobloxStudioBeta,VALORANT-Win64-Shipping,FortniteClient-Win64-Shipping,cs2,Minecraft.Windows -ErrorAction SilentlyContinue; if($g){'busy'} elseif($s -eq 5){'free'} else {'busy'}";
  try { require('child_process').execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', ps], { timeout: 8000, windowsHide: true }, (e, out) => res(e ? undefined : String(out).trim() === 'free' ? false : true)); } catch { res(undefined); }
}); }
async function proactiveTick() {
  try {
    if (!memory || !win || win.isDestroyed() || open) return;
    const base = { cfg, mem: memory, idleSec: powerMonitor.getSystemIdleTime(), lastInputAgoMin: (Date.now() - lastInputAt) / 60e3 };
    const note = memory.pending(); const day = new Date().toISOString().slice(0, 10);
    const checkin = !note && cfg.proactiveLevel !== 'calm' && memory.d.lastCheckin !== day && new Date().getHours() >= 9;
    if (!note && !checkin) return;
    if (!proactive.decide({ ...base, busy: false }).ok) return;      // cheap checks first
    const busy = await checkBusy();
    const d = proactive.decide({ ...base, busy }); log('proactive', d.ok ? 'speak' : 'skip ' + d.why);
    if (!d.ok) return;
    let body; if (note) { memory.mention(note); body = `Husker du: ${note.text}? Si «ferdig» når det er gjort, eller «senere».`; } else { memory.d.lastCheckin = day; body = ['Hei! Trenger du hjelp med noe i dag?', 'Hei, jeg er her hvis du trenger noe.', 'Hvordan går dagen? Si fra hvis jeg kan hjelpe.'][Math.floor(Math.random() * 3)]; }
    proactive.mark(memory);
    open = true; passiveOpen = true; holdDisplay(); place(); win.webContents.send('state', { open: true, speak: cfg.speak }); top(); win.webContents.send('toast', { title: 'Notch', body, speak: true });
  } catch (e) { log('proactive error', e.message); }
}
const localLlm = require('./local'); let localBusy = false;
const tools = require('./tools'); const clips = new tools.History(20); let clipTimer = null;
function clipTick() { try { if (cfg.clipboardHistory) clips.push(clipboard.readText()); } catch {} }
const control = require('./control'); let pendingCtl = null;
async function askScreen(q) {
  setTimeout(async () => {
    try {
      if (open) setOpen(false); await new Promise(r => setTimeout(r, 500));
      const d = screen.getPrimaryDisplay(); const srcs = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1280, height: 720 } });
      const s = srcs.find(x => String(x.display_id) === String(d.id)) || srcs[0]; if (!s) return passiveSay('Fikk ikke tatt skjermbilde.');
      const b64 = s.thumbnail.toJPEG(70).toString('base64'); log('screen shot bytes', b64.length);
      const text = await require('./ai').vision(q || 'Beskriv kort hva som vises på skjermen og hva jeg kan gjøre videre. Hvis det er en oppgave eller et spørsmål, hjelp meg med det.', b64);
      passiveSay(text, cfg.speak);
    } catch (e) { log('screen ai failed', e.message); passiveSay('Klarte ikke å se på skjermen: ' + e.message); }
  }, 600);
}
function passiveSay(body, speak = false) { if (!win || win.isDestroyed()) return; if (!open) { open = true; passiveOpen = true; holdDisplay(); place(); win.webContents.send('state', { open: true, speak: cfg.speak }); top(); } win.webContents.send('toast', { title: 'Notch', body, speak }); }
function runControl(steps) {
  setTimeout(async () => {
    if (open) setOpen(false);               // give keyboard focus back to the window underneath before sending input
    await new Promise(r => setTimeout(r, 450));
    log('control run', control.describe(steps));
    const r = await control.run(steps);
    log('control result', JSON.stringify(r)); passiveSay(r.ok ? 'Ferdig.' : 'Stoppet/feilet: ' + (r.error || ''));
  }, 700);
}
P.control = async (intent) => {
  if (!cfg.control) return { ok: false, text: 'Skjermstyring er av. Slå den på i Innstillinger > Skjermstyring først.' };
  const steps = control.validate(intent.steps); if (!steps) return { ok: false, text: 'Jeg forstod ikke den handlingen.' };
  const what = intent.summary || control.describe(steps);
  if (control.risky(steps, intent.risky)) { pendingCtl = { steps, until: Date.now() + 60000 }; return { ok: true, text: `Jeg skal: ${what}. Dette kan være uopprettelig. Skriv «ja» for å utføre eller «nei» for å avbryte. (Nødstopp: Ctrl+Alt+X)` }; }
  runControl(steps); return { ok: true, text: `Utfører: ${what}. (Nødstopp: Ctrl+Alt+X)` };
};
const selfup = require('./selfupdate'); let fallbackBusy = false;
let updSteps = [];
function ustep(s) { const l = new Date().toISOString().slice(11, 19) + ' ' + s; updSteps.push(l); log('update:', s); try { fs.appendFileSync(path.join(app.getPath('userData'), 'update.log'), l + '\n'); } catch {} }
let updAvail = null, updActive = null;
function updSend(o) {
  const v = Object.assign({ from: app.getVersion() }, o);
  if (['checking', 'download', 'install'].includes(v.phase)) updActive = v;
  else if (['error', 'current', 'none'].includes(v.phase)) updActive = null;
  try { win.webContents.send('upd', v); } catch {}
}
async function checkAvail() { try { if (!app.isPackaged || TEST || fallbackBusy) return; const y = await selfup.latest(); if (fallbackBusy) return; if (selfup.newer(y.version, app.getVersion())) { if (updAvail !== y.version) log('update available', y.version); updAvail = y.version; updSend({ phase: 'available', to: y.version }); } else if (updAvail) { updAvail = null; updSend({ phase: 'none' }); } } catch (e) { log('checkAvail', e.message); } }
function utoast(title, body, ms) { try { win.webContents.send('toast', { title, body, ms }); } catch {} }
function killChildren() {
  try { require('./zorder').stop(); } catch {}
  try { hookRef && hookRef.stop(); } catch {} try { media && media.stop(); } catch {}
  if (process.platform === 'win32') { try { require('child_process').execSync('taskkill /F /T /FI "IMAGENAME eq Notch.exe" /FI "PID ne ' + process.pid + '"', { stdio: 'ignore', timeout: 5000 }); } catch {} try { require('child_process').execSync('wmic process where "CommandLine like \'%notch-media.ps1%\'" call terminate', { stdio: 'ignore', timeout: 5000 }); } catch {} }
}
function copyUpdateLog() { const t = updSteps.join('\n') + '\n--- log.txt/update.log ---\n' + ['log.txt', 'update.log'].map(n => { try { return fs.readFileSync(path.join(app.getPath('userData'), n), 'utf8').split('\n').slice(-30).join('\n'); } catch { return ''; } }).join('\n'); clipboard.writeText(t); return t.length; }
function ufail(step, e) {
  fallbackBusy = false; quitting = false;
  updater.u.autoInstallOnAppQuit = true;
  const msg = `Feilet på steget «${step}»: ${(e && e.message) || e}`;
  ustep(msg);
  updSend({ phase: 'error', to: updAvail, msg: step });
  return { ok: false, text: msg + '. Skriv «kopier feillogg» for å hente loggen.' };
}
async function fallbackUpdate() {
  if (fallbackBusy) return { ok: true, text: 'Laster ned oppdateringen allerede…' };
  if (!app.isPackaged || TEST) return { ok: false, text: 'Oppdatering virker bare i den installerte appen.' };
  fallbackBusy = true;
  updater.u.autoInstallOnAppQuit = false; // Avoid racing the silent installer with the background update on quit.
  clearTimeout(autoTimer); autoTimer = null;
  updSend({ phase: 'checking', to: updAvail });
  updSteps = []; ustep('start, nåværende v' + app.getVersion());
  let y; try { y = await selfup.latest(); ustep('latest.yml: v' + y.version); } catch (e) { return ufail('sjekk siste versjon', e); }
  if (!selfup.newer(y.version, app.getVersion())) {
    fallbackBusy = false; updater.u.autoInstallOnAppQuit = true; updAvail = null; updSend({ phase: 'current' });
    return { ok: true, text: `Du har siste versjon (v${app.getVersion()}).` };
  }
  updAvail = y.version;
  (async () => {
    let f;
    try { updSend({ phase: 'download', to: y.version, pct: 0 }); let lp = -1; f = await selfup.download(y, selfup.BASE, (p) => { if (p !== lp) { lp = p; updSend({ phase: 'download', to: y.version, pct: p }); } }, fetch, app.getPath('downloads')); ustep('lastet ned: ' + f); } catch (e) { ufail('nedlasting', e); return; }
    try {
      updSend({ phase: 'install', to: y.version, pct: 100 });
      await new Promise(r => setTimeout(r, 1500));
      await selfup.runHelper(f, process.pid, process.execPath, path.join(app.getPath('userData'), 'update.log'));
      quitting = true; killChildren(); ustep('barneprosesser stoppet, skjult installasjon startet');
      setTimeout(() => app.exit(0), 2500);
    } catch (e) { ufail('start installer', e); }
  })();
  return { ok: true, text: `Fant v${y.version}. Laster ned og installerer stille, Notch starter på nytt av seg selv…` };
}
async function doUpdate() {
  const result = await fallbackUpdate();
  return { ...result, updating: Boolean(updActive) };
}

let helloAt = 0;
async function handle(text) {
  text = String(text || '').trim();
  if (text === '/hjelp' || text === '/help' || /^(hjelp|hva kan du( gjøre)?|hva kan notch( gjøre)?|kommandoer)[?!. ]*$/i.test(text)) return { ok: true, text: HELP };
  const tl = text.toLowerCase().replace(/[.!?]+$/, '');
  lastInputAt = Date.now();
  if (/^(send til iphone|send fil til iphone|send til telefon)$/.test(tl)) return sendToPhone();
  if (/^(koble til iphone|koble iphone|parr iphone|portal qr|qr)$/.test(tl)) { const r = await showPair(); return { ok: true, text: r ? 'Skann QR-koden i vinduet med iPhone-kameraet. Der står hele oppskriften.' : 'Klarte ikke å starte Portal.' }; }
  if (/^(kom i gang|veiledning|guide|introduksjon|onboarding|vis meg rundt)$/.test(tl)) return { ok: true, text: 'Kom i gang: 1) Venstre Ctrl åpner skrivefeltet. 2) Skriv "spill av", "timer 10 min" eller et spørsmål, så svarer jeg med stemme. 3) Hold musa over øya for musikkontroll, klikk den for Nook (Tray, Apper, Timere, Speil). 4) "fullskjerm" viser musikk og tekst i stor visning. 5) "portal" sender filer fra iPhone. 6) "hjelp" viser alt jeg kan.' };
  { const hc = require('./hello').parseCmd(tl); if (hc) { if (hc === 'på') { if (!(await require('./hello').available())) return { ok: true, text: 'Windows Hello er ikke satt opp på denne PC-en (Innstillinger > Kontoer > Påloggingsalternativer).' }; cfg.hello = true; helloAt = Date.now(); saveCfg(); return { ok: true, text: 'Hello-lås er på. Notch ber om Windows Hello (PIN/ansikt/fingeravtrykk) før kommandoer, og husker det i 10 minutter.' }; } cfg.hello = false; saveCfg(); return { ok: true, text: 'Hello-lås er av.' }; } }
  if (cfg.hello && Date.now() - helloAt > 600000) { if (!(await require('./hello').verify())) return { ok: true, text: 'Låst. Bekreft med Windows Hello for å bruke Notch.' }; helloAt = Date.now(); }
  if (pendingCtl) { const p = pendingCtl; if (/^(ja|jepp|yes|ok|utfør)$/.test(tl) && Date.now() < p.until && cfg.control) { pendingCtl = null; runControl(p.steps); return { ok: true, text: 'Utfører. (Nødstopp: Ctrl+Alt+X)' }; } if (/^(nei|nope|avbryt|stopp)$/.test(tl)) { pendingCtl = null; return { ok: true, text: 'Avbrutt.' }; } if (Date.now() >= p.until) pendingCtl = null; }
  const nookCommand = /^(?:åpne |vis )?nook(?: (tray|apper|timere|speil|notater))?$/.exec(tl);
  if (nookCommand) return { ok: true, text: 'Åpner Nook.', nook: true,
    nookTab: { tray:'tray', apper:'apps', timere:'tim', speil:'cam', notater:'note' }[nookCommand[1]] || null };
  const cv = tools.convert(text); if (cv) { const [l, r] = cv.text.split(' = '); return { ok: true, text: cv.text, card: { kind: 'big', big: r, small: l } }; }
  if (memory && memory.d.sc && Object.prototype.hasOwnProperty.call(memory.d.sc, tl)) { const tg = memory.d.sc[tl]; return /^https:\/\//i.test(tg) ? execute({ type: 'url', url: tg, label: tl }, P, state) : execute({ type: 'app-guess', name: tg }, P, state); }
  const tt = tools.parseTool(text);
  if (tt) {
    if (tt.op === 'clips') { if (!cfg.clipboardHistory) return { ok: true, text: 'Utklippstavle-historikk er av. Slå den på i Innstillinger > Generelt (lagres bare i minnet, aldri på disk).' }; return { ok: true, text: clips.items.length ? 'Sist kopiert (skriv «kopier 2» for å hente en):\n' + clips.items.slice(0, 6).map((c, i) => `${i + 1}. ${c.replace(/\s+/g, ' ').slice(0, 70)}`).join('\n') : 'Ingenting kopiert ennå.' }; }
    if (tt.op === 'clip-get') { const c = clips.get(tt.n); if (!c) return { ok: false, text: 'Fant ikke den.' }; clipboard.writeText(c); return { ok: true, text: `Kopiert på nytt: ${c.slice(0, 60)}` }; }
    if (tt.op === 'note-add' && memory) { (memory.d.nb = memory.d.nb || []).push({ t: tt.text.slice(0, 300), at: Date.now() }); memory.save(); return { ok: true, text: 'Notert.' }; }
    if (tt.op === 'notes' && memory) { const n = memory.d.nb || []; return { ok: true, text: n.length ? 'Notater:\n' + n.slice(-8).map((x, i) => `${i + 1}. ${x.t}`).join('\n') : 'Ingen notater ennå. Skriv «notat ...».' }; }
    if (tt.op === 'note-del' && memory) { const n = memory.d.nb || []; const item = n.slice(-8)[tt.index]; if (!item) return { ok: true, text: `Det finnes ikke noe notat nummer ${tt.index + 1}.` }; memory.d.nb = n.filter(x => x !== item); memory.save(); return { ok: true, text: `Slettet notatet: ${item.t}.` }; }
    if (tt.op === 'focus') { const res = await execute({ type: 'timer', ms: tt.min * 60000, label: 'fokus' }, P, state); pushTimers(); return Object.assign(res, { text: `Fokusmodus i ${tt.min} min. Jeg sier fra når tiden er ute, og holder meg stille.` }); }
    if (tt.op === 'overview') { const d = new Date(); const tm = state.timers.length; const o = memory ? memory.open().length : 0; const nb = memory ? (memory.d.nb || []).length : 0; return { ok: true, text: `${d.toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'long' })}, klokka ${d.toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' })}.\n${tm ? tm + ' aktive timere' : 'Ingen timere'} · ${o ? o + ' ting å huske' : 'ingen huskelapper'} · ${nb} notater.`, card: { kind: 'big', big: d.toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' }), small: d.toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'long' }) } }; }
    if (tt.op === 'screen') { if (!cfg.screenAI) return { ok: false, text: 'Skjerm-AI er av. Slå den på i Innstillinger > Skjerm-AI (skjermbildet sendes til skymodellen når du spør).' }; if (!cfg.aiEnabled) return { ok: false, text: 'AI er av.' }; askScreen(tt.q); return { ok: true, text: 'Ser på skjermen…' }; }
    if (tt.op === 'countdown') return { ok: true, text: tt.c.days === 0 ? `Det er ${tt.c.label} i dag!` : `${tt.c.days} ${tt.c.days === 1 ? 'dag' : 'dager'} til ${tt.c.label}.`, card: { kind: 'big', big: String(tt.c.days), small: 'dager til ' + tt.c.label } };
    if (tt.op === 'youtube') return execute({ type: 'url', url: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(tt.q), label: 'YouTube: ' + tt.q.slice(0, 30) }, P, state);
    if (tt.op === 'spotify') return execute({ type: 'url', url: 'https://open.spotify.com/search/' + encodeURIComponent(tt.q), label: 'Spotify: ' + tt.q.slice(0, 30) }, P, state);
    if (tt.op === 'sc-add' && memory) { const tg = /^https?:\/\//i.test(tt.target) ? tt.target : (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(tt.target) ? 'https://' + tt.target : tt.target); if (/^https?:\/\//i.test(tg) && !/^https:\/\//i.test(tg)) return { ok: false, text: 'Bare https-adresser kan brukes som snarvei.' }; memory.d.sc = memory.d.sc || {}; if (Object.keys(memory.d.sc).length >= 40) return { ok: false, text: 'Maks 40 snarveier.' }; memory.d.sc[tt.name] = tg.slice(0, 200); memory.save(); return { ok: true, text: `Snarvei lagret: skriv «${tt.name}» for å åpne ${tg}.` }; }
    if (tt.op === 'sc-del' && memory) { if (memory.d.sc && memory.d.sc[tt.name]) { delete memory.d.sc[tt.name]; memory.save(); return { ok: true, text: 'Snarvei fjernet.' }; } return { ok: false, text: 'Fant ikke den snarveien.' }; }
    if (tt.op === 'sc-list' && memory) { const e = Object.entries(memory.d.sc || {}); return { ok: true, text: e.length ? 'Snarveier:\n' + e.map(([k, v]) => `• ${k} → ${v}`).join('\n') : 'Ingen snarveier ennå. Skriv f.eks. «snarvei lekser = classroom.google.com».' }; }
    if (tt.op === 'pick') { const w = tt.opts[Math.floor(Math.random() * tt.opts.length)]; return { ok: true, text: `Jeg velger: ${w}.`, card: { kind: 'big', big: w.slice(0, 18), small: 'jeg velger' } }; }
    if (tt.op === 'dice') return { ok: true, text: 'Terningen viste ' + (1 + Math.floor(Math.random() * 6)) + '.', card: { kind: 'big', big: String(1 + Math.floor(Math.random() * 6)), small: 'terning' } };
    if (tt.op === 'coin') { const k = Math.random() < .5; return { ok: true, text: k ? 'Kron!' : 'Mynt!', card: { kind: 'big', big: k ? 'Kron' : 'Mynt', small: 'kast' } }; }
    if (tt.op === 'random') { const lo = Math.min(tt.a, tt.b), hi = Math.max(tt.a, tt.b); const n = lo + Math.floor(Math.random() * (hi - lo + 1)); return { ok: true, text: `Tilfeldig tall mellom ${lo} og ${hi}: ${n}`, card: { kind: 'big', big: String(n), small: `${lo} til ${hi}` } }; }
    if (tt.op === 'homework') return P.ask(`Du er en tålmodig lærer for en 15-åring i Norge. Hjelp med dette lekseoppgaven steg for steg, forklar tankegangen og ikke bare gi fasit, maks 6 korte setninger, på norsk: ${tt.text}`);
    if (tt.op === 'weather') { try { const p = tt.place || 'auto'; const r = await fetch('https://wttr.in/' + encodeURIComponent(p === 'auto' ? '' : p) + '?format=%l:+%C,+%t,+vind+%w&lang=nb&m', { headers: { 'user-agent': 'curl/8' }, signal: AbortSignal.timeout(8000) }); const tx = (await r.text()).trim(); if (!r.ok || !tx || /unknown|error/i.test(tx)) throw new Error('ingen data'); const wc = tools.weatherCard(tx); return { ok: true, text: tx, speak: true, ...(wc ? { card: wc } : {}) }; } catch (e) { return { ok: false, text: 'Fikk ikke hentet været: ' + e.message }; } }
    if (tt.op === 'translate') return P.ask(`Oversett til ${tt.lang}. Svar KUN med oversettelsen, ingenting annet: ${tt.text}`);
    if (tt.op === 'explain') return P.ask(`Forklar kort og enkelt på norsk, for en 15-åring, maks 4 setninger: ${tt.text}`);
  }
  if (cfg.control) { const ds = control.parseDirect(text); if (ds) return P.control({ steps: ds }); }
  if (tl === 'senere' && autoTimer) { clearTimeout(autoTimer); autoTimer = null; return { ok: true, text: 'Greit, oppdateringen installeres neste gang du lukker appen.' }; }
  const pm = memory && parseMemory(text);
  if (pm) {
    if (pm.op === 'add') { const dupe = memory.open().find(n => n.text.toLowerCase() === pm.text.toLowerCase()); if (dupe) return { ok: true, text: `Det står allerede på huskelisten: ${dupe.text}.` }; memory.add(pm.text); return { ok: true, text: cfg.proactive ? `Greit, jeg husker: ${pm.text}. Jeg minner deg på det senere.` : `Greit, jeg husker: ${pm.text}. Skriv «huskeliste» for å se alt jeg husker.` }; }
    if (pm.op === 'list') { const o = memory.open(); return { ok: true, text: o.length ? 'Jeg husker:\n' + o.map((n, i) => `${i + 1}. ${n.text}`).join('\n') : 'Huskelisten er tom.' }; }
    if (pm.op === 'done') { const open = memory.open(); const n = Number.isInteger(pm.index) ? open[pm.index] : (memory.last() || open[0]); if (!n) return { ok: true, text: Number.isInteger(pm.index) ? `Det finnes ingen ting nummer ${pm.index + 1} på huskelisten.` : 'Ingenting å krysse av.' }; memory.done(n); return { ok: true, text: `Krysset av: ${n.text}. Bra jobba!` }; }
    if (pm.op === 'snooze') { const n = memory.last() || memory.open()[0]; if (!n) return { ok: true, text: 'Greit.' }; memory.snooze(n, 3 * 3600e3); return { ok: true, text: cfg.proactive ? 'Greit, jeg spør igjen senere.' : 'Greit, den blir liggende på huskelisten.' }; }
    if (pm.op === 'clear') { memory.clear(); return { ok: true, text: 'Huskelisten er tømt.' }; }
  }
  if (/^(\/)?(oppdater( nå)?|se etter oppdatering(er)?|sjekk oppdatering(er)?|update)$/.test(tl)) return doUpdate();
  { const vm = /^(?:bytt|skift|bruk)\s+(?:stemme\s+(?:til\s+)?)?(finn|pernille|iselin)$/.exec(tl) || /^(?:bytt|skift)\s+stemme\s+til\s+(finn|pernille|iselin)$/.exec(tl); if (vm) { cfg.voice = vm[1]; saveCfg(); pushCfg(); return { ok: true, speak: true, text: `Greit, nå snakker ${vm[1][0].toUpperCase() + vm[1].slice(1)}.` }; } }
  { const cm = /^(?:slå|skru)\s+(på|av)\s+(?:avrundede\s+)?(?:skjerm)?hjørner$|^(?:avrundede\s+)?(?:skjerm)?hjørner\s+(på|av)$/.exec(tl); if (cm) { cfg.corners = (cm[1] || cm[2]) === 'på'; saveCfg(); applyCorners(); return { ok: true, text: cfg.corners ? 'Avrundede nedre skjermhjørner er på.' : 'Avrundede skjermhjørner er av.' }; } }
  if (/^(\/)?kopier feillogg$/.test(tl)) { const n = copyUpdateLog(); return { ok: true, text: `Feillogg kopiert (${n} tegn).` }; }
  if (/^(\/)?(versjon|hvilken versjon)$/.test(tl)) return { ok: true, text: 'Notch v' + app.getVersion() + (updater ? ' · ' + describe(updater.snapshot()) : '') };
  if (/^(\/)?(avslutt notch|avslutt appen|lukk notch|slå av notch|quit notch)$/.test(tl)) { setTimeout(() => app.quit(), 600); return { ok: true, text: 'Avslutter Notch. Start den igjen fra Start-menyen.' }; }
  if (/^(\/)?(start notch på nytt|restart notch|start på nytt|omstart)$/.test(tl)) { setTimeout(() => { app.relaunch(); app.quit(); }, 600); return { ok: true, text: 'Starter Notch på nytt.' }; }
  if (/^(\/)?(innstillinger|settings|åpne innstillinger|åpne innstillinger for notch)$/.test(tl)) { openSettings(); return { ok: true, text: 'Åpner innstillinger.' }; }
  const intent = parse(text);
  if (!intent) return { ok: false, text: '' };
  // AI-always: AI gets the first look at everything except exact, safe commands (timer, volume) and the 'ask' fallback itself.
  if (cfg.aiMode !== 'hybrid' && cfg.aiEnabled && intent.type === 'app-guess') {   // unambiguous commands (app, url, timer, volume, search, file, time...) run directly; only guesses go to AI first
    try { const r = await P.ask(text, { quiet: true }); if (r && !(r.ok === false && (/ikke kontakt|Forstod ikke/.test(r.text || '')))) return r; log('ai-first gave nothing, using fixed command', intent.type); } catch (e) { log('ai-first failed', e.message); }
  }
  try { const res = await execute(intent, P, state); pushTimers(); return res; } catch (e) { log('exec error', e.message); return { ok: false, text: 'Noe gikk galt: ' + e.message }; }
}

// --- global key taps (uiohook). A "tap" = key pressed and released alone within 450 ms. ---
const KEYS = { 'left-ctrl': 'Ctrl', 'right-ctrl': 'CtrlRight', 'left-alt': 'Alt', 'right-alt': 'AltRight' };
function keyHook() {
  let uio;
  try { uio = require('uiohook-napi'); } catch (e) { log('uiohook unavailable', e.message); return false; }
  const { uIOhook, UiohookKey } = uio; hookRef = uIOhook; uioKeys = UiohookKey;
  const st = {}; let anyOther = false;
  const code = (name) => UiohookKey[KEYS[name]];
  uIOhook.on('keydown', (e) => {
    if (injecting || e.keycode === UiohookKey.F24) return;
    const watched = cfg.textKey && cfg.textKey !== 'none' && code(cfg.textKey) === e.keycode;
    if (watched) { if (!st[e.keycode]) st[e.keycode] = { at: Date.now(), other: false }; }
    else for (const k in st) st[k].other = true;
    // another watched key being down also cancels the tap of the first
    if (watched) for (const k in st) if (+k !== e.keycode) st[k].other = true;
  });
  uIOhook.on('mousedown', () => { for (const k in st) st[k].other = true; });
  uIOhook.on('keyup', (e) => {
    if (injecting || e.keycode === UiohookKey.F24) return;
    const s = st[e.keycode]; if (!s) return; delete st[e.keycode];
    if (s.other || Date.now() - s.at > 450) return;
    toggle();
  });
  uIOhook.start(); log('key hook started');
  app.on('will-quit', () => { try { uIOhook.stop(); } catch {} });
  return true;
}

function buildMenu() {
  return Menu.buildFromTemplate([
    { label: 'Åpne', click: () => setOpen(true) },
    { label: 'Innstillinger…', click: openSettings },
    { label: 'Se etter oppdateringer', click: async () => { setOpen(true); const r = await doUpdate(); if (!r.updating && r.ok) utoast('Oppdatering', r.text); } },
    { label: 'Versjon ' + app.getVersion(), enabled: false },
    { type: 'separator' }, { label: 'Avslutt', click: () => app.quit() }]);
}

// After an update the installer starts the new version while the old one may still be shutting down: wait for the lock instead of quitting.
const lockP = new Promise((res) => { if (TEST || app.requestSingleInstanceLock()) return res(); let n = 0; const iv = setInterval(() => { if (app.requestSingleInstanceLock()) { clearInterval(iv); res(); } else if (++n > 24) { clearInterval(iv); app.exit(0); } }, 500); });
app.on('second-instance', () => { if (win) setOpen(true); });

Promise.all([app.whenReady(), lockP]).then(() => {
  cfgPath = path.join(app.getPath('userData'), 'config.json'); loadCfg();
  require('./notes').init(app.getPath('userData'));
  require('./cmdhistory').init(app.getPath('userData'));
  try { session.defaultSession.setDisplayMediaRequestHandler((req, cb) => { desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1, height: 1 } }).then((src) => cb({ video: src[0], audio: 'loopback' })).catch(() => cb({})); }); } catch (e) { log('displaymedia', e.message); }
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'media'));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => perm === 'media');
  createWindow();
  updater = new Updater({ autoUpdater: require('electron-updater').autoUpdater, currentVersion: app.getVersion(), isPackaged: app.isPackaged && !TEST, log });
  updater.on('state', (s) => {
    if (settingsWin && !settingsWin.isDestroyed()) settingsWin.webContents.send('update-state', s);
    if (s.state === 'ready') {
      if (fallbackBusy) return;
      if (cfg.autoInstall && cfg.autoUpdate) { notify('Oppdatering klar', `v${s.next} installeres om 12 sek. Skriv «senere» for å vente.`); clearTimeout(autoTimer); autoTimer = setTimeout(() => { autoTimer = null; if (cfg.autoUpdate && cfg.autoInstall) fallbackUpdate(); }, 12000); }
      else notify('Oppdatering klar', `v${s.next}. Skriv «oppdater» for å installere.`);
    }
  });
  ipcMain.handle('cmd', async (_e, text) => { const t0 = Date.now(); const r = await handle(text); log('cmd total', (Date.now() - t0) + 'ms', 'len', String(text || '').length); return r; });
  ipcMain.on('close', () => setOpen(false));
  ipcMain.on('nook:open', (e, tab) => { if (e.sender === win.webContents && open) setOpen(false, true, ['tray','apps','tim','cam','note'].includes(tab) ? tab : null); });
  ipcMain.on('interactive', (_e, v) => { try { win.setIgnoreMouseEvents(!v, { forward: true }); } catch {} });
  ipcMain.on('open', () => { if (!open) setOpen(true); });
  ipcMain.handle('update:avail', () => updActive || (updAvail ? { phase: 'available', to: updAvail, from: app.getVersion() } : null));
  ipcMain.handle('update:run', () => fallbackUpdate());
  setTimeout(checkAvail, 20000); setInterval(checkAvail, 30 * 60e3);
  ipcMain.handle('settings:eyes-test', () => { if (!win) return; cfg.look = require('./look').sanitizeLook(Object.assign({}, cfg.look, { eyes: 1 })); win.webContents.send('look', cfg.look); win.webContents.send('idlepreview'); let n = 0; const iv = setInterval(() => { if (!win || win.isDestroyed() || ++n > 75) return clearInterval(iv); const t = n / 12; win.webContents.send('pointer', { x: 350 + Math.cos(t) * 330, y: 40 + Math.abs(Math.sin(t * .8)) * 300 }); }, 40); log('eyes test, look', JSON.stringify({ eyes: cfg.look.eyes, es: cfg.look.es, ec: cfg.look.ec })); return { text: 'Øynene skal nå se rundt i tre sekunder. Ser du dem ikke i notchen? Slå på «Øyne» og trykk igjen.' }; });
  ipcMain.handle('settings:log', () => { const rd = (n) => { try { return fs.readFileSync(path.join(app.getPath('userData'), n), 'utf8').split('\n').slice(-40).join('\n'); } catch { return ''; } }; return rd('log.txt') + '\n--- update.log ---\n' + rd('update.log'); });
  ipcMain.handle('settings:local-install', async () => {
    if (localBusy) return { ok: false, text: 'Holder allerede på…' }; localBusy = true;
    const prog = (t) => { if (settingsWin && !settingsWin.isDestroyed()) settingsWin.webContents.send('local-progress', t); };
    try { const model = await localLlm.install(prog); cfg.localModel = model; saveCfg(); require('./ai').setLocal(model); return { ok: true, text: 'Ferdig! Enkle kommandoer kjører nå lokalt (' + model + '), vanskelige spørsmål går til den store modellen.' }; }
    catch (e) { log('local install failed', e.message); return { ok: false, text: 'Feilet: ' + e.message }; } finally { localBusy = false; }
  });
  ipcMain.handle('settings:local-off', () => { cfg.localModel = ''; saveCfg(); require('./ai').setLocal(null); return { ok: true }; });
  ipcMain.handle('suggest', (_e, q) => {
    q = String(q || '').toLowerCase().trim(); if (!q) return [];
    const cmds = require('./commands'); const all = [...(() => { const seen = new Set(); return Object.entries(cmds.APPS).filter(([k, v]) => !seen.has(v) && seen.add(v)).map(([k]) => 'åpne ' + k); })(), ...Object.keys(cmds.SITES || {}).map(s => 'gå til ' + s),
      'neste låt', 'forrige låt', 'pause musikken', 'hva spilles', 'sangtekst',
      'timer 10 min', 'timer 25 min', 'nook', 'nook tray', 'nook apper', 'nook timere', 'nook speil', 'nook notater', 'volum 30', 'volum 60', 'skru opp', 'skru ned', 'demp', 'hva er klokka', 'hvilken dag er det', 'vær', 'fokus 25', 'dagen min', 'huskeliste', 'notater', 'utklippstavle', 'terning', 'kast mynt', 'oppdater', 'versjon', 'innstillinger', 'hva er på skjermen', 'lekser: ', 'oversett til engelsk', '5 km til miles', 'finn filen ', 'søk etter ', 'ta skjermbilde'];
    const past = require('./cmdhistory').get().slice(-5);
    const hist = [...past, ...(history || []).filter(h => h.role === 'user').map(h => h.content)].slice(-5);
    const uniq = [...new Set([...hist, ...all])]; const starts = uniq.filter(x => x.toLowerCase().startsWith(q) && x.toLowerCase() !== q); const incl = uniq.filter(x => !x.toLowerCase().startsWith(q) && x.toLowerCase().includes(q));
    return [...starts, ...incl].slice(0, 4);
  });
  ipcMain.on('raise', () => top());
  ipcMain.handle('lyrics', (_e, a) => require('./lyrics').get(a, log));
  ipcMain.handle('weather', () => require('./weather').get().catch(() => null));
  ipcMain.handle('apps:add', (_e, name) => { cfg.customApps = require('./apps').addApp(cfg.customApps, name); saveCfg(); pushCfg(); return cfg.customApps; });
  ipcMain.handle('apps:del', (_e, name) => { cfg.customApps = require('./apps').delApp(cfg.customApps, name); saveCfg(); pushCfg(); return cfg.customApps; });
  ipcMain.handle('timers:cancel', async (_e, id) => {
    if (!Number.isFinite(id)) return { ok: false, text: 'Ugyldig timer.' };
    const r = await execute({ type: 'timer-cancel', id }, P, state); pushTimers(); return r;
  });
  ipcMain.handle('history:get', () => require('./cmdhistory').get());
  ipcMain.handle('history:add', (_e, t) => require('./cmdhistory').add(t));
  ipcMain.handle('notes:get', () => require('./notes').get());
  ipcMain.handle('notes:set', (_e, t) => require('./notes').set(t));
  ipcMain.handle('tray:list', () => trayItems);
  ipcMain.handle('tray:add', async () => { const { dialog } = require('electron'); const r = await dialog.showOpenDialog({ properties: ['openFile', 'multiSelections'] }); if (!r.canceled) for (const f of r.filePaths) trayPush({ kind: 'file', v: f, name: path.basename(f) }); return trayItems; });
  ipcMain.on('tray:remove', (e, id) => {
    if (e.sender !== win.webContents || !Number.isSafeInteger(id)) return;
    const i = trayItems.findIndex(item => item.id === id);
    if (i < 0) return;
    trayItems.splice(i, 1); win.webContents.send('tray', trayItems);
  });
  ipcMain.on('tray:copy', (e, id) => { if (e.sender !== win.webContents) return; const it = trayItems.find(item => item.id === id); if (it && it.kind === 'text') clipboard.writeText(it.v); });
  ipcMain.on('tray:drag', async (e, id) => { if (e.sender !== win.webContents) return; const it = trayItems.find(item => item.id === id); if (!it || it.kind !== 'file' || !fs.existsSync(it.v)) return; try { const icon = await app.getFileIcon(it.v); e.sender.startDrag({ file: it.v, icon }); } catch {} });
  ipcMain.on('full:open', () => openFull()); ipcMain.on('full:close', () => { try { fullWin && fullWin.close(); } catch {} });
  ipcMain.on('media:cmd', (_e, c) => media && media.cmd(c));
  startMedia();
  if (cfg.localModel) require('./ai').setLocal(cfg.localModel);
  try { globalShortcut.register('Control+Alt+L', () => { fullWin && !fullWin.isDestroyed() ? fullWin.close() : openFull(); }); } catch {}
  try { globalShortcut.register('Control+Alt+X', () => { pendingCtl = null; const s = control.stop(); log('EMERGENCY STOP', s); passiveSay(s ? 'Nødstopp: stoppet.' : 'Nødstopp: ingenting kjørte.'); }); } catch {}
  if (!clipTimer) clipTimer = setInterval(clipTick, 1200);
  memory = new Memory(path.join(app.getPath('userData'), 'memory.json')); if (!proTimer) proTimer = setInterval(proactiveTick, 60000);
  restoreTimers();
  if (!cfg.macApplied) { cfg.macApplied = 1; cfg.look = require('./look').sanitizeLook(Object.assign({}, cfg.look, MAC_LOOK)); saveCfg(); pushCfg(); log('applied macOS look'); }
  ipcMain.handle('tts:pieces', (_e, text) => tts.pieces(text));
  ipcMain.handle('tts:chunk', async (_e, text) => { const t0 = Date.now(); const r = await tts.synthChunk(text, cfg.voice, log); log('tts chunk', (Date.now() - t0) + 'ms', r ? 'ok' : 'fail'); return r ? { ok: true, audio: r.audio, words: r.words } : { ok: false }; });
  ipcMain.handle('tts', async (_e, text) => { const r = await tts.synth(text, cfg.voice, log); return r ? { ok: true, parts: r.parts, via: r.via } : { ok: false }; });
  ipcMain.on('perf', (_e, o) => { try { log('perf', JSON.stringify(o).slice(0, 200)); } catch {} });
  ipcMain.on('reveal', (_e, p) => { if (typeof p === 'string') shell.showItemInFolder(p); });
  ipcMain.on('openfile', (_e, p) => { if (typeof p !== 'string' || p.length > 520) return; if (/\.(bat|cmd|ps1|vbs|vbe|js|jse|wsf|hta|msi|scr|com|reg|lnk)$/i.test(p)) { log('openfile blocked', path.extname(p)); win && win.webContents.send('toast', { title: 'Blokkert', body: 'Av sikkerhetsgrunner åpner ikke Notch skript og installasjonsfiler. Åpne den fra Utforsker i stedet.' }); return; } shell.openPath(p); });
  ipcMain.handle('settings:get', () => ({ cfg, version: app.getVersion(), update: updater.snapshot(), defaults: DEFAULTS }));
  ipcMain.handle('settings:set', (_e, patch) => {
    const prev = Object.assign({}, cfg);
    for (const k of Object.keys(DEFAULTS).concat(['startup'])) if (k !== 'look' && k in patch) cfg[k] = patch[k];
    cfg.quietFrom = Math.min(23, Math.max(0, parseInt(cfg.quietFrom, 10) || 0)); cfg.quietTo = Math.min(23, Math.max(0, parseInt(cfg.quietTo, 10) || 0)); if (!['calm', 'normal', 'often'].includes(cfg.proactiveLevel)) cfg.proactiveLevel = 'normal'; if (!['auto', 'spotify', 'windows'].includes(cfg.mediaSource)) cfg.mediaSource = 'auto';
    if (patch.look && typeof patch.look === 'object') { const L = Object.assign({}, DEFAULTS.look, cfg.look, patch.look); const num = (v, a, b, d) => Math.min(b, Math.max(a, Number(v) || d)); const col = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v : d;
      cfg.look = require('./look').sanitizeLook(L);
      const idleOnly = Object.keys(patch.look).length && Object.keys(patch.look).every(k => ['iw', 'ih', 'ir', 'ig', 'breathe', 'ishow', 'eyes', 'es', 'ec', 'ears'].includes(k));
      if (win && idleOnly) { win.webContents.send('look', cfg.look); win.webContents.send('idlepreview'); } else if (win) { win.webContents.send('look', cfg.look); if (!open) { open = true; holdDisplay(); place(); win.webContents.send('state', { open: true, speak: cfg.speak }); top(); } win.webContents.send('preview'); } }
    saveCfg(); applyCfg(prev); return cfg;
  });
  ipcMain.handle('settings:update', async () => { const r = await doUpdate(); return { text: r.text, snap: updater.snapshot() }; });
  ipcMain.handle('settings:tts-test', async () => { win.webContents.send('toast', { title: 'Notch', body: 'Hei! Slik høres jeg ut.', speak: true }); setOpen(true); return { ok: true }; });
  ipcMain.handle('settings:ai-test', async () => { const r = await ai.plan('si bare: ok'); return r.fail ? { ok: false, text: r.fail } : { ok: true, text: 'AI svarer (' + r.via + ').' }; });
  if (!TEST) {
    const ok = keyHook();
    if (cfg.autoUpdate) updater.start();
    globalShortcut.register('Control+Space', toggle);
    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, '..', 'assets', 'tray.png')));
    tray.setToolTip('Notch'); tray.setContextMenu(buildMenu()); tray.on('click', () => setOpen(true));
    if (!ok) log('key hook failed, Ctrl+Space only');
  } else require('./testrun').run({ trayPush, showPortal, openFull, getFull: () => fullWin, win, place, setOpen, handle, getOpen: () => open, screen, openSettings: () => { openSettings(); return settingsWin; } });
});
app.on('window-all-closed', () => { if (quitting) app.quit(); });
app.on('before-quit', () => { quitting = true; try { require('./zorder').stop(); } catch {} });
