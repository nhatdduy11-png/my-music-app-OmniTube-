import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  Disc3,
  ExternalLink,
  FastForward,
  Heart,
  Home,
  Library,
  Link2,
  ListMusic,
  Loader2,
  Maximize2,
  Music2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Shuffle,
  User,
  X,
} from 'lucide-react';
import type { Lang } from '../i18n';
import {
  formatPlayerTimecode,
  handleYouTubeThumbError,
  handleYouTubeThumbLoad,
  upgradeYouTubeThumbnailUrl,
  type YTVideoResult,
} from '../utils/youtubeHiFiLogic';
import type {
  CommunityMusicMix,
  DailyMusicDiscoveryCard,
  MusicAlbum2026,
} from '../utils/youtubeMusicShelfLogic';
import type { SavedMusicPlaylist } from '../utils/youtubeMusicPlaylists';
import {
  clearBrowserMediaSession,
  updateBrowserMediaSession,
  updateMediaSessionPositionState,
} from '../utils/screenWakeLock';
import {
  DEFAULT_AUDIO_LAB_SETTINGS,
  MOCHY_EQ_FREQUENCIES,
  buildGenreDiscoveryCards,
  buildMochyTopArtists,
  buildPersonalizedRecommendationShelves,
  computeSmartDspHeadroomGain,
  createDefaultMochyProfile,
  deduplicateOmniMusicTracks,
  extractAmbientPaletteFromSeed,
  filterLibraryTracks,
  getAudioStreamSpecs,
  omniMusicTrackToYTVideo,
  parseYouTubeUrlOrId,
  shouldEngageOmniAudioDsp,
  toOmniMusicTrack,
  type AudioLabSettings,
  type MochyArtistProfile,
  type MochyPlayerStyle,
  type MochyUserProfile,
  type OmniMusicSubTab,
  type OmniMusicTrack,
} from '../utils/omniMusicLogic';
import {
  getOmniMusicAudioStreamUrl,
  OmniMusicAudioStreamError,
  classifyAudioPlayError,
} from '../utils/youtubeMusicAudioSync';
import {
  getYouTubeErrorCode,
  getYouTubeMusicCharts,
  searchYouTube,
  searchYouTubeMusic,
} from '../utils/youtubeClient';
import { loadYouTubeIframeAPI } from './YouTubeCustomPlayer';
import { AnimatedActionIcon, useIconPulseMap } from './AnimatedActionIcon';
import { OmniMusicAudioLab } from './OmniMusicAudioLab';
import { OmniMusicPlayerOverlay } from './OmniMusicPlayerOverlay';
import { AppErrorBoundary } from './AppErrorBoundary';

const OMNI_MUSIC_LIKED_KEY = 'omni_music_liked_tracks_v1';
const OMNI_MUSIC_RECENT_KEY = 'omni_music_recent_tracks_v1';
const OMNI_MUSIC_STATS_KEY = 'omni_music_listening_sec_v1';
const OMNI_MUSIC_STYLE_KEY = 'omni_music_player_style_v2';
const OMNI_MUSIC_LAB_KEY = 'omni_music_audio_lab_v1';
const OMNI_MUSIC_PROFILE_KEY = 'omni_music_profile_v1';

interface OmniIframePlayer {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlaybackRate: () => number;
  setVolume: (volume: number) => void;
  destroy: () => void;
}

export const OmniMusicEmblem: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
    <path
      d="M8.4 5.4c-1.8-1-4 .3-4 2.4v12.4c0 2.1 2.2 3.4 4 2.4l11.4-6.2c1.9-1 1.9-3.8 0-4.8L8.4 5.4Z"
      stroke="currentColor"
      strokeWidth="2.15"
      strokeLinejoin="round"
    />
    <path
      d="M10.2 15.6c1.2-1.8 2.6-1.8 3.8 0 .9 1.3 2.1 1.2 3.1-.3"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

const MOOD_FILTERS: { id: string; labelVi: string; labelEn: string; query: string }[] = [
  { id: 'all', labelVi: 'Tất cả', labelEn: 'All', query: '' },
  { id: 'vpop', labelVi: 'V-Pop 2026', labelEn: 'V-Pop 2026', query: 'nhạc trẻ V-Pop hot nhất 2026' },
  { id: 'chill', labelVi: 'Chill & Lo-Fi', labelEn: 'Chill & Lo-Fi', query: 'nhạc chill lofi indie việt nhẹ nhàng' },
  { id: 'ballad', labelVi: 'Ballad Việt', labelEn: 'VN Ballad', query: 'nhạc ballad việt buồn hay nhất' },
  { id: 'remix', labelVi: 'Remix & EDM', labelEn: 'Remix & EDM', query: 'nhạc remix tiktok edm sôi động 2026' },
  { id: 'usuk', labelVi: 'US-UK Hits', labelEn: 'US-UK Hits', query: 'Top Pop Hits 2026 official audio' },
  { id: 'kpop', labelVi: 'K-Pop', labelEn: 'K-Pop', query: 'K-Pop trending hits 2026' },
  { id: 'jpop', labelVi: 'J-Pop & Anime', labelEn: 'J-Pop & Anime', query: 'J-Pop city pop anime hits' },
  { id: 'acoustic', labelVi: 'Acoustic', labelEn: 'Acoustic', query: 'acoustic guitar chill cafe music' },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function isStoredTrack(value: unknown): value is OmniMusicTrack {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.artist === 'string' &&
    typeof value.cover === 'string' &&
    typeof value.url === 'string' &&
    typeof value.duration === 'number' &&
    Number.isFinite(value.duration) &&
    value.duration >= 0
  );
}

function isValidYouTubeTrack(value: unknown): value is YTVideoResult {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.author === 'string' &&
    typeof value.cover === 'string' &&
    typeof value.url === 'string' &&
    typeof value.duration === 'number' &&
    Number.isFinite(value.duration) &&
    value.duration >= 0
  );
}

function loadJsonStorage<T>(
  key: string,
  fallback: T,
  isValid: (value: unknown) => value is T
): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (isValid(parsed)) return parsed;
    localStorage.removeItem(key);
  } catch {
    try {
      localStorage.removeItem(key);
    } catch {
      // Storage may be unavailable in the WebView.
    }
  }
  return fallback;
}

function createSyntheticImpulse(
  ctx: AudioContext,
  durationSec: number,
  decay: number
): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * durationSec));
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay);
      data[i] = (Math.random() * 2 - 1) * env;
    }
  }
  return impulse;
}

export interface OmniMusicTabProps {
  lang: Lang;
  dailyMusicCards: DailyMusicDiscoveryCard[];
  musicMixes: CommunityMusicMix[];
  albums2026: MusicAlbum2026[];
  savedMusicPlaylists: SavedMusicPlaylist[];
  musicLoading: boolean;
  onRefreshMusicFeed: () => void;
  onSaveTrackToPlaylist: (video: YTVideoResult) => void;
  onOpenSavedPlaylist: (playlist: SavedMusicPlaylist) => void;
  onCreateSavedPlaylist: () => void;
  onOpenVideoInOmniTube?: (video: YTVideoResult) => void;
  onPlaybackStarted?: () => void;
  onBackToOmniTube?: () => void;
}

