const test = require('node:test'); const assert = require('node:assert');
const { toIntent, extractJson } = require('../src/ai');
test('extractJson tolerates chatter', () => assert.deepStrictEqual(extractJson('Her: {"action":"say","text":"hei"} ok'), { action: 'say', text: 'hei' }));
test('toIntent maps and validates', () => {
  assert.deepStrictEqual(toIntent({ action: 'timer', minutes: 10, label: 'pasta' }), { type: 'timer', ms: 600000, label: 'pasta' });
  assert.strictEqual(toIntent({ action: 'timer', minutes: 99999 }), null);
  assert.strictEqual(toIntent({ action: 'open_url', url: 'javascript:alert(1)' }), null);
  assert.strictEqual(toIntent({ action: 'open_url', url: 'file:///c:/' }), null);
  assert.strictEqual(toIntent({ action: 'volume', op: 'bogus' }), null);
  assert.strictEqual(toIntent({ action: 'volume', op: 'set', value: 500 }).value, 100);
  assert.strictEqual(toIntent({ action: 'delete_everything' }), null);
  assert.strictEqual(toIntent({ action: 'say', text: 'hei' }).type, 'say');
});
test('whisper hallucinations dropped', () => {
  const { cleanTranscript } = require('../src/ai');
  assert.strictEqual(cleanTranscript('Teksting av Nicolai Winther'), '');
  assert.strictEqual(cleanTranscript(' åpne chrome '), 'åpne chrome');
});
