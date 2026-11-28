'use strict';
// Decides whether Notch may speak first. Pure function: the caller supplies facts. Rule of thumb: when in doubt, stay quiet.
const LEVELS = { calm: { perDay: 2, gapMin: 120 }, normal: { perDay: 4, gapMin: 60 }, often: { perDay: 8, gapMin: 30 } };
function inQuiet(hour, from, to) { return from === to ? false : from < to ? (hour >= from && hour < to) : (hour >= from || hour < to); }
function decide({ now = new Date(), cfg, mem, idleSec, lastInputAgoMin, busy }) {
  if (!cfg.proactive) return { ok: false, why: 'off' };
  const lv = LEVELS[cfg.proactiveLevel] || LEVELS.normal;
  if (inQuiet(now.getHours(), cfg.quietFrom, cfg.quietTo)) return { ok: false, why: 'quiet' };
  if (busy !== false) return { ok: false, why: busy === true ? 'fullscreen' : 'unknown' };       // fullscreen / game / presentation / unknown -> silent
  if (idleSec > 10 * 60) return { ok: false, why: 'away' };                                      // he is not at the PC
  if (idleSec < 45) return { ok: false, why: 'active' };                                         // he is typing/using the PC right now: do not interrupt
  if (lastInputAgoMin < 15) return { ok: false, why: 'recent-chat' };
  const day = now.toISOString().slice(0, 10); const t = mem.d.today.date === day ? mem.d.today.count : 0;
  if (t >= lv.perDay) return { ok: false, why: 'daily-cap' };
  if (now.getTime() - (mem.d.lastProactive || 0) < lv.gapMin * 60e3) return { ok: false, why: 'gap' };
  return { ok: true };
}
function mark(mem, now = new Date()) { const day = now.toISOString().slice(0, 10); if (mem.d.today.date !== day) mem.d.today = { date: day, count: 0 }; mem.d.today.count++; mem.d.lastProactive = now.getTime(); mem.save(); }
module.exports = { decide, mark, LEVELS, inQuiet };
