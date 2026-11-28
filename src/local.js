'use strict';
// One-click local model: installs Ollama silently (per-user) if missing, then pulls a small quantised model. No terminal needed.
const fs = require('fs'), os = require('os'), path = require('path'), { spawn, execFile } = require('child_process');
const BASE = 'http://127.0.0.1:11434'; const MODEL = 'qwen2.5:1.5b';
async function up() { try { const r = await fetch(BASE + '/api/tags', { signal: AbortSignal.timeout(1500) }); return r.ok ? ((await r.json()).models || []).map(m => m.name) : null; } catch { return null; } }
async function install(progress) {
  if (process.platform !== 'win32') throw new Error('Bare på Windows.');
  let models = await up();
  if (!models) {
    progress('Laster ned Ollama (ca 1 GB)…');
    const dest = path.join(os.tmpdir(), 'OllamaSetup.exe');
    const r = await fetch('https://ollama.com/download/OllamaSetup.exe', { signal: AbortSignal.timeout(20 * 60e3) }); if (!r.ok) throw new Error('nedlasting HTTP ' + r.status);
    const total = Number(r.headers.get('content-length')) || 0; let got = 0, last = 0; const out = fs.createWriteStream(dest);
    for await (const ch of r.body) { got += ch.length; if (!out.write(ch)) await new Promise(res => out.once('drain', res)); if (total && Date.now() - last > 1500) { last = Date.now(); progress(`Laster ned Ollama… ${Math.round(got / total * 100)}%`); } }
    await new Promise((res, rej) => { out.end(); out.on('finish', res); out.on('error', rej); });
    progress('Installerer Ollama (stille)…');
    await new Promise((res, rej) => { const c = spawn(dest, ['/SILENT', '/NORESTART'], { stdio: 'ignore', windowsHide: true }); c.on('exit', (code) => code === 0 ? res() : rej(new Error('installer kode ' + code))); c.on('error', rej); });
    for (let i = 0; i < 20 && !(models = await up()); i++) { if (i === 3) { try { spawn(path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Ollama', 'ollama app.exe'), [], { detached: true, stdio: 'ignore' }).unref(); } catch {} } await new Promise(r => setTimeout(r, 1500)); }
    if (!models) throw new Error('Ollama startet ikke. Start den fra Start-menyen og prøv igjen.');
  }
  if (!models.some(m => m.startsWith('qwen2.5:1.5b'))) {
    progress('Laster ned språkmodellen (ca 1 GB)…');
    const r = await fetch(BASE + '/api/pull', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: MODEL, stream: true }) });
    if (!r.ok) throw new Error('pull HTTP ' + r.status);
    let buf = ''; for await (const ch of r.body) { buf += Buffer.from(ch).toString('utf8'); let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); try { const j = JSON.parse(l); if (j.error) throw new Error(j.error); if (j.total && j.completed) progress(`Laster ned modellen… ${Math.round(j.completed / j.total * 100)}%`); } catch (e) { if (e.message && !/JSON/.test(e.message)) throw e; } } }
  }
  return MODEL;
}
module.exports = { install, up, MODEL };
