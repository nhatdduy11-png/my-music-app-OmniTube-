import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ChevronUp,
  ChevronDown,
  ThumbsUp,
  MessageSquare,
  Share2,
  Bookmark,
  Tv,
  X,
  Check,
  RefreshCw,
  Loader2,
  Bell,
  BellRing,
  Play,
  Pause,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Lang } from '../i18n';
import {
  YTVideoResult,
  YTChannelTarget,
  evaluateShortsVerticalSwipe,
  upgradeYouTubeThumbnailUrl,
  handleYouTubeThumbLoad,
  handleYouTubeThumbError,
} from '../utils/youtubeHiFiLogic';
import { copyToClipboard } from '../utils/browser';
import { YouTubeCommentsSection } from './YouTubeCommentsSection';
import type { YTWatchItem } from './YouTubeHiFiWatchTab';
import { SwipeableBottomSheet, SheetDragHandleBar } from './SwipeableBottomSheet';
import { AnimatedActionIcon } from './AnimatedActionIcon';

export const YouTubeShortsIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.05"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M17.4 6.2a2.65 2.65 0 0 0-3.65-.92l-7.1 4.18a2.55 2.55 0 0 0-.2 4.24l1.15.72-1.15.68a2.62 2.62 0 0 0-.9 3.6 2.65 2.65 0 0 0 3.65.92l7.1-4.18a2.55 2.55 0 0 0 .2-4.24l-1.15-.72 1.15-.68a2.62 2.62 0 0 0 .9-3.6Z" />
    <path d="M10.4 9.55 14.85 12l-4.45 2.45v-4.9Z" fill="currentColor" stroke="none" />
  </svg>
);

const SHORTS_TOPICS = [
  { id: 'trending', labelVi: 'Thịnh hành', labelEn: 'Trending', query: '' },
  { id: 'funny', labelVi: 'Hài hước', labelEn: 'Comedy', query: 'hài hước Việt Nam' },
  { id: 'music', labelVi: 'Âm nhạc', labelEn: 'Music', query: 'nhạc trẻ remix dance' },
  { id: 'food', labelVi: 'Ẩm thực', labelEn: 'Food', query: 'ẩm thực review món ngon' },
  { id: 'gaming', labelVi: 'Gaming', labelEn: 'Gaming', query: 'gaming highlight liên quân gta' },
];

interface YouTubeShortsViewProps {
  lang: Lang;
  shorts: YTVideoResult[];
  loading: boolean;
  initialIndex?: number;
  user: {
    uid: string;
    displayName?: string | null;
    photoURL?: string | null;
    email?: string | null;
    emailVerified?: boolean;
  } | null;
  isVideoLiked: (videoId: string) => boolean;
  isVideoInWatchLater: (videoId: string) => boolean;
  isChannelSubscribed: (channelName: string) => boolean;
  onToggleLike: (item: YTWatchItem) => void;
  onToggleWatchLater: (item: YTWatchItem) => void;
  onToggleSubscribe: (channel: { name: string; avatar?: string }) => void;
  onBrowseChannel?: (target: YTChannelTarget) => void;
  onOpenInFullWatch: (item: YTWatchItem) => void;
  onRefreshShorts: (topicQuery?: string) => void;
  onRequestSignIn: () => void;
  showToast: (msg: string, ms?: number) => void;
}

