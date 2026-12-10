import React, { useState, useMemo, useEffect } from 'react';
import {
  Play,
  ThumbsUp,
  Clock,
  History,
  Trash2,
  PauseCircle,
  PlayCircle,
  Search,
  X,
  CheckCircle2,
  Cloud,
  CloudOff,
  LogIn,
  LogOut,
  Users,
  RotateCcw,
  RefreshCw,
  MailCheck,
  ChevronRight,
  BellOff,
  Radio,
  MessageSquare,
  Bookmark,
  MoreHorizontal,
  MoreVertical,
  EyeOff,
  Ban,
  Wifi,
  Signal,
  Sparkles,
  Settings,
  ArrowLeft,
  ListPlus,
  BookmarkPlus,
} from 'lucide-react';
import type { User } from '@firebase/auth';
import { Lang } from '../i18n';
import {
  formatPlayerTimecode,
  normalizeYouTubeAvatarUrl,
  upgradeYouTubeThumbnailUrl,
  handleYouTubeThumbLoad,
  handleYouTubeThumbError,
  YTChannelTarget,
  YTVideoResult,
} from '../utils/youtubeHiFiLogic';
import { formatCompactMobileCardViews } from '../utils/ambientGlassTheme';
import { computeHomeGridLayout } from '../utils/omniTubeLayoutMetrics';
import {
  computeWatchProgressPercent,
  filterHistoryByQuery,
  resolveResumeTimestamp,
  SyncedSavedVideoRecord,
  SyncedSubscriptionRecord,
  SyncedWatchHistoryRecord,
} from '../utils/youtubeAccountLogic';
import type { YTWatchItem } from './YouTubeHiFiWatchTab';
import { YouTubeShortsIcon } from './YouTubeShortsView';
import { WatchScrollRevealCard } from './WatchScrollRevealCard';
import { YouTubeVietnameseDubShelf } from './YouTubeVietnameseDubShelf';
import { detectVietnameseDubInfo } from '../utils/youtubeVietnameseDubLogic';
import { YouTubeFloatingMenu } from './YouTubeFloatingMenu';
import { SwipeableBottomSheet, SheetDragHandleBar } from './SwipeableBottomSheet';
import {
  computeCollectionTransitionKey,
  computeStaggerRowStyle,
} from '../utils/staggerListMotion';
import {
  YouTubeDailyMusicShelf,
  YouTubeMusicAlbums2026Shelf,
  YouTubeMusicQuickSingles,
  YouTubeMusicShelf,
  YouTubeSavedMusicPlaylistsShelf,
} from './YouTubeMusicShelf';
import type {
  CommunityMusicMix,
  DailyMusicDiscoveryCard,
  MusicAlbum2026,
  QuickSingleItem,
} from '../utils/youtubeMusicShelfLogic';
import type { SavedMusicPlaylist } from '../utils/youtubeMusicPlaylists';
import type {
  CellularCapResolution,
  DataSaverSettings,
  DetectedNetworkInfo,
  NetworkDetectionMode,
} from '../utils/networkDataSaver';

function formatNumber(n?: number): string {
  if (!n || n <= 0) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function formatRelativeTime(ms: number | undefined, isVi: boolean): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) {
    return isVi ? 'Gần đây' : 'Recently';
  }
  const diff = Math.max(0, Date.now() - ms);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return isVi ? 'Vừa xem' : 'Just now';
  if (mins < 60) return isVi ? `${mins} phút trước` : `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return isVi ? `${hrs} giờ trước` : `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return isVi ? `${days} ngày trước` : `${days}d ago`;
}

// ==================== 1. YOUTUBE HOME FEED VIEW ====================

interface YouTubeHomeFeedViewProps {
  lang: Lang;
  videos: YTVideoResult[];
  loading: boolean;
  shorts?: YTVideoResult[];
  musicMixes?: CommunityMusicMix[];
  dailyMusicCards?: DailyMusicDiscoveryCard[];
  albums2026?: MusicAlbum2026[];
  savedMusicPlaylists?: SavedMusicPlaylist[];
  quickSingles?: QuickSingleItem[];
  musicDateKey?: string;
  musicMixesLoading?: boolean;
  musicLoadError?: string | null;
  onRetryMusicLoad?: () => void;
  loadError?: string | null;
  onRetryLoad?: () => void;
  showMusicShelfAtTop?: boolean;
  vnDubbedVideos?: YTVideoResult[];
  vnDubbedLoading?: boolean;
  onOpenVnDubbedCategory?: () => void;
  onRefreshVnDubbed?: () => void;
  getWatchedProgress: (videoId: string) => number;
  isVideoLiked?: (videoId: string) => boolean;
  isVideoInWatchLater: (videoId: string) => boolean;
  isTrackInSavedPlaylist?: (videoId: string) => boolean;
  onPlayVideo: (item: YTWatchItem, startSec?: number) => void;
  onPlayMusicMix?: (mix: CommunityMusicMix, startTrackIndex?: number) => void;
  onPlayDailyMusic?: (cards: DailyMusicDiscoveryCard[], startIndex?: number) => void;
  onOpenAlbum2026?: (album: MusicAlbum2026) => void;
  onPlayAlbum2026?: (album: MusicAlbum2026, startIndex?: number) => void;
  onSaveAlbumToPlaylist?: (album: MusicAlbum2026) => void;
  onSaveTrackToPlaylist?: (video: YTVideoResult) => void;
  onSaveMixToPlaylist?: (mix: CommunityMusicMix) => void;
  onOpenSavedMusicPlaylist?: (playlist: SavedMusicPlaylist) => void;
  onPlaySavedMusicPlaylist?: (playlist: SavedMusicPlaylist, startIndex?: number) => void;
  onCreateSavedMusicPlaylist?: () => void;
  onRefreshDailyMusic?: () => void;
  onPlayQuickSingle?: (singles: QuickSingleItem[], startIndex: number) => void;
  onAddToQueue?: (video: YTVideoResult) => void;
  onOpenMusicCategory?: () => void;
  onToggleLike?: (item: YTWatchItem) => void;
  onToggleWatchLater: (item: YTWatchItem) => void;
  onNotInterested?: (item: YTVideoResult) => void;
  onDontRecommendChannel?: (item: YTVideoResult) => void;
  onBrowseChannel: (target: string | YTChannelTarget) => void;
  onOpenShort?: (index: number) => void;
  onViewAllShorts?: () => void;
  onHoverVideoThumb?: (thumbUrl: string) => void;
  sidebarExpanded?: boolean;
}

