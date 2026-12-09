export type MusicDepthPreset = 'spotlight' | 'album' | 'playlist' | 'compact';

export interface MusicDepthPresetConfig {
  focusScale: number;
  passedMinScale: number;
  upcomingMinScale: number;
  passedMinOpacity: number;
  upcomingMinOpacity: number;
  passedMaxBlurPx: number;
  upcomingMaxBlurPx: number;
  focusLiftY: number;
  offCenterDropY: number;
  passedMaxTiltDeg: number;
  upcomingMaxTiltDeg: number;
  passedMinSaturate: number;
  upcomingMinSaturate: number;
  focusFalloffSigma: number;
}

export const MUSIC_DEPTH_PRESETS: Record<MusicDepthPreset, MusicDepthPresetConfig> = {
  spotlight: {
    focusScale: 1.04,
    passedMinScale: 0.83,
    upcomingMinScale: 0.89,
    passedMinOpacity: 0.4,
    upcomingMinOpacity: 0.64,
    passedMaxBlurPx: 2.8,
    upcomingMaxBlurPx: 1.45,
    focusLiftY: -4,
    offCenterDropY: 7,
    passedMaxTiltDeg: 5.5,
    upcomingMaxTiltDeg: -3.5,
    passedMinSaturate: 0.78,
    upcomingMinSaturate: 0.9,
    focusFalloffSigma: 1.05,
  },
  album: {
    focusScale: 1.04,
    passedMinScale: 0.84,
    upcomingMinScale: 0.9,
    passedMinOpacity: 0.42,
    upcomingMinOpacity: 0.68,
    passedMaxBlurPx: 2.4,
    upcomingMaxBlurPx: 1.25,
    focusLiftY: -3.5,
    offCenterDropY: 6,
    passedMaxTiltDeg: 5,
    upcomingMaxTiltDeg: -3,
    passedMinSaturate: 0.8,
    upcomingMinSaturate: 0.92,
    focusFalloffSigma: 1.15,
  },
  playlist: {
    focusScale: 1.02,
    passedMinScale: 0.87,
    upcomingMinScale: 0.92,
    passedMinOpacity: 0.46,
    upcomingMinOpacity: 0.72,
    passedMaxBlurPx: 2.1,
    upcomingMaxBlurPx: 1.1,
    focusLiftY: -3,
    offCenterDropY: 5,
    passedMaxTiltDeg: 3.8,
    upcomingMaxTiltDeg: -2.4,
    passedMinSaturate: 0.84,
    upcomingMinSaturate: 0.94,
    focusFalloffSigma: 1.1,
  },
  compact: {
    focusScale: 1.025,
    passedMinScale: 0.89,
    upcomingMinScale: 0.93,
    passedMinOpacity: 0.52,
    upcomingMinOpacity: 0.76,
    passedMaxBlurPx: 1.6,
    upcomingMaxBlurPx: 0.85,
    focusLiftY: -2,
    offCenterDropY: 3,
    passedMaxTiltDeg: 2.5,
    upcomingMaxTiltDeg: -1.8,
    passedMinSaturate: 0.88,
    upcomingMinSaturate: 0.95,
    focusFalloffSigma: 1.2,
  },
};

