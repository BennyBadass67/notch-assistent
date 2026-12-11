'use strict';
// Quick notes for the Nook "Notater" tab: one plain text file in userData. Free, local, no sync.
const fs = require('fs'), path = require('path');
let file = null;
function init(dir) { file = path.join(dir, 'notes.txt'); }
function get() { if (!file) return ''; try { return fs.readFileSync(file, 'utf8'); } catch { return ''; } }
function set(t) { if (!file) return false; try { fs.writeFileSync(file, String(t == null ? '' : t), 'utf8'); return true; } catch { return false; } }
module.exports = { init, get, set };
