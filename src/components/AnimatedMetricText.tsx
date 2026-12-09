import React, { useEffect, useMemo, useState } from 'react';
import {
  interpolateFormattedMetric,
  parseFormattedMetric,
} from '../utils/numberRollAnimation';

interface AnimatedMetricTextProps {
  value: string;
  durationMs?: number;
  delayMs?: number;
  className?: string;
}

/**
 * Smoothly rolls/counts numeric stats upward on mount or value change
 * while preserving exact Vietnamese/English compact formatting ("40,1 N", "679", "2026").
 */
export const AnimatedMetricText: React.FC<AnimatedMetricTextProps> = ({
  value,
  durationMs = 520,
  delayMs = 0,
  className = '',
}) => {
  const parsed = useMemo(() => parseFormattedMetric(value), [value]);
  const [display, setDisplay] = useState<string>(() =>
    parsed.animatable ? interpolateFormattedMetric(parsed, 0) : value
  );

  useEffect(() => {
    if (!parsed.animatable || typeof window === 'undefined') {
      setDisplay(value);
      return;
    }

    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      setDisplay(value);
      return;
    }

    let rafId = 0;
    let timeoutId = 0;
    let cancelled = false;

    setDisplay(interpolateFormattedMetric(parsed, 0));

    const startAnimation = () => {
      const startTime = performance.now();
      const tick = (now: number) => {
        if (cancelled) return;
        const progress = Math.min(1, (now - startTime) / Math.max(120, durationMs));
        setDisplay(interpolateFormattedMetric(parsed, progress));
        if (progress < 1) {
          rafId = window.requestAnimationFrame(tick);
        }
      };
      rafId = window.requestAnimationFrame(tick);
    };

    if (delayMs > 0) {
      timeoutId = window.setTimeout(startAnimation, delayMs);
    } else {
      startAnimation();
    }

    return () => {
      cancelled = true;
      if (timeoutId) window.clearTimeout(timeoutId);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [parsed, value, durationMs, delayMs]);

  return <span className={className}>{display}</span>;
};
