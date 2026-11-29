'use strict';
// Time-synced lyrics from LRCLIB (free, no key). Returns [{t:seconds,s:text}] or null.
const cache = new Map();
function parse(lrc) {
  const out = [];
  for (const ln of String(lrc || '').split(/\r?\n/)) {
    const m = ln.match(/^((?:\[\d+:\d+(?:\.\d+)?\])+)\s*(.*)$/); if (!m) continue;
    for (const t of m[1].matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)) out.push({ t: +t[1] * 60 + parseFloat(t[2]), s: m[2].trim() });
  }
  return out.sort((a, b) => a.t - b.t);
}
async function j(url) { const c = new AbortController(); const to = setTimeout(() => c.abort(), 6000); try { const r = await fetch(url, { signal: c.signal, headers: { 'User-Agent': 'Notch/0.21 (https://github.com/BennyBadass67/notch-assistent)' } }); return r.ok ? await r.json() : null; } catch { return null; } finally { clearTimeout(to); } }
async function get({ title, artist, dur } = {}, log = () => {}) {
  if (!title) return null;
  const key = title + '|' + (artist || ''); if (cache.has(key)) return cache.get(key);
  const q = new URLSearchParams({ track_name: title, artist_name: artist || '' }); if (dur > 0) q.set('duration', String(Math.round(dur)));
  let r = await j('https://lrclib.net/api/get?' + q);
  if (!r || !r.syncedLyrics) { const l = await j('https://lrclib.net/api/search?' + new URLSearchParams({ q: title + ' ' + (artist || '') })); r = Array.isArray(l) ? l.find((x) => x.syncedLyrics) : null; }
  const lines = r && r.syncedLyrics ? parse(r.syncedLyrics) : null; const res = lines && lines.length ? lines : null;
  log('lyrics', key, res ? res.length + ' lines' : 'none'); cache.set(key, res); if (cache.size > 40) cache.delete(cache.keys().next().value); return res;
}
module.exports = { get, parse };
