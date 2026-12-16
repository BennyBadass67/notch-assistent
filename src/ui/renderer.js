const $ = (id) => document.getElementById(id);
const isl = $('island'), inp = $('inp'), out = $('out'), content = $('content');
let isOpen = false, speaking = false, closeT = null, hover = false, audio = null, timers = [], speakOn = true;
const hist = []; let hi = -1, historyDraft = null;
window.notch.historyGet?.().then((saved) => { if (!hist.length && Array.isArray(saved)) hist.push(...saved.slice(-50)); }).catch(() => {});
let commandView = 0, suggestionView = 0, keyboardNook = false;

// --- sizing: island size is driven by CSS vars and animated with transform-friendly spring easing ---
let look = { eyes: 1, es: 16, ec: '#ffffff', ears: 1, iw: 170, ih: 30, ir: 15, ig: 0, breathe: 1, ishow: 'none', snd: 0, c1: '#5aa0ff', c2: '#b36bff', c3: '#ff6ab0', glow: 100, radius: 32, fs: 20, bg: 'black', width: 620 };
const FONTS = { system: '"Segoe UI Variable Display","Segoe UI Variable Text","Segoe UI",system-ui,sans-serif', rounded: '"Segoe UI Variable Display","Nirmala UI","Trebuchet MS","Segoe UI",sans-serif', mono: 'Consolas,"Cascadia Mono",monospace', serif: 'Georgia,"Times New Roman",serif' };
const BGS = { black: ['#000', '#08080b'], graphite: ['#0b0b0d', '#1a1a1f'], navy: ['#000', '#0a1226'], plum: ['#000', '#190a22'], forest: ['#000', '#0a1c14'] };
function applyLook(l) { look = Object.assign(look, l); ['dark', 'glass', 'light'].forEach((t) => isl.classList.toggle('theme-' + t, (look.theme || 'dark') === t)); const s = document.documentElement.style; s.setProperty('--c1', look.c1); s.setProperty('--c2', look.c2); s.setProperty('--c3', look.c3); s.setProperty('--c4', look.c3); s.setProperty('--sparkc', look.c2 + '99'); s.setProperty('--glow', look.glow / 100); s.setProperty('--fs', look.fs + 'px'); s.setProperty('--ig', (look.ig || 0) / 100); isl.classList.toggle('idle-aura', Number(look.ig) > 0); isl.classList.toggle('speech-aura', Number(look.glow) > 0); isl.classList.toggle('breathe', !!look.breathe); isl.classList.toggle('eyeson', !!look.eyes); isl.classList.toggle('noears', !look.ears); s.setProperty('--es', look.es || 16); s.setProperty('--ih', look.ih + 'px'); s.setProperty('--ec', look.ec || '#ffffff'); idleInfo(); s.setProperty('--sp', (look.speed || 100) / 100); s.setProperty('--tc', look.tc || '#fff'); s.setProperty('--op', (look.op || 100) / 100); s.setProperty('--ff', FONTS[look.font] || FONTS.system); s.setProperty('--cw', look.width + 'px'); const b = BGS[look.bg] || BGS.black; s.setProperty('--bg1', b[0]); s.setProperty('--bg2', b[1]); if (typeof layout === 'function') layout(); }
let idleInfoRequest = 0;
function idleInfo(d = new Date()) {
  const request = ++idleInfoRequest;
  const mode = look.ishow;
  const on = !isOpen && !isl.classList.contains('livemode') && mode && mode !== 'none';
  isl.classList.toggle('idleinfo', !!on); if (!on) return;
  let t = '';
  if (mode === 'clock') t = d.toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' });
  else if (mode === 'date') t = d.toLocaleDateString('nb-NO', { weekday: 'short', day: 'numeric', month: 'short' });
  else if (mode === 'clockdate') t = d.toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' }) + ' · ' + d.toLocaleDateString('nb-NO', { weekday: 'short', day: 'numeric', month: 'short' });
  else if (mode === 'battery') {
    // Do not show the previous timer or clock while the battery API responds.
    t = 'Batteri';
    navigator.getBattery?.().then(b => {
      if (request !== idleInfoRequest || !isl.classList.contains('idleinfo')) return;
      const value = Math.round(b.level * 100) + '%' + (b.charging ? ' ⚡' : '');
      const info = $('liveR'); if (info.textContent !== value) info.textContent = value;
    }).catch(() => {});
    if ($('liveR').dataset.mode === 'battery') return;
  } else if (mode === 'weather') { loadWx(); t = wx ? wx.temp + '°' : 'Vær'; }
  const icon = $('liveL'), info = $('liveR');
  const wk = mode === 'weather' && wx && Object.hasOwn(weatherLabels, wx.kind) ? wx.kind : '';
  if (icon.dataset.wx !== wk) { icon.dataset.wx = wk; icon.replaceChildren(); if (wk) icon.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16">' + WXI[wk] + '</svg>'; }
  icon.classList.toggle('wx', !!wk);
  const changed = info.textContent !== t || info.childElementCount !== 0;
  const modeChanged = info.dataset.mode !== mode;
  if (changed) info.textContent = t;
  if (modeChanged) info.dataset.mode = mode;
  if (changed || modeChanged) layout();
}
setInterval(() => { if (!document.hidden && !isOpen && look.ishow !== 'none' && !isl.classList.contains('livemode')) idleInfo(); }, 5000);
let actx = null;
function blip(f, d = .12, v = .05, f2) { if (!look.snd) return; try { actx = actx || new AudioContext(); const o = actx.createOscillator(), g = actx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f, actx.currentTime); if (f2) o.frequency.exponentialRampToValueAtTime(f2, actx.currentTime + d); g.gain.setValueAtTime(0, actx.currentTime); g.gain.linearRampToValueAtTime(v, actx.currentTime + .01); g.gain.exponentialRampToValueAtTime(.0001, actx.currentTime + d); o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + d + .02); } catch {} }
function pulse(cls, ms) { isl.classList.add(cls); clearTimeout(pulse[cls]); pulse[cls] = setTimeout(() => isl.classList.remove(cls), ms); }
let sizeWidth, sizeHeight, sizeRadius;
function setSize(w, h, r) {
  if (sizeWidth !== undefined && w !== sizeWidth) isl.classList.toggle('shrinkw', w < sizeWidth);
  if (sizeHeight !== undefined && h !== sizeHeight) isl.classList.toggle('shrinkh', h < sizeHeight);
  if (w !== sizeWidth) { sizeWidth = w; isl.style.setProperty('--w', w + 'px'); }
  if (h !== sizeHeight) { sizeHeight = h; isl.style.setProperty('--h', h + 'px'); }
  if (r !== sizeRadius) { sizeRadius = r; isl.style.setProperty('--r', r + 'px'); }
}
function layout() {
  const inert = !isOpen && !isl.classList.contains('mini') && !isl.classList.contains('wide');
  if (content.inert !== inert) content.inert = inert;
  if (isl.classList.contains('pop') && !isOpen) setSize(250, Math.max(40, look.ih + 8), 22);
  else if (isOpen) setSize(look.width, Math.min(430, content.offsetHeight), look.radius);
  else if (isl.classList.contains('sneak')) setSize(290, Math.min(120, content.offsetHeight + 6), 22);
  else if (isl.classList.contains('wide')) setSize(520, Math.min(280, content.offsetHeight + 4), 28);
  else if (isl.classList.contains('mini')) setSize(378, 190, 38);
  else if (isl.classList.contains('livemode')) setSize(isl.classList.contains('musiclive') ? Math.max(250, look.iw + 90) : 236, Math.max(32, look.ih), Math.max(look.ir, 14));
  else if (isl.classList.contains('idleinfo') && look.ishow === 'clockdate') setSize(Math.max(look.iw, 196), Math.max(look.ih, 30), look.ir);
  else setSize(look.iw + (isl.classList.contains('peek') ? 16 : 0), look.ih + (isl.classList.contains('peek') ? 4 : 0), look.ir);
}
new ResizeObserver(() => { if (isOpen || isl.classList.contains('mini') || isl.classList.contains('wide') || isl.classList.contains('sneak')) layout(); }).observe(content);
let miniT = null, miniIntent = '';
function cancelMiniIntent() { clearTimeout(miniT); miniT = null; miniIntent = ''; }
function hoverIntent(kind, ms, action) {
  if (miniIntent === kind) return;
  cancelMiniIntent(); miniIntent = kind;
  miniT = setTimeout(() => { cancelMiniIntent(); action(); }, ms);
}
function wideSet(v) { if (v === isl.classList.contains('wide')) { if (v && keyboardNook) cancelMiniIntent(); return; } cancelMiniIntent(); isl.classList.toggle('wide', v); if (v) { clearPop(); clearSneak(); if (isl.classList.contains('mini')) cancelSeekPreview(); isl.classList.remove('mini'); fillNook(); } else { camStop(); flushNote(); } layout(); applyHidden(); setTimeout(layout, 60); }
const nookMonth = new Intl.DateTimeFormat('nb-NO', {month:'long'});
const nookFullDate = new Intl.DateTimeFormat('nb-NO', {dateStyle:'full'});
const nookTime = new Intl.DateTimeFormat('nb-NO', {hour:'2-digit', minute:'2-digit'});
const WD = ['sø','ma','ti','on','to','fr','lø'];
let nookCalMarkup = '';
let wx = null, wxAt = 0, wxReq = 0;
const WXI = { sun: '<circle cx="12" cy="12" r="4.5" fill="#ffd060"/><path stroke="#ffd060" stroke-width="2" stroke-linecap="round" d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>', partly: '<circle cx="9" cy="9" r="3.6" fill="#ffd060"/><path fill="#e8eef7" d="M8 19a4 4 0 010-8 5 5 0 019.6 1.2A3.4 3.4 0 0117 19z"/>', cloud: '<path fill="#cfd8e6" d="M7 19a4.5 4.5 0 010-9 6 6 0 0111.4 1.4A3.8 3.8 0 0118 19z"/>', rain: '<path fill="#cfd8e6" d="M7 15a4.5 4.5 0 010-9 6 6 0 0111.4 1.4A3.8 3.8 0 0118 15z"/><path stroke="#5aa0ff" stroke-width="2" stroke-linecap="round" d="M8 18l-1 3M12 18l-1 3M16 18l-1 3"/>', snow: '<path fill="#cfd8e6" d="M7 15a4.5 4.5 0 010-9 6 6 0 0111.4 1.4A3.8 3.8 0 0118 15z"/><circle cx="8" cy="19" r="1.2" fill="#fff"/><circle cx="12" cy="20" r="1.2" fill="#fff"/><circle cx="16" cy="19" r="1.2" fill="#fff"/>', storm: '<path fill="#9aa6bb" d="M7 15a4.5 4.5 0 010-9 6 6 0 0111.4 1.4A3.8 3.8 0 0118 15z"/><path fill="#ffd060" d="M12.5 13l-3 5h2.5l-1 4 4-6h-2.5z"/>' };
const weatherLabels = { sun: 'Sol', partly: 'Delvis skyet', cloud: 'Skyet', rain: 'Regn', snow: 'Snø', storm: 'Torden' };
function wxHtml() {
  if (!Number.isFinite(wx?.temp)) return '';
  const kind = Object.hasOwn(weatherLabels, wx.kind) ? wx.kind : 'cloud';
  return '<span class="wx" role="img" aria-label="' + weatherLabels[kind] + ', ' + wx.temp + ' grader"><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">' + WXI[kind] + '</svg>' + wx.temp + '°</span>';
}
function loadWx() { if (Date.now() - wxAt < 600000) return; wxAt = Date.now(); const stamp = ++wxReq; window.notch.weather().then((w) => { if (w && wxReq === stamp) { wx = w; if (isl.classList.contains('wide')) fillNook(); if (isl.classList.contains('idleinfo')) idleInfo(); } }).catch(() => {}); }
window.__setWx = (w) => { wx = w; wxAt = Date.now(); wxReq++; };
function fillNook(n = new Date()) {
  loadWx();
  const box = $('cal'), monday = (n.getDay() + 6) % 7;
  let h = '<div class="mh"><div class="mon">' + nookMonth.format(n) + '</div>' + wxHtml() + '</div><div class="days">';
  for (let k = 0; k < 7; k++) {
    const d = new Date(n.getFullYear(), n.getMonth(), n.getDate() + k - monday);
    const label = nookFullDate.format(d);
    h += '<time title="' + label + '" datetime="' + [d.getFullYear(), d.getMonth()+1, d.getDate()].map((x,i) => String(x).padStart(i ? 2 : 4,'0')).join('-') + '"' + (k === monday ? ' class="today" aria-current="date"' : '') + '><small>' + WD[d.getDay()] + '</small>' + d.getDate() + '</time>';
  }
  const start = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
  const end = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1).getTime();
  const ev = timers.filter(t => Number.isFinite(t.due) && t.due >= start && t.due < end).sort((a, b) => a.due - b.due);
  h += '</div><div class="ev">' + (ev.length ? ev.slice(0, 3).map(t => '<div><b>' + nookTime.format(t.due) + '</b> ' + esc(t.label || t.text || 'Påminnelse') + '</div>').join('') : '<div class="none">Ingen timere eller påminnelser i dag</div>') + '</div>';
  if (nookCalMarkup !== h) { nookCalMarkup = h; box.innerHTML = h; }
  updateNookMedia();
}
function updateNookMedia() {
  const nook = $('nook'), has = Boolean(hasMusic()), playing = has && mediaNow.status === 'Playing';
  nook.classList.toggle('nomusic', !has);
  nook.classList.toggle('nk-playing', playing);
  const toggle = nook.querySelector('.nc [data-c=toggle]');
  toggle.setAttribute('aria-label', playing ? 'Sett på pause' : 'Spill av');
  if ($('nktt').textContent !== (mediaNow.title || '')) $('nktt').textContent = mediaNow.title || '';
  if ($('nkta').textContent !== (mediaNow.artist || '')) $('nkta').textContent = mediaNow.artist || '';
}
setInterval(() => { if (isl.classList.contains('wide')) fillNook(); }, 3000);
const nookTabs = [...document.querySelectorAll('#nook .tab')];
function selectNookTab(tab) {
  for (const item of nookTabs) {
    const active = item === tab;
    item.classList.toggle('on', active);
    item.setAttribute('aria-pressed', String(active));
  }
  $('nook').dataset.tab = tab.dataset.t;
  tabHook(tab.dataset.t);
  layout();
}
for (const tab of nookTabs) {
  tab.addEventListener('click', (e) => { e.stopPropagation(); selectNookTab(tab); });
  tab.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!step && !['Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const last = nookTabs.length - 1;
    const i = e.key === 'Home' ? 0 : e.key === 'End' ? last : (nookTabs.indexOf(tab) + step + nookTabs.length) % nookTabs.length;
    nookTabs[i].focus();
  });
}
let camS = null, camRequest = null;
function fmtT(ms) { const s = Number.isFinite(ms) ? Math.max(0, Math.round(ms / 1000)) : 0, h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), q = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(q).padStart(2, '0'); }
let timerListKey = null;
const pendingTimerStops = new Set();
function drawTims(cancel = window.notch.timerCancel) {
  const list = $('timlist');
  const active = timers.slice().sort((a, b) => a.due - b.due);
  const key = JSON.stringify(active.map(t => [t.id, t.due, t.label]));
  if (key !== timerListKey) {
    const old = [...list.querySelectorAll('button:not([hidden])')];
    const focused = document.activeElement, oldIndex = old.indexOf(focused), scroll = list.scrollTop;
    timerListKey = key; list.replaceChildren();
    if (!active.length) list.appendChild(el('<div class="tmn">Ingen timere. Skriv f.eks. «timer 10 min».</div>'));
    for (const timer of active) {
      const row = el('<div class="tm"><span></span><b></b><button type="button">Stopp</button></div>');
      row.querySelector('span').textContent = timer.label || 'Timer';
      const stop = row.querySelector('button');
      stop.setAttribute('aria-label', 'Stopp ' + (timer.label || 'timer'));
      stop.hidden = !Number.isFinite(timer.id);
      stop.dataset.timerId = String(timer.id);
      if (pendingTimerStops.has(timer.id)) stop.setAttribute('aria-disabled', 'true');
      stop.onclick = async () => {
        if (pendingTimerStops.has(timer.id)) return;
        pendingTimerStops.add(timer.id); stop.setAttribute('aria-disabled', 'true');
        try { const result = await cancel(timer.id); $('timstatus').textContent = result.ok ? 'Timer stoppet.' : result.text; }
        catch { $('timstatus').textContent = 'Kunne ikke stoppe timeren. Prøv igjen.'; }
        finally { pendingTimerStops.delete(timer.id); list.querySelector(`[data-timer-id="${timer.id}"]`)?.removeAttribute('aria-disabled'); }
      };
      list.appendChild(row);
    }
    list.scrollTop = scroll;
    if (oldIndex >= 0 && !isOpen && isl.classList.contains('wide') && $('nook').dataset.tab === 'tim') {
      const next = [...list.querySelectorAll('button:not([hidden])')];
      const target = next.find(b => b.dataset.timerId === focused.dataset.timerId) || next[Math.min(oldIndex, next.length - 1)];
      (target || nookTabs.find(b => b.dataset.t === 'tim'))?.focus({ preventScroll: true });
      target?.scrollIntoView({ block:'nearest' });
    }
  }
  const now = Date.now();
  list.querySelectorAll('.tm b').forEach((node, i) => { const text = fmtT(active[i].due - now); if (node.textContent !== text) node.textContent = text; });
}
setInterval(() => { if (isl.classList.contains('wide') && $('nook').dataset.tab === 'tim' && !document.hidden) drawTims(); }, 500);
function camVisible() { return !isOpen && !document.hidden && isl.classList.contains('wide') && $('nook').dataset.tab === 'cam'; }
function camStop() {
  camRequest = null;
  if (camS) { camS.getTracks().forEach((track) => track.stop()); camS = null; }
  $('camv').srcObject = null;
  document.querySelector('#nook .cam').classList.remove('on');
  $('camh').textContent = 'Kamera er av';
  $('camstart').disabled = false; $('camstop').hidden = true;
}
async function camStart() {
  if (camS || camRequest || !camVisible()) return;
  const request = camRequest = {};
  $('camh').textContent = 'Starter kamera…';
  const focusStart = document.activeElement === $('camstart');
  $('camstart').disabled = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 480, height: 270 }, audio: false });
    if (camRequest !== request || !camVisible()) { stream.getTracks().forEach((track) => track.stop()); return; }
    camS = stream;
    $('camv').srcObject = stream;
    for (const track of stream.getVideoTracks()) track.addEventListener('ended', () => {
      if (camS !== stream) return;
      const focusStop = document.activeElement === $('camstop');
      camStop();
      if (camVisible()) {
        $('camh').textContent = 'Kameraet ble koblet fra. Prøv igjen.';
        if (focusStop) $('camstart').focus({ preventScroll: true });
      }
    }, { once: true });
    document.querySelector('#nook .cam').classList.add('on'); $('camstop').hidden = false;
    if (focusStart && (document.activeElement === document.body || document.activeElement === $('camstart'))) $('camstop').focus({ preventScroll: true });
  } catch {
    if (camRequest === request) { camStop(); $('camh').textContent = 'Fant ikke kamera (eller ingen tilgang)'; }
  } finally {
    if (camRequest === request) camRequest = null;
  }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) camStop(); });
