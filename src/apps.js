'use strict';
// Custom app tiles for the Nook "Apper" tab. Stored in config as [{name}]; launching runs "åpne <name>".
const PALETTE = ['#5aa0ff', '#b36bff', '#ff6ab0', '#4ade80', '#f5b942', '#ff7a59', '#38bdf8', '#a3e635'];
function normName(s) { s = String(s == null ? '' : s).replace(/[<>&"']/g, '').replace(/\s+/g, ' ').trim(); return s.slice(0, 20); }
function addApp(list, name) {
  list = Array.isArray(list) ? list.slice() : [];
  const n = normName(name);
  if (!n) return list;
  if (list.some((a) => String(a.name).toLowerCase() === n.toLowerCase())) return list;
  list.push({ name: n });
  return list;
}
function delApp(list, name) { return (Array.isArray(list) ? list : []).filter((a) => a.name !== name); }
function colorFor(name) { let h = 0; const s = String(name || '?'); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return PALETTE[h % PALETTE.length]; }
module.exports = { normName, addApp, delApp, colorFor };
