import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeHomeGridLayout,
  computeMobileStickyBudget,
  computeWatchSplitLayout,
} from './omniTubeLayoutMetrics';

test('computeHomeGridLayout uses 3 spacious columns on 1440px when sidebar is expanded and zero orphan batch rows', () => {
  const expanded1440 = computeHomeGridLayout(1440, true);
  assert.equal(expanded1440.columns, 3);
  assert.equal(expanded1440.firstBatchCount, 3);
  assert.equal(expanded1440.middleBatchCount, 3);
  assert.equal(expanded1440.vnDubVisibleCount, 6);
  assert.equal(
    expanded1440.gridClassName,
    'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4'
  );

  const collapsed1440 = computeHomeGridLayout(1440, false);
  assert.equal(collapsed1440.columns, 4);
  assert.equal(collapsed1440.firstBatchCount, 4);
  assert.equal(collapsed1440.vnDubVisibleCount, 8);
  assert.equal(
    collapsed1440.gridClassName,
    'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
  );

  const wide2xl = computeHomeGridLayout(1680, true);
  assert.equal(wide2xl.columns, 4);
  assert.equal(wide2xl.firstBatchCount, 4);
  assert.equal(wide2xl.vnDubVisibleCount, 8);
});

test('computeHomeGridLayout handles mobile and tablet breakpoints cleanly', () => {
  const mobile = computeHomeGridLayout(390, false);
  assert.equal(mobile.columns, 1);
  assert.equal(mobile.firstBatchCount, 1);
  assert.equal(mobile.middleBatchCount, 2);
  assert.equal(mobile.vnDubVisibleCount, 8);

  const tablet = computeHomeGridLayout(768, false);
  assert.equal(tablet.columns, 2);
  assert.equal(tablet.firstBatchCount, 2);
});

test('computeMobileStickyBudget enforces <= 15% viewport height cap and exact 0px overlap spacer', () => {
  const homeMobile = computeMobileStickyBudget({
    topHeaderPx: 44,
    categoryStripPx: 32,
    bottomDockPx: 48,
    viewportHeightPx: 844,
  });
  assert.equal(homeMobile.topChromePx, 76);
  assert.equal(homeMobile.requiredTopSpacerPx, 76);
  assert.equal(homeMobile.totalStickyPx, 124);
  assert.equal(homeMobile.withinFifteenPercentBudget, true);

  const watchMobile = computeMobileStickyBudget({
    topHeaderPx: 44,
    categoryStripPx: 0,
    bottomDockPx: 0,
    viewportHeightPx: 844,
  });
  assert.equal(watchMobile.requiredTopSpacerPx, 44);
  assert.equal(watchMobile.withinFifteenPercentBudget, true);

  const bloated = computeMobileStickyBudget({
    topHeaderPx: 80,
    categoryStripPx: 48,
    bottomDockPx: 64,
    viewportHeightPx: 844,
  });
  assert.equal(bloated.withinFifteenPercentBudget, false);
});

test('computeWatchSplitLayout returns balanced right sidebar widths and ambient scrim flag', () => {
  const desktop = computeWatchSplitLayout(1440, true);
  assert.equal(desktop.rightColumnWidthPx, 392);
  assert.equal(desktop.ambientRightScrimActive, true);
  assert.match(desktop.gridClassName, /xl:grid-cols-\[minmax\(0,1fr\)_392px\]/);

  const laptop = computeWatchSplitLayout(1100, false);
  assert.equal(laptop.rightColumnWidthPx, 340);
  assert.equal(laptop.ambientRightScrimActive, false);
});
