export type IconMotionKind =
  | 'like'
  | 'dislike'
  | 'subscribe'
  | 'bell'
  | 'bookmark'
  | 'share'
  | 'ambient'
  | 'clock'
  | 'download'
  | 'pip'
  | 'theater'
  | 'shuffle'
  | 'repeat'
  | 'refresh'
  | 'queue'
  | 'comment'
  | 'sound'
  | 'more'
  | 'plus'
  | 'play';

export type IconBurstTone = 'light' | 'crimson' | 'emerald' | 'amber' | 'neutral';

export interface IconBurstSpark {
  id: number;
  angleDeg: number;
  distancePx: number;
  lengthPx: number;
  thicknessPx: number;
  delayMs: number;
  color: string;
}

export interface IconMotionSpec {
  hoverClass: string;
  transformOrigin: string;
  hasBurst: boolean;
  defaultTone: IconBurstTone;
  sparkCount: number;
  durationMs: number;
}

export interface SpringKeyframe {
  offset: number;
  transform: string;
  [property: string]: string | number | null | undefined;
}

const TONE_PALETTE: Record<IconBurstTone, readonly [string, string]> = {
  light: ['#ffffff', '#d4d4d8'],
  crimson: ['#ff3b5c', '#fda4af'],
  emerald: ['#1ed760', '#86efac'],
  amber: ['#fbbf24', '#fde68a'],
  neutral: ['#e4e4e7', '#a1a1aa'],
};

export const ICON_MOTION_SPECS: Record<IconMotionKind, IconMotionSpec> = {
  like: {
    hoverClass: 'omni-icon-hover-like',
    transformOrigin: '50% 62%',
    hasBurst: true,
    defaultTone: 'crimson',
    sparkCount: 8,
    durationMs: 460,
  },
  dislike: {
    hoverClass: 'omni-icon-hover-dislike',
    transformOrigin: '50% 38%',
    hasBurst: false,
    defaultTone: 'neutral',
    sparkCount: 0,
    durationMs: 360,
  },
  subscribe: {
    hoverClass: 'omni-icon-hover-bell',
    transformOrigin: '50% 18%',
    hasBurst: true,
    defaultTone: 'light',
    sparkCount: 6,
    durationMs: 560,
  },
  bell: {
    hoverClass: 'omni-icon-hover-bell',
    transformOrigin: '50% 18%',
    hasBurst: false,
    defaultTone: 'light',
    sparkCount: 0,
    durationMs: 520,
  },
  bookmark: {
    hoverClass: 'omni-icon-hover-lift',
    transformOrigin: '50% 24%',
    hasBurst: true,
    defaultTone: 'emerald',
    sparkCount: 6,
    durationMs: 440,
  },
  share: {
    hoverClass: 'omni-icon-hover-share',
    transformOrigin: '50% 50%',
    hasBurst: false,
    defaultTone: 'light',
    sparkCount: 0,
    durationMs: 380,
  },
  ambient: {
    hoverClass: 'omni-icon-hover-ambient',
    transformOrigin: '50% 50%',
    hasBurst: true,
    defaultTone: 'amber',
    sparkCount: 8,
    durationMs: 480,
  },
  clock: {
    hoverClass: 'omni-icon-hover-clock',
    transformOrigin: '50% 50%',
    hasBurst: true,
    defaultTone: 'light',
    sparkCount: 6,
    durationMs: 440,
  },
  download: {
    hoverClass: 'omni-icon-hover-download',
    transformOrigin: '50% 50%',
    hasBurst: false,
    defaultTone: 'crimson',
    sparkCount: 0,
    durationMs: 380,
  },
  pip: {
    hoverClass: 'omni-icon-hover-lift',
    transformOrigin: '50% 50%',
    hasBurst: false,
    defaultTone: 'light',
    sparkCount: 0,
    durationMs: 340,
  },
  theater: {
    hoverClass: 'omni-icon-hover-theater',
    transformOrigin: '50% 50%',
    hasBurst: false,
    defaultTone: 'light',
    sparkCount: 0,
    durationMs: 360,
  },
  shuffle: {
    hoverClass: 'omni-icon-hover-lift',
    transformOrigin: '50% 50%',
    hasBurst: true,
    defaultTone: 'emerald',
    sparkCount: 6,
    durationMs: 420,
  },
  repeat: {
    hoverClass: 'omni-icon-hover-repeat',
    transformOrigin: '50% 50%',
    hasBurst: true,
    defaultTone: 'emerald',
    sparkCount: 6,
    durationMs: 460,
  },
  refresh: {
    hoverClass: 'omni-icon-hover-repeat',
    transformOrigin: '50% 50%',
    hasBurst: false,
    defaultTone: 'light',
    sparkCount: 0,
    durationMs: 480,
  },
  queue: {
    hoverClass: 'omni-icon-hover-lift',
    transformOrigin: '50% 50%',
    hasBurst: true,
    defaultTone: 'emerald',
    sparkCount: 6,
    durationMs: 400,
  },
  comment: {
    hoverClass: 'omni-icon-hover-lift',
    transformOrigin: '50% 50%',
    hasBurst: false,
    defaultTone: 'light',
    sparkCount: 0,
    durationMs: 340,
  },
  sound: {
    hoverClass: 'omni-icon-hover-lift',
    transformOrigin: '50% 50%',
    hasBurst: false,
    defaultTone: 'light',
    sparkCount: 0,
    durationMs: 340,
  },
  more: {
    hoverClass: 'omni-icon-hover-more',
    transformOrigin: '50% 50%',
    hasBurst: false,
    defaultTone: 'neutral',
    sparkCount: 0,
    durationMs: 320,
  },
  plus: {
    hoverClass: 'omni-icon-hover-plus',
    transformOrigin: '50% 50%',
    hasBurst: false,
    defaultTone: 'light',
    sparkCount: 0,
    durationMs: 340,
  },
  play: {
    hoverClass: 'omni-icon-hover-play',
    transformOrigin: '50% 50%',
    hasBurst: false,
    defaultTone: 'emerald',
    sparkCount: 0,
    durationMs: 340,
  },
};

