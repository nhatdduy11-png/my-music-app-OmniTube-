import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCarouselFocalAnchor,
  computeDepthCardStyle,
  computeEaseOutQuart,
  computeMomentumProjectedScroll,
  computeTargetScrollLeftForIndex,
  resolveNearestFocusedIndex,
  stepExponentialSmooth,
} from './musicCarouselDepthPhysics';

test('computeDepthCardStyle enlarges focused card at d=0 with zero blur, native saturate=1, and full opacity', () => {
  const focused = computeDepthCardStyle(0, 'spotlight');
  assert.equal(focused.focus, 1);
  assert.equal(focused.scale, 1.04);
  assert.equal(focused.opacity, 1);
  assert.equal(focused.blurPx, 0);
  assert.equal(focused.saturate, 1);
  assert.equal(focused.rotateYDeg, 0);
  assert.equal(focused.isFocused, true);
  assert.equal(focused.isPassed, false);
});

test('computeDepthCardStyle shrinks and blurs scrolled-past cards more strongly than upcoming cards', () => {
  const passed = computeDepthCardStyle(-1, 'spotlight');
  const upcoming = computeDepthCardStyle(1, 'spotlight');

  assert.equal(passed.isPassed, true);
  assert.equal(upcoming.isPassed, false);
  assert.ok(passed.scale < upcoming.scale, `expected passed scale (${passed.scale}) < upcoming (${upcoming.scale})`);
  assert.ok(passed.blurPx > upcoming.blurPx, `expected passed blur (${passed.blurPx}) > upcoming (${upcoming.blurPx})`);
  assert.ok(passed.opacity < upcoming.opacity, `expected passed opacity (${passed.opacity}) < upcoming (${upcoming.opacity})`);
  assert.ok(passed.blurPx >= 1.5, `expected noticeable artistic blur on passed card, got ${passed.blurPx}`);
  assert.ok(passed.rotateYDeg > 0 && upcoming.rotateYDeg < 0, 'expected symmetric inward perspective tilts');
});

test('computeDepthCardStyle stays smooth, bounded, and respects reduced-motion', () => {
  const farPassed = computeDepthCardStyle(-6, 'spotlight');
  assert.ok(farPassed.scale >= 0.76 && farPassed.scale <= 1.04);
  assert.ok(farPassed.opacity >= 0.26 && farPassed.opacity <= 1);
  assert.ok(farPassed.blurPx <= 2.8);

  const reduced = computeDepthCardStyle(-1.5, 'spotlight', true);
  assert.equal(reduced.blurPx, 0);
  assert.equal(reduced.rotateYDeg, 0);
  assert.equal(reduced.translateY, 0);
});

test('computeTargetScrollLeftForIndex lands every desktop and mobile card squarely on the focal spotlight', () => {
  // Desktop dynamic rail: 8 cards, width 300px, gap 16px, railWidth 1140px
  const stride = 316;
  const cardCenters = Array.from({ length: 8 }, (_, i) => 16 + 150 + i * stride);
  const scrollWidth = 16 + 8 * 300 + 7 * 16 + 16;
  const railWidth = 1140;
  const maxScroll = scrollWidth - railWidth;

  for (let i = 0; i < cardCenters.length; i++) {
    const targetScroll = computeTargetScrollLeftForIndex({
      targetIndex: i,
      cardCenters,
      maxScroll,
      railWidth,
      isCenteredMode: false,
    });
    const focalX = computeCarouselFocalAnchor({
      scrollLeft: targetScroll,
      maxScroll,
      railWidth,
      firstCardCenter: cardCenters[0],
      lastCardCenter: cardCenters[cardCenters.length - 1],
      isCenteredMode: false,
    });
    const screenCenter = cardCenters[i] - targetScroll;
    assert.ok(
      Math.abs(screenCenter - focalX) < 1.5,
      `card ${i} should align with focalX (screenCenter=${screenCenter}, focalX=${focalX})`
    );
    const nearest = resolveNearestFocusedIndex({
      cardCenters,
      scrollLeft: targetScroll,
      maxScroll,
      railWidth,
      isCenteredMode: false,
    });
    assert.equal(nearest, i);
  }

  // Mobile centered mode: 390px viewport, 276px cards, 57px side padding
  const mobileCenters = Array.from({ length: 6 }, (_, i) => 57 + 138 + i * 290);
  const mobileMaxScroll = mobileCenters[5] + 138 + 57 - 390;
  for (let i = 0; i < mobileCenters.length; i++) {
    const s = computeTargetScrollLeftForIndex({
      targetIndex: i,
      cardCenters: mobileCenters,
      maxScroll: mobileMaxScroll,
      railWidth: 390,
      isCenteredMode: true,
    });
    assert.ok(Math.abs(mobileCenters[i] - s - 195) < 1);
  }
});

test('stepExponentialSmooth, computeMomentumProjectedScroll, and computeEaseOutQuart converge smoothly without overshoot', () => {
  // Frame-rate independence: two 8ms steps match one 16ms step
  const oneStep = stepExponentialSmooth(0, 300, 16, 22);
  const halfA = stepExponentialSmooth(0, 300, 8, 22);
  const halfB = stepExponentialSmooth(halfA.value, 300, 8, 22);
  assert.ok(Math.abs(oneStep.value - halfB.value) < 0.05);
  assert.equal(oneStep.settled, false);

  // Clean settle snap within epsilon
  const settled = stepExponentialSmooth(299.95, 300, 16, 22, 0.08);
  assert.equal(settled.value, 300);
  assert.equal(settled.settled, true);

  // Momentum projection respects bounds & direction
  const forward = computeMomentumProjectedScroll({
    scrollLeft: 200,
    velocityPxPerMs: 1.5,
    maxScroll: 1000,
  });
  assert.ok(forward > 350 && forward < 600);
  assert.equal(
    computeMomentumProjectedScroll({ scrollLeft: 950, velocityPxPerMs: 3, maxScroll: 1000 }),
    1000
  );
  assert.equal(
    computeMomentumProjectedScroll({ scrollLeft: 20, velocityPxPerMs: -3, maxScroll: 1000 }),
    0
  );

  // Ease-out quart boundaries & monotonicity
  assert.equal(computeEaseOutQuart(0), 0);
  assert.equal(computeEaseOutQuart(1), 1);
  assert.ok(computeEaseOutQuart(0.5) > 0.9);
});
