'use strict';
// AI layer. Order: Cloudflare Worker (free Workers AI) -> local Ollama. If neither works we say so; nothing is faked.
const WORKER_URL = process.env.NOTCH_WORKER_URL || 'https://notch-ai.belehansen.workers.dev';

const TOOLS_PROMPT = `Du er Notch, en assistent som styrer en Windows-PC. Svar KUN med ett JSON-objekt, ingen annen tekst.
Velg ett av:
{"action":"open_app","name":"<appnavn>"}
{"action":"open_url","url":"<https-url>"}
{"action":"volume","op":"set|up|down|mute","value":<0-100>}
{"action":"timer","minutes":<tall>,"label":"<hva>"}
{"action":"find_file","query":"<del av filnavn>"}
{"action":"search","query":"<søk>"}
{"action":"control","summary":"<hva du gjør, norsk>","risky":<true hvis sending, kjøp, betaling, sletting, passord>,"steps":[{"type":"type","text":"..."},{"type":"key","combo":"ctrl+c"},{"type":"scroll","dir":"down","amount":3},{"type":"click"},{"type":"wait","ms":500}]}  (bare når han uttrykkelig ber deg skrive, trykke, rulle eller klikke på skjermen; du ser ikke skjermen, så aldri gjett koordinater)
{"action":"say","text":"<kort svar på norsk, maks 3 setninger>"}
Bruk "say" for spørsmål, prat og alt som ikke er en PC-handling. Aldri finn på at du har gjort noe du ikke har et verktøy for.`;

