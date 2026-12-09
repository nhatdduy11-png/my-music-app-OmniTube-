import type { YTVideoResult } from './youtubeHiFiLogic';
import type { CommunityMusicMix } from './youtubeMusicShelfLogic';

export type OmniMusicSubTab = 'home' | 'search' | 'library' | 'audioLab';
export type MochyPlayerStyle = 'vinyl' | 'fullArt' | 'poster' | 'studio';
export type MochyAudioFormat = 'opus' | 'mp3';
export type MochyReverbRoom = 'room' | 'studio' | 'hall' | 'plate';
export type MochyEqPresetId =
  | 'flat'
  | 'bassBoost'
  | 'vocal'
  | 'acoustic'
  | 'studio'
  | 'lateNight';

export interface OmniMusicTrack {
  id: string;
  title: string;
  artist: string;
  album?: string;
  cover: string;
  url: string;
  duration: number;
  views?: number;
  viewText?: string;
  source?: string;
}

export interface SyncedLyricLine {
  timeSec: number;
  text: string;
}

export interface MochyArtistProfile {
  id: string;
  name: string;
  avatar: string;
  banner: string;
  trackCount: number;
  totalViews: number;
  featuredRelease: OmniMusicTrack;
  topSongs: OmniMusicTrack[];
}

export interface MochyAmbientPalette {
  surfaceFrom: string;
  surfaceMid: string;
  surfaceTo: string;
  glowTint: string;
  accentSoft: string;
  meshPrimary: string;
  meshSecondary: string;
  meshTertiary: string;
  coverShadow: string;
}

export interface AudioLabSettings {
  eqPreset: MochyEqPresetId;
  /** 5-band dB gains: [60Hz, 230Hz, 910Hz, 3.6kHz, 14kHz] */
  eqBands: [number, number, number, number, number];
  reverbEnabled: boolean;
  reverbRoom: MochyReverbRoom;
  /** 0..100 */
  reverbMix: number;
  /** 0..100 */
  reverbSize: number;
  audioFormat: MochyAudioFormat;
  crossfadeSec: number;
}

export interface MochyRecommendationShelf {
  id: string;
  titleVi: string;
  titleEn: string;
  subtitleVi: string;
  subtitleEn: string;
  tracks: OmniMusicTrack[];
}

export interface MochyGenreDiscoveryCard {
  id: string;
  group: 'forYou' | 'moods';
  titleVi: string;
  titleEn: string;
  query: string;
  gradientFrom: string;
  gradientTo: string;
  covers: [string, string];
}

export interface MochyUserProfile {
  displayName: string;
  userCode: string;
  joinedIso: string;
}

export const MOCHY_EQ_FREQUENCIES = [60, 230, 910, 3600, 14000] as const;
export const MOCHY_EQ_LABELS = ['60Hz', '230Hz', '910Hz', '3.6kHz', '14kHz'] as const;

export const MOCHY_EQ_PRESETS: Record<
  MochyEqPresetId,
  { labelVi: string; labelEn: string; bands: [number, number, number, number, number] }
> = {
  flat: { labelVi: 'Phẳng (Flat)', labelEn: 'Flat', bands: [0, 0, 0, 0, 0] },
  bassBoost: { labelVi: 'Tăng Bass', labelEn: 'Bass Boost', bands: [5.5, 3.5, 0.5, 0, 1] },
  vocal: { labelVi: 'Giọng hát', labelEn: 'Vocal Clarity', bands: [-1.5, 0.5, 3.5, 3, 1] },
  acoustic: { labelVi: 'Acoustic', labelEn: 'Acoustic', bands: [2, 1, 1.5, 2.5, 3] },
  studio: { labelVi: 'Studio Master', labelEn: 'Studio Master', bands: [1.5, 0.5, 0, 1.5, 2.5] },
  lateNight: { labelVi: 'Đêm khuya', labelEn: 'Late Night', bands: [3, 1.5, -1, -1.5, -2.5] },
};

export const DEFAULT_AUDIO_LAB_SETTINGS: AudioLabSettings = {
  eqPreset: 'flat',
  eqBands: [0, 0, 0, 0, 0],
  reverbEnabled: false,
  reverbRoom: 'room',
  reverbMix: 38,
  reverbSize: 52,
  audioFormat: 'opus',
  crossfadeSec: 0,
};

/**
 * Cleanly converts a YouTube / YouTube Music search result into an OmniMusicTrack.
 */
export function toOmniMusicTrack(v: YTVideoResult & { album?: string; musicTitle?: string }): OmniMusicTrack {
  const cleanArtist = (v.author || 'YouTube Music')
    .replace(/\s*-\s*Topic$/i, '')
    .trim();
  return {
    id: v.id,
    title: (v.title || 'Untitled Track').trim(),
    artist: cleanArtist || 'YouTube Music',
    album: v.album || v.musicTitle || undefined,
    cover: v.cover || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
    url: v.url || `https://music.youtube.com/watch?v=${v.id}`,
    duration: Number.isFinite(v.duration) && v.duration > 0 ? Math.round(v.duration) : 0,
    views: Number.isFinite(v.views) ? v.views : 0,
    viewText: v.viewText || undefined,
    source: 'YouTube Music',
  };
}

/**
 * Converts an OmniMusicTrack back into YTVideoResult for seamless OmniTube MV handoff or playlist saving.
 */
export function omniMusicTrackToYTVideo(t: OmniMusicTrack): YTVideoResult {
  return {
    id: t.id,
    title: t.title,
    author: t.artist,
    cover: t.cover,
    url: `https://www.youtube.com/watch?v=${t.id}`,
    duration: t.duration,
    views: t.views || 0,
    viewText: t.viewText || 'YouTube Music',
  };
}

/**
 * Deduplicates an ordered list of tracks by YouTube video ID.
 */
export function deduplicateOmniMusicTracks(tracks: OmniMusicTrack[]): OmniMusicTrack[] {
  const seen = new Set<string>();
  const out: OmniMusicTrack[] = [];
  for (const t of tracks) {
    if (!t?.id || seen.has(t.id)) continue;
    seen.add(t.id);
    out.push(t);
  }
  return out;
}

/**
 * Picks a fresh non-repeating index for the Mochy "Gacha đây! / Phát ngẫu nhiên" spin wheel.
 */
export function pickGachaTrackIndex(
  poolLength: number,
  currentIndex: number,
  rng: () => number = Math.random
): number {
  if (!Number.isFinite(poolLength) || poolLength <= 0) return 0;
  if (poolLength === 1) return 0;
  const safeCurrent = ((currentIndex % poolLength) + poolLength) % poolLength;
  const raw = Math.floor(Math.max(0, Math.min(0.999999, rng())) * (poolLength - 1));
  return raw >= safeCurrent ? raw + 1 : raw;
}

