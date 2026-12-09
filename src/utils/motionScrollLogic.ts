/**
 * Pure directional scroll-reveal & video-minimize choreography math for OmniTube.
 * Decoupled from DOM/React so every threshold and timing rule is deterministic and unit-tested.
 */

export type ScrollRevealOrigin = 'from-bottom' | 'from-top' | 'none';

export interface ScrollRevealInput {
  /** Whether the element is currently intersecting the scroll viewport */
  isIntersecting: boolean;
  /** Element's boundingClientRect().top relative to the scroll root top */
  relativeTop: number;
  /** Element's boundingClientRect().bottom relative to the scroll root top */
  relativeBottom: number;
  /** Scroll root visible height in px */
  rootHeight: number;
  /** Previous visibility state */
  wasVisible: boolean;
  /** Previous off-screen resting side */
  previousOrigin: ScrollRevealOrigin;
  /** Enable bidirectional re-reveal when scrolling back up or down */
  bidirectional?: boolean;
}

export interface ScrollRevealState {
  visible: boolean;
  /** Where the element glides in from ('from-bottom' when scrolling down, 'from-top' when scrolling up) */
  origin: ScrollRevealOrigin;
}

/**
 * Determines visibility and directional entry origin as elements enter and leave the viewport.
 * - Entering from below (scrolling down): glides softly upward ('from-bottom').
 * - Entering from above (scrolling up): glides softly downward ('from-top').
 * - Leaving completely past the viewport edges (with a small hysteresis buffer):
 *   re-arms on the exited edge so scrolling back replays a subtle, crisp directional reveal
 *   without flickering near the viewport boundary.
 */
export function resolveDirectionalScrollReveal(input: ScrollRevealInput): ScrollRevealState {
  const {
    isIntersecting,
    relativeTop,
    relativeBottom,
    rootHeight,
    wasVisible,
    previousOrigin,
    bidirectional = true,
  } = input;

  if (isIntersecting) {
    if (wasVisible) {
      return { visible: true, origin: previousOrigin };
    }
    const mid = (relativeTop + relativeBottom) / 2;
    const enteringFromTop = mid < rootHeight * 0.42;
    return {
      visible: true,
      origin:
        previousOrigin !== 'none'
          ? previousOrigin
          : enteringFromTop
          ? 'from-top'
          : 'from-bottom',
    };
  }

  // Not intersecting
  if (!bidirectional) {
    return {
      visible: wasVisible,
      origin: wasVisible ? previousOrigin : 'from-bottom',
    };
  }

  // Hysteresis margin prevents edge flicker when barely scrolled out
  const rearmBufferPx = 28;
  if (relativeBottom < -rearmBufferPx) {
    // Exited off the top -> next time user scrolls UP, it will enter smoothly from top
    return { visible: false, origin: 'from-top' };
  }
  if (relativeTop > rootHeight + rearmBufferPx) {
    // Exited off the bottom -> next time user scrolls DOWN, it will enter smoothly from bottom
    return { visible: false, origin: 'from-bottom' };
  }

  // Still inside edge hysteresis buffer -> keep current state stable
  return { visible: wasVisible, origin: previousOrigin };
}

/**
 * Caps staggered entrance delay so rapidly scrolling through long feeds stays snappy.
 */
export function computeScrollStaggerMs(
  index: number,
  maxItemsInWave = 4,
  stepMs = 36
): number {
  if (!Number.isFinite(index) || index <= 0) return 0;
  const clamped = Math.min(Math.floor(index) % Math.max(1, maxItemsInWave), maxItemsInWave - 1);
  return clamped * Math.max(0, stepMs);
}

export interface MinimizeChoreographyTiming {
  /** Pre-detach shrink/glide duration on Watch video before switching to MiniPlayer */
  detachDurationMs: number;
  /** Floating MiniPlayer glide-in landing duration */
  miniGlideDurationMs: number;
  /** Total smooth choreography duration */
  totalDurationMs: number;
}

/**
 * Returns unhurried, graceful timing for minimizing Watch video into the floating MiniPlayer.
 * Arrow-button minimize uses a gentle two-stage glide (~1.06s total) so it never snaps abruptly.
 */
export function computeMinimizeChoreographyTiming(opts: {
  source: 'arrow' | 'drag';
  reducedMotion?: boolean;
}): MinimizeChoreographyTiming {
  if (opts.reducedMotion) {
    return {
      detachDurationMs: 0,
      miniGlideDurationMs: 0,
      totalDurationMs: 0,
    };
  }
  if (opts.source === 'arrow') {
    const detachDurationMs = 440;
    const miniGlideDurationMs = 780;
    return {
      detachDurationMs,
      miniGlideDurationMs,
      totalDurationMs: detachDurationMs + miniGlideDurationMs,
    };
  }
  // Drag release already moved the video partway down, so finish with a calm landing glide
  return {
    detachDurationMs: 0,
    miniGlideDurationMs: 760,
    totalDurationMs: 760,
  };
}
