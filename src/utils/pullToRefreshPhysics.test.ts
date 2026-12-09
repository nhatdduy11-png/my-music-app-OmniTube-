import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PULL_REFRESH_CONFIG,
  applyPullResistance,
  computePullIndicatorVisuals,
  evaluatePullStart,
  resolveHomeIconAction,
  shouldTriggerRefreshOnRelease,
} from './pullToRefreshPhysics';

test('applyPullResistance grows smoothly and asymptotically caps at maxPullPx', () => {
  assert.equal(applyPullResistance(0), 0);
  assert.equal(applyPullResistance(-40), 0);

  const small = applyPullResistance(30);
  const medium = applyPullResistance(140);
  const huge = applyPullResistance(2000);

  assert.ok(small > 0 && small < medium);
  assert.ok(medium > DEFAULT_PULL_REFRESH_CONFIG.thresholdPx - 20);
  assert.ok(huge <= DEFAULT_PULL_REFRESH_CONFIG.maxPullPx);
  assert.ok(huge > DEFAULT_PULL_REFRESH_CONFIG.thresholdPx);
});

test('evaluatePullStart only engages on downward vertical drag at scrollTop <= 2', () => {
  // Not at top -> never engage
  assert.equal(
    evaluatePullStart({ scrollTop: 40, deltaX: 0, deltaY: 30, isRefreshing: false }),
    'cancel'
  );
  // Horizontal swipe on shelf/category strip -> cancel
  assert.equal(
    evaluatePullStart({ scrollTop: 0, deltaX: 28, deltaY: 12, isRefreshing: false }),
    'cancel'
  );
  // Upward scroll -> cancel
  assert.equal(
    evaluatePullStart({ scrollTop: 0, deltaX: 0, deltaY: -12, isRefreshing: false }),
    'cancel'
  );
  // Inside dead-zone -> wait
  assert.equal(
    evaluatePullStart({ scrollTop: 0, deltaX: 1, deltaY: 4, isRefreshing: false }),
    'wait'
  );
  // Already refreshing -> cancel
  assert.equal(
    evaluatePullStart({ scrollTop: 0, deltaX: 0, deltaY: 35, isRefreshing: true }),
    'cancel'
  );
  // Clean downward pull from top -> engage
  assert.equal(
    evaluatePullStart({ scrollTop: 0, deltaX: 3, deltaY: 18, isRefreshing: false }),
    'engage'
  );
});

test('shouldTriggerRefreshOnRelease arms only when pulled past full threshold', () => {
  assert.equal(shouldTriggerRefreshOnRelease(0), false);
  assert.equal(shouldTriggerRefreshOnRelease(DEFAULT_PULL_REFRESH_CONFIG.thresholdPx - 1), false);
  assert.equal(shouldTriggerRefreshOnRelease(DEFAULT_PULL_REFRESH_CONFIG.thresholdPx), true);
  assert.equal(shouldTriggerRefreshOnRelease(DEFAULT_PULL_REFRESH_CONFIG.maxPullPx), true);
});

test('computePullIndicatorVisuals tracks pulling rotation, armed state, and resting refresh spinner', () => {
  const idle = computePullIndicatorVisuals('idle', 0);
  assert.equal(idle.visible, false);
  assert.equal(idle.opacity, 0);

  const half = computePullIndicatorVisuals('pulling', DEFAULT_PULL_REFRESH_CONFIG.thresholdPx * 0.5);
  assert.equal(half.visible, true);
  assert.equal(half.isReady, false);
  assert.ok(half.rotationDeg > 100 && half.rotationDeg < 200);
  assert.ok(half.opacity > 0.5);

  const full = computePullIndicatorVisuals('pulling', DEFAULT_PULL_REFRESH_CONFIG.thresholdPx + 10);
  assert.equal(full.visible, true);
  assert.equal(full.isReady, true);
  assert.equal(full.opacity, 1);
  assert.ok(full.scale >= 1);

  const spinning = computePullIndicatorVisuals('refreshing', 0);
  assert.equal(spinning.visible, true);
  assert.equal(spinning.isSpinning, true);
  assert.equal(spinning.translateY, DEFAULT_PULL_REFRESH_CONFIG.refreshRestPx);
});

test('resolveHomeIconAction NEVER force-reloads videos when tapping Home icon', () => {
  // Already on Home ('all'), scrolled down -> smooth scroll to top, ZERO reload
  const onHomeScrolled = resolveHomeIconAction({
    activeView: 'home',
    activeCategory: 'all',
    hasHomeVideos: true,
    hasCachedAllVideos: true,
    scrollTop: 480,
  });
  assert.equal(onHomeScrolled.forceReloadVideos, false);
  assert.equal(onHomeScrolled.scrollToTop, true);
  assert.equal(onHomeScrolled.loadInitialIfEmpty, false);

  // Returning from Watch / Shorts / Library -> navigate home without reload
  const fromWatch = resolveHomeIconAction({
    activeView: 'watch',
    activeCategory: 'all',
    hasHomeVideos: true,
    hasCachedAllVideos: true,
    scrollTop: 0,
  });
  assert.equal(fromWatch.navigateToHome, true);
  assert.equal(fromWatch.forceReloadVideos, false);
  assert.equal(fromWatch.loadInitialIfEmpty, false);

  // Switching back from a category chip (e.g. vn_dubbed) to Home -> restore cached videos without reload
  const fromCategory = resolveHomeIconAction({
    activeView: 'home',
    activeCategory: 'vn_dubbed',
    hasHomeVideos: true,
    hasCachedAllVideos: true,
    scrollTop: 120,
  });
  assert.equal(fromCategory.resetCategoryToAll, true);
  assert.equal(fromCategory.restoreCachedAllVideos, true);
  assert.equal(fromCategory.forceReloadVideos, false);
});
