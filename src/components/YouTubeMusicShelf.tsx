import React, { useState } from 'react';
import {
  BookmarkCheck,
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Disc3,
  ListMusic,
  ListPlus,
  MoreVertical,
  Play,
  Plus,
  RefreshCw,
  Users,
} from 'lucide-react';
import type { Lang } from '../i18n';
import {
  upgradeYouTubeThumbnailUrl,
  handleYouTubeThumbLoad,
  handleYouTubeThumbError,
  type YTChannelTarget,
  type YTVideoResult,
} from '../utils/youtubeHiFiLogic';
import {
  formatMusicDateBadge,
  type CommunityMusicMix,
  type DailyMusicDiscoveryCard,
  type MusicAlbum2026,
  type QuickSingleItem,
} from '../utils/youtubeMusicShelfLogic';
import {
  computePlaylistCoverGrid,
  computePlaylistTotalDuration,
  formatPlaylistTotalDuration,
  type SavedMusicPlaylist,
} from '../utils/youtubeMusicPlaylists';
import { YouTubeFloatingMenu } from './YouTubeFloatingMenu';
import {
  computeCollectionTransitionKey,
  computeStaggerRowStyle,
} from '../utils/staggerListMotion';
import {
  useMusicDepthCarousel,
  MusicCarouselPagination,
} from './MusicDepthCarousel';
import { AnimatedActionIcon, useIconPulseMap } from './AnimatedActionIcon';

interface YouTubeMusicShelfProps {
  lang: Lang;
  mixes: CommunityMusicMix[];
  loading: boolean;
  dateKey?: string;
  isVideoInWatchLater: (videoId: string) => boolean;
  isTrackInSavedPlaylist?: (videoId: string) => boolean;
  onPlayMix: (mix: CommunityMusicMix, startTrackIndex?: number) => void;
  onToggleWatchLater: (video: YTVideoResult) => void;
  onAddToQueue?: (video: YTVideoResult) => void;
  onSaveTrackToPlaylist?: (video: YTVideoResult) => void;
  onSaveMixToPlaylist?: (mix: CommunityMusicMix) => void;
  onRefreshDailyMusic?: () => void;
  onBrowseChannel: (target: string | YTChannelTarget) => void;
  onOpenMusicCategory?: () => void;
}

const YouTubeMusicDiscIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="10.5" fill="#1ED760" />
    <circle cx="12" cy="12" r="6.5" stroke="rgba(10,10,12,0.72)" strokeWidth="1.35" />
    <path d="M10.2 8.7L15.6 12L10.2 15.3V8.7Z" fill="#0B0B0E" />
  </svg>
);

function resolveCrispHdMusicArt(videoId: string, fallbackUrl: string): string {
  return upgradeYouTubeThumbnailUrl(fallbackUrl, videoId);
}

// ==================== 1. TRENDING MIXES SHELF (SPOTIFY × EDITORIAL CARDS) ====================

