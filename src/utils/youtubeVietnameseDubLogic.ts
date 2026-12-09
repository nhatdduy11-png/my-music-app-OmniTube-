import type { Lang } from '../i18n';
import type { YTVideoResult } from './youtubeHiFiLogic';
import { isLowValueOrNewsNoise, normalizeChannelKey } from './youtubeRecommendationEngine';

export type VietnameseDubKind = 'explicit_dub' | 'official_mla';

export interface VietnameseDubInfo {
  kind: VietnameseDubKind;
  /** Short editorial label for UI badges */
  labelVi: string;
  labelEn: string;
  /** Subtle tooltip / detail explaining the Vietnamese audio track */
  hintVi: string;
  hintEn: string;
  /** Matched creator name if from a known international MLA creator */
  creatorMatch?: string;
}

export interface VietnameseDubSearchBucket {
  id: string;
  query: string;
  uploadDate: 'any' | 'month' | 'year';
  sortBy: 'relevance' | 'views';
}

export interface YouTubePlayerLocaleParams {
  hl: 'vi' | 'en';
  cc_lang_pref: 'vi' | 'en';
}

/**
 * Curated registry of major international YouTube channels that officially ship
 * Multi-Language Audio (MLA) Vietnamese dubbing tracks on YouTube, plus their
 * official Vietnamese dubbed sister channels.
 */
export const OFFICIAL_VIETNAMESE_MLA_CHANNELS: readonly string[] = [
  'mrbeast',
  'mrbeast gaming',
  'mrbeast 2',
  'mrbeast2',
  'beast philanthropy',
  'beast reacts',
  'mrbeast tiếng việt',
  'mrbeast tieng viet',
  'mrbeast gaming tiếng việt',
  'mrbeast gaming tieng viet',
  'beast reacts tiếng việt',
  'beast reacts tieng viet',
  'mark rober',
  'mark rober tiếng việt',
  'mark rober tieng viet',
  'kurzgesagt',
  'kurzgesagt – in a nutshell',
  'kurzgesagt - in a nutshell',
  'veritasium',
  'dude perfect',
  'stokes twins',
  'ryan trahan',
  'nick digiovanni',
  'alan chikin chow',
  'ben azelart',
  'topper guild',
  'zach king',
  'preston',
  'unspeakable',
  'fede vigevani',
  'a4',
  'vlad and niki',
  'like nastya',
  'national geographic',
  'discovery',
  'bbc earth',
  'ted-ed',
  'bright side',
  '5-minute crafts',
  'so yummy',
  'how ridiculous',
  'airrack',
  'lexi rivera',
  'brent rivera',
  'jordan matter',
  'zhong',
  'ishowspeed',
  'kyle hill',
  'real engineering',
  'wendover productions',
  'smartereveryday',
  'vsauce',
  'nas daily',
  'drew binsky',
  'yes theory',
  'outdoor boys',
  'coryxkenshin',
  'shroud',
];

const NORMALIZED_MLA_SET = new Set(
  OFFICIAL_VIETNAMESE_MLA_CHANNELS.map((name) => normalizeChannelKey(name))
);

/**
 * Explicit markers indicating a video is dubbed / narrated in Vietnamese.
 */
const EXPLICIT_VIETNAMESE_DUB_REGEX =
  /(thuyết\s*minh|thuyet\s*minh|lồng\s*tiếng|long\s*tieng|tiếng\s*việt|tieng\s*viet|bản\s*lồng\s*tiếng|dub\s*việt|viet\s*dub|vn\s*dub|lồng\s*tiếng\s*việt|thuyết\s*minh\s*việt)/i;

/**
 * Indicators that a channel or title refers to international/foreign creators,
 * documentaries, challenges, or global cinema (rather than purely domestic local clips).
 */
const FOREIGN_CONTEXT_REGEX =
  /(mr\s*beast|mrbeast|mark\s*rober|dude\s*perfect|kurzgesagt|veritasium|stokes\s*twins|ryan\s*trahan|nick\s*digiovanni|alan\s*chikin|zach\s*king|national\s*geographic|nat\s*geo|discovery|bbc\s*earth|hollywood|mỹ|anh\s*quốc|nhật\s*bản|hàn\s*quốc|trung\s*quốc|châu\s*âu|nước\s*ngoài|quốc\s*tế|thế\s*giới|vũ\s*trụ|nasa|spacex|phim\s*lẻ|phim\s*hành\s*động|phim\s*khoa\s*học|phim\s*tài\s*liệu|thử\s*thách|sinh\s*tồn|\$\d|100\s*ngày|7\s*ngày|24\s*giờ|tỷ\s*phú|triệu\s*đô)/i;

