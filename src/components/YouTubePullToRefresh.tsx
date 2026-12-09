import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  DEFAULT_PULL_REFRESH_CONFIG,
  PullRefreshConfig,
  PullRefreshPhase,
  applyPullResistance,
  computePullIndicatorVisuals,
  evaluatePullStart,
  shouldTriggerRefreshOnRelease,
} from '../utils/pullToRefreshPhysics';

export interface UseYouTubePullToRefreshOptions {
  containerRef: React.RefObject<HTMLDivElement | null>;
  enabled: boolean;
  onRefresh: () => Promise<void> | void;
  config?: PullRefreshConfig;
}

export interface PullToRefreshState {
  phase: PullRefreshPhase;
  pullPx: number;
  isPulling: boolean;
  isRefreshing: boolean;
}

/**
 * Native YouTube-style pull-to-refresh hook bound to a scrollable container.
 * - Uses non-passive touch listeners so mobile browsers (Brave/Chrome/Safari) don't hijack
 *   vertical pulls at scrollTop === 0.
 * - Also supports pointer/mouse vertical drag from the top of the Home feed for desktop testing.
 * - Ignores horizontal carousel swipes and normal button taps cleanly.
 */
export function useYouTubePullToRefresh({
  containerRef,
  enabled,
  onRefresh,
  config = DEFAULT_PULL_REFRESH_CONFIG,
}: UseYouTubePullToRefreshOptions): PullToRefreshState {
  const [phase, setPhase] = useState<PullRefreshPhase>('idle');
  const [pullPx, setPullPx] = useState(0);

  const phaseRef = useRef<PullRefreshPhase>('idle');
  const pullPxRef = useRef(0);
  const enabledRef = useRef(enabled);
  const onRefreshRef = useRef(onRefresh);
  const configRef = useRef(config);
  const settleTimerRef = useRef<number | null>(null);
  const hasHapticFiredRef = useRef(false);

  enabledRef.current = enabled;
  onRefreshRef.current = onRefresh;
  configRef.current = config;

  const updatePhase = useCallback((next: PullRefreshPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const updatePull = useCallback((nextPx: number) => {
    pullPxRef.current = nextPx;
    setPullPx(nextPx);
  }, []);

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  const triggerRefresh = useCallback(async () => {
    clearSettleTimer();
    updatePhase('refreshing');
    updatePull(configRef.current.refreshRestPx);
    const startedAt = Date.now();

    try {
      await Promise.resolve(onRefreshRef.current());
    } finally {
      // Ensure the circular refresh spinner is visible long enough to feel smooth & deliberate
      const elapsed = Date.now() - startedAt;
      const minSpinMs = 480;
      const remaining = Math.max(0, minSpinMs - elapsed);
      settleTimerRef.current = window.setTimeout(() => {
        updatePhase('settling');
        updatePull(0);
        settleTimerRef.current = window.setTimeout(() => {
          updatePhase('idle');
        }, 220);
      }, remaining);
    }
  }, [clearSettleTimer, updatePhase, updatePull]);

  useEffect(() => {
    if (!enabled && phaseRef.current !== 'refreshing') {
      clearSettleTimer();
      updatePhase('idle');
      updatePull(0);
    }
  }, [enabled, clearSettleTimer, updatePhase, updatePull]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let tracking = false;
    let engaged = false;
    let activeInputKind: 'touch' | 'mouse' | null = null;
    let startX = 0;
    let startY = 0;
    let startScrollTop = 0;

    const resetGesture = () => {
      tracking = false;
      engaged = false;
      activeInputKind = null;
      hasHapticFiredRef.current = false;
    };

    const isInsideExcludedElement = (target: EventTarget | null): boolean => {
      const node = target as HTMLElement | null;
      if (!node || typeof node.closest !== 'function') return false;
      // Never hijack drags starting inside inputs, textareas, dialogs, or horizontal scroll strips
      if (node.closest('input, textarea, select, [role="dialog"], [data-wheel-scroll-x="true"]')) {
        return true;
      }
      return false;
    };

    const beginTracking = (
      kind: 'touch' | 'mouse',
      clientX: number,
      clientY: number,
      target: EventTarget | null
    ) => {
      if (!enabledRef.current) return;
      if (phaseRef.current === 'refreshing') return;
      if (el.scrollTop > 2) return;
      if (isInsideExcludedElement(target)) return;

      clearSettleTimer();
      tracking = true;
      engaged = false;
      activeInputKind = kind;
      startX = clientX;
      startY = clientY;
      startScrollTop = el.scrollTop;
      hasHapticFiredRef.current = false;
    };

    const moveTracking = (
      kind: 'touch' | 'mouse',
      clientX: number,
      clientY: number,
      preventDefault: () => void
    ) => {
      if (!tracking || activeInputKind !== kind) return;
      if (!enabledRef.current || phaseRef.current === 'refreshing') {
        resetGesture();
        return;
      }

      const dx = clientX - startX;
      const dy = clientY - startY;

      if (!engaged) {
        const decision = evaluatePullStart(
          {
            scrollTop: Math.max(startScrollTop, el.scrollTop),
            deltaX: dx,
            deltaY: dy,
            isRefreshing: false,
            isDisabled: !enabledRef.current,
          },
          configRef.current
        );
        if (decision === 'cancel') {
          resetGesture();
          return;
        }
        if (decision === 'wait') {
          return;
        }
        engaged = true;
        updatePhase('pulling');
      }

      // Actively pulling downward from top of Home feed
      if (dy <= 0) {
        updatePull(0);
        return;
      }

      preventDefault();
      const damped = applyPullResistance(dy, configRef.current);
      updatePull(damped);

      if (
        !hasHapticFiredRef.current &&
        shouldTriggerRefreshOnRelease(damped, configRef.current)
      ) {
        hasHapticFiredRef.current = true;
        try {
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(10);
          }
        } catch {}
      }
    };

    const suppressNextClick = () => {
      const handler = (ev: MouseEvent) => {
        ev.preventDefault();
        ev.stopPropagation();
      };
      window.addEventListener('click', handler, { capture: true, once: true });
      window.setTimeout(() => {
        window.removeEventListener('click', handler, { capture: true });
      }, 180);
    };

    const endTracking = (kind: 'touch' | 'mouse') => {
      if (!tracking || activeInputKind !== kind) return;
      const wasEngaged = engaged;
      const finalPull = pullPxRef.current;
      resetGesture();

      if (!wasEngaged) return;
      if (kind === 'mouse') {
        suppressNextClick();
      }

      if (shouldTriggerRefreshOnRelease(finalPull, configRef.current)) {
        void triggerRefresh();
      } else {
        updatePhase('settling');
        updatePull(0);
        settleTimerRef.current = window.setTimeout(() => {
          if (phaseRef.current === 'settling') {
            updatePhase('idle');
          }
        }, 200);
      }
    };

    // Touch events (primary path on Mobile Brave/Chrome/Safari)
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      beginTracking('touch', t.clientX, t.clientY, e.target);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      moveTracking('touch', t.clientX, t.clientY, () => {
        if (e.cancelable) e.preventDefault();
      });
    };

    const onTouchEnd = () => endTracking('touch');

    // Mouse drag support from top of Home feed (allows desktop & automated pull testing cleanly)
    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      beginTracking('mouse', e.clientX, e.clientY, e.target);
    };

    const onMouseMove = (e: MouseEvent) => {
      if (activeInputKind !== 'mouse') return;
      if ((e.buttons & 1) === 0) {
        endTracking('mouse');
        return;
      }
      moveTracking('mouse', e.clientX, e.clientY, () => {
        e.preventDefault();
      });
    };

    const onMouseUp = () => endTracking('mouse');

    // Prevent HTML5 native thumbnail image drag from hijacking vertical mouse pull-to-refresh
    const onDragStart = (e: DragEvent) => {
      if (tracking && activeInputKind === 'mouse') {
        e.preventDefault();
      }
    };

    const onWindowBlur = () => {
      if (tracking && activeInputKind) {
        endTracking(activeInputKind);
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });

    el.addEventListener('mousedown', onMouseDown);
    el.addEventListener('dragstart', onDragStart);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('blur', onWindowBlur);

    return () => {
      clearSettleTimer();
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);

      el.removeEventListener('mousedown', onMouseDown);
      el.removeEventListener('dragstart', onDragStart);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [containerRef, clearSettleTimer, triggerRefresh, updatePhase, updatePull]);

  return {
    phase,
    pullPx,
    isPulling: phase === 'pulling',
    isRefreshing: phase === 'refreshing',
  };
}