export const YouTubeMusicShelf: React.FC<YouTubeMusicShelfProps> = ({
  lang,
  mixes,
  loading,
  dateKey,
  isVideoInWatchLater,
  isTrackInSavedPlaylist,
  onPlayMix,
  onToggleWatchLater,
  onAddToQueue,
  onSaveTrackToPlaylist,
  onSaveMixToPlaylist,
  onRefreshDailyMusic,
  onBrowseChannel,
  onOpenMusicCategory,
}) => {
  const isVi = lang === 'vi';
  const [shelfPulses, pulseShelfIcon] = useIconPulseMap();
  const carousel = useMusicDepthCarousel({
    itemCount: mixes.length,
    preset: 'playlist',
    resetKey: `${dateKey || ''}:${mixes.map((m) => m.id).join(',')}`,
  });
  const [openTrackMenu, setOpenTrackMenu] = useState<{
    key: string;
    anchorEl: HTMLElement;
    mix: CommunityMusicMix;
    trackIdx: number;
    video: YTVideoResult;
  } | null>(null);

  if (!loading && mixes.length === 0) {
    return null;
  }

  const formattedDate = dateKey ? formatMusicDateBadge(dateKey, isVi) : '';

  return (
    <section
      data-testid="yt-music-community-shelf"
      className="px-3.5 sm:px-0 pt-2 pb-1 sm:py-1.5 space-y-4 min-w-0"
    >
      {/* Editorial Section Header */}
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 text-[11.5px] font-medium text-zinc-400">
            <YouTubeMusicDiscIcon className="w-[17px] h-[17px] shrink-0" />
            <span className="text-zinc-300">YouTube Music</span>
            {formattedDate && (
              <>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span className="truncate font-mono text-[11px] tabular-nums text-zinc-400">
                  {isVi ? `Cập nhật ${formattedDate}` : `Updated ${formattedDate}`}
                </span>
              </>
            )}
          </div>
          <h2 className="text-[20px] sm:text-[22px] font-bold text-white tracking-[-0.025em] leading-[1.2] truncate">
            {isVi ? 'Nhạc thịnh hành hôm nay' : 'Trending music today'}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onRefreshDailyMusic && (
            <button
              type="button"
              data-testid="yt-trending-music-refresh-btn"
              disabled={loading}
              onClick={() => {
                pulseShelfIcon('trending-refresh');
                onRefreshDailyMusic();
              }}
              title={isVi ? 'Đổi danh sách thịnh hành mới' : 'Rotate trending playlists'}
              aria-label={isVi ? 'Đổi danh sách thịnh hành mới' : 'Rotate trending playlists'}
              className="h-8 px-2.5 sm:px-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-medium text-zinc-200 hover:text-white inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <AnimatedActionIcon kind="refresh" pulseKey={shelfPulses['trending-refresh']} compact>
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </AnimatedActionIcon>
              <span className="hidden sm:inline">{isVi ? 'Đổi list' : 'Refresh'}</span>
            </button>
          )}

          {onOpenMusicCategory && (
            <button
              type="button"
              data-testid="yt-music-shelf-view-all"
              onClick={onOpenMusicCategory}
              className="h-8 px-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-medium text-zinc-200 hover:text-white inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
            >
              <span>{isVi ? 'Âm nhạc' : 'Music'}</span>
              <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
            </button>
          )}

          <div className="hidden sm:flex items-center gap-1 ml-0.5">
            <button
              type="button"
              data-testid="yt-music-shelf-prev"
              disabled={!carousel.scrollEdges.canLeft && carousel.activeIndex <= 0}
              onClick={carousel.stepPrev}
              aria-label={isVi ? 'Cuộn trái danh sách nhạc' : 'Scroll music playlists left'}
              className="w-8 h-8 rounded-full bg-white/[0.05] hover:bg-white/[0.13] border border-white/[0.08] text-zinc-200 hover:text-white disabled:opacity-25 disabled:pointer-events-none flex items-center justify-center transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="yt-music-shelf-next"
              disabled={!carousel.scrollEdges.canRight && carousel.activeIndex >= mixes.length - 1}
              onClick={carousel.stepNext}
              aria-label={isVi ? 'Cuộn phải danh sách nhạc' : 'Scroll music playlists right'}
              className="w-8 h-8 rounded-full bg-white/[0.05] hover:bg-white/[0.13] border border-white/[0.08] text-zinc-200 hover:text-white disabled:opacity-25 disabled:pointer-events-none flex items-center justify-center transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Depth-Focus Horizontal Carousel Rail */}
      <div className="relative">
        {carousel.scrollEdges.canLeft && (
          <div
            aria-hidden="true"
            className="hidden sm:block pointer-events-none absolute left-0 top-0 bottom-0 w-10 z-30 bg-gradient-to-r from-[#0f0f0f]/85 via-[#0f0f0f]/30 to-transparent"
          />
        )}
        {carousel.scrollEdges.canRight && (
          <div
            aria-hidden="true"
            className="hidden sm:block pointer-events-none absolute right-0 top-0 bottom-0 w-10 z-30 bg-gradient-to-l from-[#0f0f0f]/85 via-[#0f0f0f]/30 to-transparent"
          />
        )}

        <div
          ref={carousel.railRef}
          data-testid="yt-music-shelf-rail"
          data-depth-carousel="true"
          {...carousel.railPointerHandlers}
          className={`flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory sm:snap-none py-3.5 sm:py-4 -my-2 -mx-3.5 px-[9vw] sm:mx-0 sm:px-3 select-none ${
            carousel.isDragging ? 'cursor-grabbing' : 'sm:cursor-grab'
          }`}
        >
          {loading && mixes.length === 0
            ? Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={`music-skel-${idx}`}
                  className="w-[82vw] max-w-[348px] sm:w-[366px] xl:w-[388px] shrink-0 snap-center sm:snap-start rounded-2xl bg-[#131317] border border-white/[0.07] p-4 space-y-4 animate-pulse"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-[76px] h-[76px] rounded-xl bg-zinc-800/80 shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4.5 bg-zinc-800 rounded w-4/5" />
                      <div className="h-3 bg-zinc-800/70 rounded w-3/5" />
                    </div>
                    <div className="w-10 h-10 rounded-full bg-zinc-800 shrink-0" />
                  </div>
                  <div className="space-y-2.5 pt-2 border-t border-white/[0.06]">
                    {Array.from({ length: 3 }).map((__, rIdx) => (
                      <div key={rIdx} className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-zinc-800 shrink-0" />
                        <div className="flex-1 space-y-1.5">
                          <div className="h-3.5 bg-zinc-800 rounded w-4/5" />
                          <div className="h-3 bg-zinc-800/70 rounded w-3/5" />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            : mixes.map((mix, mixIdx) => {
                const visibleTracks = mix.tracks.slice(0, 3);
                const ambientCover = mix.coverGrid[0] || '';
                const ambientVid = mix.tracks[0]?.video.id || '';
                const mixKey = computeCollectionTransitionKey('shelf', mix.id, dateKey);

                return (
                  <div
                    key={mixKey}
                    ref={carousel.bindSlotRef(mixIdx)}
                    style={computeStaggerRowStyle(mixIdx, { baseDelayMs: 10, stepMs: 40, maxStaggeredItems: 6 })}
                    className="sp-card-stagger relative w-[82vw] max-w-[348px] sm:w-[366px] xl:w-[388px] shrink-0 snap-center sm:snap-start"
                  >
                    <article
                      ref={carousel.bindInnerRef(mixIdx)}
                      data-testid="yt-music-mix-card"
                      className="music-depth-card group/card relative h-full rounded-2xl bg-[#131317] hover:bg-[#17171d] border border-white/[0.08] overflow-hidden flex flex-col"
                    >
                  {/* Soft Clipped Ambient Cover Wash */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-[142px] overflow-hidden select-none"
                  >
                    {ambientCover && (
                      <img
                        src={resolveCrispHdMusicArt(ambientVid, ambientCover)}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(e) => handleYouTubeThumbError(e.currentTarget, ambientVid)}
                        className="w-full h-full object-cover scale-[1.7] blur-[40px] saturate-[1.3] brightness-[0.42] opacity-65 transition-opacity duration-500 group-hover/card:opacity-80"
                      />
                    )}
                    <div
                      className="absolute inset-0"
                      style={{
                        background: `linear-gradient(180deg, ${mix.accentTint} 0%, rgba(19, 19, 23, 0.88) 72%, rgba(19, 19, 23, 1) 100%)`,
                      }}
                    />
                  </div>

                  {/* Card Inner */}
                  <div className="relative z-10 p-4 flex flex-col flex-1">
                    {/* Horizontal Spotify Mix Header: 2x2 Collage + Title/Meta + Save + Emerald Play FAB */}
                    <div className="flex items-center gap-3.5 min-w-0">
                      <button
                        type="button"
                        data-testid={`yt-music-mix-collage-${mix.id}`}
                        onClick={() => onPlayMix(mix, 0)}
                        aria-label={isVi ? `Phát danh sách ${mix.title}` : `Play playlist ${mix.title}`}
                        className="relative w-[76px] h-[76px] sm:w-[82px] sm:h-[82px] rounded-xl overflow-hidden grid grid-cols-2 grid-rows-2 bg-zinc-900 shadow-[0_12px_26px_rgba(0,0,0,0.55)] ring-1 ring-white/[0.12] cursor-pointer group/collage shrink-0"
                      >
                        {mix.coverGrid.slice(0, 4).map((thumb, idx) => {
                          const fallbackId = mix.tracks[idx % mix.tracks.length]?.video.id || '';
                          const hdThumb = upgradeYouTubeThumbnailUrl(thumb, fallbackId);
                          return (
                            <div key={`${mix.id}-c-${idx}`} className="w-full h-full overflow-hidden bg-zinc-900">
                              <img
                                src={hdThumb}
                                alt=""
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, fallbackId)}
                                onError={(e) => handleYouTubeThumbError(e.currentTarget, fallbackId)}
                                className="w-full h-full object-cover scale-[1.03] group-hover/collage:scale-[1.1] data-[letterboxed=true]:scale-[1.36] data-[letterboxed=true]:group-hover/collage:scale-[1.44] transition-transform duration-300 ease-out"
                              />
                            </div>
                          );
                        })}
                        <div className="absolute inset-0 bg-black/0 group-hover/collage:bg-black/20 transition-colors duration-200" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onPlayMix(mix, 0)}
                        className="min-w-0 flex-1 text-left cursor-pointer group/title"
                      >
                        <h3 className="text-[16px] sm:text-[17px] font-bold text-white leading-snug tracking-[-0.02em] line-clamp-2">
                          {mix.title}
                        </h3>
                        <p className="text-[12px] text-zinc-300/80 truncate tabular-nums mt-1">
                          {mix.metaLine}
                        </p>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {onSaveMixToPlaylist && (
                          <button
                            type="button"
                            data-testid={`yt-music-mix-save-${mix.id}`}
                            onClick={() => {
                              pulseShelfIcon(`save-${mix.id}`);
                              onSaveMixToPlaylist(mix);
                            }}
                            title={isVi ? 'Lưu danh sách nhạc này' : 'Save playlist'}
                            aria-label={isVi ? `Lưu danh sách ${mix.title}` : `Save ${mix.title}`}
                            className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.16] text-zinc-300 hover:text-white border border-white/[0.09] flex items-center justify-center transition duration-150 cursor-pointer"
                          >
                            <AnimatedActionIcon
                              kind="bookmark"
                              pulseKey={shelfPulses[`save-${mix.id}`]}
                              tone="emerald"
                              compact
                            >
                              <BookmarkPlus className="w-3.5 h-3.5" />
                            </AnimatedActionIcon>
                          </button>
                        )}
                        <button
                          type="button"
                          data-testid={`yt-music-mix-play-${mix.id}`}
                          onClick={() => onPlayMix(mix, 0)}
                          title={isVi ? `Phát tất cả (${mix.tracks.length} bài)` : `Play all (${mix.tracks.length} tracks)`}
                          aria-label={isVi ? `Phát tất cả ${mix.title}` : `Play all ${mix.title}`}
                          className="sp-play-fab w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-black flex items-center justify-center shadow-[0_8px_22px_rgba(30,215,96,0.28)] hover:scale-[1.06] active:scale-95 cursor-pointer"
                        >
                          <AnimatedActionIcon kind="play" compact>
                            <Play className="w-[18px] h-[18px] fill-current ml-0.5" />
                          </AnimatedActionIcon>
                        </button>
                      </div>
                    </div>

                    {/* Tracklist Preview with Number -> Play Swap */}
                    <div className="mt-3.5 pt-3 border-t border-white/[0.06] space-y-0.5">
                      {visibleTracks.map((track, trackIdx) => {
                        const v = track.video;
                        const menuKey = `${mix.id}:${v.id}`;
                        const isMenuOpen = openTrackMenu?.key === menuKey;

                        return (
                          <div
                            key={`${mixKey}:${v.id}`}
                            data-testid="yt-music-mix-track-row"
                            style={computeStaggerRowStyle(trackIdx, { baseDelayMs: 40 + mixIdx * 24, stepMs: 26, maxStaggeredItems: 4 })}
                            className="sp-stagger-row relative flex items-center gap-2 px-1.5 py-1.5 -mx-1.5 rounded-xl hover:bg-white/[0.07] transition-colors duration-150 group/row"
                          >
                            <button
                              type="button"
                              onClick={() => onPlayMix(mix, trackIdx)}
                              className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              {/* Track Number that morphs smoothly into Play icon on hover */}
                              <span className="relative w-5 h-5 flex items-center justify-center shrink-0">
                                <span className="text-[11px] font-mono text-zinc-500 tabular-nums transition-opacity duration-150 sm:group-hover/row:opacity-0">
                                  {String(trackIdx + 1).padStart(2, '0')}
                                </span>
                                <Play className="hidden sm:block absolute w-3.5 h-3.5 text-[#1ed760] fill-[#1ed760] opacity-0 scale-75 group-hover/row:opacity-100 group-hover/row:scale-100 transition-all duration-150 ml-0.5" />
                              </span>

                              {/* 40x40 Square Artwork */}
                              <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-zinc-900 shrink-0 ring-1 ring-white/[0.08]">
                                <img
                                  src={upgradeYouTubeThumbnailUrl(v.cover, v.id, { isLive: v.isLive })}
                                  alt={v.title}
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                  onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, v.id)}
                                  onError={(e) => handleYouTubeThumbError(e.currentTarget, v.id)}
                                  className="w-full h-full object-cover scale-[1.03] data-[letterboxed=true]:scale-[1.36]"
                                />
                              </div>

                              {/* Track Title & Artist · Views */}
                              <div className="min-w-0 flex-1">
                                <div className="text-[13px] font-semibold text-zinc-100 group-hover/row:text-white truncate leading-snug">
                                  {v.title}
                                </div>
                                <div className="text-[11.5px] text-zinc-400 truncate tabular-nums leading-snug mt-0.5">
                                  {track.subtitle}
                                </div>
                              </div>
                            </button>

                            <div className="relative shrink-0">
                              <button
                                type="button"
                                data-testid="yt-music-track-more-btn"
                                aria-haspopup="menu"
                                aria-expanded={isMenuOpen}
                                aria-label={isVi ? 'Tùy chọn bài hát' : 'Track options'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const btn = e.currentTarget;
                                  setOpenTrackMenu((prev) =>
                                    prev?.key === menuKey
                                      ? null
                                      : { key: menuKey, anchorEl: btn, mix, trackIdx, video: v }
                                  );
                                }}
                                className={`w-7 h-7 rounded-full flex items-center justify-center transition cursor-pointer ${
                                  isMenuOpen
                                    ? 'bg-white/[0.15] text-white'
                                    : 'text-zinc-500 hover:text-white hover:bg-white/[0.1]'
                                }`}
                              >
                                <MoreVertical className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    </div>
                  </article>
                </div>
              );
            })}
        </div>
      </div>

      {carousel.isScrollable && mixes.length > 1 && (
        <MusicCarouselPagination
          count={mixes.length}
          activeIndex={carousel.activeIndex}
          onSelect={carousel.scrollToIndex}
          ariaLabel={isVi ? 'Chọn danh sách nhạc thịnh hành' : 'Select trending playlist'}
          testId="yt-music-shelf-dots"
        />
      )}

      {/* Portal-rendered Track 3-Dot Menu */}
      <YouTubeFloatingMenu
        open={Boolean(openTrackMenu)}
        anchorEl={openTrackMenu?.anchorEl || null}
        onClose={() => setOpenTrackMenu(null)}
        testId="yt-music-track-menu"
        ariaLabel={isVi ? 'Tùy chọn bài hát' : 'Track options'}
        className="w-60 rounded-xl bg-[#18181d]/98 backdrop-blur-xl border border-white/[0.11] shadow-[0_18px_48px_rgba(0,0,0,0.78)] py-1.5 text-[12.5px] text-zinc-100"
      >
        {openTrackMenu && (
          <>
            <button
              type="button"
              onClick={() => {
                const { mix: m, trackIdx: idx } = openTrackMenu;
                setOpenTrackMenu(null);
                onPlayMix(m, idx);
              }}
              className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/[0.08] text-left transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 text-[#1ed760] shrink-0" />
              <span>{isVi ? 'Phát ngay trong hàng đợi' : 'Play in mix queue'}</span>
            </button>
            {onSaveTrackToPlaylist && (
              <button
                type="button"
                data-testid="yt-music-track-save-playlist-action"
                onClick={() => {
                  const vid = openTrackMenu.video;
                  setOpenTrackMenu(null);
                  onSaveTrackToPlaylist(vid);
                }}
                className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/[0.08] text-left transition-colors cursor-pointer"
              >
                {isTrackInSavedPlaylist?.(openTrackMenu.video.id) ? (
                  <BookmarkCheck className="w-3.5 h-3.5 text-[#1ed760] shrink-0" />
                ) : (
                  <BookmarkPlus className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
                )}
                <span>{isVi ? 'Lưu vào danh sách nhạc' : 'Save to music playlist'}</span>
              </button>
            )}
            {onAddToQueue && (
              <button
                type="button"
                onClick={() => {
                  const vid = openTrackMenu.video;
                  setOpenTrackMenu(null);
                  onAddToQueue(vid);
                }}
                className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/[0.08] text-left transition-colors cursor-pointer"
              >
                <ListPlus className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
                <span>{isVi ? 'Thêm vào danh sách chờ' : 'Add to queue'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const vid = openTrackMenu.video;
                setOpenTrackMenu(null);
                onToggleWatchLater(vid);
              }}
              className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/[0.08] text-left transition-colors cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
              <span>
                {isVideoInWatchLater(openTrackMenu.video.id)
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
                const vid = openTrackMenu.video;
                setOpenTrackMenu(null);
                onBrowseChannel({
                  id: vid.authorId,
                  handle: vid.authorHandle,
                  name: vid.author,
                  avatar: vid.authorAvatar,
                });
              }}
              className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/[0.08] text-left transition-colors cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
              <span className="truncate">
                {isVi ? `Xem kênh ${openTrackMenu.video.author}` : `Go to ${openTrackMenu.video.author}`}
              </span>
            </button>
          </>
        )}
      </YouTubeFloatingMenu>
    </section>
  );
};