export const OmniMusicTab: React.FC<OmniMusicTabProps> = ({
  lang,
  dailyMusicCards: dailyMusicCardsInput,
  musicMixes: musicMixesInput,
  albums2026: albums2026Input,
  savedMusicPlaylists: savedMusicPlaylistsInput,
  musicLoading,
  onRefreshMusicFeed,
  onSaveTrackToPlaylist,
  onOpenSavedPlaylist,
  onCreateSavedPlaylist,
  onOpenVideoInOmniTube,
  onPlaybackStarted,
  onBackToOmniTube,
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
  const dailyMusicCards = Array.isArray(dailyMusicCardsInput)
    ? dailyMusicCardsInput.filter(
        (card) => isRecord(card) && isValidYouTubeTrack(card.video)
      )
    : [];
  const musicMixes = Array.isArray(musicMixesInput)
    ? musicMixesInput.filter(
        (mix) =>
          isRecord(mix) &&
          typeof mix.id === 'string' &&
          typeof mix.title === 'string' &&
          Array.isArray(mix.tracks)
      ).map((mix) => ({
        ...mix,
        tracks: mix.tracks.filter((track) => isRecord(track) && isValidYouTubeTrack(track.video)),
        coverGrid: Array.isArray(mix.coverGrid)
          ? mix.coverGrid.filter((cover) => typeof cover === 'string')
          : [],
      }))
    : [];
  const albums2026 = Array.isArray(albums2026Input)
    ? albums2026Input.filter(
        (album) => isRecord(album) && typeof album.id === 'string' && Array.isArray(album.tracks)
      ).map((album) => ({
        ...album,
        tracks: album.tracks.filter(
          (track) => isRecord(track) && isValidYouTubeTrack(track.video)
        ),
      }))
    : [];
  const savedMusicPlaylists = Array.isArray(savedMusicPlaylistsInput)
    ? savedMusicPlaylistsInput.filter(
        (playlist) =>
          isRecord(playlist) &&
          typeof playlist.id === 'string' &&
          typeof playlist.name === 'string' &&
          Array.isArray(playlist.tracks)
      ).map((playlist) => ({
        ...playlist,
        tracks: playlist.tracks.filter(
          (track) =>
            isRecord(track) &&
            typeof track.videoId === 'string' &&
            typeof track.title === 'string' &&
            typeof track.author === 'string' &&
            typeof track.cover === 'string' &&
            typeof track.url === 'string' &&
            typeof track.duration === 'number' &&
            Number.isFinite(track.duration)
        ),
      }))
    : [];
  const [subTab, setSubTab] = useState<OmniMusicSubTab>('home');
  const [activeMoodId, setActiveMoodId] = useState<string>('all');
  const [moodTracks, setMoodTracks] = useState<OmniMusicTrack[]>([]);
  const [moodLoading, setMoodLoading] = useState(false);
  const [musicDataError, setMusicDataError] = useState<string | null>(null);

  // Artist detail sub-view
  const [selectedArtist, setSelectedArtist] = useState<MochyArtistProfile | null>(null);

  // Search state
  const [searchInput, setSearchInput] = useState('');
  const [searchQuerySubmitted, setSearchQuerySubmitted] = useState('');
  const [searchResults, setSearchResults] = useState<OmniMusicTrack[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Library state (Screenshot 2)
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'liked' | 'playlists' | 'albums' | 'recent' | 'artists'>('all');
  const [librarySearch, setLibrarySearch] = useState('');
  const [showImportBanner, setShowImportBanner] = useState(true);
  const [importOpen, setImportOpen] = useState(false);
  const [importInput, setImportInput] = useState('');
  const [importStatus, setImportStatus] = useState<string | null>(null);

  // Persisted Mochy user state
  const [userProfile, setUserProfile] = useState<MochyUserProfile>(() =>
    loadJsonStorage<MochyUserProfile>(
      OMNI_MUSIC_PROFILE_KEY,
      createDefaultMochyProfile(),
      (value): value is MochyUserProfile =>
        isRecord(value) &&
        typeof value.displayName === 'string' &&
        typeof value.userCode === 'string' &&
        typeof value.joinedIso === 'string'
    )
  );
  const [likedTracks, setLikedTracks] = useState<OmniMusicTrack[]>(() =>
    loadJsonStorage<OmniMusicTrack[]>(
      OMNI_MUSIC_LIKED_KEY,
      [],
      (value): value is OmniMusicTrack[] =>
        Array.isArray(value) && value.every(isStoredTrack)
    )
  );
  const [recentTracks, setRecentTracks] = useState<OmniMusicTrack[]>(() =>
    loadJsonStorage<OmniMusicTrack[]>(
      OMNI_MUSIC_RECENT_KEY,
      [],
      (value): value is OmniMusicTrack[] =>
        Array.isArray(value) && value.every(isStoredTrack)
    )
  );
  const [listeningSeconds, setListeningSeconds] = useState<number>(() =>
    loadJsonStorage<number>(
      OMNI_MUSIC_STATS_KEY,
      0,
      (value): value is number =>
        typeof value === 'number' && Number.isFinite(value) && value >= 0
    )
  );
  const [playerStyle, setPlayerStyle] = useState<MochyPlayerStyle>(() =>
    loadJsonStorage<MochyPlayerStyle>(
      OMNI_MUSIC_STYLE_KEY,
      'fullArt',
      (value): value is MochyPlayerStyle =>
        value === 'vinyl' || value === 'fullArt' || value === 'poster' || value === 'studio'
    )
  );
  const [audioLab, setAudioLab] = useState<AudioLabSettings>(() =>
    loadJsonStorage<AudioLabSettings>(
      OMNI_MUSIC_LAB_KEY,
      DEFAULT_AUDIO_LAB_SETTINGS,
      (value): value is AudioLabSettings =>
        isRecord(value) &&
        Array.isArray(value.eqBands) &&
        value.eqBands.length === 5 &&
        value.eqBands.every((band) => typeof band === 'number' && Number.isFinite(band)) &&
        typeof value.reverbEnabled === 'boolean' &&
        typeof value.reverbMix === 'number' &&
        Number.isFinite(value.reverbMix) &&
        typeof value.reverbSize === 'number' &&
        Number.isFinite(value.reverbSize) &&
        typeof value.crossfadeSec === 'number' &&
        Number.isFinite(value.crossfadeSec) &&
        (value.audioFormat === 'opus' || value.audioFormat === 'mp3') &&
        (value.eqPreset === 'flat' ||
          value.eqPreset === 'bassBoost' ||
          value.eqPreset === 'vocal' ||
          value.eqPreset === 'acoustic' ||
          value.eqPreset === 'studio' ||
          value.eqPreset === 'lateNight') &&
        (value.reverbRoom === 'room' ||
          value.reverbRoom === 'studio' ||
          value.reverbRoom === 'hall' ||
          value.reverbRoom === 'plate')
    )
  );

  // Playback engine state
  const [queue, setQueue] = useState<OmniMusicTrack[]>([]);
  const [queueIndex, setQueueIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.92);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<'off' | 'all' | 'one'>('off');
  const [playerExpanded, setPlayerExpanded] = useState(false);
  const [useIframeFallback, setUseIframeFallback] = useState(false);
  const [audioRetrySignal, setAudioRetrySignal] = useState(0);
  const [pulses, pulseIcon] = useIconPulseMap();

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const iframeHostRef = useRef<HTMLDivElement | null>(null);
  const iframePlayerRef = useRef<OmniIframePlayer | null>(null);
  const currentTrackIdRef = useRef<string | null>(null);
  const audioSourceTrackIdRef = useRef<string | null>(null);
  const desiredPlayingRef = useRef(false);
  const iframeFallbackReasonRef = useRef('DIRECT_STREAM_FAILED');
  const iframeEndedHandledRef = useRef(false);
  const iframeStartTimeoutRef = useRef<number | null>(null);
  const forceRefreshAudioRef = useRef(false);
  const handleStepTrackRef = useRef<(delta: 1 | -1) => void>(() => {});
  const onPlaybackStartedRef = useRef(onPlaybackStarted);
  const iframePlaybackStateRef = useRef({ repeatMode, queueIndex, queueLength: queue.length });
  onPlaybackStartedRef.current = onPlaybackStarted;
  iframePlaybackStateRef.current = { repeatMode, queueIndex, queueLength: queue.length };
  const audioCtxRef = useRef<AudioContext | null>(null);
  const eqFiltersRef = useRef<BiquadFilterNode[]>([]);
  const eqBandsRef = useRef<number[]>(audioLab.eqBands);
  const audioLabRef = useRef<AudioLabSettings>(audioLab);
  const preGainRef = useRef<GainNode | null>(null);
  const dryGainRef = useRef<GainNode | null>(null);
  const wetGainRef = useRef<GainNode | null>(null);
  const limiterRef = useRef<DynamicsCompressorNode | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const convolverRef = useRef<ConvolverNode | null>(null);
  const reverbWiredRef = useRef(false);
  const dspConnectedRef = useRef(false);
  const pendingResumeTimeRef = useRef<number | null>(null);
  const lastLoadedTrackIdRef = useRef<string | null>(null);
  const prewarmedIdsRef = useRef<Set<string>>(new Set());
  const shelfScrollRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const volumeRef = useRef<number>(volume);
  const mutedRef = useRef<boolean>(muted);

  useEffect(() => {
    eqBandsRef.current = audioLab.eqBands;
    audioLabRef.current = audioLab;
  }, [audioLab]);

  useEffect(() => {
    volumeRef.current = volume;
    mutedRef.current = muted;
  }, [volume, muted]);

  const prewarmTrack = useCallback(
    (videoId?: string | null) => {
      const id = String(videoId || '').trim();
      if (!/^[a-zA-Z0-9_-]{11}$/.test(id)) return;
      const cacheKey = id;
      if (prewarmedIdsRef.current.has(cacheKey)) return;
      prewarmedIdsRef.current.add(cacheKey);
      void getOmniMusicAudioStreamUrl(id).catch(() => {
        prewarmedIdsRef.current.delete(cacheKey);
      });
    },
    []
  );

  const scrollHorizontalShelf = useCallback((shelfKey: string, deltaPx: number) => {
    const el = shelfScrollRefs.current[shelfKey];
    if (!el) return;
    el.scrollBy({ left: deltaPx, behavior: 'smooth' });
  }, []);

  // Persist user data
  useEffect(() => {
    try {
      localStorage.setItem(OMNI_MUSIC_PROFILE_KEY, JSON.stringify(userProfile));
    } catch {}
  }, [userProfile]);

  useEffect(() => {
    try {
      localStorage.setItem(OMNI_MUSIC_LIKED_KEY, JSON.stringify(likedTracks.slice(0, 140)));
    } catch {}
  }, [likedTracks]);

  useEffect(() => {
    try {
      localStorage.setItem(OMNI_MUSIC_RECENT_KEY, JSON.stringify(recentTracks.slice(0, 48)));
    } catch {}
  }, [recentTracks]);

  useEffect(() => {
    try {
      localStorage.setItem(OMNI_MUSIC_STATS_KEY, String(listeningSeconds));
    } catch {}
  }, [listeningSeconds]);

  useEffect(() => {
    try {
      localStorage.setItem(OMNI_MUSIC_STYLE_KEY, JSON.stringify(playerStyle));
    } catch {}
  }, [playerStyle]);

  useEffect(() => {
    try {
      localStorage.setItem(OMNI_MUSIC_LAB_KEY, JSON.stringify(audioLab));
    } catch {}
  }, [audioLab]);

  // Aggregate live YouTube Music tracks from OmniTube's charts, mixes, and 2026 albums
  const catalogTracks = useMemo<OmniMusicTrack[]>(() => {
    const raw: OmniMusicTrack[] = [];
    for (const card of dailyMusicCards) {
      if (card?.video?.id) raw.push(toOmniMusicTrack(card.video));
    }
    for (const mix of musicMixes) {
      for (const tr of Array.isArray(mix?.tracks) ? mix.tracks : []) {
        if (tr?.video?.id) raw.push(toOmniMusicTrack(tr.video));
      }
    }
    for (const alb of albums2026) {
      for (const tr of Array.isArray(alb?.tracks) ? alb.tracks : []) {
        if (tr?.video?.id) raw.push(toOmniMusicTrack(tr.video));
      }
    }
    return deduplicateOmniMusicTracks(raw);
  }, [dailyMusicCards, musicMixes, albums2026]);

  // Rich Multi-Source YouTube Music Discovery Bootstrap (Charts + V-Pop + Chill Indie + Global Pop)
  const [bootstrapTracks, setBootstrapTracks] = useState<OmniMusicTrack[]>([]);
  const [bootstrapLoading, setBootstrapLoading] = useState(false);
  const discoveryBootstrappedRef = useRef(false);

  const loadDiscoveryBootstrap = useCallback(async () => {
    setBootstrapLoading(true);
    setMusicDataError(null);
    try {
      const [chartsResult, chillResult, vpopResult, globalPopResult] = await Promise.allSettled([
        getYouTubeMusicCharts(),
        searchYouTubeMusic('nhạc chill indie ballad việt hay nhất'),
        searchYouTubeMusic('V-Pop hit 2026 Sơn Tùng HIEUTHUHAI Wren Evans'),
        searchYouTubeMusic('Top Pop Hits 2026 Bruno Mars Billie Eilish The Weeknd'),
      ]);
      const charts = chartsResult.status === 'fulfilled' ? chartsResult.value : null;
      const chill = chillResult.status === 'fulfilled' ? chillResult.value : [];
      const vpop = vpopResult.status === 'fulfilled' ? vpopResult.value : [];
      const globalPop = globalPopResult.status === 'fulfilled' ? globalPopResult.value : [];
      const collected: OmniMusicTrack[] = [];
      if (charts) {
        const chartItems = [
          ...(Array.isArray(charts.trendingTracks) ? charts.trendingTracks : []),
          ...(Array.isArray(charts.newReleases) ? charts.newReleases : []),
        ];
        chartItems
          .filter(isValidYouTubeTrack)
          .forEach((item) => collected.push(toOmniMusicTrack(item)));
      }
      [vpop, chill, globalPop].forEach((bucket) => {
        if (!Array.isArray(bucket)) return;
        bucket
          .filter(isValidYouTubeTrack)
          .forEach((item) => collected.push(toOmniMusicTrack(item)));
      });
      if (collected.length > 0) {
        setBootstrapTracks(deduplicateOmniMusicTracks(collected));
      } else {
        const failed = [chartsResult, chillResult, vpopResult, globalPopResult].find(
          (result) => result.status === 'rejected'
        );
        setMusicDataError(
          failed?.status === 'rejected' ? getYouTubeErrorCode(failed.reason) : 'EMPTY_RESULTS'
        );
      }
    } catch (error) {
      setMusicDataError(getYouTubeErrorCode(error));
    } finally {
      setBootstrapLoading(false);
    }
  }, []);

  useEffect(() => {
    if (discoveryBootstrappedRef.current) return;
    discoveryBootstrappedRef.current = true;
    void loadDiscoveryBootstrap();
  }, [loadDiscoveryBootstrap]);

  const allHomeTracks = useMemo(
    () => deduplicateOmniMusicTracks([...catalogTracks, ...bootstrapTracks]),
    [catalogTracks, bootstrapTracks]
  );

  const visibleHomeTracks = activeMoodId === 'all' ? allHomeTracks : moodTracks;
  const gachaPool = visibleHomeTracks.length > 0 ? visibleHomeTracks : allHomeTracks;
  const heroTrack = gachaPool[0] || allHomeTracks[0] || null;

  const quickPickTracks = visibleHomeTracks.slice(0, 8);
  const topChartTracks = allHomeTracks.slice(0, 8);
  const newReleaseTracks = allHomeTracks.slice(0, 14);
  const topArtists = useMemo(() => buildMochyTopArtists(allHomeTracks, 12), [allHomeTracks]);

  // Modern Mochy Community Tilted Collage Cards ("Từ cộng đồng" — Screenshot 1)
  const communityShowcaseCards = useMemo(() => {
    const palettes: [string, string][] = [
      ['#32342f', '#121311'],
      ['#352c22', '#14110d'],
      ['#1f2f38', '#0d1419'],
      ['#382624', '#150e0d'],
      ['#25332b', '#0e1410'],
    ];
    if (musicMixes.length > 0) {
      return musicMixes.slice(0, 6).map((mix, idx) => {
        const sourceTracks = Array.isArray(mix?.tracks) ? mix.tracks : [];
        const tracks = sourceTracks
          .filter((t) => isRecord(t) && isRecord(t.video) && typeof t.video.id === 'string')
          .map((t) => toOmniMusicTrack(t.video));
        const coverGrid = Array.isArray(mix?.coverGrid) ? mix.coverGrid : [];
        const covers = (coverGrid.length >= 4
          ? coverGrid
          : tracks.map((t) => upgradeYouTubeThumbnailUrl(t.cover, t.id))
        ).slice(0, 4);
        return {
          id: `comm-${mix.id}`,
          title: mix.title,
          subtitle: mix.totalViewsLabel || mix.trackCountLabel || `${tracks.length} ${isVi ? 'bài hát' : 'tracks'}`,
          covers,
          tracks,
          from: palettes[idx % palettes.length][0],
          to: palettes[idx % palettes.length][1],
        };
      });
    }
    const grouped: {
      id: string;
      title: string;
      subtitle: string;
      covers: string[];
      tracks: OmniMusicTrack[];
      from: string;
      to: string;
    }[] = [];
    const fallbackTitles = isVi
      ? ['Tuyển tập Thịnh hành', 'Đêm Chill & Indie', 'V-Pop Năng Lượng', 'Giai Điệu Toàn Cầu']
      : ['Trending Community Mix', 'Late Night Indie', 'V-Pop Energy', 'Global Essentials'];
    for (let i = 0; i < 4; i++) {
      const slice = allHomeTracks.slice(i * 5, i * 5 + 8);
      if (slice.length < 4) break;
      grouped.push({
        id: `comm-auto-${i}`,
        title: fallbackTitles[i],
        subtitle: `${slice.length} ${isVi ? 'bài hát · YouTube Music' : 'tracks · YouTube Music'}`,
        covers: slice.slice(0, 4).map((t) => upgradeYouTubeThumbnailUrl(t.cover, t.id)),
        tracks: slice,
        from: palettes[i % palettes.length][0],
        to: palettes[i % palettes.length][1],
      });
    }
    return grouped;
  }, [musicMixes, allHomeTracks, isVi]);

  // Modern 2x2 Mosaic Playlists ("Danh sách phát mọi người tạo" — Screenshots 6 & 11)
  const mosaicPlaylistCards = useMemo(() => {
    const cards: {
      id: string;
      title: string;
      subtitle: string;
      covers: string[];
      tracks: OmniMusicTrack[];
      saved?: SavedMusicPlaylist;
    }[] = [];

    savedMusicPlaylists.forEach((pl) => {
      const playlistTracks = Array.isArray(pl?.tracks) ? pl.tracks : [];
      const tracks: OmniMusicTrack[] = playlistTracks
        .filter((t) => isRecord(t) && typeof t.videoId === 'string' && typeof t.title === 'string')
        .map((t) => ({
        id: t.videoId,
        title: t.title,
        artist: t.author,
        cover: t.cover,
        url: t.url,
        duration: t.duration,
        views: t.views,
        viewText: t.viewText,
        source: 'YouTube Music',
        }));
      const covers = tracks.slice(0, 4).map((t) => upgradeYouTubeThumbnailUrl(t.cover, t.id));
      cards.push({
        id: `saved-mosaic-${pl.id}`,
        title: pl.name,
        subtitle: `${tracks.length} ${isVi ? 'bài hát' : 'tracks'}`,
        covers,
        tracks,
        saved: pl,
      });
    });

    const presetSets: { id: string; vi: string; en: string; start: number }[] = [
      { id: 'energy', vi: 'Nhạc Tràn Đầy Năng Lượng', en: 'High Energy Mix', start: 0 },
      { id: 'night', vi: 'Tuyển Tập Nghe Đêm', en: 'Midnight Essentials', start: 6 },
      { id: 'vibe', vi: 'Giai Điệu Theo Tâm Trạng', en: 'Mood & Feel Good', start: 12 },
      { id: 'replay', vi: 'Nghe Lại Không Chán', en: 'On Repeat Classics', start: 18 },
      { id: 'fresh', vi: 'Khám Phá Mới Mỗi Ngày', en: 'Daily Discovery Mix', start: 24 },
    ];
    presetSets.forEach((preset) => {
      const slice = allHomeTracks.slice(preset.start, preset.start + 10);
      if (slice.length >= 4) {
        cards.push({
          id: `curated-mosaic-${preset.id}`,
          title: isVi ? preset.vi : preset.en,
          subtitle: `${slice.length} ${isVi ? 'bài hát' : 'tracks'}`,
          covers: slice.slice(0, 4).map((t) => upgradeYouTubeThumbnailUrl(t.cover, t.id)),
          tracks: slice,
        });
      }
    });
    return cards.slice(0, 8);
  }, [savedMusicPlaylists, allHomeTracks, isVi]);

  // Atmospheric Full-Bleed Live / Video Music Spotlight ("Biểu diễn trực tiếp & Video nhạc" — Screenshots 2 & 7)
  const videoSpotlightTracks = useMemo(() => {
    const start = allHomeTracks.length > 10 ? 4 : 0;
    return allHomeTracks.slice(start, start + 8);
  }, [allHomeTracks]);

  const recommendationShelves = useMemo(
    () => buildPersonalizedRecommendationShelves(allHomeTracks, recentTracks, likedTracks, musicMixes),
    [allHomeTracks, recentTracks, likedTracks, musicMixes]
  );

  // Gently prewarm the featured Hero track once Home loads so pressing Play starts almost instantly
  useEffect(() => {
    if (!heroTrack?.id) return;
    const t = window.setTimeout(() => {
      prewarmTrack(heroTrack.id);
    }, 900);
    return () => window.clearTimeout(t);
  }, [heroTrack?.id, prewarmTrack]);

  const genreDiscoveryCards = useMemo(
    () => buildGenreDiscoveryCards(allHomeTracks),
    [allHomeTracks]
  );
  const forYouGenres = useMemo(
    () => genreDiscoveryCards.filter((c) => c.group === 'forYou'),
    [genreDiscoveryCards]
  );
  const moodGenres = useMemo(
    () => genreDiscoveryCards.filter((c) => c.group === 'moods'),
    [genreDiscoveryCards]
  );

  const queueCandidate = Array.isArray(queue) ? queue[queueIndex] : null;
  const currentTrack = isStoredTrack(queueCandidate) ? queueCandidate : null;
  currentTrackIdRef.current = currentTrack?.id || null;
  const audioDspEnabled = shouldEngageOmniAudioDsp(
    audioLab.eqBands,
    audioLab.reverbEnabled,
    audioLab.reverbMix
  );
  const clearIframeStartTimeout = useCallback(() => {
    if (iframeStartTimeoutRef.current !== null) {
      window.clearTimeout(iframeStartTimeoutRef.current);
      iframeStartTimeoutRef.current = null;
    }
  }, []);

  const armIframeStartTimeout = useCallback(() => {
    clearIframeStartTimeout();
    const trackId = currentTrackIdRef.current;
    iframeStartTimeoutRef.current = window.setTimeout(() => {
      if (currentTrackIdRef.current !== trackId || !desiredPlayingRef.current) return;
      desiredPlayingRef.current = false;
      setIsBuffering(false);
      setIsPlaying(false);
      setPlaybackError(`${iframeFallbackReasonRef.current};IFRAME_START_TIMEOUT`);
    }, 15_000);
  }, [clearIframeStartTimeout]);

  const handleAudioPlayFailure = useCallback((error: unknown) => {
    const errorType = classifyAudioPlayError(error);
    if (errorType === 'aborted') return;
    if (errorType === 'autoplay-blocked') {
      desiredPlayingRef.current = false;
      setIsBuffering(false);
      setIsPlaying(false);
      setPlaybackError('AUDIO_AUTOPLAY_BLOCKED');
      return;
    }
    iframeFallbackReasonRef.current =
      error instanceof OmniMusicAudioStreamError
        ? `AUDIO_${error.code}`
        : 'AUDIO_PLAY_FAILED';
    setUseIframeFallback(true);
  }, []);
  const likedIdSet = useMemo(() => new Set(likedTracks.map((t) => t.id)), [likedTracks]);

  // Helper: Search YouTube Music directly, then use YouTube video search as a fallback.
  const fetchYouTubeMusicQuery = useCallback(async (query: string): Promise<OmniMusicTrack[]> => {
    const clean = query.trim();
    if (!clean) return [];
    try {
      const musicTracks = await searchYouTubeMusic(clean);
      const safeMusicTracks = Array.isArray(musicTracks)
        ? musicTracks.filter(isValidYouTubeTrack)
        : [];
      if (safeMusicTracks.length) {
        return deduplicateOmniMusicTracks(safeMusicTracks.map(toOmniMusicTrack));
      }
    } catch {
      const fallback = await searchYouTube(`${clean} official audio`, { type: 'video' });
      const safeItems = Array.isArray(fallback?.items)
        ? fallback.items.filter(isValidYouTubeTrack)
        : [];
      return deduplicateOmniMusicTracks(safeItems.map(toOmniMusicTrack));
    }
    const fallback = await searchYouTube(`${clean} official audio`, { type: 'video' });
    const safeItems = Array.isArray(fallback?.items)
      ? fallback.items.filter(isValidYouTubeTrack)
      : [];
    return deduplicateOmniMusicTracks(safeItems.map(toOmniMusicTrack));
  }, []);

  const handleSelectMood = useCallback(
    async (moodId: string) => {
      setActiveMoodId(moodId);
      setSelectedArtist(null);
      if (moodId === 'all') return;
      const mood = MOOD_FILTERS.find((m) => m.id === moodId);
      if (!mood?.query) return;
      setMoodLoading(true);
      setMusicDataError(null);
      try {
        const tracks = await fetchYouTubeMusicQuery(mood.query);
        setMoodTracks(tracks);
      } catch (error) {
        setMusicDataError(getYouTubeErrorCode(error));
      } finally {
        setMoodLoading(false);
      }
    },
    [fetchYouTubeMusicQuery]
  );

  const handleRunSearch = useCallback(
    async (query: string) => {
      const q = query.trim();
      setSearchInput(q);
      setSearchQuerySubmitted(q);
      if (!q) {
        setSearchResults([]);
        setSearchError(null);
        return;
      }
      setSearchLoading(true);
      setSearchError(null);
      try {
        const tracks = await fetchYouTubeMusicQuery(q);
        setSearchResults(tracks);
      } catch (error) {
        setSearchResults([]);
        setSearchError(getYouTubeErrorCode(error));
      } finally {
        setSearchLoading(false);
      }
    },
    [fetchYouTubeMusicQuery]
  );

  // Lazy Hardware-DAC Bypass Web Audio DSP Graph:
  // Only attaches AudioContext when EQ or Reverb is genuinely active. When flat/off, <audio> plays
  // directly through the OS hardware DAC with zero render-quantum underruns or mobile crackling.
  const ensureAudioDspConnected = useCallback(() => {
    const audioEl = audioRef.current;
    if (!audioEl) return;

    const lab = audioLabRef.current;
    const needsDsp = shouldEngageOmniAudioDsp(lab.eqBands, lab.reverbEnabled, lab.reverbMix);
    if (!needsDsp && !dspConnectedRef.current) {
      return;
    }

    if (dspConnectedRef.current) {
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      return;
    }

    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxCtor) return;

    try {
      // 'playback' latencyHint allocates a generous glitch-free audio buffer on mobile & desktop
      const ctx = new AudioCtxCtor({ latencyHint: 'playback' });
      const source = ctx.createMediaElementSource(audioEl);

      // Headroom pre-gain prevents positive EQ boosts from clipping into the soft-limiter
      const preGain = ctx.createGain();
      preGain.gain.value = computeSmartDspHeadroomGain(
        lab.eqBands,
        lab.reverbEnabled,
        lab.reverbMix
      );

      const filters = MOCHY_EQ_FREQUENCIES.map((freq, idx) => {
        const f = ctx.createBiquadFilter();
        f.type = idx === 0 ? 'lowshelf' : idx === 4 ? 'highshelf' : 'peaking';
        f.frequency.value = freq;
        f.Q.value = 1.05;
        f.gain.value = eqBandsRef.current[idx] || 0;
        return f;
      });

      source.connect(preGain);
      for (let i = 0; i < filters.length; i++) {
        if (i === 0) preGain.connect(filters[0]);
        else filters[i - 1].connect(filters[i]);
      }

      const lastEq = filters[filters.length - 1];
      const dryGain = ctx.createGain();
      const wetGain = ctx.createGain();
      const convolver = ctx.createConvolver();
      convolver.buffer = createSyntheticImpulse(ctx, 1.4, 2.4);

      // Master DynamicsCompressorNode soft-limiter eliminates harsh digital clipping ("rè rè")
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -2.0;
      limiter.knee.value = 8;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.14;

      const masterGain = ctx.createGain();
      masterGain.gain.value = mutedRef.current ? 0 : volumeRef.current;

      const reverbActive = lab.reverbEnabled && lab.reverbMix > 0;
      const mix = reverbActive ? Math.min(0.75, Math.max(0, lab.reverbMix / 100)) : 0;
      dryGain.gain.value = 1 - mix * 0.42;
      wetGain.gain.value = mix * 0.62;

      lastEq.connect(dryGain);
      dryGain.connect(limiter);
      limiter.connect(masterGain);
      masterGain.connect(ctx.destination);

      // Only wire ConvolverNode into the graph when Reverb is actively enabled (0% wasted FFT CPU when off)
      if (reverbActive) {
        lastEq.connect(convolver);
        convolver.connect(wetGain);
        wetGain.connect(limiter);
        reverbWiredRef.current = true;
      } else {
        reverbWiredRef.current = false;
      }

      // Let masterGain handle volume smoothly without double-attenuating native <audio>
      audioEl.volume = 1;

      audioCtxRef.current = ctx;
      preGainRef.current = preGain;
      eqFiltersRef.current = filters;
      dryGainRef.current = dryGain;
      wetGainRef.current = wetGain;
      limiterRef.current = limiter;
      masterGainRef.current = masterGain;
      convolverRef.current = convolver;
      dspConnectedRef.current = true;
    } catch {
      // Safe fallback: native HTML5 audio plays cleanly through OS hardware DAC
    }
  }, []);

  useEffect(() => {
    const needsDsp = shouldEngageOmniAudioDsp(
      audioLab.eqBands,
      audioLab.reverbEnabled,
      audioLab.reverbMix
    );
    if (needsDsp && !dspConnectedRef.current && currentTrack?.id) {
      ensureAudioDspConnected();
    }

    const ctx = audioCtxRef.current;
    if (!ctx) return;

    const now = ctx.currentTime;
    if (preGainRef.current) {
      const headroom = computeSmartDspHeadroomGain(
        audioLab.eqBands,
        audioLab.reverbEnabled,
        audioLab.reverbMix
      );
      preGainRef.current.gain.setTargetAtTime(headroom, now, 0.04);
    }

    eqFiltersRef.current.forEach((filter, idx) => {
      const target = audioLab.eqBands[idx] || 0;
      filter.gain.setTargetAtTime(target, now, 0.04);
    });

    const lastEq = eqFiltersRef.current[eqFiltersRef.current.length - 1];
    const conv = convolverRef.current;
    const wetGain = wetGainRef.current;
    const dryGain = dryGainRef.current;
    const limiter = limiterRef.current;
    const reverbActive = audioLab.reverbEnabled && audioLab.reverbMix > 0;

    if (lastEq && conv && wetGain && limiter) {
      if (reverbActive && !reverbWiredRef.current) {
        try {
          lastEq.connect(conv);
          conv.connect(wetGain);
          wetGain.connect(limiter);
          reverbWiredRef.current = true;
        } catch {}
      } else if (!reverbActive && reverbWiredRef.current) {
        try {
          lastEq.disconnect(conv);
          conv.disconnect();
          wetGain.disconnect();
          reverbWiredRef.current = false;
        } catch {}
      }
    }

    if (dryGain && wetGain) {
      const mix = reverbActive ? Math.min(0.75, Math.max(0, audioLab.reverbMix / 100)) : 0;
      dryGain.gain.setTargetAtTime(1 - mix * 0.42, now, 0.05);
      wetGain.gain.setTargetAtTime(mix * 0.62, now, 0.05);
    }
  }, [audioLab.eqBands, audioLab.reverbEnabled, audioLab.reverbMix, currentTrack?.id, ensureAudioDspConnected]);

  useEffect(() => {
    const ctx = audioCtxRef.current;
    const conv = convolverRef.current;
    if (!ctx || !conv || !audioLab.reverbEnabled) return;
    const baseSec =
      audioLab.reverbRoom === 'hall'
        ? 2.8
        : audioLab.reverbRoom === 'plate'
        ? 2.0
        : audioLab.reverbRoom === 'studio'
        ? 1.1
        : 1.5;
    const scaledSec = Math.max(0.45, baseSec * (0.45 + (audioLab.reverbSize / 100) * 0.9));
    const decay = audioLab.reverbRoom === 'plate' ? 1.8 : 2.5;
    try {
      conv.buffer = createSyntheticImpulse(ctx, scaledSec, decay);
    } catch {}
  }, [audioLab.reverbRoom, audioLab.reverbSize, audioLab.reverbEnabled]);

  useEffect(() => {
    const targetVol = muted ? 0 : volume;
    if (dspConnectedRef.current && masterGainRef.current && audioCtxRef.current) {
      masterGainRef.current.gain.setTargetAtTime(targetVol, audioCtxRef.current.currentTime, 0.025);
    } else if (audioRef.current) {
      audioRef.current.volume = targetVol;
    }
  }, [volume, muted]);

  // Smooth 60fps lyric & progress clock when fullscreen player is open & playing
  useEffect(() => {
    if (!isPlaying || !playerExpanded) return;
    let rafId = 0;
    let lastEmit = 0;
    const tick = (ts: number) => {
      const el = audioRef.current;
      const iframeTime = useIframeFallback
        ? iframePlayerRef.current?.getCurrentTime()
        : undefined;
      if (
        ts - lastEmit >= 50 &&
        (useIframeFallback
          ? Number.isFinite(iframeTime)
          : Boolean(el && !el.paused))
      ) {
        lastEmit = ts;
        setCurrentTime(useIframeFallback ? iframeTime || 0 : el?.currentTime || 0);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, playerExpanded, useIframeFallback]);

  useEffect(() => {
    if (!useIframeFallback) return;
    const timerId = window.setInterval(() => {
      const player = iframePlayerRef.current;
      if (!player) return;
      const time = player.getCurrentTime();
      const length = player.getDuration();
      if (Number.isFinite(time)) setCurrentTime(time);
      if (Number.isFinite(length) && length > 0) setDuration(length);
    }, 250);
    return () => window.clearInterval(timerId);
  }, [useIframeFallback]);

  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setListeningSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  const playTrackInQueue = useCallback(
    (tracks: OmniMusicTrack[], startIndex = 0, expandOverlay = false, forceRestart = false) => {
      const cleanList = deduplicateOmniMusicTracks(tracks);
      if (cleanList.length === 0) return;
      const safeIdx = Math.max(0, Math.min(cleanList.length - 1, startIndex));
      const chosen = cleanList[safeIdx];

      if (forceRestart && currentTrack?.id === chosen.id && audioRef.current) {
        desiredPlayingRef.current = true;
        setQueue(cleanList);
        setQueueIndex(safeIdx);
        setCurrentTime(0);
        setPlaybackError(null);
        setIsBuffering(useIframeFallback);
        setIsPlaying(true);
        if (expandOverlay) setPlayerExpanded(true);
        if (useIframeFallback) {
          armIframeStartTimeout();
          iframePlayerRef.current?.seekTo(0, true);
          iframePlayerRef.current?.playVideo();
        } else {
          audioRef.current.currentTime = 0;
          audioRef.current.play().catch(handleAudioPlayFailure);
        }
        return;
      }

      // Toggle pause/resume cleanly if user clicks the exact same track already loaded
      if (!forceRestart && currentTrack?.id === chosen.id && audioRef.current) {
        if (expandOverlay) setPlayerExpanded(true);
        if (isPlaying) {
          desiredPlayingRef.current = false;
          if (useIframeFallback) clearIframeStartTimeout();
          if (useIframeFallback) iframePlayerRef.current?.pauseVideo();
          else audioRef.current.pause();
          setIsPlaying(false);
        } else {
          onPlaybackStarted?.();
          setPlaybackError(null);
          desiredPlayingRef.current = true;
          if (useIframeFallback) {
            armIframeStartTimeout();
            iframePlayerRef.current?.playVideo();
          } else {
            ensureAudioDspConnected();
            if (audioCtxRef.current?.state === 'suspended') {
              audioCtxRef.current.resume().catch(() => {});
            }
            audioRef.current.play().catch(handleAudioPlayFailure);
          }
        }
        return;
      }

      onPlaybackStarted?.();
      clearIframeStartTimeout();
      iframePlayerRef.current?.pauseVideo();
      audioRef.current?.pause();
      desiredPlayingRef.current = true;
      pendingResumeTimeRef.current = null;
      setPlaybackError(null);
      setUseIframeFallback(false);
      setQueue(cleanList);
      setQueueIndex(safeIdx);
      setCurrentTime(0);
      setDuration(chosen.duration || 0);
      setIsBuffering(true);
      setIsPlaying(true);
      if (expandOverlay) setPlayerExpanded(true);

      setRecentTracks((prev) => [
        chosen,
        ...prev.filter((x) => x.id !== chosen.id),
      ].slice(0, 36));

      const nextItem = cleanList[(safeIdx + 1) % cleanList.length];
      if (nextItem && nextItem.id !== chosen.id) {
        prewarmTrack(nextItem.id);
      }
    },
    [
      currentTrack?.id,
      ensureAudioDspConnected,
      armIframeStartTimeout,
      clearIframeStartTimeout,
      handleAudioPlayFailure,
      isPlaying,
      onPlaybackStarted,
      prewarmTrack,
      useIframeFallback,
    ]
  );

  // Quick YouTube / YouTube Music URL or Song Name Importer inside Library (Screenshot 2)
  const handleImportYouTubeTrack = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const raw = importInput.trim();
      if (!raw) return;
      setImportStatus(isVi ? 'Đang nhập từ YouTube Music...' : 'Importing from YouTube Music...');
      const directId = parseYouTubeUrlOrId(raw);
      const results = await fetchYouTubeMusicQuery(directId || raw);
      if (results.length > 0) {
        const imported = results[0];
        setLikedTracks((prev) => [imported, ...prev.filter((x) => x.id !== imported.id)]);
        playTrackInQueue(results, 0, false, true);
        setImportInput('');
        setImportStatus(
          isVi ? `Đã thêm & phát "${imported.title}"` : `Added & playing "${imported.title}"`
        );
      } else if (directId) {
        const directTrack: OmniMusicTrack = {
          id: directId,
          title: `YouTube Music (${directId})`,
          artist: 'YouTube Music',
          cover: `https://i.ytimg.com/vi/${directId}/hqdefault.jpg`,
          url: `https://music.youtube.com/watch?v=${directId}`,
          duration: 0,
          source: 'YouTube Music',
        };
        setLikedTracks((prev) => [directTrack, ...prev.filter((x) => x.id !== directId)]);
        playTrackInQueue([directTrack], 0, false, true);
        setImportInput('');
        setImportStatus(isVi ? 'Đã nhập link YouTube Music!' : 'Imported YouTube Music link!');
      } else {
        setImportStatus(
          isVi ? 'Không tìm thấy bài hát phù hợp, thử link hoặc tên khác.' : 'No track found, try another URL or title.'
        );
      }
    },
    [importInput, isVi, fetchYouTubeMusicQuery, playTrackInQueue]
  );

  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl || !currentTrack?.id || useIframeFallback) return;

    let cancelled = false;
    setPlaybackError(null);
    setIsBuffering(true);
    const forceRefresh = forceRefreshAudioRef.current;
    forceRefreshAudioRef.current = false;
    void getOmniMusicAudioStreamUrl(currentTrack.id, { forceRefresh }).then(
      (srcUrl) => {
        if (cancelled || currentTrackIdRef.current !== currentTrack.id) return;
        const prevSrc = audioEl.getAttribute('data-track-src');
        const corsMode = audioDspEnabled ? 'anonymous' : 'no-cors';
        const prevCorsMode = audioEl.getAttribute('data-audio-cors');
        if (
          prevSrc !== srcUrl ||
          prevCorsMode !== corsMode ||
          audioSourceTrackIdRef.current !== currentTrack.id
        ) {
          if (lastLoadedTrackIdRef.current === currentTrack.id && audioEl.currentTime > 1) {
            pendingResumeTimeRef.current = audioEl.currentTime;
          } else {
            pendingResumeTimeRef.current = null;
          }
          lastLoadedTrackIdRef.current = currentTrack.id;
          audioSourceTrackIdRef.current = currentTrack.id;
          audioEl.crossOrigin = audioDspEnabled ? 'anonymous' : null;
          audioEl.setAttribute('data-audio-cors', corsMode);
          audioEl.setAttribute('data-track-src', srcUrl);
          audioEl.src = srcUrl;
          audioEl.load();
        }

        ensureAudioDspConnected();
        if (audioCtxRef.current?.state === 'suspended') {
          audioCtxRef.current.resume().catch(() => {});
        }
        if (desiredPlayingRef.current) {
          audioEl.play().catch((error: unknown) => {
            if (!cancelled) handleAudioPlayFailure(error);
          });
        } else {
          setIsBuffering(false);
        }
      }
    ).catch((error: unknown) => {
      if (cancelled || currentTrackIdRef.current !== currentTrack.id) return;
      iframeFallbackReasonRef.current =
        error instanceof OmniMusicAudioStreamError
          ? `AUDIO_${error.code}`
          : 'AUDIO_RESOLUTION_FAILED';
      setUseIframeFallback(true);
    });
    return () => {
      cancelled = true;
    };
  }, [
    currentTrack?.id,
    audioRetrySignal,
    useIframeFallback,
    audioDspEnabled,
    ensureAudioDspConnected,
    handleAudioPlayFailure,
  ]);

  const handleRetryPlayback = useCallback(() => {
    if (!currentTrack) return;
    if (
      useIframeFallback &&
      iframePlayerRef.current &&
      playbackError?.includes('IFRAME_START_TIMEOUT')
    ) {
      desiredPlayingRef.current = true;
      setPlaybackError(null);
      setIsPlaying(true);
      setIsBuffering(true);
      armIframeStartTimeout();
      iframePlayerRef.current.playVideo();
      return;
    }
    iframePlayerRef.current?.pauseVideo();
    forceRefreshAudioRef.current = true;
    desiredPlayingRef.current = true;
    setPlaybackError(null);
    setUseIframeFallback(false);
    setIsPlaying(true);
    setIsBuffering(true);
    setAudioRetrySignal((signal) => signal + 1);
  }, [currentTrack, useIframeFallback, playbackError, armIframeStartTimeout]);

  const handleTogglePlay = useCallback(() => {
    const audioEl = audioRef.current;
    if (!audioEl || !currentTrack) {
      if (heroTrack) {
        playTrackInQueue(gachaPool, 0);
      }
      return;
    }
    if (useIframeFallback) {
      if (playbackError) {
        handleRetryPlayback();
        return;
      }
      if (isPlaying) {
        desiredPlayingRef.current = false;
        clearIframeStartTimeout();
        iframePlayerRef.current?.pauseVideo();
        setIsPlaying(false);
      } else {
        desiredPlayingRef.current = true;
        onPlaybackStarted?.();
        armIframeStartTimeout();
        iframePlayerRef.current?.playVideo();
      }
      return;
    }
    ensureAudioDspConnected();
    if (audioCtxRef.current?.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    if (isPlaying) {
      desiredPlayingRef.current = false;
      audioEl.pause();
      setIsPlaying(false);
    } else {
      onPlaybackStarted?.();
      desiredPlayingRef.current = true;
      audioEl.play().catch(handleAudioPlayFailure);
    }
  }, [
    audioRef,
    currentTrack,
    heroTrack,
    gachaPool,
    isPlaying,
    ensureAudioDspConnected,
    playTrackInQueue,
    onPlaybackStarted,
    useIframeFallback,
    playbackError,
    handleRetryPlayback,
    armIframeStartTimeout,
    clearIframeStartTimeout,
    handleAudioPlayFailure,
  ]);

  const handleMediaPlay = useCallback(() => {
    const audioEl = audioRef.current;
    if (!audioEl || !currentTrack) {
      if (heroTrack) {
        playTrackInQueue(gachaPool, 0);
      }
      return;
    }
    desiredPlayingRef.current = true;
    if (useIframeFallback) {
      if (playbackError) {
        handleRetryPlayback();
        return;
      }
      onPlaybackStarted?.();
      armIframeStartTimeout();
      iframePlayerRef.current?.playVideo();
      return;
    }
    ensureAudioDspConnected();
    if (audioCtxRef.current?.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    onPlaybackStarted?.();
    audioEl.play().catch(handleAudioPlayFailure);
  }, [
    currentTrack,
    heroTrack,
    gachaPool,
    ensureAudioDspConnected,
    playTrackInQueue,
    onPlaybackStarted,
    useIframeFallback,
    playbackError,
    handleRetryPlayback,
    armIframeStartTimeout,
    handleAudioPlayFailure,
  ]);

  const handleMediaPause = useCallback(() => {
    desiredPlayingRef.current = false;
    clearIframeStartTimeout();
    iframePlayerRef.current?.pauseVideo();
    const audioEl = audioRef.current;
    if (audioEl) {
      audioEl.pause();
    }
    setIsPlaying(false);
  }, [clearIframeStartTimeout]);

  const handleStepTrack = useCallback(
    (delta: 1 | -1) => {
      if (queue.length === 0) return;
      if (delta === -1 && currentTime > 4 && audioRef.current) {
        if (useIframeFallback) iframePlayerRef.current?.seekTo(0, true);
        else audioRef.current.currentTime = 0;
        setCurrentTime(0);
        return;
      }
      let nextIdx = queueIndex + delta;
      if (shuffle && queue.length > 1) {
        nextIdx = Math.floor(Math.random() * queue.length);
        if (nextIdx === queueIndex) nextIdx = (queueIndex + 1) % queue.length;
      } else if (nextIdx >= queue.length) {
        nextIdx = 0;
      } else if (nextIdx < 0) {
        nextIdx = queue.length - 1;
      }
      playTrackInQueue(queue, nextIdx, false, true);
    },
    [queue, queueIndex, currentTime, shuffle, playTrackInQueue, useIframeFallback]
  );
  handleStepTrackRef.current = handleStepTrack;

  const handleSeek = useCallback((sec: number) => {
    if (!Number.isFinite(sec)) return;
    const clamped =
      duration > 0 ? Math.min(duration, Math.max(0, sec)) : Math.max(0, sec);
    if (useIframeFallback) {
      iframePlayerRef.current?.seekTo(clamped, true);
    } else if (audioRef.current) {
      audioRef.current.currentTime = clamped;
    } else {
      return;
    }
    setCurrentTime(clamped);
    updateMediaSessionPositionState(
      clamped,
      duration,
      useIframeFallback ? iframePlayerRef.current?.getPlaybackRate() || 1 : audioRef.current?.playbackRate || 1
    );
  }, [duration, useIframeFallback]);

  useEffect(() => {
    if (!useIframeFallback || !currentTrack?.id) return;
    let cancelled = false;
    let player: OmniIframePlayer | null = null;
    iframeEndedHandledRef.current = false;
    setPlaybackError(null);
    setIsBuffering(true);

    void loadYouTubeIframeAPI()
      .then((YT) => {
        if (
          cancelled ||
          currentTrackIdRef.current !== currentTrack.id ||
          !iframeHostRef.current
        ) return;
        const host = iframeHostRef.current;
        const target = document.createElement('div');
        host.replaceChildren(target);
        player = new YT.Player(target, {
          width: '200',
          height: '200',
          videoId: currentTrack.id,
          playerVars: {
            autoplay: 0,
            controls: 0,
            playsinline: 1,
            disablekb: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (event: { target: OmniIframePlayer }) => {
              if (cancelled || currentTrackIdRef.current !== currentTrack.id) return;
              iframePlayerRef.current = event.target;
              event.target.setVolume(mutedRef.current ? 0 : Math.round(volumeRef.current * 100));
              if (currentTime > 0) event.target.seekTo(currentTime, true);
              if (desiredPlayingRef.current) {
                armIframeStartTimeout();
                event.target.playVideo();
              }
              else setIsBuffering(false);
            },
            onStateChange: (event: { data: number; target: OmniIframePlayer }) => {
              if (cancelled || currentTrackIdRef.current !== currentTrack.id) return;
              const nextDuration = event.target.getDuration();
              if (Number.isFinite(nextDuration) && nextDuration > 0) {
                setDuration(nextDuration);
              }
              if (event.data === 1) {
                clearIframeStartTimeout();
                iframeEndedHandledRef.current = false;
                setIsBuffering(false);
                setPlaybackError(null);
                setIsPlaying(true);
                onPlaybackStartedRef.current?.();
              } else if (event.data === 3 || event.data === -1 || event.data === 5) {
                setIsBuffering(true);
              } else if (event.data === 2) {
                setIsBuffering(false);
                setIsPlaying(false);
              } else if (event.data === 0 && !iframeEndedHandledRef.current) {
                iframeEndedHandledRef.current = true;
                const state = iframePlaybackStateRef.current;
                if (state.repeatMode === 'one') {
                  event.target.seekTo(0, true);
                  event.target.playVideo();
                } else if (
                  state.repeatMode === 'all' ||
                  state.queueIndex < state.queueLength - 1
                ) {
                  handleStepTrackRef.current(1);
                } else {
                  desiredPlayingRef.current = false;
                  setIsPlaying(false);
                }
              }
            },
            onError: (event: { data: number }) => {
              if (cancelled || currentTrackIdRef.current !== currentTrack.id) return;
              clearIframeStartTimeout();
              desiredPlayingRef.current = false;
              setIsBuffering(false);
              setIsPlaying(false);
              setPlaybackError(
                `${iframeFallbackReasonRef.current};IFRAME_ERROR_${Number(event.data) || 'UNKNOWN'}`
              );
            },
          },
        }) as OmniIframePlayer;
        iframePlayerRef.current = player;
      })
      .catch((error: unknown) => {
        if (cancelled || currentTrackIdRef.current !== currentTrack.id) return;
        const code =
          error instanceof Error && error.message.toLowerCase().includes('timeout')
            ? 'API_TIMEOUT'
            : 'API_LOAD_FAILED';
        desiredPlayingRef.current = false;
        setIsBuffering(false);
        setIsPlaying(false);
        setPlaybackError(`${iframeFallbackReasonRef.current};IFRAME_${code}`);
      });

    return () => {
      cancelled = true;
      clearIframeStartTimeout();
      if (iframePlayerRef.current === player) iframePlayerRef.current = null;
      player?.destroy();
      iframeHostRef.current?.replaceChildren();
    };
  }, [
    useIframeFallback,
    currentTrack?.id,
    armIframeStartTimeout,
    clearIframeStartTimeout,
  ]);

  useEffect(() => {
    if (useIframeFallback) {
      iframePlayerRef.current?.setVolume(muted ? 0 : Math.round(volume * 100));
    }
  }, [useIframeFallback, volume, muted]);

  // Full Android / Capacitor Lock-Screen & Notification Media Session synchronization
  useEffect(() => {
    if (!currentTrack) {
      clearBrowserMediaSession();
      return;
    }
    const audioEl = audioRef.current;
    updateBrowserMediaSession({
      title: currentTrack.title,
      artist: currentTrack.artist,
      album: currentTrack.album || 'Omni Music · YouTube Music',
      artworkUrl: upgradeYouTubeThumbnailUrl(currentTrack.cover, currentTrack.id),
      isPlaying,
      duration: duration > 0 ? duration : undefined,
      position: useIframeFallback ? currentTime : audioEl?.currentTime ?? 0,
      playbackRate: useIframeFallback
        ? iframePlayerRef.current?.getPlaybackRate() || 1
        : audioEl?.playbackRate || 1,
      onPlay: handleMediaPlay,
      onPause: handleMediaPause,
      onPreviousTrack: () => handleStepTrack(-1),
      onNextTrack: () => handleStepTrack(1),
      onSeekTo: handleSeek,
      onSeekBackward: (offset) => {
        const cur = useIframeFallback ? currentTime : audioRef.current?.currentTime ?? 0;
        handleSeek(Math.max(0, cur - offset));
      },
      onSeekForward: (offset) => {
        const cur = useIframeFallback ? currentTime : audioRef.current?.currentTime ?? 0;
        handleSeek(cur + offset);
      },
    });
  }, [
    currentTrack,
    isPlaying,
    duration,
    handleMediaPlay,
    handleMediaPause,
    handleStepTrack,
    handleSeek,
    currentTime,
    useIframeFallback,
  ]);

  // Keep Android lock-screen scrub bar synced once per integer second
  const wholeCurrentSecond = Math.floor(currentTime);
  useEffect(() => {
    if (!currentTrack || duration <= 0) return;
    updateMediaSessionPositionState(
      wholeCurrentSecond,
      duration,
      useIframeFallback ? iframePlayerRef.current?.getPlaybackRate() || 1 : audioRef.current?.playbackRate || 1
    );
  }, [currentTrack?.id, wholeCurrentSecond, duration, useIframeFallback]);

  // Clean up Media Session handlers when Omni Music unmounts
  useEffect(() => {
    return () => {
      clearBrowserMediaSession();
    };
  }, []);

  const handleToggleLike = useCallback((track: OmniMusicTrack) => {
    setLikedTracks((prev) => {
      if (prev.some((x) => x.id === track.id)) {
        return prev.filter((x) => x.id !== track.id);
      }
      return [track, ...prev];
    });
  }, []);

  const handlePlaySavedPlaylist = useCallback(
    (pl: SavedMusicPlaylist) => {
      const tracks: OmniMusicTrack[] = pl.tracks.map((t) => ({
        id: t.videoId,
        title: t.title,
        artist: t.author,
        cover: t.cover,
        url: t.url,
        duration: t.duration,
        views: t.views,
        viewText: t.viewText,
        source: 'YouTube Music',
      }));
      if (tracks.length > 0) {
        playTrackInQueue(tracks, 0, false);
      }
    },
    [playTrackInQueue]
  );

  const filteredLiked = useMemo(
    () => filterLibraryTracks(likedTracks, librarySearch),
    [likedTracks, librarySearch]
  );
  const filteredRecent = useMemo(
    () => filterLibraryTracks(recentTracks, librarySearch),
    [recentTracks, librarySearch]
  );
  const filteredPlaylists = useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    if (!q) return savedMusicPlaylists;
    return savedMusicPlaylists.filter((p) => p.name.toLowerCase().includes(q));
  }, [savedMusicPlaylists, librarySearch]);

  // 4 Signature Mochy Navigation Destinations (Home, Search, Library, Hub/Audio Lab with Mochy Emblem!)
  const navItems: {
    id: OmniMusicSubTab;
    labelVi: string;
    labelEn: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'home', labelVi: 'Trang chủ', labelEn: 'Home', icon: Home },
    { id: 'search', labelVi: 'Tìm kiếm', labelEn: 'Search', icon: Search },
    { id: 'library', labelVi: 'Thư viện', labelEn: 'Library', icon: Library },
    { id: 'audioLab', labelVi: 'Hồ sơ & DSP', labelEn: 'Hub & DSP', icon: OmniMusicEmblem },
  ];

  const safeCurrentTime = Number.isFinite(currentTime) && currentTime >= 0 ? currentTime : 0;
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const miniProgressPct =
    safeDuration > 0
      ? Math.min(100, Math.max(0, (safeCurrentTime / safeDuration) * 100))
      : 0;

  // Library bento cover helpers (tilted fanned covers matching Screenshot 2!)
  const songBentoCovers = (likedTracks.length > 0 ? likedTracks : allHomeTracks).slice(0, 2);
  const playlistBentoCovers = savedMusicPlaylists
    .map((p) => p.tracks[0])
    .filter(Boolean)
    .slice(0, 2);
  const albumBentoCovers = albums2026.slice(0, 2);
  const artistBentoCovers = topArtists.slice(0, 2);

  return (
    <div
      data-testid="omni-music-root"
      className="omni-media-font isolate relative min-h-[100dvh] bg-black text-white"
    >
      {currentTrack && (
        <div aria-hidden="true" className="omni-music-ambient-layer">
          <img
            key={currentTrack.id}
            src={upgradeYouTubeThumbnailUrl(currentTrack.cover, currentTrack.id)}
            alt=""
            referrerPolicy="no-referrer"
            className="omni-music-ambient-cover"
          />
          <div className="omni-music-ambient-shade" />
        </div>
      )}

      {/* Hidden Real Audio Element wired to YouTube Music Stream + Web Audio DSP */}
      <audio
        ref={audioRef}
        preload="auto"
        onPlaying={() => {
          setIsBuffering(false);
          setPlaybackError(null);
          setIsPlaying(true);
        }}
        onWaiting={() => {
          if (desiredPlayingRef.current && !useIframeFallback) setIsBuffering(true);
        }}
        onPause={() => {
          if (!useIframeFallback && !desiredPlayingRef.current) {
            setIsBuffering(false);
            setIsPlaying(false);
          }
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          const d = el.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
          if (pendingResumeTimeRef.current && pendingResumeTimeRef.current > 1) {
            const target = Math.min(pendingResumeTimeRef.current, Math.max(0, (d || 9999) - 1));
            el.currentTime = target;
            setCurrentTime(target);
            pendingResumeTimeRef.current = null;
          }
        }}
        onEnded={() => {
          if (repeatMode === 'one' && audioRef.current) {
            desiredPlayingRef.current = true;
            audioRef.current.currentTime = 0;
            audioRef.current.play().catch(() => {});
            return;
          }
          if (repeatMode === 'all' || queueIndex < queue.length - 1) {
            handleStepTrack(1);
          } else {
            setIsPlaying(false);
          }
        }}
        onError={(event) => {
          if (useIframeFallback || audioSourceTrackIdRef.current !== currentTrack?.id) return;
          const mediaError = event.currentTarget.error;
          const code = mediaError?.code ? `AUDIO_MEDIA_${mediaError.code}` : 'AUDIO_MEDIA_UNKNOWN';
          iframeFallbackReasonRef.current = code;
          desiredPlayingRef.current = true;
          setUseIframeFallback(true);
          setIsBuffering(true);
        }}
      />
      <div
        ref={iframeHostRef}
        aria-hidden="true"
        className="omni-music-iframe-audio-host"
      />

      {/* Main Content Container */}
      <div
        className={`relative z-10 max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 ${
          !selectedArtist && subTab === 'home'
            ? 'pt-0'
            : 'pt-[calc(4.5rem+env(safe-area-inset-top,0px))]'
        } pb-[calc(165px+env(safe-area-inset-bottom,0px))] space-y-8`}
      >
        {/* Transparent overlay top bar */}
        <header
          data-testid="omni-music-sticky-header"
          className="absolute inset-x-0 top-[env(safe-area-inset-top,0px)] z-20 px-4 sm:px-6 lg:px-8 pt-2.5 sm:pt-3 flex items-center justify-between gap-3"
        >
          <button
            type="button"
            onClick={() => {
              setSelectedArtist(null);
              setSubTab('home');
            }}
            className="relative z-10 flex items-center gap-2.5 text-left cursor-pointer group shrink-0"
          >
            <span className="flex w-9 h-9 rounded-full text-white items-center justify-center group-hover:scale-[1.04] transition-transform duration-200 drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)]">
              <OmniMusicEmblem className="w-6 h-6" />
            </span>
            <div className="hidden sm:block leading-none">
              <div className="font-display-rounded text-[18px] lg:text-[19px] font-extrabold tracking-[-0.03em] text-white">
                {selectedArtist?.name ||
                  (subTab === 'home'
                    ? isVi
                      ? 'Trang chủ'
                      : 'Home'
                    : subTab === 'search'
                    ? isVi
                      ? 'Tìm kiếm'
                      : 'Search'
                    : subTab === 'library'
                    ? isVi
                      ? 'Thư viện'
                      : 'Library'
                    : isVi
                    ? 'Hồ sơ & DSP'
                    : 'Audio Lab')}
              </div>
              <div className="hidden lg:block text-[11px] font-medium text-white/55 mt-0.5">
                {isVi ? 'Nguồn phát YouTube Music' : 'Powered by YouTube Music'}
              </div>
            </div>
          </button>

          {/* Desktop & Tablet Pill Nav (Rule 2: mochy-nested-card inside blurred sticky header — zero nested blur!) */}
          <nav
            aria-label={isVi ? 'Điều hướng Omni Music' : 'Omni Music navigation'}
            className="relative z-10 hidden md:flex items-center gap-1 p-1.5 rounded-full mochy-nested-card"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = subTab === item.id && !selectedArtist;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`omni-music-subtab-${item.id}`}
                  onClick={() => {
                    setSelectedArtist(null);
                    setSubTab(item.id);
                  }}
                  className={`h-9 px-3 lg:px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 lg:gap-2 transition-all duration-200 whitespace-nowrap cursor-pointer ${
                    active
                      ? 'mochy-liquid-pill-active text-white'
                      : 'text-white/70 hover:text-white hover:bg-white/[0.08]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{isVi ? item.labelVi : item.labelEn}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Quick Action Pills (Rule 2: mochy-nested-pill inside blurred sticky header) */}
          <div className="relative z-10 flex items-center gap-2 shrink-0">
            {onBackToOmniTube && (
              <button
                type="button"
                data-testid="omni-music-back-to-omnitube"
                onClick={onBackToOmniTube}
                aria-label={isVi ? 'Quay lại OmniTube' : 'Back to OmniTube'}
                className="hidden h-9 px-3 rounded-full mochy-nested-pill text-[11.5px] font-bold text-white/95 items-center gap-1.5 active:scale-95 transition cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>OmniTube</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSelectedArtist(null);
                setSubTab('audioLab');
              }}
              className="hidden xl:inline-flex h-9 px-3.5 rounded-full mochy-nested-pill text-[12px] font-num-rounded font-bold text-white/90 items-center gap-2 transition cursor-pointer"
            >
              <span>{getAudioStreamSpecs(audioLab.audioFormat).shortBadge}</span>
            </button>
            <button
              type="button"
              data-testid="omni-music-refresh-btn"
              onClick={() => {
                pulseIcon('refresh');
                onRefreshMusicFeed();
                void loadDiscoveryBootstrap();
                if (activeMoodId !== 'all') {
                  void handleSelectMood(activeMoodId);
                }
              }}
              aria-label={isVi ? 'Làm mới bảng xếp hạng YouTube Music' : 'Refresh YouTube Music charts'}
              className="w-9 h-9 rounded-full mochy-nested-pill text-white/90 hover:text-white flex items-center justify-center transition cursor-pointer"
            >
              <AnimatedActionIcon kind="refresh" pulseKey={pulses.refresh} tone="light" compact>
                <RefreshCw className={`w-4 h-4 ${musicLoading || bootstrapLoading ? 'animate-spin' : ''}`} />
              </AnimatedActionIcon>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedArtist(null);
                setSubTab('audioLab');
              }}
              aria-label={isVi ? 'Hồ sơ & DSP' : 'Profile & DSP'}
              className="w-9 h-9 rounded-full border border-white/20 bg-white/[0.12] text-white text-xs font-display-rounded font-extrabold flex items-center justify-center cursor-pointer shadow-[0_2px_12px_rgba(0,0,0,0.4)]"
            >
              {(userProfile.displayName || 'O').slice(0, 1).toUpperCase()}
            </button>
          </div>
        </header>

        {/* ===================== ARTIST DETAIL VIEW ===================== */}
        {selectedArtist && (
          <section data-testid="omni-music-artist-view" className="space-y-6 mochy-view-enter">
            <div className="relative rounded-[24px] mochy-liquid-glass overflow-hidden min-h-[290px] sm:min-h-[340px] flex flex-col justify-between p-5 sm:p-8">
              <img
                src={upgradeYouTubeThumbnailUrl(selectedArtist.banner, selectedArtist.featuredRelease.id)}
                alt={selectedArtist.name}
                referrerPolicy="no-referrer"
                onError={(e) => handleYouTubeThumbError(e.currentTarget, selectedArtist.featuredRelease.id)}
                className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-50 scale-105"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/25"
              />

              <div className="relative z-10 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setSelectedArtist(null)}
                  className="h-9 px-3.5 rounded-full mochy-liquid-pill text-xs font-semibold text-white inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{isVi ? 'Quay lại' : 'Back'}</span>
                </button>
              </div>

              <div className="relative z-10 mt-10 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
                <div className="flex items-end gap-4 min-w-0">
                  <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden ring-2 ring-white/25 bg-zinc-900 shrink-0 shadow-2xl">
                    <img
                      src={upgradeYouTubeThumbnailUrl(selectedArtist.avatar, selectedArtist.featuredRelease.id)}
                      alt={selectedArtist.name}
                      referrerPolicy="no-referrer"
                      onError={(e) => handleYouTubeThumbError(e.currentTarget, selectedArtist.featuredRelease.id)}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-[28px] sm:text-[42px] font-bold text-white tracking-[-0.04em] leading-[1.04] truncate">
                      {selectedArtist.name}
                    </h1>
                    <p className="mt-1.5 text-xs sm:text-sm text-zinc-300 tabular-nums">
                      YouTube Music · {selectedArtist.trackCount} {isVi ? 'bài hát nổi bật' : 'top tracks'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => playTrackInQueue(selectedArtist.topSongs, 0)}
                    className="h-11 px-6 rounded-full bg-white hover:bg-zinc-200 text-black text-sm font-bold inline-flex items-center gap-2 transition active:scale-95 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>{isVi ? 'Phát ngay' : 'Play'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const shuffled = [...selectedArtist.topSongs].sort(() => Math.random() - 0.5);
                      playTrackInQueue(shuffled, 0);
                    }}
                    aria-label={isVi ? 'Trộn bài nghệ sĩ' : 'Shuffle artist'}
                    className="w-11 h-11 rounded-full mochy-liquid-pill text-white flex items-center justify-center transition cursor-pointer"
                  >
                    <Shuffle className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-4 space-y-2.5">
                <div className="text-xs font-medium text-zinc-400">
                  {isVi ? 'Phát hành nổi bật' : 'Featured release'}
                </div>
                <div className="p-4 sm:p-5 rounded-[24px] mochy-liquid-glass flex items-center gap-3.5">
                  <div className="w-16 h-16 rounded-[16px] overflow-hidden bg-zinc-900 shrink-0 shadow-md">
                    <img
                      src={upgradeYouTubeThumbnailUrl(
                        selectedArtist.featuredRelease.cover,
                        selectedArtist.featuredRelease.id
                      )}
                      alt={selectedArtist.featuredRelease.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => handleYouTubeThumbError(e.currentTarget, selectedArtist.featuredRelease.id)}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-white truncate">
                      {selectedArtist.featuredRelease.title}
                    </div>
                    <div className="text-xs text-zinc-400 mt-0.5">
                      {isVi ? 'Đĩa đơn · YouTube Music' : 'Single · YouTube Music'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => playTrackInQueue(selectedArtist.topSongs, 0)}
                    aria-label={isVi ? 'Phát đĩa đơn' : 'Play release'}
                    className="w-10 h-10 rounded-full bg-white text-black hover:scale-105 active:scale-95 flex items-center justify-center transition cursor-pointer shrink-0"
                  >
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </button>
                </div>
              </div>

              <div className="lg:col-span-8 space-y-2.5">
                <div className="text-xs font-medium text-zinc-400">
                  {isVi ? 'Bài hát hàng đầu' : 'Top songs'}
                </div>
                <div className="rounded-[24px] mochy-liquid-glass divide-y divide-white/[0.06] overflow-hidden">
                  {selectedArtist.topSongs.map((song, idx) => {
                    const active = currentTrack?.id === song.id;
                    const liked = likedIdSet.has(song.id);
                    return (
                      <div
                        key={song.id}
                        style={{ '--mochy-i': idx } as React.CSSProperties}
                        className={`mochy-stagger-in px-3.5 py-2.5 flex items-center gap-3 transition ${
                          active ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => playTrackInQueue(selectedArtist.topSongs, idx)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <span className="w-5 text-center text-xs font-mono text-zinc-500 tabular-nums shrink-0">
                            {idx + 1}
                          </span>
                          <div className="w-11 h-11 rounded-xl overflow-hidden bg-zinc-900 shrink-0">
                            <img
                              src={upgradeYouTubeThumbnailUrl(song.cover, song.id)}
                              alt={song.title}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              onError={(e) => handleYouTubeThumbError(e.currentTarget, song.id)}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-white truncate">
                              {song.title}
                            </div>
                            <div className="text-xs text-zinc-400 truncate">
                              {song.artist}
                              {song.viewText ? ` · ${song.viewText}` : ''}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleLike(song)}
                          aria-label={liked ? (isVi ? 'Bỏ thích' : 'Unlike') : isVi ? 'Thích' : 'Like'}
                          className={`w-9 h-9 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 ${
                            liked ? 'text-white bg-white/[0.12]' : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ===================== SUB-VIEW 1: HOME (Screenshot 1 Gacha + Multi-Shelf Discovery) ===================== */}
        {!selectedArtist && subTab === 'home' && (
          <div data-testid="omni-music-home-view" className="space-y-9 mochy-view-enter">
            <section
              data-testid="omni-music-hero-card"
              className="relative left-1/2 -translate-x-1/2 w-screen h-[56dvh] min-h-[410px] max-h-[720px] overflow-hidden bg-[#101014]"
            >
              {heroTrack && (
                <img
                  src={upgradeYouTubeThumbnailUrl(heroTrack.cover, heroTrack.id)}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={(event) => handleYouTubeThumbError(event.currentTarget, heroTrack.id)}
                  className="absolute inset-0 h-full w-full object-cover object-center"
                />
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0.05) 30%, rgba(0,0,0,0.72) 72%, #000000 100%)',
                }}
              />
              <div className="absolute inset-x-4 bottom-8 z-10 sm:inset-x-8 sm:bottom-10 lg:inset-x-[max(2rem,calc((100vw-1280px)/2))]">
                <p className="text-sm text-white/70">
                  {isVi ? 'Vì bạn hay nghe ' : 'Because you listen to '}
                  <span className="font-bold text-white">{heroTrack?.artist || 'YouTube Music'}</span>
                </p>
                <h1 className="mt-2 line-clamp-2 max-w-3xl font-display-rounded text-[34px] font-extrabold leading-[1.05] tracking-[-0.04em] text-white drop-shadow-[0_3px_18px_rgba(0,0,0,0.5)] sm:text-5xl">
                  {heroTrack?.title || (isVi ? 'Khám phá âm nhạc mới' : 'Discover new music')}
                </h1>
                <button
                  type="button"
                  data-testid="omni-music-hero-play-btn"
                  disabled={!heroTrack}
                  onClick={() => {
                    if (heroTrack) playTrackInQueue(gachaPool, 0);
                  }}
                  className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-[rgba(255,255,255,0.78)] px-5 text-sm font-bold text-[#111] transition hover:bg-white active:scale-95 disabled:opacity-50"
                >
                  <Play className="h-4 w-4 fill-current" />
                  {isVi ? 'Phát' : 'Play'}
                </button>
              </div>
            </section>

            {/* ==================== PHÁT GẦN ĐÂY & WARM-GOLD LIKED TILE ==================== */}
            <section className="space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setLibraryFilter('recent');
                    setSubTab('library');
                  }}
                  className="font-display-rounded inline-flex items-center gap-1.5 text-[22px] sm:text-[25px] font-extrabold text-white tracking-[-0.03em] hover:text-zinc-200 transition cursor-pointer"
                >
                  <span>{isVi ? 'Phát gần đây' : 'Recently Played'}</span>
                  <ChevronRight className="w-5 h-5 text-white/45" />
                </button>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-zinc-400 tabular-nums hidden sm:inline">
                    {recentTracks.length > 0
                      ? `${recentTracks.length} ${isVi ? 'bài gần đây' : 'recent'}`
                      : isVi
                      ? 'Đề xuất tức thì'
                      : 'Instant picks'}
                  </span>
                  <div className="hidden sm:flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => scrollHorizontalShelf('recent-row', -420)}
                      aria-label={isVi ? 'Cuộn trái Phát gần đây' : 'Scroll recently played left'}
                      className="w-8 h-8 rounded-full mochy-liquid-pill text-white/80 hover:text-white flex items-center justify-center transition cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollHorizontalShelf('recent-row', 420)}
                      aria-label={isVi ? 'Cuộn phải Phát gần đây' : 'Scroll recently played right'}
                      className="w-8 h-8 rounded-full mochy-liquid-pill text-white/80 hover:text-white flex items-center justify-center transition cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div
                ref={(el) => {
                  shelfScrollRefs.current['recent-row'] = el;
                }}
                data-testid="omni-music-recent-shelf"
                className="flex items-stretch gap-3.5 overflow-x-auto no-scrollbar pb-2 scroll-smooth snap-x snap-mandatory"
              >
                {/* Iconic Mochy Warm Olive-Gold Frosted Liked Square Hub Card (Borderless) */}
                <button
                  type="button"
                  data-testid="omni-music-liked-hub-card"
                  onClick={() => {
                    setLibraryFilter('liked');
                    setSubTab('library');
                  }}
                  className="snap-start w-[148px] shrink-0 text-left group cursor-pointer"
                >
                  <div
                    className="w-full aspect-square rounded-[24px] border border-white/[0.08] flex items-center justify-center shadow-[0_14px_34px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.12)] group-hover:scale-[1.03] transition-transform duration-300"
                    style={{
                      background: 'linear-gradient(135deg, #4b5d67, #7a7468, #534c63)',
                    }}
                  >
                    <Heart className="w-12 h-12 text-white stroke-[2.2]" />
                  </div>
                  <div className="mt-2.5 px-0.5">
                    <div className="text-[14px] font-bold text-white truncate">
                      {isVi ? 'Bài hát đã thích' : 'Liked Songs'}
                    </div>
                    <div className="text-xs font-num-rounded font-semibold text-white/55 mt-0.5">
                      {isVi ? `${likedTracks.length} bài hát` : `${likedTracks.length} songs`}
                    </div>
                  </div>
                </button>

                {/* Recent or Fresh YouTube Music Covers */}
                {(recentTracks.length > 0 ? recentTracks : newReleaseTracks)
                  .slice(0, 12)
                  .map((track, idx, list) => {
                    const active = currentTrack?.id === track.id;
                    return (
                      <button
                        key={`rec-${track.id}`}
                        type="button"
                        onPointerEnter={() => prewarmTrack(track.id)}
                        onClick={() => playTrackInQueue(list, idx)}
                        style={{ '--mochy-i': idx } as React.CSSProperties}
                        className="snap-start mochy-stagger-in w-[148px] shrink-0 text-left group cursor-pointer"
                      >
                        <div className="relative w-full aspect-square rounded-[24px] overflow-hidden bg-[#141418] border border-white/[0.08] shadow-[0_14px_32px_rgba(0,0,0,0.45)]">
                          <img
                            src={upgradeYouTubeThumbnailUrl(track.cover, track.id)}
                            alt={track.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, track.id)}
                            onError={(e) => handleYouTubeThumbError(e.currentTarget, track.id)}
                            className="w-full h-full object-cover data-[letterboxed=true]:scale-[1.35] group-hover:scale-[1.05] transition-transform duration-300"
                          />
                          <span
                            className={`absolute bottom-2.5 right-2.5 w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-xl transition duration-200 ${
                              active
                                ? 'opacity-100 translate-y-0'
                                : 'opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0'
                            }`}
                          >
                            {active && isPlaying ? (
                              <Pause className="w-4 h-4 fill-current" />
                            ) : (
                              <Play className="w-4 h-4 fill-current ml-0.5" />
                            )}
                          </span>
                        </div>
                        <div className="mt-2.5 px-0.5">
                          <div className="text-[13.5px] font-bold text-white truncate">
                            {track.title}
                          </div>
                          <div className="text-xs text-white/55 truncate mt-0.5">{track.artist}</div>
                        </div>
                      </button>
                    );
                  })}
              </div>
            </section>

            {/* ==================== MOOD FILTER BAR + LIQUID GLASS QUICK PICKS GRID ==================== */}
            <section className="space-y-4">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 snap-x snap-mandatory">
                {MOOD_FILTERS.map((mood) => {
                  const active = activeMoodId === mood.id;
                  return (
                    <button
                      key={mood.id}
                      type="button"
                      data-testid={`omni-music-mood-${mood.id}`}
                      onClick={() => void handleSelectMood(mood.id)}
                      aria-pressed={active}
                      className={`snap-start h-9 px-4 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                        active
                          ? 'bg-white text-black shadow-md'
                          : 'mochy-liquid-pill text-white/80 hover:text-white'
                      }`}
                    >
                      {isVi ? mood.labelVi : mood.labelEn}
                    </button>
                  );
                })}
              </div>

              <div className="rounded-[24px] mochy-liquid-glass p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-1">
                  <div>
                    <h2 className="font-display-rounded text-[21px] sm:text-[23px] font-extrabold text-white tracking-[-0.025em]">
                      {activeMoodId === 'all'
                        ? isVi
                          ? 'Tuyển chọn nhanh hôm nay'
                          : 'Quick Picks'
                        : MOOD_FILTERS.find((m) => m.id === activeMoodId)?.[
                            isVi ? 'labelVi' : 'labelEn'
                          ]}
                    </h2>
                    <p className="text-xs text-white/55 mt-0.5">
                      {isVi
                        ? 'Phát nhạc tức thì trực tiếp từ YouTube Music'
                        : 'Instant audio stream directly from YouTube Music'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (gachaPool.length > 0) playTrackInQueue(gachaPool, 0);
                    }}
                    className="h-8 px-3.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold text-white transition cursor-pointer shrink-0"
                  >
                    {isVi ? 'Phát tất cả' : 'Play all'}
                  </button>
                </div>

                {moodLoading || (bootstrapLoading && quickPickTracks.length === 0) ? (
                  <div className="py-14 flex items-center justify-center gap-2 text-xs text-zinc-400">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{isVi ? 'Đang tải danh sách YouTube Music...' : 'Loading tracks...'}</span>
                  </div>
                ) : musicDataError && quickPickTracks.length === 0 ? (
                  <div
                    role="alert"
                    className="py-10 flex flex-col items-center justify-center gap-3 text-center text-sm text-rose-200"
                  >
                    <span>
                      {isVi ? 'Không thể tải YouTube Music' : 'Could not load YouTube Music'}{' '}
                      <span className="font-mono">({musicDataError})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void loadDiscoveryBootstrap()}
                      className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-white hover:bg-white/15"
                    >
                      <RefreshCw className="h-4 w-4" />
                      {isVi ? 'Thử lại' : 'Try again'}
                    </button>
                  </div>
                ) : (
                  <div
                    key={activeMoodId}
                    className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-1"
                  >
                    {quickPickTracks.map((track, idx) => {
                      const isCurrent = currentTrack?.id === track.id;
                      const liked = likedIdSet.has(track.id);
                      return (
                        <div
                          key={track.id}
                          data-testid="omni-music-quick-row"
                          onPointerEnter={() => prewarmTrack(track.id)}
                          style={{ '--mochy-i': idx } as React.CSSProperties}
                          className={`mochy-stagger-in py-2 px-2.5 rounded-2xl flex items-center gap-3 transition group ${
                            isCurrent ? 'bg-white/[0.09]' : 'hover:bg-white/[0.045]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => playTrackInQueue(visibleHomeTracks, idx)}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div className="relative w-12 h-12 rounded-[16px] overflow-hidden bg-zinc-900 shrink-0">
                              <img
                                src={upgradeYouTubeThumbnailUrl(track.cover, track.id)}
                                alt={track.title}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, track.id)}
                                onError={(e) => handleYouTubeThumbError(e.currentTarget, track.id)}
                                className="w-full h-full object-cover data-[letterboxed=true]:scale-[1.35]"
                              />
                              <span
                                className={`absolute inset-0 bg-black/45 flex items-center justify-center transition ${
                                  isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                                }`}
                              >
                                {isCurrent && isPlaying ? (
                                  <span className="inline-flex items-end gap-[2.5px] h-3.5" aria-hidden="true">
                                    <span className="w-[2.5px] h-full rounded-full bg-white mochy-eq-bar" />
                                    <span className="w-[2.5px] h-full rounded-full bg-white mochy-eq-bar" style={{ animationDelay: '160ms' }} />
                                    <span className="w-[2.5px] h-full rounded-full bg-white mochy-eq-bar" style={{ animationDelay: '320ms' }} />
                                  </span>
                                ) : (
                                  <Play className="w-4 h-4 text-white fill-current ml-0.5" />
                                )}
                              </span>
                            </div>

                            <div className="min-w-0 flex-1">
                              <div
                                className={`text-[13.5px] font-semibold truncate ${
                                  isCurrent ? 'text-white' : 'text-zinc-100'
                                }`}
                              >
                                {track.title}
                              </div>
                              <div className="text-xs font-num-rounded text-zinc-400 truncate mt-0.5">
                                {track.artist}
                                {track.duration > 0 ? ` · ${formatPlayerTimecode(track.duration)}` : ''}
                              </div>
                            </div>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                pulseIcon(`qp-like-${track.id}`);
                                handleToggleLike(track);
                              }}
                              aria-label={liked ? (isVi ? 'Bỏ thích' : 'Unlike') : isVi ? 'Thích' : 'Like'}
                              className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                                liked
                                  ? 'text-white bg-white/[0.12]'
                                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
                              }`}
                            >
                              <AnimatedActionIcon
                                kind="like"
                                active={liked}
                                pulseKey={pulses[`qp-like-${track.id}`]}
                                tone="crimson"
                                compact
                              >
                                <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} />
                              </AnimatedActionIcon>
                            </button>
                            <button
                              type="button"
                              onClick={() => onSaveTrackToPlaylist(omniMusicTrackToYTVideo(track))}
                              aria-label={isVi ? 'Lưu vào danh sách nhạc' : 'Save to playlist'}
                              className="w-8 h-8 rounded-full text-zinc-400 hover:text-white hover:bg-white/[0.08] flex items-center justify-center transition cursor-pointer"
                            >
                              <BookmarkPlus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* ==================== ARCHETYPE 1: "TỪ CỘNG ĐỒNG" BORDERLESS TILTED 2x2 COLLAGE PLAYLISTS ==================== */}
            {communityShowcaseCards.length > 0 && (
              <section data-testid="omni-music-community-playlists" className="space-y-3.5">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <div className="text-[11.5px] font-semibold text-white/50">
                      {isVi ? 'Tuyển tập nổi bật' : 'Featured playlists'}
                    </div>
                    <h2 className="font-display-rounded text-[22px] sm:text-[26px] font-extrabold text-white tracking-[-0.03em] inline-flex items-center gap-1.5">
                      <span>{isVi ? 'Từ cộng đồng' : 'From the community'}</span>
                      <ChevronRight className="w-4 h-4 text-white/45" />
                    </h2>
                  </div>
                  <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => scrollHorizontalShelf('community', -460)}
                      aria-label={isVi ? 'Cuộn trái' : 'Scroll left'}
                      className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.15] text-white/80 hover:text-white flex items-center justify-center transition cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollHorizontalShelf('community', 460)}
                      aria-label={isVi ? 'Cuộn phải' : 'Scroll right'}
                      className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.15] text-white/80 hover:text-white flex items-center justify-center transition cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div
                  ref={(el) => {
                    shelfScrollRefs.current.community = el;
                  }}
                  className="flex items-stretch gap-4 overflow-x-auto no-scrollbar pb-2 scroll-smooth snap-x snap-mandatory"
                >
                  {communityShowcaseCards.map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      onPointerEnter={() => prewarmTrack(card.tracks[0]?.id)}
                      onClick={() => playTrackInQueue(card.tracks, 0)}
                      style={{
                        background: `linear-gradient(160deg, ${card.from} 0%, ${card.to} 68%, #09090B 100%)`,
                      }}
                      className="snap-start relative w-[258px] sm:w-[292px] h-[296px] sm:h-[322px] shrink-0 rounded-[24px] border border-white/[0.08] overflow-hidden text-left group transition-transform duration-300 hover:-translate-y-0.5 cursor-pointer shadow-[0_18px_44px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.12)]"
                    >
                      {/* Signature Mochy Tilted 2x2 Album Art Collage */}
                      <div className="pointer-events-none absolute -top-5 -right-7 w-[238px] sm:w-[264px] grid grid-cols-2 gap-2.5 -rotate-[16deg] group-hover:-rotate-[12deg] group-hover:scale-[1.04] transition-transform duration-500">
                        {card.covers.slice(0, 4).map((cov, cIdx) => {
                          const trackId = card.tracks[cIdx]?.id || '';
                          return (
                            <div
                              key={`${card.id}-c-${cIdx}`}
                              className="aspect-square rounded-[16px] overflow-hidden bg-zinc-900 shadow-xl"
                            >
                              <img
                                src={cov}
                                alt=""
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onError={(e) => handleYouTubeThumbError(e.currentTarget, trackId)}
                                className="w-full h-full object-cover"
                              />
                            </div>
                          );
                        })}
                      </div>

                      {/* Smooth Bottom Scrim for Editorial Typography */}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[56%] bg-gradient-to-t from-black/95 via-black/72 to-transparent" />

                      <div className="absolute inset-x-5 bottom-5 flex items-end justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-display-rounded text-[24px] sm:text-[26px] font-extrabold text-white tracking-[-0.03em] leading-[1.12] line-clamp-2">
                            {card.title}
                          </div>
                          <div className="font-num-rounded text-xs font-semibold text-white/75 truncate mt-1">
                            {card.subtitle}
                          </div>
                        </div>
                        <span className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shrink-0 shadow-xl group-hover:scale-105 transition-transform">
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* ==================== ARCHETYPE 2: "DANH SÁCH PHÁT MỌI NGƯỜI TẠO" BORDERLESS 2x2 MOSAIC CARDS ==================== */}
            {mosaicPlaylistCards.length > 0 && (
              <section data-testid="omni-music-mosaic-playlists" className="space-y-3.5">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <div className="text-[11.5px] font-semibold text-white/50">
                      {isVi ? 'Danh sách phát hiện đại' : 'Modern curated mixes'}
                    </div>
                    <h2 className="font-display-rounded text-[22px] sm:text-[26px] font-extrabold text-white tracking-[-0.03em] inline-flex items-center gap-1.5">
                      <span>{isVi ? 'Danh sách phát mọi người tạo' : 'Playlists made for you'}</span>
                      <ChevronRight className="w-4 h-4 text-white/45" />
                    </h2>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="hidden sm:flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => scrollHorizontalShelf('mosaic', -440)}
                        aria-label={isVi ? 'Cuộn trái' : 'Scroll left'}
                        className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.15] text-white/80 hover:text-white flex items-center justify-center transition cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => scrollHorizontalShelf('mosaic', 440)}
                        aria-label={isVi ? 'Cuộn phải' : 'Scroll right'}
                        className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.15] text-white/80 hover:text-white flex items-center justify-center transition cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={onCreateSavedPlaylist}
                      className="h-8 px-3.5 rounded-full mochy-liquid-pill text-xs font-bold text-white inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isVi ? 'Tạo mới' : 'New'}</span>
                    </button>
                  </div>
                </div>

                <div
                  ref={(el) => {
                    shelfScrollRefs.current.mosaic = el;
                  }}
                  className="flex items-stretch gap-3.5 overflow-x-auto no-scrollbar pb-2 scroll-smooth snap-x snap-mandatory"
                >
                  {mosaicPlaylistCards.map((pl) => (
                    <button
                      key={pl.id}
                      type="button"
                      onPointerEnter={() => prewarmTrack(pl.tracks[0]?.id)}
                      onClick={() => {
                        if (pl.saved) onOpenSavedPlaylist(pl.saved);
                        else playTrackInQueue(pl.tracks, 0);
                      }}
                      className="snap-start w-[162px] sm:w-[184px] shrink-0 text-left group cursor-pointer"
                    >
                      <div className="relative aspect-square rounded-[24px] overflow-hidden bg-[#141418] border border-white/[0.08] shadow-[0_14px_32px_rgba(0,0,0,0.45)]">
                        {pl.covers.length >= 4 ? (
                          <div className="w-full h-full grid grid-cols-2 grid-rows-2">
                            {pl.covers.slice(0, 4).map((cov, i) => (
                              <img
                                key={`${pl.id}-m-${i}`}
                                src={cov}
                                alt=""
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onError={(e) => handleYouTubeThumbError(e.currentTarget, pl.tracks[i]?.id || '')}
                                className="w-full h-full object-cover group-hover:scale-[1.06] transition-transform duration-500"
                              />
                            ))}
                          </div>
                        ) : pl.covers[0] ? (
                          <img
                            src={pl.covers[0]}
                            alt={pl.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={(e) => handleYouTubeThumbError(e.currentTarget, pl.tracks[0]?.id || '')}
                            className="w-full h-full object-cover group-hover:scale-[1.05] transition-transform duration-500"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-zinc-500">
                            <ListMusic className="w-8 h-8" />
                          </div>
                        )}
                        <span className="absolute bottom-2.5 right-2.5 w-9 h-9 rounded-full mochy-liquid-pill text-white flex items-center justify-center opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0 transition duration-200">
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        </span>
                      </div>
                      <div className="mt-2.5 px-0.5">
                        <div className="text-[14px] font-bold text-white truncate">
                          {pl.title}
                        </div>
                        <div className="text-xs font-num-rounded font-semibold text-white/55 truncate mt-0.5">
                          {pl.subtitle}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* ==================== ARCHETYPE 3: "BIỂU DIỄN TRỰC TIẾP & VIDEO NHẠC" BORDERLESS FULL-BLEED CARDS ==================== */}
            {videoSpotlightTracks.length > 0 && (
              <section data-testid="omni-music-live-videos" className="space-y-3.5">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <div className="text-[11.5px] font-semibold text-white/50">
                      {isVi ? 'Video nhạc dành cho bạn' : 'Music videos for you'}
                    </div>
                    <h2 className="font-display-rounded text-[22px] sm:text-[26px] font-extrabold text-white tracking-[-0.03em] inline-flex items-center gap-1.5">
                      <span>{isVi ? 'Biểu diễn trực tiếp & MV' : 'Live Performances & MVs'}</span>
                      <ChevronRight className="w-4 h-4 text-white/45" />
                    </h2>
                  </div>
                  <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => scrollHorizontalShelf('liveVideos', -460)}
                      aria-label={isVi ? 'Cuộn trái' : 'Scroll left'}
                      className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.15] text-white/80 hover:text-white flex items-center justify-center transition cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollHorizontalShelf('liveVideos', 460)}
                      aria-label={isVi ? 'Cuộn phải' : 'Scroll right'}
                      className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.15] text-white/80 hover:text-white flex items-center justify-center transition cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div
                  ref={(el) => {
                    shelfScrollRefs.current.liveVideos = el;
                  }}
                  className="flex items-stretch gap-4 overflow-x-auto no-scrollbar pb-2 scroll-smooth snap-x snap-mandatory"
                >
                  {videoSpotlightTracks.map((track, idx) => (
                    <button
                      key={`spot-${track.id}`}
                      type="button"
                      onPointerEnter={() => prewarmTrack(track.id)}
                      onClick={() => playTrackInQueue(videoSpotlightTracks, idx)}
                      className="snap-start relative w-[264px] sm:w-[312px] h-[242px] sm:h-[264px] shrink-0 rounded-[24px] border border-white/[0.08] overflow-hidden bg-zinc-950 text-left group transition-transform duration-300 hover:-translate-y-0.5 cursor-pointer shadow-[0_16px_40px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.12)]"
                    >
                      <img
                        src={upgradeYouTubeThumbnailUrl(track.cover, track.id)}
                        alt={track.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, track.id)}
                        onError={(e) => handleYouTubeThumbError(e.currentTarget, track.id)}
                        className="absolute inset-0 w-full h-full object-cover data-[letterboxed=true]:scale-[1.35] group-hover:scale-[1.06] transition-transform duration-500"
                      />
                      <div className="pointer-events-none absolute inset-x-0 top-0 h-[58%] bg-gradient-to-b from-black/88 via-black/48 to-transparent" />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[36%] bg-gradient-to-t from-black/82 to-transparent" />

                      <div className="relative z-10 p-4 sm:p-5">
                        <div className="font-display-rounded text-[17.5px] sm:text-[19px] font-extrabold text-white leading-snug tracking-[-0.02em] line-clamp-2 drop-shadow-md">
                          {track.title}
                        </div>
                        <div className="text-xs font-medium text-white/80 truncate mt-1">
                          {track.artist}
                        </div>
                      </div>

                      <div className="absolute right-4 bottom-4 z-10 flex items-center gap-2">
                        {onOpenVideoInOmniTube && (
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenVideoInOmniTube(omniMusicTrackToYTVideo(track));
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                e.stopPropagation();
                                onOpenVideoInOmniTube(omniMusicTrackToYTVideo(track));
                              }
                            }}
                            className="h-9 px-3.5 rounded-full mochy-liquid-pill text-[11.5px] font-bold text-white inline-flex items-center gap-1 transition"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>MV</span>
                          </span>
                        )}
                        <span className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-xl group-hover:scale-105 transition-transform">
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* ==================== RICH PERSONALIZED RECOMMENDATION SHELVES (BORDERLESS) ==================== */}
            {recommendationShelves.map((shelf, sIdx) => (
              <section
                key={shelf.id}
                data-testid={`omni-music-rec-shelf-${shelf.id}`}
                className="space-y-3.5"
              >
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <div className="text-[11.5px] font-semibold text-white/50">
                      {isVi
                        ? sIdx % 2 === 0
                          ? 'Vì bạn nghe'
                          : 'Thử điều gì đó mới'
                        : sIdx % 2 === 0
                        ? 'Because you listen'
                        : 'Try something new'}
                    </div>
                    <h2 className="font-display-rounded text-[21px] sm:text-[24px] font-extrabold text-white tracking-[-0.025em] inline-flex items-center gap-1.5">
                      <span>{isVi ? shelf.titleVi : shelf.titleEn}</span>
                      <ChevronRight className="w-4 h-4 text-white/45" />
                    </h2>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="hidden sm:flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => scrollHorizontalShelf(shelf.id, -440)}
                        aria-label={isVi ? 'Cuộn trái' : 'Scroll left'}
                        className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.15] text-white/80 hover:text-white flex items-center justify-center transition cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => scrollHorizontalShelf(shelf.id, 440)}
                        aria-label={isVi ? 'Cuộn phải' : 'Scroll right'}
                        className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.15] text-white/80 hover:text-white flex items-center justify-center transition cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => playTrackInQueue(shelf.tracks, 0)}
                      className="h-8 px-3.5 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-xs font-bold text-white transition cursor-pointer shrink-0"
                    >
                      {isVi ? 'Phát cả nhóm' : 'Play shelf'}
                    </button>
                  </div>
                </div>

                <div
                  ref={(el) => {
                    shelfScrollRefs.current[shelf.id] = el;
                  }}
                  className="flex items-stretch gap-3.5 overflow-x-auto no-scrollbar pb-2 scroll-smooth snap-x snap-mandatory"
                >
                  {shelf.tracks.map((track, idx) => {
                    const active = currentTrack?.id === track.id;
                    return (
                      <div
                        key={`${shelf.id}-${track.id}`}
                        onPointerEnter={() => prewarmTrack(track.id)}
                        className="snap-start w-[166px] sm:w-[186px] shrink-0 rounded-[24px] mochy-liquid-glass p-4 transition-colors duration-200 hover:bg-white/[0.08] group"
                      >
                        <button
                          type="button"
                          onClick={() => playTrackInQueue(shelf.tracks, idx)}
                          className="w-full text-left cursor-pointer"
                        >
                          <div className="relative w-full aspect-square rounded-[16px] overflow-hidden bg-zinc-900">
                            <img
                              src={upgradeYouTubeThumbnailUrl(track.cover, track.id)}
                              alt={track.title}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, track.id)}
                              onError={(e) => handleYouTubeThumbError(e.currentTarget, track.id)}
                              className="w-full h-full object-cover data-[letterboxed=true]:scale-[1.35] group-hover:scale-[1.05] transition-transform duration-300"
                            />
                            <span
                              className={`absolute bottom-2 right-2 w-9 h-9 rounded-full bg-white text-black flex items-center justify-center shadow-xl transition duration-200 ${
                                active
                                  ? 'opacity-100 translate-y-0'
                                  : 'opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0'
                              }`}
                            >
                              {active && isPlaying ? (
                                <Pause className="w-4 h-4 fill-current" />
                              ) : (
                                <Play className="w-4 h-4 fill-current ml-0.5" />
                              )}
                            </span>
                          </div>
                          <div className="mt-2.5 px-0.5">
                            <div className="text-[13.5px] font-bold text-white truncate">
                              {track.title}
                            </div>
                            <div className="text-xs text-white/55 truncate mt-0.5">
                              {track.artist}
                            </div>
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}

            {/* ==================== ARCHETYPE 4: "DANH SÁCH NGHỆ SĨ" BORDERLESS FROSTED SPOTLIGHT CARDS ==================== */}
            {topArtists.length > 0 && (
              <section data-testid="omni-music-artist-spotlight" className="space-y-3.5">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <div className="text-[11.5px] font-semibold text-white/50">
                      {isVi ? 'Khám phá nghệ sĩ tương tự' : 'Discover similar artists'}
                    </div>
                    <h2 className="font-display-rounded text-[22px] sm:text-[26px] font-extrabold text-white tracking-[-0.03em]">
                      {isVi ? 'Danh sách nghệ sĩ' : 'Artist Spotlight'}
                    </h2>
                  </div>
                  <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => scrollHorizontalShelf('artists', -460)}
                      aria-label={isVi ? 'Cuộn trái' : 'Scroll left'}
                      className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.15] text-white/80 hover:text-white flex items-center justify-center transition cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollHorizontalShelf('artists', 460)}
                      aria-label={isVi ? 'Cuộn phải' : 'Scroll right'}
                      className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.15] text-white/80 hover:text-white flex items-center justify-center transition cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div
                  ref={(el) => {
                    shelfScrollRefs.current.artists = el;
                  }}
                  className="flex items-stretch gap-4 overflow-x-auto no-scrollbar pb-2 scroll-smooth snap-x snap-mandatory"
                >
                  {topArtists.slice(0, 8).map((artist, aIdx) => {
                    const songs = Array.isArray(artist.topSongs) ? artist.topSongs : [];
                    const previewTracks =
                      songs.length >= 3
                        ? songs.slice(0, 3)
                        : [...songs, ...allHomeTracks.slice(aIdx * 2, aIdx * 2 + 3)].slice(0, 3);
                    const pal = extractAmbientPaletteFromSeed(artist.name);
                    return (
                      <div
                        key={artist.id}
                        data-testid="omni-music-artist-card"
                        style={{
                          background: `linear-gradient(180deg, ${pal.surfaceFrom} 0%, ${pal.surfaceMid} 52%, rgba(16, 16, 20, 0.72) 100%)`,
                        }}
                        className="snap-start relative w-[274px] sm:w-[306px] h-[346px] sm:h-[364px] shrink-0 rounded-[24px] mochy-liquid-glass p-5 flex flex-col justify-between group"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedArtist(artist)}
                          className="flex items-center gap-3 text-left cursor-pointer"
                        >
                          <div className="w-11 h-11 rounded-full overflow-hidden bg-black/50 shrink-0 shadow-md">
                            <img
                              src={upgradeYouTubeThumbnailUrl(artist.avatar, artist.featuredRelease.id)}
                              alt={artist.name}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              onError={(e) => handleYouTubeThumbError(e.currentTarget, artist.featuredRelease.id)}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold text-white/70">
                              {isVi ? 'Tương tự' : 'Similar to'}
                            </div>
                            <div className="font-display-rounded text-[21px] font-extrabold text-white tracking-[-0.03em] truncate">
                              {artist.name}
                            </div>
                          </div>
                        </button>

                        {/* Middle 3-track strip (Borderless) */}
                        <div className="grid grid-cols-3 gap-2.5 my-3 relative z-10">
                          {previewTracks.map((tr) => (
                            <button
                              key={`${artist.id}-tr-${tr.id}`}
                              type="button"
                              onPointerEnter={() => prewarmTrack(tr.id)}
                              onClick={() => playTrackInQueue(previewTracks, previewTracks.indexOf(tr))}
                              title={tr.title}
                              className="aspect-square rounded-[16px] overflow-hidden bg-zinc-900 shadow-lg cursor-pointer"
                            >
                              <img
                                src={upgradeYouTubeThumbnailUrl(tr.cover, tr.id)}
                                alt={tr.title}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onError={(e) => handleYouTubeThumbError(e.currentTarget, tr.id)}
                                className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                              />
                            </button>
                          ))}
                        </div>

                        {/* Signature Mochy Large Circular Bottom-Peeking Portrait (Borderless) */}
                        <button
                          type="button"
                          onClick={() => setSelectedArtist(artist)}
                          aria-label={artist.name}
                          className="relative mx-auto -mb-14 w-[166px] h-[166px] rounded-full overflow-hidden shadow-2xl group-hover:scale-[1.04] transition-transform duration-500 cursor-pointer"
                        >
                          <img
                            src={upgradeYouTubeThumbnailUrl(artist.banner, artist.featuredRelease.id)}
                            alt={artist.name}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={(e) => handleYouTubeThumbError(e.currentTarget, artist.featuredRelease.id)}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* ==================== TOP CHARTS RANKED GRID (BORDERLESS) ==================== */}
            {topChartTracks.length > 0 && (
              <section className="space-y-3.5">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <div className="text-[11.5px] font-semibold text-white/50">
                      {isVi ? 'Bảng xếp hạng trực tiếp' : 'Live rankings'}
                    </div>
                    <h2 className="font-display-rounded text-[21px] sm:text-[24px] font-extrabold text-white tracking-[-0.025em]">
                      {isVi ? 'Top Thịnh Hành YouTube Music' : 'YouTube Music Top Charts'}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => playTrackInQueue(topChartTracks, 0)}
                    className="h-8 px-4 rounded-full bg-white text-black hover:bg-zinc-200 text-xs font-bold transition cursor-pointer shrink-0"
                  >
                    {isVi ? 'Phát BXH' : 'Play chart'}
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {topChartTracks.map((track, idx) => {
                    const active = currentTrack?.id === track.id;
                    return (
                      <button
                        key={`chart-${track.id}`}
                        type="button"
                        onPointerEnter={() => prewarmTrack(track.id)}
                        onClick={() => playTrackInQueue(topChartTracks, idx)}
                        className={`p-4 rounded-[24px] mochy-liquid-glass flex items-center gap-3.5 text-left transition-colors cursor-pointer group ${
                          active ? 'bg-white/[0.11]' : 'hover:bg-white/[0.08]'
                        }`}
                      >
                        <span className="w-7 text-center text-[15px] font-extrabold font-num-rounded text-white/45 group-hover:text-white shrink-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="w-12 h-12 rounded-[16px] overflow-hidden bg-zinc-900 shrink-0 shadow-md">
                          <img
                            src={upgradeYouTubeThumbnailUrl(track.cover, track.id)}
                            alt={track.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, track.id)}
                            onError={(e) => handleYouTubeThumbError(e.currentTarget, track.id)}
                            className="w-full h-full object-cover data-[letterboxed=true]:scale-[1.35]"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[14px] font-bold text-white truncate">
                            {track.title}
                          </div>
                          <div className="text-xs font-num-rounded text-white/55 truncate mt-0.5">
                            {track.artist}
                            {track.viewText ? ` · ${track.viewText}` : ''}
                          </div>
                        </div>
                        <span className="w-8 h-8 rounded-full bg-white/[0.07] group-hover:bg-white group-hover:text-black text-white/80 flex items-center justify-center transition shrink-0">
                          {active && isPlaying ? (
                            <Pause className="w-3.5 h-3.5 fill-current" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* ==================== CURATED 2026 ALBUMS SHELF ==================== */}
            {albums2026.length > 0 && (
              <section className="space-y-3.5">
                <h2 className="font-display-rounded text-[21px] sm:text-[23px] font-extrabold text-white tracking-[-0.025em]">
                  {isVi ? 'Album tuyển chọn 2026' : 'Curated 2026 Albums'}
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                  {albums2026.slice(0, 5).map((album) => {
                    const firstVid = album.tracks[0]?.video.id || '';
                    return (
                      <button
                        key={album.id}
                        type="button"
                        onPointerEnter={() => prewarmTrack(firstVid)}
                        onClick={() => {
                          const albumTracks = album.tracks.map((t) => toOmniMusicTrack(t.video));
                          playTrackInQueue(albumTracks, 0);
                        }}
                        className="rounded-[24px] mochy-liquid-glass hover:bg-white/[0.08] p-4 text-left group transition cursor-pointer"
                      >
                        <div className="relative aspect-square rounded-[16px] overflow-hidden bg-zinc-900 shadow-lg">
                          <img
                            src={upgradeYouTubeThumbnailUrl(album.artworkUrl, firstVid)}
                            alt={album.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={(e) => handleYouTubeThumbError(e.currentTarget, firstVid)}
                            className="w-full h-full object-cover group-hover:scale-[1.04] transition duration-300"
                          />
                          <span className="absolute bottom-2.5 right-2.5 w-9 h-9 rounded-full bg-white text-black flex items-center justify-center shadow-lg opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0 transition">
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          </span>
                        </div>
                        <div className="mt-2.5">
                          <div className="text-[14px] font-bold text-white truncate">
                            {album.title}
                          </div>
                          <div className="text-xs font-num-rounded text-white/55 truncate mt-0.5">
                            {album.artist} · {album.tracks.length} {isVi ? 'bài' : 'tracks'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}

        {/* ===================== SUB-VIEW 2: SEARCH (Screenshot 3 Tilted-Cover Genre Cards + Live YT Music) ===================== */}
        {!selectedArtist && subTab === 'search' && (
          <div data-testid="omni-music-search-view" className="space-y-7 mochy-view-enter">
            {/* Mochy Bold Header + Profile Button */}
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display-rounded text-[34px] sm:text-[40px] font-extrabold text-white tracking-[-0.035em] leading-[1.05]">
                  {isVi ? 'Tìm kiếm' : 'Search'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSubTab('audioLab')}
                aria-label={isVi ? 'Mở hồ sơ' : 'Open profile'}
                className="w-10 h-10 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-white/85 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <User className="w-4.5 h-4.5" />
              </button>
            </div>

            {/* Mochy Full-Width Pill Search Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleRunSearch(searchInput);
              }}
              className="flex items-center gap-2.5 max-w-3xl"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-white/45 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  data-testid="omni-music-search-input"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder={
                    isVi
                      ? 'Tìm bài hát, album, lời bài hát...'
                      : 'Search songs, albums, lyrics...'
                  }
                  className="w-full h-12 pl-11 pr-10 rounded-full mochy-liquid-glass text-sm text-white placeholder:text-white/45 outline-none transition focus:bg-white/[0.11]"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      setSearchQuerySubmitted('');
                      setSearchResults([]);
                    }}
                    aria-label={isVi ? 'Xóa tìm kiếm' : 'Clear search'}
                    className="w-7 h-7 rounded-full hover:bg-white/[0.1] text-zinc-400 hover:text-white flex items-center justify-center absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                data-testid="omni-music-search-submit"
                className="h-12 px-5 rounded-full bg-white hover:bg-zinc-200 text-black text-sm font-bold transition active:scale-95 cursor-pointer shrink-0"
              >
                {isVi ? 'Tìm' : 'Search'}
              </button>
            </form>

            {searchLoading ? (
              <div className="py-16 flex items-center justify-center gap-2.5 text-sm text-zinc-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isVi ? 'Đang tìm trên YouTube Music...' : 'Searching YouTube Music...'}</span>
              </div>
            ) : searchError ? (
              <div
                role="alert"
                className="py-12 flex flex-col items-center justify-center gap-3 text-center text-sm text-rose-200"
              >
                <span>
                  {isVi ? 'Không thể tìm trên YouTube Music' : 'YouTube Music search failed'}{' '}
                  <span className="font-mono">({searchError})</span>
                </span>
                <button
                  type="button"
                  onClick={() => void handleRunSearch(searchQuerySubmitted)}
                  className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-white hover:bg-white/15"
                >
                  <RefreshCw className="h-4 w-4" />
                  {isVi ? 'Thử lại' : 'Try again'}
                </button>
              </div>
            ) : searchResults.length > 0 ? (
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                  <span>
                    {isVi
                      ? `Kết quả YouTube Music cho "${searchQuerySubmitted}" (${searchResults.length} bài)`
                      : `YouTube Music results for "${searchQuerySubmitted}" (${searchResults.length})`}
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput('');
                        setSearchQuerySubmitted('');
                        setSearchResults([]);
                      }}
                      className="text-zinc-400 hover:text-white transition cursor-pointer"
                    >
                      {isVi ? 'Quay lại khám phá' : 'Back to browse'}
                    </button>
                    <button
                      type="button"
                      onClick={() => playTrackInQueue(searchResults, 0)}
                      className="h-8 px-3.5 rounded-full bg-white text-black font-bold hover:bg-zinc-200 transition cursor-pointer"
                    >
                      {isVi ? 'Phát tất cả' : 'Play all'}
                    </button>
                  </div>
                </div>

                <div className="rounded-[24px] mochy-liquid-glass divide-y divide-white/[0.06] overflow-hidden">
                  {searchResults.map((track, idx) => {
                    const isCurrent = currentTrack?.id === track.id;
                    const liked = likedIdSet.has(track.id);
                    return (
                      <div
                        key={track.id}
                        data-testid="omni-music-search-result-row"
                        style={{ '--mochy-i': idx } as React.CSSProperties}
                        className={`mochy-stagger-in px-4 py-3 flex items-center gap-3 transition group ${
                          isCurrent ? 'bg-white/[0.09]' : 'hover:bg-white/[0.05]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => playTrackInQueue(searchResults, idx)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="relative w-12 h-12 rounded-[16px] overflow-hidden bg-zinc-900 shrink-0 shadow-md">
                            <img
                              src={upgradeYouTubeThumbnailUrl(track.cover, track.id)}
                              alt={track.title}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              onError={(e) => handleYouTubeThumbError(e.currentTarget, track.id)}
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                              <Play className="w-4 h-4 text-white fill-current ml-0.5" />
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-white truncate">
                              {track.title}
                            </div>
                            <div className="text-xs font-num-rounded text-zinc-400 truncate mt-0.5">
                              {track.artist}
                              {track.album ? ` · ${track.album}` : ''}
                              {track.duration > 0 ? ` · ${formatPlayerTimecode(track.duration)}` : ''}
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleLike(track)}
                            aria-label={liked ? (isVi ? 'Bỏ thích' : 'Unlike') : isVi ? 'Thích' : 'Like'}
                            className={`w-9 h-9 rounded-full flex items-center justify-center transition cursor-pointer ${
                              liked ? 'text-white bg-white/[0.12]' : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
                            }`}
                          >
                            <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onSaveTrackToPlaylist(omniMusicTrackToYTVideo(track))}
                            aria-label={isVi ? 'Lưu vào playlist' : 'Save to playlist'}
                            className="w-9 h-9 rounded-full text-zinc-400 hover:text-white hover:bg-white/[0.08] flex items-center justify-center transition cursor-pointer"
                          >
                            <BookmarkPlus className="w-4 h-4" />
                          </button>
                          {onOpenVideoInOmniTube && (
                            <button
                              type="button"
                              onClick={() => onOpenVideoInOmniTube(omniMusicTrackToYTVideo(track))}
                              title={isVi ? 'Mở MV trên OmniTube' : 'Open MV in OmniTube'}
                              aria-label={isVi ? 'Mở MV trên OmniTube' : 'Open MV in OmniTube'}
                              className="hidden sm:flex w-9 h-9 rounded-full text-zinc-400 hover:text-white hover:bg-white/[0.08] items-center justify-center transition cursor-pointer"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-8">
                {searchQuerySubmitted && (
                  <p className="text-sm text-zinc-400">
                    {isVi
                      ? `Chưa tìm thấy bài hát phù hợp cho "${searchQuerySubmitted}". Chọn chủ đề bên dưới để nghe ngay.`
                      : `No tracks found for "${searchQuerySubmitted}". Explore categories below.`}
                  </p>
                )}

                {/* Group 1: "Dành cho bạn" */}
                <section className="space-y-3.5">
                  <div>
                    <h3 className="font-display-rounded text-[24px] sm:text-[26px] font-extrabold text-white tracking-[-0.03em]">
                      {isVi ? 'Dành cho bạn' : 'For You'}
                    </h3>
                  </div>
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {forYouGenres.map((card, idx) => (
                      <button
                        key={card.id}
                        type="button"
                        data-testid={`omni-music-genre-${card.id}`}
                        onClick={() => void handleRunSearch(card.query)}
                        style={{
                          background: `linear-gradient(135deg, ${card.gradientFrom} 0%, ${card.gradientTo} 100%)`,
                          '--mochy-i': idx,
                        } as React.CSSProperties}
                        className="mochy-stagger-in relative h-[108px] sm:h-[120px] rounded-[24px] p-4 flex items-center text-left overflow-hidden group transition duration-300 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer shadow-lg"
                      >
                        <span className="font-display-rounded relative z-10 text-[17px] sm:text-[19px] font-extrabold text-white tracking-[-0.02em] leading-snug max-w-[56%]">
                          {isVi ? card.titleVi : card.titleEn}
                        </span>

                        <div className="pointer-events-none absolute right-2 sm:right-3 bottom-1.5 w-[92px] sm:w-[108px] h-[78px] sm:h-[88px]">
                          <div className="absolute right-8 sm:right-10 bottom-2 w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden bg-black/45 shadow-xl -rotate-[12deg] group-hover:-rotate-[17deg] group-hover:-translate-x-1 transition duration-300">
                            {card.covers[0] && (
                              <img
                                src={card.covers[0]}
                                alt=""
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                                className="w-full h-full object-cover"
                              />
                            )}
                          </div>
                          <div className="absolute right-0 bottom-0 w-15 h-15 sm:w-[70px] sm:h-[70px] rounded-2xl overflow-hidden bg-black/55 shadow-2xl rotate-[6deg] group-hover:rotate-[11deg] group-hover:translate-x-0.5 group-hover:scale-105 transition duration-300">
                            {card.covers[1] && (
                              <img
                                src={card.covers[1]}
                                alt=""
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                                className="w-full h-full object-cover"
                              />
                            )}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>

                {/* Group 2: "Tâm trạng và khoảnh khắc" */}
                <section className="space-y-3.5">
                  <div>
                    <h3 className="font-display-rounded text-[24px] sm:text-[26px] font-extrabold text-white tracking-[-0.03em]">
                      {isVi ? 'Tâm trạng và khoảnh khắc' : 'Moods & Moments'}
                    </h3>
                  </div>
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {moodGenres.map((card, idx) => (
                      <button
                        key={card.id}
                        type="button"
                        data-testid={`omni-music-genre-${card.id}`}
                        onClick={() => void handleRunSearch(card.query)}
                        style={{
                          background: `linear-gradient(135deg, ${card.gradientFrom} 0%, ${card.gradientTo} 100%)`,
                          '--mochy-i': idx,
                        } as React.CSSProperties}
                        className="mochy-stagger-in relative h-[108px] sm:h-[120px] rounded-[24px] p-4 flex items-center text-left overflow-hidden group transition duration-300 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer shadow-lg"
                      >
                        <span className="font-display-rounded relative z-10 text-[17px] sm:text-[19px] font-extrabold text-white tracking-[-0.02em] leading-snug max-w-[56%]">
                          {isVi ? card.titleVi : card.titleEn}
                        </span>

                        <div className="pointer-events-none absolute right-2 sm:right-3 bottom-1.5 w-[92px] sm:w-[108px] h-[78px] sm:h-[88px]">
                          <div className="absolute right-8 sm:right-10 bottom-2 w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden bg-black/45 shadow-xl -rotate-[12deg] group-hover:-rotate-[17deg] group-hover:-translate-x-1 transition duration-300">
                            {card.covers[0] && (
                              <img
                                src={card.covers[0]}
                                alt=""
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                                className="w-full h-full object-cover"
                              />
                            )}
                          </div>
                          <div className="absolute right-0 bottom-0 w-15 h-15 sm:w-[70px] sm:h-[70px] rounded-2xl overflow-hidden bg-black/55 shadow-2xl rotate-[6deg] group-hover:rotate-[11deg] group-hover:translate-x-0.5 group-hover:scale-105 transition duration-300">
                            {card.covers[1] && (
                              <img
                                src={card.covers[1]}
                                alt=""
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                                className="w-full h-full object-cover"
                              />
                            )}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              </div>
            )}
          </div>
        )}

        {/* ===================== SUB-VIEW 3: LIBRARY (Screenshot 2 Fanned-Art Bento + Quick Import) ===================== */}
        {!selectedArtist && subTab === 'library' && (
          <div data-testid="omni-music-library-view" className="space-y-6 mochy-view-enter">
            {/* Mochy Bold Header + Profile Button + New Playlist */}
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display-rounded text-[34px] sm:text-[40px] font-extrabold text-white tracking-[-0.035em] leading-[1.05]">
                {isVi ? 'Thư viện' : 'Library'}
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onCreateSavedPlaylist}
                  className="h-9 px-4 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isVi ? 'Tạo playlist' : 'New playlist'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('audioLab')}
                  aria-label={isVi ? 'Mở hồ sơ' : 'Open profile'}
                  className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-white/85 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
                >
                  <User className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Mochy Pill Search Input + Wrapped Filter Chips */}
            <div className="space-y-3">
              <div className="relative max-w-xl">
                <Search className="w-4 h-4 text-white/45 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={librarySearch}
                  onChange={(e) => setLibrarySearch(e.target.value)}
                  placeholder={isVi ? 'Tìm trong thư viện của bạn' : 'Search in your library'}
                  className="w-full h-11 pl-11 pr-4 rounded-full mochy-liquid-glass text-sm text-white placeholder:text-white/45 outline-none transition focus:bg-white/[0.11]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'all', labelVi: 'Tất cả', labelEn: 'All' },
                    { id: 'liked', labelVi: 'Đã thích', labelEn: 'Liked' },
                    { id: 'recent', labelVi: 'Lịch sử', labelEn: 'History' },
                    { id: 'playlists', labelVi: 'Danh sách phát', labelEn: 'Playlists' },
                    { id: 'albums', labelVi: 'Album', labelEn: 'Albums' },
                    { id: 'artists', labelVi: 'Nghệ sĩ', labelEn: 'Artists' },
                  ] as const
                ).map((tab) => {
                  const active = libraryFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      data-testid={`omni-music-lib-filter-${tab.id}`}
                      onClick={() => setLibraryFilter(tab.id)}
                      aria-pressed={active}
                      className={`h-9 px-4 rounded-full text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-white text-black'
                          : 'mochy-liquid-pill text-white/80 hover:text-white'
                      }`}
                    >
                      {isVi ? tab.labelVi : tab.labelEn}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dismissible Mochy "Nhập nhạc của bạn tại đây!" Quick-Import Card */}
            {showImportBanner && (
              <div className="relative rounded-[24px] mochy-liquid-glass p-5 sm:p-6 overflow-hidden space-y-4">
                <button
                  type="button"
                  onClick={() => setShowImportBanner(false)}
                  aria-label={isVi ? 'Ẩn thẻ nhập nhạc' : 'Dismiss import card'}
                  className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-white/65 hover:text-white flex items-center justify-center transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pr-8">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 min-w-0">
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[#ff0033] text-white flex items-center justify-center shadow-lg">
                        <Play className="w-5 h-5 fill-current ml-0.5" />
                      </span>
                      <span className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white/[0.08] text-white flex items-center justify-center">
                        <Music2 className="w-5 h-5" />
                      </span>
                      <span className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white/[0.08] text-white flex items-center justify-center">
                        <Link2 className="w-5 h-5" />
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="font-display-rounded text-[19px] sm:text-[21px] font-extrabold text-white tracking-[-0.02em] leading-snug">
                        {isVi ? 'Nhập nhạc của bạn tại đây!' : 'Import your music here!'}
                      </div>
                      <div className="text-xs text-white/55 mt-0.5 leading-relaxed">
                        {isVi
                          ? 'Dán link YouTube / YouTube Music hoặc gõ tên bài hát để thêm ngay vào thư viện'
                          : 'Paste a YouTube / YouTube Music link or song title to add instantly'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setImportOpen((v) => !v)}
                    className="h-9 px-4 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-bold transition cursor-pointer self-start sm:self-center shrink-0"
                  >
                    {importOpen ? (isVi ? 'Thu gọn' : 'Hide') : isVi ? 'Dán link ngay' : 'Paste link'}
                  </button>
                </div>

                {importOpen && (
                  <form onSubmit={handleImportYouTubeTrack} className="space-y-2 pt-2 mochy-view-enter">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={importInput}
                        onChange={(e) => setImportInput(e.target.value)}
                        placeholder={
                          isVi
                            ? 'https://music.youtube.com/watch?v=... hoặc tên bài hát'
                            : 'https://music.youtube.com/watch?v=... or song name'
                        }
                        className="flex-1 h-10 px-4 rounded-full bg-black/45 text-xs sm:text-sm text-white placeholder:text-white/45 outline-none"
                      />
                      <button
                        type="submit"
                        className="h-10 px-4 rounded-full bg-white text-black text-xs font-bold hover:bg-zinc-200 transition cursor-pointer shrink-0"
                      >
                        {isVi ? 'Thêm & Phát' : 'Add & Play'}
                      </button>
                    </div>
                    {importStatus && <div className="text-xs text-zinc-300 px-2">{importStatus}</div>}
                  </form>
                )}
              </div>
            )}

            {/* Mochy 2×2 Editorial Bento Grid with Oversized Rounded Numerals & Fanned Album Covers */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              {/* Tile 1: Bài hát */}
              <button
                type="button"
                data-testid="omni-music-bento-songs"
                onClick={() => setLibraryFilter('liked')}
                className="relative h-[126px] sm:h-[136px] rounded-[24px] mochy-liquid-glass hover:bg-white/[0.08] p-4 sm:p-5 flex flex-col justify-between text-left overflow-hidden group transition cursor-pointer"
              >
                <div className="font-display-rounded text-[16px] font-bold text-white tracking-[-0.02em]">
                  {isVi ? 'Bài hát' : 'Songs'}
                </div>
                <div className="font-num-rounded text-[38px] sm:text-[42px] font-extrabold text-white/45 group-hover:text-white tracking-[-0.03em] leading-none transition">
                  {likedTracks.length}
                </div>
                <div className="pointer-events-none absolute -right-1 -bottom-2 w-24 h-20">
                  {songBentoCovers[0] && (
                    <img
                      src={upgradeYouTubeThumbnailUrl(songBentoCovers[0].cover, songBentoCovers[0].id)}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={(e) => handleYouTubeThumbError(e.currentTarget, songBentoCovers[0].id)}
                      className="absolute right-8 bottom-0 w-14 h-14 rounded-[16px] object-cover -rotate-[10deg] shadow-lg group-hover:-rotate-[15deg] transition duration-300"
                    />
                  )}
                  {songBentoCovers[1] && (
                    <img
                      src={upgradeYouTubeThumbnailUrl(songBentoCovers[1].cover, songBentoCovers[1].id)}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={(e) => handleYouTubeThumbError(e.currentTarget, songBentoCovers[1].id)}
                      className="absolute right-1 bottom-0 w-14 h-14 rounded-[16px] object-cover rotate-[8deg] shadow-xl group-hover:rotate-[13deg] transition duration-300"
                    />
                  )}
                </div>
              </button>

              {/* Tile 2: Danh sách phát */}
              <button
                type="button"
                data-testid="omni-music-bento-playlists"
                onClick={() => setLibraryFilter('playlists')}
                className="relative h-[126px] sm:h-[136px] rounded-[24px] mochy-liquid-glass hover:bg-white/[0.08] p-4 sm:p-5 flex flex-col justify-between text-left overflow-hidden group transition cursor-pointer"
              >
                <div className="font-display-rounded text-[16px] font-bold text-white tracking-[-0.02em]">
                  {isVi ? 'Danh sách phát' : 'Playlists'}
                </div>
                <div className="font-num-rounded text-[38px] sm:text-[42px] font-extrabold text-white/45 group-hover:text-white tracking-[-0.03em] leading-none transition">
                  {savedMusicPlaylists.length}
                </div>
                <div className="pointer-events-none absolute -right-1 -bottom-2 w-24 h-20">
                  {(playlistBentoCovers[0]?.cover || allHomeTracks[2]?.cover) && (
                    <img
                      src={
                        playlistBentoCovers[0]
                          ? upgradeYouTubeThumbnailUrl(playlistBentoCovers[0].cover, playlistBentoCovers[0].videoId)
                          : upgradeYouTubeThumbnailUrl(allHomeTracks[2].cover, allHomeTracks[2].id)
                      }
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={(e) =>
                        handleYouTubeThumbError(
                          e.currentTarget,
                          playlistBentoCovers[0]?.videoId || allHomeTracks[2]?.id || ''
                        )
                      }
                      className="absolute right-8 bottom-0 w-14 h-14 rounded-[16px] object-cover -rotate-[10deg] shadow-lg group-hover:-rotate-[15deg] transition duration-300"
                    />
                  )}
                  {(playlistBentoCovers[1]?.cover || allHomeTracks[3]?.cover) && (
                    <img
                      src={
                        playlistBentoCovers[1]
                          ? upgradeYouTubeThumbnailUrl(playlistBentoCovers[1].cover, playlistBentoCovers[1].videoId)
                          : upgradeYouTubeThumbnailUrl(allHomeTracks[3].cover, allHomeTracks[3].id)
                      }
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={(e) =>
                        handleYouTubeThumbError(
                          e.currentTarget,
                          playlistBentoCovers[1]?.videoId || allHomeTracks[3]?.id || ''
                        )
                      }
                      className="absolute right-1 bottom-0 w-14 h-14 rounded-[16px] object-cover rotate-[8deg] shadow-xl group-hover:rotate-[13deg] transition duration-300"
                    />
                  )}
                </div>
              </button>

              {/* Tile 3: Album */}
              <button
                type="button"
                data-testid="omni-music-bento-albums"
                onClick={() => setLibraryFilter('albums')}
                className="relative h-[126px] sm:h-[136px] rounded-[24px] mochy-liquid-glass hover:bg-white/[0.08] p-4 sm:p-5 flex flex-col justify-between text-left overflow-hidden group transition cursor-pointer"
              >
                <div className="font-display-rounded text-[16px] font-bold text-white tracking-[-0.02em]">Album</div>
                <div className="font-num-rounded text-[38px] sm:text-[42px] font-extrabold text-white/45 group-hover:text-white tracking-[-0.03em] leading-none transition">
                  {albums2026.length}
                </div>
                <div className="pointer-events-none absolute -right-1 -bottom-2 w-24 h-20">
                  {(albumBentoCovers[0]?.artworkUrl || allHomeTracks[4]?.cover) && (
                    <img
                      src={albumBentoCovers[0]?.artworkUrl || allHomeTracks[4]?.cover}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={(e) =>
                        handleYouTubeThumbError(
                          e.currentTarget,
                          albumBentoCovers[0]?.tracks[0]?.video.id || allHomeTracks[4]?.id || ''
                        )
                      }
                      className="absolute right-8 bottom-0 w-14 h-14 rounded-[16px] object-cover -rotate-[8deg] shadow-lg group-hover:-rotate-[14deg] transition duration-300"
                    />
                  )}
                  {(albumBentoCovers[1]?.artworkUrl || allHomeTracks[5]?.cover) && (
                    <img
                      src={albumBentoCovers[1]?.artworkUrl || allHomeTracks[5]?.cover}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={(e) =>
                        handleYouTubeThumbError(
                          e.currentTarget,
                          albumBentoCovers[1]?.tracks[0]?.video.id || allHomeTracks[5]?.id || ''
                        )
                      }
                      className="absolute right-1 bottom-0 w-14 h-14 rounded-[16px] object-cover rotate-[9deg] shadow-xl group-hover:rotate-[14deg] transition duration-300"
                    />
                  )}
                </div>
              </button>

              {/* Tile 4: Nghệ sĩ */}
              <button
                type="button"
                data-testid="omni-music-bento-artists"
                onClick={() => setLibraryFilter('artists')}
                className="relative h-[126px] sm:h-[136px] rounded-[24px] mochy-liquid-glass hover:bg-white/[0.08] p-4 sm:p-5 flex flex-col justify-between text-left overflow-hidden group transition cursor-pointer"
              >
                <div className="font-display-rounded text-[16px] font-bold text-white tracking-[-0.02em]">
                  {isVi ? 'Nghệ sĩ' : 'Artists'}
                </div>
                <div className="font-num-rounded text-[38px] sm:text-[42px] font-extrabold text-white/45 group-hover:text-white tracking-[-0.03em] leading-none transition">
                  {topArtists.length}
                </div>
                <div className="pointer-events-none absolute right-1 -bottom-2 w-24 h-18">
                  {artistBentoCovers[0] && (
                    <img
                      src={upgradeYouTubeThumbnailUrl(artistBentoCovers[0].avatar, artistBentoCovers[0].featuredRelease.id)}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={(e) =>
                        handleYouTubeThumbError(e.currentTarget, artistBentoCovers[0].featuredRelease.id)
                      }
                      className="absolute right-9 bottom-0 w-14 h-14 rounded-full object-cover ring-2 ring-[#121216] shadow-lg group-hover:-translate-x-1 transition duration-300"
                    />
                  )}
                  {artistBentoCovers[1] && (
                    <img
                      src={upgradeYouTubeThumbnailUrl(artistBentoCovers[1].avatar, artistBentoCovers[1].featuredRelease.id)}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={(e) =>
                        handleYouTubeThumbError(e.currentTarget, artistBentoCovers[1].featuredRelease.id)
                      }
                      className="absolute right-0 bottom-0 w-14 h-14 rounded-full object-cover ring-2 ring-[#121216] shadow-xl group-hover:translate-x-0.5 transition duration-300"
                    />
                  )}
                </div>
              </button>
            </div>

            {/* Albums Grid when Albums Filter Selected */}
            {libraryFilter === 'albums' && (
              <section data-testid="omni-music-library-albums" className="space-y-3 mochy-view-enter">
                <h3 className="text-sm font-bold text-zinc-200">
                  {isVi ? 'Album tuyển chọn YouTube Music' : 'Curated YouTube Music Albums'}
                </h3>
                {albums2026.length === 0 ? (
                    <div className="p-8 rounded-[24px] mochy-liquid-glass text-center text-xs text-white/55">
                      {isVi ? 'Chưa có album nào được tải.' : 'No albums loaded yet.'}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                      {albums2026.map((album) => {
                        const firstVid = album.tracks[0]?.video.id || '';
                        return (
                          <button
                            key={`lib-alb-${album.id}`}
                            type="button"
                            onClick={() => {
                              const albumTracks = album.tracks.map((t) => toOmniMusicTrack(t.video));
                              playTrackInQueue(albumTracks, 0);
                            }}
                            className="rounded-[24px] mochy-liquid-glass hover:bg-white/[0.08] p-4 text-left group transition cursor-pointer"
                          >
                            <div className="relative aspect-square rounded-[16px] overflow-hidden bg-zinc-900 shadow-lg">
                              <img
                                src={upgradeYouTubeThumbnailUrl(album.artworkUrl, firstVid)}
                                alt={album.title}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onError={(e) => handleYouTubeThumbError(e.currentTarget, firstVid)}
                                className="w-full h-full object-cover group-hover:scale-[1.04] transition duration-300"
                              />
                              <span className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-white text-black flex items-center justify-center shadow-lg opacity-0 group-hover:opacity-100 transition">
                                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                              </span>
                            </div>
                            <div className="mt-2.5">
                              <div className="text-xs sm:text-[13.5px] font-bold text-white truncate">
                                {album.title}
                              </div>
                              <div className="text-[11px] font-num-rounded text-white/55 truncate mt-0.5">
                                {album.artist} · {album.tracks.length} {isVi ? 'bài' : 'tracks'}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* Artists Grid when Artists Filter Selected */}
              {libraryFilter === 'artists' && (
                <section className="space-y-3 mochy-view-enter">
                  <h3 className="font-display-rounded text-base font-bold text-white">
                    {isVi ? 'Nghệ sĩ trong thư viện & YouTube Music' : 'Artists'}
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
                    {topArtists.map((artist) => (
                      <button
                        key={`lib-art-${artist.id}`}
                        type="button"
                        onClick={() => setSelectedArtist(artist)}
                        className="p-4 rounded-[24px] mochy-liquid-glass hover:bg-white/[0.08] flex flex-col items-center text-center transition cursor-pointer group"
                      >
                        <div className="w-20 h-20 rounded-full overflow-hidden shadow-lg">
                          <img
                            src={upgradeYouTubeThumbnailUrl(artist.avatar, artist.featuredRelease.id)}
                            alt={artist.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition"
                          />
                        </div>
                        <div className="mt-2.5 text-xs font-bold text-white truncate w-full">{artist.name}</div>
                        <div className="text-[11px] font-num-rounded text-white/50">
                          {artist.trackCount} {isVi ? 'bài' : 'tracks'}
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Saved Playlists Section */}
              {(libraryFilter === 'all' || libraryFilter === 'playlists') && (
                <section className="space-y-3">
                  <h3 className="font-display-rounded text-base font-bold text-white">
                    {isVi ? 'Danh sách phát của bạn' : 'Your Playlists'}
                  </h3>
                  {filteredPlaylists.length === 0 ? (
                    <div className="p-8 rounded-[24px] mochy-liquid-glass text-center space-y-3">
                      <ListMusic className="w-7 h-7 text-white/40 mx-auto" />
                      <p className="text-sm text-white/75 font-medium">
                        {isVi ? 'Chưa có playlist nhạc nào được lưu' : 'No saved playlists yet'}
                      </p>
                      <button
                        type="button"
                        onClick={onCreateSavedPlaylist}
                        className="h-9 px-4 rounded-full bg-white text-black text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{isVi ? 'Tạo playlist đầu tiên' : 'Create first playlist'}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      {filteredPlaylists.map((pl) => {
                        const cover = pl.tracks[0]
                          ? upgradeYouTubeThumbnailUrl(pl.tracks[0].cover, pl.tracks[0].videoId)
                          : '';
                        return (
                          <div
                            key={pl.id}
                            className="p-4 rounded-[24px] mochy-liquid-glass hover:bg-white/[0.08] flex items-center gap-3.5 transition"
                          >
                            <button
                              type="button"
                              onClick={() => onOpenSavedPlaylist(pl)}
                              className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <div className="w-14 h-14 rounded-[16px] overflow-hidden bg-zinc-900 shadow-md shrink-0 flex items-center justify-center">
                                {cover ? (
                                  <img
                                    src={cover}
                                    alt={pl.name}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <ListMusic className="w-5 h-5 text-white/40" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-white truncate">{pl.name}</div>
                                <div className="text-xs font-num-rounded text-white/55 mt-0.5">
                                  {isVi ? `${pl.tracks.length} bài hát` : `${pl.tracks.length} tracks`}
                                </div>
                              </div>
                            </button>

                            <button
                              type="button"
                              disabled={pl.tracks.length === 0}
                              onClick={() => handlePlaySavedPlaylist(pl)}
                              aria-label={isVi ? `Phát ${pl.name}` : `Play ${pl.name}`}
                              className="w-9 h-9 rounded-full bg-white text-black disabled:opacity-30 hover:scale-105 active:scale-95 flex items-center justify-center transition cursor-pointer shrink-0"
                            >
                              <Play className="w-4 h-4 fill-current ml-0.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* Liked & Recent Tracklists */}
              {(libraryFilter === 'all' || libraryFilter === 'liked' || libraryFilter === 'recent') && (
                <section className="space-y-3">
                  <h3 className="font-display-rounded text-base font-bold text-white">
                    {libraryFilter === 'recent'
                      ? isVi
                        ? 'Lịch sử nghe gần đây'
                        : 'Recently Played'
                      : isVi
                      ? 'Bài hát đã thích'
                      : 'Liked Songs'}
                  </h3>
                  {(() => {
                    const list = libraryFilter === 'recent' ? filteredRecent : filteredLiked;
                    if (list.length === 0) {
                      return (
                        <div className="p-8 rounded-[24px] mochy-liquid-glass text-center text-xs text-white/55">
                          {libraryFilter === 'recent'
                            ? isVi
                              ? 'Phát một bài hát ở Trang chủ để lưu lịch sử nghe tại đây.'
                              : 'Play any song from Home to build your listening history.'
                            : isVi
                            ? 'Nhấn biểu tượng trái tim trên bài hát bất kỳ để thêm vào bộ sưu tập Yêu thích.'
                            : 'Tap the heart icon on any song to collect your favorites here.'}
                        </div>
                      );
                    }
                    return (
                      <div className="rounded-[24px] mochy-liquid-glass divide-y divide-white/[0.06] overflow-hidden">
                        {list.map((tr, idx) => (
                          <div
                            key={`${libraryFilter}-${tr.id}`}
                            style={{ '--mochy-i': idx } as React.CSSProperties}
                            className="mochy-stagger-in px-4 py-3 hover:bg-white/[0.05] flex items-center gap-3 transition"
                          >
                            <button
                              type="button"
                              onClick={() => playTrackInQueue(list, idx)}
                              className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <div className="w-11 h-11 rounded-[16px] overflow-hidden bg-zinc-900 shrink-0 shadow-md">
                              <img
                                src={upgradeYouTubeThumbnailUrl(tr.cover, tr.id)}
                                alt={tr.title}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onError={(e) => handleYouTubeThumbError(e.currentTarget, tr.id)}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-semibold text-white truncate">
                                {tr.title}
                              </div>
                              <div className="text-xs text-zinc-400 truncate">{tr.artist}</div>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleLike(tr)}
                            aria-label={isVi ? 'Chuyển trạng thái thích' : 'Toggle like'}
                            className={`w-9 h-9 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 ${
                              likedIdSet.has(tr.id)
                                ? 'text-white bg-white/[0.12]'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            <Heart
                              className={`w-4 h-4 ${likedIdSet.has(tr.id) ? 'fill-current' : ''}`}
                            />
                          </button>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </section>
            )}
          </div>
        )}

        {/* ===================== SUB-VIEW 4: HUB / PROFILE & AUDIO LAB (Screenshot 4) ===================== */}
        {!selectedArtist && subTab === 'audioLab' && (
          <OmniMusicAudioLab
            lang={lang}
            profile={userProfile}
            settings={audioLab}
            playerStyle={playerStyle}
            listeningSeconds={listeningSeconds}
            likedCount={likedTracks.length}
            recentCount={recentTracks.length}
            savedPlaylistCount={savedMusicPlaylists.length}
            topArtistName={topArtists[0]?.name}
            onUpdateProfileName={(displayName) =>
              setUserProfile((prev) => ({ ...prev, displayName }))
            }
            onUpdateSettings={setAudioLab}
            onChangePlayerStyle={setPlayerStyle}
          />
        )}
      </div>

      {typeof document !== 'undefined' &&
        createPortal(
          <>
            {/* Bottom scrim and glass controls are portaled to avoid transformed page ancestors. */}
            <div
              aria-hidden="true"
              className="md:hidden pointer-events-none fixed inset-x-0 bottom-0 h-[calc(116px+env(safe-area-inset-bottom,0px))] z-[49] mochy-bottom-blur-scrim"
            />
            {currentTrack && (
              <div
                data-testid="omni-music-mini-player"
                className="fixed left-3 right-3 bottom-[calc(78px+env(safe-area-inset-bottom,0px))] z-[51] rounded-[20px] omni-music-mini-player-glass md:left-auto md:right-5 md:bottom-[calc(14px+env(safe-area-inset-bottom,0px))] md:w-[376px] lg:right-6 lg:w-[416px]"
              >
          <div className="px-3.5 py-2.5 flex items-center gap-3">
            <button
              type="button"
              data-testid="omni-music-mini-expand"
              onClick={() => setPlayerExpanded(true)}
              className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
            >
              <div className="w-[42px] h-[42px] rounded-[10px] overflow-hidden bg-zinc-900 shrink-0 shadow-md">
                <img
                  key={currentTrack.id}
                  src={upgradeYouTubeThumbnailUrl(currentTrack.cover, currentTrack.id)}
                  alt={currentTrack.title}
                  referrerPolicy="no-referrer"
                  onError={(e) => handleYouTubeThumbError(e.currentTarget, currentTrack.id)}
                  className="mochy-cover-blur-in w-full h-full object-cover"
                />
              </div>
              <div key={currentTrack.id} className="mochy-lyric-spotlight-enter min-w-0 flex-1">
                <div className="omni-mini-player-title font-display-rounded text-[14px] font-bold text-white truncate">
                  {currentTrack.title}
                </div>
                <div className="text-[12px] text-white/60 truncate">
                  {`${currentTrack.artist} — ${currentTrack.title}`}
                </div>
              </div>
            </button>

            <div className="flex items-center gap-0.5 shrink-0">
              {playbackError && (
                <button
                  type="button"
                  onClick={handleRetryPlayback}
                  aria-label={`${isVi ? 'Thử lại' : 'Try again'}: ${playbackError}`}
                  className="h-8 rounded-full bg-white/10 px-3 text-[11px] font-semibold text-white hover:bg-white/15"
                >
                  {isVi ? 'Thử lại' : 'Try again'}
                </button>
              )}
              <button
                type="button"
                data-testid="omni-music-mini-playpause"
                onClick={handleTogglePlay}
                aria-label={isPlaying ? (isVi ? 'Tạm dừng' : 'Pause') : isVi ? 'Phát' : 'Play'}
                className="w-10 h-10 rounded-full hover:bg-white/[0.1] active:scale-90 text-white flex items-center justify-center transition cursor-pointer"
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
                data-testid="omni-music-mini-next"
                onClick={() => handleStepTrack(1)}
                aria-label={isVi ? 'Bài tiếp theo' : 'Next track'}
                className="w-10 h-10 rounded-full hover:bg-white/[0.1] active:scale-90 text-white flex items-center justify-center transition cursor-pointer"
              >
                <FastForward className="w-5 h-5 fill-current" />
              </button>
              <button
                type="button"
                onClick={() => setPlayerExpanded(true)}
                aria-label={isVi ? 'Mở trình phát & lời bài hát' : 'Expand fullscreen player & lyrics'}
                className="hidden md:flex w-8 h-8 rounded-full hover:bg-white/[0.1] text-white/70 hover:text-white items-center justify-center transition cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div
            data-testid="omni-music-mini-progress"
            className="h-[2.5px] mx-3 mb-0.5 rounded-full overflow-hidden bg-white/[0.08]"
          >
            <div
              className="h-full w-full origin-left bg-white shadow-[0_0_8px_rgba(255,255,255,0.55)]"
              style={{ transform: `scaleX(${miniProgressPct / 100})` }}
            />
          </div>
              </div>
            )}

            {/* Single floating four-tab Mochy pill dock */}
            <nav
              data-testid="omni-music-mobile-dock"
              aria-label={isVi ? 'Thanh điều hướng Omni Music' : 'Omni Music dock'}
              className="md:hidden fixed left-3 right-3 bottom-[calc(10px+env(safe-area-inset-bottom,0px))] z-[50] h-[60px] px-1.5 rounded-full omni-music-dock-glass grid grid-cols-4 items-center gap-1"
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = subTab === item.id && !selectedArtist;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`omni-music-mobile-tab-${item.id}`}
                    onClick={() => {
                      setSelectedArtist(null);
                      setSubTab(item.id);
                    }}
                    aria-label={isVi ? item.labelVi : item.labelEn}
                    aria-current={active ? 'page' : undefined}
                    className={`h-12 rounded-full flex items-center justify-center transition-all duration-200 active:scale-95 cursor-pointer ${
                      active
                        ? 'omni-floating-nav-active text-white'
                        : 'text-white/65 hover:text-white'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                  </button>
                );
              })}
            </nav>
          </>,
          controlsPortalRoot || document.body
        )}

      {/* ===================== FULLSCREEN MOCHY PLAYER OVERLAY ===================== */}
      <AppErrorBoundary
        key={playerExpanded ? 'player-open' : 'player-closed'}
        onClose={() => setPlayerExpanded(false)}
      >
        <OmniMusicPlayerOverlay
          lang={lang}
          open={playerExpanded}
          track={currentTrack}
          queue={queue}
          queueIndex={queueIndex}
          isPlaying={isPlaying}
          isBuffering={isBuffering}
          playbackError={playbackError}
          onRetryPlayback={handleRetryPlayback}
          currentTime={safeCurrentTime}
          duration={safeDuration}
          volume={volume}
          muted={muted}
          shuffle={shuffle}
          repeatMode={repeatMode}
          isLiked={Boolean(currentTrack && likedIdSet.has(currentTrack.id))}
          playerStyle={playerStyle}
          audioLab={audioLab}
          onChangePlayerStyle={setPlayerStyle}
          onClose={() => setPlayerExpanded(false)}
          onTogglePlay={handleTogglePlay}
          onPrev={() => handleStepTrack(-1)}
          onNext={() => handleStepTrack(1)}
          onSeek={handleSeek}
          onChangeVolume={(v) => {
            setMuted(false);
            setVolume(v);
          }}
          onToggleMute={() => setMuted((m) => !m)}
          onToggleShuffle={() => setShuffle((s) => !s)}
          onCycleRepeat={() =>
            setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'))
          }
          onToggleLike={handleToggleLike}
          onSaveToPlaylist={(tr) => onSaveTrackToPlaylist(omniMusicTrackToYTVideo(tr))}
          onSelectQueueIndex={(idx) => playTrackInQueue(queue, idx, false)}
          onOpenAudioLab={() => {
            setSelectedArtist(null);
            setSubTab('audioLab');
          }}
          onOpenVideoInOmniTube={
            onOpenVideoInOmniTube
              ? (tr) => onOpenVideoInOmniTube(omniMusicTrackToYTVideo(tr))
              : undefined
          }
        />
      </AppErrorBoundary>
    </div>
  );
};
