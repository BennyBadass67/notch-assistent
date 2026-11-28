const test = require('node:test'); const assert = require('node:assert');
const { sanitizeLook } = require('../src/look');
test('eyes keys survive sanitizing', () => { const l = sanitizeLook({ eyes: 1, es: 20, ec: '#9fe8ff' }); assert.equal(l.eyes, 1); assert.equal(l.es, 20); assert.equal(l.ec, '#9fe8ff'); });
test('old saved look without eyes can be filled from defaults', () => { const l = sanitizeLook(Object.assign({ eyes: 1, es: 16, ec: '#ffffff' }, { c1: '#112233' })); assert.equal(l.eyes, 1); assert.equal(l.c1, '#112233'); });
test('eyes can be turned off and clamped', () => { const l = sanitizeLook({ eyes: 0, es: 999 }); assert.equal(l.eyes, 0); assert.equal(l.es, 28); });