// ==================== 2. DAILY MUSIC DISCOVERY SHELF ("NHẠC MỚI MỖI NGÀY") ====================

interface YouTubeDailyMusicShelfProps {
  lang: Lang;
  cards: DailyMusicDiscoveryCard[];
  loading?: boolean;
  dateKey?: string;
  isTrackInSavedPlaylist?: (videoId: string) => boolean;
  onPlayDailyQueue: (cards: DailyMusicDiscoveryCard[], startIndex?: number) => void;
  onAddToQueue?: (video: YTVideoResult) => void;
  onSaveTrackToPlaylist?: (video: YTVideoResult) => void;
  onOpenCuratePlaylist?: () => void;
  onRefreshDailyMusic?: () => void;
}

export const YouTubeDailyMusicShelf: React.FC<YouTubeDailyMusicShelfProps> = ({
  lang,
  cards,
  loading = false,
  dateKey,
  isTrackInSavedPlaylist,
  onPlayDailyQueue,
  onAddToQueue,
  onSaveTrackToPlaylist,
  onOpenCuratePlaylist,
  onRefreshDailyMusic,
}) => {
  const isVi = lang === 'vi';
  const [musicPulses, pulseMusicIcon] = useIconPulseMap();
  const carousel = useMusicDepthCarousel({
    itemCount: cards.length,
    preset: 'spotlight',
    resetKey: `${dateKey || ''}:${cards.map((c) => c.id).join(',')}`,
  });

  if (!loading && cards.length === 0) {
    return null;
  }

  const formattedDate = dateKey ? formatMusicDateBadge(dateKey, isVi) : '';
  const activeAmbientArt = cards[carousel.activeIndex]?.artworkUrl || cards[0]?.artworkUrl || '';
  const activeAmbientVid = cards[carousel.activeIndex]?.video.id || cards[0]?.video.id || '';

  return (
    <section
      data-testid="yt-daily-music-shelf"
      className="px-3.5 sm:px-0 pt-2 pb-1 sm:py-1.5 space-y-4 min-w-0"
    >
      {/* Header */}
      <div className="flex items-end justify-between gap-2 sm:gap-3">
        <div className="min-w-0 space-y-1">
          {formattedDate && (
            <div className="text-[11.5px] text-zinc-400 font-mono tabular-nums truncate">
              <span className="sm:hidden">YouTube Music · {formattedDate}</span>
              <span className="hidden sm:inline">
                YouTube Music · {isVi ? `Đổi mới mỗi ngày · ${formattedDate}` : `Daily refresh · ${formattedDate}`}
              </span>
            </div>
          )}
          <h2 className="text-[18px] sm:text-[23px] font-bold text-white tracking-[-0.025em] leading-tight truncate">
            {isVi ? 'Nhạc mới mỗi ngày' : 'Daily music discovery'}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenCuratePlaylist && (
            <button
              type="button"
              data-testid="yt-daily-music-curate-btn"
              onClick={onOpenCuratePlaylist}
              className="w-7 h-7 sm:w-auto sm:h-8 sm:px-3 rounded-full bg-white/[0.06] hover:bg-white/[0.13] border border-white/[0.09] text-xs font-medium text-zinc-100 inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isVi ? 'Chọn bài hay' : 'Save picks'}</span>
            </button>
          )}

          {onRefreshDailyMusic && (
            <button
              type="button"
              data-testid="yt-daily-music-refresh-btn"
              disabled={loading}
              onClick={() => {
                pulseMusicIcon('refresh');
                onRefreshDailyMusic();
              }}
              title={isVi ? 'Đổi danh sách hôm nay' : 'Refresh today’s picks'}
              aria-label={isVi ? 'Đổi danh sách hôm nay' : 'Refresh today’s picks'}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.08] text-zinc-200 hover:text-white flex items-center justify-center transition cursor-pointer disabled:opacity-50"
            >
              <AnimatedActionIcon kind="refresh" pulseKey={musicPulses.refresh} compact>
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </AnimatedActionIcon>
            </button>
          )}

          {cards.length > 0 && (
            <button
              type="button"
              data-testid="yt-daily-music-play-all"
              onClick={() => onPlayDailyQueue(cards, 0)}
              className="h-7 sm:h-8 px-2.5 sm:px-3.5 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-black text-[11.5px] sm:text-[12px] font-bold inline-flex items-center gap-1.5 transition duration-150 active:scale-95 cursor-pointer whitespace-nowrap shadow-[0_6px_18px_rgba(30,215,96,0.22)]"
            >
              <AnimatedActionIcon kind="play" compact>
                <Play className="w-3 h-3 fill-current" />
              </AnimatedActionIcon>
              <span>{isVi ? 'Phát tất cả' : 'Play all'}</span>
            </button>
          )}

          <div className="hidden sm:flex items-center gap-1 ml-0.5">
            <button
              type="button"
              data-testid="yt-daily-music-prev"
              disabled={!carousel.scrollEdges.canLeft && carousel.activeIndex <= 0}
              onClick={carousel.stepPrev}
              aria-label={isVi ? 'Cuộn trái nhạc mới mỗi ngày' : 'Scroll daily music left'}
              className="w-8 h-8 rounded-full bg-white/[0.05] hover:bg-white/[0.13] border border-white/[0.08] text-zinc-200 hover:text-white disabled:opacity-25 disabled:pointer-events-none flex items-center justify-center transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="yt-daily-music-next"
              disabled={!carousel.scrollEdges.canRight && carousel.activeIndex >= cards.length - 1}
              onClick={carousel.stepNext}
              aria-label={isVi ? 'Cuộn phải nhạc mới mỗi ngày' : 'Scroll daily music right'}
              className="w-8 h-8 rounded-full bg-white/[0.05] hover:bg-white/[0.13] border border-white/[0.08] text-zinc-200 hover:text-white disabled:opacity-25 disabled:pointer-events-none flex items-center justify-center transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Depth-Focus Coverflow Stage with Smooth Crossfading Active Track Ambient Aura */}
      <div className="relative">
        {activeAmbientArt && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-x-4 inset-y-0 overflow-hidden rounded-3xl select-none z-0"
          >
            <img
              key={`daily-aura-${activeAmbientVid}`}
              src={resolveCrispHdMusicArt(activeAmbientVid, activeAmbientArt)}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={(e) => handleYouTubeThumbError(e.currentTarget, activeAmbientVid)}
              className="sp-ambient-wash-fade w-full h-full object-cover scale-[1.55] blur-[46px] saturate-[1.4] brightness-[0.42]"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0f0f0f] via-transparent to-[#0f0f0f]" />
            <div className="absolute inset-0 bg-gradient-to-b from-[#0f0f0f]/80 via-transparent to-[#0f0f0f]" />
          </div>
        )}

        {carousel.scrollEdges.canLeft && (
          <div
            aria-hidden="true"
            className="hidden sm:block pointer-events-none absolute left-0 top-0 bottom-0 w-10 z-30 bg-gradient-to-r from-[#0f0f0f]/85 via-[#0f0f0f]/30 to-transparent"
          />
        )}
        {carousel.scrollEdges.canRight && (
          <div
            aria-hidden="true"
            className="hidden sm:block pointer-events-none absolute right-0 top-0 bottom-0 w-10 z-30 bg-gradient-to-l from-[#0f0f0f]/85 via-[#0f0f0f]/30 to-transparent"
          />
        )}

        <div
          ref={carousel.railRef}
          data-testid="yt-daily-music-rail"
          data-depth-carousel="true"
          {...carousel.railPointerHandlers}
          className={`relative z-10 flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory sm:snap-none py-4 sm:py-5 -my-2 -mx-3.5 px-[13vw] sm:mx-0 sm:px-3 select-none ${
            carousel.isDragging ? 'cursor-grabbing' : 'sm:cursor-grab'
          }`}
        >
          {loading && cards.length === 0
            ? Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={`daily-skel-${idx}`}
                  className="w-[74vw] max-w-[292px] sm:w-[290px] xl:w-[310px] aspect-[4/4.2] shrink-0 snap-center sm:snap-start rounded-2xl bg-[#141418] border border-white/[0.07] animate-pulse"
                />
              ))
            : cards.map((card, idx) => {
                const saved = isTrackInSavedPlaylist?.(card.video.id) || false;
                const cardKey = computeCollectionTransitionKey('shelf', card.id, dateKey);
                return (
                  <div
                    key={cardKey}
                    ref={carousel.bindSlotRef(idx)}
                    style={computeStaggerRowStyle(idx, { baseDelayMs: 10, stepMs: 36, maxStaggeredItems: 8 })}
                    className="sp-card-stagger relative w-[74vw] max-w-[292px] sm:w-[290px] xl:w-[310px] aspect-[4/4.2] shrink-0 snap-center sm:snap-start"
                  >
                    <article
                      ref={carousel.bindInnerRef(idx)}
                      data-testid="yt-daily-music-card"
                      className="music-depth-card group/daily relative w-full h-full rounded-2xl overflow-hidden bg-[#121216] border border-white/[0.09] select-none"
                    >
                      <button
                        type="button"
                        onClick={() => onPlayDailyQueue(cards, idx)}
                        aria-label={`${card.displayTitle} - ${card.artistLabel}`}
                        className="relative w-full h-full block text-left cursor-pointer"
                      >
                        <img
                          src={resolveCrispHdMusicArt(card.video.id, card.artworkUrl)}
                          alt={card.displayTitle}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, card.video.id)}
                          onError={(e) => handleYouTubeThumbError(e.currentTarget, card.video.id)}
                          className="w-full h-full object-cover scale-[1.03] group-hover/daily:scale-[1.08] data-[letterboxed=true]:scale-[1.34] data-[letterboxed=true]:group-hover/daily:scale-[1.42] transition-transform duration-500 ease-out"
                        />

                        {/* Multi-stop Editorial Scrims */}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 top-0 h-[44%] bg-gradient-to-b from-black/82 via-black/38 to-transparent"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-[48%] bg-gradient-to-t from-black/92 via-black/52 to-transparent"
                        />

                        {/* Top Track Headline */}
                        <div className="absolute inset-x-0 top-0 p-4 pr-[88px]">
                          <h3 className="text-[17px] sm:text-[18px] font-bold text-white leading-snug tracking-[-0.02em] line-clamp-1 drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]">
                            {card.displayTitle}
                          </h3>
                          <p className="text-[12.5px] font-medium text-white/80 truncate tabular-nums mt-0.5 drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]">
                            {card.metaLine}
                          </p>
                        </div>

                        {/* Bottom Editorial Caption + Focus-Blooming Emerald Play FAB */}
                        <div className="absolute inset-x-0 bottom-0 p-4 flex items-end justify-between gap-3">
                          <p className="text-[12.5px] font-medium text-white/90 leading-snug line-clamp-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.82)]">
                            {card.reasonCaption}
                          </p>
                          <span
                            aria-hidden="true"
                            className="sp-play-fab music-depth-fab w-11 h-11 rounded-full bg-[#1ed760] text-black flex items-center justify-center shrink-0 shadow-[0_10px_24px_rgba(0,0,0,0.55)] opacity-0 translate-y-2 scale-90 group-hover/daily:opacity-100 group-hover/daily:translate-y-0 group-hover/daily:scale-100"
                          >
                            <Play className="w-[18px] h-[18px] fill-current ml-0.5" />
                          </span>
                        </div>
                      </button>

                      {/* Top-Right Quick Actions */}
                      <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
                        {onSaveTrackToPlaylist && (
                          <button
                            type="button"
                            data-testid={`yt-daily-music-save-${card.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              pulseMusicIcon(`save-${card.id}`);
                              onSaveTrackToPlaylist(card.video);
                            }}
                            title={isVi ? 'Lưu vào danh sách nhạc' : 'Save to music playlist'}
                            aria-label={isVi ? `Lưu ${card.displayTitle}` : `Save ${card.displayTitle}`}
                            className={`w-8 h-8 rounded-full border backdrop-blur-md flex items-center justify-center transition duration-150 active:scale-92 cursor-pointer ${
                              saved
                                ? 'bg-[#1ed760] text-black border-[#1ed760]'
                                : 'bg-black/55 hover:bg-black/80 border-white/15 text-white/90 hover:text-white'
                            }`}
                          >
                            <AnimatedActionIcon
                              kind="bookmark"
                              active={saved}
                              pulseKey={musicPulses[`save-${card.id}`]}
                              tone="emerald"
                              compact
                            >
                              {saved ? (
                                <BookmarkCheck className="w-4 h-4" />
                              ) : (
                                <BookmarkPlus className="w-4 h-4" />
                              )}
                            </AnimatedActionIcon>
                          </button>
                        )}
                        {onAddToQueue && (
                          <button
                            type="button"
                            data-testid={`yt-daily-music-queue-add-${card.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              pulseMusicIcon(`queue-${card.id}`);
                              onAddToQueue(card.video);
                            }}
                            title={isVi ? 'Thêm vào danh sách chờ' : 'Add to queue'}
                            aria-label={isVi ? `Thêm ${card.displayTitle} vào danh sách chờ` : `Add ${card.displayTitle} to queue`}
                            className="w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 backdrop-blur-md text-white/90 hover:text-white flex items-center justify-center transition duration-150 active:scale-92 cursor-pointer"
                          >
                            <AnimatedActionIcon
                              kind="queue"
                              pulseKey={musicPulses[`queue-${card.id}`]}
                              tone="emerald"
                              compact
                            >
                              <ListPlus className="w-4 h-4" />
                            </AnimatedActionIcon>
                          </button>
                        )}
                      </div>
                    </article>
                  </div>
                );
              })}
        </div>
      </div>

      {carousel.isScrollable && cards.length > 1 && (
        <MusicCarouselPagination
          count={cards.length}
          activeIndex={carousel.activeIndex}
          onSelect={carousel.scrollToIndex}
          ariaLabel={isVi ? 'Chọn bài nhạc nổi bật hôm nay' : 'Select daily music track'}
          testId="yt-daily-music-dots"
        />
      )}
    </section>
  );
};

