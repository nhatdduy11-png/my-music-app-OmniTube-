export type PullRefreshPhase = 'idle' | 'pulling' | 'refreshing' | 'settling';

export interface PullRefreshConfig {
  /** Damped pull distance (px) required to arm refresh ("kéo xuống hết nấc") */
  thresholdPx: number;
  /** Maximum damped visual travel (px) */
  maxPullPx: number;
  /** Resting vertical offset (px) while spinning during refresh */
  refreshRestPx: number;
  /** Minimum raw vertical movement before locking into a pull gesture */
  minDragStartPx: number;
  /** Vertical-to-horizontal ratio required so horizontal carousels never trigger PTR */
  verticalSlopeRatio: number;
}

export const DEFAULT_PULL_REFRESH_CONFIG: PullRefreshConfig = {
  thresholdPx: 74,
  maxPullPx: 114,
  refreshRestPx: 82,
  minDragStartPx: 8,
  verticalSlopeRatio: 1.25,
};

/**
 * Smooth YouTube/Material-style asymptotic rubber-band resistance curve.
 * Feels responsive initially, then gently resists as the user pulls to full extension.
 */
export function applyPullResistance(
  rawDeltaY: number,
  config: PullRefreshConfig = DEFAULT_PULL_REFRESH_CONFIG
): number {
  if (!Number.isFinite(rawDeltaY) || rawDeltaY <= 0) return 0;
  const { maxPullPx } = config;
  const damped = maxPullPx * (1 - Math.exp(-rawDeltaY / (maxPullPx * 1.42)));
  return Math.max(0, Math.min(maxPullPx, damped));
}

export interface PullStartCheckInput {
  scrollTop: number;
  deltaX: number;
  deltaY: number;
  isRefreshing: boolean;
  isDisabled?: boolean;
}

/**
 * Determines whether a pointer/touch move from scrollTop===0 should engage pull-to-refresh,
 * cancel (user is scrolling horizontally or upward), or keep waiting inside the dead zone.
 */
export function evaluatePullStart(
  input: PullStartCheckInput,
  config: PullRefreshConfig = DEFAULT_PULL_REFRESH_CONFIG
): 'engage' | 'cancel' | 'wait' {
  if (input.isDisabled || input.isRefreshing) return 'cancel';
  if (input.scrollTop > 2) return 'cancel';

  const absX = Math.abs(input.deltaX);
  const absY = Math.abs(input.deltaY);

  // Upward scroll or horizontal swipe cancels pull-to-refresh immediately
  if (input.deltaY < -4) return 'cancel';
  if (absX > config.minDragStartPx && absY <= absX * config.verticalSlopeRatio) {
    return 'cancel';
  }

  if (input.deltaY >= config.minDragStartPx && absY > absX * config.verticalSlopeRatio) {
    return 'engage';
  }

  return 'wait';
}

/**
 * Returns true only when the user pulled all the way past the release threshold.
 */
export function shouldTriggerRefreshOnRelease(
  dampedPullPx: number,
  config: PullRefreshConfig = DEFAULT_PULL_REFRESH_CONFIG
): boolean {
  return Number.isFinite(dampedPullPx) && dampedPullPx >= config.thresholdPx;
}

export interface PullIndicatorVisuals {
  visible: boolean;
  translateY: number;
  opacity: number;
  scale: number;
  rotationDeg: number;
  progress: number;
  isReady: boolean;
  isSpinning: boolean;
}

/**
 * Computes exact transform, opacity, scale, and icon rotation for the floating
 * circular YouTube-style pull-to-refresh indicator.
 */
export function computePullIndicatorVisuals(
  phase: PullRefreshPhase,
  dampedPullPx: number,
  config: PullRefreshConfig = DEFAULT_PULL_REFRESH_CONFIG
): PullIndicatorVisuals {
  if (phase === 'idle') {
    return {
      visible: false,
      translateY: -44,
      opacity: 0,
      scale: 0.65,
      rotationDeg: 0,
      progress: 0,
      isReady: false,
      isSpinning: false,
    };
  }

  if (phase === 'refreshing') {
    return {
      visible: true,
      translateY: config.refreshRestPx,
      opacity: 1,
      scale: 1,
      rotationDeg: 0,
      progress: 1,
      isReady: true,
      isSpinning: true,
    };
  }

  if (phase === 'settling') {
    return {
      visible: false,
      translateY: -40,
      opacity: 0,
      scale: 0.65,
      rotationDeg: 320,
      progress: 0,
      isReady: false,
      isSpinning: false,
    };
  }

  // Pulling phase
  const clampedPull = Math.max(0, Math.min(config.maxPullPx, dampedPullPx));
  const rawProgress = clampedPull / Math.max(1, config.thresholdPx);
  const progress = Math.max(0, Math.min(1, rawProgress));
  const isReady = rawProgress >= 1;
  // Drops cleanly from behind top header (-28px) down to ~+106px dead-center over the hero thumbnail
  const translateY = -28 + clampedPull * 1.18;
  const opacity = Math.max(0, Math.min(1, rawProgress * 1.4));
  const scale = 0.74 + Math.min(1, rawProgress) * 0.26 + (isReady ? 0.04 : 0);
  const rotationDeg = Math.round(rawProgress * 285);

  return {
    visible: clampedPull > 2,
    translateY,
    opacity,
    scale,
    rotationDeg,
    progress,
    isReady,
    isSpinning: false,
  };
}

export interface HomeIconActionDecision {
  navigateToHome: boolean;
  resetCategoryToAll: boolean;
  scrollToTop: boolean;
  restoreCachedAllVideos: boolean;
  loadInitialIfEmpty: boolean;
  /** Always false: Home icon click must NEVER force-reload videos (use pull-to-refresh instead) */
  forceReloadVideos: false;
}

/**
 * Pure decision logic for clicking any Home button/icon (bottom bar, sidebar, logo, top pill).
 * Clicking Home returns to the Home feed / scrolls smoothly to top without reloading videos.
 */
export function resolveHomeIconAction(input: {
  activeView: string;
  activeCategory: string;
  hasHomeVideos: boolean;
  hasCachedAllVideos: boolean;
  scrollTop: number;
}): HomeIconActionDecision {
  const isOnHome = input.activeView === 'home';
  const isAllCategory = input.activeCategory === 'all';

  if (!isOnHome) {
    return {
      navigateToHome: true,
      resetCategoryToAll: !isAllCategory,
      scrollToTop: false,
      restoreCachedAllVideos: !isAllCategory && input.hasCachedAllVideos,
      loadInitialIfEmpty: !input.hasHomeVideos && !input.hasCachedAllVideos,
      forceReloadVideos: false,
    };
  }

  if (!isAllCategory) {
    return {
      navigateToHome: false,
      resetCategoryToAll: true,
      scrollToTop: true,
      restoreCachedAllVideos: input.hasCachedAllVideos,
      loadInitialIfEmpty: !input.hasCachedAllVideos,
      forceReloadVideos: false,
    };
  }

  return {
    navigateToHome: false,
    resetCategoryToAll: false,
    scrollToTop: input.scrollTop > 2,
    restoreCachedAllVideos: false,
    loadInitialIfEmpty: !input.hasHomeVideos,
    forceReloadVideos: false,
  };
}
