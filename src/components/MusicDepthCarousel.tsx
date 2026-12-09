import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  computeCarouselFocalAnchor,
  computeDepthCardStyle,
  computeEaseOutQuart,
  computeMomentumProjectedScroll,
  computeTargetScrollLeftForIndex,
  resolveNearestFocusedIndex,
  stepExponentialSmooth,
  type MusicDepthPreset,
} from '../utils/musicCarouselDepthPhysics';

interface CachedRailMetrics {
  railWidth: number;
  scrollWidth: number;
  maxScroll: number;
  centers: number[];
  stride: number;
  isCenteredMode: boolean;
}

interface UseMusicDepthCarouselOptions {
  itemCount: number;
  preset: MusicDepthPreset;
  resetKey?: string;
}

export interface UseMusicDepthCarouselReturn {
  railRef: React.RefObject<HTMLDivElement | null>;
  activeIndex: number;
  scrollEdges: { canLeft: boolean; canRight: boolean };
  isScrollable: boolean;
  isDragging: boolean;
  bindSlotRef: (index: number) => (el: HTMLElement | null) => void;
  bindInnerRef: (index: number) => (el: HTMLElement | null) => void;
  scrollToIndex: (index: number) => void;
  stepPrev: () => void;
  stepNext: () => void;
  railPointerHandlers: {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => void;
    onClickCapture: (e: React.MouseEvent<HTMLDivElement>) => void;
  };
}

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export function useMusicDepthCarousel({
  itemCount,
  preset,
  resetKey,
}: UseMusicDepthCarouselOptions): UseMusicDepthCarouselReturn {
  const railRef = useRef<HTMLDivElement | null>(null);
  const slotRefs = useRef<(HTMLElement | null)[]>([]);
  const innerRefs = useRef<(HTMLElement | null)[]>([]);
  const metricsRef = useRef<CachedRailMetrics | null>(null);

  // Visual smoothing & programmatic scroll glide refs (auto-sleep when settled -> 0% idle CPU)
  const rafIdRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);
  const smoothedScrollRef = useRef<number>(0);
  const scrollTweenRef = useRef<{
    startLeft: number;
    targetLeft: number;
    startTime: number;
    durationMs: number;
  } | null>(null);

  const activeIndexRef = useRef<number>(0);
  const scrollEdgesRef = useRef<{ canLeft: boolean; canRight: boolean }>({
    canLeft: false,
    canRight: itemCount > 1,
  });
  const isScrollableRef = useRef<boolean>(itemCount > 1);
  const suppressClickUntilRef = useRef<number>(0);
  const isDraggingRef = useRef<boolean>(false);

  const [activeIndex, setActiveIndex] = useState(0);
  const [scrollEdges, setScrollEdges] = useState({
    canLeft: false,
    canRight: itemCount > 1,
  });
  const [isScrollable, setIsScrollable] = useState(itemCount > 1);
  const [isDragging, setIsDragging] = useState(false);

  const bindSlotRef = useCallback(
    (index: number) => (el: HTMLElement | null) => {
      slotRefs.current[index] = el;
    },
    []
  );

  const bindInnerRef = useCallback(
    (index: number) => (el: HTMLElement | null) => {
      innerRefs.current[index] = el;
    },
    []
  );

  /**
   * Measure rail geometry ONCE on mount/resize/itemCount change so scroll frames NEVER
   * trigger forced synchronous layout reflows (`offsetLeft` / `offsetWidth`).
   */
  const refreshMetrics = useCallback((): CachedRailMetrics | null => {
    const rail = railRef.current;
    if (!rail || itemCount <= 0) {
      metricsRef.current = null;
      return null;
    }

    const railWidth = rail.clientWidth;
    if (railWidth <= 0) {
      metricsRef.current = null;
      return null;
    }

    const scrollWidth = rail.scrollWidth;
    const maxScroll = Math.max(0, scrollWidth - railWidth);
    const centers: number[] = [];
    for (let i = 0; i < itemCount; i++) {
      const slot = slotRefs.current[i];
      if (!slot) continue;
      centers.push(slot.offsetLeft + slot.offsetWidth * 0.5);
    }

    let stride = 280;
    if (centers.length >= 2) {
      stride = Math.max(120, Math.abs(centers[1] - centers[0]));
    } else if (slotRefs.current[0]) {
      stride = Math.max(160, slotRefs.current[0].offsetWidth + 16);
    }

    const metrics: CachedRailMetrics = {
      railWidth,
      scrollWidth,
      maxScroll,
      centers,
      stride,
      isCenteredMode: typeof window !== 'undefined' ? window.innerWidth < 640 : false,
    };
    metricsRef.current = metrics;
    return metrics;
  }, [itemCount]);

  /**
   * Paint GPU-composited card transforms, opacity & selective blur for a given `visualScroll`.
   * Performs ZERO DOM layout reads when cached metrics are valid.
   */
  const renderDepthForScroll = useCallback(
    (visualScroll: number, actualScroll: number) => {
      const metrics = metricsRef.current ?? refreshMetrics();
      if (!metrics || itemCount <= 0) return;

      const { railWidth, maxScroll, centers, stride, isCenteredMode } = metrics;
      const scrollable = maxScroll > 6;

      if (isScrollableRef.current !== scrollable) {
        isScrollableRef.current = scrollable;
        setIsScrollable(scrollable);
      }

      const canLeft = actualScroll > 8;
      const canRight = scrollable && actualScroll < maxScroll - 8;
      if (
        scrollEdgesRef.current.canLeft !== canLeft ||
        scrollEdgesRef.current.canRight !== canRight
      ) {
        scrollEdgesRef.current = { canLeft, canRight };
        setScrollEdges({ canLeft, canRight });
      }

      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      if (!scrollable || centers.length === 0) {
        for (let i = 0; i < itemCount; i++) {
          const slot = slotRefs.current[i];
          const inner = innerRefs.current[i];
          if (slot) slot.style.zIndex = '1';
          if (inner) {
            inner.style.transform = 'translate3d(0px, 0px, 0px) scale(1)';
            inner.style.opacity = '1';
            inner.style.filter = 'none';
            inner.dataset.depthFocused = 'true';
            inner.dataset.depthPassed = 'false';
            inner.dataset.depthScale = '1';
            inner.dataset.depthBlur = '0';
          }
        }
        if (activeIndexRef.current !== 0) {
          activeIndexRef.current = 0;
          setActiveIndex(0);
        }
        return;
      }

      const focalX = computeCarouselFocalAnchor({
        scrollLeft: visualScroll,
        maxScroll,
        railWidth,
        firstCardCenter: centers[0],
        lastCardCenter: centers[centers.length - 1],
        isCenteredMode,
      });

      let bestIdx = 0;
      let bestAbsDist = Infinity;

      for (let i = 0; i < itemCount; i++) {
        const slot = slotRefs.current[i];
        const inner = innerRefs.current[i];
        const center = centers[i];
        if (center === undefined) continue;

        const signedDist = (center - visualScroll - focalX) / stride;
        const absDist = Math.abs(signedDist);
        if (absDist < bestAbsDist) {
          bestAbsDist = absDist;
          bestIdx = i;
        }

        const visual = computeDepthCardStyle(signedDist, preset, reducedMotion);

        if (slot) {
          slot.style.zIndex = String(visual.zIndex);
        }
        if (inner) {
          inner.style.transform = reducedMotion
            ? `translate3d(0px, 0px, 0px) scale(${visual.scale})`
            : `perspective(1100px) translate3d(0px, ${visual.translateY}px, 0px) scale(${visual.scale}) rotateY(${visual.rotateYDeg}deg)`;
          inner.style.opacity = String(visual.opacity);
          // Focused cards use filter: none for zero GPU filter pass overhead & razor-sharp art
          if (visual.blurPx > 0.08) {
            inner.style.filter =
              visual.saturate < 0.995
                ? `blur(${visual.blurPx}px) saturate(${visual.saturate})`
                : `blur(${visual.blurPx}px)`;
          } else if (visual.saturate < 0.995) {
            inner.style.filter = `saturate(${visual.saturate})`;
          } else {
            inner.style.filter = 'none';
          }
          inner.dataset.depthFocused = visual.isFocused ? 'true' : 'false';
          inner.dataset.depthPassed = visual.isPassed ? 'true' : 'false';
          inner.dataset.depthScale = String(visual.scale);
          inner.dataset.depthBlur = String(visual.blurPx);
        }
      }

      if (activeIndexRef.current !== bestIdx) {
        activeIndexRef.current = bestIdx;
        setActiveIndex(bestIdx);
      }
    },
    [itemCount, preset, refreshMetrics]
  );

  const stopLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    lastFrameTimeRef.current = 0;
  }, []);

  /**
   * Unified 60/120fps animation pump:
   * 1. Drives any active quartic ease-out programmatic scroll glide (`scrollTweenRef`).
   * 2. Exponentially smooths card depth visuals toward `rail.scrollLeft` so even discrete
   *    mouse-wheel or instant jumps feel like liquid silk.
   * 3. Automatically goes to sleep once settled (`0%` idle CPU).
   */
  const pumpFrame = useCallback(
    (now: number) => {
      rafIdRef.current = null;
      const rail = railRef.current;
      if (!rail) return;

      const dtMs =
        lastFrameTimeRef.current > 0 ? Math.min(48, Math.max(1, now - lastFrameTimeRef.current)) : 16.67;
      lastFrameTimeRef.current = now;

      let needsNextFrame = false;

      // 1) Programmatic quartic ease-out scroll glide (chevrons, pagination dots, drag momentum settle)
      const tween = scrollTweenRef.current;
      if (tween) {
        const elapsed = now - tween.startTime;
        const progress = Math.min(1, Math.max(0, elapsed / tween.durationMs));
        const eased = computeEaseOutQuart(progress);
        const nextScrollLeft = tween.startLeft + (tween.targetLeft - tween.startLeft) * eased;
        rail.scrollLeft = nextScrollLeft;
        if (progress >= 1) {
          rail.scrollLeft = tween.targetLeft;
          scrollTweenRef.current = null;
        } else {
          needsNextFrame = true;
        }
      }

      // 2) Smooth depth chase (tighter lambda during drag/native touch so 1:1 feel with zero lag)
      const targetScroll = rail.scrollLeft;
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      if (reducedMotion || isDraggingRef.current) {
        smoothedScrollRef.current = targetScroll;
      } else {
        const step = stepExponentialSmooth(smoothedScrollRef.current, targetScroll, dtMs, 24, 0.08);
        smoothedScrollRef.current = step.value;
        if (!step.settled) {
          needsNextFrame = true;
        }
      }

      renderDepthForScroll(smoothedScrollRef.current, targetScroll);

      if (needsNextFrame) {
        rafIdRef.current = window.requestAnimationFrame(pumpFrame);
      } else {
        lastFrameTimeRef.current = 0;
      }
    },
    [renderDepthForScroll]
  );

  const kickLoop = useCallback(() => {
    if (rafIdRef.current !== null) return;
    rafIdRef.current = window.requestAnimationFrame(pumpFrame);
  }, [pumpFrame]);

  /**
   * Synchronously measure and paint initial depth transforms before first browser paint
   * so cards NEVER flash flat at scale(1) then snap to depth-focus 120ms later.
   */
  useIsomorphicLayoutEffect(() => {
    slotRefs.current.length = itemCount;
    innerRefs.current.length = itemCount;
    scrollTweenRef.current = null;
    const rail = railRef.current;
    if (rail && resetKey !== undefined) {
      rail.scrollLeft = 0;
    }
    const initialScroll = rail ? rail.scrollLeft : 0;
    smoothedScrollRef.current = initialScroll;
    refreshMetrics();
    renderDepthForScroll(initialScroll, initialScroll);
  }, [itemCount, resetKey, refreshMetrics, renderDepthForScroll]);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;

    const onScroll = () => {
      kickLoop();
    };

    // Cancel programmatic glide immediately if user touches or scrolls manually
    const cancelProgrammaticGlide = () => {
      if (scrollTweenRef.current) {
        scrollTweenRef.current = null;
      }
    };

    // Allow Shift+Wheel for desktop horizontal carousel scrolling WITHOUT ever hijacking vertical page scroll
    const onWheel = (e: WheelEvent) => {
      cancelProgrammaticGlide();
      if (e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        const metrics = metricsRef.current ?? refreshMetrics();
        if (!metrics || metrics.maxScroll <= 6) return;
        const next = Math.min(metrics.maxScroll, Math.max(0, rail.scrollLeft + e.deltaY));
        if (Math.abs(next - rail.scrollLeft) > 0.5) {
          e.preventDefault();
          rail.scrollLeft = next;
          kickLoop();
        }
      }
    };

    const onResize = () => {
      refreshMetrics();
      const s = rail.scrollLeft;
      smoothedScrollRef.current = s;
      renderDepthForScroll(s, s);
    };

    rail.addEventListener('scroll', onScroll, { passive: true });
    rail.addEventListener('touchstart', cancelProgrammaticGlide, { passive: true });
    rail.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('resize', onResize, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        refreshMetrics();
        const s = rail.scrollLeft;
        renderDepthForScroll(smoothedScrollRef.current, s);
      });
      ro.observe(rail);
    }

    // Re-sync once after fonts/images settle in case container width adjusted slightly
    const settleTimer = window.setTimeout(() => {
      refreshMetrics();
      const s = rail.scrollLeft;
      smoothedScrollRef.current = s;
      renderDepthForScroll(s, s);
    }, 180);

    return () => {
      window.clearTimeout(settleTimer);
      rail.removeEventListener('scroll', onScroll);
      rail.removeEventListener('touchstart', cancelProgrammaticGlide);
      rail.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
      scrollTweenRef.current = null;
      stopLoop();
    };
  }, [kickLoop, refreshMetrics, renderDepthForScroll, stopLoop]);

  const animateScrollTo = useCallback(
    (targetLeft: number, durationMs = 380) => {
      const rail = railRef.current;
      if (!rail) return;
      const metrics = metricsRef.current ?? refreshMetrics();
      const maxScroll = metrics ? metrics.maxScroll : Math.max(0, rail.scrollWidth - rail.clientWidth);
      const clampedTarget = Math.min(maxScroll, Math.max(0, targetLeft));
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      if (reducedMotion || Math.abs(clampedTarget - rail.scrollLeft) < 1) {
        scrollTweenRef.current = null;
        rail.scrollLeft = clampedTarget;
        smoothedScrollRef.current = clampedTarget;
        renderDepthForScroll(clampedTarget, clampedTarget);
        return;
      }

      scrollTweenRef.current = {
        startLeft: rail.scrollLeft,
        targetLeft: clampedTarget,
        startTime: performance.now(),
        durationMs,
      };
      kickLoop();
    },
    [kickLoop, refreshMetrics, renderDepthForScroll]
  );

  const scrollToIndex = useCallback(
    (index: number) => {
      const rail = railRef.current;
      if (!rail || itemCount <= 0) return;
      const metrics = refreshMetrics();
      if (!metrics || metrics.centers.length === 0) return;

      const targetLeft = computeTargetScrollLeftForIndex({
        targetIndex: index,
        cardCenters: metrics.centers,
        maxScroll: metrics.maxScroll,
        railWidth: metrics.railWidth,
        isCenteredMode: metrics.isCenteredMode,
      });

      animateScrollTo(targetLeft, 380);
    },
    [animateScrollTo, itemCount, refreshMetrics]
  );

  const stepPrev = useCallback(() => {
    const nextIdx = Math.max(0, activeIndexRef.current - 1);
    scrollToIndex(nextIdx);
  }, [scrollToIndex]);

  const stepNext = useCallback(() => {
    const nextIdx = Math.min(Math.max(0, itemCount - 1), activeIndexRef.current + 1);
    scrollToIndex(nextIdx);
  }, [itemCount, scrollToIndex]);

  // Smooth velocity-tracked desktop mouse drag-to-scroll with natural throw inertia
  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      const rail = railRef.current;
      if (!rail) return;
      const metrics = refreshMetrics();
      if (!metrics || metrics.maxScroll <= 6) return;

      scrollTweenRef.current = null;

      const startX = e.clientX;
      const startScrollLeft = rail.scrollLeft;
      let dragged = false;
      let prevSnap = '';
      let lastX = e.clientX;
      let lastTime = performance.now();
      let velocityPxPerMs = 0;

      const handleMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX;
        const now = performance.now();
        const dt = Math.max(1, now - lastTime);
        const stepDx = ev.clientX - lastX;
        // Exponentially averaged drag velocity (positive scrollLeft velocity when dragging left)
        const instVel = (-stepDx * 1.06) / dt;
        velocityPxPerMs = velocityPxPerMs * 0.55 + instVel * 0.45;
        lastX = ev.clientX;
        lastTime = now;

        if (!dragged && Math.abs(dx) > 6) {
          dragged = true;
          isDraggingRef.current = true;
          prevSnap = rail.style.scrollSnapType;
          rail.style.scrollSnapType = 'none';
          setIsDragging(true);
        }
        if (dragged) {
          ev.preventDefault();
          const nextLeft = Math.min(
            metrics.maxScroll,
            Math.max(0, startScrollLeft - dx * 1.06)
          );
          rail.scrollLeft = nextLeft;
          smoothedScrollRef.current = nextLeft;
          renderDepthForScroll(nextLeft, nextLeft);
        }
      };

      const handleUp = () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
        window.removeEventListener('pointercancel', handleUp);
        if (dragged) {
          isDraggingRef.current = false;
          rail.style.scrollSnapType = prevSnap;
          setIsDragging(false);
          suppressClickUntilRef.current = Date.now() + 140;

          // Project natural throw momentum onto the nearest focal card and glide cleanly into place
          const fresh = refreshMetrics();
          if (fresh && fresh.centers.length > 0) {
            const idleMs = performance.now() - lastTime;
            const effectiveVel = idleMs > 90 ? 0 : velocityPxPerMs;
            const projectedScroll = computeMomentumProjectedScroll({
              scrollLeft: rail.scrollLeft,
              velocityPxPerMs: effectiveVel,
              maxScroll: fresh.maxScroll,
              projectionMs: 165,
            });
            const nearest = resolveNearestFocusedIndex({
              cardCenters: fresh.centers,
              scrollLeft: projectedScroll,
              maxScroll: fresh.maxScroll,
              railWidth: fresh.railWidth,
              isCenteredMode: fresh.isCenteredMode,
            });
            const targetLeft = computeTargetScrollLeftForIndex({
              targetIndex: nearest,
              cardCenters: fresh.centers,
              maxScroll: fresh.maxScroll,
              railWidth: fresh.railWidth,
              isCenteredMode: fresh.isCenteredMode,
            });
            animateScrollTo(targetLeft, 410);
          }
        }
      };

      window.addEventListener('pointermove', handleMove, { passive: false });
      window.addEventListener('pointerup', handleUp);
      window.addEventListener('pointercancel', handleUp);
    },
    [animateScrollTo, refreshMetrics, renderDepthForScroll]
  );

  const onClickCapture = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (Date.now() < suppressClickUntilRef.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, []);

  return {
    railRef,
    activeIndex,
    scrollEdges,
    isScrollable,
    isDragging,
    bindSlotRef,
    bindInnerRef,
    scrollToIndex,
    stepPrev,
    stepNext,
    railPointerHandlers: {
      onPointerDown,
      onClickCapture,
    },
  };
}

