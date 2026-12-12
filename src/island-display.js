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

module.exports = { islandBounds };
