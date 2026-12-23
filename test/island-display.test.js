'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { islandBounds, islandPointer, raiseIsland } = require('../src/island-display');
const primary = { id: 0, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 40, width: 1920, height: 1040 } };
const secondary = { id: 37, bounds: { x: -1600, y: -180, width: 1600, height: 900 }, workArea: { x: -1600, y: -152, width: 1600, height: 872 } };
const screens = (all) => ({ getPrimaryDisplay: () => primary, getAllDisplays: () => all });
test('idle island is centered at the physical top edge of primary', () => {
  assert.deepEqual(islandBounds(screens([primary, secondary]), null, 700, 470), { x: 610, y: 0, width: 700, height: 470 });
});
test('open island stays centered on the held secondary monitor', () => {
  assert.deepEqual(islandBounds(screens([primary, secondary]), 37, 700, 470), { x: -1150, y: -180, width: 700, height: 470 });
});
test('unplugged monitor falls back to primary', () => {
  assert.deepEqual(islandBounds(screens([primary]), 37, 700, 470), islandBounds(screens([primary]), 0, 700, 470));
});
test('stationary pointer is recalculated after island moves across displays', () => {
  const screen = screens([primary, secondary]);
  const point = { x: -1000, y: -150 };
  const idle = islandBounds(screen, null, 700, 470);
  const open = islandBounds(screen, 37, 700, 470);
  const previous = islandPointer(point, idle);
  assert.deepEqual(previous, { x: -1610, y: -150 });
  const current = islandPointer(point, open, previous);
  assert.deepEqual(current, { x: 150, y: 30 });
  assert.equal(islandPointer(point, open, current), null);
});
test('repeated raise keeps the island in its topmost band', () => {
  let enabled = false;
  const calls = [];
  const win = { isDestroyed: () => false, isAlwaysOnTop: () => enabled,
    setAlwaysOnTop: v => { calls.push(v); enabled = v; }, moveTop: () => calls.push('raise') };
  raiseIsland(win, true); raiseIsland(win, true); raiseIsland(win, true);
  assert.deepEqual(calls, [true, 'raise', 'raise', 'raise']);
  raiseIsland(win, false); raiseIsland(win, false);
  assert.deepEqual(calls, [true, 'raise', 'raise', 'raise', false]);
});