window.addEventListener('pagehide', camStop);
$('camstart').addEventListener('click', (e) => { e.stopPropagation(); camStart(); });
$('camstop').addEventListener('click', (e) => { e.stopPropagation(); camStop(); $('camstart').focus({ preventScroll: true }); });

let noteSaveT = null, noteLoaded = false, noteLoading = false, noteSaved = '', noteSaving = false;
const noteArea = $('noteta'), noteRetry = $('noteretry');
function noteStatus(text, retry = false) {
  const status = $('notestatus');
  if (status.textContent !== text) status.textContent = text;
  const restoreFocus = !retry && document.activeElement === noteRetry;
  noteRetry.hidden = !retry;
  if (restoreFocus && document.activeElement === document.body && isl.classList.contains('wide') && $('nook').dataset.tab === 'note') noteArea.focus({ preventScroll: true });
}
async function noteLoad() {
  if (noteLoaded || noteLoading) return;
  noteLoading = true; noteStatus('Henter notater…');
  try {
    noteSaved = await window.notch.notesGet(); noteArea.value = noteSaved; noteLoaded = true;
    noteArea.readOnly = false; noteStatus('Lagres på denne PC-en');
  } catch { noteStatus('Klarte ikke å hente notatene.', true); }
  finally { noteLoading = false; }
}
async function flushNote() {
  clearTimeout(noteSaveT); noteSaveT = null;
  if (!noteLoaded || noteSaving) return;
  const text = noteArea.value;
  if (text === noteSaved) { noteStatus('Lagret på denne PC-en'); return; }
  noteSaving = true; noteStatus('Lagrer…');
  try {
    if (!(await window.notch.notesSet(text))) throw new Error('save failed');
    noteSaved = text;
  } catch { noteStatus('Ikke lagret.', true); return; }
  finally { noteSaving = false; }
  if (noteArea.value === noteSaved) noteStatus('Lagret på denne PC-en');
  else flushNote();
}
noteArea.addEventListener('input', () => {
  if (!noteLoaded) return;
  clearTimeout(noteSaveT); noteStatus('Venter på å lagre…'); noteSaveT = setTimeout(flushNote, 450);
});
noteArea.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 's') return;
  e.preventDefault(); if (!e.repeat) flushNote();
});
noteArea.addEventListener('blur', flushNote);
noteArea.addEventListener('mousedown', (e) => e.stopPropagation());
noteRetry.addEventListener('click', () => noteLoaded ? flushNote() : noteLoad());
function tabHook(t) { if (t === 'apps') { $('appstatus').textContent = ''; appLaunch++; } if (t === 'tim') { $('timstatus').textContent = ''; drawTims(); } if (t === 'note') noteLoad(); else flushNote(); if (t !== 'cam') camStop(); }
document.querySelectorAll('#nook .nc button').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); window.notch.media(b.dataset.c); }));
const mutePill = document.querySelector('#nook [data-p=mute]');
let pillMuted = false;
function syncMutePill(state) {
  if (typeof state?.mute !== 'boolean') return;
  pillMuted = state.mute;
  mutePill.classList.toggle('muted', pillMuted);
  const text = pillMuted ? 'Lyd på' : 'Demp';
  if (mutePill.querySelector('span').textContent !== text) mutePill.querySelector('span').textContent = text;
  mutePill.setAttribute('aria-label', pillMuted ? 'Slå på lyden' : 'Demp lyd');
}
window.notch.on('volume', syncMutePill);
document.querySelectorAll('#nook .pill').forEach((b) => b.addEventListener('click', (e) => {
  e.stopPropagation(); b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); setTimeout(() => b.classList.remove('go'), 700);
  const p = b.dataset.p;
  if (p === 'mute') window.notch.cmd(pillMuted ? 'slå på lyden' : 'demp');
  else if (p === 't5') window.notch.cmd('timer 5 min');
  else if (p === 't10') window.notch.cmd('timer 10 min');
  else if (p === 'tstop') window.notch.cmd('stopp timere');
}));
let sneakT = null;
function clearSneak() { clearTimeout(sneakT); sneakT = null; isl.classList.remove('sneak'); }
function sneakPeek() { if (isl.classList.contains('pop') || isl.classList.contains('timerlive')) return; clearTimeout(sneakT); isl.classList.add('sneak'); layout(); setTimeout(layout, 80); sneakT = setTimeout(() => { isl.classList.remove('sneak'); layout(); }, 3400); }
function miniSet(v) { if (v === isl.classList.contains('mini')) return; if (!v) cancelSeekPreview(); cancelMiniIntent(); if (v) { clearPop(); clearSneak(); } isl.classList.toggle('mini', v); renderProgress(); layout(); applyHidden(); setTimeout(layout, 60); }