// ==================== 3. ALBUM MỚI 2026 SHOWCASE SHELF (SPOTIFY FRAMED CARDS) ====================

interface YouTubeMusicAlbums2026ShelfProps {
  lang: Lang;
  albums: MusicAlbum2026[];
  loading?: boolean;
  onOpenAlbum: (album: MusicAlbum2026) => void;
  onPlayAlbum: (album: MusicAlbum2026, startIndex?: number) => void;
  onSaveAlbumToPlaylist?: (album: MusicAlbum2026) => void;
}

export const YouTubeMusicAlbums2026Shelf: React.FC<YouTubeMusicAlbums2026ShelfProps> = ({
  lang,
  albums,
  loading = false,
  onOpenAlbum,
  onPlayAlbum,
  onSaveAlbumToPlaylist,
}) => {
  const isVi = lang === 'vi';
  const [albumPulses, pulseAlbumIcon] = useIconPulseMap();
  const carousel = useMusicDepthCarousel({
    itemCount: albums.length,
    preset: 'album',
    resetKey: albums.map((a) => a.id).join(','),
  });

  if (!loading && albums.length === 0) {
    return null;
  }

  return (
    <section
      data-testid="yt-albums-2026-shelf"
      className="px-3.5 sm:px-0 pt-2 pb-1 sm:py-1.5 space-y-4 min-w-0"
    >
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="text-[11.5px] font-mono text-zinc-400 truncate">
            YouTube Music · {isVi ? 'Tuyển chọn phát hành 2026' : '2026 New Releases'}
          </div>
          <h2 className="text-[20px] sm:text-[22px] font-bold text-white tracking-[-0.025em] leading-tight truncate">
            {isVi ? 'Album mới 2026' : 'New 2026 albums'}
          </h2>
        </div>

        <div className="hidden sm:flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="yt-albums-2026-prev"
            disabled={!carousel.scrollEdges.canLeft && carousel.activeIndex <= 0}
            onClick={carousel.stepPrev}
            aria-label={isVi ? 'Cuộn trái album 2026' : 'Scroll 2026 albums left'}
            className="w-8 h-8 rounded-full bg-white/[0.05] hover:bg-white/[0.13] border border-white/[0.08] text-zinc-200 hover:text-white disabled:opacity-25 disabled:pointer-events-none flex items-center justify-center transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-testid="yt-albums-2026-next"
            disabled={!carousel.scrollEdges.canRight && carousel.activeIndex >= albums.length - 1}
            onClick={carousel.stepNext}
            aria-label={isVi ? 'Cuộn phải album 2026' : 'Scroll 2026 albums right'}
            className="w-8 h-8 rounded-full bg-white/[0.05] hover:bg-white/[0.13] border border-white/[0.08] text-zinc-200 hover:text-white disabled:opacity-25 disabled:pointer-events-none flex items-center justify-center transition cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="relative">
        {carousel.scrollEdges.canLeft && (
          <div
            aria-hidden="true"
            className="hidden sm:block pointer-events-none absolute left-0 top-0 bottom-0 w-10 z-30 bg-gradient-to-r from-[#0f0f0f]/85 via-[#0f0f0f]/30 to-transparent"
          />
        )}
        {carousel.scrollEdges.canRight && (
          <div
            aria-hidden="true"
            className="hidden sm:block pointer-events-none absolute right-0 top-0 bottom-0 w-10 z-30 bg-gradient-to-l from-[#0f0f0f]/85 via-[#0f0f0f]/30 to-transparent"
          />
        )}

        <div
          ref={carousel.railRef}
          data-testid="yt-albums-2026-rail"
          data-depth-carousel="true"
          {...carousel.railPointerHandlers}
          className={`flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory sm:snap-none py-3.5 sm:py-4 -my-2 -mx-3.5 px-[21vw] sm:mx-0 sm:px-3 select-none ${
            carousel.isDragging ? 'cursor-grabbing' : 'sm:cursor-grab'
          }`}
        >
          {loading && albums.length === 0
            ? Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={`album-skel-${idx}`}
                  className="w-[58vw] max-w-[220px] sm:w-[196px] xl:w-[210px] shrink-0 snap-center sm:snap-start p-3 rounded-2xl bg-[#131317] border border-white/[0.06] space-y-3 animate-pulse"
                >
                  <div className="aspect-square rounded-xl bg-zinc-800/80" />
                  <div className="space-y-1.5">
                    <div className="h-4 bg-zinc-800 rounded w-4/5" />
                    <div className="h-3 bg-zinc-800/70 rounded w-3/5" />
                  </div>
                </div>
              ))
            : albums.map((album, albumIdx) => {
                const firstVid = album.tracks[0]?.video.id || '';
                return (
                  <div
                    key={album.id}
                    ref={carousel.bindSlotRef(albumIdx)}
                    style={computeStaggerRowStyle(albumIdx, { baseDelayMs: 10, stepMs: 34, maxStaggeredItems: 8 })}
                    className="sp-card-stagger relative w-[58vw] max-w-[220px] sm:w-[196px] xl:w-[210px] shrink-0 snap-center sm:snap-start"
                  >
                    <article
                      ref={carousel.bindInnerRef(albumIdx)}
                      data-testid="yt-album-2026-card"
                      className="music-depth-card group/album h-full p-3 rounded-2xl bg-[#131317] hover:bg-[#1a1a21] border border-white/[0.07] flex flex-col"
                    >
                      <div className="relative aspect-square rounded-xl overflow-hidden bg-zinc-900 shadow-[0_10px_28px_rgba(0,0,0,0.48)] ring-1 ring-white/[0.08]">
                        <button
                          type="button"
                          onClick={() => onOpenAlbum(album)}
                          aria-label={isVi ? `Mở album ${album.title}` : `Open album ${album.title}`}
                          className="w-full h-full block cursor-pointer"
                        >
                          {album.artworkUrl ? (
                            <img
                              src={resolveCrispHdMusicArt(firstVid, album.artworkUrl)}
                              alt={album.title}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, firstVid)}
                              onError={(e) => handleYouTubeThumbError(e.currentTarget, firstVid)}
                              className="w-full h-full object-cover scale-[1.03] group-hover/album:scale-[1.08] data-[letterboxed=true]:scale-[1.35] data-[letterboxed=true]:group-hover/album:scale-[1.43] transition-transform duration-500 ease-out"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-zinc-600">
                              <Disc3 className="w-10 h-10" />
                            </div>
                          )}
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/70 via-black/20 to-transparent"
                          />
                        </button>

                        {/* Spotify Emerald Floating Play FAB (blooms when focused or hovered) */}
                        <button
                          type="button"
                          data-testid={`yt-album-2026-play-${album.id}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onPlayAlbum(album, 0);
                          }}
                          title={isVi ? `Phát album ${album.title}` : `Play album ${album.title}`}
                          aria-label={isVi ? `Phát album ${album.title}` : `Play album ${album.title}`}
                          className="sp-play-fab music-depth-fab absolute bottom-2.5 right-2.5 w-11 h-11 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-black hover:scale-[1.06] active:scale-95 flex items-center justify-center shadow-[0_10px_24px_rgba(0,0,0,0.6)] cursor-pointer opacity-0 translate-y-2 scale-90 group-hover/album:opacity-100 group-hover/album:translate-y-0 group-hover/album:scale-100"
                        >
                          <Play className="w-[18px] h-[18px] fill-current ml-0.5" />
                        </button>

                        {/* Subtle Top-Right Save Album Glass Button */}
                        {onSaveAlbumToPlaylist && (
                          <button
                            type="button"
                            data-testid={`yt-album-2026-save-${album.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              pulseAlbumIcon(`save-${album.id}`);
                              onSaveAlbumToPlaylist(album);
                            }}
                            title={isVi ? 'Lưu album thành danh sách nhạc' : 'Save album as playlist'}
                            aria-label={isVi ? `Lưu album ${album.title}` : `Save album ${album.title}`}
                            className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/58 hover:bg-black/85 border border-white/15 backdrop-blur-md text-white/90 hover:text-white flex items-center justify-center transition duration-150 cursor-pointer sm:opacity-0 sm:group-hover/album:opacity-100"
                          >
                            <AnimatedActionIcon
                              kind="bookmark"
                              pulseKey={albumPulses[`save-${album.id}`]}
                              tone="emerald"
                              compact
                            >
                              <BookmarkPlus className="w-3.5 h-3.5" />
                            </AnimatedActionIcon>
                          </button>
                        )}
                      </div>

                      {/* Clean Unboxed Album Metadata */}
                      <button
                        type="button"
                        onClick={() => onOpenAlbum(album)}
                        className="pt-3 text-left space-y-1 cursor-pointer min-w-0"
                      >
                        <h3 className="text-[14px] font-bold text-white tracking-[-0.01em] truncate leading-snug">
                          {album.title}
                        </h3>
                        <p className="text-[11.5px] text-zinc-400 truncate leading-snug tabular-nums">
                          {album.metaLine}
                        </p>
                        <p className="text-[11.5px] text-zinc-500 truncate leading-snug">
                          {album.artist}
                        </p>
                      </button>
                    </article>
                  </div>
                );
              })}
        </div>
      </div>

      {carousel.isScrollable && albums.length > 1 && (
        <MusicCarouselPagination
          count={albums.length}
          activeIndex={carousel.activeIndex}
          onSelect={carousel.scrollToIndex}
          ariaLabel={isVi ? 'Chọn album 2026' : 'Select 2026 album'}
          testId="yt-albums-2026-dots"
        />
      )}
    </section>
  );
};

