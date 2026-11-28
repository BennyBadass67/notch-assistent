'use strict';
// Optional question answering: local Ollama first, then Cloudflare Workers AI (free tier) if configured.
const SYSTEM = 'Du er en rask, vennlig assistent i en notch på PC-en. Svar kort på norsk (maks 3 setninger) med mindre brukeren ber om mer.';

async function ollama(text) {
  try {
    const t = await fetch('http://127.0.0.1:11434/api/tags', { signal: AbortSignal.timeout(1500) });
    if (!t.ok) return null;
    const models = (await t.json()).models || [];
    if (!models.length) return null;
    const pick = models.map(m => m.name).sort((a, b) => size(a) - size(b))[0];
    const r = await fetch('http://127.0.0.1:11434/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: pick, stream: false, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: text }] }), signal: AbortSignal.timeout(60000) });
    if (!r.ok) return null;
    return ((await r.json()).message || {}).content || null;
  } catch { return null; }
}
function size(n) { const m = /(\d+(?:\.\d+)?)b/i.exec(n); return m ? parseFloat(m[1]) : 99; }

async function cloudflare(text, cfg) {
  if (!cfg || !cfg.cfAccount || !cfg.cfToken) return null;
  try {
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfg.cfAccount)}/ai/run/@cf/meta/llama-3.1-8b-instruct`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + cfg.cfToken },
      body: JSON.stringify({ messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: text }] }), signal: AbortSignal.timeout(30000) });
    const j = await r.json();
    return (j.result && j.result.response) || null;
  } catch { return null; }
}

async function ask(text, cfg) {
  const a = await ollama(text); if (a) return { ok: true, text: a.trim() };
  const b = await cloudflare(text, cfg); if (b) return { ok: true, text: b.trim() };
  return { ok: false, text: 'Jeg kan ikke svare på spørsmål ennå. Installer Ollama (gratis) eller skriv /cf KONTO-ID TOKEN for å koble til Cloudflare.' };
}
module.exports = { ask };
