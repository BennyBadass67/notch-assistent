const test = require('node:test'); const assert = require('node:assert');
const z = require('../src/zorder');
test('zorder script has the pieces', () => {
  assert.match(z.SCRIPT, /SetWindowPos/); assert.match(z.SCRIPT, /\(IntPtr\)\(-1\)/); assert.match(z.SCRIPT, /0x0010/); assert.match(z.SCRIPT, /^"@$/m); assert.ok(!z.SCRIPT.includes('`'));
});
test('start is a no-op off Windows', () => { if (process.platform !== 'win32') assert.equal(z.start({}), false); });
