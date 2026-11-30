const test = require('node:test'), assert = require('node:assert'); const { parse } = require('../src/volume');
test('volume parse', () => { assert.deepStrictEqual(parse('42 0\r'), { vol: 42, mute: false }); assert.deepStrictEqual(parse('0 1'), { vol: 0, mute: true }); assert.strictEqual(parse('x'), null); });
