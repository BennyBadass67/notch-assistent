'use strict';
// Arrow-up command history: one JSON file in userData so recent commands survive a restart.
const fs = require('fs'), path = require('path');
const MAX = 50;
let file = null, list = [];
function init(dir) {
  file = path.join(dir, 'command-history.json'); list = [];
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Array.isArray(raw)) list = raw.filter(x => typeof x === 'string' && x.trim()).slice(-MAX);
  } catch {}
}
function get() { return [...list]; }
function add(t) {
  t = String(t == null ? '' : t).trim();
  if (!t || !file) return get();
  if (list[list.length - 1] !== t) {
    list.push(t); if (list.length > MAX) list.splice(0, list.length - MAX);
    const temp = `${file}.${process.pid}.tmp`;
    try { fs.writeFileSync(temp, JSON.stringify(list), { encoding: 'utf8', mode: 0o600 }); fs.renameSync(temp, file); }
    catch { try { fs.unlinkSync(temp); } catch {} }
  }
  return get();
}
module.exports = { init, get, add };
