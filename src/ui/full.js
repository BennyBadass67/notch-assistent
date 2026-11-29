const $ = (id) => document.getElementById(id);
const B = document.body; let m = { status: 'none' }, ly = { k: '', lines: null }, idx = -2, words = [], artData = '';
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mm = (x) => { x = Math.max(0, Math.round(x)); return Math.floor(x / 60) + ':' + String(x % 60).padStart(2, '0'); };
const DAYS = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'], MON = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
function clock() { const d = new Date(); $('hh').textContent = d.getHours(); $('mm').textContent = String(d.getMinutes()).padStart(2, '0'); $('date').textContent = DAYS[d.getDay()] + ' ' + d.getDate() + '. ' + MON[d.getMonth()]; }
clock(); setInterval(clock, 1000);
const BOLT = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M13 2L4.5 13.5H11L10 22l9-12h-6.5z"/></svg>', BAT = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M3 8h15a1 1 0 011 1v1.5h1.5v3H19V15a1 1 0 01-1 1H3a1 1 0 01-1-1V9a1 1 0 011-1zm1.5 2v4h12.5v-4z"/></svg>';
if (navigator.getBattery) navigator.getBattery().then((b) => { const f = () => { $('bat').innerHTML = (b.charging ? BOLT : BAT) + Math.round(b.level * 100) + '%'; }; f(); b.onlevelchange = f; b.onchargingchange = f; }).catch(() => {});
function avg(src, cb) { const im = new Image(); im.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 8, 8); const d = x.getImageData(0, 0, 8, 8).data; let R = 0, G = 0, B2 = 0, n = 0; for (let i = 0; i < d.length; i += 4) { const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]), w = 1 + (mx - mn) / 40; R += d[i] * w; G += d[i + 1] * w; B2 += d[i + 2] * w; n += w; } cb('rgb(' + Math.min(255, R / n * 1.25 | 0) + ',' + Math.min(255, G / n * 1.25 | 0) + ',' + Math.min(255, B2 / n * 1.25 | 0) + ')'); } catch { cb(''); } }; im.src = src; }
function setLy(i) { lyIdx = i; const L = ly.lines, box = $('ly'); words = []; if (!L || i < 0 || !L[i] || !L[i].s) { box.innerHTML = ''; return; } const ws = L[i].s.split(/\s+/), tot = ws.reduce((a, w) => a + w.length + 1, 0); let cum = 0; box.innerHTML = '<div class="pl">' + (L[i - 1] ? esc(L[i - 1].s) : '') + '</div><div class="cl">' + ws.map((w) => { words.push(cum / tot); cum += w.length + 1; return '<span>' + esc(w) + '</span>'; }).join(' ') + '</div><div class="nl">' + (L[i + 1] ? esc(L[i + 1].s) : '') + '</div>'; }
let lyIdx = -2;
const cur = () => (m.pos || 0) + (m.status === 'Playing' ? (Date.now() - (m.posAt || Date.now())) / 1000 : 0);
function apply(n) {
  n = n || { status: 'none' }; const k = (n.title || '') + '|' + (n.artist || ''), pk = (m.title || '') + '|' + (m.artist || '');
  if (n.status !== 'none' && n.status === m.status && k === pk && !n.art) { m.pos = n.pos; m.dur = n.dur; m.posAt = Date.now(); return; }
  n.posAt = Date.now(); const on = n.status !== 'none' && (n.title || n.artist); m = n;
  B.classList.toggle('music', !!on); B.classList.toggle('playing', !!on && n.status === 'Playing');
  $('tt').textContent = n.title || ''; $('ar').textContent = n.artist || '';
  if (n.art) { artData = 'data:image/jpeg;base64,' + n.art; artK = k; } else if (k !== artK) { artData = ''; artK = k; }
  $('cover').style.backgroundImage = artData ? 'url("' + artData + '")' : ''; $('bg').style.backgroundImage = artData ? 'url("' + artData + '")' : ''; $('bg').classList.toggle('art', !!artData); B.classList.toggle('art', !!artData);
  if (artData) avg(artData, (c) => document.documentElement.style.setProperty('--mc', c || '#6a7cff'));
  if (on && n.title && k !== ly.k) { ly = { k, lines: null }; lyIdx = -2; setLy(-1); window.notch.lyrics({ title: n.title, artist: n.artist, dur: n.dur }).then((l) => { if (ly.k === k) ly.lines = l; }).catch(() => {}); }
}
let artK = '';
window.notch.on('media', apply); window.__setMedia = apply; window.__setLyrics = (l, p) => { ly = { k: (m.title || '') + '|' + (m.artist || ''), lines: l }; lyIdx = -2; if (p != null) { m.pos = p; m.posAt = Date.now(); } };
setInterval(() => {
  if (!B.classList.contains('music')) return; const t = cur(), d = m.dur || 0, p = Math.min(t, d || 1e9);
  $('pfill').style.width = d > 0 ? p / d * 100 + '%' : '0%'; document.querySelector('.t1').textContent = mm(p); document.querySelector('.t2').textContent = d > 0 ? '-' + mm(d - p) : '';
  const L = ly.lines; if (!L) return; let i = -1; for (let k = 0; k < L.length; k++) { if (L[k].t <= t + 0.15) i = k; else break; } if (i !== lyIdx) setLy(i);
  if (i >= 0) { const dur = Math.min(Math.max(((L[i + 1] ? L[i + 1].t : L[i].t + 5) - L[i].t) * 0.85, 0.8), 7), f = (t + 0.15 - L[i].t) / dur; $('ly').querySelectorAll('.cl span').forEach((e, n) => e.classList.toggle('on', f >= words[n])); }
}, 120);
document.querySelectorAll('.mc button').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); window.notch.media(b.dataset.c); }));
$('pbar').addEventListener('click', (e) => { const r = $('pbar').getBoundingClientRect(); if (m.dur > 0) { const x = (e.clientX - r.left) / r.width * m.dur; m.pos = x; m.posAt = Date.now(); window.notch.media('seek ' + x.toFixed(1)); } });
addEventListener('keydown', (e) => { if (e.key === 'Escape') window.notch.fullClose(); });
$('stage').addEventListener('dblclick', () => window.notch.fullClose());
window.notch.fullReady && window.notch.fullReady();
