const test = require('node:test'); const assert = require('node:assert');
const z = require('../src/zorder');
test('zorder script has the pieces', () => {
  assert.match(z.SCRIPT, /SetWindowPos/); assert.match(z.SCRIPT, /\(IntPtr\)\(-1\)/); assert.match(z.SCRIPT, /0x0010/); assert.match(z.SCRIPT, /^"@$/m); assert.ok(!z.SCRIPT.includes('`'));
});
test('start is a no-op off Windows', () => { if (process.platform !== 'win32') assert.equal(z.start({}), false); });

const { EventEmitter } = require('events');
function fakeChild() {
  const child = new EventEmitter(); child.stdout = new EventEmitter(); child.stderr = new EventEmitter();
  child.stdout.setEncoding = child.stderr.setEncoding = () => {};
  child.kills = 0; child.kill = () => { child.kills++; };
  return child;
}
const fakeWindow = { getNativeWindowHandle: () => Buffer.alloc(8) };
test('late exit from old topmost helper cannot orphan the new helper', () => {
  const old = fakeChild(), newer = fakeChild(), workers = [old, newer];
  const zorder = z.createZOrder({ platform: 'win32', spawnProcess: () => workers.shift() });
  assert.equal(zorder.start(fakeWindow), true);
  assert.equal(zorder.start(fakeWindow), true);
  assert.equal(old.kills, 1);
  old.emit('exit');
  zorder.stop();
  assert.equal(newer.kills, 1);
  newer.emit('exit');
});
test('native helper launch errors are logged and do not escape', () => {
  const child = fakeChild(), results = [];
  const zorder = z.createZOrder({ platform: 'win32', spawnProcess: () => child });
  zorder.start(fakeWindow, (...args) => results.push(args));
  child.emit('error', new Error('could not spawn'));
  assert.deepEqual(results, [['zorder start failed', 'could not spawn']]);
  zorder.stop();
  assert.equal(child.kills, 0);
});
