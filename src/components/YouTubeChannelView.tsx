import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ArrowLeft,
  Search,
  Share2,
  Check,
  Bell,
  BellRing,
  Play,
  Clock,
  Radio,
  X,
  ExternalLink,
  RefreshCw,
  ListVideo,
  ArrowUpDown,
  ThumbsUp,
  MessageSquare,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Shuffle,
} from 'lucide-react';
import { Lang } from '../i18n';
import { AnimatedActionIcon } from './AnimatedActionIcon';
import {
  formatPlayerTimecode,
  upgradeYouTubeThumbnailUrl,
  handleYouTubeThumbLoad,
  handleYouTubeThumbError,
  YTChannelBrowseResult,
  YTChannelPlaylist,
  YTChannelPost,
  YTChannelTabInfo,
  YTChannelTabKey,
  YTChannelTarget,
  YTVideoResult,
} from '../utils/youtubeHiFiLogic';
import {
  buildChannelRelatedQuery,
  selectSmartChannelRelatedVideos,
} from '../utils/youtubeRecommendationEngine';
import { computeWatchProgressPercent, resolveResumeTimestamp } from '../utils/youtubeAccountLogic';
import type { YTWatchItem } from './YouTubeHiFiWatchTab';
import { YouTubeShortsIcon } from './YouTubeShortsView';

interface YouTubeChannelViewProps {
  lang: Lang;
  target: YTChannelTarget;
  isSubscribed: (channelName: string) => boolean;
  onToggleSubscribe: (channel: { name: string; handle?: string; avatar?: string }) => void;
  getWatchedProgress: (videoId: string) => number;
  isVideoInWatchLater: (videoId: string) => boolean;
  onToggleWatchLater: (item: YTWatchItem) => void;
  onPlayVideo: (item: YTWatchItem, startSec?: number) => void;
  onPlayPlaylist?: (videos: YTVideoResult[], startIndex?: number) => void;
  onPlayShortsList: (items: YTVideoResult[], startIndex: number) => void;
  onChannelLoaded?: (data: YTChannelBrowseResult) => void;
  onBack: () => void;
}

