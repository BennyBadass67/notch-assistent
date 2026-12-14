const test = require('node:test'); const assert = require('node:assert'); const os = require('os'), path = require('path');
const { Memory, parseMemory } = require('../src/memory'); const P = require('../src/proactive');
const mk = () => new Memory(path.join(os.tmpdir(), 'nm-' + Math.random() + '.json'));
test('parse', () => { assert.deepEqual(parseMemory('husk at jeg skal levere lekser'), { op: 'add', text: 'jeg skal levere lekser' }); assert.equal(parseMemory('husk å spise om 20 min'), null); assert.equal(parseMemory('ferdig').op, 'done'); assert.equal(parseMemory('huskeliste').op, 'list'); });
test('pending logic', () => { const m = mk(); const n = m.add('lekser'); assert.equal(m.pending(Date.now()), null); const later = Date.now() + 50 * 60e3; assert.equal(m.pending(later).id, n.id); m.mention(n, later); assert.equal(m.pending(later + 60e3), null); assert.equal(m.pending(later + 4 * 3600e3).id, n.id); m.mention(n, later + 4 * 3600e3); assert.equal(m.pending(later + 9 * 3600e3), null); });
test('proactive gates', () => { const m = mk(); const base = { cfg: { proactive: true, proactiveLevel: 'normal', quietFrom: 22, quietTo: 8 }, mem: m, idleSec: 120, lastInputAgoMin: 60, busy: false };
  const noon = new Date('2026-11-28T14:00:00'); assert.ok(P.decide({ ...base, now: noon }).ok);
  assert.equal(P.decide({ ...base, now: new Date('2026-11-28T23:00:00') }).why, 'quiet');
  assert.equal(P.decide({ ...base, now: noon, busy: true }).why, 'fullscreen'); assert.equal(P.decide({ ...base, now: noon, busy: undefined }).why, 'unknown');
  assert.equal(P.decide({ ...base, now: noon, idleSec: 5 }).why, 'active'); assert.equal(P.decide({ ...base, now: noon, idleSec: 9999 }).why, 'away');
  assert.equal(P.decide({ ...base, now: noon, cfg: { ...base.cfg, proactive: false } }).why, 'off');
  P.mark(m, noon); assert.equal(P.decide({ ...base, now: new Date('2026-11-28T14:20:00') }).why, 'gap'); });

test('parseMemory: numbered done and plain commands', () => {
  const { parseMemory } = require('../src/memory');
  assert.deepStrictEqual(parseMemory('ferdig 2'), { op: 'done', index: 1 });
  assert.deepStrictEqual(parseMemory('gjort med nummer 1'), { op: 'done', index: 0 });
  assert.deepStrictEqual(parseMemory('ferdig'), { op: 'done' });
  assert.deepStrictEqual(parseMemory('senere'), { op: 'snooze' });
});
