import { YTVideoResult } from './youtubeHiFiLogic';
import {
  SyncedSavedVideoRecord,
  SyncedSubscriptionRecord,
  SyncedWatchHistoryRecord,
} from './youtubeAccountLogic';

export interface ChannelAffinityEntry {
  channelKey: string;
  channelName: string;
  channelId?: string;
  handle?: string;
  avatar?: string;
  score: number;
  recentTopics: string[];
  lastInteractedAt: number;
  /** Average completion ratio (0..1) across watched videos on this channel */
  avgCompletion?: number;
  /** Number of completed/meaningful views */
  watchCount?: number;
}

export interface SessionSignalEntry {
  videoId?: string;
  channelKey?: string;
  channelName?: string;
  tokens: string[];
  bigrams: string[];
  weight: number;
  timestampMs: number;
}

export interface SearchIntentEntry {
  query: string;
  tokens: string[];
  bigrams: string[];
  timestampMs: number;
}

export interface BlockedChannelEntry {
  channelKey: string;
  channelName: string;
  blockedAt: number;
}

export interface UserInterestProfile {
  channels: Record<string, ChannelAffinityEntry>;
  topicWeights: Record<string, number>;
  /** Weighted 2-word semantic phrases (critical for Vietnamese & franchise matching) */
  bigramWeights?: Record<string, number>;
  /** Short-term session memory (half-life ~2h) capturing current viewing mood */
  sessionSignals?: SessionSignalEntry[];
  /** Recent search intent queries with timestamps */
  recentSearches?: SearchIntentEntry[];
  /** Videos explicitly marked "Not interested" */
  notInterestedVideoIds?: string[];
  /** Channels explicitly marked "Don't recommend channel" */
  blockedChannels?: Record<string, BlockedChannelEntry>;
  /** Exponential moving average of preferred video duration in seconds */
  preferredDurationSec?: number;
  /** Video completion cache (videoId -> 0..1 ratio) for smart re-watch / finished filtering */
  videoCompletions?: Record<string, number>;
  lastVisitedChannel?: {
    name: string;
    id?: string;
    handle?: string;
    topics: string[];
    visitedAt: number;
  };
}

export interface RecommendableVideo {
  id: string;
  title: string;
  author: string;
  authorAvatar?: string;
  cover?: string;
  duration?: number;
  views?: number;
  uploadedDate?: string;
  isLive?: boolean;
  channelId?: string;
  channelHandle?: string;
  url?: string;
  source?:
    | 'playlist'
    | 'contextual'
    | 'channel_uploads'
    | 'search'
    | 'home'
    | 'personalized'
    | 'session'
    | 'explore'
    | 'live';
}

export interface EpisodeInfo {
  seriesStem: string;
  episodeNumber: number;
  markerKind: 'episode' | 'part' | 'day' | 'hash';
}

export interface SmartHomeFeedBucket {
  kind: 'session' | 'affinity' | 'discovery' | 'explore' | 'live';
  query: string;
  uploadDate: 'any' | 'today' | 'week' | 'month';
  type: 'video' | 'live';
  anchorLabel?: string;
}

export interface SmartHomeFeedPlan {
  buckets: SmartHomeFeedBucket[];
  anchorChannelName: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'this', 'that', 'your', 'have', 'video', 'official',
  'music', 'audio', 'full', 'live', 'new', 'best', 'top', '2024', '2025', '2026', 'hd', '4k',
  'mv', 'clip', 'youtube', 'shorts', 'short', 'feat', 'ft', 'vs', 'part', 'ep', 'tap', 'tập',
  'của', 'và', 'các', 'cho', 'với', 'trong', 'một', 'những', 'được', 'không', 'khi', 'này',
  'người', 'nhất', 'mới', 'hay', 'xem', 'trực', 'tiếp', 'ngày', 'đêm', 'hôm', 'nay', 'tại',
  'về', 'đến', 'từ', 'như', 'cùng', 'làm', 'gì', 'sao', 'quá', 'rất', 'nhiều', 'phần', 'bản',
  'cách', 'siêu', 'cực', 'thật', 'đang', 'phát', 'việt', 'nam', 'vn', 'official', 'channel',
]);

// Short Vietnamese & domain keywords (2 chars) that carry real semantic meaning in bigrams/tokens
const MEANINGFUL_SHORT_WORDS = new Set([
  'ma', 'xe', 'pc', 'ai', 'mv', 'dj', 'f1', 'lm', 'cs', 'ff', 'lo', 'ca', 'an', 'ăn', 'đá', 'bò',
  'gà', 'cá', 'độ', 'tết', 'kpop', 'vpop', 'rap', 'edm', 'gta', 'lol', 'tft', 'pubg',
]);

