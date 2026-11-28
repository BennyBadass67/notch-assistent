const $ = (id) => document.getElementById(id);
const nt = $('notch'), inp = $('inp'), out = $('out');
let closeT = null; const hist = []; let hi = -1;
function report() { requestAnimationFrame(() => window.notch.size(nt.scrollHeight)); }
function esc(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }
function show(r) {
  out.innerHTML = '';
  if (r.text) { const d = document.createElement('div'); d.className = r.ok ? 'ok' : 'err'; d.textContent = r.text; out.appendChild(d); }
  (r.files || []).forEach(f => { const a = document.createElement('a'); a.className = 'file'; a.textContent = f; a.title = 'Klikk: vis i mappe. Dobbeltklikk: åpne';
    a.onclick = () => window.notch.reveal(f); a.ondblclick = () => window.notch.openFile(f); out.appendChild(a); });
  report();
}
window.notch.on('state', ({ open }) => {
  if (open) { nt.classList.remove('idle'); out.innerHTML = ''; inp.value = ''; setTimeout(() => { inp.focus(); report(); }, 30); report(); }
  else { nt.classList.add('idle'); }
});
window.notch.on('toast', ({ title, body }) => { out.innerHTML = ''; const d = document.createElement('div'); d.className = 'toast'; d.textContent = title + ': ' + body; out.appendChild(d); report(); });
inp.addEventListener('keydown', async (e) => {
  if (e.key === 'Escape') { window.notch.close(); return; }
  if (e.key === 'ArrowUp') { if (hist.length) { hi = Math.min(hist.length - 1, hi + 1); inp.value = hist[hist.length - 1 - hi]; } e.preventDefault(); return; }
  if (e.key === 'ArrowDown') { hi = Math.max(-1, hi - 1); inp.value = hi < 0 ? '' : hist[hist.length - 1 - hi]; e.preventDefault(); return; }
  if (e.key === 'Enter') {
    const t = inp.value.trim(); if (!t) return;
    clearTimeout(closeT); hist.push(t); hi = -1; inp.value = ''; out.innerHTML = '<div class="ok">…</div>'; report();
    const r = await window.notch.cmd(t); show(r);
    const quick = r.ok && !r.files && !/\n/.test(r.text) && r.text.length < 80;
    if (quick) closeT = setTimeout(() => { if (!inp.value) window.notch.close(); }, 1600);
  }
});

// ---------- voice: record 16 kHz mono WAV, stop on silence, send to Whisper (norsk) ----------
let rec = null;
function wav(samples, rate) {
  const b = new ArrayBuffer(44 + samples.length * 2), v = new DataView(b);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) { const s = Math.max(-1, Math.min(1, samples[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  return b;
}
async function startRec() {
  if (rec) { stopRec(); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }); }
  catch (e) { show({ ok: false, text: 'Fikk ikke tilgang til mikrofonen. Sjekk Windows: Innstillinger > Personvern > Mikrofon.' }); return; }
  const ctx = new AudioContext({ sampleRate: 16000 }); const src = ctx.createMediaStreamSource(stream);
  const proc = ctx.createScriptProcessor(4096, 1, 1); const chunks = []; let spoke = false, silentFor = 0, total = 0;
  proc.onaudioprocess = (ev) => {
    const d = ev.inputBuffer.getChannelData(0); chunks.push(new Float32Array(d)); total += d.length;
    let e = 0; for (let i = 0; i < d.length; i++) e += d[i] * d[i]; e = Math.sqrt(e / d.length);
    if (e > 0.015) { spoke = true; silentFor = 0; } else silentFor += d.length / 16000;
    if ((spoke && silentFor > 1.3) || total / 16000 > 15 || (!spoke && silentFor > 6)) stopRec();
  };
  src.connect(proc); proc.connect(ctx.destination);
  rec = { stream, ctx, proc, chunks, get spoke() { return spoke; } };
  nt.classList.add('rec'); window.notch.recording(true); out.innerHTML = '<div class="ok">Lytter… (snakk, jeg stopper selv)</div>'; report();
}
async function stopRec() {
  const r = rec; if (!r) return; rec = null;
  r.proc.disconnect(); r.stream.getTracks().forEach(t => t.stop()); r.ctx.close();
  nt.classList.remove('rec'); window.notch.recording(false);
  if (!r.spoke) { show({ ok: false, text: 'Hørte ingenting. Prøv igjen.' }); return; }
  out.innerHTML = '<div class="ok">Tolker…</div>'; report();
  const n = r.chunks.reduce((a, c) => a + c.length, 0), all = new Float32Array(n); let o = 0; for (const c of r.chunks) { all.set(c, o); o += c.length; }
  const res = await window.notch.transcribe(wav(all, 16000));
  if (!res.ok) { show({ ok: false, text: 'Fikk ikke kontakt med talegjenkjenningen (nett?). Du kan skrive i stedet.' }); return; }
  if (!res.text) { show({ ok: false, text: 'Fikk ikke tak i hva du sa. Prøv igjen.' }); return; }
  inp.value = res.text; out.innerHTML = '<div class="ok">«' + esc(res.text) + '»</div>'; report();
  const rr = await window.notch.cmd(res.text); inp.value = ''; show({ ok: rr.ok, text: '«' + res.text + '»\n' + rr.text, files: rr.files });
}
window.notch.on('voice-start', startRec);
$('mic').onclick = () => startRec();
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (rec) { rec.spoke; rec.chunks.length = 0; const x = rec; rec = null; x.proc.disconnect(); x.stream.getTracks().forEach(t => t.stop()); x.ctx.close(); nt.classList.remove('rec'); window.notch.recording(false); } window.notch.close(); } });
report();
