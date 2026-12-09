import { upgradeYouTubeThumbnailUrl, type YTVideoResult } from './youtubeHiFiLogic';
import {
  isLowValueOrNewsNoise,
  isVideoHiddenByFeedback,
  type UserInterestProfile,
} from './youtubeRecommendationEngine';

export type MusicSearchUploadWindow = 'any' | 'week' | 'month' | 'year';

export interface MusicMixPreset {
  id: string;
  titleVi: string;
  titleEn: string;
  curatorVi: string;
  curatorEn: string;
  query: string;
  accentTint: string;
  uploadDate?: MusicSearchUploadWindow;
  sortBy?: 'relevance' | 'views' | 'date';
}

export interface DailyDiscoveryQueryPreset {
  id: string;
  labelVi: string;
  labelEn: string;
  query: string;
  uploadDate: MusicSearchUploadWindow;
  sortBy: 'relevance' | 'views' | 'date';
}

export interface MusicAlbum2026Preset {
  id: string;
  titleVi: string;
  titleEn: string;
  artist: string;
  genreVi: string;
  genreEn: string;
  year: number;
  query: string;
  accentTint: string;
  uploadDate?: MusicSearchUploadWindow;
  sortBy?: 'relevance' | 'views' | 'date';
}

export interface CommunityMusicMixTrack {
  video: YTVideoResult;
  compactViewsLabel: string;
  subtitle: string;
}

export interface CommunityMusicMix {
  id: string;
  title: string;
  curator: string;
  accentTint: string;
  coverGrid: string[];
  totalViews: number;
  totalViewsLabel: string;
  trackCountLabel: string;
  metaLine: string;
  tracks: CommunityMusicMixTrack[];
}

export interface MusicAlbum2026 {
  id: string;
  title: string;
  artist: string;
  genre: string;
  year: number;
  releaseLabel: string;
  metaLine: string;
  accentTint: string;
  artworkUrl: string;
  coverGrid: string[];
  totalDurationSec: number;
  totalDurationLabel: string;
  tracks: CommunityMusicMixTrack[];
}

// ==================== DAILY DATE KEY & DETERMINISTIC ROTATION ====================

export function getMusicDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatMusicDateBadge(dateKey: string, isVi: boolean): string {
  const parts = String(dateKey || '').split('-');
  if (parts.length !== 3) return dateKey;
  const [y, m, d] = parts;
  if (isVi) {
    return `${d}/${m}/${y}`;
  }
  const monthNames = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const mIdx = Math.max(0, Math.min(11, Number.parseInt(m, 10) - 1));
  return `${monthNames[mIdx]} ${Number.parseInt(d, 10)}, ${y}`;
}

