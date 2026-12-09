import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  computeSheetDismissTargetY,
  computeSheetDragOffset,
  computeSheetDragOpacity,
  computeSwipeVelocity,
  evaluateSheetDismissDecision,
  shouldCaptureVerticalDrag,
  type SwipeSample,
} from '../utils/sheetSwipePhysics';

const INTERACTIVE_SELECTOR =
  'button, a, input, textarea, select, label, [role="button"], [role="switch"], [data-no-sheet-drag="true"]';

const DISMISS_DURATION_MS = 195;

export interface UseSwipeDownSheetOptions {
  enabled?: boolean;
  onClose: () => void;
  maxUpwardResistance?: number;
}

export interface UseSwipeDownSheetResult<T extends HTMLElement = HTMLDivElement> {
  sheetRef: React.RefObject<T | null>;
  isDragging: boolean;
  isDismissing: boolean;
  offsetY: number;
  sheetStyle: React.CSSProperties | undefined;
  dragHandleProps: {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => void;
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => void;
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => void;
    onPointerCancel: (e: React.PointerEvent<HTMLElement>) => void;
  };
  /**
   * Attach to a sheet header bar right below the grab handle so users can also
   * pull down naturally from non-interactive title whitespace while keeping
   * buttons (like X, switches, inputs) 100% responsive.
   */
  dragHeaderProps: {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => void;
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => void;
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => void;
    onPointerCancel: (e: React.PointerEvent<HTMLElement>) => void;
  };
}

export function useSwipeDownSheet<T extends HTMLElement = HTMLDivElement>({
  enabled = true,
  onClose,
  maxUpwardResistance = 0,
}: UseSwipeDownSheetOptions): UseSwipeDownSheetResult<T> {
  const sheetRef = useRef<T | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [offsetY, setOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isDismissing, setIsDismissing] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);

  const activePointerIdRef = useRef<number | null>(null);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const axisLockRef = useRef<'vertical' | 'horizontal' | 'undecided'>('undecided');
  const samplesRef = useRef<SwipeSample[]>([]);
  const latestOffsetRef = useRef(0);
  const dismissedRef = useRef(false);
  const dismissTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
    };
  }, []);

  // Reset gesture state if disabled externally
  useEffect(() => {
    if (!enabled) {
      activePointerIdRef.current = null;
      axisLockRef.current = 'undecided';
      latestOffsetRef.current = 0;
      dismissedRef.current = false;
      setOffsetY(0);
      setIsDragging(false);
      setIsDismissing(false);
    }
  }, [enabled]);

  const startDrag = useCallback(
    (e: React.PointerEvent<HTMLElement>, allowInteractiveFilter: boolean) => {
      if (!enabled || dismissedRef.current || isDismissing) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (activePointerIdRef.current !== null) return;

      if (allowInteractiveFilter) {
        const target = e.target as HTMLElement | null;
        if (target?.closest(INTERACTIVE_SELECTOR)) {
          return;
        }
      }

      activePointerIdRef.current = e.pointerId;
      startXRef.current = e.clientX;
      startYRef.current = e.clientY;
      axisLockRef.current = 'undecided';
      latestOffsetRef.current = 0;
      samplesRef.current = [{ y: e.clientY, t: performance.now() }];

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors on synthetic/unsupported targets
      }
    },
    [enabled, isDismissing]
  );

  const moveDrag = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!enabled || activePointerIdRef.current !== e.pointerId || dismissedRef.current) {
        return;
      }

      const dx = e.clientX - startXRef.current;
      const dy = e.clientY - startYRef.current;

      if (axisLockRef.current === 'undecided') {
        const decision = shouldCaptureVerticalDrag(dx, dy, 5);
        if (decision === 'undecided') return;
        axisLockRef.current = decision;
        if (decision === 'horizontal') {
          activePointerIdRef.current = null;
          try {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          } catch {
            // ignore
          }
          return;
        }
        setIsDragging(true);
        setHasInteracted(true);
      }

      if (axisLockRef.current !== 'vertical') return;

      const now = performance.now();
      const samples = samplesRef.current;
      samples.push({ y: e.clientY, t: now });
      if (samples.length > 10) {
        samples.splice(0, samples.length - 10);
      }

      const nextOffset = computeSheetDragOffset(dy, { maxUpwardResistance });
      latestOffsetRef.current = nextOffset;
      setOffsetY(nextOffset);
    },
    [enabled, maxUpwardResistance]
  );

  const finishDrag = useCallback(
    (e: React.PointerEvent<HTMLElement>, cancelled: boolean) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      activePointerIdRef.current = null;

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }

      const wasVertical = axisLockRef.current === 'vertical';
      axisLockRef.current = 'undecided';

      if (!wasVertical) {
        setIsDragging(false);
        return;
      }

      const sheetHeight = sheetRef.current?.getBoundingClientRect().height || 420;
      const velocityY = computeSwipeVelocity(samplesRef.current);
      const finalOffset = latestOffsetRef.current;

      setIsDragging(false);

      if (
        !cancelled &&
        evaluateSheetDismissDecision({
          offsetY: finalOffset,
          velocityY,
          sheetHeight,
        })
      ) {
        dismissedRef.current = true;
        setIsDismissing(true);
        const exitY = computeSheetDismissTargetY(sheetHeight, window.innerHeight);
        setOffsetY(exitY);
        dismissTimerRef.current = window.setTimeout(() => {
          dismissTimerRef.current = null;
          onCloseRef.current();
        }, DISMISS_DURATION_MS);
        return;
      }

      latestOffsetRef.current = 0;
      setOffsetY(0);
    },
    []
  );

  const onHandlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => startDrag(e, false),
    [startDrag]
  );
  const onHeaderPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => startDrag(e, true),
    [startDrag]
  );
  const onPointerUp = useCallback(
    (e: React.PointerEvent<HTMLElement>) => finishDrag(e, false),
    [finishDrag]
  );
  const onPointerCancel = useCallback(
    (e: React.PointerEvent<HTMLElement>) => finishDrag(e, true),
    [finishDrag]
  );

  const sheetHeight = sheetRef.current?.getBoundingClientRect().height || 420;
  const activeOpacity = isDismissing
    ? 0
    : isDragging
    ? computeSheetDragOpacity(offsetY, sheetHeight)
    : 1;

  // Important: once interacted, force animation: 'none' so CSS fill-mode: both
  // on .yt-sheet-rise never overrides inline translate3d or replays on snap-back.
  const sheetStyle: React.CSSProperties | undefined =
    enabled && (hasInteracted || isDragging || isDismissing || offsetY !== 0)
      ? {
          animation: 'none',
          transform: `translate3d(0, ${offsetY}px, 0)`,
          opacity: activeOpacity,
          transition: isDragging
            ? 'none'
            : isDismissing
            ? `transform ${DISMISS_DURATION_MS + 15}ms cubic-bezier(0.32, 0.72, 0, 1), opacity ${DISMISS_DURATION_MS}ms ease-out`
            : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out',
          willChange: isDragging || isDismissing ? 'transform, opacity' : undefined,
        }
      : undefined;

  return {
    sheetRef,
    isDragging,
    isDismissing,
    offsetY,
    sheetStyle,
    dragHandleProps: {
      onPointerDown: onHandlePointerDown,
      onPointerMove: moveDrag,
      onPointerUp,
      onPointerCancel,
    },
    dragHeaderProps: {
      onPointerDown: onHeaderPointerDown,
      onPointerMove: moveDrag,
      onPointerUp,
      onPointerCancel,
    },
  };
}
