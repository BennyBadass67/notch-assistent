const test = require('node:test'); const assert = require('node:assert');
process.env.NOTCH_WORKER_URL = 'http://127.0.0.1:1';
const ai = require('../src/ai'); const { parse } = require('../src/commands');
test('offline plan gives a Norwegian failure, not a throw', async () => { const r = await ai.plan('hei'); assert.ok(r.fail); assert.match(r.fail, /kontakt|AI/); });
test('quota text', () => { assert.match(ai.failText('worker 502 {"error":"daily free allocation exceeded"}'), /kvote/); });
test('timer bounds (setTimeout overflow)', () => { assert.equal(parse('timer 99999 min').type, 'ask'); assert.equal(parse('timer 0 min').type, 'ask'); assert.equal(parse('timer 5 min').type, 'timer'); });
test('empty input is null, volume clamps', () => { assert.equal(parse(''), null); assert.equal(parse('volum 500').value, 100); });
test('zorder script avoids the PS7 automatic variable PPID', () => { assert.ok(!/\$ppid/i.test(require('../src/zorder').SCRIPT)); });
