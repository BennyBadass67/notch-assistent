'use strict';
// Update state machine around electron-updater. The autoUpdater is injected so it can be tested with a fake.
// Design rules (the user was burned by an updater that killed itself mid-install):
//  - never quit while a download is in progress; only quitAndInstall AFTER 'update-downloaded'
//  - before quitAndInstall: release hotkey hook, windows and shortcuts so nothing blocks the installer
//  - one-click per-user NSIS install (no admin, installer closes the old process itself), run after finish
//  - every failure is reported, never silent, and never leaves the app dead
const EventEmitter = require('events');

class Updater extends EventEmitter {
  constructor({ autoUpdater, currentVersion, beforeInstall, log, isPackaged = true, intervalMs = 4 * 3600e3 }) {
    super();
    this.u = autoUpdater; this.version = currentVersion; this.beforeInstall = beforeInstall || (() => {});
    this.log = log || (() => {}); this.isPackaged = isPackaged; this.intervalMs = intervalMs;
    this.state = 'idle'; // idle | checking | downloading | ready | error | uptodate
    this.info = null; this.progress = 0; this.error = null; this.timer = null; this.initial = null; this.installing = false;
    const u = this.u;
    u.autoDownload = true; u.allowPrerelease = false; u.allowDowngrade = false;
    u.autoInstallOnAppQuit = false; // Only the in-app flow may install and relaunch.
    u.on('checking-for-update', () => this._set('checking'));
    u.on('update-available', (i) => { this.info = i; this._set('downloading'); });
    u.on('update-not-available', (i) => { this.info = i; this._set('uptodate'); });
    u.on('download-progress', (p) => { this.progress = Math.round(p.percent || 0); this.emit('progress', this.progress); });
    u.on('update-downloaded', (i) => { this.info = i; this._set('ready'); });
    u.on('error', (e) => { this.error = (e && e.message) || String(e); this.log('updater error', this.error); this._set('error'); });
  }
  _set(s) { this.state = s; this.log('updater', s); this.emit('state', this.snapshot()); }
  snapshot() { return { state: this.state, current: this.version, next: this.info && this.info.version, progress: this.progress, error: this.error }; }

  async check({ manual = false } = {}) {
    if (!this.isPackaged) { this.error = 'Oppdatering virker bare i den installerte appen.'; this._set('error'); return this.snapshot(); }
    if (this.state === 'checking' || this.state === 'downloading') return this.snapshot();
    if (this.state === 'ready') return this.snapshot();
    this.error = null;
    try { await this.u.checkForUpdates(); } catch (e) { this.error = (e && e.message) || String(e); this._set('error'); }
    return this.snapshot();
  }
  start() { // auto: check shortly after launch and then periodically
    if (this.timer) return;
    this.initial = setTimeout(() => { this.initial = null; this.check(); }, 15000);
    if (this.initial.unref) this.initial.unref();
    this.timer = setInterval(() => this.check(), this.intervalMs); if (this.timer.unref) this.timer.unref();
  }
  stop() { clearInterval(this.timer); clearTimeout(this.initial); this.timer = this.initial = null; }

  installNow() {
    if (this.state !== 'ready') return false;
    if (this.installing) return true;
    this.installing = true;
    try { this.beforeInstall(); } catch (e) { this.log('beforeInstall failed', e.message); }
    // isSilent=true: no installer UI, forceRunAfter=true: relaunch the app when done
    setTimeout(() => { try { this.u.quitAndInstall(true, true); } catch (e) { this.installing = false; this.error = e.message; this._set('error'); } }, 300);
    return true;
  }
}
module.exports = { Updater };