/**
 * Builds rich multi-shelf personalized YouTube Music recommendations for the Omni Music Home feed.
 * Ensures zero duplicate tracks across the primary shelves while always filling each shelf cleanly.
 */
export function buildPersonalizedRecommendationShelves(
  allTracks: OmniMusicTrack[],
  recentTracks: OmniMusicTrack[],
  likedTracks: OmniMusicTrack[],
  musicMixes: CommunityMusicMix[] = []
): MochyRecommendationShelf[] {
  const dedupedAll = deduplicateOmniMusicTracks(allTracks);
  if (dedupedAll.length === 0) return [];

  const shelves: MochyRecommendationShelf[] = [];
  const usedIds = new Set<string>();

  const takeUnique = (candidates: OmniMusicTrack[], limit: number): OmniMusicTrack[] => {
    const out: OmniMusicTrack[] = [];
    for (const t of candidates) {
      if (!t?.id || usedIds.has(t.id)) continue;
      usedIds.add(t.id);
      out.push(t);
      if (out.length >= limit) break;
    }
    return out;
  };

  // 1. Personalized "Dành riêng cho bạn" (prioritizes artists from Liked/Recent + high-engagement discovery)
  const affinityArtists = new Set(
    [...likedTracks, ...recentTracks]
      .map((t) => t.artist.split(/,|&|ft\.|feat\./i)[0].trim().toLowerCase())
      .filter(Boolean)
  );
  const forYouRanked = [...dedupedAll].sort((a, b) => {
    const aArtist = a.artist.split(/,|&|ft\.|feat\./i)[0].trim().toLowerCase();
    const bArtist = b.artist.split(/,|&|ft\.|feat\./i)[0].trim().toLowerCase();
    const aBoost = affinityArtists.has(aArtist) ? 1 : 0;
    const bBoost = affinityArtists.has(bArtist) ? 1 : 0;
    if (bBoost !== aBoost) return bBoost - aBoost;
    return (b.views || 0) - (a.views || 0);
  });
  const forYouTracks = takeUnique(forYouRanked, 10);
  if (forYouTracks.length > 0) {
    shelves.push({
      id: 'for-you',
      titleVi: 'Đề xuất dành riêng cho bạn',
      titleEn: 'Made for you',
      subtitleVi:
        affinityArtists.size > 0
          ? 'Tuyển chọn dựa trên nghệ sĩ & gu nghe gần đây của bạn'
          : 'Những giai điệu nổi bật nhất trên YouTube Music hôm nay',
      subtitleEn:
        affinityArtists.size > 0
          ? 'Tailored from your recently played & liked artists'
          : 'Curated highlights across YouTube Music today',
      tracks: forYouTracks,
    });
  }

  // 2. Late-Night Chill & Ballad shelf
  const chillRe = /chill|lofi|lo-fi|ballad|acoustic|indie|đêm|buồn|mưa|nhẹ|piano|tình|coffee|night|slow/i;
  const chillCandidates = [
    ...dedupedAll.filter((t) => chillRe.test(`${t.title} ${t.artist} ${t.album || ''}`)),
    ...dedupedAll,
  ];
  const chillTracks = takeUnique(chillCandidates, 10);
  if (chillTracks.length >= 3) {
    shelves.push({
      id: 'chill-night',
      titleVi: 'Chill Đêm Muộn & Ballad',
      titleEn: 'Late Night Chill & Ballads',
      subtitleVi: 'Nhẹ nhàng, sâu lắng cho những giờ tập trung hoặc thư giãn',
      subtitleEn: 'Soft, atmospheric picks for late-night focus and unwind',
      tracks: chillTracks,
    });
  }

  // 3. Community Mixes & Energy / V-Pop / Remix shelf
  const mixTracks: OmniMusicTrack[] = [];
  for (const mix of musicMixes) {
    for (const tr of mix.tracks) {
      if (tr?.video?.id) mixTracks.push(toOmniMusicTrack(tr.video));
    }
  }
  const energyRe = /remix|edm|dance|rap|hip-hop|pop|hit|party|v-pop|trending|k-pop|club|bass/i;
  const energyCandidates = [
    ...dedupedAll.filter((t) => energyRe.test(`${t.title} ${t.artist}`)),
    ...mixTracks,
    ...dedupedAll,
  ];
  const energyTracks = takeUnique(energyCandidates, 10);
  if (energyTracks.length >= 3) {
    shelves.push({
      id: 'energy-mix',
      titleVi: 'Giai điệu thịnh hành & Năng lượng',
      titleEn: 'Upbeat & Trending Energy',
      subtitleVi: 'V-Pop, Remix, US-UK & K-Pop khuấy động tâm trạng',
      subtitleEn: 'V-Pop, Remix, Global Pop & K-Pop mood boosters',
      tracks: energyTracks,
    });
  }

  // 4. Hidden Gems & Deep Cuts (remaining unique pool so users can browse dozens of tracks)
  const gemsTracks = takeUnique(dedupedAll, 10);
  if (gemsTracks.length >= 3) {
    shelves.push({
      id: 'fresh-discovery',
      titleVi: 'Khám phá mới trên YouTube Music',
      titleEn: 'Fresh YouTube Music Picks',
      subtitleVi: 'Mở rộng gu âm nhạc với loạt ca khúc chọn lọc mới mẻ',
      subtitleEn: 'Expand your rotation with fresh YouTube Music selections',
      tracks: gemsTracks,
    });
  }

  return shelves;
}

