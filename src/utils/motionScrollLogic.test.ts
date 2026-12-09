import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveDirectionalScrollReveal,
  computeScrollStaggerMs,
  computeMinimizeChoreographyTiming,
} from './motionScrollLogic.ts';

test('resolveDirectionalScrollReveal animates from-bottom when scrolling down and from-top when scrolling up', () => {
  // Card below fold becomes visible while scrolling down
  const downEnter = resolveDirectionalScrollReveal({
    isIntersecting: true,
    relativeTop: 620,
    relativeBottom: 820,
    rootHeight: 844,
    wasVisible: false,
    previousOrigin: 'from-bottom',
  });
  assert.equal(downEnter.visible, true);
  assert.equal(downEnter.origin, 'from-bottom');

  // Card scrolls past top edge -> arms 'from-top'
  const exitedTop = resolveDirectionalScrollReveal({
    isIntersecting: false,
    relativeTop: -260,
    relativeBottom: -60,
    rootHeight: 844,
    wasVisible: true,
    previousOrigin: 'from-bottom',
  });
  assert.equal(exitedTop.visible, false);
  assert.equal(exitedTop.origin, 'from-top');

  // User scrolls back UP -> card re-enters smoothly from top
  const upEnter = resolveDirectionalScrollReveal({
    isIntersecting: true,
    relativeTop: 10,
    relativeBottom: 210,
    rootHeight: 844,
    wasVisible: false,
    previousOrigin: exitedTop.origin,
  });
  assert.equal(upEnter.visible, true);
  assert.equal(upEnter.origin, 'from-top');
});

test('resolveDirectionalScrollReveal respects hysteresis buffer near edges to prevent jitter', () => {
  const barelyOut = resolveDirectionalScrollReveal({
    isIntersecting: false,
    relativeTop: -120,
    relativeBottom: -10, // inside 28px hysteresis buffer
    rootHeight: 844,
    wasVisible: true,
    previousOrigin: 'from-bottom',
  });
  assert.equal(barelyOut.visible, true);
});

test('computeScrollStaggerMs bounds wave stagger cleanly across long feeds', () => {
  assert.equal(computeScrollStaggerMs(0), 0);
  assert.equal(computeScrollStaggerMs(1), 36);
  assert.equal(computeScrollStaggerMs(3), 108);
  assert.equal(computeScrollStaggerMs(4), 0);
  assert.equal(computeScrollStaggerMs(9), 36);
});

test('computeMinimizeChoreographyTiming provides calm slow glide for arrow minimize and zero for reduced motion', () => {
  const arrow = computeMinimizeChoreographyTiming({ source: 'arrow', reducedMotion: false });
  assert.ok(arrow.detachDurationMs >= 340);
  assert.ok(arrow.miniGlideDurationMs >= 680);
  assert.equal(arrow.totalDurationMs, arrow.detachDurationMs + arrow.miniGlideDurationMs);

  const drag = computeMinimizeChoreographyTiming({ source: 'drag', reducedMotion: false });
  assert.equal(drag.detachDurationMs, 0);
  assert.ok(drag.miniGlideDurationMs >= 640);

  const reduced = computeMinimizeChoreographyTiming({ source: 'arrow', reducedMotion: true });
  assert.equal(reduced.totalDurationMs, 0);
});