document.addEventListener('mousedown', () => window.notch.raise());
// --- mouse passthrough: only interactive while open and hovering the island ---
let interactive = false;
function setInteractive(v) { if (v !== interactive) { interactive = v; window.notch.interactive(v); } }
document.addEventListener('mousemove', (e) => {
  if (scrub) return;
  const near = !isOpen && Math.abs(e.clientX - window.innerWidth / 2) < look.iw / 2 + 30 && e.clientY < look.ih + 26;
  if (near !== isl.classList.contains('peek')) { isl.classList.toggle('peek', near); layout(); }
  const r = isl.getBoundingClientRect();
  const ins = e.clientX >= r.left - 6 && e.clientX <= r.right + 6 && e.clientY <= r.bottom + 6;
  const mini = isl.classList.contains('mini');
  if (isl.classList.contains('wide')) {
    if (!ins && !keyboardNook) hoverIntent('wide-close', 450, () => { if (!keyboardNook) wideSet(false); }); else cancelMiniIntent();
  } else if (!isOpen && ins && (mini || musHold()) && !isl.classList.contains('hasout')) {
    if (!mini) hoverIntent('mini-open', 160, () => { if (!isOpen && musHold() && !isl.classList.contains('wide')) miniSet(true); }); else cancelMiniIntent();
  } else if (mini) hoverIntent('mini-close', 380, () => miniSet(false));
  else cancelMiniIntent();
  const hit = e.clientX >= r.left - 4 && e.clientX <= r.right + 4 && e.clientY <= r.bottom + 3;
  hover = isOpen && hit;
  setInteractive(keyboardNook ? true : isOpen ? hover : (hit && !isl.classList.contains('hidden')));
});
isl.addEventListener('click', (e) => { if (e.target.closest('#music button, #pbar')) return; if (isl.classList.contains('mini')) { wideSet(true); return; } if (isl.classList.contains('wide')) return; if (!isOpen) { miniSet(false); window.notch.open(); } });
document.addEventListener('mouseleave', () => { if (scrub) return; hover = false; setInteractive(keyboardNook); cancelMiniIntent(); miniSet(false); if (!keyboardNook) wideSet(false); });

function words(el, text, cls) {
  const frag = document.createDocumentFragment(); const ws = text.split(/(\s+)/); let i = 0;
  const step = Math.min(22, 800 / Math.max(1, ws.length));
  for (const w of ws) { if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(w)); continue; } const s = document.createElement('span'); s.className = 'w'; s.style.animationDelay = (i++ * step) + 'ms'; s.textContent = w; frag.appendChild(s); }
  const d = document.createElement('div'); if (cls) d.className = cls; d.appendChild(frag); el.appendChild(d);
}
const ICON_VOL = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H3v6h3l5 4z" fill="#fff"/><path d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13"/></svg>';
const ICON_SUN = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#ffd060" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5" fill="#ffd060" stroke="none"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8"/></svg>';
function el(html) { const t = document.createElement('div'); t.innerHTML = html.trim(); return t.firstChild; }
function card(c, text) {
  if (c.kind === 'volume' || c.kind === 'bright') {
    const v = c.kind === 'bright' ? c.value : c.op === 'mute' ? 0 : c.op === 'set' ? c.value : null;
    const n = el('<div class="card"><div class="vol">' + (c.kind === 'bright' ? ICON_SUN : ICON_VOL) + '<div class="track"><i></i></div><span class="pct"></span></div></div>');
    const bar = n.querySelector('i'), pct = n.querySelector('.pct');
    if (v == null) { bar.style.transform = 'scaleX(' + (c.op === 'up' ? .75 : .35) + ')'; pct.textContent = c.op === 'up' ? '↑' : '↓'; }
    else { requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transform = 'scaleX(' + v / 100 + ')'; })); pct.textContent = v + '%'; }
    return n;
  }
  if (c.kind === 'timer') {
    const n = el('<div class="card"><svg class="ring" width="64" height="64" viewBox="0 0 54 54"><circle class="bg" cx="27" cy="27" r="22"/><circle class="fg" cx="27" cy="27" r="22"/></svg><div><div class="big"></div><div class="cap"></div></div></div>');
    n.querySelector('.big').textContent = fmtT(c.ms); n.querySelector('.cap').textContent = c.label ? c.label : 'Timer startet';
    const fg = n.querySelector('.fg'); requestAnimationFrame(() => requestAnimationFrame(() => { fg.style.strokeDashoffset = '0'; }));
    return n;
  }
  if (c.kind === 'open') {
    const l = String(c.label || '?'); return el('<div class="card"><div class="av"></div><div><div class="t"></div><div class="cap">Åpner nå</div></div></div>').constructor && (() => { const n = el('<div class="card"><div class="av"></div><div><div class="t"></div><div class="cap">Åpner nå</div></div></div>'); n.querySelector('.av').textContent = l.replace(/^www\./, '')[0].toUpperCase(); n.querySelector('.t').textContent = l.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/^./, (x) => x.toUpperCase()).slice(0, 40); return n; })();
  }
  if (c.kind === 'cal') {
    const n = el('<div class="card cal"><div class="calnav"><button type="button" aria-label="Forrige måned">‹</button><div class="calhead" aria-live="polite"></div><button type="button" aria-label="Neste måned">›</button></div><div class="grid"></div><button type="button" class="caltoday" hidden>Tilbake til i dag</button></div>');
    const heading = n.querySelector('.calhead'), grid = n.querySelector('.grid');
    let offset = 0;
    const [prev, next, today] = n.querySelectorAll('button');
    function draw() {
      const month = new Date(c.year, c.month + offset, 1);
      heading.textContent = month.toLocaleDateString('nb-NO', { month: 'long', year: 'numeric' });
      const lead = (month.getDay() + 6) % 7, dim = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
      let h = ['ma','ti','on','to','fr','lø','sø'].map(w => '<b>' + w + '</b>').join('') + '<i aria-hidden="true"></i>'.repeat(lead);
      for (let d = 1; d <= dim; d++) h += '<span' + (!offset && d === c.today ? ' class="today" aria-current="date"' : '') + '>' + d + '</span>';
      grid.innerHTML = h; today.hidden = offset === 0;
    }
    prev.onclick = () => { offset--; draw(); };
    next.onclick = () => { offset++; draw(); };
    today.onclick = () => { offset = 0; draw(); next.focus({ preventScroll:true }); };
    draw(); return n;
  }
  if (c.kind === 'np') {
    const n = el('<div class="card"><div class="npc"><span class="npart"><svg viewBox="0 0 24 24" width="24" height="24"><path fill="#fff" fill-opacity=".92" d="M9 17.5V7l10-2v10.5a2.5 2.5 0 11-1.5-2.3V8.2L10.5 9.5v8a2.5 2.5 0 11-1.5-2.3z"/></svg></span><div class="npt"><div class="nps"></div><div class="nptt"></div><div class="npta"></div></div></div></div>');
    const box = n.querySelector('.npc');
    box.tabIndex = 0; box.setAttribute('role', 'button'); box.setAttribute('aria-label', 'Vis spilleren');
    const reveal = () => { isl.classList.remove('thinking', 'hasout'); out.replaceChildren(); layout(); };
    box.addEventListener('click', reveal);
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); reveal(); } });
    const art = n.querySelector('.npart');
    if (c.art) { art.style.backgroundImage = 'url("data:image/jpeg;base64,' + c.art + '")'; art.classList.add('hasart'); }
    n.querySelector('.nps').textContent = c.status || '';
    n.querySelector('.nptt').textContent = c.title || '';
    const artist = c.artist || ''; n.querySelector('.npta').textContent = artist; n.querySelector('.npta').hidden = !artist;
    return n;
  }
  if (c.kind === 'big') { const n = el('<div class="card"><div><div class="big"></div><div class="cap"></div></div></div>'); n.querySelector('.big').textContent = c.big; n.querySelector('.cap').textContent = c.small || ''; return n; }
  return null;
}
function fileResult(filePath, reveal = window.notch.reveal, openFile = window.notch.openFile) {
  const name = filePath.split(/[\\/]/).filter(Boolean).pop() || filePath;
  const ext = /\.([a-z0-9]{1,8})$/i.exec(name);
  const row = el('<div class="file"><b aria-hidden="true"></b><div class="file-meta"><strong></strong><small></small></div><button type="button">Vis i mappe</button><button type="button">Åpne</button></div>');
  row.querySelector('b').textContent = ext ? ext[1].slice(0, 5) : 'MAPPE';
  row.querySelector('strong').textContent = name;
  row.querySelector('small').textContent = filePath;
  row.title = filePath;
  const [showButton, openButton] = row.querySelectorAll('button');
  showButton.setAttribute('aria-label', 'Vis ' + name + ' i mappe');
  openButton.setAttribute('aria-label', 'Åpne ' + name);
  showButton.onclick = () => reveal(filePath);
  openButton.onclick = () => openFile(filePath);
  return row;
}
function show(r) {
  if (r.ok) { pulse('happy', 900); blip(660, .16, .05, 990); } else blip(300, .2, .05, 200);
  out.innerHTML = ''; out.scrollTop = 0;
  isl.classList.remove('thinking');
  const c = r.card && card(r.card, r.text);
  if (c) out.appendChild(c); else if (r.text) words(out, r.text, r.ok ? '' : 'err');
  (r.files || []).forEach(f => {
    const row = fileResult(f); row.style.animationDelay = (out.children.length * 60) + 'ms'; out.appendChild(row);
  });
  isl.classList.toggle('hasout', !!out.firstChild);
}
window.__show = show;
function scheduleClose(ms) {
  clearTimeout(closeT);
  closeT = setTimeout(() => {
    const selection = window.getSelection();
    const range = selection?.rangeCount && !selection.isCollapsed ? selection.getRangeAt(0) : null;
    const reading = out.contains(document.activeElement) || Boolean(range?.intersectsNode(out));
    if (!isOpen || inp.value) return;
    if (!reading && !hover && !speaking) window.notch.close();
    else scheduleClose(1500);
  }, ms);
}