const MOCHY_GENRE_BLUEPRINTS: Omit<MochyGenreDiscoveryCard, 'covers'>[] = [
  // Group 1: "Dành cho bạn" (matching Screenshot 3 top 6 cards)
  {
    id: 'genre-relax',
    group: 'forYou',
    titleVi: 'Thư giãn',
    titleEn: 'Relax',
    query: 'nhạc chill thư giãn nhẹ nhàng acoustic lofi việt',
    gradientFrom: '#586274',
    gradientTo: '#2c313b',
  },
  {
    id: 'genre-pop',
    group: 'forYou',
    titleVi: 'Pop',
    titleEn: 'Pop',
    query: 'V-Pop US-UK Pop hits 2026 official audio',
    gradientFrom: '#6e4c68',
    gradientTo: '#382536',
  },
  {
    id: 'genre-commute',
    group: 'forYou',
    titleVi: 'Trên đường đi',
    titleEn: 'Commute',
    query: 'feel good driving playlist pop hip hop R&B',
    gradientFrom: '#776732',
    gradientTo: '#3a3319',
  },
  {
    id: 'genre-dance',
    group: 'forYou',
    titleVi: 'Nhạc dance & EDM',
    titleEn: 'Dance & EDM',
    query: 'EDM remix dance club hits 2026',
    gradientFrom: '#245866',
    gradientTo: '#132d35',
  },
  {
    id: 'genre-focus',
    group: 'forYou',
    titleVi: 'Tập trung',
    titleEn: 'Focus',
    query: 'lofi hip hop piano instrumental study focus',
    gradientFrom: '#5d5f66',
    gradientTo: '#2d2e33',
  },
  {
    id: 'genre-rock',
    group: 'forYou',
    titleVi: 'Rock & Indie',
    titleEn: 'Rock & Indie',
    query: 'Indie Rock Vietnam Ngọt Cá Hồi Hoang Chillies',
    gradientFrom: '#6a3538',
    gradientTo: '#361a1c',
  },
  // Group 2: "Tâm trạng và khoảnh khắc" (matching Screenshot 3 bottom cards)
  {
    id: 'mood-sad',
    group: 'moods',
    titleVi: 'Buồn',
    titleEn: 'Sad & Ballad',
    query: 'nhạc ballad buồn sâu lắng tâm trạng việt nam',
    gradientFrom: '#5c5957',
    gradientTo: '#2b2928',
  },
  {
    id: 'mood-gaming',
    group: 'moods',
    titleVi: 'Gaming',
    titleEn: 'Gaming',
    query: 'gaming music phonk electronic hype NCS',
    gradientFrom: '#4d4f57',
    gradientTo: '#24262b',
  },
  {
    id: 'mood-party',
    group: 'moods',
    titleVi: 'Tiệc tùng',
    titleEn: 'Party',
    query: 'nhạc remix sôi động vinahouse party 2026',
    gradientFrom: '#69465b',
    gradientTo: '#33202c',
  },
  {
    id: 'mood-sleep',
    group: 'moods',
    titleVi: 'Ngủ ngon',
    titleEn: 'Sleep',
    query: 'soft piano rain ambient sleep relaxing music',
    gradientFrom: '#33465d',
    gradientTo: '#19232f',
  },
  {
    id: 'mood-romance',
    group: 'moods',
    titleVi: 'Lãng mạn',
    titleEn: 'Romance',
    query: 'nhạc tình yêu ngọt ngào lãng mạn R&B ballad',
    gradientFrom: '#6e454b',
    gradientTo: '#362124',
  },
  {
    id: 'mood-workout',
    group: 'moods',
    titleVi: 'Tập luyện',
    titleEn: 'Workout',
    query: 'workout gym motivation rap hip hop bass',
    gradientFrom: '#585c3a',
    gradientTo: '#2a2d1c',
  },
];

/**
 * Enriches Mochy's 12 Search genre & mood cards with pairs of real YouTube Music album artworks
 * so every card renders Mochy's signature tilted overlapping cover stack.
 */
export function buildGenreDiscoveryCards(allTracks: OmniMusicTrack[]): MochyGenreDiscoveryCard[] {
  const coversPool = deduplicateOmniMusicTracks(allTracks)
    .map((t) => t.cover)
    .filter(Boolean);

  return MOCHY_GENRE_BLUEPRINTS.map((bp, idx) => {
    const first = coversPool.length > 0 ? coversPool[(idx * 2) % coversPool.length] : '';
    const second = coversPool.length > 1 ? coversPool[(idx * 2 + 1) % coversPool.length] : first;
    return {
      ...bp,
      covers: [first, second],
    };
  });
}

/**
 * Extracts a clean 11-character YouTube video ID from a pasted YouTube / YouTube Music URL or raw ID.
 */
export function parseYouTubeUrlOrId(rawInput: string): string | null {
  const input = (rawInput || '').trim();
  if (!input) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(input)) return input;
  const patterns = [
    /[?&]v=([a-zA-Z0-9_-]{11})/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /\/shorts\/([a-zA-Z0-9_-]{11})/,
    /\/embed\/([a-zA-Z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const m = input.match(re);
    if (m?.[1]) return m[1];
  }
  return null;
}

/**
 * Generates or sanitizes a Mochy Member Pass profile (matching Screenshot 4).
 */
export function createDefaultMochyProfile(nowDate = new Date()): MochyUserProfile {
  const codeNum = String(2500000000 + (nowDate.getTime() % 499999999)).slice(0, 10);
  return {
    displayName: 'Omni Listener',
    userCode: `USR#${codeNum}`,
    joinedIso: nowDate.toISOString(),
  };
}

export function formatProfileJoinDate(iso: string, lang: 'vi' | 'en'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return lang === 'vi' ? 'tham gia gần đây' : 'joined recently';
  }
  const day = d.getDate();
  const month = d.getMonth() + 1;
  const year = d.getFullYear();
  if (lang === 'vi') {
    return `tham gia vào ${day} Tháng ${month}, ${year}`;
  }
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `joined ${months[month - 1]} ${day}, ${year}`;
}

/**
 * Parses standard LRC synchronized lyrics (`[mm:ss.xx] line`) into sorted timestamped lines.
 * Supports multiple timestamps on a single line (e.g. `[00:12.50][01:02.00] Chorus`).
 */
export function parseLrcLyrics(rawLrc: string): SyncedLyricLine[] {
  if (!rawLrc || typeof rawLrc !== 'string') return [];
  const lines = rawLrc.split(/\r?\n/);
  const parsed: SyncedLyricLine[] = [];
  const timeTagRe = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const matches = [...trimmed.matchAll(timeTagRe)];
    if (matches.length === 0) continue;

    const text = trimmed.replace(timeTagRe, '').trim();
    if (!text) continue;

    for (const m of matches) {
      const mins = Number(m[1]);
      const secs = Number(m[2]);
      const fracRaw = m[3] || '0';
      const frac =
        fracRaw.length === 3
          ? Number(fracRaw) / 1000
          : fracRaw.length === 2
          ? Number(fracRaw) / 100
          : Number(fracRaw) / 10;
      const timeSec = mins * 60 + secs + (Number.isFinite(frac) ? frac : 0);
      if (Number.isFinite(timeSec) && timeSec >= 0) {
        parsed.push({ timeSec: Number(timeSec.toFixed(3)), text });
      }
    }
  }

  parsed.sort((a, b) => a.timeSec - b.timeSec);
  return parsed;
}