/**
 * Detect whether a video is a foreign/international video with Vietnamese dubbing
 * or official YouTube Multi-Language Audio (MLA) Vietnamese track support.
 */
export function detectVietnameseDubInfo(video: {
  title?: string;
  author?: string;
  authorHandle?: string;
}): VietnameseDubInfo | null {
  const title = String(video.title || '').trim();
  const author = String(video.author || '').trim();
  const handle = String(video.authorHandle || '').trim();
  const combined = `${title} ${author} ${handle}`;

  const normAuthor = normalizeChannelKey(author);
  const normHandle = normalizeChannelKey(handle);

  const isExplicitDub = EXPLICIT_VIETNAMESE_DUB_REGEX.test(combined);
  const isOfficialMla =
    (normAuthor.length > 0 && NORMALIZED_MLA_SET.has(normAuthor)) ||
    (normHandle.length > 0 && NORMALIZED_MLA_SET.has(normHandle)) ||
    /\bmr\s*beast\b/i.test(author) ||
    /\bmark\s*rober\b/i.test(author) ||
    /\bkurzgesagt\b/i.test(author) ||
    /\bdude\s*perfect\b/i.test(author) ||
    /\bstokes\s*twins\b/i.test(author) ||
    /\bveritasium\b/i.test(author) ||
    /\bryan\s*trahan\b/i.test(author);

  if (isExplicitDub) {
    // Distinguish explicit "Lồng tiếng" vs "Thuyết minh" for crisp, accurate labeling
    const isVoiceActed = /(lồng\s*tiếng|long\s*tieng|tiếng\s*việt|tieng\s*viet|viet\s*dub|vn\s*dub)/i.test(
      combined
    );
    const isNarration = /(thuyết\s*minh|thuyet\s*minh)/i.test(combined);
    const useNarrationLabel = isNarration && !/\bmr\s*beast\b/i.test(combined);

    return {
      kind: 'explicit_dub',
      labelVi: useNarrationLabel ? 'Thuyết minh VI' : isVoiceActed ? 'Lồng tiếng VI' : 'Thuyết minh VI',
      labelEn: useNarrationLabel ? 'VN Voiceover' : isVoiceActed ? 'VN Dubbed' : 'VN Voiceover',
      hintVi: 'Video quốc tế có bản thuyết minh / lồng tiếng Việt trực tiếp',
      hintEn: 'International video with Vietnamese dubbing / voiceover',
      creatorMatch: isOfficialMla ? author || undefined : undefined,
    };
  }

  if (isOfficialMla) {
    return {
      kind: 'official_mla',
      labelVi: 'Thuyết minh VI',
      labelEn: 'VN Audio Track',
      hintVi: 'Kênh quốc tế hỗ trợ thuyết minh tiếng Việt tự động trên YouTube (Multi-Language Audio)',
      hintEn: 'International channel with official YouTube Vietnamese Multi-Language Audio',
      creatorMatch: author || undefined,
    };
  }

  return null;
}

/**
 * Checks if a video looks like an international/foreign video (either official MLA creator
 * or foreign context + explicit Vietnamese dub/narration).
 */
export function isForeignVietnameseDubCandidate(video: {
  title?: string;
  author?: string;
  authorHandle?: string;
}): boolean {
  const info = detectVietnameseDubInfo(video);
  if (!info) return false;
  if (info.kind === 'official_mla' || info.creatorMatch) return true;
  const combined = `${video.title || ''} ${video.author || ''}`;
  return FOREIGN_CONTEXT_REGEX.test(combined) || EXPLICIT_VIETNAMESE_DUB_REGEX.test(combined);
}

/**
 * Rotating high-yield YouTube search query pools dedicated to international videos
 * with Vietnamese dubbing / voiceover (MrBeast Tiếng Việt, Mark Rober, Kurzgesagt,
 * Dude Perfect, National Geographic / Discovery documentaries, global challenges & cinema).
 */
