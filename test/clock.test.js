const test = require('node:test'); const assert = require('node:assert'); const { parse } = require('../src/commands');
const n = new Date(2026, 10, 28, 20, 0, 0);
test('clock reminders', () => {
  let r = parse('minn meg på å ringe mormor kl 21:30', n); assert.equal(r.type, 'timer'); assert.equal(r.ms, 90 * 60000); assert.equal(r.label, 'ringe mormor');
  r = parse('minn meg på lekser i morgen kl 8', n); assert.equal(r.ms, 12 * 3600e3); assert.equal(r.label, 'lekser');
  r = parse('i morgen kl 7 minn meg på å våkne', n); assert.equal(r.ms, 11 * 3600e3);
  r = parse('minn meg på trening kl 18', n); assert.equal(r.ms, 22 * 3600e3);
  assert.equal(parse('minn meg på noe kl 25', n).type, 'ask');
  assert.equal(parse('hva skjer kl 8', n).type, 'ask');
});