interface YouTubePullToRefreshIndicatorProps {
  phase: PullRefreshPhase;
  pullPx: number;
  topOffsetClassName?: string;
  config?: PullRefreshConfig;
  ariaLabel?: string;
}

/**
 * Floating dark circular refresh indicator styled directly after YouTube Mobile's
 * pull-to-refresh disc: matte charcoal circle (#1a1a1d), subtle 1px border, soft shadow,
 * and crisp white circular refresh arrow that rotates as you pull and spins while loading.
 */
export const YouTubePullToRefreshIndicator: React.FC<YouTubePullToRefreshIndicatorProps> = ({
  phase,
  pullPx,
  topOffsetClassName = 'top-[76px] md:top-0',
  config = DEFAULT_PULL_REFRESH_CONFIG,
  ariaLabel = 'Đang làm mới video',
}) => {
  const visuals = computePullIndicatorVisuals(phase, pullPx, config);
  const isAnimating = phase !== 'pulling';

  return (
    <div
      data-testid="yt-pull-refresh-indicator"
      data-phase={phase}
      data-ready={visuals.isReady ? 'true' : 'false'}
      aria-live="polite"
      aria-label={visuals.isSpinning ? ariaLabel : undefined}
      className={`pointer-events-none sticky ${topOffsetClassName} h-0 z-30 flex justify-center overflow-visible`}
    >
      <div
        style={{
          transform: `translate3d(0, ${visuals.translateY}px, 0) scale(${visuals.scale})`,
          opacity: visuals.opacity,
          transition: isAnimating
            ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease-out'
            : 'none',
        }}
        className={`w-[42px] h-[42px] rounded-full bg-[#1a1a1d]/95 backdrop-blur-md border flex items-center justify-center shadow-[0_8px_24px_rgba(0,0,0,0.62)] ${
          visuals.isReady || visuals.isSpinning
            ? 'border-white/[0.18]'
            : 'border-white/[0.1]'
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          style={
            visuals.isSpinning
              ? undefined
              : {
                  transform: `rotate(${visuals.rotationDeg}deg)`,
                }
          }
          className={`w-[22px] h-[22px] text-white ${
            visuals.isSpinning ? 'animate-spin' : ''
          }`}
          fill="none"
        >
          {/* Authentic YouTube / Material circular refresh arrow */}
          <path
            d="M17.65 6.35A7.95 7.95 0 0 0 12 4a8 8 0 1 0 7.75 10h-2.1A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13.5 10.5H20V4l-2.35 2.35Z"
            fill="currentColor"
          />
        </svg>
      </div>
    </div>
  );
};