async function post(path, body, headers, timeout) {
  const r = await fetch(WORKER_URL + path, { method: 'POST', headers, body, signal: AbortSignal.timeout(timeout) });
  if (!r.ok) { let b = ''; try { b = JSON.stringify(await r.json()); } catch {} const e = new Error('worker ' + r.status + ' ' + b.slice(0, 200)); e.status = r.status; throw e; }
  return r.json();
}
async function ollamaChat(messages) {
  const t = await fetch('http://127.0.0.1:11434/api/tags', { signal: AbortSignal.timeout(1200) });
  const models = ((await t.json()).models || []).map(m => m.name);
  if (!models.length) throw new Error('no ollama models');
  const size = (n) => { const m = /(\d+(?:\.\d+)?)b/i.exec(n); return m ? parseFloat(m[1]) : 99; };
  const r = await fetch('http://127.0.0.1:11434/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: models.sort((a, b) => size(a) - size(b))[0], stream: false, messages }), signal: AbortSignal.timeout(60000) });
  return ((await r.json()).message || {}).content;
}
let lastErr = '';
async function chat(messages, tier) {
  lastErr = '';
  // short timeout first; if the first attempt is slow or fails, retry once on the other tier instead of making the user wait 25 s
  for (const [tr, ms] of [[tier, 9000], [tier === 'hard' ? 'fast' : 'hard', 15000]]) {
    try { const j = await post('/chat', JSON.stringify({ messages, tier: tr }), { 'content-type': 'application/json' }, ms); if (j.text) return { text: j.text, via: 'cloudflare' }; } catch (e) { lastErr = String(e && e.message); }
  }
  try { const t = await ollamaChat(messages); if (t) return { text: t, via: 'ollama' }; } catch {}
  return null;
}

function extractJson(s) {
  const m = String(s).match(/\{[\s\S]*\}/); if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}
// Convert a model action into an intent understood by commands.execute
function toIntent(a) {
  if (!a || typeof a !== 'object') return null;
  switch (a.action) {
    case 'open_app': return a.name ? { type: 'app-guess', name: String(a.name).slice(0, 60) } : null;
    case 'open_url': return /^https:\/\/[\w.-]+/.test(a.url || '') ? { type: 'url', url: a.url, label: a.url.replace(/^https:\/\//, '').slice(0, 40) } : null;
    case 'volume': { const op = ['set', 'up', 'down', 'mute'].includes(a.op) ? a.op : null; return op ? { type: 'volume', op, value: Math.max(0, Math.min(100, +a.value || 10)) } : null; }
    case 'timer': { const ms = Math.round((+a.minutes || 0) * 60000); return ms > 0 && ms <= 24 * 3600e3 ? { type: 'timer', ms, label: String(a.label || '').slice(0, 80) } : null; }
    case 'find_file': return a.query ? { type: 'find-file', query: String(a.query).slice(0, 80) } : null;
    case 'search': return a.query ? { type: 'search', query: String(a.query).slice(0, 120) } : null;
    case 'control': { const steps = require('./control').validate(a.steps); return steps ? { type: 'control', steps, risky: !!a.risky, summary: String(a.summary || '').slice(0, 120) } : null; }
    case 'say': return a.text ? { type: 'say', text: String(a.text) } : null;
  }
  return null;
}

let localModel = null; function setLocal(m) { localModel = m || null; }
async function localPlan(messages) {
  try {
    const r = await fetch('http://127.0.0.1:11434/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: localModel, stream: false, format: 'json', options: { temperature: 0, num_predict: 120 }, messages }), signal: AbortSignal.timeout(15000) });
    const t = ((await r.json()).message || {}).content; const j = extractJson(t); const it = toIntent(j);
    return it && it.type !== 'say' && it.type !== 'control' ? { text: t, via: 'lokal' } : null;   // local model only handles simple actions; questions go to the big model
  } catch { return null; }
}
// Router: 'hard' = reasoning/explanations/long or multi-step requests -> big cloud model (70B); 'easy' = short everyday requests -> local model if installed, else fast cloud model.
function classify(text) {
  const t = String(text || '').trim().toLowerCase(); const words = t.split(/\s+/).filter(Boolean).length;
  if (t.length > 90 || words > 14) return 'hard';
  if (/(hvorfor|hvordan|forklar|sammenlign|analyser|regn ut|løs |skriv (en|et|ei)|lag (en|et|ei)|oppsummer|oversett|ide(er)?\b|hva er forskjellen|resonner|bevis|kode|program|essay|stil\b|lekse)/.test(t)) return 'hard';
  if (/\d\s*[+*/^x-]\s*\d/.test(t) && words > 4) return 'hard';
  if (/^(hvem|når|hvor|hvilken|hvilke|hva|hvor mange|hvor mye|er det|kan du fortelle)\b/.test(t) && !/^(hva er klokka|hva er klokken)/.test(t)) return 'hard';   // facts: small models hallucinate (measured: 8B got the 2018 World Cup winner wrong)
  if (/\?/.test(t) && words > 6) return 'hard';
  return 'easy';
}
function failText(err) {
  if (/limit|quota|neurons|capacity|429|exceeded/i.test(err || '')) return 'Dagens gratis AI-kvote er brukt opp. Den nullstilles i morgen. Faste kommandoer som «åpne chrome» og «timer 5 min» virker fortsatt.';
  if (/fetch failed|network|timeout|abort|ENOTFOUND|ECONN/i.test(err || '') || !err) return 'Jeg får ikke kontakt med AI-en. Sjekk at du er på nett. Faste kommandoer som «åpne chrome» og «timer 5 min» virker fortsatt.';
  return 'AI-tjenesten svarte med en feil (' + String(err).slice(0, 80) + '). Prøv igjen om litt. Faste kommandoer virker fortsatt.';
}
// plan(text, history) -> { intent } | { fail: text }
async function plan(text, history, ctx, opts) {
  const tier = (opts && opts.tier) || classify(text);
  const messages = [{ role: 'system', content: TOOLS_PROMPT + (ctx ? '\n\nKontekst om brukeren (privat, bruk bare når det er relevant, ikke nevn at du har den): ' + ctx : '') }, ...(history || []).slice(-6), { role: 'user', content: text }];
  const t0 = Date.now(); const r = (tier === 'easy' && localModel && await localPlan(messages)) || await chat(messages, tier === 'easy' ? 'fast' : tier);
  if (opts && opts.log) opts.log('ai timing', tier, r ? r.via : 'fail', (Date.now() - t0) + 'ms');
  if (!r) return { fail: failText(lastErr) };
  let intent = toIntent(extractJson(r.text));
  if (!intent) { const m = r.text.match(/"text"\s*:\s*"([\s\S]*?)(?:"\s*}|$)/); intent = { type: 'say', text: (m ? m[1] : r.text.replace(/[{}"]/g, '')).trim().slice(0, 500) }; }
  return { intent, via: r.via, tier };
}

async function transcribe(buf) {
  const j = await post('/stt', buf, { 'content-type': 'application/octet-stream' }, 30000);
  return cleanTranscript(j.text || '');
}
// Whisper invents subtitle credits on silence/noise; drop those.
const HALLU = /(teksting av|undertekster|subtitles? by|takk for at du så|thanks for watching|amara\.org|www\.|nicolai winther|textet von)/i;
function cleanTranscript(t) { t = String(t).trim(); return (!t || HALLU.test(t) || t.length < 2) ? '' : t; }
async function vision(prompt, b64) { const j = await post('/vision', JSON.stringify({ prompt, image: b64 }), { 'content-type': 'application/json' }, 60000); if (!j.text) throw new Error(j.error || 'ingen svar'); return j.text; }
module.exports = { failText, classify, vision, setLocal, cleanTranscript, plan, transcribe, toIntent, extractJson, TOOLS_PROMPT };
