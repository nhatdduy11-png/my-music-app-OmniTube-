import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  Tv,
  Play,
  Download,
  ThumbsUp,
  ThumbsDown,
  Share2,
  MoreHorizontal,
  MessageSquare,
  ChevronDown,
  Link2,
  Flame,
  Check,
  Loader2,
  ArrowLeft,
  X,
  Compass,
  Users,
  Film,
  Gamepad2,
  Laugh,
  Cpu,
  Trophy,
  Globe,
  Newspaper,
  Music,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Moon,
  BookOpen,
  History,
  ArrowUpLeft,
  Home,
  Library,
  Clock,
  Menu,
  UserCircle2,
  Cloud,
  LogOut,
  Bell,
  BellRing,
  Radio,
  RefreshCw,
  ListVideo,
  ListPlus,
  PictureInPicture2,
  RectangleHorizontal,
  Mic,
  Plus,
  Sparkles,
  Settings,
  Keyboard,
  BookmarkPlus,
  SunMedium,
  Languages,
} from 'lucide-react';
import { Lang } from '../i18n';
import { playBeep, copyToClipboard } from '../utils/browser';
import {
  YTChannelResult,
  YTVideoResult,
  YTRealComment,
  YTSearchFilters,
  DEFAULT_YT_SEARCH_FILTERS,
  formatPlayerTimecode,
  extractYouTubeVideoId,
  resolveMinimizeReturnView,
  formatRealLikeCount,
  selectFreshHomeFeedConfig,
  YTChannelTarget,
  YTChannelBrowseResult,
  YTVideoDetails,
  detectAdaptiveAudioProfile,
  extractDescriptionTimestamps,
  buildYouTubeShareUrl,
  normalizeYouTubeAvatarUrl,
  upgradeYouTubeThumbnailUrl,
  handleYouTubeThumbLoad,
  handleYouTubeThumbError,
} from '../utils/youtubeHiFiLogic';
import {
  getYouTubeErrorCode,
  getYouTubeComments,
  getYouTubeLiveChat,
  getYouTubeMusicCharts,
  getYouTubeSuggestions,
  getYouTubeVideoContext,
  searchYouTube,
} from '../utils/youtubeClient';
import {
  buildVietnameseDubCategoryQueries,
  detectVietnameseDubInfo,
  rankVietnameseDubVideos,
} from '../utils/youtubeVietnameseDubLogic';
import { resolveHomeIconAction } from '../utils/pullToRefreshPhysics';
import { computeWatchSplitLayout } from '../utils/omniTubeLayoutMetrics';
import {
  useYouTubePullToRefresh,
  YouTubePullToRefreshIndicator,
} from './YouTubePullToRefresh';
import { AnimatedActionIcon, useIconPulseMap } from './AnimatedActionIcon';
import {
  resolveAmbientThumbnailUrl,
  selectTopCommentPreviews,
  buildMobileWatchMetaTokens,
  resolveCommentTeaserMode,
  formatCompactMobileCardViews,
  CommentTeaserPreview,
} from '../utils/ambientGlassTheme';
import {
  AdaptiveResolutionId,
  VideoResolutionCapabilities,
  buildAdaptiveQualityOptions,
  resolvePreferredQualitySelection,
} from '../utils/videoQualityLogic';
import {
  UserInterestProfile,
  createEmptyInterestProfile,
  recordChannelInteraction,
  recordWatchCompletion,
  recordSearchIntent,
  recordNegativeFeedback,
  undoNegativeFeedback,
  isVideoHiddenByFeedback,
  buildProfileFromAccountData,
  buildSmartHomeFeedPlan,
  mergeRecentlyShownVideoIds,
  rankSmartHomeFeed,
  rankSmartUpNextVideos,
  normalizeChannelKey,
} from '../utils/youtubeRecommendationEngine';
import {
  resolveResumeTimestamp,
  SyncedSavedVideoRecord,
  SyncedWatchHistoryRecord,
} from '../utils/youtubeAccountLogic';
import {
  createScreenWakeLockController,
} from '../utils/screenWakeLock';
import {
  BrowserNetworkConnection,
  DataSaverSettings,
  detectBrowserNetworkProfile,
  loadBitDepth32Setting,
  loadDataSaverSettings,
  resolveEffectivePlaybackPolicy,
  saveBitDepth32Setting,
  saveDataSaverSettings,
} from '../utils/networkDataSaver';
import {
  loadAutoPipOnLeaveSetting,
  saveAutoPipOnLeaveSetting,
} from '../utils/pictureInPictureSupport';
import {
  computeMobileHeaderScrollState,
  computeWatchScrollDockState,
  computeMobileTopNavVisibility,
  shouldCollapseMobileSearchOnNavigate,
  computeMobileTopSpacerHeightPx,
} from '../utils/mobileNavScrollLogic';
import {
  computeHorizontalWheelScroll,
  computeHorizontalScrollEdges,
  type HorizontalScrollEdges,
} from '../utils/horizontalWheelScroll';
import { resolveYouTubeShortcut } from '../utils/youtubeKeyboardShortcuts';
import {
  buildAlbums2026,
  buildCommunityMusicMixes,
  buildDailyMusicDiscoveryCards,
  buildQuickSinglesStrip,
  getMusicDateKey,
  selectDailyAlbums2026Presets,
  selectDailyDiscoveryQueries,
  selectDailyTrendingPresets,
  type CommunityMusicMix,
  type DailyMusicDiscoveryCard,
  type MusicAlbum2026,
  type MusicAlbum2026Preset,
  type MusicMixPreset,
  type QuickSingleItem,
} from '../utils/youtubeMusicShelfLogic';
import {
  addMultipleTracksToMusicPlaylist,
  createMusicPlaylist,
  deleteMusicPlaylist,
  isTrackInAnyMusicPlaylist,
  loadSavedMusicPlaylists,
  persistSavedMusicPlaylists,
  removeTrackFromMusicPlaylist,
  renameMusicPlaylist,
  reorderTrackInMusicPlaylist,
  savedMusicTrackToQueueItem,
  toggleTrackInMusicPlaylist,
  toSavedMusicTrack,
  type SavedMusicPlaylist,
  type SavedMusicTrack,
} from '../utils/youtubeMusicPlaylists';
import {
  YouTubeMusicAlbumModal,
  YouTubeSavedPlaylistDetailModal,
  YouTubeSaveMusicPlaylistModal,
  type SaveMusicPlaylistModalRequest,
} from './YouTubeMusicPlaylistModals';
import { SwipeableBottomSheet, SheetDragHandleBar } from './SwipeableBottomSheet';
import {
  appendItemToQueue,
  createEmptyQueueState,
  createQueueSession,
  cycleQueueLoopMode,
  playItemNextInQueue,
  removeItemFromQueue,
  reorderQueueItem,
  resolveNextQueueIndex,
  selectQueueIndex,
  toggleQueueShuffle,
  type PlaylistQueueState,
  type QueueTrackItem,
} from '../utils/youtubeQueueLogic';
import { AnimatedMetricText } from './AnimatedMetricText';
import { WatchScrollRevealCard } from './WatchScrollRevealCard';
import { YouTubeFloatingMenu } from './YouTubeFloatingMenu';
import { useYouTubeAccountSync } from '../hooks/useYouTubeAccountSync';
import {
  YouTubeCustomPlayer,
  preloadYouTubeIframeAPI,
  type YouTubePlayerCommandHandle,
} from './YouTubeCustomPlayer';
import { YouTubeSearchFilterBar } from './YouTubeSearchFilterBar';
import { YouTubeAuthModal } from './YouTubeAuthModal';
import { YouTubeCommentsSection } from './YouTubeCommentsSection';
import { YouTubeShortsView, YouTubeShortsIcon } from './YouTubeShortsView';
import { YouTubeChannelView } from './YouTubeChannelView';
import { YouTubeShareSheet } from './YouTubeShareSheet';
import { YouTubeSettingsModal } from './YouTubeSettingsModal';
import { YouTubeShortcutsModal } from './YouTubeShortcutsModal';
import { YouTubePlaylistQueueIcon, YouTubeQueuePanel } from './YouTubeQueuePanel';
import {
  YouTubeHistoryView,
  YouTubeHomeFeedView,
  YouTubeLibraryHubView,
  YouTubePlaylistCollectionView,
  YouTubeSubscriptionsView,
} from './YouTubeLibraryViews';
import { OmniMusicEmblem, OmniMusicTab } from './OmniMusicTab';

export interface YTWatchItem {
  id: string;
  title: string;
  author: string;
  authorAvatar?: string;
  avatar?: string;
  authorVerified?: boolean;
  duration: number;
  cover: string;
  url: string;
  musicTitle?: string;
  uploadedDate?: string;
  shortDescription?: string;
  plays?: number;
  views?: number;
  isLive?: boolean;
}

export interface YTResolvedWatchMedia {
  platform: 'youtube' | 'tiktok';
  id: string;
  sourceUrl?: string;
  title: string;
  author: string;
  authorHandle?: string;
  authorAvatar?: string;
  avatar?: string;
  duration: number;
  thumbnail: string;
  maxResThumbnail?: string;
  previewVideoUrl?: string;
  previewAudioUrl?: string;
  embedUrl?: string;
  directStreamUrl?: string;
  relatedVideos?: YTWatchItem[];
  stats?: {
    views?: number;
    likes?: number;
  };
}

type YTNavView =
  | 'home'
  | 'shorts'
  | 'omniMusic'
  | 'watch'
  | 'channel'
  | 'explore'
  | 'subscriptions'
  | 'library'
  | 'history'
  | 'liked'
  | 'watchLater';

function formatCompactViStat(num: number, isVi: boolean): string {
  if (!Number.isFinite(num) || num <= 0) return '—';
  if (num >= 1_000_000_000) {
    const val = (num / 1_000_000_000).toFixed(1).replace(/\.0$/, '');
    return isVi ? `${val.replace('.', ',')} T` : `${val}B`;
  }
  if (num >= 1_000_000) {
    const val = (num / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return isVi ? `${val.replace('.', ',')} Tr` : `${val}M`;
  }
  if (num >= 1_000) {
    const val =
      num >= 100_000
        ? Math.round(num / 1_000).toString()
        : (num / 1_000).toFixed(1).replace(/\.0$/, '');
    return isVi ? `${val.replace('.', ',')} N` : `${val}K`;
  }
  return num.toLocaleString(isVi ? 'vi-VN' : 'en-US');
}

function splitPublishDateParts(
  rawDate: string | undefined,
  isLive: boolean,
  isVi: boolean
): { top: string; bottom: string } {
  if (isLive) {
    return { top: isVi ? 'Trực tiếp' : 'Live', bottom: isVi ? 'Đang phát' : 'Streaming' };
  }
  const clean = (rawDate || '').trim();
  if (!clean) {
    return { top: '—', bottom: isVi ? 'Ngày đăng' : 'Published' };
  }
  // e.g. "Đã phát trực tiếp 20 tiếng trước" or "Streamed live 20 hours ago"
  const streamedVi = clean.match(/^Đã phát trực tiếp(?:\s+vào)?\s+(.+)$/i);
  if (streamedVi) {
    const rest = streamedVi[1].trim();
    const commaRest = rest.match(/^(.+?),\s*(\d{4})$/);
    if (commaRest) return { top: commaRest[1].trim(), bottom: commaRest[2] };
    return { top: rest, bottom: isVi ? 'Phát trực tiếp' : 'Streamed' };
  }
  const streamedEn = clean.match(/^Streamed(?:\s+live)?(?:\s+on)?\s+(.+)$/i);
  if (streamedEn) {
    const rest = streamedEn[1].trim();
    const commaRest = rest.match(/^(.+?),\s*(\d{4})$/);
    if (commaRest) return { top: commaRest[1].trim(), bottom: commaRest[2] };
    return { top: rest, bottom: isVi ? 'Phát trực tiếp' : 'Streamed' };
  }
  // e.g. "28 thg 9, 2026" or "Sep 28, 2026" or "28/09/2026"
  const commaMatch = clean.match(/^(.+?),\s*(\d{4})$/);
  if (commaMatch) {
    return { top: commaMatch[1].trim(), bottom: commaMatch[2] };
  }
  const yearMatch = clean.match(/^(.*?)(\d{4})$/);
  if (yearMatch && yearMatch[1].trim()) {
    return { top: yearMatch[1].replace(/[,\-/]+$/, '').trim(), bottom: yearMatch[2] };
  }
  return { top: clean, bottom: isVi ? 'Ngày đăng' : 'Published' };
}

function parseTimestampTokenToSec(token: string): number | null {
  const parts = token.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

const YOUTUBE_CATEGORIES = [
  {
    id: 'all',
    labelVi: 'Tất cả',
    labelEn: 'All',
    query: 'Video Thịnh Hành Việt Nam Hot Nhất 2026',
    icon: Flame,
  },
  {
    id: 'vn_dubbed',
    labelVi: 'Quốc tế thuyết minh',
    labelEn: 'VN Dubbed Global',
    query: 'MrBeast Tiếng Việt thuyết minh lồng tiếng nước ngoài',
    icon: Languages,
  },
  {
    id: 'live',
    labelVi: 'Trực tiếp',
    labelEn: 'Live',
    query: 'Trực tiếp Live Stream Việt Nam',
    icon: Radio,
  },
  {
    id: 'ghost',
    labelVi: 'Truyện Ma & Tâm Linh',
    labelEn: 'Ghost Stories',
    query: 'Chú Ba Duy Kể Chuyện Ma Nguyễn Huy Truyện Ma Có Thật',
    icon: Moon,
  },
  {
    id: 'movies',
    labelVi: 'Phim & Review Phim',
    labelEn: 'Movies & Reviews',
    query: 'Review Phim Hành Động Kinh Dị Chiếu Rạp Hay Nhất',
    icon: Film,
  },
  {
    id: 'gaming',
    labelVi: 'Gaming & Streamer',
    labelEn: 'Gaming',
    query: 'MixiGaming Độ Mixi Liên Quân GTA 5 Việt Nam',
    icon: Gamepad2,
  },
  {
    id: 'comedy',
    labelVi: 'Hài kịch & Giải trí',
    labelEn: 'Comedy',
    query: 'FAPTV Hài Kịch Trường Giang Trấn Thành Việt Nam',
    icon: Laugh,
  },
  {
    id: 'podcast',
    labelVi: 'Kể chuyện & Sách nói',
    labelEn: 'Podcasts',
    query: 'Kể Chuyện Đêm Khuya Podcast Sách Nói Hay Nhất',
    icon: BookOpen,
  },
  {
    id: 'tech',
    labelVi: 'Công nghệ & Xe',
    labelEn: 'Tech & Auto',
    query: 'Review Công Nghệ Smartphone Laptop AI Xe Hơi',
    icon: Cpu,
  },
  {
    id: 'sports',
    labelVi: 'Thể thao & Bóng đá',
    labelEn: 'Sports',
    query: 'Highlight Bóng Đá Ngoại Hạng Anh Tuyển Việt Nam',
    icon: Trophy,
  },
  {
    id: 'vlog',
    labelVi: 'Vlog & Ẩm thực',
    labelEn: 'Vlogs & Food',
    query: 'Khoai Lang Thang Vlog Du Lịch Ẩm Thực',
    icon: Globe,
  },
  {
    id: 'news',
    labelVi: 'Tin tức & Hồ sơ án',
    labelEn: 'News & Crime',
    query: 'VTV24 Tin Tức Thời Sự Hồ Sơ Vụ Án Trinh Thám',
    icon: Newspaper,
  },
  {
    id: 'music',
    labelVi: 'Âm nhạc & MV',
    labelEn: 'Music & MVs',
    query: 'MV Nhạc Trẻ VPop Remix Bolero Hay Nhất',
    icon: Music,
  },
];

const RECENT_SEARCH_KEY = 'omni_yt_recent_searches_v1';
const INTEREST_PROFILE_KEY = 'omni_yt_interest_profile_v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function loadInterestProfile(): UserInterestProfile {
  try {
    const raw = localStorage.getItem(INTEREST_PROFILE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (
        isRecord(parsed) &&
        isRecord(parsed.channels) &&
        isRecord(parsed.topicWeights) &&
        Object.values(parsed.topicWeights).every(
          (weight) => typeof weight === 'number' && Number.isFinite(weight)
        )
      ) {
        const channels = Object.fromEntries(
          Object.entries(parsed.channels).filter(
            ([key, channel]) =>
              Boolean(key) &&
              isRecord(channel) &&
              typeof channel.channelKey === 'string' &&
              typeof channel.channelName === 'string' &&
              typeof channel.score === 'number' &&
              Number.isFinite(channel.score) &&
              Array.isArray(channel.recentTopics) &&
              channel.recentTopics.every((topic) => typeof topic === 'string') &&
              typeof channel.lastInteractedAt === 'number' &&
              Number.isFinite(channel.lastInteractedAt)
          )
        );
        const topicWeights = Object.fromEntries(
          Object.entries(parsed.topicWeights).filter(
            ([topic, weight]) =>
              Boolean(topic) && typeof weight === 'number' && Number.isFinite(weight)
          )
        );
        return { ...createEmptyInterestProfile(), ...parsed, channels, topicWeights } as UserInterestProfile;
      }
    }
  } catch {}
  return createEmptyInterestProfile();
}

function loadRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_SEARCH_KEY);
    if (!raw)
      return ['Chú Ba Duy Kể Chuyện Ma', 'Truyện Ma Nguyễn Huy', 'MixiGaming', 'Review Phim Hay'];
    const arr: unknown = JSON.parse(raw);
    if (Array.isArray(arr)) {
      const searches = arr.filter((term): term is string => typeof term === 'string' && term.trim().length > 0);
      if (searches.length > 0) return searches.slice(0, 8);
    }
  } catch {}
  return ['Chú Ba Duy Kể Chuyện Ma', 'Truyện Ma Nguyễn Huy', 'MixiGaming', 'Review Phim Hay'];
}

