'use strict';
const { app, BrowserWindow, Tray, Menu, screen, ipcMain, globalShortcut, Notification, nativeImage, shell, session } = require('electron');
const path = require('path'), fs = require('fs');
const { parse, execute } = require('./commands');
const platform = require('./platform');
const ai = require('./ai');
const { Updater } = require('./updater');

const TEST = process.env.NOTCH_TEST === '1';
const W_COLLAPSED = 170, H_COLLAPSED = 26, W_OPEN = 620;
let win, settingsWin, tray, open = false, contentH = 120, hookRef, updater, autoTimer = null, quitting = false, globalFallback = false;
const state = { timers: [] };
const history = [];
let cfgPath;
const DEFAULTS = { showIdle: true, textKey: 'left-ctrl', voiceKey: 'right-ctrl', voiceEnabled: true, aiEnabled: true, autoUpdate: true, autoInstall: true, autoClose: true };
let cfg = Object.assign({}, DEFAULTS);

function log(...a) { try { fs.appendFileSync(path.join(app.getPath('userData'), 'log.txt'), new Date().toISOString() + ' ' + a.join(' ') + '\n'); } catch {} }
function loadCfg() { try { cfg = Object.assign({}, DEFAULTS, JSON.parse(fs.readFileSync(cfgPath, 'utf8'))); } catch {} }
function saveCfg() { try { fs.writeFileSync(cfgPath, JSON.stringify(cfg)); } catch {} }

// Flush against the physical top edge: display.bounds (NOT workArea) so top bars (MyDockFinder etc.) never push it down.
function place() {
  if (!win) return;
  const d = open ? screen.getDisplayNearestPoint(screen.getCursorScreenPoint()) : screen.getPrimaryDisplay();
  const w = open ? W_OPEN : W_COLLAPSED, h = open ? contentH : H_COLLAPSED;
  win.setBounds({ x: Math.round(d.bounds.x + (d.bounds.width - w) / 2), y: d.bounds.y, width: w, height: h });
}
function setOpen(v) {
  open = v;
  if (v) {
    win.setIgnoreMouseEvents(false); place(); win.show(); win.setAlwaysOnTop(true, 'screen-saver'); win.focus();
    win.webContents.send('state', { open: true });
  } else {
    win.webContents.send('state', { open: false });
    setTimeout(() => { if (!open) { win.setIgnoreMouseEvents(true, { forward: true }); place(); if (!cfg.showIdle) win.hide(); } }, 180);
  }
}
const toggle = () => setOpen(!open);
function startVoice() {
  if (!cfg.voiceEnabled) { setOpen(true); win.webContents.send('toast', { title: 'Stemme', body: 'Stemme er slått av i innstillinger.' }); return; }
  if (!open) setOpen(true);
  setTimeout(() => win.webContents.send('voice-start'), 120);
}

function notify(title, body) {
  try { new Notification({ title, body, silent: false }).show(); } catch {}
  shell.beep();
  if (win) { setOpen(true); win.webContents.send('toast', { title, body }); }
}

