'use strict';

// Keep a panel on the display where it was opened. If unplugged, use primary.
function islandBounds(screen, heldDisplayId, width, height) {
  const primary = screen.getPrimaryDisplay();
  const display = heldDisplayId == null || heldDisplayId === primary.id
    ? primary
    : screen.getAllDisplays().find(d => d.id === heldDisplayId) || primary;
  const { x, y, width: displayWidth } = display.bounds;
  return { x: Math.round(x + (displayWidth - width) / 2), y, width, height };
}

// A stationary screen pointer still moves relative to a window that changed displays.
function islandPointer(point, bounds, previous) {
  const x = point.x - bounds.x, y = point.y - bounds.y;
  return previous && previous.x === x && previous.y === y ? null : { x, y };
}

module.exports = { islandBounds, islandPointer };
