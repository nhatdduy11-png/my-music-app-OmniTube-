import { CapacitorHttp } from '@capacitor/core';

export type LyricsProviderId =
  | 'lrclib'
  | 'lyricsplus'
  | 'youlyplus'
  | 'simpmusic'
  | 'paxsenix'
  | 'lrc-red'
  | 'youtube-captions'
  | 'youtube-music';

export interface LyricsProvider {
  id: LyricsProviderId;
  label: string;
  enabled: boolean;
}

export interface LyricsResult {
  syncedLyrics: string;
  plainLyrics: string;
  provider: string;
}

export interface LyricsLookup {
  title: string;
  artist: string;
  duration: number;
  videoId?: string;
}

const STORAGE_KEY = 'omni_music_lyrics_providers_v1';
const CACHE_KEY = 'omni_music_lyrics_cache_v1';
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 14;
const PROVIDER_TIMEOUT_MS = 4000;

export const DEFAULT_LYRICS_PROVIDERS: LyricsProvider[] = [
  { id: 'youlyplus', label: 'YouLyPlus', enabled: true },
  { id: 'lyricsplus', label: 'LyricsPlus', enabled: true },
  { id: 'simpmusic', label: 'SimpMusic', enabled: true },
  { id: 'paxsenix', label: 'PaxSenix', enabled: true },
  { id: 'lrc-red', label: 'lrc.red', enabled: true },
  { id: 'lrclib', label: 'LrcLib', enabled: true },
  { id: 'youtube-captions', label: 'YouTube Subtitle', enabled: true },
  { id: 'youtube-music', label: 'YouTube Music', enabled: true },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function isLyricsResult(value: unknown): value is LyricsResult {
  return (
    isRecord(value) &&
    typeof value.syncedLyrics === 'string' &&
    typeof value.plainLyrics === 'string' &&
    typeof value.provider === 'string'
  );
}

const cleanText = (value: string): string =>
  value
    .replace(/\[[^\]]*(?:lời|lyrics?|official|mv|4k|hd)[^\]]*\]/gi, ' ')
    .replace(/\([^)]*(?:official|music video|lyrics?|mv|remix|cover|cùng với|feat\.?)[^)]*\)/gi, ' ')
    .replace(/\b(?:feat(?:uring)?\.?|ft\.?)\s+[^,;|]+/gi, ' ')
    .replace(/\b(?:official\s*(?:music\s*)?video|official\s*audio|lyric\s*video|lyrics?)\b/gi, ' ')
    .replace(/[^\p{L}\p{N}\s']/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function normalizeLyricsQuery(value: string): string {
  return cleanText(value).toLocaleLowerCase().replace(/[\s'-]+/g, ' ').trim();
}

export function normalizeLyricsTitle(value: string): string {
  return cleanText(value);
}

export function loadLyricsProviders(): LyricsProvider[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const stored: unknown = raw ? JSON.parse(raw) : null;
    if (!Array.isArray(stored)) return DEFAULT_LYRICS_PROVIDERS.map((provider) => ({ ...provider }));
    const providers: LyricsProvider[] = [];
    for (const candidate of stored) {
      if (!isRecord(candidate) || typeof candidate.id !== 'string') continue;
      const defaults = DEFAULT_LYRICS_PROVIDERS.find((item) => item.id === candidate.id);
      if (!defaults || providers.some((provider) => provider.id === defaults.id)) continue;
      providers.push({
        ...defaults,
        enabled: typeof candidate.enabled === 'boolean' ? candidate.enabled : defaults.enabled,
      });
    }
    const knownIds = new Set(providers.map((provider) => provider.id));
    return [
      ...providers,
      ...DEFAULT_LYRICS_PROVIDERS.filter((provider) => !knownIds.has(provider.id)).map((provider) => ({
        ...provider,
      })),
    ];
  } catch {
    return DEFAULT_LYRICS_PROVIDERS.map((provider) => ({ ...provider }));
  }
}

export function saveLyricsProviders(providers: LyricsProvider[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(providers));
  } catch (error) {
    console.warn('Unable to save lyrics provider settings', error);
  }
}

function cacheKey(lookup: LyricsLookup, providers: LyricsProvider[]): string {
  const priority = providers.map(({ id, enabled }) => `${id}:${enabled ? 1 : 0}`).join(',');
  return [
    normalizeLyricsQuery(lookup.title),
    normalizeLyricsQuery(lookup.artist),
    Math.round(lookup.duration || 0),
    lookup.videoId || '',
    priority,
  ].join('|');
}

function readCache(key: string): LyricsResult | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const cache: unknown = JSON.parse(raw);
    if (!isRecord(cache)) return null;
    const entry = cache[key];
    if (
      !isRecord(entry) ||
      typeof entry.savedAt !== 'number' ||
      !Number.isFinite(entry.savedAt) ||
      !isLyricsResult(entry.result)
    ) {
      return null;
    }
    return Date.now() - entry.savedAt < CACHE_TTL_MS ? entry.result : null;
  } catch {
    return null;
  }
}

