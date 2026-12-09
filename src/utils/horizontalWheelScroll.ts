export interface HorizontalWheelScrollInput {
  deltaX: number;
  deltaY: number;
  scrollLeft: number;
  scrollWidth: number;
  clientWidth: number;
  /** Multiplier for vertical wheel-to-horizontal scroll responsiveness */
  multiplier?: number;
}

export interface HorizontalWheelScrollOutput {
  shouldPreventDefault: boolean;
  nextScrollLeft: number;
}

/**
 * Pure mouse-wheel -> horizontal scroll calculator for chip bars (Up Next filters,
 * Home categories, Channel tabs) on desktop & iPad browsers.
 * Converts vertical wheel (deltaY) into smooth horizontal scrolling whenever the
 * strip overflows horizontally, without hijacking scrolling if the strip fits.
 */
export function computeHorizontalWheelScroll(
  input: HorizontalWheelScrollInput
): HorizontalWheelScrollOutput {
  const { deltaX, deltaY, scrollLeft, scrollWidth, clientWidth, multiplier = 1 } = input;
  const maxScroll = Math.max(0, scrollWidth - clientWidth);
  if (maxScroll <= 1) {
    return { shouldPreventDefault: false, nextScrollLeft: 0 };
  }

  // Prefer explicit horizontal trackpad delta if stronger; otherwise translate vertical wheel deltaY
  const primaryDelta = Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY * multiplier;
  if (!Number.isFinite(primaryDelta) || primaryDelta === 0) {
    return { shouldPreventDefault: false, nextScrollLeft: scrollLeft };
  }

  const nextScrollLeft = Math.max(0, Math.min(maxScroll, scrollLeft + primaryDelta));
  return {
    shouldPreventDefault: true,
    nextScrollLeft,
  };
}

export interface HorizontalScrollEdges {
  canScrollLeft: boolean;
  canScrollRight: boolean;
}

/**
 * Pure overflow-edge detector for showing/hiding `<` and `>` scroll chevrons on chip strips.
 */
export function computeHorizontalScrollEdges(input: {
  scrollLeft: number;
  scrollWidth: number;
  clientWidth: number;
  epsilonPx?: number;
}): HorizontalScrollEdges {
  const { scrollLeft, scrollWidth, clientWidth, epsilonPx = 2 } = input;
  const maxScroll = Math.max(0, scrollWidth - clientWidth);
  if (maxScroll <= epsilonPx) {
    return { canScrollLeft: false, canScrollRight: false };
  }
  return {
    canScrollLeft: scrollLeft > epsilonPx,
    canScrollRight: scrollLeft < maxScroll - epsilonPx,
  };
}
