import test from 'node:test';
import assert from 'node:assert/strict';
import {
  shouldCaptureVerticalDrag,
  computeSheetDragOffset,
  computeSheetDragOpacity,
  computeSwipeVelocity,
  evaluateSheetDismissDecision,
  computeSheetDismissTargetY,
} from './sheetSwipePhysics';

test('shouldCaptureVerticalDrag respects tap slop and rejects clearly horizontal swipes', () => {
  assert.equal(shouldCaptureVerticalDrag(2, 4, 6), 'undecided');
  assert.equal(shouldCaptureVerticalDrag(0, 0, 6), 'undecided');
  assert.equal(shouldCaptureVerticalDrag(4, 14, 6), 'vertical');
  assert.equal(shouldCaptureVerticalDrag(10, 12, 6), 'vertical');
  assert.equal(shouldCaptureVerticalDrag(24, 8, 6), 'horizontal');
  assert.equal(shouldCaptureVerticalDrag(-30, 10, 6), 'horizontal');
});

test('computeSheetDragOffset tracks 1:1 downward and clamps upward drag cleanly by default', () => {
  assert.equal(computeSheetDragOffset(0), 0);
  assert.equal(computeSheetDragOffset(85), 85);
  assert.equal(computeSheetDragOffset(-40), 0);
  assert.equal(computeSheetDragOffset(Number.NaN), 0);

  // Optional upward rubber-band stays bounded below maxUpwardResistance
  const rubber = computeSheetDragOffset(-120, { maxUpwardResistance: 12 });
  assert.ok(rubber < 0 && rubber > -12);
});

test('computeSheetDragOpacity stays crisp at rest and fades gently on downward drag', () => {
  assert.equal(computeSheetDragOpacity(0, 480), 1);
  assert.equal(computeSheetDragOpacity(-10, 480), 1);
  const mid = computeSheetDragOpacity(240, 480);
  assert.ok(mid > 0.7 && mid < 0.85);
  const full = computeSheetDragOpacity(600, 480);
  assert.equal(full, 0.58);
});

test('computeSwipeVelocity measures trailing downward flick and detects upward reversal', () => {
  assert.equal(computeSwipeVelocity([]), 0);
  assert.equal(computeSwipeVelocity([{ y: 100, t: 10 }]), 0);

  // Brisk downward flick: 70px in 80ms = 0.875 px/ms
  const flick = computeSwipeVelocity([
    { y: 100, t: 1000 },
    { y: 130, t: 1040 },
    { y: 170, t: 1080 },
  ]);
  assert.ok(flick > 0.8 && flick < 0.95);

  // User dragged down, paused, then pulled upward right before release
  const reversed = computeSwipeVelocity([
    { y: 100, t: 1000 },
    { y: 220, t: 1300 },
    { y: 215, t: 1400 },
    { y: 185, t: 1460 },
  ]);
  assert.ok(reversed < -0.25);
});

test('evaluateSheetDismissDecision handles distance threshold, quick flicks, short drags, and upward cancels', () => {
  // Dragged past adaptive distance threshold on tall Video Details sheet (height 520 -> cap 108px)
  assert.equal(
    evaluateSheetDismissDecision({ offsetY: 115, velocityY: 0.05, sheetHeight: 520 }),
    true
  );

  // Short drag without flick snaps back
  assert.equal(
    evaluateSheetDismissDecision({ offsetY: 48, velocityY: 0.1, sheetHeight: 520 }),
    false
  );

  // Short adaptive sheet (height 260 -> 24% = 62.4 -> clamped min 64px) dismisses easily at 68px
  assert.equal(
    evaluateSheetDismissDecision({ offsetY: 68, velocityY: 0.02, sheetHeight: 260 }),
    true
  );

  // Brisk downward flick closes even on short travel (>= 28px)
  assert.equal(
    evaluateSheetDismissDecision({ offsetY: 36, velocityY: 0.65, sheetHeight: 520 }),
    true
  );

  // Micro-jitter (< 28px) never accidentally closes even if instantaneous velocity spikes
  assert.equal(
    evaluateSheetDismissDecision({ offsetY: 14, velocityY: 1.5, sheetHeight: 520 }),
    false
  );

  // Upward reversal right before release cancels dismissal even if past threshold
  assert.equal(
    evaluateSheetDismissDecision({ offsetY: 130, velocityY: -0.45, sheetHeight: 520 }),
    false
  );
});

test('computeSheetDismissTargetY guarantees smooth off-screen exit distance', () => {
  assert.equal(computeSheetDismissTargetY(400, 844), 440);
  assert.equal(computeSheetDismissTargetY(150, 844), 280);
  assert.equal(computeSheetDismissTargetY(950, 844), 844);
});