export const YouTubeHomeFeedView: React.FC<YouTubeHomeFeedViewProps> = ({
  lang,
  videos,
  loading,
  shorts = [],
  musicMixes = [],
  dailyMusicCards = [],
  albums2026 = [],
  savedMusicPlaylists = [],
  quickSingles = [],
  musicDateKey,
  musicMixesLoading = false,
  musicLoadError = null,
  onRetryMusicLoad,
  loadError = null,
  onRetryLoad,
  showMusicShelfAtTop = false,
  vnDubbedVideos = [],
  vnDubbedLoading = false,
  onOpenVnDubbedCategory,
  onRefreshVnDubbed,
  getWatchedProgress,
  isVideoLiked,
  isVideoInWatchLater,
  isTrackInSavedPlaylist,
  onPlayVideo,
  onPlayMusicMix,
  onPlayDailyMusic,
  onOpenAlbum2026,
  onPlayAlbum2026,
  onSaveAlbumToPlaylist,
  onSaveTrackToPlaylist,
  onSaveMixToPlaylist,
  onOpenSavedMusicPlaylist,
  onPlaySavedMusicPlaylist,
  onCreateSavedMusicPlaylist,
  onRefreshDailyMusic,
  onPlayQuickSingle,
  onAddToQueue,
  onOpenMusicCategory,
  onToggleLike,
  onToggleWatchLater,
  onNotInterested,
  onDontRecommendChannel,
  onBrowseChannel,
  onOpenShort,
  onViewAllShorts,
  onHoverVideoThumb,
  sidebarExpanded = true,
}) => {
  const isVi = lang === 'vi';
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440
  );
  const [desktopMenuState, setDesktopMenuState] = useState<{
    video: YTVideoResult;
    anchorEl: HTMLElement;
  } | null>(null);
  const [mobileMenuVideo, setMobileMenuVideo] = useState<YTVideoResult | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => setViewportWidth(window.innerWidth);
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  const gridLayout = useMemo(
    () => computeHomeGridLayout(viewportWidth, sidebarExpanded),
    [viewportWidth, sidebarExpanded]
  );
  const isDesktopGrid = viewportWidth >= 640;

  useEffect(() => {
    if (!mobileMenuVideo) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuVideo(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuVideo]);

  if (loading && videos.length === 0) {
    return (
      <div className={`max-w-[1840px] mx-auto p-0 sm:px-6 lg:px-8 sm:py-6 grid ${gridLayout.gridClassName} gap-x-5 gap-y-7`}>
        {Array.from({ length: 12 }).map((_, idx) => (
          <div
            key={idx}
            className="sm:rounded-xl bg-[#131317] sm:bg-transparent overflow-hidden animate-pulse"
          >
            <div className="aspect-video sm:rounded-2xl bg-white/[0.06]" />
            <div className="pt-3 px-3 sm:px-0.5 flex gap-3">
              <div className="w-9 h-9 rounded-full bg-white/[0.07] shrink-0" />
              <div className="flex-1 space-y-2 py-0.5">
                <div className="h-3.5 bg-white/[0.08] rounded w-5/6" />
                <div className="h-3 bg-white/[0.05] rounded w-1/2" />
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  const renderVideoCard = (v: YTVideoResult, idx: number) => {
    const watchedSec = getWatchedProgress(v.id);
    const pct = computeWatchProgressPercent(watchedSec, v.duration);
    const resumeSec = resolveResumeTimestamp(watchedSec, v.duration);
    const inWL = isVideoInWatchLater(v.id);
    const liked = isVideoLiked ? isVideoLiked(v.id) : false;
    const dubInfo = !v.isLive ? detectVietnameseDubInfo(v) : null;

    return (
      <WatchScrollRevealCard
        key={v.id}
        index={idx}
        testId="yt-feed-reveal-card"
        initialVisibleCount={isDesktopGrid ? 4 : 1}
      >
      <div
        onMouseEnter={() => {
          if (v.cover && onHoverVideoThumb) onHoverVideoThumb(v.cover);
        }}
        className="group relative flex flex-col sm:bg-transparent sm:p-2 sm:-m-2 sm:hover:bg-white/[0.035] rounded-[20px] sm:rounded-2xl mb-1 sm:mb-0 overflow-hidden sm:overflow-visible transition-colors duration-200"
      >
        <div className="relative aspect-video sm:rounded-2xl bg-zinc-900 overflow-hidden shadow-[0_10px_28px_rgba(0,0,0,0.32)]">
          <button
            type="button"
            onClick={() => onPlayVideo(v, resumeSec)}
            className="w-full h-full block text-left cursor-pointer"
          >
            <img
              src={upgradeYouTubeThumbnailUrl(v.cover, v.id, { isLive: v.isLive })}
              alt={v.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, v.id)}
              onError={(e) => handleYouTubeThumbError(e.currentTarget, v.id)}
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200 ease-out"
            />
            {dubInfo && (
              <span
                data-testid="yt-card-vn-dub-badge"
                title={isVi ? dubInfo.hintVi : dubInfo.hintEn}
                className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/75 backdrop-blur-md font-num-rounded text-[10.5px] font-bold tracking-[0.02em] text-zinc-100 leading-snug"
              >
                {isVi ? dubInfo.labelVi : dubInfo.labelEn}
              </span>
            )}
            {v.isLive ? (
              <span
                data-testid="yt-card-live-badge"
                className="absolute bottom-2.5 right-2.5 sm:bottom-2.5 sm:right-2.5 px-2.5 sm:px-2.5 py-0.5 rounded-full bg-[#e11d48]/95 font-num-rounded text-[11px] font-bold tracking-wide text-white inline-flex items-center gap-1 shadow-xs"
              >
                <Radio className="w-3 h-3 shrink-0" />
                <span>{isVi ? 'TRỰC TIẾP' : 'LIVE'}</span>
              </span>
            ) : v.duration > 0 ? (
              <span
                data-testid="yt-card-duration-pill"
                className="absolute bottom-2.5 right-2.5 sm:bottom-2.5 sm:right-2.5 px-2.5 sm:px-2 py-[3px] rounded-full bg-black/78 backdrop-blur-md font-num-rounded text-[12px] sm:text-[11.5px] font-bold text-white leading-none"
              >
                {formatPlayerTimecode(v.duration)}
              </span>
            ) : null}
            <div className="hidden sm:flex absolute inset-0 bg-gradient-to-t from-black/35 via-black/10 to-transparent opacity-0 group-hover:opacity-100 items-center justify-center transition-opacity duration-200">
              <span className="w-11 h-11 rounded-full bg-black/75 backdrop-blur-md flex items-center justify-center shadow-lg transition-transform duration-200 scale-95 group-hover:scale-100">
                <Play className="w-5 h-5 text-white fill-white ml-0.5" />
              </span>
            </div>
          </button>

          {/* Desktop Quick Watch Later Action on Hover */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWatchLater(v);
            }}
            title={
              inWL
                ? isVi
                  ? 'Xóa khỏi Xem sau'
                  : 'Remove Watch later'
                : isVi
                ? 'Xem sau'
                : 'Watch later'
            }
            className={`hidden sm:flex absolute top-2.5 right-2.5 p-2 rounded-full text-xs transition duration-150 cursor-pointer backdrop-blur-md ${
              inWL
                ? 'bg-red-600 text-white opacity-100'
                : 'bg-black/72 hover:bg-black/92 text-white opacity-0 group-hover:opacity-100'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
          </button>

          {/* Authentic YouTube Red Watched Progress Bar */}
          {pct > 0 && (
            <div className="absolute bottom-0 inset-x-0 h-[3px] bg-white/25">
              <div className="h-full bg-[#ff0033]" style={{ width: `${pct}%` }} />
            </div>
          )}
        </div>

        {/* Borderless Per-Thumbnail Ambient Mode Info Block */}
        <div
          data-testid="yt-mobile-glass-home-card"
          className="sm:hidden relative overflow-hidden bg-[#161618] rounded-b-[22px] px-4 pt-3.5 pb-4"
        >
          {/* Real Thumbnail Ambient Color Reflection Layer */}
          <div
            data-testid="yt-card-ambient-layer"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden select-none"
          >
            {v.cover && (
              <img
                src={v.cover}
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-bottom scale-[1.9] blur-[44px] saturate-[1.95] brightness-[0.68] opacity-[0.84]"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-black/28 via-[#121215]/56 to-[#121215]/84" />
          </div>

          <div className="relative z-10 space-y-3">
          <button
            type="button"
            onClick={() => onPlayVideo(v, resumeSec)}
            className="font-display-rounded block w-full text-left text-[17.5px] font-bold text-[#f4f4f6] leading-[1.3] tracking-[-0.015em] cursor-pointer"
          >
            <span className="line-clamp-2">{v.title}</span>
          </button>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <button
                type="button"
                onClick={() =>
                  onBrowseChannel({
                    id: v.authorId,
                    handle: v.authorHandle,
                    name: v.author,
                    avatar: v.authorAvatar,
                  })
                }
                title={isVi ? `Xem kênh ${v.author}` : `View channel ${v.author}`}
                className={`relative w-10 h-10 rounded-full bg-zinc-800 shrink-0 flex items-center justify-center text-xs font-medium text-white cursor-pointer ${
                  v.isLive ? 'p-[2px] ring-2 ring-[#ff0033]' : ''
                }`}
              >
                <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center bg-zinc-800">
                  {v.authorAvatar ? (
                    <img
                      src={normalizeYouTubeAvatarUrl(v.authorAvatar)}
                      alt={v.author}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    v.author.slice(0, 1).toUpperCase()
                  )}
                </div>
                {v.isLive && (
                  <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1 py-0.2 rounded-full bg-[#ff0033] text-[8px] font-bold text-white leading-tight border border-[#1f1f1f]">
                    LIVE
                  </span>
                )}
              </button>

              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="text-[13.5px] font-normal text-[#aaaaaa] flex items-center gap-1 truncate leading-snug">
                  <button
                    type="button"
                    onClick={() =>
                      onBrowseChannel({
                        id: v.authorId,
                        handle: v.authorHandle,
                        name: v.author,
                        avatar: v.authorAvatar,
                      })
                    }
                    className="truncate hover:text-white cursor-pointer"
                  >
                    {v.authorHandle || v.author}
                  </button>
                  {v.authorVerified && <CheckCircle2 className="w-3 h-3 text-[#aaaaaa] shrink-0" />}
                </div>
                <div className="flex items-center gap-1.5 font-num-rounded text-[13.5px] font-semibold text-[#b4b4bc] leading-snug min-w-0">
                  {(() => {
                    const compactViews = formatCompactMobileCardViews(v.viewText, v.views, isVi);
                    return compactViews ? (
                      <span className="inline-flex items-center gap-1 shrink-0">
                        <Play
                          className="w-[11px] h-[11px] text-[#aaaaaa] shrink-0"
                          strokeWidth={1.9}
                          fill="none"
                        />
                        <span>{compactViews}</span>
                      </span>
                    ) : null;
                  })()}
                  {v.uploadedDate && !v.isLive && (
                    <span className="truncate ml-1">{v.uploadedDate}</span>
                  )}
                </div>
              </div>
            </div>

            {/* 4 Clean Bare Stroke Quick Action Icons (Zero Circular Background Behind Comment Icon) */}
            <div className="flex items-center gap-0.5 shrink-0">
              {onToggleLike && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleLike(v);
                  }}
                  aria-label={isVi ? 'Thích video' : 'Like video'}
                  className="w-9 h-9 rounded-full hover:bg-white/[0.08] text-[#f1f1f1] flex items-center justify-center transition active:scale-92 cursor-pointer"
                >
                  <ThumbsUp
                    className={`w-[19px] h-[19px] ${liked ? 'fill-white text-white' : 'text-[#f1f1f1]'}`}
                    strokeWidth={1.75}
                  />
                </button>
              )}
              <button
                type="button"
                onClick={() => onPlayVideo(v, resumeSec)}
                aria-label={isVi ? 'Xem bình luận video' : 'View comments'}
                className="w-9 h-9 rounded-full hover:bg-white/[0.08] text-[#f1f1f1] flex items-center justify-center transition active:scale-92 cursor-pointer"
              >
                <MessageSquare className="w-[18.5px] h-[18.5px]" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleWatchLater(v);
                }}
                aria-label={isVi ? 'Lưu xem sau' : 'Save to Watch later'}
                className="w-9 h-9 rounded-full hover:bg-white/[0.08] text-[#f1f1f1] flex items-center justify-center transition active:scale-92 cursor-pointer"
              >
                <Bookmark
                  className={`w-[18.5px] h-[18.5px] ${inWL ? 'fill-white text-white' : 'text-[#f1f1f1]'}`}
                  strokeWidth={1.75}
                />
              </button>
              <button
                type="button"
                data-testid="yt-card-more-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setMobileMenuVideo(v);
                }}
                aria-label={isVi ? 'Tùy chọn khác' : 'More options'}
                className="w-8 h-9 rounded-full text-[#f1f1f1]/90 hover:bg-white/[0.08] flex items-center justify-center transition cursor-pointer"
              >
                <MoreHorizontal className="w-[19px] h-[19px]" strokeWidth={1.85} />
              </button>
            </div>
          </div>
          </div>
        </div>

        {/* Desktop Authentic YouTube Web Metadata Row */}
        <div className="hidden sm:flex pt-3 px-0 gap-3 flex-1 relative">
          <button
            type="button"
            onClick={() =>
              onBrowseChannel({
                id: v.authorId,
                handle: v.authorHandle,
                name: v.author,
                avatar: v.authorAvatar,
              })
            }
            title={isVi ? `Xem kênh ${v.author}` : `View channel ${v.author}`}
            className="w-9 h-9 mt-0.5 rounded-full bg-zinc-800 overflow-hidden shrink-0 flex items-center justify-center text-xs font-semibold text-white cursor-pointer transition"
          >
            {v.authorAvatar ? (
              <img
                src={normalizeYouTubeAvatarUrl(v.authorAvatar)}
                alt={v.author}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              v.author.slice(0, 1).toUpperCase()
            )}
          </button>

          <div className="min-w-0 flex-1 space-y-1">
            <button
              type="button"
              data-testid="yt-desktop-card-title"
              onClick={() => onPlayVideo(v, resumeSec)}
              className="font-display-rounded block w-full text-left text-[15px] font-bold text-zinc-100 group-hover:text-white leading-[1.34] tracking-[-0.015em] text-wrap cursor-pointer transition-colors"
            >
              <span className="line-clamp-2">{v.title}</span>
            </button>

            <div className="min-w-0 space-y-0.5">
              <div className="text-[13px] text-zinc-400 flex items-center gap-1 truncate">
                <button
                  type="button"
                  onClick={() =>
                    onBrowseChannel({
                      id: v.authorId,
                      handle: v.authorHandle,
                      name: v.author,
                      avatar: v.authorAvatar,
                    })
                  }
                  className="truncate hover:text-zinc-100 cursor-pointer transition-colors"
                >
                  {v.author || (v.authorHandle?.startsWith('@') ? v.authorHandle : '')}
                </button>
                {v.authorVerified && <CheckCircle2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />}
              </div>
              <div className="font-num-rounded text-[12.5px] font-semibold text-zinc-400/95 truncate">
                {v.viewText
                  ? `${v.viewText}${v.uploadedDate && !v.isLive ? ` · ${v.uploadedDate}` : ''}`
                  : `${formatNumber(v.views)} ${isVi ? 'lượt xem' : 'views'}${
                      v.uploadedDate && !v.isLive ? ` · ${v.uploadedDate}` : ''
                    }`}
              </div>
            </div>
          </div>

          {/* Authentic YouTube Web & iPad 3-Dot Action Menu (Portal-rendered so never clipped or hidden behind adjacent cards!) */}
          <div className="relative shrink-0 -mr-2">
            <button
              type="button"
              data-testid="yt-card-more-btn"
              aria-haspopup="menu"
              aria-expanded={desktopMenuState?.video.id === v.id}
              onClick={(e) => {
                e.stopPropagation();
                const btn = e.currentTarget;
                setDesktopMenuState((prev) =>
                  prev?.video.id === v.id ? null : { video: v, anchorEl: btn }
                );
              }}
              aria-label={isVi ? 'Tùy chọn video' : 'Video options'}
              className={`w-8 h-8 rounded-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 active:scale-92 transition cursor-pointer ${
                desktopMenuState?.video.id === v.id
                  ? 'opacity-100 bg-white/12 text-white'
                  : 'opacity-85 xl:opacity-75 group-hover:opacity-100'
              }`}
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
      </WatchScrollRevealCard>
    );
  };

  const showShortsShelf = shorts.length > 0 && Boolean(onOpenShort);
  const showMusicShelf =
    Boolean(onPlayMusicMix) && (musicMixes.length > 0 || musicMixesLoading);
  const showDailyMusicShelf =
    Boolean(onPlayDailyMusic) && (dailyMusicCards.length > 0 || musicMixesLoading);
  const showAlbums2026Shelf =
    Boolean(onOpenAlbum2026) &&
    Boolean(onPlayAlbum2026) &&
    (albums2026.length > 0 || musicMixesLoading);
  const showSavedPlaylistsShelf =
    Boolean(onOpenSavedMusicPlaylist) &&
    Boolean(onPlaySavedMusicPlaylist) &&
    Boolean(onCreateSavedMusicPlaylist) &&
    (showMusicShelfAtTop || savedMusicPlaylists.length > 0);
  const showQuickSingles =
    showMusicShelfAtTop && Boolean(onPlayQuickSingle) && quickSingles.length > 0;
  const showVnDubShelf =
    !showMusicShelfAtTop &&
    Boolean(onOpenVnDubbedCategory) &&
    (vnDubbedVideos.length > 0 || vnDubbedLoading);
  const hasInlineMusicShelves =
    !showMusicShelfAtTop && (showMusicShelf || showDailyMusicShelf || showAlbums2026Shelf);

  const firstBatchCount = gridLayout.firstBatchCount;
  const middleBatchCount = gridLayout.middleBatchCount;
  const secondMiddleBatchCount = gridLayout.secondMiddleBatchCount;

  const firstBatch = showShortsShelf || showVnDubShelf || hasInlineMusicShelves
    ? videos.slice(0, firstBatchCount)
    : videos;
  const afterFirstPool = showShortsShelf || showVnDubShelf || hasInlineMusicShelves
    ? videos.slice(firstBatchCount)
    : [];
  const middleBatch =
    hasInlineMusicShelves && showShortsShelf
      ? afterFirstPool.slice(0, middleBatchCount)
      : [];
  const afterMiddlePool =
    hasInlineMusicShelves && showShortsShelf
      ? afterFirstPool.slice(middleBatchCount)
      : afterFirstPool;
  const secondMiddleBatch =
    !showMusicShelfAtTop && showDailyMusicShelf && showMusicShelf
      ? afterMiddlePool.slice(0, secondMiddleBatchCount)
      : [];
  const remainingBatch =
    !showMusicShelfAtTop && showDailyMusicShelf && showMusicShelf
      ? afterMiddlePool.slice(secondMiddleBatchCount)
      : afterMiddlePool;

  const savedPlaylistsShelfNode =
    showSavedPlaylistsShelf &&
    onOpenSavedMusicPlaylist &&
    onPlaySavedMusicPlaylist &&
    onCreateSavedMusicPlaylist ? (
      <YouTubeSavedMusicPlaylistsShelf
        lang={lang}
        playlists={savedMusicPlaylists}
        showWhenEmpty={showMusicShelfAtTop}
        onOpenPlaylist={onOpenSavedMusicPlaylist}
        onPlayPlaylist={onPlaySavedMusicPlaylist}
        onCreatePlaylist={onCreateSavedMusicPlaylist}
      />
    ) : null;

  const quickSinglesNode =
    showQuickSingles && onPlayQuickSingle ? (
      <YouTubeMusicQuickSingles
        lang={lang}
        singles={quickSingles}
        isTrackInSavedPlaylist={isTrackInSavedPlaylist}
        onPlaySingle={onPlayQuickSingle}
        onSaveTrackToPlaylist={onSaveTrackToPlaylist}
      />
    ) : null;

  const dailyMusicShelfNode =
    showDailyMusicShelf && onPlayDailyMusic ? (
      <YouTubeDailyMusicShelf
        lang={lang}
        cards={dailyMusicCards}
        loading={musicMixesLoading}
        dateKey={musicDateKey}
        isTrackInSavedPlaylist={isTrackInSavedPlaylist}
        onPlayDailyQueue={onPlayDailyMusic}
        onAddToQueue={onAddToQueue}
        onSaveTrackToPlaylist={onSaveTrackToPlaylist}
        onOpenCuratePlaylist={onCreateSavedMusicPlaylist}
        onRefreshDailyMusic={onRefreshDailyMusic}
      />
    ) : null;

  const albums2026ShelfNode =
    showAlbums2026Shelf && onOpenAlbum2026 && onPlayAlbum2026 ? (
      <YouTubeMusicAlbums2026Shelf
        lang={lang}
        albums={albums2026}
        loading={musicMixesLoading}
        onOpenAlbum={onOpenAlbum2026}
        onPlayAlbum={onPlayAlbum2026}
        onSaveAlbumToPlaylist={onSaveAlbumToPlaylist}
      />
    ) : null;

  const musicShelfNode =
    showMusicShelf && onPlayMusicMix ? (
      <YouTubeMusicShelf
        lang={lang}
        mixes={musicMixes}
        loading={musicMixesLoading}
        dateKey={musicDateKey}
        isVideoInWatchLater={isVideoInWatchLater}
        isTrackInSavedPlaylist={isTrackInSavedPlaylist}
        onPlayMix={onPlayMusicMix}
        onToggleWatchLater={onToggleWatchLater}
        onAddToQueue={onAddToQueue}
        onSaveTrackToPlaylist={onSaveTrackToPlaylist}
        onSaveMixToPlaylist={onSaveMixToPlaylist}
        onRefreshDailyMusic={onRefreshDailyMusic}
        onBrowseChannel={onBrowseChannel}
        onOpenMusicCategory={!showMusicShelfAtTop ? onOpenMusicCategory : undefined}
      />
    ) : null;

  return (
    <div
      data-testid="yt-home-feed"
      data-refreshing={loading && videos.length > 0 ? 'true' : 'false'}
      className={`max-w-[1840px] mx-auto pt-0 pb-8 sm:px-6 lg:px-8 sm:py-6 space-y-5 sm:space-y-9 transition-opacity duration-200 ${
        loading && videos.length > 0 ? 'opacity-65' : 'opacity-100'
      }`}
    >
      {loadError && videos.length === 0 && !loading && (
        <div
          role="alert"
          className="mx-4 sm:mx-0 rounded-2xl border border-rose-400/20 bg-rose-500/[0.08] p-5 text-center text-sm text-rose-100"
        >
          <p>
            {isVi ? 'Không thể tải danh sách video YouTube' : 'Could not load YouTube videos'}{' '}
            <span className="font-mono">({loadError})</span>
          </p>
          <button
            type="button"
            onClick={onRetryLoad}
            className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-white hover:bg-white/15"
          >
            <RefreshCw className="h-4 w-4" />
            {isVi ? 'Thử lại' : 'Try again'}
          </button>
        </div>
      )}
      {musicLoadError &&
        !musicMixesLoading &&
        musicMixes.length === 0 &&
        dailyMusicCards.length === 0 &&
        albums2026.length === 0 && (
          <div
            role="alert"
            className="mx-4 sm:mx-0 rounded-2xl border border-rose-400/20 bg-rose-500/[0.08] p-5 text-center text-sm text-rose-100"
          >
            <p>
              {isVi ? 'Không thể tải YouTube Music' : 'Could not load YouTube Music'}{' '}
              <span className="font-mono">({musicLoadError})</span>
            </p>
            <button
              type="button"
              onClick={onRetryMusicLoad}
              className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-white hover:bg-white/15"
            >
              <RefreshCw className="h-4 w-4" />
              {isVi ? 'Thử lại' : 'Try again'}
            </button>
          </div>
        )}
      {/* Music Category Top Placement: Saved Playlists at top when populated, otherwise lead with Daily New Music + Albums 2026 */}
      {showMusicShelfAtTop && savedMusicPlaylists.length > 0 && savedPlaylistsShelfNode}
      {showMusicShelfAtTop && dailyMusicShelfNode}
      {showMusicShelfAtTop && albums2026ShelfNode}
      {showMusicShelfAtTop && musicShelfNode}
      {showMusicShelfAtTop && savedMusicPlaylists.length === 0 && savedPlaylistsShelfNode}
      {showMusicShelfAtTop && quickSinglesNode}

      {/* Top Batch of Videos */}
      <div
        data-testid="yt-home-top-grid"
        className={`grid ${gridLayout.gridClassName} gap-y-3 sm:gap-x-5 sm:gap-y-7`}
      >
        {firstBatch.map((v, idx) => renderVideoCard(v, idx))}
      </div>

      {/* Authentic YouTube 2026 Shorts Shelf: Rounded-Top Matte Header + Edge-to-Edge 2-Col Mobile Grid */}
      {showShortsShelf && (
        <WatchScrollRevealCard
          index={1}
          testId="yt-shorts-shelf-reveal"
          initialVisibleCount={1}
        >
        <section
          data-testid="yt-home-shorts-shelf"
          className="bg-[#16161a] sm:bg-transparent rounded-t-[24px] sm:rounded-none overflow-hidden sm:overflow-visible sm:pt-4"
        >
          <div className="flex items-center justify-between gap-2 px-4 sm:px-0 pt-3.5 pb-3 sm:pt-0 sm:pb-3.5">
            <div className="flex items-center gap-2.5">
              <YouTubeShortsIcon className="hidden sm:inline-block w-5 h-5 text-red-500 shrink-0" />
              <h2 className="font-display-rounded text-[24px] sm:text-[23px] font-extrabold text-white tracking-[-0.025em] leading-none">
                Shorts
              </h2>
            </div>
            {onViewAllShorts && (
              <button
                type="button"
                onClick={onViewAllShorts}
                aria-label={isVi ? 'Xem tất cả Shorts' : 'View all Shorts'}
                className="sm:h-8 sm:px-3.5 rounded-full sm:bg-white/[0.08] sm:hover:bg-white/[0.15] text-xs font-semibold text-white/90 hover:text-white inline-flex items-center gap-1 transition cursor-pointer p-1"
              >
                <MoreHorizontal className="w-5 h-5 sm:hidden" />
                <span className="hidden sm:inline">{isVi ? 'Xem tất cả' : 'View all'}</span>
                <ChevronRight className="hidden sm:inline w-3.5 h-3.5 text-zinc-300" />
              </button>
            )}
          </div>

          <div
            data-testid="yt-home-shorts-grid"
            className="grid grid-cols-2 gap-[2px] bg-[#0a0a0d] sm:bg-transparent sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 sm:gap-3.5"
          >
            {shorts.slice(0, 6).map((sh, idx) => (
              <button
                key={sh.id}
                type="button"
                data-testid="yt-home-short-card"
                onClick={() => onOpenShort?.(idx)}
                className={`w-full text-left group cursor-pointer flex flex-col ${
                  idx >= 4 ? 'md:hidden lg:flex' : ''
                } ${idx >= 5 ? 'lg:hidden xl:flex' : ''}`}
              >
                <div className="relative aspect-[9/15] sm:aspect-[9/16] rounded-none sm:rounded-2xl bg-zinc-900 overflow-hidden shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
                  <img
                    src={upgradeYouTubeThumbnailUrl(sh.cover, sh.id, { isShort: true })}
                    alt={sh.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, sh.id)}
                    onError={(e) => handleYouTubeThumbError(e.currentTarget, sh.id)}
                    className="w-full h-full object-cover group-hover:scale-[1.04] data-[letterboxed=true]:scale-[1.36] data-[letterboxed=true]:group-hover:scale-[1.42] transition-transform duration-300"
                  />
                  {idx === 1 && (
                    <span className="sm:hidden absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-white/95 text-zinc-950 text-[11px] font-bold shadow-xs">
                      {isVi ? 'Mới' : 'New'}
                    </span>
                  )}
                  <span
                    role="button"
                    tabIndex={0}
                    aria-label={isVi ? 'Tùy chọn Shorts' : 'Shorts options'}
                    onClick={(e) => {
                      e.stopPropagation();
                      setMobileMenuVideo(sh);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        setMobileMenuVideo(sh);
                      }
                    }}
                    className="sm:hidden absolute top-2 right-2 w-7 h-7 rounded-full hover:bg-black/45 flex items-center justify-center text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </span>
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent pt-10 pb-2.5 px-2.5 space-y-0.5">
                    <div className="text-xs font-semibold text-white line-clamp-2 leading-snug drop-shadow">
                      {sh.title}
                    </div>
                    {sh.viewText && (
                      <div className="text-[11px] text-zinc-300/90 truncate tabular-nums">
                        {sh.viewText}
                      </div>
                    )}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
        </WatchScrollRevealCard>
      )}

      {/* Curated Vietnamese-Dubbed International Videos Shelf (MrBeast, Mark Rober, Docs, Global Challenges) */}
      {showVnDubShelf && onOpenVnDubbedCategory && (
        <YouTubeVietnameseDubShelf
          lang={lang}
          videos={vnDubbedVideos}
          loading={vnDubbedLoading}
          gridClassName={gridLayout.vnDubGridClassName}
          maxVisibleDesktop={gridLayout.vnDubVisibleCount}
          onPlayVideo={onPlayVideo}
          onBrowseChannel={onBrowseChannel}
          onViewAll={onOpenVnDubbedCategory}
          onRefresh={onRefreshVnDubbed}
        />
      )}

      {/* Middle Batch of Videos (Before YouTube Music Community Playlists) */}
      {middleBatch.length > 0 && (
        <div className={`grid ${gridLayout.gridClassName} gap-y-3 sm:gap-x-5 sm:gap-y-7 sm:border-t sm:border-white/[0.06] sm:pt-7`}>
          {middleBatch.map((v, idx) => renderVideoCard(v, idx + firstBatchCount))}
        </div>
      )}

      {/* YouTube Music "Nhạc mới mỗi ngày" Full-Bleed Editorial Shelf on Home */}
      {!showMusicShelfAtTop && dailyMusicShelfNode && (
        <div className="sm:border-t sm:border-white/[0.06] sm:pt-7">{dailyMusicShelfNode}</div>
      )}

      {/* YouTube Music "Album mới 2026" Shelf on Home */}
      {!showMusicShelfAtTop && albums2026ShelfNode}

      {/* Balanced Video Row Between Daily Music Discovery & Trending Music */}
      {secondMiddleBatch.length > 0 && (
        <div className={`grid ${gridLayout.gridClassName} gap-y-3 sm:gap-x-5 sm:gap-y-7 sm:border-t sm:border-white/[0.06] sm:pt-7`}>
          {secondMiddleBatch.map((v, idx) =>
            renderVideoCard(v, idx + firstBatchCount + middleBatch.length)
          )}
        </div>
      )}

      {/* YouTube Music Trending Playlists Shelf on Home */}
      {!showMusicShelfAtTop && musicShelfNode && (
        <div className="sm:border-t sm:border-white/[0.06] sm:pt-7">{musicShelfNode}</div>
      )}

      {/* User Saved Music Playlists on Home (when user has created playlists) */}
      {!showMusicShelfAtTop && savedPlaylistsShelfNode}

      {/* Remaining Videos */}
      {remainingBatch.length > 0 && (
        <div className={`grid ${gridLayout.gridClassName} gap-y-3 sm:gap-x-5 sm:gap-y-7 sm:border-t sm:border-white/[0.06] sm:pt-7`}>
          {remainingBatch.map((v, idx) =>
            renderVideoCard(
              v,
              idx + firstBatchCount + middleBatch.length + secondMiddleBatch.length
            )
          )}
        </div>
      )}

      {/* Portal-rendered Desktop & iPad 3-Dot Action Menu (Never clipped or painted behind cards!) */}
      <YouTubeFloatingMenu
        open={Boolean(desktopMenuState)}
        anchorEl={desktopMenuState?.anchorEl || null}
        onClose={() => setDesktopMenuState(null)}
        testId="yt-card-feedback-menu"
        ariaLabel={isVi ? 'Tùy chọn video' : 'Video options'}
        className="w-60 rounded-xl bg-[#1c1c21]/98 backdrop-blur-xl border border-white/[0.12] shadow-[0_18px_48px_rgba(0,0,0,0.75)] py-1.5 text-[13px] text-zinc-100"
      >
        {desktopMenuState && (
          <>
            {onAddToQueue && (
              <button
                type="button"
                data-testid="yt-action-add-to-queue"
                onClick={() => {
                  onAddToQueue(desktopMenuState.video);
                  setDesktopMenuState(null);
                }}
                className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-white/[0.09] text-left transition-colors cursor-pointer"
              >
                <ListPlus className="w-4 h-4 text-zinc-300 shrink-0" />
                <span>{isVi ? 'Thêm vào danh sách chờ' : 'Add to queue'}</span>
              </button>
            )}
            {onSaveTrackToPlaylist && (
              <button
                type="button"
                data-testid="yt-action-save-music-playlist"
                onClick={() => {
                  onSaveTrackToPlaylist(desktopMenuState.video);
                  setDesktopMenuState(null);
                }}
                className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-white/[0.09] text-left transition-colors cursor-pointer"
              >
                <BookmarkPlus className="w-4 h-4 text-zinc-300 shrink-0" />
                <span>{isVi ? 'Lưu vào danh sách nhạc' : 'Save to music playlist'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onToggleWatchLater(desktopMenuState.video);
                setDesktopMenuState(null);
              }}
              className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-white/[0.09] text-left transition-colors cursor-pointer"
            >
              <Clock className="w-4 h-4 text-zinc-300 shrink-0" />
              <span>
                {isVideoInWatchLater(desktopMenuState.video.id)
                  ? isVi
                    ? 'Xóa khỏi Xem sau'
                    : 'Remove from Watch later'
                  : isVi
                  ? 'Lưu vào danh sách Xem sau'
                  : 'Save to Watch later'}
              </span>
            </button>
            {onNotInterested && (
              <button
                type="button"
                data-testid="yt-action-not-interested"
                onClick={() => {
                  onNotInterested(desktopMenuState.video);
                  setDesktopMenuState(null);
                }}
                className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-white/[0.09] text-left transition-colors cursor-pointer"
              >
                <EyeOff className="w-4 h-4 text-zinc-300 shrink-0" />
                <span>{isVi ? 'Không quan tâm' : 'Not interested'}</span>
              </button>
            )}
            {onDontRecommendChannel && (
              <button
                type="button"
                data-testid="yt-action-dont-recommend"
                onClick={() => {
                  onDontRecommendChannel(desktopMenuState.video);
                  setDesktopMenuState(null);
                }}
                className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-white/[0.09] text-left transition-colors cursor-pointer"
              >
                <Ban className="w-4 h-4 text-zinc-300 shrink-0" />
                <span>{isVi ? 'Đừng đề xuất kênh này' : "Don't recommend channel"}</span>
              </button>
            )}
          </>
        )}
      </YouTubeFloatingMenu>

      {/* Authentic YouTube Mobile Action Sheet for Home Card 3-Dot Menu */}
      {mobileMenuVideo && (
        <div
          onClick={() => setMobileMenuVideo(null)}
          className="sm:hidden fixed inset-0 z-[92] bg-black/60 flex items-end"
        >
          <SwipeableBottomSheet
            enabled={true}
            onClose={() => setMobileMenuVideo(null)}
            testId="yt-card-feedback-menu"
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-[20px] bg-[#212121] px-2 pt-1 pb-6 text-[#f1f1f1] shadow-2xl yt-sheet-rise"
          >
            {(swipe) => (
              <>
                <SheetDragHandleBar
                  dragHandleProps={swipe.dragHandleProps}
                  isDragging={swipe.isDragging}
                  testId="yt-card-menu-drag-handle"
                  className="pt-2.5 pb-2"
                  barClassName="w-10 h-1 rounded-full bg-white/35"
                />
                <div
                  {...swipe.dragHeaderProps}
                  className="px-3.5 pb-2.5 mb-1 border-b border-white/10 touch-none select-none"
                >
                  <div className="text-[13.5px] font-medium text-white line-clamp-1">
                    {mobileMenuVideo.title}
                  </div>
                  <div className="text-xs text-zinc-400 truncate mt-0.5">{mobileMenuVideo.author}</div>
                </div>
            {onAddToQueue && (
              <button
                type="button"
                data-testid="yt-action-add-to-queue"
                onClick={() => {
                  onAddToQueue(mobileMenuVideo);
                  setMobileMenuVideo(null);
                }}
                className="w-full px-3.5 py-3 rounded-xl flex items-center gap-3.5 hover:bg-white/10 active:bg-white/15 text-left text-[15px] cursor-pointer"
              >
                <ListPlus className="w-5 h-5 text-zinc-200 shrink-0" />
                <span>{isVi ? 'Thêm vào danh sách chờ' : 'Add to queue'}</span>
              </button>
            )}
            {onSaveTrackToPlaylist && (
              <button
                type="button"
                data-testid="yt-action-save-music-playlist"
                onClick={() => {
                  onSaveTrackToPlaylist(mobileMenuVideo);
                  setMobileMenuVideo(null);
                }}
                className="w-full px-3.5 py-3 rounded-xl flex items-center gap-3.5 hover:bg-white/10 active:bg-white/15 text-left text-[15px] cursor-pointer"
              >
                <BookmarkPlus className="w-5 h-5 text-zinc-200 shrink-0" />
                <span>{isVi ? 'Lưu vào danh sách nhạc' : 'Save to music playlist'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onToggleWatchLater(mobileMenuVideo);
                setMobileMenuVideo(null);
              }}
              className="w-full px-3.5 py-3 rounded-xl flex items-center gap-3.5 hover:bg-white/10 active:bg-white/15 text-left text-[15px] cursor-pointer"
            >
              <Clock className="w-5 h-5 text-zinc-200 shrink-0" />
              <span>
                {isVideoInWatchLater(mobileMenuVideo.id)
                  ? isVi
                    ? 'Xóa khỏi danh sách Xem sau'
                    : 'Remove from Watch later'
                  : isVi
                  ? 'Lưu vào danh sách Xem sau'
                  : 'Save to Watch later'}
              </span>
            </button>
            {onNotInterested && (
              <button
                type="button"
                data-testid="yt-action-not-interested"
                onClick={() => {
                  onNotInterested(mobileMenuVideo);
                  setMobileMenuVideo(null);
                }}
                className="w-full px-3.5 py-3 rounded-xl flex items-center gap-3.5 hover:bg-white/10 active:bg-white/15 text-left text-[15px] cursor-pointer"
              >
                <EyeOff className="w-5 h-5 text-zinc-200 shrink-0" />
                <span>{isVi ? 'Không quan tâm' : 'Not interested'}</span>
              </button>
            )}
            {onDontRecommendChannel && (
              <button
                type="button"
                data-testid="yt-action-dont-recommend"
                onClick={() => {
                  onDontRecommendChannel(mobileMenuVideo);
                  setMobileMenuVideo(null);
                }}
                className="w-full px-3.5 py-3 rounded-xl flex items-center gap-3.5 hover:bg-white/10 active:bg-white/15 text-left text-[15px] cursor-pointer"
              >
                <Ban className="w-5 h-5 text-zinc-200 shrink-0" />
                <span>{isVi ? 'Đừng đề xuất kênh này' : "Don't recommend channel"}</span>
              </button>
            )}
              </>
            )}
          </SwipeableBottomSheet>
        </div>
      )}
    </div>
  );
};

// ==================== 2. YOUTUBE LIBRARY ("BẠN / THƯ VIỆN") HUB ====================

interface YouTubeLibraryHubViewProps {
  lang: Lang;
  user: User | null;
  isCloudSynced: boolean;
  needsEmailVerification: boolean;
  history: SyncedWatchHistoryRecord[];
  likedVideos: SyncedSavedVideoRecord[];
  watchLater: SyncedSavedVideoRecord[];
  subscriptionsCount: number;
  savedMusicPlaylists?: SavedMusicPlaylist[];
  onOpenAuthModal: () => void;
  onSignOut: () => void;
  onResendVerification: () => void;
  onReloadVerification: () => void;
  onNavigateSection: (sec: 'history' | 'liked' | 'watchLater' | 'subscriptions') => void;
  onPlayHistoryItem: (item: SyncedWatchHistoryRecord, fromStart?: boolean) => void;
  onPlaySavedItem: (item: SyncedSavedVideoRecord) => void;
  onOpenSavedMusicPlaylist?: (playlist: SavedMusicPlaylist) => void;
  onPlaySavedMusicPlaylist?: (playlist: SavedMusicPlaylist, startIndex?: number) => void;
  onCreateSavedMusicPlaylist?: () => void;
  onOpenSettings?: () => void;
}

export const YouTubeLibraryHubView: React.FC<YouTubeLibraryHubViewProps> = ({
  lang,
  user,
  isCloudSynced,
  needsEmailVerification,
  history,
  likedVideos,
  watchLater,
  subscriptionsCount,
  savedMusicPlaylists = [],
  onOpenAuthModal,
  onSignOut,
  onResendVerification,
  onReloadVerification,
  onNavigateSection,
  onPlayHistoryItem,
  onPlaySavedItem,
  onOpenSavedMusicPlaylist,
  onPlaySavedMusicPlaylist,
  onCreateSavedMusicPlaylist,
  onOpenSettings,
}) => {
  const isVi = lang === 'vi';
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'watchLater' | 'liked' | 'subscriptions'>('all');

  const displayName = user
    ? user.displayName || user.email?.split('@')[0] || 'OmniTube User'
    : isVi
    ? 'Tài khoản Khách'
    : 'Guest Account';

  const accountAvatar = user?.photoURL || '';

  const accountHandle = useMemo(() => {
    if (user?.email) {
      const slug = user.email.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '');
      return `@${slug || 'omnitube'}`;
    }
    if (user?.displayName) {
      const slug = user.displayName
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]/g, '');
      return `@${slug || 'omnitube'}`;
    }
    return '@OmniTube';
  }, [user?.email, user?.displayName]);

  const watchLaterThumb = watchLater[0]?.cover || '';
  const likedThumb = likedVideos[0]?.cover || '';

  return (
    <div data-testid="yt-library-hub" className="max-w-5xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-6 pb-20">
      {/* Clean Top Account Bar + Profile Header (Zero Real-YouTube-Link Clutter) */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 text-[15px] font-medium text-white">
            <span>{isVi ? 'Bạn' : 'You'}</span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/[0.06] text-[11px] font-normal text-zinc-300">
              {isCloudSynced ? (
                <Cloud className="w-3 h-3 text-emerald-400" strokeWidth={1.8} />
              ) : (
                <CloudOff className="w-3 h-3 text-zinc-400" strokeWidth={1.8} />
              )}
              <span>
                {isCloudSynced
                  ? isVi
                    ? 'Đồng bộ Cloud'
                    : 'Cloud synced'
                  : isVi
                  ? 'Lưu cục bộ'
                  : 'Local'}
              </span>
            </span>
          </div>

          {onOpenSettings && (
            <button
              type="button"
              data-testid="yt-account-settings-gear-btn"
              onClick={onOpenSettings}
              aria-label={isVi ? 'Cài đặt OmniTube' : 'OmniTube Settings'}
              title={isVi ? 'Cài đặt' : 'Settings'}
              className="w-9 h-9 rounded-full hover:bg-white/[0.08] text-[#f1f1f1] flex items-center justify-center transition active:scale-92 cursor-pointer"
            >
              <Settings className="w-[20px] h-[20px]" strokeWidth={1.75} />
            </button>
          )}
        </div>

        {/* Profile Identity Row */}
        <div className="flex items-center gap-4">
          <div className="w-[68px] h-[68px] sm:w-[76px] sm:h-[76px] rounded-full bg-[#272727] border border-white/[0.08] overflow-hidden shrink-0 flex items-center justify-center text-2xl font-medium text-white">
            {accountAvatar ? (
              <img
                src={accountAvatar}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              displayName.slice(0, 1).toUpperCase()
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <h2
              data-testid="yt-account-display-name"
              className="text-[21px] sm:text-2xl font-bold text-white truncate leading-tight"
            >
              {displayName}
            </h2>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px] text-[#aaaaaa]">
              <span data-testid="yt-account-handle" className="truncate">
                {accountHandle}
              </span>
              <span>·</span>
              <span className="tabular-nums">
                {isVi
                  ? `${history.length} đã xem · ${subscriptionsCount} kênh`
                  : `${history.length} watched · ${subscriptionsCount} channels`}
              </span>
            </div>
          </div>
        </div>

        {/* Crisp Horizontal Action Pills Row (Settings lives exclusively in the top-right gear icon) */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {user ? (
            <>
              <button
                type="button"
                onClick={() => onNavigateSection('subscriptions')}
                className="h-9 px-4 rounded-full bg-white/[0.1] hover:bg-white/[0.16] text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 transition cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Users className="w-4 h-4" strokeWidth={1.8} />
                <span>
                  {isVi ? `Kênh đăng ký (${subscriptionsCount})` : `Subscriptions (${subscriptionsCount})`}
                </span>
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="h-9 px-4 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-zinc-200 text-[13px] font-medium inline-flex items-center justify-center gap-2 transition cursor-pointer shrink-0 whitespace-nowrap"
              >
                <LogOut className="w-4 h-4" strokeWidth={1.8} />
                <span>{isVi ? 'Đăng xuất' : 'Sign out'}</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                data-testid="yt-library-signin-btn"
                onClick={onOpenAuthModal}
                className="h-9 px-4 rounded-full bg-[#f1f1f1] hover:bg-white text-[#0f0f0f] text-[13px] font-medium inline-flex items-center justify-center gap-2 transition cursor-pointer shrink-0 whitespace-nowrap"
              >
                <LogIn className="w-4 h-4" strokeWidth={1.9} />
                <span>{isVi ? 'Đăng nhập' : 'Sign in'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection('subscriptions')}
                className="h-9 px-4 rounded-full bg-white/[0.1] hover:bg-white/[0.16] text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 transition cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Users className="w-4 h-4" strokeWidth={1.8} />
                <span>
                  {isVi ? `Kênh đăng ký (${subscriptionsCount})` : `Channels (${subscriptionsCount})`}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Email Verification Notice (when signed in with unverified Email/Password) */}
      {needsEmailVerification && (
        <div className="p-3.5 rounded-xl bg-amber-950/30 border border-amber-700/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-200">
            <MailCheck className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">
                {isVi ? 'Xác minh Email để kích hoạt đồng bộ Cloud' : 'Verify email to enable Cloud Sync'}
              </div>
              <div className="text-amber-300/80 mt-0.5">
                {isVi
                  ? 'Mở hộp thư của bạn và bấm vào liên kết xác minh từ Firebase, sau đó nhấn "Kiểm tra lại".'
                  : 'Click the verification link sent to your inbox, then press "Check status".'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onResendVerification}
              className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-semibold text-zinc-200 cursor-pointer"
            >
              {isVi ? 'Gửi lại' : 'Resend'}
            </button>
            <button
              type="button"
              onClick={onReloadVerification}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{isVi ? 'Kiểm tra lại' : 'Check status'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Section 1: Video đã xem > (Exact Horizontal Carousel Matching Screenshot 4) */}
      <section className="space-y-3">
        <button
          type="button"
          onClick={() => onNavigateSection('history')}
          className="inline-flex items-center gap-1.5 text-lg sm:text-xl font-bold text-white hover:text-zinc-200 transition cursor-pointer"
        >
          <span>{isVi ? 'Video đã xem' : 'History'}</span>
          <ChevronRight className="w-5 h-5 text-zinc-400" />
        </button>

        {history.length === 0 ? (
          <div className="py-5 px-4 rounded-xl bg-[#111115] border border-white/[0.07] text-xs text-zinc-400">
            {isVi
              ? 'Chưa có video nào trong lịch sử xem. Phát một video để tự động lưu mốc thời gian.'
              : 'Your watch history is empty. Play a video to automatically track watch progress.'}
          </div>
        ) : (
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 -mx-3.5 px-3.5 sm:mx-0 sm:px-0">
            {history.slice(0, 12).map((item) => {
              const pct = computeWatchProgressPercent(item.watchedSeconds, item.duration);
              return (
                <button
                  key={item.videoId}
                  type="button"
                  onClick={() => onPlayHistoryItem(item, false)}
                  className="w-[158px] sm:w-[196px] shrink-0 text-left group cursor-pointer flex flex-col"
                >
                  <div className="aspect-video rounded-xl bg-zinc-900 relative overflow-hidden ring-1 ring-white/[0.07]">
                    <img
                      src={upgradeYouTubeThumbnailUrl(item.cover, item.videoId)}
                      alt={item.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, item.videoId)}
                      onError={(e) => handleYouTubeThumbError(e.currentTarget, item.videoId)}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                    {item.duration > 0 && (
                      <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/85 text-[10.5px] font-semibold text-white tabular-nums">
                        {formatPlayerTimecode(item.duration)}
                      </span>
                    )}
                    {pct > 0 && (
                      <div className="absolute bottom-0 inset-x-0 h-[3px] bg-zinc-800/90">
                        <div className="h-full bg-[#FF0000]" style={{ width: `${pct}%` }} />
                      </div>
                    )}
                  </div>
                  <div className="pt-2 space-y-0.5">
                    <div className="text-[13px] font-semibold text-zinc-100 group-hover:text-white line-clamp-2 leading-snug">
                      {item.title}
                    </div>
                    <div className="text-xs text-zinc-400 truncate">{item.author}</div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 1B: Danh sách nhạc đã lưu (Custom Music Playlists) */}
      {onOpenSavedMusicPlaylist &&
        onPlaySavedMusicPlaylist &&
        onCreateSavedMusicPlaylist && (
          <YouTubeSavedMusicPlaylistsShelf
            lang={lang}
            playlists={savedMusicPlaylists}
            showWhenEmpty={true}
            onOpenPlaylist={onOpenSavedMusicPlaylist}
            onPlayPlaylist={onPlaySavedMusicPlaylist}
            onCreatePlaylist={onCreateSavedMusicPlaylist}
          />
        )}

      {/* Section 2: Thư viện (Filter Pills + Authentic Stacked-Layer Cards Matching Screenshot 4) */}
      <section className="space-y-3.5">
        <h3 className="text-lg sm:text-xl font-bold text-white">{isVi ? 'Thư viện' : 'Library'}</h3>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {[
            { id: 'all' as const, label: isVi ? 'Gần đây' : 'Recent' },
            { id: 'watchLater' as const, label: isVi ? 'Xem sau' : 'Watch later' },
            { id: 'liked' as const, label: isVi ? 'Video đã thích' : 'Liked videos' },
            { id: 'subscriptions' as const, label: isVi ? 'Kênh đăng ký' : 'Subscriptions' },
          ].map((chip) => {
            const active = libraryFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setLibraryFilter(chip.id)}
                className={`h-8 px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer shrink-0 ${
                  active
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-white/[0.07]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Stacked Library Rows: Xem sau, Video đã thích, Kênh đăng ký */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {(libraryFilter === 'all' || libraryFilter === 'watchLater') && (
            <button
              type="button"
              data-testid="yt-library-card-watchlater"
              onClick={() => onNavigateSection('watchLater')}
              className="group flex items-center gap-4 p-2 -mx-2 rounded-2xl hover:bg-white/[0.05] text-left transition cursor-pointer"
            >
              <div className="w-[152px] sm:w-[172px] shrink-0 pt-1.5 relative">
                <div className="absolute top-0 inset-x-3 h-2 rounded-t-lg bg-zinc-700/80 border-t border-white/15" />
                <div className="relative aspect-video rounded-xl overflow-hidden bg-zinc-900 ring-1 ring-white/[0.08]">
                  {watchLaterThumb ? (
                    <img
                      src={upgradeYouTubeThumbnailUrl(watchLaterThumb, watchLater[0]?.videoId)}
                      alt={isVi ? 'Xem sau' : 'Watch later'}
                      referrerPolicy="no-referrer"
                      onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, watchLater[0]?.videoId)}
                      onError={(e) => handleYouTubeThumbError(e.currentTarget, watchLater[0]?.videoId)}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-zinc-800 to-zinc-950 flex items-center justify-center">
                      <Clock className="w-7 h-7 text-zinc-500" />
                    </div>
                  )}
                  <span className="absolute bottom-2 right-2 w-7 h-7 rounded-full bg-black/80 border border-white/15 flex items-center justify-center text-white">
                    <Clock className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-[15px] font-bold text-white group-hover:text-zinc-100">
                  {isVi ? 'Xem sau' : 'Watch later'}
                </div>
                <div className="text-xs text-zinc-400 tabular-nums">
                  {isVi ? `Riêng tư · ${watchLater.length} video` : `Private · ${watchLater.length} videos`}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
            </button>
          )}

          {(libraryFilter === 'all' || libraryFilter === 'liked') && (
            <button
              type="button"
              data-testid="yt-library-card-liked"
              onClick={() => onNavigateSection('liked')}
              className="group flex items-center gap-4 p-2 -mx-2 rounded-2xl hover:bg-white/[0.05] text-left transition cursor-pointer"
            >
              <div className="w-[152px] sm:w-[172px] shrink-0 pt-1.5 relative">
                <div className="absolute top-0 inset-x-3 h-2 rounded-t-lg bg-zinc-700/80 border-t border-white/15" />
                <div className="relative aspect-video rounded-xl overflow-hidden bg-zinc-900 ring-1 ring-white/[0.08]">
                  {likedThumb ? (
                    <img
                      src={upgradeYouTubeThumbnailUrl(likedThumb, likedVideos[0]?.videoId)}
                      alt={isVi ? 'Video đã thích' : 'Liked videos'}
                      referrerPolicy="no-referrer"
                      onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, likedVideos[0]?.videoId)}
                      onError={(e) => handleYouTubeThumbError(e.currentTarget, likedVideos[0]?.videoId)}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-zinc-800 to-zinc-950 flex items-center justify-center">
                      <ThumbsUp className="w-7 h-7 text-zinc-500" />
                    </div>
                  )}
                  <span className="absolute bottom-2 right-2 w-7 h-7 rounded-full bg-black/80 border border-white/15 flex items-center justify-center text-white">
                    <ThumbsUp className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-[15px] font-bold text-white group-hover:text-zinc-100">
                  {isVi ? 'Video đã thích' : 'Liked videos'}
                </div>
                <div className="text-xs text-zinc-400 tabular-nums">
                  {isVi ? `Riêng tư · ${likedVideos.length} video` : `Private · ${likedVideos.length} videos`}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
            </button>
          )}

          {(libraryFilter === 'all' || libraryFilter === 'subscriptions') && (
            <button
              type="button"
              data-testid="yt-library-card-subs"
              onClick={() => onNavigateSection('subscriptions')}
              className="group flex items-center gap-4 p-2 -mx-2 rounded-2xl hover:bg-white/[0.05] text-left transition cursor-pointer"
            >
              <div className="w-[152px] sm:w-[172px] shrink-0 pt-1.5 relative">
                <div className="absolute top-0 inset-x-3 h-2 rounded-t-lg bg-zinc-700/80 border-t border-white/15" />
                <div className="relative aspect-video rounded-xl overflow-hidden bg-gradient-to-br from-zinc-800 via-zinc-900 to-zinc-950 ring-1 ring-white/[0.08] flex items-center justify-center">
                  <Users className="w-7 h-7 text-zinc-300" />
                  <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/80 border border-white/15 text-[11px] font-semibold text-white tabular-nums">
                    {subscriptionsCount}
                  </span>
                </div>
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-[15px] font-bold text-white group-hover:text-zinc-100">
                  {isVi ? 'Kênh đã đăng ký' : 'Subscribed channels'}
                </div>
                <div className="text-xs text-zinc-400 tabular-nums">
                  {isVi ? `${subscriptionsCount} kênh đang theo dõi` : `${subscriptionsCount} channels`}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
            </button>
          )}
        </div>
      </section>

      {/* Quick Preview of Saved Items when filtering specifically */}
      {libraryFilter === 'watchLater' && watchLater.length > 0 && (
        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
          {watchLater.slice(0, 8).map((item) => (
            <button
              key={item.videoId}
              type="button"
              onClick={() => onPlaySavedItem(item)}
              className="w-[158px] sm:w-[186px] shrink-0 text-left group cursor-pointer"
            >
              <div className="aspect-video rounded-xl overflow-hidden bg-zinc-900 relative">
                <img
                  src={upgradeYouTubeThumbnailUrl(item.cover, item.videoId)}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, item.videoId)}
                  onError={(e) => handleYouTubeThumbError(e.currentTarget, item.videoId)}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="pt-1.5 text-xs font-semibold text-zinc-100 line-clamp-2">{item.title}</div>
            </button>
          ))}
        </div>
      )}

      {libraryFilter === 'liked' && likedVideos.length > 0 && (
        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
          {likedVideos.slice(0, 8).map((item) => (
            <button
              key={item.videoId}
              type="button"
              onClick={() => onPlaySavedItem(item)}
              className="w-[158px] sm:w-[186px] shrink-0 text-left group cursor-pointer"
            >
              <div className="aspect-video rounded-xl overflow-hidden bg-zinc-900 relative">
                <img
                  src={upgradeYouTubeThumbnailUrl(item.cover, item.videoId)}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, item.videoId)}
                  onError={(e) => handleYouTubeThumbError(e.currentTarget, item.videoId)}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="pt-1.5 text-xs font-semibold text-zinc-100 line-clamp-2">{item.title}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// ==================== 3. YOUTUBE WATCH HISTORY ("VIDEO ĐÃ XEM / XEM LẠI") ====================

interface YouTubeHistoryViewProps {
  lang: Lang;
  history: SyncedWatchHistoryRecord[];
  historyPaused: boolean;
  isCloudSynced: boolean;
  onOpenAuthModal: () => void;
  onPlayHistoryItem: (item: SyncedWatchHistoryRecord, fromStart?: boolean) => void;
  onRemoveItem: (videoId: string) => void;
  onClearAll: () => void;
  onTogglePause: () => void;
  onBrowseChannel: (target: string | YTChannelTarget) => void;
}

export const YouTubeHistoryView: React.FC<YouTubeHistoryViewProps> = ({
  lang,
  history,
  historyPaused,
  isCloudSynced,
  onOpenAuthModal,
  onPlayHistoryItem,
  onRemoveItem,
  onClearAll,
  onTogglePause,
  onBrowseChannel,
}) => {
  const isVi = lang === 'vi';
  const [searchQ, setSearchQ] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => filterHistoryByQuery(history, searchQ), [history, searchQ]);

  return (
    <div
      data-testid="yt-history-view"
      className="max-w-5xl mx-auto p-3.5 sm:p-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px] gap-5 items-start"
    >
      {/* Left: Compact Authentic YouTube Watch History List */}
      <div className="min-w-0 space-y-3">
        <div className="flex items-baseline justify-between gap-2 pb-1">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
              {isVi ? 'Nhật ký xem' : 'Watch History'}
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
              {isVi
                ? `${filtered.length} video · Bấm để xem tiếp ngay`
                : `${filtered.length} videos · Click to resume`}
            </p>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-8 rounded-xl bg-[#111115] border border-zinc-800/80 text-center space-y-2">
            <History className="w-7 h-7 text-zinc-600 mx-auto" />
            <div className="text-sm font-semibold text-zinc-200">
              {searchQ.trim()
                ? isVi
                  ? 'Không tìm thấy video phù hợp trong nhật ký xem'
                  : 'No matching videos in watch history'
                : isVi
                ? 'Danh sách video đã xem đang trống'
                : 'Your watch history is empty'}
            </div>
            <p className="text-xs text-zinc-500">
              {isVi
                ? 'Các video bạn mở xem sẽ tự động lưu tại đây kèm mốc thời gian dừng.'
                : 'Videos you watch will automatically appear here with resume progress.'}
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            {filtered.map((item, idx) => {
              const pct = computeWatchProgressPercent(item.watchedSeconds, item.duration);
              const resumeSec = resolveResumeTimestamp(item.watchedSeconds, item.duration);

              return (
                <WatchScrollRevealCard
                  key={item.videoId}
                  index={idx}
                  testId="yt-history-reveal-card"
                  initialVisibleCount={4}
                >
                <div
                  className="p-2 rounded-xl hover:bg-zinc-900/80 flex items-start gap-3 transition group"
                >
                  <button
                    type="button"
                    onClick={() => onPlayHistoryItem(item, false)}
                    className="w-32 sm:w-44 aspect-video rounded-lg bg-zinc-900 overflow-hidden relative shrink-0 cursor-pointer text-left"
                  >
                    <img
                      src={upgradeYouTubeThumbnailUrl(item.cover, item.videoId)}
                      alt={item.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, item.videoId)}
                      onError={(e) => handleYouTubeThumbError(e.currentTarget, item.videoId)}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                    />
                    {item.duration > 0 && (
                      <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/85 text-[10px] font-mono font-semibold text-white tabular-nums">
                        {formatPlayerTimecode(item.duration)}
                      </span>
                    )}
                    {pct > 0 && (
                      <div className="absolute bottom-0 inset-x-0 h-1 bg-zinc-800">
                        <div className="h-full bg-red-600" style={{ width: `${pct}%` }} />
                      </div>
                    )}
                  </button>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onPlayHistoryItem(item, false)}
                        className="text-left text-xs sm:text-[13px] font-semibold text-zinc-100 hover:text-white leading-snug cursor-pointer"
                      >
                        <span className="line-clamp-2">{item.title}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.videoId)}
                        title={isVi ? 'Xóa khỏi nhật ký xem' : 'Remove from history'}
                        aria-label={isVi ? 'Xóa khỏi nhật ký xem' : 'Remove from history'}
                        className="p-1 rounded-full text-zinc-500 hover:text-red-400 hover:bg-zinc-800 shrink-0 cursor-pointer transition"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 truncate">
                      <button
                        type="button"
                        onClick={() => onBrowseChannel(item.author)}
                        className="hover:text-white truncate cursor-pointer"
                      >
                        {item.author}
                      </button>
                      <span aria-hidden="true">·</span>
                      <span className="text-zinc-500 tabular-nums shrink-0">
                        {formatRelativeTime(item.updatedAtMs, isVi)}
                      </span>
                    </div>

                    {resumeSec > 0 && (
                      <div className="flex items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => onPlayHistoryItem(item, false)}
                          className="text-[11px] font-medium text-red-400 hover:text-red-300 inline-flex items-center gap-1 cursor-pointer transition"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>
                            {isVi
                              ? `Xem tiếp ${formatPlayerTimecode(resumeSec)}`
                              : `Resume ${formatPlayerTimecode(resumeSec)}`}
                          </span>
                        </button>
                        <span aria-hidden="true" className="text-zinc-700 text-[11px]">
                          ·
                        </span>
                        <button
                          type="button"
                          onClick={() => onPlayHistoryItem(item, true)}
                          className="text-[11px] text-zinc-400 hover:text-white inline-flex items-center gap-1 cursor-pointer transition"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>{isVi ? 'Từ đầu' : 'Restart'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                </WatchScrollRevealCard>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Compact YouTube History Management Controls */}
      <aside className="space-y-3 p-3.5 rounded-xl bg-[#111115] border border-zinc-800/80 sticky top-4">
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#0b0b0e] border border-zinc-800 focus-within:border-zinc-500">
          <Search className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
          <input
            type="text"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder={isVi ? 'Tìm trong nhật ký xem...' : 'Search watch history...'}
            className="w-full bg-transparent text-xs text-white placeholder:text-zinc-500 outline-none"
          />
          {searchQ && (
            <button
              type="button"
              onClick={() => setSearchQ('')}
              className="text-zinc-500 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="space-y-1">
          {!confirmClear ? (
            <button
              type="button"
              disabled={history.length === 0}
              onClick={() => setConfirmClear(true)}
              className="w-full px-2.5 py-2 rounded-lg hover:bg-zinc-800/80 text-zinc-200 text-xs font-medium flex items-center gap-2.5 transition cursor-pointer disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5 text-zinc-400" />
              <span>{isVi ? 'Xóa tất cả nhật ký xem' : 'Clear all watch history'}</span>
            </button>
          ) : (
            <div className="p-2.5 rounded-lg bg-red-950/40 border border-red-800/60 space-y-2">
              <div className="text-xs text-red-200 font-medium">
                {isVi
                  ? 'Xác nhận xóa toàn bộ lịch sử?'
                  : 'Confirm clearing all watch history?'}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClear(false);
                    onClearAll();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold cursor-pointer"
                >
                  {isVi ? 'Xóa hết' : 'Clear all'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-200 text-xs font-semibold cursor-pointer"
                >
                  {isVi ? 'Hủy' : 'Cancel'}
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onTogglePause}
            className="w-full px-2.5 py-2 rounded-lg hover:bg-zinc-800/80 text-zinc-200 text-xs font-medium flex items-center gap-2.5 transition cursor-pointer"
          >
            {historyPaused ? (
              <PlayCircle className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <PauseCircle className="w-3.5 h-3.5 text-zinc-400" />
            )}
            <span>
              {historyPaused
                ? isVi
                  ? 'Bật lại lưu nhật ký'
                  : 'Turn on watch history'
                : isVi
                ? 'Tạm dừng lưu nhật ký'
                : 'Pause watch history'}
            </span>
          </button>
        </div>

        <div className="pt-2.5 border-t border-zinc-800/80 space-y-2">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            {isCloudSynced ? (
              <>
                <Cloud className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{isVi ? 'Đang đồng bộ Cloud' : 'Synced to Cloud'}</span>
              </>
            ) : (
              <>
                <CloudOff className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                <span>{isVi ? 'Lưu trên trình duyệt này' : 'Saved locally'}</span>
              </>
            )}
          </div>
          {!isCloudSynced && (
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="w-full py-1.5 rounded-full bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold cursor-pointer transition"
            >
              {isVi ? 'Đăng nhập để đồng bộ' : 'Sign in to sync'}
            </button>
          )}
        </div>
      </aside>
    </div>
  );
};

// ==================== 4. YOUTUBE LIKED VIDEOS & WATCH LATER PLAYLIST VIEW ====================

interface YouTubePlaylistCollectionViewProps {
  lang: Lang;
  variant: 'liked' | 'watchLater';
  items: SyncedSavedVideoRecord[];
  ownerName: string;
  isCloudSynced: boolean;
  onPlayItem: (item: SyncedSavedVideoRecord) => void;
  onPlayPlaylist?: (items: SyncedSavedVideoRecord[], startIndex?: number) => void;
  onRemoveItem: (item: SyncedSavedVideoRecord) => void;
  onBrowseChannel: (target: string | YTChannelTarget) => void;
}

export const YouTubePlaylistCollectionView: React.FC<YouTubePlaylistCollectionViewProps> = ({
  lang,
  variant,
  items,
  ownerName,
  isCloudSynced,
  onPlayItem,
  onPlayPlaylist,
  onRemoveItem,
  onBrowseChannel,
}) => {
  const isVi = lang === 'vi';
  const title =
    variant === 'liked'
      ? isVi
        ? 'Video đã thích'
        : 'Liked Videos'
      : isVi
      ? 'Xem sau'
      : 'Watch Later';

  const heroCover = items[0]?.cover;
  const collectionKey = computeCollectionTransitionKey('library', variant);

  return (
    <div
      data-testid={variant === 'liked' ? 'yt-liked-view' : 'yt-watch-later-view'}
      className="max-w-5xl mx-auto p-3.5 sm:p-5 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-5 items-start"
    >
      {/* Left: Compact Playlist Summary Card */}
      <div
        key={`summary-${collectionKey}`}
        className="sp-collection-hero-enter rounded-xl overflow-hidden bg-[#121216] border border-zinc-800/80 relative"
      >
        {heroCover && (
          <div className="absolute inset-0 opacity-20 blur-2xl pointer-events-none">
            <img src={heroCover} alt="" className="w-full h-full object-cover" />
          </div>
        )}
        <div className="relative p-4 space-y-3">
          <div className="aspect-video rounded-lg bg-zinc-900 overflow-hidden border border-zinc-800 flex items-center justify-center">
            {heroCover ? (
              <img
                src={upgradeYouTubeThumbnailUrl(heroCover, items[0]?.videoId)}
                alt={title}
                referrerPolicy="no-referrer"
                onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, items[0]?.videoId)}
                onError={(e) => handleYouTubeThumbError(e.currentTarget, items[0]?.videoId)}
                className="w-full h-full object-cover"
              />
            ) : variant === 'liked' ? (
              <ThumbsUp className="w-8 h-8 text-zinc-600" />
            ) : (
              <Clock className="w-8 h-8 text-zinc-600" />
            )}
          </div>

          <div className="space-y-0.5">
            <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">{title}</h2>
            <div className="text-xs font-medium text-zinc-300">{ownerName}</div>
            <div className="text-xs text-zinc-400 flex items-center gap-1.5 tabular-nums">
              <span>
                {items.length} {isVi ? 'video' : 'videos'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {isCloudSynced
                  ? isVi
                    ? 'Đồng bộ Cloud'
                    : 'Cloud Synced'
                  : isVi
                  ? 'Lưu cục bộ'
                  : 'Local'}
              </span>
            </div>
          </div>

          <button
            type="button"
            data-testid="yt-playlist-play-all-btn"
            disabled={items.length === 0}
            onClick={() => {
              if (items.length === 0) return;
              if (onPlayPlaylist) {
                onPlayPlaylist(items, 0);
              } else {
                onPlayItem(items[0]);
              }
            }}
            className="w-full py-2 rounded-full bg-white hover:bg-zinc-100 text-zinc-950 font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40"
          >
            <Play className="w-3.5 h-3.5 fill-zinc-950" />
            <span>{isVi ? 'Phát tất cả' : 'Play all'}</span>
          </button>
        </div>
      </div>

      {/* Right: Compact Numbered Video List (keyed by collectionKey for staggered switch reveal) */}
      <div
        key={`list-${collectionKey}`}
        data-collection-key={collectionKey}
        className="min-w-0 space-y-1"
      >
        {items.length === 0 ? (
          <div className="sp-collection-hero-enter p-8 rounded-xl bg-[#111115] border border-zinc-800/80 text-center space-y-2">
            {variant === 'liked' ? (
              <ThumbsUp className="w-7 h-7 text-zinc-600 mx-auto" />
            ) : (
              <Clock className="w-7 h-7 text-zinc-600 mx-auto" />
            )}
            <div className="text-sm font-semibold text-zinc-200">
              {variant === 'liked'
                ? isVi
                  ? 'Chưa có video nào được thích'
                  : 'No liked videos yet'
                : isVi
                ? 'Danh sách Xem sau đang trống'
                : 'Watch later playlist is empty'}
            </div>
            <p className="text-xs text-zinc-500">
              {variant === 'liked'
                ? isVi
                  ? 'Nhấn nút Thích dưới khung phát video để lưu lại tại đây.'
                  : 'Press Like on any video to build your Liked Videos playlist.'
                : isVi
                ? 'Nhấn biểu tượng Đồng hồ (Xem sau) trên video bất kỳ để lưu.'
                : 'Click the Watch later button on any video to save it here.'}
            </p>
          </div>
        ) : (
          items.map((item, idx) => (
            <WatchScrollRevealCard
              key={`${variant}:${item.videoId}`}
              index={idx}
              testId="yt-playlist-reveal-card"
              initialVisibleCount={12}
            >
            <div
              style={computeStaggerRowStyle(idx, { baseDelayMs: 14, stepMs: 26, maxStaggeredItems: 12 })}
              className="sp-stagger-row p-2 rounded-xl hover:bg-zinc-900/80 flex items-center gap-2.5 transition group"
            >
              <span className="w-5 text-center text-[11px] font-mono text-zinc-500 tabular-nums shrink-0">
                {idx + 1}
              </span>

              <button
                type="button"
                onClick={() => (onPlayPlaylist ? onPlayPlaylist(items, idx) : onPlayItem(item))}
                className="w-28 sm:w-36 aspect-video rounded-lg bg-zinc-900 overflow-hidden relative shrink-0 cursor-pointer"
              >
                <img
                  src={upgradeYouTubeThumbnailUrl(item.cover, item.videoId)}
                  alt={item.title}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, item.videoId)}
                  onError={(e) => handleYouTubeThumbError(e.currentTarget, item.videoId)}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                />
                {item.duration > 0 && (
                  <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/85 text-[10px] font-mono text-white tabular-nums">
                    {formatPlayerTimecode(item.duration)}
                  </span>
                )}
              </button>

              <div className="min-w-0 flex-1 space-y-0.5">
                <button
                  type="button"
                  onClick={() => (onPlayPlaylist ? onPlayPlaylist(items, idx) : onPlayItem(item))}
                  className="text-left text-xs sm:text-[13px] font-semibold text-zinc-100 hover:text-white leading-snug cursor-pointer"
                >
                  <span className="line-clamp-2">{item.title}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onBrowseChannel(item.author)}
                  className="text-[11px] text-zinc-400 hover:text-white truncate block cursor-pointer"
                >
                  {item.author}
                </button>
              </div>

              <button
                type="button"
                onClick={() => onRemoveItem(item)}
                title={
                  variant === 'liked'
                    ? isVi
                      ? 'Bỏ thích'
                      : 'Unlike'
                    : isVi
                    ? 'Xóa khỏi Xem sau'
                    : 'Remove'
                }
                aria-label={isVi ? 'Xóa video' : 'Remove video'}
                className="p-1.5 rounded-full text-zinc-500 hover:text-red-400 hover:bg-zinc-800 shrink-0 cursor-pointer transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            </WatchScrollRevealCard>
          ))
        )}
      </div>
    </div>
  );
};

// ==================== 5. YOUTUBE SUBSCRIPTIONS ("KÊNH ĐĂNG KÝ") ====================

interface YouTubeSubscriptionsViewProps {
  lang: Lang;
  subscriptions: SyncedSubscriptionRecord[];
  onBrowseChannel: (target: string | YTChannelTarget) => void;
  onUnsubscribe: (ch: SyncedSubscriptionRecord) => void;
}

export const YouTubeSubscriptionsView: React.FC<YouTubeSubscriptionsViewProps> = ({
  lang,
  subscriptions,
  onBrowseChannel,
  onUnsubscribe,
}) => {
  const isVi = lang === 'vi';

  return (
    <div data-testid="yt-subscriptions-view" className="max-w-6xl mx-auto p-4 sm:p-6 space-y-5">
      <div>
        <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
          {isVi ? 'Kênh đã đăng ký' : 'Subscriptions'}
        </h2>
        <p className="text-xs text-zinc-400 mt-0.5">
          {isVi
            ? `${subscriptions.length} kênh đang theo dõi · Bấm vào kênh để xem toàn bộ video mới`
            : `${subscriptions.length} subscribed channels`}
        </p>
      </div>

      {subscriptions.length === 0 ? (
        <div className="p-10 rounded-xl bg-[#111115] border border-zinc-800/80 text-center space-y-2">
          <Users className="w-8 h-8 text-zinc-600 mx-auto" />
          <div className="text-sm font-semibold text-zinc-200">
            {isVi ? 'Bạn chưa đăng ký kênh YouTube nào' : 'No channel subscriptions yet'}
          </div>
          <p className="text-xs text-zinc-500">
            {isVi
              ? 'Bấm nút "Đăng ký" khi xem video hoặc tìm kiếm kênh (vd: Chú Ba Duy, MixiGaming, Phê Phim) để theo dõi.'
              : 'Click Subscribe on any channel while watching or searching to follow it here.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {subscriptions.map((ch, idx) => (
            <WatchScrollRevealCard
              key={ch.channelId}
              index={idx}
              testId="yt-sub-reveal-card"
              initialVisibleCount={6}
            >
            <div
              className="p-4 rounded-xl bg-[#111115] hover:bg-[#17171d] border border-zinc-800/90 flex items-center justify-between gap-3 transition"
            >
              <button
                type="button"
                onClick={() =>
                  onBrowseChannel({
                    id: ch.channelId?.startsWith('UC') ? ch.channelId : undefined,
                    handle: ch.handle,
                    name: ch.name,
                    avatar: ch.avatar,
                  })
                }
                className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
              >
                <div className="w-12 h-12 rounded-full bg-zinc-800 border border-zinc-700 overflow-hidden shrink-0 flex items-center justify-center text-sm font-bold text-white">
                  {ch.avatar ? (
                    <img
                      src={ch.avatar}
                      alt={ch.name}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    ch.name.slice(0, 1).toUpperCase()
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate flex items-center gap-1">
                    <span className="truncate">{ch.name}</span>
                    {ch.verified && <CheckCircle2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />}
                  </div>
                  <div className="text-[11px] font-mono text-zinc-400 truncate">
                    {ch.subscriberText || ch.handle || 'YouTube'}
                  </div>
                </div>
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onBrowseChannel({
                      id: ch.channelId?.startsWith('UC') ? ch.channelId : undefined,
                      handle: ch.handle,
                      name: ch.name,
                      avatar: ch.avatar,
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-[11px] font-semibold cursor-pointer transition"
                >
                  {isVi ? 'Xem kênh' : 'Channel'}
                </button>
                <button
                  type="button"
                  onClick={() => onUnsubscribe(ch)}
                  title={isVi ? 'Hủy đăng ký' : 'Unsubscribe'}
                  aria-label={isVi ? 'Hủy đăng ký' : 'Unsubscribe'}
                  className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-red-400 cursor-pointer transition"
                >
                  <BellOff className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            </WatchScrollRevealCard>
          ))}
        </div>
      )}
    </div>
  );
};