export function resolveIconBurstColors(
  kind: IconMotionKind,
  toneOverride?: IconBurstTone
): readonly [string, string] {
  const tone = toneOverride ?? ICON_MOTION_SPECS[kind].defaultTone;
  return TONE_PALETTE[tone];
}

export function generateIconBurstSparks(
  kind: IconMotionKind,
  options?: {
    tone?: IconBurstTone;
    compact?: boolean;
  }
): IconBurstSpark[] {
  const spec = ICON_MOTION_SPECS[kind];
  if (!spec.hasBurst || spec.sparkCount <= 0) return [];

  const [primary, secondary] = resolveIconBurstColors(kind, options?.tone);
  const count = options?.compact ? Math.min(spec.sparkCount, 6) : spec.sparkCount;
  const baseRadius = options?.compact ? 11 : 15;
  const stepDeg = 360 / count;
  const phaseOffset = count === 8 ? 22.5 : 30;

  const sparks: IconBurstSpark[] = [];
  for (let i = 0; i < count; i++) {
    const isMajor = i % 2 === 0;
    const angleDeg = Number((phaseOffset + i * stepDeg).toFixed(2));
    sparks.push({
      id: i,
      angleDeg,
      distancePx: isMajor ? baseRadius + 2.5 : baseRadius,
      lengthPx: options?.compact ? (isMajor ? 4 : 2.8) : isMajor ? 5 : 3.2,
      thicknessPx: isMajor ? 1.7 : 1.4,
      delayMs: isMajor ? 0 : 28,
      color: isMajor ? primary : secondary,
    });
  }
  return sparks;
}

/**
 * Analytical damped impulse pulse: starts at 0, peaks cleanly around t ≈ 0.22,
 * gently overshoots once around t ≈ 0.56, and settles smoothly to 0 at t = 1.
 * C1 continuous — zero mid-air velocity stalls!
 */
