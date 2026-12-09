import React from 'react';
import { SlidersHorizontal, X, Check } from 'lucide-react';
import { Lang } from '../i18n';
import {
  YTSearchFilters,
  DEFAULT_YT_SEARCH_FILTERS,
  hasActiveSearchFilters,
  YTSearchUploadDate,
  YTSearchType,
  YTSearchDuration,
  YTSearchSortBy,
} from '../utils/youtubeHiFiLogic';

interface YouTubeSearchFilterBarProps {
  lang: Lang;
  filters: YTSearchFilters;
  showPanel: boolean;
  onTogglePanel: () => void;
  onChangeFilters: (next: YTSearchFilters) => void;
  onResetFilters: () => void;
}

const UPLOAD_DATE_OPTIONS: { id: YTSearchUploadDate; vi: string; en: string }[] = [
  { id: 'any', vi: 'Mọi lúc', en: 'Any time' },
  { id: 'hour', vi: 'Giờ qua', en: 'Last hour' },
  { id: 'today', vi: 'Hôm nay', en: 'Today' },
  { id: 'week', vi: 'Tuần này', en: 'This week' },
  { id: 'month', vi: 'Tháng này', en: 'This month' },
  { id: 'year', vi: 'Năm nay', en: 'This year' },
];

const TYPE_OPTIONS: { id: YTSearchType; vi: string; en: string }[] = [
  { id: 'all', vi: 'Tất cả', en: 'All' },
  { id: 'video', vi: 'Video', en: 'Video' },
  { id: 'channel', vi: 'Kênh', en: 'Channel' },
  { id: 'live', vi: 'Trực tiếp (Live)', en: 'Live' },
  { id: 'playlist', vi: 'Danh sách phát', en: 'Playlist' },
];

const DURATION_OPTIONS: { id: YTSearchDuration; vi: string; en: string }[] = [
  { id: 'any', vi: 'Mọi thời lượng', en: 'Any duration' },
  { id: 'short', vi: 'Dưới 4 phút', en: 'Under 4 minutes' },
  { id: 'medium', vi: '4 – 20 phút', en: '4 – 20 minutes' },
  { id: 'long', vi: 'Trên 20 phút', en: 'Over 20 minutes' },
];

const SORT_OPTIONS: { id: YTSearchSortBy; vi: string; en: string }[] = [
  { id: 'relevance', vi: 'Mức độ liên quan', en: 'Relevance' },
  { id: 'date', vi: 'Ngày tải lên (Mới nhất)', en: 'Upload date' },
  { id: 'views', vi: 'Lượt xem (Nhiều nhất)', en: 'View count' },
  { id: 'rating', vi: 'Xếp hạng', en: 'Rating' },
];