export function hashDailySeed(dateKey: string, salt = 0): number {
  const input = `${dateKey}::${salt}`;
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function selectDailySubset<T>(
  pool: readonly T[],
  dateKey: string,
  refreshOffset: number,
  count: number,
  salt: number
): T[] {
  if (pool.length <= count) return [...pool];
  const seed = hashDailySeed(dateKey, salt + refreshOffset * 31);
  // Pick a deterministic starting stride & permutation so consecutive days always differ noticeably
  const indexed = pool.map((item, idx) => ({
    item,
    rank: hashDailySeed(`${dateKey}:${refreshOffset}:${idx}`, salt + 7),
  }));
  // Ensure day-to-day shift by also rotating the sorted order by (seed % pool.length)
  indexed.sort((a, b) => a.rank - b.rank);
  const startShift = seed % indexed.length;
  const rotated = [...indexed.slice(startShift), ...indexed.slice(0, startShift)];
  return rotated.slice(0, count).map((entry) => entry.item);
}

// ==================== YOUTUBE MUSIC TRENDING PLAYLIST POOLS (ROTATES DAILY) ====================

export const TRENDING_MUSIC_PLAYLIST_POOLS: readonly MusicMixPreset[] = [
  {
    id: 'ytm-vpop-trending-2026',
    titleVi: 'V-Pop Thịnh Hành 2026',
    titleEn: 'Trending V-Pop 2026',
    curatorVi: 'YouTube Music VN',
    curatorEn: 'YouTube Music VN',
    query: 'Nhạc trẻ V-Pop mới nhất 2026 Official MV thịnh hành',
    accentTint: 'rgba(92, 56, 104, 0.44)',
    uploadDate: 'month',
    sortBy: 'views',
  },
  {
    id: 'ytm-global-top-hits-2026',
    titleVi: 'YouTube Music Global Top 2026',
    titleEn: 'YouTube Music Global Top 2026',
    curatorVi: 'YouTube Music Charts',
    curatorEn: 'YouTube Music Charts',
    query: 'Top Pop Hits 2026 Official Music Video YouTube Music trending',
    accentTint: 'rgba(52, 86, 82, 0.44)',
    uploadDate: 'month',
    sortBy: 'views',
  },
  {
    id: 'ytm-remix-edm-hot-2026',
    titleVi: 'Remix & EDM Bùng Nổ 2026',
    titleEn: 'Trending Remix & EDM 2026',
    curatorVi: 'Club & Remix Charts',
    curatorEn: 'Club & Remix Charts',
    query: 'Nhạc Remix EDM Vinahouse 2026 mới nhất cực cuốn Official',
    accentTint: 'rgba(44, 68, 108, 0.46)',
    uploadDate: 'month',
    sortBy: 'relevance',
  },
  {
    id: 'ytm-kpop-viral-2026',
    titleVi: 'K-Pop Viral & Comeback 2026',
    titleEn: 'K-Pop Viral & Comebacks 2026',
    curatorVi: 'K-Pop Radar',
    curatorEn: 'K-Pop Radar',
    query: 'Kpop new song 2026 Official MV trending YouTube Music',
    accentTint: 'rgba(104, 54, 78, 0.44)',
    uploadDate: 'month',
    sortBy: 'views',
  },
  {
    id: 'ytm-usuk-hot100-2026',
    titleVi: 'US-UK Hot Hits 2026',
    titleEn: 'US-UK Hot Hits 2026',
    curatorVi: 'Global Pop',
    curatorEn: 'Global Pop',
    query: 'New English Pop Songs 2026 Official Music Video Billboard',
    accentTint: 'rgba(48, 78, 96, 0.44)',
    uploadDate: 'month',
    sortBy: 'views',
  },
  {
    id: 'ytm-ballad-rnb-2026',
    titleVi: 'Ballad & R&B Nghe Nhiều Nhất',
    titleEn: 'Most Played Ballads & R&B',
    curatorVi: 'YouTube Music Chill',
    curatorEn: 'YouTube Music Chill',
    query: 'Nhạc Ballad R&B Việt Nam 2026 Official MV hay nhất',
    accentTint: 'rgba(94, 68, 52, 0.44)',
    uploadDate: 'year',
    sortBy: 'views',
  },
  {
    id: 'ytm-indie-acoustic-2026',
    titleVi: 'Indie & Acoustic Đêm Khuya',
    titleEn: 'Late Night Indie & Acoustic',
    curatorVi: 'Acoustic Sessions',
    curatorEn: 'Acoustic Sessions',
    query: 'Nhạc Indie Acoustic Chill Việt Nam 2026 Official Audio',
    accentTint: 'rgba(84, 70, 56, 0.44)',
    uploadDate: 'year',
    sortBy: 'relevance',
  },
  {
    id: 'ytm-rap-hiphop-2026',
    titleVi: 'Rap & Hip-Hop Thịnh Hành',
    titleEn: 'Trending Rap & Hip-Hop 2026',
    curatorVi: 'Hip-Hop Pulse',
    curatorEn: 'Hip-Hop Pulse',
    query: 'Rap Việt Hip Hop mới nhất 2026 Official MV trending',
    accentTint: 'rgba(96, 52, 52, 0.46)',
    uploadDate: 'month',
    sortBy: 'relevance',
  },
  {
    id: 'ytm-lofi-synthwave-2026',
    titleVi: 'Lofi Chill & Mashup Thư Giãn',
    titleEn: 'Lofi Chill & Smooth Mashups',
    curatorVi: 'Night Chill',
    curatorEn: 'Night Chill',
    query: 'Lofi Chill Mashup Việt Nam 2026 Official Audio thư giãn',
    accentTint: 'rgba(54, 64, 98, 0.44)',
    uploadDate: 'month',
    sortBy: 'relevance',
  },
  {
    id: 'ytm-electronic-workout-2026',
    titleVi: 'Electronic & Workout 2026',
    titleEn: 'Electronic & Workout 2026',
    curatorVi: 'Energy Mix',
    curatorEn: 'Energy Mix',
    query: 'Best Electronic House Phonk EDM 2026 Official Audio',
    accentTint: 'rgba(46, 84, 72, 0.44)',
    uploadDate: 'month',
    sortBy: 'relevance',
  },
];

// Keep backwards-compatible export referencing the first 4 trending presets
export const MUSIC_MIX_PRESETS: readonly MusicMixPreset[] =
  TRENDING_MUSIC_PLAYLIST_POOLS.slice(0, 4);

// ==================== DAILY NEW MUSIC ROTATION QUERIES (12 THEMES) ====================

export const DAILY_NEW_MUSIC_ROTATION_POOLS: readonly DailyDiscoveryQueryPreset[] = [
  {
    id: 'daily-vpop-fresh',
    labelVi: 'V-Pop mới phát hành',
    labelEn: 'Fresh V-Pop releases',
    query: 'MV nhạc trẻ Việt Nam mới ra mắt 2026 Official MV',
    uploadDate: 'week',
    sortBy: 'relevance',
  },
  {
    id: 'daily-global-new',
    labelVi: 'Nhạc quốc tế mới nhất',
    labelEn: 'New Global releases',
    query: 'New Music Friday 2026 Official Music Video Pop',
    uploadDate: 'week',
    sortBy: 'relevance',
  },
  {
    id: 'daily-kpop-new',
    labelVi: 'K-Pop mới ra mắt',
    labelEn: 'New K-Pop drops',
    query: 'Kpop new release 2026 Official MV comeback',
    uploadDate: 'month',
    sortBy: 'date',
  },
  {
    id: 'daily-remix-new',
    labelVi: 'Remix mới cực cháy',
    labelEn: 'Fresh Remix drops',
    query: 'Nhạc Remix TikTok mới nhất 2026 Official Audio',
    uploadDate: 'week',
    sortBy: 'relevance',
  },
  {
    id: 'daily-rnb-soul',
    labelVi: 'R&B & Chill mới',
    labelEn: 'Fresh R&B & Soul',
    query: 'New R&B Soul Indie songs 2026 Official Audio Visualizer',
    uploadDate: 'month',
    sortBy: 'relevance',
  },
  {
    id: 'daily-usuk-viral',
    labelVi: 'US-UK đang lên xu hướng',
    labelEn: 'Rising US-UK hits',
    query: 'Viral English Pop Songs 2026 Official Lyric Video',
    uploadDate: 'month',
    sortBy: 'views',
  },
  {
    id: 'daily-indie-vn',
    labelVi: 'Indie Việt mới nhất',
    labelEn: 'Fresh Vietnamese Indie',
    query: 'Nhạc Indie Việt Nam mới 2026 Official Audio Visualizer',
    uploadDate: 'month',
    sortBy: 'relevance',
  },
  {
    id: 'daily-edm-house',
    labelVi: 'EDM & Dance mới 2026',
    labelEn: 'New EDM & Dance 2026',
    query: 'New EDM House Melodic Techno 2026 Official Release',
    uploadDate: 'month',
    sortBy: 'relevance',
  },
  {
    id: 'daily-rap-hiphop',
    labelVi: 'Rap & Melodic mới',
    labelEn: 'Fresh Rap & Melodic',
    query: 'Nhạc Rap Việt mới nhất 2026 Official MV Audio',
    uploadDate: 'month',
    sortBy: 'relevance',
  },
  {
    id: 'daily-jpop-anime',
    labelVi: 'J-Pop & City Pop 2026',
    labelEn: 'J-Pop & City Pop 2026',
    query: 'New J-Pop Anime Opening Song 2026 Official Music Video',
    uploadDate: 'month',
    sortBy: 'views',
  },
  {
    id: 'daily-acoustic-live',
    labelVi: 'Acoustic Live 2026',
    labelEn: 'Live Acoustic 2026',
    query: 'Live Acoustic Session Ballad 2026 Official Performance',
    uploadDate: 'month',
    sortBy: 'relevance',
  },
  {
    id: 'daily-latin-afro',
    labelVi: 'Latin & Afrobeats 2026',
    labelEn: 'Latin & Afrobeats 2026',
    query: 'New Afrobeats Latin Pop Hit 2026 Official Music Video',
    uploadDate: 'month',
    sortBy: 'views',
  },
];

// ==================== 2026 NEW ALBUMS CATALOG (ROTATES DAILY) ====================

export const ALBUM_2026_CATALOG: readonly MusicAlbum2026Preset[] = [
  {
    id: 'album-2026-vpop-deluxe',
    titleVi: 'V-Pop Horizon (2026 Edition)',
    titleEn: 'V-Pop Horizon (2026 Edition)',
    artist: 'Various V-Pop Artists',
    genreVi: 'V-Pop',
    genreEn: 'V-Pop',
    year: 2026,
    query: 'Nhạc trẻ V-Pop Official MV Sơn Tùng HIEUTHUHAI Wren Evans SOOBIN 2026',
    accentTint: 'rgba(98, 56, 94, 0.45)',
    uploadDate: 'year',
    sortBy: 'views',
  },
  {
    id: 'album-2026-global-pop',
    titleVi: 'Midnight Pop Sessions 2026',
    titleEn: 'Midnight Pop Sessions 2026',
    artist: 'Global Pop Collective',
    genreVi: 'Pop Quốc Tế',
    genreEn: 'Global Pop',
    year: 2026,
    query: 'The Weeknd Bruno Mars Lady Gaga Billie Eilish Sabrina Carpenter Official Music Video',
    accentTint: 'rgba(46, 78, 108, 0.45)',
    uploadDate: 'year',
    sortBy: 'views',
  },
  {
    id: 'album-2026-kpop-era',
    titleVi: 'Seoul Pulse: 2026 Comebacks',
    titleEn: 'Seoul Pulse: 2026 Comebacks',
    artist: 'K-Pop 2026 Releases',
    genreVi: 'K-Pop',
    genreEn: 'K-Pop',
    year: 2026,
    query: 'Kpop Official MV aespa BLACKPINK ROSÉ G-DRAGON IVE NewJeans 2026',
    accentTint: 'rgba(108, 52, 74, 0.45)',
    uploadDate: 'year',
    sortBy: 'views',
  },
  {
    id: 'album-2026-indie-velvet',
    titleVi: 'Velvet Dusk · Indie & R&B 2026',
    titleEn: 'Velvet Dusk · Indie & R&B 2026',
    artist: 'Indie & R&B Curated',
    genreVi: 'Indie / R&B',
    genreEn: 'Indie / R&B',
    year: 2026,
    query: 'Nhạc Indie Việt Nam Vũ. tlinh Low G Ngọt Chillies Official MV',
    accentTint: 'rgba(88, 68, 52, 0.45)',
    uploadDate: 'year',
    sortBy: 'views',
  },
  {
    id: 'album-2026-neon-remix',
    titleVi: 'Afterhours Remix Vol. 2026',
    titleEn: 'Afterhours Remix Vol. 2026',
    artist: 'Club & Electronic 2026',
    genreVi: 'EDM / Remix',
    genreEn: 'EDM / Remix',
    year: 2026,
    query: 'Nhạc Remix EDM Alan Walker Calvin Harris David Guetta Martin Garrix Official',
    accentTint: 'rgba(42, 84, 88, 0.45)',
    uploadDate: 'year',
    sortBy: 'views',
  },
  {
    id: 'album-2026-acoustic-unplugged',
    titleVi: 'Unplugged Studio 2026',
    titleEn: 'Unplugged Studio 2026',
    artist: 'Acoustic Live Ensemble',
    genreVi: 'Acoustic',
    genreEn: 'Acoustic',
    year: 2026,
    query: 'Live Acoustic Session Hà Anh Tuấn Phan Mạnh Quỳnh Ed Sheeran Official Live',
    accentTint: 'rgba(94, 76, 48, 0.45)',
    uploadDate: 'year',
    sortBy: 'views',
  },
  {
    id: 'album-2026-rap-underground',
    titleVi: 'Concrete Flow 2026 LP',
    titleEn: 'Concrete Flow 2026 LP',
    artist: 'Hip-Hop & Rap 2026',
    genreVi: 'Hip-Hop',
    genreEn: 'Hip-Hop',
    year: 2026,
    query: 'Rap Việt Official MV Đen Vâu Binz Karik Kendrick Lamar Travis Scott',
    accentTint: 'rgba(84, 48, 56, 0.45)',
    uploadDate: 'year',
    sortBy: 'views',
  },
  {
    id: 'album-2026-cinema-ost',
    titleVi: 'Cinema & Soundtrack 2026',
    titleEn: 'Cinema & Soundtrack 2026',
    artist: 'Original Motion Picture 2026',
    genreVi: 'OST / Phim',
    genreEn: 'Soundtrack',
    year: 2026,
    query: 'Nhạc phim OST hay nhất Official MV Hans Zimmer Adele Lana Del Rey',
    accentTint: 'rgba(54, 62, 92, 0.45)',
    uploadDate: 'year',
    sortBy: 'views',
  },
];

export function selectDailyTrendingPresets(
  dateKey: string = getMusicDateKey(),
  refreshOffset = 0,
  count = 4
): MusicMixPreset[] {
  return selectDailySubset(TRENDING_MUSIC_PLAYLIST_POOLS, dateKey, refreshOffset, count, 101);
}

export function selectDailyDiscoveryQueries(
  dateKey: string = getMusicDateKey(),
  refreshOffset = 0,
  count = 3
): DailyDiscoveryQueryPreset[] {
  return selectDailySubset(DAILY_NEW_MUSIC_ROTATION_POOLS, dateKey, refreshOffset, count, 211);
}

export function selectDailyAlbums2026Presets(
  dateKey: string = getMusicDateKey(),
  refreshOffset = 0,
  count = 6
): MusicAlbum2026Preset[] {
  return selectDailySubset(ALBUM_2026_CATALOG, dateKey, refreshOffset, count, 307);
}

// ==================== PURE MUSIC TRACK FILTER & DAILY SHUFFLE ====================

export function isUnrelatedRegionalMusicNoise(video: YTVideoResult): boolean {
  const combined = `${video.title || ''} ${video.author || ''}`;
  if (/[\u0600-\u06FF\u0900-\u0D7F]/.test(combined)) return true;
  if (
    /\b(kannada|telugu|tamil|malayalam|bhojpuri|punjabi|haryanvi|marathi|gujarati|qawwali|lahooti|chandan shetty|rathinamo|saurav srisan)\b/i.test(
      combined
    )
  ) {
    return true;
  }
  return false;
}

export function isValidMusicTrack(
  video: YTVideoResult,
  options: { maxDurationSec?: number } = {}
): boolean {
  if (!video?.id) return false;
  if (video.isLive) return false;
  if (isLowValueOrNewsNoise(video)) return false;
  if (isUnrelatedRegionalMusicNoise(video)) return false;
  const maxDur = options.maxDurationSec ?? 1200;
  if (typeof video.duration === 'number' && video.duration > 0) {
    if (video.duration < 45) return false; // skip ultra-short trailers/snippets
    if (video.duration > maxDur) return false;
  }
  return true;
}

export function rotateTracksForDay(
  items: YTVideoResult[],
  dateKey: string,
  refreshOffset = 0,
  salt = 0
): YTVideoResult[] {
  if (!Array.isArray(items) || items.length <= 1) return items || [];
  // Keep strong quality/popularity near top while genuinely rotating order per calendar day
  const scored = items.map((item, idx) => {
    const jitter = (hashDailySeed(`${dateKey}:${refreshOffset}:${item.id}`, salt) % 1000) / 1000;
    const baseOrderScore = Math.max(0, 1 - idx * 0.04);
    const views = typeof item.views === 'number' && Number.isFinite(item.views) ? item.views : 0;
    // Strongly reward recognizable tracks (>= 10K views) and deprioritize tiny (< 1,000 view) obscure uploads
    let qualityBoost = 0.25;
    if (views >= 1_000_000) qualityBoost = 0.72;
    else if (views >= 100_000) qualityBoost = 0.58;
    else if (views >= 10_000) qualityBoost = 0.44;
    else if (views > 0 && views < 1_000) qualityBoost = -0.35;
    return {
      item,
      score: baseOrderScore * 0.28 + qualityBoost + jitter * 0.46,
    };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.map((entry) => entry.item);
}

export function formatCompactMusicViews(
  views: number | undefined,
  isVi: boolean,
  viewText?: string
): string {
  if (typeof views === 'number' && Number.isFinite(views) && views > 0) {
    if (views >= 1_000_000_000) {
      const val = (views / 1_000_000_000).toFixed(1).replace(/\.0$/, '');
      return isVi ? `${val.replace('.', ',')} T lượt xem` : `${val}B views`;
    }
    if (views >= 1_000_000) {
      const val = (views / 1_000_000).toFixed(1).replace(/\.0$/, '');
      return isVi ? `${val.replace('.', ',')} Tr lượt xem` : `${val}M views`;
    }
    if (views >= 1_000) {
      const val = (views / 1_000).toFixed(views >= 100_000 ? 0 : 1).replace(/\.0$/, '');
      return isVi ? `${val.replace('.', ',')} N lượt xem` : `${val}K views`;
    }
    return isVi ? `${Math.round(views)} lượt xem` : `${Math.round(views)} views`;
  }
  if (viewText && viewText.trim()) {
    return viewText.trim();
  }
  return isVi ? 'Thịnh hành' : 'Trending';
}

export function resolveTrackSquareThumb(video: YTVideoResult): string {
  return upgradeYouTubeThumbnailUrl(video.cover, video.id, { isLive: video.isLive });
}

export function buildCommunityMusicMixes(
  buckets: Array<{ preset: MusicMixPreset; items: YTVideoResult[] }>,
  options: {
    isVi: boolean;
    profile?: UserInterestProfile | null;
    maxTracksPerMix?: number;
    dateKey?: string;
    refreshOffset?: number;
  }
): CommunityMusicMix[] {
  const { isVi, profile, maxTracksPerMix = 8, dateKey, refreshOffset = 0 } = options;
  const globalSeenIds = new Set<string>();
  const mixes: CommunityMusicMix[] = [];

  for (let bIdx = 0; bIdx < buckets.length; bIdx++) {
    const { preset, items } = buckets[bIdx];
    if (!Array.isArray(items) || items.length === 0) continue;

    const orderedItems = dateKey
      ? rotateTracksForDay(items, dateKey, refreshOffset, 400 + bIdx * 17)
      : items;

    // Prefer individual songs/MVs (<= 12 min), then medium mixes (<= 20 min); only use multi-hour videos if < 3 tracks
    const preferred: YTVideoResult[] = [];
    const medium: YTVideoResult[] = [];
    const longFallback: YTVideoResult[] = [];
    const bucketSeenIds = new Set<string>();

    for (const item of orderedItems) {
      if (!item?.id || globalSeenIds.has(item.id) || bucketSeenIds.has(item.id)) continue;
      if (profile && isVideoHiddenByFeedback(profile, item)) continue;
      if (!isValidMusicTrack(item, { maxDurationSec: 1200 })) continue;
      bucketSeenIds.add(item.id);
      if (item.duration > 0 && item.duration <= 720) {
        preferred.push(item);
      } else if (item.duration > 0 && item.duration <= 1200) {
        medium.push(item);
      } else {
        longFallback.push(item);
      }
    }

    const cleanTracks = [...preferred, ...medium];
    const selected = (
      cleanTracks.length >= 3 ? cleanTracks : [...cleanTracks, ...longFallback]
    ).slice(0, maxTracksPerMix);
    if (selected.length < 3) continue;

    for (const item of selected) {
      globalSeenIds.add(item.id);
    }

    const coverPool = selected
      .map(resolveTrackSquareThumb)
      .filter((src) => src.length > 0);
    const coverGrid: string[] = [];
    for (let i = 0; i < 4; i++) {
      coverGrid.push(coverPool[i % Math.max(1, coverPool.length)] || '');
    }

    const totalViews = selected.reduce(
      (sum, v) =>
        sum +
        (typeof v.views === 'number' && Number.isFinite(v.views) && v.views > 0 ? v.views : 0),
      0
    );
    const totalViewsLabel = formatCompactMusicViews(totalViews > 0 ? totalViews : undefined, isVi);
    const trackCountLabel = isVi ? `${selected.length} bài hát` : `${selected.length} tracks`;
    const curator = isVi ? preset.curatorVi : preset.curatorEn;
    const metaLine = `${curator} · ${totalViewsLabel} · ${trackCountLabel}`;

    const tracks: CommunityMusicMixTrack[] = selected.map((video) => {
      const compactViewsLabel = formatCompactMusicViews(video.views, isVi, video.viewText);
      const authorClean = (video.author || 'YouTube Music').trim();
      return {
        video,
        compactViewsLabel,
        subtitle: `${authorClean} · ${compactViewsLabel}`,
      };
    });

    mixes.push({
      id: preset.id,
      title: isVi ? preset.titleVi : preset.titleEn,
      curator,
      accentTint: preset.accentTint,
      coverGrid,
      totalViews,
      totalViewsLabel,
      trackCountLabel,
      metaLine,
      tracks,
    });
  }

  return mixes;
}

export function buildAlbums2026(
  buckets: Array<{ preset: MusicAlbum2026Preset; items: YTVideoResult[] }>,
  options: {
    isVi: boolean;
    profile?: UserInterestProfile | null;
    maxTracksPerAlbum?: number;
    dateKey?: string;
    refreshOffset?: number;
  }
): MusicAlbum2026[] {
  const { isVi, profile, maxTracksPerAlbum = 8, dateKey, refreshOffset = 0 } = options;
  const globalSeenIds = new Set<string>();
  const albums: MusicAlbum2026[] = [];

  for (let bIdx = 0; bIdx < buckets.length; bIdx++) {
    const { preset, items } = buckets[bIdx];
    if (!Array.isArray(items) || items.length === 0) continue;

    const ordered = dateKey
      ? rotateTracksForDay(items, dateKey, refreshOffset, 600 + bIdx * 19)
      : items;

    const highPopSongs: YTVideoResult[] = [];
    const validSongs: YTVideoResult[] = [];
    const fallbackSongs: YTVideoResult[] = [];
    const bucketSeenIds = new Set<string>();

    for (const item of ordered) {
      if (!item?.id || globalSeenIds.has(item.id) || bucketSeenIds.has(item.id)) continue;
      if (profile && isVideoHiddenByFeedback(profile, item)) continue;
      if (!isValidMusicTrack(item, { maxDurationSec: 1500 })) continue;
      bucketSeenIds.add(item.id);
      const isShortSong = item.duration > 0 && item.duration <= 720;
      const hasSolidViews = typeof item.views !== 'number' || item.views === 0 || item.views >= 1_000;
      if (isShortSong && hasSolidViews) {
        highPopSongs.push(item);
      } else if (isShortSong) {
        validSongs.push(item);
      } else {
        fallbackSongs.push(item);
      }
    }

    const prioritized = [...highPopSongs, ...validSongs];
    const selected = (
      prioritized.length >= 3 ? prioritized : [...prioritized, ...fallbackSongs]
    ).slice(0, maxTracksPerAlbum);

    if (selected.length < 3) continue;

    for (const item of selected) {
      globalSeenIds.add(item.id);
    }

    const coverPool = selected.map(resolveTrackSquareThumb).filter((src) => src.length > 0);
    const artworkUrl = coverPool[0] || '';
    const coverGrid: string[] = [];
    for (let i = 0; i < 4; i++) {
      coverGrid.push(coverPool[i % Math.max(1, coverPool.length)] || '');
    }

    const totalDurationSec = selected.reduce(
      (sum, v) => sum + (typeof v.duration === 'number' && v.duration > 0 ? v.duration : 210),
      0
    );
    const totalMins = Math.max(1, Math.round(totalDurationSec / 60));
    const totalDurationLabel = isVi ? `${totalMins} phút` : `${totalMins} min`;

    const tracks: CommunityMusicMixTrack[] = selected.map((video) => {
      const compactViewsLabel = formatCompactMusicViews(video.views, isVi, video.viewText);
      const authorClean = (video.author || preset.artist).trim();
      return {
        video,
        compactViewsLabel,
        subtitle: `${authorClean} · ${compactViewsLabel}`,
      };
    });

    const leadArtists = Array.from(
      new Set(
        selected
          .map((v) => (v.author || '').trim())
          .filter((a) => a.length > 1 && !a.toLowerCase().startsWith('channel/'))
      )
    ).slice(0, 2);

    const artist = leadArtists.length > 0 ? leadArtists.join(', ') : preset.artist;
    const genre = isVi ? preset.genreVi : preset.genreEn;
    const releaseLabel = `Album · ${preset.year}`;
    const trackCountStr = isVi ? `${selected.length} bài` : `${selected.length} tracks`;

    albums.push({
      id: preset.id,
      title: isVi ? preset.titleVi : preset.titleEn,
      artist,
      genre,
      year: preset.year,
      releaseLabel,
      metaLine: `${releaseLabel} · ${genre} · ${trackCountStr}`,
      accentTint: preset.accentTint,
      artworkUrl,
      coverGrid,
      totalDurationSec,
      totalDurationLabel,
      tracks,
    });
  }

  return albums;
}

export function buildMixPlaybackQueue(
  mix: CommunityMusicMix,
  startIndex = 0
): {
  activeTrack: YTVideoResult | null;
  queue: YTVideoResult[];
} {
  if (!mix || !Array.isArray(mix.tracks) || mix.tracks.length === 0) {
    return { activeTrack: null, queue: [] };
  }
  const safeIdx = Math.max(0, Math.min(mix.tracks.length - 1, Math.floor(startIndex)));
  const activeTrack = mix.tracks[safeIdx]?.video || null;
  const queue = [
    ...mix.tracks.slice(safeIdx + 1).map((t) => t.video),
    ...mix.tracks.slice(0, safeIdx).map((t) => t.video),
  ];
  return { activeTrack, queue };
}

export interface DailyMusicDiscoveryCard {
  id: string;
  video: YTVideoResult;
  displayTitle: string;
  artistLabel: string;
  playsLabel: string;
  metaLine: string;
  reasonCaption: string;
  artworkUrl: string;
}

export interface QuickSingleItem {
  id: string;
  video: YTVideoResult;
  displayTitle: string;
  subtitle: string;
  artworkUrl: string;
}

export function cleanEditorialMusicTitle(rawTitle: string): string {
  const base = (rawTitle || '').trim();
  if (!base) return 'Untitled Track';
  const cleaned = base
    .replace(
      /\s*[\[(](?:official\s*(?:music\s*)?(?:video|mv|audio|lyric\s*video|visualizer)|mv\s*official|visualizer|lyrics?(?:\s*video)?|audio|4k|hd|hq|prod\.?[^)\]]*)[\])]/gi,
      ''
    )
    .replace(
      /\s*\|\s*(?:official\s*(?:music\s*)?(?:video|mv|audio)|mv\s*official|visualizer).*$/i,
      ''
    )
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || base;
}

export function formatCompactMusicPlays(
  views: number | undefined,
  isVi: boolean,
  viewText?: string
): string {
  if (typeof views === 'number' && Number.isFinite(views) && views > 0) {
    if (views >= 1_000_000_000) {
      const val = (views / 1_000_000_000).toFixed(1).replace(/\.0$/, '');
      return isVi ? `${val.replace('.', ',')} T lượt phát` : `${val}B plays`;
    }
    if (views >= 1_000_000) {
      const val = (views / 1_000_000).toFixed(1).replace(/\.0$/, '');
      return isVi ? `${val.replace('.', ',')} Tr lượt phát` : `${val}M plays`;
    }
    if (views >= 1_000) {
      const val = (views / 1_000).toFixed(views >= 100_000 ? 0 : 1).replace(/\.0$/, '');
      return isVi ? `${val.replace('.', ',')} N lượt phát` : `${val}K plays`;
    }
    return isVi ? `${Math.round(views)} lượt phát` : `${Math.round(views)} plays`;
  }
  if (viewText && viewText.trim()) {
    return isVi
      ? viewText.trim().replace(/lượt xem/gi, 'lượt phát')
      : viewText.trim().replace(/views/gi, 'plays');
  }
  return isVi ? 'Mới phát hành' : 'New release';
}

export function buildDailyMusicDiscoveryCards(
  buckets: Array<{ preset: MusicMixPreset; items: YTVideoResult[] }>,
  options: {
    isVi: boolean;
    profile?: UserInterestProfile | null;
    seedTitles?: string[];
    limit?: number;
    dateKey?: string;
    refreshOffset?: number;
  }
): DailyMusicDiscoveryCard[] {
  const { isVi, profile, seedTitles = [], limit = 8, dateKey, refreshOffset = 0 } = options;
  const cleanedSeeds = seedTitles
    .map((s) => cleanEditorialMusicTitle(s))
    .filter((s) => s.length >= 4);

  // Round-robin across buckets so "Nhạc mới mỗi ngày" has rich artist/genre diversity & daily freshness
  const queues = buckets.map(({ preset, items }, bIdx) => {
    const filtered = (items || []).filter(
      (v) =>
        isValidMusicTrack(v, { maxDurationSec: 900 }) &&
        !(profile && isVideoHiddenByFeedback(profile, v))
    );
    return {
      preset,
      items: dateKey ? rotateTracksForDay(filtered, dateKey, refreshOffset, 800 + bIdx * 13) : filtered,
      cursor: 0,
    };
  });

  const seenIds = new Set<string>();
  const artistCounts = new Map<string, number>();
  const picks: Array<{ video: YTVideoResult; preset: MusicMixPreset }> = [];

  let progressed = true;
  while (picks.length < limit && progressed) {
    progressed = false;
    for (const q of queues) {
      if (picks.length >= limit) break;
      while (q.cursor < q.items.length) {
        const candidate = q.items[q.cursor++];
        if (!candidate?.id || seenIds.has(candidate.id)) continue;
        const artistKey = (candidate.author || '').trim().toLowerCase();
        const usedByArtist = artistKey ? artistCounts.get(artistKey) || 0 : 0;
        if (artistKey && usedByArtist >= 2 && picks.length < limit - 2) {
          continue;
        }
        seenIds.add(candidate.id);
        if (artistKey) artistCounts.set(artistKey, usedByArtist + 1);
        picks.push({ video: candidate, preset: q.preset });
        progressed = true;
        break;
      }
    }
  }

  return picks.map(({ video, preset }, idx) => {
    const displayTitle = cleanEditorialMusicTitle(video.title);
    const artistLabel = (video.author || 'YouTube Music').trim();
    const playsLabel = formatCompactMusicPlays(video.views, isVi, video.viewText);
    const seedRef =
      cleanedSeeds.length > 0
        ? cleanedSeeds[idx % cleanedSeeds.length]
        : isVi
        ? preset.titleVi
        : preset.titleEn;

    const reasonCaption =
      cleanedSeeds.length > 0
        ? isVi
          ? `Vì bạn thích ${seedRef}`
          : `Because you liked ${seedRef}`
        : isVi
        ? `Cập nhật hôm nay · ${seedRef}`
        : `Today's pick · ${seedRef}`;

    return {
      id: video.id,
      video,
      displayTitle,
      artistLabel,
      playsLabel,
      metaLine: `${artistLabel} • ${playsLabel}`,
      reasonCaption,
      artworkUrl: resolveTrackSquareThumb(video),
    };
  });
}

export function buildQuickSinglesStrip(
  buckets: Array<{ preset: MusicMixPreset; items: YTVideoResult[] }>,
  options: {
    isVi: boolean;
    profile?: UserInterestProfile | null;
    excludeIds?: Set<string>;
    limit?: number;
  }
): QuickSingleItem[] {
  const { isVi, profile, excludeIds, limit = 10 } = options;
  const seen = new Set<string>(excludeIds ? Array.from(excludeIds) : []);
  const singles: QuickSingleItem[] = [];

  for (const { items } of buckets) {
    for (const video of items || []) {
      if (singles.length >= limit) break;
      if (!video?.id || seen.has(video.id) || video.isLive || isLowValueOrNewsNoise(video)) continue;
      if (profile && isVideoHiddenByFeedback(profile, video)) continue;
      if (video.duration > 720) continue;
      seen.add(video.id);
      const artist = (video.author || 'YouTube Music').trim();
      singles.push({
        id: video.id,
        video,
        displayTitle: cleanEditorialMusicTitle(video.title),
        subtitle: isVi ? `Đĩa đơn • ${artist}` : `Single • ${artist}`,
        artworkUrl: resolveTrackSquareThumb(video),
      });
    }
    if (singles.length >= limit) break;
  }

  return singles;
}