// --- speech out ---
let audioUrl = null, settleAudio = null;
function releaseAudio() {
  const settle = settleAudio; settleAudio = null; if (settle) settle();
  if (audio) { audio.onended = audio.onerror = null; audio.pause(); audio = null; }
  if (audioUrl) { URL.revokeObjectURL(audioUrl); audioUrl = null; }
}
function newSpeechAudio(bytes) {
  releaseAudio(); audioUrl = URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
  audio = new Audio(audioUrl); return audio;
}
let previewTimer;
function stopSpeech() { clearTimeout(previewTimer); subToken++; releaseAudio(); try { speechSynthesis.cancel(); } catch {} setSpeaking(false); }
function setSpeaking(v) { speaking = v; isl.classList.toggle('speaking', v); }
async function speak(text, tts = window.notch.tts) {
  stopSpeech(); if (!speakOn || !text) return;
  const my = subToken;
  const alive = () => my === subToken;
  const finish = (close = true) => { if (!alive()) return; releaseAudio(); setSpeaking(false); if (close && isOpen) scheduleClose(2500); };
  setSpeaking(true);
  let res;
  try { res = await tts(text); } catch {}
  if (!alive()) return;
  if (res?.ok && res.parts?.length) {
    let i = 0;
    const next = () => {
      if (!alive()) return;
      if (i >= res.parts.length) { finish(); return; }
      const a = newSpeechAudio(res.parts[i++]); a.onended = next; a.onerror = () => finish(false);
      a.play().catch(() => { if (audio === a) finish(false); });
    };
    next(); return;
  }
  // Last resort: Windows' own Norwegian voices.
  try {
    const v = speechSynthesis.getVoices().find(x => /^(nb|no|nn)/i.test(x.lang));
    if (v) { const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.onend = () => finish(); u.onerror = () => finish(false); speechSynthesis.speak(u); return; }
  } catch {}
  finish(false);
}

// --- subtitles: speech and text start together, words appear as they are spoken (Edge word-boundary timings) ---
let subToken = 0;
async function speakSubtitled(text, r, tts = window.notch) {
  stopSpeech(); const my = ++subToken; const alive = () => my === subToken;
  // keep the thinking dots until the first audio chunk is ready; if it takes longer than ~1.1 s, show the text right away (no sync) so the first words never wait on TTS
  const box = document.createElement('div'); box.className = 'sub';
  let parts;
  const fetchChunk = async (p) => { try { return await tts.ttsChunk(p); } catch { return null; } };
  const prepare = Promise.resolve().then(() => tts.ttsPieces(text)).catch(() => null).then((p) => {
    parts = p;
    return alive() && parts?.length ? fetchChunk(parts[0]) : null;
  });
  const jobs = [prepare];
  let late = false; const t0 = performance.now();
  const first = await Promise.race([prepare, new Promise((res) => setTimeout(() => res('late'), 1100))]);
  if (!alive()) return;
  if (first == null || (first !== 'late' && !first.ok)) { show(r); return; }
  out.innerHTML = ''; out.scrollTop = 0; isl.classList.remove('thinking'); out.appendChild(box); isl.classList.add('hasout');
  if (first === 'late') { late = true; box.textContent = text; console.log('tts late, text shown without sync'); }
  else console.log('tts first chunk ms', Math.round(performance.now() - t0));
  if (late && (!(await prepare) || !alive())) return;
  const get = (i) => (jobs[i] || (jobs[i] = fetchChunk(parts[i])));
  setSpeaking(true);
  const add = (w) => { if (late) return; const s = document.createElement('span'); s.className = 'w fast'; s.textContent = w; if (box.firstChild) box.appendChild(document.createTextNode(' ')); box.appendChild(s); };
  for (let i = 0; i < parts.length; i++) {
    const res = await get(i); if (!alive()) return;
    if (i + 1 < parts.length) get(i + 1); // prefetch next while this one plays
    if (!res || !res.ok) { parts.slice(i).join(' ').split(/\s+/).forEach(add); break; }
    const a = newSpeechAudio(res.audio);
    const toks = res.words || null; let k = 0; const plain = parts[i].split(/\s+/).filter(Boolean);
    await new Promise((done) => {
      settleAudio = done;
      const tick = () => {
        if (!alive() || audio !== a) return done();
        const ms = a.currentTime * 1000;
        if (toks) { while (k < toks.length && toks[k].t <= ms + 40) add(toks[k++].text); }
        else if (a.duration) { const n = Math.floor(plain.length * Math.min(1, a.currentTime / a.duration) + 0.999); while (k < n) add(plain[k++]); }
        if (!a.ended) requestAnimationFrame(tick);
      };
      a.onended = () => { if (!alive() || audio !== a) return done(); if (toks) while (k < toks.length) add(toks[k++].text); else while (k < plain.length) add(plain[k++]); done(); };
      a.onerror = () => { if (alive() && audio === a) plain.slice(k).forEach(add); done(); };
      a.play().then(() => requestAnimationFrame(tick)).catch(() => { if (alive() && audio === a) plain.slice(k).forEach(add); done(); });
    });
  }
  if (!alive()) return;
  releaseAudio(); setSpeaking(false);
  // Speech sanitizes and caps its input; the final written answer must remain complete.
  if (box.isConnected && !late) {
    const shown = box.textContent;
    if (shown && text.startsWith(shown)) {
      if (shown.length < text.length) box.append(document.createTextNode(text.slice(shown.length)));
    } else if (shown !== text) box.textContent = text;
  }
  if (isOpen && !text.includes('\n') && text.length < 90) scheduleClose(2500);
}

// --- open/close ---
window.notch.on('state', ({ open, speak: sp, nook, nookTab }) => {
  if (sp !== undefined) speakOn = sp;
  if (open && isOpen) { focusInputIfUnfocused(); return; }
  const wasKeyboardNook = keyboardNook; keyboardNook = Boolean(nook);
  if (isOpen !== open) { commandView++; suggestionView++; }
  isOpen = open; composingCommand = false;
  cancelSeekPreview(); cancelMiniIntent();
  if (open) { clearPop(); clearSneak(); wideSet(false); miniSet(false); blip(440, .14, .05, 660); isl.classList.remove('idle', 'hidden', 'idleinfo', 'peek'); isl.classList.add('open'); out.innerHTML = ''; isl.classList.remove('hasout'); inp.value = ''; hi = -1; historyDraft = null; clearTimeout(sugT); renderChips([]); layout(); const inputView = commandView; setTimeout(() => { if (inputView === commandView) focusInputIfUnfocused(); }, 40); if (updActive || updInfo) updCard(updActive || { ...updInfo, phase: 'ready' }); }
  else { stopSpeech(); clearTimeout(closeT); isl.classList.remove('open', 'thinking', 'hasout'); isl.classList.add('idle'); setInteractive(false); inp.blur(); refreshLive(); layout(); applyHidden(); if (keyboardNook) { wideSet(true); const target = nookTabs.find(t => t.dataset.t === nookTab); if (target) selectNookTab(target); setInteractive(true); (nookTabs.find(t => t.classList.contains('on')) || nookTabs[0]).focus({ preventScroll: true }); } else if (wasKeyboardNook) wideSet(false); }
});
let showIdle = true;
function applyHidden() { isl.classList.toggle('hidden', !isOpen && !showIdle && !isl.classList.contains('wide') && !isl.classList.contains('mini') && !isl.classList.contains('forceshow') && !isl.classList.contains('pop') && !isl.classList.contains('livemode') && !speaking); }
window.notch.on('look', (l) => applyLook(l));
window.notch.on('idlepreview', () => { if (isOpen) return; isl.classList.add('forceshow'); clearTimeout(window.__ip); window.__ip = setTimeout(() => { isl.classList.remove('forceshow'); applyHidden(); }, 4000); applyHidden(); layout(); idleInfo(); });
function showPreview() {
  clearTimeout(closeT); stopSpeech(); commandView++;
  out.innerHTML = ''; words(out, 'Slik ser notchen ut. Dra i glidere og velg farger, så endrer den seg med en gang.', '');
  isl.classList.add('hasout'); isl.classList.remove('thinking'); setSpeaking(true); layout();
  previewTimer = setTimeout(() => { setSpeaking(false); scheduleClose(0); }, 5000);
}
window.notch.on('preview', showPreview);
window.notch.on('config', (c) => { if (c.look) applyLook(c.look); if (c.media) window.__media(c.media); syncMutePill(c.volume); if (c.customApps) { customApps = c.customApps; renderApps(); } showIdle = c.showIdle; speakOn = c.speak; applyHidden(); });
function showToast({ title, body, speak: sp, ms, hello }) {
  stopSpeech();
  out.innerHTML = ''; out.scrollTop = 0;
  if (hello) {
    out.innerHTML = '<div class="hello">hello</div><div class="hs">Velkommen til Notch</div>';
    const d = document.createElement('div'); d.className = 'hb'; out.appendChild(d); words(d, body, 'toast');
  } else words(out, title + ': ' + body, 'toast');
  isl.classList.remove('thinking'); isl.classList.add('hasout');
  if (sp) speak(body);
  scheduleClose(ms || 6000);
}
window.notch.on('toast', showToast);
function focusInputIfUnfocused() {
  if (isOpen && (!document.activeElement || document.activeElement === document.body)) inp.focus({ preventScroll: true });
}
window.notch.on('focus-input', focusInputIfUnfocused);
window.addEventListener('focus', focusInputIfUnfocused);
window.notch.on('timers', (t) => { timers = t; refreshLive(); if (isl.classList.contains('wide')) { fillNook(); if ($('nook').dataset.tab === 'tim') drawTims(); } });
let swStart = 0;
window.notch.on('sw', (s) => { swStart = s || 0; refreshLive(); });

