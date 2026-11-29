'use strict';
// Weather for the Nook: IP-based location (ipwho.is) + Open-Meteo. Free, no key. Cached 20 min.
let cache = null, at = 0, loc = null;
async function j(url) { const c = new AbortController(); const t = setTimeout(() => c.abort(), 6000); try { const r = await fetch(url, { signal: c.signal }); return r.ok ? await r.json() : null; } catch { return null; } finally { clearTimeout(t); } }
function kind(code) { if (code === 0) return 'sun'; if (code <= 2) return 'partly'; if (code === 3 || code === 45 || code === 48) return 'cloud'; if (code >= 71 && code <= 77 || code === 85 || code === 86) return 'snow'; if (code >= 95) return 'storm'; return 'rain'; }
async function get() {
  if (cache && Date.now() - at < 20 * 60000) return cache;
  if (!loc) { const l = await j('https://ipwho.is/'); if (l && l.success && l.latitude) loc = { lat: l.latitude, lon: l.longitude, city: l.city }; }
  if (!loc) return cache;
  const w = await j(`https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,weather_code&timezone=auto`);
  if (w && w.current) { cache = { temp: Math.round(w.current.temperature_2m), kind: kind(w.current.weather_code), city: loc.city }; at = Date.now(); }
  return cache;
}
module.exports = { get, kind };