export const YouTubeShortsView: React.FC<YouTubeShortsViewProps> = ({
  lang,
  shorts,
  loading,
  initialIndex = 0,
  user,
  isVideoLiked,
  isVideoInWatchLater,
  isChannelSubscribed,
  onToggleLike,
  onToggleWatchLater,
  onToggleSubscribe,
  onBrowseChannel,
  onOpenInFullWatch,
  onRefreshShorts,
  onRequestSignIn,
  showToast,
}) => {
  const isVi = lang === 'vi';
  const [currentIndex, setCurrentIndex] = useState(
    Math.max(0, Math.min(initialIndex, Math.max(0, shorts.length - 1)))
  );
  const [activeTopic, setActiveTopic] = useState('trending');
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [copiedId, setCopiedId] = useState('');

  // Playback & Gesture Physics State
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [tapPulse, setTapPulse] = useState<'play' | 'pause' | 'like' | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const wheelLockRef = useRef(0);
  const tapPulseTimerRef = useRef<number | null>(null);
  const lastTapAtRef = useRef(0);
  const swipeRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastY: number;
    lastT: number;
    vy: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    setCurrentIndex(Math.max(0, Math.min(initialIndex, Math.max(0, shorts.length - 1))));
  }, [initialIndex]);

  useEffect(() => {
    setCurrentIndex((prev) => (shorts.length > 0 && prev >= shorts.length ? 0 : prev));
  }, [shorts.length]);

  useEffect(() => {
    // Reset playback UI cleanly on Short switch
    setIsPaused(false);
    setDragOffsetY(0);
    setIsDragging(false);
  }, [currentIndex]);

  useEffect(() => {
    return () => {
      if (tapPulseTimerRef.current) window.clearTimeout(tapPulseTimerRef.current);
    };
  }, []);

  const postYouTubeCommand = useCallback((func: string, args: unknown[] = []) => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'command', func, args }),
        '*'
      );
    } catch {}
  }, []);

  const flashTapPulse = useCallback((kind: 'play' | 'pause' | 'like') => {
    setTapPulse(kind);
    if (tapPulseTimerRef.current) window.clearTimeout(tapPulseTimerRef.current);
    tapPulseTimerRef.current = window.setTimeout(() => setTapPulse(null), 420);
  }, []);

  const goPrev = useCallback(() => {
    setCurrentIndex((idx) => (idx > 0 ? idx - 1 : idx));
  }, []);

  const goNext = useCallback(() => {
    setCurrentIndex((idx) => (idx < shorts.length - 1 ? idx + 1 : idx));
  }, [shorts.length]);

  const handleTogglePlayPause = useCallback(() => {
    setIsPaused((prev) => {
      const nextPaused = !prev;
      postYouTubeCommand(nextPaused ? 'pauseVideo' : 'playVideo');
      flashTapPulse(nextPaused ? 'pause' : 'play');
      return nextPaused;
    });
  }, [postYouTubeCommand, flashTapPulse]);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const nextMuted = !prev;
      postYouTubeCommand(nextMuted ? 'mute' : 'unMute');
      return nextMuted;
    });
  }, [postYouTubeCommand]);

  // Keyboard ArrowUp / ArrowDown / Space / M navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        goPrev();
      } else if (e.key === ' ' && !commentsOpen) {
        e.preventDefault();
        handleTogglePlayPause();
      } else if (e.key.toLowerCase() === 'm' && !commentsOpen) {
        e.preventDefault();
        handleToggleMute();
      } else if (e.key === 'Escape' && commentsOpen) {
        setCommentsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goNext, goPrev, commentsOpen, handleTogglePlayPause, handleToggleMute]);

  const handleWheel = (e: React.WheelEvent) => {
    if (commentsOpen) return;
    const now = Date.now();
    if (now - wheelLockRef.current < 440) return;
    if (Math.abs(e.deltaY) > 40) {
      wheelLockRef.current = now;
      if (e.deltaY > 0) goNext();
      else goPrev();
    }
  };

  const activeShort = shorts[currentIndex] || null;
  const prevShort = currentIndex > 0 ? shorts[currentIndex - 1] : null;
  const nextShort = currentIndex < shorts.length - 1 ? shorts[currentIndex + 1] : null;

  const liked = activeShort ? isVideoLiked(activeShort.id) : false;
  const saved = activeShort ? isVideoInWatchLater(activeShort.id) : false;
  const subbed = activeShort ? isChannelSubscribed(activeShort.author) : false;

  const toWatchItem = (s: YTVideoResult): YTWatchItem => ({
    id: s.id,
    title: s.title,
    author: s.author || 'OmniTube Shorts',
    authorAvatar: s.authorAvatar,
    duration: s.duration || 30,
    cover: upgradeYouTubeThumbnailUrl(s.cover, s.id, { isShort: true }),
    url: `https://www.youtube.com/watch?v=${s.id}`,
    views: s.views,
    uploadedDate: s.uploadedDate,
  });

  // Pointer/Touch Vertical Swipe Over IFrame (Works Smoothly on Mobile Touch & Desktop Drag)
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (commentsOpen) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if ((e.target as HTMLElement).closest('button, a')) return;
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {}
    swipeRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastY: e.clientY,
      lastT: performance.now(),
      vy: 0,
      moved: false,
    };
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = swipeRef.current;
    if (!s || commentsOpen) return;
    const dx = e.clientX - s.startX;
    const dy = e.clientY - s.startY;
    if (!s.moved && Math.hypot(dx, dy) > 8) {
      s.moved = true;
      setIsDragging(true);
    }
    if (!s.moved) return;

    const now = performance.now();
    const dt = Math.max(4, now - s.lastT);
    const instVy = (e.clientY - s.lastY) / dt;
    s.vy = s.vy * 0.45 + instVy * 0.55;
    s.lastY = e.clientY;
    s.lastT = now;

    const res = evaluateShortsVerticalSwipe(
      dy,
      dx,
      s.vy,
      currentIndex > 0,
      currentIndex < shorts.length - 1
    );
    setDragOffsetY(res.clampedOffsetY);
  };

  const handleStagePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = swipeRef.current;
    if (!s) return;
    swipeRef.current = null;
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {}

    const dx = e.clientX - s.startX;
    const dy = e.clientY - s.startY;
    const stale = performance.now() - s.lastT > 90;
    const vy = stale ? 0 : s.vy;

    setIsDragging(false);

    if (s.moved) {
      const res = evaluateShortsVerticalSwipe(
        dy,
        dx,
        vy,
        currentIndex > 0,
        currentIndex < shorts.length - 1
      );
      setDragOffsetY(0);
      if (res.action === 'next') {
        goNext();
      } else if (res.action === 'prev') {
        goPrev();
      }
      return;
    }

    setDragOffsetY(0);

    // Single Tap -> Play/Pause | Double Tap -> Instant Like
    const now = Date.now();
    if (now - lastTapAtRef.current < 260 && activeShort) {
      lastTapAtRef.current = 0;
      if (!isVideoLiked(activeShort.id)) {
        onToggleLike(toWatchItem(activeShort));
      }
      // Resume if first tap paused it
      if (isPaused) {
        setIsPaused(false);
        postYouTubeCommand('playVideo');
      }
      flashTapPulse('like');
      return;
    }
    lastTapAtRef.current = now;
    handleTogglePlayPause();
  };

  const renderActionButtons = (mobileOverlay: boolean) => {
    if (!activeShort) return null;
    const btnCircle = mobileOverlay
      ? 'w-11 h-11 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md border border-white/15'
      : 'w-11 h-11 rounded-full bg-zinc-900/95 hover:bg-zinc-800 border border-zinc-800';
    const labelCls = mobileOverlay
      ? 'text-[11px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]'
      : 'text-[11px] font-medium text-zinc-300';

    return (
      <>
        <button
          type="button"
          data-testid="yt-shorts-like-btn"
          onClick={(e) => {
            e.stopPropagation();
            onToggleLike(toWatchItem(activeShort));
          }}
          aria-label={isVi ? 'Thích Short này' : 'Like this Short'}
          className="flex flex-col items-center gap-1 group cursor-pointer"
        >
          <span
            className={`w-11 h-11 rounded-full flex items-center justify-center border transition active:scale-90 ${
              liked
                ? 'bg-white text-zinc-950 border-white'
                : `${btnCircle} text-white`
            }`}
          >
            <AnimatedActionIcon kind="like" active={liked} tone="crimson">
              <ThumbsUp className={`w-5 h-5 ${liked ? 'fill-zinc-950' : ''}`} />
            </AnimatedActionIcon>
          </span>
          <span className={labelCls}>
            {liked ? (isVi ? 'Đã thích' : 'Liked') : isVi ? 'Thích' : 'Like'}
          </span>
        </button>

        <button
          type="button"
          data-testid="yt-shorts-comments-btn"
          onClick={(e) => {
            e.stopPropagation();
            setCommentsOpen((v) => !v);
          }}
          aria-label={isVi ? 'Mở bình luận Short' : 'Open Short comments'}
          className="flex flex-col items-center gap-1 group cursor-pointer"
        >
          <span
            className={`w-11 h-11 rounded-full flex items-center justify-center border transition active:scale-90 ${
              commentsOpen
                ? 'bg-red-600 text-white border-red-500'
                : `${btnCircle} text-white`
            }`}
          >
            <AnimatedActionIcon kind="comment" active={commentsOpen}>
              <MessageSquare className="w-5 h-5" />
            </AnimatedActionIcon>
          </span>
          <span className={labelCls}>{isVi ? 'Bình luận' : 'Comments'}</span>
        </button>

        <button
          type="button"
          data-testid="yt-shorts-save-btn"
          onClick={(e) => {
            e.stopPropagation();
            onToggleWatchLater(toWatchItem(activeShort));
          }}
          aria-label={isVi ? 'Lưu Xem sau' : 'Save to Watch later'}
          className="flex flex-col items-center gap-1 group cursor-pointer"
        >
          <span
            className={`w-11 h-11 rounded-full flex items-center justify-center border transition active:scale-90 ${
              saved
                ? 'bg-white text-zinc-950 border-white'
                : `${btnCircle} text-white`
            }`}
          >
            <AnimatedActionIcon kind="bookmark" active={saved} tone="light">
              <Bookmark className={`w-5 h-5 ${saved ? 'fill-zinc-950' : ''}`} />
            </AnimatedActionIcon>
          </span>
          <span className={labelCls}>
            {saved ? (isVi ? 'Đã lưu' : 'Saved') : isVi ? 'Lưu' : 'Save'}
          </span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleToggleMute();
          }}
          aria-label={isMuted ? (isVi ? 'Bật tiếng Short' : 'Unmute Short') : isVi ? 'Tắt tiếng Short' : 'Mute Short'}
          className="flex flex-col items-center gap-1 group cursor-pointer"
        >
          <span
            className={`${btnCircle} text-white flex items-center justify-center transition active:scale-90`}
          >
            <AnimatedActionIcon kind="sound" active={!isMuted}>
              {isMuted ? <VolumeX className="w-5 h-5 text-red-400" /> : <Volume2 className="w-5 h-5" />}
            </AnimatedActionIcon>
          </span>
          <span className={labelCls}>
            {isMuted ? (isVi ? 'Tắt tiếng' : 'Muted') : isVi ? 'Âm thanh' : 'Sound'}
          </span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            const url = `https://www.youtube.com/shorts/${activeShort.id}`;
            void copyToClipboard(url).then((ok) => {
              if (!ok) return;
              setCopiedId(activeShort.id);
              showToast(isVi ? 'Đã sao chép link Shorts!' : 'Copied Shorts link!');
              setTimeout(() => setCopiedId(''), 1800);
            });
          }}
          aria-label={isVi ? 'Chia sẻ Short' : 'Share Short'}
          className="flex flex-col items-center gap-1 group cursor-pointer"
        >
          <span
            className={`${btnCircle} text-white flex items-center justify-center transition active:scale-90`}
          >
            <AnimatedActionIcon kind="share" active={copiedId === activeShort.id}>
              {copiedId === activeShort.id ? (
                <Check className="w-5 h-5 text-emerald-400" />
              ) : (
                <Share2 className="w-5 h-5" />
              )}
            </AnimatedActionIcon>
          </span>
          <span className={labelCls}>{isVi ? 'Chia sẻ' : 'Share'}</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenInFullWatch(toWatchItem(activeShort));
          }}
          aria-label={isVi ? 'Mở trình phát đầy đủ' : 'Open full player'}
          className="flex flex-col items-center gap-1 group cursor-pointer"
        >
          <span
            className={`${btnCircle} text-zinc-100 flex items-center justify-center transition active:scale-90`}
          >
            <Tv className="w-4 h-4" />
          </span>
          <span className={labelCls}>{isVi ? 'Xem full' : 'Full'}</span>
        </button>
      </>
    );
  };

  return (
    <div
      data-testid="yt-shorts-view"
      onWheel={handleWheel}
      className="h-full min-h-[calc(100dvh-112px)] md:min-h-[calc(100dvh-56px)] flex flex-col bg-[#09090b] relative select-none overflow-hidden"
    >
      {/* Desktop Top Topic Filter Strip (Hidden on mobile — floated transparently inside full-bleed reel instead) */}
      <div className="hidden md:flex px-5 py-2 border-b border-zinc-800/80 bg-[#0b0b0e] items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <span className="inline-flex items-center gap-1.5 pr-2.5 mr-1 border-r border-zinc-800 text-xs font-bold text-white shrink-0">
            <YouTubeShortsIcon className="w-4 h-4 text-red-500" />
            <span>Shorts</span>
          </span>
          {SHORTS_TOPICS.map((t) => {
            const active = activeTopic === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveTopic(t.id);
                  setCurrentIndex(0);
                  onRefreshShorts(t.query);
                }}
                className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition cursor-pointer shrink-0 ${
                  active
                    ? 'bg-zinc-100 text-zinc-950 font-semibold'
                    : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white'
                }`}
              >
                {isVi ? t.labelVi : t.labelEn}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          data-testid="yt-shorts-refresh-btn"
          disabled={loading}
          onClick={() => {
            setCurrentIndex(0);
            const topic = SHORTS_TOPICS.find((t) => t.id === activeTopic);
            onRefreshShorts(topic?.query || '');
          }}
          aria-label={isVi ? 'Làm mới Shorts' : 'Refresh Shorts'}
          className="h-7 px-2.5 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white text-xs font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isVi ? 'Mới nhất' : 'Fresh'}</span>
        </button>
      </div>

      {/* Main Stage: Full-Bleed Edge-to-Edge Vertical Reel on Mobile, Cinema 9:16 Stage on Desktop */}
      <div className="flex-1 flex items-center justify-center p-0 md:p-4 gap-4 min-h-0 relative overflow-hidden">
        {loading && !activeShort ? (
          <div className="flex flex-col items-center gap-3 text-zinc-400 text-xs">
            <Loader2 className="w-6 h-6 animate-spin text-red-500" />
            <span>{isVi ? 'Đang tải OmniTube Shorts...' : 'Loading OmniTube Shorts...'}</span>
          </div>
        ) : !activeShort ? (
          <div className="text-center space-y-3 p-6">
            <YouTubeShortsIcon className="w-8 h-8 text-zinc-600 mx-auto" />
            <p className="text-sm text-zinc-300">
              {isVi ? 'Chưa tải được Shorts. Thử làm mới lại.' : 'No Shorts loaded yet.'}
            </p>
            <button
              type="button"
              onClick={() => onRefreshShorts('')}
              className="px-4 py-2 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs font-semibold cursor-pointer"
            >
              {isVi ? 'Tải lại Shorts' : 'Reload Shorts'}
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-center md:gap-5 w-full h-full md:max-h-[780px] md:max-w-[1060px]">
            {/* Vertical 9:16 Video Frame (Full-Bleed on Mobile, Sleek Rounded Frame on Desktop) */}
            <div className="relative w-full h-full md:w-auto md:h-[calc(100dvh-146px)] md:max-h-[750px] md:aspect-[9/16] md:rounded-2xl bg-black md:border md:border-white/10 overflow-hidden md:shadow-[0_24px_64px_rgba(0,0,0,0.85)] shrink-0">
              {/* Mobile Floating Translucent Topic Chips + Refresh Overlay (Zero Space Wasted) */}
              <div className="md:hidden absolute top-0 inset-x-0 z-30 pt-2.5 pb-6 px-3 bg-gradient-to-b from-black/80 via-black/35 to-transparent flex items-center justify-between gap-2 pointer-events-none">
                <div className="relative flex-1 min-w-0 pointer-events-auto">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pr-6">
                    {SHORTS_TOPICS.map((t) => {
                      const active = activeTopic === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveTopic(t.id);
                            setCurrentIndex(0);
                            onRefreshShorts(t.query);
                          }}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition cursor-pointer shrink-0 backdrop-blur-md ${
                            active
                              ? 'bg-white text-zinc-950 font-semibold'
                              : 'bg-black/50 text-zinc-100 border border-white/15'
                          }`}
                        >
                          {isVi ? t.labelVi : t.labelEn}
                        </button>
                      );
                    })}
                  </div>
                  <div className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-black/80 to-transparent" />
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={(e) => {
                    e.stopPropagation();
                    setCurrentIndex(0);
                    const topic = SHORTS_TOPICS.find((t) => t.id === activeTopic);
                    onRefreshShorts(topic?.query || '');
                  }}
                  aria-label={isVi ? 'Làm mới Shorts' : 'Refresh Shorts'}
                  className="pointer-events-auto w-8 h-8 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {/* Adjacent Short Preview Backdrop While Actively Swiping Up/Down */}
              {isDragging && dragOffsetY < -14 && nextShort && (
                <div className="absolute inset-0 z-0 bg-black flex items-end justify-center overflow-hidden">
                  <img
                    src={upgradeYouTubeThumbnailUrl(nextShort.cover, nextShort.id, { isShort: true })}
                    alt=""
                    referrerPolicy="no-referrer"
                    onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, nextShort.id)}
                    onError={(e) => handleYouTubeThumbError(e.currentTarget, nextShort.id)}
                    className="w-full h-full object-cover opacity-55"
                  />
                  <div className="absolute bottom-6 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/80 border border-white/15 text-[11px] font-medium text-white">
                    {isVi ? 'Thả để xem Short tiếp theo' : 'Release for next Short'}
                  </div>
                </div>
              )}
              {isDragging && dragOffsetY > 14 && prevShort && (
                <div className="absolute inset-0 z-0 bg-black flex items-start justify-center overflow-hidden">
                  <img
                    src={upgradeYouTubeThumbnailUrl(prevShort.cover, prevShort.id, { isShort: true })}
                    alt=""
                    referrerPolicy="no-referrer"
                    onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, prevShort.id)}
                    onError={(e) => handleYouTubeThumbError(e.currentTarget, prevShort.id)}
                    className="w-full h-full object-cover opacity-55"
                  />
                  <div className="absolute top-14 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/80 border border-white/15 text-[11px] font-medium text-white">
                    {isVi ? 'Thả để quay lại Short trước' : 'Release for previous Short'}
                  </div>
                </div>
              )}

              {/* Finger-Following Vertical Swipe Container */}
              <div
                style={{
                  transform: `translate3d(0, ${dragOffsetY}px, 0)`,
                  transition: isDragging
                    ? 'none'
                    : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                className="relative z-10 w-full h-full bg-black will-change-transform"
              >
                {/* Instant Blurred Backdrop + Thumbnail while Embed initializes */}
                <img
                  src={upgradeYouTubeThumbnailUrl(activeShort.cover, activeShort.id, { isShort: true })}
                  alt=""
                  referrerPolicy="no-referrer"
                  onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, activeShort.id)}
                  onError={(e) => handleYouTubeThumbError(e.currentTarget, activeShort.id)}
                  className="absolute inset-0 w-full h-full object-cover opacity-40 blur-sm scale-105 pointer-events-none"
                />

                {/* Authentic YouTube Shorts Player IFrame (Controls hidden so custom swipe + tap gestures never collide) */}
                <iframe
                  ref={iframeRef}
                  key={activeShort.id}
                  src={`https://www.youtube.com/embed/${activeShort.id}?autoplay=1&loop=1&playlist=${activeShort.id}&playsinline=1&rel=0&modestbranding=1&controls=0&iv_load_policy=3&enablejsapi=1${
                    isMuted ? '&mute=1' : ''
                  }${
                    typeof window !== 'undefined'
                      ? `&origin=${encodeURIComponent(window.location.origin)}`
                      : ''
                  }`}
                  title={activeShort.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="relative z-10 w-full h-full border-0 pointer-events-none"
                />

                {/* Full-Surface Swipe Up/Down + Single-Tap Play/Pause + Double-Tap Like Gesture Layer */}
                <div
                  data-testid="yt-shorts-gesture-layer"
                  onPointerDown={handleStagePointerDown}
                  onPointerMove={handleStagePointerMove}
                  onPointerUp={handleStagePointerEnd}
                  onPointerCancel={handleStagePointerEnd}
                  className="absolute inset-0 z-20 touch-none flex items-center justify-center cursor-pointer"
                >
                  {/* Persistent Minimalist Center Play Icon When Paused */}
                  {isPaused && !isDragging && (
                    <div className="w-16 h-16 rounded-full bg-black/60 backdrop-blur-md border border-white/20 text-white flex items-center justify-center shadow-2xl pointer-events-none">
                      <Play className="w-7 h-7 fill-white ml-0.5" />
                    </div>
                  )}

                  {/* Transient Tap Pulse Feedback (Play / Pause / Double-Tap Like) */}
                  {!isPaused && tapPulse && !isDragging && (
                    <div className="w-14 h-14 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white flex items-center justify-center shadow-2xl pointer-events-none">
                      {tapPulse === 'like' ? (
                        <ThumbsUp className="w-6 h-6 fill-red-500 text-red-500" />
                      ) : tapPulse === 'pause' ? (
                        <Pause className="w-6 h-6 fill-white" />
                      ) : (
                        <Play className="w-6 h-6 fill-white ml-0.5" />
                      )}
                    </div>
                  )}
                </div>

                {/* Desktop Top-Right Index Counter */}
                <div className="hidden md:block absolute top-3 right-3 z-30 px-2 py-0.5 rounded-full bg-black/70 backdrop-blur-xs text-[11px] font-mono text-zinc-200 tabular-nums pointer-events-none">
                  {currentIndex + 1} / {shorts.length}
                </div>

                {/* Mobile Floating Right-Side Action Rail Inside the Full-Bleed Reel */}
                <div className="md:hidden absolute right-2.5 bottom-5 z-30 flex flex-col items-center gap-3">
                  {renderActionButtons(true)}
                </div>

                {/* Bottom-Left Info Scrim (Creator + Subscribe + Title, padded on right on mobile to clear action rail) */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/45 to-transparent pt-16 pb-4 pl-3.5 pr-16 md:pr-4 space-y-2">
                  <div className="pointer-events-auto flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onBrowseChannel?.({
                          id: activeShort.authorId,
                          handle: activeShort.authorHandle,
                          name: activeShort.author || 'OmniTube Shorts',
                          avatar: activeShort.authorAvatar,
                        });
                      }}
                      className="flex items-center gap-2 min-w-0 text-left cursor-pointer hover:opacity-90 transition"
                    >
                      <div className="w-8 h-8 rounded-full bg-zinc-800 border border-white/20 overflow-hidden flex items-center justify-center text-xs font-bold text-white shrink-0">
                        {activeShort.authorAvatar ? (
                          <img
                            src={activeShort.authorAvatar}
                            alt={activeShort.author}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          (activeShort.author || 'S').slice(0, 1).toUpperCase()
                        )}
                      </div>
                      <span className="text-xs font-semibold text-white truncate max-w-[140px]">
                        {activeShort.author || 'OmniTube Shorts'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleSubscribe({
                          name: activeShort.author || 'OmniTube Shorts',
                          avatar: activeShort.authorAvatar,
                        });
                      }}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer shrink-0 ${
                        subbed
                          ? 'bg-zinc-800/90 text-zinc-100 border border-white/15'
                          : 'bg-white text-zinc-950 hover:bg-zinc-200'
                      }`}
                    >
                      {subbed ? (
                        <>
                          <BellRing className="w-3 h-3 text-red-400" />
                          <span>{isVi ? 'Đã đăng ký' : 'Subscribed'}</span>
                        </>
                      ) : (
                        <>
                          <Bell className="w-3 h-3" />
                          <span>{isVi ? 'Đăng ký' : 'Subscribe'}</span>
                        </>
                      )}
                    </button>
                  </div>

                  <h2
                    data-testid="yt-shorts-active-title"
                    className="text-xs sm:text-sm font-semibold text-white leading-snug line-clamp-2 drop-shadow"
                  >
                    {activeShort.title}
                  </h2>

                  <div className="flex items-center gap-2 text-[11px] text-zinc-300/90 tabular-nums">
                    {activeShort.viewText && <span>{activeShort.viewText}</span>}
                    <span className="md:hidden text-zinc-400">
                      · {currentIndex + 1}/{shorts.length} · {isVi ? 'Vuốt lên/xuống' : 'Swipe up/down'}
                    </span>
                  </div>
                </div>

                {/* Subtle Bottom Index Progress Hairline */}
                <div className="absolute bottom-0 inset-x-0 z-30 h-[2px] bg-white/15 pointer-events-none">
                  <div
                    className="h-full bg-[#FF0000] transition-[width] duration-300"
                    style={{
                      width: `${
                        shorts.length > 0 ? Math.round(((currentIndex + 1) / shorts.length) * 100) : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Desktop Right Vertical Action Rail + Up/Down Switchers */}
            <div className="hidden md:flex flex-col items-center justify-end gap-3 self-end pb-4 shrink-0">
              {renderActionButtons(false)}

              <div className="pt-2 flex flex-col gap-1.5 border-t border-zinc-800/80">
                <button
                  type="button"
                  data-testid="yt-shorts-prev"
                  disabled={currentIndex <= 0}
                  onClick={goPrev}
                  aria-label={isVi ? 'Short trước' : 'Previous Short'}
                  className="w-11 h-11 rounded-full bg-zinc-900 hover:bg-zinc-800 disabled:opacity-30 text-white border border-zinc-800 flex items-center justify-center transition cursor-pointer"
                >
                  <ChevronUp className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  data-testid="yt-shorts-next"
                  disabled={currentIndex >= shorts.length - 1}
                  onClick={goNext}
                  aria-label={isVi ? 'Short tiếp theo' : 'Next Short'}
                  className="w-11 h-11 rounded-full bg-zinc-900 hover:bg-zinc-800 disabled:opacity-30 text-white border border-zinc-800 flex items-center justify-center transition cursor-pointer"
                >
                  <ChevronDown className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Desktop Side Comments Drawer */}
            {commentsOpen && (
              <div
                data-testid="yt-shorts-comments-drawer"
                className="hidden lg:flex flex-col w-[360px] h-[calc(100dvh-146px)] max-h-[750px] rounded-2xl bg-[#0e0e11] border border-zinc-800 overflow-hidden shadow-2xl shrink-0"
              >
                <div className="px-3.5 py-2.5 bg-[#131318] border-b border-zinc-800 flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">
                    {isVi ? 'Bình luận Shorts' : 'Shorts Comments'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCommentsOpen(false)}
                    aria-label={isVi ? 'Đóng bình luận' : 'Close comments'}
                    className="p-1.5 rounded-full hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex-1 min-h-0 overflow-hidden">
                  <YouTubeCommentsSection
                    lang={lang}
                    videoId={activeShort.id}
                    defaultExpanded={true}
                    compactMode={true}
                    user={user}
                    onRequestSignIn={onRequestSignIn}
                    showToast={showToast}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Mobile / Tablet Bottom Sheet Comments Drawer */}
        {commentsOpen && activeShort && (
          <div
            className="lg:hidden fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end"
            onClick={() => setCommentsOpen(false)}
          >
            <SwipeableBottomSheet
              enabled={true}
              onClose={() => setCommentsOpen(false)}
              testId="yt-shorts-comments-mobile-sheet"
              onClick={(e) => e.stopPropagation()}
              className="w-full h-[72dvh] rounded-t-3xl bg-[#0e0e11] border-t border-zinc-800 yt-sheet-rise flex flex-col overflow-hidden"
            >
              {(swipe) => (
                <>
                  <SheetDragHandleBar
                    dragHandleProps={swipe.dragHandleProps}
                    isDragging={swipe.isDragging}
                    testId="yt-shorts-comments-drag-handle"
                    className="pt-2.5 pb-1"
                    barClassName="w-10 h-1 rounded-full bg-white/35"
                  />
                  <div
                    {...swipe.dragHeaderProps}
                    className="px-4 py-2 bg-[#0e0e11] border-b border-zinc-800 flex items-center justify-between touch-none select-none"
                  >
                    <span className="text-sm font-semibold text-white">
                      {isVi ? 'Bình luận Shorts' : 'Shorts Comments'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCommentsOpen(false)}
                      aria-label={isVi ? 'Đóng bình luận' : 'Close comments'}
                      className="p-1.5 rounded-full hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex-1 min-h-0 overflow-hidden">
                    <YouTubeCommentsSection
                      lang={lang}
                      videoId={activeShort.id}
                      defaultExpanded={true}
                      compactMode={true}
                      user={user}
                      onRequestSignIn={onRequestSignIn}
                      showToast={showToast}
                    />
                  </div>
                </>
              )}
            </SwipeableBottomSheet>
          </div>
        )}
      </div>
    </div>
  );
};
