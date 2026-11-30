'use strict';
// Cover-art fallback via the free iTunes Search API. Returns base64 JPEG or null. Strict match on title and artist.
const cache = new Map();
const norm = (s) => String(s || '').toLowerCase().replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/\s+-\s+.*$/, ' ').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
async function getJ(url) { const c = new AbortController(); const t = setTimeout(() => c.abort(), 6000); try { const r = await fetch(url, { signal: c.signal }); return r.ok ? await r.json() : null; } catch { return null; } finally { clearTimeout(t); } }
function pick(list, title, artist) {
  const t = norm(title), a = norm(artist).split(/,|&| feat | x /)[0].trim();
  return (list || []).find((x) => { const xt = norm(x.trackName), xa = norm(x.artistName); return xt && (xt === t || xt.includes(t) || t.includes(xt)) && (!a || xa.includes(a) || a.includes(xa)); });
}
async function get({ title, artist } = {}, log = () => {}) {
  if (!title) return null; const key = norm(title) + '|' + norm(artist); if (cache.has(key)) return cache.get(key);
  let out = null;
  try {
    const j = await getJ('https://itunes.apple.com/search?' + new URLSearchParams({ term: title + ' ' + (artist || ''), entity: 'song', limit: '8', country: 'NO' }));
    const hit = pick(j && j.results, title, artist);
    if (hit && hit.artworkUrl100) { const u = hit.artworkUrl100.replace('100x100bb', '600x600bb'); const c = new AbortController(); const t = setTimeout(() => c.abort(), 8000); try { const r = await fetch(u, { signal: c.signal }); if (r.ok) out = Buffer.from(await r.arrayBuffer()).toString('base64'); } finally { clearTimeout(t); } }
  } catch (e) { log('cover err', e.message); }
  log('cover fallback', key, out ? 'ok' : 'none'); cache.set(key, out); if (cache.size > 30) cache.delete(cache.keys().next().value); return out;
}
module.exports = { get, norm, pick };
