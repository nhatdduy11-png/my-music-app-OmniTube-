import test from 'node:test';
import assert from 'node:assert/strict';
import { computeFloatingMenuPosition } from './floatingMenuPosition';

test('computeFloatingMenuPosition clamps notifications popover cleanly inside 390px mobile viewport', () => {
  const pos = computeFloatingMenuPosition({
    anchor: { top: 6, bottom: 38, left: 268, right: 300, width: 32, height: 32 },
    menuWidth: 340,
    menuHeight: 360,
    viewportWidth: 390,
    viewportHeight: 844,
    preferredAlign: 'right',
    preferredSide: 'bottom',
  });

  assert.ok(pos.left >= 12, `Expected left >= 12, got ${pos.left}`);
  assert.ok(pos.left + 340 <= 390 - 12, `Expected popover right edge within viewport`);
  assert.equal(pos.side, 'bottom');
  assert.equal(pos.top, 46);
});

test('computeFloatingMenuPosition flips menu above anchor when near bottom edge of viewport', () => {
  const pos = computeFloatingMenuPosition({
    anchor: { top: 820, bottom: 848, left: 1320, right: 1348, width: 28, height: 28 },
    menuWidth: 224,
    menuHeight: 240,
    viewportWidth: 1440,
    viewportHeight: 900,
    preferredAlign: 'right',
    preferredSide: 'bottom',
  });

  assert.equal(pos.side, 'top');
  assert.ok(pos.top >= 12 && pos.top + 240 <= 820);
  assert.ok(pos.left >= 12 && pos.left + 224 <= 1440 - 12);
});

test('computeFloatingMenuPosition prevents left-edge clipping on iPad 768px portrait cards', () => {
  const pos = computeFloatingMenuPosition({
    anchor: { top: 200, bottom: 228, left: 80, right: 108, width: 28, height: 28 },
    menuWidth: 224,
    menuHeight: 200,
    viewportWidth: 768,
    viewportHeight: 1024,
    preferredAlign: 'right',
    preferredSide: 'bottom',
  });

  assert.equal(pos.left, 12);
  assert.equal(pos.side, 'bottom');
});
