'use strict';
// Small persistent memory + follow-up list. Pure logic; storage path injected so it can be tested.
const fs = require('fs');
class Memory {
  constructor(file) { this.file = file; this.d = { notes: [], lastProactive: 0, today: { date: '', count: 0 }, lastCheckin: '' }; try { Object.assign(this.d, JSON.parse(fs.readFileSync(file, 'utf8'))); } catch {} }
  save() { try { fs.writeFileSync(this.file, JSON.stringify(this.d)); } catch {} }
  add(text, due = null) { const n = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), text: String(text).trim().slice(0, 200), created: Date.now(), due, done: false, mentions: 0, lastMention: 0, snoozeUntil: 0 }; this.d.notes.push(n); this.save(); return n; }
  open() { return this.d.notes.filter(n => !n.done); }
  // a note is worth bringing up when: not done, not snoozed, mentioned < 2 times, and (due passed or older than 40 min and not mentioned in the last 3 h)
  pending(now = Date.now()) { return this.open().filter(n => n.mentions < 2 && now >= n.snoozeUntil && ((n.due && now >= n.due) || (!n.due && now - n.created > 40 * 60e3 && now - n.lastMention > 3 * 3600e3))).sort((a, b) => a.created - b.created)[0] || null; }
  mention(n, now = Date.now()) { n.mentions++; n.lastMention = now; this.d.lastMention = n.id; this.save(); }
  last() { return this.d.notes.find(n => n.id === this.d.lastMention) || null; }
  done(n) { n.done = true; this.save(); }
  snooze(n, ms, now = Date.now()) { n.snoozeUntil = now + ms; this.save(); }
  clear() { this.d.notes = []; this.save(); }
}
// Commands: "husk at jeg skal levere lekser", "huskeliste", "ferdig", "senere i dag"-style snooze, "glem alt"
function parseMemory(text) {
  const t = String(text).trim().replace(/[.!?]+$/, ''); const l = t.toLowerCase();
  let m;
  if ((m = /^(?:husk|minn meg på|huskelapp:?)\s+(?:at\s+)?(.{3,})$/i.exec(t)) && !/\b(om|etter)\s+\d+\s*(min|minutt|sek|time|t)\b/i.test(t)) return { op: 'add', text: m[1] };
  if (/^(huskeliste|hva husker du|hva har jeg glemt|oppfølging|oppfølgingsliste)$/.test(l)) return { op: 'list' };
  if ((m = /^(?:ferdig|gjort)(?: med)?(?: nummer)? (\d+)$/.exec(l))) return { op: 'done', index: parseInt(m[1], 10) - 1 };
  if (/^(ferdig|gjort|det er gjort|fikset|ja ferdig)$/.test(l)) return { op: 'done' };
  if (/^(ikke nå|senere|ikke i dag|påminn meg senere)$/.test(l)) return { op: 'snooze' };
  if (/^(glem alt|tøm huskelisten|slett huskelisten)$/.test(l)) return { op: 'clear' };
  return null;
}
module.exports = { Memory, parseMemory };