function writeCache(key: string, result: LyricsResult): void {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    const cache: Record<string, { savedAt: number; result: LyricsResult }> = {};
    if (isRecord(parsed)) {
      for (const [cacheKey, candidate] of Object.entries(parsed)) {
        if (
          isRecord(candidate) &&
          typeof candidate.savedAt === 'number' &&
          Number.isFinite(candidate.savedAt) &&
          isLyricsResult(candidate.result)
        ) {
          cache[cacheKey] = { savedAt: candidate.savedAt, result: candidate.result };
        }
      }
    }
    cache[key] = { savedAt: Date.now(), result };
    const entries = Object.entries(cache)
      .sort((a, b) => b[1].savedAt - a[1].savedAt)
      .slice(0, 100);
    localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch (error) {
    console.warn('Unable to cache lyrics', error);
  }
}

async function requestJson(url: string, timeoutMs = PROVIDER_TIMEOUT_MS): Promise<unknown> {
  let timeoutId = 0;
  try {
    const response = await Promise.race([
      CapacitorHttp.get({
        url: url.startsWith('/') ? `${window.location.origin}${url}` : url,
        connectTimeout: timeoutMs,
        readTimeout: timeoutMs,
        responseType: 'json',
        headers: { Accept: 'application/json' },
      }),
      new Promise<never>((_, reject) => {
        timeoutId = window.setTimeout(() => reject(new Error('Lyrics request timed out')), timeoutMs);
      }),
    ]);
    if (response.status < 200 || response.status >= 300) {
      throw new Error(`Lyrics provider returned HTTP ${response.status}`);
    }
    return typeof response.data === 'string' ? JSON.parse(response.data) : response.data;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

async function requestText(url: string, timeoutMs = PROVIDER_TIMEOUT_MS): Promise<string> {
  let timeoutId = 0;
  try {
    const response = await Promise.race([
      CapacitorHttp.get({
        url,
        connectTimeout: timeoutMs,
        readTimeout: timeoutMs,
        responseType: 'text',
      }),
      new Promise<never>((_, reject) => {
        timeoutId = window.setTimeout(() => reject(new Error('Lyrics request timed out')), timeoutMs);
      }),
    ]);
    if (response.status < 200 || response.status >= 300) {
      throw new Error(`Lyrics provider returned HTTP ${response.status}`);
    }
    return String(response.data || '');
  } finally {
    window.clearTimeout(timeoutId);
  }
}

function asResult(data: unknown, provider: string): LyricsResult | null {
  if (!isRecord(data)) return null;
  const row = data as Record<string, unknown>;
  const syncedLyrics =
    typeof row.syncedLyrics === 'string'
      ? row.syncedLyrics
      : typeof row.synced_lyrics === 'string'
        ? row.synced_lyrics
        : typeof row.lrc === 'string'
          ? row.lrc
          : '';
  const plainLyrics =
    typeof row.plainLyrics === 'string'
      ? row.plainLyrics
      : typeof row.plain_lyrics === 'string'
        ? row.plain_lyrics
        : typeof row.lyrics === 'string'
          ? row.lyrics
          : '';
  return syncedLyrics.trim() || plainLyrics.trim()
    ? { syncedLyrics, plainLyrics, provider }
    : null;
}

async function getLrcLibLyrics(lookup: LyricsLookup): Promise<LyricsResult | null> {
  const title = normalizeLyricsTitle(lookup.title);
  const artist = normalizeLyricsTitle(lookup.artist);
  const duration = Math.round(lookup.duration);
  const getUrl = new URL('https://lrclib.net/api/get');
  getUrl.search = new URLSearchParams({
    track_name: title,
    artist_name: artist,
    ...(duration > 0 ? { duration: String(duration) } : {}),
  }).toString();

  try {
    const result = asResult(await requestJson(getUrl.toString()), 'LrcLib');
    if (result?.syncedLyrics) return result;
    if (result) return result;
  } catch {
    // Search endpoint below is the intended fallback for LrcLib misses.
  }

  const searchUrl = new URL('https://lrclib.net/api/search');
  searchUrl.searchParams.set('q', `${title} ${artist}`.trim());
  const rows = await requestJson(searchUrl.toString());
  if (!Array.isArray(rows)) return null;
  const expectedTitle = normalizeLyricsQuery(title);
  const expectedArtist = normalizeLyricsQuery(artist);
  const candidates = rows
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object')
    .map((row) => {
      const titleMatch = normalizeLyricsQuery(String(row.trackName || ''));
      const artistMatch = normalizeLyricsQuery(String(row.artistName || ''));
      const candidateDuration = Number(row.duration || 0);
      const score =
        (titleMatch === expectedTitle ? 4 : titleMatch.includes(expectedTitle) ? 2 : 0) +
        (artistMatch === expectedArtist ? 4 : artistMatch.includes(expectedArtist) ? 2 : 0) +
        (duration && candidateDuration && Math.abs(duration - candidateDuration) <= 3 ? 1 : 0);
      return { result: asResult(row, 'LrcLib'), score };
    })
    .filter((candidate): candidate is { result: LyricsResult; score: number } =>
      candidate.result !== null && candidate.score >= 4
    )
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(Boolean(b.result.syncedLyrics)) - Number(Boolean(a.result.syncedLyrics))
    );
  return candidates[0]?.result || null;
}

async function getLyricsPlus(lookup: LyricsLookup): Promise<LyricsResult | null> {
  const path = [lookup.title, lookup.artist, String(Math.round(lookup.duration))]
    .map((part) => encodeURIComponent(normalizeLyricsTitle(part)))
    .join('/');
  return asResult(
    await requestJson(`https://lyricsplus.vercel.app/v2/lyrics/${path}`),
    'LyricsPlus'
  );
}

function timedLinesFromArray(lines: unknown, provider: string): LyricsResult | null {
  if (!Array.isArray(lines)) return null;
  const syncedLines: string[] = [];
  const plainLines: string[] = [];
  for (const candidate of lines) {
    if (!candidate || typeof candidate !== 'object') continue;
    const line = candidate as Record<string, unknown>;
    const text = typeof line.text === 'string' ? line.text.trim() : '';
    if (!text) continue;
    plainLines.push(text);
    const usesMillisecondTimestamp = line.time !== undefined;
    const start = Number(line.time ?? line.startTime ?? line.start ?? NaN);
    if (!Number.isFinite(start)) continue;
    const seconds = usesMillisecondTimestamp || start > 10000 ? start / 1000 : start;
    const minutes = Math.floor(seconds / 60);
    const remainder = (seconds % 60).toFixed(2).padStart(5, '0');
    syncedLines.push(`[${String(minutes).padStart(2, '0')}:${remainder}]${text}`);
  }
  if (!plainLines.length) return null;
  return {
    syncedLyrics: syncedLines.join('\n'),
    plainLyrics: plainLines.join('\n'),
    provider,
  };
}

async function getYouLyPlusLyrics(lookup: LyricsLookup): Promise<LyricsResult | null> {
  const url = new URL('https://lyricsplus.binimum.org/v2/lyrics/get');
  url.search = new URLSearchParams({
    title: normalizeLyricsTitle(lookup.title),
    artist: normalizeLyricsTitle(lookup.artist),
    ...(lookup.duration > 0 ? { duration: String(Math.round(lookup.duration)) } : {}),
  }).toString();
  const data = await requestJson(url.toString());
  const result = asResult(data, 'YouLyPlus');
  if (result) return result;
  if (data && typeof data === 'object') {
    return timedLinesFromArray((data as Record<string, unknown>).lyrics, 'YouLyPlus');
  }
  return null;
}

async function getSimpMusicLyrics(lookup: LyricsLookup): Promise<LyricsResult | null> {
  if (!lookup.videoId) return null;
  const url = new URL('https://api-lyrics.simpmusic.org/v1/lyrics/get');
  url.searchParams.set('videoId', lookup.videoId);
  const data = await requestJson(url.toString());
  const result = asResult(data, 'SimpMusic');
  if (result) return result;
  if (data && typeof data === 'object') {
    const row = data as Record<string, unknown>;
    return timedLinesFromArray(row.lines ?? row.lyrics, 'SimpMusic');
  }
  return null;
}

function parseTtmlLyrics(ttml: string): string {
  const document = new DOMParser().parseFromString(ttml, 'application/xml');
  return [...document.querySelectorAll('p')].flatMap((element) => {
    const text = (element.textContent || '').replace(/\s+/g, ' ').trim();
    const begin = element.getAttribute('begin') || '';
    const parts = begin.match(/(?:(\d+):)?(\d{1,2}):(\d{2})(?:\.(\d+))?/);
    if (!text || !parts) return [];
    const hours = Number(parts[1] || 0);
    const minutes = Number(parts[2] || 0) + hours * 60;
    const seconds = Number(parts[3] || 0) + Number(`0.${parts[4] || '0'}`);
    return [`[${String(minutes).padStart(2, '0')}:${seconds.toFixed(2).padStart(5, '0')}]${text}`];
  }).join('\n');
}

async function getLrcRedLyrics(lookup: LyricsLookup): Promise<LyricsResult | null> {
  const searchUrl = new URL('https://lrc.red/api/v1');
  searchUrl.searchParams.set('q', `${normalizeLyricsTitle(lookup.title)} ${normalizeLyricsTitle(lookup.artist)}`);
  const search = await requestJson(searchUrl.toString());
  const rows =
    search && typeof search === 'object' && Array.isArray((search as Record<string, unknown>).results)
      ? ((search as Record<string, unknown>).results as Record<string, unknown>[])
      : [];
  const expectedTitle = normalizeLyricsQuery(lookup.title);
  const expectedArtist = normalizeLyricsQuery(lookup.artist);
  const matched = rows
    .filter((row) => typeof row.lyricsUrl === 'string')
    .map((row) => {
      const title = normalizeLyricsQuery(String(row.track_name || ''));
      const artist = normalizeLyricsQuery(String(row.artist_name || ''));
      const duration = Number(row.duration || 0);
      const score =
        (title === expectedTitle ? 4 : title.includes(expectedTitle) || expectedTitle.includes(title) ? 2 : 0) +
        (artist === expectedArtist ? 4 : artist.includes(expectedArtist) || expectedArtist.includes(artist) ? 2 : 0) +
        (lookup.duration && duration && Math.abs(lookup.duration - duration) <= 3 ? 1 : 0) +
        (String(row.timing_type).toLowerCase() === 'word' ? 1 : 0);
      const lyricsUrl = new URL(String(row.lyricsUrl), 'https://lrc.red');
      return { row, score, lyricsUrl };
    })
    .filter(({ lyricsUrl }) => lyricsUrl.protocol === 'https:' && lyricsUrl.hostname === 'lrc.red')
    .sort((a, b) => b.score - a.score)[0];
  if (!matched || matched.score < 4) return null;
  const ttml = await requestText(matched.lyricsUrl.toString());
  const syncedLyrics = parseTtmlLyrics(ttml);
  return syncedLyrics
    ? { syncedLyrics, plainLyrics: '', provider: 'lrc.red' }
    : null;
}

async function getPaxSenixLyrics(lookup: LyricsLookup): Promise<LyricsResult | null> {
  if (!lookup.videoId) return null;
  const url = new URL('https://lyrics.paxsenix.org/youtube/lyrics');
  url.searchParams.set('id', lookup.videoId);
  const raw = await requestText(url.toString());
  let data: unknown = raw;
  try {
    data = JSON.parse(raw);
  } catch {
    // The lyrics proxy can return LRC as plain text.
  }
  const result = asResult(data, 'PaxSenix');
  if (result) return result;
  if (typeof data === 'string') {
    const syncedLyrics = data.trim();
    return syncedLyrics ? { syncedLyrics, plainLyrics: '', provider: 'PaxSenix' } : null;
  }
  return null;
}

async function getYouTubeCaptionLyrics(videoId: string): Promise<LyricsResult | null> {
  const listUrl = new URL('https://www.youtube.com/api/timedtext');
  listUrl.search = new URLSearchParams({ type: 'list', v: videoId }).toString();
  const listXml = await requestText(listUrl.toString());
  const track = new DOMParser().parseFromString(listXml, 'application/xml').querySelector('track');
  const language = track?.getAttribute('lang_code');
  if (!language) return null;

  const captionUrl = new URL('https://www.youtube.com/api/timedtext');
  captionUrl.search = new URLSearchParams({
    v: videoId,
    lang: language,
    fmt: 'srv3',
  }).toString();
  const captionXml = await requestText(captionUrl.toString());
  const document = new DOMParser().parseFromString(captionXml, 'application/xml');
  const lines = [...document.querySelectorAll('text')].map((node) => {
    const start = Number(node.getAttribute('start') || 0);
    const time = Math.max(0, start);
    const minutes = Math.floor(time / 60);
    const seconds = (time % 60).toFixed(2).padStart(5, '0');
    return `[${String(minutes).padStart(2, '0')}:${seconds}]${node.textContent || ''}`;
  });
  return lines.length > 0
    ? { syncedLyrics: lines.join('\n'), plainLyrics: '', provider: 'YouTube Subtitle' }
    : null;
}

const sourceLookup: Partial<
  Record<LyricsProviderId, (lookup: LyricsLookup) => Promise<LyricsResult | null>>
> = {
  lrclib: getLrcLibLyrics,
  lyricsplus: getLyricsPlus,
  youlyplus: getYouLyPlusLyrics,
  simpmusic: getSimpMusicLyrics,
  paxsenix: getPaxSenixLyrics,
  'lrc-red': getLrcRedLyrics,
  'youtube-captions': (lookup) =>
    lookup.videoId ? getYouTubeCaptionLyrics(lookup.videoId) : Promise.resolve(null),
  'youtube-music': async (lookup) => {
    const params = new URLSearchParams({
      videoId: lookup.videoId || '',
      title: lookup.title,
      artist: lookup.artist,
      duration: String(Math.round(lookup.duration || 0)),
    });
    const data = await requestJson(`/api/media/lyrics?${params.toString()}`);
    const result = asResult(data, 'YouTube Music');
    if (!result) return null;
    const response = data as Record<string, unknown>;
    return {
      ...result,
      provider: typeof response.provider === 'string' ? response.provider : result.provider,
    };
  },
};

export async function fetchLyrics(
  lookup: LyricsLookup,
  providers = loadLyricsProviders()
): Promise<LyricsResult | null> {
  if (
    !lookup ||
    typeof lookup.title !== 'string' ||
    typeof lookup.artist !== 'string' ||
    typeof lookup.duration !== 'number' ||
    !Number.isFinite(lookup.duration)
  ) {
    return null;
  }
  const key = cacheKey(lookup, providers);
  const cached = readCache(key);
  if (cached) return cached;

  let plainFallback: LyricsResult | null = null;
  for (const provider of providers) {
    if (!provider.enabled) continue;
    const fetcher = sourceLookup[provider.id];
    if (!fetcher) continue;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    try {
      const result = await Promise.race([
        fetcher(lookup),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(
            () => reject(new Error('Lyrics provider timed out')),
            PROVIDER_TIMEOUT_MS
          );
        }),
      ]);
      if (!result) continue;
      if (result.syncedLyrics.trim()) {
        writeCache(key, result);
        return result;
      }
      plainFallback ||= result;
    } catch (error) {
      console.warn(`Lyrics provider ${provider.label} failed`, error);
    } finally {
      if (timeoutId !== null) clearTimeout(timeoutId);
    }
  }
  if (plainFallback) writeCache(key, plainFallback);
  return plainFallback;
}

