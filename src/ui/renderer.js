const $ = (id) => document.getElementById(id);
const isl = $('island'), inp = $('inp'), out = $('out'), content = $('content');
let isOpen = false, speaking = false, closeT = null, hover = false, audio = null, timers = [], speakOn = true;
const hist = []; let hi = -1;

// --- sizing: island size is driven by CSS vars and animated with transform-friendly spring easing ---
function setSize(w, h, r) { isl.style.setProperty('--w', w + 'px'); isl.style.setProperty('--h', h + 'px'); isl.style.setProperty('--r', r + 'px'); }
function layout() {
  if (isOpen) setSize(620, Math.min(420, content.offsetHeight), 30);
  else if (isl.classList.contains('livemode')) setSize(236, 32, 16);
  else setSize(170, 30, 15);
}
new ResizeObserver(() => { if (isOpen) layout(); }).observe(content);

// --- mouse passthrough: only interactive while open and hovering the island ---
let interactive = false;
function setInteractive(v) { if (v !== interactive) { interactive = v; window.notch.interactive(v); } }
document.addEventListener('mousemove', (e) => { const r = isl.getBoundingClientRect(); hover = isOpen && e.clientX >= r.left && e.clientX <= r.right && e.clientY <= r.bottom + 2; setInteractive(hover); });
document.addEventListener('mouseleave', () => { hover = false; setInteractive(false); });

function words(el, text, cls) {
  const frag = document.createDocumentFragment(); const ws = text.split(/(\s+)/); let i = 0;
  const step = Math.min(16, 700 / Math.max(1, ws.length));
  for (const w of ws) { if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(w)); continue; } const s = document.createElement('span'); s.className = 'w'; s.style.setProperty('--i', i++); s.style.animationDelay = (i * step) + 'ms'; s.textContent = w; frag.appendChild(s); }
  const d = document.createElement('div'); if (cls) d.className = cls; d.appendChild(frag); el.appendChild(d);
}
function show(r) {
  out.innerHTML = '';
  if (r.text) words(out, r.text, r.ok ? '' : 'err');
  (r.files || []).forEach(f => { const a = document.createElement('a'); a.className = 'file'; a.textContent = f; a.onclick = () => window.notch.reveal(f); a.ondblclick = () => window.notch.openFile(f); out.appendChild(a); });
  isl.classList.toggle('hasout', !!out.firstChild);
}
function scheduleClose(ms) { clearTimeout(closeT); closeT = setTimeout(() => { if (!inp.value && !hover && !speaking) window.notch.close(); else if (speaking || hover) scheduleClose(1500); }, ms); }

// --- speech out ---
function stopSpeech() { if (audio) { audio.pause(); audio = null; } try { speechSynthesis.cancel(); } catch {} setSpeaking(false); }
function setSpeaking(v) { speaking = v; isl.classList.toggle('speaking', v); }
async function speak(text) {
  stopSpeech(); if (!speakOn || !text) return;
  setSpeaking(true);
  const res = await window.notch.tts(text);
  if (res && res.ok && res.parts.length) {
    let i = 0;
    const next = () => {
      if (i >= res.parts.length) { audio = null; setSpeaking(false); if (isOpen) scheduleClose(2500); return; }
      const a = new Audio(URL.createObjectURL(new Blob([res.parts[i++]], { type: 'audio/mpeg' }))); audio = a; a.onended = next; a.onerror = () => { audio = null; setSpeaking(false); };
      a.play().catch(() => { audio = null; setSpeaking(false); });
    };
    next(); return;
  }
  // last resort: Windows' own voices
  try {
    const voices = speechSynthesis.getVoices(); const v = voices.find(x => /^(nb|no|nn)/i.test(x.lang));
    if (v) { const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.onend = () => { setSpeaking(false); if (isOpen) scheduleClose(2500); }; speechSynthesis.speak(u); return; }
  } catch {}
  setSpeaking(false);
}

// --- open/close ---
window.notch.on('state', ({ open, speak: sp }) => {
  isOpen = open; if (sp !== undefined) speakOn = sp;
  if (open) { isl.classList.remove('idle', 'hidden'); isl.classList.add('open'); out.innerHTML = ''; isl.classList.remove('hasout'); inp.value = ''; layout(); setTimeout(() => inp.focus(), 40); }
  else { stopSpeech(); clearTimeout(closeT); isl.classList.remove('open'); isl.classList.add('idle'); setInteractive(false); inp.blur(); refreshLive(); layout(); applyHidden(); }
});
let showIdle = true;
function applyHidden() { isl.classList.toggle('hidden', !isOpen && !showIdle && !isl.classList.contains('livemode') && !speaking); }
window.notch.on('config', (c) => { showIdle = c.showIdle; speakOn = c.speak; applyHidden(); });
window.notch.on('toast', ({ title, body, speak: sp }) => { out.innerHTML = ''; words(out, title + ': ' + body, 'toast'); isl.classList.add('hasout'); if (sp) speak(body); scheduleClose(6000); });
window.notch.on('timers', (t) => { timers = t; refreshLive(); });

// --- live activity (timer countdown in the idle notch) ---
function fmt(ms) { const s = Math.max(0, Math.round(ms / 1000)), m = Math.floor(s / 60); return m + ':' + String(s % 60).padStart(2, '0'); }
function refreshLive() {
  const t = timers.slice().sort((a, b) => a.due - b.due)[0];
  isl.classList.toggle('livemode', !!t && !isOpen);
  if (t) { $('liveL').textContent = '⏱'; $('liveR').textContent = fmt(t.due - Date.now()); }
  if (!isOpen) layout(); applyHidden();
}
setInterval(() => { if (timers.length && !document.hidden) refreshLive(); }, 1000);

// --- input ---
inp.addEventListener('keydown', async (e) => {
  if (e.key === 'ArrowUp') { if (hist.length) { hi = Math.min(hist.length - 1, hi + 1); inp.value = hist[hist.length - 1 - hi]; } e.preventDefault(); return; }
  if (e.key === 'ArrowDown') { hi = Math.max(-1, hi - 1); inp.value = hi < 0 ? '' : hist[hist.length - 1 - hi]; e.preventDefault(); return; }
  if (e.key === 'Enter') {
    const t = inp.value.trim(); if (!t) return;
    clearTimeout(closeT); stopSpeech(); hist.push(t); hi = -1; inp.value = '';
    out.innerHTML = ''; words(out, '…', ''); isl.classList.add('hasout');
    const r = await window.notch.cmd(t); show(r);
    if (r.speak && r.text) speak(r.text);
    else if (r.ok && !r.files && !/\n/.test(r.text) && r.text.length < 90) scheduleClose(1800);
  }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { stopSpeech(); window.notch.close(); } });
$('chips').addEventListener('click', (e) => { if (e.target.tagName === 'SPAN') { inp.value = e.target.textContent; inp.focus(); } });
layout();