// --- live activity (timer countdown in the idle notch) ---
window.__media = (m) => window.dispatchEvent(new CustomEvent('media-in', { detail: m }));
let mediaNow = { status: 'none' };
const hasMusic = () => mediaNow.status !== 'none' && (mediaNow.title || mediaNow.artist);
const short = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
const PAUSED_MEDIA_HOLD_MS = 8000;
let pauseHoldUntil = 0, pauseHoldTimer = null, noneT = null;
function updatePauseHold(wasPlaying, playing, on) {
  if (playing || !on) {
    pauseHoldUntil = 0; clearTimeout(pauseHoldTimer); pauseHoldTimer = null;
  } else if (wasPlaying) {
    pauseHoldUntil = Date.now() + PAUSED_MEDIA_HOLD_MS;
    clearTimeout(pauseHoldTimer);
    pauseHoldTimer = setTimeout(() => {
      pauseHoldTimer = null; pauseHoldUntil = 0;
      if (!interactive) miniSet(false);
      refreshLive();
    }, PAUSED_MEDIA_HOLD_MS);
  }
}
const onMedia = (m) => {
  m = m || { status: 'none' };
  if (m.status === 'none' && hasMusic()) {
    if (!noneT) noneT = setTimeout(() => { noneT = null; applyMedia({ status: 'none' }); }, 4000);
    return;
  }
  clearTimeout(noneT); noneT = null;
  m = { ...m, posAt: Date.now() };
  if (m.status !== 'none' && hasMusic() && m.status === mediaNow.status && m.title === mediaNow.title && m.artist === mediaNow.artist && !m.art) {
    Object.assign(mediaNow, m);
    syncSeekControls();
    return;
  }
  applyMedia(m);
};
let artKey = '', artData = '';
function avgColor(src, cb) { const im = new Image(); im.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 8, 8); const d = x.getImageData(0, 0, 8, 8).data; let R = 0, G = 0, B = 0, n = 0; for (let i = 0; i < d.length; i += 4) { const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); const w = 1 + (mx - mn) / 40; R += d[i] * w; G += d[i + 1] * w; B += d[i + 2] * w; n += w; } R /= n; G /= n; B /= n; const k = 190 / Math.max(R, G, B, 1); cb('rgb(' + Math.min(255, R * k | 0) + ',' + Math.min(255, G * k | 0) + ',' + Math.min(255, B * k | 0) + ')'); } catch { cb(''); } }; im.onerror = () => cb(''); im.src = src; }
function applyArt(m) {
  const key = (m.title || '') + '|' + (m.artist || '');
  const previous = artData;
  if (m.art) artData = 'data:image/jpeg;base64,' + m.art;
  else if (key !== artKey) artData = '';
  artKey = key;
  const url = artData ? 'url("' + artData + '")' : '';
  for (const el of document.querySelectorAll('#music .art, .mini-art, #nkart')) {
    el.classList.toggle('hasart', !!url);
    if ((previous !== artData || el.dataset.hasCover !== String(!!url))) el.style.backgroundImage = url;
    el.dataset.hasCover = String(!!url);
  }
  if (artData === previous) return;
  const root = document.documentElement.style;
  root.removeProperty('--mc');
  if (artData) {
    const src = artData;
    avgColor(src, (c) => { if (src === artData && c) root.setProperty('--mc', c); });
  }
}
// --- synced lyrics (LRCLIB via main), word by word ---
let ly = { k: '', lines: null }, lyIdx = -2, lyWords = [], lySpans = [], lyLit = 0;
function loadLyrics(m) {
  const k = m.title ? (m.title || '') + '|' + (m.artist || '') : ''; if (k === ly.k) return;
  const pending = ly = { k, lines: null }; setLy(-1);
  if (k) window.notch.lyrics({ title: m.title, artist: m.artist, dur: m.dur }).then((l) => { if (ly === pending) { ly.lines = l; lyIdx = -2; } }).catch(() => {});
}
window.__setLyrics = (lines, pos) => { ly = { k: (mediaNow.title || '') + '|' + (mediaNow.artist || ''), lines }; lyIdx = -2; if (pos != null) { mediaNow.pos = pos; mediaNow.posAt = Date.now(); } };
function setLy(i) {
  const box = $('lyr'); if (!box) return; lyIdx = i; lyWords = []; lySpans = []; lyLit = 0; const L = ly.lines;
  const focusedLine = box.contains(document.activeElement) ? document.activeElement.dataset.lt : undefined;
  if (!L || i < 0 || !L[i] || !L[i].s) {
    box.classList.toggle('has', !!(L && i >= 0)); box.replaceChildren();
    if (focusedLine !== undefined) (pbar.tabIndex >= 0 ? pbar : inp).focus({ preventScroll: true });
    return;
  }
  box.classList.add('has'); const ws = L[i].s.split(/\s+/); const tot = ws.reduce((a, w) => a + w.length + 1, 0); let cum = 0;
  const line = (index, cls, text) => L[index]?.s
    ? '<button type="button" class="' + cls + '" data-lt="' + index + '"' + (seekDuration() ? '' : ' disabled') + '>' + text + '</button>'
    : '<div class="' + cls + '"></div>';
  const words = ws.map((w) => { const f = cum / tot; cum += w.length + 1; lyWords.push(f); return '<span>' + esc(w) + '</span>'; }).join(' ');
  box.innerHTML = line(i - 1, 'pl', esc(L[i - 1]?.s || '')) + line(i, 'cl', words) + line(i + 1, 'nl', esc(L[i + 1]?.s || ''));
  lySpans = [...box.querySelectorAll('.cl span')];
  if (focusedLine !== undefined) {
    const replacement = [...box.querySelectorAll('button')].find(button => button.dataset.lt === focusedLine) || box.querySelector('.cl');
    (replacement.disabled ? inp : replacement).focus({ preventScroll: true });
  }
}
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function lyTick() {
  if (!isOpen || document.hidden || isl.classList.contains('hasout')) return;
  const L = ly.lines; if (!L || !hasMusic()) { if (lyIdx >= 0) setLy(-1); return; }
  const t = (mediaNow.pos || 0) + (mediaNow.status === 'Playing' ? (Date.now() - (mediaNow.posAt || Date.now())) / 1000 : 0) + 0.15;
  let lo = 0, hi = L.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (L[mid].t <= t) lo = mid + 1; else hi = mid;
  }
  const i = lo - 1;
  if (i !== lyIdx) setLy(i);
  if (!lySpans.length) return;
  const duration = Math.min(7, Math.max(.8, ((L[i + 1]?.t ?? (L[i].t + 5)) - L[i].t) * .85));
  const fraction = (t - L[i].t) / duration;
  while (lyLit < lySpans.length && fraction >= lyWords[lyLit]) lySpans[lyLit++].classList.add('on');
  while (lyLit > 0 && fraction < lyWords[lyLit - 1]) lySpans[--lyLit].classList.remove('on');
}
setInterval(lyTick, 120);
let coverEntranceTimer;
function animateCoverChange() {
  if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  clearTimeout(coverEntranceTimer);
  const covers = document.querySelectorAll('#music .art, .mini-art, #nook .nart');
  let restarted = false;
  for (const cover of covers) {
    if (cover.classList.contains('artin')) { cover.classList.remove('artin'); restarted = true; }
  }
  if (restarted) void isl.offsetWidth;
  for (const cover of covers) cover.classList.add('artin');
  coverEntranceTimer = setTimeout(() => { for (const cover of covers) cover.classList.remove('artin'); }, 640);
}
function applyMedia(m) {
  const prevKey = (mediaNow.title || '') + '|' + (mediaNow.artist || ''); const newKey = (m.title || '') + '|' + (m.artist || '');
  if (hasMusic() && newKey !== prevKey && m.status !== 'none') pulse('swap', 205);
  const changed = hasMusic() && newKey !== prevKey && m.status === 'Playing';
  const wasPlaying = Boolean(hasMusic() && mediaNow.status === 'Playing');
  mediaNow = m; if (m.status !== 'Playing' && (viz || vizPending)) vizStop();
  const on = hasMusic(), playing = Boolean(on && m.status === 'Playing');
  updatePauseHold(wasPlaying, playing, on);
  isl.classList.toggle('music', on); isl.classList.toggle('playing', playing);
  document.querySelector('#music [data-c=toggle]').setAttribute('aria-label', playing ? 'Sett på pause' : 'Spill av');
  if (!on || prevKey !== newKey) { snapSeekProgress(); cancelSeekPreview(); }
  if (!on) { miniSet(false); clearSneak(); }
  for (const [selector, text] of [['#music .mtt', m.title], ['#music .mta', m.artist]]) {
    const node = document.querySelector(selector); if (node.textContent !== (text || '')) node.textContent = text || '';
  }
  if (changed) { animateCoverChange(); if (!isOpen && !isl.classList.contains('mini') && !isl.classList.contains('wide') && !hover) sneakPeek(); }
  syncSeekControls(); refreshLive(); applyArt(m); updateNookMedia(); loadLyrics(m);
}
const musHold = () => hasMusic() && (mediaNow.status === 'Playing' || Date.now() < pauseHoldUntil);
window.notch.on('media', onMedia); window.addEventListener('media-in', (e) => onMedia(e.detail)); window.__setMedia = onMedia;
const curPos = () => (mediaNow.pos || 0) + (mediaNow.status === 'Playing' ? (Date.now() - (mediaNow.posAt || Date.now())) / 1000 : 0);
const mm = (seconds) => fmtT(Number(seconds) * 1000);
function seekDuration() { const d = Number(mediaNow.dur); return hasMusic() && Number.isFinite(d) && d > 0 ? d : 0; }
function seekTo(x, send = window.notch.media) {
  const duration = seekDuration(); if (!duration || !Number.isFinite(x)) return;
  mediaNow.pos = Math.max(0, Math.min(duration, x)); mediaNow.posAt = Date.now(); send('seek ' + mediaNow.pos.toFixed(1));
  renderProgress();
}
document.querySelectorAll('#music .mc button').forEach(b => b.addEventListener('click', () => { const c = b.dataset.c; if (c === 'back') seekTo(curPos() - 10); else if (c === 'fwd') seekTo(curPos() + 10); else window.notch.media(c); }));
let mixLast = '';
function mixState() {
  if (document.hidden || !hasMusic()) { mixLast = ''; return; }
  const k = (mediaNow.shuf ? '1' : '0') + (mediaNow.rep || 0);
  if (k === mixLast) return;
  mixLast = k;
  document.querySelector('#music .mx[data-c=shuffle]').classList.toggle('on', !!mediaNow.shuf);
  document.querySelector('#music .mx[data-c=repeat]').classList.toggle('on', (mediaNow.rep || 0) > 0);
}
setInterval(mixState, 600);
document.querySelector('#music .art').addEventListener('click', (e) => { e.stopPropagation(); window.notch.fullOpen(); });
const pbar = $('pbar'), pfill = $('pfill');
const ptip = pbar.querySelector('.ptip');
function renderSeekTip(position, duration, rect = pbar.getBoundingClientRect()) {
  if (!duration || !rect.width) return;
  const label = mm(position);
  if (ptip.textContent !== label) ptip.textContent = label;
  const half = ptip.offsetWidth / 2 + 3;
  const left = Math.max(half, Math.min(rect.width - half, position / duration * rect.width)) + 'px';
  if (ptip.style.left !== left) ptip.style.left = left;
}
let seekHoverX = null;
function hoverSeekTip(e) {
  if (e.pointerType === 'touch') return;
  seekHoverX = e.clientX;
  if (scrub) return;
  const d = seekDuration(), rect = pbar.getBoundingClientRect();
  if (d && rect.width) renderSeekTip(Math.max(0, Math.min(1, (seekHoverX - rect.left) / rect.width)) * d, d, rect);
}
pbar.addEventListener('pointerenter', hoverSeekTip);
pbar.addEventListener('pointermove', hoverSeekTip);
pbar.addEventListener('pointerleave', () => { seekHoverX = null; if (document.activeElement === pbar) renderProgress(); });
pbar.addEventListener('focus', renderProgress);
$('lyr').addEventListener('click', (e) => {
  const el = e.target.closest('[data-lt]');
  if (!el || !ly.lines) return;
  const line = ly.lines[+el.dataset.lt];
  if (line && Number.isFinite(line.t) && seekDuration()) seekTo(line.t);
});
let scrub = null, seekSnapFrame = 0;
function snapSeekProgress() {
  pbar.classList.add('track-reset');
  cancelAnimationFrame(seekSnapFrame);
  seekSnapFrame = requestAnimationFrame(() => {
    seekSnapFrame = requestAnimationFrame(() => pbar.classList.remove('track-reset'));
  });
}
const seekButtons = [...document.querySelectorAll('#music [data-c=back],#music [data-c=fwd]')];
function syncSeekControls() {
  const enabled = Boolean(seekDuration());
  const lyrics = $('lyr');
  lyrics.classList.toggle('can-seek', enabled);
  if (!enabled && lyrics.contains(document.activeElement)) inp.focus({ preventScroll: true });
  for (const button of lyrics.querySelectorAll('button')) if (button.disabled === enabled) button.disabled = !enabled;
  if (!enabled) endScrub(false);
  for (const btn of seekButtons) { btn.disabled = !enabled; btn.title = enabled ? '' : 'Kan ikke spole: ukjent lengde'; }
  pbar.tabIndex = enabled ? 0 : -1;
  pbar.title = enabled ? '' : 'Kan ikke spole: ukjent lengde';
  renderProgress();
}
const mediaElapsed = document.querySelector('#music .t1'), mediaRemaining = document.querySelector('#music .t2');
function updateAttr(node, name, value) {
  if (node.getAttribute(name) !== value) node.setAttribute(name, value);
}
function renderProgress() {
  const d = seekDuration(), position = scrub?.position ?? curPos();
  const p = Number.isFinite(position) ? Math.max(0, Math.min(position, d || 1e9)) : 0;
  const elapsed = mm(p), mini = isl.classList.contains('mini');
  const endLabel = d ? (mini ? mm(d) : (Math.round(d - p) ? '−' : '') + mm(d - p)) : '';
  updateAttr(pbar, 'aria-disabled', String(!d));
  updateAttr(pbar, 'aria-valuemax', String(Math.round(d)));
  updateAttr(pbar, 'aria-valuenow', String(d ? Math.round(p) : 0));
  updateAttr(pbar, 'aria-valuetext', d ? elapsed + ' av ' + mm(d) : 'Ukjent lengde');
  const width = (d > 0 ? Math.round(p / d * 10000) / 100 : 0) + '%';
  if (pfill.style.width !== width) pfill.style.width = width;
  if (mediaElapsed.textContent !== elapsed) mediaElapsed.textContent = elapsed;
  if (mediaRemaining.textContent !== endLabel) mediaRemaining.textContent = endLabel;
  if (d && (scrub || seekHoverX !== null || document.activeElement === pbar)) {
    const rect = pbar.getBoundingClientRect();
    const hovered = !scrub && seekHoverX !== null && rect.width;
    const tipPosition = hovered ? Math.max(0, Math.min(1, (seekHoverX - rect.left) / rect.width)) * d : p;
    renderSeekTip(tipPosition, d, rect);
  }
}
function scrubAt(clientX) {
  const r = pbar.getBoundingClientRect();
  if (!r.width) return;
  scrub.position = Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * mediaNow.dur;
  renderProgress();
}
function endScrub(commit) {
  if (!scrub) return;
  const s = scrub; scrub = null;
  pbar.classList.remove('scrubbing');
  if (pbar.hasPointerCapture(s.id)) pbar.releasePointerCapture(s.id);
  if (commit && seekDuration()) seekTo(s.position);
  else renderProgress();
}
function cancelSeekPreview() {
  seekHoverX = null;
  endScrub(false);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) cancelSeekPreview(); });