const VN_DUB_QUERY_SETS: readonly (readonly VietnameseDubSearchBucket[])[] = [
  [
    {
      id: 'mrbeast-vi',
      query: 'MrBeast Tiếng Việt lồng tiếng thử thách',
      uploadDate: 'any',
      sortBy: 'relevance',
    },
    {
      id: 'global-creators-vi',
      query: 'Mark Rober Dude Perfect Stokes Twins thuyết minh tiếng Việt',
      uploadDate: 'any',
      sortBy: 'relevance',
    },
    {
      id: 'science-doc-vi',
      query: 'National Geographic Discovery khoa học vũ trụ thuyết minh tiếng Việt',
      uploadDate: 'year',
      sortBy: 'relevance',
    },
    {
      id: 'foreign-challenge-vi',
      query: 'MrBeast Gaming Beast Reacts Tiếng Việt',
      uploadDate: 'any',
      sortBy: 'relevance',
    },
  ],
  [
    {
      id: 'mrbeast-official-mla',
      query: 'MrBeast $1 vs $1000000 survived challenge official',
      uploadDate: 'year',
      sortBy: 'relevance',
    },
    {
      id: 'kurzgesagt-veritasium-vi',
      query: 'Kurzgesagt Veritasium thuyết minh tiếng Việt khoa học',
      uploadDate: 'any',
      sortBy: 'relevance',
    },
    {
      id: 'bbc-earth-doc-vi',
      query: 'BBC Earth khám phá thiên nhiên động vật hoang dã thuyết minh tiếng Việt',
      uploadDate: 'year',
      sortBy: 'relevance',
    },
    {
      id: 'survival-foreign-vi',
      query: 'Thử thách sinh tồn nước ngoài lồng tiếng tiếng Việt',
      uploadDate: 'year',
      sortBy: 'relevance',
    },
  ],
  [
    {
      id: 'mrbeast-vi-2',
      query: 'MrBeast Tiếng Việt tập mới nhất sinh tồn',
      uploadDate: 'year',
      sortBy: 'relevance',
    },
    {
      id: 'ryan-alan-nick-vi',
      query: 'Ryan Trahan Mark Rober Nick DiGiovanni tiếng Việt lồng tiếng',
      uploadDate: 'any',
      sortBy: 'relevance',
    },
    {
      id: 'space-history-doc-vi',
      query: 'Phim tài liệu khám phá thế giới bí ẩn lịch sử thuyết minh tiếng Việt',
      uploadDate: 'year',
      sortBy: 'relevance',
    },
    {
      id: 'foreign-movie-dub-vi',
      query: 'Phim hành động khoa học viễn tưởng nước ngoài thuyết minh tiếng Việt full',
      uploadDate: 'year',
      sortBy: 'relevance',
    },
  ],
];

/**
 * Returns a balanced set of search queries for the "Quốc tế thuyết minh" category
 * and the Home feed shelf, rotating cleanly across refresh seeds.
 */
export function buildVietnameseDubCategoryQueries(
  seed = 0,
  bucketCount = 4
): VietnameseDubSearchBucket[] {
  const safeSeed = Math.abs(Math.floor(seed)) % VN_DUB_QUERY_SETS.length;
  const chosen = VN_DUB_QUERY_SETS[safeSeed];
  return chosen.slice(0, Math.max(1, Math.min(bucketCount, chosen.length)));
}

/**
 * Ranks and deduplicates fetched videos for the "Quốc tế thuyết minh" feed/shelf:
 * - Drops news broadcasts, 24/7 spam, and Shorts (<65s non-live)
 * - Boosts verified Vietnamese-dubbed foreign videos (explicit dub & official MLA channels)
 * - Boosts MrBeast & flagship international creators with strong engagement
 * - Enforces creator diversity (max 2 videos per channel in the top 10, max 3 overall)
 */
