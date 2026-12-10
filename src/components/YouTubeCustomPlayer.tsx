import React, { useEffect, useRef, useState, useCallback } from 'react';
import { X, Play, Pause } from 'lucide-react';
import { Lang } from '../i18n';
import {
  MiniPlayerPosition,
  clampMiniPlayerPosition,
  getDefaultMiniPlayerPosition,
  getMiniPlayerDragBoundsInsets,
  getMiniPlayerSafeInsets,
  projectMiniPlayerInertia,
  computeContainedVideoBox,
} from '../utils/youtubeHiFiLogic';
import {
  createScreenWakeLockController,
  updateBrowserMediaSession,
  type ScreenWakeLockController,
} from '../utils/screenWakeLock';
import {
  resolutionIdToYouTubeApiLevel,
  type AdaptiveResolutionId,
} from '../utils/videoQualityLogic';
import { openSystemDocumentPipWindow } from '../utils/pictureInPictureSupport';
import { computeMinimizeChoreographyTiming } from '../utils/motionScrollLogic';
import { stepPlaybackRate } from '../utils/youtubeKeyboardShortcuts';
import {
  selectOptimalYouTubeMusicFormat,
  shouldAttemptYouTubeMusicAudio,
  computeSmoothedDrift,
  computeAudioSyncAction,
  hasSafePlaybackBufferAhead,
  shouldUseWebAudioMastering,
  resolveMasteringEqProfile,
  mergeTimeRanges,
  shouldWaitForGrowingBuffer,
  classifyAudioPlayError,
  type AudioSeekableRange,
  type YouTubeMusicAudioFormat,
  type YouTubeMusicSoundProfile,
} from '../utils/youtubeMusicAudioSync';
import { getYouTubeAudioStreamUrl } from '../utils/youtubeClient';
import {
  buildYouTubePlayerLocaleParams,
  appendYouTubeLocaleParams,
} from '../utils/youtubeVietnameseDubLogic';

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
    __omniYtApiPromise?: Promise<any>;
  }
}

export function loadYouTubeIframeAPI(): Promise<any> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.YT && window.YT.Player) {
    return Promise.resolve(window.YT);
  }
  if (window.__omniYtApiPromise) {
    return window.__omniYtApiPromise;
  }
  const apiPromise = new Promise((resolve, reject) => {
    let settled = false;
    let poll: number | undefined;
    let timeout: number | undefined;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      if (poll !== undefined) window.clearInterval(poll);
      if (timeout !== undefined) window.clearTimeout(timeout);
      if (error) reject(error);
      else resolve(window.YT);
    };

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === 'function') prevReady();
      finish();
    };

    const existing = document.querySelector('script[src*="youtube.com/iframe_api"]');
    if (!existing) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => finish(new Error('Failed to load YouTube IFrame API'));
      document.head.appendChild(tag);
    }

    poll = window.setInterval(() => {
      if (window.YT && window.YT.Player) {
        finish();
      }
    }, 100);

    timeout = window.setTimeout(() => {
      if (window.YT && window.YT.Player) {
        finish();
      } else {
        finish(new Error('YouTube IFrame API load timeout'));
      }
    }, 6500);
  });
  window.__omniYtApiPromise = apiPromise;
  void apiPromise.catch(() => {
    if (window.__omniYtApiPromise === apiPromise) {
      window.__omniYtApiPromise = undefined;
    }
  });
  return apiPromise;
}

/**
 * Warms up YouTube's official IFrame Player API as soon as OmniTube mounts so the
 * very first video opens with zero script-download delay.
 */
export function preloadYouTubeIframeAPI(): void {
  loadYouTubeIframeAPI().catch(() => {});
}

export interface YouTubePlayerCommandHandle {
  togglePlay: () => void;
  seekBy: (deltaSec: number) => void;
  seekPercent: (percent: number) => void;
  seekToStart: () => void;
  seekToEnd: () => void;
  adjustVolume: (delta: number) => void;
  toggleMute: () => void;
  toggleFullscreen: () => void;
  adjustPlaybackRate: (delta: number) => void;
  toggleCaptions: () => void;
}

export interface YouTubeCustomPlayerProps {
  lang: Lang;
  videoId: string;
  title: string;
  author?: string;
  posterUrl?: string;
  fallbackDuration?: number;
  initialStartSeconds?: number;
  isLive?: boolean;
  hasNextVideo: boolean;
  onPlayNext: () => void;
  autoplayNext?: boolean;
  theaterMode: boolean;
  onToggleTheater: () => void;
  compactLandscape?: boolean;
  isMiniPlayer?: boolean;
  onMinimize?: () => void;
  onExpandFromMini?: () => void;
  onCloseMini?: () => void;
  showToast: (msg: string, ms?: number) => void;
  // Kept optional/compatible with WatchTab wiring
  hifiDspEnabled?: boolean;
  onToggleHiFiDsp?: () => void;
  unlockHiFiAudioRef?: React.MutableRefObject<(() => void) | null>;
  seekToRef?: React.MutableRefObject<((sec: number) => void) | null>;
  currentTimeRef?: React.MutableRefObject<number>;
  playerCommandsRef?: React.MutableRefObject<YouTubePlayerCommandHandle | null>;
  hifiPresetLabel?: string;
  bassDb?: number;
  midDb?: number;
  presenceDb?: number;
  trebleDb?: number;
  preampDb?: number;
  compressorOn?: boolean;
  onAnalyserReady?: (analyser: AnalyserNode | null) => void;
  onPlaybackActiveChange?: (playing: boolean) => void;
  onHiFiAudioStatusChange?: (status: 'off' | 'loading' | 'active' | 'fallback') => void;
  onYtMusicAudioFormatChange?: (format: YouTubeMusicAudioFormat | null) => void;
  ytMusicAudioEnabled?: boolean;
  ytMusicSoundProfile?: YouTubeMusicSoundProfile;
  ytMusicRetrySignal?: number;
  onProgressReport?: (currentSec: number, durationSec: number, forceSync?: boolean) => void;
  selectedQuality?: AdaptiveResolutionId;
  bitDepth32Enabled?: boolean;
  autoPipOnLeave?: boolean;
  triggerSystemPipRef?: React.MutableRefObject<(() => Promise<boolean>) | null>;
  triggerSlowMinimizeRef?: React.MutableRefObject<(() => void) | null>;
  onAvailableQualitiesChange?: (levels: string[], activeLevel: string) => void;
}