window.addEventListener('blur', cancelSeekPreview);
pbar.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || scrub || !seekDuration()) return;
  e.preventDefault(); cancelMiniIntent();
  seekHoverX = e.pointerType === 'touch' ? null : e.clientX;
  scrub = { id: e.pointerId, position: 0 }; pbar.setPointerCapture(e.pointerId);
  pbar.classList.add('scrubbing'); scrubAt(e.clientX);
});
pbar.addEventListener('pointermove', (e) => { if (scrub?.id === e.pointerId) scrubAt(e.clientX); });
pbar.addEventListener('pointerup', (e) => { if (scrub?.id === e.pointerId) { scrubAt(e.clientX); endScrub(true); } });
pbar.addEventListener('pointercancel', () => endScrub(false));
pbar.addEventListener('lostpointercapture', () => endScrub(false));
pbar.addEventListener('click', (e) => e.stopPropagation());
pbar.addEventListener('keydown', (e) => {
  const movement = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 };
  if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !seekDuration() || !(Object.hasOwn(movement, e.key) || e.key === 'Home' || e.key === 'End')) return;
  e.preventDefault();
  seekTo(e.key === 'Home' ? 0 : e.key === 'End' ? mediaNow.dur : curPos() + movement[e.key]);
});
setInterval(() => { if (!document.hidden && (isl.classList.contains('mini') || (isOpen && !isl.classList.contains('hasout'))) && mediaNow.status === 'Playing' && hasMusic()) renderProgress(); }, 250);
function refreshLive() {
  let t;
  for (const timer of timers) if (Number.isFinite(timer.due) && (!t || timer.due < t.due)) t = timer;
  const mus = !t && musHold();
  const sw = !t && !mus && swStart;
  const live = !!(t || mus || sw);
  const leaveLive = !live && isl.classList.contains('livemode');
  isl.classList.toggle('livemode', live && !isOpen); isl.classList.toggle('musiclive', mus); isl.classList.toggle('timerlive', Boolean(t || sw));
  if (live) { isl.classList.remove('idleinfo'); delete $('liveR').dataset.mode; }
  else if (leaveLive || !isOpen) idleInfo();
  if (t || sw) {
    if (isl.classList.contains('sneak')) clearSneak();
    const icon = $('liveL'), clock = $('liveR'), now = Date.now();
    const time = fmtT(t ? t.due - now : now - swStart);
    if (icon.textContent !== '⏱') icon.textContent = '⏱';
    if (clock.textContent !== time || clock.childElementCount) clock.textContent = time;
  } else if (mus) { if (!$('liveL').querySelector('.mini-art')) { $('liveL').innerHTML = '<span class="mini-art"></span>'; setTimeout(() => applyArt(mediaNow), 0); $('liveR').innerHTML = '<span class="wv"><b></b><b></b><b></b><b></b><b></b></span>'; } const tt = short((mediaNow.title || '') + (mediaNow.artist ? ' · ' + mediaNow.artist : ''), 34); if ($('liveM').textContent !== tt) $('liveM').textContent = tt; }
  if (!mus) {
    const label = t ? (t.label || 'Timer') : sw ? 'Stoppeklokke' : '';
    if ($('liveM').textContent !== label) $('liveM').textContent = label;
  }
  if (!isOpen) layout(); applyHidden();
}
setInterval(() => { if ((timers.length || swStart) && !document.hidden) refreshLive(); }, 1000);

// --- rotating placeholder hints (only while open, empty and focused) ---
const PLACEHOLDER_DEFAULT = 'Spør Notch om hva som helst';
const PLACEHOLDER_HINTS = ['Prøv «vær»', 'Prøv «timer 10 min»', 'Prøv «hva spilles»', 'Prøv «neste låt»', 'Prøv «sangtekst»', 'Prøv «klokka i Tokyo»', 'Prøv «dagen min»'];
let hintIdx = 0;
function cycleHint() {
  if (!isOpen || inp.value || document.activeElement !== inp) {
    if (!isOpen && inp.placeholder !== PLACEHOLDER_DEFAULT) inp.placeholder = PLACEHOLDER_DEFAULT;
    return;
  }
  hintIdx = (hintIdx + 1) % (PLACEHOLDER_HINTS.length + 1);
  inp.placeholder = hintIdx === 0 ? PLACEHOLDER_DEFAULT : PLACEHOLDER_HINTS[hintIdx - 1];
}
setInterval(cycleHint, 4000);
window.__cycleHint = cycleHint;

