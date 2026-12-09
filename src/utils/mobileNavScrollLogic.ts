export interface MobileHeaderScrollInput {
  currentScrollTop: number;
  lastScrollTop: number;
  currentlyHidden: boolean;
  /** Minimum scroll offset from top before header can collapse (px) */
  collapseThresholdPx?: number;
  /** Minimum downward delta required to trigger collapse (px) */
  downDeltaThresholdPx?: number;
  /** Minimum upward delta required to trigger reveal (px) */
  upDeltaThresholdPx?: number;
}

export interface MobileHeaderScrollOutput {
  hidden: boolean;
  nextLastScrollTop: number;
}

/**
 * Pure YouTube-Mobile-style scroll state machine for auto-collapsing the mobile top chrome.
 * - Near top (<= 16px): always visible.
 * - Scrolling down past threshold ("lướt lên" on touchscreen): collapses header cleanly out of view.
 * - Scrolling back up past small delta ("lướt xuống"): reveals header immediately.
 * - Ignores micro jitter so the bar never flickers.
 */
export function computeMobileHeaderScrollState(
  input: MobileHeaderScrollInput
): MobileHeaderScrollOutput {
  const {
    currentScrollTop,
    lastScrollTop,
    currentlyHidden,
    collapseThresholdPx = 44,
    downDeltaThresholdPx = 10,
    upDeltaThresholdPx = 6,
  } = input;

  const safeTop = Math.max(0, Number.isFinite(currentScrollTop) ? currentScrollTop : 0);
  const safeLast = Math.max(0, Number.isFinite(lastScrollTop) ? lastScrollTop : 0);

  if (safeTop <= 16) {
    return { hidden: false, nextLastScrollTop: safeTop };
  }

  const delta = safeTop - safeLast;

  // Scrolling downward into the feed -> collapse top bar cleanly
  if (delta >= downDeltaThresholdPx && safeTop >= collapseThresholdPx) {
    return { hidden: true, nextLastScrollTop: safeTop };
  }

  // Scrolling upward back toward top -> reveal top bar immediately
  if (delta <= -upDeltaThresholdPx) {
    return { hidden: false, nextLastScrollTop: safeTop };
  }

  // Within deadband jitter -> preserve current visibility and anchor reference point
  return { hidden: currentlyHidden, nextLastScrollTop: safeLast };
}

export interface WatchScrollDockInput {
  scrollTop: number;
  dockThresholdPx?: number;
}

export interface WatchScrollDockOutput {
  isDocked: boolean;
  /** Smooth 0..1 progress as user scrolls past the video title/actions into Up Next */
  dockProgress: number;
}

/**
 * Pure scroll state helper for Watch mode on mobile:
 * Keeps the video player pinned at the top and tracks when the Up Next filter chips
 * bar has docked cleanly beneath the player for subtle elevation & animation cues.
 */
export function computeWatchScrollDockState(
  input: WatchScrollDockInput
): WatchScrollDockOutput {
  const safeTop = Math.max(0, Number.isFinite(input.scrollTop) ? input.scrollTop : 0);
  const threshold = Math.max(40, input.dockThresholdPx ?? 180);
  const dockProgress = Math.min(1, Math.max(0, safeTop / threshold));
  return {
    isDocked: safeTop >= threshold,
    dockProgress,
  };
}

export interface MobileTopNavVisibilityInput {
  activeView: string;
  mobileHeaderHidden: boolean;
  mobileSearchOpen: boolean;
  hasActiveOverlay: boolean;
}

export interface MobileTopNavVisibilityOutput {
  isHiddenByRoute: boolean;
  isCollapsed: boolean;
  showTopSpacer: boolean;
  zIndexClass: 'z-[60]' | 'z-30';
}

/**
 * Pure visibility & stacking-context helper for the mobile top navigation shell.
 * - Mobile Watch keeps the top bar steadily visible (never scroll-collapsed) so the
 *   pinned video sits cleanly underneath with a dedicated Minimize button inside the bar.
 * - Only immersive vertical Shorts & full-bleed Channel headers hide the outer top bar.
 * - Elevates the header shell to z-[60] whenever mobile search or header dropdowns
 *   are open so suggestions never render behind sticky players or feed chrome.
 */
export function computeMobileTopNavVisibility(
  input: MobileTopNavVisibilityInput
): MobileTopNavVisibilityOutput {
  const { activeView, mobileHeaderHidden, mobileSearchOpen, hasActiveOverlay } = input;
  const isHiddenByRoute =
    activeView === 'shorts' || activeView === 'channel' || activeView === 'omniMusic';
  const isCollapsed =
    isHiddenByRoute ||
    (activeView !== 'watch' && mobileHeaderHidden && !mobileSearchOpen);
  const showTopSpacer = !isHiddenByRoute;
  const zIndexClass = mobileSearchOpen || hasActiveOverlay ? 'z-[60]' : 'z-30';
  return {
    isHiddenByRoute,
    isCollapsed,
    showTopSpacer,
    zIndexClass,
  };
}

/**
 * Determines whether the expanded mobile search bar should collapse back into the
 * compact search icon when navigating to a view.
 * - Keeps the query bar open only while browsing Search results ('explore').
 * - Always collapses cleanly when entering Watch (clicking a video) or switching tabs.
 */
export function shouldCollapseMobileSearchOnNavigate(nextView: string): boolean {
  return nextView !== 'explore';
}

/**
 * Exact mobile top spacer height (px) locked to the rendered mobile header chrome:
 * - 44px (h-11) when only the primary header row is visible (Watch, Library, or expanded Mobile Search)
 * - 76px (44px header + 32px category strip) when the mobile category strip is rendered beneath it
 */
export function computeMobileTopSpacerHeightPx(input: {
  activeView: string;
  mobileSearchOpen: boolean;
}): 44 | 76 {
  const { activeView, mobileSearchOpen } = input;
  const hasCategoryStrip =
    !mobileSearchOpen &&
    (activeView === 'home' || activeView === 'explore' || activeView === 'subscriptions');
  return hasCategoryStrip ? 76 : 44;
}



