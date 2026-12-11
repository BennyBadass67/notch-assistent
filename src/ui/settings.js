const $ = (id) => document.getElementById(id);
const KEYOPTS = [['left-ctrl', 'Venstre Ctrl'], ['right-ctrl', 'Høyre Ctrl'], ['left-alt', 'Venstre Alt'], ['right-alt', 'Høyre Alt (AltGr)'], ['none', 'Av']];
for (const id of ['textKey']) $(id).innerHTML = KEYOPTS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
const FLAGS = ['screenAI', 'clipboardHistory', 'control', 'proactive', 'startup', 'showIdle', 'alwaysOnTop', 'closeOnBlur', 'speak', 'music', 'aiEnabled', 'autoUpdate', 'autoInstall'];
for (const id of ['quietFrom', 'quietTo']) $(id).innerHTML = Array.from({ length: 24 }, (_, h) => `<option value="${h}">${String(h).padStart(2, '0')}:00</option>`).join('');
function fill(cfg) { for (const k of ['textKey', 'voice', 'aiMode', 'proactiveLevel', 'quietFrom', 'quietTo', 'mediaSource']) $(k).value = cfg[k]; for (const k of FLAGS) $(k).checked = !!cfg[k]; }
function ustate(s) { $('ures').textContent = ({ idle: '', checking: 'Sjekker…', uptodate: 'Du har siste versjon.', downloading: `Laster ned v${s.next} (${s.progress}%)`, ready: `v${s.next} er klar`, error: s.error || 'Feil' })[s.state] || ''; }
window.notch.settings.get().then(({ cfg, version, update }) => { $('ver').textContent = 'v' + version; fill(cfg); ustate(update); });
for (const k of ['textKey', 'voice', 'aiMode', 'proactiveLevel', 'quietFrom', 'quietTo', 'mediaSource']) $(k).onchange = async () => fill(await window.notch.settings.set({ [k]: $(k).value }));
for (const k of FLAGS) $(k).onchange = async () => fill(await window.notch.settings.set({ [k]: $(k).checked }));
$('upd').onclick = async () => { $('ures').textContent = 'Sjekker…'; const r = await window.notch.settings.update(); $('ures').textContent = r.text; };
$('aitest').onclick = async () => { $('aires').textContent = 'Tester…'; const r = await window.notch.settings.aiTest(); $('aires').textContent = r.text; };
window.notch.on('update-state', ustate);

$('ttstest').onclick = () => window.notch.settings.ttsTest();

const LK = ['c1', 'c2', 'c3', 'glow', 'radius', 'width', 'fs', 'bg', 'speed', 'op', 'tc', 'font', 'iw', 'ih', 'ir', 'ig', 'breathe', 'ishow', 'snd', 'eyes', 'es', 'ec', 'ears'];
const isChk = (k) => $(k).type === 'checkbox';
const PRESETS = { 'Standard': {}, 'Glass': { theme: 'glass' }, 'Lys': { theme: 'light' }, 'Mørk': { theme: 'dark' }, 'macOS': { iw: 190, ih: 32, ir: 11, ig: 0, breathe: 0, bg: 'black', radius: 30, glow: 90, c1: '#5aa0ff', c2: '#b36bff', c3: '#ff6ab0' }, 'Neon': { c1: '#00ffd5', c2: '#7a5cff', c3: '#ff3df2', glow: 130, bg: 'black', radius: 36, speed: 130 }, 'Solnedgang': { c1: '#ff7a3c', c2: '#ff3d77', c3: '#ffc23c', glow: 110, bg: 'plum' }, 'Hav': { c1: '#3cc8ff', c2: '#3c7aff', c3: '#3cffd0', glow: 90, bg: 'navy', speed: 90 }, 'Skog': { c1: '#6bff8f', c2: '#2fd0a0', c3: '#d9ff6b', bg: 'forest' }, 'Minimal': { c1: '#cccccc', c2: '#888888', c3: '#ffffff', glow: 25, bg: 'graphite', radius: 22, width: 560, font: 'system' } };
for (const [n, p] of Object.entries(PRESETS)) { const b = document.createElement('button'); b.textContent = n; b.onclick = async () => fillLook((await window.notch.settings.set({ look: Object.assign({}, window.__ld, p) })).look); document.getElementById('presets').appendChild(b); }
function fillLook(l) { for (const k of LK) { if (isChk(k)) $(k).checked = !!l[k]; else $(k).value = l[k]; } }
window.notch.settings.get().then(({ cfg, defaults }) => { fillLook(cfg.look); window.__ld = defaults.look; });
for (const k of LK) $(k)[isChk(k) ? 'onchange' : 'oninput'] = () => { const v = isChk(k) ? ($(k).checked ? 1 : 0) : $(k).type === 'range' ? Number($(k).value) : $(k).value; window.notch.settings.set({ look: { [k]: v } }); };
$('lookreset').onclick = async () => fillLook((await window.notch.settings.set({ look: window.__ld })).look);

$('logbtn').onclick = async () => { const b = $('logbox'); b.style.display = 'block'; b.textContent = await window.notch.settings.log(); b.scrollTop = b.scrollHeight; };

window.notch.on('local-progress', (t) => { $('localres').textContent = t; });
$('localon').onclick = async () => { $('localon').disabled = true; $('localres').textContent = 'Starter…'; const r = await window.notch.settings.localInstall(); $('localres').textContent = r.text; $('localon').disabled = false; };
$('localoff').onclick = async () => { await window.notch.settings.localOff(); $('localres').textContent = 'Av. Bruker bare skymodellen.'; };

$('eyetest').onclick = async () => { const r = await window.notch.settings.eyesTest(); $('eyes').checked = true; $('eyeres').textContent = r.text; };

// Canopy-style sidebar: one section at a time
(function () {
  const secs = Array.from(document.querySelectorAll('body > section')); if (!secs.length) return;
  const h1 = document.querySelector('body > h1'); const nav = document.createElement('nav'); nav.id = 'nav'; const main = document.createElement('main'); main.id = 'mn';
  const ICON = { 0: '⌨', 1: '⚙', 2: '🎨' };
  const side = document.createElement('div'); side.className = 'brand'; if (h1) { side.appendChild(h1); }
  nav.appendChild(side);
  const sel = (i) => { secs.forEach((x, j) => { x.style.display = j === i ? 'block' : 'none'; }); nav.querySelectorAll('a').forEach((a, j) => a.classList.toggle('on', j === i)); main.scrollTop = 0; };
  secs.forEach((x, i) => { const t = (x.querySelector('h2') || {}).textContent || 'Seksjon ' + (i + 1); const a = document.createElement('a'); a.textContent = t.replace(/\(.*?\)/g, '').trim(); a.onclick = () => sel(i); nav.appendChild(a); main.appendChild(x); });
  document.body.appendChild(nav); document.body.appendChild(main); document.body.classList.add('side'); sel(0);
})();