// --- input ---
const DEFAULT_CHIPS = $('chips').innerHTML; let sugT = null, sugList = [];
let composingCommand = false;
function renderChips(list, showDefaults = !inp.value.trim()) {
  const chips = $('chips'); sugList = list;
  chips.classList.toggle('matches', list.length > 0);
  // Rebuilding the chips replays their rise animation, so identical content stays untouched.
  const sig = (showDefaults && !list.length ? 'D' : 'M') + list.join('\u0001');
  if (chips.dataset.sig === sig) return;
  chips.dataset.sig = sig;
  chips.innerHTML = showDefaults && !list.length ? DEFAULT_CHIPS : '';
  list.forEach((s, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = s;
    b.style.setProperty('--i', i);
    if (i === 0) b.className = 'first';
    chips.appendChild(b);
  });
}
function acceptSuggestion(text) {
  clearTimeout(sugT); suggestionView++; hi = -1; historyDraft = null;
  inp.value = text; renderChips([]); inp.focus();
  inp.setSelectionRange(text.length, text.length);
}
async function refreshSuggestions(suggest = window.notch.suggest) {
  const q = inp.value, view = ++suggestionView;
  if (composingCommand || !q.trim()) { renderChips([]); return; }
  let list;
  try { list = await suggest(q); } catch { list = []; }
  if (isOpen && view === suggestionView && inp.value === q) renderChips(list || []);
}
function queueSuggestions() {
  clearTimeout(sugT); suggestionView++; hi = -1; historyDraft = null; renderChips([]);
  if (!composingCommand) sugT = setTimeout(() => refreshSuggestions(), 70);
}
inp.addEventListener('compositionstart', () => { composingCommand = true; queueSuggestions(); });
inp.addEventListener('compositionend', () => { composingCommand = false; queueSuggestions(); });
inp.addEventListener('input', queueSuggestions);
inp.addEventListener('input', () => { pulse('typing', 220); blip(520 + Math.random() * 120, .05, .02); });
inp.addEventListener('keydown', async (e) => {
  if (composingCommand || e.isComposing) return;
  if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && !e.isComposing && sugList.length && inp.value.trim()) { e.preventDefault(); acceptSuggestion(sugList[0]); return; }
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    if (e.isComposing || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || !hist.length || (hi < 0 && e.key === 'ArrowDown')) return;
    e.preventDefault(); clearTimeout(sugT); suggestionView++;
    if (hi < 0) historyDraft = { text: inp.value, start: inp.selectionStart, end: inp.selectionEnd, direction: inp.selectionDirection, suggestions: [...sugList] };
    hi = Math.max(-1, Math.min(hist.length - 1, hi + (e.key === 'ArrowUp' ? 1 : -1)));
    if (hi < 0 && historyDraft) {
      inp.value = historyDraft.text;
      inp.setSelectionRange(historyDraft.start, historyDraft.end, historyDraft.direction);
      renderChips(historyDraft.suggestions);
      historyDraft = null;
      if (!sugList.length && inp.value.trim()) sugT = setTimeout(() => refreshSuggestions(), 70);
    } else {
      inp.value = hist[hist.length - 1 - hi] || '';
      inp.setSelectionRange(inp.value.length, inp.value.length);
      renderChips([]);
    }
    return;
  }
  if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && !e.isComposing && !e.repeat) { e.preventDefault(); submitCommand(); }
});
async function submitCommand(run = window.notch.cmd) {
  const t = inp.value.trim(); if (!t) return;
  const view = ++commandView; suggestionView++;
  clearTimeout(sugT); clearTimeout(closeT); stopSpeech(); renderChips([], true); if (hist.at(-1) !== t) { hist.push(t); if (hist.length > 50) hist.shift(); window.notch.historyAdd?.(t); } hi = -1; historyDraft = null; inp.value = '';
  out.innerHTML = '<div class="dots" role="status" aria-label="Notch tenker"><i></i><i></i><i></i></div>'; out.scrollTop = 0; isl.classList.add('hasout', 'thinking');
  let r;
  try { r = await run(t); } catch { r = null; }
  if (!isOpen || view !== commandView) return;
  clearTimeout(closeT); stopSpeech();
  if (!r) r = { ok: false, text: 'Fikk ikke svar fra Notch. Prøv igjen.' };
  if (r.lyrics) { isl.classList.remove('thinking', 'hasout'); out.replaceChildren(); layout(); return; }
  if (r.nook) { window.notch.openNook(r.nookTab); return; }
  if (r.updating && updActive) { isl.classList.remove('thinking'); updCard(updActive); return; }
  const sub = r.speak && r.text && speakOn && !r.card && !r.files;
  if (sub) speakSubtitled(r.text, r);
  else {
    show(r); if (r.speak && r.text) speak(r.text);
    if (r.card && r.card.kind === 'timer') scheduleClose(3200);
    else if (r.ok && !r.files && r.card?.kind !== 'cal' && typeof r.text === 'string' && !r.text.includes('\n') && r.text.length < 90) scheduleClose(1800);
  }
}
$('closecmd').addEventListener('click', () => { commandView++; suggestionView++; stopSpeech(); window.notch.close(); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || composingCommand || e.isComposing || e.defaultPrevented || e.repeat) return;
  if (scrub) { e.preventDefault(); cancelSeekPreview(); return; }
  if (isl.classList.contains('wide')) { if (keyboardNook) window.notch.close(); else wideSet(false); return; }
  commandView++; suggestionView++; stopSpeech(); window.notch.close();
});
$('chips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && isOpen) acceptSuggestion(b.textContent); });
layout();

// Eyes: pupils follow the real pointer (main sends screen-relative coords), blink at random.
const eyeEls = [...document.querySelectorAll('#eyes .eye')];
const eyeMotion = matchMedia('(prefers-reduced-motion: reduce)');
function eyesVisible() {
  return look.eyes && !document.hidden && !eyeMotion.matches && !isl.matches('.idle:is(.livemode,.idleinfo,.hidden)');
}
function lookAt(x, y) {
  if (!eyesVisible()) return;
  const bounds = eyeEls.map(eye => eye.getBoundingClientRect());
  eyeEls.forEach((eye, index) => {
    const r = bounds[index]; if (!r.width || !r.height) return;
    const dx = x - r.left - r.width / 2, dy = y - r.top - r.height / 2;
    const scale = 1 / Math.max(120, Math.hypot(dx, dy));
    const pupil = eye.firstChild;
    const next = `translate(${(dx * scale * r.width * .22).toFixed(1)}px, ${(dy * scale * r.height * .2).toFixed(1)}px)`;
    if (pupil.style.transform !== next) pupil.style.transform = next;
  });
}
window.notch.on('pointer', (p) => lookAt(p.x, p.y));
window.__lookAt = lookAt;
const blinkEyes = (duration) => {
  if (!eyesVisible()) return false;
  eyeEls.forEach(eye => eye.classList.add('blink'));
  setTimeout(() => eyeEls.forEach(eye => eye.classList.remove('blink')), duration);
  return true;
};
(function blinkLoop() {
  setTimeout(() => {
    if (blinkEyes(130) && Math.random() < .2) setTimeout(() => blinkEyes(110), 350);
    blinkLoop();
  }, 2500 + Math.random() * 3500);
})();

// --- one-button update card ---
let updInfo = null, updActive = null;
function updCard(o, runUpdate = window.notch.updRun) {
  const set = (cls, msg) => { const c = out.querySelector('.upd'); if (c) { c.className = 'upd ' + cls; const status = c.querySelector('.umsg'); if (status.textContent !== msg) status.textContent = msg; } };
  if (o.phase === 'available') { updInfo = o; isl.classList.add('updavail'); return; }
  if (o.phase === 'none' || o.phase === 'current') { updInfo = null; isl.classList.remove('updavail'); }
  if (['checking', 'download', 'install', 'error'].includes(o.phase)) updActive = o;
  else updActive = null;
  if (o.phase === 'none') {
    const stale = out.querySelector('.upd.ready');
    if (stale) { stale.remove(); isl.classList.toggle('hasout', !!out.firstChild); layout(); }
    return;
  }
  if (!isOpen) return;
  isl.classList.remove('thinking');
  let c = out.querySelector('.upd');
  if (!c) { clearTimeout(closeT); stopSpeech(); out.innerHTML = '<div class="upd"><div class="uv"><span class="old"></span><svg viewBox="0 0 24 24" width="26" height="26"><path fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M5 12h14M13 6l6 6-6 6"/></svg><span class="new"></span></div><div class="ubar" role="progressbar" aria-label="Nedlasting av oppdatering" hidden><i></i></div><div class="umsg" role="status" aria-atomic="true"></div><button type="button" class="ubtn">Oppdater nå</button></div>'; c = out.querySelector('.upd'); isl.classList.add('hasout'); c.querySelector('.ubtn').onclick = async () => {
    const btn = c.querySelector('.ubtn'); if (btn.disabled) return;
    btn.disabled = true; set('run', 'Sjekker versjon…');
    const context = c.updateContext;
    try { const r = await runUpdate(); if (!r.ok && c.isConnected && c.updateContext === context) updCard({ ...context, phase: 'error', detail: r.text }, runUpdate); }
    catch { if (c.isConnected && c.updateContext === context) updCard({ ...context, phase: 'error', detail: 'Fikk ikke startet oppdateringen. Prøv igjen.' }, runUpdate); }
  }; layout(); }
  c.updateContext = o;
  c.querySelector('.uv').hidden = !o.from || !o.to;
  c.querySelector('.old').textContent = 'v' + (o.from || ''); c.querySelector('.new').textContent = 'v' + (o.to || '');
  const btn = c.querySelector('.ubtn');
  btn.hidden = !['ready', 'error'].includes(o.phase); btn.disabled = btn.hidden;
  const bar = c.querySelector('.ubar'), fill = bar.firstElementChild;
  const pct = Number.isFinite(o.pct) ? Math.max(0, Math.min(100, Math.round(o.pct))) : 0;
  bar.hidden = !['download', 'install'].includes(o.phase);
  if (o.phase === 'download') updateAttr(bar, 'aria-valuenow', String(pct));
  else bar.removeAttribute('aria-valuenow');
  bar.setAttribute('aria-label', o.phase === 'install' ? 'Installerer oppdatering' : 'Nedlasting av oppdatering');
  fill.style.transform = 'scaleX(' + (o.phase === 'install' ? 1 : o.phase === 'download' ? pct / 100 : 0) + ')';
  // The progressbar exposes each percentage, without announcing every tick over speech.
  const status = c.querySelector('.umsg');
  updateAttr(status, 'aria-live', o.phase === 'download' ? 'off' : 'polite');
  clearTimeout(closeT);
  if (o.phase === 'ready') { btn.textContent = 'Oppdater nå'; set('ready', 'Ny versjon tilgjengelig. Trykk for å oppdatere.'); }
  else if (o.phase === 'checking') set('run', 'Sjekker versjon…');
  else if (o.phase === 'current') set('', 'Notch er oppdatert' + (o.from ? ' (v' + o.from + ').' : '.'));
  else if (o.phase === 'download') set('run', 'Laster ned… ' + pct + '%');
  else if (o.phase === 'install') set('run install', 'Installerer i bakgrunnen. Notch starter på nytt.');
  else if (o.phase === 'error') { set('err', o.detail || ('Oppdateringen feilet på «' + (o.msg || '?') + '». Trykk for å prøve igjen.')); btn.textContent = 'Prøv igjen'; }
  layout();
}
window.notch.on('upd', updCard);
window.notch.updAvail().then((v) => { if (v) updCard(v); }).catch(() => {});
window.__upd = updCard;

// --- real audio visualizer (WASAPI loopback via display-media, no driver) ---
let viz = null, vizPending = null, vizRetryAt = 0, vizFrame = 0, vizT = 0;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const wantsViz = () => mediaNow.status === 'Playing' && !document.hidden && !reducedMotion.matches;
function vizStop() {
  vizPending = null;
  cancelAnimationFrame(vizFrame); vizFrame = 0;
  if (viz) { viz.st.getTracks().forEach(t => t.stop()); viz.ac.close().catch(() => {}); viz = null; }
  document.documentElement.classList.remove('vizlive');
  document.querySelectorAll('.wave b, .wv b, #bars b').forEach(b => b.style.removeProperty('transform'));
}
async function vizStart(capture = () => navigator.mediaDevices.getDisplayMedia({ audio: true, video: true })) {
  if (viz || vizPending || !wantsViz() || Date.now() < vizRetryAt) return;
  const request = vizPending = {};
  let st, ac;
  try {
    st = await capture();
    if (vizPending !== request || !wantsViz()) return;
    st.getVideoTracks().forEach(t => t.stop());
    if (!st.getAudioTracks().length) throw new Error('no audio');
    ac = new AudioContext(); const an = ac.createAnalyser(); an.fftSize = 128; an.smoothingTimeConstant = .72;
    ac.createMediaStreamSource(st).connect(an);
    const started = viz = { ac, an, st, buf: new Uint8Array(an.frequencyBinCount) };
    for (const track of st.getAudioTracks()) track.addEventListener('ended', () => { if (viz === started) vizStop(); }, { once: true });
    document.documentElement.classList.add('vizlive'); vizFrame = requestAnimationFrame(vizLoop);
  } catch { if (vizPending === request) vizRetryAt = Date.now() + 60000; }
  finally {
    if (viz?.st !== st) { st?.getTracks().forEach(t => t.stop()); ac?.close().catch(() => {}); }
    if (vizPending === request) vizPending = null;
  }
}
function vizLoop(n) {
  if (!viz || !wantsViz()) { vizStop(); return; }
  vizFrame = requestAnimationFrame(vizLoop);
  if (n - vizT < 40) return; vizT = n;
  viz.an.getByteFrequencyData(viz.buf); const bars = document.querySelectorAll('.wave b, .wv b, #bars b'); const B = viz.buf, m = Math.floor(B.length * .7);
  bars.forEach((b, i) => { const k = Math.floor(Math.pow(i / Math.max(1, bars.length - 1), 1.4) * (m - 2)) + 1; const v = Math.min(1, (B[k] / 255) * 1.35); b.style.transform = 'scaleY(' + (0.14 + v * .86).toFixed(2) + ')'; });
}
setInterval(() => { if (wantsViz()) vizStart(); }, 5000);
document.addEventListener('visibilitychange', () => { if (document.hidden) vizStop(); });
window.addEventListener('pagehide', vizStop);
reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) vizStop(); });

