const test = require('node:test'), assert = require('node:assert'); const { parse } = require('../src/volume');
test('volume parse', () => { assert.deepStrictEqual(parse('42 0\r'), { vol: 42, mute: false }); assert.deepStrictEqual(parse('0 1'), { vol: 0, mute: true }); assert.strictEqual(parse('x'), null); });
const { parseAppVol, appKey } = require('../src/appvol'); const { parseIntent } = require('../src/commands');
test('app volume parse', () => { assert.deepStrictEqual(parseAppVol('sett spotify volum til 30'), { app: 'spotify', value: 30 }); assert.deepStrictEqual(parseAppVol('volum på chrome til 20'), { app: 'chrome', value: 20 }); assert.strictEqual(parseAppVol('volum 50'), null); assert.strictEqual(parseAppVol('sett volum til 50'), null); assert.strictEqual(appKey('Edge'), 'msedge'); });
const hello = require('../src/hello');
test('hello parse', () => { assert.strictEqual(hello.parseCmd('slå på hello-lås'), 'på'); assert.strictEqual(hello.parseCmd('windows hello av'), 'av'); assert.strictEqual(hello.parseCmd('hei'), null); });