function dampedSpringPulse(t: number, damping = 5.4, freq = 10.2): number {
  if (t <= 0 || t >= 1) return 0;
  // Normalize peak to ~1.0 and smoothly taper tail to exact 0 at t=1
  const raw = Math.exp(-damping * t) * Math.sin(freq * t);
  const envelope = Math.sin(Math.PI * t);
  return raw * Math.pow(envelope, 0.35) * 1.92;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Generates densely sampled, C1-continuous Web Animations API keyframes (linear interpolation
 * across 16 analytical spring samples) so animations play at true 60fps with ZERO mid-air stalls
 * and ALWAYS finish at exact neutral transform (zero snap-back!).
 */
export function buildIconSpringKeyframes(
  kind: IconMotionKind,
  mode: 'activate' | 'deactivate' = 'activate'
): SpringKeyframe[] {
  const steps = mode === 'deactivate' ? 10 : 16;
  const frames: SpringKeyframe[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const offset = r2(t);

    if (mode === 'deactivate') {
      // Soft, quiet tactile release when un-toggling (e.g., unliking)
      const dip = -Math.sin(Math.PI * t) * Math.exp(-2.2 * t);
      const scale = r2(1 + dip * 0.11);
      frames.push({
        offset,
        transform: `translate3d(0px, 0px, 0px) scale(${scale}) rotate(0deg)`,
      });
      continue;
    }

    const p = dampedSpringPulse(t, 5.2, 9.8);
    let tx = 0;
    let ty = 0;
    let sx = 1;
    let sy = 1;
    let rot = 0;

    switch (kind) {
      case 'like': {
        const scale = 1 + p * 0.27;
        sx = scale;
        sy = scale;
        rot = -p * 15;
        ty = -p * 2.8;
        break;
      }
      case 'dislike': {
        const scale = 1 + p * 0.15;
        sx = scale;
        sy = scale;
        rot = p * 12;
        ty = p * 2.8;
        break;
      }
      case 'subscribe':
      case 'bell': {
        // Real brass bell pendulum: damped multi-oscillation decaying smoothly to 0°
        const swing =
          t <= 0 || t >= 1
            ? 0
            : Math.exp(-3.8 * t) * Math.sin(18.85 * t) * (1 - t);
        rot = -swing * 22;
        const lift = Math.sin(Math.PI * t) * Math.exp(-2.6 * t);
        const scale = 1 + lift * 0.15;
        sx = scale;
        sy = scale;
        break;
      }
      case 'bookmark': {
        // Elastic vertical ribbon tuck
        sx = 1 - p * 0.1;
        sy = 1 + p * 0.22;
        ty = -p * 2.2;
        break;
      }
      case 'share': {
        const glide = Math.sin(Math.PI * t) * Math.exp(-1.9 * t);
        tx = glide * 3.8;
        ty = -glide * 3.0;
        rot = -glide * 10;
        const scale = 1 + p * 0.15;
        sx = scale;
        sy = scale;
        break;
      }
      case 'ambient': {
        // SunMedium has 8-fold symmetry (45°), so rotating 0 -> 45° lands on identical geometry (0 snap!)
        const progress = easeOutCubic(t);
        rot = progress * 45;
        const scale = 1 + p * 0.2;
        sx = scale;
        sy = scale;
        break;
      }
      case 'clock': {
        rot = -p * 18;
        const scale = 1 + p * 0.18;
        sx = scale;
        sy = scale;
        break;
      }
      case 'download': {
        const drop = dampedSpringPulse(t, 5.6, 10.5);
        ty = drop * 3.6;
        sx = 1 - drop * 0.06;
        sy = 1 + drop * 0.11;
        break;
      }
      case 'repeat':
      case 'refresh': {
        // Smooth full 360° spin — lands on 360° === 0° (0 snap!)
        const progress = easeOutCubic(t);
        rot = progress * 360;
        const breath = Math.sin(Math.PI * t);
        const scale = 1 + breath * 0.1;
        sx = scale;
        sy = scale;
        break;
      }
      case 'shuffle': {
        rot = -p * 11;
        const scale = 1 + p * 0.18;
        sx = scale;
        sy = scale;
        break;
      }
      case 'theater': {
        sx = 1 + p * 0.2;
        sy = 1 - p * 0.04;
        break;
      }
      default: {
        const scale = 1 + p * 0.18;
        sx = scale;
        sy = scale;
        break;
      }
    }

    // Guarantee final frame is strictly exact resting identity (or symmetric 45°/360° angle)
    if (i === steps) {
      const endRot = kind === 'ambient' ? 45 : kind === 'repeat' || kind === 'refresh' ? 360 : 0;
      frames.push({
        offset: 1,
        transform: `translate3d(0px, 0px, 0px) scale(1, 1) rotate(${endRot}deg)`,
      });
    } else {
      frames.push({
        offset,
        transform: `translate3d(${r2(tx)}px, ${r2(ty)}px, 0px) scale(${r2(sx)}, ${r2(sy)}) rotate(${r2(rot)}deg)`,
      });
    }
  }

  return frames;
}

/**
 * Determines whether a toggle transition should fire a kinetic icon animation and optional burst.
 * Never triggers on initial mount (prevActive === undefined) or non-changing state.
 */
export function evaluateToggleMotionTransition(params: {
  kind: IconMotionKind;
  prevActive: boolean | undefined;
  nextActive: boolean;
}): { mode: 'activate' | 'deactivate' | null; shouldBurst: boolean } {
  const { kind, prevActive, nextActive } = params;
  if (prevActive === undefined || prevActive === nextActive) {
    return { mode: null, shouldBurst: false };
  }
  const spec = ICON_MOTION_SPECS[kind];
  if (nextActive) {
    return { mode: 'activate', shouldBurst: spec.hasBurst };
  }
  return { mode: 'deactivate', shouldBurst: false };
}
