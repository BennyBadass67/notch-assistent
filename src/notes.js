'use strict';
// Quick notes for the Nook "Notater" tab: one plain text file in userData. Free, local, no sync.
const fs = require('fs'), path = require('path');
let file = null;
function init(dir) { file = path.join(dir, 'notes.txt'); }
function get() { if (!file) return ''; try { return fs.readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return ''; throw e; } }
function set(t) {
  if (!file) return false;
  const temp = `${file}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temp, String(t == null ? '' : t), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(temp, file);
    return true;
  } catch { try { fs.unlinkSync(temp); } catch {} return false; }
}
module.exports = { init, get, set };
