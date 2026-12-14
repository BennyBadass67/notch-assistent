'use strict';
// Time-synced lyrics from LRCLIB (free, no key). Returns [{t:seconds,s:text}] or null. Strict: wrong lyrics are worse than none.
const cache = new Map();
function parse(lrc) {
  const out = [];
  for (const ln of String(lrc || '').split(/\r?\n/)) {
    const m = ln.match(/^((?:\[\d+:\d+(?:\.\d+)?\])+)\s*(.*)$/); if (!m) continue;
    for (const t of m[1].matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)) { const text = m[2].trim(); if (text) out.push({ t: +t[1] * 60 + parseFloat(t[2]), s: text }); }
  }
  return out.sort((a, b) => a.t - b.t);
}
const norm = (s) => String(s || '').toLowerCase().replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/\s+-\s+.*$/, ' ').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
const firstArtist = (a) => norm(String(a || '').split(/,|&| feat\.? | x /i)[0]);
async function j(url) { const c = new AbortController(); const to = setTimeout(() => c.abort(), 6000); try { const r = await fetch(url, { signal: c.signal, headers: { 'User-Agent': 'Notch/' + require('../package.json').version + ' (https://github.com/BennyBadass67/notch-assistent)' } }); return r.ok ? await r.json() : null; } catch { return null; } finally { clearTimeout(to); } }
// Decide whether a LRCLIB record is the same song. dur = playing duration in seconds (0 if unknown).
function accept(x, title, artist, dur) {
  if (!x || !x.syncedLyrics) return false;
  const tt = norm(title), xt = norm(x.trackName || x.name); if (!tt || !xt) return false;
  if (!(xt === tt || xt.startsWith(tt) || tt.startsWith(xt))) return false;
  const fa = firstArtist(artist), xa = norm(x.artistName); if (fa && xa && !(xa.includes(fa) || fa.includes(xa))) return false;
  if (dur > 20 && x.duration > 0 && Math.abs(x.duration - dur) > 4) return false;
  return true;
}
async function get({ title, artist, dur } = {}, log = () => {}) {
  if (!title) return null;
  const key = title + '|' + (artist || '') + '|' + Math.round(dur || 0); if (cache.has(key)) return cache.get(key);
  let r = null; const cands = [];
  const q = new URLSearchParams({ track_name: title, artist_name: artist || '' }); if (dur > 0) q.set('duration', String(Math.round(dur)));
  const g = await j('https://lrclib.net/api/get?' + q); if (g) cands.push(g);
  const ct = String(title).replace(/\(.*?\)|\[.*?\]/g, '').replace(/\s+-\s+.*$/, '').trim();
  const s1 = await j('https://lrclib.net/api/search?' + new URLSearchParams({ track_name: ct || title, artist_name: String(artist || '').split(/,|&/)[0].trim() })); if (Array.isArray(s1)) cands.push(...s1);
  const ok = cands.filter((x) => accept(x, title, artist, dur));
  if (ok.length) { ok.sort((a, b) => Math.abs((a.duration || 0) - dur) - Math.abs((b.duration || 0) - dur)); r = ok[0]; }
  const lines = r ? parse(r.syncedLyrics) : null; const res = lines && lines.length > 3 ? lines : null;
  log('lyrics', key, 'cands', cands.length, 'accepted', ok.length, res ? 'using "' + (r.trackName || '') + '" by ' + (r.artistName || '') + ' ' + Math.round(r.duration || 0) + 's, ' + res.length + ' lines' : 'none (not sure, showing nothing)'); cache.set(key, res); if (cache.size > 40) cache.delete(cache.keys().next().value); return res;
}
module.exports = { get, parse, accept, norm };
