import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  Disc3,
  ExternalLink,
  FastForward,
  Heart,
  Info,
  ListMusic,
  Loader2,
  Maximize2,
  MessageSquareQuote,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  Repeat1,
  Rewind,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Volume2,
  VolumeX,
  X,
  Menu,
} from 'lucide-react';
import type { Lang } from '../i18n';
import {
  formatPlayerTimecode,
  handleYouTubeThumbError,
  upgradeYouTubeThumbnailUrl,
} from '../utils/youtubeHiFiLogic';
import {
  computeActiveWordProgress,
  computeEstimatedPlainLyricIndex,
  computeLyricDistanceTier,
  computeSmoothLyricTokens,
  computeTargetLyricScrollTop,
  detectLyricInterludeAfter,
  easeOutQuint,
  extractAmbientPaletteFromSeed,
  findActiveLyricIndex,
  getAudioStreamSpecs,
  getLyricsAnimationProfile,
  isInstrumentalLyricLine,
  parseLrcLyrics,
  type AudioLabSettings,
  type MochyPlayerStyle,
  type SyncedLyricLine,
  type OmniMusicTrack,
} from '../utils/omniMusicLogic';
import {
  fetchLyrics,
  loadLyricsProviders,
  saveLyricsProviders,
  type LyricsProvider,
} from '../utils/lyricsProvider';
import { AnimatedActionIcon, useIconPulseMap } from './AnimatedActionIcon';
import { CustomLiquidSlider } from './CustomLiquidSlider';