/**
 * Finds the active synchronized lyric index at `currentTimeSec` using binary search.
 * Returns -1 before the first lyric line starts.
 */
export function findActiveLyricIndex(
  lines: SyncedLyricLine[],
  currentTimeSec: number
): number {
  if (!Array.isArray(lines) || lines.length === 0) return -1;
  if (!Number.isFinite(currentTimeSec) || currentTimeSec < lines[0].timeSec) {
    return -1;
  }
  let lo = 0;
  let hi = lines.length - 1;
  let ans = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].timeSec <= currentTimeSec + 0.12) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}

export interface YtmTimedLyricCueInput {
  lyricLine?: string;
  cueRange?: {
    startTimeMilliseconds?: string | number;
    endTimeMilliseconds?: string | number;
  };
}

/**
 * Formats milliseconds into standard LRC timestamp `[mm:ss.xx]`.
 */
export function formatLrcTimestamp(ms: number): string {
  const safeMs = Math.max(0, Math.round(Number.isFinite(ms) ? ms : 0));
  const totalSec = Math.floor(safeMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const centis = Math.floor((safeMs % 1000) / 10);
  return `[${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}]`;
}

/**
 * Converts YouTube Music InnerTube `timedLyricsData` entries into standard synced LRC text
 * and clean plain-text lyrics (excluding pure musical-note placeholders in plain mode).
 */
export function convertYtmTimedLyricsToLrc(items: YtmTimedLyricCueInput[]): {
  syncedLyrics: string;
  plainLyrics: string;
  lineCount: number;
} {
  if (!Array.isArray(items) || items.length === 0) {
    return { syncedLyrics: '', plainLyrics: '', lineCount: 0 };
  }

  const normalized: { ms: number; text: string }[] = [];
  for (const item of items) {
    const text = String(item?.lyricLine || '').replace(/\s+/g, ' ').trim();
    const rawMs = Number(item?.cueRange?.startTimeMilliseconds);
    if (!text || !Number.isFinite(rawMs) || rawMs < 0) continue;
    normalized.push({ ms: rawMs, text });
  }

  if (normalized.length === 0) {
    return { syncedLyrics: '', plainLyrics: '', lineCount: 0 };
  }

  normalized.sort((a, b) => a.ms - b.ms);
  const syncedLines = normalized.map((n) => `${formatLrcTimestamp(n.ms)} ${n.text}`);
  const plainLines = normalized
    .map((n) => n.text)
    .filter((t) => !isInstrumentalLyricLine(t));

  return {
    syncedLyrics: syncedLines.join('\n'),
    plainLyrics: plainLines.join('\n'),
    lineCount: normalized.length,
  };
}

/**
 * Formats YouTube Music's raw `sourceMessage` / footer (e.g. "Nguồn: LyricFind", "Source: Musixmatch")
 * into a crisp unified provider attribution label.
 */
export function normalizeYtmLyricsSource(rawSource?: string | null): string {
  const cleaned = String(rawSource || '')
    .replace(/^(nguồn|source|lyrics\s+provided\s+by)\s*:\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'YouTube Music';
  if (/youtube\s*music/i.test(cleaned)) return cleaned;
  return `YouTube Music · ${cleaned}`;
}

/**
 * Detects instrumental interlude cues returned by YouTube Music (`♪`, `♫`, `[Instrumental]`, etc.).
 */
export function isInstrumentalLyricLine(text: string): boolean {
  const clean = String(text || '').trim();
  if (!clean) return true;
  if (/^[♪♫♩♬🎵🎶•·.\-_\s]+$/.test(clean)) return true;
  if (/^\[?(instrumental|nhạc dạo|gian tấu|music)\]?$/i.test(clean)) return true;
  return false;
}

/**
 * Refined Mochy Music atmospheric dark-mode gradient palettes derived deterministically from a song ID/title.
 * Strictly curated muted editorial tones (high-contrast AAA white typography readability, zero garish neon).
 */
const MOCHY_AMBIENT_PALETTES: MochyAmbientPalette[] = [
  {
    surfaceFrom: 'rgba(72, 54, 44, 0.9)',
    surfaceMid: 'rgba(28, 22, 19, 0.96)',
    surfaceTo: '#09090b',
    glowTint: 'rgba(214, 152, 118, 0.28)',
    accentSoft: '#e5a38e',
    meshPrimary: 'rgba(196, 126, 94, 0.85)',
    meshSecondary: 'rgba(138, 92, 68, 0.72)',
    meshTertiary: 'rgba(84, 62, 56, 0.65)',
    coverShadow: 'rgba(196, 126, 94, 0.34)',
  },
  {
    surfaceFrom: 'rgba(34, 60, 58, 0.9)',
    surfaceMid: 'rgba(18, 28, 28, 0.96)',
    surfaceTo: '#09090b',
    glowTint: 'rgba(104, 168, 156, 0.26)',
    accentSoft: '#89cfc2',
    meshPrimary: 'rgba(78, 148, 138, 0.82)',
    meshSecondary: 'rgba(54, 102, 98, 0.7)',
    meshTertiary: 'rgba(42, 68, 72, 0.65)',
    coverShadow: 'rgba(78, 148, 138, 0.32)',
  },
  {
    surfaceFrom: 'rgba(68, 42, 46, 0.9)',
    surfaceMid: 'rgba(30, 19, 22, 0.96)',
    surfaceTo: '#09090b',
    glowTint: 'rgba(198, 118, 132, 0.26)',
    accentSoft: '#e3a8b3',
    meshPrimary: 'rgba(184, 98, 114, 0.82)',
    meshSecondary: 'rgba(132, 68, 78, 0.72)',
    meshTertiary: 'rgba(78, 46, 52, 0.65)',
    coverShadow: 'rgba(184, 98, 114, 0.32)',
  },
  {
    surfaceFrom: 'rgba(66, 58, 38, 0.9)',
    surfaceMid: 'rgba(28, 25, 18, 0.96)',
    surfaceTo: '#09090b',
    glowTint: 'rgba(192, 168, 102, 0.26)',
    accentSoft: '#dec98e',
    meshPrimary: 'rgba(176, 148, 78, 0.82)',
    meshSecondary: 'rgba(122, 104, 58, 0.7)',
    meshTertiary: 'rgba(68, 62, 44, 0.65)',
    coverShadow: 'rgba(176, 148, 78, 0.3)',
  },
  {
    surfaceFrom: 'rgba(42, 60, 46, 0.9)',
    surfaceMid: 'rgba(19, 28, 21, 0.96)',
    surfaceTo: '#09090b',
    glowTint: 'rgba(118, 174, 128, 0.26)',
    accentSoft: '#a2d4ac',
    meshPrimary: 'rgba(92, 148, 104, 0.82)',
    meshSecondary: 'rgba(62, 104, 72, 0.7)',
    meshTertiary: 'rgba(44, 66, 50, 0.65)',
    coverShadow: 'rgba(92, 148, 104, 0.32)',
  },
  {
    surfaceFrom: 'rgba(54, 56, 66, 0.9)',
    surfaceMid: 'rgba(24, 25, 30, 0.96)',
    surfaceTo: '#09090b',
    glowTint: 'rgba(154, 160, 176, 0.24)',
    accentSoft: '#c8cdd9',
    meshPrimary: 'rgba(136, 144, 162, 0.78)',
    meshSecondary: 'rgba(92, 98, 114, 0.68)',
    meshTertiary: 'rgba(58, 62, 74, 0.62)',
    coverShadow: 'rgba(136, 144, 162, 0.28)',
  },
];

export function extractAmbientPaletteFromSeed(seed: string): MochyAmbientPalette {
  const clean = (seed || 'omni-music').trim();
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const idx = Math.abs(hash) % MOCHY_AMBIENT_PALETTES.length;
  return MOCHY_AMBIENT_PALETTES[idx];
}

/**
 * Groups live YouTube Music tracks into rich Mochy Artist Profiles (portrait, featured release, top songs).
 */
export function buildMochyTopArtists(
  tracks: OmniMusicTrack[],
  maxArtists = 12
): MochyArtistProfile[] {
  const byArtist = new Map<string, { displayName: string; tracks: OmniMusicTrack[]; views: number }>();

  for (const t of tracks) {
    if (!t?.id || !t.artist) continue;
    const primaryArtist = t.artist
      .split(/,|&|ft\.|feat\.|x\s/i)[0]
      .replace(/\s*-\s*Topic$/i, '')
      .trim();
    if (!primaryArtist || /^youtube music$/i.test(primaryArtist)) continue;
    const key = primaryArtist.toLowerCase();
    const existing = byArtist.get(key);
    if (existing) {
      if (!existing.tracks.some((x) => x.id === t.id)) {
        existing.tracks.push(t);
        existing.views += t.views || 0;
      }
    } else {
      byArtist.set(key, {
        displayName: primaryArtist,
        tracks: [t],
        views: t.views || 0,
      });
    }
  }

  return [...byArtist.entries()]
    .sort((a, b) => {
      if (b[1].tracks.length !== a[1].tracks.length) {
        return b[1].tracks.length - a[1].tracks.length;
      }
      return b[1].views - a[1].views;
    })
    .slice(0, maxArtists)
    .map(([key, bucket]) => {
      const sortedSongs = [...bucket.tracks].sort((a, b) => (b.views || 0) - (a.views || 0));
      const hero = sortedSongs[0];
      return {
        id: `artist-${key.replace(/[^a-z0-9]+/g, '-')}`,
        name: bucket.displayName,
        avatar: hero.cover,
        banner: hero.cover,
        trackCount: sortedSongs.length,
        totalViews: bucket.views,
        featuredRelease: hero,
        topSongs: sortedSongs,
      };
    });
}

/**
 * Formats accumulated listening time in Mochy's signature editorial style (`3h 5m` or `18m`).
 */
export function formatListeningDuration(totalSeconds: number): { hours: number; minutes: number; label: string } {
  const safe = Number.isFinite(totalSeconds) && totalSeconds > 0 ? Math.floor(totalSeconds) : 0;
  const totalMinutes = Math.floor(safe / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) {
    return { hours, minutes, label: `${hours}h ${minutes}m` };
  }
  return { hours: 0, minutes, label: `${minutes}m` };
}

/**
 * Filters a library track list cleanly by title, artist, or album.
 */
export function filterLibraryTracks(
  tracks: OmniMusicTrack[],
  query: string
): OmniMusicTrack[] {
  const q = (query || '').trim().toLowerCase();
  if (!q) return tracks;
  return tracks.filter(
    (t) =>
      t.title.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      (t.album || '').toLowerCase().includes(q)
  );
}

/**
 * Computes clean Audio Format badge specs (matching Mochy's `.OPUS · 48.0 kHz` / `.MP3 · 48.0 kHz` readout).
 */
export function getAudioStreamSpecs(format: MochyAudioFormat): {
  shortBadge: string;
  extension: string;
  sampleRate: string;
  bitrate: string;
  container: string;
  channels: string;
} {
  if (format === 'mp3') {
    return {
      shortBadge: 'MP3 · 48.0 kHz',
      extension: '.MP3',
      sampleRate: '48.0 kHz',
      bitrate: '256 kbps',
      container: 'MPEG Audio',
      channels: 'Stereo',
    };
  }
  return {
    shortBadge: 'OPUS · 48.0 kHz',
    extension: '.OPUS',
    sampleRate: '48.0 kHz',
    bitrate: '160 kbps',
    container: 'OGG / Opus',
    channels: 'Stereo',
  };
}

/**
 * Clamps a 5-band EQ gain safely within [-12, +12] dB.
 */
export function clampEqGainDb(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-12, Math.min(12, Math.round(value * 2) / 2));
}

export function getPresetBands(preset: MochyEqPresetId): [number, number, number, number, number] {
  return [...MOCHY_EQ_PRESETS[preset].bands] as [number, number, number, number, number];
}

/**
 * Returns true ONLY when 5-band EQ has non-zero adjustments OR Reverb is actively mixed in.
 * Keeping Web Audio DSP bypassed when flat/off lets the OS hardware DAC play directly with
 * zero Web Audio render-quantum underruns and zero mobile stuttering.
 */
export function shouldEngageOmniAudioDsp(
  eqBands: readonly number[],
  reverbEnabled: boolean,
  reverbMix: number
): boolean {
  const hasEqOffset =
    Array.isArray(eqBands) && eqBands.some((db) => Number.isFinite(db) && Math.abs(db) > 0.05);
  const hasActiveReverb = Boolean(reverbEnabled) && Number.isFinite(reverbMix) && reverbMix > 0;
  return hasEqOffset || hasActiveReverb;
}

/**
 * Computes pre-EQ headroom gain (0.68..0.96) so positive EQ boosts and reverb wet mix
 * stay cleanly below 0 dBFS before the soft-limiter, eliminating digital clipping ("rè rè").
 */
export function computeSmartDspHeadroomGain(
  eqBands: readonly number[],
  reverbEnabled: boolean,
  reverbMix: number
): number {
  const maxBoostDb = Array.isArray(eqBands)
    ? eqBands.reduce((max, db) => (Number.isFinite(db) && db > max ? db : max), 0)
    : 0;
  const reverbRatio =
    reverbEnabled && Number.isFinite(reverbMix)
      ? Math.max(0, Math.min(1, reverbMix / 100))
      : 0;
  // Convert peak boost into gentle attenuation plus small extra room for reverb summation
  const boostFactor = maxBoostDb > 0 ? Math.pow(10, -(maxBoostDb * 0.42) / 20) : 1;
  const reverbFactor = 1 - reverbRatio * 0.14;
  return Math.max(0.62, Math.min(0.96, Number((0.96 * boostFactor * reverbFactor).toFixed(3))));
}

/**
 * Normalizes audio format requested by client prewarm calls so prewarmed /tmp files match
 * the exact codec requested by the player (avoiding 100% cache misses between OPUS and MP3).
 */
export function normalizePrewarmAudioFormat(rawFormat: unknown): MochyAudioFormat {
  const s = String(rawFormat || '').trim().toLowerCase();
  return s === 'opus' ? 'opus' : 'mp3';
}

export interface CleanLyricsQueryCandidate {
  trackName: string;
  artistName: string;
  query: string;
}

/**
 * Parses messy YouTube MV / remix / channel titles into clean, ranked lyrics lookup candidates
 * so both YouTube Music InnerTube and LRCLIB resolve accurate synced lyrics.
 */
export function extractCleanLyricsQueries(
  rawTitle: string,
  rawArtist: string
): CleanLyricsQueryCandidate[] {
  const stripNoise = (input: string): string =>
    String(input || '')
      // Strip emojis & pictographs that break LRCLIB search
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
      // Strip hashtags
      .replace(/#[^\s#]+/g, ' ')
      // Strip all bracketed / parenthetical venue, live, MV, remix, and quality tags
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/【[^】]*】/g, ' ')
      .replace(/\([^)]*\)/g, ' ')
      .replace(/（[^）]*）/g, ' ')
      .replace(
        /\b(official\s*music\s*video|official\s*video|official\s*audio|lyric\s*video|lyrics?|mv\s*official|full\s*mv|m\/v|4k|1080p|hd|remastered|visualizer|fancam|live\s*session)\b/gi,
        ' '
      )
      .replace(/\s+/g, ' ')
      .trim();

  const stripArtistNoise = (input: string): string =>
    String(input || '')
      .replace(/\s*-\s*Topic$/i, '')
      .replace(/\s*(?:Official|VEVO|Music|Channel|Records|Entertainment|TV)$/i, '')
      .replace(/\s+/g, ' ')
      .trim();

  const stripFeat = (input: string): string =>
    input
      .replace(/\s+(?:ft\.?|feat\.?|featuring)\s+.+$/i, '')
      .replace(/\s+/g, ' ')
      .trim();

  // Keep only the primary segment before pipe/bullet separators like "| Latin Pop x Afrobeat"
  const rawPrimary = String(rawTitle || '').split(/[|•·]/)[0] || '';
  const primaryTitleSegment = stripNoise(rawPrimary) || rawPrimary.trim();
  const cleanChannelArtist = stripArtistNoise(rawArtist);

  const candidates: CleanLyricsQueryCandidate[] = [];
  const seen = new Set<string>();
  const push = (trackName: string, artistName: string) => {
    const t = trackName.trim().slice(0, 120);
    const a = artistName.trim().slice(0, 80);
    if (!t) return;
    const query = [t, a].filter(Boolean).join(' ');
    const key = `${t.toLowerCase()}::${a.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({ trackName: t, artistName: a, query });
  };

  // Detect "Left - Right" format (either "Artist - Track" OR Vietnamese "Track - Artist")
  const dashSplit = primaryTitleSegment.split(/\s+[-–—]\s+/);
  if (dashSplit.length >= 2) {
    const leftRaw = dashSplit[0].trim();
    const rightRaw = dashSplit.slice(1).join(' ').trim();
    const leftCore = stripFeat(leftRaw) || leftRaw;
    const rightCore = stripFeat(rightRaw) || rightRaw;
    const leftArtist = stripArtistNoise(leftRaw);
    const rightArtist = stripArtistNoise(rightRaw);

    if (leftCore.length >= 2 && rightCore.length >= 2) {
      const channelMatchesLeft =
        Boolean(cleanChannelArtist) &&
        (cleanChannelArtist.toLowerCase().includes(leftArtist.toLowerCase()) ||
          leftArtist.toLowerCase().includes(cleanChannelArtist.toLowerCase()));
      const channelMatchesRight =
        Boolean(cleanChannelArtist) &&
        (cleanChannelArtist.toLowerCase().includes(rightArtist.toLowerCase()) ||
          rightArtist.toLowerCase().includes(cleanChannelArtist.toLowerCase()));

      if (channelMatchesRight && !channelMatchesLeft) {
        // Explicit "Track - Artist" (e.g. "Nơi Này Có Anh - Sơn Tùng M-TP")
        push(leftCore, rightArtist);
        push(rightCore, leftArtist);
        push(leftCore, '');
        push(rightCore, '');
      } else if (channelMatchesLeft && !channelMatchesRight) {
        // Explicit "Artist - Track" (e.g. "HIEUTHUHAI - Ngủ Một Mình")
        push(rightCore, leftArtist);
        push(leftCore, rightArtist);
        push(rightCore, '');
        push(leftCore, '');
      } else {
        // Unrelated uploader/reupload channel (e.g. fan-cam "NƠI NÀY CÓ ANH - SƠN TÙNG M-TP" by "Resort Hạ Long")
        // Try both orientations so LRCLIB & YouTube Music always hit the real song!
        const leftPrimary = leftArtist.split(/,|&|ft\.|feat\.|\bx\b/i)[0].trim() || leftArtist;
        const rightPrimary = rightArtist.split(/,|&|ft\.|feat\.|\bx\b/i)[0].trim() || rightArtist;
        push(rightCore, leftArtist);
        push(leftCore, rightArtist);
        if (leftPrimary.toLowerCase() !== leftArtist.toLowerCase()) {
          push(rightCore, leftPrimary);
        }
        if (rightPrimary.toLowerCase() !== rightArtist.toLowerCase()) {
          push(leftCore, rightPrimary);
        }
        push(leftCore, '');
        push(rightCore, '');
      }
    }
  }

  // Fallback for non-dash titles (e.g. "Nơi Này Có Anh")
  const coreFull = stripFeat(primaryTitleSegment) || primaryTitleSegment;
  const primaryChannelArtist =
    cleanChannelArtist.split(/,|&|ft\.|feat\.|\bx\b/i)[0].trim() || cleanChannelArtist;

  push(coreFull, cleanChannelArtist);
  if (primaryChannelArtist && primaryChannelArtist.toLowerCase() !== cleanChannelArtist.toLowerCase()) {
    push(coreFull, primaryChannelArtist);
  }
  push(coreFull, '');

  return candidates;
}

/**
 * Estimates the active lyric line index for untimed plain lyrics based on playback progress,
 * reserving gentle intro/outro margins so plain lyrics still highlight and scroll smoothly.
 */
export function computeEstimatedPlainLyricIndex(
  lineCount: number,
  currentTimeSec: number,
  durationSec: number
): number {
  if (!Number.isFinite(lineCount) || lineCount <= 0) return -1;
  if (!Number.isFinite(currentTimeSec) || currentTimeSec <= 0) return 0;
  const safeDuration = Number.isFinite(durationSec) && durationSec > 10 ? durationSec : 210;
  const introSec = Math.min(12, safeDuration * 0.06);
  const outroSec = Math.min(12, safeDuration * 0.06);
  const activeSpan = Math.max(1, safeDuration - introSec - outroSec);
  const ratio = Math.max(0, Math.min(0.9999, (currentTimeSec - introSec) / activeSpan));
  return Math.min(lineCount - 1, Math.floor(ratio * lineCount));
}

/**
 * Pure slider position-to-value mapper for custom touch/pointer scrub bars (zero native <input type="range">).
 * Supports both horizontal scrubbers and vertical DSP faders with step quantization and safe clamping.
 */
export function computeLiquidSliderValue(
  clientPos: number,
  rectStart: number,
  rectSize: number,
  min: number,
  max: number,
  step = 0.5,
  vertical = false
): number {
  if (!Number.isFinite(rectSize) || rectSize <= 0 || !Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    return min;
  }
  const rawRatio = vertical
    ? 1 - (clientPos - rectStart) / rectSize
    : (clientPos - rectStart) / rectSize;
  const clampedRatio = Math.max(0, Math.min(1, rawRatio));
  const rawVal = min + clampedRatio * (max - min);
  const safeStep = Number.isFinite(step) && step > 0 ? step : 0.01;
  const snapped = Math.round((rawVal - min) / safeStep) * safeStep + min;
  const fixed = Number(snapped.toFixed(4));
  return Math.max(min, Math.min(max, fixed));
}

export interface ActiveLyricWordProgress {
  words: string[];
  activeWordIndex: number;
  lineProgress: number;
}

/**
 * Computes natural character-weighted word-by-word progression inside the active lyric line
 * so every theme (Arc Flow word-pop, Vinyl wave, Full Art karaoke sweep, Studio focus)
 * animates smoothly word-by-word even from standard line-timed LRC timestamps.
 */
export function computeActiveWordProgress(
  lines: readonly SyncedLyricLine[],
  activeIndex: number,
  currentTimeSec: number,
  trackDurationSec = 210
): ActiveLyricWordProgress {
  if (!Array.isArray(lines) || activeIndex < 0 || activeIndex >= lines.length) {
    return { words: [], activeWordIndex: -1, lineProgress: 0 };
  }
  const activeLine = lines[activeIndex];
  const words = String(activeLine.text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) {
    return { words: [], activeWordIndex: -1, lineProgress: 0 };
  }

  const startSec = activeLine.timeSec;
  const nextLine = lines[activeIndex + 1];
  const fallbackEnd = Math.max(
    startSec + 4.2,
    Math.min(trackDurationSec || startSec + 4.2, startSec + 6.5)
  );
  const rawSpan = nextLine ? nextLine.timeSec - startSec : fallbackEnd - startSec;
  const lineDuration = Math.max(1.4, Math.min(8.5, Number.isFinite(rawSpan) ? rawSpan : 4.2));
  const elapsed = Math.max(0, (Number.isFinite(currentTimeSec) ? currentTimeSec : startSec) - startSec);
  const lineProgress = Math.max(0, Math.min(0.9999, elapsed / lineDuration));

  // Character-weighted cumulative thresholds so longer words hold slightly longer
  const weights = words.map((w) => Math.max(2, w.replace(/[^\p{L}\p{N}]/gu, '').length));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || words.length;
  let cumulative = 0;
  let activeWordIndex = words.length - 1;
  for (let i = 0; i < words.length; i += 1) {
    cumulative += weights[i] / totalWeight;
    if (lineProgress < cumulative) {
      activeWordIndex = i;
      break;
    }
  }

  return {
    words,
    activeWordIndex,
    lineProgress: Number(lineProgress.toFixed(4)),
  };
}

export interface LyricsAnimationProfile {
  themeClass: string;
  mode: 'vinyl-wave' | 'arc-kinetic' | 'apple-blur' | 'studio-focus';
  labelVi: string;
  labelEn: string;
  wordPopScale: number;
  inactiveBlurPx: number;
  inactiveOpacity: number;
}

/**
 * Returns theme-specific lyric choreography settings matching each Omni Music player style.
 */
export function getLyricsAnimationProfile(style: MochyPlayerStyle): LyricsAnimationProfile {
  switch (style) {
    case 'poster':
      return {
        themeClass: 'mochy-lyric-theme-poster',
        mode: 'arc-kinetic',
        labelVi: 'Sóng chữ Arc Kinetic',
        labelEn: 'Arc Kinetic Word Pop',
        wordPopScale: 1.18,
        inactiveBlurPx: 1.8,
        inactiveOpacity: 0.22,
      };
    case 'fullArt':
      return {
        themeClass: 'mochy-lyric-theme-fullArt',
        mode: 'apple-blur',
        labelVi: 'Mờ chiều sâu Apple Wave',
        labelEn: 'Depth-of-Field Wave',
        wordPopScale: 1.08,
        inactiveBlurPx: 1.6,
        inactiveOpacity: 0.26,
      };
    case 'studio':
      return {
        themeClass: 'mochy-lyric-theme-studio',
        mode: 'studio-focus',
        labelVi: 'Trượt nhịp Studio',
        labelEn: 'Studio Focus Slide',
        wordPopScale: 1.06,
        inactiveBlurPx: 0.6,
        inactiveOpacity: 0.34,
      };
    case 'vinyl':
    default:
      return {
        themeClass: 'mochy-lyric-theme-vinyl',
        mode: 'vinyl-wave',
        labelVi: 'Nổi mượt Vinyl Flow',
        labelEn: 'Vinyl Analog Flow',
        wordPopScale: 1.08,
        inactiveBlurPx: 1.6,
        inactiveOpacity: 0.24,
      };
  }
}

export type LyricDistanceTier = 'active' | 'near' | 'far';

/**
 * Computes Apple Music / Mochy Music progressive depth-of-field tier from activeIndex:
 * - distance === 0 -> 'active' (opacity 1, blur 0px, scale 1.06)
 * - distance === 1 -> 'near'   (opacity 0.45, blur 1px, scale 0.98)
 * - distance >= 2  -> 'far'    (opacity 0.22, blur 2.5px, scale 0.95)
 */
export function computeLyricDistanceTier(
  lineIndex: number,
  activeIndex: number
): LyricDistanceTier {
  if (activeIndex < 0) {
    return lineIndex === 0 ? 'near' : 'far';
  }
  const dist = Math.abs(lineIndex - activeIndex);
  if (dist === 0) return 'active';
  if (dist === 1) return 'near';
  return 'far';
}

/**
 * Smooth easeOutQuint curve (1 - (1 - t)^5) for butter-smooth 600ms rAF lyrics scrolling.
 */
export function easeOutQuint(t: number): number {
  if (!Number.isFinite(t)) return 1;
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 5);
}

/**
 * Computes exact container scrollTop to place the active lyric line cleanly at 35%-40%
 * (default 37.5%) from the top of the viewport, safely clamped to container bounds.
 */
export function computeTargetLyricScrollTop(params: {
  currentScrollTop: number;
  elementTopRelativeToContainer: number;
  elementHeight: number;
  containerHeight: number;
  scrollHeight: number;
  anchorRatio?: number;
}): number {
  const {
    currentScrollTop,
    elementTopRelativeToContainer,
    elementHeight,
    containerHeight,
    scrollHeight,
    anchorRatio = 0.375,
  } = params;
  if (!Number.isFinite(containerHeight) || containerHeight <= 0) return 0;
  const clampedAnchor = Math.max(0.2, Math.min(0.6, anchorRatio));
  const rawTarget =
    currentScrollTop +
    elementTopRelativeToContainer -
    containerHeight * clampedAnchor +
    elementHeight * 0.5;
  const maxScroll = Math.max(0, scrollHeight - containerHeight);
  return Math.max(0, Math.min(maxScroll, Math.round(rawTarget)));
}

export interface LyricInterludeGap {
  hasInterlude: boolean;
  gapSec: number;
  startSec: number;
  endSec: number;
}

/**
 * Detects instrumental interlude gaps strictly greater than `minGapSec` (default 5s)
 * between consecutive synced lyric lines so 3 breathing dots animate smoothly during musical breaks.
 */
export function detectLyricInterludeAfter(
  lines: readonly SyncedLyricLine[],
  index: number,
  minGapSec = 5
): LyricInterludeGap {
  if (!Array.isArray(lines) || index < 0 || index >= lines.length - 1) {
    return { hasInterlude: false, gapSec: 0, startSec: 0, endSec: 0 };
  }
  const curr = lines[index];
  const next = lines[index + 1];
  const gapSec = next.timeSec - curr.timeSec;
  if (!Number.isFinite(gapSec) || gapSec <= minGapSec) {
    return { hasInterlude: false, gapSec: Math.max(0, gapSec || 0), startSec: curr.timeSec, endSec: next.timeSec };
  }
  return {
    hasInterlude: true,
    gapSec: Number(gapSec.toFixed(2)),
    startSec: curr.timeSec,
    endSec: next.timeSec,
  };
}

export interface SmoothLyricToken {
  text: string;
  isSpace: boolean;
  /** Continuous smoothstep activation [0..1] for fluid optical focus & opacity glide */
  intensity: number;
  opacity: number;
  blurPx: number;
  liftPx: number;
}

const CJK_GLYPH_RE = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]/;
const CJK_SPLIT_RE = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]|[^\s\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]+|\s+/g;
const LATIN_SPLIT_RE = /\S+|\s+/g;

/**
 * Splits an active lyric line into fine natural units (individual CJK glyphs for
 * Chinese/Japanese/Korean so unspaced phrases never jump in 2 stiff chunks, and
 * whole words for Vietnamese/English) and computes a continuous smoothstep optical
 * blur-focus wave across `lineProgress` in [0..1].
 */
export function computeSmoothLyricTokens(
  text: string,
  lineProgress: number
): SmoothLyricToken[] {
  const clean = (text || '').trim();
  if (!clean) return [];

  const rawPieces = clean.match(CJK_GLYPH_RE.test(clean) ? CJK_SPLIT_RE : LATIN_SPLIT_RE) || [clean];
  const visibleCount = rawPieces.reduce((acc, piece) => (/\S/.test(piece) ? acc + 1 : acc), 0);
  const clampedProgress = Number.isFinite(lineProgress) ? Math.max(0, Math.min(1, lineProgress)) : 0;

  // Wide velvety luminous wave front so the entire active line stays crystal-sharp
  // while brightness and a subtle vocal-crest lift glide smoothly across glyphs/words
  const feather = visibleCount <= 3 ? 0.55 : 0.44;
  const head = -0.06 + clampedProgress * 1.18;

  let visibleIndex = 0;
  return rawPieces.map((piece) => {
    const isSpace = !/\S/.test(piece);
    if (isSpace) {
      return { text: piece, isSpace: true, intensity: 1, opacity: 1, blurPx: 0, liftPx: 0 };
    }
    const tokenPos = visibleCount <= 1 ? 0 : visibleIndex / (visibleCount - 1);
    visibleIndex += 1;

    const raw = Math.max(0, Math.min(1, (head - tokenPos + feather) / feather));
    // Cubic Hermite smoothstep (0-slope start & end -> silky fluid luminous sweep)
    const intensity = raw * raw * (3 - 2 * raw);
    // Gentle negative crest float (-1.2px) right as the wave sweeps across each glyph, settling at 0
    const crestLift = -1.2 * Math.sin(intensity * Math.PI);
    return {
      text: piece,
      isSpace: false,
      intensity: Number(intensity.toFixed(4)),
      opacity: Number((0.62 + intensity * 0.38).toFixed(3)),
      blurPx: 0,
      liftPx: Math.abs(crestLift) < 0.02 ? 0 : Number(crestLift.toFixed(2)),
    };
  });
}
