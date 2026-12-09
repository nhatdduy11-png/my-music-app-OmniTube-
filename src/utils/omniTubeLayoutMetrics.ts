export interface HomeGridLayoutSpec {
  columns: number;
  gridClassName: string;
  firstBatchCount: number;
  middleBatchCount: number;
  secondMiddleBatchCount: number;
  vnDubGridClassName: string;
  vnDubVisibleCount: number;
}

export interface MobileStickyBudgetResult {
  topChromePx: number;
  totalStickyPx: number;
  stickyRatio: number;
  withinFifteenPercentBudget: boolean;
  requiredTopSpacerPx: number;
}

/**
 * Computes responsive grid columns and row-aligned batch counts for OmniTube Home & Explore feeds.
 *
 * Key editorial proportion rule:
 * - When the 236px desktop sidebar is expanded on standard 1280px–1535px screens (including 1440px),
 *   using 3 generous cards per row (~365px wide) prevents cramped 270px thumbnails and matches
 *   authentic YouTube Desktop proportions.
 * - Expanding to 4 columns occurs automatically when the sidebar is collapsed (>= 1280px) or on
 *   wide 2xl monitors (>= 1536px).
 * - Batch counts align exactly to the active column count so rows above inline shelves never leave
 *   an awkward 1-card orphan row.
 */
export function computeHomeGridLayout(
  viewportWidth: number,
  sidebarExpanded: boolean
): HomeGridLayoutSpec {
  const safeWidth = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1440;

  let columns = 1;
  if (safeWidth >= 1536) {
    columns = 4;
  } else if (safeWidth >= 1280) {
    columns = sidebarExpanded ? 3 : 4;
  } else if (safeWidth >= 1024) {
    columns = 3;
  } else if (safeWidth >= 640) {
    columns = 2;
  } else {
    columns = 1;
  }

  const gridClassName = sidebarExpanded
    ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4'
    : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';

  const vnDubGridClassName = sidebarExpanded
    ? 'flex sm:grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4'
    : 'flex sm:grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';

  const isMobile = safeWidth < 640;
  // On 3-col desktop, show 6 dubbed items (2 full rows of 3); on 4-col desktop/mobile rail, show 8 items.
  const vnDubVisibleCount = !isMobile && columns === 3 ? 6 : 8;

  return {
    columns,
    gridClassName,
    firstBatchCount: isMobile ? 1 : columns,
    middleBatchCount: isMobile ? 2 : columns,
    secondMiddleBatchCount: isMobile ? 2 : columns,
    vnDubGridClassName,
    vnDubVisibleCount,
  };
}

/**
 * Verifies mobile sticky navigation chrome height stays within the <= 15% viewport budget
 * and guarantees an exact 0px overlap spacer between top navigation and feed content.
 */
export function computeMobileStickyBudget(params: {
  topHeaderPx: number;
  categoryStripPx: number;
  bottomDockPx: number;
  viewportHeightPx: number;
}): MobileStickyBudgetResult {
  const topHeaderPx = Math.max(0, Math.round(params.topHeaderPx));
  const categoryStripPx = Math.max(0, Math.round(params.categoryStripPx));
  const bottomDockPx = Math.max(0, Math.round(params.bottomDockPx));
  const viewportHeightPx = Math.max(1, Math.round(params.viewportHeightPx));

  const topChromePx = topHeaderPx + categoryStripPx;
  const totalStickyPx = topChromePx + bottomDockPx;
  const stickyRatio = totalStickyPx / viewportHeightPx;

  return {
    topChromePx,
    totalStickyPx,
    stickyRatio,
    withinFifteenPercentBudget: stickyRatio <= 0.15,
    requiredTopSpacerPx: topChromePx,
  };
}

export interface WatchSplitLayoutSpec {
  gridClassName: string;
  rightColumnWidthPx: number;
  ambientRightScrimActive: boolean;
}

/**
 * Computes consistent Desktop/iPad Watch View 2-column proportions.
 */
export function computeWatchSplitLayout(
  viewportWidth: number,
  ambientModeEnabled: boolean
): WatchSplitLayoutSpec {
  const safeWidth = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1440;
  const rightColumnWidthPx = safeWidth >= 1536 ? 416 : safeWidth >= 1280 ? 392 : 340;

  return {
    gridClassName:
      'grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_392px] 2xl:grid-cols-[minmax(0,1fr)_416px]',
    rightColumnWidthPx,
    ambientRightScrimActive: Boolean(ambientModeEnabled),
  };
}
