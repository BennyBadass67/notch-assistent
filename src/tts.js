'use strict';
// Norwegian text-to-speech, free. Order: Edge neural voices (nb-NO) -> Google Translate TTS -> (renderer falls back to Windows SAPI).
const VOICES = { finn: 'nb-NO-FinnNeural', pernille: 'nb-NO-PernilleNeural', iselin: 'nb-NO-IselinNeural' };

function clean(text) {
  return String(text)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[*_`#>~|]/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/\s+/g, ' ').trim().slice(0, 700);
}
function chunks(t, max = 190) {
  const out = []; let cur = '';
  for (const s of t.split(/(?<=[.!?:;])\s+/)) {
    if ((cur + ' ' + s).trim().length > max) { if (cur) out.push(cur); cur = s; while (cur.length > max) { out.push(cur.slice(0, max)); cur = cur.slice(max); } }
    else cur = (cur + ' ' + s).trim();
  }
  if (cur) out.push(cur); return out;
}
async function edge(text, voice) {
  const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');
  const tts = new MsEdgeTTS();
  await tts.setMetadata(VOICES[voice] || VOICES.finn, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
  const { audioStream } = tts.toStream(text);
  const bufs = [];
  await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('edge timeout')), 12000);
    audioStream.on('data', d => bufs.push(d)); audioStream.on('end', () => { clearTimeout(t); res(); }); audioStream.on('error', e => { clearTimeout(t); rej(e); }); });
  const b = Buffer.concat(bufs); if (b.length < 1000) throw new Error('edge empty'); return [b];
}
async function google(text) {
  const out = [];
  for (const c of chunks(text)) {
    const r = await fetch('https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=no&q=' + encodeURIComponent(c), { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error('google ' + r.status);
    out.push(Buffer.from(await r.arrayBuffer()));
  }
  return out;
}
// returns { parts: Buffer[] (mp3), via } or null
async function synth(text, voice, log) {
  const t = clean(text); if (!t) return null;
  try { return { parts: await edge(t, voice), via: 'edge' }; } catch (e) { log && log('tts edge failed', e.message); }
  try { return { parts: await google(t), via: 'google' }; } catch (e) { log && log('tts google failed', e.message); }
  return null;
}
// One sentence/chunk -> { audio: Buffer, words: [{t: ms, text}] | null }, with word timings from Edge word-boundary events.
async function edgeChunk(text, voice) {
  const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');
  const tts = new MsEdgeTTS();
  await tts.setMetadata(VOICES[voice] || VOICES.finn, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, { wordBoundaryEnabled: true });
  const { audioStream, metadataStream } = tts.toStream(text);
  const bufs = [], words = [];
  if (metadataStream) metadataStream.on('data', d => { try { for (const m of JSON.parse(d.toString()).Metadata || []) if (m.Type === 'WordBoundary') words.push({ t: Math.round(m.Data.Offset / 10000), text: m.Data.text.Text }); } catch {} });
  await new Promise((res, rej) => { const to = setTimeout(() => rej(new Error('edge timeout')), 12000);
    audioStream.on('data', d => bufs.push(d)); audioStream.on('end', () => { clearTimeout(to); res(); }); audioStream.on('error', e => { clearTimeout(to); rej(e); }); });
  const b = Buffer.concat(bufs); if (b.length < 800) throw new Error('edge empty');
  return { audio: b, words: words.length ? words : null };
}
async function synthChunk(text, voice, log) {
  const t = clean(text); if (!t) return null;
  for (let i = 0; i < 2; i++) { try { return await edgeChunk(t, voice); } catch (e) { log && log('tts edge chunk failed', e.message); } }
  try { return { audio: (await google(t))[0], words: null }; } catch (e) { log && log('tts google chunk failed', e.message); }
  return null;
}
// Split a reply into speakable pieces. The first piece is kept short so speech starts quickly.
function pieces(text) {
  const t = clean(text); if (!t) return [];
  const sent = t.split(/(?<=[.!?])\s+/); const out = [];
  for (const s of sent) { for (const c of chunks(s, 160)) out.push(c); }
  if (out.length && out[0].length > 70) { const m = out[0].slice(0, 90).lastIndexOf(','); if (m > 25) { out.splice(1, 0, out[0].slice(m + 1).trim()); out[0] = out[0].slice(0, m + 1); } }
  return out.filter(Boolean);
}
module.exports = { synthChunk, pieces, synth, clean, chunks, VOICES };