export const YouTubeSearchFilterBar: React.FC<YouTubeSearchFilterBarProps> = ({
  lang,
  filters,
  showPanel,
  onTogglePanel,
  onChangeFilters,
  onResetFilters,
}) => {
  const isVi = lang === 'vi';
  const isFiltered = hasActiveSearchFilters(filters);

  const quickChips: {
    id: string;
    label: string;
    active: boolean;
    onClick: () => void;
  }[] = [
    {
      id: 'all',
      label: isVi ? 'Tất cả' : 'All',
      active: !isFiltered,
      onClick: () => onResetFilters(),
    },
    {
      id: 'video',
      label: isVi ? 'Video' : 'Videos',
      active: filters.type === 'video' && filters.duration === 'any' && filters.uploadDate === 'any',
      onClick: () => onChangeFilters({ ...DEFAULT_YT_SEARCH_FILTERS, type: 'video' }),
    },
    {
      id: 'channel',
      label: isVi ? 'Kênh' : 'Channels',
      active: filters.type === 'channel',
      onClick: () => onChangeFilters({ ...DEFAULT_YT_SEARCH_FILTERS, type: 'channel' }),
    },
    {
      id: 'newest',
      label: isVi ? 'Mới tải lên' : 'Recently uploaded',
      active: filters.sortBy === 'date' && filters.duration === 'any',
      onClick: () => onChangeFilters({ ...filters, sortBy: filters.sortBy === 'date' ? 'relevance' : 'date' }),
    },
    {
      id: 'views',
      label: isVi ? 'Xem nhiều nhất' : 'Most viewed',
      active: filters.sortBy === 'views',
      onClick: () => onChangeFilters({ ...filters, sortBy: filters.sortBy === 'views' ? 'relevance' : 'views' }),
    },
    {
      id: 'long',
      label: isVi ? 'Trên 20 phút' : 'Over 20 min',
      active: filters.duration === 'long',
      onClick: () =>
        onChangeFilters({
          ...filters,
          type: filters.type === 'channel' ? 'all' : filters.type,
          duration: filters.duration === 'long' ? 'any' : 'long',
        }),
    },
    {
      id: 'short',
      label: isVi ? 'Dưới 4 phút' : 'Under 4 min',
      active: filters.duration === 'short',
      onClick: () =>
        onChangeFilters({
          ...filters,
          type: filters.type === 'channel' ? 'all' : filters.type,
          duration: filters.duration === 'short' ? 'any' : 'short',
        }),
    },
    {
      id: 'week',
      label: isVi ? 'Tuần này' : 'This week',
      active: filters.uploadDate === 'week',
      onClick: () =>
        onChangeFilters({
          ...filters,
          uploadDate: filters.uploadDate === 'week' ? 'any' : 'week',
        }),
    },
    {
      id: 'live',
      label: isVi ? 'Trực tiếp' : 'Live',
      active: filters.type === 'live',
      onClick: () =>
        onChangeFilters({
          ...DEFAULT_YT_SEARCH_FILTERS,
          type: filters.type === 'live' ? 'all' : 'live',
        }),
    },
  ];

  return (
    <div className="space-y-3">
      {/* Quick YouTube Search Filter Chips + "Bộ lọc" Button */}
      <div className="flex items-center justify-between gap-3 flex-wrap border-b border-zinc-800/80 pb-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {quickChips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={chip.onClick}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition cursor-pointer border ${
                chip.active
                  ? 'bg-zinc-100 text-zinc-950 border-zinc-100 font-semibold'
                  : 'bg-zinc-900/90 hover:bg-zinc-800 text-zinc-300 border-zinc-800'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isFiltered && (
            <button
              type="button"
              onClick={onResetFilters}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center gap-1 transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>{isVi ? 'Xóa bộ lọc' : 'Clear filters'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onTogglePanel}
            aria-expanded={showPanel}
            data-testid="yt-filters-toggle-btn"
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition cursor-pointer whitespace-nowrap ${
              showPanel || isFiltered
                ? 'bg-red-600/15 border-red-500/60 text-red-300'
                : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 text-zinc-200'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{isVi ? 'Bộ lọc' : 'Filters'}</span>
          </button>
        </div>
      </div>

      {/* Authentic 4-Column YouTube Filter Panel */}
      {showPanel && (
        <div
          data-testid="yt-filters-panel"
          className="p-4 sm:p-5 rounded-xl bg-[#111115] border border-zinc-800 grid grid-cols-2 md:grid-cols-4 gap-5 text-xs"
        >
          {/* Col 1: Upload Date */}
          <div className="space-y-2">
            <div className="pb-2 border-b border-zinc-800 font-semibold text-zinc-400 text-[11px] tracking-wide">
              {isVi ? 'Ngày tải lên' : 'Upload date'}
            </div>
            <div className="space-y-1">
              {UPLOAD_DATE_OPTIONS.map((opt) => {
                const active = filters.uploadDate === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeFilters({ ...filters, uploadDate: opt.id })}
                    className={`w-full px-2 py-1.5 rounded-md flex items-center justify-between text-left transition cursor-pointer ${
                      active
                        ? 'bg-zinc-800 text-white font-semibold'
                        : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
                    }`}
                  >
                    <span>{isVi ? opt.vi : opt.en}</span>
                    {active && <Check className="w-3.5 h-3.5 text-red-500" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Col 2: Type */}
          <div className="space-y-2">
            <div className="pb-2 border-b border-zinc-800 font-semibold text-zinc-400 text-[11px] tracking-wide">
              {isVi ? 'Loại nội dung' : 'Type'}
            </div>
            <div className="space-y-1">
              {TYPE_OPTIONS.map((opt) => {
                const active = filters.type === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeFilters({ ...filters, type: opt.id })}
                    className={`w-full px-2 py-1.5 rounded-md flex items-center justify-between text-left transition cursor-pointer ${
                      active
                        ? 'bg-zinc-800 text-white font-semibold'
                        : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
                    }`}
                  >
                    <span>{isVi ? opt.vi : opt.en}</span>
                    {active && <Check className="w-3.5 h-3.5 text-red-500" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Col 3: Duration */}
          <div className="space-y-2">
            <div className="pb-2 border-b border-zinc-800 font-semibold text-zinc-400 text-[11px] tracking-wide">
              {isVi ? 'Thời lượng' : 'Duration'}
            </div>
            <div className="space-y-1">
              {DURATION_OPTIONS.map((opt) => {
                const active = filters.duration === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onChangeFilters({
                        ...filters,
                        type: opt.id !== 'any' && filters.type === 'channel' ? 'all' : filters.type,
                        duration: opt.id,
                      })
                    }
                    className={`w-full px-2 py-1.5 rounded-md flex items-center justify-between text-left transition cursor-pointer ${
                      active
                        ? 'bg-zinc-800 text-white font-semibold'
                        : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
                    }`}
                  >
                    <span>{isVi ? opt.vi : opt.en}</span>
                    {active && <Check className="w-3.5 h-3.5 text-red-500" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Col 4: Sort By */}
          <div className="space-y-2">
            <div className="pb-2 border-b border-zinc-800 font-semibold text-zinc-400 text-[11px] tracking-wide">
              {isVi ? 'Sắp xếp theo' : 'Sort by'}
            </div>
            <div className="space-y-1">
              {SORT_OPTIONS.map((opt) => {
                const active = filters.sortBy === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeFilters({ ...filters, sortBy: opt.id })}
                    className={`w-full px-2 py-1.5 rounded-md flex items-center justify-between text-left transition cursor-pointer ${
                      active
                        ? 'bg-zinc-800 text-white font-semibold'
                        : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
                    }`}
                  >
                    <span>{isVi ? opt.vi : opt.en}</span>
                    {active && <Check className="w-3.5 h-3.5 text-red-500" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
