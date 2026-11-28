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
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.notch.close(); });
report();