export function rankVietnameseDubVideos(
  candidates: readonly YTVideoResult[],
  options?: {
    limit?: number;
    maxPerChannel?: number;
    seed?: number;
  }
): YTVideoResult[] {
  const limit = options?.limit ?? 24;
  const maxPerChannel = options?.maxPerChannel ?? 3;
  const seed = Math.abs(Math.floor(options?.seed ?? 0));

  const seenIds = new Set<string>();
  const scored: { video: YTVideoResult; score: number; channelKey: string; isVerifiedDub: boolean }[] = [];

  for (let i = 0; i < candidates.length; i++) {
    const v = candidates[i];
    if (!v || !v.id || seenIds.has(v.id)) continue;
    seenIds.add(v.id);

    // Filter out news bulletins, 24/7 junk, and ultra-short vertical clips
    if (isLowValueOrNewsNoise({ title: v.title, author: v.author }, false)) continue;
    if (!v.isLive && v.duration > 0 && v.duration < 65) continue;

    const dubInfo = detectVietnameseDubInfo(v);
    const combined = `${v.title || ''} ${v.author || ''}`;
    let score = 10;

    if (dubInfo) {
      // Strong boost for verified explicit VN dubs and official MLA foreign creators
      score += dubInfo.kind === 'explicit_dub' ? 62 : 54;
      if (dubInfo.creatorMatch) {
        score += 18;
      }
    } else if (FOREIGN_CONTEXT_REGEX.test(combined)) {
      score += 18;
    }

    // Extra boost when a video has BOTH foreign creator/context AND explicit Vietnamese dubbing
    if (dubInfo?.kind === 'explicit_dub' && FOREIGN_CONTEXT_REGEX.test(combined)) {
      score += 22;
    }

    // Quality duration preference: full-length videos (5m - 90m) beat tiny snippets
    if (v.duration >= 300 && v.duration <= 5400) {
      score += 12;
    } else if (v.duration >= 120 && v.duration < 300) {
      score += 5;
    }

    // View count social proof (log-scaled so mega hits rise without completely drowning fresh dubs)
    const views = Number(v.views) || 0;
    if (views > 0) {
      score += Math.min(24, Math.log10(views + 10) * 3.1);
    }

    // Small deterministic rotation tie-breaker on refresh seed
    if (seed > 0) {
      const hash = (v.id.charCodeAt(0) * 31 + v.id.charCodeAt(v.id.length - 1) * 17 + seed * 13) % 11;
      score += (hash - 5) * 1.4;
    }

    scored.push({
      video: v,
      score,
      channelKey: normalizeChannelKey(v.author || v.authorHandle || v.id),
      isVerifiedDub: Boolean(dubInfo),
    });
  }

  scored.sort((a, b) => b.score - a.score);

  const verifiedTier = scored.filter((e) => e.isVerifiedDub);
  const genericTier = scored.filter((e) => !e.isVerifiedDub);

  const result: YTVideoResult[] = [];
  const channelCounts = new Map<string, number>();

  const pushTier = (tier: typeof scored) => {
    const deferred: typeof scored = [];
    for (const entry of tier) {
      if (result.length >= limit) break;
      const count = channelCounts.get(entry.channelKey) || 0;
      const cap = result.length < 8 ? Math.min(2, maxPerChannel) : maxPerChannel;
      if (count >= cap) {
        deferred.push(entry);
        continue;
      }
      channelCounts.set(entry.channelKey, count + 1);
      result.push(entry.video);
    }
    for (const entry of deferred) {
      if (result.length >= limit) break;
      const count = channelCounts.get(entry.channelKey) || 0;
      if (count >= maxPerChannel + 1) continue;
      channelCounts.set(entry.channelKey, count + 1);
      result.push(entry.video);
    }
  };

  pushTier(verifiedTier);
  if (result.length < limit) {
    pushTier(genericTier);
  }

  return result;
}

/**
 * Builds YouTube IFrame playerVars locale parameters so YouTube's official
 * Multi-Language Audio (MLA) feature automatically selects the Vietnamese dubbed
 * audio track on MrBeast, Mark Rober, Kurzgesagt, Veritasium, Dude Perfect, etc.
 */
export function buildYouTubePlayerLocaleParams(lang: Lang): YouTubePlayerLocaleParams {
  const code = lang === 'vi' ? 'vi' : 'en';
  return {
    hl: code,
    cc_lang_pref: code,
  };
}

/**
 * Safely appends `hl` and `cc_lang_pref` to a YouTube embed URL without duplicating keys.
 */
export function appendYouTubeLocaleParams(embedUrl: string, lang: Lang): string {
  const { hl, cc_lang_pref } = buildYouTubePlayerLocaleParams(lang);
  try {
    const parsed = new URL(embedUrl);
    parsed.searchParams.set('hl', hl);
    parsed.searchParams.set('cc_lang_pref', cc_lang_pref);
    return parsed.toString();
  } catch {
    const sep = embedUrl.includes('?') ? '&' : '?';
    return `${embedUrl}${sep}hl=${hl}&cc_lang_pref=${cc_lang_pref}`;
  }
}
