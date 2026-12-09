import React, { useEffect, useRef, useState } from 'react';
import {
  computeScrollStaggerMs,
  resolveDirectionalScrollReveal,
  ScrollRevealOrigin,
} from '../utils/motionScrollLogic';

interface WatchScrollRevealCardProps {
  children: React.ReactNode;
  /** Index inside the list/grid for subtle staggered micro-delay */
  index: number;
  /** Changes when the user switches filter chips or categories to replay a crisp glide */
  filterKey?: string;
  /** Optional scroll container element; auto-detects nearest overflow-y scroller when omitted */
  scrollRoot?: HTMLElement | null;
  /** Re-animate gently when scrolling BOTH down and back up (default: true) */
  bidirectional?: boolean;
  /** Number of leading cards visible immediately on mount without waiting for intersection */
  initialVisibleCount?: number;
  /** Optional custom test id */
  testId?: string;
  /** Optional wrapper classes */
  className?: string;
}

function findNearestScrollParent(el: HTMLElement | null): HTMLElement | null {
  let curr = el?.parentElement || null;
  while (curr && curr !== document.body && curr !== document.documentElement) {
    const style = window.getComputedStyle(curr);
    const overflowY = style.overflowY;
    if (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') {
      return curr;
    }
    curr = curr.parentElement;
  }
  return null;
}

/**
 * Bidirectional IntersectionObserver scroll-reveal wrapper used across OmniTube feeds,
 * search results, library lists, and Watch Up-Next cards.
 * - Scrolling down: cards rise softly from below (+16px).
 * - Scrolling up: cards glide softly down from above (-14px).
 * - Respects prefers-reduced-motion automatically.
 */
export const WatchScrollRevealCard: React.FC<WatchScrollRevealCardProps> = ({
  children,
  index,
  filterKey = 'all',
  scrollRoot = null,
  bidirectional = true,
  initialVisibleCount = 2,
  testId = 'yt-upnext-reveal-card',
  className = '',
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [revealState, setRevealState] = useState<{
    visible: boolean;
    origin: ScrollRevealOrigin;
  }>(() => ({
    visible: index < initialVisibleCount,
    origin: 'from-bottom',
  }));
  const stateRef = useRef(revealState);
  stateRef.current = revealState;

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setRevealState({ visible: true, origin: 'none' });
      return;
    }

    const node = hostRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setRevealState({ visible: true, origin: 'none' });
      return;
    }

    const resolvedRoot = scrollRoot || findNearestScrollParent(node);

    // Check immediate viewport visibility on mount / filter change so visible top cards glide cleanly
    const rootRect = resolvedRoot
      ? resolvedRoot.getBoundingClientRect()
      : { top: 0, height: window.innerHeight || 800 };
    const nodeRect = node.getBoundingClientRect();
    const relTop = nodeRect.top - rootRect.top;
    const relBottom = nodeRect.bottom - rootRect.top;
    const initiallyInView = relBottom > 0 && relTop < rootRect.height;

    if (initiallyInView) {
      // Brief frame reset on filter change so cards perform a subtle entrance
      setRevealState({ visible: false, origin: 'from-bottom' });
      const raf = window.requestAnimationFrame(() => {
        setRevealState({ visible: true, origin: 'from-bottom' });
      });
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            const rTop = entry.rootBounds ? entry.rootBounds.top : 0;
            const rHeight = entry.rootBounds
              ? entry.rootBounds.height
              : window.innerHeight || 800;
            const next = resolveDirectionalScrollReveal({
              isIntersecting: entry.isIntersecting,
              relativeTop: entry.boundingClientRect.top - rTop,
              relativeBottom: entry.boundingClientRect.bottom - rTop,
              rootHeight: rHeight,
              wasVisible: stateRef.current.visible,
              previousOrigin: stateRef.current.origin,
              bidirectional,
            });
            if (
              next.visible !== stateRef.current.visible ||
              next.origin !== stateRef.current.origin
            ) {
              setRevealState(next);
            }
          }
        },
        {
          root: resolvedRoot || null,
          rootMargin: '24px 0px 24px 0px',
          threshold: [0, 0.04],
        }
      );
      observer.observe(node);
      return () => {
        window.cancelAnimationFrame(raf);
        observer.disconnect();
      };
    }

    setRevealState({
      visible: false,
      origin: relBottom < 0 ? 'from-top' : 'from-bottom',
    });

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const rTop = entry.rootBounds ? entry.rootBounds.top : 0;
          const rHeight = entry.rootBounds
            ? entry.rootBounds.height
            : window.innerHeight || 800;
          const next = resolveDirectionalScrollReveal({
            isIntersecting: entry.isIntersecting,
            relativeTop: entry.boundingClientRect.top - rTop,
            relativeBottom: entry.boundingClientRect.bottom - rTop,
            rootHeight: rHeight,
            wasVisible: stateRef.current.visible,
            previousOrigin: stateRef.current.origin,
            bidirectional,
          });
          if (
            next.visible !== stateRef.current.visible ||
            next.origin !== stateRef.current.origin
          ) {
            setRevealState(next);
          }
        }
      },
      {
        root: resolvedRoot || null,
        rootMargin: '24px 0px 24px 0px',
        threshold: [0, 0.04],
      }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [filterKey, scrollRoot, bidirectional]);

  const staggerMs = revealState.visible ? computeScrollStaggerMs(index, 4, 34) : 0;
  const originClass =
    revealState.origin === 'from-top'
      ? 'yt-scroll-origin-top'
      : 'yt-scroll-origin-bottom';

  return (
    <div
      ref={hostRef}
      data-testid={testId}
      data-revealed={revealState.visible ? 'true' : 'false'}
      data-reveal-origin={revealState.origin}
      style={{ transitionDelay: `${staggerMs}ms` }}
      className={`yt-watch-card-reveal ${originClass} ${
        revealState.visible ? 'yt-watch-card-revealed' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
};
