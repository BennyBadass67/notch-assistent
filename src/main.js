'use strict';
const { app, BrowserWindow, Tray, Menu, screen, ipcMain, globalShortcut, Notification, nativeImage, shell } = require('electron');
const path = require('path'), fs = require('fs');
const { parse, execute } = require('./commands');
const platform = require('./platform');
const { ask } = require('./ai');
const { Updater } = require('./updater');
let hookRef, updater, uio, autoTimer = null, quitting = false;
function log(...a) { try { fs.appendFileSync(path.join(app.getPath('userData'), 'log.txt'), new Date().toISOString() + ' ' + a.join(' ') + '\n'); } catch {} }

const TEST = process.env.NOTCH_TEST === '1';
const W_COLLAPSED = 170, H_COLLAPSED = 26, W_OPEN = 620;
let win, tray, open = false, contentH = 120;
const state = { timers: [] };
let cfgPath, cfg = { showIdle: true, cfAccount: '', cfToken: '' };

function loadCfg() { try { cfg = Object.assign(cfg, JSON.parse(fs.readFileSync(cfgPath, 'utf8'))); } catch {} }
function saveCfg() { try { fs.writeFileSync(cfgPath, JSON.stringify(cfg)); } catch {} }

function targetDisplay() { return screen.getDisplayNearestPoint(screen.getCursorScreenPoint()); }

// Flush against the physical top edge: use display.bounds (NOT workArea) so top bars (MyDockFinder etc.) do not push it down.
function place() {
  if (!win) return;
  const d = open ? targetDisplay() : screen.getPrimaryDisplay();
  const w = open ? W_OPEN : W_COLLAPSED, h = open ? contentH : H_COLLAPSED;
  const x = Math.round(d.bounds.x + (d.bounds.width - w) / 2), y = d.bounds.y;
  win.setBounds({ x, y, width: w, height: h });
}

function setOpen(v) {
  open = v;
  if (v) {
    win.setIgnoreMouseEvents(false);
    place();
    win.show(); win.setAlwaysOnTop(true, 'screen-saver'); win.focus();
    win.webContents.send('state', { open: true });
  } else {
    win.webContents.send('state', { open: false });
    setTimeout(() => { if (!open) { win.setIgnoreMouseEvents(true, { forward: true }); place(); if (!cfg.showIdle) win.hide(); } }, 180);
  }
}
const toggle = () => setOpen(!open);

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
  win.setVisibleOnAllWorkspaces(true);
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  win.once('ready-to-show', () => { place(); if (cfg.showIdle || TEST) win.showInactive(); win.setIgnoreMouseEvents(!TEST, { forward: true }); });
  win.on('blur', () => { if (open && !TEST) setOpen(false); });
  screen.on('display-metrics-changed', place);
  screen.on('display-added', place); screen.on('display-removed', place);
}

const P = Object.assign({}, platform, { notify, ask: (t) => ask(t, cfg) });

async function handle(text) {
  text = String(text || '').trim();
  if (text.startsWith('/cf ')) {
    const [, a, t] = text.split(/\s+/); if (a && t) { cfg.cfAccount = a; cfg.cfToken = t; saveCfg(); return { ok: true, text: 'Cloudflare lagret lokalt på denne PC-en.' }; }
    return { ok: false, text: 'Bruk: /cf KONTO-ID TOKEN' };
  }
  if (text === '/hjelp' || text === '/help' || text === 'hjelp') return { ok: true, text: HELP };
  const tl = text.toLowerCase().replace(/[.!?]+$/, '');
  if (/^(\/)?(oppdater( nå)?|se etter oppdatering(er)?|sjekk oppdatering(er)?|update)$/.test(tl)) return doUpdate();
  if (/^(\/)?(versjon|hvilken versjon|om)$/.test(tl)) return { ok: true, text: 'Notch v' + app.getVersion() + (updater ? ' · ' + describe(updater.snapshot()) : '') };
  if (tl === 'senere' && autoTimer) { clearTimeout(autoTimer); autoTimer = null; return { ok: true, text: 'Greit, oppdateringen installeres neste gang du lukker appen.' }; }
  const intent = parse(text);
  if (!intent) return { ok: false, text: '' };
  try { return await execute(intent, P, state); } catch (e) { return { ok: false, text: 'Noe gikk galt: ' + e.message }; }
}
function describe(s) {
  return ({ idle: 'ikke sjekket ennå', checking: 'sjekker…', uptodate: 'du har siste versjon', downloading: `laster ned v${s.next || ''} (${s.progress}%)`, ready: `v${s.next} er klar`, error: 'feil: ' + s.error })[s.state] || s.state;
}
async function doUpdate() {
  if (updater.state === 'ready') { updater.installNow(); return { ok: true, text: `Installerer v${updater.info.version} og starter på nytt om et øyeblikk…` }; }
  const s = await updater.check({ manual: true });
  if (s.state === 'error') return { ok: false, text: 'Kunne ikke sjekke: ' + s.error };
  if (s.state === 'downloading' || s.state === 'checking') {
    // wait briefly for the first verdict so the answer is useful
    await new Promise(r => { const t = setTimeout(r, 8000); const f = () => { if (updater.state !== 'checking') { clearTimeout(t); updater.off('state', f); r(); } }; updater.on('state', f); });
  }
  const n = updater.snapshot();
  if (n.state === 'uptodate') return { ok: true, text: `Du har siste versjon (v${n.current}).` };
  if (n.state === 'downloading') return { ok: true, text: `Fant v${n.next}, laster ned (${n.progress}%). Jeg sier fra når den er klar. Skriv «oppdater» igjen for å installere.` };
  if (n.state === 'ready') { updater.installNow(); return { ok: true, text: `Installerer v${n.next} og starter på nytt…` }; }
  return { ok: n.state !== 'error', text: describe(n) };
}
const HELP = 'Prøv:\n• åpne chrome / åpne youtube / gå til vg.no\n• volum 30 · skru opp · demp\n• timer 10 min · minn meg på å spise om 20 min\n• finn filen lekser · hva er klokka\n• søk etter … · 12 ganger 7\noppdater · versjon\nVenstre Ctrl åpner/lukker.';

