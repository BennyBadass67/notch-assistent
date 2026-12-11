'use strict';
// Sanitizes the appearance object; every key must be listed here or it is silently dropped.
function sanitizeLook(L) {
  const num = (v, a, b, d) => Math.min(b, Math.max(a, Number(v) || d)); const col = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v : d;
  return { c1: col(L.c1, '#5aa0ff'), c2: col(L.c2, '#b36bff'), c3: col(L.c3, '#ff6ab0'), glow: num(L.glow, 0, 150, 100), radius: num(L.radius, 14, 44, 32), fs: num(L.fs, 15, 28, 20), width: num(L.width, 480, 680, 620), iw: num(L.iw, 100, 320, 170), ih: num(L.ih, 22, 44, 30), ir: num(L.ir, 6, 24, 15), ig: num(L.ig, 0, 100, 0), breathe: L.breathe ? 1 : 0, snd: L.snd ? 1 : 0, ishow: ['none', 'clock', 'date', 'battery', 'weather', 'clockdate'].includes(L.ishow) ? L.ishow : 'none', speed: num(L.speed, 40, 220, 100), op: num(L.op, 55, 100, 100), tc: col(L.tc, '#ffffff'), font: ['system', 'rounded', 'mono', 'serif'].includes(L.font) ? L.font : 'system', bg: ['black', 'graphite', 'navy', 'plum', 'forest'].includes(L.bg) ? L.bg : 'black', theme: ['dark', 'glass', 'light'].includes(L.theme) ? L.theme : 'dark', eyes: L.eyes ? 1 : 0, es: num(L.es, 10, 28, 16), ec: col(L.ec, '#ffffff'), ears: L.ears == null ? 1 : (L.ears ? 1 : 0) };
}
module.exports = { sanitizeLook };