function formatCompactViews(n?: number, isVi = true): string {
  if (!n || n <= 0) return '';
  if (n >= 1_000_000) {
    const v = (n / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return isVi ? `${v.replace('.', ',')} Tr lượt xem` : `${v}M views`;
  }
  if (n >= 1_000) {
    const v = (n / 1_000).toFixed(n >= 100_000 ? 0 : 1).replace(/\.0$/, '');
    return isVi ? `${v.replace('.', ',')} N lượt xem` : `${v}K views`;
  }
  return isVi ? `${n} lượt xem` : `${n} views`;
}

export const YouTubeChannelView: React.FC<YouTubeChannelViewProps> = ({
  lang,
  target,
  isSubscribed,
  onToggleSubscribe,
  getWatchedProgress,
  isVideoInWatchLater,
  onToggleWatchLater,
  onPlayVideo,
  onPlayPlaylist,
  onPlayShortsList,
  onChannelLoaded,
  onBack,
}) => {
  const isVi = lang === 'vi';
  const [activeTab, setActiveTab] = useState<YTChannelTabKey>('home');
  const [channelData, setChannelData] = useState<YTChannelBrowseResult | null>(null);
  const [smartRelatedVideos, setSmartRelatedVideos] = useState<YTVideoResult[]>([]);
  const [loadingSmartRelated, setLoadingSmartRelated] = useState(false);
  const onChannelLoadedRef = useRef(onChannelLoaded);
  onChannelLoadedRef.current = onChannelLoaded;
  const [tabItemsCache, setTabItemsCache] = useState<
    Partial<
      Record<
        YTChannelTabKey,
        {
          videos: YTVideoResult[];
          shorts: YTVideoResult[];
          playlists: YTChannelPlaylist[];
          posts: YTChannelPost[];
          featuredVideo: YTVideoResult | null;
        }
      >
    >
  >({});
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingTab, setLoadingTab] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [showChannelSearch, setShowChannelSearch] = useState(false);
  const [channelSearchQuery, setChannelSearchQuery] = useState('');
  const [copiedShare, setCopiedShare] = useState(false);
  const [playlistSort, setPlaylistSort] = useState<'default' | 'most' | 'az'>('default');
  const [showPlaylistSortMenu, setShowPlaylistSortMenu] = useState(false);
  const [activePlaylist, setActivePlaylist] = useState<YTChannelPlaylist | null>(null);
  const [playlistVideos, setPlaylistVideos] = useState<YTVideoResult[]>([]);
  const [playlistLoading, setPlaylistLoading] = useState(false);
  const [expandedPostIds, setExpandedPostIds] = useState<Record<string, boolean>>({});
  const [postImageIndex, setPostImageIndex] = useState<Record<string, number>>({});
  const [votedPolls, setVotedPolls] = useState<Record<string, number>>({});
  const [likedPosts, setLikedPosts] = useState<Record<string, boolean>>({});
  const searchInputRef = useRef<HTMLInputElement>(null);

  const targetKey = `${target.id || ''}|${target.handle || ''}|${target.name || ''}`;

  // Fetch initial channel Home browse payload whenever target changes
  useEffect(() => {
    let cancelled = false;
    setActiveTab('home');
    setChannelData(null);
    setTabItemsCache({});
    setErrorMsg('');
    setShowChannelSearch(false);
    setChannelSearchQuery('');
    setActivePlaylist(null);
    setPlaylistVideos([]);
    setLoadingInitial(true);

    const params = new URLSearchParams({ tab: 'home' });
    if (target.id && target.id.startsWith('UC')) params.set('id', target.id);
    if (target.handle) params.set('handle', target.handle);
    if (target.name) params.set('q', target.name);
    if (target.avatar) params.set('avatar', target.avatar);

    fetch(`/api/media/youtube-channel?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))))
      .then((data: YTChannelBrowseResult) => {
        if (cancelled) return;
        setChannelData(data);
        setTabItemsCache({
          home: {
            videos: Array.isArray(data.videos) ? data.videos : [],
            shorts: Array.isArray(data.shorts) ? data.shorts : [],
            playlists: Array.isArray(data.playlists) ? data.playlists : [],
            posts: Array.isArray(data.posts) ? data.posts : [],
            featuredVideo: data.featuredVideo || null,
          },
        });
        onChannelLoadedRef.current?.(data);

        // Smart channel-aware related video recommendation fetch
        const chanName = data.channel?.name || target.name || '';
        const sampleTitles = (Array.isArray(data.videos) ? data.videos : [])
          .slice(0, 10)
          .map((v) => v.title)
          .filter(Boolean);
        const existingIds = new Set(
          (Array.isArray(data.videos) ? data.videos : []).map((v) => v.id)
        );
        if (data.featuredVideo?.id) existingIds.add(data.featuredVideo.id);

        if (chanName) {
          setLoadingSmartRelated(true);
          const relQuery = buildChannelRelatedQuery(chanName, sampleTitles);
          const relQs = new URLSearchParams({
            q: relQuery,
            uploadDate: 'any',
            type: 'video',
            duration: 'any',
            sortBy: 'relevance',
          });
          fetch(`/api/media/youtube-search?${relQs.toString()}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((relData) => {
              if (cancelled || !relData) return;
              const rawItems = Array.isArray(relData.items)
                ? (relData.items as YTVideoResult[])
                : [];
              const ranked = selectSmartChannelRelatedVideos(
                rawItems,
                chanName,
                existingIds,
                sampleTitles,
                12
              );
              setSmartRelatedVideos(ranked);
            })
            .catch(() => {})
            .finally(() => {
              if (!cancelled) setLoadingSmartRelated(false);
            });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMsg(
            isVi
              ? 'Không thể tải thông tin kênh lúc này. Vui lòng thử lại.'
              : 'Could not load channel profile right now. Please try again.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingInitial(false);
      });

    return () => {
      cancelled = true;
    };
  }, [targetKey, isVi]);

  const fetchChannelTab = React.useCallback(
    async (tabKey: YTChannelTabKey, explicitParams?: string) => {
      if (!channelData?.channel.id) return;
      setLoadingTab(true);
      try {
        const matchedTab = channelData.tabs?.find((t) => t.key === tabKey);
        const tabParams = explicitParams || matchedTab?.params || '';
        const qs = new URLSearchParams({
          id: channelData.channel.id,
          tab: tabKey,
        });
        if (tabParams) qs.set('params', tabParams);
        if (channelData.channel.handle) qs.set('handle', channelData.channel.handle);
        if (channelData.channel.name) qs.set('q', channelData.channel.name);
        if (channelData.channel.avatar) qs.set('avatar', channelData.channel.avatar);

        const res = await fetch(`/api/media/youtube-channel?${qs.toString()}`);
        if (!res.ok) throw new Error('Tab load failed');
        const data: YTChannelBrowseResult = await res.json();
        setTabItemsCache((prev) => ({
          ...prev,
          [tabKey]: {
            videos: Array.isArray(data.videos) ? data.videos : [],
            shorts: Array.isArray(data.shorts) ? data.shorts : [],
            playlists: Array.isArray(data.playlists) ? data.playlists : [],
            posts: Array.isArray(data.posts) ? data.posts : [],
            featuredVideo: data.featuredVideo || null,
          },
        }));
      } catch {
        setTabItemsCache((prev) => ({
          ...prev,
          [tabKey]: { videos: [], shorts: [], playlists: [], posts: [], featuredVideo: null },
        }));
      } finally {
        setLoadingTab(false);
      }
    },
    [channelData]
  );

  // If user clicked a non-home tab while initial channel profile was still loading, fetch it as soon as channelData arrives
  useEffect(() => {
    if (!channelData?.channel.id) return;
    if (activeTab === 'home') return;
    if (tabItemsCache[activeTab]) return;
    void fetchChannelTab(activeTab);
  }, [activeTab, channelData?.channel.id, tabItemsCache, fetchChannelTab]);

  // Fetch non-home tabs lazily on click
  const handleSelectTab = async (tab: YTChannelTabInfo) => {
    setActiveTab(tab.key);
    setShowPlaylistSortMenu(false);
    if (tabItemsCache[tab.key] || !channelData?.channel.id) return;
    await fetchChannelTab(tab.key, tab.params);
  };

  // Open Interactive Playlist Viewer modal & fetch all real videos inside
  const handleOpenPlaylist = async (pl: YTChannelPlaylist) => {
    setActivePlaylist(pl);
    setPlaylistVideos([]);
    setPlaylistLoading(true);
    try {
      const qs = new URLSearchParams();
      if (pl.firstVideoId) qs.set('v', pl.firstVideoId);
      const res = await fetch(
        `/api/media/youtube-playlist/${encodeURIComponent(pl.id)}${qs.toString() ? `?${qs.toString()}` : ''}`
      );
      if (res.ok) {
        const data = await res.json();
        setPlaylistVideos(Array.isArray(data.videos) ? data.videos : []);
      }
    } catch {
      setPlaylistVideos([]);
    } finally {
      setPlaylistLoading(false);
    }
  };

  useEffect(() => {
    if (showChannelSearch) {
      setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [showChannelSearch]);

  const channel = channelData?.channel || {
    id: target.id || '',
    name: target.name,
    handle: target.handle || '',
    avatar: target.avatar || '',
    banner: '',
    subscriberText: '',
    videoCountText: '',
    subscribers: 0,
    verified: false,
    description: '',
    descriptionPreview: '',
    url: target.id ? `https://www.youtube.com/channel/${target.id}` : '',
  };

  const availableTabs: YTChannelTabInfo[] = useMemo(() => {
    if (channelData?.tabs && channelData.tabs.length > 0) {
      return channelData.tabs;
    }
    return [
      { key: 'home', title: isVi ? 'Trang chủ' : 'Home', params: '' },
      { key: 'videos', title: 'Video', params: 'EgZ2aWRlb3PyBgQKAjoA' },
      { key: 'streams', title: isVi ? 'Video phát trực tiếp' : 'Live', params: 'EgdzdHJlYW1z8gYECgJ6AA%3D%3D' },
      { key: 'playlists', title: isVi ? 'Danh sách phát' : 'Playlists', params: 'EglwbGF5bGlzdHPyBgoKCEIGCgIQaCIA' },
      { key: 'posts', title: isVi ? 'Bài đăng' : 'Posts', params: 'EgVwb3N0c_IGBAoCSgA%3D' },
    ];
  }, [channelData?.tabs, isVi]);

  const currentTabData = tabItemsCache[activeTab] || {
    videos: [],
    shorts: [],
    playlists: [],
    posts: [],
    featuredVideo: null,
  };

  const normalizedFilter = channelSearchQuery.trim().toLowerCase();
  const filteredVideos = useMemo(() => {
    const list = currentTabData.videos || [];
    if (!normalizedFilter) return list;
    return list.filter((v) => v.title.toLowerCase().includes(normalizedFilter));
  }, [currentTabData.videos, normalizedFilter]);

  const filteredShorts = useMemo(() => {
    const list = currentTabData.shorts || [];
    if (!normalizedFilter) return list;
    return list.filter((s) => s.title.toLowerCase().includes(normalizedFilter));
  }, [currentTabData.shorts, normalizedFilter]);

  const filteredPlaylists = useMemo(() => {
    const base = (currentTabData.playlists || []).filter((pl) =>
      !normalizedFilter ? true : pl.title.toLowerCase().includes(normalizedFilter)
    );
    if (playlistSort === 'most') {
      return [...base].sort((a, b) => (b.videoCount || 0) - (a.videoCount || 0));
    }
    if (playlistSort === 'az') {
      return [...base].sort((a, b) => a.title.localeCompare(b.title, isVi ? 'vi' : 'en'));
    }
    return base;
  }, [currentTabData.playlists, normalizedFilter, playlistSort, isVi]);

  const filteredPosts = useMemo(() => {
    const list = currentTabData.posts || [];
    if (!normalizedFilter) return list;
    return list.filter((p) => p.text.toLowerCase().includes(normalizedFilter));
  }, [currentTabData.posts, normalizedFilter]);

  const featuredVideo =
    activeTab === 'home' && !normalizedFilter
      ? currentTabData.featuredVideo || filteredVideos[0] || null
      : null;

  const homeRestVideos = useMemo(() => {
    if (activeTab !== 'home') return filteredVideos;
    if (!featuredVideo) return filteredVideos;
    return filteredVideos.filter((v) => v.id !== featuredVideo.id);
  }, [activeTab, filteredVideos, featuredVideo]);

  const subscribed = isSubscribed(channel.name);

  const handleShareChannel = async () => {
    const shareUrl =
      channel.url ||
      (channel.handle ? `https://www.youtube.com/${channel.handle}` : window.location.href);
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 1800);
    } catch {
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 1800);
    }
  };

  const handleRetry = () => {
    setErrorMsg('');
    setLoadingInitial(true);
    const params = new URLSearchParams({ tab: 'home' });
    if (target.id && target.id.startsWith('UC')) params.set('id', target.id);
    if (target.handle) params.set('handle', target.handle);
    if (target.name) params.set('q', target.name);
    fetch(`/api/media/youtube-channel?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))))
      .then((data: YTChannelBrowseResult) => {
        setChannelData(data);
        setTabItemsCache({
          home: {
            videos: data.videos || [],
            shorts: data.shorts || [],
            playlists: data.playlists || [],
            posts: data.posts || [],
            featuredVideo: data.featuredVideo || null,
          },
        });
      })
      .catch(() => {
        setErrorMsg(isVi ? 'Không thể tải kênh. Vui lòng thử lại.' : 'Failed to load channel.');
      })
      .finally(() => setLoadingInitial(false));
  };

  const renderVideoCard = (v: YTVideoResult) => {
    const watchedSec = getWatchedProgress(v.id);
    const pct = computeWatchProgressPercent(watchedSec, v.duration);
    const resumeSec = resolveResumeTimestamp(watchedSec, v.duration);
    const inWL = isVideoInWatchLater(v.id);

    return (
      <div key={v.id} className="group flex flex-col">
        <div className="relative aspect-video rounded-xl bg-zinc-900 overflow-hidden ring-1 ring-white/[0.06]">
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
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
            />
            {v.isLive ? (
              <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-red-600/95 text-[10px] font-bold tracking-wide text-white inline-flex items-center gap-1 shadow">
                <Radio className="w-3 h-3 shrink-0" />
                <span>{isVi ? 'TRỰC TIẾP' : 'LIVE'}</span>
              </span>
            ) : v.duration > 0 ? (
              <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/85 text-[11px] font-semibold text-white tabular-nums">
                {formatPlayerTimecode(v.duration)}
              </span>
            ) : null}
            <div className="hidden sm:flex absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 items-center justify-center transition-opacity">
              <span className="w-10 h-10 rounded-full bg-black/75 border border-white/20 flex items-center justify-center">
                <Play className="w-4 h-4 text-white fill-white ml-0.5" />
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWatchLater(v);
            }}
            aria-label={inWL ? (isVi ? 'Xóa khỏi Xem sau' : 'Remove Watch later') : isVi ? 'Xem sau' : 'Watch later'}
            className={`hidden sm:flex absolute top-2 right-2 p-1.5 rounded-lg border text-xs transition cursor-pointer ${
              inWL
                ? 'bg-red-600 text-white border-red-500 opacity-100'
                : 'bg-black/80 text-zinc-200 border-zinc-700/80 opacity-0 group-hover:opacity-100 hover:bg-black'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
          </button>

          {pct > 0 && (
            <div className="absolute bottom-0 inset-x-0 h-1 bg-zinc-800/90">
              <div className="h-full bg-red-600" style={{ width: `${pct}%` }} />
            </div>
          )}
        </div>

        <div className="pt-2.5 px-0.5 space-y-1">
          <button
            type="button"
            onClick={() => onPlayVideo(v, resumeSec)}
            className="text-left text-[14px] font-semibold text-zinc-100 group-hover:text-white line-clamp-2 leading-snug cursor-pointer"
          >
            {v.title}
          </button>
          <div className="text-xs text-zinc-400 tabular-nums truncate">
            {v.viewText || formatCompactViews(v.views, isVi)}
            {v.uploadedDate && !v.isLive ? ` · ${v.uploadedDate}` : ''}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      data-testid="yt-channel-view"
      className="min-h-full bg-[#09090b] text-zinc-100 pb-24 sm:pb-12"
    >
      {/* Top Channel Action Header Bar (Matches YouTube Mobile & Desktop, flush at top:0) */}
      <div className="sticky top-0 z-20 bg-[#0f0f0f] border-b border-white/[0.08] px-3 sm:px-6 h-12 sm:h-13 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            data-testid="yt-channel-back-btn"
            aria-label={isVi ? 'Quay lại' : 'Go back'}
            className="w-9 h-9 rounded-full hover:bg-white/[0.08] flex items-center justify-center text-zinc-100 transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          {showChannelSearch ? (
            <div className="flex-1 flex items-center gap-2 bg-zinc-900 border border-zinc-700/80 rounded-full px-3 h-9 max-w-md">
              <Search className="w-4 h-4 text-zinc-400 shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={channelSearchQuery}
                onChange={(e) => setChannelSearchQuery(e.target.value)}
                placeholder={isVi ? `Tìm trong kênh ${channel.name}...` : `Search in ${channel.name}...`}
                className="flex-1 bg-transparent text-sm text-white placeholder-zinc-500 outline-none min-w-0"
              />
              {channelSearchQuery && (
                <button
                  type="button"
                  onClick={() => setChannelSearchQuery('')}
                  aria-label={isVi ? 'Xóa tìm kiếm' : 'Clear search'}
                  className="text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          ) : (
            <span className="text-sm sm:text-base font-semibold text-white truncate">
              {channel.name}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setShowChannelSearch((v) => !v);
              if (showChannelSearch) setChannelSearchQuery('');
            }}
            aria-label={isVi ? 'Tìm video trong kênh' : 'Search channel videos'}
            className="w-9 h-9 rounded-full hover:bg-white/[0.08] flex items-center justify-center text-zinc-200 transition cursor-pointer"
          >
            {showChannelSearch ? <X className="w-4.5 h-4.5" /> : <Search className="w-4.5 h-4.5" />}
          </button>
          <button
            type="button"
            onClick={handleShareChannel}
            aria-label={isVi ? 'Chia sẻ kênh' : 'Share channel'}
            className="w-9 h-9 rounded-full hover:bg-white/[0.08] flex items-center justify-center text-zinc-200 transition cursor-pointer"
          >
            {copiedShare ? (
              <Check className="w-4.5 h-4.5 text-emerald-400" />
            ) : (
              <Share2 className="w-4.5 h-4.5" />
            )}
          </button>
        </div>
      </div>

      {/* Main Channel Container */}
      <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-3 sm:pt-5">
        {/* Channel Banner */}
        <div
          data-testid="yt-channel-banner"
          className="w-full aspect-[4/1] sm:aspect-[5.6/1] rounded-2xl overflow-hidden bg-gradient-to-r from-zinc-900 via-zinc-800/80 to-zinc-900 border border-white/[0.07] relative"
        >
          {loadingInitial ? (
            <div className="w-full h-full bg-zinc-900 animate-pulse" />
          ) : channel.banner ? (
            <img
              src={channel.banner}
              alt={`${channel.name} banner`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-zinc-900 via-[#15151a] to-zinc-950">
              <span className="text-lg sm:text-2xl font-bold tracking-tight text-zinc-600/80 select-none">
                {channel.handle || channel.name}
              </span>
            </div>
          )}
        </div>

        {/* Channel Identity Block (Matches YouTube Android & Web Layout) */}
        <div className="mt-4 sm:mt-6 flex items-start gap-3.5 sm:gap-5">
          {/* Circular Avatar */}
          <div className="w-[72px] h-[72px] sm:w-28 sm:h-28 rounded-full bg-zinc-900 border border-white/10 overflow-hidden shrink-0 flex items-center justify-center text-2xl font-bold text-white shadow-sm">
            {channel.avatar ? (
              <img
                src={channel.avatar}
                alt={channel.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              channel.name.slice(0, 1).toUpperCase()
            )}
          </div>

          {/* Identity Details */}
          <div className="min-w-0 flex-1 pt-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <h1
                data-testid="yt-channel-name"
                className="text-[22px] sm:text-3xl font-bold tracking-tight text-white leading-tight truncate"
              >
                {channel.name}
              </h1>
              {channel.verified && (
                <span
                  data-testid="yt-channel-verified"
                  title={isVi ? 'Kênh đã xác minh' : 'Verified channel'}
                  className="inline-flex items-center justify-center w-4.5 h-4.5 sm:w-5 sm:h-5 rounded-full bg-zinc-100 text-zinc-950 shrink-0"
                >
                  <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[3]" />
                </span>
              )}
            </div>

            {channel.handle && (
              <div
                data-testid="yt-channel-handle"
                className="text-[13px] sm:text-sm font-medium text-zinc-200 mt-0.5 truncate"
              >
                {channel.handle}
              </div>
            )}

            <div
              data-testid="yt-channel-stats"
              className="text-[12.5px] sm:text-[13px] text-zinc-400 mt-1 flex items-center gap-1.5 flex-wrap tabular-nums"
            >
              {loadingInitial && !channel.subscriberText ? (
                <span className="h-3.5 w-44 bg-zinc-800 rounded animate-pulse inline-block" />
              ) : (
                <>
                  {channel.subscriberText && <span>{channel.subscriberText}</span>}
                  {channel.subscriberText && channel.videoCountText && (
                    <span className="text-zinc-600">•</span>
                  )}
                  {channel.videoCountText && <span>{channel.videoCountText}</span>}
                </>
              )}
            </div>

            {/* Desktop inline bio preview + action buttons */}
            <div className="hidden sm:block mt-2.5 space-y-3">
              {(channel.descriptionPreview || channel.description) && (
                <button
                  type="button"
                  onClick={() => setShowAboutModal(true)}
                  className="text-left text-[13px] text-zinc-400 hover:text-zinc-200 transition flex items-center gap-1 max-w-2xl cursor-pointer"
                >
                  <span className="truncate">{channel.descriptionPreview || channel.description}</span>
                  <span className="text-zinc-100 font-semibold shrink-0">
                    {isVi ? '...xem thêm' : '...more'}
                  </span>
                </button>
              )}

              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  data-testid="yt-channel-subscribe-btn"
                  onClick={() =>
                    onToggleSubscribe({
                      name: channel.name,
                      handle: channel.handle || undefined,
                      avatar: channel.avatar || undefined,
                    })
                  }
                  className={`h-9 px-4 rounded-full text-[13px] font-semibold inline-flex items-center gap-2 transition cursor-pointer ${
                    subscribed
                      ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-white/10'
                      : 'bg-white hover:bg-zinc-200 text-zinc-950'
                  }`}
                >
                  <AnimatedActionIcon
                    kind="subscribe"
                    active={subscribed}
                    tone="light"
                  >
                    {subscribed ? (
                      <BellRing className="w-4 h-4" />
                    ) : (
                      <Bell className="w-4 h-4" />
                    )}
                  </AnimatedActionIcon>
                  <span>{subscribed ? (isVi ? 'Đã đăng ký' : 'Subscribed') : isVi ? 'Đăng ký' : 'Subscribe'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleShareChannel}
                  className="h-9 px-4 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-white/[0.08] text-[13px] font-medium text-zinc-200 inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  {copiedShare ? (
                    <>
                      <AnimatedActionIcon kind="share" active={copiedShare}>
                        <Check className="w-4 h-4 text-emerald-400" />
                      </AnimatedActionIcon>
                      <span>{isVi ? 'Đã sao chép' : 'Copied'}</span>
                    </>
                  ) : (
                    <>
                      <AnimatedActionIcon kind="share">
                        <Share2 className="w-4 h-4" />
                      </AnimatedActionIcon>
                      <span>{isVi ? 'Chia sẻ kênh' : 'Share channel'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Bio Snippet & Action Buttons (Matches Attached Screenshot Exactly) */}
        <div className="sm:hidden mt-3 space-y-3">
          {(channel.descriptionPreview || channel.description) && (
            <button
              type="button"
              onClick={() => setShowAboutModal(true)}
              className="w-full text-left text-[13px] text-zinc-400 flex items-center gap-1 cursor-pointer"
            >
              <span className="truncate">{channel.descriptionPreview || channel.description}</span>
              <span className="text-zinc-100 font-semibold shrink-0">
                {isVi ? '...xem thêm' : '...more'}
              </span>
            </button>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="yt-channel-subscribe-btn-mobile"
              onClick={() =>
                onToggleSubscribe({
                  name: channel.name,
                  handle: channel.handle || undefined,
                  avatar: channel.avatar || undefined,
                })
              }
              className={`flex-1 h-10 px-4 rounded-full text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                subscribed
                  ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-white/10'
                  : 'bg-white hover:bg-zinc-200 text-zinc-950'
              }`}
            >
              <AnimatedActionIcon
                kind="subscribe"
                active={subscribed}
                tone="light"
              >
                {subscribed ? (
                  <BellRing className="w-4 h-4" />
                ) : (
                  <Bell className="w-4 h-4" />
                )}
              </AnimatedActionIcon>
              <span>{subscribed ? (isVi ? 'Đã đăng ký' : 'Subscribed') : isVi ? 'Đăng ký' : 'Subscribe'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAboutModal(true)}
              className="h-10 px-4 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-white/[0.08] text-[13px] font-medium text-zinc-200 inline-flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0"
            >
              <span>{isVi ? 'Giới thiệu' : 'About'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Sticky Underline Tab Bar (Trang chủ | Video | Shorts | Video phát trực tiếp) */}
      <div className="sticky top-12 sm:top-13 z-10 mt-4 sm:mt-5 bg-[#0f0f0f] border-b border-white/[0.08]">
        <div
          role="tablist"
          aria-label={isVi ? 'Mục của kênh' : 'Channel sections'}
          className="max-w-6xl mx-auto px-3 sm:px-6 flex items-center gap-5 sm:gap-7 overflow-x-auto no-scrollbar"
        >
          {availableTabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`yt-channel-tab-${tab.key}`}
                onClick={() => handleSelectTab(tab)}
                className={`relative py-3 text-[14px] font-semibold whitespace-nowrap transition cursor-pointer ${
                  active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.title}
                {active && (
                  <span className="absolute bottom-0 inset-x-0 h-[2.5px] rounded-full bg-white" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content Area */}
      <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6">
        {errorMsg ? (
          <div className="rounded-xl border border-white/[0.08] bg-[#111115] p-8 text-center space-y-3">
            <p className="text-sm text-zinc-300">{errorMsg}</p>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white text-zinc-950 text-xs font-semibold hover:bg-zinc-200 transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{isVi ? 'Thử lại' : 'Retry'}</span>
            </button>
          </div>
        ) : loadingInitial || loadingTab ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="space-y-2.5 animate-pulse">
                <div className="aspect-video rounded-xl bg-zinc-900" />
                <div className="h-3.5 bg-zinc-800 rounded w-5/6" />
                <div className="h-3 bg-zinc-800/70 rounded w-1/2" />
              </div>
            ))}
          </div>
        ) : activeTab === 'shorts' ? (
          filteredShorts.length === 0 ? (
            <div className="rounded-xl border border-white/[0.06] bg-[#111115] p-10 text-center text-sm text-zinc-400">
              {isVi ? 'Kênh này chưa có video Shorts nào.' : 'No Shorts found on this channel.'}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
              {filteredShorts.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onPlayShortsList(filteredShorts, idx)}
                  className="group text-left flex flex-col cursor-pointer"
                >
                  <div className="relative aspect-[9/16] rounded-xl overflow-hidden bg-zinc-900 border border-white/[0.07]">
                    <img
                      src={s.cover}
                      alt={s.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
                    <div className="absolute bottom-2 inset-x-2.5">
                      <p className="text-xs font-semibold text-white line-clamp-2 leading-snug">
                        {s.title}
                      </p>
                      {s.viewText && (
                        <p className="text-[11px] text-zinc-300 mt-0.5 tabular-nums">{s.viewText}</p>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )
        ) : activeTab === 'playlists' ? (
          <div data-testid="yt-channel-playlists-tab" className="space-y-4">
            {/* Sort Bar Matching Screenshot 1 ("Sắp xếp theo") */}
            <div className="flex items-center justify-between gap-3">
              <div className="relative">
                <button
                  type="button"
                  data-testid="yt-channel-playlists-sort-btn"
                  onClick={() => setShowPlaylistSortMenu((v) => !v)}
                  className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-100 hover:text-white py-1.5 px-2 -ml-2 rounded-lg hover:bg-white/[0.06] transition cursor-pointer"
                >
                  <ArrowUpDown className="w-4 h-4 text-zinc-300" />
                  <span>
                    {isVi ? 'Sắp xếp theo' : 'Sort by'}
                    {playlistSort === 'most'
                      ? isVi
                        ? ' · Nhiều video nhất'
                        : ' · Most videos'
                      : playlistSort === 'az'
                      ? ' · A-Z'
                      : ''}
                  </span>
                </button>
                {showPlaylistSortMenu && (
                  <div className="absolute left-0 top-full mt-1.5 z-30 w-48 rounded-xl bg-[#16161b] border border-white/10 shadow-2xl py-1.5 text-xs">
                    {[
                      { id: 'default' as const, label: isVi ? 'Mặc định (Mới cập nhật)' : 'Default (Recently updated)' },
                      { id: 'most' as const, label: isVi ? 'Nhiều video nhất' : 'Most videos' },
                      { id: 'az' as const, label: isVi ? 'Tên A – Z' : 'Name A – Z' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setPlaylistSort(opt.id);
                          setShowPlaylistSortMenu(false);
                        }}
                        className={`w-full px-3.5 py-2 text-left flex items-center justify-between transition cursor-pointer ${
                          playlistSort === opt.id
                            ? 'bg-white/10 text-white font-semibold'
                            : 'text-zinc-300 hover:bg-white/[0.06]'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {playlistSort === opt.id && <Check className="w-3.5 h-3.5 text-white" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <span className="text-xs text-zinc-500 tabular-nums">
                {filteredPlaylists.length} {isVi ? 'danh sách phát' : 'playlists'}
              </span>
            </div>

            {filteredPlaylists.length === 0 ? (
              <div className="rounded-xl border border-white/[0.06] bg-[#111115] p-10 text-center text-sm text-zinc-400">
                {isVi ? 'Kênh này chưa có danh sách phát nào.' : 'No playlists found on this channel.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                {filteredPlaylists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    data-testid="yt-channel-playlist-card"
                    onClick={() => void handleOpenPlaylist(pl)}
                    className="group flex items-start gap-3.5 text-left p-2 -mx-2 rounded-xl hover:bg-white/[0.05] transition cursor-pointer"
                  >
                    {/* Authentic YouTube Stacked Playlist Thumbnail */}
                    <div className="w-[164px] sm:w-[196px] shrink-0 pt-1.5 relative">
                      <div className="absolute top-0 inset-x-3 h-2 rounded-t-lg bg-zinc-700/80 border-t border-white/15" />
                      <div className="relative aspect-video rounded-xl overflow-hidden bg-zinc-900 ring-1 ring-white/[0.08]">
                        {pl.cover ? (
                          <img
                            src={pl.cover}
                            alt={pl.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-zinc-900">
                            <ListVideo className="w-7 h-7 text-zinc-600" />
                          </div>
                        )}
                        <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-md bg-black/85 backdrop-blur-xs text-[11px] font-semibold text-white inline-flex items-center gap-1 tabular-nums">
                          <ListVideo className="w-3.5 h-3.5 shrink-0" />
                          <span>{pl.videoCount > 0 ? pl.videoCount : pl.videoCountText || '—'}</span>
                        </span>
                      </div>
                    </div>

                    <div className="min-w-0 flex-1 pt-2 space-y-1">
                      <h3 className="text-[14.5px] sm:text-[15px] font-semibold text-white group-hover:text-zinc-100 line-clamp-2 leading-snug">
                        {pl.title}
                      </h3>
                      <p className="text-xs text-zinc-400 truncate">
                        {pl.author || channel.name} · {isVi ? 'Danh sách phát' : 'Playlist'}
                      </p>
                      {pl.updatedText && (
                        <p className="text-xs text-zinc-500 truncate">{pl.updatedText}</p>
                      )}
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-300 group-hover:text-white pt-1">
                        <Play className="w-3 h-3 fill-current" />
                        <span>{isVi ? 'Xem toàn bộ danh sách' : 'View full playlist'}</span>
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : activeTab === 'posts' ? (
          <div data-testid="yt-channel-posts-tab" className="max-w-2xl space-y-4">
            {filteredPosts.length === 0 ? (
              <div className="rounded-xl border border-white/[0.06] bg-[#111115] p-10 text-center text-sm text-zinc-400">
                {isVi ? 'Kênh này chưa có bài đăng cộng đồng nào.' : 'No community posts found on this channel.'}
              </div>
            ) : (
              filteredPosts.map((post) => {
                const isExpanded = Boolean(expandedPostIds[post.id]);
                const isLong = post.text.length > 260;
                const displayText = isLong && !isExpanded ? `${post.text.slice(0, 260).trimEnd()}...` : post.text;
                const imgIdx = postImageIndex[post.id] || 0;
                const totalImgs = post.images.length;
                const liked = Boolean(likedPosts[post.id]);
                const votedIdx = votedPolls[post.id];

                return (
                  <article
                    key={post.id}
                    data-testid="yt-channel-post-card"
                    className="rounded-2xl bg-[#111115] border border-white/[0.08] p-4 sm:p-5 space-y-3"
                  >
                    {/* Post Author Header */}
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-zinc-800 border border-white/10 overflow-hidden shrink-0 flex items-center justify-center text-xs font-bold text-white">
                        {post.authorAvatar || channel.avatar ? (
                          <img
                            src={post.authorAvatar || channel.avatar}
                            alt={post.author}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          post.author.slice(0, 1).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[13.5px] font-semibold text-white truncate">
                            {post.author || channel.name}
                          </span>
                          {post.publishedTime && (
                            <span className="text-xs text-zinc-500 shrink-0">{post.publishedTime}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Post Body Text */}
                    {post.text && (
                      <div className="text-[14px] text-zinc-100 whitespace-pre-line leading-relaxed break-words">
                        {displayText}
                        {isLong && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedPostIds((prev) => ({ ...prev, [post.id]: !prev[post.id] }))
                            }
                            className="ml-1.5 text-zinc-400 hover:text-white font-semibold cursor-pointer"
                          >
                            {isExpanded ? (isVi ? 'Ẩn bớt' : 'Show less') : isVi ? 'Đọc thêm' : 'Read more'}
                          </button>
                        )}
                      </div>
                    )}

                    {/* Single Image or Multi-Image Gallery with 1/N Badge */}
                    {totalImgs > 0 && (
                      <div className="relative rounded-xl overflow-hidden bg-zinc-950 border border-white/[0.07]">
                        <img
                          src={post.images[Math.min(imgIdx, totalImgs - 1)]}
                          alt=""
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full max-h-[460px] object-contain bg-black"
                        />
                        {totalImgs > 1 && (
                          <>
                            <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-black/80 border border-white/15 text-[11px] font-semibold text-white tabular-nums">
                              {imgIdx + 1}/{totalImgs}
                            </span>
                            {imgIdx > 0 && (
                              <button
                                type="button"
                                aria-label={isVi ? 'Ảnh trước' : 'Previous image'}
                                onClick={() =>
                                  setPostImageIndex((prev) => ({
                                    ...prev,
                                    [post.id]: Math.max(0, (prev[post.id] || 0) - 1),
                                  }))
                                }
                                className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/75 hover:bg-black text-white border border-white/15 flex items-center justify-center cursor-pointer"
                              >
                                <ChevronLeft className="w-4 h-4" />
                              </button>
                            )}
                            {imgIdx < totalImgs - 1 && (
                              <button
                                type="button"
                                aria-label={isVi ? 'Ảnh tiếp theo' : 'Next image'}
                                onClick={() =>
                                  setPostImageIndex((prev) => ({
                                    ...prev,
                                    [post.id]: Math.min(totalImgs - 1, (prev[post.id] || 0) + 1),
                                  }))
                                }
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/75 hover:bg-black text-white border border-white/15 flex items-center justify-center cursor-pointer"
                              >
                                <ChevronRight className="w-4 h-4" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    {/* Interactive Community Poll */}
                    {Array.isArray(post.pollChoices) && post.pollChoices.length > 0 && (
                      <div className="space-y-2 pt-1">
                        {post.pollChoices.map((choice, cIdx) => {
                          const selected = votedIdx === cIdx;
                          return (
                            <button
                              key={`${post.id}-poll-${cIdx}`}
                              type="button"
                              onClick={() =>
                                setVotedPolls((prev) => ({ ...prev, [post.id]: cIdx }))
                              }
                              className={`w-full px-3.5 py-2.5 rounded-xl border text-left text-[13px] font-medium flex items-center justify-between gap-2 transition cursor-pointer ${
                                selected
                                  ? 'bg-white/12 border-white/40 text-white'
                                  : 'bg-zinc-900/70 hover:bg-zinc-800/80 border-white/[0.08] text-zinc-200'
                              }`}
                            >
                              <span>{choice}</span>
                              {selected && <Check className="w-4 h-4 text-white shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Attached Video Preview Card */}
                    {post.attachedVideo && (
                      <button
                        type="button"
                        onClick={() => onPlayVideo(post.attachedVideo!, 0)}
                        className="w-full rounded-xl bg-zinc-900/80 hover:bg-zinc-800/80 border border-white/[0.08] p-2.5 flex items-center gap-3 text-left transition cursor-pointer"
                      >
                        <div className="w-32 sm:w-40 aspect-video rounded-lg overflow-hidden bg-black relative shrink-0">
                          <img
                            src={upgradeYouTubeThumbnailUrl(post.attachedVideo.cover, post.attachedVideo.id)}
                            alt={post.attachedVideo.title}
                            referrerPolicy="no-referrer"
                            onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, post.attachedVideo!.id)}
                            onError={(e) => handleYouTubeThumbError(e.currentTarget, post.attachedVideo!.id)}
                            className="w-full h-full object-cover"
                          />
                          {post.attachedVideo.duration > 0 && (
                            <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/85 text-[10px] font-semibold text-white tabular-nums">
                              {formatPlayerTimecode(post.attachedVideo.duration)}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-[13px] font-semibold text-white line-clamp-2 leading-snug">
                            {post.attachedVideo.title}
                          </div>
                          <div className="text-xs text-zinc-400 truncate">
                            {post.attachedVideo.author}
                            {post.attachedVideo.viewText ? ` · ${post.attachedVideo.viewText}` : ''}
                          </div>
                        </div>
                      </button>
                    )}

                    {/* Like & Comment Footer */}
                    <div className="flex items-center gap-4 pt-1 text-xs text-zinc-400">
                      <button
                        type="button"
                        onClick={() =>
                          setLikedPosts((prev) => ({ ...prev, [post.id]: !prev[post.id] }))
                        }
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 -ml-2 rounded-full transition cursor-pointer ${
                          liked
                            ? 'bg-white/15 text-white font-semibold'
                            : 'hover:bg-white/[0.06] text-zinc-300'
                        }`}
                      >
                        <AnimatedActionIcon kind="like" active={liked} tone="crimson" compact>
                          <ThumbsUp className={`w-3.5 h-3.5 ${liked ? 'fill-white' : ''}`} />
                        </AnimatedActionIcon>
                        <span className="tabular-nums">
                          {post.voteCountText || (liked ? '1' : isVi ? 'Thích' : 'Like')}
                        </span>
                      </button>
                      {post.commentCountText && (
                        <span className="inline-flex items-center gap-1.5 text-zinc-400 tabular-nums">
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>{post.commentCountText}</span>
                        </span>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Home Featured Hero Video (Matches User's Attached YouTube Screenshot!) */}
            {featuredVideo && (
              <div
                data-testid="yt-channel-featured"
                className="border-b border-white/[0.08] pb-6"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
                  <button
                    type="button"
                    onClick={() => onPlayVideo(featuredVideo, 0)}
                    className="lg:col-span-6 xl:col-span-5 group relative aspect-video w-full rounded-xl overflow-hidden bg-zinc-900 ring-1 ring-white/[0.08] block text-left cursor-pointer"
                  >
                    <img
                      src={upgradeYouTubeThumbnailUrl(featuredVideo.cover, featuredVideo.id, {
                        isLive: featuredVideo.isLive,
                      })}
                      alt={featuredVideo.title}
                      referrerPolicy="no-referrer"
                      onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, featuredVideo.id)}
                      onError={(e) => handleYouTubeThumbError(e.currentTarget, featuredVideo.id)}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    />
                    {featuredVideo.isLive ? (
                      <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-red-600 text-[11px] font-bold text-white inline-flex items-center gap-1 shadow">
                        <Radio className="w-3 h-3" />
                        <span>{isVi ? 'TRỰC TIẾP' : 'LIVE'}</span>
                      </span>
                    ) : featuredVideo.duration > 0 ? (
                      <span className="absolute bottom-2.5 right-2.5 px-1.5 py-0.5 rounded bg-black/85 text-xs font-semibold text-white tabular-nums">
                        {formatPlayerTimecode(featuredVideo.duration)}
                      </span>
                    ) : null}
                    <div className="hidden sm:flex absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 items-center justify-center transition-opacity">
                      <span className="w-12 h-12 rounded-full bg-black/75 border border-white/20 flex items-center justify-center">
                        <Play className="w-5 h-5 text-white fill-white ml-0.5" />
                      </span>
                    </div>
                  </button>

                  <div className="lg:col-span-6 xl:col-span-7 flex gap-3 items-start">
                    {channel.avatar && (
                      <img
                        src={channel.avatar}
                        alt={channel.name}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover border border-white/10 shrink-0 sm:hidden"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <span className="hidden sm:inline-block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        {isVi ? 'Video nổi bật' : 'Featured video'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onPlayVideo(featuredVideo, 0)}
                        className="block text-left text-[15px] sm:text-lg font-bold text-white hover:text-zinc-200 leading-snug line-clamp-2 cursor-pointer"
                      >
                        {featuredVideo.title}
                      </button>
                      <div className="text-xs sm:text-[13px] text-zinc-400 flex items-center gap-1.5 flex-wrap tabular-nums">
                        <span>{channel.name}</span>
                        {(featuredVideo.viewText || featuredVideo.views) && (
                          <>
                            <span className="text-zinc-600">•</span>
                            <span>
                              {featuredVideo.viewText ||
                                formatCompactViews(featuredVideo.views, isVi)}
                            </span>
                          </>
                        )}
                        {featuredVideo.uploadedDate && !featuredVideo.isLive && (
                          <>
                            <span className="text-zinc-600">•</span>
                            <span>{featuredVideo.uploadedDate}</span>
                          </>
                        )}
                      </div>
                      {featuredVideo.shortDescription && (
                        <p className="hidden sm:block text-[13px] text-zinc-400 line-clamp-3 pt-1 leading-relaxed">
                          {featuredVideo.shortDescription}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Home Shorts Shelf (if channel features Shorts on Home) */}
            {activeTab === 'home' && filteredShorts.length > 0 && (
              <div className="space-y-3 border-b border-white/[0.08] pb-6">
                <div className="flex items-center gap-2">
                  <YouTubeShortsIcon className="w-5 h-5 text-red-500" />
                  <h2 className="text-base font-bold text-white">Shorts</h2>
                </div>
                <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
                  {filteredShorts.slice(0, 12).map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onPlayShortsList(filteredShorts, idx)}
                      className="w-[138px] sm:w-[162px] shrink-0 group text-left cursor-pointer"
                    >
                      <div className="relative aspect-[9/16] rounded-xl overflow-hidden bg-zinc-900 border border-white/[0.07]">
                        <img
                          src={upgradeYouTubeThumbnailUrl(s.cover, s.id, { isShort: true })}
                          alt={s.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, s.id)}
                          onError={(e) => handleYouTubeThumbError(e.currentTarget, s.id)}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/85 to-transparent" />
                        <div className="absolute bottom-2 inset-x-2">
                          <p className="text-xs font-semibold text-white line-clamp-2 leading-snug">
                            {s.title}
                          </p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Main Video Grid */}
            {homeRestVideos.length === 0 && !featuredVideo ? (
              <div className="rounded-xl border border-white/[0.06] bg-[#111115] p-10 text-center text-sm text-zinc-400">
                {normalizedFilter
                  ? isVi
                    ? `Không tìm thấy video nào khớp "${channelSearchQuery}".`
                    : `No videos matching "${channelSearchQuery}".`
                  : activeTab === 'streams'
                  ? isVi
                    ? 'Kênh chưa có buổi phát trực tiếp nào gần đây.'
                    : 'No live streams found on this channel.'
                  : isVi
                  ? 'Chưa có video nào trong mục này.'
                  : 'No videos found in this tab.'}
              </div>
            ) : homeRestVideos.length > 0 ? (
              <div className="space-y-3">
                {activeTab === 'home' && (
                  <h2 className="text-base font-bold text-white">
                    {isVi ? 'Video dành cho bạn' : 'Videos'}
                  </h2>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
                  {homeRestVideos.map(renderVideoCard)}
                </div>
              </div>
            ) : null}

            {/* Smart Channel-Aware Related Videos Shelf (Shown on Channel Home Tab) */}
            {activeTab === 'home' && !normalizedFilter && (loadingSmartRelated || smartRelatedVideos.length > 0) && (
              <div
                data-testid="yt-channel-smart-related-section"
                className="pt-6 border-t border-white/[0.08] space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-white">
                      {isVi
                        ? `Video liên quan đến ${channel.name}`
                        : `Related to ${channel.name}`}
                    </h2>
                    <p className="text-xs text-zinc-400">
                      {isVi
                        ? 'Đề xuất thông minh dựa trên chủ đề và phong cách nội dung của kênh này'
                        : 'Smart recommendations based on this channel’s topics and style'}
                    </p>
                  </div>
                </div>
                {loadingSmartRelated && smartRelatedVideos.length === 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="space-y-2 animate-pulse">
                        <div className="aspect-video rounded-xl bg-zinc-900" />
                        <div className="h-3.5 bg-zinc-800 rounded w-5/6" />
                        <div className="h-3 bg-zinc-800/70 rounded w-1/2" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
                    {smartRelatedVideos.map(renderVideoCard)}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* About Channel Description Modal */}
      {showAboutModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowAboutModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={isVi ? 'Giới thiệu kênh' : 'About channel'}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl bg-[#121216] border border-white/10 p-5 sm:p-6 space-y-4 max-h-[80vh] overflow-y-auto shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-bold text-white">
                {isVi ? `Giới thiệu · ${channel.name}` : `About · ${channel.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setShowAboutModal(false)}
                aria-label={isVi ? 'Đóng' : 'Close'}
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-sm text-zinc-200 whitespace-pre-line leading-relaxed">
              {channel.description ||
                (isVi ? 'Kênh chưa cập nhật mô tả.' : 'No channel description provided.')}
            </div>

            <div className="pt-3 border-t border-white/[0.08] space-y-2 text-xs text-zinc-400">
              {channel.handle && (
                <div>
                  <span className="text-zinc-500">{isVi ? 'Tên định danh: ' : 'Handle: '}</span>
                  <span className="text-zinc-200 font-medium">{channel.handle}</span>
                </div>
              )}
              {channel.subscriberText && (
                <div>
                  <span className="text-zinc-500">{isVi ? 'Người đăng ký: ' : 'Subscribers: '}</span>
                  <span className="text-zinc-200 font-medium">{channel.subscriberText}</span>
                </div>
              )}
              {channel.videoCountText && (
                <div>
                  <span className="text-zinc-500">{isVi ? 'Tổng số video: ' : 'Total videos: '}</span>
                  <span className="text-zinc-200 font-medium">{channel.videoCountText}</span>
                </div>
              )}
              {channel.url && (
                <a
                  href={channel.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-zinc-200 hover:text-white pt-1 font-medium"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{channel.url}</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Interactive Playlist Viewer Modal (Plays all real songs/videos inside any channel playlist) */}
      {activePlaylist && (
        <div
          data-testid="yt-channel-playlist-modal"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setActivePlaylist(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={activePlaylist.title}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl bg-[#111115] border border-white/10 max-h-[86vh] flex flex-col overflow-hidden shadow-2xl"
          >
            {/* Playlist Header */}
            <div className="p-4 sm:p-5 border-b border-white/[0.08] flex items-start justify-between gap-3 shrink-0">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-24 sm:w-28 aspect-video rounded-lg overflow-hidden bg-zinc-900 border border-white/10 shrink-0">
                  {activePlaylist.cover ? (
                    <img
                      src={upgradeYouTubeThumbnailUrl(activePlaylist.cover, activePlaylist.firstVideoId)}
                      alt={activePlaylist.title}
                      referrerPolicy="no-referrer"
                      onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, activePlaylist.firstVideoId)}
                      onError={(e) => handleYouTubeThumbError(e.currentTarget, activePlaylist.firstVideoId)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <ListVideo className="w-5 h-5 text-zinc-500" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 space-y-1">
                  <h3 className="text-base sm:text-lg font-bold text-white leading-snug line-clamp-2">
                    {activePlaylist.title}
                  </h3>
                  <div className="text-xs text-zinc-400 tabular-nums">
                    {activePlaylist.author || channel.name} ·{' '}
                    {playlistVideos.length > 0
                      ? `${playlistVideos.length} video`
                      : activePlaylist.videoCountText || `${activePlaylist.videoCount} video`}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      data-testid="yt-playlist-play-all-btn"
                      disabled={playlistVideos.length === 0}
                      onClick={() => {
                        if (playlistVideos.length === 0) return;
                        if (onPlayPlaylist) onPlayPlaylist(playlistVideos, 0);
                        else onPlayVideo(playlistVideos[0], 0);
                        setActivePlaylist(null);
                      }}
                      className="h-8 px-4 rounded-full bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40"
                    >
                      <Play className="w-3.5 h-3.5 fill-zinc-950" />
                      <span>{isVi ? 'Phát tất cả' : 'Play all'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={playlistVideos.length < 2}
                      onClick={() => {
                        if (playlistVideos.length === 0) return;
                        const shuffled = [...playlistVideos].sort(() => Math.random() - 0.5);
                        if (onPlayPlaylist) onPlayPlaylist(shuffled, 0);
                        else onPlayVideo(shuffled[0], 0);
                        setActivePlaylist(null);
                      }}
                      className="h-8 px-3.5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      <span>{isVi ? 'Trộn bài' : 'Shuffle'}</span>
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActivePlaylist(null)}
                aria-label={isVi ? 'Đóng danh sách phát' : 'Close playlist'}
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Playlist Video Rows */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-1.5">
              {playlistLoading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-zinc-400 text-xs">
                  <Loader2 className="w-5 h-5 animate-spin text-white" />
                  <span>{isVi ? 'Đang tải danh sách video...' : 'Loading playlist videos...'}</span>
                </div>
              ) : playlistVideos.length === 0 ? (
                <div className="py-10 text-center text-xs text-zinc-400 space-y-3">
                  <p>
                    {isVi
                      ? 'Không thể tải chi tiết danh sách phát này.'
                      : 'Could not load videos for this playlist.'}
                  </p>
                  {activePlaylist.firstVideoId && (
                    <button
                      type="button"
                      onClick={() => {
                        onPlayVideo(
                          {
                            id: activePlaylist.firstVideoId!,
                            title: activePlaylist.title,
                            author: activePlaylist.author || channel.name,
                            duration: 0,
                            cover: activePlaylist.cover,
                            url: `https://www.youtube.com/watch?v=${activePlaylist.firstVideoId}`,
                          },
                          0
                        );
                        setActivePlaylist(null);
                      }}
                      className="px-4 py-2 rounded-full bg-white text-zinc-950 font-semibold cursor-pointer"
                    >
                      {isVi ? 'Phát video đầu tiên' : 'Play first video'}
                    </button>
                  )}
                </div>
              ) : (
                playlistVideos.map((vid, idx) => (
                  <button
                    key={vid.id}
                    type="button"
                    data-testid="yt-playlist-video-row"
                    onClick={() => {
                      if (onPlayPlaylist) onPlayPlaylist(playlistVideos, idx);
                      else onPlayVideo(vid, 0);
                      setActivePlaylist(null);
                    }}
                    className="w-full p-2 rounded-xl hover:bg-white/[0.06] flex items-center gap-3 text-left transition cursor-pointer group"
                  >
                    <span className="w-5 text-center text-xs text-zinc-500 font-mono tabular-nums shrink-0">
                      {idx + 1}
                    </span>
                    <div className="w-28 sm:w-32 aspect-video rounded-lg overflow-hidden bg-zinc-900 relative shrink-0">
                      <img
                        src={upgradeYouTubeThumbnailUrl(vid.cover, vid.id)}
                        alt={vid.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, vid.id)}
                        onError={(e) => handleYouTubeThumbError(e.currentTarget, vid.id)}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                      />
                      {vid.duration > 0 && (
                        <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/85 text-[10px] font-semibold text-white tabular-nums">
                          {formatPlayerTimecode(vid.duration)}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-[13px] font-semibold text-zinc-100 group-hover:text-white line-clamp-2 leading-snug">
                        {vid.title}
                      </div>
                      <div className="text-xs text-zinc-400 truncate">{vid.author}</div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