// --- Tray: file shelf (add via button or Portal, drag out, copy text) ---
let trayList = [];
const extOf = (n) => ((n.split('.').pop() || '').slice(0, 4)).toUpperCase();
function drawTray() {
  const box = $('tritems'), oldTiles = [...box.children];
  const focus = document.activeElement, oldTile = focus?.closest('.ti');
  const oldIndex = oldTiles.indexOf(oldTile), button = focus?.classList.contains('tx') ? '.tx' : '.tray-item';
  box.replaceChildren();
  if (!trayList.length) box.appendChild(el('<div class="none">Tomt. Legg til en fil, eller send fra iPhone med Portal.</div>'));
  for (const item of trayList.slice(0, 8)) {
    const tile = el('<div class="ti"><button class="tray-item" type="button"><span class="tk"></span><span class="tn"></span></button><button class="tx" type="button">×</button></div>');
    const isFile = item.kind === 'file'; tile.draggable = isFile; tile.dataset.itemId = String(item.id);
    tile.querySelector('.tk').textContent = isFile ? extOf(item.name) : 'Aa';
    tile.querySelector('.tn').textContent = item.name;
    const action = tile.querySelector('.tray-item'); action.setAttribute('aria-label', (isFile ? 'Åpne ' : 'Kopier ') + item.name);
    action.onclick = (event) => {
      event.stopPropagation();
      if (isFile) window.notch.openFile(item.v);
      else { window.notch.trayCopy(item.id); tile.classList.add('ok'); setTimeout(() => tile.classList.remove('ok'), 700); }
    };
    tile.ondragstart = (event) => { event.preventDefault(); if (isFile) window.notch.trayDrag(item.id); };
    const remove = tile.querySelector('.tx'); remove.setAttribute('aria-label', 'Fjern ' + item.name + ' fra Tray');
    remove.onclick = (event) => { event.stopPropagation(); window.notch.trayRemove(item.id); };
    box.appendChild(tile);
  }
  if (oldIndex >= 0 && isl.classList.contains('wide') && $('nook').dataset.tab === 'tray') {
    const tiles = [...box.querySelectorAll('.ti')];
    const next = tiles.find(tile => tile.dataset.itemId === oldTile.dataset.itemId) || tiles[Math.min(oldIndex, tiles.length - 1)];
    (next?.querySelector(button) || $('tradd')).focus({ preventScroll: true });
  }
}
window.notch.on('tray', (l) => { trayList = l; drawTray(); });
window.notch.trayList().then((l) => { trayList = l; drawTray(); });
$('tradd').addEventListener('click', async (e) => { e.stopPropagation(); trayList = await window.notch.trayAdd(); drawTray(); });
window.__setTray = (l) => { trayList = l; drawTray(); };

// --- pop: short system notice in the island (charging, battery low) ---
let popT = null;
function clearPop() {
  clearTimeout(popT); popT = null;
  if (!isl.classList.contains('pop')) return;
  isl.classList.remove('pop'); applyHidden(); layout();
}
function popNow(icon, text, val, ms) {
  if (isOpen || isl.classList.contains('wide') || isl.classList.contains('mini')) return;
  const banner = $('pop'); banner.querySelector('.pi').innerHTML = icon;
  const title = banner.querySelector('.pt'); title.textContent = text; title.title = text;
  const value = banner.querySelector('.pv'); value.textContent = val || ''; value.title = val || '';
  clearSneak(); isl.classList.add('pop'); applyHidden(); layout(); clearTimeout(popT); popT = setTimeout(clearPop, ms || 2800);
}
window.__pop = popNow;
const BTI = '<svg viewBox="0 0 24 24" width="16" height="16"><path fill="none" stroke="#5aa0ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M7 7l10 10-5 5V2l5 5L7 17"/></svg>';
const HPI = '<svg viewBox="0 0 24 24" width="18" height="18"><path fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" d="M4 15v-3a8 8 0 0116 0v3"/><rect x="2.8" y="13.5" width="4.8" height="7" rx="2.3" fill="#fff"/><rect x="16.4" y="13.5" width="4.8" height="7" rx="2.3" fill="#fff"/></svg>';
const HPNAME = /airpods|buds|headset|headphone|earbud|headpon|\bwh-|\bwf-|sony|bose|jbl|beats|marshall|soundcore|linkbuds|momentum|sennheiser|jabra|quiet ?comfort|\bqc\b/i;
const VOLI = (m, v) => '<svg viewBox="0 0 24 24" width="16" height="16"><path fill="#fff" d="M3 9v6h4l5 4V5L7 9z"/>' + (m || v === 0 ? '<path stroke="#ff453a" stroke-width="2" stroke-linecap="round" d="M16 9l5 6m0-6l-5 6"/>' : '<path fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" d="M15.5 8.5a5 5 0 010 7' + (v > 50 ? 'M18 6a8.5 8.5 0 010 12' : '') + '"/>') + '</svg>';
window.notch.on('pop', (d) => { if (d.kind === 'vol') popNow(VOLI(d.mute, d.vol), d.mute ? 'Lyd av' : 'Lyd', d.mute ? '' : d.vol + '%', 1600); else popNow(HPNAME.test(d.text || '') ? HPI : BTI, d.text, d.battery != null ? 'Tilkoblet · ' + d.battery + '%' : d.val, 3500); });
const BOLTI = '<svg viewBox="0 0 24 24" width="16" height="16"><path fill="#4cd964" d="M13 2L4.5 13.5H11L10 22l9-12h-6.5z"/></svg>', LOWI = '<svg viewBox="0 0 24 24" width="16" height="16"><path fill="#ff453a" d="M3 8h15a1 1 0 011 1v1.5h1.5v3H19V15a1 1 0 01-1 1H3a1 1 0 01-1-1V9a1 1 0 011-1zm1.5 2v4h4v-4z"/></svg>';
if (navigator.getBattery) navigator.getBattery().then((b) => { let first = true, low = false;
  b.addEventListener('chargingchange', () => { popNow(b.charging ? BOLTI : LOWI, b.charging ? 'Lader' : 'Strøm koblet fra', Math.round(b.level * 100) + '%'); });
  b.addEventListener('levelchange', () => { const l = Math.round(b.level * 100); if (!b.charging && l <= 20 && !low) { low = true; popNow(LOWI, 'Lavt batteri', l + '%', 4000); } if (l > 25) low = false; });
}).catch(() => {});

// --- Apper: launcher tiles in the Nook ---
const APPT = [['Chrome', '#4285f4', 'åpne chrome'], ['YouTube', '#ff0033', 'åpne youtube'], ['Spotify', '#1db954', 'åpne spotify'], ['Discord', '#5865f2', 'åpne discord'], ['WhatsApp', '#25d366', 'åpne whatsapp'], ['Filer', '#f5b942', 'åpne filutforsker'], ['Kalkulator', '#8e8e93', 'åpne kalkulator'], ['Innstillinger', '#636366', 'åpne innstillinger']];
const APAL = ['#5aa0ff', '#b36bff', '#ff6ab0', '#4ade80', '#f5b942', '#ff7a59', '#38bdf8', '#a3e635'];
function acolor(n) { let h = 0; for (let i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0; return APAL[h % APAL.length]; }
let customApps = [], appLaunch = 0;
async function launchNookApp(tile, cmd = window.notch.cmd) {
  const attempt = ++appLaunch, status = $('appstatus');
  status.textContent = 'Åpner ' + tile.n + '…';
  try {
    const result = await cmd(tile.cmd);
    if (attempt !== appLaunch) return;
    status.textContent = result?.ok ? '' : 'Klarte ikke å åpne ' + tile.n + '.';
  } catch {
    if (attempt === appLaunch) status.textContent = 'Klarte ikke å åpne ' + tile.n + '.';
  }
}
function renderApps() {
  const g = $('appgrid'); if (!g) return;
  const tiles = APPT.map((a) => ({ n: a[0], c: a[1], cmd: a[2] })).concat(customApps.map((a) => ({ n: a.name, c: acolor(a.name), cmd: 'åpne ' + a.name, custom: 1 })));
  g.innerHTML = tiles.map((t, i) => '<button type="button" class="at' + (t.custom ? ' custom' : '') + '" data-i="' + i + '"' + (t.custom ? ' title="Høyreklikk for å fjerne"' : '') + '><span style="background:' + t.c + '">' + esc(t.n[0].toUpperCase()) + '</span><b>' + esc(t.n) + '</b></button>').join('') + '<button type="button" class="at add" title="Legg til egen app"><span>+</span><b>Legg til</b></button>';
  g.querySelectorAll('.at').forEach((e) => {
    if (e.classList.contains('add')) { e.addEventListener('click', (ev) => { ev.stopPropagation(); appAddForm(g); }); return; }
    const t = tiles[+e.dataset.i];
    e.addEventListener('click', (ev) => { ev.stopPropagation(); e.classList.add('go'); setTimeout(() => e.classList.remove('go'), 500); launchNookApp(t); });
    if (t.custom) e.addEventListener('contextmenu', (ev) => { ev.preventDefault(); ev.stopPropagation(); if (window.notch.appsDel) window.notch.appsDel(t.n).then((l) => { customApps = l || []; renderApps(); }).catch(() => {}); });
  });
}
function appAddForm(g) {
  const add = g.querySelector('.at.add'); if (!add || g.querySelector('.atform')) return;
  add.hidden = true;
  const f = el('<form class="atform"><input type="text" aria-label="Appnavn" placeholder="Appnavn, f.eks. Roblox" maxlength="20" spellcheck="false" required><button type="submit">Legg til</button><button type="button">Avbryt</button></form>');
  const [save, cancel] = f.querySelectorAll('button');
  const input = f.querySelector('input');
  const close = () => { f.remove(); add.hidden = false; add.focus(); layout(); };
  cancel.onclick = close;
  f.onsubmit = async (event) => {
    event.preventDefault();
    const name = input.value.trim(); if (!name || save.disabled) return;
    save.disabled = true;
    try { customApps = await window.notch.appsAdd(name); renderApps(); g.querySelector('.at.add')?.focus(); layout(); }
    catch { save.disabled = false; save.textContent = 'Prøv igjen'; }
  };
  f.onkeydown = (event) => { if (event.key === 'Escape') { event.stopPropagation(); close(); } };
  g.prepend(f); g.scrollTop = 0; input.focus(); layout();
}
renderApps();

// --- perf log: frame times during island animations (copied with «kopier feillogg») ---
(function () {
  let run = false;
  isl.addEventListener('transitionrun', (e) => {
    if (run || (e.propertyName !== 'width' && e.propertyName !== 'height')) return; run = true;
    const t0 = performance.now(); let last = t0, n = 0, worst = 0, long = 0;
    (function f(t) {
      const d = t - last; last = t; n++; if (d > worst) worst = d; if (d > 25) long++;
      if (t - t0 < 700) requestAnimationFrame(f);
      else { run = false; try { window.notch.perf({ cls: isl.className.replace(/\s+/g, '.').slice(0, 40), frames: n, fps: Math.round(n / ((t - t0) / 1000)), worstMs: Math.round(worst), longFrames: long }); } catch {} }
    })(t0);
  });
})();
