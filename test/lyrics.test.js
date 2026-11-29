const test = require('node:test'); const assert = require('node:assert'); const { parse } = require('../src/lyrics');
test('parse LRC', () => { const r = parse('[00:01.50] Hei\n[00:05.00]Du\n[01:00.25][01:10.00] Igjen\nx'); assert.equal(r.length, 4); assert.equal(r[0].t, 1.5); assert.equal(r[3].s, 'Igjen'); assert.equal(r[2].t, 60.25); });