// ==================== 4. SAVED MUSIC PLAYLISTS SHELF (SPOTIFY LIBRARY CARDS) ====================

interface YouTubeSavedMusicPlaylistsShelfProps {
  lang: Lang;
  playlists: SavedMusicPlaylist[];
  showWhenEmpty?: boolean;
  onOpenPlaylist: (playlist: SavedMusicPlaylist) => void;
  onPlayPlaylist: (playlist: SavedMusicPlaylist, startIndex?: number) => void;
  onCreatePlaylist: () => void;
}

export const YouTubeSavedMusicPlaylistsShelf: React.FC<YouTubeSavedMusicPlaylistsShelfProps> = ({
  lang,
  playlists,
  showWhenEmpty = false,
  onOpenPlaylist,
  onPlayPlaylist,
  onCreatePlaylist,
}) => {
  const isVi = lang === 'vi';
  const carousel = useMusicDepthCarousel({
    itemCount: playlists.length,
    preset: 'album',
    resetKey: playlists.map((p) => p.id).join(','),
  });

  if (playlists.length === 0 && !showWhenEmpty) {
    return null;
  }

  return (
    <section
      data-testid="yt-saved-music-playlists-shelf"
      className="px-3.5 sm:px-0 pt-2 pb-1 sm:py-1.5 space-y-3.5 min-w-0"
    >
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <h2 className="text-[19px] sm:text-[21px] font-bold text-white tracking-[-0.025em] truncate">
            {isVi ? 'Danh sách nhạc đã lưu' : 'Saved music playlists'}
          </h2>
          <p className="text-xs text-zinc-400 tabular-nums">
            {playlists.length > 0
              ? isVi
                ? `${playlists.length} danh sách của riêng bạn · Lưu trên thiết bị`
                : `${playlists.length} personal playlists · Saved on device`
              : isVi
              ? 'Chọn những bài hát hay hôm nay để tạo tuyển tập riêng'
              : 'Pick your favorite songs from today to build custom playlists'}
          </p>
        </div>

        {playlists.length > 0 && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="yt-create-saved-music-playlist-btn"
              onClick={onCreatePlaylist}
              className="h-8 px-3.5 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-black text-xs font-bold inline-flex items-center gap-1.5 transition duration-150 active:scale-95 cursor-pointer shrink-0 whitespace-nowrap shadow-[0_6px_18px_rgba(30,215,96,0.2)]"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2.6} />
              <span>{isVi ? 'Chọn bài hay' : 'New playlist'}</span>
            </button>
            {carousel.isScrollable && playlists.length > 1 && (
              <div className="hidden sm:flex items-center gap-1 ml-0.5">
                <button
                  type="button"
                  disabled={!carousel.scrollEdges.canLeft && carousel.activeIndex <= 0}
                  onClick={carousel.stepPrev}
                  aria-label={isVi ? 'Cuộn trái danh sách đã lưu' : 'Scroll saved playlists left'}
                  className="w-8 h-8 rounded-full bg-white/[0.05] hover:bg-white/[0.13] border border-white/[0.08] text-zinc-200 hover:text-white disabled:opacity-25 disabled:pointer-events-none flex items-center justify-center transition cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={!carousel.scrollEdges.canRight && carousel.activeIndex >= playlists.length - 1}
                  onClick={carousel.stepNext}
                  aria-label={isVi ? 'Cuộn phải danh sách đã lưu' : 'Scroll saved playlists right'}
                  className="w-8 h-8 rounded-full bg-white/[0.05] hover:bg-white/[0.13] border border-white/[0.08] text-zinc-200 hover:text-white disabled:opacity-25 disabled:pointer-events-none flex items-center justify-center transition cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {playlists.length === 0 ? (
        <div className="relative overflow-hidden rounded-2xl bg-[#131317] border border-white/[0.08] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -left-16 w-64 h-64 rounded-full bg-[#1ed760]/[0.06] blur-3xl"
          />
          <div className="relative z-10 flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-white/[0.05] border border-white/[0.09] flex items-center justify-center text-[#1ed760] shrink-0">
              <ListMusic className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[14.5px] font-bold text-white tracking-[-0.015em]">
                {isVi ? 'Tạo danh sách nhạc riêng của bạn' : 'Build your personal music playlists'}
              </div>
              <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
                {isVi
                  ? 'Chọn những bài hay hôm nay hoặc bấm lưu trên bất kỳ bài hát, album 2026 nào.'
                  : 'Pick your favorite songs today or click Save on any track or 2026 album.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="yt-create-saved-music-playlist-btn"
            onClick={onCreatePlaylist}
            className="relative z-10 h-9 px-4 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-black text-xs font-bold inline-flex items-center justify-center gap-1.5 transition duration-150 active:scale-95 cursor-pointer shrink-0 whitespace-nowrap shadow-[0_8px_20px_rgba(30,215,96,0.22)]"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2.6} />
            <span>{isVi ? 'Chọn bài hay & tạo list' : 'Pick tracks & create'}</span>
          </button>
        </div>
      ) : (
        <div className="relative">
          {carousel.scrollEdges.canLeft && (
            <div
              aria-hidden="true"
              className="hidden sm:block pointer-events-none absolute left-0 top-0 bottom-0 w-10 z-30 bg-gradient-to-r from-[#0f0f0f]/85 via-[#0f0f0f]/30 to-transparent"
            />
          )}
          {carousel.scrollEdges.canRight && (
            <div
              aria-hidden="true"
              className="hidden sm:block pointer-events-none absolute right-0 top-0 bottom-0 w-10 z-30 bg-gradient-to-l from-[#0f0f0f]/85 via-[#0f0f0f]/30 to-transparent"
            />
          )}
          <div
            ref={carousel.railRef}
            data-depth-carousel="true"
            {...carousel.railPointerHandlers}
            className={`flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory sm:snap-none py-3.5 sm:py-4 -my-2 -mx-3.5 px-[21vw] sm:mx-0 sm:px-3 select-none ${
              carousel.isDragging ? 'cursor-grabbing' : 'sm:cursor-grab'
            }`}
          >
            {playlists.map((pl, plIdx) => {
              const grid = computePlaylistCoverGrid(pl.tracks);
              const durLabel = formatPlaylistTotalDuration(
                computePlaylistTotalDuration(pl.tracks),
                isVi
              );

              return (
                <div
                  key={pl.id}
                  ref={carousel.bindSlotRef(plIdx)}
                  style={computeStaggerRowStyle(plIdx, { baseDelayMs: 10, stepMs: 34, maxStaggeredItems: 8 })}
                  className="sp-card-stagger relative w-[58vw] max-w-[216px] sm:w-[190px] shrink-0 snap-center sm:snap-start"
                >
                  <article
                    ref={carousel.bindInnerRef(plIdx)}
                    data-testid="yt-saved-music-playlist-card"
                    className="music-depth-card group/saved h-full p-3 rounded-2xl bg-[#131317] hover:bg-[#1a1a21] border border-white/[0.07] flex flex-col"
                  >
                    <div className="relative aspect-square rounded-xl overflow-hidden bg-zinc-900 shadow-[0_10px_26px_rgba(0,0,0,0.45)] ring-1 ring-white/[0.08]">
                      <button
                        type="button"
                        onClick={() => onOpenPlaylist(pl)}
                        aria-label={isVi ? `Mở danh sách ${pl.name}` : `Open playlist ${pl.name}`}
                        className="w-full h-full grid grid-cols-2 grid-rows-2 cursor-pointer"
                      >
                        {grid.length > 0 ? (
                          grid.map((thumb, idx) => {
                            const vid = pl.tracks[idx % pl.tracks.length]?.videoId || '';
                            return (
                              <div key={`${pl.id}-c-${idx}`} className="w-full h-full overflow-hidden bg-zinc-900">
                                <img
                                  src={thumb}
                                  alt=""
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                  onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, vid)}
                                  onError={(e) => handleYouTubeThumbError(e.currentTarget, vid)}
                                  className="w-full h-full object-cover scale-[1.03] group-hover/saved:scale-[1.08] data-[letterboxed=true]:scale-[1.36] transition-transform duration-500 ease-out"
                                />
                              </div>
                            );
                          })
                        ) : (
                          <div className="col-span-2 row-span-2 flex items-center justify-center text-zinc-600">
                            <ListMusic className="w-9 h-9" />
                          </div>
                        )}
                      </button>

                      {pl.tracks.length > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onPlayPlaylist(pl, 0);
                          }}
                          title={isVi ? `Phát ${pl.name}` : `Play ${pl.name}`}
                          aria-label={isVi ? `Phát ${pl.name}` : `Play ${pl.name}`}
                          className="sp-play-fab music-depth-fab absolute bottom-2.5 right-2.5 w-11 h-11 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-black hover:scale-[1.06] active:scale-95 flex items-center justify-center shadow-[0_10px_24px_rgba(0,0,0,0.6)] cursor-pointer opacity-0 translate-y-2 scale-90 group-hover/saved:opacity-100 group-hover/saved:translate-y-0 group-hover/saved:scale-100"
                        >
                          <Play className="w-[18px] h-[18px] fill-current ml-0.5" />
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenPlaylist(pl)}
                      className="pt-3 text-left space-y-0.5 cursor-pointer min-w-0"
                    >
                      <div className="text-[14px] font-bold text-white tracking-[-0.01em] truncate leading-snug">
                        {pl.name}
                      </div>
                      <div className="text-[12px] text-zinc-400 truncate tabular-nums">
                        {isVi ? `${pl.tracks.length} bài` : `${pl.tracks.length} tracks`}
                        {durLabel ? ` · ${durLabel}` : ''}
                      </div>
                    </button>
                  </article>
                </div>
              );
            })}
          </div>
          {carousel.isScrollable && playlists.length > 1 && (
            <div className="mt-2">
              <MusicCarouselPagination
                count={playlists.length}
                activeIndex={carousel.activeIndex}
                onSelect={carousel.scrollToIndex}
                ariaLabel={isVi ? 'Chọn danh sách đã lưu' : 'Select saved playlist'}
                testId="yt-saved-playlists-dots"
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
};

// ==================== 5. SPOTIFY COMPACT QUICK SINGLES STRIP ====================

interface YouTubeMusicQuickSinglesProps {
  lang: Lang;
  singles: QuickSingleItem[];
  isTrackInSavedPlaylist?: (videoId: string) => boolean;
  onPlaySingle: (singles: QuickSingleItem[], startIndex: number) => void;
  onSaveTrackToPlaylist?: (video: YTVideoResult) => void;
}

export const YouTubeMusicQuickSingles: React.FC<YouTubeMusicQuickSinglesProps> = ({
  lang,
  singles,
  isTrackInSavedPlaylist,
  onPlaySingle,
  onSaveTrackToPlaylist,
}) => {
  const isVi = lang === 'vi';
  const carousel = useMusicDepthCarousel({
    itemCount: singles.length,
    preset: 'compact',
    resetKey: singles.map((s) => s.id).join(','),
  });
  if (singles.length === 0) return null;

  return (
    <section
      data-testid="yt-music-quick-singles"
      className="px-3.5 sm:px-0 pt-1 pb-1.5 space-y-3 min-w-0"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[17px] sm:text-[19px] font-bold text-white tracking-[-0.02em]">
          {isVi ? 'Đĩa đơn chọn nhanh' : 'Quick singles'}
        </h2>
        <div className="hidden sm:flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={!carousel.scrollEdges.canLeft && carousel.activeIndex <= 0}
            onClick={carousel.stepPrev}
            aria-label={isVi ? 'Cuộn trái đĩa đơn' : 'Scroll singles left'}
            className="w-7 h-7 rounded-full bg-white/[0.05] hover:bg-white/[0.13] border border-white/[0.08] text-zinc-200 hover:text-white disabled:opacity-25 disabled:pointer-events-none flex items-center justify-center transition cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!carousel.scrollEdges.canRight && carousel.activeIndex >= singles.length - 1}
            onClick={carousel.stepNext}
            aria-label={isVi ? 'Cuộn phải đĩa đơn' : 'Scroll singles right'}
            className="w-7 h-7 rounded-full bg-white/[0.05] hover:bg-white/[0.13] border border-white/[0.08] text-zinc-200 hover:text-white disabled:opacity-25 disabled:pointer-events-none flex items-center justify-center transition cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <div className="relative">
        {carousel.scrollEdges.canLeft && (
          <div
            aria-hidden="true"
            className="hidden sm:block pointer-events-none absolute left-0 top-0 bottom-0 w-9 z-30 bg-gradient-to-r from-[#0f0f0f]/85 via-[#0f0f0f]/30 to-transparent"
          />
        )}
        {carousel.scrollEdges.canRight && (
          <div
            aria-hidden="true"
            className="hidden sm:block pointer-events-none absolute right-0 top-0 bottom-0 w-9 z-30 bg-gradient-to-l from-[#0f0f0f]/85 via-[#0f0f0f]/30 to-transparent"
          />
        )}
        <div
          ref={carousel.railRef}
          data-depth-carousel="true"
          {...carousel.railPointerHandlers}
          className={`flex gap-2.5 sm:gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory sm:snap-none py-2.5 -my-1.5 -mx-3.5 px-[14vw] sm:mx-0 sm:px-2 select-none ${
            carousel.isDragging ? 'cursor-grabbing' : 'sm:cursor-grab'
          }`}
        >
          {singles.map((item, idx) => {
            const saved = isTrackInSavedPlaylist?.(item.video.id) || false;
            return (
              <div
                key={item.id}
                ref={carousel.bindSlotRef(idx)}
                style={computeStaggerRowStyle(idx, { baseDelayMs: 8, stepMs: 28, maxStaggeredItems: 8 })}
                className="sp-card-stagger relative w-[72vw] max-w-[276px] sm:w-[278px] shrink-0 snap-center sm:snap-start"
              >
                <div
                  ref={carousel.bindInnerRef(idx)}
                  className="music-depth-card group/single relative p-2 rounded-xl bg-[#141418] hover:bg-[#1c1c23] border border-white/[0.07] flex items-center gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onPlaySingle(singles, idx)}
                    aria-label={`${item.displayTitle} - ${item.subtitle}`}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="relative w-[52px] h-[52px] rounded-lg overflow-hidden bg-zinc-900 shrink-0 ring-1 ring-white/[0.08]">
                      <img
                        src={resolveCrispHdMusicArt(item.video.id, item.artworkUrl)}
                        alt={item.displayTitle}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, item.video.id)}
                        onError={(e) => handleYouTubeThumbError(e.currentTarget, item.video.id)}
                        className="w-full h-full object-cover scale-[1.03] group-hover/single:scale-[1.08] data-[letterboxed=true]:scale-[1.35] transition-transform duration-300 ease-out"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-semibold text-white truncate leading-snug">
                        {item.displayTitle}
                      </div>
                      <div className="text-[11.5px] text-zinc-400 truncate leading-snug mt-0.5">
                        {item.subtitle}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {onSaveTrackToPlaylist && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSaveTrackToPlaylist(item.video);
                        }}
                        title={isVi ? 'Lưu bài vào danh sách nhạc' : 'Save to music playlist'}
                        aria-label={isVi ? `Lưu ${item.displayTitle}` : `Save ${item.displayTitle}`}
                        className={`w-8 h-8 rounded-full flex items-center justify-center transition duration-150 cursor-pointer ${
                          saved
                            ? 'text-[#1ed760] bg-[#1ed760]/12'
                            : 'text-zinc-400 hover:text-white hover:bg-white/[0.09]'
                        }`}
                      >
                        <AnimatedActionIcon kind="bookmark" active={saved} tone="emerald" compact>
                          {saved ? (
                            <BookmarkCheck className="w-4 h-4" />
                          ) : (
                            <BookmarkPlus className="w-4 h-4" />
                          )}
                        </AnimatedActionIcon>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onPlaySingle(singles, idx)}
                      aria-label={isVi ? `Phát ${item.displayTitle}` : `Play ${item.displayTitle}`}
                      className="sp-play-fab music-depth-fab w-9 h-9 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-black flex items-center justify-center shadow-[0_6px_18px_rgba(30,215,96,0.28)] cursor-pointer opacity-0 scale-90 group-hover/single:opacity-100 group-hover/single:scale-100"
                    >
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {carousel.isScrollable && singles.length > 1 && (
        <MusicCarouselPagination
          count={singles.length}
          activeIndex={carousel.activeIndex}
          onSelect={carousel.scrollToIndex}
          ariaLabel={isVi ? 'Chọn đĩa đơn nổi bật' : 'Select quick single'}
          testId="yt-music-quick-singles-dots"
        />
      )}
    </section>
  );
};