export interface DepthCardVisualState {
  /** Normalized focus intensity in [0, 1], where 1 = dead center of focal spotlight */
  focus: number;
  scale: number;
  opacity: number;
  blurPx: number;
  translateY: number;
  rotateYDeg: number;
  saturate: number;
  zIndex: number;
  /** True when card sits inside the active focal zone */
  isFocused: boolean;
  /** True when card has already been scrolled past to the left */
  isPassed: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function smoothstep01(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/**
 * Computes the viewport-relative X coordinate (inside the scroll container) of the focal spotlight.
 *
 * - On centered/mobile mode: locked strictly at `railWidth / 2` so first & last cards snap dead-center.
 * - On wide desktop mode without huge blank side padding: starts at card 0's center (`startFocal`),
 *   sweeps smoothly through center stage as the user scrolls, and lands on the final card's center
 *   (`endFocal`) at `scrollLeft = maxScroll`. Every single card passes monotonically through `d = 0`.
 */
export function computeCarouselFocalAnchor(params: {
  scrollLeft: number;
  maxScroll: number;
  railWidth: number;
  firstCardCenter: number;
  lastCardCenter: number;
  isCenteredMode: boolean;
}): number {
  const { scrollLeft, maxScroll, railWidth, firstCardCenter, lastCardCenter, isCenteredMode } =
    params;
  const safeWidth = Math.max(1, railWidth);
  if (isCenteredMode) {
    return safeWidth * 0.5;
  }
  if (maxScroll <= 1) {
    return safeWidth * 0.5;
  }

  const progress = clamp(scrollLeft / maxScroll, 0, 1);
  const startFocal = clamp(firstCardCenter, safeWidth * 0.12, safeWidth * 0.5);
  const endFocal = clamp(lastCardCenter - maxScroll, safeWidth * 0.5, safeWidth * 0.88);
  return startFocal + progress * (endFocal - startFocal);
}

/**
 * Computes continuous, C1-smooth depth-focus visual properties for a card at `signedDistance`
 * (measured in card-strides from the focal spotlight: `< 0` means scrolled past to the left,
 * `0` means directly in focus, `> 0` means upcoming on the right).
 */
export function computeDepthCardStyle(
  signedDistance: number,
  preset: MusicDepthPreset = 'spotlight',
  reducedMotion = false
): DepthCardVisualState {
  const cfg = MUSIC_DEPTH_PRESETS[preset];
  const d = Number.isFinite(signedDistance) ? signedDistance : 0;
  const absD = Math.abs(d);
  const isPassed = d < -0.18;

  // Smooth bell curve: 1 at d=0, falls off gracefully with zero sharp kink
  const normalized = absD / Math.max(0.4, cfg.focusFalloffSigma);
  const focus = Math.exp(-1.15 * normalized * normalized);
  const away = 1 - focus;

  // Gentle ramp for blur so the focused card stays 100% razor sharp around d=0
  const blurRamp = smoothstep01((absD - 0.16) / 1.15);

  if (reducedMotion) {
    return {
      focus: Number(focus.toFixed(4)),
      scale: Number((1 + (focus - 0.5) * 0.03).toFixed(4)),
      opacity: Number((0.72 + focus * 0.28).toFixed(4)),
      blurPx: 0,
      translateY: 0,
      rotateYDeg: 0,
      saturate: 1,
      zIndex: Math.round(10 + focus * 20),
      isFocused: focus >= 0.72,
      isPassed,
    };
  }

  const minScale = d < 0 ? cfg.passedMinScale : cfg.upcomingMinScale;
  const minOpacity = d < 0 ? cfg.passedMinOpacity : cfg.upcomingMinOpacity;
  const maxBlur = d < 0 ? cfg.passedMaxBlurPx : cfg.upcomingMaxBlurPx;
  const maxTilt = d < 0 ? cfg.passedMaxTiltDeg : cfg.upcomingMaxTiltDeg;
  const minSaturate = d < 0 ? cfg.passedMinSaturate : cfg.upcomingMinSaturate;

  // Extra slight recession for cards far past the focus window (d <= -1.4)
  const extraPassedFade = d < -1 ? clamp((-d - 1) * 0.12, 0, 0.14) : 0;

  const scale = clamp(minScale + focus * (cfg.focusScale - minScale), 0.76, cfg.focusScale);
  const opacity = clamp(
    minOpacity + focus * (1 - minOpacity) - extraPassedFade,
    0.26,
    1
  );
  const blurPx = clamp(blurRamp * maxBlur, 0, maxBlur);
  const translateY = cfg.offCenterDropY - focus * (cfg.offCenterDropY - cfg.focusLiftY);
  const tiltRamp = smoothstep01(absD / 1.25);
  const rotateYDeg = tiltRamp * maxTilt;
  // Keep focused card at exact 1.0 saturation so it avoids an expensive GPU filter pass
  // and renders with razor-sharp native compositor text & cover art.
  const saturate = focus >= 0.88 ? 1 : clamp(minSaturate + focus * (1 - minSaturate), 0.74, 1);
  const zIndex = Math.round(10 + focus * 20);

  return {
    focus: Number(focus.toFixed(4)),
    scale: Number(scale.toFixed(4)),
    opacity: Number(opacity.toFixed(4)),
    blurPx: Number(blurPx.toFixed(2)),
    translateY: Number(translateY.toFixed(2)),
    rotateYDeg: Number(rotateYDeg.toFixed(2)),
    saturate: Number(saturate.toFixed(3)),
    zIndex,
    isFocused: focus >= 0.72 && away <= 0.28,
    isPassed,
  };
}

/**
 * Solves the exact `scrollLeft` that places `cardCenters[targetIndex]` squarely onto the
 * focal spotlight (`signedDistance === 0`), supporting both centered mobile and dynamic desktop rails.
 */
export function computeTargetScrollLeftForIndex(params: {
  targetIndex: number;
  cardCenters: number[];
  maxScroll: number;
  railWidth: number;
  isCenteredMode: boolean;
}): number {
  const { targetIndex, cardCenters, maxScroll, railWidth, isCenteredMode } = params;
  if (cardCenters.length === 0 || maxScroll <= 0) return 0;

  const idx = clamp(Math.round(targetIndex), 0, cardCenters.length - 1);
  const targetCenter = cardCenters[idx];

  if (isCenteredMode) {
    return clamp(targetCenter - railWidth * 0.5, 0, maxScroll);
  }

  const firstCenter = cardCenters[0];
  const lastCenter = cardCenters[cardCenters.length - 1];
  const startFocal = clamp(firstCenter, railWidth * 0.12, railWidth * 0.5);
  const endFocal = clamp(lastCenter - maxScroll, railWidth * 0.5, railWidth * 0.88);
  const focalSpan = endFocal - startFocal;

  // Solve: targetCenter - s = startFocal + (s / maxScroll) * focalSpan
  // => s * (1 + focalSpan / maxScroll) = targetCenter - startFocal
  const denominator = 1 + focalSpan / maxScroll;
  if (denominator <= 0.0001) {
    return clamp(targetCenter - railWidth * 0.5, 0, maxScroll);
  }
  const solved = (targetCenter - startFocal) / denominator;
  return clamp(solved, 0, maxScroll);
}

/**
 * Finds the index of the card currently closest to the focal spotlight.
 */
export function resolveNearestFocusedIndex(params: {
  cardCenters: number[];
  scrollLeft: number;
  maxScroll: number;
  railWidth: number;
  isCenteredMode: boolean;
}): number {
  const { cardCenters, scrollLeft, maxScroll, railWidth, isCenteredMode } = params;
  if (cardCenters.length === 0) return 0;
  if (maxScroll <= 1) return 0;

  const focalX = computeCarouselFocalAnchor({
    scrollLeft,
    maxScroll,
    railWidth,
    firstCardCenter: cardCenters[0],
    lastCardCenter: cardCenters[cardCenters.length - 1],
    isCenteredMode,
  });

  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < cardCenters.length; i++) {
    const screenCenter = cardCenters[i] - scrollLeft;
    const dist = Math.abs(screenCenter - focalX);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/**
 * Frame-rate-independent exponential critically-smooth chase (`1 - exp(-lambda * dt)`).
 * Absorbs choppy discrete scroll steps into liquid 60/120fps motion and snaps cleanly to
 * `target` once within `epsilon` so the animation loop auto-sleeps with 0% idle CPU.
 */
export function stepExponentialSmooth(
  current: number,
  target: number,
  dtMs: number,
  lambdaPerSec = 22,
  epsilon = 0.08
): { value: number; settled: boolean } {
  if (!Number.isFinite(current) || !Number.isFinite(target)) {
    return { value: Number.isFinite(target) ? target : 0, settled: true };
  }
  const diff = target - current;
  if (Math.abs(diff) <= epsilon) {
    return { value: target, settled: true };
  }
  const clampedDtSec = clamp(dtMs, 0.5, 64) / 1000;
  const alpha = 1 - Math.exp(-Math.max(1, lambdaPerSec) * clampedDtSec);
  const next = current + diff * alpha;
  if (Math.abs(target - next) <= epsilon) {
    return { value: target, settled: true };
  }
  return { value: next, settled: false };
}

/**
 * Projects a desktop drag release's throw velocity into a bounded resting scroll position
 * so mouse dragging feels naturally weighted like iOS / Spotify instead of stopping dead.
 */
export function computeMomentumProjectedScroll(params: {
  scrollLeft: number;
  velocityPxPerMs: number;
  maxScroll: number;
  projectionMs?: number;
}): number {
  const { scrollLeft, velocityPxPerMs, maxScroll, projectionMs = 155 } = params;
  const safeMax = Math.max(0, maxScroll);
  if (safeMax <= 0) return 0;
  const safeVel = Number.isFinite(velocityPxPerMs) ? clamp(velocityPxPerMs, -4.5, 4.5) : 0;
  const projected = scrollLeft + safeVel * Math.max(0, projectionMs);
  return clamp(projected, 0, safeMax);
}

/**
 * Crisp quartic ease-out curve (`1 - (1 - t)^4`) for programmatic button/dot/settle glides.
 */
export function computeEaseOutQuart(t: number): number {
  const x = clamp(t, 0, 1);
  const inv = 1 - x;
  return 1 - inv * inv * inv * inv;
}
