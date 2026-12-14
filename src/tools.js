'use strict';
// Local utilities: unit conversion, clipboard history, notes. Pure where possible.
const U = { // factor to base unit
  length: { m: 1, meter: 1, km: 1000, kilometer: 1000, cm: .01, mm: .001, mile: 1609.344, miles: 1609.344, mil: 10000, fot: .3048, feet: .3048, ft: .3048, tommer: .0254, tomme: .0254, inch: .0254, yard: .9144 },
  mass: { kg: 1, kilo: 1, g: .001, gram: .001, lbs: .45359237, lb: .45359237, pund: .45359237, oz: .0283495, unse: .0283495, tonn: 1000 },
  volume: { l: 1, liter: 1, dl: .1, cl: .01, ml: .001, gallon: 3.78541, gal: 3.78541, kopp: .24 },
  speed: { 'km/t': 1, kmh: 1, 'km/h': 1, mph: 1.609344, 'm/s': 3.6, knop: 1.852 },
  data: { b: 1, kb: 1e3, mb: 1e6, gb: 1e9, tb: 1e12 },
  time: { sek: 1, s: 1, min: 60, minutt: 60, minutter: 60, time: 3600, timer: 3600, t: 3600, dag: 86400, dager: 86400, uke: 604800, uker: 604800 },
};
function findUnit(u) { u = u.toLowerCase().replace(/\.$/, ''); for (const [k, t] of Object.entries(U)) if (u in t) return { k, f: t[u] }; return null; }
const TEMP = { c: 'c', celsius: 'c', f: 'f', fahrenheit: 'f', k: 'k', kelvin: 'k' };
function fmt(n) { return Math.abs(n) >= 1000 ? n.toLocaleString('nb-NO', { maximumFractionDigits: 2 }) : String(Math.round(n * 1000) / 1000).replace('.', ','); }
function convert(text) {
  const m = /^(?:konverter\s+|hvor mye er\s+|hva er\s+)?(-?\d+(?:[.,]\d+)?)\s*°?\s*([a-zæøå/]+)\s+(?:til|i|to|in)\s+°?([a-zæøå/]+)\??$/i.exec(String(text).trim()); if (!m) return null;
  const v = parseFloat(m[1].replace(',', '.')); const a = m[2].toLowerCase(), b = m[3].toLowerCase();
  if (TEMP[a] && TEMP[b]) { const ta = TEMP[a], tb = TEMP[b]; const c = ta === 'c' ? v : ta === 'f' ? (v - 32) * 5 / 9 : v - 273.15; const r = tb === 'c' ? c : tb === 'f' ? c * 9 / 5 + 32 : c + 273.15; return { value: r, text: `${fmt(v)} °${ta.toUpperCase()} = ${fmt(r)} °${tb.toUpperCase()}` }; }
  const ua = findUnit(a), ub = findUnit(b); if (!ua || !ub || ua.k !== ub.k) return null;
  const r = v * ua.f / ub.f; return { value: r, text: `${fmt(v)} ${a} = ${fmt(r)} ${b}` };
}
class History { // clipboard history, newest first, deduped, capped
  constructor(max = 20) { this.max = max; this.items = []; }
  push(t) { t = String(t || ''); if (!t.trim() || t.length > 2000) return false; if (this.items[0] === t) return false; this.items = [t, ...this.items.filter(x => x !== t)].slice(0, this.max); return true; }
  get(n) { return this.items[n - 1] || null; }
}
// Days until a date. Named days or "17. mai" / "24.12". Returns { label, days } or null.
const NAMED = { jul: [12, 25, 'jul'], julaften: [12, 24, 'julaften'], nyttår: [1, 1, 'nyttår'], nyttårsaften: [12, 31, 'nyttårsaften'], '17. mai': [5, 17, '17. mai'], halloween: [10, 31, 'halloween'], valentines: [2, 14, 'valentinsdagen'], valentinsdagen: [2, 14, 'valentinsdagen'] };
const MONTHS = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
function countdown(q, now = new Date()) {
  const s = String(q).toLowerCase().trim().replace(/\.$/, ''); let md = NAMED[s], label = md && md[2], m;
  if (md) md = [md[0], md[1]];
  else if ((m = /^(\d{1,2})\.?\s*(januar|februar|mars|april|mai|juni|juli|august|september|oktober|november|desember)$/.exec(s))) md = [MONTHS.indexOf(m[2]) + 1, +m[1]], label = m[1] + '. ' + m[2];
  else if ((m = /^(\d{1,2})\.(\d{1,2})$/.exec(s))) md = [+m[2], +m[1]], label = m[1] + '.' + m[2];
  if (!md || md[0] < 1 || md[0] > 12 || md[1] < 1 || md[1] > 31) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()); let target = new Date(now.getFullYear(), md[0] - 1, md[1]);
  if (target.getMonth() !== md[0] - 1) return null;   // e.g. 31. februar
  if (target < today) target = new Date(now.getFullYear() + 1, md[0] - 1, md[1]);
  return { label, days: Math.round((target - today) / 86400000) };
}
function parseTool(text) {
  const t = String(text).trim().replace(/[.!?]+$/, ''); const l = t.toLowerCase(); let m;
  if (/^(utklippstavle|utklippstavlen|clipboard|hva har jeg kopiert)$/.test(l)) return { op: 'clips' };
  if ((m = /^kopier\s+(\d{1,2})$/.exec(l))) return { op: 'clip-get', n: +m[1] };
  if ((m = /^notat:?\s+(.{2,})$/i.exec(t))) return { op: 'note-add', text: m[1] };
  if (/^(notater|mine notater|vis notater)$/.test(l)) return { op: 'notes' };
  if ((m = /^(?:slett|fjern) notat(?: nummer)? (\d+)$/.exec(l))) return { op: 'note-del', index: parseInt(m[1], 10) - 1 };
  if ((m = /^(?:fokus|fokusmodus|pomodoro)(?:\s+(\d{1,3}))?(?:\s*min)?$/.exec(l))) return { op: 'focus', min: Math.max(1, Math.min(180, +m[1] || 25)) };
  if ((m = /^(?:hva er på skjermen|se på skjermen|les skjermen|hva ser du|forklar skjermen|hjelp meg med dette|spør om skjermen)(?:\s*[:,-]\s*(.+))?$/i.exec(t))) return { op: 'screen', q: m[1] || '' };
  if ((m = /^(?:været|vær|hvordan er været|hva er været)(?:\s+(?:i|på)\s+(.{2,40}))?$/i.exec(t))) return { op: 'weather', place: (m[1] || '').trim() };
  if ((m = /^(?:hvor lenge|hvor mange dager|dager)\s+(?:er det\s+)?til\s+(.{2,25})$/i.exec(t))) { const c = countdown(m[1]); if (c) return { op: 'countdown', c }; }
  if ((m = /^(?:spill|søk opp|finn|vis meg)\s+(.{2,100}?)\s+(?:på|i)\s+youtube$/i.exec(t))) return { op: 'youtube', q: m[1] };
  if ((m = /^(?:spill|hør|lytt til)\s+(.{2,100}?)\s+(?:på|i)\s+spotify$/i.exec(t))) return { op: 'spotify', q: m[1] };
  if ((m = /^snarvei\s+(.{1,30}?)\s*=\s*(.{2,200})$/i.exec(t))) return { op: 'sc-add', name: m[1].trim().toLowerCase(), target: m[2].trim() };
  if ((m = /^(?:fjern|slett)\s+snarvei\s+(.{1,30})$/i.exec(t))) return { op: 'sc-del', name: m[1].trim().toLowerCase() };
  if (/^(snarveier|mine snarveier)$/.test(l)) return { op: 'sc-list' };
  if ((m = /^(?:velg|vel|bestem)\s+(?:mellom\s+)?(.{2,200})$/i.exec(t)) && /\s(eller|,)\s*/i.test(m[1])) { const opts = m[1].split(/\s*(?:,|\beller\b)\s*/i).map(s => s.trim()).filter(Boolean).slice(0, 12); if (opts.length >= 2) return { op: 'pick', opts }; }
  if (/^(terning|kast terning|kast en terning)$/.test(l)) return { op: 'dice' };
  if (/^(mynt|kast mynt|kron eller mynt|kast en mynt)$/.test(l)) return { op: 'coin' };
  if ((m = /^tilfeldig tall(?:\s+(?:mellom\s+)?(\d{1,9})\s*(?:-|og|til)\s*(\d{1,9}))?$/.exec(l))) return { op: 'random', a: m[1] ? +m[1] : 1, b: m[2] ? +m[2] : 100 };
  if ((m = /^(?:lekser|leksehjelp|lekse)\s*[:\-]?\s*(.{3,400})$/i.exec(t))) return { op: 'homework', text: m[1] };
  if (/^(dagen min|oversikt|dagsoversikt|hva skjer i dag)$/.test(l)) return { op: 'overview' };
  if ((m = /^oversett\s+(.{1,300}?)\s+til\s+(engelsk|norsk|svensk|dansk|tysk|fransk|spansk|italiensk|polsk|portugisisk|nederlandsk)$/i.exec(t))) return { op: 'translate', text: m[1], lang: m[2].toLowerCase() };
  if ((m = /^(?:hjelp meg med|forklar)\s+(.{3,300})$/i.exec(t))) return { op: 'explain', text: m[1] };
  return null;
}
// Build a compact weather card from a wttr.in one-liner ("Sted: Skyet, +3°C, vind 2 m/s"). Returns null when the format is unexpected.
function weatherCard(tx) {
  const m = /^(.{1,60}?): ([^,]+), ([+-]?\d+)°C, vind ([^,]+)$/.exec(String(tx || '').trim());
  if (!m) return null;
  return { kind: 'big', big: m[3] + '°', small: m[1] + ' · ' + m[2].charAt(0).toLowerCase() + m[2].slice(1) + ', vind ' + m[4] };
}
module.exports = { countdown, convert, History, parseTool, fmt, weatherCard };