interface OmniMusicPlayerOverlayProps {
  lang: Lang;
  open: boolean;
  track: OmniMusicTrack | null;
  queue: OmniMusicTrack[];
  queueIndex: number;
  isPlaying: boolean;
  isBuffering: boolean;
  playbackError: string | null;
  onRetryPlayback: () => void;
  currentTime: number;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeatMode: 'off' | 'all' | 'one';
  isLiked: boolean;
  playerStyle: MochyPlayerStyle;
  audioLab: AudioLabSettings;
  onChangePlayerStyle: (style: MochyPlayerStyle) => void;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onChangeVolume: (vol: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: (track: OmniMusicTrack) => void;
  onSaveToPlaylist: (track: OmniMusicTrack) => void;
  onSelectQueueIndex: (idx: number) => void;
  onOpenAudioLab: () => void;
  onOpenVideoInOmniTube?: (track: OmniMusicTrack) => void;
}

type PlayerDrawerMode = 'none' | 'lyrics' | 'queue' | 'info';

function isValidPlayerTrack(value: unknown): value is OmniMusicTrack {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const track = value as Partial<OmniMusicTrack>;
  return (
    typeof track.id === 'string' &&
    typeof track.title === 'string' &&
    typeof track.artist === 'string' &&
    typeof track.cover === 'string' &&
    typeof track.url === 'string' &&
    typeof track.duration === 'number' &&
    Number.isFinite(track.duration) &&
    track.duration >= 0
  );
}

interface RafKineticLyricTextProps {
  text: string;
  isCurrent: boolean;
  isPlaying: boolean;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  lines: readonly SyncedLyricLine[];
  activeIndex: number;
  currentTime: number;
  duration: number;
}

const RafKineticLyricText = React.memo<RafKineticLyricTextProps>(
  ({ text, isCurrent, isPlaying, audioRef, lines, activeIndex, currentTime, duration }) => {
    const [lineProgress, setLineProgress] = useState(0);
    const currentTimeRef = useRef(currentTime);
    currentTimeRef.current = currentTime;

    useEffect(() => {
      if (!isCurrent) {
        setLineProgress(0);
        return;
      }

      let frameId = 0;
      const update = () => {
        const audio = audioRef.current;
        const time =
          isPlaying && audio && !audio.paused && Number.isFinite(audio.currentTime)
            ? audio.currentTime
            : currentTimeRef.current;
        const nextProgress = computeActiveWordProgress(
          lines,
          activeIndex,
          time,
          duration
        ).lineProgress;
        setLineProgress((previous) =>
          Math.abs(previous - nextProgress) > 0.0005 ? nextProgress : previous
        );
        if (isPlaying) frameId = window.requestAnimationFrame(update);
      };

      update();
      return () => {
        if (frameId) window.cancelAnimationFrame(frameId);
      };
    }, [activeIndex, audioRef, duration, isCurrent, isPlaying, lines]);

    const tokens = useMemo(() => computeSmoothLyricTokens(text, lineProgress), [lineProgress, text]);
    if (!isCurrent || tokens.length === 0) return <>{text}</>;

    return tokens.map((token, index) =>
      token.isSpace ? (
        <React.Fragment key={`space-${index}`}>{token.text}</React.Fragment>
      ) : (
        <span
          key={`${index}-${token.text}`}
          className="mochy-lyric-token"
          style={{
            opacity: token.opacity,
            transform:
              Math.abs(token.liftPx) > 0.04
                ? `translate3d(0, ${token.liftPx}px, 0)`
                : 'translate3d(0, 0, 0)',
          }}
        >
          {token.text}
        </span>
      )
    );
  }
);

export const OmniMusicPlayerOverlay: React.FC<OmniMusicPlayerOverlayProps> = ({
  lang,
  open,
  track: trackInput,
  queue: queueInput,
  queueIndex: queueIndexInput,
  isPlaying,
  isBuffering,
  playbackError,
  onRetryPlayback,
  currentTime: currentTimeInput,
  audioRef,
  duration: durationInput,
  volume,
  muted,
  shuffle,
  repeatMode,
  isLiked,
  playerStyle,
  audioLab,
  onChangePlayerStyle,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onChangeVolume,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onToggleLike,
  onSaveToPlaylist,
  onSelectQueueIndex,
  onOpenAudioLab,
  onOpenVideoInOmniTube,
}) => {
  const isVi = lang === 'vi';
  const track = isValidPlayerTrack(trackInput) ? trackInput : null;
  const queue = Array.isArray(queueInput) ? queueInput.filter(isValidPlayerTrack) : [];
  const queueIndex =
    Number.isInteger(queueIndexInput) && queueIndexInput >= 0 && queueIndexInput < queue.length
      ? queueIndexInput
      : 0;
  const initialCurrentTime =
    Number.isFinite(currentTimeInput) && currentTimeInput >= 0 ? currentTimeInput : 0;
  const duration =
    Number.isFinite(durationInput) && durationInput >= 0 ? durationInput : 0;
  const [drawer, setDrawer] = useState<PlayerDrawerMode>('none');
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [playbackTime, setPlaybackTime] = useState(initialCurrentTime);
  const [syncedRaw, setSyncedRaw] = useState('');
  const [plainRaw, setPlainRaw] = useState('');
  const [lyricsProvider, setLyricsProvider] = useState('');
  const [lyricsProviders, setLyricsProviders] = useState<LyricsProvider[]>(loadLyricsProviders);
  const [lyricsSettingsOpen, setLyricsSettingsOpen] = useState(false);
  const [lyricsRetryNonce, setLyricsRetryNonce] = useState(0);
  const [pulses, pulseIcon] = useIconPulseMap();
  const [isClosingSheet, setIsClosingSheet] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const currentTime = playbackTime;
  const sheetDragStartYRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);
  const lyricsScrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [isUserBrowsingLyrics, setIsUserBrowsingLyrics] = useState(false);
  const userBrowseTimerRef = useRef<number | null>(null);
  const scrollAnimRafRef = useRef<number | null>(null);
  const isProgrammaticScrollRef = useRef(false);
  const programmaticGuardTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setPlaybackTime(initialCurrentTime);
  }, [initialCurrentTime, track?.id]);

  useEffect(() => {
    if (!open || !isPlaying) {
      if (audioRef.current) setPlaybackTime(audioRef.current.currentTime || 0);
      return;
    }
    let frameId = 0;
    let lastEmit = 0;
    const tick = (timestamp: number) => {
      if (timestamp - lastEmit >= 100) {
        lastEmit = timestamp;
        const time = audioRef.current?.currentTime || 0;
        setPlaybackTime((previous) => Math.abs(previous - time) > 0.03 ? time : previous);
      }
      frameId = window.requestAnimationFrame(tick);
    };
    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [audioRef, isPlaying, open]);

  useEffect(() => {
    if (open) {
      setIsClosingSheet(false);
      setDragOffsetY(0);
    }
    return () => {
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [open]);

  const requestCloseSheet = () => {
    if (isClosingSheet) return;
    setIsClosingSheet(true);
    setDragOffsetY(0);
    closeTimerRef.current = window.setTimeout(() => {
      setIsClosingSheet(false);
      onClose();
    }, 260);
  };

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsDesktopViewport(mql.matches);
    sync();
    mql.addEventListener('change', sync);
    return () => mql.removeEventListener('change', sync);
  }, []);

  const syncedLines = useMemo(() => {
    const parsed: unknown = parseLrcLyrics(typeof syncedRaw === 'string' ? syncedRaw : '');
    return Array.isArray(parsed)
      ? parsed.filter(
          (line): line is { timeSec: number; text: string } =>
            Boolean(
              line &&
                typeof line === 'object' &&
                Number.isFinite(line.timeSec) &&
                typeof line.text === 'string'
            )
        )
      : [];
  }, [syncedRaw]);
  const plainLinesList = useMemo(
    () => {
      if (typeof plainRaw !== 'string') return [];
      return plainRaw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((line) => typeof line === 'string' && line.length > 0);
    },
    [plainRaw]
  );

  const effectiveDurationForLyrics = Math.max(duration || track?.duration || 0, 1);
  const activeLyricIdx = useMemo(
    () => findActiveLyricIndex(syncedLines, currentTime),
    [syncedLines, currentTime]
  );
  const activePlainLyricIdx = useMemo(
    () =>
      syncedLines.length === 0 && plainLinesList.length > 0
        ? computeEstimatedPlainLyricIndex(
            plainLinesList.length,
            currentTime,
            effectiveDurationForLyrics
          )
        : -1,
    [syncedLines.length, plainLinesList.length, currentTime, effectiveDurationForLyrics]
  );
  const activeEffectiveLyricIdx =
    syncedLines.length > 0 ? activeLyricIdx : activePlainLyricIdx;

  // Close drawer first, then player on Escape (capture phase so parent shell modals don't steal Escape)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (drawer !== 'none') {
          setDrawer('none');
        } else {
          requestCloseSheet();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, drawer, onClose, isClosingSheet]);

  // Search enabled providers in their saved priority order.
  useEffect(() => {
    if (!open || !track?.id) return;
    let cancelled = false;
    setLyricsLoading(true);
    setSyncedRaw('');
    setPlainRaw('');
    setLyricsProvider('');

    void fetchLyrics(
      {
        title: track.title,
        artist: track.artist,
        duration: track.duration || duration || 0,
        videoId: track.id,
      },
      lyricsProviders
    )
      .then((result) => {
        if (cancelled || !result) return;
        setSyncedRaw(result.syncedLyrics);
        setPlainRaw(result.plainLyrics);
        setLyricsProvider(result.provider);
      })
      .catch((error: unknown) => {
        console.warn('Unable to fetch lyrics', error);
      })
      .finally(() => {
        if (!cancelled) setLyricsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    duration,
    lyricsProviders,
    lyricsRetryNonce,
    open,
    track?.artist,
    track?.duration,
    track?.id,
    track?.title,
  ]);

  const updateLyricsProviders = useCallback((providers: LyricsProvider[]) => {
    setLyricsProviders(providers);
    saveLyricsProviders(providers);
  }, []);

  const moveLyricsProvider = useCallback(
    (index: number, direction: -1 | 1) => {
      const target = index + direction;
      if (target < 0 || target >= lyricsProviders.length) return;
      const next = [...lyricsProviders];
      [next[index], next[target]] = [next[target], next[index]];
      updateLyricsProviders(next);
    },
    [lyricsProviders, updateLyricsProviders]
  );

  const cancelLyricsScrollAnim = useCallback(() => {
    if (scrollAnimRafRef.current !== null) {
      window.cancelAnimationFrame(scrollAnimRafRef.current);
      scrollAnimRafRef.current = null;
    }
  }, []);

  // Custom 600ms easeOutQuint rAF smooth scroll (replaces jerky native scrollIntoView)
  const animateLyricsScrollTo = useCallback(
    (container: HTMLDivElement, targetTop: number, durationMs = 600) => {
      cancelLyricsScrollAnim();
      const startTop = container.scrollTop;
      const delta = targetTop - startTop;
      if (Math.abs(delta) < 1) return;

      const startTime = performance.now();
      isProgrammaticScrollRef.current = true;

      const step = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / durationMs);
        const eased = easeOutQuint(progress);
        isProgrammaticScrollRef.current = true;
        container.scrollTop = startTop + delta * eased;

        if (progress < 1) {
          scrollAnimRafRef.current = window.requestAnimationFrame(step);
        } else {
          scrollAnimRafRef.current = null;
          if (programmaticGuardTimerRef.current) {
            window.clearTimeout(programmaticGuardTimerRef.current);
          }
          programmaticGuardTimerRef.current = window.setTimeout(() => {
            isProgrammaticScrollRef.current = false;
          }, 90);
        }
      };

      scrollAnimRafRef.current = window.requestAnimationFrame(step);
    },
    [cancelLyricsScrollAnim]
  );

  // Smart user manual scroll handler: pause auto-scroll & unblur all lines for 3.5s, then resume smoothly
  const handleLyricsUserBrowse = useCallback(() => {
    cancelLyricsScrollAnim();
    isProgrammaticScrollRef.current = false;
    setIsUserBrowsingLyrics(true);
    if (userBrowseTimerRef.current) {
      window.clearTimeout(userBrowseTimerRef.current);
    }
    userBrowseTimerRef.current = window.setTimeout(() => {
      userBrowseTimerRef.current = null;
      setIsUserBrowsingLyrics(false);
    }, 3500);
  }, [cancelLyricsScrollAnim]);

  const handleLyricsContainerScroll = useCallback(() => {
    if (isProgrammaticScrollRef.current) return;
    handleLyricsUserBrowse();
  }, [handleLyricsUserBrowse]);

  const handleSelectLyricSeek = useCallback(
    (sec: number) => {
      if (userBrowseTimerRef.current) {
        window.clearTimeout(userBrowseTimerRef.current);
        userBrowseTimerRef.current = null;
      }
      setIsUserBrowsingLyrics(false);
      onSeek(sec);
    },
    [onSeek]
  );

  // Clean up timers & rAF on unmount or track/close reset
  useEffect(() => {
    return () => {
      cancelLyricsScrollAnim();
      if (userBrowseTimerRef.current) window.clearTimeout(userBrowseTimerRef.current);
      if (programmaticGuardTimerRef.current) window.clearTimeout(programmaticGuardTimerRef.current);
    };
  }, [cancelLyricsScrollAnim]);

  useEffect(() => {
    if (!open) {
      setIsUserBrowsingLyrics(false);
      cancelLyricsScrollAnim();
    }
  }, [open, track?.id, cancelLyricsScrollAnim]);

  // Smoothly position active lyric line at ~37.5% (35%-40%) from container top whenever active line changes or 3.5s browse ends
  useEffect(() => {
    if (!open || activeEffectiveLyricIdx < 0 || isUserBrowsingLyrics) return;
    const shouldSyncScroll =
      drawer === 'lyrics' ||
      (isDesktopViewport && (playerStyle === 'vinyl' || playerStyle === 'poster')) ||
      playerStyle === 'studio';
    if (!shouldSyncScroll) return;

    const rafId = window.requestAnimationFrame(() => {
      const activeEl = activeLyricRef.current;
      const container = lyricsScrollContainerRef.current;
      if (!activeEl || !container) return;
      const contRect = container.getBoundingClientRect();
      if (contRect.height < 40) return;
      const elRect = activeEl.getBoundingClientRect();
      const targetTop = computeTargetLyricScrollTop({
        currentScrollTop: container.scrollTop,
        elementTopRelativeToContainer: elRect.top - contRect.top,
        elementHeight: elRect.height,
        containerHeight: contRect.height,
        scrollHeight: container.scrollHeight,
        anchorRatio: 0.375,
      });
      animateLyricsScrollTo(container, targetTop, 600);
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [
    activeEffectiveLyricIdx,
    isUserBrowsingLyrics,
    drawer,
    playerStyle,
    open,
    isDesktopViewport,
    syncedLines.length,
    plainLinesList.length,
    animateLyricsScrollTo,
  ]);

  const kineticLyricsLines = useMemo<readonly SyncedLyricLine[]>(() => {
    if (syncedLines.length > 0) return syncedLines;
    return plainLinesList.map((text, index) => ({
      timeSec:
        plainLinesList.length > 1
          ? (index / plainLinesList.length) * effectiveDurationForLyrics * 0.88 +
            effectiveDurationForLyrics * 0.06
          : 0,
      text,
    }));
  }, [syncedLines, plainLinesList, effectiveDurationForLyrics]);

  if (!open || !track || typeof document === 'undefined') return null;

  const coverSrc = upgradeYouTubeThumbnailUrl(track.cover, track.id);
  const palette = extractAmbientPaletteFromSeed(`${track.id}-${track.title}`);
  const specs = getAudioStreamSpecs(audioLab.audioFormat);
  const effectiveDuration = effectiveDurationForLyrics;

  const visibleSyncedPeekIdx = (() => {
    if (syncedLines.length === 0) return -1;
    const base = Math.max(0, activeLyricIdx);
    if (!isInstrumentalLyricLine(syncedLines[base]?.text || '')) return base;
    const nextVocal = syncedLines.findIndex((l, idx) => idx > base && !isInstrumentalLyricLine(l.text));
    return nextVocal >= 0 ? nextVocal : base;
  })();

  const currentPeekLyric =
    (visibleSyncedPeekIdx >= 0 ? syncedLines[visibleSyncedPeekIdx]?.text : '') ||
    (activePlainLyricIdx >= 0 ? plainLinesList[activePlainLyricIdx] : plainLinesList[0]) ||
    (lyricsLoading
      ? isVi
        ? 'Đang tải lời bài hát từ các nguồn...'
        : 'Fetching lyrics from available sources...'
      : isVi
      ? 'Chạm để mở lời bài hát & danh sách chờ'
      : 'Tap to open lyrics & queue');

  const nextPeekLyric =
    (visibleSyncedPeekIdx >= 0
      ? syncedLines.slice(visibleSyncedPeekIdx + 1).find((l) => !isInstrumentalLyricLine(l.text))?.text
      : activePlainLyricIdx >= 0
      ? plainLinesList[activePlainLyricIdx + 1]
      : plainLinesList[1]) || '';

  const lyricsProfile = getLyricsAnimationProfile(playerStyle);
  const progressRatio = Math.max(0, Math.min(1, effectiveDuration > 0 ? currentTime / effectiveDuration : 0));

  const nextQueueTrack =
    queue.length > 1 ? queue[(queueIndex + 1) % queue.length] : null;

  const styleOptions: { id: MochyPlayerStyle; labelVi: string; labelEn: string }[] = [
    { id: 'vinyl', labelVi: 'Vinyl', labelEn: 'Vinyl' },
    { id: 'poster', labelVi: 'Arc', labelEn: 'Arc' },
    { id: 'fullArt', labelVi: 'Full Art', labelEn: 'Full Art' },
    { id: 'studio', labelVi: 'Studio', labelEn: 'Studio' },
  ];

  const renderKineticLineText = (text: string, isCurrent: boolean, _arcSpotlight = false) => {
    return (
      <RafKineticLyricText
        text={text}
        isCurrent={isCurrent}
        isPlaying={isPlaying}
        audioRef={audioRef}
        lines={kineticLyricsLines}
        activeIndex={activeEffectiveLyricIdx}
        currentTime={currentTime}
        duration={effectiveDurationForLyrics}
      />
    );
  };

  const renderInterludeDots = (isCurrentlyInGap: boolean, keySuffix: string) => (
    <div
      key={keySuffix}
      data-testid="omni-music-interlude-dots"
      data-interlude-active={isCurrentlyInGap ? 'true' : 'false'}
      aria-label={isVi ? 'Đoạn nhạc dạo' : 'Instrumental interlude'}
      className={`flex items-center gap-2.5 py-2 pl-0.5 transition-opacity duration-500 ${
        isCurrentlyInGap ? 'opacity-100' : 'opacity-35'
      }`}
    >
      {[0, 1, 2].map((dot) => (
        <span
          key={dot}
          className={`w-2.5 h-2.5 rounded-full bg-white ${
            isCurrentlyInGap ? 'mochy-interlude-breath-dot shadow-[0_0_12px_rgba(255,255,255,0.45)]' : 'opacity-45'
          }`}
          style={isCurrentlyInGap ? { animationDelay: `${dot * 220}ms` } : undefined}
        />
      ))}
    </div>
  );

  const renderLyricsBody = (compact = false, bindActiveRef = false) => {
    if (lyricsLoading) {
      return (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-white/65">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>{isVi ? 'Đang tải lời bài hát từ các nguồn...' : 'Loading lyrics from available sources...'}</span>
        </div>
      );
    }
    if (syncedLines.length > 0) {
      const firstVocalLine = syncedLines.find((l) => !isInstrumentalLyricLine(l.text));
      const hasLongIntro = Boolean(firstVocalLine && firstVocalLine.timeSec > 5);
      const isInIntro = hasLongIntro && activeLyricIdx < 0 && firstVocalLine && currentTime < firstVocalLine.timeSec;
      return (
        <div
          data-lyrics-theme={lyricsProfile.mode}
          data-lyrics-browsing={isUserBrowsingLyrics ? 'true' : 'false'}
          className={`${lyricsProfile.themeClass} ${
            compact ? 'space-y-4 pt-[26%] pb-[42%] pl-6 pr-6' : 'space-y-6 pt-[32%] pb-[48%] pl-7 sm:pl-9 pr-14 sm:pr-16'
          }`}
        >
          {hasLongIntro && firstVocalLine && (
            <div className="flex items-center gap-3">
              {renderInterludeDots(Boolean(isInIntro), 'intro-interlude')}
              {isInIntro && (
                <span className="text-[11.5px] font-num-rounded font-semibold text-white/55 tabular-nums">
                  {isVi
                    ? `Nhạc dạo · ${formatPlayerTimecode(firstVocalLine.timeSec)}`
                    : `Intro · ${formatPlayerTimecode(firstVocalLine.timeSec)}`}
                </span>
              )}
            </div>
          )}
          {syncedLines.map((line, i) => {
            const isCurrent = i === activeLyricIdx;
            const distanceTier = computeLyricDistanceTier(i, activeLyricIdx);
            const isInterlude = isInstrumentalLyricLine(line.text);
            const interludeAfter = !isInterlude ? detectLyricInterludeAfter(syncedLines, i, 5) : null;
            const isInInterludeAfter = Boolean(
              interludeAfter?.hasInterlude &&
                currentTime >= interludeAfter.startSec &&
                currentTime < interludeAfter.endSec
            );
            return (
              <React.Fragment key={`${line.timeSec}-${i}`}>
                <button
                  ref={bindActiveRef && isCurrent ? activeLyricRef : null}
                  type="button"
                  data-active-lyric={isCurrent ? 'true' : 'false'}
                  data-lyric-distance={distanceTier}
                  onClick={() => handleSelectLyricSeek(line.timeSec)}
                  className={`mochy-lyric-line block w-full text-left font-display-rounded font-bold cursor-pointer ${
                    compact ? 'text-[20px] sm:text-[23px]' : 'text-[24px] sm:text-[28px]'
                  }`}
                >
                  {isInterlude ? (
                    <span
                      data-testid="omni-music-interlude-dots"
                      data-interlude-active={isCurrent ? 'true' : 'false'}
                      className="inline-flex items-center gap-2.5 py-1.5"
                      aria-label={isVi ? 'Đoạn nhạc dạo' : 'Instrumental interlude'}
                    >
                      {[0, 1, 2].map((dot) => (
                        <span
                          key={dot}
                          className={`w-2.5 h-2.5 rounded-full ${
                            isCurrent
                              ? 'bg-white mochy-interlude-breath-dot shadow-[0_0_12px_rgba(255,255,255,0.45)]'
                              : 'bg-white/40'
                          }`}
                          style={isCurrent ? { animationDelay: `${dot * 220}ms` } : undefined}
                        />
                      ))}
                    </span>
                  ) : (
                    renderKineticLineText(line.text, isCurrent)
                  )}
                </button>
                {interludeAfter?.hasInterlude &&
                  renderInterludeDots(isInInterludeAfter, `interlude-after-${i}`)}
              </React.Fragment>
            );
          })}
          <div className="pt-8 text-[11.5px] font-num-rounded font-semibold text-white/45 flex items-center justify-between gap-2 tabular-nums">
            <span>{isVi ? `Nguồn: ${lyricsProvider}` : `Source: ${lyricsProvider}`}</span>
            <span>{isVi ? lyricsProfile.labelVi : lyricsProfile.labelEn}</span>
          </div>
        </div>
      );
    }
    if (plainLinesList.length > 0) {
      return (
        <div
          data-lyrics-theme={lyricsProfile.mode}
          data-lyrics-browsing={isUserBrowsingLyrics ? 'true' : 'false'}
          className={`${lyricsProfile.themeClass} ${
            compact ? 'space-y-4 pt-[26%] pb-[42%] pl-6 pr-6' : 'space-y-6 pt-[32%] pb-[48%] pl-7 sm:pl-9 pr-14 sm:pr-16'
          }`}
        >
          {plainLinesList.map((lineText, i) => {
            const isCurrent = i === activePlainLyricIdx;
            const distanceTier = computeLyricDistanceTier(i, activePlainLyricIdx);
            const estTime =
              plainLinesList.length > 1
                ? Math.round((i / plainLinesList.length) * effectiveDuration * 0.88 + effectiveDuration * 0.06)
                : 0;
            return (
              <button
                key={`${i}-${lineText.slice(0, 16)}`}
                ref={bindActiveRef && isCurrent ? activeLyricRef : null}
                type="button"
                data-active-lyric={isCurrent ? 'true' : 'false'}
                data-lyric-distance={distanceTier}
                onClick={() => handleSelectLyricSeek(estTime)}
                className={`mochy-lyric-line block w-full text-left font-display-rounded font-bold cursor-pointer ${
                  compact ? 'text-[20px] sm:text-[22px]' : 'text-[24px] sm:text-[27px]'
                }`}
              >
                {renderKineticLineText(lineText, isCurrent)}
              </button>
            );
          })}
          <div className="pt-8 text-[11.5px] font-num-rounded font-semibold text-white/45 flex items-center justify-between gap-2 tabular-nums">
            <span>{isVi ? `Nguồn: ${lyricsProvider}` : `Source: ${lyricsProvider}`}</span>
            <span>{isVi ? lyricsProfile.labelVi : lyricsProfile.labelEn}</span>
          </div>
        </div>
      );
    }
    return (
      <div className="py-10 text-center space-y-3">
        <MessageSquareQuote className="w-7 h-7 text-white/35 mx-auto" />
        <p className="text-sm font-semibold text-white/80">
          {isVi ? 'Không tìm thấy lời bài hát từ các nguồn đã bật' : 'No lyrics found from enabled providers'}
        </p>
        <p className="text-xs text-white/45 max-w-xs mx-auto">
          {isVi
            ? 'Thử tải lại lời hoặc tiếp tục thưởng thức chất âm YouTube Music.'
            : 'Retry the lyrics lookup or keep listening to your music.'}
        </p>
        <button
          type="button"
          onClick={() => setLyricsRetryNonce((n) => n + 1)}
          className="h-9 px-4 rounded-full mochy-liquid-pill text-xs font-semibold text-white inline-flex items-center gap-1.5 transition cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{isVi ? 'Tải lại lời bài hát' : 'Retry lyrics'}</span>
        </button>
      </div>
    );
  };

  const renderScrubBar = () => (
    <div className="space-y-1">
      <CustomLiquidSlider
        min={0}
        max={effectiveDuration}
        step={0.5}
        value={Math.min(currentTime, effectiveDuration)}
        onChange={(sec) => onSeek(sec)}
        ariaLabel={isVi ? 'Tua thời gian bài hát' : 'Seek track timeline'}
        testId="omni-music-custom-scrub-bar"
        glowColor={palette.glowTint}
      />
      <div className="flex items-center justify-between text-[12px] font-num-rounded font-semibold text-white/65 tabular-nums">
        <span>{formatPlayerTimecode(currentTime)}</span>
        <span>{formatPlayerTimecode(effectiveDuration)}</span>
      </div>
    </div>
  );

  const renderTransportControls = (large = true) => (
    <div className="flex items-center justify-center gap-4 sm:gap-6">
      <button
        type="button"
        onClick={onToggleShuffle}
        aria-label={isVi ? 'Trộn bài' : 'Shuffle'}
        aria-pressed={shuffle}
        className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer ${
          shuffle ? 'text-white bg-white/16' : 'text-white/55 hover:text-white hover:bg-white/10'
        }`}
      >
        <Shuffle className="w-4 h-4" />
      </button>

      <button
        type="button"
        data-testid="omni-music-player-prev"
        onClick={onPrev}
        aria-label={isVi ? 'Bài trước' : 'Previous track'}
        className="w-12 h-12 rounded-full text-white hover:bg-white/10 active:scale-90 flex items-center justify-center transition cursor-pointer"
      >
        <SkipBack className={large ? 'w-7 h-7 fill-current' : 'w-6 h-6 fill-current'} />
      </button>

      <button
        type="button"
        data-testid="omni-music-player-playpause"
        onClick={onTogglePlay}
        aria-label={isPlaying ? (isVi ? 'Tạm dừng' : 'Pause') : isVi ? 'Phát' : 'Play'}
        className={`${
          large ? 'w-16 h-16' : 'w-14 h-14'
        } rounded-full bg-white text-black hover:scale-[1.04] active:scale-95 flex items-center justify-center shadow-[0_14px_34px_rgba(0,0,0,0.45)] transition cursor-pointer`}
      >
        {isBuffering ? (
          <Loader2 className="w-6 h-6 animate-spin" />
        ) : isPlaying ? (
          <Pause className={large ? 'w-7 h-7 fill-current' : 'w-6 h-6 fill-current'} />
        ) : (
          <Play className={`${large ? 'w-7 h-7' : 'w-6 h-6'} fill-current ml-0.5`} />
        )}
      </button>

      <button
        type="button"
        data-testid="omni-music-player-next"
        onClick={onNext}
        aria-label={isVi ? 'Bài tiếp theo' : 'Next track'}
        className="w-12 h-12 rounded-full text-white hover:bg-white/10 active:scale-90 flex items-center justify-center transition cursor-pointer"
      >
        <SkipForward className={large ? 'w-7 h-7 fill-current' : 'w-6 h-6 fill-current'} />
      </button>

      <button
        type="button"
        onClick={onCycleRepeat}
        aria-label={isVi ? 'Lặp lại' : 'Repeat'}
        aria-pressed={repeatMode !== 'off'}
        className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer ${
          repeatMode !== 'off'
            ? 'text-white bg-white/16'
            : 'text-white/55 hover:text-white hover:bg-white/10'
        }`}
      >
        {repeatMode === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
      </button>
    </div>
  );

  const renderBottomUtilityDock = () => (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
      {/* Volume control — custom 4px->8px Liquid Glass slider (Zero native input range) */}
      <div className="flex items-center gap-2.5 min-w-[140px] max-w-[200px] flex-1">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? (isVi ? 'Bật tiếng' : 'Unmute') : isVi ? 'Tắt tiếng' : 'Mute'}
          className="w-8 h-8 rounded-full hover:bg-white/10 text-white/75 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
        >
          {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
        <div className="flex-1">
          <CustomLiquidSlider
            min={0}
            max={1}
            step={0.02}
            value={muted ? 0 : volume}
            onChange={(val) => onChangeVolume(val)}
            ariaLabel={isVi ? 'Âm lượng' : 'Volume'}
            testId="omni-music-custom-volume-slider"
            glowColor={palette.glowTint}
          />
        </div>
      </div>

      {/* Mochy Utility Triggers: Lyrics, Queue, Info, Audio Lab (Borderless Liquid Glass Pills) */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          data-testid="omni-music-player-lyrics-btn"
          onClick={() => setDrawer((d) => (d === 'lyrics' ? 'none' : 'lyrics'))}
          aria-label={isVi ? 'Lời bài hát' : 'Lyrics'}
          className={`h-9 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
            drawer === 'lyrics'
              ? 'bg-white text-black shadow-md'
              : 'mochy-liquid-pill text-white/90 hover:text-white'
          }`}
        >
          <MessageSquareQuote className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{isVi ? 'Lời bài hát' : 'Lyrics'}</span>
        </button>

        <button
          type="button"
          data-testid="omni-music-player-queue-btn"
          onClick={() => setDrawer((d) => (d === 'queue' ? 'none' : 'queue'))}
          aria-label={isVi ? 'Danh sách chờ' : 'Queue'}
          className={`h-9 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
            drawer === 'queue'
              ? 'bg-white text-black shadow-md'
              : 'mochy-liquid-pill text-white/90 hover:text-white'
          }`}
        >
          <ListMusic className="w-3.5 h-3.5" />
          <span className="font-num-rounded">{queue.length}</span>
        </button>

        <button
          type="button"
          data-testid="omni-music-player-info-btn"
          onClick={() => setDrawer((d) => (d === 'info' ? 'none' : 'info'))}
          aria-label={isVi ? 'Thông tin bài hát' : 'Song info'}
          className={`h-9 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
            drawer === 'info'
              ? 'bg-white text-black shadow-md'
              : 'mochy-liquid-pill text-white/90 hover:text-white'
          }`}
        >
          <Info className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{isVi ? 'Thông tin' : 'Info'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenAudioLab();
          }}
          aria-label="Audio Lab"
          className="h-9 w-9 rounded-full mochy-liquid-pill text-white/90 hover:text-white flex items-center justify-center transition cursor-pointer"
        >
          <Sliders className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );

  return createPortal(
    <div
      data-testid="omni-music-fullscreen-player"
      data-player-style={playerStyle}
      role="dialog"
      aria-modal="true"
      aria-label={track.title}
      style={
        dragOffsetY > 0
          ? { transform: `translate3d(0, ${dragOffsetY}px, 0)`, transition: 'none' }
          : undefined
      }
      className={`omni-media-font isolate fixed inset-0 z-[260] h-[100dvh] bg-black text-white flex flex-col overflow-hidden select-none rounded-none pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] ${
        isClosingSheet ? 'mochy-sheet-exit' : 'mochy-sheet-enter'
      }`}
    >
      {/* Dynamic 3-Tone Ambient Mesh Background (z-0 directly behind frosted glass cards) */}
      <div
        aria-hidden="true"
        data-testid="omni-music-player-ambient-mesh"
        className="omni-ambient-mesh pointer-events-none absolute -inset-12 z-0"
        style={{
          background: `radial-gradient(circle at 20% 22%, ${palette.meshPrimary} 0%, transparent 56%), radial-gradient(circle at 82% 28%, ${palette.meshSecondary} 0%, transparent 54%), radial-gradient(circle at 50% 84%, ${palette.meshTertiary} 0%, transparent 60%)`,
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 bg-gradient-to-b from-[#09090B]/20 via-[#09090B]/42 to-[#09090B]/84"
      />

      {/* Native iOS / Mochy Bottom-Sheet Drag Grabber Handle */}
      <div
        data-testid="omni-music-player-grabber"
        onPointerDown={(e) => {
          sheetDragStartYRef.current = e.clientY;
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (sheetDragStartYRef.current === null) return;
          const dy = Math.max(0, e.clientY - sheetDragStartYRef.current);
          setDragOffsetY(dy);
        }}
        onPointerUp={(e) => {
          if (sheetDragStartYRef.current === null) return;
          const dy = Math.max(0, e.clientY - sheetDragStartYRef.current);
          sheetDragStartYRef.current = null;
          e.currentTarget.releasePointerCapture?.(e.pointerId);
          if (dy > 96) {
            requestCloseSheet();
          } else {
            setDragOffsetY(0);
          }
        }}
        onPointerCancel={() => {
          sheetDragStartYRef.current = null;
          setDragOffsetY(0);
        }}
        className="relative z-20 pt-3 pb-1 flex justify-center cursor-grab active:cursor-grabbing touch-none shrink-0"
      >
        <span className="w-11 h-1.5 rounded-full bg-white/30" />
      </div>

      {/* Top Chrome: Collapse + Mochy 4-Style Switcher + Save (Always pinned above stage) */}
      <div className="relative z-30 px-3.5 sm:px-8 pt-1.5 pb-2 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          data-testid="omni-music-player-close"
          onClick={requestCloseSheet}
          aria-label={isVi ? 'Thu gọn trình phát' : 'Collapse player'}
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-full mochy-liquid-pill text-white flex items-center justify-center transition cursor-pointer shrink-0"
        >
          <ChevronDown className="w-5 h-5" />
        </button>

        {/* Mochy Style Selector Pill */}
        <div
          role="tablist"
          aria-label={isVi ? 'Phong cách trình phát' : 'Player style'}
          className="flex items-center gap-0.5 sm:gap-1 p-1 rounded-full mochy-glass-dock"
        >
          {styleOptions.map((opt) => {
            const active = playerStyle === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`omni-music-style-${opt.id}`}
                onClick={() => onChangePlayerStyle(opt.id)}
                className={`px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-[11.5px] font-semibold transition whitespace-nowrap cursor-pointer ${
                  active ? 'bg-white text-black' : 'text-white/75 hover:text-white'
                }`}
              >
                {isVi ? opt.labelVi : opt.labelEn}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            pulseIcon('save');
            onSaveToPlaylist(track);
          }}
          aria-label={isVi ? 'Lưu vào danh sách nhạc' : 'Save to playlist'}
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-full mochy-liquid-pill text-white flex items-center justify-center transition cursor-pointer shrink-0"
        >
          <AnimatedActionIcon kind="bookmark" pulseKey={pulses.save} tone="emerald" compact>
            <BookmarkPlus className="w-4 h-4" />
          </AnimatedActionIcon>
        </button>
      </div>

      {playbackError && (
        <div
          role="alert"
          aria-live="assertive"
          className="relative z-30 mx-4 mb-2 flex items-center justify-between gap-3 rounded-2xl border border-red-300/20 bg-red-950/45 px-4 py-3 text-xs text-white/90"
        >
          <span className="min-w-0 break-all">
            {isVi ? 'Lỗi phát nhạc' : 'Playback error'}: {playbackError}
          </span>
          <button
            type="button"
            onClick={onRetryPlayback}
            className="shrink-0 rounded-full bg-white px-3.5 py-2 font-semibold text-black"
          >
            {isVi ? 'Thử lại' : 'Try again'}
          </button>
        </div>
      )}

      {/* Main Player Canvas — Safe scrollable flex-col (uses child my-auto so mobile tall views NEVER clip at top!) */}
      <div className="relative z-10 flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 sm:px-10 py-2 sm:py-4 flex flex-col">
        {/* ==================== MOCHY SIGNATURE VINYL TURNTABLE STYLE ==================== */}
        {playerStyle === 'vinyl' && (
          <div
            data-testid="omni-music-vinyl-stage"
            className="mochy-stage-blur-enter my-auto w-full max-w-[1060px] mx-auto flex flex-col justify-between gap-4 pb-3 lg:pb-0 lg:grid lg:grid-cols-12 lg:items-center lg:gap-10"
          >
            {/* Left / Top Stage: Grooved Spinning Vinyl Record + Pivoting Metallic Tonearm + Vertical Pill Stack */}
            <div className="lg:col-span-7 relative flex flex-col justify-between gap-4 sm:gap-5">
              {/* Turntable Deck Container (Sized cleanly for 360px-390px mobile without slicing!) */}
              <div className="relative flex items-center justify-start py-1 sm:py-2 min-h-[268px] sm:min-h-[348px] lg:min-h-[476px]">
                {/* Subtle ambient cover glow behind turntable platter */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 w-[230px] h-[230px] sm:w-[330px] sm:h-[330px] rounded-full blur-[72px] opacity-40 transition-colors duration-700"
                  style={{ background: palette.glowTint }}
                />

                {/* Grooved Vinyl Disc with Apple-Style Play/Pause Scale Physics */}
                <div
                  data-testid="omni-music-active-cover"
                  data-cover-playing={isPlaying ? 'true' : 'false'}
                  className="mochy-cover-physics relative -ml-2 sm:-ml-4 lg:ml-0 w-[272px] h-[272px] sm:w-[344px] sm:h-[344px] lg:w-[454px] lg:h-[454px] shrink-0 rounded-full ring-1 ring-white/[0.1]"
                  style={{
                    transform: isPlaying ? 'scale(1)' : 'scale(0.88)',
                    boxShadow: isPlaying
                      ? `0 26px 68px -14px ${palette.coverShadow}, 0 20px 52px rgba(0, 0, 0, 0.82)`
                      : '0 14px 36px rgba(0, 0, 0, 0.52)',
                    background:
                      'radial-gradient(circle at 50% 50%, #151519 0%, #09090b 38%, #131317 48%, #070709 62%, #121216 78%, #060608 100%)',
                  }}
                >
                  {/* Rotating Vinyl Grooves + Central Album Art */}
                  <div
                    className="mochy-vinyl-spin absolute inset-0 rounded-full flex items-center justify-center"
                    style={{ animationPlayState: isPlaying ? 'running' : 'paused' }}
                  >
                    {/* Subtle diagonal vinyl specular sheen */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-full opacity-40"
                      style={{
                        background:
                          'conic-gradient(from 20deg, transparent 0deg, rgba(255,255,255,0.18) 28deg, transparent 62deg, transparent 180deg, rgba(255,255,255,0.14) 210deg, transparent 248deg)',
                      }}
                    />
                    {/* Concentric Vinyl Micro-Groove Rings */}
                    <div className="pointer-events-none absolute inset-[3.5%] rounded-full border border-white/[0.08]" />
                    <div className="pointer-events-none absolute inset-[8%] rounded-full border border-white/[0.05]" />
                    <div className="pointer-events-none absolute inset-[13%] rounded-full border border-white/[0.055]" />
                    <div className="pointer-events-none absolute inset-[18%] rounded-full border border-white/[0.045]" />
                    <div className="pointer-events-none absolute inset-[23%] rounded-full border border-white/[0.055]" />
                    <div className="pointer-events-none absolute inset-[28%] rounded-full border border-white/[0.04]" />

                    {/* Center Circular Album Cover Label */}
                    <div className="relative w-[49%] h-[49%] rounded-full overflow-hidden ring-2 ring-black/85 shadow-[inset_0_0_24px_rgba(0,0,0,0.6)] bg-zinc-900">
                      <img
                        key={track.id}
                        src={coverSrc}
                        alt={track.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => handleYouTubeThumbError(e.currentTarget, track.id)}
                        className="mochy-cover-blur-in w-full h-full object-cover"
                      />
                      {/* Center Spindle Hole */}
                      <span
                        aria-hidden="true"
                        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#09090b] ring-2 ring-white/30 shadow-inner"
                      />
                    </div>
                  </div>
                </div>

                {/* Realistic Pivoting Turntable Tonearm (Proportionally scaled & tracked to grooves!) */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1 right-6 sm:right-10 lg:right-20 z-20"
                >
                  {/* Gimbal Base */}
                  <div className="relative w-11 h-16 sm:w-14 sm:h-20 rounded-full bg-[#17171b] border border-white/[0.08] shadow-[0_14px_30px_rgba(0,0,0,0.85)] flex items-start justify-center pt-2 sm:pt-2.5">
                    <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-[#222227] border border-white/[0.1] shadow-inner" />
                    {/* Pivoting Brushed Aluminum Tonearm */}
                    <div
                      className="absolute top-6 sm:top-8 left-1/2 -translate-x-1/2 origin-top transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      style={{
                        transform: isPlaying ? 'rotate(26deg)' : 'rotate(-4deg)',
                      }}
                    >
                      {/* Metallic tube */}
                      <div className="w-[6px] sm:w-[7px] h-[138px] sm:h-[178px] lg:h-[212px] rounded-full bg-gradient-to-r from-zinc-400 via-zinc-100 to-zinc-500 shadow-[4px_8px_16px_rgba(0,0,0,0.75)] mx-auto" />
                      {/* Angled Cartridge Headshell + Stylus */}
                      <div className="-mt-1 -ml-2 sm:-ml-2.5 w-5 sm:w-6 h-10 sm:h-12 rounded-md bg-[#1f1f24] border border-white/[0.14] rotate-[24deg] shadow-xl relative">
                        <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-[2px] h-2.5 sm:h-3 bg-zinc-200 rounded-full" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right-Edge Vertical Pill Control Stack */}
                <div className="absolute right-0 bottom-0 sm:bottom-3 sm:right-2 lg:right-3 z-30 flex flex-col items-center gap-2 sm:gap-2.5">
                  <button
                    type="button"
                    data-testid="omni-music-player-like-btn"
                    onClick={() => {
                      pulseIcon('vinyl-like');
                      onToggleLike(track);
                    }}
                    aria-label={isLiked ? (isVi ? 'Bỏ thích' : 'Unlike') : isVi ? 'Thích' : 'Like'}
                    aria-pressed={isLiked}
                    className={`w-12 h-9 sm:w-13 sm:h-10 rounded-full flex items-center justify-center transition cursor-pointer ${
                      isLiked
                        ? 'bg-white text-black'
                        : 'mochy-liquid-pill text-white'
                    }`}
                  >
                    <AnimatedActionIcon kind="like" active={isLiked} pulseKey={pulses['vinyl-like']} tone="crimson" compact>
                      <Heart className={`w-4.5 h-4.5 ${isLiked ? 'fill-current' : ''}`} />
                    </AnimatedActionIcon>
                  </button>

                  <button
                    type="button"
                    data-testid="omni-music-player-prev"
                    onClick={onPrev}
                    aria-label={isVi ? 'Bài trước' : 'Previous'}
                    className="w-12 h-9 sm:w-13 sm:h-10 rounded-full mochy-liquid-pill text-white flex items-center justify-center transition cursor-pointer"
                  >
                    <Rewind className="w-4.5 h-4.5 fill-current" />
                  </button>

                  <button
                    type="button"
                    data-testid="omni-music-player-playpause"
                    onClick={onTogglePlay}
                    aria-label={isPlaying ? (isVi ? 'Tạm dừng' : 'Pause') : isVi ? 'Phát' : 'Play'}
                    className="w-12 h-9 sm:w-13 sm:h-10 rounded-full bg-white text-black shadow-[0_8px_22px_rgba(0,0,0,0.45)] flex items-center justify-center transition cursor-pointer"
                  >
                    {isBuffering ? (
                      <Loader2 className="w-4.5 h-4.5 animate-spin" />
                    ) : isPlaying ? (
                      <Pause className="w-4.5 h-4.5 fill-current" />
                    ) : (
                      <Play className="w-4.5 h-4.5 fill-current ml-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    data-testid="omni-music-player-next"
                    onClick={onNext}
                    aria-label={isVi ? 'Bài tiếp theo' : 'Next'}
                    className="w-12 h-9 sm:w-13 sm:h-10 rounded-full mochy-liquid-pill text-white flex items-center justify-center transition cursor-pointer"
                  >
                    <FastForward className="w-4.5 h-4.5 fill-current" />
                  </button>
                </div>
              </div>

              {/* Mobile & Tablet Track Meta + Timeline + Bottom Peek Lyrics Pill (Screenshot 2!) */}
              <div className="space-y-3.5 pt-2 lg:hidden">
                {renderScrubBar()}

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setDrawer('queue')}
                    aria-label={isVi ? 'Mở danh sách chờ' : 'Open queue'}
                    className="w-10 h-10 rounded-full mochy-liquid-pill text-white flex items-center justify-center transition cursor-pointer shrink-0"
                  >
                    <ChevronUp className="w-4.5 h-4.5" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-[22px] font-bold text-white tracking-[-0.03em] leading-tight whitespace-nowrap overflow-hidden mochy-title-fade">
                      {track.title}
                    </h2>
                    <div className="text-sm text-white/60 truncate mt-0.5">
                      {track.artist} · <span className="font-num-rounded text-[11px]">{specs.shortBadge}</span>
                    </div>
                  </div>
                </div>

                {/* Quick Utility Strip on Mobile/Tablet Vinyl (Borderless Soft Blur) */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onToggleShuffle}
                      aria-label={isVi ? 'Trộn bài' : 'Shuffle'}
                      className={`w-9 h-9 rounded-full flex items-center justify-center transition cursor-pointer ${
                        shuffle ? 'bg-white text-black' : 'mochy-liquid-pill text-white/80'
                      }`}
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={onCycleRepeat}
                      aria-label={isVi ? 'Lặp lại' : 'Repeat'}
                      className={`w-9 h-9 rounded-full flex items-center justify-center transition cursor-pointer ${
                        repeatMode !== 'off' ? 'bg-white text-black' : 'mochy-liquid-pill text-white/80'
                      }`}
                    >
                      {repeatMode === 'one' ? <Repeat1 className="w-3.5 h-3.5" /> : <Repeat className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="omni-music-mobile-queue-btn"
                      onClick={() => setDrawer('queue')}
                      aria-label={isVi ? 'Danh sách chờ' : 'Queue'}
                      className="h-9 px-3.5 rounded-full mochy-liquid-pill text-xs font-semibold text-white/90 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ListMusic className="w-3.5 h-3.5" />
                      <span className="font-num-rounded">{queue.length}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="omni-music-mobile-info-btn"
                      onClick={() => setDrawer('info')}
                      aria-label={isVi ? 'Thông tin bài hát' : 'Song info'}
                      className="h-9 px-3 rounded-full mochy-liquid-pill text-xs font-semibold text-white/90 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Info className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Bottom Peek Synced Lyrics Pill (Borderless Soft Blur — Screenshot 2!) */}
                <button
                  type="button"
                  data-testid="omni-music-vinyl-lyrics-peek"
                  onClick={() => setDrawer('lyrics')}
                  className="w-full rounded-[20px] mochy-liquid-glass-surface px-5 py-3.5 text-left transition cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-num-rounded font-semibold text-white/50 mb-1">
                    <span>{isVi ? 'Lời bài hát' : 'Lyrics'}</span>
                    <span className="truncate max-w-[65%]">{lyricsProvider}</span>
                  </div>
                  <div
                    key={`${track.id}-${activeEffectiveLyricIdx}`}
                    className="mochy-lyric-spotlight-enter font-display-rounded text-[18px] font-extrabold text-white tracking-[-0.02em] truncate"
                  >
                    {currentPeekLyric}
                  </div>
                  {nextPeekLyric && (
                    <div className="font-display-rounded text-[13.5px] font-medium text-white/45 truncate mt-0.5">
                      {nextPeekLyric}
                    </div>
                  )}
                </button>
              </div>
            </div>

            {/* Desktop Right Column: Track Identity + Scrub + Borderless Live Synced Lyrics + Utility Dock */}
            <div className="hidden lg:flex lg:col-span-5 flex-col gap-5">
              <div className="space-y-1.5">
                <div className="text-[12px] font-num-rounded font-semibold text-white/55">
                  YouTube Music · {specs.shortBadge}
                </div>
                <h2 className="font-display-rounded text-[32px] font-extrabold text-white tracking-[-0.03em] leading-[1.1] line-clamp-2">
                  {track.title}
                </h2>
                <p className="text-[15.5px] font-medium text-white/70 truncate">{track.artist}</p>
              </div>

              {renderScrubBar()}

              {/* Live YouTube Music Synced Lyrics Card (Liquid Glass 24px Concentric — no overflow-hidden on glass host!) */}
              <div
                data-testid="omni-music-lyrics-panel"
                className="h-[314px] rounded-[24px] mochy-liquid-glass px-5 py-4 flex flex-col"
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-bold text-white/90 whitespace-nowrap">
                      {isVi ? 'Lời bài hát' : 'Lyrics'}
                    </span>
                    <span aria-hidden="true" className="text-white/30">·</span>
                    <span
                      data-testid="omni-music-lyrics-provider"
                      className="text-[11.5px] font-num-rounded font-semibold text-white/55 truncate"
                    >
                      {lyricsProvider}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDrawer('lyrics')}
                    aria-label={isVi ? 'Mở toàn bộ lời bài hát' : 'Expand lyrics'}
                    className="w-7 h-7 rounded-full hover:bg-white/[0.12] text-white/65 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div
                  ref={drawer === 'none' && isDesktopViewport && playerStyle === 'vinyl' ? lyricsScrollContainerRef : null}
                  onWheel={handleLyricsUserBrowse}
                  onTouchStart={handleLyricsUserBrowse}
                  onTouchMove={handleLyricsUserBrowse}
                  onScroll={handleLyricsContainerScroll}
                  className="relative flex-1 overflow-y-auto no-scrollbar -mx-5 mochy-lyrics-mask"
                >
                  {renderLyricsBody(true, drawer === 'none' && isDesktopViewport && playerStyle === 'vinyl')}
                </div>
              </div>

              {renderBottomUtilityDock()}
            </div>
          </div>
        )}

        {/* ==================== FULL ART STYLE (Borderless Apple Music Scale Physics) ==================== */}
        {playerStyle === 'fullArt' && (
          <div className="mochy-stage-blur-enter my-auto w-full max-w-[440px] mx-auto flex flex-col gap-4 sm:gap-6 py-1 pb-3">
            <div
              data-testid="omni-music-active-cover"
              data-cover-playing={isPlaying ? 'true' : 'false'}
              className="mochy-cover-physics relative w-full max-w-[280px] sm:max-w-[360px] aspect-square mx-auto rounded-[24px] overflow-hidden bg-zinc-950"
              style={{
                transform: isPlaying ? 'scale(1)' : 'scale(0.88)',
                boxShadow: isPlaying
                  ? `0 30px 76px -14px ${palette.coverShadow}, 0 18px 46px rgba(0, 0, 0, 0.62)`
                  : '0 12px 28px -8px rgba(0, 0, 0, 0.45)',
              }}
            >
              <img
                key={track.id}
                src={coverSrc}
                alt={track.title}
                referrerPolicy="no-referrer"
                onError={(e) => handleYouTubeThumbError(e.currentTarget, track.id)}
                className="mochy-cover-blur-in w-full h-full object-cover"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
            </div>

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="text-[21px] sm:text-[24px] font-extrabold text-white tracking-[-0.03em] leading-tight truncate max-w-full">
                  {track.title}
                </h2>
                <div className="mt-1 flex items-center gap-2 text-[13.5px] text-white/70">
                  <span className="truncate">{track.artist}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-num-rounded text-[11px] text-white/55 shrink-0 tabular-nums">
                    {specs.shortBadge}
                  </span>
                </div>
              </div>

              <button
                type="button"
                data-testid="omni-music-player-like-btn"
                onClick={() => {
                  pulseIcon('like');
                  onToggleLike(track);
                }}
                aria-label={isLiked ? (isVi ? 'Bỏ thích' : 'Unlike') : isVi ? 'Thích bài hát' : 'Like track'}
                aria-pressed={isLiked}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 ${
                  isLiked
                    ? 'bg-white text-black'
                    : 'mochy-liquid-pill text-white'
                }`}
              >
                <AnimatedActionIcon kind="like" active={isLiked} pulseKey={pulses.like} tone="crimson" compact>
                  <Heart className={`w-4.5 h-4.5 ${isLiked ? 'fill-current' : ''}`} />
                </AnimatedActionIcon>
              </button>
            </div>

            {renderScrubBar()}
            {renderTransportControls(true)}
            {renderBottomUtilityDock()}
          </div>
        )}

        {/* ==================== REDESIGNED ORBITAL ARC STYLE (Precision Radial Arc Ring + Full Progressive-Blur Lyrics Stage) ==================== */}
        {playerStyle === 'poster' && (
          <div
            data-testid="omni-music-arc-stage"
            className="mochy-stage-blur-enter my-auto w-full max-w-[1140px] mx-auto flex flex-col lg:grid lg:grid-cols-12 lg:items-center lg:gap-12 justify-between gap-3 py-1 pb-3 lg:pb-1"
          >
            {/* Left / Top Stage: Precision 270-deg Orbital Arc Ring + Concentric Circular Album Cover + Compact Frosted Transport */}
            <div className="lg:col-span-5 flex flex-col items-center lg:items-stretch justify-center gap-4 sm:gap-5">
              {/* Interactive Orbital Arc Disc */}
              <div className="relative w-[238px] h-[238px] sm:w-[300px] sm:h-[300px] lg:w-[344px] lg:h-[344px] mx-auto flex items-center justify-center">
                {/* Soft Cover-Derived Ambient Halo behind Orbital Arc */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-4 rounded-full blur-[64px] opacity-45 transition-colors duration-700"
                  style={{ background: palette.glowTint }}
                />

                {/* Interactive Precision 270-degree Orbital Progress Ring (Click/Tap anywhere on ring to seek) */}
                <svg
                  viewBox="0 0 320 320"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const cx = rect.left + rect.width / 2;
                    const cy = rect.top + rect.height / 2;
                    const angleDeg = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI;
                    // Arc spans 135deg (bottom-left) clockwise 270deg to 45deg (bottom-right)
                    const normalized = (angleDeg - 135 + 360) % 360;
                    const ratio = Math.max(0, Math.min(1, normalized <= 270 ? normalized / 270 : normalized > 315 ? 0 : 1));
                    onSeek(ratio * effectiveDuration);
                  }}
                  aria-label={isVi ? 'Vòng tiến trình Arc' : 'Orbital Arc progress'}
                  className="absolute inset-0 w-full h-full cursor-pointer z-20"
                >
                  {/* Background Subtle Orbital Track */}
                  <path
                    d="M 61 259 A 140 140 0 1 1 259 259"
                    fill="none"
                    stroke="rgba(255, 255, 255, 0.12)"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                  />
                  {/* Active Luminous Orbital Arc */}
                  <path
                    d="M 61 259 A 140 140 0 1 1 259 259"
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="5"
                    strokeLinecap="round"
                    pathLength={100}
                    strokeDasharray="100"
                    strokeDashoffset={Math.max(0, 100 - progressRatio * 100)}
                    style={{
                      transition: 'stroke-dashoffset 220ms linear',
                      filter: 'drop-shadow(0 0 10px rgba(255,255,255,0.45))',
                    }}
                  />
                </svg>

                {/* Floating Concentric Circular Album Cover with Apple Music Play/Pause Scale Physics */}
                <div
                  data-testid="omni-music-active-cover"
                  data-cover-playing={isPlaying ? 'true' : 'false'}
                  style={{
                    transform: isPlaying ? 'scale(1)' : 'scale(0.88)',
                    boxShadow: isPlaying
                      ? `0 28px 72px -14px ${palette.coverShadow}, 0 20px 52px rgba(0, 0, 0, 0.72)`
                      : '0 14px 34px rgba(0, 0, 0, 0.5)',
                  }}
                  className="mochy-cover-physics relative z-10 w-[78%] h-[78%] rounded-full overflow-hidden bg-zinc-950 border border-white/[0.12]"
                >
                  <img
                    key={track.id}
                    src={coverSrc}
                    alt={track.title}
                    referrerPolicy="no-referrer"
                    onError={(e) => handleYouTubeThumbError(e.currentTarget, track.id)}
                    className="mochy-cover-blur-in w-full h-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-white/[0.14]" />
                </div>

                {/* Live Tabular Timecode Readout Anchored Cleanly in the Bottom Open Arc Notch */}
                <div className="pointer-events-none absolute bottom-1.5 inset-x-0 z-20 flex items-center justify-center gap-2 text-[11.5px] font-num-rounded font-semibold text-white/70 tabular-nums">
                  <span className="text-white">{formatPlayerTimecode(currentTime)}</span>
                  <span aria-hidden="true" className="text-white/30">/</span>
                  <span>{formatPlayerTimecode(effectiveDuration)}</span>
                </div>
              </div>

              {/* Track Identity + Heart Action */}
              <div className="w-full max-w-[380px] mx-auto flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h2 className="font-display-rounded text-[21px] sm:text-[24px] font-extrabold text-white tracking-[-0.02em] leading-tight truncate">
                    {track.title}
                  </h2>
                  <div className="mt-1 flex items-center gap-2 text-[13px] text-white/65">
                    <span className="truncate">{track.artist}</span>
                    <span aria-hidden="true" className="text-white/30">·</span>
                    <span className="font-num-rounded text-[11px] text-white/50 shrink-0 tabular-nums">
                      {specs.shortBadge}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="omni-music-player-like-btn"
                  onClick={() => {
                    pulseIcon('arc-like');
                    onToggleLike(track);
                  }}
                  aria-label={isLiked ? (isVi ? 'Bỏ thích' : 'Unlike') : isVi ? 'Thích' : 'Like'}
                  aria-pressed={isLiked}
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 ${
                    isLiked ? 'bg-white text-black shadow-md' : 'mochy-liquid-pill text-white'
                  }`}
                >
                  <AnimatedActionIcon kind="like" active={isLiked} pulseKey={pulses['arc-like']} tone="crimson" compact>
                    <Heart className={`w-4.5 h-4.5 ${isLiked ? 'fill-current' : ''}`} />
                  </AnimatedActionIcon>
                </button>
              </div>

              {/* Sleek Frosted Liquid Glass Transport Capsule */}
              <div className="w-full max-w-[380px] mx-auto space-y-3">
                <div className="rounded-full mochy-glass-dock px-3 py-2 flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={onToggleShuffle}
                    aria-label={isVi ? 'Trộn bài' : 'Shuffle'}
                    aria-pressed={shuffle}
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition cursor-pointer ${
                      shuffle ? 'bg-white/18 text-white' : 'text-white/55 hover:text-white hover:bg-white/[0.08]'
                    }`}
                  >
                    <Shuffle className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    data-testid="omni-music-player-prev"
                    onClick={onPrev}
                    aria-label={isVi ? 'Bài trước' : 'Previous'}
                    className="w-10 h-10 rounded-full text-white hover:bg-white/[0.08] flex items-center justify-center transition cursor-pointer"
                  >
                    <Rewind className="w-5 h-5 fill-current" />
                  </button>
                  <button
                    type="button"
                    data-testid="omni-music-player-playpause"
                    onClick={onTogglePlay}
                    aria-label={isPlaying ? (isVi ? 'Tạm dừng' : 'Pause') : isVi ? 'Phát' : 'Play'}
                    className="w-12 h-12 rounded-full bg-white text-black hover:scale-[1.04] flex items-center justify-center shadow-[0_10px_24px_rgba(0,0,0,0.45)] transition cursor-pointer"
                  >
                    {isBuffering ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : isPlaying ? (
                      <Pause className="w-5 h-5 fill-current" />
                    ) : (
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    data-testid="omni-music-player-next"
                    onClick={onNext}
                    aria-label={isVi ? 'Bài tiếp theo' : 'Next'}
                    className="w-10 h-10 rounded-full text-white hover:bg-white/[0.08] flex items-center justify-center transition cursor-pointer"
                  >
                    <FastForward className="w-5 h-5 fill-current" />
                  </button>
                  <button
                    type="button"
                    onClick={onCycleRepeat}
                    aria-label={isVi ? 'Lặp lại' : 'Repeat'}
                    aria-pressed={repeatMode !== 'off'}
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition cursor-pointer ${
                      repeatMode !== 'off' ? 'bg-white/18 text-white' : 'text-white/55 hover:text-white hover:bg-white/[0.08]'
                    }`}
                  >
                    {repeatMode === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
                  </button>
                </div>

                {/* Compact Utility Row: Lyrics / Queue / Info / Audio Lab */}
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    data-testid="omni-music-player-lyrics-btn"
                    onClick={() => setDrawer('lyrics')}
                    className="h-9 px-3.5 rounded-full mochy-liquid-pill text-xs font-semibold text-white/90 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquareQuote className="w-3.5 h-3.5" />
                    <span>{isVi ? 'Lời bài hát' : 'Lyrics'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="omni-music-player-queue-btn"
                    onClick={() => setDrawer('queue')}
                    className="h-9 px-3.5 rounded-full mochy-liquid-pill text-xs font-semibold text-white/90 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ListMusic className="w-3.5 h-3.5" />
                    <span className="font-num-rounded">{queue.length}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="omni-music-player-info-btn"
                    onClick={() => setDrawer('info')}
                    aria-label={isVi ? 'Thông tin bài hát' : 'Song info'}
                    className="h-9 w-9 rounded-full mochy-liquid-pill text-white/90 flex items-center justify-center cursor-pointer"
                  >
                    <Info className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAudioLab();
                    }}
                    aria-label="Audio Lab"
                    className="h-9 w-9 rounded-full mochy-liquid-pill text-white/90 flex items-center justify-center cursor-pointer"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Right Column (Desktop): Full Immersive Open-Air Apple Music Progressive-Blur Lyrics Canvas */}
            <div className="hidden lg:flex lg:col-span-7 flex-col h-[540px] max-h-[72dvh] min-h-0">
              <div className="flex items-center justify-between gap-2 pb-2 px-1 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-bold text-white/85">
                    {isVi ? 'Lời bài hát trực tiếp' : 'Live Synced Lyrics'}
                  </span>
                  <span aria-hidden="true" className="text-white/30">·</span>
                  <span className="text-[11.5px] font-num-rounded font-semibold text-white/50 truncate">
                    {lyricsProvider}
                  </span>
                  {isUserBrowsingLyrics && (
                    <span className="ml-1 px-2 py-0.5 rounded-full bg-white/[0.1] text-[10.5px] font-semibold text-white/80">
                      {isVi ? 'Đang xem tự do' : 'Browsing'}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setDrawer('lyrics')}
                  aria-label={isVi ? 'Mở toàn màn hình lời bài hát' : 'Expand fullscreen lyrics'}
                  className="w-8 h-8 rounded-full mochy-liquid-pill text-white/80 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div
                ref={drawer === 'none' && isDesktopViewport && playerStyle === 'poster' ? lyricsScrollContainerRef : null}
                data-testid="omni-music-arc-lyrics-scroll"
                onWheel={handleLyricsUserBrowse}
                onTouchStart={handleLyricsUserBrowse}
                onTouchMove={handleLyricsUserBrowse}
                onScroll={handleLyricsContainerScroll}
                className="relative flex-1 overflow-y-auto no-scrollbar -mx-5 mochy-lyrics-mask"
              >
                {renderLyricsBody(false, drawer === 'none' && isDesktopViewport && playerStyle === 'poster')}
              </div>
            </div>

            {/* Mobile Peek Card: Interactive Frosted 2-Line Live Lyric Card */}
            <button
              type="button"
              data-testid="omni-music-arc-lyric-spotlight"
              onClick={() => setDrawer('lyrics')}
              className="lg:hidden w-full max-w-[380px] mx-auto mt-3 rounded-[20px] mochy-liquid-glass-surface px-5 py-3.5 text-left transition cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-num-rounded font-semibold text-white/50 mb-1">
                <span>{isVi ? 'Lời bài hát' : 'Lyrics'}</span>
                <span className="truncate max-w-[65%]">{lyricsProvider}</span>
              </div>
              <div
                key={`${track.id}-${activeEffectiveLyricIdx}`}
                className="mochy-lyric-spotlight-enter font-display-rounded text-[19px] font-extrabold text-white tracking-[-0.02em] leading-[1.35] truncate"
                style={{ textShadow: '0 2px 14px rgba(255,255,255,0.2)' }}
              >
                {currentPeekLyric}
              </div>
              {nextPeekLyric && (
                <div className="font-display-rounded text-[14px] font-semibold text-white/45 truncate mt-0.5">
                  {nextPeekLyric}
                </div>
              )}
            </button>
          </div>
        )}

        {/* ==================== STUDIO STYLE (Responsive Split Stage for Mobile, Tablet & Desktop) ==================== */}
        {playerStyle === 'studio' && (
          <div className="mochy-stage-blur-enter my-auto w-full max-w-[1060px] mx-auto grid grid-cols-1 md:grid-cols-12 gap-5 lg:gap-8 items-center py-1 pb-4">
            <div className="md:col-span-5 flex flex-col gap-4 sm:gap-5">
              <div
                data-testid="omni-music-active-cover"
                data-cover-playing={isPlaying ? 'true' : 'false'}
                style={{
                  transform: isPlaying ? 'scale(1)' : 'scale(0.88)',
                  boxShadow: isPlaying
                    ? `0 26px 64px -12px ${palette.coverShadow}, 0 14px 36px rgba(0, 0, 0, 0.6)`
                    : '0 10px 24px rgba(0, 0, 0, 0.42)',
                }}
                className="mochy-cover-physics w-[216px] h-[216px] sm:w-[270px] sm:h-[270px] md:w-full md:h-auto md:max-w-[330px] aspect-square mx-auto md:mx-0 rounded-[22px] sm:rounded-[24px] overflow-hidden bg-zinc-950"
              >
                <img
                  key={track.id}
                  src={coverSrc}
                  alt={track.title}
                  referrerPolicy="no-referrer"
                  onError={(e) => handleYouTubeThumbError(e.currentTarget, track.id)}
                  className="mochy-cover-blur-in w-full h-full object-cover"
                />
              </div>

              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-[20px] sm:text-[22px] font-extrabold text-white tracking-[-0.03em] truncate">
                    {track.title}
                  </h2>
                  <p className="text-[13px] sm:text-sm text-white/70 truncate mt-0.5">
                    {track.artist} · <span className="font-num-rounded text-xs">{specs.shortBadge}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    pulseIcon('like-studio');
                    onToggleLike(track);
                  }}
                  aria-label={isLiked ? (isVi ? 'Bỏ thích' : 'Unlike') : isVi ? 'Thích' : 'Like'}
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 ${
                    isLiked
                      ? 'bg-white text-black'
                      : 'mochy-liquid-pill text-white'
                  }`}
                >
                  <AnimatedActionIcon kind="like" active={isLiked} pulseKey={pulses['like-studio']} tone="crimson" compact>
                    <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                  </AnimatedActionIcon>
                </button>
              </div>

              {renderScrubBar()}
              {renderTransportControls(false)}
              {renderBottomUtilityDock()}
            </div>

            <div className="md:col-span-7 h-[260px] sm:h-[340px] md:h-[490px] lg:h-[520px] rounded-[24px] mochy-liquid-glass px-5 sm:px-7 py-4 sm:py-5 flex flex-col">
              <div className="flex items-center justify-between pb-3 shrink-0">
                <span className="text-xs font-bold text-white/85">
                  {isVi ? 'Lời bài hát đồng bộ' : 'Synchronized Lyrics'}
                </span>
                <span className="text-[11.5px] font-num-rounded font-semibold text-white/55">{lyricsProvider}</span>
              </div>
              <div
                ref={drawer === 'none' && playerStyle === 'studio' ? lyricsScrollContainerRef : null}
                onWheel={handleLyricsUserBrowse}
                onTouchStart={handleLyricsUserBrowse}
                onTouchMove={handleLyricsUserBrowse}
                onScroll={handleLyricsContainerScroll}
                className="relative flex-1 overflow-y-auto no-scrollbar -mx-5 sm:-mx-7 mochy-lyrics-mask"
              >
                {renderLyricsBody(false, drawer === 'none' && playerStyle === 'studio')}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ===================== FULL-HEIGHT FROSTED LYRICS VIEW (Single-Pass ::before Blur — Zero Nested Blur!) ===================== */}
      {drawer === 'lyrics' && (
        <div
          data-testid="omni-music-drawer-lyrics"
          className="mochy-sheet-enter mochy-drawer-glass fixed inset-0 z-[270] flex flex-col"
        >
          <div className="w-full max-w-[660px] mx-auto h-full flex flex-col px-5 sm:px-8 pt-[env(safe-area-inset-top,0px)] pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
            {/* Grabber Bar */}
            <div className="pt-3.5 pb-2 flex justify-center shrink-0">
              <button
                type="button"
                onClick={() => setDrawer('none')}
                aria-label={isVi ? 'Đóng lời bài hát' : 'Close lyrics'}
                className="w-12 h-1.5 rounded-full bg-white/30 hover:bg-white/50 transition cursor-pointer"
              />
            </div>

            {/* Compact Track Header (Screenshots 4 & 6!) */}
            <div className="py-2.5 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <div className="w-12 h-12 rounded-[14px] overflow-hidden bg-zinc-900 shrink-0 shadow-lg">
                  <img
                    src={coverSrc}
                    alt={track.title}
                    referrerPolicy="no-referrer"
                    onError={(e) => handleYouTubeThumbError(e.currentTarget, track.id)}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-display-rounded text-[17px] font-extrabold text-white tracking-[-0.02em] truncate">
                    {track.title}
                  </div>
                  <div className="text-[13px] font-medium text-white/60 truncate">{track.artist}</div>
                </div>
              </div>
              <button
                type="button"
                data-testid="omni-music-drawer-close"
                onClick={() => setDrawer('none')}
                aria-label={isVi ? 'Đóng' : 'Close'}
                className="w-9 h-9 rounded-full mochy-nested-pill text-white/85 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="shrink-0 pb-2">
              <button
                type="button"
                aria-expanded={lyricsSettingsOpen}
                onClick={() => setLyricsSettingsOpen((value) => !value)}
                className="h-8 px-3 rounded-full mochy-nested-pill text-[11px] font-semibold text-white/75 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5 shrink-0" />
                <span>{isVi ? 'Sắp xếp nguồn lời' : 'Sort providers'}</span>
                <span className="text-white/45">· {lyricsProvider}</span>
              </button>
              {lyricsSettingsOpen && (
                <div className="mt-2 rounded-2xl mochy-nested-card p-2.5 space-y-1">
                  {lyricsProviders.map((provider, index) => (
                    <div key={provider.id} className="flex items-center gap-2 min-h-9">
                      <input
                        type="checkbox"
                        checked={provider.enabled}
                        aria-label={`${provider.label} ${isVi ? 'đang bật' : 'enabled'}`}
                        onChange={(event) =>
                          updateLyricsProviders(
                            lyricsProviders.map((item) =>
                              item.id === provider.id
                                ? { ...item, enabled: event.currentTarget.checked }
                                : item
                            )
                          )
                        }
                        className="accent-white"
                      />
                      <span className={`min-w-0 flex-1 text-xs ${provider.enabled ? 'text-white/85' : 'text-white/40'}`}>
                        {index + 1}. {provider.label}
                      </span>
                      <button
                        type="button"
                        disabled={index === 0}
                        aria-label={`${isVi ? 'Đưa lên' : 'Move up'} ${provider.label}`}
                        onClick={() => moveLyricsProvider(index, -1)}
                        className="w-7 h-7 rounded-full text-white/65 disabled:opacity-25 flex items-center justify-center cursor-pointer"
                      >
                        <ChevronUp className="w-4 h-4 shrink-0" />
                      </button>
                      <button
                        type="button"
                        disabled={index === lyricsProviders.length - 1}
                        aria-label={`${isVi ? 'Đưa xuống' : 'Move down'} ${provider.label}`}
                        onClick={() => moveLyricsProvider(index, 1)}
                        className="w-7 h-7 rounded-full text-white/65 disabled:opacity-25 flex items-center justify-center cursor-pointer"
                      >
                        <ChevronDown className="w-4 h-4 shrink-0" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Progressive-Blur Synced Lyrics Scroll Stage + Floating Right Actions (^ & Heart) */}
            <div className="relative flex-1 min-h-0">
              <div
                ref={lyricsScrollContainerRef}
                data-testid="omni-music-lyrics-scroll-container"
                onWheel={handleLyricsUserBrowse}
                onTouchStart={handleLyricsUserBrowse}
                onTouchMove={handleLyricsUserBrowse}
                onScroll={handleLyricsContainerScroll}
                className="h-full overflow-y-auto no-scrollbar -mx-5 sm:-mx-8 mochy-lyrics-mask"
              >
                {renderLyricsBody(false, true)}
              </div>

              {/* Floating Circular ^ & Heart Stack on Right (Rule 2: mochy-nested-pill inside blurred drawer) */}
              <div className="absolute right-0 bottom-4 z-20 flex flex-col items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setDrawer('none')}
                  aria-label={isVi ? 'Quay về trình phát' : 'Back to player'}
                  className="w-10 h-10 rounded-full mochy-nested-pill text-white flex items-center justify-center transition cursor-pointer"
                >
                  <ChevronUp className="w-4.5 h-4.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    pulseIcon('lyrics-like');
                    onToggleLike(track);
                  }}
                  aria-label={isLiked ? (isVi ? 'Bỏ thích' : 'Unlike') : isVi ? 'Thích' : 'Like'}
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer ${
                    isLiked ? 'bg-white text-black' : 'mochy-nested-pill text-white'
                  }`}
                >
                  <AnimatedActionIcon kind="like" active={isLiked} pulseKey={pulses['lyrics-like']} tone="crimson" compact>
                    <Heart className={`w-4.5 h-4.5 ${isLiked ? 'fill-current' : ''}`} />
                  </AnimatedActionIcon>
                </button>
              </div>
            </div>

            {/* Integrated Bottom Scrub Bar + Big Clean Borderless Transport Controls + "Bài tiếp theo" Pill */}
            <div className="pt-3 space-y-4 shrink-0">
              {renderScrubBar()}

              <div className="flex items-center justify-center gap-10 sm:gap-14 py-1">
                <button
                  type="button"
                  onClick={onPrev}
                  aria-label={isVi ? 'Bài trước' : 'Previous'}
                  className="w-12 h-12 rounded-full text-white hover:bg-white/10 flex items-center justify-center transition cursor-pointer"
                >
                  <Rewind className="w-9 h-9 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? (isVi ? 'Tạm dừng' : 'Pause') : isVi ? 'Phát' : 'Play'}
                  className="w-14 h-14 rounded-full text-white hover:bg-white/10 flex items-center justify-center transition cursor-pointer"
                >
                  {isBuffering ? (
                    <Loader2 className="w-9 h-9 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="w-10 h-10 fill-current" />
                  ) : (
                    <Play className="w-10 h-10 fill-current ml-1" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  aria-label={isVi ? 'Bài tiếp theo' : 'Next'}
                  className="w-12 h-12 rounded-full text-white hover:bg-white/10 flex items-center justify-center transition cursor-pointer"
                >
                  <FastForward className="w-9 h-9 fill-current" />
                </button>
              </div>

              {/* Bottom "Bài tiếp theo" Pill (Rule 2: mochy-nested-card inside blurred drawer) */}
              {nextQueueTrack && (
                <button
                  type="button"
                  data-testid="omni-music-lyrics-upnext-pill"
                  onClick={() => setDrawer('queue')}
                  className="w-full rounded-[20px] mochy-nested-card px-4 py-3 flex items-center gap-3 text-left transition hover:bg-white/[0.08] cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-[12px] overflow-hidden bg-zinc-900 shrink-0">
                    <img
                      src={upgradeYouTubeThumbnailUrl(nextQueueTrack.cover, nextQueueTrack.id)}
                      alt={nextQueueTrack.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => handleYouTubeThumbError(e.currentTarget, nextQueueTrack.id)}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-semibold text-white/50">
                      {isVi ? 'Bài tiếp theo' : 'Up next'}
                    </div>
                    <div className="text-[14px] font-bold text-white truncate">
                      {nextQueueTrack.title}
                    </div>
                  </div>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================== FULL-HEIGHT FROSTED QUEUE VIEW (Single-Pass ::before Blur — Zero Nested Blur!) ===================== */}
      {drawer === 'queue' && (
        <div
          data-testid="omni-music-drawer-queue"
          className="mochy-sheet-enter mochy-drawer-glass fixed inset-0 z-[270] flex flex-col"
        >
          <div className="w-full max-w-[660px] mx-auto h-full flex flex-col px-5 sm:px-8 pt-[env(safe-area-inset-top,0px)] pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
            {/* Grabber Bar */}
            <div className="pt-3.5 pb-2 flex justify-center shrink-0">
              <button
                type="button"
                onClick={() => setDrawer('none')}
                aria-label={isVi ? 'Đóng danh sách chờ' : 'Close queue'}
                className="w-12 h-1.5 rounded-full bg-white/30 hover:bg-white/50 transition cursor-pointer"
              />
            </div>

            {/* Compact Track Header + Heart + Close */}
            <div className="py-2.5 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <div className="w-12 h-12 rounded-[14px] overflow-hidden bg-zinc-900 shrink-0 shadow-lg">
                  <img
                    src={coverSrc}
                    alt={track.title}
                    referrerPolicy="no-referrer"
                    onError={(e) => handleYouTubeThumbError(e.currentTarget, track.id)}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-display-rounded text-[17px] font-extrabold text-white tracking-[-0.02em] truncate">
                    {track.title}
                  </div>
                  <div className="text-[13px] font-medium text-white/60 truncate">{track.artist}</div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    pulseIcon('queue-like');
                    onToggleLike(track);
                  }}
                  aria-label={isLiked ? (isVi ? 'Bỏ thích' : 'Unlike') : isVi ? 'Thích' : 'Like'}
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition cursor-pointer ${
                    isLiked ? 'bg-white text-black' : 'mochy-nested-pill text-white'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                </button>
                <button
                  type="button"
                  data-testid="omni-music-drawer-close"
                  onClick={() => setDrawer('none')}
                  aria-label={isVi ? 'Đóng' : 'Close'}
                  className="w-9 h-9 rounded-full mochy-nested-pill text-white/85 hover:text-white flex items-center justify-center transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Queue Body: "Đang Phát" + "Tiếp tục phát" + Right Floating Shuffle/Repeat Controls */}
            <div className="relative flex-1 min-h-0">
              <div className="h-full overflow-y-auto no-scrollbar pr-12 space-y-5 py-2">
                {/* "Đang Phát" Active Card (Rule 2: mochy-nested-card inside blurred drawer) */}
                <div className="space-y-2.5">
                  <div className="font-display-rounded text-[18px] font-extrabold text-white tracking-[-0.02em]">
                    {isVi ? 'Đang Phát' : 'Now Playing'}
                  </div>
                  <div className="rounded-[20px] mochy-nested-card px-3.5 py-3 flex items-center gap-3.5">
                    <div className="relative w-12 h-12 rounded-[12px] overflow-hidden bg-zinc-900 shrink-0">
                      <img
                        src={coverSrc}
                        alt={track.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => handleYouTubeThumbError(e.currentTarget, track.id)}
                        className="w-full h-full object-cover opacity-75"
                      />
                      <span className="absolute inset-0 flex items-center justify-center gap-[2.5px]">
                        <span className="w-[2.5px] h-3.5 rounded-full bg-white mochy-eq-bar" />
                        <span className="w-[2.5px] h-5 rounded-full bg-white mochy-eq-bar" style={{ animationDelay: '150ms' }} />
                        <span className="w-[2.5px] h-3 rounded-full bg-white mochy-eq-bar" style={{ animationDelay: '300ms' }} />
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[14.5px] font-bold text-white truncate">{track.title}</div>
                      <div className="text-xs text-white/60 truncate mt-0.5">{track.artist}</div>
                    </div>
                  </div>
                </div>

                {/* "Tiếp tục phát" Queue List */}
                <div className="space-y-2.5 pb-6">
                  <div>
                    <div className="font-display-rounded text-[18px] font-extrabold text-white tracking-[-0.02em]">
                      {isVi ? 'Tiếp tục phát' : 'Continue Playing'}
                    </div>
                    <div className="text-xs text-white/50 mt-0.5">
                      {isVi ? `Hàng đợi từ YouTube Music · ${queue.length} bài` : `Queue from YouTube Music · ${queue.length} tracks`}
                    </div>
                  </div>
                  <div className="space-y-1">
                    {queue.map((qItem, idx) => {
                      const isActive = idx === queueIndex;
                      if (isActive) return null;
                      return (
                        <button
                          key={`${qItem.id}-${idx}`}
                          type="button"
                          onClick={() => onSelectQueueIndex(idx)}
                          className="w-full px-2 py-2.5 rounded-[16px] hover:bg-white/[0.06] flex items-center gap-3 text-left transition cursor-pointer"
                        >
                          <div className="w-11 h-11 rounded-[12px] overflow-hidden bg-zinc-900 shrink-0">
                            <img
                              src={upgradeYouTubeThumbnailUrl(qItem.cover, qItem.id)}
                              alt={qItem.title}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              onError={(e) => handleYouTubeThumbError(e.currentTarget, qItem.id)}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-[14px] font-bold text-white truncate">{qItem.title}</div>
                            <div className="text-xs text-white/55 truncate mt-0.5">{qItem.artist}</div>
                          </div>
                          <Menu className="w-4 h-4 text-white/35 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right-Side Floating Circular Queue Controls (Rule 2: mochy-nested-pill inside blurred drawer) */}
              <div className="absolute right-0 bottom-4 z-20 flex flex-col items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setDrawer('none')}
                  aria-label={isVi ? 'Quay về trình phát' : 'Back to player'}
                  className="w-10 h-10 rounded-full mochy-nested-pill text-white flex items-center justify-center transition cursor-pointer"
                >
                  <ChevronUp className="w-4.5 h-4.5" />
                </button>
                <button
                  type="button"
                  onClick={onToggleShuffle}
                  aria-label={isVi ? 'Trộn bài' : 'Shuffle'}
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer ${
                    shuffle ? 'bg-white text-black' : 'mochy-nested-pill text-white'
                  }`}
                >
                  <Shuffle className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onCycleRepeat}
                  aria-label={isVi ? 'Lặp lại' : 'Repeat'}
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer ${
                    repeatMode !== 'off' ? 'bg-white text-black' : 'mochy-nested-pill text-white'
                  }`}
                >
                  {repeatMode === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Integrated Bottom Scrub Bar + Big Transport Controls + Lyrics Peek Pill */}
            <div className="pt-3 space-y-4 shrink-0">
              {renderScrubBar()}

              <div className="flex items-center justify-center gap-10 sm:gap-14 py-1">
                <button
                  type="button"
                  onClick={onPrev}
                  aria-label={isVi ? 'Bài trước' : 'Previous'}
                  className="w-12 h-12 rounded-full text-white hover:bg-white/10 flex items-center justify-center transition cursor-pointer"
                >
                  <Rewind className="w-9 h-9 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? (isVi ? 'Tạm dừng' : 'Pause') : isVi ? 'Phát' : 'Play'}
                  className="w-14 h-14 rounded-full text-white hover:bg-white/10 flex items-center justify-center transition cursor-pointer"
                >
                  {isBuffering ? (
                    <Loader2 className="w-9 h-9 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="w-10 h-10 fill-current" />
                  ) : (
                    <Play className="w-10 h-10 fill-current ml-1" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  aria-label={isVi ? 'Bài tiếp theo' : 'Next'}
                  className="w-12 h-12 rounded-full text-white hover:bg-white/10 flex items-center justify-center transition cursor-pointer"
                >
                  <FastForward className="w-9 h-9 fill-current" />
                </button>
              </div>

              {/* Bottom Lyrics Peek Pill (Rule 2: mochy-nested-card inside blurred drawer) */}
              <button
                type="button"
                data-testid="omni-music-queue-lyrics-pill"
                onClick={() => setDrawer('lyrics')}
                className="w-full rounded-[20px] mochy-nested-card px-5 py-3.5 text-left transition hover:bg-white/[0.08] cursor-pointer"
              >
                <div className="font-display-rounded text-[16px] font-extrabold text-white truncate">
                  {currentPeekLyric}
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== INFO SHEET (Single-Pass Glass Sheet, Non-Blurred Scrim — Zero Nested Blur!) ===================== */}
      {drawer === 'info' && (
        <div
          className="fixed inset-0 z-[270] bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-5"
          onClick={() => setDrawer('none')}
        >
          <div
            data-testid="omni-music-drawer-info"
            onClick={(e) => e.stopPropagation()}
            className="mochy-sheet-enter w-full sm:max-w-[520px] max-h-[82dvh] rounded-t-[24px] sm:rounded-[24px] mochy-liquid-glass-surface flex flex-col pb-[env(safe-area-inset-bottom,0px)]"
          >
            <div className="pt-3 pb-1 flex justify-center sm:hidden">
              <span className="w-10 h-1 rounded-full bg-white/30" />
            </div>

            <div className="px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-[12px] overflow-hidden bg-zinc-900 shrink-0">
                  <img
                    src={coverSrc}
                    alt={track.title}
                    referrerPolicy="no-referrer"
                    onError={(e) => handleYouTubeThumbError(e.currentTarget, track.id)}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <div className="font-display-rounded text-[15px] font-bold text-white truncate">
                    {track.title}
                  </div>
                  <div className="text-xs text-white/60 truncate">{track.artist}</div>
                </div>
              </div>
              <button
                type="button"
                data-testid="omni-music-drawer-close"
                onClick={() => setDrawer('none')}
                aria-label={isVi ? 'Đóng' : 'Close'}
                className="w-8 h-8 rounded-full mochy-nested-pill text-white/85 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative flex-1 overflow-y-auto no-scrollbar px-5 py-4 space-y-5">
              <div className="space-y-2.5">
                <div className="text-sm font-bold text-white">
                  {isVi ? 'Nguồn phát' : 'Provider'}
                </div>
                <div className="p-4 rounded-[20px] bg-white/[0.06] border border-white/[0.08] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-11 h-11 rounded-[14px] bg-[#ff0033] text-white flex items-center justify-center shrink-0">
                      <Disc3 className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white">YouTube Music</div>
                      <div className="text-xs text-white/55 truncate">
                        {isVi ? 'Luồng âm thanh trực tiếp chất lượng cao' : 'Direct high-fidelity audio stream'}
                      </div>
                    </div>
                  </div>
                  {onOpenVideoInOmniTube && (
                    <button
                      type="button"
                      onClick={() => {
                        setDrawer('none');
                        onClose();
                        onOpenVideoInOmniTube(track);
                      }}
                      className="h-8 px-3.5 rounded-full mochy-nested-pill text-xs font-semibold text-white inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{isVi ? 'Xem MV' : 'Watch MV'}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="text-sm font-bold text-white">
                  {isVi ? 'Định dạng & Thông số' : 'Format & about'}
                </div>
                <div className="p-4 rounded-[20px] bg-white/[0.06] space-y-3">
                  <div className="text-xl font-bold text-white tracking-tight font-num-rounded">
                    {specs.extension}
                  </div>
                  <dl className="grid grid-cols-2 gap-y-2 text-xs">
                    <dt className="text-white/50">{isVi ? 'Tần số mẫu' : 'Sample rate'}</dt>
                    <dd className="text-white font-semibold font-num-rounded tabular-nums">
                      {specs.sampleRate}
                    </dd>
                    <dt className="text-white/50">{isVi ? 'Tốc độ bit' : 'Bitrate'}</dt>
                    <dd className="text-white font-semibold font-num-rounded tabular-nums">
                      {specs.bitrate}
                    </dd>
                    <dt className="text-white/50">{isVi ? 'Kênh âm thanh' : 'Channel type'}</dt>
                    <dd className="text-white font-semibold">{specs.channels}</dd>
                    <dt className="text-white/50">{isVi ? 'Định dạng gói' : 'Container'}</dt>
                    <dd className="text-white font-semibold font-num-rounded">{specs.container}</dd>
                    <dt className="text-white/50">{isVi ? 'Hiệu ứng lời' : 'Lyrics motion'}</dt>
                    <dd className="text-white font-semibold">{isVi ? lyricsProfile.labelVi : lyricsProfile.labelEn}</dd>
                    <dt className="text-white/50">{isVi ? 'Thời lượng' : 'Length'}</dt>
                    <dd className="text-white font-semibold font-num-rounded tabular-nums">
                      {formatPlayerTimecode(effectiveDuration)}
                    </dd>
                  </dl>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
