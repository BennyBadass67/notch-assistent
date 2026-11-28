const test = require('node:test'); const assert = require('node:assert'); const { clean, chunks } = require('../src/tts');
test('clean strips markdown, urls, emoji', () => assert.strictEqual(clean('**Hei** 😀 se https://x.no/a `kode` ok'), 'Hei se kode ok'));
test('chunks respects max and keeps all text', () => { const t = ('Dette er en setning. ').repeat(30).trim(); const c = chunks(t, 100); assert.ok(c.every(x => x.length <= 100)); assert.strictEqual(c.join(' ').replace(/\s+/g, ' '), t); });