function ctrlHook() {
  let uio;
  try { uio = require('uiohook-napi'); } catch (e) { console.error('uiohook unavailable', e.message); return false; }
  const { uIOhook, UiohookKey } = uio; hookRef = uIOhook;
  let down = false, other = false, at = 0;
  uIOhook.on('keydown', (e) => {
    if (e.keycode === UiohookKey.Ctrl) { if (!down) { down = true; other = false; at = Date.now(); } } else other = true;
  });
  uIOhook.on('mousedown', () => { other = true; });
  uIOhook.on('keyup', (e) => {
    if (e.keycode === UiohookKey.Ctrl && down) { down = false; if (!other && Date.now() - at < 450) toggle(); }
  });
  uIOhook.start();
  app.on('will-quit', () => { try { uIOhook.stop(); } catch {} });
  return true;
}

if (!TEST && !app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) setOpen(true); });

app.whenReady().then(() => {
  cfgPath = path.join(app.getPath('userData'), 'config.json'); loadCfg();
  createWindow();
  updater = new Updater({ autoUpdater: require('electron-updater').autoUpdater, currentVersion: app.getVersion(), isPackaged: app.isPackaged && !TEST, log,
    beforeInstall: () => { quitting = true; try { hookRef && hookRef.stop(); } catch {} try { globalShortcut.unregisterAll(); } catch {} try { tray && tray.destroy(); } catch {} try { win && win.destroy(); } catch {} } });
  updater.on('state', (s) => {
    if (s.state === 'ready') {
      notify('Oppdatering klar', `v${s.next} installeres om 12 sek. Skriv «senere» for å vente.`);
      clearTimeout(autoTimer); autoTimer = setTimeout(() => updater.installNow(), 12000);
    }
  });
  ipcMain.handle('cmd', (_e, text) => handle(text));
  ipcMain.on('size', (_e, h) => { contentH = Math.max(60, Math.min(520, Math.ceil(h))); if (open) place(); });
  ipcMain.on('close', () => setOpen(false));
  ipcMain.on('reveal', (_e, p) => { if (typeof p === 'string') shell.showItemInFolder(p); });
  ipcMain.on('openfile', (_e, p) => { if (typeof p === 'string') shell.openPath(p); });
  ipcMain.handle('timers', () => state.timers.length);
  if (!TEST) {
    const ok = ctrlHook(); updater.start();
    globalShortcut.register('Control+Space', toggle); // fallback
    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, '..', 'assets', 'tray.png')));
    tray.setToolTip('Notch');
    const menu = () => Menu.buildFromTemplate([
      { label: 'Åpne (venstre Ctrl)', click: () => setOpen(true) },
      { label: 'Vis notch hele tiden', type: 'checkbox', checked: cfg.showIdle, click: (i) => { cfg.showIdle = i.checked; saveCfg(); i.checked ? win.showInactive() : win.hide(); } },
      { label: 'Start med Windows', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin, click: (i) => app.setLoginItemSettings({ openAtLogin: i.checked }) },
      { label: 'Se etter oppdateringer', click: async () => { setOpen(true); const r = await doUpdate(); win.webContents.send('toast', { title: 'Oppdatering', body: r.text }); } },
      { label: 'Versjon ' + app.getVersion(), enabled: false },
      { type: 'separator' }, { label: 'Avslutt', click: () => app.quit() }]);
    tray.setContextMenu(menu());
    if (!ok) console.error('Venstre Ctrl-hook feilet, bruker Ctrl+Space');
  } else require('./testrun').run({ win, place, setOpen, handle, getOpen: () => open, screen });
});
app.on('window-all-closed', () => { if (quitting) app.quit(); });
app.on('before-quit', () => { quitting = true; });
