/**
 * Pure & browser-safe Screen Wake Lock + Media Session controller.
 * Keeps mobile & desktop screens awake while watching videos or Shorts,
 * automatically re-acquiring the Wake Lock whenever the tab returns to visibility.
 */

export interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

export interface WakeLockNavigatorLike {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

export interface WakeLockDocumentLike {
  visibilityState: string;
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener: (type: string, listener: () => void) => void;
}

export interface WakeLockControllerOptions {
  navigatorObj?: WakeLockNavigatorLike | null;
  documentObj?: WakeLockDocumentLike | null;
  onStatusChange?: (active: boolean) => void;
  startFallbackKeepAlive?: () => () => void;
}

export interface ScreenWakeLockController {
  setDesiredActive: (desired: boolean) => Promise<boolean>;
  isActive: () => boolean;
  isDesired: () => boolean;
  dispose: () => Promise<void>;
}

/**
 * Creates a resilient keep-awake controller using the standard Screen Wake Lock API,
 * with automatic `visibilitychange` re-acquisition and an optional fallback keep-alive
 * for older browsers that lack `navigator.wakeLock`.
 */
export function createScreenWakeLockController(
  options: WakeLockControllerOptions = {}
): ScreenWakeLockController {
  const nav: WakeLockNavigatorLike | null =
    options.navigatorObj !== undefined
      ? options.navigatorObj
      : typeof navigator !== 'undefined'
      ? (navigator as unknown as WakeLockNavigatorLike)
      : null;

  const docObj: WakeLockDocumentLike | null =
    options.documentObj !== undefined
      ? options.documentObj
      : typeof document !== 'undefined'
      ? (document as unknown as WakeLockDocumentLike)
      : null;

  let desiredActive = false;
  let sentinel: WakeLockSentinelLike | null = null;
  let stopFallback: (() => void) | null = null;
  let fallbackRunning = false;
  let disposed = false;
  let acquiringPromise: Promise<boolean> | null = null;

  const notifyStatus = () => {
    const currentlyActive = Boolean((sentinel && !sentinel.released) || fallbackRunning);
    options.onStatusChange?.(currentlyActive);
  };

  const handleSentinelRelease = () => {
    sentinel = null;
    notifyStatus();
  };

  const stopFallbackIfRunning = () => {
    if (stopFallback) {
      try {
        stopFallback();
      } catch {
        // Ignore cleanup errors
      }
      stopFallback = null;
    }
    fallbackRunning = false;
  };

  const acquireLock = async (): Promise<boolean> => {
    if (disposed || !desiredActive) return false;
    if (docObj && docObj.visibilityState === 'hidden') {
      return false;
    }
    if (sentinel && !sentinel.released) {
      return true;
    }
    if (acquiringPromise) {
      return acquiringPromise;
    }

    acquiringPromise = (async () => {
      try {
        if (nav?.wakeLock && typeof nav.wakeLock.request === 'function') {
          const lock = await nav.wakeLock.request('screen');
          if (disposed || !desiredActive) {
            await lock.release().catch(() => {});
            return false;
          }
          sentinel = lock;
          sentinel.addEventListener?.('release', handleSentinelRelease);
          stopFallbackIfRunning();
          notifyStatus();
          return true;
        }
      } catch {
        // Fall through to silent fallback if Wake Lock request fails or is unavailable
      }

      if (!disposed && desiredActive && !fallbackRunning && options.startFallbackKeepAlive) {
        try {
          stopFallback = options.startFallbackKeepAlive();
          fallbackRunning = true;
          notifyStatus();
          return true;
        } catch {
          fallbackRunning = false;
        }
      }

      notifyStatus();
      return false;
    })();

    try {
      return await acquiringPromise;
    } finally {
      acquiringPromise = null;
    }
  };

  const releaseLock = async (): Promise<void> => {
    const activeSentinel = sentinel;
    sentinel = null;
    if (activeSentinel) {
      activeSentinel.removeEventListener?.('release', handleSentinelRelease);
      try {
        if (!activeSentinel.released) {
          await activeSentinel.release();
        }
      } catch {
        // Ignore release errors on already-released sentinels
      }
    }
    stopFallbackIfRunning();
    notifyStatus();
  };

  const handleVisibilityChange = () => {
    if (disposed) return;
    if (docObj?.visibilityState === 'visible' && desiredActive) {
      void acquireLock();
    }
  };

  if (docObj) {
    docObj.addEventListener('visibilitychange', handleVisibilityChange);
  }

  return {
    async setDesiredActive(desired: boolean): Promise<boolean> {
      if (disposed) return false;
      desiredActive = desired;
      if (desired) {
        return acquireLock();
      }
      await releaseLock();
      return false;
    },
    isActive() {
      return Boolean((sentinel && !sentinel.released) || fallbackRunning);
    },
    isDesired() {
      return desiredActive;
    },
    async dispose() {
      disposed = true;
      desiredActive = false;
      if (docObj) {
        docObj.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      await releaseLock();
    },
  };
}

/**
 * Silent ultra-low-energy Web Audio keep-alive fallback for mobile browsers that do not
 * implement the Screen Wake Lock API (runs at 0.00001 gain so it is completely inaudible).
 */
export function startSilentAudioKeepAlive(): () => void {
  if (typeof window === 'undefined') return () => {};
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return () => {};

  let ctx: AudioContext | null = null;
  let osc: OscillatorNode | null = null;
  let gain: GainNode | null = null;

  try {
    ctx = new AudioCtx({ latencyHint: 'playback' });
    osc = ctx.createOscillator();
    gain = ctx.createGain();
    osc.frequency.value = 1;
    gain.gain.value = 0;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  } catch {
    return () => {};
  }

  return () => {
    try {
      osc?.stop();
      osc?.disconnect();
      gain?.disconnect();
      void ctx?.close().catch(() => {});
    } catch {
      // Ignore audio teardown errors
    }
  };
}

export interface MediaSessionArtworkItem {
  src: string;
  sizes: string;
  type: string;
}

export interface MediaSessionPositionState {
  duration: number;
  position: number;
  playbackRate: number;
}

export interface MediaSessionLike {
  metadata: unknown;
  playbackState: 'none' | 'paused' | 'playing';
  setActionHandler: (
    action: MediaSessionAction,
    handler: ((details: MediaSessionActionDetails) => void) | null
  ) => void;
  setPositionState?: (state?: MediaPositionState) => void;
}

export interface MediaSessionUpdateInput {
  title: string;
  artist?: string;
  album?: string;
  artworkUrl?: string;
  isPlaying: boolean;
  playbackState?: 'none' | 'paused' | 'playing';
  duration?: number;
  position?: number;
  playbackRate?: number;
  onPlay?: () => void;
  onPause?: () => void;
  onPreviousTrack?: () => void;
  onNextTrack?: () => void;
  onSeekTo?: (seekTime: number) => void;
  onSeekBackward?: (seekOffset: number) => void;
  onSeekForward?: (seekOffset: number) => void;
  onEnterPictureInPicture?: () => void;
  mediaSessionObj?: MediaSessionLike | null;
  MediaMetadataCtor?: (new (init: MediaMetadataInit) => unknown) | null;
}

/**
 * Builds standard multi-resolution artwork descriptors for Android lock-screen
 * notifications, Wear OS, and Bluetooth/car head units.
 */
export function buildMediaSessionArtwork(artworkUrl?: string): MediaSessionArtworkItem[] {
  const src = (artworkUrl || '').trim();
  if (!src) return [];
  const lower = src.toLowerCase();
  const type = lower.includes('.png')
    ? 'image/png'
    : lower.includes('.webp')
    ? 'image/webp'
    : 'image/jpeg';
  return [
    { src, sizes: '96x96', type },
    { src, sizes: '192x192', type },
    { src, sizes: '256x256', type },
    { src, sizes: '512x512', type },
  ];
}

/**
 * Validates and clamps position state values so `navigator.mediaSession.setPositionState`
 * never throws TypeError on Android Chrome / WebView (which rejects NaN, <=0 duration, or position > duration).
 */
export function clampMediaSessionPositionState(
  position?: number,
  duration?: number,
  playbackRate = 1
): MediaSessionPositionState | null {
  if (typeof duration !== 'number' || !Number.isFinite(duration) || duration <= 0) {
    return null;
  }
  const safePosition =
    typeof position === 'number' && Number.isFinite(position)
      ? Math.min(duration, Math.max(0, position))
      : 0;
  const safeRate =
    typeof playbackRate === 'number' && Number.isFinite(playbackRate) && playbackRate > 0
      ? playbackRate
      : 1;
  return {
    duration,
    position: safePosition,
    playbackRate: safeRate,
  };
}

function getTargetMediaSession(override?: MediaSessionLike | null): MediaSessionLike | null {
  if (override !== undefined) return override;
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return null;
  return (navigator.mediaSession as unknown as MediaSessionLike) || null;
}

function safeSetActionHandler(
  ms: MediaSessionLike,
  action: MediaSessionAction,
  handler: ((details: MediaSessionActionDetails) => void) | null
): void {
  try {
    ms.setActionHandler(action, handler);
  } catch {
    // Action not supported by this browser/WebView version
  }
}

/**
 * Updates the Android/OS notification scrub bar position without recreating metadata or handlers.
 */
export function updateMediaSessionPositionState(
  position?: number,
  duration?: number,
  playbackRate = 1,
  mediaSessionObj?: MediaSessionLike | null
): boolean {
  const ms = getTargetMediaSession(mediaSessionObj);
  if (!ms || typeof ms.setPositionState !== 'function') return false;
  const clamped = clampMediaSessionPositionState(position, duration, playbackRate);
  if (!clamped) return false;
  try {
    ms.setPositionState(clamped);
    return true;
  } catch {
    return false;
  }
}

/**
 * Keeps OS Media Session metadata, playback state, scrub position, and lock-screen
 * transport controls (`play`, `pause`, `previoustrack`, `nexttrack`, `seekto`, etc.)
 * synchronized with active audio/video playback for Android/Capacitor & mobile browsers.
 */
export function updateBrowserMediaSession(input: MediaSessionUpdateInput): void {
  const ms = getTargetMediaSession(input.mediaSessionObj);
  if (!ms) return;

  const MetadataCtor =
    input.MediaMetadataCtor !== undefined
      ? input.MediaMetadataCtor
      : typeof MediaMetadata !== 'undefined'
      ? (MediaMetadata as unknown as new (init: MediaMetadataInit) => unknown)
      : null;

  try {
    if (MetadataCtor) {
      ms.metadata = new MetadataCtor({
        title: input.title || 'Omni Music',
        artist: input.artist || 'YouTube Music',
        album: input.album || 'Omni Music',
        artwork: buildMediaSessionArtwork(input.artworkUrl),
      });
    }
  } catch {
    // Ignore metadata assignment errors
  }

  try {
    ms.playbackState = input.playbackState ?? (input.isPlaying ? 'playing' : 'paused');
  } catch {
    // Ignore playbackState assignment errors
  }

  safeSetActionHandler(ms, 'play', input.onPlay ? () => input.onPlay!() : null);
  safeSetActionHandler(ms, 'pause', input.onPause ? () => input.onPause!() : null);
  safeSetActionHandler(
    ms,
    'previoustrack',
    input.onPreviousTrack ? () => input.onPreviousTrack!() : null
  );
  safeSetActionHandler(ms, 'nexttrack', input.onNextTrack ? () => input.onNextTrack!() : null);
  safeSetActionHandler(
    ms,
    'seekto',
    input.onSeekTo
      ? (details) => {
          if (typeof details?.seekTime === 'number' && Number.isFinite(details.seekTime)) {
            input.onSeekTo!(details.seekTime);
          }
        }
      : null
  );
  safeSetActionHandler(
    ms,
    'seekbackward',
    input.onSeekBackward
      ? (details) => {
          const offset =
            typeof details?.seekOffset === 'number' && Number.isFinite(details.seekOffset) && details.seekOffset > 0
              ? details.seekOffset
              : 10;
          input.onSeekBackward!(offset);
        }
      : null
  );
  safeSetActionHandler(
    ms,
    'seekforward',
    input.onSeekForward
      ? (details) => {
          const offset =
            typeof details?.seekOffset === 'number' && Number.isFinite(details.seekOffset) && details.seekOffset > 0
              ? details.seekOffset
              : 10;
          input.onSeekForward!(offset);
        }
      : null
  );
  safeSetActionHandler(
    ms,
    'enterpictureinpicture' as MediaSessionAction,
    input.onEnterPictureInPicture ? () => input.onEnterPictureInPicture!() : null
  );

  if (typeof input.duration === 'number') {
    updateMediaSessionPositionState(input.position, input.duration, input.playbackRate ?? 1, ms);
  }
}

/**
 * Resets Media Session state and releases action handlers cleanly on unmount.
 */
export function clearBrowserMediaSession(mediaSessionObj?: MediaSessionLike | null): void {
  const ms = getTargetMediaSession(mediaSessionObj);
  if (!ms) return;
  try {
    ms.playbackState = 'none';
  } catch {
    // ignore
  }
  const actions: MediaSessionAction[] = [
    'play',
    'pause',
    'previoustrack',
    'nexttrack',
    'seekto',
    'seekbackward',
    'seekforward',
    'enterpictureinpicture' as MediaSessionAction,
  ];
  for (const action of actions) {
    safeSetActionHandler(ms, action, null);
  }
}