export const YouTubeCustomPlayer: React.FC<YouTubeCustomPlayerProps> = ({
  lang,
  videoId,
  title,
  author,
  posterUrl,
  fallbackDuration = 0,
  initialStartSeconds = 0,
  isLive = false,
  hasNextVideo,
  onPlayNext,
  autoplayNext = true,
  theaterMode,
  compactLandscape = false,
  isMiniPlayer = false,
  onMinimize,
  onExpandFromMini,
  onCloseMini,
  showToast,
  hifiDspEnabled = false,
  unlockHiFiAudioRef,
  seekToRef,
  currentTimeRef,
  playerCommandsRef,
  bassDb = 0,
  midDb = 0,
  presenceDb = 0,
  trebleDb = 0,
  preampDb = -1,
  compressorOn = true,
  onPlaybackActiveChange,
  onHiFiAudioStatusChange,
  onYtMusicAudioFormatChange,
  ytMusicAudioEnabled = false,
  ytMusicSoundProfile = 'auto',
  ytMusicRetrySignal = 0,
  onProgressReport,
  selectedQuality = 'auto',
  bitDepth32Enabled = true,
  autoPipOnLeave = true,
  triggerSystemPipRef,
  triggerSlowMinimizeRef,
  onAvailableQualitiesChange,
}) => {
  const isVi = lang === 'vi';

  const stageOuterRef = useRef<HTMLDivElement | null>(null);
  const ytHostRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<any>(null);
  const ytReadyRef = useRef<boolean>(false);
  const loadedVideoIdRef = useRef<string>('');
  const wakeLockCtrlRef = useRef<ScreenWakeLockController | null>(null);
  const captionsOnRef = useRef<boolean>(false);
  const osdTimerRef = useRef<number | null>(null);

  const [apiFailed, setApiFailed] = useState(false);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [isPlayingLocal, setIsPlayingLocal] = useState(true);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [progressRatio, setProgressRatio] = useState(0);
  const [isMinimizingOut, setIsMinimizingOut] = useState(false);
  const [shortcutOsd, setShortcutOsd] = useState<{ text: string; key: number } | null>(null);
  const minimizeTimerRef = useRef<number | null>(null);

  // Latest callback refs so YT.Player event handlers never go stale
  const onPlayNextRef = useRef(onPlayNext);
  onPlayNextRef.current = onPlayNext;
  const hasNextVideoRef = useRef(hasNextVideo);
  hasNextVideoRef.current = hasNextVideo;
  const autoplayNextRef = useRef(autoplayNext);
  autoplayNextRef.current = autoplayNext;
  const isLiveRef = useRef(isLive);
  isLiveRef.current = isLive;
  const onPlaybackActiveChangeRef = useRef(onPlaybackActiveChange);
  onPlaybackActiveChangeRef.current = onPlaybackActiveChange;
  const onProgressReportRef = useRef(onProgressReport);
  onProgressReportRef.current = onProgressReport;
  const onAvailableQualitiesChangeRef = useRef(onAvailableQualitiesChange);
  onAvailableQualitiesChangeRef.current = onAvailableQualitiesChange;
  const selectedQualityRef = useRef<AdaptiveResolutionId>(selectedQuality);
  selectedQualityRef.current = selectedQuality;
  const fallbackDurationRef = useRef(fallbackDuration);
  fallbackDurationRef.current = fallbackDuration;
  const initialStartRef = useRef(initialStartSeconds);
  initialStartRef.current = initialStartSeconds;

  // ================= YOUTUBE MUSIC 48kHz SYNCED AUDIO STREAM ENGINE =================
  const effectiveYtMusicEnabled =
    ytMusicAudioEnabled !== undefined ? ytMusicAudioEnabled : hifiDspEnabled;
  const [ytmAudioStatus, setYtmAudioStatus] = useState<'off' | 'loading' | 'active' | 'fallback'>(
    'off'
  );
  const [ytmAudioFormat, setYtmAudioFormat] = useState<YouTubeMusicAudioFormat | null>(null);

  const ytmAudioElRef = useRef<HTMLAudioElement | null>(null);
  const ytmAudioGraphRef = useRef<{
    ctx: AudioContext;
    source: MediaElementAudioSourceNode;
    preamp: GainNode;
    bass: BiquadFilterNode;
    mid: BiquadFilterNode;
    presence: BiquadFilterNode;
    treble: BiquadFilterNode;
    compressor: DynamicsCompressorNode;
    masterGain: GainNode;
  } | null>(null);
  const ytmPendingCtxRef = useRef<AudioContext | null>(null);
  const ytmStatusRef = useRef<'off' | 'loading' | 'active' | 'fallback'>('off');
  const ytmActiveRef = useRef<boolean>(false);
  const ytmFormatRef = useRef<YouTubeMusicAudioFormat>('mp3');
  const ytmStreamOffsetSecRef = useRef<number>(0);
  const ytmLoadedVideoIdRef = useRef<string>('');
  const ytmLoadStartedAtRef = useRef<number>(0);
  const ytmLastRetrySignalRef = useRef<number>(ytMusicRetrySignal);
  const ytmLoadTokenRef = useRef<number>(0);
  const ytmLoadTimeoutRef = useRef<number | null>(null);
  const ytmStallSinceRef = useRef<number | null>(null);
  const ytmActivatingRef = useRef<boolean>(false);
  const ytmReloadCooldownRef = useRef<number>(0);
  const ytmUserMutedRef = useRef<boolean>(false);
  const ytmUserVolumeRef = useRef<number>(100);
  const systemPipActiveRef = useRef<boolean>(false);
  const ytmDriftSamplesRef = useRef<number[]>([]);
  const ytmNudgingRef = useRef<boolean>(false);
  const ytmBufferPauseTimerRef = useRef<number | null>(null);
  const ytmBufferingSinceRef = useRef<number | null>(null);
  const ytmNativeFadeRafRef = useRef<number | null>(null);
  const ytMusicSoundProfileRef = useRef<YouTubeMusicSoundProfile>(ytMusicSoundProfile);
  ytMusicSoundProfileRef.current = ytMusicSoundProfile;

  const onHiFiAudioStatusChangeRef = useRef(onHiFiAudioStatusChange);
  onHiFiAudioStatusChangeRef.current = onHiFiAudioStatusChange;
  const onYtMusicAudioFormatChangeRef = useRef(onYtMusicAudioFormatChange);
  onYtMusicAudioFormatChangeRef.current = onYtMusicAudioFormatChange;

  const updateYtmStatus = useCallback((next: 'off' | 'loading' | 'active' | 'fallback') => {
    if (ytmStatusRef.current === next) return;
    ytmStatusRef.current = next;
    setYtmAudioStatus(next);
    onHiFiAudioStatusChangeRef.current?.(next);
  }, []);

  const updateYtmFormat = useCallback((fmt: YouTubeMusicAudioFormat | null) => {
    setYtmAudioFormat(fmt);
    onYtMusicAudioFormatChangeRef.current?.(fmt);
  }, []);

  const setAudioPreservesPitch = (audioEl: HTMLAudioElement, preserve: boolean) => {
    try {
      const el = audioEl as HTMLAudioElement & {
        preservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
        mozPreservesPitch?: boolean;
      };
      if (typeof el.preservesPitch === 'boolean') el.preservesPitch = preserve;
      if (typeof el.webkitPreservesPitch === 'boolean') el.webkitPreservesPitch = preserve;
      if (typeof el.mozPreservesPitch === 'boolean') el.mozPreservesPitch = preserve;
    } catch {}
  };

  const applyCompanionVolume = useCallback((vol0to100: number, muted: boolean, rampSec = 0.04) => {
    const linear = muted ? 0 : Math.max(0, Math.min(1, vol0to100 / 100));
    const graph = ytmAudioGraphRef.current;
    const audioEl = ytmAudioElRef.current;
    if (ytmNativeFadeRafRef.current !== null) {
      window.cancelAnimationFrame(ytmNativeFadeRafRef.current);
      ytmNativeFadeRafRef.current = null;
    }
    if (graph && graph.ctx.state === 'running') {
      try {
        const now = graph.ctx.currentTime;
        graph.masterGain.gain.cancelScheduledValues(now);
        graph.masterGain.gain.setTargetAtTime(linear, now, Math.max(0.015, rampSec));
        if (audioEl) audioEl.volume = 1;
        return;
      } catch {}
    }
    if (audioEl) {
      const startVol = audioEl.volume;
      const durationMs = Math.max(0, Math.round(rampSec * 1000));
      if (durationMs <= 16 || Math.abs(startVol - linear) < 0.006) {
        audioEl.volume = linear;
        return;
      }
      const startTs = performance.now();
      const step = (nowTs: number) => {
        const t = Math.min(1, (nowTs - startTs) / durationMs);
        // Smooth ease-out curve prevents audible click/pop when fading native <audio> in or out
        const eased = 1 - (1 - t) * (1 - t);
        try {
          audioEl.volume = Math.max(0, Math.min(1, startVol + (linear - startVol) * eased));
        } catch {}
        if (t < 1) {
          ytmNativeFadeRafRef.current = window.requestAnimationFrame(step);
        } else {
          ytmNativeFadeRafRef.current = null;
        }
      };
      ytmNativeFadeRafRef.current = window.requestAnimationFrame(step);
    }
  }, []);

  const applyMasteringEqNodes = useCallback(() => {
    const graph = ytmAudioGraphRef.current;
    if (!graph || graph.ctx.state !== 'running') return;
    const resolved = resolveMasteringEqProfile(ytMusicSoundProfile, {
      bassDb,
      midDb,
      presenceDb,
      trebleDb,
      preampDb,
      compressorOn,
    });
    const now = graph.ctx.currentTime;
    const preampLin = Math.pow(10, resolved.preampDb / 20);
    try {
      graph.preamp.gain.setTargetAtTime(preampLin, now, 0.04);
      graph.bass.gain.setTargetAtTime(resolved.bassDb, now, 0.04);
      graph.mid.gain.setTargetAtTime(resolved.midDb, now, 0.04);
      graph.presence.gain.setTargetAtTime(resolved.presenceDb, now, 0.04);
      graph.treble.gain.setTargetAtTime(resolved.trebleDb, now, 0.04);
      // Transparent brickwall safety limiter (-1.2 dBFS, 18:1, 2ms attack) prevents 100% of digital clipping
      graph.compressor.threshold.setTargetAtTime(resolved.compressorOn ? -1.2 : 0, now, 0.05);
      graph.compressor.knee.setTargetAtTime(resolved.compressorOn ? 3 : 0, now, 0.05);
      graph.compressor.ratio.setTargetAtTime(resolved.compressorOn ? 18 : 1, now, 0.05);
      graph.compressor.attack.setTargetAtTime(0.002, now, 0.05);
      graph.compressor.release.setTargetAtTime(0.08, now, 0.05);
    } catch {}
  }, [ytMusicSoundProfile, bassDb, midDb, presenceDb, trebleDb, preampDb, compressorOn]);

  const ensureAudioElement = useCallback((): HTMLAudioElement | null => {
    if (typeof window === 'undefined') return null;
    if (!ytmAudioElRef.current) {
      const el = new Audio();
      el.crossOrigin = 'anonymous';
      el.preload = 'auto';
      el.setAttribute('playsinline', 'true');
      ytmAudioElRef.current = el;
    }
    return ytmAudioElRef.current;
  }, []);

  // Safely attaches Web Audio 48kHz Studio Mastering chain ONLY when 'deep-bass' profile is selected
  // and AudioContext is confirmed 'running'. In 'auto' and 'pure' modes, <audio> plays directly through
  // the OS hardware DAC pipeline -> zero mobile Web Audio thread underruns and zero clipping!
  const ensureRunningMasteringGraph = useCallback(() => {
    if (typeof window === 'undefined') return;
    const audioEl = ensureAudioElement();
    if (!audioEl) return;

    if (ytmAudioGraphRef.current) {
      if (ytmAudioGraphRef.current.ctx.state === 'suspended') {
        void ytmAudioGraphRef.current.ctx
          .resume()
          .then(() => {
            applyMasteringEqNodes();
          })
          .catch(() => {});
      }
      return;
    }

    if (!shouldUseWebAudioMastering(ytMusicSoundProfileRef.current)) {
      return;
    }

    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxCtor) return;

    let ctx = ytmPendingCtxRef.current;
    if (!ctx) {
      try {
        ctx = new AudioCtxCtor({ latencyHint: 'playback' });
        ytmPendingCtxRef.current = ctx;
      } catch {
        return;
      }
    }

    const attachWhenRunning = () => {
      if (
        !ctx ||
        ctx.state !== 'running' ||
        ytmAudioGraphRef.current ||
        !ytmAudioElRef.current ||
        !shouldUseWebAudioMastering(ytMusicSoundProfileRef.current)
      ) {
        return;
      }
      try {
        const source = ctx.createMediaElementSource(ytmAudioElRef.current);
        const preamp = ctx.createGain();
        const bass = ctx.createBiquadFilter();
        bass.type = 'lowshelf';
        bass.frequency.value = 78;
        const mid = ctx.createBiquadFilter();
        mid.type = 'peaking';
        mid.frequency.value = 1000;
        mid.Q.value = 0.9;
        const presence = ctx.createBiquadFilter();
        presence.type = 'peaking';
        presence.frequency.value = 3400;
        presence.Q.value = 1.0;
        const treble = ctx.createBiquadFilter();
        treble.type = 'highshelf';
        treble.frequency.value = 10500;
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -1.2;
        compressor.knee.value = 3;
        compressor.ratio.value = 18;
        compressor.attack.value = 0.002;
        compressor.release.value = 0.08;
        const masterGain = ctx.createGain();
        masterGain.gain.value = ytmActiveRef.current
          ? ytmUserMutedRef.current
            ? 0
            : Math.max(0, Math.min(1, ytmUserVolumeRef.current / 100))
          : 0;

        source.connect(preamp);
        preamp.connect(bass);
        bass.connect(mid);
        mid.connect(presence);
        presence.connect(treble);
        treble.connect(compressor);
        compressor.connect(masterGain);
        masterGain.connect(ctx.destination);

        ytmAudioGraphRef.current = {
          ctx,
          source,
          preamp,
          bass,
          mid,
          presence,
          treble,
          compressor,
          masterGain,
        };
        ytmAudioElRef.current.volume = 1;
        applyMasteringEqNodes();
      } catch {
        // Native <audio> playback continues cleanly without Web Audio graph
      }
    };

    if (ctx.state === 'running') {
      attachWhenRunning();
    } else {
      void ctx
        .resume()
        .then(() => {
          attachWhenRunning();
        })
        .catch(() => {});
    }
  }, [ensureAudioElement, applyMasteringEqNodes]);

  useEffect(() => {
    if (shouldUseWebAudioMastering(ytMusicSoundProfile)) {
      ensureRunningMasteringGraph();
    }
    applyMasteringEqNodes();
  }, [ytMusicSoundProfile, ensureRunningMasteringGraph, applyMasteringEqNodes]);

  // Expose gesture-unlock hook so clicking any video card unlocks 48kHz AudioContext when Deep Bass is active
  useEffect(() => {
    if (!unlockHiFiAudioRef) return;
    unlockHiFiAudioRef.current = ensureRunningMasteringGraph;
    return () => {
      if (unlockHiFiAudioRef.current === ensureRunningMasteringGraph) {
        unlockHiFiAudioRef.current = null;
      }
    };
  }, [unlockHiFiAudioRef, ensureRunningMasteringGraph]);

  // Immediate fail-safe restoration back to YouTube native audio (zero video freeze or silence)
  const deactivateYouTubeMusicAudio = useCallback(
    (nextStatus: 'off' | 'loading' | 'fallback', clearSource = false) => {
      if (ytmLoadTimeoutRef.current !== null) {
        window.clearTimeout(ytmLoadTimeoutRef.current);
        ytmLoadTimeoutRef.current = null;
      }
      if (ytmBufferPauseTimerRef.current !== null) {
        window.clearTimeout(ytmBufferPauseTimerRef.current);
        ytmBufferPauseTimerRef.current = null;
      }
      ytmActiveRef.current = false;
      ytmActivatingRef.current = false;
      ytmStallSinceRef.current = null;
      ytmBufferingSinceRef.current = null;
      ytmDriftSamplesRef.current = [];
      ytmNudgingRef.current = false;

      const audioEl = ytmAudioElRef.current;
      if (audioEl) {
        try {
          audioEl.pause();
        } catch {}
        if (clearSource) {
          ytmLoadedVideoIdRef.current = '';
          try {
            audioEl.removeAttribute('src');
            audioEl.load();
          } catch {}
        }
      } else if (clearSource) {
        ytmLoadedVideoIdRef.current = '';
      }
      applyCompanionVolume(0, true, 0.015);

      // Always restore YouTube IFrame audio safely unless user explicitly muted
      const yt = ytPlayerRef.current;
      if (yt && ytReadyRef.current) {
        try {
          if (!ytmUserMutedRef.current) {
            yt.unMute?.();
          }
        } catch {}
      }

      if (nextStatus === 'off' || nextStatus === 'fallback') {
        updateYtmFormat(null);
      }
      updateYtmStatus(nextStatus);
    },
    [applyCompanionVolume, updateYtmFormat, updateYtmStatus]
  );

  const loadYouTubeMusicAudioStream = useCallback(
    (targetVideoId: string, startSec = 0) => {
      const audioEl = ensureAudioElement();
      if (!audioEl) return;

      const token = ++ytmLoadTokenRef.current;
      if (ytmLoadTimeoutRef.current !== null) {
        window.clearTimeout(ytmLoadTimeoutRef.current);
        ytmLoadTimeoutRef.current = null;
      }

      // Keep YouTube native audio unmuted while new YouTube Music stream connects
      deactivateYouTubeMusicAudio('loading', false);

      const canPlayOpus = audioEl.canPlayType('audio/ogg; codecs="opus"');
      const optimalFmt = selectOptimalYouTubeMusicFormat(canPlayOpus);
      ytmFormatRef.current = optimalFmt;
      const safeStart = Number.isFinite(startSec) && startSec >= 2 ? Math.floor(startSec) : 0;
      ytmStreamOffsetSecRef.current = 0;
      ytmLoadedVideoIdRef.current = targetVideoId;
      ytmLoadStartedAtRef.current = Date.now();

      void getYouTubeAudioStreamUrl(targetVideoId)
        .then((streamUrl) => {
          if (ytmLoadTokenRef.current !== token) return;
          audioEl.addEventListener(
            'loadedmetadata',
            () => {
              if (ytmLoadTokenRef.current !== token || safeStart <= 0) return;
              try {
                audioEl.currentTime = safeStart;
              } catch {
                // The stream may not expose seekable ranges yet; sync logic retries once buffered.
              }
            },
            { once: true }
          );
          audioEl.pause();
          audioEl.src = streamUrl;
          audioEl.load();

          // 16s safety timeout: keep native YouTube audio if the stream does not buffer.
          ytmLoadTimeoutRef.current = window.setTimeout(() => {
            if (ytmLoadTokenRef.current !== token) return;
            if (!ytmActiveRef.current && ytmStatusRef.current === 'loading') {
              deactivateYouTubeMusicAudio('fallback', true);
            }
          }, 16000);
        })
        .catch(() => {
          if (ytmLoadTokenRef.current === token) {
            deactivateYouTubeMusicAudio('fallback', true);
          }
        });
    },
    [ensureAudioElement, deactivateYouTubeMusicAudio]
  );

  // Atomically hands audio ownership from YouTube IFrame -> YouTube Music 48kHz stream with 65ms crossfade
  const activateYouTubeMusicAudio = useCallback(async () => {
    if (ytmActiveRef.current || ytmActivatingRef.current) return;
    if (ytmStatusRef.current !== 'loading' && ytmStatusRef.current !== 'active') return;
    const yt = ytPlayerRef.current;
    const audioEl = ytmAudioElRef.current;
    if (!yt || !ytReadyRef.current || !audioEl) return;
    if (audioEl.readyState < 2) return;

    // Stream has successfully buffered (>= HAVE_CURRENT_DATA): clear safety load timeout immediately!
    if (ytmLoadTimeoutRef.current !== null) {
      window.clearTimeout(ytmLoadTimeoutRef.current);
      ytmLoadTimeoutRef.current = null;
    }

    let ytState = -1;
    let ytTime = 0;
    let ytRate = 1;
    let ytVol = 100;
    try {
      ytState = typeof yt.getPlayerState === 'function' ? yt.getPlayerState() : -1;
      if (ytState !== 1) {
        // Video is paused/cued/waiting: mark stream ready (stops spinner immediately) while staying armed for play!
        updateYtmFormat(ytmFormatRef.current);
        updateYtmStatus('active');
        return;
      }
      ytTime = Number(yt.getCurrentTime?.() || 0);
      ytRate = Number(yt.getPlaybackRate?.() || 1) || 1;
      ytVol = Number(yt.getVolume?.() ?? 100);
      ytmUserMutedRef.current = Boolean(yt.isMuted?.());
      ytmUserVolumeRef.current = Number.isFinite(ytVol) ? ytVol : 100;
    } catch {
      return;
    }

    const tokenAtStart = ytmLoadTokenRef.current;
    // Union seekable + buffered so live chunked streams (where Chromium reports seekable=[0,0]) seek cleanly!
    const availableRanges: AudioSeekableRange[] = mergeTimeRanges(
      audioEl.seekable,
      audioEl.buffered
    );
    const bufferedEndSec =
      availableRanges.length > 0 ? availableRanges[availableRanges.length - 1].end : 0;

    const targetLocalSec = ytTime - ytmStreamOffsetSecRef.current;
    const elapsedLoadMs = Date.now() - ytmLoadStartedAtRef.current;
    const clampedTargetLocal = Math.max(0, targetLocalSec);

    if (Math.abs(targetLocalSec - audioEl.currentTime) > 0.35) {
      const canLocalSeek =
        targetLocalSec >= 0 &&
        availableRanges.some(
          (r) => targetLocalSec >= r.start - 0.05 && targetLocalSec <= r.end + 0.25
        );
      if (canLocalSeek) {
        try {
          audioEl.currentTime = clampedTargetLocal;
        } catch {}
      } else if (
        shouldWaitForGrowingBuffer({
          targetLocalSec,
          bufferedEndSec,
          streamOffsetSec: ytmStreamOffsetSecRef.current,
          elapsedLoadMs,
        })
      ) {
        // Stream is downloading at 4x-8x realtime from 0s; wait a moment for bufferedEnd to overtake ytTime
        return;
      } else if (targetLocalSec < -0.5 || targetLocalSec > bufferedEndSec + 0.5) {
        // Video is genuinely outside this stream's offset/buffer: reload directly at current ytTime
        const now = Date.now();
        if (now - ytmReloadCooldownRef.current > 2500) {
          ytmReloadCooldownRef.current = now;
          loadYouTubeMusicAudioStream(videoId, ytTime);
        }
        return;
      }
    }

    // Startup buffer safety gate: require >= 2.2s buffered ahead (or 1.0s after 4.5s on slow mobile networks,
    // or near end-of-track) before crossfading so playback never stutters in the first few seconds!
    const audioDur = Number.isFinite(audioEl.duration) && audioEl.duration > 0 ? audioEl.duration : 0;
    const nearTrackEnd = audioDur > 0 && clampedTargetLocal >= Math.max(0, audioDur - 2.4);
    const minAheadSec = nearTrackEnd ? 0.35 : elapsedLoadMs > 4500 ? 1.0 : 2.2;
    if (
      !hasSafePlaybackBufferAhead({
        targetLocalSec: clampedTargetLocal,
        ranges: availableRanges,
        readyState: audioEl.readyState,
        minBufferAheadSec: minAheadSec,
      })
    ) {
      return;
    }

    ytmActivatingRef.current = true;
    try {
      if (shouldUseWebAudioMastering(ytMusicSoundProfileRef.current) || ytmAudioGraphRef.current) {
        ensureRunningMasteringGraph();
      }
      setAudioPreservesPitch(audioEl, true);
      audioEl.playbackRate = Math.max(0.25, Math.min(4, ytRate));
      applyCompanionVolume(0, true, 0.01);
      await audioEl.play();

      // Verify state is still valid after async play() resolves
      if (
        ytmLoadTokenRef.current !== tokenAtStart ||
        !ytPlayerRef.current ||
        typeof ytPlayerRef.current.getPlayerState !== 'function' ||
        ytPlayerRef.current.getPlayerState() !== 1
      ) {
        audioEl.pause();
        ytmActivatingRef.current = false;
        return;
      }

      if (ytmLoadTimeoutRef.current !== null) {
        window.clearTimeout(ytmLoadTimeoutRef.current);
        ytmLoadTimeoutRef.current = null;
      }

      // Mute YouTube IFrame and fade YouTube Music 48kHz stream in over 65ms (zero click, zero double audio)
      try {
        ytPlayerRef.current.mute?.();
      } catch {}
      ytmActiveRef.current = true;
      ytmActivatingRef.current = false;
      ytmStallSinceRef.current = null;
      ytmBufferingSinceRef.current = null;
      ytmDriftSamplesRef.current = [];
      ytmNudgingRef.current = false;
      applyCompanionVolume(ytmUserVolumeRef.current, ytmUserMutedRef.current, 0.065);
      updateYtmFormat(ytmFormatRef.current);
      updateYtmStatus('active');
    } catch (err) {
      ytmActivatingRef.current = false;
      const errKind = classifyAudioPlayError(err);
      if (errKind === 'aborted') {
        return;
      }
      try {
        audioEl.pause();
      } catch {}
      if (errKind === 'autoplay-blocked') {
        // Stay armed in 'loading' (without timing out) so the user's next tap/click unlocks instantly!
        if (ytmLoadTimeoutRef.current !== null) {
          window.clearTimeout(ytmLoadTimeoutRef.current);
          ytmLoadTimeoutRef.current = null;
        }
        return;
      }
      deactivateYouTubeMusicAudio('fallback', false);
    }
  }, [
    videoId,
    ensureRunningMasteringGraph,
    applyCompanionVolume,
    loadYouTubeMusicAudioStream,
    updateYtmFormat,
    updateYtmStatus,
    deactivateYouTubeMusicAudio,
  ]);

  const activateYtmRef = useRef(activateYouTubeMusicAudio);
  activateYtmRef.current = activateYouTubeMusicAudio;

  // Draggable PiP MiniPlayer coordinates (sleek 16:9 box matching YouTube Android)
  const [miniPos, setMiniPos] = useState<MiniPlayerPosition>(() => {
    if (typeof window === 'undefined') return { x: 16, y: 16 };
    const isNarrow = window.innerWidth < 768;
    return getDefaultMiniPlayerPosition(
      window.innerWidth,
      window.innerHeight,
      isNarrow ? 208 : 300,
      isNarrow ? 117 : 169,
      getMiniPlayerSafeInsets(window.innerWidth)
    );
  });
  const [isMiniDragging, setIsMiniDragging] = useState(false);
  const [miniTransitionArmed, setMiniTransitionArmed] = useState(false);
  const miniDragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    vx: number;
    vy: number;
    boxW: number;
    boxH: number;
  } | null>(null);

  useEffect(() => {
    if (isMiniPlayer) {
      // Arm smooth position transition only AFTER first MiniPlayer paint so MiniPlayer lands cleanly
      setMiniTransitionArmed(false);
      const rafId = window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => setMiniTransitionArmed(true));
      });
      return () => window.cancelAnimationFrame(rafId);
    } else {
      setMiniTransitionArmed(false);
    }
  }, [isMiniPlayer]);

  // Measure outer stage for exact 16:9 contain-fit on short landscape or theater bands
  useEffect(() => {
    const el = stageOuterRef.current;
    if (!el || typeof window === 'undefined') return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const cs = window.getComputedStyle(el);
      const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
      const w = Math.max(0, Math.round(rect.width - padX));
      const h = Math.max(0, Math.round(rect.height - padY));
      setStageSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    measure();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(el);
    }
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
    };
  }, [isMiniPlayer, theaterMode, compactLandscape]);

  // Keep PiP inside viewport bounds on resize
  useEffect(() => {
    if (!isMiniPlayer || typeof window === 'undefined') return;
    const clamp = () => {
      const isNarrow = window.innerWidth < 768;
      const w = isNarrow ? 224 : 320;
      const h = isNarrow ? 154 : 210;
      setMiniPos((prev) =>
        clampMiniPlayerPosition(
          prev.x,
          prev.y,
          window.innerWidth,
          window.innerHeight,
          w,
          h,
          getMiniPlayerSafeInsets(window.innerWidth)
        )
      );
    };
    clamp();
    window.addEventListener('resize', clamp);
    return () => window.removeEventListener('resize', clamp);
  }, [isMiniPlayer]);

  // Expose seekToRef for chapter timestamps in Video Details
  const handleExternalSeek = useCallback((sec: number) => {
    const target = Math.max(0, Math.floor(sec));
    if (currentTimeRef) currentTimeRef.current = target;
    const yt = ytPlayerRef.current;
    if (yt && ytReadyRef.current && typeof yt.seekTo === 'function') {
      try {
        yt.seekTo(target, true);
        if (typeof yt.playVideo === 'function') {
          yt.playVideo();
        }
      } catch {}
    }
  }, [currentTimeRef]);

  const flashOsd = useCallback((text: string) => {
    setShortcutOsd({ text, key: Date.now() });
    if (osdTimerRef.current !== null) {
      window.clearTimeout(osdTimerRef.current);
    }
    osdTimerRef.current = window.setTimeout(() => {
      osdTimerRef.current = null;
      setShortcutOsd(null);
    }, 850);
  }, []);

  useEffect(() => {
    return () => {
      if (osdTimerRef.current !== null) {
        window.clearTimeout(osdTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (seekToRef) {
      seekToRef.current = handleExternalSeek;
    }
    return () => {
      if (seekToRef && seekToRef.current === handleExternalSeek) {
        seekToRef.current = null;
      }
    };
  }, [seekToRef, handleExternalSeek]);

  // Expose full YouTube Web keyboard shortcut command handle to parent WatchTab
  useEffect(() => {
    if (!playerCommandsRef) return;
    const handle: YouTubePlayerCommandHandle = {
      togglePlay: () => {
        const yt = ytPlayerRef.current;
        if (!yt || !ytReadyRef.current) return;
        try {
          const state = typeof yt.getPlayerState === 'function' ? yt.getPlayerState() : -1;
          if (state === 1) {
            yt.pauseVideo?.();
            setIsPlayingLocal(false);
            flashOsd(isVi ? '⏸ Tạm dừng' : '⏸ Paused');
          } else {
            yt.playVideo?.();
            setIsPlayingLocal(true);
            flashOsd(isVi ? '▶ Đang phát' : '▶ Playing');
          }
        } catch {}
      },
      seekBy: (deltaSec: number) => {
        const yt = ytPlayerRef.current;
        if (!yt || !ytReadyRef.current || typeof yt.seekTo !== 'function') return;
        try {
          const cur = Number(yt.getCurrentTime?.() || currentTimeRef?.current || 0);
          const dur = Number(yt.getDuration?.() || fallbackDuration || 0);
          const next = Math.max(0, dur > 0 ? Math.min(dur - 0.5, cur + deltaSec) : cur + deltaSec);
          yt.seekTo(next, true);
          if (currentTimeRef) currentTimeRef.current = next;
          flashOsd(deltaSec > 0 ? `⏩ +${deltaSec}s` : `⏪ ${deltaSec}s`);
        } catch {}
      },
      seekPercent: (percent: number) => {
        const yt = ytPlayerRef.current;
        if (!yt || !ytReadyRef.current || typeof yt.seekTo !== 'function') return;
        try {
          const dur = Number(yt.getDuration?.() || fallbackDuration || 0);
          if (dur <= 0) return;
          const target = Math.max(0, Math.min(dur - 1, (dur * percent) / 100));
          yt.seekTo(target, true);
          if (currentTimeRef) currentTimeRef.current = target;
          flashOsd(`${percent}%`);
        } catch {}
      },
      seekToStart: () => {
        handleExternalSeek(0);
        flashOsd('⏮ 0:00');
      },
      seekToEnd: () => {
        const yt = ytPlayerRef.current;
        const dur = Number(yt?.getDuration?.() || fallbackDuration || 0);
        if (dur > 2) {
          handleExternalSeek(Math.max(0, dur - 2));
          flashOsd('⏭');
        }
      },
      adjustVolume: (delta: number) => {
        const yt = ytPlayerRef.current;
        if (!yt || !ytReadyRef.current) return;
        try {
          const cur = ytmActiveRef.current
            ? ytmUserVolumeRef.current
            : Number(yt.getVolume?.() ?? 100);
          const next = Math.max(0, Math.min(100, Math.round(cur + delta)));
          ytmUserVolumeRef.current = next;
          if (next > 0) {
            ytmUserMutedRef.current = false;
          }
          if (ytmActiveRef.current) {
            applyCompanionVolume(next, ytmUserMutedRef.current, 0.03);
            yt.setVolume?.(next);
            yt.mute?.();
          } else {
            if (next > 0 && yt.isMuted?.()) {
              yt.unMute?.();
            }
            yt.setVolume?.(next);
          }
          flashOsd(next === 0 ? '🔇 0%' : `🔊 ${next}%`);
        } catch {}
      },
      toggleMute: () => {
        const yt = ytPlayerRef.current;
        if (!yt || !ytReadyRef.current) return;
        try {
          if (ytmActiveRef.current) {
            const nextMuted = !ytmUserMutedRef.current;
            ytmUserMutedRef.current = nextMuted;
            applyCompanionVolume(ytmUserVolumeRef.current, nextMuted, 0.03);
            yt.mute?.();
            flashOsd(
              nextMuted
                ? isVi
                  ? '🔇 Đã tắt tiếng'
                  : '🔇 Muted'
                : `🔊 ${ytmUserVolumeRef.current}%`
            );
          } else if (yt.isMuted?.()) {
            ytmUserMutedRef.current = false;
            yt.unMute?.();
            const vol = Number(yt.getVolume?.() ?? 100);
            flashOsd(`🔊 ${vol}%`);
          } else {
            ytmUserMutedRef.current = true;
            yt.mute?.();
            flashOsd(isVi ? '🔇 Đã tắt tiếng' : '🔇 Muted');
          }
        } catch {}
      },
      toggleFullscreen: () => {
        const target = stageOuterRef.current;
        if (!target || typeof document === 'undefined') return;
        if (document.fullscreenElement) {
          void document.exitFullscreen?.().catch(() => {});
        } else {
          void target.requestFullscreen?.().catch(() => {});
        }
      },
      adjustPlaybackRate: (delta: number) => {
        const yt = ytPlayerRef.current;
        if (!yt || !ytReadyRef.current || typeof yt.setPlaybackRate !== 'function') return;
        try {
          const cur = Number(yt.getPlaybackRate?.() || 1);
          const next = stepPlaybackRate(cur, delta);
          yt.setPlaybackRate(next);
          flashOsd(`${next}x`);
        } catch {}
      },
      toggleCaptions: () => {
        const yt = ytPlayerRef.current;
        if (!yt || !ytReadyRef.current) return;
        try {
          const next = !captionsOnRef.current;
          captionsOnRef.current = next;
          if (next) {
            yt.loadModule?.('captions');
            yt.setOption?.('captions', 'track', { languageCode: isVi ? 'vi' : 'en' });
            flashOsd(isVi ? 'CC Phụ đề: Bật' : 'CC Captions: On');
          } else {
            yt.unloadModule?.('captions');
            flashOsd(isVi ? 'CC Phụ đề: Tắt' : 'CC Captions: Off');
          }
        } catch {}
      },
    };
    playerCommandsRef.current = handle;
    return () => {
      if (playerCommandsRef.current === handle) {
        playerCommandsRef.current = null;
      }
    };
  }, [
    playerCommandsRef,
    currentTimeRef,
    fallbackDuration,
    handleExternalSeek,
    flashOsd,
    isVi,
    applyCompanionVolume,
  ]);

  // Prevent mobile/desktop screen sleep using standard Screen Wake Lock API without spawning
  // extra Web Audio oscillators that force Android browsers into crackly low-latency mixer buffers
  useEffect(() => {
    const ctrl = createScreenWakeLockController({
      onStatusChange: setWakeLockActive,
    });
    wakeLockCtrlRef.current = ctrl;
    return () => {
      wakeLockCtrlRef.current = null;
      void ctrl.dispose();
    };
  }, []);

  useEffect(() => {
    const shouldKeepAwake = Boolean(videoId) && (isPlayingLocal || !isMiniPlayer);
    void wakeLockCtrlRef.current?.setDesiredActive(shouldKeepAwake);
  }, [videoId, isPlayingLocal, isMiniPlayer]);

  // Launch OS-level Document Picture-in-Picture window (floats over Home screen / other apps on supported browsers)
  const handleEnterSystemPip = useCallback(async (): Promise<boolean> => {
    if (!videoId) return false;
    const currentSec = Number(
      ytPlayerRef.current?.getCurrentTime?.() || currentTimeRef?.current || 0
    );
    const pipWin = await openSystemDocumentPipWindow({
      videoId,
      title,
      startSeconds: currentSec,
      isLive,
      onClose: () => {
        systemPipActiveRef.current = false;
        try {
          ytPlayerRef.current?.playVideo?.();
        } catch {}
      },
    });
    if (pipWin) {
      systemPipActiveRef.current = true;
      deactivateYouTubeMusicAudio('off', false);
      try {
        ytPlayerRef.current?.pauseVideo?.();
      } catch {}
      return true;
    }
    return false;
  }, [videoId, title, isLive, currentTimeRef, deactivateYouTubeMusicAudio]);

  useEffect(() => {
    if (!triggerSystemPipRef) return;
    triggerSystemPipRef.current = async () => {
      const opened = await handleEnterSystemPip();
      if (!opened) {
        if (onMinimize && !isMiniPlayer) {
          onMinimize();
        }
        showToast(
          isVi
            ? 'Trình duyệt di động này chưa cho phép web tự mở PiP ngoài hệ thống — đã bật thu nhỏ trong ứng dụng.'
            : 'This browser restricts web auto-PiP outside the tab — minimized to in-app MiniPlayer.',
          3200
        );
      }
      return opened;
    };
    return () => {
      triggerSystemPipRef.current = null;
    };
  }, [triggerSystemPipRef, handleEnterSystemPip, onMinimize, isMiniPlayer, showToast, isVi]);

  // Sync Media Session metadata, lock-screen controls & OS auto-PiP action handler
  useEffect(() => {
    if (!videoId) return;
    const currentDur = (() => {
      try {
        return ytPlayerRef.current?.getDuration?.() || 0;
      } catch {
        return 0;
      }
    })();
    const currentPos = (() => {
      try {
        return ytPlayerRef.current?.getCurrentTime?.() || 0;
      } catch {
        return 0;
      }
    })();
    updateBrowserMediaSession({
      title,
      artist: author || 'OmniTube',
      album: 'OmniTube PRO',
      artworkUrl: posterUrl || `https://i.ytimg.com/vi/${videoId}/hq720.jpg`,
      isPlaying: isPlayingLocal,
      duration: currentDur > 0 ? currentDur : undefined,
      position: currentDur > 0 ? currentPos : undefined,
      onPlay: () => {
        try {
          ytPlayerRef.current?.playVideo?.();
        } catch {}
      },
      onPause: () => {
        try {
          ytPlayerRef.current?.pauseVideo?.();
        } catch {}
      },
      onNextTrack: hasNextVideo ? () => onPlayNextRef.current() : undefined,
      onSeekTo: (seekTime) => {
        try {
          ytPlayerRef.current?.seekTo?.(Math.max(0, seekTime), true);
        } catch {}
      },
      onSeekBackward: (offset) => {
        try {
          const cur = ytPlayerRef.current?.getCurrentTime?.() || 0;
          ytPlayerRef.current?.seekTo?.(Math.max(0, cur - offset), true);
        } catch {}
      },
      onSeekForward: (offset) => {
        try {
          const cur = ytPlayerRef.current?.getCurrentTime?.() || 0;
          ytPlayerRef.current?.seekTo?.(cur + offset, true);
        } catch {}
      },
      onEnterPictureInPicture: autoPipOnLeave
        ? () => {
            void handleEnterSystemPip();
          }
        : undefined,
    });
  }, [
    videoId,
    title,
    author,
    posterUrl,
    isPlayingLocal,
    hasNextVideo,
    autoPipOnLeave,
    handleEnterSystemPip,
  ]);

  // Attempt OS PiP automatically when leaving the browser tab / going to Home screen if enabled
  useEffect(() => {
    if (!autoPipOnLeave || !videoId || typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && isPlayingLocal) {
        void handleEnterSystemPip();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [autoPipOnLeave, videoId, isPlayingLocal, handleEnterSystemPip]);

  // Mount Official Native YouTube IFrame Player (100% Native YouTube controls & fullscreen)
  useEffect(() => {
    if (!videoId || !ytHostRef.current) return;

    // Fast path: player already mounted -> switch video directly without recreating iframe
    if (ytPlayerRef.current && ytReadyRef.current && loadedVideoIdRef.current !== videoId) {
      loadedVideoIdRef.current = videoId;
      try {
        const startSeconds =
          !isLiveRef.current && initialStartRef.current > 2
            ? Math.floor(initialStartRef.current)
            : 0;
        ytPlayerRef.current.loadVideoById({
          videoId,
          startSeconds,
        });
      } catch {}
      return;
    }

    if (ytPlayerRef.current) return;

    let cancelled = false;
    setApiFailed(false);

    loadYouTubeIframeAPI()
      .then((YT) => {
        if (cancelled || !ytHostRef.current) return;
        ytHostRef.current.innerHTML = '';
        const mountDiv = document.createElement('div');
        mountDiv.style.width = '100%';
        mountDiv.style.height = '100%';
        ytHostRef.current.appendChild(mountDiv);

        loadedVideoIdRef.current = videoId;
        const startSeconds =
          !isLiveRef.current && initialStartRef.current > 2
            ? Math.floor(initialStartRef.current)
            : undefined;

        const localeParams = buildYouTubePlayerLocaleParams(lang);
        const player = new YT.Player(mountDiv, {
          width: '100%',
          height: '100%',
          videoId,
          playerVars: {
            autoplay: 1,
            controls: 1,
            fs: 1,
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            iv_load_policy: 3,
            enablejsapi: 1,
            hl: localeParams.hl,
            cc_lang_pref: localeParams.cc_lang_pref,
            ...(startSeconds ? { start: startSeconds } : {}),
            origin: window.location.origin,
          },
          events: {
            onReady: (ev: any) => {
              if (cancelled) return;
              ytReadyRef.current = true;
              const iframeEl: HTMLIFrameElement | null = ev.target?.getIframe?.() || null;
              if (iframeEl) {
                iframeEl.style.width = '100%';
                iframeEl.style.height = '100%';
                iframeEl.style.border = '0';
                iframeEl.style.display = 'block';
                iframeEl.removeAttribute('allowfullscreen');
                iframeEl.setAttribute(
                  'allow',
                  'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen'
                );
              }
              try {
                const levels: string[] = Array.isArray(ev.target?.getAvailableQualityLevels?.())
                  ? ev.target.getAvailableQualityLevels()
                  : [];
                const activeLvl = String(ev.target?.getPlaybackQuality?.() || '');
                if (levels.length > 0) {
                  onAvailableQualitiesChangeRef.current?.(levels, activeLvl);
                }
                const targetLvl = resolutionIdToYouTubeApiLevel(selectedQualityRef.current);
                if (targetLvl !== 'default') {
                  ev.target?.setPlaybackQualityRange?.(targetLvl, targetLvl);
                  ev.target?.setPlaybackQuality?.(targetLvl);
                }
                ev.target?.playVideo?.();
              } catch {}
            },
            onPlaybackQualityChange: (ev: any) => {
              if (cancelled) return;
              try {
                const levels: string[] = Array.isArray(ev.target?.getAvailableQualityLevels?.())
                  ? ev.target.getAvailableQualityLevels()
                  : [];
                const activeLvl = String(ev.data || ev.target?.getPlaybackQuality?.() || '');
                if (levels.length > 0) {
                  onAvailableQualitiesChangeRef.current?.(levels, activeLvl);
                }
              } catch {}
            },
            onStateChange: (ev: any) => {
              if (cancelled) return;
              const state = ev.data;
              if (state === 1 || state === 3) {
                setIsPlayingLocal(true);
                if (state === 3) {
                  // Debounce brief YouTube buffering flickers (240ms) so micro-stalls don't chop audio
                  if (ytmBufferingSinceRef.current === null) {
                    ytmBufferingSinceRef.current = Date.now();
                  }
                  if (ytmBufferPauseTimerRef.current === null) {
                    ytmBufferPauseTimerRef.current = window.setTimeout(() => {
                      ytmBufferPauseTimerRef.current = null;
                      try {
                        const curState = ytPlayerRef.current?.getPlayerState?.();
                        if (
                          curState === 3 &&
                          ytmActiveRef.current &&
                          ytmAudioElRef.current &&
                          !ytmAudioElRef.current.paused
                        ) {
                          ytmAudioElRef.current.pause();
                        }
                      } catch {}
                    }, 240);
                  }
                } else if (state === 1) {
                  ytmBufferingSinceRef.current = null;
                  if (ytmBufferPauseTimerRef.current !== null) {
                    window.clearTimeout(ytmBufferPauseTimerRef.current);
                    ytmBufferPauseTimerRef.current = null;
                  }
                  onPlaybackActiveChangeRef.current?.(true);
                  if (ytmActiveRef.current && ytmAudioElRef.current?.paused) {
                    try {
                      const ytCur = Number(ev.target?.getCurrentTime?.() || 0);
                      const targetLocal = ytCur - ytmStreamOffsetSecRef.current;
                      ytmDriftSamplesRef.current = [];
                      ytmNudgingRef.current = false;
                      // Only hard-seek on resume if drift exceeds 0.85s (avoids resume clicks/stutters)
                      if (
                        targetLocal >= 0 &&
                        Math.abs(targetLocal - ytmAudioElRef.current.currentTime) > 0.85
                      ) {
                        const ranges = mergeTimeRanges(
                          ytmAudioElRef.current.seekable,
                          ytmAudioElRef.current.buffered
                        );
                        if (
                          ranges.some(
                            (r) => targetLocal >= r.start - 0.05 && targetLocal <= r.end + 0.2
                          )
                        ) {
                          ytmAudioElRef.current.currentTime = targetLocal;
                        }
                      }
                      void ytmAudioElRef.current.play().catch(() => {});
                    } catch {}
                  } else if (
                    !ytmActiveRef.current &&
                    (ytmStatusRef.current === 'loading' || ytmStatusRef.current === 'active') &&
                    ytmAudioElRef.current &&
                    ytmAudioElRef.current.readyState >= 2
                  ) {
                    void activateYtmRef.current();
                  }
                  try {
                    const levels: string[] = Array.isArray(ev.target?.getAvailableQualityLevels?.())
                      ? ev.target.getAvailableQualityLevels()
                      : [];
                    const activeLvl = String(ev.target?.getPlaybackQuality?.() || '');
                    if (levels.length > 0) {
                      onAvailableQualitiesChangeRef.current?.(levels, activeLvl);
                    }
                  } catch {}
                }
              } else if (state === 2) {
                ytmBufferingSinceRef.current = null;
                if (ytmBufferPauseTimerRef.current !== null) {
                  window.clearTimeout(ytmBufferPauseTimerRef.current);
                  ytmBufferPauseTimerRef.current = null;
                }
                setIsPlayingLocal(false);
                onPlaybackActiveChangeRef.current?.(false);
                if (ytmAudioElRef.current && !ytmAudioElRef.current.paused) {
                  try {
                    ytmAudioElRef.current.pause();
                  } catch {}
                }
                try {
                  const cur = Number(ev.target?.getCurrentTime?.() || 0);
                  const dur = Number(ev.target?.getDuration?.() || fallbackDurationRef.current || 0);
                  if (currentTimeRef) currentTimeRef.current = cur;
                  if (dur > 0) setProgressRatio(Math.min(1, Math.max(0, cur / dur)));
                  onProgressReportRef.current?.(cur, dur, true);
                } catch {}
              } else if (state === 0) {
                ytmBufferingSinceRef.current = null;
                if (ytmBufferPauseTimerRef.current !== null) {
                  window.clearTimeout(ytmBufferPauseTimerRef.current);
                  ytmBufferPauseTimerRef.current = null;
                }
                setIsPlayingLocal(false);
                onPlaybackActiveChangeRef.current?.(false);
                if (ytmAudioElRef.current && !ytmAudioElRef.current.paused) {
                  try {
                    ytmAudioElRef.current.pause();
                  } catch {}
                }
                try {
                  const dur = Number(ev.target?.getDuration?.() || fallbackDurationRef.current || 0);
                  if (currentTimeRef) currentTimeRef.current = dur;
                  setProgressRatio(1);
                  onProgressReportRef.current?.(dur, dur, true);
                } catch {}
                if (autoplayNextRef.current && hasNextVideoRef.current && !isLiveRef.current) {
                  onPlayNextRef.current();
                }
              }
            },
            onError: () => {
              if (cancelled) return;
              ytmBufferingSinceRef.current = null;
              if (ytmBufferPauseTimerRef.current !== null) {
                window.clearTimeout(ytmBufferPauseTimerRef.current);
                ytmBufferPauseTimerRef.current = null;
              }
              setIsPlayingLocal(false);
              onPlaybackActiveChangeRef.current?.(false);
              if (ytmAudioElRef.current && !ytmAudioElRef.current.paused) {
                try {
                  ytmAudioElRef.current.pause();
                } catch {}
              }
            },
          },
        });

        ytPlayerRef.current = player;
      })
      .catch(() => {
        if (!cancelled) {
          setApiFailed(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [videoId, currentTimeRef]);

  // Apply adaptive quality selection directly to official YouTube Player API
  useEffect(() => {
    const yt = ytPlayerRef.current;
    if (!yt || !ytReadyRef.current) return;
    const ytLvl = resolutionIdToYouTubeApiLevel(selectedQuality);
    try {
      if (ytLvl === 'default') {
        yt.setPlaybackQualityRange?.('default', 'highres');
        yt.setPlaybackQuality?.('default');
      } else {
        yt.setPlaybackQualityRange?.(ytLvl, ytLvl);
        yt.setPlaybackQuality?.(ytLvl);
      }
    } catch {}
  }, [selectedQuality, videoId]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (ytmLoadTimeoutRef.current !== null) {
        window.clearTimeout(ytmLoadTimeoutRef.current);
        ytmLoadTimeoutRef.current = null;
      }
      if (ytmBufferPauseTimerRef.current !== null) {
        window.clearTimeout(ytmBufferPauseTimerRef.current);
        ytmBufferPauseTimerRef.current = null;
      }
      if (ytmNativeFadeRafRef.current !== null) {
        window.cancelAnimationFrame(ytmNativeFadeRafRef.current);
        ytmNativeFadeRafRef.current = null;
      }
      ytmActiveRef.current = false;
      const audioEl = ytmAudioElRef.current;
      if (audioEl) {
        try {
          audioEl.pause();
          audioEl.removeAttribute('src');
          audioEl.load();
        } catch {}
        ytmAudioElRef.current = null;
      }
      const graph = ytmAudioGraphRef.current;
      if (graph) {
        try {
          void graph.ctx.close();
        } catch {}
        ytmAudioGraphRef.current = null;
      } else if (ytmPendingCtxRef.current) {
        try {
          void ytmPendingCtxRef.current.close();
        } catch {}
      }
      ytmPendingCtxRef.current = null;
      try {
        ytPlayerRef.current?.destroy?.();
      } catch {}
      ytPlayerRef.current = null;
      ytReadyRef.current = false;
      loadedVideoIdRef.current = '';
    };
  }, []);

  // Load, reuse buffered, or disable YouTube Music 48kHz audio stream whenever videoId / toggle / retry changes
  useEffect(() => {
    const isManualRetry = ytMusicRetrySignal !== ytmLastRetrySignalRef.current;
    ytmLastRetrySignalRef.current = ytMusicRetrySignal;

    const shouldUse = shouldAttemptYouTubeMusicAudio({
      enabled: effectiveYtMusicEnabled,
      isLive,
      videoId,
      apiFailed,
      isSystemPipActive: systemPipActiveRef.current,
    });

    if (!shouldUse) {
      // If user merely toggled OFF on the SAME video, keep <audio> buffered in memory for <65ms instant re-enable!
      const mustClearSource =
        !videoId || isLive || apiFailed || systemPipActiveRef.current || ytmLoadedVideoIdRef.current !== videoId;
      deactivateYouTubeMusicAudio('off', mustClearSource);
      return;
    }

    const audioEl = ensureAudioElement();
    if (!audioEl) return;

    // Read LIVE playback time when toggling ON mid-video (never stale initialStartRef!)
    let liveYtSec = !isLive && initialStartRef.current > 2 ? Math.floor(initialStartRef.current) : 0;
    try {
      const yt = ytPlayerRef.current;
      if (yt && ytReadyRef.current && loadedVideoIdRef.current === videoId) {
        const cur = Number(yt.getCurrentTime?.() || 0);
        if (Number.isFinite(cur) && cur >= 2) {
          liveYtSec = Math.floor(cur);
        }
      }
    } catch {}

    // Instant Off -> On reuse fast path: if same video is ALREADY buffered in <audio>, reactivate in <65ms!
    let reusedBuffered = false;
    if (
      !isManualRetry &&
      ytmLoadedVideoIdRef.current === videoId &&
      Boolean(audioEl.getAttribute('src')) &&
      audioEl.readyState >= 2
    ) {
      const ranges = mergeTimeRanges(audioEl.seekable, audioEl.buffered);
      const targetLocal = liveYtSec - ytmStreamOffsetSecRef.current;
      const isCovered =
        targetLocal >= 0 &&
        ranges.some((r) => targetLocal >= r.start - 0.1 && targetLocal <= r.end + 0.5);
      if (isCovered || (ytmStreamOffsetSecRef.current === 0 && targetLocal <= 10)) {
        reusedBuffered = true;
        ytmLoadStartedAtRef.current = Date.now();
        updateYtmStatus('loading');
        void activateYouTubeMusicAudio();
      }
    }

    if (!reusedBuffered) {
      // If video is near the beginning (< 8s), start from 0 so we hit the prewarmed/cached 0s stream!
      const loadStartOffset = liveYtSec >= 8 ? liveYtSec : 0;
      loadYouTubeMusicAudioStream(videoId, loadStartOffset);
    }

    const onCanPlay = () => {
      if (!ytmActiveRef.current && (ytmStatusRef.current === 'loading' || ytmStatusRef.current === 'active')) {
        void activateYouTubeMusicAudio();
      }
    };
    const onProgress = () => {
      if (
        !ytmActiveRef.current &&
        (ytmStatusRef.current === 'loading' || ytmStatusRef.current === 'active') &&
        audioEl.readyState >= 2
      ) {
        void activateYouTubeMusicAudio();
      }
    };
    const onAudioError = () => {
      // Ignore spurious error events after explicit clear or when already off
      if (!audioEl.getAttribute('src') || ytmStatusRef.current === 'off') return;
      // Instant fail-safe: immediately hand back to YouTube native audio so video never breaks
      deactivateYouTubeMusicAudio('fallback', false);
    };
    const onGestureUnlock = () => {
      ensureRunningMasteringGraph();
      if (
        !ytmActiveRef.current &&
        (ytmStatusRef.current === 'loading' || ytmStatusRef.current === 'active') &&
        audioEl.readyState >= 2
      ) {
        void activateYouTubeMusicAudio();
      }
    };

    audioEl.addEventListener('loadeddata', onCanPlay);
    audioEl.addEventListener('canplay', onCanPlay);
    audioEl.addEventListener('canplaythrough', onCanPlay);
    audioEl.addEventListener('progress', onProgress);
    audioEl.addEventListener('error', onAudioError);
    window.addEventListener('pointerdown', onGestureUnlock, { passive: true });
    window.addEventListener('keydown', onGestureUnlock, { passive: true });

    return () => {
      audioEl.removeEventListener('loadeddata', onCanPlay);
      audioEl.removeEventListener('canplay', onCanPlay);
      audioEl.removeEventListener('canplaythrough', onCanPlay);
      audioEl.removeEventListener('progress', onProgress);
      audioEl.removeEventListener('error', onAudioError);
      window.removeEventListener('pointerdown', onGestureUnlock);
      window.removeEventListener('keydown', onGestureUnlock);
    };
  }, [
    effectiveYtMusicEnabled,
    ytMusicRetrySignal,
    isLive,
    videoId,
    apiFailed,
    deactivateYouTubeMusicAudio,
    loadYouTubeMusicAudioStream,
    ensureAudioElement,
    activateYouTubeMusicAudio,
    ensureRunningMasteringGraph,
    updateYtmStatus,
  ]);

  // Jitter-resistant 380ms PLL sync monitor: median-filtered drift with wide zero-WSOLA deadband
  // keeps YouTube Music audio smoothly phase-locked without playbackRate crackle or phantom seeks
  useEffect(() => {
    const shouldUse = shouldAttemptYouTubeMusicAudio({
      enabled: effectiveYtMusicEnabled,
      isLive,
      videoId,
      apiFailed,
      isSystemPipActive: systemPipActiveRef.current,
    });
    if (!shouldUse) return;

    const timer = window.setInterval(() => {
      const yt = ytPlayerRef.current;
      const audioEl = ytmAudioElRef.current;
      if (!yt || !ytReadyRef.current || !audioEl) return;

      let ytState = -1;
      let ytTime = 0;
      let ytRate = 1;
      let ytVol = 100;
      let ytMuted = false;
      try {
        ytState = typeof yt.getPlayerState === 'function' ? yt.getPlayerState() : -1;
        ytTime = Number(yt.getCurrentTime?.() || 0);
        ytRate = Number(yt.getPlaybackRate?.() || 1) || 1;
        ytVol = Number(yt.getVolume?.() ?? 100);
        ytMuted = Boolean(yt.isMuted?.());
      } catch {
        return;
      }

      // If buffered and armed (or still loading) while video plays, hand off smoothly
      if (!ytmActiveRef.current) {
        if (
          (ytmStatusRef.current === 'loading' || ytmStatusRef.current === 'active') &&
          ytState === 1 &&
          audioEl.readyState >= 2
        ) {
          void activateYouTubeMusicAudio();
        }
        return;
      }

      // Video paused / ended -> pause immediately; brief buffering (state 3) debounced by 240ms
      if (ytState === 3) {
        if (ytmBufferingSinceRef.current === null) {
          ytmBufferingSinceRef.current = Date.now();
        }
        if (Date.now() - ytmBufferingSinceRef.current >= 240 && !audioEl.paused) {
          try {
            audioEl.pause();
          } catch {}
        }
        ytmStallSinceRef.current = null;
        return;
      }
      ytmBufferingSinceRef.current = null;

      if (ytState !== 1) {
        if (!audioEl.paused) {
          try {
            audioEl.pause();
          } catch {}
        }
        ytmStallSinceRef.current = null;
        return;
      }

      // Double-audio prevention & YouTube iframe volume-slider mirroring:
      // If user dragged YouTube's volume bar (which unmutes YT), mirror volume and re-mute YT instantly
      if (!ytMuted) {
        if (Number.isFinite(ytVol)) {
          ytmUserVolumeRef.current = ytVol;
          ytmUserMutedRef.current = ytVol === 0;
        }
        applyCompanionVolume(ytmUserVolumeRef.current, ytmUserMutedRef.current, 0.03);
        try {
          yt.mute?.();
        } catch {}
      } else if (Number.isFinite(ytVol) && Math.abs(ytVol - ytmUserVolumeRef.current) >= 1) {
        ytmUserVolumeRef.current = ytVol;
        applyCompanionVolume(ytmUserVolumeRef.current, ytmUserMutedRef.current, 0.03);
      }

      // Stall watchdog: if companion audio is stuck buffering > 2.8s during playback, hand back to YouTube audio
      if (audioEl.readyState < 2) {
        if (ytmStallSinceRef.current === null) {
          ytmStallSinceRef.current = Date.now();
        } else if (Date.now() - ytmStallSinceRef.current > 2800) {
          deactivateYouTubeMusicAudio('fallback', false);
        }
        return;
      }
      ytmStallSinceRef.current = null;

      // Resume companion audio if video resumed from pause/buffering
      if (audioEl.paused) {
        void audioEl.play().catch((err) => {
          const kind = classifyAudioPlayError(err);
          if (kind !== 'aborted' && kind !== 'autoplay-blocked') {
            deactivateYouTubeMusicAudio('fallback', false);
          }
        });
      }

      const seekableRanges = mergeTimeRanges(audioEl.seekable, audioEl.buffered);
      const rawDrift = ytTime - (ytmStreamOffsetSecRef.current + audioEl.currentTime);
      if (Number.isFinite(rawDrift)) {
        const samples = ytmDriftSamplesRef.current;
        samples.push(rawDrift);
        if (samples.length > 4) samples.shift();
      }
      const smoothedDriftSec = computeSmoothedDrift(ytmDriftSamplesRef.current);

      const action = computeAudioSyncAction({
        ytTimeSec: ytTime,
        audioLocalTimeSec: audioEl.currentTime,
        audioStreamOffsetSec: ytmStreamOffsetSecRef.current,
        ytPlaybackRate: ytRate,
        seekableRanges,
        isYtPlaying: ytState === 1,
        smoothedDriftSec,
        isCurrentlyNudging: ytmNudgingRef.current,
      });

      if (action.kind === 'pause') {
        if (!audioEl.paused) {
          try {
            audioEl.pause();
          } catch {}
        }
      } else if (action.kind === 'hold') {
        ytmNudgingRef.current = false;
        setAudioPreservesPitch(audioEl, true);
        if (Math.abs(audioEl.playbackRate - action.targetRate) > 0.001) {
          try {
            audioEl.playbackRate = action.targetRate;
          } catch {}
        }
      } else if (action.kind === 'pll-nudge') {
        ytmNudgingRef.current = true;
        // Bypass Chromium's crackly WSOLA overlap-add time-stretcher during tiny ±1.5% PLL glides!
        setAudioPreservesPitch(audioEl, false);
        if (Math.abs(audioEl.playbackRate - action.targetRate) > 0.003) {
          try {
            audioEl.playbackRate = action.targetRate;
          } catch {}
        }
      } else if (action.kind === 'local-seek') {
        ytmDriftSamplesRef.current = [];
        ytmNudgingRef.current = false;
        setAudioPreservesPitch(audioEl, true);
        try {
          audioEl.currentTime = action.targetLocalSec;
          audioEl.playbackRate = action.targetRate;
        } catch {}
      } else if (action.kind === 'reload-stream') {
        const now = Date.now();
        if (now - ytmReloadCooldownRef.current > 2200) {
          ytmReloadCooldownRef.current = now;
          ytmDriftSamplesRef.current = [];
          ytmNudgingRef.current = false;
          // Temporarily restore YouTube audio while new seeked YouTube Music offset buffers -> zero silence!
          loadYouTubeMusicAudioStream(videoId, action.startSec);
        }
      }
    }, 380);

    return () => window.clearInterval(timer);
  }, [
    effectiveYtMusicEnabled,
    isLive,
    videoId,
    apiFailed,
    activateYouTubeMusicAudio,
    applyCompanionVolume,
    deactivateYouTubeMusicAudio,
    loadYouTubeMusicAudioStream,
  ]);

  // Lightweight 1Hz playback progress sync for watch history & timestamped sharing
  useEffect(() => {
    const id = window.setInterval(() => {
      const yt = ytPlayerRef.current;
      if (!yt || !ytReadyRef.current) return;
      try {
        const state = typeof yt.getPlayerState === 'function' ? yt.getPlayerState() : -1;
        if (state === 1) {
          const cur = Number(yt.getCurrentTime?.() || 0);
          const dur = Number(yt.getDuration?.() || fallbackDurationRef.current || 0);
          if (currentTimeRef) currentTimeRef.current = cur;
          if (dur > 0) setProgressRatio(Math.min(1, Math.max(0, cur / dur)));
          onProgressReportRef.current?.(cur, dur, false);
        }
      } catch {}
    }, 1000);
    return () => window.clearInterval(id);
  }, [currentTimeRef]);

  const miniContainerRef = useRef<HTMLDivElement | null>(null);
  const miniLivePosRef = useRef<{ x: number; y: number }>(miniPos);
  miniLivePosRef.current = miniPos;
  const miniDragRafRef = useRef<number | null>(null);
  const miniPendingPosRef = useRef<{ x: number; y: number } | null>(null);
  const [miniEntryVars, setMiniEntryVars] = useState<{
    fromX: number;
    fromY: number;
    fromScale: number;
  }>({ fromX: -36, fromY: -72, fromScale: 1.16 });

  const resolveMiniBoxDimensions = useCallback(() => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const boxW = w < 768 ? 208 : w < 1024 ? 272 : 316;
    return { boxW, boxH: Math.round((boxW * 9) / 16) };
  }, []);

  // MiniPlayer Drag & Tap-to-Expand Handlers (zero React re-renders per frame via rAF direct GPU transform!)
  const handleMiniDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isMiniPlayer || (e.target as HTMLElement).closest('button')) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    const { boxW, boxH } = resolveMiniBoxDimensions();
    const cur = miniLivePosRef.current;
    miniDragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: cur.x,
      originY: cur.y,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTime: performance.now(),
      vx: 0,
      vy: 0,
      boxW,
      boxH,
    };
    setIsMiniDragging(true);
  };

  const handleMiniDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = miniDragRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    const now = performance.now();
    const dt = Math.max(8, now - st.lastTime);
    st.vx = (e.clientX - st.lastX) / dt;
    st.vy = (e.clientY - st.lastY) / dt;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.lastTime = now;

    const next = clampMiniPlayerPosition(
      st.originX + (e.clientX - st.startClientX),
      st.originY + (e.clientY - st.startClientY),
      window.innerWidth,
      window.innerHeight,
      st.boxW,
      st.boxH,
      getMiniPlayerDragBoundsInsets()
    );
    miniLivePosRef.current = next;
    miniPendingPosRef.current = next;

    if (miniDragRafRef.current === null) {
      miniDragRafRef.current = window.requestAnimationFrame(() => {
        miniDragRafRef.current = null;
        const p = miniPendingPosRef.current;
        if (p && miniContainerRef.current) {
          miniContainerRef.current.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
        }
      });
    }
  };

  const handleMiniDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = miniDragRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    miniDragRef.current = null;
    if (miniDragRafRef.current !== null) {
      window.cancelAnimationFrame(miniDragRafRef.current);
      miniDragRafRef.current = null;
    }
    setIsMiniDragging(false);

    const movedDist = Math.hypot(e.clientX - st.startClientX, e.clientY - st.startClientY);
    if (movedDist < 8 && onExpandFromMini) {
      onExpandFromMini();
      return;
    }

    const cur = miniLivePosRef.current;
    const projected = projectMiniPlayerInertia(
      cur.x,
      cur.y,
      st.vx,
      st.vy,
      window.innerWidth,
      window.innerHeight,
      st.boxW,
      st.boxH,
      getMiniPlayerDragBoundsInsets()
    );
    miniLivePosRef.current = projected;
    setMiniPos(projected);
  };

  // Clear pending detach timer & rAF whenever player switches mode or unmounts
  useEffect(() => {
    setIsMinimizingOut(false);
    if (minimizeTimerRef.current !== null) {
      window.clearTimeout(minimizeTimerRef.current);
      minimizeTimerRef.current = null;
    }
  }, [isMiniPlayer, videoId]);

  useEffect(() => {
    return () => {
      if (minimizeTimerRef.current !== null) {
        window.clearTimeout(minimizeTimerRef.current);
      }
      if (miniDragRafRef.current !== null) {
        window.cancelAnimationFrame(miniDragRafRef.current);
      }
    };
  }, []);

  // Silky, GPU-composited FLIP-guided minimize animation when clicking the Watch minimize arrow (v)
  const triggerSlowMinimize = useCallback(() => {
    if (!onMinimize || isMiniPlayer || isMinimizingOut) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const timing = computeMinimizeChoreographyTiming({
      source: 'arrow',
      reducedMotion: prefersReduced,
    });
    if (timing.detachDurationMs <= 0) {
      onMinimize();
      return;
    }

    // Compute exact FLIP vector from current stage center toward destination MiniPlayer slot
    const stageEl = stageOuterRef.current;
    if (stageEl && typeof window !== 'undefined') {
      const rect = stageEl.getBoundingClientRect();
      const { boxW, boxH } = resolveMiniBoxDimensions();
      const targetX = miniLivePosRef.current.x;
      const targetY = miniLivePosRef.current.y;
      const dx = Math.max(-180, Math.min(180, rect.left + rect.width * 0.5 - (targetX + boxW * 0.5)) * 0.35);
      const dy = Math.max(-160, Math.min(160, rect.top + rect.height * 0.5 - (targetY + boxH * 0.5)) * 0.35);
      const scaleHint = Math.max(1.08, Math.min(1.28, rect.width / Math.max(200, boxW) * 0.45));
      setMiniEntryVars({
        fromX: Math.round(dx),
        fromY: Math.round(dy),
        fromScale: Number(scaleHint.toFixed(2)),
      });
    }

    setIsMinimizingOut(true);
    const smoothDetachMs = Math.min(340, timing.detachDurationMs);
    minimizeTimerRef.current = window.setTimeout(() => {
      minimizeTimerRef.current = null;
      setIsMinimizingOut(false);
      onMinimize();
    }, smoothDetachMs);
  }, [onMinimize, isMiniPlayer, isMinimizingOut, resolveMiniBoxDimensions]);

  useEffect(() => {
    if (!triggerSlowMinimizeRef) return;
    triggerSlowMinimizeRef.current = triggerSlowMinimize;
    return () => {
      triggerSlowMinimizeRef.current = null;
    };
  }, [triggerSlowMinimizeRef, triggerSlowMinimize]);

  const handleToggleMiniPlayPause = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const yt = ytPlayerRef.current;
    if (!yt) return;
    try {
      const state = typeof yt.getPlayerState === 'function' ? yt.getPlayerState() : -1;
      if (state === 1) {
        yt.pauseVideo?.();
        setIsPlayingLocal(false);
      } else {
        yt.playVideo?.();
        setIsPlayingLocal(true);
      }
    } catch {}
  };

  const fallbackEmbedSrc = appendYouTubeLocaleParams(
    `https://www.youtube.com/embed/${encodeURIComponent(
      videoId
    )}?autoplay=1&controls=1&fs=1&playsinline=1&rel=0&modestbranding=1${
      !isLive && initialStartSeconds > 2 ? `&start=${Math.floor(initialStartSeconds)}` : ''
    }`,
    lang
  );

  const containedBox =
    !isMiniPlayer && (compactLandscape || theaterMode) && stageSize.w > 0 && stageSize.h > 0
      ? computeContainedVideoBox(stageSize.w, stageSize.h, 16 / 9)
      : null;

  return (
    <div
      ref={miniContainerRef}
      data-testid={isMiniPlayer ? 'yt-mini-player' : 'yt-custom-player'}
      data-wake-lock={wakeLockActive || isPlayingLocal ? 'active' : 'idle'}
      data-audio-engine={
        ytmAudioStatus === 'active'
          ? 'yt-music-active'
          : ytmAudioStatus === 'loading'
          ? 'yt-music-connecting'
          : ytmAudioStatus === 'fallback'
          ? 'yt-music-fallback'
          : 'youtube-native'
      }
      data-audio-format={ytmAudioFormat || 'native'}
      style={
        isMiniPlayer
          ? ({
              position: 'fixed',
              left: 0,
              top: 0,
              transform: `translate3d(${miniPos.x}px, ${miniPos.y}px, 0)`,
              transition:
                isMiniDragging || !miniTransitionArmed
                  ? 'none'
                  : 'transform 460ms cubic-bezier(0.22, 1, 0.36, 1)',
              zIndex: 80,
              willChange: isMiniDragging ? 'transform' : 'auto',
              '--mini-from-x': `${miniEntryVars.fromX}px`,
              '--mini-from-y': `${miniEntryVars.fromY}px`,
              '--mini-from-scale': String(miniEntryVars.fromScale),
            } as React.CSSProperties)
          : undefined
      }
      className={
        isMiniPlayer
          ? 'pointer-events-auto w-[208px] md:w-[272px] lg:w-[316px] select-none'
          : `w-full bg-black md:bg-transparent relative flex flex-col ${
              isMinimizingOut ? 'yt-watch-detach-to-mini' : ''
            }`
      }
    >

      {/* Official Native 16:9 YouTube Player Stage — Flush edge-to-edge on Mobile, crisply rounded (14px) on Desktop/Tablet */}
      <div
        key="yt-stage-persistent"
        ref={stageOuterRef}
        data-testid="yt-player-stage"
        className={`relative bg-black overflow-hidden isolate [transform:translateZ(0)] flex items-center justify-center ${
          isMiniPlayer
            ? `w-full aspect-video rounded-xl [clip-path:inset(0_round_12px)] border shadow-[0_14px_38px_rgba(0,0,0,0.8)] yt-mini-glide-in ${
                isMiniDragging ? 'border-white/30' : 'border-white/[0.12]'
              }`
            : compactLandscape
            ? 'w-full h-[min(76dvh,320px)] yt-landscape-center-stage'
            : theaterMode
            ? 'w-full h-[min(78vh,740px)] md:rounded-[14px] md:[clip-path:inset(0_round_14px)]'
            : 'w-full aspect-video md:rounded-[14px] md:[clip-path:inset(0_round_14px)]'
        }`}
      >
        <div
          data-testid="yt-native-video-box"
          data-32bit-master={bitDepth32Enabled ? 'on' : 'off'}
          className={`relative overflow-hidden bg-black shrink-0 mx-auto rounded-[inherit] ${
            bitDepth32Enabled ? 'yt-video-32bit-master' : ''
          }`}
          style={
            containedBox && containedBox.width > 0 && containedBox.height > 0
              ? { width: `${containedBox.width}px`, height: `${containedBox.height}px` }
              : { width: '100%', height: '100%' }
          }
        >
          {!apiFailed ? (
            <div
              ref={ytHostRef}
              data-testid="yt-iframe-host"
              aria-label={title}
              className="w-full h-full rounded-[inherit] overflow-hidden [&>iframe]:w-full [&>iframe]:h-full [&>iframe]:block [&>iframe]:rounded-[inherit]"
            />
          ) : (
            <iframe
              src={fallbackEmbedSrc}
              title={title}
              className="w-full h-full border-0 block rounded-[inherit]"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            />
          )}
        </div>

        {/* Sleek Translucent Center Keyboard Shortcut OSD Pill */}
        {!isMiniPlayer && shortcutOsd && (
          <div
            key={shortcutOsd.key}
            data-testid="yt-player-shortcut-osd"
            className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
          >
            <div className="px-4 py-2 rounded-full bg-black/75 backdrop-blur-md text-white text-sm font-semibold tracking-tight shadow-2xl border border-white/15 animate-in fade-in zoom-in-95 duration-150">
              {shortcutOsd.text}
            </div>
          </div>
        )}

        {/* Authentic YouTube Android Floating MiniPlayer Overlay: Drag anywhere, tap to expand, clean Pause & Close corners */}
        {isMiniPlayer && (
          <div
            data-testid="yt-mini-surface-overlay"
            onPointerDown={handleMiniDragStart}
            onPointerMove={handleMiniDragMove}
            onPointerUp={handleMiniDragEnd}
            onPointerCancel={handleMiniDragEnd}
            className="absolute inset-0 z-20 p-2 flex items-start justify-between touch-none cursor-grab active:cursor-grabbing bg-gradient-to-b from-black/35 via-transparent to-black/25"
          >
            <button
              type="button"
              data-testid="yt-mini-play-pause-btn"
              onClick={handleToggleMiniPlayPause}
              aria-label={
                isPlayingLocal
                  ? isVi
                    ? 'Tạm dừng'
                    : 'Pause'
                  : isVi
                  ? 'Phát tiếp'
                  : 'Play'
              }
              className="w-8 h-8 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center transition active:scale-90 cursor-pointer"
            >
              {isPlayingLocal ? (
                <Pause className="w-4 h-4 fill-white" />
              ) : (
                <Play className="w-4 h-4 fill-white ml-0.5" />
              )}
            </button>

            {onCloseMini && (
              <button
                type="button"
                data-testid="yt-mini-close-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseMini();
                }}
                aria-label={isVi ? 'Đóng trình phát thu nhỏ' : 'Close miniplayer'}
                className="w-8 h-8 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center transition active:scale-90 cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            )}
          </div>
        )}

        {/* Razor-thin YouTube Red Progress Hairline along bottom of MiniPlayer */}
        {isMiniPlayer && (
          <div className="pointer-events-none absolute bottom-0 inset-x-0 z-30 h-[2.5px] bg-white/20">
            <div
              className="h-full bg-[#ff0033] transition-[width] duration-300"
              style={{ width: `${Math.max(6, Math.round(progressRatio * 100))}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
