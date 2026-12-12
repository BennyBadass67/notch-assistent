'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { islandBounds } = require('../src/island-display');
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