function formatNumber(n?: number): string {
  if (!n || n <= 0) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

interface YouTubeHiFiWatchTabProps {
  lang: Lang;
  soundOn: boolean;
  showToast: (msg: string, ms?: number) => void;
  musicOnly?: boolean;
  media: YTResolvedWatchMedia | null;
  loading: boolean;
  searchResults: YTWatchItem[];
  searchLoading: boolean;
  onSelectVideoUrl: (url: string, preloadedItem?: YTWatchItem) => void;
  onSearchKeyword: (query: string) => void;
  onSwitchToDownloadMp3: () => void;
  onCloseTab: () => void;
}

export const YouTubeHiFiWatchTab: React.FC<YouTubeHiFiWatchTabProps> = ({
  lang,
  soundOn,
  showToast,
  musicOnly = false,
  media,
  loading,
  searchResults,
  searchLoading,
  onSelectVideoUrl,
  onSwitchToDownloadMp3,
  onCloseTab,
}) => {
  const isVi = lang === 'vi';
  const [controlsPortalRoot, setControlsPortalRoot] = useState<HTMLElement | null>(() =>
    typeof document !== 'undefined'
      ? document.getElementById('omni-fixed-controls-root')
      : null
  );
  useEffect(() => {
    if (!controlsPortalRoot && typeof document !== 'undefined') {
      setControlsPortalRoot(document.getElementById('omni-fixed-controls-root'));
    }
  }, [controlsPortalRoot]);
  const [iconPulses, pulseIcon] = useIconPulseMap();

  // Authentic YouTube Navigation State (Distinct Desktop Web vs Tablet iPad vs Mobile App)
  const [activeView, setActiveView] = useState<YTNavView>(() =>
    musicOnly ? 'omniMusic' : 'home'
  );
  const [sidebarExpanded, setSidebarExpanded] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1200 : true
  );
  const [desktopWatchGuideOpen, setDesktopWatchGuideOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileQuickSheetOpen, setMobileQuickSheetOpen] = useState(false);
  const [quickLinkInput, setQuickLinkInput] = useState('');
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [desktopLiveChatOpen, setDesktopLiveChatOpen] = useState(true);
  const [showAllChannels, setShowAllChannels] = useState(false);
  const categoryStripRef = useRef<HTMLDivElement | null>(null);
  const upNextChipsRef = useRef<HTMLDivElement | null>(null);
  const mobileCatStripRef = useRef<HTMLDivElement | null>(null);
  const playerCommandsRef = useRef<YouTubePlayerCommandHandle | null>(null);
  const [upNextChipEdges, setUpNextChipEdges] = useState<HorizontalScrollEdges>({
    canScrollLeft: false,
    canScrollRight: false,
  });
  const [catStripEdges, setCatStripEdges] = useState<HorizontalScrollEdges>({
    canScrollLeft: false,
    canScrollRight: false,
  });
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [showNotificationsMenu, setShowNotificationsMenu] = useState(false);
  const [voiceListening, setVoiceListening] = useState(false);
  const [resumeStartSec, setResumeStartSec] = useState(0);

  // Smart Channel-Aware Recommendation Engine State
  const [interestProfile, setInterestProfile] = useState<UserInterestProfile>(loadInterestProfile);
  const interestProfileRef = useRef<UserInterestProfile>(interestProfile);
  const recentlyShownHomeIdsRef = useRef<Set<string>>(new Set());
  const watchCompletionMilestonesRef = useRef<Map<string, Set<string>>>(new Map());
  const feedbackUndoTimerRef = useRef<number | null>(null);
  const [feedbackUndo, setFeedbackUndo] = useState<{
    label: string;
    videoId?: string;
    channelName?: string;
    channelId?: string;
    handle?: string;
  } | null>(null);
  const [channelUploadsByKey, setChannelUploadsByKey] = useState<Record<string, YTVideoResult[]>>(
    {}
  );
  const [personalizedFeedBanner, setPersonalizedFeedBanner] = useState<string>('');

  const [ytQuery, setYtQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [theaterMode, setTheaterMode] = useState(false);
  const [miniPlayerActive, setMiniPlayerActive] = useState(false);
  const [homeShorts, setHomeShorts] = useState<YTVideoResult[]>([]);
  const [shortsLoading, setShortsLoading] = useState(false);
  const [homeVnDubbedVideos, setHomeVnDubbedVideos] = useState<YTVideoResult[]>([]);
  const [vnDubbedLoading, setVnDubbedLoading] = useState(false);
  const allHomeVideosCacheRef = useRef<YTVideoResult[]>([]);
  const vnDubbedSeedRef = useRef<number>(0);
  const vnDubbedShelfSeqRef = useRef<number>(0);
  const vnDubbedFeedSeqRef = useRef<number>(0);
  const [musicDateKey, setMusicDateKey] = useState<string>(() => getMusicDateKey());
  const [musicRefreshOffset, setMusicRefreshOffset] = useState(0);
  const [musicMixBuckets, setMusicMixBuckets] = useState<
    Array<{ preset: MusicMixPreset; items: YTVideoResult[] }>
  >([]);
  const [dailyMusicBuckets, setDailyMusicBuckets] = useState<
    Array<{ preset: MusicMixPreset; items: YTVideoResult[] }>
  >([]);
  const [album2026Buckets, setAlbum2026Buckets] = useState<
    Array<{ preset: MusicAlbum2026Preset; items: YTVideoResult[] }>
  >([]);
  const [musicMixesLoading, setMusicMixesLoading] = useState(false);
  const [musicLoadError, setMusicLoadError] = useState<string | null>(null);

  // User Saved Music Playlists (persisted locally per device)
  const [savedMusicPlaylists, setSavedMusicPlaylists] = useState<SavedMusicPlaylist[]>(() =>
    loadSavedMusicPlaylists()
  );
  const [saveMusicPlaylistReq, setSaveMusicPlaylistReq] =
    useState<SaveMusicPlaylistModalRequest | null>(null);
  const [activeAlbum2026, setActiveAlbum2026] = useState<MusicAlbum2026 | null>(null);
  const [activeSavedPlaylistId, setActiveSavedPlaylistId] = useState<string | null>(null);
  const [selectedShortIndex, setSelectedShortIndex] = useState(0);
  const [activeChannelTarget, setActiveChannelTarget] = useState<YTChannelTarget | null>(null);
  const channelReturnViewRef = useRef<YTNavView>('home');
  const shortsSeedRef = useRef<number>(Math.floor(Math.random() * 1000));
  const lastBrowseViewRef = useRef<Exclude<YTNavView, 'watch'>>('home');
  const mainScrollRef = useRef<HTMLDivElement | null>(null);
  const scrollByViewRef = useRef<Partial<Record<YTNavView, number>>>({});

  // Firebase Auth & Cloud Sync (History, Liked, Watch Later, Subscriptions, Real YouTube Sync)
  const account = useYouTubeAccountSync(isVi, showToast);

  // Authentic YouTube Search Options & Filters State
  const [searchFilters, setSearchFilters] = useState<YTSearchFilters>(DEFAULT_YT_SEARCH_FILTERS);
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);

  // Real-Time YouTube Autocomplete Suggestions & Recent History
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>(loadRecentSearches);
  const [searchFocused, setSearchFocused] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(-1);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const notificationsMenuRef = useRef<HTMLDivElement | null>(null);

  const [autoplayNext, setAutoplayNext] = useState(true);
  const [isPlayerPlaying, setIsPlayerPlaying] = useState(false);
  const [portalWakeLockActive, setPortalWakeLockActive] = useState(false);
  const portalWakeLockRef = useRef<ReturnType<typeof createScreenWakeLockController> | null>(null);

  // Keep screen awake using standard Screen Wake Lock API (without spawning extra Web Audio contexts)
  useEffect(() => {
    const ctrl = createScreenWakeLockController({
      onStatusChange: setPortalWakeLockActive,
    });
    portalWakeLockRef.current = ctrl;
    return () => {
      portalWakeLockRef.current = null;
      void ctrl.dispose();
    };
  }, []);

  useEffect(() => {
    const shouldKeepAwake =
      activeView === 'watch' || activeView === 'shorts' || isPlayerPlaying;
    void portalWakeLockRef.current?.setDesiredActive(shouldKeepAwake);
  }, [activeView, isPlayerPlaying]);

  useEffect(() => {
    interestProfileRef.current = interestProfile;
    try {
      localStorage.setItem(INTEREST_PROFILE_KEY, JSON.stringify(interestProfile));
    } catch {}
  }, [interestProfile]);

  const recordInterestSignal = useCallback(
    (
      channelName: string,
      weightDelta: number,
      sampleTitles: string[] = [],
      markAsVisited = false
    ) => {
      if (!channelName?.trim()) return;
      setInterestProfile((prev) =>
        recordChannelInteraction(prev, {
          channelName,
          weightDelta,
          sampleTitles,
          markAsVisited,
          nowMs: Date.now(),
        })
      );
    },
    []
  );

  // Hydrate interest profile whenever synced account history, likes, or subscriptions update
  useEffect(() => {
    if (
      account.history.length === 0 &&
      account.likedVideos.length === 0 &&
      account.subscriptions.length === 0
    ) {
      return;
    }
    setInterestProfile((prev) =>
      buildProfileFromAccountData(
        prev,
        account.history,
        account.likedVideos,
        account.subscriptions
      )
    );
  }, [account.history, account.likedVideos, account.subscriptions]);

  // Responsive viewport tracker aligned strictly with Tailwind md (768px) and lg (1024px)
  // so Mobile (<768px), iPad Portrait (768-1023px), and iPad Landscape/Desktop (1024px+) never conflict!
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [isDesktopWide, setIsDesktopWide] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [isShortLandscape, setIsShortLandscape] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.innerHeight <= 540 && window.innerWidth > window.innerHeight
      : false
  );
  useEffect(() => {
    preloadYouTubeIframeAPI();
    if (typeof window === 'undefined') return;
    const mqMobile = window.matchMedia('(max-width: 767px)');
    const mqDesktop = window.matchMedia('(min-width: 1024px)');
    const mqWideSidebar = window.matchMedia('(min-width: 1200px)');
    const sync = () => {
      setIsMobileViewport(mqMobile.matches);
      setIsDesktopWide(mqDesktop.matches);
      setIsShortLandscape(window.innerHeight <= 540 && window.innerWidth > window.innerHeight);
    };
    const onWideChange = (e: MediaQueryListEvent) => {
      // Auto-collapse sidebar to compact 72px rail when shrinking onto iPad widths (<1200px)
      if (!e.matches) {
        setSidebarExpanded(false);
      }
    };
    sync();
    mqMobile.addEventListener?.('change', sync);
    mqDesktop.addEventListener?.('change', sync);
    mqWideSidebar.addEventListener?.('change', onWideChange);
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    return () => {
      mqMobile.removeEventListener?.('change', sync);
      mqDesktop.removeEventListener?.('change', sync);
      mqWideSidebar.removeEventListener?.('change', onWideChange);
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
    };
  }, []);

  // Video Details Sheet, Share Sheet, Dislike, More Menu, Mobile Comments & Up Next Filtering
  const [videoDetailsByVideoId, setVideoDetailsByVideoId] = useState<
    Record<string, YTVideoDetails>
  >({});
  const [showVideoDetails, setShowVideoDetails] = useState(false);
  const [detailsDescExpanded, setDetailsDescExpanded] = useState(false);
  const [detailsSearchQuery, setDetailsSearchQuery] = useState('');
  const [showShareSheet, setShowShareSheet] = useState(false);
  const [shareSnapshotSec, setShareSnapshotSec] = useState(0);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [mobileCommentsOpen, setMobileCommentsOpen] = useState(false);
  const [mobileCommentsTab, setMobileCommentsTab] = useState<'comments' | 'liveChat'>('comments');
  const [dislikedVideoIds, setDislikedVideoIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('omnitube_disliked_videos_v1');
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.filter((x) => typeof x === 'string');
      }
    } catch {}
    return [];
  });
  const [upNextFilter, setUpNextFilter] = useState<
    'all' | 'series' | 'channel' | 'related' | 'live'
  >('all');
  const [watchScrollDocked, setWatchScrollDocked] = useState(false);
  const [playlistQueue, setPlaylistQueue] = useState<PlaylistQueueState>(createEmptyQueueState);
  const [desktopQueueExpanded, setDesktopQueueExpanded] = useState(true);
  const [mobileQueueOpen, setMobileQueueOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const playerCurrentTimeRef = useRef<number>(0);
  const getPlayerPlaybackTimeSec = useCallback(() => playerCurrentTimeRef.current, []);

  // Dedicated Home Feed State vs Search Results State (Never Overwrite Each Other!)
  const [homeLoading, setHomeLoading] = useState(false);
  const [homeLoadError, setHomeLoadError] = useState<string | null>(null);
  const [homeVideos, setHomeVideos] = useState<YTVideoResult[]>([]);
  const [localSearching, setLocalSearching] = useState(false);
  const [searchLoadError, setSearchLoadError] = useState<string | null>(null);
  const [channelResults, setChannelResults] = useState<YTChannelResult[]>([]);
  const [videoResults, setVideoResults] = useState<YTVideoResult[]>([]);
  const [activeSearchHeading, setActiveSearchHeading] = useState<string>('');
  const [liveStatsByVideoId, setLiveStatsByVideoId] = useState<
    Record<string, { likes: number; views: number }>
  >({});
  const [relatedByVideoId, setRelatedByVideoId] = useState<Record<string, YTVideoResult[]>>({});
  const [liveStatusByVideoId, setLiveStatusByVideoId] = useState<Record<string, boolean>>({});
  const [commentCountByVideoId, setCommentCountByVideoId] = useState<Record<string, string>>({});
  const [commentPreviewsByVideoId, setCommentPreviewsByVideoId] = useState<
    Record<string, CommentTeaserPreview[]>
  >({});
  const [liveChatReplayByVideoId, setLiveChatReplayByVideoId] = useState<
    Record<
      string,
      {
        available: boolean;
        isReplay: boolean;
        sampleText?: string;
        sampleAuthor?: string;
        sampleAvatar?: string;
      }
    >
  >({});
  const [teaserDotIndex, setTeaserDotIndex] = useState(0);
  const teaserTouchStartXRef = useRef<number | null>(null);
  const [videoCapabilitiesByVideoId, setVideoCapabilitiesByVideoId] = useState<
    Record<string, VideoResolutionCapabilities>
  >({});
  const [iframeQualitiesByVideoId, setIframeQualitiesByVideoId] = useState<
    Record<string, string[]>
  >({});
  const [selectedQuality, setSelectedQuality] = useState<AdaptiveResolutionId>('auto');
  const [bitDepth32Enabled, setBitDepth32Enabled] = useState<boolean>(() =>
    loadBitDepth32Setting()
  );
  const [ambientModeEnabled, setAmbientModeEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('omnitube_ambient_mode_v1');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [dataSaverSettings, setDataSaverSettings] = useState<DataSaverSettings>(() =>
    loadDataSaverSettings()
  );
  const [networkTick, setNetworkTick] = useState<number>(0);
  const [showOmniSettingsModal, setShowOmniSettingsModal] = useState<boolean>(false);
  const [autoPipOnLeave, setAutoPipOnLeave] = useState<boolean>(() =>
    loadAutoPipOnLeaveSetting()
  );
  const [mobileHeaderHidden, setMobileHeaderHidden] = useState<boolean>(false);
  const lastScrollTopRef = useRef<number>(0);
  const triggerSystemPipRef = useRef<(() => Promise<boolean>) | null>(null);
  const triggerSlowMinimizeRef = useRef<(() => void) | null>(null);
  const homeFeedSeedRef = useRef<number>(Date.now() + Math.floor(Math.random() * 10000));
  const homeFetchSeqRef = useRef<number>(0);
  const [homeRefreshEpoch, setHomeRefreshEpoch] = useState<number>(0);
  const unlockHiFiAudioRef = useRef<(() => void) | null>(null);
  const playerSeekRef = useRef<((sec: number) => void) | null>(null);
  const clientSearchCacheRef = useRef<
    Map<string, { channels: YTChannelResult[]; videos: YTVideoResult[] }>
  >(new Map());

  // Listen to real browser network changes (Wi-Fi <-> 4G/5G)
  useEffect(() => {
    const navAny = navigator as Navigator & {
      connection?: BrowserNetworkConnection & {
        addEventListener?: (type: string, listener: () => void) => void;
        removeEventListener?: (type: string, listener: () => void) => void;
      };
    };
    const conn = navAny.connection;
    const bump = () => setNetworkTick((t) => t + 1);
    conn?.addEventListener?.('change', bump);
    window.addEventListener('online', bump);
    return () => {
      conn?.removeEventListener?.('change', bump);
      window.removeEventListener('online', bump);
    };
  }, []);

  const detectedNetwork = useMemo(() => {
    const navAny = navigator as Navigator & { connection?: BrowserNetworkConnection };
    return detectBrowserNetworkProfile(navAny.connection || null, dataSaverSettings.networkOverride);
  }, [dataSaverSettings.networkOverride, networkTick]);

  const handleUpdateDataSaverSettings = useCallback(
    (patch: Partial<DataSaverSettings>) => {
      setDataSaverSettings((prev) => {
        const next = { ...prev, ...patch };
        saveDataSaverSettings(next);
        return next;
      });
    },
    []
  );

  const handleToggleBitDepth32 = useCallback(() => {
    setBitDepth32Enabled((prev) => {
      const next = !prev;
      saveBitDepth32Setting(next);
      showToast(
        next
          ? isVi
            ? 'Đã bật nâng cấp hình ảnh 32-bit Deep Color'
            : '32-bit Deep Color mastering enabled'
          : isVi
          ? 'Đã tắt chế độ 32-bit'
          : '32-bit mode disabled',
        1600
      );
      return next;
    });
  }, [isVi, showToast]);

  // Reset mobile auto-collapsing header & Watch scroll dock whenever route, category, or video changes;
  // also dismiss mobile search overlay cleanly when entering Watch mode
  useEffect(() => {
    setMobileHeaderHidden(false);
    setWatchScrollDocked(false);
    lastScrollTopRef.current = 0;
    if (activeView === 'watch') {
      setMobileSearchOpen(false);
      setSearchFocused(false);
    }
  }, [activeView, activeCategory, media?.id]);

  // Auto-collapse mobile top chrome smoothly when scrolling down in Browse; keep header & video pinned in Watch while tracking Up-Next chip docking
  const handleMainScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      if (activeView === 'watch') {
        if (mobileHeaderHidden) setMobileHeaderHidden(false);
        const dock = computeWatchScrollDockState({
          scrollTop: e.currentTarget.scrollTop,
          dockThresholdPx: 180,
        });
        if (dock.isDocked !== watchScrollDocked) {
          setWatchScrollDocked(dock.isDocked);
        }
        return;
      }
      if (
        !isMobileViewport ||
        activeView === 'shorts' ||
        mobileSearchOpen
      ) {
        if (mobileHeaderHidden) setMobileHeaderHidden(false);
        return;
      }
      const next = computeMobileHeaderScrollState({
        currentScrollTop: e.currentTarget.scrollTop,
        lastScrollTop: lastScrollTopRef.current,
        currentlyHidden: mobileHeaderHidden,
      });
      lastScrollTopRef.current = next.nextLastScrollTop;
      if (next.hidden !== mobileHeaderHidden) {
        setMobileHeaderHidden(next.hidden);
      }
    },
    [isMobileViewport, activeView, mobileSearchOpen, mobileHeaderHidden, watchScrollDocked]
  );

  const handleToggleAutoPipOnLeave = useCallback(() => {
    setAutoPipOnLeave((prev) => {
      const next = !prev;
      saveAutoPipOnLeaveSetting(next);
      showToast(
        next
          ? isVi
            ? 'Đã bật tự thu cửa sổ nổi khi rời web (PiP)'
            : 'Auto Picture-in-Picture on leave enabled'
          : isVi
          ? 'Đã tắt tự thu cửa sổ nổi khi rời web'
          : 'Auto Picture-in-Picture on leave disabled',
        1800
      );
      return next;
    });
  }, [isVi, showToast]);

  const handleToggleAmbientMode = useCallback(() => {
    setAmbientModeEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('omnitube_ambient_mode_v1', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      showToast(
        next
          ? isVi
            ? 'Đã bật chế độ môi trường xung quanh'
            : 'Ambient mode enabled'
          : isVi
          ? 'Đã tắt chế độ môi trường xung quanh'
          : 'Ambient mode disabled',
        1500
      );
      return next;
    });
  }, [isVi, showToast]);

  const mobileTopNav = computeMobileTopNavVisibility({
    activeView,
    mobileHeaderHidden,
    mobileSearchOpen,
    hasActiveOverlay: searchFocused || showNotificationsMenu || showAccountMenu,
  });
  const isMobileTopNavCollapsed = mobileTopNav.isCollapsed;
  const mobileTopSpacerHeightPx = computeMobileTopSpacerHeightPx({
    activeView,
    mobileSearchOpen,
  });
  const isMobileBottomNavHidden = activeView === 'watch' || activeView === 'omniMusic';

  const activeVideoId =
    extractYouTubeVideoId(media?.id || media?.sourceUrl || '') || 'CHxps1Fznn0';

  const activeAmbientThumb = useMemo(
    () =>
      resolveAmbientThumbnailUrl({
        id: activeVideoId,
        thumbnail: media?.thumbnail,
        maxResThumbnail: media?.maxResThumbnail,
      }),
    [activeVideoId, media?.thumbnail, media?.maxResThumbnail]
  );

  // Per-video adaptive resolution options (strictly honest: 4K/2K only if supported; 32-bit stays tucked inside Account Settings!)
  const activeVideoCapabilities = videoCapabilitiesByVideoId[activeVideoId];
  const activeIframeQualities = iframeQualitiesByVideoId[activeVideoId];

  const adaptiveQualitySummary = useMemo(
    () =>
      buildAdaptiveQualityOptions({
        backendHeights: activeVideoCapabilities?.heights,
        iframeLevels: activeIframeQualities,
        maxFps: activeVideoCapabilities?.maxFps,
        isHdr: activeVideoCapabilities?.isHdr,
        isVi,
        bitDepth32Enabled: false,
      }),
    [activeVideoCapabilities, activeIframeQualities, isVi]
  );

  const adaptiveQualityOptions = adaptiveQualitySummary.options;
  const maxDetectedHeight = adaptiveQualitySummary.maxHeight;

  const effectivePlaybackPolicy = useMemo(
    () =>
      resolveEffectivePlaybackPolicy({
        settings: dataSaverSettings,
        detectedNetwork,
        userSelectedQuality: selectedQuality,
        maxVideoHeight: maxDetectedHeight,
      }),
    [dataSaverSettings, detectedNetwork, selectedQuality, maxDetectedHeight]
  );

  useEffect(() => {
    const safeSelection = resolvePreferredQualitySelection(
      selectedQuality,
      adaptiveQualityOptions
    );
    if (safeSelection !== selectedQuality) {
      setSelectedQuality(safeSelection);
    }
  }, [selectedQuality, adaptiveQualityOptions]);

  const handleAvailableQualitiesChange = useCallback(
    (levels: string[]) => {
      if (!activeVideoId || !Array.isArray(levels) || levels.length === 0) return;
      setIframeQualitiesByVideoId((prev) => {
        const existing = prev[activeVideoId];
        if (
          existing &&
          existing.length === levels.length &&
          existing.every((v, i) => v === levels[i])
        ) {
          return prev;
        }
        return {
          ...prev,
          [activeVideoId]: levels,
        };
      });
    },
    [activeVideoId]
  );

  const handleCommentsSnapshot = useCallback(
    (comments: YTRealComment[], countText?: string) => {
      if (!activeVideoId) return;
      const previews = selectTopCommentPreviews(comments, 2);
      if (previews.length > 0) {
        setCommentPreviewsByVideoId((prev) => ({
          ...prev,
          [activeVideoId]: previews,
        }));
      }
      if (countText) {
        setCommentCountByVideoId((prev) => ({
          ...prev,
          [activeVideoId]: countText,
        }));
      }
    },
    [activeVideoId]
  );

  const isCurrentLiked = account.isVideoLiked(activeVideoId);
  const isCurrentDisliked = dislikedVideoIds.includes(activeVideoId);
  const isCurrentInWatchLater = account.isVideoInWatchLater(activeVideoId);
  const isCurrentChannelSubscribed = media ? account.isChannelSubscribed(media.author) : false;

  const persistDisliked = useCallback((next: string[]) => {
    setDislikedVideoIds(next);
    try {
      localStorage.setItem('omnitube_disliked_videos_v1', JSON.stringify(next.slice(0, 200)));
    } catch {}
  }, []);

  const handleToggleDislikeCurrent = useCallback(() => {
    if (!activeVideoId || !media) return;
    if (isCurrentDisliked) {
      persistDisliked(dislikedVideoIds.filter((id) => id !== activeVideoId));
    } else {
      persistDisliked([activeVideoId, ...dislikedVideoIds.filter((id) => id !== activeVideoId)]);
      setInterestProfile((prev) =>
        recordNegativeFeedback(prev, {
          kind: 'dislike',
          videoId: activeVideoId,
          title: media.title,
          channelName: media.author,
          nowMs: Date.now(),
        })
      );
      if (isCurrentLiked) {
        void account.toggleLikedVideo({
          id: activeVideoId,
          title: media.title,
          author: media.author,
          authorAvatar: media.authorAvatar || media.avatar,
          cover: media.thumbnail || media.maxResThumbnail,
          url: media.sourceUrl || `https://www.youtube.com/watch?v=${activeVideoId}`,
          duration: media.duration || 0,
        });
      }
      showToast(isVi ? 'Đã đánh dấu Không thích video này' : 'Marked as disliked');
    }
  }, [activeVideoId, media, isCurrentDisliked, dislikedVideoIds, persistDisliked, isCurrentLiked, account, showToast, isVi]);

  const triggerFeedbackUndoBar = useCallback(
    (payload: {
      label: string;
      videoId?: string;
      channelName?: string;
      channelId?: string;
      handle?: string;
    }) => {
      if (feedbackUndoTimerRef.current) {
        window.clearTimeout(feedbackUndoTimerRef.current);
      }
      setFeedbackUndo(payload);
      feedbackUndoTimerRef.current = window.setTimeout(() => {
        setFeedbackUndo(null);
        feedbackUndoTimerRef.current = null;
      }, 6000);
    },
    []
  );

  const handleNotInterestedVideo = useCallback(
    (v: YTVideoResult) => {
      setInterestProfile((prev) =>
        recordNegativeFeedback(prev, {
          kind: 'not_interested',
          videoId: v.id,
          title: v.title,
          channelName: v.author,
          channelId: v.authorId,
          handle: v.authorHandle,
          nowMs: Date.now(),
        })
      );
      triggerFeedbackUndoBar({
        label: isVi ? 'Đã ẩn video khỏi đề xuất' : 'Video removed from recommendations',
        videoId: v.id,
      });
    },
    [isVi, triggerFeedbackUndoBar]
  );

  const handleDontRecommendChannel = useCallback(
    (v: YTVideoResult) => {
      setInterestProfile((prev) =>
        recordNegativeFeedback(prev, {
          kind: 'dont_recommend_channel',
          videoId: v.id,
          title: v.title,
          channelName: v.author,
          channelId: v.authorId,
          handle: v.authorHandle,
          nowMs: Date.now(),
        })
      );
      triggerFeedbackUndoBar({
        label: isVi
          ? `Sẽ không đề xuất kênh ${v.author} nữa`
          : `Won't recommend ${v.author} again`,
        channelName: v.author,
        channelId: v.authorId,
        handle: v.authorHandle,
      });
    },
    [isVi, triggerFeedbackUndoBar]
  );

  const handleUndoNegativeFeedback = useCallback(() => {
    if (!feedbackUndo) return;
    if (feedbackUndoTimerRef.current) {
      window.clearTimeout(feedbackUndoTimerRef.current);
      feedbackUndoTimerRef.current = null;
    }
    const target = feedbackUndo;
    setFeedbackUndo(null);
    setInterestProfile((prev) =>
      undoNegativeFeedback(prev, {
        videoId: target.videoId,
        channelName: target.channelName,
        channelId: target.channelId,
        handle: target.handle,
      })
    );
    showToast(isVi ? 'Đã khôi phục đề xuất' : 'Recommendation restored');
  }, [feedbackUndo, isVi, showToast]);

  const handleOpenShareSheet = useCallback(() => {
    setShareSnapshotSec(Math.max(0, Math.floor(playerCurrentTimeRef.current || 0)));
    setShowVideoDetails(false);
    setMobileCommentsOpen(false);
    setShowMoreMenu(false);
    setShowShareSheet(true);
  }, []);

  const saveRecentSearch = useCallback((term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(
        0,
        8
      );
      try {
        localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const removeRecentSearch = (term: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((x) => x !== term);
      try {
        localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Close search autocomplete on outside click (Notifications, Account & More menus use YouTubeFloatingMenu portal!)
  useEffect(() => {
    const onDocPointerDown = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', onDocPointerDown);
    return () => document.removeEventListener('mousedown', onDocPointerDown);
  }, []);

  // Debounced live YouTube autocomplete suggestions (~140ms)
  useEffect(() => {
    const q = ytQuery.trim();
    if (!q || /https?:\/\//i.test(q)) {
      setSuggestions([]);
      setHighlightedIdx(-1);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const suggestions = await getYouTubeSuggestions(q);
        if (cancelled) return;
        setSuggestions(suggestions);
        setHighlightedIdx(-1);
      } catch {
        if (!cancelled) setSuggestions([]);
      }
    }, 140);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [ytQuery]);

  // Sync positive stats already present on media object into local cache
  useEffect(() => {
    if (!activeVideoId) return;
    if (
      media?.id === activeVideoId &&
      ((media.stats?.likes && media.stats.likes > 0) ||
        (media.stats?.views && media.stats.views > 0))
    ) {
      setLiveStatsByVideoId((prev) => ({
        ...prev,
        [activeVideoId]: {
          likes: media.stats?.likes || prev[activeVideoId]?.likes || 0,
          views: media.stats?.views || prev[activeVideoId]?.views || 0,
        },
      }));
    }
  }, [activeVideoId, media?.id, media?.stats?.likes, media?.stats?.views]);

  // Hydrate contextual related videos, real live likes/views, live status & comment count for active video
  useEffect(() => {
    if (!activeVideoId) return;
    let cancelled = false;

    // 1. Fetch YouTube /next contextual related videos + live badge + likes + comments count
    getYouTubeVideoContext(activeVideoId)
      .then((data) => {
        if (cancelled || !data) return;
        if (Array.isArray(data.relatedVideos) && data.relatedVideos.length > 0) {
          setRelatedByVideoId((prev) => ({
            ...prev,
            [activeVideoId]: data.relatedVideos,
          }));
        }
        if (typeof data.isLive === 'boolean') {
          setLiveStatusByVideoId((prev) => ({
            ...prev,
            [activeVideoId]: data.isLive,
          }));
        }
        if (data.commentCountText) {
          setCommentCountByVideoId((prev) => ({
            ...prev,
            [activeVideoId]: String(data.commentCountText),
          }));
        }
        if (data.details && typeof data.details === 'object') {
          setVideoDetailsByVideoId((prev) => ({
            ...prev,
            [activeVideoId]: data.details as YTVideoDetails,
          }));
        }
        if (
          data.videoCapabilities &&
          Array.isArray(data.videoCapabilities.heights) &&
          data.videoCapabilities.heights.length > 0
        ) {
          setVideoCapabilitiesByVideoId((prev) => ({
            ...prev,
            [activeVideoId]: data.videoCapabilities as VideoResolutionCapabilities,
          }));
        }
        const likes = Number(data.likes) || 0;
        const views = Number(data.views) || 0;
        if (likes > 0 || views > 0) {
          setLiveStatsByVideoId((prev) => ({
            ...prev,
            [activeVideoId]: {
              likes: likes || prev[activeVideoId]?.likes || 0,
              views: views || prev[activeVideoId]?.views || 0,
            },
          }));
        }
      })
      .catch(() => {});

    // 3. Pre-fetch real top comments for the Mobile Frosted Glass Comments Teaser Card
    let localTopComments: YTRealComment[] = [];
    try {
      const rawLocal = localStorage.getItem(`omni_yt_local_comments_v1_${activeVideoId}`);
      if (rawLocal) {
        const parsed: unknown = JSON.parse(rawLocal);
        if (Array.isArray(parsed)) {
          localTopComments = parsed.filter(
            (comment): comment is YTRealComment =>
              isRecord(comment) &&
              typeof comment.id === 'string' &&
              typeof comment.author === 'string' &&
              typeof comment.authorAvatar === 'string' &&
              typeof comment.text === 'string' &&
              typeof comment.publishedTime === 'string' &&
              typeof comment.likeCountText === 'string' &&
              typeof comment.likeCount === 'number' &&
              Number.isFinite(comment.likeCount) &&
              typeof comment.replyCount === 'number' &&
              Number.isFinite(comment.replyCount)
          );
        }
      }
    } catch {}
    if (localTopComments.length > 0) {
      const localPreviews = selectTopCommentPreviews(localTopComments, 2);
      if (localPreviews.length > 0) {
        setCommentPreviewsByVideoId((prev) => ({
          ...prev,
          [activeVideoId]: localPreviews,
        }));
      }
    }
    getYouTubeComments(activeVideoId, 'top')
      .then((data) => {
        if (cancelled || !data) return;
        const ytList: YTRealComment[] = Array.isArray(data.comments) ? data.comments : [];
        const previews = selectTopCommentPreviews([...localTopComments, ...ytList], 2);
        if (previews.length > 0) {
          setCommentPreviewsByVideoId((prev) => ({
            ...prev,
            [activeVideoId]: previews,
          }));
        }
        if (data.commentCountText) {
          setCommentCountByVideoId((prev) => ({
            ...prev,
            [activeVideoId]: String(data.commentCountText),
          }));
        }
      })
      .catch(() => {});

    // 4. Probe YouTube Live Chat / Live Chat Replay availability so past livestreams & active lives expose the authentic 2-dot teaser
    getYouTubeLiveChat(activeVideoId)
      .then((data) => {
        if (cancelled || !data) return;
        setLiveChatReplayByVideoId((prev) => ({
          ...prev,
          [activeVideoId]: {
            available: Boolean(data.available),
            isReplay: Boolean(data.isReplay),
            sampleText: data.messages[0]?.text,
            sampleAuthor: data.messages[0]?.author,
            sampleAvatar: data.messages[0]?.authorAvatar,
          },
        }));
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeVideoId]);

  // Execute Full YouTube Search (Strictly Scoped to Home Feed OR Search Results!)
  const executeFullYouTubeSearch = useCallback(
    async (
      queryText: string,
      filtersToUse: YTSearchFilters = searchFilters,
      targetView: 'home' | 'explore' = 'explore'
    ) => {
      const q = queryText.trim();
      if (!q) return;

      const isHomeFeed = targetView === 'home';
      if (!isHomeFeed) {
        setActiveSearchHeading(q);
        lastBrowseViewRef.current = 'explore';
      } else {
        lastBrowseViewRef.current = 'home';
      }
      setActiveView(targetView);

      const filterKey = `${filtersToUse.uploadDate}:${filtersToUse.type}:${filtersToUse.duration}:${filtersToUse.sortBy}`;
      const cacheKey = `${q.toLowerCase()}::${filterKey}`;
      const cached = clientSearchCacheRef.current.get(cacheKey);
      if (cached) {
        setHomeLoadError(null);
        setSearchLoadError(null);
        if (isHomeFeed) {
          setHomeVideos(cached.videos);
        } else {
          setChannelResults(cached.channels);
          setVideoResults(cached.videos);
        }
        return;
      }

      if (isHomeFeed) setHomeLoading(true);
      else {
        setLocalSearching(true);
        setSearchLoadError(null);
      }
      if (isHomeFeed) setHomeLoadError(null);

      try {
        const data = await searchYouTube(q, filtersToUse);
        const nextChannels = data.channels;
        const nextVideos = data.items;
        if (isHomeFeed) {
          setHomeVideos(nextVideos);
        } else {
          setChannelResults(nextChannels);
          setVideoResults(nextVideos);
        }
        if (nextChannels.length > 0 || nextVideos.length > 0) {
          clientSearchCacheRef.current.set(cacheKey, {
            channels: nextChannels,
            videos: nextVideos,
          });
        }
      } catch (error) {
        const code = getYouTubeErrorCode(error);
        if (isHomeFeed) setHomeLoadError(code);
        else setSearchLoadError(code);
        showToast(`${isVi ? 'Tìm kiếm YouTube thất bại' : 'YouTube search failed'} (${code})`);
      } finally {
        if (isHomeFeed) setHomeLoading(false);
        else setLocalSearching(false);
      }
    },
    [isVi, searchFilters, showToast]
  );

  // Load YouTube-Grade Multi-Bucket Personalized Home Feed (Session Intent + Rotating Affinity + Topic Discovery + Fresh Explore + Live!)
  const loadFreshHomeFeed = useCallback(
    async (seedOverride?: number, options?: { forceFresh?: boolean }) => {
      const fetchSeq = ++homeFetchSeqRef.current;
      const forceFresh = Boolean(options?.forceFresh);
      setHomeLoading(true);
      setHomeLoadError(null);
      lastBrowseViewRef.current = 'home';
      const seed = seedOverride ?? homeFeedSeedRef.current;
      const cfg = selectFreshHomeFeedConfig(seed);
      const profile = interestProfileRef.current;
      const plan = buildSmartHomeFeedPlan(
        profile,
        account.subscriptions,
        account.history,
        seed
      );

      try {
        const fetchBatch = async (q: string, uploadDate: string, type = 'video') => {
          try {
            const data = await searchYouTube(q, {
              uploadDate: uploadDate as YTSearchFilters['uploadDate'],
              type: type as YTSearchFilters['type'],
              duration: 'any',
              sortBy: 'relevance',
            });
            return data.items;
          } catch (error) {
            setHomeLoadError(getYouTubeErrorCode(error));
            throw error;
          }
        };

        // Ensure cold-start users (empty profile) still get rich rotating regional buckets
        const bucketsToFetch =
          plan.buckets.length >= 3
            ? plan.buckets
            : [
                ...plan.buckets,
                {
                  kind: 'explore' as const,
                  query: cfg.primaryQuery,
                  uploadDate: (cfg.uploadDate || 'week') as 'week' | 'month' | 'today' | 'any',
                  type: 'video' as const,
                },
                {
                  kind: 'explore' as const,
                  query: cfg.secondaryQuery,
                  uploadDate: 'month' as const,
                  type: 'video' as const,
                },
              ];

        const batchResults = await Promise.all(
          bucketsToFetch.map(async (b) => {
            const items = await fetchBatch(b.query, b.uploadDate, b.type);
            const sourceTag =
              b.kind === 'session'
                ? ('session' as const)
                : b.kind === 'affinity' || b.kind === 'discovery'
                ? ('personalized' as const)
                : b.kind === 'live'
                ? ('live' as const)
                : ('explore' as const);
            return items.map((item) => ({
              ...item,
              channelId: item.authorId,
              channelHandle: item.authorHandle,
              source: sourceTag,
            }));
          })
        );

        // Drop stale response if user clicked Home again while this request was in flight
        if (fetchSeq !== homeFetchSeqRef.current) return;

        setPersonalizedFeedBanner(plan.anchorChannelName || '');

        const flattened = batchResults.flat();
        const ranked = rankSmartHomeFeed(flattened, {
          profile,
          subscribedChannelKeys: new Set(
            account.subscriptions.map((s) => normalizeChannelKey(s.name))
          ),
          watchedVideoIds: new Set(account.history.map((h) => h.videoId)),
          dislikedVideoIds: new Set(dislikedVideoIds),
          recentlyShownIds: recentlyShownHomeIdsRef.current,
          preferFresh: forceFresh,
          refreshSeed: seed,
          limit: 28,
        });

        if (ranked.length > 0) {
          recentlyShownHomeIdsRef.current = mergeRecentlyShownVideoIds(
            recentlyShownHomeIdsRef.current,
            ranked.slice(0, 20).map((v) => v.id),
            64
          );
          allHomeVideosCacheRef.current = ranked;
          setHomeVideos(ranked);
          if (forceFresh) {
            setHomeRefreshEpoch((e) => e + 1);
          }
        } else {
          const fallback = await fetchBatch('Video Mới Nhất Việt Nam 2026', 'any', 'video');
          if (fetchSeq !== homeFetchSeqRef.current) return;
          allHomeVideosCacheRef.current = fallback;
          setHomeVideos(fallback);
        }
      } catch (error) {
        if (fetchSeq === homeFetchSeqRef.current) {
          const code = getYouTubeErrorCode(error);
          setHomeLoadError(code);
          showToast(
            `${isVi ? 'Không thể tải danh sách video mới' : 'Could not load fresh videos'} (${code})`
          );
        }
      } finally {
        if (fetchSeq === homeFetchSeqRef.current) {
          setHomeLoading(false);
        }
      }
    },
    [account.history, account.subscriptions, dislikedVideoIds, isVi, showToast]
  );

  // Load Live Streams specifically when user clicks "Trực tiếp" tab
  const loadLiveStreamsFeed = useCallback(
    async (targetView: 'home' | 'explore' = 'home') => {
      const isHomeFeed = targetView === 'home';
      if (isHomeFeed) {
        setHomeLoading(true);
        setHomeLoadError(null);
      } else {
        setLocalSearching(true);
        setSearchLoadError(null);
      }
      setActiveView(targetView);

      try {
        const queries = [
          'lofi chill music radio live',
          'esports gaming stream live',
        ];
        const batches = await Promise.all(
          queries.map(async (q) => {
            const data = await searchYouTube(q, {
              uploadDate: 'any',
              type: 'live',
              duration: 'any',
              sortBy: 'relevance',
            });
            return data.items;
          })
        );
        const flat = [...batches[0], ...batches[1]];
        const seen = new Set<string>();
        const liveFirst: YTVideoResult[] = [];
        const rest: YTVideoResult[] = [];
        for (const v of flat) {
          if (!v?.id || seen.has(v.id)) continue;
          seen.add(v.id);
          if (v.isLive) liveFirst.push(v);
          else rest.push(v);
        }
        const ordered = [...liveFirst, ...rest].slice(0, 28);
        if (isHomeFeed) setHomeVideos(ordered);
        else {
          setActiveSearchHeading(isVi ? 'Đang phát trực tiếp' : 'Live now');
          setChannelResults([]);
          setVideoResults(ordered);
        }
      } catch (error) {
        const code = getYouTubeErrorCode(error);
        if (isHomeFeed) setHomeLoadError(code);
        else setSearchLoadError(code);
        showToast(
          `${isVi ? 'Không thể tải danh sách kênh trực tiếp' : 'Failed to load live streams'} (${code})`
        );
      } finally {
        if (isHomeFeed) setHomeLoading(false);
        else setLocalSearching(false);
      }
    },
    [isVi, showToast]
  );

  // Load multi-bucket Vietnamese-dubbed international videos (MrBeast Tiếng Việt, Mark Rober, Kurzgesagt, National Geographic, etc.)
  const loadVietnameseDubbedFeed = useCallback(
    async (
      target: 'shelf' | 'home' | 'explore' = 'home',
      seedOverride?: number
    ) => {
      const seqRef = target === 'shelf' ? vnDubbedShelfSeqRef : vnDubbedFeedSeqRef;
      const seq = ++seqRef.current;
      const seed = seedOverride ?? vnDubbedSeedRef.current;
      if (target === 'shelf') {
        setVnDubbedLoading(true);
      } else if (target === 'home') {
        setHomeLoading(true);
        setActiveView('home');
      } else {
        setLocalSearching(true);
        setActiveView('explore');
      }

      try {
        const buckets = buildVietnameseDubCategoryQueries(seed, target === 'shelf' ? 3 : 4);
        const batches = await Promise.all(
          buckets.map(async (b) => {
            const data = await searchYouTube(b.query, {
              uploadDate: b.uploadDate,
              type: 'video',
              duration: 'any',
              sortBy: b.sortBy,
            });
            return data.items;
          })
        );

        if (seq !== seqRef.current) return;

        const ranked = rankVietnameseDubVideos(batches.flat(), {
          limit: target === 'shelf' ? 12 : 28,
          maxPerChannel: target === 'shelf' ? 2 : 3,
          seed,
        });

        if (ranked.length > 0) {
          if (target === 'shelf') {
            setHomeVnDubbedVideos(ranked);
          } else if (target === 'home') {
            setHomeVideos(ranked);
            setHomeVnDubbedVideos((prev) => (prev.length === 0 ? ranked.slice(0, 12) : prev));
          } else {
            setActiveSearchHeading(
              isVi ? 'Video quốc tế thuyết minh tiếng Việt' : 'Vietnamese-dubbed international videos'
            );
            setChannelResults([]);
            setVideoResults(ranked);
          }
        }
      } catch (error) {
        if (target !== 'shelf') {
          const code = getYouTubeErrorCode(error);
          if (target === 'home') setHomeLoadError(code);
          else setSearchLoadError(code);
          showToast(
            `${isVi
              ? 'Không thể tải danh sách video quốc tế thuyết minh'
              : 'Failed to load Vietnamese-dubbed international videos'} (${code})`
          );
        }
      } finally {
        if (seq === seqRef.current) {
          if (target === 'shelf') setVnDubbedLoading(false);
          else if (target === 'home') setHomeLoading(false);
          else setLocalSearching(false);
        }
      }
    },
    [isVi, showToast]
  );

  const loadShortsFeed = useCallback(async (seed: number, topicQuery = '') => {
    setShortsLoading(true);
    setHomeLoadError(null);
    try {
      const shortQueries = ['trending', 'funny', 'music', 'gaming'];
      const query =
        topicQuery.trim() ||
        `${shortQueries[Math.abs(Math.floor(seed)) % shortQueries.length]} YouTube Shorts`;
      const data = await searchYouTube(`${query} #shorts`, { type: 'video' });
      const shorts = data.items
        .filter((item) => item.duration === 0 || item.duration <= 60)
        .map((item) => ({ ...item, isShort: true }));
      if (shorts.length > 0) setHomeShorts(shorts);
      else setHomeLoadError('EMPTY_RESULTS');
    } catch (error) {
      setHomeLoadError(getYouTubeErrorCode(error));
    } finally {
      setShortsLoading(false);
    }
  }, []);

  // Persist user Saved Music Playlists cleanly whenever modified
  useEffect(() => {
    persistSavedMusicPlaylists(savedMusicPlaylists);
  }, [savedMusicPlaylists]);

  const isTrackInSavedPlaylist = useCallback(
    (videoId: string) => isTrackInAnyMusicPlaylist(savedMusicPlaylists, videoId),
    [savedMusicPlaylists]
  );

  const loadHomeMusicMixes = useCallback(
    async (offsetOverride?: number, dateKeyOverride?: string) => {
      const targetDateKey = dateKeyOverride || getMusicDateKey();
      const targetOffset =
        typeof offsetOverride === 'number' ? offsetOverride : musicRefreshOffset;
      setMusicDateKey(targetDateKey);
      setMusicMixesLoading(true);
      setMusicLoadError(null);

      try {
        const trendingPresets = selectDailyTrendingPresets(targetDateKey, targetOffset, 4);
        const dailyQueries = selectDailyDiscoveryQueries(targetDateKey, targetOffset, 3);
        const albumPresets = selectDailyAlbums2026Presets(targetDateKey, targetOffset, 6);

        const searchMusicBucket = async (
          query: string,
          uploadDate: string = 'month',
          sortBy: string = 'relevance'
        ): Promise<YTVideoResult[]> => {
          try {
            const data = await searchYouTube(query, {
              uploadDate: uploadDate as YTSearchFilters['uploadDate'],
              type: 'video',
              duration: 'any',
              sortBy: sortBy as YTSearchFilters['sortBy'],
            });
            if (data.items.length >= 4 || uploadDate === 'any') return data.items;
            const fallback = await searchYouTube(query, {
              uploadDate: 'any',
              type: 'video',
              duration: 'any',
              sortBy: 'relevance',
            });
            return [...data.items, ...fallback.items];
          } catch (error) {
            setMusicLoadError(getYouTubeErrorCode(error));
            return [];
          }
        };

        // Fetch live YouTube Music Charts + Daily New Releases + Trending Playlists + 2026 Albums in parallel
        const [chartsPayload, trendingFetched, dailyFetched, albumsFetched] = await Promise.all([
          getYouTubeMusicCharts().catch((error: unknown) => {
            setMusicLoadError(getYouTubeErrorCode(error));
            return null;
          }),
          Promise.all(
            trendingPresets.map(async (preset) => ({
              preset,
              items: await searchMusicBucket(
                preset.query,
                preset.uploadDate || 'month',
                preset.sortBy || 'relevance'
              ),
            }))
          ),
          Promise.all(
            dailyQueries.map(async (dq) => ({
              preset: {
                id: dq.id,
                titleVi: dq.labelVi,
                titleEn: dq.labelEn,
                curatorVi: 'YouTube Music',
                curatorEn: 'YouTube Music',
                query: dq.query,
                accentTint: 'rgba(62, 82, 108, 0.44)',
              } as MusicMixPreset,
              items: await searchMusicBucket(dq.query, dq.uploadDate, dq.sortBy),
            }))
          ),
          Promise.all(
            albumPresets.map(async (preset) => ({
              preset,
              items: await searchMusicBucket(
                preset.query,
                preset.uploadDate || 'year',
                preset.sortBy || 'views'
              ),
            }))
          ),
        ]);

        const liveTrending: YTVideoResult[] = Array.isArray(chartsPayload?.trendingTracks)
          ? (chartsPayload.trendingTracks as YTVideoResult[])
          : [];
        const liveNewReleases: YTVideoResult[] = Array.isArray(chartsPayload?.newReleases)
          ? (chartsPayload.newReleases as YTVideoResult[])
          : [];

        // Blend real YouTube Music Charts right at the front of the first daily & trending buckets
        const mergedTrending = trendingFetched.map((bucket, idx) =>
          idx === 0 && liveTrending.length > 0
            ? { preset: bucket.preset, items: [...liveTrending.slice(0, 10), ...bucket.items] }
            : bucket
        );
        const mergedDaily = [
          ...(liveNewReleases.length > 0
            ? [
                {
                  preset: {
                    id: 'ytm-live-new-releases',
                    titleVi: 'YouTube Music Mới Phát Hành',
                    titleEn: 'YouTube Music New Releases',
                    curatorVi: 'YouTube Music',
                    curatorEn: 'YouTube Music',
                    query: '',
                    accentTint: 'rgba(66, 78, 104, 0.44)',
                  } as MusicMixPreset,
                  items: liveNewReleases,
                },
              ]
            : []),
          ...dailyFetched,
        ];

        if (mergedTrending.some((b) => b.items.length > 0)) {
          setMusicMixBuckets(mergedTrending);
        }
        if (mergedDaily.some((b) => b.items.length > 0)) {
          setDailyMusicBuckets(mergedDaily);
        }
        if (albumsFetched.some((b) => b.items.length > 0)) {
          setAlbum2026Buckets(albumsFetched);
        }
        if (
          !liveTrending.length &&
          !liveNewReleases.length &&
          !mergedTrending.some((bucket) => bucket.items.length) &&
          !mergedDaily.some((bucket) => bucket.items.length) &&
          !albumsFetched.some((bucket) => bucket.items.length)
        ) {
          setMusicLoadError((current) => current || 'EMPTY_RESULTS');
        }
      } catch (error) {
        setMusicLoadError(getYouTubeErrorCode(error));
      } finally {
        setMusicMixesLoading(false);
      }
    },
    [musicRefreshOffset]
  );

  // Automatic calendar-day rollover: whenever a new day starts while app is open, refresh daily music automatically
  useEffect(() => {
    const checkDayRollover = () => {
      const today = getMusicDateKey();
      if (today !== musicDateKey) {
        setMusicRefreshOffset(0);
        void loadHomeMusicMixes(0, today);
      }
    };
    const interval = window.setInterval(checkDayRollover, 5 * 60 * 1000);
    window.addEventListener('focus', checkDayRollover);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', checkDayRollover);
    };
  }, [musicDateKey, loadHomeMusicMixes]);

  const handleRefreshDailyMusic = useCallback(() => {
    const nextOffset = musicRefreshOffset + 1;
    setMusicRefreshOffset(nextOffset);
    void loadHomeMusicMixes(nextOffset, getMusicDateKey());
    showToast(
      isVi
        ? 'Đang cập nhật danh sách nhạc YouTube Music mới...'
        : 'Refreshing YouTube Music daily lists...'
    );
  }, [musicRefreshOffset, loadHomeMusicMixes, showToast, isVi]);

  const homeMusicMixes = useMemo(
    () =>
      buildCommunityMusicMixes(musicMixBuckets, {
        isVi,
        profile: interestProfile,
        maxTracksPerMix: 8,
        dateKey: musicDateKey,
        refreshOffset: musicRefreshOffset,
      }),
    [musicMixBuckets, isVi, interestProfile, musicDateKey, musicRefreshOffset]
  );

  const dailyMusicSeedTitles = useMemo(() => {
    const likedTitles = account.likedVideos.slice(0, 6).map((v) => v.title);
    const historyTitles = account.history.slice(0, 6).map((v) => v.title);
    return [...likedTitles, ...historyTitles].filter((t) => Boolean(t && t.trim()));
  }, [account.likedVideos, account.history]);

  const homeDailyMusicCards = useMemo(
    () =>
      buildDailyMusicDiscoveryCards(
        dailyMusicBuckets.length > 0 ? dailyMusicBuckets : musicMixBuckets,
        {
          isVi,
          profile: interestProfile,
          seedTitles: dailyMusicSeedTitles,
          limit: 8,
          dateKey: musicDateKey,
          refreshOffset: musicRefreshOffset,
        }
      ),
    [
      dailyMusicBuckets,
      musicMixBuckets,
      isVi,
      interestProfile,
      dailyMusicSeedTitles,
      musicDateKey,
      musicRefreshOffset,
    ]
  );

  const homeAlbums2026 = useMemo(
    () =>
      buildAlbums2026(album2026Buckets, {
        isVi,
        profile: interestProfile,
        maxTracksPerAlbum: 8,
        dateKey: musicDateKey,
        refreshOffset: musicRefreshOffset,
      }),
    [album2026Buckets, isVi, interestProfile, musicDateKey, musicRefreshOffset]
  );

  const homeQuickSingles = useMemo(
    () =>
      buildQuickSinglesStrip(
        dailyMusicBuckets.length > 0 ? dailyMusicBuckets : musicMixBuckets,
        {
          isVi,
          profile: interestProfile,
          excludeIds: new Set(homeDailyMusicCards.slice(0, 3).map((c) => c.id)),
          limit: 10,
        }
      ),
    [dailyMusicBuckets, musicMixBuckets, isVi, interestProfile, homeDailyMusicCards]
  );

  // Curated pool of today's best tracks for the "Chọn mấy bài hay" playlist builder
  const curateMusicCatalogTracks = useMemo<SavedMusicTrack[]>(() => {
    const raw: YTVideoResult[] = [
      ...homeDailyMusicCards.map((c) => c.video),
      ...homeMusicMixes.flatMap((m) => m.tracks.map((t) => t.video)),
      ...homeAlbums2026.flatMap((a) => a.tracks.map((t) => t.video)),
      ...homeQuickSingles.map((s) => s.video),
    ];
    const seen = new Set<string>();
    const out: SavedMusicTrack[] = [];
    for (const v of raw) {
      if (!v?.id || seen.has(v.id)) continue;
      seen.add(v.id);
      out.push(toSavedMusicTrack(v));
      if (out.length >= 60) break;
    }
    return out;
  }, [homeDailyMusicCards, homeMusicMixes, homeAlbums2026, homeQuickSingles]);

  const activeSavedPlaylist = useMemo(
    () =>
      activeSavedPlaylistId
        ? savedMusicPlaylists.find((p) => p.id === activeSavedPlaylistId) || null
        : null,
    [activeSavedPlaylistId, savedMusicPlaylists]
  );

  const handleOpenSaveTrackToMusicPlaylist = useCallback((video: YTVideoResult) => {
    setSaveMusicPlaylistReq({
      mode: 'single',
      tracks: [toSavedMusicTrack(video)],
    });
  }, []);

  const handleOpenSaveMixToMusicPlaylist = useCallback((mix: CommunityMusicMix) => {
    setSaveMusicPlaylistReq({
      mode: 'batch',
      tracks: mix.tracks.map((t) => toSavedMusicTrack(t.video)),
      suggestedName: mix.title,
    });
  }, []);

  const handleOpenSaveAlbumToMusicPlaylist = useCallback((album: MusicAlbum2026) => {
    setSaveMusicPlaylistReq({
      mode: 'batch',
      tracks: album.tracks.map((t) => toSavedMusicTrack(t.video)),
      suggestedName: album.title,
    });
  }, []);

  const handleOpenCurateMusicPlaylist = useCallback((targetPlaylist?: SavedMusicPlaylist) => {
    setSaveMusicPlaylistReq({
      mode: 'curate',
      tracks: [],
      targetPlaylistId: targetPlaylist?.id,
    });
  }, []);

  const handleToggleTrackInSavedPlaylist = useCallback(
    (playlistId: string, track: SavedMusicTrack) => {
      setSavedMusicPlaylists((prev) => {
        const res = toggleTrackInMusicPlaylist(prev, playlistId, track);
        const plName = prev.find((p) => p.id === playlistId)?.name || '';
        showToast(
          res.saved
            ? isVi
              ? `Đã lưu vào "${plName}"`
              : `Saved to "${plName}"`
            : isVi
            ? `Đã xóa khỏi "${plName}"`
            : `Removed from "${plName}"`
        );
        return res.playlists;
      });
    },
    [isVi, showToast]
  );

  const handleAddTracksToSavedPlaylist = useCallback(
    (playlistId: string, tracks: SavedMusicTrack[]) => {
      setSavedMusicPlaylists((prev) => {
        const res = addMultipleTracksToMusicPlaylist(prev, playlistId, tracks);
        const plName = prev.find((p) => p.id === playlistId)?.name || '';
        showToast(
          res.addedCount > 0
            ? isVi
              ? `Đã thêm ${res.addedCount} bài vào "${plName}"`
              : `Added ${res.addedCount} tracks to "${plName}"`
            : isVi
            ? `Các bài hát đã có sẵn trong "${plName}"`
            : `Tracks are already in "${plName}"`
        );
        return res.playlists;
      });
    },
    [isVi, showToast]
  );

  const handleCreateMusicPlaylistWithTracks = useCallback(
    (name: string, tracks: SavedMusicTrack[]) => {
      setSavedMusicPlaylists((prev) => {
        const res = createMusicPlaylist(prev, {
          name,
          initialTracks: tracks,
        });
        if (res.created) {
          showToast(
            isVi
              ? `Đã lưu danh sách nhạc "${res.created.name}" (${res.created.tracks.length} bài)`
              : `Saved playlist "${res.created.name}" (${res.created.tracks.length} tracks)`
          );
        }
        return res.playlists;
      });
    },
    [isVi, showToast]
  );

  // Load fresh diverse YouTube Home feed + Shorts shelf + Vietnamese-dubbed foreign shelf + YouTube Music on first open
  useEffect(() => {
    if (!musicOnly) {
      void loadFreshHomeFeed(homeFeedSeedRef.current);
      void loadShortsFeed(shortsSeedRef.current);
      void loadVietnameseDubbedFeed('shelf', vnDubbedSeedRef.current);
    }
    void loadHomeMusicMixes(0, getMusicDateKey());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [musicOnly]);

  const lastHandledPlayRef = useRef<{ videoId: string; title: string } | null>(null);

  // Automatically record currently opened video in Watch History when entering Watch view
  // (handles direct URL pastes & post-load metadata refinement without duplicating handlePlayVideoItem)
  useEffect(() => {
    if (activeView !== 'watch' || !media || !activeVideoId) return;
    const prevHandled = lastHandledPlayRef.current;
    if (prevHandled && prevHandled.videoId === activeVideoId && prevHandled.title === media.title) {
      return;
    }
    lastHandledPlayRef.current = { videoId: activeVideoId, title: media.title };
    const savedSec = account.getWatchedProgress(activeVideoId);
    void account.recordWatchProgress(
      {
        id: activeVideoId,
        title: media.title,
        author: media.author,
        authorAvatar: media.authorAvatar || media.avatar,
        cover: media.thumbnail || media.maxResThumbnail,
        url: media.sourceUrl || `https://www.youtube.com/watch?v=${activeVideoId}`,
        duration: media.duration || 0,
      },
      savedSec,
      true
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeView, activeVideoId, media?.title]);

  // Close details/share/comments panels & reset Up Next filter whenever active video changes
  useEffect(() => {
    setShowVideoDetails(false);
    setDetailsDescExpanded(false);
    setDetailsSearchQuery('');
    setShowShareSheet(false);
    setShowMoreMenu(false);
    setMobileCommentsOpen(false);
    setUpNextFilter('all');
    setDesktopLiveChatOpen(true);
    playerCurrentTimeRef.current = 0;
  }, [activeVideoId]);

  const isCurrentLive = useMemo(() => {
    if (liveStatusByVideoId[activeVideoId]) return true;
    const fromHome = homeVideos.find((v) => v.id === activeVideoId);
    if (fromHome?.isLive) return true;
    const fromSearch = videoResults.find((v) => v.id === activeVideoId);
    if (fromSearch?.isLive) return true;
    return false;
  }, [activeVideoId, liveStatusByVideoId, homeVideos, videoResults]);

  const activeLiveChatInfo = liveChatReplayByVideoId[activeVideoId];
  const hasLiveChatReplay = Boolean(!isCurrentLive && activeLiveChatInfo?.available);
  const teaserMode = useMemo(
    () =>
      resolveCommentTeaserMode({
        isLive: isCurrentLive,
        hasLiveChatReplay,
        isVi,
      }),
    [isCurrentLive, hasLiveChatReplay, isVi]
  );

  useEffect(() => {
    setTeaserDotIndex(isCurrentLive ? 1 : 0);
    setMobileCommentsTab(isCurrentLive ? 'liveChat' : 'comments');
  }, [activeVideoId, isCurrentLive]);

  useEffect(() => {
    if (!teaserMode.showDots && teaserDotIndex !== 0) {
      setTeaserDotIndex(0);
    }
  }, [teaserMode.showDots, teaserDotIndex]);

  // Silent Auto-Adaptive Acoustic Mastering Engine (no visible EQ UI — automatically tunes per video content)
  const adaptiveAudio = useMemo(
    () => detectAdaptiveAudioProfile(media?.title || '', media?.author || '', isCurrentLive),
    [media?.title, media?.author, isCurrentLive]
  );

  const activeVideoDetails = videoDetailsByVideoId[activeVideoId];

  const activeVideoChapters = useMemo(() => {
    if (activeVideoDetails?.chapters && activeVideoDetails.chapters.length > 0) {
      return activeVideoDetails.chapters;
    }
    if (activeVideoDetails?.description) {
      return extractDescriptionTimestamps(activeVideoDetails.description);
    }
    return [];
  }, [activeVideoDetails]);

  // Opportunistically cache same-channel uploads when watching a video so smart recommendations are rich
  useEffect(() => {
    const author = media?.author?.trim();
    if (!author || activeView !== 'watch') return;
    const chKey = normalizeChannelKey(author);
    if (!chKey || (channelUploadsByKey[chKey]?.length || 0) >= 4) return;
    let cancelled = false;
    void searchYouTube(author, {
      type: 'video',
      uploadDate: 'any',
      duration: 'any',
      sortBy: 'relevance',
    })
      .then((data) => {
        if (cancelled) return;
        const items = data.items.slice(0, 14);
        if (items.length > 0) {
          setChannelUploadsByKey((prev) => ({ ...prev, [chKey]: items }));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeView, media?.author, channelUploadsByKey]);

  const watchedVideoIds = useMemo(
    () => new Set(account.history.map((h) => h.videoId)),
    [account.history]
  );

  const subscribedChannelKeys = useMemo(
    () => new Set(account.subscriptions.map((s) => normalizeChannelKey(s.name))),
    [account.subscriptions]
  );

  const upNextList = useMemo(() => {
    const contextual = relatedByVideoId[activeVideoId] || [];
    const related = Array.isArray(media?.relatedVideos) ? media!.relatedVideos! : [];
    const authorKey = normalizeChannelKey(media?.author || '');
    const channelUploads = authorKey ? channelUploadsByKey[authorKey] || [] : [];

    // Exclude items already in the dedicated Queue Panel from the generic Up Next feed so both rails stay crisp
    const queueIds = new Set<string>(playlistQueue.items.map((q) => q.id));

    const candidates: (YTWatchItem & {
      source?: 'playlist' | 'contextual' | 'channel_uploads' | 'search' | 'home' | 'personalized';
    })[] = [
      ...contextual.map((v) => ({ ...v, source: 'contextual' as const })),
      ...channelUploads.map((v) => ({ ...v, source: 'channel_uploads' as const })),
      ...related.map((v) => ({ ...v, source: 'contextual' as const })),
      ...videoResults.map((v) => ({ ...v, source: 'search' as const })),
      ...homeVideos.map((v) => ({ ...v, source: 'home' as const })),
      ...searchResults.map((v) => ({ ...v, source: 'search' as const })),
    ];

    const ranked = rankSmartUpNextVideos(candidates, {
      activeVideoId,
      activeTitle: media?.title || '',
      activeAuthor: media?.author || '',
      profile: interestProfile,
      watchedVideoIds,
      subscribedChannelKeys,
      dislikedVideoIds: new Set(dislikedVideoIds),
      limit: 28,
    }).filter((item) => !queueIds.has(item.id));

    return ranked.slice(0, 28);
  }, [
    activeVideoId,
    playlistQueue.items,
    relatedByVideoId,
    channelUploadsByKey,
    media,
    videoResults,
    homeVideos,
    searchResults,
    interestProfile,
    watchedVideoIds,
    subscribedChannelKeys,
    dislikedVideoIds,
  ]);

  const hasLiveUpNext = useMemo(() => upNextList.some((v) => v.isLive), [upNextList]);

  const filteredUpNextList = useMemo(() => {
    if (upNextFilter === 'series') {
      if (playlistQueue.items.length > 0) {
        return playlistQueue.items.filter((v) => v.id !== activeVideoId);
      }
      const contextual = relatedByVideoId[activeVideoId] || [];
      return contextual.length > 0 ? contextual.slice(0, 12) : upNextList;
    }
    if (upNextFilter === 'channel' && media?.author) {
      const targetAuthor = media.author.trim().toLowerCase();
      const matched = upNextList.filter(
        (v) => (v.author || '').trim().toLowerCase() === targetAuthor
      );
      return matched.length > 0 ? matched : upNextList;
    }
    if (upNextFilter === 'related') {
      const contextual = relatedByVideoId[activeVideoId] || [];
      return contextual.length > 0 ? contextual : upNextList;
    }
    if (upNextFilter === 'live') {
      const liveItems = upNextList.filter((v) => v.isLive);
      return liveItems.length > 0 ? liveItems : upNextList;
    }
    return upNextList;
  }, [
    upNextFilter,
    upNextList,
    playlistQueue.items,
    media?.author,
    relatedByVideoId,
    activeVideoId,
  ]);

  const restoreScrollForView = useCallback((target: YTNavView) => {
    const saved = scrollByViewRef.current[target] ?? 0;
    window.requestAnimationFrame(() => {
      if (mainScrollRef.current) {
        mainScrollRef.current.scrollTop = saved;
      }
    });
  }, []);

  const navigateTo = (view: YTNavView) => {
    if (mainScrollRef.current) {
      scrollByViewRef.current[activeView] = mainScrollRef.current.scrollTop;
    }
    if (shouldCollapseMobileSearchOnNavigate(view)) {
      setMobileSearchOpen(false);
      setSearchFocused(false);
      searchInputRef.current?.blur();
    }
    if (view !== 'watch') {
      lastBrowseViewRef.current = view;
      if (view === 'shorts') {
        setMiniPlayerActive(false);
      } else if (activeView === 'watch' && isPlayerPlaying) {
        setMiniPlayerActive(true);
      }
    } else {
      setMiniPlayerActive(false);
    }
    setActiveView(view);
    setMobileDrawerOpen(false);
    setDesktopWatchGuideOpen(false);
    setShowAccountMenu(false);
    setShowNotificationsMenu(false);
    if (view === 'watch') {
      setSidebarExpanded(false);
      if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0;
    } else {
      if (view === 'home' && typeof window !== 'undefined' && window.innerWidth >= 1024) {
        setSidebarExpanded(true);
      }
      restoreScrollForView(view);
    }
  };

  // Pull-to-refresh & explicit refresh handler: rotates seeds and loads genuinely new videos
  const handlePullRefreshHome = useCallback(async () => {
    if (homeVideos.length > 0) {
      recentlyShownHomeIdsRef.current = mergeRecentlyShownVideoIds(
        recentlyShownHomeIdsRef.current,
        homeVideos.slice(0, 20).map((v) => v.id),
        64
      );
    }

    if (activeCategory === 'live') {
      await loadLiveStreamsFeed('home');
      return;
    }
    if (activeCategory === 'vn_dubbed') {
      vnDubbedSeedRef.current += 1;
      await loadVietnameseDubbedFeed('home', vnDubbedSeedRef.current);
      return;
    }
    if (activeCategory !== 'all') {
      const activeCat = YOUTUBE_CATEGORIES.find((c) => c.id === activeCategory);
      if (activeCat) {
        await executeFullYouTubeSearch(activeCat.query, DEFAULT_YT_SEARCH_FILTERS, 'home');
        return;
      }
    }

    homeFeedSeedRef.current += 1;
    shortsSeedRef.current += 1;
    vnDubbedSeedRef.current += 1;
    await Promise.all([
      loadFreshHomeFeed(homeFeedSeedRef.current, { forceFresh: true }),
      loadShortsFeed(shortsSeedRef.current),
      loadVietnameseDubbedFeed('shelf', vnDubbedSeedRef.current),
    ]);
  }, [
    activeCategory,
    executeFullYouTubeSearch,
    homeVideos,
    loadFreshHomeFeed,
    loadLiveStreamsFeed,
    loadShortsFeed,
    loadVietnameseDubbedFeed,
  ]);

  const homePullRefresh = useYouTubePullToRefresh({
    containerRef: mainScrollRef,
    enabled: activeView === 'home',
    onRefresh: handlePullRefreshHome,
  });

  // Home Icon handler: simply returns to Home / scrolls smoothly to top WITHOUT reloading videos!
  // (To refresh videos on Home, pull down from the top until the YouTube refresh circle appears.)
  const handleHomeIconClick = () => {
    const currentScrollTop = mainScrollRef.current?.scrollTop ?? 0;
    const decision = resolveHomeIconAction({
      activeView,
      activeCategory,
      hasHomeVideos: homeVideos.length > 0,
      hasCachedAllVideos: allHomeVideosCacheRef.current.length > 0,
      scrollTop: currentScrollTop,
    });

    if (decision.resetCategoryToAll) {
      setActiveCategory('all');
    }
    if (decision.restoreCachedAllVideos && allHomeVideosCacheRef.current.length > 0) {
      setHomeVideos(allHomeVideosCacheRef.current);
    }
    if (decision.navigateToHome) {
      navigateTo('home');
    }
    if (decision.scrollToTop) {
      scrollByViewRef.current.home = 0;
      window.requestAnimationFrame(() => {
        if (mainScrollRef.current) {
          mainScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    }
    if (decision.loadInitialIfEmpty) {
      void loadFreshHomeFeed(homeFeedSeedRef.current);
    }
  };

  const handleMinimizeToMiniPlayer = useCallback(() => {
    const hasActiveSearch = Boolean(activeSearchHeading.trim() && videoResults.length > 0);
    const targetView = resolveMinimizeReturnView(lastBrowseViewRef.current, hasActiveSearch);
    setMiniPlayerActive(true);
    setActiveView(targetView);
    setMobileSearchOpen(false);
    setSearchFocused(false);
    setMobileDrawerOpen(false);
    if (targetView === 'home' && typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setSidebarExpanded(true);
    }
    restoreScrollForView(targetView);
  }, [activeSearchHeading, videoResults.length, restoreScrollForView]);

  const handleExpandFromMiniPlayer = useCallback(() => {
    if (activeView !== 'watch') {
      lastBrowseViewRef.current = activeView;
      if (mainScrollRef.current) {
        scrollByViewRef.current[activeView] = mainScrollRef.current.scrollTop;
      }
    }
    setMiniPlayerActive(false);
    setActiveView('watch');
    setMobileSearchOpen(false);
    setSearchFocused(false);
    searchInputRef.current?.blur();
    setSidebarExpanded(false);
    setMobileDrawerOpen(false);
    window.requestAnimationFrame(() => {
      if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0;
    });
  }, [activeView]);

  const handleCloseMiniPlayer = useCallback(() => {
    setMiniPlayerActive(false);
  }, []);

  const runSearchFromInput = (queryOverride?: string) => {
    const q = (queryOverride ?? ytQuery).trim();
    if (!q) return;
    setSearchFocused(false);
    searchInputRef.current?.blur();
    setShowAllChannels(false);
    setYtQuery(q);
    if (/https?:\/\//i.test(q) || /(?:youtube\.com|youtu\.be)/i.test(q)) {
      setMobileSearchOpen(false);
      setResumeStartSec(0);
      setMiniPlayerActive(false);
      setActiveView('watch');
      setSidebarExpanded(false);
      onSelectVideoUrl(q);
      return;
    }
    if (isMobileViewport) {
      // Keep the compact YouTube Mobile query bar visible while browsing search results;
      // it collapses back into the search icon the instant the user opens a video.
      setMobileSearchOpen(true);
    }
    if (activeView === 'watch' && isPlayerPlaying) {
      setMiniPlayerActive(true);
    }
    lastBrowseViewRef.current = 'explore';
    saveRecentSearch(q);
    setInterestProfile((prev) => recordSearchIntent(prev, q, Date.now()));
    void executeFullYouTubeSearch(q, searchFilters, 'explore');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearchFromInput();
  };

  const handleFilterChange = (nextFilters: YTSearchFilters) => {
    setSearchFilters(nextFilters);
    const activeQ =
      ytQuery.trim() || activeSearchHeading || 'Video Thịnh Hành Việt Nam Hot Nhất 2026';
    void executeFullYouTubeSearch(activeQ, nextFilters, 'explore');
  };

  const handleResetFilters = () => {
    setSearchFilters(DEFAULT_YT_SEARCH_FILTERS);
    const activeQ =
      ytQuery.trim() || activeSearchHeading || 'Video Thịnh Hành Việt Nam Hot Nhất 2026';
    void executeFullYouTubeSearch(activeQ, DEFAULT_YT_SEARCH_FILTERS, 'explore');
  };

  const handlePlayVideoItem = useCallback(
    (item: YTWatchItem, startSec = 0) => {
      if (activeView !== 'watch') {
        lastBrowseViewRef.current = activeView;
        if (mainScrollRef.current) {
          scrollByViewRef.current[activeView] = mainScrollRef.current.scrollTop;
        }
      }
      setResumeStartSec(startSec);
      if (item.isLive) {
        const cleanVid = extractYouTubeVideoId(item.id) || item.id;
        if (cleanVid) {
          setLiveStatusByVideoId((prev) => ({ ...prev, [cleanVid]: true }));
        }
      }
      setMiniPlayerActive(false);
      setActiveView('watch');
      setSidebarExpanded(false);
      setMobileSearchOpen(false);
      setSearchFocused(false);
      searchInputRef.current?.blur();
      setMobileDrawerOpen(false);
      if (mainScrollRef.current) {
        mainScrollRef.current.scrollTop = 0;
        window.requestAnimationFrame(() => {
          if (mainScrollRef.current) {
            mainScrollRef.current.scrollTop = 0;
          }
        });
      }
      // If switching away from a previous long video after a quick bounce (<18s), record dissatisfaction signal
      const prevPlayedSec = playerCurrentTimeRef.current || 0;
      if (
        activeView === 'watch' &&
        media &&
        activeVideoId &&
        activeVideoId !== item.id &&
        !isCurrentLive &&
        media.duration >= 90 &&
        prevPlayedSec > 2 &&
        prevPlayedSec < 18
      ) {
        setInterestProfile((prev) =>
          recordWatchCompletion(prev, {
            videoId: activeVideoId,
            title: media.title,
            channelName: media.author,
            watchedSeconds: prevPlayedSec,
            durationSeconds: media.duration,
            isLive: false,
            nowMs: Date.now(),
          })
        );
      }

      lastHandledPlayRef.current = { videoId: item.id, title: item.title };
      setInterestProfile((prev) =>
        recordChannelInteraction(prev, {
          channelName: item.author,
          sampleTitles: [item.title],
          weightDelta: 3,
          videoId: item.id,
          durationSec: item.duration,
          nowMs: Date.now(),
        })
      );
      onSelectVideoUrl(item.url, item);
      void account.recordWatchProgress(
        {
          id: item.id,
          title: item.title,
          author: item.author,
          authorAvatar: item.authorAvatar || item.avatar,
          cover: item.cover,
          url: item.url,
          duration: item.duration,
        },
        startSec,
        true
      );
    },
    [account, activeView, activeVideoId, isCurrentLive, media, onSelectVideoUrl]
  );

  const handlePlayHistoryItem = useCallback(
    (item: SyncedWatchHistoryRecord, fromStart = false) => {
      const startSec = fromStart ? 0 : resolveResumeTimestamp(item.watchedSeconds, item.duration);
      handlePlayVideoItem(
        {
          id: item.videoId,
          title: item.title,
          author: item.author,
          authorAvatar: item.authorAvatar,
          cover: item.cover,
          url: item.url,
          duration: item.duration,
        },
        startSec
      );
    },
    [handlePlayVideoItem]
  );

  const handlePlaySavedItem = useCallback(
    (item: SyncedSavedVideoRecord) => {
      const savedSec = account.getWatchedProgress(item.videoId);
      const startSec = resolveResumeTimestamp(savedSec, item.duration);
      handlePlayVideoItem(
        {
          id: item.videoId,
          title: item.title,
          author: item.author,
          authorAvatar: item.authorAvatar,
          cover: item.cover,
          url: item.url,
          duration: item.duration,
        },
        startSec
      );
    },
    [account, handlePlayVideoItem]
  );

  // ==================== DEDICATED YOUTUBE QUEUE / PLAYLIST ENGINE ====================
  const toQueueTrack = useCallback((v: YTWatchItem | YTVideoResult): QueueTrackItem => {
    return {
      id: v.id,
      title: v.title,
      author: v.author,
      authorAvatar: v.authorAvatar || ('avatar' in v ? v.avatar : undefined),
      cover: upgradeYouTubeThumbnailUrl(v.cover, v.id, { isLive: v.isLive }),
      url: v.url || `https://www.youtube.com/watch?v=${v.id}`,
      duration: v.duration || 0,
      views: v.views,
      viewText: 'viewText' in v ? (v as YTVideoResult).viewText : undefined,
      uploadedDate: v.uploadedDate,
      isLive: v.isLive,
    };
  }, []);

  const currentMediaAsQueueTrack = useCallback((): QueueTrackItem | null => {
    if (!media || !activeVideoId) return null;
    return {
      id: activeVideoId,
      title: media.title,
      author: media.author,
      authorAvatar: media.authorAvatar || media.avatar,
      cover: upgradeYouTubeThumbnailUrl(media.maxResThumbnail || media.thumbnail, activeVideoId, {
        isLive: isCurrentLive,
      }),
      url: media.sourceUrl || `https://www.youtube.com/watch?v=${activeVideoId}`,
      duration: media.duration || 0,
      views: media.stats?.views,
      isLive: isCurrentLive,
    };
  }, [media, activeVideoId, isCurrentLive]);

  const startQueueSession = useCallback(
    (params: {
      title: string;
      subtitle?: string;
      isPrivate?: boolean;
      items: QueueTrackItem[];
      startIndex?: number;
      toastMessage?: string;
    }) => {
      const nextQueue = createQueueSession({
        title: params.title,
        subtitle: params.subtitle || 'OmniTube',
        isPrivate: params.isPrivate,
        items: params.items,
        startIndex: params.startIndex ?? 0,
      });
      if (nextQueue.items.length === 0) return;
      const targetTrack = nextQueue.items[nextQueue.currentIndex];
      setPlaylistQueue(nextQueue);
      setDesktopQueueExpanded(true);
      setMobileQueueOpen(false);
      handlePlayVideoItem(targetTrack, 0);
      if (params.toastMessage) {
        showToast(params.toastMessage, 2100);
      }
    },
    [handlePlayVideoItem, showToast]
  );

  const handleAddToQueue = useCallback(
    (item: YTWatchItem | YTVideoResult) => {
      const track = toQueueTrack(item);
      let wasAdded = false;
      setPlaylistQueue((prev) => {
        const res = appendItemToQueue(prev, track, {
          currentPlayingItem: activeView === 'watch' ? currentMediaAsQueueTrack() : null,
          fallbackTitle: isVi ? 'Danh sách chờ' : 'Queue',
          fallbackSubtitle:
            account.user?.displayName ||
            account.user?.email ||
            (isVi ? 'Danh sách phát hiện tại' : 'Current queue'),
        });
        wasAdded = res.added;
        return res.nextState;
      });
      setDesktopQueueExpanded(true);
      showToast(
        wasAdded
          ? isVi
            ? 'Đã thêm vào danh sách chờ'
            : 'Added to queue'
          : isVi
          ? 'Video đã có trong danh sách chờ'
          : 'Already in queue',
        1800
      );
    },
    [toQueueTrack, activeView, currentMediaAsQueueTrack, isVi, account.user, showToast]
  );

  const handlePlayNextInQueue = useCallback(
    (track: QueueTrackItem) => {
      setPlaylistQueue((prev) =>
        playItemNextInQueue(prev, track, {
          currentPlayingItem: currentMediaAsQueueTrack(),
          fallbackTitle: isVi ? 'Danh sách chờ' : 'Queue',
          fallbackSubtitle: 'OmniTube',
        })
      );
      showToast(isVi ? 'Sẽ phát tiếp theo' : 'Will play next', 1600);
    },
    [currentMediaAsQueueTrack, isVi, showToast]
  );

  const handleSelectQueueTrack = useCallback(
    (index: number) => {
      const target = playlistQueue.items[index];
      if (!target) return;
      setPlaylistQueue((prev) => selectQueueIndex(prev, index));
      handlePlayVideoItem(target, 0);
    },
    [playlistQueue.items, handlePlayVideoItem]
  );

  const handleRemoveQueueTrack = useCallback(
    (index: number) => {
      setPlaylistQueue((prev) => {
        const next = removeItemFromQueue(prev, index);
        if (next.items.length === 0) {
          setMobileQueueOpen(false);
        }
        return next;
      });
    },
    []
  );

  const handleReorderQueueTrack = useCallback((fromIndex: number, toIndex: number) => {
    setPlaylistQueue((prev) => reorderQueueItem(prev, fromIndex, toIndex));
  }, []);

  const handleToggleQueueLoop = useCallback(() => {
    setPlaylistQueue((prev) => {
      const nextMode = cycleQueueLoopMode(prev.loopMode);
      showToast(
        nextMode === 'all'
          ? isVi
            ? 'Lặp lại toàn bộ danh sách'
            : 'Repeat playlist'
          : nextMode === 'one'
          ? isVi
            ? 'Lặp lại 1 video hiện tại'
            : 'Repeat current video'
          : isVi
          ? 'Đã tắt lặp lại'
          : 'Repeat off',
        1500
      );
      return { ...prev, loopMode: nextMode };
    });
  }, [isVi, showToast]);

  const handleToggleQueueShuffle = useCallback(() => {
    setPlaylistQueue((prev) => {
      const next = toggleQueueShuffle(prev);
      showToast(
        next.shuffled
          ? isVi
            ? 'Đã bật trộn danh sách chờ'
            : 'Shuffle queue: On'
          : isVi
          ? 'Đã tắt trộn danh sách chờ'
          : 'Shuffle queue: Off',
        1500
      );
      return next;
    });
  }, [isVi, showToast]);

  const handleClearQueue = useCallback(() => {
    setPlaylistQueue(createEmptyQueueState());
    setMobileQueueOpen(false);
    showToast(isVi ? 'Đã xóa danh sách chờ' : 'Queue cleared', 1500);
  }, [isVi, showToast]);

  const handleSaveQueueToWatchLater = useCallback(() => {
    if (playlistQueue.items.length === 0) return;
    let addedCount = 0;
    for (const item of playlistQueue.items) {
      if (!account.isVideoInWatchLater(item.id)) {
        addedCount += 1;
        void account.toggleWatchLater({
          id: item.id,
          title: item.title,
          author: item.author,
          authorAvatar: item.authorAvatar,
          cover: item.cover,
          url: item.url,
          duration: item.duration,
        });
      }
    }
    showToast(
      addedCount > 0
        ? isVi
          ? `Đã lưu ${addedCount} video vào Xem sau`
          : `Saved ${addedCount} videos to Watch later`
        : isVi
        ? 'Tất cả video đã có trong Xem sau'
        : 'All queue items are already in Watch later',
      2000
    );
  }, [playlistQueue.items, account, isVi, showToast]);

  const handlePlayNextFromQueueOrUpNext = useCallback(() => {
    if (playlistQueue.items.length > 0) {
      const nextIdx = resolveNextQueueIndex(playlistQueue);
      if (nextIdx !== null) {
        const nextTrack = playlistQueue.items[nextIdx];
        if (nextTrack) {
          if (nextTrack.id === activeVideoId && playlistQueue.loopMode === 'one') {
            playerSeekRef.current?.(0);
            playerCommandsRef.current?.togglePlay();
            return;
          }
          setPlaylistQueue((prev) => selectQueueIndex(prev, nextIdx));
          handlePlayVideoItem(nextTrack, 0);
          return;
        }
      }
    }
    if (upNextList.length > 0) {
      handlePlayVideoItem(upNextList[0], 0);
    }
  }, [playlistQueue, activeVideoId, upNextList, handlePlayVideoItem]);

  const handlePlaySavedCollectionQueue = useCallback(
    (variant: 'liked' | 'watchLater', items: SyncedSavedVideoRecord[], startIndex = 0) => {
      if (!items || items.length === 0) return;
      const tracks: QueueTrackItem[] = items.map((item) => ({
        id: item.videoId,
        title: item.title,
        author: item.author,
        authorAvatar: item.authorAvatar,
        cover: item.cover,
        url: item.url,
        duration: item.duration,
      }));
      const ownerLabel =
        account.user?.displayName ||
        account.user?.email ||
        (isVi ? 'Thư viện cá nhân' : 'Personal Library');
      const title =
        variant === 'liked'
          ? isVi
            ? 'Video đã thích'
            : 'Liked Videos'
          : isVi
          ? 'Xem sau'
          : 'Watch Later';
      startQueueSession({
        title,
        subtitle: ownerLabel,
        isPrivate: true,
        items: tracks,
        startIndex,
      });
    },
    [account.user, isVi, startQueueSession]
  );

  // Keep playlistQueue currentIndex synced when user clicks a video that already exists in queue
  useEffect(() => {
    if (!activeVideoId) return;
    setPlaylistQueue((prev) => {
      if (prev.items.length === 0) return prev;
      const idx = prev.items.findIndex((x) => x.id === activeVideoId);
      if (idx >= 0 && idx !== prev.currentIndex) {
        return { ...prev, currentIndex: idx };
      }
      return prev;
    });
  }, [activeVideoId]);

  // Ensure only one mobile bottom sheet is open at a time
  useEffect(() => {
    if (showVideoDetails || showShareSheet || mobileCommentsOpen) {
      setMobileQueueOpen(false);
    }
  }, [showVideoDetails, showShareSheet, mobileCommentsOpen]);

  const handleBrowseChannel = (target: string | YTChannelTarget) => {
    const normalized: YTChannelTarget =
      typeof target === 'string'
        ? {
            name: target.trim(),
            handle: target.trim().startsWith('@') ? target.trim() : undefined,
          }
        : {
            id: target.id?.startsWith('UC') ? target.id : undefined,
            handle: target.handle,
            name: target.name.trim(),
            avatar: target.avatar,
          };
    if (!normalized.name && !normalized.handle && !normalized.id) return;

    setSearchFocused(false);
    setMobileDrawerOpen(false);
    setMobileSearchOpen(false);

    if (activeView !== 'channel') {
      channelReturnViewRef.current = activeView === 'watch' ? lastBrowseViewRef.current : activeView;
    }
    // Keep playing video minimized in floating PiP when entering a channel from Watch view (authentic YouTube UX)
    if (activeView === 'watch' && activeVideoId) {
      setMiniPlayerActive(true);
    }

    setActiveChannelTarget(normalized);
    if (normalized.name) {
      recordInterestSignal(normalized.name, 5, [], true);
    }
    navigateTo('channel');
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  };

  const handleChannelLoaded = useCallback(
    (data: YTChannelBrowseResult) => {
      const chName = data.channel?.name?.trim();
      if (!chName) return;
      const sampleTitles = (data.videos || []).slice(0, 10).map((v) => v.title);
      recordInterestSignal(chName, 6, sampleTitles, true);
      const key = normalizeChannelKey(chName);
      if (key && data.videos?.length) {
        setChannelUploadsByKey((prev) => ({
          ...prev,
          [key]: data.videos.slice(0, 18),
        }));
      }
    },
    [recordInterestSignal]
  );

  const handleVoiceSearch = useCallback(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onstart: (() => void) | null;
        onend: (() => void) | null;
        onerror: (() => void) | null;
        onresult: ((ev: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onstart: (() => void) | null;
        onend: (() => void) | null;
        onerror: (() => void) | null;
        onresult: ((ev: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null;
        start: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast(
        isVi
          ? 'Trình duyệt chưa hỗ trợ tìm kiếm bằng giọng nói'
          : 'Voice search is not supported in this browser'
      );
      return;
    }
    try {
      const recognition = new SpeechRec();
      recognition.lang = isVi ? 'vi-VN' : 'en-US';
      recognition.interimResults = false;
      recognition.onstart = () => setVoiceListening(true);
      recognition.onend = () => setVoiceListening(false);
      recognition.onerror = () => {
        setVoiceListening(false);
        showToast(isVi ? 'Không thể nhận diện giọng nói' : 'Could not recognize voice');
      };
      recognition.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          setYtQuery(transcript);
          runSearchFromInput(transcript);
        }
      };
      recognition.start();
    } catch {
      setVoiceListening(false);
    }
  }, [isVi, showToast]);

  const handleCategoryClick = (cat: (typeof YOUTUBE_CATEGORIES)[number]) => {
    setActiveCategory(cat.id);
    setSearchFilters(DEFAULT_YT_SEARCH_FILTERS);
    const target = activeView === 'explore' ? 'explore' : 'home';
    scrollByViewRef.current[target] = 0;
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
      requestAnimationFrame(() => {
        if (mainScrollRef.current) {
          mainScrollRef.current.scrollTop = 0;
        }
      });
    }
    if (cat.id === 'live') {
      void loadLiveStreamsFeed(target);
      return;
    }
    if (cat.id === 'vn_dubbed') {
      if (activeCategory === 'vn_dubbed') {
        vnDubbedSeedRef.current += 1;
      }
      void loadVietnameseDubbedFeed(target, vnDubbedSeedRef.current);
      return;
    }
    if (cat.id === 'all' && target === 'home') {
      if (allHomeVideosCacheRef.current.length > 0) {
        setHomeVideos(allHomeVideosCacheRef.current);
      } else {
        void loadFreshHomeFeed(homeFeedSeedRef.current);
      }
      return;
    }
    if (target === 'explore') {
      setYtQuery(cat.id === 'all' ? '' : cat.query);
    }
    void executeFullYouTubeSearch(cat.query, DEFAULT_YT_SEARCH_FILTERS, target);
  };

  const handlePlayerProgressReport = useCallback(
    (currentSec: number, durationSec: number, forceSync = false) => {
      if (!media || !activeVideoId) return;
      const totalDur = durationSec || media.duration || 0;
      void account.recordWatchProgress(
        {
          id: activeVideoId,
          title: media.title,
          author: media.author,
          authorAvatar: media.authorAvatar || media.avatar,
          cover: media.thumbnail || media.maxResThumbnail,
          url: media.sourceUrl || `https://www.youtube.com/watch?v=${activeVideoId}`,
          duration: totalDur,
        },
        currentSec,
        forceSync
      );

      // Feed real watch-time satisfaction milestones into recommendation profile (once per milestone per video)
      let milestones = watchCompletionMilestonesRef.current.get(activeVideoId);
      if (!milestones) {
        milestones = new Set<string>();
        watchCompletionMilestonesRef.current.set(activeVideoId, milestones);
      }
      const ratio = totalDur > 0 ? currentSec / totalDur : 0;
      const hitMid =
        (isCurrentLive && currentSec >= 55) ||
        (!isCurrentLive && (ratio >= 0.35 || currentSec >= 90));
      const hitHigh =
        (isCurrentLive && currentSec >= 150) ||
        (!isCurrentLive && (ratio >= 0.7 || currentSec >= 240));

      if (hitHigh && !milestones.has('high')) {
        milestones.add('high');
        milestones.add('mid');
        setInterestProfile((prev) =>
          recordWatchCompletion(prev, {
            videoId: activeVideoId,
            title: media.title,
            channelName: media.author,
            watchedSeconds: currentSec,
            durationSeconds: totalDur,
            isLive: isCurrentLive,
            nowMs: Date.now(),
          })
        );
      } else if (hitMid && !milestones.has('mid')) {
        milestones.add('mid');
        setInterestProfile((prev) =>
          recordWatchCompletion(prev, {
            videoId: activeVideoId,
            title: media.title,
            channelName: media.author,
            watchedSeconds: currentSec,
            durationSeconds: totalDur,
            isLive: isCurrentLive,
            nowMs: Date.now(),
          })
        );
      }
    },
    [account, activeVideoId, isCurrentLive, media]
  );

  const dropdownItems = ytQuery.trim() ? suggestions : recentSearches;
  const showDropdown = searchFocused && dropdownItems.length > 0;

  // Delegated non-passive mouse-wheel horizontal scroll on ALL chip strips (Up Next filters, Home categories, Mobile/Tablet strip)
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      const stripEl = target?.closest?.('[data-wheel-scroll-x="true"]') as HTMLDivElement | null;
      if (!stripEl) return;
      const result = computeHorizontalWheelScroll({
        deltaX: e.deltaX,
        deltaY: e.deltaY,
        scrollLeft: stripEl.scrollLeft,
        scrollWidth: stripEl.scrollWidth,
        clientWidth: stripEl.clientWidth,
      });
      if (!result.shouldPreventDefault) return;
      e.preventDefault();
      stripEl.scrollLeft = result.nextScrollLeft;
    };
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => window.removeEventListener('wheel', onWheel);
  }, []);

  // Track left/right scroll chevrons for Desktop/iPad Home & Explore category strip
  useEffect(() => {
    const el = categoryStripRef.current;
    if (!el || (activeView !== 'home' && activeView !== 'explore')) return;
    const updateEdges = () => {
      const next = computeHorizontalScrollEdges({
        scrollLeft: el.scrollLeft,
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      });
      setCatStripEdges((prev) =>
        prev.canScrollLeft === next.canScrollLeft && prev.canScrollRight === next.canScrollRight
          ? prev
          : next
      );
    };
    updateEdges();
    const rafId = window.requestAnimationFrame(updateEdges);
    el.addEventListener('scroll', updateEdges, { passive: true });
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateEdges);
      ro.observe(el);
    }
    window.addEventListener('resize', updateEdges);
    return () => {
      window.cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', updateEdges);
      ro?.disconnect();
      window.removeEventListener('resize', updateEdges);
    };
  }, [activeView, sidebarExpanded, isDesktopWide]);

  // Track left/right scroll chevrons for Up Next filter chips (matching YouTube Web Image 3)
  useEffect(() => {
    const el = upNextChipsRef.current;
    if (!el || activeView !== 'watch') return;
    const updateEdges = () => {
      const next = computeHorizontalScrollEdges({
        scrollLeft: el.scrollLeft,
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      });
      setUpNextChipEdges((prev) =>
        prev.canScrollLeft === next.canScrollLeft && prev.canScrollRight === next.canScrollRight
          ? prev
          : next
      );
    };
    updateEdges();
    const rafId = window.requestAnimationFrame(updateEdges);
    el.addEventListener('scroll', updateEdges, { passive: true });
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateEdges);
      ro.observe(el);
    }
    window.addEventListener('resize', updateEdges);
    return () => {
      window.cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', updateEdges);
      ro?.disconnect();
      window.removeEventListener('resize', updateEdges);
    };
  }, [activeView, activeVideoId, media?.author, isDesktopWide, theaterMode]);

  // Full Authentic YouTube Web Keyboard Shortcuts (K/Space, J/L, Arrows, M, F, T, I, C, 0-9, </>, Shift+N, /, ?, Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        activeView === 'omniMusic' ||
        document.querySelector('[data-testid="omni-music-fullscreen-player"]')
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toUpperCase() || '';
      const isEditableTarget =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(target?.isContentEditable);

      const action = resolveYouTubeShortcut(
        {
          key: e.key,
          code: e.code,
          shiftKey: e.shiftKey,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          altKey: e.altKey,
          isEditableTarget,
        },
        {
          isWatchView: activeView === 'watch',
          hasActiveMedia: Boolean(media && (activeView === 'watch' || miniPlayerActive)),
          isShortcutsModalOpen: showShortcutsModal,
        }
      );
      if (!action) return;

      switch (action.type) {
        case 'escape':
          e.stopPropagation();
          e.stopImmediatePropagation();
          setShowShortcutsModal(false);
          setShowVideoDetails(false);
          setShowShareSheet(false);
          setMobileCommentsOpen(false);
          setMobileQueueOpen(false);
          setDesktopWatchGuideOpen(false);
          setShowMoreMenu(false);
          setSearchFocused(false);
          break;
        case 'toggleShortcutsHelp':
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          setShowShortcutsModal((v) => !v);
          break;
        case 'focusSearch':
          e.preventDefault();
          if (isMobileViewport) {
            setMobileSearchOpen(true);
          }
          setSearchFocused(true);
          window.requestAnimationFrame(() => {
            searchInputRef.current?.focus();
            searchInputRef.current?.select();
          });
          break;
        case 'togglePlay':
          e.preventDefault();
          playerCommandsRef.current?.togglePlay();
          break;
        case 'seekBy':
          e.preventDefault();
          playerCommandsRef.current?.seekBy(action.seconds);
          break;
        case 'seekPercent':
          e.preventDefault();
          playerCommandsRef.current?.seekPercent(action.percent);
          break;
        case 'seekToStart':
          e.preventDefault();
          playerCommandsRef.current?.seekToStart();
          break;
        case 'seekToEnd':
          e.preventDefault();
          playerCommandsRef.current?.seekToEnd();
          break;
        case 'adjustVolume':
          e.preventDefault();
          playerCommandsRef.current?.adjustVolume(action.delta);
          break;
        case 'toggleMute':
          e.preventDefault();
          playerCommandsRef.current?.toggleMute();
          break;
        case 'toggleFullscreen':
          e.preventDefault();
          playerCommandsRef.current?.toggleFullscreen();
          break;
        case 'toggleTheater':
          e.preventDefault();
          setTheaterMode((v) => {
            const next = !v;
            showToast(
              next
                ? isVi
                  ? 'Chế độ rạp chiếu phim (T)'
                  : 'Theater mode (T)'
                : isVi
                ? 'Chế độ mặc định (T)'
                : 'Default view (T)',
              1300
            );
            return next;
          });
          break;
        case 'toggleMiniPlayer':
          e.preventDefault();
          if (activeView === 'watch') {
            if (triggerSlowMinimizeRef.current) {
              triggerSlowMinimizeRef.current();
            } else {
              handleMinimizeToMiniPlayer();
            }
          } else if (miniPlayerActive) {
            handleExpandFromMiniPlayer();
          }
          break;
        case 'toggleCaptions':
          e.preventDefault();
          playerCommandsRef.current?.toggleCaptions();
          break;
        case 'adjustPlaybackRate':
          e.preventDefault();
          playerCommandsRef.current?.adjustPlaybackRate(action.delta);
          break;
        case 'playNext':
          e.preventDefault();
          handlePlayNextFromQueueOrUpNext();
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    activeView,
    media,
    miniPlayerActive,
    showShortcutsModal,
    isMobileViewport,
    isVi,
    showToast,
    handleMinimizeToMiniPlayer,
    handleExpandFromMiniPlayer,
    handlePlayNextFromQueueOrUpNext,
  ]);

  // Authentic YouTube Web Left Guide Navigation Items (Distinct from Mobile Bottom Bar!)
  const primaryNavItems: {
    id: YTNavView;
    labelVi: string;
    labelEn: string;
    shortLabelVi: string;
    shortLabelEn: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'home', labelVi: 'Trang chủ', labelEn: 'Home', shortLabelVi: 'Trang chủ', shortLabelEn: 'Home', icon: Home },
    { id: 'shorts', labelVi: 'Shorts', labelEn: 'Shorts', shortLabelVi: 'Shorts', shortLabelEn: 'Shorts', icon: YouTubeShortsIcon },
    { id: 'omniMusic', labelVi: 'Omni Music', labelEn: 'Omni Music', shortLabelVi: 'Music', shortLabelEn: 'Music', icon: OmniMusicEmblem },
    {
      id: 'subscriptions',
      labelVi: 'Kênh đăng ký',
      labelEn: 'Subscriptions',
      shortLabelVi: 'Đăng ký',
      shortLabelEn: 'Subs',
      icon: Users,
      badge: account.subscriptions.length > 0 ? account.subscriptions.length : undefined,
    },
    ...(media
      ? [{ id: 'watch' as const, labelVi: 'Đang phát', labelEn: 'Now Playing', shortLabelVi: 'Đang phát', shortLabelEn: 'Watch', icon: Tv }]
      : []),
  ];

  const youNavItems: {
    id: YTNavView;
    labelVi: string;
    labelEn: string;
    shortLabelVi: string;
    shortLabelEn: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    {
      id: 'history',
      labelVi: 'Video đã xem',
      labelEn: 'History',
      shortLabelVi: 'Lịch sử',
      shortLabelEn: 'History',
      icon: History,
      badge: account.history.length > 0 ? account.history.length : undefined,
    },
    { id: 'library', labelVi: 'Danh sách phát & Bạn', labelEn: 'Playlists & You', shortLabelVi: 'Bạn', shortLabelEn: 'You', icon: Library },
    {
      id: 'watchLater',
      labelVi: 'Xem sau',
      labelEn: 'Watch later',
      shortLabelVi: 'Xem sau',
      shortLabelEn: 'Later',
      icon: Clock,
      badge: account.watchLater.length > 0 ? account.watchLater.length : undefined,
    },
    {
      id: 'liked',
      labelVi: 'Video đã thích',
      labelEn: 'Liked videos',
      shortLabelVi: 'Đã thích',
      shortLabelEn: 'Liked',
      icon: ThumbsUp,
      badge: account.likedVideos.length > 0 ? account.likedVideos.length : undefined,
    },
  ];

  const desktopExploreTopics = useMemo(
    () => [
      { id: 'vn_dubbed', labelVi: 'Quốc tế thuyết minh', labelEn: 'VN Dubbed Global', icon: Languages },
      { id: 'live', labelVi: 'Trực tiếp', labelEn: 'Live', icon: Radio },
      { id: 'music', labelVi: 'Âm nhạc', labelEn: 'Music', icon: Music },
      { id: 'gaming', labelVi: 'Trò chơi', labelEn: 'Gaming', icon: Gamepad2 },
      { id: 'movies', labelVi: 'Phim & Review', labelEn: 'Movies', icon: Film },
      { id: 'news', labelVi: 'Tin tức', labelEn: 'News', icon: Newspaper },
      { id: 'tech', labelVi: 'Công nghệ', labelEn: 'Tech', icon: Cpu },
    ],
    []
  );

  const notificationFeedItems = useMemo(() => {
    const subSet = new Set(account.subscriptions.map((s) => normalizeChannelKey(s.name)));
    const visitedChannels = [
      ...(interestProfile.lastVisitedChannel?.name
        ? [normalizeChannelKey(interestProfile.lastVisitedChannel.name)]
        : []),
      ...Object.values(interestProfile.channels)
        .filter((c) => c.score >= 8)
        .map((c) => normalizeChannelKey(c.channelName)),
    ];
    const preferredSet = new Set([...subSet, ...visitedChannels]);
    const pool = [...homeVideos, ...videoResults];
    const seen = new Set<string>();
    const preferred: YTVideoResult[] = [];
    const fallback: YTVideoResult[] = [];
    for (const v of pool) {
      if (!v?.id || seen.has(v.id)) continue;
      seen.add(v.id);
      if (preferredSet.has(normalizeChannelKey(v.author))) {
        preferred.push(v);
      } else {
        fallback.push(v);
      }
    }
    return [...preferred, ...fallback].slice(0, 6);
  }, [account.subscriptions, interestProfile.channels, homeVideos, videoResults]);

  const headerAccountAvatar = account.user?.photoURL || '';
  const headerAccountName =
    account.user?.displayName ||
    account.user?.email?.split('@')[0] ||
    '';

  const renderSidebarContent = (expanded: boolean) => (
    <div className="flex flex-col h-full overflow-y-auto py-3 px-2.5 space-y-3 select-none">
      {/* Group 1: Authentic YouTube Web Primary Guide */}
      <div className="space-y-0.5">
        {primaryNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`yt-nav-${item.id}`}
              onClick={() => {
                if (item.id === 'home') {
                  handleHomeIconClick();
                } else {
                  navigateTo(item.id);
                }
              }}
              title={
                item.id === 'home'
                  ? isVi
                    ? 'Trang chủ'
                    : 'Home'
                  : isVi
                  ? item.labelVi
                  : item.labelEn
              }
              className={`relative w-full rounded-xl transition-colors duration-150 cursor-pointer flex items-center ${
                expanded ? 'px-3 py-2.5 gap-3.5 justify-between' : 'flex-col py-2.5 px-1 gap-1.5 justify-center'
              } ${
                active
                  ? 'bg-white/[0.09] text-white font-semibold'
                  : 'text-zinc-300 hover:bg-white/[0.05] hover:text-white'
              }`}
            >
              {active && expanded && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-r-full bg-[#ff0033]"
                />
              )}
              <div className={`flex items-center ${expanded ? 'gap-3.5 min-w-0' : 'flex-col gap-1'}`}>
                <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-white' : 'text-zinc-400'}`} />
                <span className={expanded ? 'text-[13.5px] truncate' : 'text-[10px] leading-tight whitespace-nowrap'}>
                  {expanded
                    ? isVi
                      ? item.labelVi
                      : item.labelEn
                    : isVi
                    ? item.shortLabelVi
                    : item.shortLabelEn}
                </span>
              </div>
              {expanded && item.badge !== undefined && (
                <span className="text-[11px] font-mono text-zinc-400 tabular-nums">{item.badge}</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="border-t border-white/[0.06]" />

      {/* Group 2: Clickable "Bạn ›" Section (Exact YouTube Web Guide) */}
      <div className="space-y-0.5">
        {expanded && (
          <button
            type="button"
            onClick={() => navigateTo('library')}
            className="w-full px-3 py-1.5 rounded-xl hover:bg-white/[0.05] text-[12px] font-semibold uppercase tracking-[0.06em] text-zinc-400 hover:text-zinc-100 flex items-center justify-between cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center gap-1">
              <span>{isVi ? 'Bạn' : 'You'}</span>
              <ChevronRight className="w-3.5 h-3.5 text-zinc-500" />
            </span>
            {account.isCloudSynced && (
              <span className="text-[10px] font-mono normal-case tracking-normal text-emerald-400 flex items-center gap-1">
                <Cloud className="w-3 h-3" />
                <span>Sync</span>
              </span>
            )}
          </button>
        )}
        {youNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`yt-nav-${item.id}`}
              onClick={() => navigateTo(item.id)}
              title={isVi ? item.labelVi : item.labelEn}
              className={`relative w-full rounded-xl transition-colors duration-150 cursor-pointer flex items-center ${
                expanded ? 'px-3 py-[7px] gap-3 justify-between' : 'flex-col py-2.5 px-1 gap-1.5 justify-center'
              } ${
                active
                  ? 'bg-white/[0.09] text-white font-semibold'
                  : 'text-zinc-300 hover:bg-white/[0.05] hover:text-white'
              }`}
            >
              {active && expanded && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-r-full bg-[#ff0033]"
                />
              )}
              <div className={`flex items-center ${expanded ? 'gap-3.5 min-w-0' : 'flex-col gap-1'}`}>
                <Icon className={`w-[17px] h-[17px] shrink-0 ${active ? 'text-white' : 'text-zinc-400'}`} />
                <span className={expanded ? 'text-[13.5px] truncate' : 'text-[10px] leading-tight whitespace-nowrap'}>
                  {expanded
                    ? isVi
                      ? item.labelVi
                      : item.labelEn
                    : isVi
                    ? item.shortLabelVi
                    : item.shortLabelEn}
                </span>
              </div>
              {expanded && item.badge !== undefined && (
                <span className="text-[11px] font-mono text-zinc-400 tabular-nums">{item.badge}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Group 3: Subscribed Channels (Expanded Only) */}
      {expanded && account.subscriptions.length > 0 && (
        <>
          <div className="border-t border-white/[0.06]" />
          <div className="space-y-1">
            <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-400 flex items-center justify-between">
              <span>{isVi ? 'Kênh đăng ký' : 'Subscriptions'}</span>
              <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
                {account.subscriptions.length}
              </span>
            </div>
            {account.subscriptions.slice(0, 7).map((ch) => (
              <button
                key={ch.channelId}
                type="button"
                onClick={() =>
                  handleBrowseChannel({
                    id: ch.channelId?.startsWith('UC') ? ch.channelId : undefined,
                    handle: ch.handle,
                    name: ch.name,
                    avatar: ch.avatar,
                  })
                }
                className="w-full px-3 py-1.5 rounded-xl hover:bg-white/[0.05] text-zinc-300 hover:text-white flex items-center gap-3 text-left transition-colors cursor-pointer"
              >
                <div className="w-6 h-6 rounded-full bg-zinc-800 ring-1 ring-white/10 overflow-hidden shrink-0 flex items-center justify-center text-[10px] font-bold text-white">
                  {ch.avatar ? (
                    <img
                      src={ch.avatar}
                      alt={ch.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    ch.name.slice(0, 1).toUpperCase()
                  )}
                </div>
                <span className="text-[13px] truncate">{ch.name}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {/* Group 4: Authentic YouTube Web "Khám phá" (Explore) Section */}
      {expanded && (
        <>
          <div className="border-t border-white/[0.06]" />
          <div className="space-y-0.5" data-testid="yt-guide-explore-section">
            <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-400">
              {isVi ? 'Khám phá' : 'Explore'}
            </div>
            {desktopExploreTopics.map((topic) => {
              const Icon = topic.icon;
              const cat = YOUTUBE_CATEGORIES.find((c) => c.id === topic.id);
              const isTopicActive = activeCategory === topic.id && (activeView === 'home' || activeView === 'explore');
              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => {
                    if (cat) {
                      setMobileDrawerOpen(false);
                      setDesktopWatchGuideOpen(false);
                      handleCategoryClick(cat);
                    }
                  }}
                  className={`relative w-full px-3 py-[7px] rounded-xl text-[13px] flex items-center gap-3 transition-colors cursor-pointer ${
                    isTopicActive
                      ? 'bg-white/[0.09] text-white font-semibold'
                      : 'text-zinc-300 hover:bg-white/[0.05] hover:text-white'
                  }`}
                >
                  {isTopicActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-r-full bg-[#ff0033]"
                    />
                  )}
                  <Icon
                    className={`w-[17px] h-[17px] shrink-0 ${
                      topic.id === 'live'
                        ? 'text-red-500'
                        : isTopicActive
                        ? 'text-white'
                        : 'text-zinc-400'
                    }`}
                  />
                  <span className="truncate">{isVi ? topic.labelVi : topic.labelEn}</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Guest Sign-In Callout inside Sidebar */}
      {expanded && !account.user && (
        <>
          <div className="border-t border-white/[0.06]" />
          <div className="mx-0.5 p-3 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-2">
            <p className="text-[11.5px] text-zinc-400 leading-[1.45]">
              {isVi
                ? 'Đăng nhập để đồng bộ lịch sử xem, video đã thích và kênh đăng ký trên các thiết bị.'
                : 'Sign in to sync watch history, liked videos, and subscriptions across devices.'}
            </p>
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              className="w-full py-1.5 px-3 rounded-full bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <UserCircle2 className="w-3.5 h-3.5" />
              <span>{isVi ? 'Đăng nhập' : 'Sign in'}</span>
            </button>
          </div>
        </>
      )}

      {/* Back to OmniTool Studio Shortcut */}
      {expanded && (
        <div className="mt-auto pt-2.5 border-t border-white/[0.06]">
          <button
            type="button"
            onClick={onCloseTab}
            className="w-full px-3 py-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/[0.05] text-[12.5px] font-medium flex items-center gap-3 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-zinc-400 shrink-0" />
            <span>{isVi ? 'Quay lại Studio MP3' : 'Back to MP3 Studio'}</span>
          </button>
        </div>
      )}
    </div>
  );

  const portalContent = (
    <div
      data-testid="youtube-hifi-standalone-portal"
      data-wake-lock={
        portalWakeLockActive || activeView === 'watch' || activeView === 'shorts' || isPlayerPlaying
          ? 'active'
          : 'idle'
      }
      className="omni-media-font fixed inset-0 z-[120] bg-[#0a0a0d] text-zinc-100 flex flex-col overflow-hidden"
    >
      {/* Authentic YouTube Watch Ambient Mode Backdrop (Reflects current video color seamlessly into top navigation bar & player surround!) */}
      {activeView === 'watch' && activeAmbientThumb && (
        <div
          data-testid="yt-ambient-glass-backdrop"
          data-ambient-active={ambientModeEnabled ? 'true' : 'false'}
          aria-hidden="true"
          className={`pointer-events-none absolute top-0 inset-x-0 h-[560px] sm:h-[640px] overflow-hidden z-0 select-none transition-opacity duration-500 ease-out ${
            ambientModeEnabled ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <img
            src={activeAmbientThumb}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover scale-[1.5] blur-[68px] saturate-[1.95] brightness-[0.76] opacity-[0.82] transition-all duration-700 will-change-transform"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/15 via-[#0f0f0f]/42 to-[#0f0f0f]" />
          <div className="hidden lg:block absolute inset-y-0 right-0 w-[44%] bg-gradient-to-l from-[#0f0f0f]/92 via-[#0f0f0f]/58 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#0f0f0f] via-[#0f0f0f]/92 to-transparent" />
        </div>
      )}

      {/* 1. Unified YouTube Header: Ambient Video Color Reflection in Watch Mode / Hidden on Mobile Shorts & Channel / Flat Dark in Browse */}
      {!musicOnly && <div
        data-testid="yt-mobile-top-nav-shell"
        data-collapsed={isMobileTopNavCollapsed ? 'true' : 'false'}
        data-ambient={activeView === 'watch' && ambientModeEnabled && Boolean(activeAmbientThumb) ? 'true' : 'false'}
        className={`shrink-0 ${mobileTopNav.zIndexClass} transition-[transform,opacity,background-color] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)] max-md:absolute max-md:top-0 max-md:inset-x-0 md:relative pt-[env(safe-area-inset-top,0px)] ${
          activeView === 'watch' && ambientModeEnabled && activeAmbientThumb
            ? 'yt-top-nav-ambient-watch bg-[#0f0f0f]'
            : 'yt-mobile-frosted-header'
        } ${
          isMobileTopNavCollapsed
            ? 'max-md:-translate-y-full max-md:opacity-0 max-md:pointer-events-none'
            : 'max-md:translate-y-0 max-md:opacity-100'
        }`}
      >
        {/* Opaque-backed clipped Ambient Mode reflection layer for Watch header (blocks scrolled content bleed while reflecting live video colors) */}
        {activeView === 'watch' && ambientModeEnabled && activeAmbientThumb && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden bg-[#0f0f0f] z-0 select-none"
          >
            <img
              src={activeAmbientThumb}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover scale-[2.4] blur-[38px] saturate-[1.85] brightness-[0.72] opacity-[0.72]"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/45 to-black/25" />
          </div>
        )}
        <header
          data-testid="yt-liquid-glass-header"
          className="px-2.5 md:px-4 h-[44px] md:h-[56px] flex items-center justify-between gap-1.5 md:gap-4 shrink-0 relative z-10 bg-transparent"
        >
        {/* Left: Mobile Watch Minimize Arrow + Desktop/iPad Hamburger + OmniTube Logo */}
        <div className={`${mobileSearchOpen ? 'hidden md:flex' : 'flex'} items-center gap-1 md:gap-2.5 shrink-0`}>
          {activeView === 'watch' && (
            <button
              type="button"
              data-testid="yt-mobile-minimize-btn"
              onClick={() => {
                if (triggerSlowMinimizeRef.current) {
                  triggerSlowMinimizeRef.current();
                } else {
                  handleMinimizeToMiniPlayer();
                }
              }}
              aria-label={isVi ? 'Thu nhỏ video thành ô nhỏ' : 'Minimize video to MiniPlayer'}
              title={isVi ? 'Thu nhỏ video' : 'Minimize video'}
              className="flex md:hidden w-8 h-8 rounded-full hover:bg-white/[0.1] active:scale-90 text-zinc-100 items-center justify-center transition duration-200 cursor-pointer shrink-0"
            >
              <ChevronDown className="w-[19px] h-[19px]" strokeWidth={2} />
            </button>
          )}

          <button
            type="button"
            data-testid="yt-sidebar-toggle"
            onClick={() => {
              if (activeView === 'watch') {
                setDesktopWatchGuideOpen((v) => !v);
              } else {
                setSidebarExpanded((v) => !v);
              }
            }}
            aria-label={isVi ? 'Mở hoặc thu gọn thanh điều hướng' : 'Toggle navigation sidebar'}
            className="hidden md:flex w-9 h-9 rounded-full hover:bg-white/[0.08] text-zinc-200 hover:text-white items-center justify-center transition cursor-pointer shrink-0"
          >
            <Menu className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            data-testid="yt-brand-logo"
            onClick={handleHomeIconClick}
            title="OmniTube"
            aria-label="OmniTube"
            className="h-8 md:h-9 px-0.5 rounded-lg flex items-center gap-1.5 md:gap-2 cursor-pointer select-none whitespace-nowrap shrink-0 group"
          >
            <svg
              viewBox="0 0 28 24"
              className="w-[22px] h-[18px] md:w-[28px] md:h-[24px] shrink-0 transition-transform duration-150 group-hover:scale-[1.04]"
              fill="none"
              aria-hidden="true"
            >
              <rect x="0" y="2" width="28" height="20" rx="6.5" fill="#E50914" />
              <circle cx="14" cy="12" r="6.2" stroke="rgba(255,255,255,0.28)" strokeWidth="1.2" />
              <path d="M12.1 8.8L17.4 12L12.1 15.2V8.8Z" fill="#FFFFFF" />
            </svg>
            <span className="font-display-rounded inline-flex items-baseline tracking-[-0.03em] text-[16px] md:text-[18.5px] leading-none">
              <span className="font-extrabold text-white">Omni</span>
              <span className="font-semibold text-white/75">Tube</span>
              <sup className="ml-0.5 md:ml-1 font-num-rounded text-[9px] md:text-[10px] font-bold tracking-normal text-white/50">VN</sup>
            </span>
          </button>
        </div>

        {/* Center: YouTube Web Search Capsule + Voice Search Mic (Persistent on md+ iPad/Desktop; compact icon on Mobile that auto-collapses on Watch) */}
        <div
          ref={searchBoxRef}
          className={`${mobileSearchOpen ? 'flex items-center gap-1.5 w-full md:gap-2' : 'hidden md:flex md:items-center md:gap-2'} relative flex-1 max-w-[640px] min-w-0`}
        >
          {mobileSearchOpen && (
            <button
              type="button"
              data-testid="yt-mobile-search-back"
              onClick={() => {
                setMobileSearchOpen(false);
                setSearchFocused(false);
                searchInputRef.current?.blur();
              }}
              aria-label={isVi ? 'Đóng tìm kiếm' : 'Close search'}
              className="md:hidden w-8 h-8 rounded-full hover:bg-white/[0.1] text-zinc-200 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <form
            onSubmit={handleSearchSubmit}
            className="flex-1 h-8 md:h-[38px] flex items-center bg-white/[0.08] md:bg-white/[0.06] focus-within:bg-white/[0.11] rounded-full overflow-hidden transition"
          >
            <input
              ref={searchInputRef}
              type="text"
              role="combobox"
              aria-expanded={showDropdown}
              aria-autocomplete="list"
              aria-label={isVi ? 'Tìm kiếm trên OmniTube' : 'Search OmniTube'}
              value={ytQuery}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setYtQuery(e.target.value);
                setSearchFocused(true);
              }}
              onKeyDown={(e) => {
                if (!showDropdown) return;
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setHighlightedIdx((prev) => Math.min(dropdownItems.length - 1, prev + 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setHighlightedIdx((prev) => Math.max(-1, prev - 1));
                } else if (e.key === 'Escape') {
                  setSearchFocused(false);
                } else if (
                  e.key === 'Enter' &&
                  highlightedIdx >= 0 &&
                  dropdownItems[highlightedIdx]
                ) {
                  e.preventDefault();
                  runSearchFromInput(dropdownItems[highlightedIdx]);
                }
              }}
              placeholder={
                isVi
                  ? 'Tìm kiếm trên OmniTube hoặc dán link...'
                  : 'Search OmniTube or paste URL...'
              }
              className="w-full h-full pl-3.5 sm:pl-4 pr-2 bg-transparent text-xs sm:text-[13.5px] text-zinc-100 placeholder:text-zinc-400 outline-none"
            />

            {ytQuery && (
              <button
                type="button"
                aria-label={isVi ? 'Xóa từ khóa' : 'Clear search'}
                onClick={() => {
                  setYtQuery('');
                  setSuggestions([]);
                }}
                className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="submit"
              disabled={localSearching || searchLoading || loading}
              aria-label={isVi ? 'Tìm kiếm' : 'Search'}
              className="h-full px-3.5 sm:px-5 bg-white/[0.045] hover:bg-white/[0.11] text-zinc-200 hover:text-white border-l border-white/[0.08] flex items-center justify-center cursor-pointer transition shrink-0"
            >
              {localSearching || searchLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-red-500" />
              ) : (
                <Search className="w-4 h-4" />
              )}
            </button>
          </form>

          {/* Slim Flat Voice Search Button */}
          <button
            type="button"
            data-testid="yt-voice-search-btn"
            onClick={handleVoiceSearch}
            title={isVi ? 'Tìm kiếm bằng giọng nói' : 'Search with your voice'}
            aria-label={isVi ? 'Tìm kiếm bằng giọng nói' : 'Voice search'}
            className={`w-8 h-8 sm:w-[38px] sm:h-[38px] rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${
              voiceListening
                ? 'bg-red-600 text-white border border-red-400 animate-pulse'
                : 'bg-white/[0.045] hover:bg-white/[0.11] border border-white/[0.08] text-zinc-200 hover:text-white'
            }`}
          >
            <Mic className="w-[15px] h-[15px]" strokeWidth={1.75} />
          </button>

          {/* Live Autocomplete Suggestions / Recent History Dropdown */}
          {showDropdown && !(isMobileViewport && isMobileTopNavCollapsed) && (
            <div
              data-testid="yt-search-suggestions-dropdown"
              role="listbox"
              className="absolute left-0 right-0 sm:right-12 top-full mt-2 rounded-2xl bg-[#16161b]/98 backdrop-blur-xl border border-white/[0.09] shadow-[0_20px_48px_rgba(0,0,0,0.82)] max-h-[65dvh] overflow-y-auto py-1.5 z-[70]"
            >
              <div className="px-3.5 py-1 text-[11px] font-medium text-zinc-400">
                {ytQuery.trim()
                  ? isVi
                    ? 'Gợi ý tìm kiếm OmniTube'
                    : 'OmniTube Suggestions'
                  : isVi
                  ? 'Tìm kiếm gần đây'
                  : 'Recent Searches'}
              </div>

              {dropdownItems.map((item, idx) => {
                const isRecent = !ytQuery.trim();
                const active = idx === highlightedIdx;
                return (
                  <div
                    key={`${item}-${idx}`}
                    role="option"
                    aria-selected={active}
                    className={`flex items-center justify-between gap-2 px-3.5 py-2 text-xs sm:text-sm cursor-pointer transition ${
                      active ? 'bg-zinc-800 text-white' : 'text-zinc-200 hover:bg-zinc-800/70'
                    }`}
                  >
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        runSearchFromInput(item);
                      }}
                      className="flex items-center gap-2.5 flex-1 text-left min-w-0 cursor-pointer"
                    >
                      {isRecent ? (
                        <History className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      ) : (
                        <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      )}
                      <span className="truncate font-medium">{item}</span>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      {!isRecent && (
                        <button
                          type="button"
                          aria-label={isVi ? `Điền "${item}"` : `Fill "${item}"`}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setYtQuery(item);
                          }}
                          className="p-1 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                        >
                          <ArrowUpLeft className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {isRecent && (
                        <button
                          type="button"
                          aria-label={isVi ? `Xóa "${item}" khỏi lịch sử` : `Remove "${item}"`}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            removeRecentSearch(item);
                          }}
                          className="p-1 text-zinc-400 hover:text-red-400 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Desktop (+ Tải MP3 | Notifications | Account | Close) vs Mobile/iPad Compact */}
        <div className={`${mobileSearchOpen ? 'hidden md:flex' : 'flex'} items-center gap-0.5 md:gap-1.5 lg:gap-2 shrink-0`}>
          {/* Slim Flat Desktop "+ Tải MP3" Action (Hidden below lg so iPad 768px search bar stays generous!) */}
          <button
            type="button"
            data-testid="yt-desktop-create-btn"
            onClick={() => {
              pulseIcon('headerDownload');
              onSwitchToDownloadMp3();
            }}
            className="hidden lg:inline-flex h-9 px-3.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-zinc-100 hover:text-white text-xs font-semibold items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <AnimatedActionIcon kind="plus" pulseKey={iconPulses.headerDownload}>
              <Plus className="w-3.5 h-3.5 text-zinc-300" strokeWidth={1.9} />
            </AnimatedActionIcon>
            <span>{isVi ? 'Tải MP3' : 'Download'}</span>
          </button>

          {/* Notifications Bell Popover (Portal-rendered via YouTubeFloatingMenu — zero clipping on Desktop, iPad & Mobile!) */}
          <div ref={notificationsMenuRef} className="relative flex items-center">
            <button
              type="button"
              data-testid="yt-notifications-btn"
              aria-haspopup="menu"
              aria-expanded={showNotificationsMenu}
              onClick={() => {
                pulseIcon('headerBell');
                setShowNotificationsMenu((v) => !v);
                setShowAccountMenu(false);
              }}
              aria-label={isVi ? 'Thông báo' : 'Notifications'}
              title={isVi ? 'Thông báo video mới' : 'Notifications'}
              className={`relative w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 ${
                showNotificationsMenu
                  ? 'bg-white/[0.14] text-white'
                  : 'hover:bg-white/[0.08] text-zinc-200 hover:text-white'
              }`}
            >
              <AnimatedActionIcon kind="bell" pulseKey={iconPulses.headerBell}>
                <Bell className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px]" strokeWidth={1.75} />
              </AnimatedActionIcon>
              {notificationFeedItems.length > 0 && (
                <span className="absolute top-0.5 right-0 sm:top-0.5 sm:right-0.5 min-w-[15px] h-[14px] sm:min-w-[16px] sm:h-[15px] px-1 rounded-full bg-[#ff0033] text-[8.5px] sm:text-[9px] font-bold leading-none text-white flex items-center justify-center ring-2 ring-[#0b0b0d] tabular-nums">
                  {notificationFeedItems.length >= 9 ? '9+' : notificationFeedItems.length}
                </span>
              )}
            </button>

            <YouTubeFloatingMenu
              open={showNotificationsMenu}
              anchorEl={notificationsMenuRef.current}
              onClose={() => setShowNotificationsMenu(false)}
              closeOnScroll={false}
              testId="yt-notifications-popover"
              ariaLabel={isVi ? 'Thông báo video mới' : 'Notifications'}
              className="w-[min(372px,calc(100vw-24px))] rounded-2xl bg-[#16161b]/98 backdrop-blur-xl border border-white/[0.12] shadow-[0_22px_56px_rgba(0,0,0,0.8)] overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2 bg-white/[0.02]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[14px] font-bold text-white tracking-tight">
                    {isVi ? 'Thông báo' : 'Notifications'}
                  </span>
                  {notificationFeedItems.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded-md bg-white/[0.08] text-[10.5px] font-semibold text-zinc-300 tabular-nums">
                      {notificationFeedItems.length}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowNotificationsMenu(false);
                    navigateTo('library');
                  }}
                  className="px-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-semibold text-zinc-200 hover:text-white cursor-pointer transition"
                >
                  {isVi ? 'Thư viện' : 'Library'}
                </button>
              </div>
              <div className="max-h-[min(420px,64vh)] overflow-y-auto overscroll-contain divide-y divide-white/[0.06]">
                {notificationFeedItems.length === 0 ? (
                  <div className="p-6 text-center space-y-1.5">
                    <Bell className="w-6 h-6 text-zinc-500 mx-auto" strokeWidth={1.6} />
                    <div className="text-xs font-medium text-zinc-300">
                      {isVi ? 'Chưa có thông báo mới' : 'No new notifications'}
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-relaxed">
                      {isVi
                        ? 'Đăng ký hoặc xem kênh yêu thích để nhận đề xuất mới nhất tại đây.'
                        : 'Subscribe to or visit channels to see fresh updates here.'}
                    </p>
                  </div>
                ) : (
                  notificationFeedItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setShowNotificationsMenu(false);
                        handlePlayVideoItem(item, 0);
                      }}
                      className="w-full px-3.5 py-3 hover:bg-white/[0.06] active:bg-white/[0.09] flex items-start gap-3 text-left transition-colors cursor-pointer group/notif"
                    >
                      <div className="w-[92px] aspect-video rounded-lg bg-zinc-900 overflow-hidden shrink-0 ring-1 ring-white/[0.08]">
                        <img
                          src={upgradeYouTubeThumbnailUrl(item.cover, item.id, {
                            isLive: item.isLive,
                          })}
                          alt={item.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, item.id)}
                          onError={(e) => handleYouTubeThumbError(e.currentTarget, item.id)}
                          className="w-full h-full object-cover group-hover/notif:scale-[1.03] transition-transform duration-200 data-[letterboxed=true]:scale-[1.34]"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-[12.5px] font-semibold text-zinc-100 group-hover/notif:text-white line-clamp-2 leading-snug">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-zinc-400 truncate">
                          {item.author}
                          {item.uploadedDate ? ` · ${item.uploadedDate}` : ''}
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </YouTubeFloatingMenu>
          </div>

          {/* Mobile Search Icon (Slim Flat YouTube Header Icon — collapses search cleanly on Watch!) */}
          <button
            type="button"
            data-testid="yt-mobile-search-trigger"
            onClick={() => {
              setMobileSearchOpen(true);
              setSearchFocused(true);
              window.requestAnimationFrame(() => {
                searchInputRef.current?.focus();
                searchInputRef.current?.select();
              });
            }}
            aria-label={isVi ? 'Mở thanh tìm kiếm' : 'Open search'}
            className="md:hidden w-8 h-8 rounded-full hover:bg-white/[0.08] text-zinc-200 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <Search className="w-[17px] h-[17px]" strokeWidth={1.75} />
          </button>

          {/* Desktop Account Avatar / Sign-In (On Mobile, Account lives in Bottom-Right "Bạn" Tab like real YouTube!) */}
          <div ref={accountMenuRef} className="hidden md:flex relative items-center">
            {account.user ? (
              <button
                type="button"
                data-testid="yt-account-avatar-btn"
                onClick={() => {
                  setShowAccountMenu((v) => !v);
                  setShowNotificationsMenu(false);
                }}
                className="h-8 w-8 lg:w-auto lg:pl-1 lg:pr-2.5 rounded-full bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.1] flex items-center justify-center lg:justify-start gap-2 transition cursor-pointer"
              >
                <div className="w-6 h-6 rounded-full bg-red-600 overflow-hidden flex items-center justify-center text-[11px] font-bold text-white shrink-0">
                  {headerAccountAvatar ? (
                    <img
                      src={headerAccountAvatar}
                      alt={headerAccountName || 'User'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    (headerAccountName || 'U').slice(0, 1).toUpperCase()
                  )}
                </div>
                <span className="hidden lg:inline text-xs font-medium text-zinc-100 max-w-[120px] truncate">
                  {headerAccountName}
                </span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="yt-header-signin-btn"
                onClick={() => setShowAuthModal(true)}
                aria-label={isVi ? 'Đăng nhập' : 'Sign in'}
                className="h-9 px-3 lg:px-3.5 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.12] text-zinc-100 hover:text-white text-xs font-medium flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <UserCircle2 className="w-[16px] h-[16px] text-zinc-300 shrink-0" strokeWidth={1.75} />
                <span>{isVi ? 'Đăng nhập' : 'Sign in'}</span>
              </button>
            )}

            {/* Signed-in Account Dropdown Menu (Portal-rendered via YouTubeFloatingMenu) */}
            <YouTubeFloatingMenu
              open={Boolean(showAccountMenu && account.user)}
              anchorEl={accountMenuRef.current}
              onClose={() => setShowAccountMenu(false)}
              closeOnScroll={false}
              ariaLabel={isVi ? 'Tài khoản' : 'Account'}
              className="w-72 rounded-2xl bg-[#16161b]/98 backdrop-blur-xl border border-white/[0.12] shadow-[0_22px_56px_rgba(0,0,0,0.8)] overflow-hidden text-xs"
            >
              {account.user && (
                <>
                  <div className="p-3.5 border-b border-white/[0.08] space-y-1">
                    <div className="font-bold text-white truncate">{headerAccountName}</div>
                    <div className="text-[11px] text-zinc-400 truncate">
                      {account.user.email}
                    </div>
                    <div className="pt-1 flex items-center gap-1.5 text-[11px] font-mono">
                      <Cloud
                        className={`w-3.5 h-3.5 ${
                          account.isCloudSynced ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      />
                      <span
                        className={account.isCloudSynced ? 'text-emerald-300' : 'text-amber-300'}
                      >
                        {account.isCloudSynced
                          ? isVi
                            ? 'Đang đồng bộ Cloud'
                            : 'Cloud Sync Active'
                          : isVi
                          ? 'Cần xác minh email để đồng bộ'
                          : 'Verify email for Cloud Sync'}
                      </span>
                    </div>
                  </div>
                  <div className="p-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAccountMenu(false);
                        setShowOmniSettingsModal(true);
                      }}
                      className="w-full px-3 py-2 rounded-lg hover:bg-white/[0.08] text-zinc-200 flex items-center gap-2.5 cursor-pointer transition-colors"
                    >
                      <Settings className="w-3.5 h-3.5 text-zinc-400" />
                      <span>{isVi ? 'Cài đặt OmniTube' : 'OmniTube Settings'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAccountMenu(false);
                        navigateTo('library');
                      }}
                      className="w-full px-3 py-2 rounded-lg hover:bg-white/[0.08] text-zinc-200 flex items-center gap-2.5 cursor-pointer transition-colors"
                    >
                      <Library className="w-3.5 h-3.5 text-zinc-400" />
                      <span>{isVi ? 'Thư viện của bạn' : 'Your Library'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAccountMenu(false);
                        navigateTo('history');
                      }}
                      className="w-full px-3 py-2 rounded-lg hover:bg-white/[0.08] text-zinc-200 flex items-center gap-2.5 cursor-pointer transition-colors"
                    >
                      <History className="w-3.5 h-3.5 text-zinc-400" />
                      <span>{isVi ? 'Video đã xem' : 'Watch History'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAccountMenu(false);
                        navigateTo('liked');
                      }}
                      className="w-full px-3 py-2 rounded-lg hover:bg-white/[0.08] text-zinc-200 flex items-center gap-2.5 cursor-pointer transition-colors"
                    >
                      <ThumbsUp className="w-3.5 h-3.5 text-zinc-400" />
                      <span>{isVi ? 'Video đã thích' : 'Liked Videos'}</span>
                    </button>
                  </div>
                  <div className="p-1.5 border-t border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAccountMenu(false);
                        void account.signOutAccount();
                      }}
                      className="w-full px-3 py-2 rounded-lg hover:bg-red-950/50 text-red-300 flex items-center gap-2.5 cursor-pointer transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>{isVi ? 'Đăng xuất' : 'Sign out'}</span>
                    </button>
                  </div>
                </>
              )}
            </YouTubeFloatingMenu>
          </div>

          <button
            type="button"
            onClick={onCloseTab}
            title={isVi ? 'Đóng & quay lại Studio chính' : 'Close & return to Main Studio'}
            aria-label={isVi ? 'Đóng OmniTube' : 'Close OmniTube'}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full hover:bg-white/[0.08] text-zinc-300 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X className="w-[16px] h-[16px]" strokeWidth={1.75} />
          </button>
        </div>
      </header>

        {/* Mobile Slim Flat Editorial Category Strip — Bare Clean Text + Subtle Thin Active Pill (Hidden while Mobile Search is open so suggestions drop cleanly) */}
        {!mobileSearchOpen &&
          (activeView === 'home' || activeView === 'explore' || activeView === 'subscriptions') && (
          <div
            ref={mobileCatStripRef}
            data-wheel-scroll-x="true"
            data-testid="yt-mobile-glass-strip"
            className="flex md:hidden items-center gap-1 px-2.5 h-[32px] pb-1 overflow-x-auto no-scrollbar"
          >
            <button
              type="button"
              data-testid="yt-mobile-top-home"
              onClick={handleHomeIconClick}
              className={`h-[26px] px-3 rounded-full text-[12.5px] leading-none whitespace-nowrap transition-colors duration-150 cursor-pointer shrink-0 inline-flex items-center ${
                activeView === 'home' && activeCategory === 'all'
                  ? 'bg-white/[0.12] border border-white/[0.12] text-white font-medium'
                  : 'border border-transparent text-zinc-300 font-medium hover:text-white'
              }`}
            >
              {isVi ? 'Trang chủ' : 'Home'}
            </button>

            <button
              type="button"
              data-testid="yt-mobile-top-subscriptions"
              onClick={() => navigateTo('subscriptions')}
              className={`h-[26px] px-2.5 rounded-full text-[12.5px] leading-none whitespace-nowrap transition-colors duration-150 cursor-pointer shrink-0 inline-flex items-center gap-1 ${
                activeView === 'subscriptions'
                  ? 'bg-white/[0.12] border border-white/[0.12] text-white font-medium'
                  : 'border border-transparent text-zinc-300 font-medium hover:text-white'
              }`}
            >
              <span>{isVi ? 'Kênh đăng ký' : 'Subscriptions'}</span>
              {account.subscriptions.length > 0 && (
                <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
              )}
            </button>

            {[
              YOUTUBE_CATEGORIES.find((c) => c.id === 'vn_dubbed'),
              YOUTUBE_CATEGORIES.find((c) => c.id === 'music'),
              YOUTUBE_CATEGORIES.find((c) => c.id === 'live'),
              ...YOUTUBE_CATEGORIES.filter(
                (c) =>
                  c.id !== 'all' &&
                  c.id !== 'vn_dubbed' &&
                  c.id !== 'music' &&
                  c.id !== 'live'
              ),
            ]
              .filter((c): c is (typeof YOUTUBE_CATEGORIES)[number] => Boolean(c))
              .map((cat) => {
                const active = activeView !== 'subscriptions' && activeCategory === cat.id;
                const label =
                  cat.id === 'music'
                    ? isVi
                      ? 'Âm nhạc'
                      : 'Music'
                    : isVi
                    ? cat.labelVi
                    : cat.labelEn;
                return (
                  <button
                    key={`mob-${cat.id}`}
                    type="button"
                    data-testid={`yt-mobile-cat-${cat.id}`}
                    onClick={() => handleCategoryClick(cat)}
                    className={`h-[26px] px-2.5 rounded-full text-[12.5px] leading-none whitespace-nowrap transition-colors duration-150 cursor-pointer shrink-0 inline-flex items-center gap-1 ${
                      active
                        ? 'bg-white/[0.12] border border-white/[0.12] text-white font-medium'
                        : 'border border-transparent text-zinc-300 font-medium hover:text-white'
                    }`}
                  >
                    {cat.id === 'live' && (
                      <Radio className={`w-3 h-3 ${active ? 'text-red-400' : 'text-red-500'}`} />
                    )}
                    <span>{label}</span>
                  </button>
                );
              })}

            <button
              type="button"
              data-testid="yt-mobile-compass-btn"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label={isVi ? 'Khám phá danh mục' : 'Explore guide'}
              className="w-[26px] h-[26px] rounded-full hover:bg-white/[0.08] text-zinc-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition"
            >
              <Compass className="w-[15px] h-[15px]" strokeWidth={1.75} />
            </button>
          </div>
        )}
      </div>}

      {/* 2. Body Shell: Authentic YouTube Web Left Guide (NO z-0 trap so fixed z-[80] MiniPlayer always floats above nav bars!) */}
      <div className="flex-1 flex min-h-0 relative">
        {/* Desktop Persistent Collapsible Left Guide — Refined Obsidian Rail */}
        {!musicOnly && activeView !== 'watch' && (
          <aside
            data-testid="yt-left-nav-sidebar"
            className={`hidden md:flex flex-col bg-[#0a0a0d] shrink-0 transition-[width] duration-200 ${
              sidebarExpanded ? 'w-[228px]' : 'w-[72px]'
            }`}
          >
            {renderSidebarContent(sidebarExpanded)}
          </aside>
        )}

        {/* Desktop Watch-Mode Overlay Guide Drawer (Exact YouTube Web Watch Behavior) */}
        {activeView === 'watch' && desktopWatchGuideOpen && (
          <div
            data-testid="yt-desktop-watch-guide-drawer"
            className="hidden md:flex fixed inset-0 top-14 z-50 bg-black/60 backdrop-blur-[2px]"
            onClick={() => setDesktopWatchGuideOpen(false)}
          >
            <aside
              className="w-60 h-full bg-[#0c0c0f] border-r border-white/[0.1] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {renderSidebarContent(true)}
            </aside>
          </div>
        )}

        {/* Mobile Slide-Over Explore/Guide Drawer (Opened by Compass Button in Category Strip!) */}
        {mobileDrawerOpen && (
          <div
            data-testid="yt-mobile-explore-drawer"
            className="md:hidden fixed inset-0 top-11 z-50 bg-black/70 backdrop-blur-xs flex"
            onClick={() => setMobileDrawerOpen(false)}
          >
            <aside
              className="w-64 max-w-[82vw] h-full bg-[#0c0c0f] border-r border-white/[0.1] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {renderSidebarContent(true)}
            </aside>
          </div>
        )}

        {/* Right Main Content Column */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 relative">
          {/* Desktop Category Chips Strip (Mobile strip lives inside the unified floating frosted header above!) */}
          {(activeView === 'home' || activeView === 'explore') && (
            <div className="hidden md:block relative yt-mobile-frosted-header shrink-0">
              {/* Desktop & iPad Authentic YouTube Web Flat Category Chips Strip (Exact Pixel Alignment with Home Feed Grid) */}
              {(activeView === 'home' || activeView === 'explore') && (
                <div className="max-w-[1840px] mx-auto flex items-center px-6 lg:px-8 py-2.5 gap-3">
                  <div className="relative flex-1 min-w-0 flex items-center">
                    {catStripEdges.canScrollLeft && (
                      <div className="flex items-center absolute left-0 top-0 bottom-0 z-10 pr-8 bg-gradient-to-r from-[#0b0b0d] via-[#0b0b0d]/95 to-transparent">
                        <button
                          type="button"
                          data-testid="yt-cat-scroll-left"
                          aria-label={isVi ? 'Cuộn trái danh mục' : 'Scroll categories left'}
                          onClick={() =>
                            categoryStripRef.current?.scrollBy({ left: -260, behavior: 'smooth' })
                          }
                          className="flex w-7 h-7 rounded-full hover:bg-white/[0.12] text-zinc-200 hover:text-white items-center justify-center shrink-0 cursor-pointer transition"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    <div
                      ref={categoryStripRef}
                      data-wheel-scroll-x="true"
                      data-testid="yt-desktop-cat-strip"
                      className="flex items-center gap-2 overflow-x-auto no-scrollbar w-full"
                    >
                      {YOUTUBE_CATEGORIES.map((cat) => {
                        const active = activeCategory === cat.id;
                        const isLiveChip = cat.id === 'live';
                        const isVnDubChip = cat.id === 'vn_dubbed';
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            data-testid={`yt-cat-${cat.id}`}
                            onClick={() => handleCategoryClick(cat)}
                            className={`h-8 px-4 rounded-full text-[12.5px] whitespace-nowrap transition-all duration-150 cursor-pointer shrink-0 inline-flex items-center gap-1.5 ${
                              active
                                ? isLiveChip
                                  ? 'bg-red-600 text-white font-bold'
                                  : 'bg-white text-zinc-950 font-bold'
                                : isLiveChip
                                ? 'bg-white/[0.07] hover:bg-white/[0.13] text-red-400 font-semibold'
                                : 'bg-white/[0.07] hover:bg-white/[0.13] text-zinc-200 hover:text-white font-medium'
                            }`}
                          >
                            {isLiveChip && (
                              <Radio className={`w-3.5 h-3.5 ${active ? 'text-white' : 'text-red-500'}`} />
                            )}
                            {isVnDubChip && (
                              <Languages className={`w-3.5 h-3.5 ${active ? 'text-zinc-950' : 'text-zinc-300'}`} />
                            )}
                            <span>{isVi ? cat.labelVi : cat.labelEn}</span>
                          </button>
                        );
                      })}
                    </div>

                    {catStripEdges.canScrollRight && (
                      <div className="flex items-center absolute right-0 top-0 bottom-0 z-10 pl-10 bg-gradient-to-l from-[#0b0b0d] via-[#0b0b0d]/95 to-transparent">
                        <button
                          type="button"
                          data-testid="yt-cat-scroll-right"
                          aria-label={isVi ? 'Cuộn phải danh mục' : 'Scroll categories right'}
                          onClick={() =>
                            categoryStripRef.current?.scrollBy({ left: 260, behavior: 'smooth' })
                          }
                          className="flex w-7 h-7 rounded-full hover:bg-white/[0.12] text-zinc-200 hover:text-white items-center justify-center shrink-0 cursor-pointer transition"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  {activeView === 'home' && (
                    <button
                      type="button"
                      data-testid="yt-refresh-home-btn"
                      disabled={homeLoading || homePullRefresh.isRefreshing}
                      onClick={() => {
                        void handlePullRefreshHome();
                      }}
                      title={isVi ? 'Đề xuất video mới' : 'Refresh recommendations'}
                      aria-label={isVi ? 'Đề xuất video mới' : 'Refresh recommendations'}
                      className="h-8 px-3.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-zinc-200 hover:text-white text-[12.5px] font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          homeLoading || homePullRefresh.isRefreshing ? 'animate-spin' : ''
                        }`}
                      />
                      <span className="whitespace-nowrap">
                        {isVi ? 'Làm mới' : 'Refresh'}
                      </span>
                    </button>
                  )}
                </div>
              )}

              {/* Crisp 2px YouTube-Style Top Refresh Progress Hairline */}
              {activeView === 'home' && homeLoading && (
                <div
                  data-testid="yt-home-refresh-bar"
                  aria-hidden="true"
                  className="absolute bottom-0 inset-x-0 h-[2px] overflow-hidden bg-white/[0.05]"
                >
                  <div className="h-full w-1/3 bg-[#ff0033] animate-pulse rounded-r-full" />
                </div>
              )}
            </div>
          )}

          {/* Scrollable Route Content: Zero padding-top on scroller itself so sticky headers (Channel, Watch) stick flush with ZERO peeking gap! */}
          <div
            ref={mainScrollRef}
            onScroll={handleMainScroll}
            className={`flex-1 overscroll-y-none ${
              activeView === 'shorts'
                ? 'overflow-hidden max-md:pb-[78px] md:pb-0'
                : activeView === 'omniMusic'
                ? 'overflow-y-auto no-scrollbar pb-0 bg-black'
                : activeView === 'watch'
                ? 'overflow-y-auto max-md:no-scrollbar max-md:pb-[calc(1rem+env(safe-area-inset-bottom,0px))] md:pb-6'
                : 'overflow-y-auto max-md:no-scrollbar max-md:pb-[calc(165px+env(safe-area-inset-bottom,0px))] md:pb-6'
            }`}
          >
            {/* Mobile Top Nav Offset Spacer (Exact 44px on Watch/Library/Expanded Search, 76px when Category Strip is shown + top safe area — 0px overlap) */}
            {mobileTopNav.showTopSpacer && (
              <div
                aria-hidden="true"
                data-testid="yt-mobile-top-spacer"
                className={`md:hidden shrink-0 ${
                  mobileTopSpacerHeightPx === 76
                    ? 'h-[calc(76px+env(safe-area-inset-top,0px))]'
                    : 'h-[calc(44px+env(safe-area-inset-top,0px))]'
                }`}
              />
            )}

            {/* Authentic YouTube Pull-to-Refresh Floating Circular Indicator (Emerges when pulling down from top of Home feed) */}
            {activeView === 'home' && (
              <YouTubePullToRefreshIndicator
                phase={homePullRefresh.phase}
                pullPx={homePullRefresh.pullPx}
                topOffsetClassName={
                  mobileTopSpacerHeightPx === 76 ? 'top-[76px] md:top-0' : 'top-11 md:top-0'
                }
                ariaLabel={isVi ? 'Đang làm mới video Trang chủ' : 'Refreshing Home videos'}
              />
            )}

            {activeView === 'home' && (
              <div
                key={`page-home-${activeCategory}-${homeRefreshEpoch}`}
                data-testid="yt-page-transition"
                className="yt-page-enter"
              >
                <YouTubeHomeFeedView
                  lang={lang}
                  sidebarExpanded={sidebarExpanded}
                  videos={homeVideos.filter((v) => !isVideoHiddenByFeedback(interestProfile, v))}
                  loading={homeLoading}
                  loadError={homeLoadError}
                  onRetryLoad={() => void loadFreshHomeFeed(undefined, { forceFresh: true })}
                  musicLoadError={musicLoadError}
                  onRetryMusicLoad={() => void handleRefreshDailyMusic()}
                  shorts={activeCategory === 'all' ? homeShorts : []}
                  musicMixes={
                    activeCategory === 'all' || activeCategory === 'music' ? homeMusicMixes : []
                  }
                  dailyMusicCards={
                    activeCategory === 'all' || activeCategory === 'music'
                      ? homeDailyMusicCards
                      : []
                  }
                  albums2026={
                    activeCategory === 'all' || activeCategory === 'music'
                      ? homeAlbums2026
                      : []
                  }
                  savedMusicPlaylists={
                    activeCategory === 'all' || activeCategory === 'music'
                      ? savedMusicPlaylists
                      : []
                  }
                  quickSingles={activeCategory === 'music' ? homeQuickSingles : []}
                  musicDateKey={musicDateKey}
                  musicMixesLoading={
                    (activeCategory === 'all' || activeCategory === 'music') && musicMixesLoading
                  }
                  showMusicShelfAtTop={activeCategory === 'music'}
                  vnDubbedVideos={
                    activeCategory === 'all'
                      ? homeVnDubbedVideos.filter((v) => !isVideoHiddenByFeedback(interestProfile, v))
                      : []
                  }
                  vnDubbedLoading={activeCategory === 'all' && vnDubbedLoading}
                  onOpenVnDubbedCategory={() => {
                    const vnDubCat = YOUTUBE_CATEGORIES.find((c) => c.id === 'vn_dubbed');
                    if (vnDubCat) {
                      handleCategoryClick(vnDubCat);
                    }
                  }}
                  onRefreshVnDubbed={() => {
                    vnDubbedSeedRef.current += 1;
                    void loadVietnameseDubbedFeed('shelf', vnDubbedSeedRef.current);
                  }}
                  getWatchedProgress={account.getWatchedProgress}
                  isVideoLiked={account.isVideoLiked}
                  isVideoInWatchLater={account.isVideoInWatchLater}
                  isTrackInSavedPlaylist={isTrackInSavedPlaylist}
                  onPlayVideo={handlePlayVideoItem}
                  onPlayMusicMix={(mix: CommunityMusicMix, startIdx = 0) => {
                    const tracks = mix.tracks.map((t) => toQueueTrack(t.video));
                    if (tracks.length === 0) return;
                    const chosen = tracks[Math.max(0, Math.min(tracks.length - 1, startIdx))];
                    if (chosen) {
                      recordInterestSignal(chosen.author, 5, [chosen.title, mix.title], false);
                    }
                    startQueueSession({
                      title: mix.title,
                      subtitle: mix.curator,
                      isPrivate: false,
                      items: tracks,
                      startIndex: startIdx,
                      toastMessage: isVi
                        ? `Đang phát "${mix.title}" (${tracks.length} bài)`
                        : `Playing "${mix.title}" (${tracks.length} tracks)`,
                    });
                  }}
                  onPlayDailyMusic={(cards: DailyMusicDiscoveryCard[], startIdx = 0) => {
                    const tracks = cards.map((c) => toQueueTrack(c.video));
                    if (tracks.length === 0) return;
                    const chosen = tracks[Math.max(0, Math.min(tracks.length - 1, startIdx))];
                    if (chosen) {
                      recordInterestSignal(chosen.author, 5, [chosen.title], false);
                    }
                    startQueueSession({
                      title: isVi ? 'Nhạc mới mỗi ngày' : 'Daily music discovery',
                      subtitle: 'YouTube Music',
                      isPrivate: false,
                      items: tracks,
                      startIndex: startIdx,
                      toastMessage: isVi
                        ? `Đang phát Nhạc mới mỗi ngày (${tracks.length} bài)`
                        : `Playing Daily music discovery (${tracks.length} tracks)`,
                    });
                  }}
                  onOpenAlbum2026={(album) => setActiveAlbum2026(album)}
                  onPlayAlbum2026={(album, startIdx = 0) => {
                    const tracks = album.tracks.map((t) => toQueueTrack(t.video));
                    if (tracks.length === 0) return;
                    const chosen = tracks[Math.max(0, Math.min(tracks.length - 1, startIdx))];
                    if (chosen) {
                      recordInterestSignal(chosen.author, 5, [chosen.title, album.title], false);
                    }
                    startQueueSession({
                      title: album.title,
                      subtitle: `${album.releaseLabel} · ${album.artist}`,
                      isPrivate: false,
                      items: tracks,
                      startIndex: startIdx,
                      toastMessage: isVi
                        ? `Đang phát Album "${album.title}" (${tracks.length} bài)`
                        : `Playing Album "${album.title}" (${tracks.length} tracks)`,
                    });
                  }}
                  onSaveAlbumToPlaylist={handleOpenSaveAlbumToMusicPlaylist}
                  onSaveTrackToPlaylist={handleOpenSaveTrackToMusicPlaylist}
                  onSaveMixToPlaylist={handleOpenSaveMixToMusicPlaylist}
                  onOpenSavedMusicPlaylist={(pl) => setActiveSavedPlaylistId(pl.id)}
                  onPlaySavedMusicPlaylist={(pl, startIdx = 0) => {
                    const tracks = pl.tracks.map(savedMusicTrackToQueueItem);
                    if (tracks.length === 0) return;
                    startQueueSession({
                      title: pl.name,
                      subtitle: isVi ? 'Danh sách nhạc đã lưu' : 'Saved music playlist',
                      isPrivate: true,
                      items: tracks,
                      startIndex: startIdx,
                      toastMessage: isVi
                        ? `Đang phát "${pl.name}" (${tracks.length} bài)`
                        : `Playing "${pl.name}" (${tracks.length} tracks)`,
                    });
                  }}
                  onCreateSavedMusicPlaylist={() => handleOpenCurateMusicPlaylist()}
                  onRefreshDailyMusic={handleRefreshDailyMusic}
                  onPlayQuickSingle={(singles: QuickSingleItem[], startIdx: number) => {
                    const tracks = singles.map((s) => toQueueTrack(s.video));
                    if (tracks.length === 0) return;
                    startQueueSession({
                      title: isVi ? 'Đĩa đơn chọn nhanh' : 'Quick singles',
                      subtitle: 'YouTube Music',
                      isPrivate: false,
                      items: tracks,
                      startIndex: startIdx,
                    });
                  }}
                  onAddToQueue={handleAddToQueue}
                  onOpenMusicCategory={() => {
                    const musicCat = YOUTUBE_CATEGORIES.find((c) => c.id === 'music');
                    if (musicCat) {
                      handleCategoryClick(musicCat);
                    }
                  }}
                  onToggleLike={(v) => {
                    playBeep(soundOn, 820, 0.03);
                    recordInterestSignal(v.author, 6, [v.title], false);
                    void account.toggleLikedVideo({
                      id: v.id,
                      title: v.title,
                      author: v.author,
                      authorAvatar: v.authorAvatar,
                      cover: v.cover,
                      url: v.url,
                      duration: v.duration,
                    });
                  }}
                  onToggleWatchLater={(v) => {
                    recordInterestSignal(v.author, 4, [v.title], false);
                    void account.toggleWatchLater({
                      id: v.id,
                      title: v.title,
                      author: v.author,
                      authorAvatar: v.authorAvatar,
                      cover: v.cover,
                      url: v.url,
                      duration: v.duration,
                    });
                  }}
                  onNotInterested={handleNotInterestedVideo}
                  onDontRecommendChannel={handleDontRecommendChannel}
                  onBrowseChannel={handleBrowseChannel}
                  onOpenShort={(idx) => {
                    setSelectedShortIndex(idx);
                    setMiniPlayerActive(false);
                    navigateTo('shorts');
                  }}
                  onViewAllShorts={() => {
                    setSelectedShortIndex(0);
                    setMiniPlayerActive(false);
                    navigateTo('shorts');
                  }}
                />
              </div>
            )}

            {activeView === 'shorts' && (
              <div
                key="page-shorts"
                data-testid="yt-page-transition"
                className="h-full yt-page-enter"
              >
                <YouTubeShortsView
                  lang={lang}
                  shorts={homeShorts}
                  loading={shortsLoading}
                  initialIndex={selectedShortIndex}
                  user={account.user}
                  isVideoLiked={account.isVideoLiked}
                  isVideoInWatchLater={account.isVideoInWatchLater}
                  isChannelSubscribed={account.isChannelSubscribed}
                  onToggleLike={(item) => {
                    playBeep(soundOn, 820, 0.03);
                    recordInterestSignal(item.author, 4, [item.title], false);
                    void account.toggleLikedVideo(item);
                  }}
                  onToggleWatchLater={(item) => void account.toggleWatchLater(item)}
                  onToggleSubscribe={(ch) => {
                    recordInterestSignal(ch.name, 7, [], false);
                    void account.toggleSubscribeChannel(ch);
                  }}
                  onBrowseChannel={handleBrowseChannel}
                  onOpenInFullWatch={(item) => handlePlayVideoItem(item, 0)}
                  onRefreshShorts={(topicQ) => {
                    shortsSeedRef.current += 1;
                    void loadShortsFeed(shortsSeedRef.current, topicQ || '');
                  }}
                  onRequestSignIn={() => setShowAuthModal(true)}
                  showToast={showToast}
                />
              </div>
            )}

            <div
              key="page-omni-music"
              data-testid="yt-page-transition"
              aria-hidden={activeView !== 'omniMusic'}
              className={`min-h-full yt-page-enter ${
                activeView === 'omniMusic' ? '' : 'hidden'
              }`}
            >
              <OmniMusicTab
                lang={lang}
                isActive={activeView === 'omniMusic'}
                showMiniPlayer={activeView !== 'watch' && activeView !== 'shorts'}
                dailyMusicCards={homeDailyMusicCards}
                musicMixes={homeMusicMixes}
                albums2026={homeAlbums2026}
                savedMusicPlaylists={savedMusicPlaylists}
                musicLoading={musicMixesLoading}
                onRefreshMusicFeed={handleRefreshDailyMusic}
                onSaveTrackToPlaylist={handleOpenSaveTrackToMusicPlaylist}
                onOpenSavedPlaylist={(pl) => setActiveSavedPlaylistId(pl.id)}
                onCreateSavedPlaylist={() => handleOpenCurateMusicPlaylist()}
                onOpenVideoInOmniTube={
                  musicOnly ? undefined : (video) => handlePlayVideoItem(video, 0)
                }
                onBackToOmniTube={musicOnly ? undefined : () => navigateTo('home')}
                onPlaybackStarted={() => {
                  setMiniPlayerActive(false);
                }}
              />
            </div>

            {activeView === 'channel' && activeChannelTarget && (
              <div
                key={`page-channel-${activeChannelTarget.id || activeChannelTarget.handle || activeChannelTarget.name}`}
                data-testid="yt-page-transition"
                className="yt-page-enter"
              >
                <YouTubeChannelView
                  lang={lang}
                  target={activeChannelTarget}
                  isSubscribed={account.isChannelSubscribed}
                  onToggleSubscribe={(ch) => {
                    recordInterestSignal(ch.name, 7, [], true);
                    void account.toggleSubscribeChannel(ch);
                  }}
                  getWatchedProgress={account.getWatchedProgress}
                  isVideoInWatchLater={account.isVideoInWatchLater}
                  onToggleWatchLater={(v) =>
                    void account.toggleWatchLater({
                      id: v.id,
                      title: v.title,
                      author: v.author,
                      authorAvatar: v.authorAvatar,
                      cover: v.cover,
                      url: v.url,
                      duration: v.duration,
                    })
                  }
                  onPlayVideo={handlePlayVideoItem}
                  onPlayPlaylist={(items, startIdx = 0) => {
                    if (!items || items.length === 0) return;
                    startQueueSession({
                      title:
                        activeChannelTarget?.name ||
                        (isVi ? 'Danh sách phát kênh' : 'Channel playlist'),
                      subtitle: activeChannelTarget?.handle || activeChannelTarget?.name || 'YouTube',
                      isPrivate: false,
                      items: items.map((item) => toQueueTrack(item)),
                      startIndex: startIdx,
                    });
                  }}
                  onPlayShortsList={(items, idx) => {
                    if (items.length > 0) {
                      setHomeShorts(items);
                      setSelectedShortIndex(idx);
                      setMiniPlayerActive(false);
                      navigateTo('shorts');
                    }
                  }}
                  onChannelLoaded={handleChannelLoaded}
                  onBack={() => navigateTo(channelReturnViewRef.current || 'home')}
                />
              </div>
            )}

            {activeView === 'library' && (
              <div
                key="page-library"
                data-testid="yt-page-transition"
                className="yt-page-enter"
              >
                <YouTubeLibraryHubView
                  lang={lang}
                  user={account.user}
                  isCloudSynced={account.isCloudSynced}
                  needsEmailVerification={account.needsEmailVerification}
                  history={account.history}
                  likedVideos={account.likedVideos}
                  watchLater={account.watchLater}
                  subscriptionsCount={account.subscriptions.length}
                  savedMusicPlaylists={savedMusicPlaylists}
                  onOpenAuthModal={() => setShowAuthModal(true)}
                  onSignOut={() => void account.signOutAccount()}
                  onResendVerification={() => void account.resendVerificationEmail()}
                  onReloadVerification={() => void account.reloadUserVerification()}
                  onNavigateSection={(sec) => navigateTo(sec)}
                  onPlayHistoryItem={handlePlayHistoryItem}
                  onPlaySavedItem={handlePlaySavedItem}
                  onOpenSavedMusicPlaylist={(pl) => setActiveSavedPlaylistId(pl.id)}
                  onPlaySavedMusicPlaylist={(pl, startIdx = 0) => {
                    const tracks = pl.tracks.map(savedMusicTrackToQueueItem);
                    if (tracks.length === 0) return;
                    startQueueSession({
                      title: pl.name,
                      subtitle: isVi ? 'Danh sách nhạc đã lưu' : 'Saved music playlist',
                      isPrivate: true,
                      items: tracks,
                      startIndex: startIdx,
                    });
                  }}
                  onCreateSavedMusicPlaylist={() => handleOpenCurateMusicPlaylist()}
                  onOpenSettings={() => setShowOmniSettingsModal(true)}
                />
              </div>
            )}

            {activeView === 'history' && (
              <div
                key="page-history"
                data-testid="yt-page-transition"
                className="yt-page-enter"
              >
                <YouTubeHistoryView
                  lang={lang}
                  history={account.history}
                  historyPaused={account.historyPaused}
                  isCloudSynced={account.isCloudSynced}
                  onOpenAuthModal={() => setShowAuthModal(true)}
                  onPlayHistoryItem={handlePlayHistoryItem}
                  onRemoveItem={(id) => void account.removeHistoryItem(id)}
                  onClearAll={() => void account.clearAllHistory()}
                  onTogglePause={() => void account.toggleHistoryPaused()}
                  onBrowseChannel={handleBrowseChannel}
                />
              </div>
            )}

            {activeView === 'liked' && (
              <div
                key="page-liked"
                data-testid="yt-page-transition"
                className="yt-page-enter"
              >
                <YouTubePlaylistCollectionView
                  lang={lang}
                  variant="liked"
                  items={account.likedVideos}
                  ownerName={
                    account.user?.displayName ||
                    account.user?.email ||
                    (isVi ? 'Thư viện cá nhân' : 'Personal Library')
                  }
                  isCloudSynced={account.isCloudSynced}
                  onPlayItem={handlePlaySavedItem}
                  onPlayPlaylist={(items, startIdx = 0) =>
                    handlePlaySavedCollectionQueue('liked', items, startIdx)
                  }
                  onRemoveItem={(item) =>
                    void account.toggleLikedVideo({
                      id: item.videoId,
                      title: item.title,
                      author: item.author,
                      authorAvatar: item.authorAvatar,
                      cover: item.cover,
                      url: item.url,
                      duration: item.duration,
                    })
                  }
                  onBrowseChannel={handleBrowseChannel}
                />
              </div>
            )}

            {activeView === 'watchLater' && (
              <div
                key="page-watchLater"
                data-testid="yt-page-transition"
                className="yt-page-enter"
              >
                <YouTubePlaylistCollectionView
                  lang={lang}
                  variant="watchLater"
                  items={account.watchLater}
                  ownerName={
                    account.user?.displayName ||
                    account.user?.email ||
                    (isVi ? 'Thư viện cá nhân' : 'Personal Library')
                  }
                  isCloudSynced={account.isCloudSynced}
                  onPlayItem={handlePlaySavedItem}
                  onPlayPlaylist={(items, startIdx = 0) =>
                    handlePlaySavedCollectionQueue('watchLater', items, startIdx)
                  }
                  onRemoveItem={(item) =>
                    void account.toggleWatchLater({
                      id: item.videoId,
                      title: item.title,
                      author: item.author,
                      authorAvatar: item.authorAvatar,
                      cover: item.cover,
                      url: item.url,
                      duration: item.duration,
                    })
                  }
                  onBrowseChannel={handleBrowseChannel}
                />
              </div>
            )}

            {activeView === 'subscriptions' && (
              <div
                key="page-subscriptions"
                data-testid="yt-page-transition"
                className="yt-page-enter"
              >
                <YouTubeSubscriptionsView
                  lang={lang}
                  subscriptions={account.subscriptions}
                  onBrowseChannel={handleBrowseChannel}
                  onUnsubscribe={(ch) =>
                    void account.toggleSubscribeChannel({
                      id: ch.channelId,
                      name: ch.name,
                      handle: ch.handle,
                      avatar: ch.avatar,
                      subscriberText: ch.subscriberText,
                      verified: ch.verified,
                    })
                  }
                />
              </div>
            )}

            {activeView === 'explore' && (
              /* ================= FULL YOUTUBE SEARCH & FILTER VIEW ================= */
              <div
                key={`page-explore-${activeSearchHeading || activeCategory}`}
                data-testid="yt-page-transition"
                className="max-w-7xl mx-auto p-4 sm:p-6 space-y-5 yt-page-enter"
              >
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2 tracking-tight">
                      <span>
                        {activeSearchHeading
                          ? isVi
                            ? `Kết quả tìm kiếm: "${activeSearchHeading}"`
                            : `Search results: "${activeSearchHeading}"`
                          : isVi
                          ? 'Khám phá YouTube'
                          : 'Explore YouTube'}
                      </span>
                      {localSearching && (
                        <Loader2 className="w-4 h-4 text-red-500 animate-spin inline-block" />
                      )}
                    </h2>
                    <div className="text-xs text-zinc-400 mt-0.5 flex items-center gap-2 tabular-nums">
                      <span>
                        {channelResults.length} {isVi ? 'kênh' : 'channels'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {videoResults.length} {isVi ? 'video' : 'videos'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Authentic YouTube Search Options & 4-Column Filter Panel */}
                <YouTubeSearchFilterBar
                  lang={lang}
                  filters={searchFilters}
                  showPanel={showFiltersPanel}
                  onTogglePanel={() => setShowFiltersPanel((v) => !v)}
                  onChangeFilters={handleFilterChange}
                  onResetFilters={handleResetFilters}
                />

                {/* Matching YouTube Channels (Compact 6-item cap so videos show above the fold) */}
                {channelResults.length > 0 && (() => {
                  const maxVisible =
                    searchFilters.type === 'channel' || showAllChannels ? channelResults.length : 6;
                  const visibleChannels = channelResults.slice(0, maxVisible);
                  const hiddenCount = channelResults.length - visibleChannels.length;
                  return (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-zinc-400 flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-zinc-500" />
                          <span>
                            {isVi
                              ? `Kênh YouTube (${channelResults.length})`
                              : `YouTube Channels (${channelResults.length})`}
                          </span>
                        </div>
                        {searchFilters.type !== 'channel' && channelResults.length > 6 && (
                          <button
                            type="button"
                            onClick={() => setShowAllChannels((v) => !v)}
                            className="text-xs font-medium text-zinc-400 hover:text-white cursor-pointer transition"
                          >
                            {showAllChannels
                              ? isVi
                                ? 'Thu gọn'
                                : 'Show less'
                              : isVi
                              ? `Xem thêm ${hiddenCount} kênh`
                              : `Show ${hiddenCount} more`}
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {visibleChannels.map((ch) => {
                          const subbed = account.isChannelSubscribed(ch.name);
                          return (
                            <div
                              key={ch.id}
                              className="p-3 rounded-xl bg-[#121216] hover:bg-[#18181e] border border-zinc-800/80 flex items-center justify-between gap-3 transition"
                            >
                              <button
                                type="button"
                                data-testid="yt-search-channel-card"
                                onClick={() =>
                                  handleBrowseChannel({
                                    id: ch.id?.startsWith('UC') ? ch.id : undefined,
                                    handle: ch.handle,
                                    name: ch.name,
                                    avatar: ch.avatar,
                                  })
                                }
                                className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                              >
                                <div className="w-10 h-10 rounded-full bg-zinc-800 overflow-hidden shrink-0 border border-zinc-700 flex items-center justify-center font-bold text-sm text-white">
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
                                  <div className="text-xs sm:text-sm font-semibold text-white flex items-center gap-1 truncate">
                                    <span className="truncate">{ch.name}</span>
                                    {ch.verified && (
                                      <CheckCircle2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                    )}
                                  </div>
                                  <div className="text-xs text-zinc-400 truncate tabular-nums">
                                    {ch.subscriberText ||
                                      (ch.subscribers > 0
                                        ? `${formatNumber(ch.subscribers)} ${
                                            isVi ? 'đăng ký' : 'subs'
                                          }`
                                        : ch.handle || 'YouTube')}
                                  </div>
                                </div>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  void account.toggleSubscribeChannel({
                                    id: ch.id,
                                    name: ch.name,
                                    handle: ch.handle,
                                    avatar: ch.avatar,
                                    subscriberText: ch.subscriberText,
                                    verified: ch.verified,
                                  })
                                }
                                className={`px-3 py-1.5 rounded-full text-[11px] font-semibold shrink-0 cursor-pointer transition whitespace-nowrap flex items-center gap-1 ${
                                  subbed
                                    ? 'bg-zinc-800 text-zinc-200 border border-zinc-700 hover:bg-zinc-700'
                                    : 'bg-zinc-100 hover:bg-white text-zinc-950'
                                }`}
                              >
                                {subbed ? (
                                  <>
                                    <BellRing className="w-3 h-3 text-red-400" />
                                    <span>{isVi ? 'Đã đăng ký' : 'Subscribed'}</span>
                                  </>
                                ) : (
                                  <span>{isVi ? 'Đăng ký' : 'Subscribe'}</span>
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Video Results Grid */}
                {searchFilters.type !== 'channel' && (
                  <YouTubeHomeFeedView
                    lang={lang}
                    sidebarExpanded={sidebarExpanded}
                    videos={videoResults}
                    loading={localSearching}
                    loadError={searchLoadError}
                    onRetryLoad={() =>
                      void executeFullYouTubeSearch(activeSearchHeading, searchFilters, 'explore')
                    }
                    getWatchedProgress={account.getWatchedProgress}
                    isVideoLiked={account.isVideoLiked}
                    isVideoInWatchLater={account.isVideoInWatchLater}
                    onPlayVideo={handlePlayVideoItem}
                    onAddToQueue={handleAddToQueue}
                    onToggleWatchLater={(v) =>
                      void account.toggleWatchLater({
                        id: v.id,
                        title: v.title,
                        author: v.author,
                        authorAvatar: v.authorAvatar,
                        cover: v.cover,
                        url: v.url,
                        duration: v.duration,
                      })
                    }
                    onBrowseChannel={handleBrowseChannel}
                  />
                )}
              </div>
            )}

            {(activeView === 'watch' || miniPlayerActive) && activeVideoId && (() => {
              const resolvedViews =
                (media?.id === activeVideoId && media.stats?.views
                  ? media.stats.views
                  : liveStatsByVideoId[activeVideoId]?.views) || 0;
              const resolvedLikes =
                (media?.id === activeVideoId && media.stats?.likes
                  ? media.stats.likes
                  : liveStatsByVideoId[activeVideoId]?.likes) || 0;
              const displayLikes = resolvedLikes + (isCurrentLiked ? 1 : 0);
              const resolvedAvatar =
                activeVideoDetails?.channelAvatar || media?.authorAvatar || media?.avatar;
              const resolvedHandle =
                activeVideoDetails?.channelHandle || media?.authorHandle;
              const resolvedChannelId = activeVideoDetails?.channelId;
              const shortViewsLabel =
                activeVideoDetails?.shortViewsText ||
                (resolvedViews > 0
                  ? `${formatCompactViStat(resolvedViews, isVi)} ${
                      isCurrentLive
                        ? isVi
                          ? 'đang xem'
                          : 'watching'
                        : isVi
                        ? 'lượt xem'
                        : 'views'
                    }`
                  : isCurrentLive
                  ? isVi
                    ? 'Đang phát trực tiếp'
                    : 'Live now'
                  : '');
              const publishLabel = activeVideoDetails?.publishDateText || '';
              const dateParts = splitPublishDateParts(
                activeVideoDetails?.publishDateText,
                isCurrentLive,
                isVi
              );
              const mobileSheetActive =
                activeView === 'watch' &&
                isMobileViewport &&
                (showVideoDetails || showShareSheet || mobileCommentsOpen || mobileQueueOpen);

              const handleToggleLikeCurrent = () => {
                if (!media) return;
                playBeep(soundOn, 820, 0.03);
                if (!isCurrentLiked) {
                  recordInterestSignal(media.author, 8, [media.title], false);
                  if (isCurrentDisliked) {
                    persistDisliked(dislikedVideoIds.filter((id) => id !== activeVideoId));
                  }
                }
                void account.toggleLikedVideo({
                  id: activeVideoId,
                  title: media.title,
                  author: media.author,
                  authorAvatar: resolvedAvatar,
                  cover: media.thumbnail || media.maxResThumbnail,
                  url: media.sourceUrl || `https://www.youtube.com/watch?v=${activeVideoId}`,
                  duration: media.duration || 0,
                });
              };

              const handleToggleWatchLaterCurrent = () => {
                if (!media) return;
                void account.toggleWatchLater({
                  id: activeVideoId,
                  title: media.title,
                  author: media.author,
                  authorAvatar: resolvedAvatar,
                  cover: media.thumbnail || media.maxResThumbnail,
                  url: media.sourceUrl || `https://www.youtube.com/watch?v=${activeVideoId}`,
                  duration: media.duration || 0,
                });
              };

              const renderVideoDetailsPanel = (mode: 'mobile' | 'desktop') => {
                if (!media) return null;
                const fullDescription =
                  activeVideoDetails?.description?.trim() ||
                  (isVi
                    ? `${media.title}\n\nKênh: ${media.author}`
                    : `${media.title}\n\nChannel: ${media.author}`);
                const cleanQuery = detailsSearchQuery.trim().toLowerCase();
                const filteredDescLines = cleanQuery
                  ? fullDescription
                      .split('\n')
                      .filter((l) => l.toLowerCase().includes(cleanQuery))
                  : fullDescription.split('\n');
                const isLongDescription =
                  !cleanQuery &&
                  (fullDescription.length > 240 || filteredDescLines.length > 6);
                const visibleLines =
                  isLongDescription && !detailsDescExpanded
                    ? filteredDescLines.slice(0, 6)
                    : filteredDescLines;
                const filteredChapters = cleanQuery
                  ? activeVideoChapters.filter(
                      (ch) =>
                        ch.label.toLowerCase().includes(cleanQuery) ||
                        ch.timeText.toLowerCase().includes(cleanQuery)
                    )
                  : activeVideoChapters;

                const renderRichDescriptionLine = (line: string, lineIdx: number) => {
                  const tokenRegex =
                    /(https?:\/\/[^\s]+|@[A-Za-z0-9._-]+|#[\p{L}\p{N}_]+|\b\d{1,2}:\d{2}(?::\d{2})?\b)/gu;
                  const parts: React.ReactNode[] = [];
                  let lastIndex = 0;
                  let match: RegExpExecArray | null;
                  let tokenIdx = 0;
                  while ((match = tokenRegex.exec(line)) !== null) {
                    if (match.index > lastIndex) {
                      parts.push(line.slice(lastIndex, match.index));
                    }
                    const tok = match[0];
                    const key = `${lineIdx}-${tokenIdx++}`;
                    if (/^https?:\/\//i.test(tok)) {
                      parts.push(
                        <a
                          key={key}
                          href={tok}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sky-400 hover:underline break-all"
                        >
                          {tok}
                        </a>
                      );
                    } else if (tok.startsWith('@')) {
                      parts.push(
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            setShowVideoDetails(false);
                            handleBrowseChannel({ handle: tok, name: tok.slice(1) });
                          }}
                          className="text-sky-400 hover:underline cursor-pointer font-medium"
                        >
                          {tok}
                        </button>
                      );
                    } else if (tok.startsWith('#')) {
                      parts.push(
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            setShowVideoDetails(false);
                            setYtQuery(tok);
                            runSearchFromInput(tok);
                          }}
                          className="text-sky-400 hover:underline cursor-pointer"
                        >
                          {tok}
                        </button>
                      );
                    } else {
                      const sec = parseTimestampTokenToSec(tok);
                      if (sec !== null) {
                        parts.push(
                          <button
                            key={key}
                            type="button"
                            onClick={() => {
                              playerSeekRef.current?.(sec);
                              showToast(
                                isVi
                                  ? `Đã tua tới ${formatPlayerTimecode(sec)}`
                                  : `Jumped to ${formatPlayerTimecode(sec)}`
                              );
                            }}
                            className="text-sky-400 hover:underline font-mono font-semibold cursor-pointer"
                          >
                            {tok}
                          </button>
                        );
                      } else {
                        parts.push(tok);
                      }
                    }
                    lastIndex = match.index + tok.length;
                  }
                  if (lastIndex < line.length) {
                    parts.push(line.slice(lastIndex));
                  }
                  return (
                    <div key={lineIdx} className="min-h-[1.25em]">
                      {parts.length > 0 ? parts : '\u00A0'}
                    </div>
                  );
                };

                return (
                  <SwipeableBottomSheet
                    enabled={mode === 'mobile'}
                    onClose={() => setShowVideoDetails(false)}
                    testId="yt-video-details-sheet"
                    role="region"
                    ariaLabel={isVi ? 'Chi tiết video' : 'Video details'}
                    className={
                      mode === 'mobile'
                        ? 'w-full yt-liquid-glass-sheet yt-sheet-rise rounded-t-[18px] -mt-px flex flex-col overflow-hidden'
                        : 'w-full rounded-2xl yt-liquid-glass yt-soft-enter flex flex-col overflow-hidden max-h-[calc(100vh-110px)]'
                    }
                  >
                    {(swipe) => (
                      <>
                        {/* Top Drag Handle Pill (Mobile — Swipe Down to Close) */}
                        {mode === 'mobile' && (
                          <SheetDragHandleBar
                            dragHandleProps={swipe.dragHandleProps}
                            isDragging={swipe.isDragging}
                            testId="yt-video-details-drag-handle"
                            className="pt-2.5 pb-1"
                            barClassName="w-10 h-1 rounded-full bg-white/35"
                          />
                        )}

                        {/* Title + Close Button (Non-interactive header area also supports swipe down on mobile) */}
                        <div
                          {...(mode === 'mobile' ? swipe.dragHeaderProps : {})}
                          className={`px-4 pt-1.5 pb-3 flex items-start justify-between gap-3 border-b border-white/[0.08] shrink-0 ${
                            mode === 'mobile' ? 'touch-none select-none' : ''
                          }`}
                        >
                          <h2 className="text-base sm:text-lg font-bold text-white leading-snug tracking-tight text-wrap">
                            {media.title}
                          </h2>
                          <button
                            type="button"
                            data-testid="yt-close-video-details-btn"
                            onClick={() => setShowVideoDetails(false)}
                            aria-label={isVi ? 'Đóng chi tiết video' : 'Close video details'}
                            className="w-9 h-9 rounded-full hover:bg-white/10 text-zinc-300 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0 -mt-1 -mr-1"
                          >
                            <X className="w-5 h-5" />
                          </button>
                        </div>

                    {/* Body */}
                    <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
                      {/* Channel Identity Row */}
                      <button
                        type="button"
                        onClick={() => {
                          setShowVideoDetails(false);
                          handleBrowseChannel({
                            id: resolvedChannelId,
                            handle: resolvedHandle,
                            name: media.author,
                            avatar: resolvedAvatar,
                          });
                        }}
                        style={{ animationDelay: '30ms' }}
                        className="yt-stat-rise flex items-center gap-2.5 text-left group cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-full bg-zinc-800 border border-white/10 overflow-hidden shrink-0 flex items-center justify-center text-xs font-bold text-white">
                          {resolvedAvatar ? (
                            <img
                              src={resolvedAvatar}
                              alt={media.author}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            media.author.slice(0, 1).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white group-hover:text-red-400 flex items-center gap-1.5 transition">
                            <span className="truncate">{media.author}</span>
                            <CheckCircle2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                          </div>
                          {activeVideoDetails?.subscriberText && (
                            <div className="text-xs text-zinc-400">
                              {activeVideoDetails.subscriberText}
                            </div>
                          )}
                        </div>
                      </button>

                      {/* Authentic 3-Column Big Stat Strip with Rising Roll-Up Number Animation */}
                      <div
                        data-testid="yt-video-details-stats"
                        className="grid grid-cols-3 gap-2 py-2 text-center tabular-nums"
                      >
                        <div className="yt-stat-rise" style={{ animationDelay: '60ms' }}>
                          <div className="text-lg sm:text-xl font-bold text-white tracking-tight">
                            <AnimatedMetricText
                              value={formatCompactViStat(displayLikes, isVi)}
                              delayMs={60}
                              durationMs={540}
                            />
                          </div>
                          <div className="text-xs text-zinc-400 mt-0.5">
                            {isVi ? 'Lượt thích' : 'Likes'}
                          </div>
                        </div>
                        <div className="yt-stat-rise" style={{ animationDelay: '130ms' }}>
                          <div className="text-lg sm:text-xl font-bold text-white tracking-tight">
                            <AnimatedMetricText
                              value={formatCompactViStat(resolvedViews, isVi)}
                              delayMs={130}
                              durationMs={580}
                            />
                          </div>
                          <div className="text-xs text-zinc-400 mt-0.5">
                            {isCurrentLive
                              ? isVi
                                ? 'Đang xem'
                                : 'Watching'
                              : isVi
                              ? 'Lượt xem'
                              : 'Views'}
                          </div>
                        </div>
                        <div className="min-w-0 yt-stat-rise" style={{ animationDelay: '200ms' }}>
                          <div
                            className={`font-bold text-white tracking-tight leading-tight ${
                              dateParts.top.length > 10 ? 'text-sm sm:text-base' : 'text-lg sm:text-xl'
                            }`}
                          >
                            <AnimatedMetricText
                              value={dateParts.top}
                              delayMs={200}
                              durationMs={520}
                            />
                          </div>
                          <div className="text-xs text-zinc-400 mt-0.5">
                            <AnimatedMetricText
                              value={dateParts.bottom}
                              delayMs={240}
                              durationMs={520}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Tinted Dark Slate Description Box with Clickable Blue Timestamps + Bottom Fade + Xem thêm Pill */}
                      <div
                        style={{ animationDelay: '180ms' }}
                        className="yt-stat-rise rounded-2xl bg-[#152023] border border-white/[0.08] p-4 space-y-3 relative overflow-hidden"
                      >
                        <div className="relative">
                          <div className="text-sm text-zinc-100 leading-relaxed whitespace-pre-wrap break-words">
                            {visibleLines.length > 0 ? (
                              visibleLines.map(renderRichDescriptionLine)
                            ) : (
                              <span className="text-zinc-400 text-xs">
                                {isVi
                                  ? 'Không tìm thấy đoạn mô tả khớp từ khóa.'
                                  : 'No matching lines in description.'}
                              </span>
                            )}
                          </div>
                          {isLongDescription && !detailsDescExpanded && (
                            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#152023] to-transparent" />
                          )}
                        </div>
                        {isLongDescription && (
                          <button
                            type="button"
                            onClick={() => setDetailsDescExpanded((v) => !v)}
                            className="w-full py-2.5 rounded-full border border-white/[0.16] hover:bg-white/[0.06] text-xs font-semibold text-white transition cursor-pointer"
                          >
                            {detailsDescExpanded
                              ? isVi
                                ? 'Thu gọn'
                                : 'Show less'
                              : isVi
                              ? 'Xem thêm'
                              : 'Show more'}
                          </button>
                        )}
                      </div>

                      {/* Clickable Chapters Strip (Video Stays Visible & Seeks Immediately!) */}
                      {filteredChapters.length > 0 && (
                        <div style={{ animationDelay: '240ms' }} className="yt-stat-rise space-y-2.5">
                          <h3 className="text-sm font-bold text-white">
                            {isVi
                              ? `Phân đoạn (${filteredChapters.length})`
                              : `Chapters (${filteredChapters.length})`}
                          </h3>
                          <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                            {filteredChapters.map((ch, idx) => (
                              <button
                                key={`${ch.seconds}-${idx}`}
                                type="button"
                                onClick={() => {
                                  playerSeekRef.current?.(ch.seconds);
                                  showToast(
                                    isVi
                                      ? `Đã tua tới ${ch.timeText || formatPlayerTimecode(ch.seconds)}`
                                      : `Jumped to ${ch.timeText || formatPlayerTimecode(ch.seconds)}`
                                  );
                                }}
                                className="w-44 shrink-0 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/[0.08] p-3 text-left transition cursor-pointer space-y-1.5"
                              >
                                <span className="inline-block px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-400 text-[11px] font-mono font-semibold tabular-nums">
                                  {ch.timeText || formatPlayerTimecode(ch.seconds)}
                                </span>
                                <div className="text-xs font-semibold text-white line-clamp-2 leading-snug">
                                  {ch.label}
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Search Inside Description & Timestamps (Inspired by Screenshot 2) */}
                      <div className="space-y-2 pt-1 pb-2">
                        <div className="text-sm font-bold text-white">
                          {isVi ? 'Tìm kiếm trong video này' : 'Search in this video'}
                        </div>
                        <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-zinc-900/90 border border-white/[0.09] focus-within:border-white/25 transition">
                          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
                          <input
                            type="text"
                            data-testid="yt-details-search-input"
                            value={detailsSearchQuery}
                            onChange={(e) => setDetailsSearchQuery(e.target.value)}
                            placeholder={
                              isVi
                                ? 'Lọc nhanh mốc thời gian, boss, bài hát...'
                                : 'Filter timestamps, chapters, keywords...'
                            }
                            className="flex-1 min-w-0 bg-transparent text-xs text-white placeholder:text-zinc-500 outline-none"
                          />
                          {detailsSearchQuery && (
                            <button
                              type="button"
                              onClick={() => setDetailsSearchQuery('')}
                              aria-label={isVi ? 'Xóa tìm kiếm' : 'Clear search'}
                              className="text-zinc-400 hover:text-white cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                      </>
                    )}
                  </SwipeableBottomSheet>
                );
              };

              return (
                /* ================= PERSISTENT WATCH VIEW (YOUTUBE WEB STANDARD + IPAD + MOBILE) + FREE-FLOATING MINIPLAYER ================= */
                <div
                  data-testid="yt-watch-layout-grid"
                  className={
                    activeView === 'watch'
                      ? `w-full max-w-[1960px] mx-auto ${
                          isShortLandscape
                            ? 'px-0 pt-0'
                            : 'px-0 md:px-5 lg:px-6 pt-0 md:pt-3.5 lg:pt-4'
                        } pb-10 grid gap-0 md:gap-5 lg:gap-6 items-start ${
                          computeWatchSplitLayout(
                            typeof window !== 'undefined' ? window.innerWidth : 1440,
                            ambientModeEnabled
                          ).gridClassName
                        }`
                      : 'fixed inset-0 z-[70] pointer-events-none'
                  }
                >
                  {/* Left Primary Video Stage (max-md:contents keeps sticky mobile player pinned across mobile scroll; theaterMode spans full top!) */}
                  <div
                    className={
                      activeView === 'watch'
                        ? theaterMode
                          ? 'min-w-0 contents'
                          : 'min-w-0 max-md:contents md:flex md:flex-col md:gap-3'
                        : 'w-full h-full pointer-events-none'
                    }
                  >
                    {/* Player Wrapper: Sticky flush below 44px Mobile Top Bar (<768px) with zero overlays over YouTube iframe */}
                    <div
                      data-testid="yt-sticky-player-wrapper"
                      data-watch-docked={watchScrollDocked ? 'true' : 'false'}
                      className={
                        activeView === 'watch'
                          ? theaterMode
                            ? 'lg:col-span-2 z-30 relative'
                            : isShortLandscape
                            ? 'static relative z-30'
                            : 'yt-watch-sticky-player max-md:sticky md:static z-30 transition-shadow duration-300'
                          : 'w-full h-full pointer-events-none'
                      }
                    >
                      <YouTubeCustomPlayer
                        lang={lang}
                        videoId={activeVideoId}
                        title={media?.title || 'YouTube Video'}
                        author={media?.author}
                        posterUrl={media?.maxResThumbnail || media?.thumbnail}
                        fallbackDuration={media?.duration || 0}
                        initialStartSeconds={resumeStartSec}
                        isLive={isCurrentLive}
                        hasNextVideo={playlistQueue.items.length > 0 || upNextList.length > 0}
                        onPlayNext={handlePlayNextFromQueueOrUpNext}
                        theaterMode={theaterMode}
                        onToggleTheater={() => setTheaterMode((v) => !v)}
                        autoplayNext={autoplayNext}
                        compactLandscape={isShortLandscape}
                        isMiniPlayer={activeView !== 'watch'}
                        onMinimize={handleMinimizeToMiniPlayer}
                        onExpandFromMini={handleExpandFromMiniPlayer}
                        onCloseMini={handleCloseMiniPlayer}
                        showToast={showToast}
                        hifiDspEnabled={false}
                        ytMusicAudioEnabled={false}
                        unlockHiFiAudioRef={unlockHiFiAudioRef}
                        seekToRef={playerSeekRef}
                        currentTimeRef={playerCurrentTimeRef}
                        playerCommandsRef={playerCommandsRef}
                        bassDb={adaptiveAudio.bassDb}
                        midDb={adaptiveAudio.midDb}
                        presenceDb={adaptiveAudio.presenceDb}
                        trebleDb={adaptiveAudio.trebleDb}
                        preampDb={adaptiveAudio.preampDb}
                        compressorOn={adaptiveAudio.compressorOn}
                        selectedQuality={effectivePlaybackPolicy.resolvedQualityId}
                        bitDepth32Enabled={bitDepth32Enabled}
                        autoPipOnLeave={autoPipOnLeave}
                        triggerSystemPipRef={triggerSystemPipRef}
                        triggerSlowMinimizeRef={triggerSlowMinimizeRef}
                        onAvailableQualitiesChange={handleAvailableQualitiesChange}
                        onPlaybackActiveChange={setIsPlayerPlaying}
                        onProgressReport={handlePlayerProgressReport}
                      />
                    </div>

                    {/* Below-Player Column (Grouped cleanly in Col 1 during Theater Mode; max-md:contents preserves sticky player on mobile) */}
                    {activeView === 'watch' && (
                      <div
                        className={
                          theaterMode
                            ? 'lg:col-start-1 min-w-0 flex flex-col gap-3'
                            : 'max-md:contents md:flex md:flex-col md:gap-3 min-w-0'
                        }
                      >
                    {/* MOBILE BELOW-PLAYER DOCKED SHEETS (Never Covers Video — Matches Screenshots 2 & 4!) */}
                    {isMobileViewport && showVideoDetails && media && (
                      renderVideoDetailsPanel('mobile')
                    )}

                    {activeView === 'watch' && isMobileViewport && showShareSheet && media && (
                      <YouTubeShareSheet
                        lang={lang}
                        videoId={activeVideoId}
                        title={media.title}
                        currentTimeSec={shareSnapshotSec}
                        isLive={isCurrentLive}
                        isInWatchLater={isCurrentInWatchLater}
                        onToggleWatchLater={handleToggleWatchLaterCurrent}
                        onDownloadMp3={onSwitchToDownloadMp3}
                        onClose={() => setShowShareSheet(false)}
                        showToast={showToast}
                        inlineMobile={true}
                      />
                    )}

                    {activeView === 'watch' &&
                      isMobileViewport &&
                      mobileQueueOpen &&
                      playlistQueue.items.length > 0 && (
                        <YouTubeQueuePanel
                          lang={lang}
                          mode="mobile-sheet"
                          queue={playlistQueue}
                          expanded={true}
                          isLikedCurrent={isCurrentLiked}
                          isDislikedCurrent={isCurrentDisliked}
                          isVideoInWatchLater={account.isVideoInWatchLater}
                          onClose={() => setMobileQueueOpen(false)}
                          onSelectTrack={handleSelectQueueTrack}
                          onRemoveTrack={handleRemoveQueueTrack}
                          onReorderTrack={handleReorderQueueTrack}
                          onPlayNextTrack={handlePlayNextInQueue}
                          onToggleLoop={handleToggleQueueLoop}
                          onToggleShuffle={handleToggleQueueShuffle}
                          onClearQueue={handleClearQueue}
                          onSaveQueueToWatchLater={handleSaveQueueToWatchLater}
                          onSaveQueueToMusicPlaylist={() =>
                            setSaveMusicPlaylistReq({
                              mode: 'batch',
                              tracks: playlistQueue.items.map((item) => toSavedMusicTrack(item)),
                              suggestedName: playlistQueue.title || undefined,
                            })
                          }
                          onSaveTrackToMusicPlaylist={(item) =>
                            setSaveMusicPlaylistReq({
                              mode: 'single',
                              tracks: [toSavedMusicTrack(item)],
                            })
                          }
                          onToggleWatchLaterTrack={(item) =>
                            void account.toggleWatchLater({
                              id: item.id,
                              title: item.title,
                              author: item.author,
                              authorAvatar: item.authorAvatar,
                              cover: item.cover,
                              url: item.url,
                              duration: item.duration,
                            })
                          }
                          onToggleLikeCurrent={handleToggleLikeCurrent}
                          onToggleDislikeCurrent={handleToggleDislikeCurrent}
                        />
                      )}

                    {activeView === 'watch' && isMobileViewport && mobileCommentsOpen && (
                      <SwipeableBottomSheet
                        enabled={true}
                        onClose={() => setMobileCommentsOpen(false)}
                        testId="yt-mobile-comments-panel"
                        className={`w-full yt-liquid-glass-sheet yt-sheet-rise rounded-t-[18px] -mt-px flex flex-col overflow-hidden ${
                          isShortLandscape
                            ? 'min-h-[340px] max-h-[75dvh]'
                            : 'h-[calc(100dvh-44px-56.25vw)] min-h-[340px]'
                        }`}
                      >
                        {(swipe) => (
                          <>
                            {/* Authentic YouTube Drag Handle — Swipe Down to Close */}
                            <SheetDragHandleBar
                              dragHandleProps={swipe.dragHandleProps}
                              isDragging={swipe.isDragging}
                              testId="yt-mobile-comments-drag-handle"
                              className="pt-2.5 pb-1"
                              barClassName="w-10 h-1 rounded-full bg-white/35"
                            />
                            <div
                              {...swipe.dragHeaderProps}
                              className="px-4 pt-1 pb-2.5 border-b border-white/[0.09] flex items-center justify-between gap-2 shrink-0 touch-none select-none"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <h2 className="text-[16px] font-bold text-white truncate">
                                  {mobileCommentsTab === 'liveChat' && teaserMode.hasLiveChat
                                    ? teaserMode.liveChatTitle
                                    : teaserMode.commentsTitle}
                                </h2>
                                {commentCountByVideoId[activeVideoId] &&
                                  mobileCommentsTab === 'comments' && (
                                    <span className="text-sm font-num text-white/60 tabular-nums">
                                      <AnimatedMetricText
                                        value={commentCountByVideoId[activeVideoId]}
                                        delayMs={80}
                                        durationMs={480}
                                      />
                                    </span>
                                  )}
                              </div>
                              <button
                                type="button"
                                data-testid="yt-close-mobile-comments-btn"
                                onClick={() => setMobileCommentsOpen(false)}
                                aria-label={isVi ? 'Đóng bình luận' : 'Close comments'}
                                className="w-8 h-8 rounded-full hover:bg-white/12 text-white/80 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                            <div className="flex-1 min-h-0 flex flex-col">
                              <YouTubeCommentsSection
                                lang={lang}
                                videoId={activeVideoId}
                                isLive={isCurrentLive}
                                hasLiveChatReplay={hasLiveChatReplay}
                                forcedTab={teaserMode.hasLiveChat ? mobileCommentsTab : 'comments'}
                                onTabChange={(nextTab) => {
                                  setMobileCommentsTab(nextTab);
                                  if (teaserMode.showDots) {
                                    setTeaserDotIndex(nextTab === 'liveChat' ? 1 : 0);
                                  }
                                }}
                                getPlaybackTimeSec={getPlayerPlaybackTimeSec}
                                defaultExpanded={true}
                                compactMode={true}
                                commentCountHint={commentCountByVideoId[activeVideoId]}
                                user={account.user}
                                onRequestSignIn={() => setShowAuthModal(true)}
                                showToast={showToast}
                                onCommentsSnapshot={handleCommentsSnapshot}
                              />
                            </div>
                          </>
                        )}
                      </SwipeableBottomSheet>
                    )}

                    {/* STREAMLINED YOUTUBE AMBIENT GLASS VIDEO INFO, CHANNEL + ACTIONS & COMMENTS TEASER */}
                    {activeView === 'watch' && media && !mobileSheetActive && (() => {
                      const mobileMeta = buildMobileWatchMetaTokens({
                        handle: resolvedHandle || media.author,
                        likesLabel:
                          displayLikes > 0
                            ? `${formatCompactViStat(displayLikes, isVi)} ${
                                isVi ? 'lượt thích' : 'likes'
                              }`
                            : '',
                        viewsLabel: shortViewsLabel,
                        publishLabel,
                      });
                      const teaserList = commentPreviewsByVideoId[activeVideoId] || [];
                      const activeTeaser = teaserList[0] || null;
                      const showingLiveSlide = teaserMode.showDots && teaserDotIndex === 1;

                      return (
                      <div className="max-md:bg-gradient-to-b max-md:from-black max-md:from-[24px] max-md:to-[#0f0f0f] max-md:to-[24px] md:contents">
                      <div
                        data-testid="yt-mobile-watch-info-card"
                        className="relative max-md:rounded-t-[18px] max-md:overflow-hidden max-md:bg-[#0f0f0f] max-md:px-3.5 max-md:pt-3 max-md:pb-3.5 md:px-0 md:pt-0 md:pb-0 space-y-3 min-w-0"
                      >
                        {/* Mobile Clipped Ambient Glow Inside Rounded Video Info Card (Matches Thumbnail Colors with Clean Curved Top Corners & Zero Border!) */}
                        {ambientModeEnabled && activeAmbientThumb && (
                          <div
                            aria-hidden="true"
                            className="md:hidden pointer-events-none absolute inset-0 overflow-hidden z-0 select-none"
                          >
                            <img
                              src={activeAmbientThumb}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-full h-[220px] object-cover scale-[1.85] blur-[48px] saturate-[1.8] brightness-[0.68] opacity-[0.62]"
                            />
                            <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-[#0f0f0f]/68 to-[#0f0f0f]" />
                          </div>
                        )}

                        <div className="relative z-10 space-y-3 min-w-0">
                        {/* Line 1 & 2: Clickable Title & Authentic Single-Line Metadata Row (...thêm) */}
                        <button
                          type="button"
                          data-testid="yt-open-video-details-btn"
                          onClick={() => {
                            setDetailsDescExpanded(false);
                            setDetailsSearchQuery('');
                            setShowShareSheet(false);
                            setMobileCommentsOpen(false);
                            setShowVideoDetails(true);
                          }}
                          className="block w-full text-left group cursor-pointer rounded-lg py-0.5 transition"
                        >
                          <h1 className="text-[18px] sm:text-[21px] font-bold text-white leading-[1.32] tracking-[-0.02em] text-wrap break-words line-clamp-2 sm:line-clamp-none">
                            {media.title}
                          </h1>

                          {/* Subtle Editorial Vietnamese Dubbing Indicator when watching MLA / VN-dubbed foreign videos */}
                          {(() => {
                            const watchDubInfo = !isCurrentLive
                              ? detectVietnameseDubInfo({
                                  title: media.title,
                                  author: media.author,
                                  authorHandle: resolvedHandle,
                                })
                              : null;
                            if (!watchDubInfo) return null;
                            return (
                              <div
                                data-testid="yt-watch-vn-dub-indicator"
                                title={isVi ? watchDubInfo.hintVi : watchDubInfo.hintEn}
                                className="mt-1.5 inline-flex items-center gap-1.5 text-[11.5px] text-zinc-300 leading-snug"
                              >
                                <Languages className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                <span className="font-mono text-[11px] font-medium text-zinc-200">
                                  {isVi ? watchDubInfo.labelVi : watchDubInfo.labelEn}
                                </span>
                                <span className="text-zinc-500">·</span>
                                <span className="text-zinc-400">
                                  {isVi ? 'Âm thanh tiếng Việt' : 'Vietnamese audio track'}
                                </span>
                              </div>
                            );
                          })()}

                          {/* Mobile Single-Line YouTube Metadata Bar with True Alpha-Masked Fade into "thêm" */}
                          <div className="mt-1.5 sm:hidden flex items-center gap-1 text-[12.5px] leading-tight tabular-nums">
                            <div
                              className="flex-1 min-w-0 flex items-center gap-x-2 whitespace-nowrap overflow-hidden text-white/70 [mask-image:linear-gradient(to_right,black_82%,transparent_100%)]"
                            >
                              {isCurrentLive && (
                                <span className="px-1.5 py-0.5 rounded bg-red-600/90 text-[10px] font-mono font-bold text-white inline-flex items-center gap-1 shrink-0">
                                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                                  <span>{isVi ? 'TRỰC TIẾP' : 'LIVE'}</span>
                                </span>
                              )}
                              {mobileMeta.handle && (
                                <span className="text-white/95 font-medium shrink-0">
                                  {mobileMeta.handle}
                                </span>
                              )}
                              {mobileMeta.secondaryTokens.map((tok, idx) => (
                                <span key={idx} className="shrink-0">
                                  {tok}
                                </span>
                              ))}
                            </div>
                            <span className="shrink-0 pl-0.5 text-white font-semibold group-hover:underline">
                              {isVi ? 'thêm' : 'more'}
                            </span>
                          </div>
                        </button>

                        {/* Line 3: Responsive YouTube Channel + Actions Row (Single horizontal line on mobile & desktop 1280px+) */}
                        <div
                          data-testid="yt-watch-channel-actions-row"
                          className="flex flex-nowrap sm:flex-wrap lg:flex-nowrap items-center justify-between gap-x-2 sm:gap-x-3 gap-y-2 pb-1"
                        >
                          {/* Left: Channel Avatar + Name (sm+) + Subscribe Pill */}
                          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink">
                            <button
                              type="button"
                              data-testid="yt-watch-channel-link"
                              onClick={() =>
                                handleBrowseChannel({
                                  id: resolvedChannelId,
                                  handle: resolvedHandle,
                                  name: media.author,
                                  avatar: resolvedAvatar,
                                })
                              }
                              aria-label={media.author}
                              className="flex items-center gap-2.5 text-left cursor-pointer group min-w-0 shrink"
                            >
                              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/10 flex items-center justify-center font-bold text-sm text-white shrink-0 overflow-hidden">
                                {resolvedAvatar ? (
                                  <img
                                    src={normalizeYouTubeAvatarUrl(resolvedAvatar)}
                                    alt={media.author}
                                    className="w-full h-full object-cover"
                                    referrerPolicy="no-referrer"
                                  />
                                ) : (
                                  media.author.slice(0, 1).toUpperCase()
                                )}
                              </div>
                              <div className="hidden sm:block min-w-0 max-w-[180px] md:max-w-[220px] xl:max-w-[280px]">
                                <div className="text-sm font-semibold text-white group-hover:text-red-400 flex items-center gap-1.5 truncate transition">
                                  <span className="truncate">{media.author}</span>
                                  <CheckCircle2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                </div>
                                {activeVideoDetails?.subscriberText ? (
                                  <div className="text-xs text-zinc-400 truncate tabular-nums">
                                    {activeVideoDetails.subscriberText}
                                  </div>
                                ) : (
                                  <div className="text-xs text-zinc-400 truncate tabular-nums">
                                    {shortViewsLabel || 'YouTube'}
                                  </div>
                                )}
                              </div>
                            </button>

                            <button
                              type="button"
                              data-testid="yt-watch-subscribe-btn"
                              onClick={() => {
                                if (!isCurrentChannelSubscribed) {
                                  pulseIcon(`sub-${media.author}`);
                                }
                                void account.toggleSubscribeChannel({
                                  name: media.author,
                                  handle: resolvedHandle,
                                  avatar: resolvedAvatar,
                                  verified: true,
                                });
                              }}
                              className={`h-9 rounded-full text-[13px] font-semibold flex items-center gap-1.5 transition-all duration-200 active:scale-95 cursor-pointer shrink-0 whitespace-nowrap ${
                                isCurrentChannelSubscribed
                                  ? 'px-3 sm:px-3.5 bg-white/[0.12] hover:bg-white/[0.18] backdrop-blur-md text-white border border-white/[0.16]'
                                  : 'px-3.5 sm:px-4 bg-white hover:bg-zinc-200 text-zinc-950 shadow-xs'
                              }`}
                            >
                              {isCurrentChannelSubscribed ? (
                                <>
                                  <AnimatedActionIcon
                                    kind="subscribe"
                                    active={isCurrentChannelSubscribed}
                                    pulseKey={iconPulses[`sub-${media.author}`] || 0}
                                    tone="light"
                                  >
                                    <BellRing className="w-4 h-4 text-white" />
                                  </AnimatedActionIcon>
                                  <span className="hidden sm:inline">
                                    {isVi ? 'Đã đăng ký' : 'Subscribed'}
                                  </span>
                                  <ChevronDown className="w-3.5 h-3.5 text-white/75" />
                                </>
                              ) : (
                                <span>{isVi ? 'Đăng ký' : 'Subscribe'}</span>
                              )}
                            </button>
                          </div>

                          {/* Right (Mobile < sm): Clean Single-Row Borderless YouTube Icons aligned with Avatar + Subscribe */}
                          <div
                            data-testid="yt-watch-mobile-action-icons"
                            className="flex sm:hidden items-center gap-0.5 shrink-0"
                          >
                            <button
                              type="button"
                              data-testid="yt-watch-like-btn"
                              onClick={handleToggleLikeCurrent}
                              aria-label={isVi ? 'Thích video' : 'Like video'}
                              aria-pressed={isCurrentLiked}
                              className="w-8 h-8 min-[380px]:w-9 min-[380px]:h-9 rounded-full hover:bg-white/[0.1] active:scale-92 text-white flex items-center justify-center transition cursor-pointer"
                            >
                              <AnimatedActionIcon kind="like" active={isCurrentLiked} tone="crimson">
                                <ThumbsUp
                                  className={`w-[19px] h-[19px] min-[380px]:w-[20px] min-[380px]:h-[20px] transition-colors duration-200 ${
                                    isCurrentLiked ? 'fill-white text-white' : 'text-white/95'
                                  }`}
                                  strokeWidth={1.9}
                                />
                              </AnimatedActionIcon>
                            </button>

                            <button
                              type="button"
                              data-testid="yt-watch-dislike-btn"
                              onClick={handleToggleDislikeCurrent}
                              aria-label={isVi ? 'Không thích video' : 'Dislike video'}
                              aria-pressed={isCurrentDisliked}
                              className="w-8 h-8 min-[380px]:w-9 min-[380px]:h-9 rounded-full hover:bg-white/[0.1] active:scale-92 text-white flex items-center justify-center transition cursor-pointer"
                            >
                              <AnimatedActionIcon kind="dislike" active={isCurrentDisliked}>
                                <ThumbsDown
                                  className={`w-[19px] h-[19px] min-[380px]:w-[20px] min-[380px]:h-[20px] transition-colors duration-200 ${
                                    isCurrentDisliked ? 'fill-white text-white' : 'text-white/95'
                                  }`}
                                  strokeWidth={1.9}
                                />
                              </AnimatedActionIcon>
                            </button>

                            <button
                              type="button"
                              data-testid="yt-watch-share-btn"
                              onClick={() => {
                                pulseIcon('share');
                                handleOpenShareSheet();
                              }}
                              aria-label={isVi ? 'Chia sẻ video' : 'Share video'}
                              className="w-8 h-8 min-[380px]:w-9 min-[380px]:h-9 rounded-full hover:bg-white/[0.1] active:scale-92 text-white flex items-center justify-center transition cursor-pointer"
                            >
                              <AnimatedActionIcon kind="share" pulseKey={iconPulses.share}>
                                <svg
                                  viewBox="0 0 24 24"
                                  className="w-[20px] h-[20px] min-[380px]:w-[21px] min-[380px]:h-[21px]"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.9"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                >
                                  <path d="M14 5l7 7-7 7v-4.5C8.5 14.5 5 16.2 3 19.5c1-5.2 4.4-9.5 11-10.2V5z" />
                                </svg>
                              </AnimatedActionIcon>
                            </button>

                            <button
                              type="button"
                              data-testid="yt-watch-ambient-btn-mobile"
                              onClick={handleToggleAmbientMode}
                              aria-label={
                                ambientModeEnabled
                                  ? isVi
                                    ? 'Tắt hiệu ứng môi trường xung quanh'
                                    : 'Turn off Ambient mode'
                                  : isVi
                                  ? 'Bật hiệu ứng môi trường xung quanh'
                                  : 'Turn on Ambient mode'
                              }
                              aria-pressed={ambientModeEnabled}
                              title={
                                ambientModeEnabled
                                  ? isVi
                                    ? 'Hiệu ứng môi trường xung quanh: Đang bật'
                                    : 'Ambient mode: On'
                                  : isVi
                                  ? 'Hiệu ứng môi trường xung quanh: Đang tắt'
                                  : 'Ambient mode: Off'
                              }
                              className={`w-8 h-8 min-[380px]:w-9 min-[380px]:h-9 rounded-full active:scale-92 flex items-center justify-center transition-all duration-200 cursor-pointer ${
                                ambientModeEnabled
                                  ? 'bg-white text-zinc-950 shadow-[0_0_16px_rgba(255,255,255,0.22)]'
                                  : 'hover:bg-white/[0.1] text-white/80'
                              }`}
                            >
                              <AnimatedActionIcon
                                kind="ambient"
                                active={ambientModeEnabled}
                                tone="amber"
                              >
                                <SunMedium
                                  className={`w-[18px] h-[18px] min-[380px]:w-[19px] min-[380px]:h-[19px] transition-opacity duration-200 ${
                                    ambientModeEnabled ? 'opacity-100' : 'opacity-80'
                                  }`}
                                  strokeWidth={2}
                                />
                              </AnimatedActionIcon>
                            </button>

                            {/* Mobile More Popover (••• — Portal-rendered so never clipped!) */}
                            <div ref={moreMenuRef} className="relative">
                              <button
                                type="button"
                                data-testid="yt-watch-more-btn"
                                aria-haspopup="menu"
                                aria-expanded={showMoreMenu}
                                onClick={() => {
                                  pulseIcon('more');
                                  setShowMoreMenu((v) => !v);
                                }}
                                aria-label={isVi ? 'Thêm tùy chọn' : 'More actions'}
                                className="w-8 h-8 min-[380px]:w-9 min-[380px]:h-9 rounded-full hover:bg-white/[0.1] active:scale-92 text-white flex items-center justify-center transition cursor-pointer"
                              >
                                <AnimatedActionIcon kind="more" pulseKey={iconPulses.more}>
                                  <MoreHorizontal className="w-[19px] h-[19px] min-[380px]:w-[20px] min-[380px]:h-[20px]" strokeWidth={2} />
                                </AnimatedActionIcon>
                              </button>

                              <YouTubeFloatingMenu
                                open={showMoreMenu}
                                anchorEl={moreMenuRef.current}
                                onClose={() => setShowMoreMenu(false)}
                                testId="yt-watch-more-popover"
                                ariaLabel={isVi ? 'Thêm tùy chọn' : 'More actions'}
                                className="w-60 rounded-2xl yt-liquid-glass-popover overflow-hidden py-1.5 text-xs"
                              >
                                <button
                                  type="button"
                                  data-testid="yt-mobile-ambient-toggle"
                                  onClick={() => {
                                    setShowMoreMenu(false);
                                    handleToggleAmbientMode();
                                  }}
                                  className="w-full px-3.5 py-2.5 hover:bg-white/[0.08] text-white flex items-center justify-between gap-2.5 text-left cursor-pointer"
                                >
                                  <span className="flex items-center gap-2.5 min-w-0">
                                    <SunMedium className="w-4 h-4 text-zinc-300 shrink-0" />
                                    <span className="truncate">
                                      {isVi ? 'Môi trường xung quanh' : 'Ambient mode'}
                                    </span>
                                  </span>
                                  <span
                                    className={`text-[11px] font-mono shrink-0 ${
                                      ambientModeEnabled ? 'text-white font-semibold' : 'text-zinc-400'
                                    }`}
                                  >
                                    {ambientModeEnabled
                                      ? isVi
                                        ? 'Bật'
                                        : 'On'
                                      : isVi
                                      ? 'Tắt'
                                      : 'Off'}
                                  </span>
                                </button>

                                {activeVideoId && (
                                  <button
                                    type="button"
                                    data-testid="yt-watch-save-music-playlist-btn"
                                    onClick={() => {
                                      setShowMoreMenu(false);
                                      setSaveMusicPlaylistReq({
                                        mode: 'single',
                                        tracks: [
                                          toSavedMusicTrack({
                                            id: activeVideoId,
                                            title: media?.title || 'YouTube Track',
                                            author: media?.author || 'YouTube Music',
                                            cover:
                                              media?.thumbnail ||
                                              media?.maxResThumbnail ||
                                              `https://i.ytimg.com/vi/${activeVideoId}/hq720.jpg`,
                                            url:
                                              media?.sourceUrl ||
                                              `https://www.youtube.com/watch?v=${activeVideoId}`,
                                            duration: media?.duration || 0,
                                          }),
                                        ],
                                      });
                                    }}
                                    className="w-full px-3.5 py-2.5 hover:bg-white/[0.08] text-white flex items-center gap-2.5 text-left cursor-pointer"
                                  >
                                    <BookmarkPlus className="w-4 h-4 text-zinc-300" />
                                    <span>
                                      {isVi
                                        ? 'Lưu vào danh sách nhạc'
                                        : 'Save to music playlist'}
                                    </span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowMoreMenu(false);
                                    handleToggleWatchLaterCurrent();
                                  }}
                                  className="w-full px-3.5 py-2.5 hover:bg-white/[0.08] text-white flex items-center gap-2.5 text-left cursor-pointer"
                                >
                                  <Clock className="w-4 h-4 text-zinc-300" />
                                  <span>
                                    {isCurrentInWatchLater
                                      ? isVi
                                        ? 'Đã lưu trong Xem sau'
                                        : 'Saved in Watch later'
                                      : isVi
                                      ? 'Lưu vào Xem sau'
                                      : 'Save to Watch later'}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowMoreMenu(false);
                                    onSwitchToDownloadMp3();
                                  }}
                                  className="w-full px-3.5 py-2.5 hover:bg-white/[0.08] text-white flex items-center gap-2.5 text-left cursor-pointer"
                                >
                                  <Download className="w-4 h-4 text-red-400" />
                                  <span>{isVi ? 'Tải MP3 / Video' : 'Download MP3 / Video'}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowMoreMenu(false);
                                    const sec = Math.max(
                                      0,
                                      Math.floor(playerCurrentTimeRef.current || 0)
                                    );
                                    const url = buildYouTubeShareUrl(
                                      activeVideoId,
                                      sec > 0 && !isCurrentLive,
                                      sec
                                    );
                                    void copyToClipboard(url).then((ok) => {
                                      if (ok) {
                                        showToast(
                                          sec > 0 && !isCurrentLive
                                            ? isVi
                                              ? `Đã sao chép link tại ${formatPlayerTimecode(sec)}`
                                              : `Copied link at ${formatPlayerTimecode(sec)}`
                                            : isVi
                                            ? 'Đã sao chép liên kết video!'
                                            : 'Copied video link!'
                                        );
                                      }
                                    });
                                  }}
                                  className="w-full px-3.5 py-2.5 hover:bg-white/[0.08] text-white flex items-center gap-2.5 text-left cursor-pointer"
                                >
                                  <Link2 className="w-4 h-4 text-zinc-300" />
                                  <span>
                                    {isVi
                                      ? 'Sao chép link tại mốc hiện tại'
                                      : 'Copy link at current time'}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowMoreMenu(false);
                                    if (triggerSlowMinimizeRef.current) {
                                      triggerSlowMinimizeRef.current();
                                    } else {
                                      handleMinimizeToMiniPlayer();
                                    }
                                  }}
                                  className="w-full px-3.5 py-2.5 hover:bg-white/[0.08] text-white flex items-center gap-2.5 text-left cursor-pointer"
                                >
                                  <PictureInPicture2 className="w-4 h-4 text-zinc-300" />
                                  <span>{isVi ? 'Thu nhỏ ô video trong app' : 'Minimize to MiniPlayer'}</span>
                                </button>

                                <button
                                  type="button"
                                  data-testid="yt-watch-open-queue-menu-btn"
                                  onClick={() => {
                                    setShowMoreMenu(false);
                                    if (playlistQueue.items.length === 0) {
                                      const cur = currentMediaAsQueueTrack();
                                      const seedTracks: QueueTrackItem[] = [
                                        ...(cur ? [cur] : []),
                                        ...upNextList.slice(0, 12).map((u) => toQueueTrack(u)),
                                      ];
                                      if (seedTracks.length > 0) {
                                        setPlaylistQueue(
                                          createQueueSession({
                                            title: isVi ? 'Danh sách chờ' : 'Up next queue',
                                            subtitle: media?.author || 'OmniTube',
                                            items: seedTracks,
                                            startIndex: 0,
                                          })
                                        );
                                      }
                                    }
                                    if (isMobileViewport) {
                                      setShowVideoDetails(false);
                                      setShowShareSheet(false);
                                      setMobileCommentsOpen(false);
                                      setMobileQueueOpen(true);
                                    } else {
                                      setDesktopQueueExpanded(true);
                                    }
                                  }}
                                  className="w-full px-3.5 py-2.5 hover:bg-white/[0.08] text-white flex items-center gap-2.5 text-left cursor-pointer"
                                >
                                  <ListVideo className="w-4 h-4 text-zinc-300" />
                                  <span>
                                    {playlistQueue.items.length > 0
                                      ? isVi
                                        ? `Mở danh sách chờ (${playlistQueue.items.length})`
                                        : `Open queue (${playlistQueue.items.length})`
                                      : isVi
                                      ? 'Mở danh sách chờ tiếp theo'
                                      : 'Open Up Next queue'}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  data-testid="yt-watch-system-pip-btn"
                                  onClick={() => {
                                    setShowMoreMenu(false);
                                    void triggerSystemPipRef.current?.();
                                  }}
                                  className="w-full px-3.5 py-2.5 hover:bg-white/[0.08] text-white flex items-center gap-2.5 text-left cursor-pointer"
                                >
                                  <PictureInPicture2 className="w-4 h-4 text-sky-400" />
                                  <span>
                                    {isVi
                                      ? 'Cửa sổ nổi ngoài web (PiP)'
                                      : 'Floating PiP outside web'}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowMoreMenu(false);
                                    handleBrowseChannel({
                                      id: resolvedChannelId,
                                      handle: resolvedHandle,
                                      name: media.author,
                                      avatar: resolvedAvatar,
                                    });
                                  }}
                                  className="w-full px-3.5 py-2.5 hover:bg-white/[0.08] text-white flex items-center gap-2.5 text-left cursor-pointer"
                                >
                                  <Users className="w-4 h-4 text-zinc-300" />
                                  <span>{isVi ? 'Xem trang kênh' : 'Visit channel'}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowMoreMenu(false);
                                    setShowOmniSettingsModal(true);
                                  }}
                                  className="w-full px-3.5 py-2.5 hover:bg-white/[0.08] text-white flex items-center gap-2.5 text-left cursor-pointer border-t border-white/[0.08]"
                                >
                                  <Settings className="w-4 h-4 text-zinc-300" />
                                  <span>{isVi ? 'Cài đặt phát & PiP' : 'Playback & PiP Settings'}</span>
                                </button>
                              </YouTubeFloatingMenu>
                            </div>
                          </div>

                          {/* Right (Desktop / Tablet sm+): Refined Obsidian Action Pill Bar (Guaranteed Single-Row Balance at 1280px+!) */}
                          <div className="hidden sm:flex items-center gap-1.5 shrink-0 flex-wrap lg:flex-nowrap justify-end">

                            {/* Segmented Like | Dislike Crisp Obsidian Pill (overflow-visible so celebratory Like spark burst radiates cleanly!) */}
                            <div className="inline-flex items-center h-9 rounded-full bg-white/[0.08] border border-white/[0.08] shrink-0">
                              <button
                                type="button"
                                data-testid="yt-watch-like-btn-desktop"
                                onClick={handleToggleLikeCurrent}
                                aria-label={isVi ? 'Thích video' : 'Like video'}
                                aria-pressed={isCurrentLiked}
                                className={`h-full px-3 rounded-l-full flex items-center gap-1.5 text-xs font-semibold transition-colors duration-200 cursor-pointer ${
                                  isCurrentLiked
                                    ? 'bg-white text-zinc-950'
                                    : 'text-zinc-100 hover:bg-white/[0.1] hover:text-white'
                                }`}
                              >
                                <AnimatedActionIcon kind="like" active={isCurrentLiked} tone="crimson">
                                  <ThumbsUp
                                    className={`w-[15px] h-[15px] ${isCurrentLiked ? 'fill-zinc-950' : ''}`}
                                  />
                                </AnimatedActionIcon>
                                <span className="font-num tabular-nums">
                                  {formatRealLikeCount(resolvedLikes, isCurrentLiked, isVi)}
                                </span>
                              </button>
                              <span className="w-px h-4.5 bg-white/[0.14] shrink-0" />
                              <button
                                type="button"
                                data-testid="yt-watch-dislike-btn-desktop"
                                onClick={handleToggleDislikeCurrent}
                                aria-label={isVi ? 'Không thích video' : 'Dislike video'}
                                aria-pressed={isCurrentDisliked}
                                className={`h-full px-2.5 rounded-r-full flex items-center justify-center transition-colors duration-200 cursor-pointer ${
                                  isCurrentDisliked
                                    ? 'bg-zinc-200 text-zinc-950'
                                    : 'text-zinc-100 hover:bg-white/[0.1] hover:text-white'
                                }`}
                              >
                                <AnimatedActionIcon kind="dislike" active={isCurrentDisliked}>
                                  <ThumbsDown
                                    className={`w-[15px] h-[15px] ${isCurrentDisliked ? 'fill-zinc-950' : ''}`}
                                  />
                                </AnimatedActionIcon>
                              </button>
                            </div>

                            {/* Share Obsidian Pill */}
                            <button
                              type="button"
                              data-testid="yt-watch-share-btn-desktop"
                              onClick={() => {
                                pulseIcon('share');
                                handleOpenShareSheet();
                              }}
                              aria-label={isVi ? 'Chia sẻ video' : 'Share video'}
                              className="h-9 px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.08] text-zinc-100 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shrink-0 whitespace-nowrap"
                            >
                              <AnimatedActionIcon kind="share" pulseKey={iconPulses.share}>
                                <Share2 className="w-3.5 h-3.5" />
                              </AnimatedActionIcon>
                              <span>{isVi ? 'Chia sẻ' : 'Share'}</span>
                            </button>

                            {/* Instant Ambient Mode (Hiệu ứng môi trường xung quanh) Toggle */}
                            <button
                              type="button"
                              data-testid="yt-watch-ambient-btn"
                              onClick={handleToggleAmbientMode}
                              aria-pressed={ambientModeEnabled}
                              title={
                                ambientModeEnabled
                                  ? isVi
                                    ? 'Hiệu ứng môi trường xung quanh đang bật · Bấm để tắt'
                                    : 'Ambient mode is on · Click to turn off'
                                  : isVi
                                  ? 'Bật hiệu ứng môi trường xung quanh theo màu video'
                                  : 'Turn on cinematic Ambient mode'
                              }
                              className={`hidden md:inline-flex h-9 px-3 rounded-full text-xs font-semibold items-center gap-1.5 transition-all duration-200 cursor-pointer shrink-0 whitespace-nowrap border ${
                                ambientModeEnabled
                                  ? 'bg-white border-white text-zinc-950'
                                  : 'bg-white/[0.08] hover:bg-white/[0.14] border-white/[0.08] text-zinc-100 hover:text-white'
                              }`}
                            >
                              <AnimatedActionIcon
                                kind="ambient"
                                active={ambientModeEnabled}
                                tone="amber"
                              >
                                <SunMedium
                                  className={`w-3.5 h-3.5 shrink-0 transition-opacity duration-200 ${
                                    ambientModeEnabled ? 'opacity-100' : 'opacity-80'
                                  }`}
                                  strokeWidth={2.1}
                                />
                              </AnimatedActionIcon>
                              <span className="hidden xl:inline">{isVi ? 'Ánh sáng' : 'Ambient'}</span>
                            </button>

                            {/* Download MP3 (Refined Editorial Dark Pill with Subtle Crimson Icon) */}
                            <button
                              type="button"
                              onClick={() => {
                                pulseIcon('download');
                                onSwitchToDownloadMp3();
                              }}
                              title={isVi ? 'Tải MP3 / Video chất lượng cao' : 'Download MP3 / Video'}
                              className="hidden md:inline-flex h-9 px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.09] text-zinc-100 hover:text-white text-xs font-semibold items-center gap-1.5 transition cursor-pointer shrink-0 whitespace-nowrap"
                            >
                              <AnimatedActionIcon kind="download" pulseKey={iconPulses.download}>
                                <Download className="w-3.5 h-3.5 text-red-400" />
                              </AnimatedActionIcon>
                              <span>{isVi ? 'Tải MP3' : 'Download'}</span>
                            </button>

                            {/* Watch Later (Icon button below 2xl so Desktop 1440px fits cleanly on ONE single line!) */}
                            <button
                              type="button"
                              data-testid="yt-watch-later-btn"
                              onClick={handleToggleWatchLaterCurrent}
                              title={
                                isCurrentInWatchLater
                                  ? isVi
                                    ? 'Đã lưu trong Xem sau'
                                    : 'Saved in Watch later'
                                  : isVi
                                  ? 'Lưu vào Xem sau'
                                  : 'Save to Watch later'
                              }
                              aria-label={isVi ? 'Lưu vào Xem sau' : 'Save to Watch later'}
                              className={`hidden md:inline-flex h-9 w-9 2xl:w-auto 2xl:px-3 rounded-full text-xs font-semibold items-center justify-center gap-1.5 transition cursor-pointer shrink-0 whitespace-nowrap border ${
                                isCurrentInWatchLater
                                  ? 'bg-white border-white text-zinc-950'
                                  : 'bg-white/[0.08] hover:bg-white/[0.14] border-white/[0.08] text-zinc-100 hover:text-white'
                              }`}
                            >
                              <AnimatedActionIcon
                                kind="clock"
                                active={isCurrentInWatchLater}
                                tone="light"
                              >
                                <Clock className="w-4 h-4 2xl:w-3.5 2xl:h-3.5" />
                              </AnimatedActionIcon>
                              <span className="hidden 2xl:inline">
                                {isCurrentInWatchLater
                                  ? isVi
                                    ? 'Đã lưu'
                                    : 'Saved'
                                  : isVi
                                  ? 'Xem sau'
                                  : 'Watch later'}
                              </span>
                            </button>

                            {/* PiP (iPad md+ & Desktop) & Theater (lg+) & Keyboard Shortcuts (2xl+ or press ?) */}
                            <button
                              type="button"
                              data-testid="yt-watch-pip-btn"
                              onClick={() => {
                                pulseIcon('pip');
                                if (triggerSlowMinimizeRef.current) {
                                  triggerSlowMinimizeRef.current();
                                } else {
                                  handleMinimizeToMiniPlayer();
                                }
                              }}
                              title={isVi ? 'Trình phát thu nhỏ (I)' : 'MiniPlayer (I)'}
                              aria-label={isVi ? 'Thu nhỏ phát nền' : 'Minimize to MiniPlayer'}
                              className="hidden md:inline-flex w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.08] text-zinc-100 hover:text-white items-center justify-center transition cursor-pointer shrink-0"
                            >
                              <AnimatedActionIcon kind="pip" pulseKey={iconPulses.pip}>
                                <PictureInPicture2 className="w-4 h-4" />
                              </AnimatedActionIcon>
                            </button>
                            <button
                              type="button"
                              data-testid="yt-watch-theater-btn"
                              onClick={() => {
                                pulseIcon('theater');
                                setTheaterMode((v) => !v);
                              }}
                              title={isVi ? 'Chế độ rạp chiếu phim (T)' : 'Theater mode (T)'}
                              aria-label={isVi ? 'Chế độ rạp phim' : 'Theater mode'}
                              aria-pressed={theaterMode}
                              className={`hidden lg:inline-flex w-9 h-9 rounded-full items-center justify-center transition cursor-pointer shrink-0 border ${
                                theaterMode
                                  ? 'bg-white border-white text-zinc-950'
                                  : 'bg-white/[0.08] hover:bg-white/[0.14] border-white/[0.08] text-zinc-100 hover:text-white'
                              }`}
                            >
                              <AnimatedActionIcon
                                kind="theater"
                                active={theaterMode}
                                pulseKey={iconPulses.theater}
                              >
                                <RectangleHorizontal className="w-4 h-4" />
                              </AnimatedActionIcon>
                            </button>
                            <button
                              type="button"
                              data-testid="yt-shortcuts-help-btn"
                              onClick={() => {
                                pulseIcon('shortcuts');
                                setShowShortcutsModal(true);
                              }}
                              title={isVi ? 'Phím tắt bàn phím (?)' : 'Keyboard shortcuts (?)'}
                              aria-label={isVi ? 'Phím tắt bàn phím' : 'Keyboard shortcuts'}
                              className="hidden 2xl:inline-flex w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.08] text-zinc-200 hover:text-white items-center justify-center transition cursor-pointer shrink-0"
                            >
                              <AnimatedActionIcon kind="more" pulseKey={iconPulses.shortcuts}>
                                <Keyboard className="w-4 h-4" />
                              </AnimatedActionIcon>
                            </button>
                          </div>
                        </div>

                        {/* Authentic YouTube Web Full-Width Desktop Description Card (Matches YouTube Web Primary Column) */}
                        <div className="hidden sm:grid grid-cols-1 gap-3">
                          <button
                            type="button"
                            data-testid="yt-desktop-description-card"
                            onClick={() => {
                              setDetailsDescExpanded(false);
                              setDetailsSearchQuery('');
                              setShowShareSheet(false);
                              setShowVideoDetails((v) => !v);
                            }}
                            className="w-full text-left rounded-xl bg-white/[0.055] hover:bg-white/[0.09] border border-white/[0.07] px-4 py-3.5 transition cursor-pointer space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px] font-semibold text-white tabular-nums">
                              {isCurrentLive && (
                                <span className="px-1.5 py-0.5 rounded bg-red-600/90 text-[10px] font-mono font-bold text-white inline-flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                                  <span>{isVi ? 'TRỰC TIẾP' : 'LIVE'}</span>
                                </span>
                              )}
                              {shortViewsLabel && <span>{shortViewsLabel}</span>}
                              {publishLabel && <span>{publishLabel}</span>}
                              {resolvedHandle && <span className="text-zinc-300/80 font-medium">{resolvedHandle}</span>}
                              {activeVideoDetails?.chapters && activeVideoDetails.chapters.length > 0 && (
                                <span className="text-sky-300 font-medium truncate">
                                  • {activeVideoDetails.chapters.length} {isVi ? 'chương' : 'chapters'}
                                </span>
                              )}
                            </div>
                            <p className="text-[13px] text-zinc-200/85 leading-relaxed line-clamp-2 whitespace-pre-line">
                              {activeVideoDetails?.description
                                ? activeVideoDetails.description
                                : isVi
                                ? `Video từ ${media.author} — Nhấn để xem mô tả đầy đủ, mốc chương và tìm kiếm trong video.`
                                : `Video by ${media.author} — Click to view full description, chapters, and in-video search.`}
                            </p>
                            <div className="text-xs font-semibold text-white">
                              {showVideoDetails
                                ? isVi
                                  ? 'Ẩn chi tiết'
                                  : 'Hide details'
                                : isVi
                                ? '...xem thêm'
                                : '...more'}
                            </div>
                          </button>
                        </div>

                        {/* Line 4 (Mobile): Authentic YouTube Comments / Live Chat Teaser Card (2 dots ONLY on Live Streams & Live Chat Replay!) */}
                        {isMobileViewport && (
                          <div
                            role="button"
                            tabIndex={0}
                            data-testid="yt-mobile-comments-teaser"
                            data-teaser-slide={showingLiveSlide ? 'liveChat' : 'comments'}
                            data-has-dots={teaserMode.showDots ? 'true' : 'false'}
                            onClick={() => {
                              setShowVideoDetails(false);
                              setShowShareSheet(false);
                              setMobileCommentsTab(showingLiveSlide ? 'liveChat' : 'comments');
                              setMobileCommentsOpen(true);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setShowVideoDetails(false);
                                setShowShareSheet(false);
                                setMobileCommentsTab(showingLiveSlide ? 'liveChat' : 'comments');
                                setMobileCommentsOpen(true);
                              }
                            }}
                            onTouchStart={(e) => {
                              if (!teaserMode.showDots) return;
                              teaserTouchStartXRef.current = e.touches[0]?.clientX ?? null;
                            }}
                            onTouchEnd={(e) => {
                              if (!teaserMode.showDots || teaserTouchStartXRef.current === null) return;
                              const endX = e.changedTouches[0]?.clientX ?? teaserTouchStartXRef.current;
                              const dx = endX - teaserTouchStartXRef.current;
                              teaserTouchStartXRef.current = null;
                              if (Math.abs(dx) >= 34) {
                                setTeaserDotIndex((prev) => (dx < 0 ? 1 : 0));
                              }
                            }}
                            className="w-full rounded-2xl yt-liquid-glass active:scale-[0.99] px-3.5 py-3 text-left space-y-2.5 transition cursor-pointer select-none"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                {showingLiveSlide && isCurrentLive && (
                                  <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse shrink-0" />
                                )}
                                <span
                                  data-testid="yt-mobile-comments-teaser-title"
                                  className="text-[14px] font-bold text-white tracking-[-0.01em] truncate"
                                >
                                  {showingLiveSlide
                                    ? teaserMode.liveChatTitle
                                    : teaserMode.commentsTitle}
                                </span>
                                {!showingLiveSlide && commentCountByVideoId[activeVideoId] && (
                                  <span className="text-[13px] font-num text-white/60 tabular-nums shrink-0">
                                    {commentCountByVideoId[activeVideoId]}
                                  </span>
                                )}
                              </div>

                              {/* Authentic YouTube 2-Dot Switcher: STRICTLY rendered ONLY on Live Streams & Past Livestreams with Live Chat Replay */}
                              {teaserMode.showDots && (
                                <div
                                  data-testid="yt-comments-teaser-dots"
                                  className="flex items-center gap-1 shrink-0"
                                >
                                  <button
                                    type="button"
                                    data-testid="yt-teaser-dot-comments"
                                    aria-label={teaserMode.commentsTitle}
                                    aria-pressed={!showingLiveSlide}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setTeaserDotIndex(0);
                                    }}
                                    className="p-1.5 -m-1 rounded-full cursor-pointer flex items-center justify-center"
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full transition-colors ${
                                        !showingLiveSlide ? 'bg-white' : 'bg-white/35'
                                      }`}
                                    />
                                  </button>
                                  <button
                                    type="button"
                                    data-testid="yt-teaser-dot-live"
                                    aria-label={teaserMode.liveChatTitle}
                                    aria-pressed={showingLiveSlide}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setTeaserDotIndex(1);
                                    }}
                                    className="p-1.5 -m-1 rounded-full cursor-pointer flex items-center justify-center"
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full transition-colors ${
                                        showingLiveSlide ? 'bg-white' : 'bg-white/35'
                                      }`}
                                    />
                                  </button>
                                </div>
                              )}
                            </div>

                            {showingLiveSlide ? (
                              <div className="flex items-center gap-2.5">
                                <div className="w-7 h-7 rounded-full bg-white/[0.14] border border-white/15 overflow-hidden flex items-center justify-center text-[11px] font-bold text-white shrink-0">
                                  {activeLiveChatInfo?.sampleAvatar ? (
                                    <img
                                      src={activeLiveChatInfo.sampleAvatar}
                                      alt=""
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <Radio
                                      className={`w-3.5 h-3.5 ${
                                        isCurrentLive ? 'text-red-400' : 'text-zinc-200'
                                      }`}
                                    />
                                  )}
                                </div>
                                <p
                                  data-testid="yt-mobile-comments-teaser-text"
                                  className="text-[13px] text-white/92 leading-[1.38] line-clamp-2 flex-1 min-w-0"
                                >
                                  {activeLiveChatInfo?.sampleText ? (
                                    <>
                                      {activeLiveChatInfo.sampleAuthor && (
                                        <span className="font-semibold text-white/75 mr-1.5">
                                          {activeLiveChatInfo.sampleAuthor}
                                        </span>
                                      )}
                                      <span>{activeLiveChatInfo.sampleText}</span>
                                    </>
                                  ) : isCurrentLive ? (
                                    isVi
                                      ? 'Mở trò chuyện trực tiếp theo thời gian thực...'
                                      : 'Open real-time live chat...'
                                  ) : isVi ? (
                                    'Nhấn để xem lại tin nhắn trò chuyện trực tiếp của buổi phát này...'
                                  ) : (
                                    'Tap to view live chat replay from this stream...'
                                  )}
                                </p>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2.5">
                                <div className="w-7 h-7 rounded-full bg-white/[0.14] border border-white/15 overflow-hidden flex items-center justify-center text-[11px] font-bold text-white shrink-0">
                                  {activeTeaser?.authorAvatar ? (
                                    <img
                                      src={activeTeaser.authorAvatar}
                                      alt=""
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : activeTeaser ? (
                                    activeTeaser.author.replace(/^@/, '').slice(0, 1).toUpperCase()
                                  ) : account.user?.photoURL ? (
                                    <img
                                      src={account.user.photoURL}
                                      alt=""
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    (account.user?.displayName || 'B').slice(0, 1).toUpperCase()
                                  )}
                                </div>
                                <p
                                  data-testid="yt-mobile-comments-teaser-text"
                                  className="text-[13px] text-white/92 leading-[1.38] line-clamp-2 flex-1 min-w-0"
                                >
                                  {activeTeaser
                                    ? activeTeaser.text
                                    : isVi
                                    ? 'Thêm bình luận công khai...'
                                    : 'Add a public comment...'}
                                </p>
                              </div>
                            )}
                          </div>
                        )}
                        </div>
                      </div>
                      </div>
                      );
                    })()}

                    {/* Desktop & iPad Inline Comments (On Desktop >=1024px with Live Chat in Right Sidebar, keep left column focused on Comments!) */}
                    {activeView === 'watch' && activeVideoId && !isMobileViewport && (
                      <div className={theaterMode ? 'min-w-0' : 'min-w-0'}>
                        <YouTubeCommentsSection
                          lang={lang}
                          videoId={activeVideoId}
                          isLive={isCurrentLive}
                          hasLiveChatReplay={hasLiveChatReplay}
                          forcedTab={
                            isDesktopWide && (isCurrentLive || hasLiveChatReplay)
                              ? 'comments'
                              : undefined
                          }
                          hideTabSwitcher={Boolean(
                            isDesktopWide && (isCurrentLive || hasLiveChatReplay)
                          )}
                          getPlaybackTimeSec={getPlayerPlaybackTimeSec}
                          defaultExpanded={true}
                          commentCountHint={commentCountByVideoId[activeVideoId]}
                          user={account.user}
                          onRequestSignIn={() => setShowAuthModal(true)}
                          showToast={showToast}
                          onCommentsSnapshot={handleCommentsSnapshot}
                        />
                      </div>
                    )}
                      </div>
                    )}
                  </div>

                  {/* Right Sidebar (Desktop: Live Chat / Live Chat Replay Panel + Video Details + Wheel-Scrollable Up Next | iPad: Clean 2-Col Up Next | Mobile: Sticky Chips + Ambient Cards) */}
                  {activeView === 'watch' && !mobileSheetActive && (
                    <div
                      data-testid="yt-watch-right-column"
                      className={`min-w-0 space-y-3 relative z-10 ${
                        theaterMode ? 'lg:col-start-2 lg:row-start-2' : ''
                      } ${
                        ambientModeEnabled
                          ? 'lg:rounded-2xl lg:bg-[#0f0f0f]/76 lg:backdrop-blur-md lg:p-3 lg:border lg:border-white/[0.06]'
                          : ''
                      }`}
                    >
                      {/* Authentic YouTube Web Right-Sidebar Live Chat / Live Chat Replay Panel (Exact Match to Image 3!) */}
                      {isDesktopWide && (isCurrentLive || hasLiveChatReplay) && (
                        desktopLiveChatOpen ? (
                          <div
                            data-testid="yt-desktop-live-chat-panel"
                            className="rounded-xl bg-[#0f0f0f] border border-white/[0.1] overflow-hidden flex flex-col h-[500px] xl:h-[580px] 2xl:h-[640px]"
                          >
                            <div className="px-4 py-2.5 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0 bg-[#141416]">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${
                                    isCurrentLive ? 'bg-red-500 animate-pulse' : 'bg-emerald-400'
                                  }`}
                                />
                                <span className="text-sm font-semibold text-white truncate">
                                  {isCurrentLive
                                    ? isVi
                                      ? 'Trò chuyện trực tiếp'
                                      : 'Live chat'
                                    : isVi
                                    ? 'Phát lại các tin nhắn trò chuyện'
                                    : 'Live chat replay'}
                                </span>
                              </div>
                              <button
                                type="button"
                                data-testid="yt-desktop-live-chat-close"
                                onClick={() => setDesktopLiveChatOpen(false)}
                                aria-label={isVi ? 'Ẩn cuộc trò chuyện' : 'Hide chat'}
                                title={isVi ? 'Ẩn cuộc trò chuyện' : 'Hide chat'}
                                className="w-8 h-8 rounded-full hover:bg-white/[0.1] text-zinc-300 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                            <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
                              <YouTubeCommentsSection
                                lang={lang}
                                videoId={activeVideoId}
                                isLive={isCurrentLive}
                                hasLiveChatReplay={hasLiveChatReplay}
                                forcedTab="liveChat"
                                hideTabSwitcher={true}
                                compactMode={true}
                                getPlaybackTimeSec={getPlayerPlaybackTimeSec}
                                defaultExpanded={true}
                                user={account.user}
                                onRequestSignIn={() => setShowAuthModal(true)}
                                showToast={showToast}
                              />
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            data-testid="yt-desktop-live-chat-reopen"
                            onClick={() => setDesktopLiveChatOpen(true)}
                            className="w-full py-2 px-4 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-zinc-100 transition cursor-pointer flex items-center justify-center gap-2"
                          >
                            <Radio className="w-3.5 h-3.5 text-red-400" />
                            <span>
                              {isCurrentLive
                                ? isVi
                                  ? 'Hiện cuộc trò chuyện trực tiếp'
                                  : 'Show live chat'
                                : isVi
                                ? 'Hiện phát lại cuộc trò chuyện'
                                : 'Show chat replay'}
                            </span>
                          </button>
                        )
                      )}

                      {/* Desktop Non-Blocking Sidebar Video Details (Keeps Left Video 100% Visible & Playing!) */}
                      {!isMobileViewport && showVideoDetails && media && (
                        renderVideoDetailsPanel('desktop')
                      )}

                      {!isMobileViewport && playlistQueue.items.length > 0 && (
                        <YouTubeQueuePanel
                          lang={lang}
                          mode="desktop-card"
                          queue={playlistQueue}
                          expanded={desktopQueueExpanded}
                          isLikedCurrent={isCurrentLiked}
                          isDislikedCurrent={isCurrentDisliked}
                          isVideoInWatchLater={account.isVideoInWatchLater}
                          onToggleExpand={() => setDesktopQueueExpanded((v) => !v)}
                          onClose={handleClearQueue}
                          onSelectTrack={handleSelectQueueTrack}
                          onRemoveTrack={handleRemoveQueueTrack}
                          onReorderTrack={handleReorderQueueTrack}
                          onPlayNextTrack={handlePlayNextInQueue}
                          onToggleLoop={handleToggleQueueLoop}
                          onToggleShuffle={handleToggleQueueShuffle}
                          onClearQueue={handleClearQueue}
                          onSaveQueueToWatchLater={handleSaveQueueToWatchLater}
                          onSaveQueueToMusicPlaylist={() =>
                            setSaveMusicPlaylistReq({
                              mode: 'batch',
                              tracks: playlistQueue.items.map((item) => toSavedMusicTrack(item)),
                              suggestedName: playlistQueue.title || undefined,
                            })
                          }
                          onSaveTrackToMusicPlaylist={(item) =>
                            setSaveMusicPlaylistReq({
                              mode: 'single',
                              tracks: [toSavedMusicTrack(item)],
                            })
                          }
                          onToggleWatchLaterTrack={(item) =>
                            void account.toggleWatchLater({
                              id: item.id,
                              title: item.title,
                              author: item.author,
                              authorAvatar: item.authorAvatar,
                              cover: item.cover,
                              url: item.url,
                              duration: item.duration,
                            })
                          }
                          onToggleLikeCurrent={handleToggleLikeCurrent}
                          onToggleDislikeCurrent={handleToggleDislikeCurrent}
                        />
                      )}

                      {/* Up Next Filter Chips Bar: Mouse-Wheel Horizontal Scroll + Crisp < / > Scroll Chevrons (Matches Image 2 & Image 3!) */}
                      <div
                        data-testid="yt-upnext-filter-chips-bar"
                        data-docked={watchScrollDocked ? 'true' : 'false'}
                        className={`${
                          isShortLandscape
                            ? 'static px-3 py-2 bg-[#0f0f0f]'
                            : `max-md:sticky max-md:top-[calc(44px+56.25vw-1px)] md:static z-20 bg-[#0f0f0f] md:bg-transparent px-3 md:px-0 py-2.5 md:py-0 transition-shadow duration-300 ${
                                watchScrollDocked
                                  ? 'max-md:shadow-[0_10px_24px_rgba(0,0,0,0.65)]'
                                  : ''
                              }`
                        }`}
                      >
                        <div className="relative flex items-center">
                          {upNextChipEdges.canScrollLeft && (
                            <div className="hidden sm:flex items-center absolute left-0 top-0 bottom-0 z-10 pr-4 bg-gradient-to-r from-[#0f0f0f] via-[#0f0f0f]/92 to-transparent">
                              <button
                                type="button"
                                data-testid="yt-upnext-chips-scroll-left"
                                onClick={() =>
                                  upNextChipsRef.current?.scrollBy({
                                    left: -200,
                                    behavior: 'smooth',
                                  })
                                }
                                aria-label={isVi ? 'Cuộn trái bộ lọc' : 'Scroll filters left'}
                                className="w-7 h-7 rounded-full hover:bg-white/[0.14] text-zinc-200 hover:text-white flex items-center justify-center transition cursor-pointer"
                              >
                                <ChevronLeft className="w-4 h-4" />
                              </button>
                            </div>
                          )}

                          <div
                            ref={upNextChipsRef}
                            data-wheel-scroll-x="true"
                            data-testid="yt-upnext-filter-chips"
                            className="flex items-center gap-2 overflow-x-auto no-scrollbar w-full"
                          >
                            {(
                              [
                                { id: 'all' as const, label: isVi ? 'Tất cả' : 'All' },
                                {
                                  id: 'series' as const,
                                  label: isVi ? 'Trong loạt video' : 'In this series',
                                },
                                ...(media?.author
                                  ? [
                                      {
                                        id: 'channel' as const,
                                        label: isVi ? `Của ${media.author}` : `From ${media.author}`,
                                      },
                                    ]
                                  : []),
                                {
                                  id: 'related' as const,
                                  label: isVi ? 'Video có liên quan' : 'Related',
                                },
                                ...(hasLiveUpNext
                                  ? [{ id: 'live' as const, label: isVi ? 'Trực tiếp' : 'Live' }]
                                  : []),
                              ] as const
                            ).map((chip) => {
                              const active = upNextFilter === chip.id;
                              return (
                                <button
                                  key={chip.id}
                                  type="button"
                                  onClick={() => setUpNextFilter(chip.id)}
                                  className={`px-3 py-1.5 rounded-lg text-[13px] md:text-xs whitespace-nowrap transition-all duration-200 active:scale-[0.96] cursor-pointer shrink-0 ${
                                    active
                                      ? 'bg-white text-[#0f0f0f] font-semibold'
                                      : 'bg-white/[0.1] hover:bg-white/[0.16] text-zinc-100 font-medium'
                                  }`}
                                >
                                  {chip.label}
                                </button>
                              );
                            })}
                          </div>

                          {upNextChipEdges.canScrollRight && (
                            <div className="hidden sm:flex items-center absolute right-0 top-0 bottom-0 z-10 pl-5 bg-gradient-to-l from-[#0f0f0f] via-[#0f0f0f]/92 to-transparent">
                              <button
                                type="button"
                                data-testid="yt-upnext-chips-scroll-right"
                                onClick={() =>
                                  upNextChipsRef.current?.scrollBy({
                                    left: 200,
                                    behavior: 'smooth',
                                  })
                                }
                                aria-label={isVi ? 'Cuộn phải bộ lọc' : 'Scroll filters right'}
                                className="w-7 h-7 rounded-full hover:bg-white/[0.14] text-zinc-200 hover:text-white flex items-center justify-center transition cursor-pointer"
                              >
                                <ChevronRight className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Up Next Header with Native YouTube Autoplay Next Switch */}
                      <div className="flex items-center justify-between gap-2 px-3 md:px-0 pt-2 pb-1.5 md:pt-0 md:pb-0">
                        <span className="text-xs font-semibold text-zinc-400">
                          {isVi ? 'Tiếp theo' : 'Up next'}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={autoplayNext}
                          data-testid="yt-autoplay-next-toggle"
                          onClick={() => {
                            setAutoplayNext((v) => {
                              const next = !v;
                              showToast(
                                next
                                  ? isVi
                                    ? 'Tự động phát tiếp: Bật'
                                    : 'Autoplay next: On'
                                  : isVi
                                  ? 'Tự động phát tiếp: Tắt'
                                  : 'Autoplay next: Off',
                                1500
                              );
                              return next;
                            });
                          }}
                          className="inline-flex items-center gap-2 text-[11px] font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer transition"
                        >
                          <span>{isVi ? 'Tự phát tiếp' : 'Autoplay'}</span>
                          <span
                            className={`w-8 h-4.5 rounded-full p-0.5 flex items-center transition-colors ${
                              autoplayNext ? 'bg-red-600 justify-end' : 'bg-zinc-700 justify-start'
                            }`}
                          >
                            <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs" />
                          </span>
                        </button>
                      </div>

                      {/* Responsive Up Next Cards: Mobile Ambient Cards (<768px) | iPad Portrait 2-Col Grid (768-1023px) | Desktop Compact Rows (1024px+) */}
                      <div
                        data-testid="yt-upnext-cards-grid"
                        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-y-3.5 md:gap-4 lg:gap-2"
                      >
                        {filteredUpNextList.map((item, idx) => {
                          const compactViews = formatCompactMobileCardViews(
                            'viewText' in item ? (item as YTVideoResult).viewText : undefined,
                            item.views,
                            isVi
                          );
                          const authorHandle =
                            'authorHandle' in item && (item as YTVideoResult).authorHandle
                              ? (item as YTVideoResult).authorHandle
                              : item.author;
                          return (
                            <WatchScrollRevealCard
                              key={`${upNextFilter}-${item.id}`}
                              index={idx}
                              filterKey={upNextFilter}
                              scrollRoot={mainScrollRef.current}
                            >
                              <button
                                type="button"
                                onClick={() => handlePlayVideoItem(item, 0)}
                                className="w-full md:p-1.5 rounded-none md:rounded-xl md:hover:bg-white/[0.055] active:bg-white/[0.04] flex flex-col lg:flex-row gap-0 md:gap-2 lg:gap-3 text-left transition-colors duration-150 cursor-pointer group"
                              >
                                <div className="w-full lg:w-[168px] aspect-video rounded-none md:rounded-lg bg-zinc-900 md:ring-1 md:ring-white/[0.07] md:group-hover:ring-white/[0.15] overflow-hidden relative shrink-0 transition-[box-shadow]">
                                  <img
                                    src={upgradeYouTubeThumbnailUrl(item.cover, item.id, { isLive: item.isLive })}
                                    alt={item.title}
                                    loading="lazy"
                                    referrerPolicy="no-referrer"
                                    onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, item.id)}
                                    onError={(e) => handleYouTubeThumbError(e.currentTarget, item.id)}
                                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                                  />
                                  {item.isLive ? (
                                    <span className="absolute bottom-2 right-2 md:bottom-1.5 md:right-1.5 px-2.5 md:px-1.5 py-[2px] rounded-full md:rounded-md bg-red-600/95 text-[11px] md:text-[10px] font-semibold text-white inline-flex items-center gap-1">
                                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                                      <span>{isVi ? 'TRỰC TIẾP' : 'LIVE'}</span>
                                    </span>
                                  ) : item.duration > 0 ? (
                                    <span className="absolute bottom-2 right-2 md:bottom-1.5 md:right-1.5 px-2.5 md:px-1.5 py-[2px] rounded-full md:rounded-md bg-black/82 text-[12px] md:text-[10.5px] font-semibold text-white tabular-nums">
                                      {formatPlayerTimecode(item.duration)}
                                    </span>
                                  ) : null}
                                  <span
                                    role="button"
                                    tabIndex={0}
                                    data-testid="yt-upnext-add-queue-btn"
                                    title={isVi ? 'Thêm vào danh sách chờ' : 'Add to queue'}
                                    aria-label={isVi ? `Thêm ${item.title} vào danh sách chờ` : `Add ${item.title} to queue`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleAddToQueue(item);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        handleAddToQueue(item);
                                      }
                                    }}
                                    className="hidden md:flex absolute top-1.5 right-1.5 w-7 h-7 rounded-lg bg-black/78 hover:bg-black border border-white/15 text-white opacity-0 group-hover:opacity-100 items-center justify-center transition cursor-pointer backdrop-blur-xs"
                                  >
                                    <ListPlus className="w-3.5 h-3.5" />
                                  </span>
                                </div>
                                <div className="min-w-0 flex-1 relative overflow-hidden bg-[#161618] md:bg-transparent rounded-b-[20px] md:rounded-none px-4 pt-3 pb-3.5 md:p-0 md:py-0.5">
                                  {/* Mobile Per-Thumbnail Ambient Mode Reflection (Mobile Phones Only) */}
                                  <div
                                    aria-hidden="true"
                                    className="md:hidden pointer-events-none absolute inset-0 overflow-hidden select-none"
                                  >
                                    {item.cover && (
                                      <img
                                        src={item.cover}
                                        alt=""
                                        loading="lazy"
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover object-bottom scale-[1.9] blur-[44px] saturate-[1.95] brightness-[0.68] opacity-[0.84]"
                                      />
                                    )}
                                    <div className="absolute inset-0 bg-gradient-to-b from-black/28 via-[#121215]/56 to-[#121215]/84" />
                                  </div>

                                  <div className="relative z-10 space-y-2.5 md:space-y-1">
                                    <div className="text-[16px] md:text-[13.5px] font-medium text-[#f1f1f1] group-hover:text-white line-clamp-2 leading-[1.32] text-wrap">
                                      {item.title}
                                    </div>
                                    <div className="flex items-center gap-2.5 md:block">
                                      <div className="md:hidden w-9 h-9 rounded-full bg-zinc-800 overflow-hidden shrink-0 flex items-center justify-center text-xs font-bold text-zinc-200">
                                        {item.authorAvatar || ('avatar' in item && item.avatar) ? (
                                          <img
                                            src={
                                              item.authorAvatar ||
                                              ('avatar' in item ? item.avatar : '')
                                            }
                                            alt={item.author}
                                            referrerPolicy="no-referrer"
                                            className="w-full h-full object-cover"
                                          />
                                        ) : (
                                          (item.author || 'Y').slice(0, 1).toUpperCase()
                                        )}
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <div className="text-[13.5px] md:text-xs text-[#b8b8be] md:text-[#aaaaaa] truncate leading-[1.3]">
                                          <span className="md:hidden">{authorHandle}</span>
                                          <span className="hidden md:inline">{item.author}</span>
                                        </div>
                                        <div className="md:hidden flex items-center gap-1.5 text-[13px] text-[#b8b8be] leading-[1.3] tabular-nums min-w-0">
                                          {compactViews && (
                                            <span className="inline-flex items-center gap-1 shrink-0">
                                              <Play
                                                className="w-3 h-3 text-[#b8b8be] shrink-0"
                                                fill="none"
                                                strokeWidth={2}
                                              />
                                              <span>{compactViews}</span>
                                            </span>
                                          )}
                                          {item.uploadedDate && (
                                            <span className="truncate">{item.uploadedDate}</span>
                                          )}
                                        </div>
                                        <div className="hidden md:block text-[11px] text-zinc-400 truncate tabular-nums">
                                          {item.views && item.views > 0
                                            ? `${formatCompactViStat(item.views, isVi)} ${
                                                isVi ? 'lượt xem' : 'views'
                                              }`
                                            : item.uploadedDate || 'YouTube'}
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </button>
                            </WatchScrollRevealCard>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Mobile Watch Floating Bottom-Right Queue FAB (Matches YouTube Mobile Image 2!) */}
                  {activeView === 'watch' &&
                    isMobileViewport &&
                    !mobileSheetActive &&
                    playlistQueue.items.length > 0 && (
                      <button
                        type="button"
                        data-testid="yt-mobile-queue-fab"
                        onClick={() => {
                          setShowVideoDetails(false);
                          setShowShareSheet(false);
                          setMobileCommentsOpen(false);
                          setMobileQueueOpen(true);
                        }}
                        aria-label={
                          isVi
                            ? `Mở danh sách chờ (${playlistQueue.currentIndex + 1}/${playlistQueue.items.length})`
                            : `Open queue (${playlistQueue.currentIndex + 1}/${playlistQueue.items.length})`
                        }
                        className="md:hidden fixed right-4 bottom-[calc(1.25rem+env(safe-area-inset-bottom,0px))] z-40 w-12 h-12 rounded-full bg-[#24242a]/95 hover:bg-[#2e2e36] active:scale-95 border border-white/[0.16] text-white shadow-[0_10px_28px_rgba(0,0,0,0.75)] backdrop-blur-md flex items-center justify-center transition cursor-pointer"
                      >
                        <YouTubePlaylistQueueIcon className="w-[21px] h-[21px]" />
                        <span className="absolute -top-1 -right-1 min-w-[20px] h-[18px] px-1 rounded-full bg-white text-[#0f0f0f] text-[10px] font-bold tabular-nums flex items-center justify-center shadow">
                          {playlistQueue.items.length}
                        </span>
                      </button>
                    )}

                  {/* Desktop Centered YouTube Share Sheet Modal */}
                  {activeView === 'watch' && !isMobileViewport && showShareSheet && media && (
                    <YouTubeShareSheet
                      lang={lang}
                      videoId={activeVideoId}
                      title={media.title}
                      currentTimeSec={shareSnapshotSec}
                      isLive={isCurrentLive}
                      isInWatchLater={isCurrentInWatchLater}
                      onToggleWatchLater={handleToggleWatchLaterCurrent}
                      onDownloadMp3={onSwitchToDownloadMp3}
                      onClose={() => setShowShareSheet(false)}
                      showToast={showToast}
                      inlineMobile={false}
                    />
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      </div>

      {/* 3. Floating Mochy-Inspired Liquid Glass Capsule Bottom Dock (Mobile) — Auto-hides in Watch & Omni Music so there is never a double bottom bar */}
      {!musicOnly && typeof document !== 'undefined' &&
        createPortal(
          <nav
            data-testid="yt-mobile-bottom-nav"
            data-hidden={isMobileBottomNavHidden ? 'true' : 'false'}
            aria-hidden={isMobileBottomNavHidden}
            aria-label={isVi ? 'Điều hướng OmniTube di động' : 'Mobile OmniTube Navigation'}
            className={`md:hidden fixed bottom-[calc(10px+env(safe-area-inset-bottom,0px))] left-3 right-3 ${
              controlsPortalRoot ? 'z-50' : 'z-[150]'
            } pointer-events-auto h-[60px] px-1.5 rounded-full yt-liquid-glass-dock grid grid-cols-5 items-center gap-1 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isMobileBottomNavHidden
            ? 'translate-y-[140%] opacity-0 pointer-events-none'
            : 'translate-y-0 opacity-100'
            }`}
          >
        {/* 1. Home Icon */}
        <button
          type="button"
          data-testid="yt-mobile-tab-home"
          onClick={handleHomeIconClick}
          aria-label={isVi ? 'Trang chủ' : 'Home'}
          className={`h-[42px] rounded-full touch-manipulation flex items-center justify-center cursor-pointer transition-all duration-200 active:scale-90 ${
            activeView === 'home' || activeView === 'subscriptions'
              ? 'omni-floating-nav-active text-white'
              : 'text-white/75 hover:text-white'
          }`}
        >
          {activeView === 'home' || activeView === 'subscriptions' ? (
            <svg viewBox="0 0 24 24" className="w-[21px] h-[21px] text-white" fill="currentColor" aria-hidden="true">
              <path d="M12 3.1 3.5 10.2a.75.75 0 0 0 .48 1.32H5v8.23c0 .69.56 1.25 1.25 1.25h4.25v-5.75c0-.41.34-.75.75-.75h1.5c.41 0 .75.34.75.75V21h4.25c.69 0 1.25-.56 1.25-1.25v-8.23h1.02a.75.75 0 0 0 .48-1.32L12 3.1Z" />
            </svg>
          ) : (
            <Home className="w-[20px] h-[20px]" strokeWidth={2} />
          )}
        </button>

        {/* 2. Shorts Icon */}
        <button
          type="button"
          data-testid="yt-mobile-tab-shorts"
          onClick={() => navigateTo('shorts')}
          aria-label="Shorts"
          className={`h-[42px] rounded-full touch-manipulation flex items-center justify-center cursor-pointer transition-all duration-200 active:scale-90 ${
            activeView === 'shorts'
              ? 'omni-floating-nav-active text-white'
              : 'text-white/75 hover:text-white'
          }`}
        >
          <YouTubeShortsIcon className="w-[21px] h-[21px]" />
        </button>

        {/* 3. Omni Music Tab Icon (Mochy Music style) */}
        <button
          type="button"
          data-testid="yt-mobile-tab-omniMusic"
          onClick={() => navigateTo('omniMusic')}
          aria-label="Omni Music"
          className={`h-[42px] rounded-full touch-manipulation flex items-center justify-center cursor-pointer transition-all duration-200 active:scale-90 ${
            activeView === 'omniMusic'
              ? 'omni-floating-nav-active text-white'
              : 'text-white/80 hover:text-white'
          }`}
        >
          <OmniMusicEmblem className="w-[21px] h-[21px]" />
        </button>

        {/* 4. Quick Create "+" Action */}
        <button
          type="button"
          data-testid="yt-mobile-quick-create-btn"
          onClick={() => setMobileQuickSheetOpen(true)}
          aria-label={isVi ? 'Tạo nhanh / Dán link / Tải MP3' : 'Quick actions'}
          className="h-[42px] rounded-full touch-manipulation flex items-center justify-center cursor-pointer text-white/85 hover:text-white transition active:scale-90"
        >
          <span className="w-[28px] h-[28px] rounded-full bg-white/[0.14] flex items-center justify-center text-white transition hover:bg-white/[0.22]">
            <Plus className="w-[15px] h-[15px]" strokeWidth={2.4} />
          </span>
        </button>

        {/* 5. Profile / Account Circular Avatar */}
        <button
          type="button"
          data-testid="yt-mobile-tab-library"
          onClick={() => navigateTo('library')}
          aria-label={isVi ? 'Bạn & Thư viện' : 'You & Library'}
          className={`h-[42px] rounded-full touch-manipulation flex items-center justify-center cursor-pointer transition-all duration-200 active:scale-90 ${
            activeView === 'library' ||
            activeView === 'history' ||
            activeView === 'liked' ||
            activeView === 'watchLater'
              ? 'omni-floating-nav-active text-white'
              : 'text-white/75 hover:text-white'
          }`}
        >
          {headerAccountAvatar ? (
            <img
              src={headerAccountAvatar}
              alt=""
              referrerPolicy="no-referrer"
              className="w-[24px] h-[24px] rounded-full object-cover shadow-md transition"
            />
          ) : (
            <span
              className={`w-[24px] h-[24px] rounded-full flex items-center justify-center text-[11px] font-bold shadow-md overflow-hidden transition ${
                activeView === 'library' ||
                activeView === 'history' ||
                activeView === 'liked' ||
                activeView === 'watchLater'
                  ? 'bg-white text-zinc-950'
                  : 'bg-gradient-to-b from-zinc-500 to-zinc-800 text-white'
              }`}
            >
              {headerAccountName ? (
                headerAccountName.slice(0, 1).toUpperCase()
              ) : (
                <svg viewBox="0 0 24 24" className="w-[15px] h-[15px] mt-0.5" fill="currentColor" aria-hidden="true">
                  <circle cx="12" cy="8.2" r="3.8" />
                  <path d="M5 20.5c0-3.6 3.1-6.2 7-6.2s7 2.6 7 6.2" />
                </svg>
              )}
            </span>
          )}
        </button>
          </nav>,
          controlsPortalRoot || document.body
        )}

      {/* Mobile Quick Action Sculpted 3D Liquid Glass Bottom Sheet (Triggered by "+" Circle Button) */}
      {mobileQuickSheetOpen && (
        <div
          data-testid="yt-mobile-quick-sheet"
          className="md:hidden fixed inset-0 z-[130] bg-black/65 backdrop-blur-sm flex items-end"
          onClick={() => setMobileQuickSheetOpen(false)}
        >
          <SwipeableBottomSheet
            enabled={true}
            onClose={() => setMobileQuickSheetOpen(false)}
            className="w-full rounded-t-3xl yt-liquid-glass-sheet yt-sheet-rise px-4 pt-1 pb-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            {(swipe) => (
              <>
                <SheetDragHandleBar
                  dragHandleProps={swipe.dragHandleProps}
                  isDragging={swipe.isDragging}
                  testId="yt-mobile-quick-drag-handle"
                  className="pt-2 pb-1 -mx-4 px-4"
                  barClassName="w-10 h-1 rounded-full bg-white/35"
                />
                <div
                  {...swipe.dragHeaderProps}
                  className="flex items-center justify-between touch-none select-none"
                >
                  <h3 className="text-base font-bold text-white">
                    {isVi ? 'Tạo & Thao tác nhanh' : 'Quick Actions'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setMobileQuickSheetOpen(false)}
                    aria-label={isVi ? 'Đóng' : 'Close'}
                    className="w-8 h-8 rounded-full hover:bg-white/10 text-zinc-300 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

            {/* Instant Paste YouTube Link to Play */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!quickLinkInput.trim()) return;
                const val = quickLinkInput.trim();
                setQuickLinkInput('');
                setMobileQuickSheetOpen(false);
                runSearchFromInput(val);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={quickLinkInput}
                onChange={(e) => setQuickLinkInput(e.target.value)}
                placeholder={
                  isVi ? 'Dán link YouTube hoặc từ khóa...' : 'Paste YouTube link or search...'
                }
                className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-zinc-900 border border-white/[0.12] text-xs text-white placeholder:text-zinc-400 outline-none focus:border-white/30"
              />
              <button
                type="submit"
                className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold shrink-0 cursor-pointer"
              >
                {isVi ? 'Mở' : 'Go'}
              </button>
            </form>

            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileQuickSheetOpen(false);
                  onSwitchToDownloadMp3();
                }}
                className="w-full px-3.5 py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/[0.08] flex items-center gap-3 text-left cursor-pointer transition"
              >
                <span className="w-9 h-9 rounded-full bg-red-600/20 text-red-400 flex items-center justify-center shrink-0">
                  <Download className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-sm font-semibold text-white">
                    {isVi ? 'Tải MP3 / Video chất lượng cao' : 'Download MP3 / HD Video'}
                  </div>
                  <div className="text-xs text-zinc-400">
                    {isVi ? 'Chuyển sang Studio Tải MP3 / TikTok' : 'Open YouTube & TikTok MP3 Studio'}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileQuickSheetOpen(false);
                  setShowOmniSettingsModal(true);
                }}
                className="w-full px-3.5 py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/[0.08] flex items-center gap-3 text-left cursor-pointer transition"
              >
                <span className="w-9 h-9 rounded-full bg-zinc-800 text-zinc-200 flex items-center justify-center shrink-0">
                  <Settings className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-sm font-semibold text-white">
                    {isVi ? 'Cài đặt OmniTube' : 'OmniTube Settings'}
                  </div>
                  <div className="text-xs text-zinc-400">
                    {isVi
                      ? 'Môi trường xung quanh, PiP, 32-bit & tiết kiệm dữ liệu'
                      : 'Ambient mode, PiP, 32-bit & data saver'}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileQuickSheetOpen(false);
                  setMobileDrawerOpen(true);
                }}
                className="w-full px-3.5 py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/[0.08] flex items-center gap-3 text-left cursor-pointer transition"
              >
                <span className="w-9 h-9 rounded-full bg-zinc-800 text-zinc-200 flex items-center justify-center shrink-0">
                  <Compass className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-sm font-semibold text-white">
                    {isVi ? 'Khám phá danh mục & Kênh' : 'Explore Categories & Channels'}
                  </div>
                  <div className="text-xs text-zinc-400">
                    {isVi ? 'Trực tiếp, Âm nhạc, Trò chơi, Phim...' : 'Live, Music, Gaming, Movies...'}
                  </div>
                </div>
              </button>
            </div>
              </>
            )}
          </SwipeableBottomSheet>
        </div>
      )}

      {/* 4. Consolidated OmniTube Settings Modal (Opened from Account Gear / Menu) */}
      <YouTubeSettingsModal
        lang={lang}
        open={showOmniSettingsModal}
        onClose={() => setShowOmniSettingsModal(false)}
        dataSaverSettings={dataSaverSettings}
        detectedNetwork={detectedNetwork}
        onUpdateDataSaverSettings={handleUpdateDataSaverSettings}
        bitDepth32Enabled={bitDepth32Enabled}
        onToggleBitDepth32={handleToggleBitDepth32}
        ambientModeEnabled={ambientModeEnabled}
        onToggleAmbientMode={handleToggleAmbientMode}
        autoplayNext={autoplayNext}
        onToggleAutoplayNext={() => setAutoplayNext((v) => !v)}
        autoPipOnLeave={autoPipOnLeave}
        onToggleAutoPipOnLeave={handleToggleAutoPipOnLeave}
        hasActiveVideo={Boolean(media?.id || activeVideoId)}
        onTriggerSystemPip={() => {
          setShowOmniSettingsModal(false);
          void triggerSystemPipRef.current?.();
        }}
        onReturnToOmniTool={onCloseTab}
      />

      {/* 5. OmniTube Account Auth Modal (Google / Gmail + Email & Password) */}
      {showAuthModal && (
        <YouTubeAuthModal
          lang={lang}
          onClose={() => setShowAuthModal(false)}
          onSignInGoogle={account.signInWithGoogle}
          onSignInEmail={account.signInWithEmail}
          onRegisterEmail={account.registerWithEmail}
        />
      )}

      {/* 6. Authentic YouTube Web Keyboard Shortcuts Guide Modal (Triggered by ? key or Keyboard Button) */}
      {showShortcutsModal && (
        <YouTubeShortcutsModal lang={lang} onClose={() => setShowShortcutsModal(false)} />
      )}

      {/* 6B. YouTube Music Modals: Save/Curate Music Playlist, 2026 Album Detail, Saved Playlist Manager */}
      <YouTubeSaveMusicPlaylistModal
        lang={lang}
        request={saveMusicPlaylistReq}
        playlists={savedMusicPlaylists}
        catalogTracks={curateMusicCatalogTracks}
        onClose={() => setSaveMusicPlaylistReq(null)}
        onToggleTrackInPlaylist={handleToggleTrackInSavedPlaylist}
        onAddTracksToPlaylist={handleAddTracksToSavedPlaylist}
        onCreatePlaylistWithTracks={handleCreateMusicPlaylistWithTracks}
      />

      <YouTubeMusicAlbumModal
        lang={lang}
        album={activeAlbum2026}
        allAlbums={homeAlbums2026}
        activeVideoId={activeVideoId}
        isTrackSaved={isTrackInSavedPlaylist}
        onClose={() => setActiveAlbum2026(null)}
        onSelectAlbum={(nextAlbum) => setActiveAlbum2026(nextAlbum)}
        onPlayAlbum={(album, startIdx = 0) => {
          const tracks = album.tracks.map((t) => toQueueTrack(t.video));
          if (tracks.length === 0) return;
          startQueueSession({
            title: album.title,
            subtitle: `${album.releaseLabel} · ${album.artist}`,
            isPrivate: false,
            items: tracks,
            startIndex: startIdx,
            toastMessage: isVi
              ? `Đang phát Album "${album.title}" (${tracks.length} bài)`
              : `Playing Album "${album.title}" (${tracks.length} tracks)`,
          });
        }}
        onAddToQueue={handleAddToQueue}
        onSaveAlbumToPlaylist={(album) => {
          setActiveAlbum2026(null);
          handleOpenSaveAlbumToMusicPlaylist(album);
        }}
        onSaveTrackToPlaylist={(video) => handleOpenSaveTrackToMusicPlaylist(video)}
      />

      <YouTubeSavedPlaylistDetailModal
        lang={lang}
        playlist={activeSavedPlaylist}
        allPlaylists={savedMusicPlaylists}
        activeVideoId={activeVideoId}
        onClose={() => setActiveSavedPlaylistId(null)}
        onSelectPlaylist={(nextPl) => setActiveSavedPlaylistId(nextPl.id)}
        onPlayPlaylist={(pl, startIdx = 0, shuffle = false) => {
          let tracks = pl.tracks.map(savedMusicTrackToQueueItem);
          if (tracks.length === 0) return;
          if (shuffle && tracks.length > 1) {
            tracks = [...tracks].sort(() => Math.random() - 0.5);
          }
          startQueueSession({
            title: pl.name,
            subtitle: isVi ? 'Danh sách nhạc đã lưu' : 'Saved music playlist',
            isPrivate: true,
            items: tracks,
            startIndex: startIdx,
            toastMessage: isVi
              ? `Đang phát "${pl.name}" (${tracks.length} bài)`
              : `Playing "${pl.name}" (${tracks.length} tracks)`,
          });
        }}
        onAddMoreTracks={(pl) => handleOpenCurateMusicPlaylist(pl)}
        onRenamePlaylist={(plId, nextName) => {
          setSavedMusicPlaylists((prev) => renameMusicPlaylist(prev, plId, nextName));
          showToast(isVi ? `Đã đổi tên thành "${nextName}"` : `Renamed to "${nextName}"`);
        }}
        onRemoveTrack={(plId, videoId) => {
          setSavedMusicPlaylists((prev) => removeTrackFromMusicPlaylist(prev, plId, videoId));
          showToast(isVi ? 'Đã xóa bài khỏi danh sách nhạc' : 'Removed track from playlist');
        }}
        onReorderTrack={(plId, fromIdx, toIdx) => {
          setSavedMusicPlaylists((prev) => reorderTrackInMusicPlaylist(prev, plId, fromIdx, toIdx));
        }}
        onDeletePlaylist={(plId) => {
          setSavedMusicPlaylists((prev) => deleteMusicPlaylist(prev, plId));
          showToast(isVi ? 'Đã xóa danh sách nhạc' : 'Deleted music playlist');
        }}
        onAddToQueue={handleAddToQueue}
      />

      {/* 7. Authentic YouTube Undo Snackbar for "Not Interested" / "Don't Recommend Channel" */}
      {feedbackUndo && (
        <div
          data-testid="yt-feedback-undo-snackbar"
          className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] md:bottom-[calc(1.5rem+env(safe-area-inset-bottom,0px))] left-4 right-4 md:right-auto md:left-6 z-[94] max-w-md rounded-xl bg-[#212121] border border-white/10 shadow-2xl px-4 py-3 flex items-center justify-between gap-4 text-[13.5px] text-white"
        >
          <span className="truncate">{feedbackUndo.label}</span>
          <button
            type="button"
            data-testid="yt-feedback-undo-btn"
            onClick={handleUndoNegativeFeedback}
            className="text-[#3ea6ff] hover:text-[#65b8ff] font-semibold shrink-0 cursor-pointer"
          >
            {isVi ? 'Hoàn tác' : 'Undo'}
          </button>
        </div>
      )}
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(
      <>
        {portalContent}
        <div
          id="omni-fixed-controls-root"
          className="fixed inset-0 z-[125] pointer-events-none"
        />
      </>,
      document.body
    );
  }
  return portalContent;
};
