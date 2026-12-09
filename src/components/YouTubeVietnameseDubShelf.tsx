import React from 'react';
import { CheckCircle2, ChevronRight, Languages, Play, RefreshCw } from 'lucide-react';
import type { Lang } from '../i18n';
import {
  YTVideoResult,
  YTChannelTarget,
  formatPlayerTimecode,
  normalizeYouTubeAvatarUrl,
  upgradeYouTubeThumbnailUrl,
  handleYouTubeThumbLoad,
  handleYouTubeThumbError,
} from '../utils/youtubeHiFiLogic';
import type { YTWatchItem } from './YouTubeHiFiWatchTab';
import { detectVietnameseDubInfo } from '../utils/youtubeVietnameseDubLogic';

interface YouTubeVietnameseDubShelfProps {
  lang: Lang;
  videos: YTVideoResult[];
  loading?: boolean;
  gridClassName?: string;
  maxVisibleDesktop?: number;
  onPlayVideo: (item: YTWatchItem, startSec?: number) => void;
  onBrowseChannel: (target: string | YTChannelTarget) => void;
  onViewAll: () => void;
  onRefresh?: () => void;
}

export const YouTubeVietnameseDubShelf: React.FC<YouTubeVietnameseDubShelfProps> = ({
  lang,
  videos,
  loading = false,
  gridClassName = 'flex sm:grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4',
  maxVisibleDesktop = 6,
  onPlayVideo,
  onBrowseChannel,
  onViewAll,
  onRefresh,
}) => {
  const isVi = lang === 'vi';

  if (!loading && videos.length === 0) return null;

  return (
    <section
      data-testid="yt-vn-dub-shelf"
      aria-label={isVi ? 'Video quốc tế thuyết minh tiếng Việt' : 'Vietnamese-dubbed international videos'}
      className="bg-[#141418] sm:bg-transparent rounded-[20px] sm:rounded-none overflow-hidden sm:overflow-visible border border-white/[0.06] sm:border-0 sm:border-t sm:border-white/[0.07] px-3.5 py-4 sm:px-0 sm:pt-7 sm:pb-1 mx-2 sm:mx-0"
    >
      {/* Editorial Section Header */}
      <div className="flex items-center justify-between gap-3 mb-3.5 sm:mb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            aria-hidden="true"
            className="w-8 h-8 rounded-lg bg-white/[0.05] border border-white/[0.09] flex items-center justify-center text-zinc-200 shrink-0"
          >
            <Languages className="w-4 h-4" strokeWidth={1.85} />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-[17px] sm:text-[19px] font-semibold text-white tracking-[-0.02em] leading-tight truncate">
                {isVi ? 'Quốc tế thuyết minh' : 'VN Dubbed Global'}
              </h2>
              <span className="hidden sm:inline font-mono text-[10.5px] font-medium uppercase tracking-[0.06em] text-zinc-400 shrink-0">
                · {isVi ? 'Âm thanh VI' : 'VI Audio'}
              </span>
            </div>
            <p className="text-[12px] text-zinc-400 truncate mt-0.5">
              {isVi
                ? 'MrBeast, Mark Rober, khoa học & thử thách nước ngoài lồng tiếng Việt'
                : 'MrBeast, Mark Rober, global challenges & docs with Vietnamese audio'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onRefresh && (
            <button
              type="button"
              data-testid="yt-vn-dub-refresh-btn"
              onClick={onRefresh}
              disabled={loading}
              aria-label={isVi ? 'Đổi danh sách video quốc tế thuyết minh' : 'Refresh Vietnamese-dubbed videos'}
              className="w-8 h-8 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-zinc-300 hover:text-white flex items-center justify-center transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}
          <button
            type="button"
            data-testid="yt-vn-dub-view-all-btn"
            onClick={onViewAll}
            className="h-8 px-2.5 sm:px-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-[12px] font-medium text-zinc-200 hover:text-white inline-flex items-center gap-1 transition cursor-pointer"
          >
            <span>{isVi ? 'Xem tất cả' : 'View all'}</span>
            <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
          </button>
        </div>
      </div>

      {/* Loading Skeleton */}
      {loading && videos.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5">
          {Array.from({ length: Math.min(maxVisibleDesktop, 6) }).map((_, idx) => (
            <div key={idx} className="space-y-2.5 animate-pulse">
              <div className="aspect-video rounded-xl bg-white/[0.06] border border-white/[0.06]" />
              <div className="h-3.5 bg-white/[0.07] rounded w-5/6" />
              <div className="h-3 bg-white/[0.05] rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : (
        <div
          data-testid="yt-vn-dub-shelf-list"
          className={`${gridClassName} gap-3.5 sm:gap-5 overflow-x-auto sm:overflow-visible pb-1 sm:pb-0 snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
        >
          {videos.slice(0, maxVisibleDesktop).map((v) => {
            const dubInfo = detectVietnameseDubInfo(v);
            const dubLabel = dubInfo
              ? isVi
                ? dubInfo.labelVi
                : dubInfo.labelEn
              : isVi
              ? 'Thuyết minh VI'
              : 'VN Dubbed';

            return (
              <article
                key={v.id}
                data-testid="yt-vn-dub-card"
                className="group flex flex-col w-[268px] sm:w-auto shrink-0 snap-start rounded-xl bg-[#18181c] sm:bg-transparent border border-white/[0.06] sm:border-0 p-2 sm:p-0 transition-colors duration-150"
              >
                <button
                  type="button"
                  onClick={() => onPlayVideo(v)}
                  className="relative aspect-video w-full rounded-lg sm:rounded-xl bg-zinc-900 overflow-hidden ring-1 ring-white/[0.08] group-hover:ring-white/[0.18] text-left cursor-pointer transition-[box-shadow] duration-200"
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

                  {/* Subtle Editorial Monochrome Vietnamese Audio Tag */}
                  <span
                    data-testid="yt-vn-dub-badge"
                    className="absolute top-2 left-2 px-1.5 py-[2px] rounded bg-black/80 backdrop-blur-xs border border-white/[0.14] font-mono text-[10px] font-medium tracking-[0.03em] text-zinc-100 leading-snug"
                  >
                    {dubLabel}
                  </span>

                  {v.duration > 0 && !v.isLive && (
                    <span className="absolute bottom-2 right-2 px-1.5 py-[2px] rounded bg-black/82 text-[11px] font-semibold text-white tabular-nums leading-snug">
                      {formatPlayerTimecode(v.duration)}
                    </span>
                  )}

                  <div className="hidden sm:flex absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 items-center justify-center transition-opacity duration-200">
                    <span className="w-10 h-10 rounded-full bg-black/75 border border-white/20 flex items-center justify-center">
                      <Play className="w-4 h-4 text-white fill-white ml-0.5" />
                    </span>
                  </div>
                </button>

                <div className="pt-2.5 flex gap-2.5 min-w-0">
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
                    className="w-8 h-8 mt-0.5 rounded-full bg-zinc-800 ring-1 ring-white/[0.1] overflow-hidden shrink-0 flex items-center justify-center text-[11px] font-semibold text-white cursor-pointer"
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
                      (v.author || 'V').slice(0, 1).toUpperCase()
                    )}
                  </button>

                  <div className="min-w-0 flex-1 space-y-1">
                    <button
                      type="button"
                      onClick={() => onPlayVideo(v)}
                      className="block w-full text-left text-[13.5px] sm:text-[14.5px] font-semibold text-zinc-100 group-hover:text-white leading-[1.35] tracking-[-0.012em] cursor-pointer transition-colors"
                    >
                      <span className="line-clamp-2">{v.title}</span>
                    </button>
                    <div className="text-[12px] text-zinc-400 flex items-center gap-1 truncate">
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
                        className="truncate hover:text-zinc-200 cursor-pointer transition-colors"
                      >
                        {v.author || v.authorHandle}
                      </button>
                      {v.authorVerified && (
                        <CheckCircle2 className="w-3 h-3 text-zinc-400 shrink-0" />
                      )}
                    </div>
                    {(v.viewText || v.uploadedDate) && (
                      <div className="text-[11.5px] text-zinc-500 truncate tabular-nums">
                        {[v.viewText, v.uploadedDate].filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