function createWindow() {
  win = new BrowserWindow({
    width: W_COLLAPSED, height: H_COLLAPSED, x: 0, y: 0, frame: false, transparent: true, resizable: false, movable: false,
    skipTaskbar: true, alwaysOnTop: true, hasShadow: false, show: false, focusable: true, thickFrame: false, fullscreenable: false,
    backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  win.once('ready-to-show', () => { place(); if (cfg.showIdle || TEST) win.showInactive(); win.setIgnoreMouseEvents(!TEST, { forward: true }); });
  win.on('blur', () => { if (open && !TEST && !recording) setOpen(false); });
  screen.on('display-metrics-changed', place); screen.on('display-added', place); screen.on('display-removed', place);
}
let recording = false;

function openSettings() {
  if (settingsWin && !settingsWin.isDestroyed()) { settingsWin.show(); settingsWin.focus(); return; }
  settingsWin = new BrowserWindow({ width: 540, height: 720, title: 'Notch innstillinger', backgroundColor: '#0b0b0d', autoHideMenuBar: true, show: false,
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
  if (prev && prev.showIdle !== cfg.showIdle && !open) { cfg.showIdle ? win.showInactive() : win.hide(); }
  if (updater) { cfg.autoUpdate ? updater.start() : updater.stop(); }
  if (tray) tray.setContextMenu(buildMenu());
}

const P = Object.assign({}, platform, { notify, ask: async (t) => {
  if (!cfg.aiEnabled) return { ok: false, text: 'AI er slått av i innstillinger. Faste kommandoer virker fortsatt.' };
  const r = await ai.plan(t, history);
  if (r.fail) return { ok: false, text: r.fail };
  if (r.intent.type === 'ask') return { ok: false, text: 'Forstod ikke.' };
  history.push({ role: 'user', content: t }); history.push({ role: 'assistant', content: JSON.stringify(r.intent.type === 'say' ? { action: 'say', text: r.intent.text } : { done: r.intent.type }) });
  if (history.length > 12) history.splice(0, history.length - 12);
  return execute(r.intent, P, state);
} });

const HELP = 'Prøv:\n• åpne chrome / åpne youtube / gå til vg.no\n• volum 30 · skru opp · demp\n• timer 10 min · minn meg på å spise om 20 min\n• finn filen lekser · hva er klokka\n• søk etter … · 12 ganger 7\n• hvilket som helst spørsmål eller ønske (AI)\n• oppdater · versjon · innstillinger\nVenstre Ctrl åpner/lukker, høyre Ctrl = stemme.';
function describe(s) {
  return ({ idle: 'ikke sjekket ennå', checking: 'sjekker…', uptodate: 'du har siste versjon', downloading: `laster ned v${s.next || ''} (${s.progress}%)`, ready: `v${s.next} er klar`, error: 'feil: ' + s.error })[s.state] || s.state;
}
async function doUpdate() {
  if (updater.state === 'ready') { updater.installNow(); return { ok: true, text: `Installerer v${updater.info.version} og starter på nytt om et øyeblikk…` }; }
  const s = await updater.check({ manual: true });
  if (s.state === 'error') return { ok: false, text: 'Kunne ikke sjekke: ' + s.error };
  if (s.state === 'downloading' || s.state === 'checking') {
    await new Promise(r => { const t = setTimeout(r, 8000); const f = () => { if (updater.state !== 'checking') { clearTimeout(t); updater.off('state', f); r(); } }; updater.on('state', f); });
  }
  const n = updater.snapshot();
  if (n.state === 'uptodate') return { ok: true, text: `Du har siste versjon (v${n.current}).` };
  if (n.state === 'downloading') return { ok: true, text: `Fant v${n.next}, laster ned (${n.progress}%). Skriv «oppdater» igjen for å installere når den er klar.` };
  if (n.state === 'ready') { updater.installNow(); return { ok: true, text: `Installerer v${n.next} og starter på nytt…` }; }
  return { ok: n.state !== 'error', text: describe(n) };
}

async function handle(text) {
  text = String(text || '').trim();
  if (text === '/hjelp' || text === '/help' || text.toLowerCase() === 'hjelp') return { ok: true, text: HELP };
  const tl = text.toLowerCase().replace(/[.!?]+$/, '');
  if (/^(\/)?(oppdater( nå)?|se etter oppdatering(er)?|sjekk oppdatering(er)?|update)$/.test(tl)) return doUpdate();
  if (/^(\/)?(versjon|hvilken versjon)$/.test(tl)) return { ok: true, text: 'Notch v' + app.getVersion() + (updater ? ' · ' + describe(updater.snapshot()) : '') };
  if (/^(\/)?(innstillinger|settings|åpne innstillinger|åpne innstillinger for notch)$/.test(tl)) { openSettings(); return { ok: true, text: 'Åpner innstillinger.' }; }
  if (tl === 'senere' && autoTimer) { clearTimeout(autoTimer); autoTimer = null; return { ok: true, text: 'Greit, oppdateringen installeres neste gang du lukker appen.' }; }
  const intent = parse(text);
  if (!intent) return { ok: false, text: '' };
  try { return await execute(intent, P, state); } catch (e) { log('exec error', e.message); return { ok: false, text: 'Noe gikk galt: ' + e.message }; }
}

// --- global key taps (uiohook). A "tap" = key pressed and released alone within 450 ms. ---
const KEYS = { 'left-ctrl': 'Ctrl', 'right-ctrl': 'CtrlRight', 'left-alt': 'Alt', 'right-alt': 'AltRight' };
function keyHook() {
  let uio;
  try { uio = require('uiohook-napi'); } catch (e) { log('uiohook unavailable', e.message); return false; }
  const { uIOhook, UiohookKey } = uio; hookRef = uIOhook;
  const st = {}; let anyOther = false;
  const code = (name) => UiohookKey[KEYS[name]];
  uIOhook.on('keydown', (e) => {
    const watched = [cfg.textKey, cfg.voiceKey].some(n => n && n !== 'none' && code(n) === e.keycode);
    if (watched) { if (!st[e.keycode]) st[e.keycode] = { at: Date.now(), other: false }; }
    else for (const k in st) st[k].other = true;
    // another watched key being down also cancels the tap of the first
    if (watched) for (const k in st) if (+k !== e.keycode) st[k].other = true;
  });
  uIOhook.on('mousedown', () => { for (const k in st) st[k].other = true; });
  uIOhook.on('keyup', (e) => {
    const s = st[e.keycode]; if (!s) return; delete st[e.keycode];
    if (s.other || Date.now() - s.at > 450) return;
    if (cfg.textKey !== 'none' && code(cfg.textKey) === e.keycode) toggle();
    else if (cfg.voiceKey !== 'none' && code(cfg.voiceKey) === e.keycode) startVoice();
  });
  uIOhook.start(); log('key hook started');
  app.on('will-quit', () => { try { uIOhook.stop(); } catch {} });
  return true;
}

function buildMenu() {
  return Menu.buildFromTemplate([
    { label: 'Åpne', click: () => setOpen(true) },
    { label: 'Innstillinger…', click: openSettings },
    { label: 'Se etter oppdateringer', click: async () => { setOpen(true); const r = await doUpdate(); win.webContents.send('toast', { title: 'Oppdatering', body: r.text }); } },
    { label: 'Versjon ' + app.getVersion(), enabled: false },
    { type: 'separator' }, { label: 'Avslutt', click: () => app.quit() }]);
}

if (!TEST && !app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) setOpen(true); });

app.whenReady().then(() => {
  cfgPath = path.join(app.getPath('userData'), 'config.json'); loadCfg();
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'media'));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => perm === 'media');
  createWindow();
  updater = new Updater({ autoUpdater: require('electron-updater').autoUpdater, currentVersion: app.getVersion(), isPackaged: app.isPackaged && !TEST, log,
    beforeInstall: () => { quitting = true; try { hookRef && hookRef.stop(); } catch {} try { globalShortcut.unregisterAll(); } catch {} try { tray && tray.destroy(); } catch {} try { settingsWin && settingsWin.destroy(); } catch {} try { win && win.destroy(); } catch {} } });
  updater.on('state', (s) => {
    if (settingsWin && !settingsWin.isDestroyed()) settingsWin.webContents.send('update-state', s);
    if (s.state === 'ready') {
      if (cfg.autoInstall) { notify('Oppdatering klar', `v${s.next} installeres om 12 sek. Skriv «senere» for å vente.`); clearTimeout(autoTimer); autoTimer = setTimeout(() => updater.installNow(), 12000); }
      else notify('Oppdatering klar', `v${s.next}. Skriv «oppdater» for å installere.`);
    }
  });
  ipcMain.handle('cmd', (_e, text) => handle(text));
  ipcMain.on('size', (_e, h) => { contentH = Math.max(60, Math.min(520, Math.ceil(h))); if (open) place(); });
  ipcMain.on('close', () => setOpen(false));
  ipcMain.on('recording', (_e, v) => { recording = !!v; });
  ipcMain.on('reveal', (_e, p) => { if (typeof p === 'string') shell.showItemInFolder(p); });
  ipcMain.on('openfile', (_e, p) => { if (typeof p === 'string') shell.openPath(p); });
  ipcMain.handle('transcribe', async (_e, buf) => { try { return { ok: true, text: await ai.transcribe(Buffer.from(buf)) }; } catch (e) { log('stt error', e.message); return { ok: false, text: '' }; } });
  ipcMain.handle('settings:get', () => ({ cfg, version: app.getVersion(), update: updater.snapshot(), defaults: DEFAULTS }));
  ipcMain.handle('settings:set', (_e, patch) => {
    const prev = Object.assign({}, cfg);
    for (const k of Object.keys(DEFAULTS).concat(['startup'])) if (k in patch) cfg[k] = patch[k];
    if (cfg.textKey === cfg.voiceKey && cfg.textKey !== 'none') cfg.voiceKey = 'none';
    saveCfg(); applyCfg(prev); return cfg;
  });
  ipcMain.handle('settings:update', async () => { const r = await doUpdate(); return { text: r.text, snap: updater.snapshot() }; });
  ipcMain.handle('settings:ai-test', async () => { const r = await ai.plan('si bare: ok'); return r.fail ? { ok: false, text: r.fail } : { ok: true, text: 'AI svarer (' + r.via + ').' }; });
  if (!TEST) {
    const ok = keyHook();
    if (cfg.autoUpdate) updater.start();
    globalShortcut.register('Control+Space', toggle);
    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, '..', 'assets', 'tray.png')));
    tray.setToolTip('Notch'); tray.setContextMenu(buildMenu()); tray.on('click', () => setOpen(true));
    if (!ok) log('key hook failed, Ctrl+Space only');
  } else require('./testrun').run({ win, place, setOpen, handle, getOpen: () => open, screen, openSettings: () => { openSettings(); return settingsWin; } });
});
app.on('window-all-closed', () => { if (quitting) app.quit(); });
app.on('before-quit', () => { quitting = true; });