export function normalizeChannelKey(nameOrHandleOrId: string): string {
  return String(nameOrHandleOrId || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

export function computeTimeDecayMultiplier(
  timestampMs: number | undefined,
  nowMs = Date.now(),
  halfLifeDays = 10
): number {
  if (!timestampMs || !Number.isFinite(timestampMs)) return 0.65;
  const ageMs = Math.max(0, nowMs - timestampMs);
  const halfLifeMs = Math.max(HOUR_MS * 0.5, halfLifeDays * DAY_MS);
  return Math.pow(0.5, ageMs / halfLifeMs);
}

export function extractTopicTokens(text: string, maxTokens = 8): string[] {
  const normalized = String(text || '')
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[#|[\]()【】「」"'`.,!?;:/\\+*=~<>—–-]+/g, ' ');

  const rawWords = normalized.split(/\s+/).filter(Boolean);
  const tokens: string[] = [];
  const seen = new Set<string>();

  for (const w of rawWords) {
    if (/^\d+$/.test(w)) continue;
    const asciiFold = w.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    if (w.length < 3 && !MEANINGFUL_SHORT_WORDS.has(w) && !MEANINGFUL_SHORT_WORDS.has(asciiFold)) {
      continue;
    }
    if (STOPWORDS.has(w) || STOPWORDS.has(asciiFold)) continue;
    if (!seen.has(w)) {
      seen.add(w);
      tokens.push(w);
      if (tokens.length >= maxTokens) break;
    }
  }
  return tokens;
}

/**
 * Extracts meaningful 2-word phrases (bigrams) — essential for Vietnamese compound nouns
 * ("truyện ma", "liên minh", "bóng đá", "review phim", "nhạc chill") and franchises ("iphone 17", "gta 6").
 */
export function extractSemanticBigrams(text: string, maxBigrams = 6): string[] {
  const normalized = String(text || '')
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[#|[\]()【】「」"'`.,!?;:/\\+*=~<>—–-]+/g, ' ');

  const words = normalized.split(/\s+/).filter(Boolean);
  const bigrams: string[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < words.length - 1; i += 1) {
    const a = words[i];
    const b = words[i + 1];
    const aAscii = a.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    const bAscii = b.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');

    // Allow number as second token for franchises/models like "gta 6", "iphone 17", "macbook m5"
    const aValid =
      !STOPWORDS.has(a) &&
      !STOPWORDS.has(aAscii) &&
      !/^\d+$/.test(a) &&
      (a.length >= 2 || MEANINGFUL_SHORT_WORDS.has(a));
    const bIsModelNum = /^\d{1,2}$/.test(b);
    const bValid =
      bIsModelNum ||
      (!STOPWORDS.has(b) &&
        !STOPWORDS.has(bAscii) &&
        !/^\d+$/.test(b) &&
        (b.length >= 2 || MEANINGFUL_SHORT_WORDS.has(b)));

    if (!aValid || !bValid) continue;
    const phrase = `${a} ${b}`;
    if (!seen.has(phrase)) {
      seen.add(phrase);
      bigrams.push(phrase);
      if (bigrams.length >= maxBigrams) break;
    }
  }
  return bigrams;
}

/**
 * Detects episodic series markers in Vietnamese & English titles:
 * "Anh Bike Vượt Ngàn Chông Gai - Tập 73" -> { seriesStem: "anh bike vuot ngan chong gai", episodeNumber: 73 }
 * "GTA 6 Ngày 3" -> { seriesStem: "gta 6", episodeNumber: 3 }
 * "Minecraft Hardcore Ep 12" -> { seriesStem: "minecraft hardcore", episodeNumber: 12 }
 */
export function extractEpisodeInfo(title: string): EpisodeInfo | null {
  const raw = String(title || '').trim();
  if (!raw) return null;

  const patterns: { re: RegExp; kind: EpisodeInfo['markerKind'] }[] = [
    { re: /\b(?:tập|tap|episode|ep\.?)\s*#?\s*(\d{1,4})\b/i, kind: 'episode' },
    { re: /\b(?:phần|phan|part|pt\.?|p\.?)\s*#?\s*(\d{1,3})\b/i, kind: 'part' },
    { re: /\b(?:ngày|ngay|day)\s*#?\s*(\d{1,4})\b/i, kind: 'day' },
    { re: /(?:^|[\s\-|:(])#(\d{1,4})\b/, kind: 'hash' },
  ];

  for (const { re, kind } of patterns) {
    const match = raw.match(re);
    if (!match) continue;
    const num = Number(match[1]);
    if (!Number.isFinite(num) || num <= 0 || num > 2500) continue;

    // Strip the episode marker and trailing subtitle after ":" or "|" to isolate series identity
    const beforeMarker = raw.slice(0, match.index ?? 0);
    const afterMarker = raw.slice((match.index ?? 0) + match[0].length);
    const stemSource = beforeMarker.trim().length >= 4 ? beforeMarker : `${beforeMarker} ${afterMarker}`;
    const stem = stemSource
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .filter((w) => w.length >= 2)
      .slice(0, 6)
      .join(' ');

    if (stem.length >= 3) {
      return {
        seriesStem: stem,
        episodeNumber: num,
        markerKind: kind,
      };
    }
  }
  return null;
}

/**
 * Parses Vietnamese & English YouTube relative upload dates into approximate age in hours.
 * Returns null if unknown/unparseable.
 */
export function parseUploadAgeHours(uploadedDate?: string, isLive?: boolean): number | null {
  if (isLive) return 0;
  const raw = String(uploadedDate || '').trim().toLowerCase();
  if (!raw) return null;

  if (raw.includes('trực tiếp') || raw.includes('live now') || raw.includes('vừa xong') || raw.includes('just now')) {
    return 0.5;
  }

  const m = raw.match(/(\d+(?:[.,]\d+)?)\s*(giây|sec|phút|minute|min|giờ|hour|hr|ngày|day|tuần|week|tháng|month|năm|year)/i);
  if (!m) return null;
  const val = Number(m[1].replace(',', '.'));
  if (!Number.isFinite(val) || val < 0) return null;
  const unit = m[2].toLowerCase();

  if (unit.startsWith('giây') || unit.startsWith('sec')) return 0.1;
  if (unit.startsWith('phút') || unit.startsWith('min')) return val / 60;
  if (unit.startsWith('giờ') || unit.startsWith('hour') || unit.startsWith('hr')) return val;
  if (unit.startsWith('ngày') || unit.startsWith('day')) return val * 24;
  if (unit.startsWith('tuần') || unit.startsWith('week')) return val * 24 * 7;
  if (unit.startsWith('tháng') || unit.startsWith('month')) return val * 24 * 30;
  if (unit.startsWith('năm') || unit.startsWith('year')) return val * 24 * 365;
  return null;
}

export function computeFreshnessBonus(uploadedDate?: string, isLive?: boolean): number {
  const ageHrs = parseUploadAgeHours(uploadedDate, isLive);
  if (ageHrs === null) return 0;
  if (isLive) return 10;
  if (ageHrs <= 24) return 14;
  if (ageHrs <= 72) return 10;
  if (ageHrs <= 24 * 7) return 7;
  if (ageHrs <= 24 * 30) return 4;
  if (ageHrs <= 24 * 180) return 1;
  if (ageHrs >= 24 * 365 * 2) return -4;
  return 0;
}

export function createEmptyInterestProfile(): UserInterestProfile {
  return {
    channels: {},
    topicWeights: {},
    bigramWeights: {},
    sessionSignals: [],
    recentSearches: [],
    notInterestedVideoIds: [],
    blockedChannels: {},
    videoCompletions: {},
  };
}

export function isChannelBlocked(
  profile: UserInterestProfile,
  channelName?: string,
  channelId?: string,
  channelHandle?: string
): boolean {
  const blocked = profile.blockedChannels;
  if (!blocked) return false;
  const keys = [channelId, channelHandle, channelName]
    .map((v) => normalizeChannelKey(v || ''))
    .filter(Boolean);
  return keys.some((k) => Boolean(blocked[k]));
}

export function isVideoHiddenByFeedback(
  profile: UserInterestProfile,
  video: { id?: string; author?: string; channelId?: string; channelHandle?: string }
): boolean {
  if (video.id && profile.notInterestedVideoIds?.includes(video.id)) {
    return true;
  }
  return isChannelBlocked(profile, video.author, video.channelId, video.channelHandle);
}

export function recordChannelInteraction(
  profile: UserInterestProfile,
  input: {
    channelName: string;
    channelId?: string;
    handle?: string;
    avatar?: string;
    sampleTitles?: string[];
    weightDelta: number;
    markAsVisited?: boolean;
    nowMs?: number;
    videoId?: string;
    durationSec?: number;
  }
): UserInterestProfile {
  const now = input.nowMs ?? Date.now();
  const key = normalizeChannelKey(input.channelId || input.handle || input.channelName);
  if (!key) return profile;

  const extractedTopics: string[] = [];
  const topicSeen = new Set<string>();
  const extractedBigrams: string[] = [];
  const bigramSeen = new Set<string>();

  for (const t of input.sampleTitles || []) {
    for (const tok of extractTopicTokens(t, 6)) {
      if (!topicSeen.has(tok)) {
        topicSeen.add(tok);
        extractedTopics.push(tok);
      }
    }
    for (const bg of extractSemanticBigrams(t, 5)) {
      if (!bigramSeen.has(bg)) {
        bigramSeen.add(bg);
        extractedBigrams.push(bg);
      }
    }
  }

  const prev = profile.channels[key];
  // Apply gentle time decay to existing score before adding new interaction
  const prevDecayedScore = prev
    ? prev.score * Math.max(0.45, computeTimeDecayMultiplier(prev.lastInteractedAt, now, 14))
    : 0;

  const mergedTopics = Array.from(
    new Set([...extractedTopics, ...(prev?.recentTopics || [])])
  ).slice(0, 14);

  const nextChannel: ChannelAffinityEntry = {
    channelKey: key,
    channelName: input.channelName || prev?.channelName || 'YouTube',
    channelId: input.channelId || prev?.channelId,
    handle: input.handle || prev?.handle,
    avatar: input.avatar || prev?.avatar,
    score: Math.max(0, Math.min(100, prevDecayedScore * 0.92 + input.weightDelta)),
    recentTopics: mergedTopics,
    lastInteractedAt: now,
    avgCompletion: prev?.avgCompletion,
    watchCount: (prev?.watchCount || 0) + (input.weightDelta > 0 ? 1 : 0),
  };

  const nextTopicWeights: Record<string, number> = { ...profile.topicWeights };
  for (const tok of extractedTopics.slice(0, 8)) {
    nextTopicWeights[tok] = Math.max(
      0,
      Math.min(65, (nextTopicWeights[tok] || 0) + input.weightDelta * 0.45)
    );
  }

  const nextBigramWeights: Record<string, number> = { ...(profile.bigramWeights || {}) };
  for (const bg of extractedBigrams.slice(0, 6)) {
    nextBigramWeights[bg] = Math.max(
      0,
      Math.min(70, (nextBigramWeights[bg] || 0) + input.weightDelta * 0.6)
    );
  }

  // Push into short-term session signal ring buffer (last 14 interactions)
  const prevSession = profile.sessionSignals || [];
  const nextSession: SessionSignalEntry[] =
    input.weightDelta > 0 && (extractedTopics.length > 0 || key)
      ? [
          {
            videoId: input.videoId,
            channelKey: key,
            channelName: nextChannel.channelName,
            tokens: extractedTopics.slice(0, 6),
            bigrams: extractedBigrams.slice(0, 4),
            weight: Math.min(18, Math.max(2, input.weightDelta)),
            timestampMs: now,
          },
          ...prevSession.filter((s) => !input.videoId || s.videoId !== input.videoId),
        ].slice(0, 14)
      : prevSession;

  // Update preferred duration EMA when positive watch signal provides a valid non-live duration
  let nextPreferredDuration = profile.preferredDurationSec;
  if (input.weightDelta >= 3 && input.durationSec && input.durationSec >= 30 && input.durationSec <= 14400) {
    nextPreferredDuration =
      typeof nextPreferredDuration === 'number' && nextPreferredDuration > 0
        ? Math.round(nextPreferredDuration * 0.78 + input.durationSec * 0.22)
        : Math.round(input.durationSec);
  }

  // Prune maps to keep localStorage fast & compact
  const channelEntries = Object.entries({ ...profile.channels, [key]: nextChannel })
    .sort((a, b) => b[1].score - a[1].score || b[1].lastInteractedAt - a[1].lastInteractedAt)
    .slice(0, 45);

  const topicEntries = Object.entries(nextTopicWeights)
    .filter(([, w]) => w > 0.2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 75);

  const bigramEntries = Object.entries(nextBigramWeights)
    .filter(([, w]) => w > 0.2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 55);

  return {
    ...profile,
    channels: Object.fromEntries(channelEntries),
    topicWeights: Object.fromEntries(topicEntries),
    bigramWeights: Object.fromEntries(bigramEntries),
    sessionSignals: nextSession,
    preferredDurationSec: nextPreferredDuration,
    lastVisitedChannel: input.markAsVisited
      ? {
          name: nextChannel.channelName,
          id: nextChannel.channelId,
          handle: nextChannel.handle,
          topics: mergedTopics.slice(0, 6),
          visitedAt: now,
        }
      : profile.lastVisitedChannel,
  };
}

/**
 * Records real watch-time satisfaction (like YouTube's watch-time & survey satisfaction model):
 * - High completion (>=65% or >=180s watched) => strong positive reward
 * - Medium completion (25%-64% or >=60s) => moderate reward
 * - Quick bounce (<8% and <20s on a >=90s video) => mild clickbait penalty (no boost!)
 */
export function recordWatchCompletion(
  profile: UserInterestProfile,
  input: {
    videoId: string;
    title: string;
    channelName: string;
    channelId?: string;
    handle?: string;
    avatar?: string;
    watchedSeconds: number;
    durationSeconds: number;
    isLive?: boolean;
    nowMs?: number;
  }
): UserInterestProfile {
  const now = input.nowMs ?? Date.now();
  const safeWatched = Math.max(0, input.watchedSeconds);
  const safeDuration = Math.max(0, input.durationSeconds);
  const ratio =
    safeDuration > 0 ? Math.min(1, safeWatched / safeDuration) : input.isLive ? Math.min(1, safeWatched / 300) : 0;

  let weightDelta = 0;
  if (input.isLive) {
    if (safeWatched >= 120) weightDelta = 10;
    else if (safeWatched >= 45) weightDelta = 5;
  } else if (ratio >= 0.7 || safeWatched >= 240) {
    weightDelta = 11;
  } else if (ratio >= 0.35 || safeWatched >= 90) {
    weightDelta = 6;
  } else if (safeDuration >= 90 && ratio < 0.08 && safeWatched > 1 && safeWatched < 20) {
    // Quick bounce / clickbait dissatisfaction
    weightDelta = -2.5;
  }

  const nextCompletions: Record<string, number> = {
    ...(profile.videoCompletions || {}),
    [input.videoId]: Math.max(profile.videoCompletions?.[input.videoId] || 0, Number(ratio.toFixed(3))),
  };
  // Keep latest 180 video completion entries
  const compEntries = Object.entries(nextCompletions).slice(-180);

  let updated: UserInterestProfile = {
    ...profile,
    videoCompletions: Object.fromEntries(compEntries),
  };

  if (weightDelta !== 0) {
    updated = recordChannelInteraction(updated, {
      channelName: input.channelName,
      channelId: input.channelId,
      handle: input.handle,
      avatar: input.avatar,
      sampleTitles: [input.title],
      weightDelta,
      nowMs: now,
      videoId: input.videoId,
      durationSec: input.isLive ? undefined : safeDuration,
    });

    const key = normalizeChannelKey(input.channelId || input.handle || input.channelName);
    if (key && updated.channels[key]) {
      const ch = updated.channels[key];
      const prevAvg = ch.avgCompletion ?? 0.5;
      updated = {
        ...updated,
        channels: {
          ...updated.channels,
          [key]: {
            ...ch,
            avgCompletion: Number((prevAvg * 0.7 + ratio * 0.3).toFixed(3)),
          },
        },
      };
    }
  }

  return updated;
}

/**
 * Records explicit search intent so subsequent Home Feed & Up Next immediately adapt to what the user is exploring.
 */
export function recordSearchIntent(
  profile: UserInterestProfile,
  query: string,
  nowMs = Date.now()
): UserInterestProfile {
  const clean = String(query || '').trim();
  if (!clean || clean.length < 2 || /https?:\/\//i.test(clean)) return profile;

  const tokens = extractTopicTokens(clean, 6);
  const bigrams = extractSemanticBigrams(clean, 4);
  if (tokens.length === 0 && bigrams.length === 0) return profile;

  const nextTopicWeights = { ...profile.topicWeights };
  for (const tok of tokens) {
    nextTopicWeights[tok] = Math.min(65, (nextTopicWeights[tok] || 0) + 5.5);
  }
  const nextBigramWeights = { ...(profile.bigramWeights || {}) };
  for (const bg of bigrams) {
    nextBigramWeights[bg] = Math.min(70, (nextBigramWeights[bg] || 0) + 7.5);
  }

  const prevSearches = profile.recentSearches || [];
  const nextSearches: SearchIntentEntry[] = [
    { query: clean, tokens, bigrams, timestampMs: nowMs },
    ...prevSearches.filter((s) => s.query.toLowerCase() !== clean.toLowerCase()),
  ].slice(0, 12);

  const prevSession = profile.sessionSignals || [];
  const nextSession: SessionSignalEntry[] = [
    {
      tokens,
      bigrams,
      weight: 12,
      timestampMs: nowMs,
    },
    ...prevSession,
  ].slice(0, 14);

  return {
    ...profile,
    topicWeights: Object.fromEntries(
      Object.entries(nextTopicWeights)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 75)
    ),
    bigramWeights: Object.fromEntries(
      Object.entries(nextBigramWeights)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 55)
    ),
    recentSearches: nextSearches,
    sessionSignals: nextSession,
  };
}

/**
 * Records negative user feedback just like YouTube ("Not interested", "Don't recommend channel", "Dislike"):
 * hides unwanted content immediately and softens affinity for its topics/creator.
 */
export function recordNegativeFeedback(
  profile: UserInterestProfile,
  input: {
    kind: 'not_interested' | 'dont_recommend_channel' | 'dislike';
    videoId?: string;
    title?: string;
    channelName?: string;
    channelId?: string;
    handle?: string;
    nowMs?: number;
  }
): UserInterestProfile {
  const now = input.nowMs ?? Date.now();
  const key = normalizeChannelKey(input.channelId || input.handle || input.channelName || '');

  const nextNotInterested = Array.from(
    new Set([
      ...(input.videoId && input.kind !== 'dont_recommend_channel' ? [input.videoId] : []),
      ...(profile.notInterestedVideoIds || []),
    ])
  ).slice(0, 200);

  const nextBlocked: Record<string, BlockedChannelEntry> = {
    ...(profile.blockedChannels || {}),
  };

  if (input.kind === 'dont_recommend_channel' && key) {
    nextBlocked[key] = {
      channelKey: key,
      channelName: input.channelName || key,
      blockedAt: now,
    };
  }

  // Softly penalize channel & topic weights so the algorithm pivots away cleanly
  const nextChannels = { ...profile.channels };
  if (key && nextChannels[key]) {
    if (input.kind === 'dont_recommend_channel') {
      delete nextChannels[key];
    } else {
      const penalty = input.kind === 'dislike' ? 7 : 5;
      nextChannels[key] = {
        ...nextChannels[key],
        score: Math.max(0, nextChannels[key].score - penalty),
      };
    }
  }

  const nextTopics = { ...profile.topicWeights };
  const nextBigrams = { ...(profile.bigramWeights || {}) };
  if (input.title) {
    const topicPenalty = input.kind === 'dislike' ? 4 : 3;
    for (const tok of extractTopicTokens(input.title, 6)) {
      if (nextTopics[tok]) {
        nextTopics[tok] = Math.max(0, nextTopics[tok] - topicPenalty);
      }
    }
    for (const bg of extractSemanticBigrams(input.title, 4)) {
      if (nextBigrams[bg]) {
        nextBigrams[bg] = Math.max(0, nextBigrams[bg] - topicPenalty * 1.2);
      }
    }
  }

  // Clear lastVisitedChannel if it was just blocked
  const clearVisited =
    input.kind === 'dont_recommend_channel' &&
    key &&
    profile.lastVisitedChannel &&
    normalizeChannelKey(
      profile.lastVisitedChannel.id ||
        profile.lastVisitedChannel.handle ||
        profile.lastVisitedChannel.name
    ) === key;

  return {
    ...profile,
    channels: nextChannels,
    topicWeights: nextTopics,
    bigramWeights: nextBigrams,
    notInterestedVideoIds: nextNotInterested,
    blockedChannels: nextBlocked,
    lastVisitedChannel: clearVisited ? undefined : profile.lastVisitedChannel,
  };
}

export function undoNegativeFeedback(
  profile: UserInterestProfile,
  input: {
    videoId?: string;
    channelName?: string;
    channelId?: string;
    handle?: string;
  }
): UserInterestProfile {
  const nextNotInterested = input.videoId
    ? (profile.notInterestedVideoIds || []).filter((id) => id !== input.videoId)
    : profile.notInterestedVideoIds || [];

  const nextBlocked = { ...(profile.blockedChannels || {}) };
  const keys = [input.channelId, input.handle, input.channelName]
    .map((v) => normalizeChannelKey(v || ''))
    .filter(Boolean);
  for (const k of keys) {
    delete nextBlocked[k];
  }

  return {
    ...profile,
    notInterestedVideoIds: nextNotInterested,
    blockedChannels: nextBlocked,
  };
}

export function buildProfileFromAccountData(
  base: UserInterestProfile,
  history: SyncedWatchHistoryRecord[],
  likedVideos: SyncedSavedVideoRecord[],
  subscriptions: SyncedSubscriptionRecord[],
  nowMs = Date.now()
): UserInterestProfile {
  let profile = base;

  for (const sub of subscriptions.slice(0, 20)) {
    if (isChannelBlocked(profile, sub.name, sub.channelId, sub.handle)) continue;
    profile = recordChannelInteraction(profile, {
      channelName: sub.name,
      channelId: sub.channelId,
      handle: sub.handle,
      avatar: sub.avatar,
      weightDelta: 12,
      nowMs,
    });
  }

  for (const liked of likedVideos.slice(0, 20)) {
    if (isChannelBlocked(profile, liked.author)) continue;
    profile = recordChannelInteraction(profile, {
      channelName: liked.author,
      avatar: liked.authorAvatar,
      sampleTitles: [liked.title],
      weightDelta: 10,
      nowMs,
      videoId: liked.videoId,
      durationSec: liked.duration,
    });
  }

  for (const item of history.slice(0, 24)) {
    if (isChannelBlocked(profile, item.author)) continue;
    const itemTime = item.updatedAtMs || nowMs;
    const decay = Math.max(0.35, computeTimeDecayMultiplier(itemTime, nowMs, 10));
    const completionRatio =
      item.duration > 0 ? Math.min(1, item.watchedSeconds / Math.max(1, item.duration)) : 0.45;
    // Penalize ultra-short bounces on long videos; strongly reward >65% completion
    const satisfaction =
      item.duration >= 90 && completionRatio < 0.08 && item.watchedSeconds < 20
        ? 1.5
        : 4.5 + completionRatio * 9;
    profile = recordChannelInteraction(profile, {
      channelName: item.author,
      avatar: item.authorAvatar,
      sampleTitles: [item.title],
      weightDelta: satisfaction * decay,
      nowMs: itemTime,
      videoId: item.videoId,
      durationSec: item.duration,
    });

    if (item.videoId && item.duration > 0) {
      profile = {
        ...profile,
        videoCompletions: {
          ...(profile.videoCompletions || {}),
          [item.videoId]: Math.max(
            profile.videoCompletions?.[item.videoId] || 0,
            Number(completionRatio.toFixed(3))
          ),
        },
      };
    }
  }

  return profile;
}

function scoreSessionResonance(
  itemTokens: string[],
  itemBigrams: string[],
  itemChannelKey: string,
  sessionSignals: SessionSignalEntry[] | undefined,
  nowMs: number
): number {
  if (!sessionSignals || sessionSignals.length === 0) return 0;
  let bonus = 0;

  for (const sig of sessionSignals.slice(0, 10)) {
    // 2.5-hour half-life for immediate session mood
    const decay = computeTimeDecayMultiplier(sig.timestampMs, nowMs, 2.5 / 24);
    if (decay < 0.08) continue;

    if (sig.channelKey && sig.channelKey === itemChannelKey) {
      bonus += 8 * decay;
    }
    let tokMatches = 0;
    for (const t of itemTokens) {
      if (sig.tokens.includes(t)) tokMatches += 1;
    }
    let bgMatches = 0;
    for (const bg of itemBigrams) {
      if (sig.bigrams.includes(bg)) bgMatches += 1;
    }
    bonus += (tokMatches * 4.5 + bgMatches * 9) * decay * Math.min(1.4, sig.weight / 8);
  }

  return Math.min(34, bonus);
}

function scoreDurationHabitFit(
  itemDurationSec: number | undefined,
  preferredDurationSec: number | undefined,
  isLive?: boolean
): number {
  if (isLive || !itemDurationSec || itemDurationSec <= 0 || !preferredDurationSec || preferredDurationSec <= 0) {
    return 0;
  }
  const ratio =
    Math.max(itemDurationSec, preferredDurationSec) /
    Math.max(1, Math.min(itemDurationSec, preferredDurationSec));
  if (ratio <= 1.75) return 5;
  if (ratio <= 3.0) return 2;
  return 0;
}

/**
 * YouTube-Grade Smart Up-Next Ranking Algorithm:
 * Combines:
 *  - Explicit playlist queue & exact Next-Episode series detection (+55 for Ep N+1!)
 *  - Same-channel & active title unigram + bigram semantic overlap
 *  - Short-term session intent (last ~2.5h mood + recent searches)
 *  - Time-decayed channel affinity, subscriptions & long-term topic/bigram weights
 *  - Freshness boost, duration habit fit & engagement quality
 *  - Completion-aware watched demotion (finished >=80% heavily demoted)
 *  - Hard exclusion of "Not interested" videos & "Don't recommend channel" creators
 *  - Creator diversity interleaving (max 2 consecutive same-channel, preserving Ep N+1 at #1)
 */
export function rankSmartUpNextVideos<T extends RecommendableVideo>(
  candidates: T[],
  context: {
    activeVideoId: string;
    activeTitle: string;
    activeAuthor: string;
    activeChannelId?: string;
    profile: UserInterestProfile;
    watchedVideoIds: Set<string>;
    subscribedChannelKeys: Set<string>;
    dislikedVideoIds?: Set<string>;
    nowMs?: number;
    limit?: number;
  }
): T[] {
  const now = context.nowMs ?? Date.now();
  const limit = context.limit ?? 28;
  const activeChannelKey = normalizeChannelKey(context.activeChannelId || context.activeAuthor);
  const activeAuthorKey = normalizeChannelKey(context.activeAuthor);
  const activeTopics = new Set(extractTopicTokens(context.activeTitle, 10));
  const activeBigrams = new Set(extractSemanticBigrams(context.activeTitle, 6));
  const activeEpisode = extractEpisodeInfo(context.activeTitle);
  const visitedKey = context.profile.lastVisitedChannel
    ? normalizeChannelKey(
        context.profile.lastVisitedChannel.id || context.profile.lastVisitedChannel.name
      )
    : '';

  const deduped = new Map<
    string,
    { item: T; score: number; channelKey: string; isNextEpisode: boolean }
  >();

  for (let idx = 0; idx < candidates.length; idx++) {
    const item = candidates[idx];
    if (!item?.id || item.id === context.activeVideoId) continue;

    // Hard filter negative feedback (unless explicitly inside a user-selected playlist)
    if (item.source !== 'playlist' && isVideoHiddenByFeedback(context.profile, item)) {
      continue;
    }

    const itemChannelKey = normalizeChannelKey(item.channelId || item.author);
    const itemAuthorKey = normalizeChannelKey(item.author);

    let score = 0;
    let isNextEpisode = false;

    // 1. Source priority baseline
    if (item.source === 'playlist') score += 130;
    else if (item.source === 'contextual') score += 48 - Math.min(20, idx * 0.8);
    else if (item.source === 'channel_uploads') score += 38;
    else if (item.source === 'personalized' || item.source === 'session') score += 35;
    else if (item.source === 'search') score += 22;
    else score += 16;

    // 2. Same channel as currently watching (strong continuation signal)
    const isSameChannel =
      (activeChannelKey && itemChannelKey === activeChannelKey) ||
      (activeAuthorKey && itemAuthorKey === activeAuthorKey);
    if (isSameChannel) {
      score += 24;
    }

    // 3. Series / Next-Episode Intelligence (e.g., Tập 73 -> Tập 74 right at #1!)
    if (activeEpisode) {
      const itemEp = extractEpisodeInfo(item.title);
      if (itemEp && itemEp.markerKind === activeEpisode.markerKind) {
        const stemMatch =
          itemEp.seriesStem === activeEpisode.seriesStem ||
          itemEp.seriesStem.includes(activeEpisode.seriesStem) ||
          activeEpisode.seriesStem.includes(itemEp.seriesStem);
        if (stemMatch || isSameChannel) {
          const epDiff = itemEp.episodeNumber - activeEpisode.episodeNumber;
          if (epDiff === 1) {
            score += 56;
            isNextEpisode = true;
          } else if (epDiff === 2) {
            score += 22;
          } else if (epDiff > 2 && epDiff <= 5) {
            score += 8;
          } else if (epDiff < 0) {
            score -= 14;
          }
        }
      }
    }

    // 4. Semantic similarity with active video (unigrams + bigrams)
    const itemTokens = extractTopicTokens(item.title, 10);
    const itemBigrams = extractSemanticBigrams(item.title, 6);
    let sharedTopicCount = 0;
    for (const tok of itemTokens) {
      if (activeTopics.has(tok)) sharedTopicCount += 1;
    }
    let sharedBigramCount = 0;
    for (const bg of itemBigrams) {
      if (activeBigrams.has(bg)) sharedBigramCount += 1;
    }
    score += Math.min(28, sharedTopicCount * 8 + sharedBigramCount * 12);

    // 5. Time-decayed personal affinity (channel, visited, subscribed, long-term topics & bigrams)
    const affinity =
      context.profile.channels[itemChannelKey] || context.profile.channels[itemAuthorKey];
    if (affinity) {
      const decay = Math.max(0.35, computeTimeDecayMultiplier(affinity.lastInteractedAt, now, 12));
      const completionFactor = affinity.avgCompletion ? 0.75 + affinity.avgCompletion * 0.5 : 1;
      score += Math.min(24, affinity.score * 0.42 * decay * completionFactor);
    }
    if (visitedKey && (itemChannelKey === visitedKey || itemAuthorKey === visitedKey)) {
      const visitDecay = computeTimeDecayMultiplier(
        context.profile.lastVisitedChannel?.visitedAt,
        now,
        2
      );
      score += 18 * Math.max(0.3, visitDecay);
    }
    if (
      context.subscribedChannelKeys.has(itemChannelKey) ||
      context.subscribedChannelKeys.has(itemAuthorKey)
    ) {
      score += 14;
    }

    let profileTopicBonus = 0;
    for (const tok of itemTokens) {
      const w = context.profile.topicWeights[tok];
      if (w) profileTopicBonus += Math.min(5.5, w * 0.24);
    }
    for (const bg of itemBigrams) {
      const w = context.profile.bigramWeights?.[bg];
      if (w) profileTopicBonus += Math.min(9, w * 0.32);
    }
    score += Math.min(22, profileTopicBonus);

    // 6. Short-term session mood resonance
    score +=
      scoreSessionResonance(
        itemTokens,
        itemBigrams,
        itemAuthorKey || itemChannelKey,
        context.profile.sessionSignals,
        now
      ) * 0.65;

    // 7. Freshness + duration fit + engagement quality
    score += computeFreshnessBonus(item.uploadedDate, item.isLive) * 0.6;
    score += scoreDurationHabitFit(item.duration, context.profile.preferredDurationSec, item.isLive);
    if (item.views && item.views > 0) {
      score += Math.min(10, Math.log10(item.views + 10) * 1.4);
    }

    // 8. Dislike & completion-aware watched penalties
    if (context.dislikedVideoIds?.has(item.id)) {
      score -= 80;
    }
    if (item.source !== 'playlist' && context.watchedVideoIds.has(item.id)) {
      const comp = context.profile.videoCompletions?.[item.id];
      if (typeof comp === 'number' && comp >= 0.8) {
        score -= 44;
      } else if (typeof comp === 'number' && comp > 0.1 && comp < 0.75) {
        score -= 14;
      } else {
        score -= 32;
      }
    }

    const existing = deduped.get(item.id);
    if (!existing || score > existing.score) {
      deduped.set(item.id, {
        item,
        score,
        channelKey: itemAuthorKey || itemChannelKey,
        isNextEpisode,
      });
    }
  }

  const sorted = Array.from(deduped.values()).sort((a, b) => b.score - a.score);

  // Diversity interleaving: prevent more than 2 consecutive items from the exact same channel
  // (except explicit playlist items or exact next-episode continuation at the front)
  const result: T[] = [];
  const deferred: typeof sorted = [];
  let consecutiveChannel = '';
  let consecutiveCount = 0;

  for (const entry of sorted) {
    if (entry.item.source === 'playlist' || (entry.isNextEpisode && result.length === 0)) {
      result.push(entry.item);
      if (entry.channelKey) {
        consecutiveChannel = entry.channelKey;
        consecutiveCount = 1;
      }
      if (result.length >= limit) break;
      continue;
    }
    if (entry.channelKey && entry.channelKey === consecutiveChannel && consecutiveCount >= 2) {
      deferred.push(entry);
      continue;
    }
    result.push(entry.item);
    if (entry.channelKey && entry.channelKey === consecutiveChannel) {
      consecutiveCount += 1;
    } else {
      consecutiveChannel = entry.channelKey;
      consecutiveCount = 1;
    }
    if (result.length >= limit) break;
  }

  for (const entry of deferred) {
    if (result.length >= limit) break;
    result.push(entry.item);
  }

  return result;
}

const EXPLORE_POOLS: { query: string; uploadDate: 'week' | 'month' }[] = [
  { query: 'MrBeast Tiếng Việt thuyết minh Mark Rober Dude Perfect lồng tiếng', uploadDate: 'month' },
  { query: 'The Weeknd Billie Eilish Bruno Mars Alan Walker official MV', uploadDate: 'month' },
  { query: 'Nhạc Remix EDM Vinahouse Nonstop Chill Bass Căng', uploadDate: 'month' },
  { query: 'Review phim hay chiếu rạp phim hành động khoa học viễn tưởng', uploadDate: 'month' },
  { query: 'Kurzgesagt Veritasium Ryan Trahan thuyết minh tiếng Việt', uploadDate: 'month' },
  { query: 'US UK Pop Hits K-Pop MV Official Music Video', uploadDate: 'month' },
  { query: 'Gaming Esports highlight T1 Valorant GTA Minecraft', uploadDate: 'week' },
  { query: 'Ẩm thực đường phố du lịch khám phá thế giới vlog hay', uploadDate: 'month' },
  { query: 'Nhạc trẻ V-Pop Indie Acoustic Official MV mới nhất', uploadDate: 'month' },
  { query: 'Supercar tech review iPhone laptop gadget unboxing 4K', uploadDate: 'month' },
  { query: 'Khoa học vũ trụ National Geographic BBC Earth thuyết minh tiếng Việt', uploadDate: 'month' },
  { query: 'Hài kịch giải trí podcast hay thực tế thử thách Việt Nam', uploadDate: 'month' },
];

const NEWS_AND_JUNK_PATTERNS: RegExp[] = [
  /\b(thời sự|tin tức|bản tin|tin nóng|điểm nóng|chuyển động 24h|toàn cảnh 24h|an ninh 24h)\b/i,
  /\b(vtv24|vtv1|vtv4|vtc now|vtc1|vtc14|htv9|htv tin tức|thvl tổng hợp|thvl1|antv|quốc hội tv|vnews|nhân dân tv)\b/i,
  /\b(báo tuổi trẻ|báo thanh niên|báo lao động|báo người lao động|vnexpress|dân trí|vietnamnet|cafef)\b/i,
  /\b(breaking news|world news|daily news|news live|headline news|evening news|cnn live|bbc news|fox news)\b/i,
  /\b(tin thế giới|tin nhanh|tin 24h|tin buổi sáng|tin buổi tối|dự báo thời tiết|bản tin thời tiết)\b/i,
  /\b(supreme master|24\/7 prayer|xổ số kiến thiết|trực tiếp xổ số|kết quả xổ số|soi cầu|tử vi hằng ngày)\b/i,
  /\b(cảnh báo bão|áp thấp nhiệt đới|họp báo chính phủ|kỳ họp quốc hội|khởi tố bị can|bắt tạm giam)\b/i,
];

const USER_NEWS_INTENT_TOKENS = new Set([
  'thời',
  'sự',
  'tin',
  'tức',
  'vtv24',
  'vtc',
  'news',
  'thời sự',
  'tin tức',
  'bản tin',
  'tin nóng',
  'breaking news',
]);

/**
 * Checks whether THIS specific device's interest profile explicitly engages with news content.
 * Only when the user actively watches or searches news do we surface news normally.
 */
export function doesProfilePreferNews(profile: UserInterestProfile): boolean {
  for (const s of profile.recentSearches || []) {
    const q = String(s.query || '').toLowerCase();
    if (
      /\b(thời sự|tin tức|bản tin|vtv24|vtc now|breaking news|world news|news)\b/i.test(q)
    ) {
      return true;
    }
  }
  for (const ch of Object.values(profile.channels || {})) {
    if (ch.score >= 8 && NEWS_AND_JUNK_PATTERNS.some((rx) => rx.test(ch.channelName))) {
      return true;
    }
  }
  const newsBigramScore =
    (profile.bigramWeights?.['tin tức'] || 0) +
    (profile.bigramWeights?.['thời sự'] || 0) +
    (profile.bigramWeights?.['bản tin'] || 0) +
    (profile.bigramWeights?.['breaking news'] || 0);
  if (newsBigramScore >= 10) return true;

  let newsTopicCount = 0;
  for (const tok of USER_NEWS_INTENT_TOKENS) {
    if ((profile.topicWeights?.[tok] || 0) >= 8) {
      newsTopicCount += 1;
    }
  }
  return newsTopicCount >= 2;
}

/**
 * Identifies generic news broadcasts, local bulletins, 24/7 prayer/lottery streams, and low-value
 * spam that pollute Home discovery feeds unless the user explicitly follows news.
 */
export function isLowValueOrNewsNoise(
  item: { title?: string; author?: string; views?: number; isLive?: boolean; duration?: number },
  userPrefersNews = false
): boolean {
  const combined = `${item.title || ''} ${item.author || ''}`.trim();
  if (!combined) return false;

  // Always block 24/7 spam / lottery / prayer live channels
  if (
    /\b(supreme master|24\/7 prayer|xổ số kiến thiết|trực tiếp xổ số|kết quả xổ số|soi cầu|tử vi hằng ngày)\b/i.test(
      combined
    )
  ) {
    return true;
  }

  if (!userPrefersNews && NEWS_AND_JUNK_PATTERNS.some((rx) => rx.test(combined))) {
    return true;
  }

  // Filter ultra-low-view random micro-streams from discovery noise
  if (item.isLive && typeof item.views === 'number' && item.views > 0 && item.views < 25) {
    return true;
  }

  return false;
}

/**
 * Measures how much real per-device viewing/search signal exists on this device.
 * - 0: Brand-new cold-start device -> serve rich curated global+VN entertainment/music/remix/movie mix.
 * - 1..2: Learning device -> strongly prioritize the user's first watched/searched topics & channels.
 * - 3+: Established device -> heavily personalize 75-85% to THIS device's own tastes + 15-20% clean discovery.
 */
export function computePersonalSignalStrength(
  profile: UserInterestProfile,
  subscriptions: SyncedSubscriptionRecord[],
  history: SyncedWatchHistoryRecord[]
): number {
  const activeChannels = Object.values(profile.channels || {}).filter(
    (c) => c.score >= 4 && !isChannelBlocked(profile, c.channelName, c.channelId, c.handle)
  ).length;
  const recentSearches = (profile.recentSearches || []).length;
  const sessionSignals = (profile.sessionSignals || []).length;
  const unblockedSubs = subscriptions.filter(
    (s) => !isChannelBlocked(profile, s.name, s.channelId, s.handle)
  ).length;
  const validHistory = history.filter((h) => !isChannelBlocked(profile, h.author)).length;

  return activeChannels + recentSearches + unblockedSubs + Math.min(3, validHistory) + (sessionSignals >= 2 ? 1 : 0);
}

/**
 * Builds a YouTube-grade per-device adaptive Home Feed retrieval plan:
 *  - Brand-new device (no history yet): 4 diverse curated high-quality pools (Global Creators, Global Music/Remix,
 *    Movies/Gaming/Science, Clean Music/Gaming Live) — ZERO news/junk spam!
 *  - Device with its own watch/search history: strictly adapts to THAT device's own watched channels,
 *    recent searches, and learned topic bigrams (75-85% personal) + 1 fresh non-news discovery slot!
 */
export function buildSmartHomeFeedPlan(
  profile: UserInterestProfile,
  subscriptions: SyncedSubscriptionRecord[],
  history: SyncedWatchHistoryRecord[],
  seed = 0,
  nowMs = Date.now()
): SmartHomeFeedPlan {
  const buckets: SmartHomeFeedBucket[] = [];
  const usedQueries = new Set<string>();
  const addBucket = (b: SmartHomeFeedBucket) => {
    const key = `${b.type}:${b.query.toLowerCase().trim()}`;
    if (!b.query.trim() || usedQueries.has(key)) return;
    usedQueries.add(key);
    buckets.push(b);
  };

  const personalStrength = computePersonalSignalStrength(profile, subscriptions, history);

  // Rank channels by time-decayed affinity score (excluding blocked channels)
  const rankedChannels = Object.values(profile.channels)
    .filter((c) => !isChannelBlocked(profile, c.channelName, c.channelId, c.handle))
    .map((c) => ({
      entry: c,
      decayed: c.score * Math.max(0.25, computeTimeDecayMultiplier(c.lastInteractedAt, nowMs, 10)),
    }))
    .sort((a, b) => b.decayed - a.decayed || b.entry.lastInteractedAt - a.entry.lastInteractedAt)
    .map((x) => x.entry);

  // Also include subscribed channels not yet in profile.channels
  const unblockedSubs = subscriptions.filter(
    (s) => !isChannelBlocked(profile, s.name, s.channelId, s.handle)
  );

  // ── COLD-START DEVICE (0 personal signals): curated high-quality diverse global + VN entertainment ──
  if (personalStrength === 0) {
    const safeSeed = Math.abs(Math.floor(seed));
    const poolCount = EXPLORE_POOLS.length;
    // Advance by stride 4 so consecutive Home icon clicks fetch 4 completely different topic pools!
    const base = (safeSeed * 4) % poolCount;
    const indices = [
      base % poolCount,
      (base + 1) % poolCount,
      (base + 2) % poolCount,
      (base + 3) % poolCount,
    ];

    for (const idx of indices) {
      const p = EXPLORE_POOLS[idx];
      addBucket({
        kind: 'explore',
        query: p.query,
        uploadDate: p.uploadDate,
        type: 'video',
      });
    }

    return {
      buckets,
      anchorChannelName: null,
    };
  }

  // ── PERSONALIZED DEVICE (adapts strictly to THIS device's own watches, channels & searches) ──

  // 1. Session / Search Intent Bucket (if user searched or visited a channel recently)
  const freshSearch = (profile.recentSearches || []).find(
    (s) => nowMs - s.timestampMs <= 24 * HOUR_MS
  );
  const visited = profile.lastVisitedChannel;
  const freshVisited =
    visited &&
    nowMs - visited.visitedAt <= 24 * HOUR_MS &&
    !isChannelBlocked(profile, visited.name, visited.id, visited.handle)
      ? visited
      : null;

  if (freshSearch) {
    addBucket({
      kind: 'session',
      query: freshSearch.query,
      uploadDate: 'month',
      type: 'video',
      anchorLabel: freshSearch.query,
    });
  } else if (freshVisited) {
    const topicHint = freshVisited.topics.slice(0, 2).join(' ');
    addBucket({
      kind: 'session',
      query: topicHint ? `${freshVisited.name} ${topicHint}` : `${freshVisited.name} mới nhất`,
      uploadDate: 'month',
      type: 'video',
      anchorLabel: freshVisited.name,
    });
  }

  // 2. Core Affinity / Subscriptions Bucket (rotates THIS device's top watched/subscribed channels)
  const affinityPool: { name: string; topics: string[] }[] = [
    ...rankedChannels.slice(0, 6).map((c) => ({ name: c.channelName, topics: c.recentTopics })),
    ...unblockedSubs.slice(0, 5).map((s) => ({ name: s.name, topics: [] })),
  ];
  const dedupedAffinityPool: { name: string; topics: string[] }[] = [];
  const seenAff = new Set<string>();
  for (const a of affinityPool) {
    const k = normalizeChannelKey(a.name);
    if (!k || seenAff.has(k)) continue;
    seenAff.add(k);
    dedupedAffinityPool.push(a);
  }

  let anchorChannelName: string | null = freshVisited?.name || null;
  if (dedupedAffinityPool.length > 0) {
    const pick = dedupedAffinityPool[Math.abs(seed) % dedupedAffinityPool.length];
    anchorChannelName = anchorChannelName || pick.name;
    addBucket({
      kind: 'affinity',
      query: seed % 2 === 0 ? `${pick.name} mới nhất` : pick.name,
      uploadDate: 'month',
      type: 'video',
      anchorLabel: pick.name,
    });

    // When this device follows multiple channels and no recent search already took the session slot, add a 2nd personal channel bucket
    if (dedupedAffinityPool.length >= 2 && buckets.length < 2) {
      const pick2 = dedupedAffinityPool[(Math.abs(seed) + 1) % dedupedAffinityPool.length];
      addBucket({
        kind: 'affinity',
        query: pick2.topics.length > 0 ? `${pick2.name} ${pick2.topics[0]}` : pick2.name,
        uploadDate: 'month',
        type: 'video',
        anchorLabel: pick2.name,
      });
    }
  } else if (history.length > 0 && !isChannelBlocked(profile, history[0].author)) {
    anchorChannelName = history[0].author;
    addBucket({
      kind: 'affinity',
      query: history[0].author,
      uploadDate: 'month',
      type: 'video',
      anchorLabel: history[0].author,
    });
  }

  // 3. Adjacent Topic Discovery Bucket (discovers NEW creators matching THIS device's exact topics/bigrams!)
  const topBigrams = Object.entries(profile.bigramWeights || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([bg]) => bg);
  const topTopics = Object.entries(profile.topicWeights)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([t]) => t);

  if (topBigrams.length > 0) {
    const bgPick = topBigrams[Math.abs(seed) % topBigrams.length];
    const secondTok = topTopics.find((t) => !bgPick.includes(t)) || '';
    addBucket({
      kind: 'discovery',
      query: `${bgPick} ${secondTok}`.trim(),
      uploadDate: 'month',
      type: 'video',
    });
  } else if (topTopics.length >= 2) {
    const offset = Math.abs(seed) % Math.max(1, topTopics.length - 1);
    const pair = topTopics.slice(offset, offset + 2).join(' ');
    addBucket({
      kind: 'discovery',
      query: pair.trim(),
      uploadDate: 'month',
      type: 'video',
    });
  } else if (topTopics.length === 1) {
    addBucket({
      kind: 'discovery',
      query: topTopics[0],
      uploadDate: 'month',
      type: 'video',
    });
  }

  // 4. Single Curated Explore Bucket (~15-20% serendipity so feed stays fresh without overriding user's taste)
  const explorePick = EXPLORE_POOLS[Math.abs(seed) % EXPLORE_POOLS.length];
  addBucket({
    kind: 'explore',
    query: explorePick.query,
    uploadDate: explorePick.uploadDate,
    type: 'video',
  });

  // 5. Relevant Live Stream Bucket (ONLY tailored to THIS device's learned topics — never random news!)
  const liveTopic = topBigrams[0] || topTopics[0] || '';
  if (liveTopic && buckets.length < 5) {
    addBucket({
      kind: 'live',
      query: `${liveTopic} live`,
      uploadDate: 'any',
      type: 'live',
    });
  }

  return {
    buckets: buckets.slice(0, 5),
    anchorChannelName,
  };
}

/**
 * Maintains a bounded rolling history of recently shown Home video IDs across consecutive
 * Home icon refreshes so repeated taps always prioritize genuinely unseen videos.
 */
export function mergeRecentlyShownVideoIds(
  previousIds: Iterable<string>,
  newBatchIds: string[],
  maxSize = 60
): Set<string> {
  const ordered: string[] = [];
  const seen = new Set<string>();
  // Keep newest batch first so oldest entries drop off cleanly when exceeding maxSize
  for (const id of newBatchIds) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ordered.push(id);
  }
  for (const id of previousIds) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ordered.push(id);
  }
  return new Set(ordered.slice(0, Math.max(12, maxSize)));
}

function hashRefreshTieBreak(videoId: string, seed: number): number {
  const input = `${seed}::${videoId}`;
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

/**
 * Ranks & diversifies Home Feed candidates like real YouTube:
 * - Hard-filters "Not interested" & "Don't recommend channel"
 * - Filters generic news bulletins & 24/7 junk streams unless THIS device explicitly follows news
 * - Rewards time-decayed channel affinity, subscriptions, session mood, learned bigrams/topics, freshness & duration fit
 * - Demotes already-finished (>=85%) videos and recently-shown refresh duplicates (impression fatigue)
 * - Enforces creator diversity (max 1 per channel in top 4; max 2 per channel overall) & clean exploration slots!
 */
export function rankSmartHomeFeed<T extends RecommendableVideo>(
  candidates: T[],
  context: {
    profile: UserInterestProfile;
    subscribedChannelKeys: Set<string>;
    watchedVideoIds: Set<string>;
    dislikedVideoIds?: Set<string>;
    recentlyShownIds?: Set<string>;
    preferFresh?: boolean;
    refreshSeed?: number;
    nowMs?: number;
    limit?: number;
  }
): T[] {
  const now = context.nowMs ?? Date.now();
  const limit = context.limit ?? 28;
  const userPrefersNews = doesProfilePreferNews(context.profile);
  const visitedKey = context.profile.lastVisitedChannel
    ? normalizeChannelKey(
        context.profile.lastVisitedChannel.id || context.profile.lastVisitedChannel.name
      )
    : '';

  const deduped = new Map<
    string,
    { item: T; score: number; channelKey: string; isExplore: boolean; isLive: boolean; isNoise: boolean }
  >();

  for (let idx = 0; idx < candidates.length; idx++) {
    const item = candidates[idx];
    if (!item?.id) continue;
    if (isVideoHiddenByFeedback(context.profile, item)) continue;
    if (context.dislikedVideoIds?.has(item.id)) continue;

    const itemChannelKey = normalizeChannelKey(item.channelId || item.author);
    const itemAuthorKey = normalizeChannelKey(item.author);
    const canonicalChannel = itemAuthorKey || itemChannelKey;

    const affinity =
      context.profile.channels[itemChannelKey] || context.profile.channels[itemAuthorKey];
    const isSubscribed =
      context.subscribedChannelKeys.has(itemChannelKey) ||
      context.subscribedChannelKeys.has(itemAuthorKey);

    // Check if candidate is generic news / 24/7 prayer / lottery spam
    const isNoise =
      !isSubscribed &&
      !affinity &&
      isLowValueOrNewsNoise(item, userPrefersNews);

    const itemTokens = extractTopicTokens(item.title, 10);
    const itemBigrams = extractSemanticBigrams(item.title, 6);

    let score = 0;

    // 1. Bucket baseline — personal & session buckets strongly lead when present
    if (item.source === 'session') score += 28;
    else if (item.source === 'personalized') score += 25;
    else if (item.source === 'explore') score += 12;
    else if (item.source === 'live' || item.isLive) score += 8;
    else score += 14;

    // Subtle positional preservation from YouTube relevance order
    score += Math.max(0, 8 - idx * 0.22);

    // 2. Time-decayed channel affinity + subscriptions
    if (affinity) {
      const decay = Math.max(0.25, computeTimeDecayMultiplier(affinity.lastInteractedAt, now, 10));
      const completionFactor = affinity.avgCompletion ? 0.72 + affinity.avgCompletion * 0.55 : 1;
      score += Math.min(34, affinity.score * 0.55 * decay * completionFactor);
    }
    if (visitedKey && (itemChannelKey === visitedKey || itemAuthorKey === visitedKey)) {
      const visitDecay = computeTimeDecayMultiplier(
        context.profile.lastVisitedChannel?.visitedAt,
        now,
        2
      );
      score += 18 * Math.max(0.25, visitDecay);
    }
    if (isSubscribed) {
      score += 20;
    }

    // 3. Session intent resonance (recent searches & recent watches within ~2.5h)
    score += scoreSessionResonance(
      itemTokens,
      itemBigrams,
      canonicalChannel,
      context.profile.sessionSignals,
      now
    );

    // 4. Long-term topic & bigram affinity (strictly driven by THIS device's own profile)
    let topicBonus = 0;
    for (const tok of itemTokens) {
      const w = context.profile.topicWeights[tok];
      if (w) topicBonus += Math.min(7, w * 0.28);
    }
    for (const bg of itemBigrams) {
      const w = context.profile.bigramWeights?.[bg];
      if (w) topicBonus += Math.min(12, w * 0.42);
    }
    score += Math.min(30, topicBonus);

    // 5. Freshness + Duration Habit + Engagement Quality
    score += computeFreshnessBonus(item.uploadedDate, item.isLive);
    score += scoreDurationHabitFit(item.duration, context.profile.preferredDurationSec, item.isLive);
    if (item.views && item.views > 0) {
      score += Math.min(13, Math.log10(item.views + 10) * 1.75);
    }

    // Heavy quality demotion for news/junk noise when user doesn't follow news
    if (isNoise) {
      score -= 120;
    }

    // 6. Smart Watched & Impression Fatigue Penalties
    const completion = context.profile.videoCompletions?.[item.id];
    if (typeof completion === 'number' && completion >= 0.82) {
      // Already finished watching -> push far down so Home stays fresh!
      score -= 48;
    } else if (typeof completion === 'number' && completion >= 0.1 && completion < 0.75) {
      // Partially watched -> slight "Continue Watching" friendliness
      score += 4;
    } else if (context.watchedVideoIds.has(item.id)) {
      score -= 26;
    }

    if (context.recentlyShownIds?.has(item.id)) {
      // Impression fatigue: clicking Home / Refresh genuinely rotates unseen videos to the top!
      score -= context.preferFresh ? 68 : 26;
    }

    if (typeof context.refreshSeed === 'number') {
      // Deterministic per-refresh jitter breaks ties so repeated Home clicks surface varied order
      score += hashRefreshTieBreak(item.id, context.refreshSeed) * (context.preferFresh ? 9 : 4);
    }

    const isExplore =
      item.source === 'explore' &&
      !affinity &&
      !isSubscribed;

    const existing = deduped.get(item.id);
    if (!existing || score > existing.score) {
      deduped.set(item.id, {
        item,
        score,
        channelKey: canonicalChannel,
        isExplore,
        isLive: Boolean(item.isLive || item.source === 'live'),
        isNoise,
      });
    }
  }

  // Drop news/junk noise completely whenever we have enough clean candidates
  const allRawEntries = Array.from(deduped.values()).sort((a, b) => b.score - a.score);
  const cleanEntries = allRawEntries.filter((e) => !e.isNoise);
  const allEntries = cleanEntries.length >= Math.min(8, limit) ? cleanEntries : allRawEntries;

  const exploreQueue = allEntries.filter((e) => e.isExplore && !e.isLive);
  const liveQueue = allEntries.filter((e) => e.isLive);

  // Diversity + Explore/Exploit Interleaving:
  // - Top 4 slots: strictly max 1 video per creator (rich, varied first viewport!)
  // - Overall feed: max 2 videos per creator before deferring extras
  // - Every 5th slot (idx 4, 9, 14...): inject a top-scoring Explore/Discovery video if available
  // - Keep at most 1-2 relevant Live streams around slot 5 & 13 (never cluttering top row)
  const result: T[] = [];
  const usedIds = new Set<string>();
  const channelCounts = new Map<string, number>();
  let liveCount = 0;

  const canPlace = (entry: (typeof allEntries)[number], slotIdx: number): boolean => {
    if (usedIds.has(entry.item.id)) return false;
    if (entry.isLive && liveCount >= 2) return false;
    if (entry.isLive && slotIdx < 4) return false;
    if (entry.channelKey) {
      const count = channelCounts.get(entry.channelKey) || 0;
      const cap = slotIdx < 4 ? 1 : 2;
      if (count >= cap) return false;
    }
    return true;
  };

  const place = (entry: (typeof allEntries)[number]) => {
    result.push(entry.item);
    usedIds.add(entry.item.id);
    if (entry.channelKey) {
      channelCounts.set(entry.channelKey, (channelCounts.get(entry.channelKey) || 0) + 1);
    }
    if (entry.isLive) liveCount += 1;
  };

  while (result.length < limit) {
    const slotIdx = result.length;
    let picked: (typeof allEntries)[number] | undefined;

    // Sprinkle a relevant live stream around slot 5 or 13 if available
    if ((slotIdx === 5 || slotIdx === 13) && liveQueue.length > 0) {
      picked = liveQueue.find((e) => canPlace(e, slotIdx));
    }

    // Inject fresh Explore / Discovery every 5th slot (idx 4, 9, 14, 19) to avoid filter bubble
    if (!picked && slotIdx > 0 && slotIdx % 5 === 4 && exploreQueue.length > 0) {
      picked = exploreQueue.find((e) => canPlace(e, slotIdx));
    }

    if (!picked) {
      picked = allEntries.find((e) => canPlace(e, slotIdx));
    }

    if (!picked) break;
    place(picked);
  }

  // Fill any remaining slots if strict diversity cap exhausted unique creators
  if (result.length < limit) {
    for (const entry of allEntries) {
      if (result.length >= limit) break;
      if (usedIds.has(entry.item.id)) continue;
      place(entry);
    }
  }

  return result;
}

/**
 * Legacy helper retained for backward compatibility — delegates cleanly to profile priorities.
 */
export function buildPersonalizedHomeQueries(
  profile: UserInterestProfile,
  subscriptions: SyncedSubscriptionRecord[],
  history: SyncedWatchHistoryRecord[]
): {
  channelQuery: string | null;
  topicQuery: string | null;
  anchorChannelName: string | null;
} {
  const visited = profile.lastVisitedChannel;
  if (visited && visited.name && !isChannelBlocked(profile, visited.name, visited.id, visited.handle)) {
    const topicSuffix = visited.topics.slice(0, 2).join(' ');
    return {
      channelQuery: visited.name,
      topicQuery: topicSuffix ? `${visited.name} ${topicSuffix}` : `${visited.name} mới nhất`,
      anchorChannelName: visited.name,
    };
  }

  const topChannel = Object.values(profile.channels)
    .filter((c) => !isChannelBlocked(profile, c.channelName, c.channelId, c.handle))
    .sort((a, b) => b.score - a.score || b.lastInteractedAt - a.lastInteractedAt)[0];

  if (topChannel && topChannel.channelName) {
    const topicSuffix = topChannel.recentTopics.slice(0, 2).join(' ');
    return {
      channelQuery: topChannel.channelName,
      topicQuery: topicSuffix
        ? `${topChannel.channelName} ${topicSuffix}`
        : `${topChannel.channelName} video liên quan`,
      anchorChannelName: topChannel.channelName,
    };
  }

  const unblockedSub = subscriptions.find(
    (s) => !isChannelBlocked(profile, s.name, s.channelId, s.handle)
  );
  if (unblockedSub) {
    return {
      channelQuery: unblockedSub.name,
      topicQuery: `${unblockedSub.name} mới nhất`,
      anchorChannelName: unblockedSub.name,
    };
  }

  const unblockedHist = history.find((h) => !isChannelBlocked(profile, h.author));
  if (unblockedHist) {
    const tokens = extractTopicTokens(unblockedHist.title, 3).join(' ');
    return {
      channelQuery: unblockedHist.author,
      topicQuery: tokens || unblockedHist.author,
      anchorChannelName: unblockedHist.author,
    };
  }

  return {
    channelQuery: null,
    topicQuery: null,
    anchorChannelName: null,
  };
}

/**
 * Builds a clean search query to fetch smart related videos when browsing a specific channel.
 */
export function buildChannelRelatedQuery(
  channelName: string,
  sampleVideoTitles: string[]
): string {
  const topicCounts = new Map<string, number>();
  const channelTokens = new Set(extractTopicTokens(channelName, 6));

  for (const title of sampleVideoTitles.slice(0, 10)) {
    for (const tok of extractTopicTokens(title, 6)) {
      if (channelTokens.has(tok)) continue;
      topicCounts.set(tok, (topicCounts.get(tok) || 0) + 1);
    }
  }

  const topTopics = Array.from(topicCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([tok]) => tok);

  if (topTopics.length >= 2) {
    return `${topTopics.join(' ')} ${channelName}`.trim();
  }
  if (topTopics.length === 1) {
    return `${channelName} ${topTopics[0]}`.trim();
  }
  return `${channelName} tương tự`;
}

/**
 * Filters & ranks related videos shown on a Channel page so it highlights genuinely related
 * creators and complementary videos instead of duplicating videos already shown in the channel's grid.
 */
export function selectSmartChannelRelatedVideos(
  candidates: YTVideoResult[],
  channelName: string,
  existingChannelVideoIds: Set<string>,
  sampleTitles: string[],
  limit = 12,
  profile?: UserInterestProfile
): YTVideoResult[] {
  const targetChannelKey = normalizeChannelKey(channelName);
  const channelTopics = new Set<string>();
  const channelBigrams = new Set<string>();
  for (const t of sampleTitles.slice(0, 10)) {
    for (const tok of extractTopicTokens(t, 6)) {
      channelTopics.add(tok);
    }
    for (const bg of extractSemanticBigrams(t, 4)) {
      channelBigrams.add(bg);
    }
  }

  const scored: { item: YTVideoResult; score: number }[] = [];
  const seen = new Set<string>();

  for (const item of candidates) {
    if (!item?.id || seen.has(item.id) || existingChannelVideoIds.has(item.id)) continue;
    if (profile && isVideoHiddenByFeedback(profile, item)) continue;
    seen.add(item.id);

    const itemKey = normalizeChannelKey(item.author || '');
    const isDifferentCreator = itemKey !== targetChannelKey;
    const tokens = extractTopicTokens(item.title, 8);
    const bigrams = extractSemanticBigrams(item.title, 5);
    let overlap = 0;
    for (const tok of tokens) {
      if (channelTopics.has(tok)) overlap += 1;
    }
    let bgOverlap = 0;
    for (const bg of bigrams) {
      if (channelBigrams.has(bg)) bgOverlap += 1;
    }

    let score = overlap * 10 + bgOverlap * 16;
    if (isDifferentCreator) score += 14;
    score += computeFreshnessBonus(item.uploadedDate, item.isLive) * 0.5;
    if (item.views && item.views > 0) {
      score += Math.min(10, Math.log10(item.views + 10) * 1.5);
    }
    scored.push({ item, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.item);
}
