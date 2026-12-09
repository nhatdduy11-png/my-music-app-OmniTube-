import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ICON_MOTION_SPECS,
  buildIconSpringKeyframes,
  evaluateToggleMotionTransition,
  generateIconBurstSparks,
  resolveIconBurstColors,
  type IconBurstTone,
  type IconMotionKind,
} from '../utils/iconMicroInteractionPhysics';

export interface AnimatedActionIconProps {
  kind: IconMotionKind;
  /** For toggle buttons (Like, Subscribe, Bookmark, Ambient, Watch Later, Shuffle, Repeat). */
  active?: boolean;
  /** Increment to trigger a crisp one-shot animation (Share, Download, Bell, Refresh, PiP, Queue, etc.). */
  pulseKey?: number;
  /** Override burst accent color family. */
  tone?: IconBurstTone;
  /** Tighter burst radius for small comment/row/card-corner icons. */
  compact?: boolean;
  /** Optional extra classes on the outer wrapper. */
  className?: string;
  children: React.ReactNode;
}

/**
 * Zero-remount, compositor-driven (WAAPI) micro-interaction wrapper for OmniTube action icons.
 * - Never destroys or remounts child SVG icons (zero flicker, zero hover snap-back!).
 * - Uses analytical 16-sample damped spring curves running on the browser compositor thread.
 * - Interrupts smoothly on rapid clicks and respects prefers-reduced-motion.
 */
export const AnimatedActionIcon: React.FC<AnimatedActionIconProps> = ({
  kind,
  active,
  pulseKey = 0,
  tone,
  compact = false,
  className = '',
  children,
}) => {
  const spec = ICON_MOTION_SPECS[kind];
  const glyphRef = useRef<HTMLSpanElement | null>(null);
  const activeAnimRef = useRef<Animation | null>(null);
  const prevActiveRef = useRef<boolean | undefined>(active);
  const prevPulseKeyRef = useRef<number>(0);
  const burstTimerRef = useRef<number | null>(null);

  const [isAnimating, setIsAnimating] = useState(false);
  const [burstSeq, setBurstSeq] = useState(0);

  const playSpring = useCallback(
    (mode: 'activate' | 'deactivate', withBurst: boolean) => {
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reducedMotion) return;

      const el = glyphRef.current;
      if (el && typeof el.animate === 'function') {
        try {
          activeAnimRef.current?.cancel();
          const keyframes = buildIconSpringKeyframes(kind, mode);
          const duration = mode === 'deactivate' ? 210 : spec.durationMs;
          const anim = el.animate(keyframes, {
            duration,
            easing: 'linear',
            fill: 'none',
          });
          activeAnimRef.current = anim;
          setIsAnimating(true);
          anim.onfinish = () => {
            if (activeAnimRef.current === anim) {
              activeAnimRef.current = null;
              setIsAnimating(false);
            }
          };
          anim.oncancel = () => {
            if (activeAnimRef.current === anim) {
              activeAnimRef.current = null;
              setIsAnimating(false);
            }
          };
        } catch {
          setIsAnimating(false);
        }
      }

      if (withBurst && spec.hasBurst) {
        if (burstTimerRef.current !== null) {
          window.clearTimeout(burstTimerRef.current);
        }
        setBurstSeq((s) => s + 1);
        burstTimerRef.current = window.setTimeout(() => {
          burstTimerRef.current = null;
          setBurstSeq(0);
        }, 490);
      }
    },
    [kind, spec.durationMs, spec.hasBurst]
  );

  // Detect real user toggles without firing on initial mount
  useEffect(() => {
    if (active === undefined) return;
    const prev = prevActiveRef.current;
    prevActiveRef.current = active;
    const { mode, shouldBurst } = evaluateToggleMotionTransition({
      kind,
      prevActive: prev,
      nextActive: active,
    });
    if (mode) {
      playSpring(mode, shouldBurst);
    }
  }, [active, kind, playSpring]);

  // Detect explicit one-shot pulseKey increments
  useEffect(() => {
    if (pulseKey === prevPulseKeyRef.current) return;
    prevPulseKeyRef.current = pulseKey;
    if (pulseKey > 0) {
      playSpring('activate', spec.hasBurst);
    }
  }, [pulseKey, playSpring, spec.hasBurst]);

  useEffect(() => {
    return () => {
      activeAnimRef.current?.cancel();
      if (burstTimerRef.current !== null) {
        window.clearTimeout(burstTimerRef.current);
      }
    };
  }, []);

  const sparks = useMemo(
    () => (burstSeq > 0 ? generateIconBurstSparks(kind, { tone, compact }) : []),
    [burstSeq, kind, tone, compact]
  );

  const [ringColor] = resolveIconBurstColors(kind, tone);

  return (
    <span
      data-icon-motion={kind}
      data-icon-animating={isAnimating ? 'true' : 'false'}
      className={`relative inline-flex items-center justify-center shrink-0 overflow-visible ${className}`}
    >
      {/* Celebratory Radial Micro-Sparks + Soft Hairline Ring */}
      {burstSeq > 0 && sparks.length > 0 && (
        <span
          key={`burst-${burstSeq}`}
          aria-hidden="true"
          data-icon-burst="true"
          data-testid={`omni-icon-burst-${kind}`}
          className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible z-20"
        >
          <span
            className="omni-icon-ring"
            style={
              {
                width: compact ? '20px' : '26px',
                height: compact ? '20px' : '26px',
                borderColor: ringColor,
              } as React.CSSProperties
            }
          />
          {sparks.map((spark) => (
            <span
              key={spark.id}
              className="omni-icon-spark"
              style={
                {
                  '--spark-angle': `${spark.angleDeg}deg`,
                  '--spark-dist': `${spark.distancePx}px`,
                  '--spark-len': `${spark.lengthPx}px`,
                  '--spark-thick': `${spark.thicknessPx}px`,
                  '--spark-delay': `${spark.delayMs}ms`,
                  backgroundColor: spark.color,
                } as React.CSSProperties
              }
            />
          ))}
        </span>
      )}

      {/* Outer Hover Layer (pointer: fine CSS hover only — composes cleanly with inner WAAPI spring so zero snap-back occurs when spring ends while still hovered) */}
      <span
        style={{ transformOrigin: spec.transformOrigin }}
        className={`inline-flex items-center justify-center omni-icon-hover-slot ${spec.hoverClass}`}
      >
        {/* Inner Persistent WAAPI Spring Glyph — NEVER remounted so SVG stays 100% glitch-free */}
        <span
          ref={glyphRef}
          style={{ transformOrigin: spec.transformOrigin }}
          className="inline-flex items-center justify-center omni-icon-glyph"
        >
          {children}
        </span>
      </span>
    </span>
  );
};

/**
 * Lightweight pulse map for one-shot icon actions (Share, Download, Bell, PiP, Theater, Refresh, Queue).
 */
export function useIconPulseMap(): [Record<string, number>, (key: string) => void] {
  const [pulses, setPulses] = useState<Record<string, number>>({});
  const trigger = useCallback((key: string) => {
    setPulses((prev) => ({
      ...prev,
      [key]: (prev[key] || 0) + 1,
    }));
  }, []);
  return [pulses, trigger];
}
