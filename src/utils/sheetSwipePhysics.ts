/**
 * Pure physics, threshold, and velocity helpers for swipe-down-to-dismiss
 * mobile bottom sheets. Decoupled from DOM/React for deterministic unit testing.
 */

export interface SwipeSample {
  y: number;
  t: number;
}

export interface SheetDismissParams {
  offsetY: number;
  velocityY: number; // px per ms (positive = downward)
  sheetHeight: number;
  minDismissPx?: number;
  dismissHeightRatio?: number;
  flickVelocityPxPerMs?: number;
  minFlickDistancePx?: number;
}

export type DragAxisDecision = 'vertical' | 'horizontal' | 'undecided';

/**
 * Determine whether pointer movement should lock into vertical sheet dragging,
 * yield to horizontal gestures (e.g., carousels), or stay undecided (tap slop).
 */
export function shouldCaptureVerticalDrag(
  dx: number,
  dy: number,
  slopPx = 6
): DragAxisDecision {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX < slopPx && absY < slopPx) {
    return 'undecided';
  }
  // Favor horizontal only when clearly horizontal; slight diagonals downward still capture nicely.
  if (absX > absY * 1.15) {
    return 'horizontal';
  }
  return 'vertical';
}

/**
 * Map raw vertical pointer delta to visual sheet offset.
 * Downward drags track 1:1. Upward drags clamp to 0 by default (or rubber-band if configured)
 * so docked sheets never collide with the sticky video player or lift off the bottom edge.
 */
export function computeSheetDragOffset(
  deltaY: number,
  options: { maxUpwardResistance?: number; maxDownwardPx?: number } = {}
): number {
  if (!Number.isFinite(deltaY)) return 0;
  const maxUp = Math.max(0, options.maxUpwardResistance ?? 0);
  const maxDown = options.maxDownwardPx ?? 1600;

  if (deltaY >= 0) {
    return Math.min(maxDown, deltaY);
  }

  if (maxUp === 0) {
    return 0;
  }

  // Smooth exponential rubber-band resistance for slight upward pulls
  return -maxUp * (1 - Math.exp(deltaY / 90));
}

/**
 * Compute subtle sheet opacity feedback during active downward drag.
 */
export function computeSheetDragOpacity(offsetY: number, sheetHeight: number): number {
  if (!Number.isFinite(offsetY) || offsetY <= 0) return 1;
  const safeHeight = Math.max(220, Number.isFinite(sheetHeight) && sheetHeight > 0 ? sheetHeight : 420);
  const progress = Math.min(1, offsetY / safeHeight);
  // Gently attenuate from 1.0 down to 0.58 while actively dragging
  return Number((1 - progress * 0.42).toFixed(3));
}

/**
 * Compute recent vertical release velocity (px/ms, positive = downward) from
 * pointer move samples within a short trailing window so pauses or upward
 * reversals right before release are respected accurately.
 */
export function computeSwipeVelocity(
  samples: SwipeSample[],
  windowMs = 95
): number {
  if (!Array.isArray(samples) || samples.length < 2) return 0;
  const last = samples[samples.length - 1];
  let anchor = samples[samples.length - 2];

  for (let i = samples.length - 2; i >= 0; i--) {
    const candidate = samples[i];
    if (last.t - candidate.t <= windowMs) {
      anchor = candidate;
    } else {
      break;
    }
  }

  const dt = last.t - anchor.t;
  if (dt <= 0) return 0;
  const raw = (last.y - anchor.y) / dt;
  // Clamp extreme synthetic spikes
  return Math.max(-5, Math.min(5, raw));
}

/**
 * Decide whether releasing a sheet drag should dismiss or snap back.
 */
export function evaluateSheetDismissDecision(params: SheetDismissParams): boolean {
  const {
    offsetY,
    velocityY,
    sheetHeight,
    minDismissPx = 108,
    dismissHeightRatio = 0.24,
    flickVelocityPxPerMs = 0.42,
    minFlickDistancePx = 28,
  } = params;

  if (!Number.isFinite(offsetY) || offsetY <= 0) return false;

  // If the user actively reversed upward right before letting go, cancel dismiss
  if (Number.isFinite(velocityY) && velocityY < -0.25) {
    return false;
  }

  const safeHeight = Number.isFinite(sheetHeight) && sheetHeight > 0 ? sheetHeight : 420;
  const adaptiveDistanceThreshold = Math.min(
    minDismissPx,
    Math.max(64, Math.round(safeHeight * dismissHeightRatio))
  );

  if (offsetY >= adaptiveDistanceThreshold) {
    return true;
  }

  if (
    Number.isFinite(velocityY) &&
    velocityY >= flickVelocityPxPerMs &&
    offsetY >= minFlickDistancePx
  ) {
    return true;
  }

  return false;
}

/**
 * Compute exit translateY distance so the sheet glides fully off-screen smoothly.
 */
export function computeSheetDismissTargetY(sheetHeight: number, viewportHeight = 844): number {
  const safeSheet = Number.isFinite(sheetHeight) && sheetHeight > 0 ? sheetHeight : 420;
  const safeViewport = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 844;
  return Math.min(safeViewport, Math.max(280, Math.round(safeSheet + 40)));
}
