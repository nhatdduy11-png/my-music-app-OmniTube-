import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeHorizontalWheelScroll,
  computeHorizontalScrollEdges,
} from './horizontalWheelScroll';

test('computeHorizontalWheelScroll translates vertical wheel deltaY into clamped horizontal scrollLeft', () => {
  const res = computeHorizontalWheelScroll({
    deltaX: 0,
    deltaY: 120,
    scrollLeft: 40,
    scrollWidth: 600,
    clientWidth: 360,
  });
  assert.equal(res.shouldPreventDefault, true);
  assert.equal(res.nextScrollLeft, 160);

  // Clamps cleanly at right edge
  const clampedRight = computeHorizontalWheelScroll({
    deltaX: 0,
    deltaY: 500,
    scrollLeft: 180,
    scrollWidth: 600,
    clientWidth: 360,
  });
  assert.equal(clampedRight.shouldPreventDefault, true);
  assert.equal(clampedRight.nextScrollLeft, 240);

  // Clamps cleanly at left edge
  const clampedLeft = computeHorizontalWheelScroll({
    deltaX: 0,
    deltaY: -200,
    scrollLeft: 30,
    scrollWidth: 600,
    clientWidth: 360,
  });
  assert.equal(clampedLeft.nextScrollLeft, 0);

  // Does not hijack wheel when content does not overflow
  const noOverflow = computeHorizontalWheelScroll({
    deltaX: 0,
    deltaY: 100,
    scrollLeft: 0,
    scrollWidth: 320,
    clientWidth: 360,
  });
  assert.equal(noOverflow.shouldPreventDefault, false);
  assert.equal(noOverflow.nextScrollLeft, 0);
});

test('computeHorizontalScrollEdges accurately reports left and right chevron visibility', () => {
  assert.deepEqual(
    computeHorizontalScrollEdges({ scrollLeft: 0, scrollWidth: 600, clientWidth: 360 }),
    { canScrollLeft: false, canScrollRight: true }
  );

  assert.deepEqual(
    computeHorizontalScrollEdges({ scrollLeft: 120, scrollWidth: 600, clientWidth: 360 }),
    { canScrollLeft: true, canScrollRight: true }
  );

  assert.deepEqual(
    computeHorizontalScrollEdges({ scrollLeft: 240, scrollWidth: 600, clientWidth: 360 }),
    { canScrollLeft: true, canScrollRight: false }
  );

  assert.deepEqual(
    computeHorizontalScrollEdges({ scrollLeft: 0, scrollWidth: 300, clientWidth: 360 }),
    { canScrollLeft: false, canScrollRight: false }
  );
});
