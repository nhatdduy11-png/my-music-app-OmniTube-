import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  Clock,
  ListEnd,
  Lock,
  MoreVertical,
  Repeat,
  Repeat1,
  Shuffle,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import type { Lang } from '../i18n';
import type { PlaylistQueueState, QueueTrackItem } from '../utils/youtubeQueueLogic';
import {
  formatPlayerTimecode,
  upgradeYouTubeThumbnailUrl,
  handleYouTubeThumbLoad,
  handleYouTubeThumbError,
} from '../utils/youtubeHiFiLogic';
import { formatCompactMobileCardViews } from '../utils/ambientGlassTheme';
import {
  computeQueueCollectionSignature,
  computeStaggerRowStyle,
} from '../utils/staggerListMotion';
import { YouTubeFloatingMenu } from './YouTubeFloatingMenu';
import { useSwipeDownSheet } from '../hooks/useSwipeDownSheet';
import { SheetDragHandleBar } from './SwipeableBottomSheet';
import { AnimatedActionIcon } from './AnimatedActionIcon';

function formatCompactQueueViews(
  views: number | undefined,
  viewText: string | undefined,
  isVi: boolean
): string {
  let numeric = typeof views === 'number' && Number.isFinite(views) && views > 0 ? views : 0;
  if (!numeric && viewText) {
    // Parse full uncompacted numbers such as "3.642.642.674 lượt xem" or "64,322,332 views"
    const rawMatch = viewText.match(/^\s*([\d.,]+)\s*(lượt xem|views)?\s*$/i);
    if (rawMatch) {
      const digitsOnly = rawMatch[1].replace(/[.,]/g, '');
      const parsed = Number.parseInt(digitsOnly, 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        numeric = parsed;
      }
    }
  }
  if (numeric > 0) {
    const fmt = (val: number, suffix: string) => {
      const rounded = val >= 100 ? Math.round(val).toString() : (Math.round(val * 10) / 10).toString();
      const cleaned = rounded.endsWith('.0') ? rounded.slice(0, -2) : rounded;
      return `${isVi ? cleaned.replace('.', ',') : cleaned}${suffix}`;
    };
    if (numeric >= 1_000_000_000) return fmt(numeric / 1_000_000_000, isVi ? ' T' : 'B');
    if (numeric >= 1_000_000) return fmt(numeric / 1_000_000, isVi ? ' Tr' : 'M');
    if (numeric >= 1_000) return fmt(numeric / 1_000, isVi ? ' N' : 'K');
    return `${numeric}`;
  }
  return formatCompactMobileCardViews(viewText, views, isVi);
}

interface YouTubeQueuePanelProps {
  lang: Lang;
  mode: 'desktop-card' | 'mobile-sheet';
  queue: PlaylistQueueState;
  expanded: boolean;
  isLikedCurrent: boolean;
  isDislikedCurrent: boolean;
  isVideoInWatchLater: (videoId: string) => boolean;
  onToggleExpand?: () => void;
  onClose: () => void;
  onSelectTrack: (index: number) => void;
  onRemoveTrack: (index: number) => void;
  onReorderTrack: (fromIndex: number, toIndex: number) => void;
  onPlayNextTrack: (item: QueueTrackItem) => void;
  onToggleLoop: () => void;
  onToggleShuffle: () => void;
  onClearQueue: () => void;
  onSaveQueueToWatchLater: () => void;
  onSaveQueueToMusicPlaylist?: () => void;
  onSaveTrackToMusicPlaylist?: (item: QueueTrackItem) => void;
  onToggleWatchLaterTrack: (item: QueueTrackItem) => void;
  onToggleLikeCurrent: () => void;
  onToggleDislikeCurrent: () => void;
}

const ReorderEqualsIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
    <path d="M2.5 5.5H13.5M2.5 10.5H13.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const ActiveEqualizerBars: React.FC = () => (
  <span
    aria-label="Playing"
    className="inline-flex items-end gap-[2px] h-3.5 px-1.5 py-0.5 rounded bg-black/78 backdrop-blur-[2px] ring-1 ring-white/[0.1]"
  >
    <span className="w-[2.5px] rounded-full bg-[#1ed760] yt-eq-bar-1" />
    <span className="w-[2.5px] rounded-full bg-[#1ed760] yt-eq-bar-2" />
    <span className="w-[2.5px] rounded-full bg-[#1ed760] yt-eq-bar-3" />
  </span>
);

export const YouTubePlaylistQueueIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M3 6.5L7.5 9.25L3 12V6.5Z" fill="currentColor" />
    <path
      d="M10.5 7.5H20.5M10.5 12H20.5M3.5 16.5H16.5"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

export const YouTubeQueuePanel: React.FC<YouTubeQueuePanelProps> = ({
  lang,
  mode,
  queue,
  expanded,
  isLikedCurrent,
  isDislikedCurrent,
  isVideoInWatchLater,
  onToggleExpand,
  onClose,
  onSelectTrack,
  onRemoveTrack,
  onReorderTrack,
  onPlayNextTrack,
  onToggleLoop,
  onToggleShuffle,
  onClearQueue,
  onSaveQueueToWatchLater,
  onSaveQueueToMusicPlaylist,
  onSaveTrackToMusicPlaylist,
  onToggleWatchLaterTrack,
  onToggleLikeCurrent,
  onToggleDislikeCurrent,
}) => {
  const isVi = lang === 'vi';
  const [headerMenuAnchorEl, setHeaderMenuAnchorEl] = useState<HTMLElement | null>(null);
  const [itemMenuState, setItemMenuState] = useState<{
    idx: number;
    anchorEl: HTMLElement;
  } | null>(null);
  const [dragFromIdx, setDragFromIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  const isMobile = mode === 'mobile-sheet';
  const trackListRef = useRef<HTMLDivElement | null>(null);
  const swipe = useSwipeDownSheet<HTMLElement>({
    enabled: isMobile && queue.items.length > 0,
    onClose,
  });

  const queueTransitionKey = useMemo(
    () =>
      computeQueueCollectionSignature({
        title: queue.title,
        subtitle: queue.subtitle,
        shuffled: queue.shuffled,
        itemIds: queue.items.map((item) => item.id),
      }),
    [queue.title, queue.subtitle, queue.shuffled, queue.items]
  );

  useEffect(() => {
    if (trackListRef.current) {
      trackListRef.current.scrollTop = 0;
    }
  }, [queueTransitionKey]);

  if (queue.items.length === 0) {
    return null;
  }

  const total = queue.items.length;
  const safeCurrentIdx = Math.max(0, Math.min(total - 1, queue.currentIndex));
  const nextIdx = safeCurrentIdx + 1 < total ? safeCurrentIdx + 1 : queue.loopMode === 'all' ? 0 : -1;
  const nextTrack = nextIdx >= 0 ? queue.items[nextIdx] : null;

  const loopLabel =
    queue.loopMode === 'one'
      ? isVi
        ? 'Lặp lại 1 bài'
        : 'Repeat one'
      : queue.loopMode === 'all'
      ? isVi
        ? 'Lặp lại danh sách'
        : 'Repeat playlist'
      : isVi
      ? 'Lặp lại: Tắt'
      : 'Repeat: Off';

  // Desktop collapsed compact bar (sleek single-row expand strip above Up Next)
  if (!isMobile && !expanded) {
    return (
      <div
        data-testid="yt-desktop-queue-collapsed"
        className="rounded-2xl bg-[#16161b] border border-white/[0.1] px-3.5 py-2.5 flex items-center justify-between gap-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.35)]"
      >
        <button
          type="button"
          onClick={onToggleExpand}
          className="min-w-0 flex-1 text-left flex items-center gap-2.5 cursor-pointer group"
        >
          <span className="w-8 h-8 rounded-full bg-white/[0.08] group-hover:bg-white/[0.14] text-zinc-100 flex items-center justify-center shrink-0 transition">
            <YouTubePlaylistQueueIcon className="w-4 h-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[12.5px] font-semibold text-white truncate leading-snug">
              {nextTrack
                ? `${isVi ? 'Tiếp theo' : 'Next'}: ${nextTrack.title}`
                : queue.title}
            </div>
            <div className="text-[11px] text-zinc-400 truncate tabular-nums mt-0.5">
              {queue.title} • {safeCurrentIdx + 1}/{total}
            </div>
          </div>
        </button>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="yt-desktop-queue-expand-btn"
            onClick={onToggleExpand}
            aria-label={isVi ? 'Mở rộng danh sách chờ' : 'Expand queue'}
            className="w-8 h-8 rounded-full hover:bg-white/[0.1] text-zinc-300 hover:text-white flex items-center justify-center transition cursor-pointer"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={isVi ? 'Đóng danh sách chờ' : 'Clear queue'}
            className="w-8 h-8 rounded-full hover:bg-white/[0.1] text-zinc-400 hover:text-white flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <section
      ref={isMobile ? swipe.sheetRef : undefined}
      data-testid={isMobile ? 'yt-mobile-queue-sheet' : 'yt-desktop-queue-panel'}
      data-sheet-dragging={isMobile && swipe.isDragging ? 'true' : 'false'}
      style={isMobile ? swipe.sheetStyle : undefined}
      className={
        isMobile
          ? 'yt-sheet-rise h-[calc(100dvh-44px-56.25vw)] min-h-[340px] flex flex-col bg-[#0f0f12] rounded-t-[18px] -mt-px border-t border-white/[0.1] overflow-hidden'
          : 'yt-soft-enter rounded-2xl bg-[#131317] border border-white/[0.1] overflow-hidden flex flex-col shadow-[0_12px_32px_rgba(0,0,0,0.42)]'
      }
    >
      {/* Mobile Grab Handle — Swipe Down to Close */}
      {isMobile && (
        <SheetDragHandleBar
          dragHandleProps={swipe.dragHandleProps}
          isDragging={swipe.isDragging}
          testId="yt-mobile-queue-drag-handle"
          className="pt-2.5 pb-1"
          barClassName="w-10 h-1 rounded-full bg-white/35"
        />
      )}

      {/* Header: Title • 1/N + Subtitle + Lock + Close/Collapse */}
      <div
        {...(isMobile ? swipe.dragHeaderProps : {})}
        className={`shrink-0 ${
          isMobile ? 'px-4 pt-1 pb-2.5 touch-none select-none' : 'px-4 pt-3.5 pb-2.5 bg-[#17171d]'
        }`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-1.5 min-w-0">
              <h3
                className={`font-bold text-white tracking-[-0.02em] truncate ${
                  isMobile ? 'text-[19px] leading-snug' : 'text-[16px] leading-snug'
                }`}
              >
                {queue.title}
              </h3>
              <span
                data-testid="yt-queue-counter"
                className={`font-medium text-zinc-400 tabular-nums shrink-0 ${
                  isMobile ? 'text-[14px]' : 'text-[12.5px]'
                }`}
              >
                • {safeCurrentIdx + 1}/{total}
              </span>
            </div>

            <div className="flex items-center gap-1.5 mt-0.5 text-[12.5px] text-zinc-400 min-w-0">
              <span className="truncate">{queue.subtitle || 'OmniTube'}</span>
              {queue.isPrivate && (
                <Lock className="w-3 h-3 text-zinc-400 shrink-0" aria-hidden="true" />
              )}
            </div>
          </div>

          <div className="flex items-center gap-0.5 shrink-0 -mr-1">
            {!isMobile && onToggleExpand && (
              <button
                type="button"
                data-testid="yt-desktop-queue-collapse-btn"
                onClick={onToggleExpand}
                title={isVi ? 'Thu gọn danh sách chờ' : 'Collapse queue'}
                aria-label={isVi ? 'Thu gọn danh sách chờ' : 'Collapse queue'}
                className="w-8 h-8 rounded-full hover:bg-white/[0.1] text-zinc-300 hover:text-white flex items-center justify-center transition cursor-pointer"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              data-testid={isMobile ? 'yt-mobile-queue-close-btn' : 'yt-desktop-queue-close-btn'}
              onClick={onClose}
              title={isMobile ? (isVi ? 'Đóng' : 'Close') : isVi ? 'Xóa danh sách chờ' : 'Close queue'}
              aria-label={isMobile ? (isVi ? 'Đóng danh sách chờ' : 'Close queue sheet') : isVi ? 'Đóng danh sách chờ' : 'Close queue'}
              className="w-8 h-8 rounded-full hover:bg-white/[0.1] text-zinc-300 hover:text-white flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-[19px] h-[19px]" />
            </button>
          </div>
        </div>

        {/* Toolbar: Loop + Shuffle + Right ⋮ Actions Menu */}
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="yt-queue-loop-btn"
              onClick={onToggleLoop}
              title={loopLabel}
              aria-label={loopLabel}
              aria-pressed={queue.loopMode !== 'off'}
              className={`h-8 px-2.5 rounded-full inline-flex items-center gap-1.5 text-[12px] font-medium transition cursor-pointer ${
                queue.loopMode !== 'off'
                  ? 'bg-[#1ed760]/14 text-[#1ed760] border border-[#1ed760]/30'
                  : 'text-zinc-300 hover:text-white hover:bg-white/[0.08] border border-transparent'
              }`}
            >
              <AnimatedActionIcon
                kind="repeat"
                active={queue.loopMode !== 'off'}
                pulseKey={queue.loopMode === 'one' ? 2 : queue.loopMode === 'all' ? 1 : 0}
                tone="emerald"
                compact
              >
                {queue.loopMode === 'one' ? (
                  <Repeat1 className="w-[17px] h-[17px]" />
                ) : (
                  <Repeat className="w-[17px] h-[17px]" />
                )}
              </AnimatedActionIcon>
              {queue.loopMode !== 'off' && (
                <span className="text-[11px] font-semibold">
                  {queue.loopMode === 'one' ? '1' : isVi ? 'Tất cả' : 'All'}
                </span>
              )}
            </button>

            <button
              type="button"
              data-testid="yt-queue-shuffle-btn"
              onClick={onToggleShuffle}
              title={isVi ? 'Trộn bài' : 'Shuffle playlist'}
              aria-label={isVi ? 'Trộn bài' : 'Shuffle playlist'}
              aria-pressed={queue.shuffled}
              className={`h-8 px-2.5 rounded-full inline-flex items-center gap-1.5 text-[12px] font-medium transition cursor-pointer ${
                queue.shuffled
                  ? 'bg-[#1ed760]/14 text-[#1ed760] border border-[#1ed760]/30'
                  : 'text-zinc-300 hover:text-white hover:bg-white/[0.08] border border-transparent'
              }`}
            >
              <AnimatedActionIcon kind="shuffle" active={queue.shuffled} tone="emerald" compact>
                <Shuffle className="w-[17px] h-[17px]" />
              </AnimatedActionIcon>
              {queue.shuffled && (
                <span className="text-[11px] font-semibold">{isVi ? 'Đã trộn' : 'On'}</span>
              )}
            </button>
          </div>

          <div className="relative">
            <button
              type="button"
              data-testid="yt-queue-header-menu-btn"
              aria-haspopup="menu"
              aria-expanded={Boolean(headerMenuAnchorEl)}
              onClick={(e) => {
                e.stopPropagation();
                const btn = e.currentTarget;
                setItemMenuState(null);
                setHeaderMenuAnchorEl((prev) => (prev ? null : btn));
              }}
              aria-label={isVi ? 'Tùy chọn danh sách chờ' : 'Queue options'}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                headerMenuAnchorEl
                  ? 'bg-white/[0.14] text-white'
                  : 'text-zinc-300 hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              <MoreVertical className="w-[17px] h-[17px]" />
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Queue Track List (keyed by queueTransitionKey for staggered playlist/album reveal) */}
      <div
        ref={trackListRef}
        className={`border-t border-white/[0.08] overflow-y-auto overscroll-contain ${
          isMobile ? 'flex-1 pb-6' : 'max-h-[410px]'
        }`}
      >
        <div
          key={queueTransitionKey}
          data-testid="yt-queue-tracklist"
          data-collection-key={queueTransitionKey}
          className="divide-y divide-white/[0.04]"
        >
        {queue.items.map((item, idx) => {
          const isCurrent = idx === safeCurrentIdx;
          const isDragOver = dragOverIdx === idx && dragFromIdx !== null && dragFromIdx !== idx;
          const isMenuOpen = itemMenuState?.idx === idx;
          const inWL = isVideoInWatchLater(item.id);
          const viewsMeta = formatCompactQueueViews(item.views, item.viewText, isVi);
          const statsLine = [viewsMeta, item.uploadedDate].filter(Boolean).join(' • ');

          return (
            <div
              key={`${item.id}-${idx}`}
              data-testid="yt-queue-track-row"
              data-active={isCurrent ? 'true' : 'false'}
              style={computeStaggerRowStyle(idx, { baseDelayMs: 12, stepMs: 24, maxStaggeredItems: 12 })}
              draggable={!isMobile}
              onDragStart={() => {
                if (isMobile) return;
                setDragFromIdx(idx);
              }}
              onDragOver={(e) => {
                if (isMobile || dragFromIdx === null) return;
                e.preventDefault();
                if (dragOverIdx !== idx) setDragOverIdx(idx);
              }}
              onDrop={(e) => {
                if (isMobile || dragFromIdx === null) return;
                e.preventDefault();
                if (dragFromIdx !== idx) {
                  onReorderTrack(dragFromIdx, idx);
                }
                setDragFromIdx(null);
                setDragOverIdx(null);
              }}
              onDragEnd={() => {
                setDragFromIdx(null);
                setDragOverIdx(null);
              }}
              className={`sp-stagger-row relative flex items-start gap-2 transition-colors duration-150 ${
                isMobile ? 'px-2.5 py-2.5' : 'px-2.5 py-2'
              } ${
                isCurrent
                  ? 'bg-white/[0.075]'
                  : 'hover:bg-white/[0.045]'
              } ${isDragOver ? 'border-t-2 border-t-[#1ed760]' : ''}`}
            >
              {/* Left = Reorder Handle */}
              <div
                title={isVi ? 'Kéo để sắp xếp lại' : 'Drag to reorder'}
                className={`shrink-0 self-center flex items-center justify-center text-zinc-500 ${
                  isMobile ? 'w-5' : 'w-5 cursor-grab active:cursor-grabbing hover:text-zinc-200'
                }`}
              >
                <ReorderEqualsIcon className="w-3.5 h-3.5" />
              </div>

              {/* Main Clickable Track Area */}
              <button
                type="button"
                onClick={() => onSelectTrack(idx)}
                className="flex items-start gap-2.5 min-w-0 flex-1 text-left cursor-pointer group/qrow"
              >
                {/* 16:9 Rounded Thumbnail */}
                <div
                  className={`relative shrink-0 rounded-[8px] overflow-hidden bg-zinc-900 ring-1 ring-white/[0.08] ${
                    isMobile ? 'w-[116px] aspect-video' : 'w-[100px] aspect-video'
                  }`}
                >
                  <img
                    src={upgradeYouTubeThumbnailUrl(item.cover, item.id, { isLive: item.isLive })}
                    alt={item.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, item.id)}
                    onError={(e) => handleYouTubeThumbError(e.currentTarget, item.id)}
                    className="w-full h-full object-cover"
                  />
                  {isCurrent ? (
                    <span className="absolute bottom-1 right-1">
                      <ActiveEqualizerBars />
                    </span>
                  ) : item.isLive ? (
                    <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-red-600/95 text-[10px] font-bold text-white uppercase tracking-wide">
                      LIVE
                    </span>
                  ) : item.duration > 0 ? (
                    <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/82 text-[10.5px] font-semibold text-white tabular-nums leading-none">
                      {formatPlayerTimecode(item.duration)}
                    </span>
                  ) : null}
                </div>

                {/* Track Title, Author, Stats */}
                <div className="min-w-0 flex-1 pt-0.5">
                  <div
                    className={`font-semibold leading-snug line-clamp-2 ${
                      isCurrent ? 'text-[#1ed760]' : 'text-white'
                    } ${
                      isMobile ? 'text-[14px]' : 'text-[13px]'
                    }`}
                  >
                    {item.title}
                  </div>
                  <div
                    className={`text-zinc-400 truncate mt-0.5 ${
                      isMobile ? 'text-[12.5px]' : 'text-[11.5px]'
                    }`}
                  >
                    {item.author}
                  </div>
                  {statsLine && (
                    <div
                      className={`text-zinc-400/90 truncate tabular-nums mt-0.5 ${
                        isMobile ? 'text-[12px]' : 'text-[11px]'
                      }`}
                    >
                      {statsLine}
                    </div>
                  )}

                  {/* Inline Quick Like / Dislike on Active Track (Matches YouTube Queue Sheet) */}
                  {isCurrent && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-4 mt-2"
                    >
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleLikeCurrent();
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            onToggleLikeCurrent();
                          }
                        }}
                        aria-label={isVi ? 'Thích video này' : 'Like this video'}
                        className={`inline-flex items-center justify-center w-7 h-7 rounded-full hover:bg-white/[0.1] transition cursor-pointer ${
                          isLikedCurrent ? 'text-white' : 'text-zinc-300'
                        }`}
                      >
                        <AnimatedActionIcon kind="like" active={isLikedCurrent} tone="crimson" compact>
                          <ThumbsUp
                            className={`w-[16px] h-[16px] ${isLikedCurrent ? 'fill-white' : ''}`}
                          />
                        </AnimatedActionIcon>
                      </span>
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleDislikeCurrent();
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            onToggleDislikeCurrent();
                          }
                        }}
                        aria-label={isVi ? 'Không thích video này' : 'Dislike this video'}
                        className={`inline-flex items-center justify-center w-7 h-7 rounded-full hover:bg-white/[0.1] transition cursor-pointer ${
                          isDislikedCurrent ? 'text-white' : 'text-zinc-300'
                        }`}
                      >
                        <AnimatedActionIcon kind="dislike" active={isDislikedCurrent} compact>
                          <ThumbsDown
                            className={`w-[16px] h-[16px] ${isDislikedCurrent ? 'fill-white' : ''}`}
                          />
                        </AnimatedActionIcon>
                      </span>
                    </div>
                  )}
                </div>
              </button>

              {/* Per-Track ⋮ Options Menu (Portal-rendered so never clipped by queue scroller!) */}
              <div className="relative shrink-0 pt-0.5">
                <button
                  type="button"
                  data-testid="yt-queue-track-more-btn"
                  aria-haspopup="menu"
                  aria-expanded={isMenuOpen}
                  aria-label={isVi ? 'Tùy chọn mục trong danh sách chờ' : 'Queue item options'}
                  onClick={(e) => {
                    e.stopPropagation();
                    const btn = e.currentTarget;
                    setHeaderMenuAnchorEl(null);
                    setItemMenuState((prev) =>
                      prev?.idx === idx ? null : { idx, anchorEl: btn }
                    );
                  }}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                    isMenuOpen
                      ? 'bg-white/[0.14] text-white'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
                  }`}
                >
                  <MoreVertical className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
        </div>
      </div>

      {/* Portal-rendered Queue Header ⋮ Menu */}
      <YouTubeFloatingMenu
        open={Boolean(headerMenuAnchorEl)}
        anchorEl={headerMenuAnchorEl}
        onClose={() => setHeaderMenuAnchorEl(null)}
        testId="yt-queue-header-menu"
        ariaLabel={isVi ? 'Tùy chọn danh sách chờ' : 'Queue options'}
        className="w-56 rounded-xl bg-[#1c1c21]/98 backdrop-blur-xl border border-white/[0.12] shadow-[0_18px_48px_rgba(0,0,0,0.75)] py-1.5 text-[12.5px] text-zinc-100"
      >
        {onSaveQueueToMusicPlaylist && (
          <button
            type="button"
            onClick={() => {
              setHeaderMenuAnchorEl(null);
              onSaveQueueToMusicPlaylist();
            }}
            className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/[0.09] text-left transition-colors cursor-pointer"
          >
            <BookmarkPlus className="w-4 h-4 text-zinc-300 shrink-0" />
            <span>{isVi ? 'Lưu thành danh sách nhạc' : 'Save as music playlist'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setHeaderMenuAnchorEl(null);
            onSaveQueueToWatchLater();
          }}
          className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/[0.09] text-left transition-colors cursor-pointer"
        >
          <Clock className="w-4 h-4 text-zinc-300 shrink-0" />
          <span>{isVi ? 'Lưu toàn bộ vào Xem sau' : 'Save all to Watch later'}</span>
        </button>
        <button
          type="button"
          data-testid="yt-queue-clear-all-btn"
          onClick={() => {
            setHeaderMenuAnchorEl(null);
            onClearQueue();
          }}
          className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/[0.09] text-left text-rose-300 transition-colors cursor-pointer"
        >
          <Trash2 className="w-4 h-4 shrink-0" />
          <span>{isVi ? 'Xóa danh sách chờ' : 'Clear queue'}</span>
        </button>
      </YouTubeFloatingMenu>

      {/* Portal-rendered Per-Track ⋮ Menu */}
      <YouTubeFloatingMenu
        open={Boolean(itemMenuState && queue.items[itemMenuState.idx])}
        anchorEl={itemMenuState?.anchorEl || null}
        onClose={() => setItemMenuState(null)}
        testId="yt-queue-track-menu"
        ariaLabel={isVi ? 'Tùy chọn mục trong danh sách chờ' : 'Queue item options'}
        className="w-56 rounded-xl bg-[#1c1c21]/98 backdrop-blur-xl border border-white/[0.12] shadow-[0_18px_48px_rgba(0,0,0,0.75)] py-1.5 text-[12.5px] text-zinc-100"
      >
        {itemMenuState && queue.items[itemMenuState.idx] && (() => {
          const idx = itemMenuState.idx;
          const item = queue.items[idx];
          const isCurrent = idx === safeCurrentIdx;
          const inWL = isVideoInWatchLater(item.id);
          return (
            <>
              {onSaveTrackToMusicPlaylist && (
                <button
                  type="button"
                  onClick={() => {
                    setItemMenuState(null);
                    onSaveTrackToMusicPlaylist(item);
                  }}
                  className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/[0.09] text-left transition-colors cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
                  <span>{isVi ? 'Lưu vào danh sách nhạc' : 'Save to music playlist'}</span>
                </button>
              )}
              {!isCurrent && (
                <button
                  type="button"
                  onClick={() => {
                    setItemMenuState(null);
                    onPlayNextTrack(item);
                  }}
                  className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/[0.09] text-left transition-colors cursor-pointer"
                >
                  <ListEnd className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
                  <span>{isVi ? 'Phát tiếp theo' : 'Play next'}</span>
                </button>
              )}
              {idx > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setItemMenuState(null);
                    onReorderTrack(idx, idx - 1);
                  }}
                  className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/[0.09] text-left transition-colors cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
                  <span>{isVi ? 'Di chuyển lên' : 'Move up'}</span>
                </button>
              )}
              {idx < queue.items.length - 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setItemMenuState(null);
                    onReorderTrack(idx, idx + 1);
                  }}
                  className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/[0.09] text-left transition-colors cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
                  <span>{isVi ? 'Di chuyển xuống' : 'Move down'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setItemMenuState(null);
                  onToggleWatchLaterTrack(item);
                }}
                className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/[0.09] text-left transition-colors cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
                <span>
                  {inWL
                    ? isVi
                      ? 'Xóa khỏi Xem sau'
                      : 'Remove from Watch later'
                    : isVi
                    ? 'Lưu vào Xem sau'
                    : 'Save to Watch later'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setItemMenuState(null);
                  onRemoveTrack(idx);
                }}
                className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/[0.09] text-left text-rose-300 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>{isVi ? 'Xóa khỏi danh sách chờ' : 'Remove from queue'}</span>
              </button>
            </>
          );
        })()}
      </YouTubeFloatingMenu>
    </section>
  );
};