interface MusicCarouselPaginationProps {
  count: number;
  activeIndex: number;
  onSelect: (index: number) => void;
  ariaLabel: string;
  testId?: string;
}

export const MusicCarouselPagination: React.FC<MusicCarouselPaginationProps> = ({
  count,
  activeIndex,
  onSelect,
  ariaLabel,
  testId,
}) => {
  if (count <= 1) return null;

  return (
    <div
      data-testid={testId}
      className="flex items-center justify-between gap-3 pt-0.5 px-1 sm:px-0"
    >
      <div role="tablist" aria-label={ariaLabel} className="flex items-center gap-1.5">
        {Array.from({ length: count }).map((_, idx) => {
          const active = idx === activeIndex;
          return (
            <button
              key={idx}
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={`${idx + 1} / ${count}`}
              onClick={() => onSelect(idx)}
              className="py-1.5 px-0.5 flex items-center justify-center cursor-pointer group"
            >
              <span
                className={`block h-[3.5px] rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  active
                    ? 'w-6 bg-white shadow-[0_0_10px_rgba(255,255,255,0.35)]'
                    : 'w-1.5 bg-white/20 group-hover:bg-white/45'
                }`}
              />
            </button>
          );
        })}
      </div>

      <span className="font-mono text-[10.5px] text-zinc-500 tabular-nums tracking-[0.06em] select-none">
        {String(Math.min(activeIndex + 1, count)).padStart(2, '0')} / {String(count).padStart(2, '0')}
      </span>
    </div>
  );
};
