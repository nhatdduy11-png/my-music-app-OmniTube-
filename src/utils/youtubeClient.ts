import {
  extractYouTubeVideoId,
  parsePipedSearchPayload,
  parseYouTubeInnerTubeSearch,
  parseYouTubeSuggestPayload,
  extractYouTubeStatsFromNextPayload,
  extractYouTubeRelatedVideosFromNextPayload,
  extractYouTubeNextMeta,
  extractYouTubeCommentsFromPayload,
  extractYouTubeVideoDetailsFromNextPayload,
  parseYouTubeLiveChatPayload,
  parseDurationTextToSeconds,
  encodeYouTubeSearchParams,
  parseYouTubeChannelBrowsePayload,
  parseYouTubePlaylistItems,
  type YTChannelBrowseResult,
  type YTChannelTabKey,
  type YTChannelTarget,
  type YTSearchFilters,
  type YTVideoResult,
} from './youtubeHiFiLogic';
import { extractSupportedResolutionsFromPlayerPayload } from './videoQualityLogic';

const YOUTUBE_API = 'https://www.youtube.com/youtubei/v1';
const YOUTUBE_MUSIC_API = 'https://music.youtube.com/youtubei/v1';
const PIPED_API_SERVERS = [
  'https://api.piped.private.coffee',
  'https://pipedapi.kavin.rocks',
];
const REQUEST_TIMEOUT_MS = 10_000;
const audioUrlCache = new Map<string, { url: string; expiresAt: number }>();
const audioUrlInflight = new Map<string, Promise<string>>();

export class YouTubeRequestError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'YouTubeRequestError';
    this.code = code;
  }
}

async function fetchJson(url: string, init?: RequestInit): Promise<any> {
  if (!/^https:\/\//i.test(url)) {
    throw new YouTubeRequestError('INVALID_URL', 'YouTube requests must use HTTPS.');
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (!response.ok) {
      throw new YouTubeRequestError(`HTTP_${response.status}`, `Request failed (${response.status}).`);
    }
    return await response.json();
  } catch (error) {
    if (error instanceof YouTubeRequestError) throw error;
    if (controller.signal.aborted) {
      throw new YouTubeRequestError('TIMEOUT', 'Request timed out after 10 seconds.');
    }
    throw new YouTubeRequestError('NETWORK_ERROR', 'Could not connect to YouTube.');
  } finally {
    clearTimeout(timeoutId);
  }
}

function innertubeHeaders(): HeadersInit {
  return { 'Content-Type': 'application/json' };
}

function webContext(clientName = 'WEB', clientVersion = '2.20241118.01.00') {
  return {
    client: { hl: 'vi', gl: 'VN', clientName, clientVersion },
  };
}

function innertubePost(url: string, body: unknown): Promise<any> {
  return fetchJson(url, {
    method: 'POST',
    headers: innertubeHeaders(),
    body: JSON.stringify(body),
  });
}

export async function searchYouTube(
  query: string,
  filters: Partial<YTSearchFilters> = {}
): Promise<{ channels: any[]; items: YTVideoResult[] }> {
  const q = query.trim() || 'Khám phá YouTube Việt Nam';
  try {
    const searchBody: Record<string, unknown> = {
      context: webContext(),
      query: q,
    };
    const encoded = encodeYouTubeSearchParams(filters);
    if (encoded) searchBody.params = encoded;

    const allPayload = await innertubePost(`${YOUTUBE_API}/search?prettyPrint=false`, searchBody);
    let channelPayload: any = null;
    if (!filters.type || filters.type === 'all') {
      try {
        channelPayload = await innertubePost(`${YOUTUBE_API}/search?prettyPrint=false`, {
          context: webContext(),
          query: q,
          params: 'EgIQAg==',
        });
      } catch {
        // The video search remains useful if the optional channel search is unavailable.
      }
    }
    const parsed = parseYouTubeInnerTubeSearch(allPayload, channelPayload);
    if (parsed.channels.length || parsed.videos.length) {
      return { channels: parsed.channels, items: parsed.videos };
    }
    throw new YouTubeRequestError('EMPTY_RESULTS', 'YouTube returned no search results.');
  } catch (innerTubeError) {
    const fallbackErrors: string[] = [];
    for (const server of PIPED_API_SERVERS) {
      try {
        const url = `${server}/search?q=${encodeURIComponent(q)}&filter=${encodeURIComponent(
          filters.type === 'channel' ? 'channels' : filters.type === 'playlist' ? 'playlists' : 'videos'
        )}`;
        const payload = await fetchJson(url);
        const parsed = parsePipedSearchPayload(Array.isArray(payload?.items) ? payload.items : []);
        if (parsed.channels.length || parsed.videos.length) {
          return { channels: parsed.channels, items: parsed.videos };
        }
        fallbackErrors.push('EMPTY_RESULTS');
      } catch (error) {
        fallbackErrors.push(getYouTubeErrorCode(error));
      }
    }
    const cause = getYouTubeErrorCode(innerTubeError);
    throw new YouTubeRequestError(
      cause === 'EMPTY_RESULTS' ? fallbackErrors[0] || cause : cause,
      'Could not load YouTube search results.'
    );
  }
}

function textFromRuns(node: any): string {
  if (typeof node?.simpleText === 'string') return node.simpleText.trim();
  return Array.isArray(node?.runs)
    ? node.runs.map((run: any) => String(run?.text || '')).join('').trim()
    : '';
}

function readMusicTracks(payload: any, limit = 24): YTVideoResult[] {
  const tracks: YTVideoResult[] = [];
  const seen = new Set<string>();
  const walk = (node: any, depth = 0, inheritedArtist = '') => {
    if (!node || typeof node !== 'object' || depth > 24 || tracks.length >= limit) return;
    let artistFromCard = inheritedArtist;
    const card = node.musicCardShelfRenderer;
    if (card) artistFromCard = textFromRuns(card.title) || artistFromCard;

    const item = node.musicResponsiveListItemRenderer;
    if (item) {
      const videoId =
        item.playlistItemData?.videoId ||
        item.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer
          ?.playNavigationEndpoint?.watchEndpoint?.videoId ||
        item.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]
          ?.navigationEndpoint?.watchEndpoint?.videoId;
      if (typeof videoId === 'string' && /^[A-Za-z0-9_-]{11}$/.test(videoId) && !seen.has(videoId)) {
        const title = textFromRuns(
          item.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text
        );
        const meta = (item.flexColumns || []).slice(1).flatMap(
          (column: any) => column?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []
        );
        const values = meta.map((run: any) => String(run?.text || '').trim()).filter(Boolean);
        const artist =
          values.find((value: string) => value && value !== '•' && value !== '·') || artistFromCard;
        const durationText = values.find((value: string) => /^\d+:\d{2}(:\d{2})?$/.test(value));
        const thumbnails = item.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
        const image = thumbnails[thumbnails.length - 1]?.url;
        if (title) {
          seen.add(videoId);
          tracks.push({
            id: videoId,
            title,
            author: artist || 'YouTube Music',
            cover: image || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            url: `https://music.youtube.com/watch?v=${videoId}`,
            duration: durationText ? parseDurationTextToSeconds(durationText) : 0,
            views: 0,
          });
        }
      }
    }

    for (const child of Array.isArray(node) ? node : Object.values(node)) {
      if (child && typeof child === 'object') walk(child, depth + 1, artistFromCard);
    }
  };
  walk(payload);
  return tracks;
}

export async function searchYouTubeMusic(query: string): Promise<YTVideoResult[]> {
  const q = query.trim().slice(0, 120);
  if (!q) return [];
  try {
    const payload = await innertubePost(`${YOUTUBE_MUSIC_API}/search?prettyPrint=false`, {
      context: webContext('WEB_REMIX', '1.20250115.01.00'),
      query: q,
    });
    const tracks = readMusicTracks(payload);
    if (tracks.length) return tracks;
    throw new YouTubeRequestError('EMPTY_RESULTS', 'YouTube Music returned no tracks.');
  } catch (innerTubeError) {
    const pipedErrors: string[] = [];
    for (const server of PIPED_API_SERVERS) {
      try {
        const payload = await fetchJson(
          `${server}/search?q=${encodeURIComponent(q)}&filter=music_songs`
        );
        const parsed = parsePipedSearchPayload(Array.isArray(payload?.items) ? payload.items : []);
        if (parsed.videos.length) return parsed.videos;
        pipedErrors.push('EMPTY_RESULTS');
      } catch (error) {
        pipedErrors.push(getYouTubeErrorCode(error));
      }
    }
    throw new YouTubeRequestError(
      getYouTubeErrorCode(innerTubeError) === 'EMPTY_RESULTS'
        ? pipedErrors[0] || 'EMPTY_RESULTS'
        : getYouTubeErrorCode(innerTubeError),
      'Could not load YouTube Music.'
    );
  }
}

export async function getYouTubeMusicCharts(): Promise<{
  trendingTracks: YTVideoResult[];
  newReleases: YTVideoResult[];
}> {
  const browse = async (browseId: string) =>
    innertubePost(`${YOUTUBE_MUSIC_API}/browse?prettyPrint=false`, {
      context: webContext('WEB_REMIX', '1.20250115.01.00'),
      browseId,
    });
  const [charts, home, explore] = await Promise.allSettled([
    browse('FEmusic_charts'),
    browse('FEmusic_home'),
    browse('FEmusic_explore'),
  ]);
  const chartTracks = charts.status === 'fulfilled' ? readMusicTracks(charts.value, 24) : [];
  const homeTracks = home.status === 'fulfilled' ? readMusicTracks(home.value, 24) : [];
  const exploreTracks = explore.status === 'fulfilled' ? readMusicTracks(explore.value, 28) : [];
  const trendingTracks =
    chartTracks.length >= 6
      ? chartTracks
      : [...chartTracks, ...homeTracks, ...exploreTracks].slice(0, 24);
  const newReleases = exploreTracks.length ? exploreTracks : homeTracks;
  if (!trendingTracks.length && !newReleases.length) {
    const failed = [charts, home, explore].find((result) => result.status === 'rejected');
    throw new YouTubeRequestError(
      failed?.status === 'rejected' ? getYouTubeErrorCode(failed.reason) : 'EMPTY_RESULTS',
      'Could not load YouTube Music charts.'
    );
  }
  return { trendingTracks, newReleases };
}

async function resolveYouTubeAudioStreamUrl(videoId: string): Promise<string> {
  const id = extractYouTubeVideoId(videoId);
  if (!id) throw new YouTubeRequestError('INVALID_VIDEO_ID', 'Invalid YouTube video ID.');
  try {
    const payload = await innertubePost(`${YOUTUBE_API}/player?prettyPrint=false`, {
      context: webContext(),
      videoId: id,
      contentCheckOk: true,
      racyCheckOk: true,
    });
    const formats = [
      ...(payload?.streamingData?.adaptiveFormats || []),
      ...(payload?.streamingData?.formats || []),
    ];
    const audio = formats.find(
      (format: any) =>
        String(format.mimeType || '').startsWith('audio/') &&
        typeof format.url === 'string' &&
        format.url.startsWith('https://')
    );
    if (audio?.url) return audio.url;
    throw new YouTubeRequestError(
      String(payload?.playabilityStatus?.status || 'NO_AUDIO_STREAM'),
      'YouTube did not provide a direct audio stream.'
    );
  } catch (innerTubeError) {
    const errors: string[] = [];
    for (const server of PIPED_API_SERVERS) {
      try {
        const payload = await fetchJson(`${server}/streams/${encodeURIComponent(id)}`);
        const stream = (payload?.audioStreams || [])
          .filter((item: any) => typeof item?.url === 'string' && item.url.startsWith('https://'))
          .sort((a: any, b: any) => Number(b?.bitrate || 0) - Number(a?.bitrate || 0))[0];
        if (stream?.url) return stream.url;
        errors.push('NO_AUDIO_STREAM');
      } catch (error) {
        errors.push(getYouTubeErrorCode(error));
      }
    }
    const code = getYouTubeErrorCode(innerTubeError);
    throw new YouTubeRequestError(code === 'NO_AUDIO_STREAM' ? errors[0] || code : code, 'Could not resolve audio stream.');
  }
}

export async function getYouTubeAudioStreamUrl(videoId: string): Promise<string> {
  const id = extractYouTubeVideoId(videoId);
  if (!id) throw new YouTubeRequestError('INVALID_VIDEO_ID', 'Invalid YouTube video ID.');
  const cached = audioUrlCache.get(id);
  if (cached && cached.expiresAt > Date.now()) return cached.url;

  let inflight = audioUrlInflight.get(id);
  if (!inflight) {
    inflight = resolveYouTubeAudioStreamUrl(id);
    audioUrlInflight.set(id, inflight);
  }
  try {
    const url = await inflight;
    audioUrlCache.set(id, { url, expiresAt: Date.now() + 10 * 60 * 1000 });
    return url;
  } finally {
    audioUrlInflight.delete(id);
  }
}

export async function getYouTubeSuggestions(query: string): Promise<string[]> {
  const url = `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=vi&gl=VN&q=${encodeURIComponent(query)}`;
  return parseYouTubeSuggestPayload(await fetchJson(url));
}

const CHANNEL_TAB_PARAMS: Record<YTChannelTabKey, string> = {
  home: '',
  videos: 'EgZ2aWRlb3PyBgQKAjoA',
  shorts: 'EgZzaG9ydHPyBgUKA5oBAA%3D%3D',
  streams: 'EgdzdHJlYW1z8gYECgJ6AA%3D%3D',
  playlists: 'EglwbGF5bGlzdHPyBgoKCEIGCgIQaCIA',
  posts: 'EgVwb3N0c_IGBAoCSgA%3D',
};

export async function getYouTubeChannel(
  target: Partial<YTChannelTarget> & { name?: string },
  tab: YTChannelTabKey = 'home',
  params?: string
): Promise<YTChannelBrowseResult> {
  const searchTerm = String(target.handle || target.name || target.id || '').trim();
  let browseId = String(target.id || '').startsWith('UC') ? String(target.id) : '';
  if (!browseId && target.handle) {
    try {
      const handle = target.handle.startsWith('@') ? target.handle : `@${target.handle}`;
      const resolved = await innertubePost(`${YOUTUBE_API}/navigation/resolve_url?prettyPrint=false`, {
        context: webContext(),
        url: `https://www.youtube.com/${encodeURI(handle)}`,
      });
      browseId = String(resolved?.endpoint?.browseEndpoint?.browseId || '');
    } catch {
      // Fall through to channel search for handles that cannot be resolved.
    }
  }
  if (!browseId) {
    const matches = await searchYouTube(searchTerm, { type: 'channel' });
    const exact = matches.channels.find(
      (channel: any) =>
        channel.id?.startsWith('UC') &&
        (channel.name?.toLowerCase() === searchTerm.toLowerCase() ||
          channel.handle?.toLowerCase() === searchTerm.toLowerCase())
    );
    browseId = String(
      exact?.id || matches.channels.find((channel: any) => channel.id?.startsWith('UC'))?.id || ''
    );
  }
  if (!browseId) throw new YouTubeRequestError('CHANNEL_NOT_FOUND', 'YouTube channel was not found.');

  const browsePayload = await innertubePost(`${YOUTUBE_API}/browse?prettyPrint=false`, {
    context: webContext(),
    browseId,
    ...(params || CHANNEL_TAB_PARAMS[tab] ? { params: params || CHANNEL_TAB_PARAMS[tab] } : {}),
  });
  return parseYouTubeChannelBrowsePayload(browsePayload, {
    ...target,
    id: browseId,
    name: target.name || searchTerm,
  });
}

export async function getYouTubePlaylist(
  playlistId: string,
  firstVideoId = ''
): Promise<ReturnType<typeof parseYouTubePlaylistItems>> {
  const listId = String(playlistId || '').trim();
  if (!listId) throw new YouTubeRequestError('INVALID_PLAYLIST_ID', 'Invalid YouTube playlist ID.');
  if (firstVideoId) {
    try {
      const nextPayload = await innertubePost(`${YOUTUBE_API}/next?prettyPrint=false`, {
        context: webContext(),
        videoId: firstVideoId,
        playlistId: listId,
      });
      const result = parseYouTubePlaylistItems(nextPayload);
      if (result.videos.length) return result;
    } catch {
      // Try the browse endpoint below.
    }
  }
  const browsePayload = await innertubePost(`${YOUTUBE_API}/browse?prettyPrint=false`, {
    context: webContext(),
    browseId: listId.startsWith('VL') ? listId : `VL${listId}`,
  });
  return parseYouTubePlaylistItems(browsePayload);
}

export async function getYouTubeNextPayload(videoId: string, continuation?: string): Promise<any> {
  const id = extractYouTubeVideoId(videoId);
  if (!id && !continuation) {
    throw new YouTubeRequestError('INVALID_VIDEO_ID', 'Invalid YouTube video ID.');
  }
  return innertubePost(`${YOUTUBE_API}/next?prettyPrint=false`, {
    context: webContext(),
    ...(continuation ? { continuation } : { videoId: id }),
  });
}

export async function getYouTubeVideoContext(videoId: string): Promise<{
  relatedVideos: YTVideoResult[];
  likes: number;
  views: number;
  isLive: boolean;
  commentCountText: string;
  hasComments: boolean;
  details: ReturnType<typeof extractYouTubeVideoDetailsFromNextPayload>;
  videoCapabilities: ReturnType<typeof extractSupportedResolutionsFromPlayerPayload> | null;
}> {
  const [payload, playerPayload] = await Promise.all([
    getYouTubeNextPayload(videoId),
    innertubePost(`${YOUTUBE_API}/player?prettyPrint=false`, {
      context: {
        client: {
          hl: 'vi',
          gl: 'VN',
          clientName: 'ANDROID',
          clientVersion: '19.29.37',
          androidSdkVersion: 34,
        },
      },
      videoId: extractYouTubeVideoId(videoId),
    }).catch(() => null),
  ]);
  const capabilities = playerPayload
    ? extractSupportedResolutionsFromPlayerPayload(playerPayload)
    : null;
  const stats = extractYouTubeStatsFromNextPayload(payload);
  const meta = extractYouTubeNextMeta(payload);
  const details = extractYouTubeVideoDetailsFromNextPayload(payload);
  return {
    relatedVideos: extractYouTubeRelatedVideosFromNextPayload(payload),
    likes: stats.likes || details.likes,
    views: stats.views || details.views,
    isLive: meta.isLive,
    commentCountText: meta.commentCountText,
    hasComments: Boolean(meta.commentToken),
    details,
    videoCapabilities: capabilities?.heights.length ? capabilities : null,
  };
}

export async function getYouTubeComments(
  videoId: string,
  sort: 'top' | 'newest' = 'top'
): Promise<{ comments: ReturnType<typeof extractYouTubeCommentsFromPayload>['comments']; commentCountText: string }> {
  const initialPayload = await getYouTubeNextPayload(videoId);
  const { commentToken, commentCountText } = extractYouTubeNextMeta(initialPayload);
  if (!commentToken) return { comments: [], commentCountText };

  const firstPayload = await getYouTubeNextPayload(videoId, commentToken);
  const parsed = extractYouTubeCommentsFromPayload(firstPayload);
  if (sort === 'newest' && parsed.sortTokens.newest) {
    const newestPayload = await getYouTubeNextPayload(videoId, parsed.sortTokens.newest);
    return {
      comments: extractYouTubeCommentsFromPayload(newestPayload).comments,
      commentCountText,
    };
  }
  return { comments: parsed.comments, commentCountText };
}

export async function getYouTubeLiveChat(
  videoId: string,
  options: { continuation?: string; replay?: boolean; offsetMs?: number } = {}
): Promise<ReturnType<typeof parseYouTubeLiveChatPayload> & { available: boolean }> {
  const id = extractYouTubeVideoId(videoId);
  if (!id) throw new YouTubeRequestError('INVALID_VIDEO_ID', 'Invalid YouTube video ID.');
  let replay = Boolean(options.replay);
  let continuation = options.continuation || '';
  if (!continuation) {
    const next = await getYouTubeNextPayload(id);
    const renderer = next?.contents?.twoColumnWatchNextResults?.conversationBar?.liveChatRenderer;
    replay = replay || Boolean(renderer?.isReplay);
    continuation = String(
      renderer?.continuations?.[0]?.reloadContinuationData?.continuation ||
        renderer?.continuations?.[0]?.timedContinuationData?.continuation ||
        ''
    );
    if (!continuation) {
      return {
        messages: [],
        nextContinuation: '',
        timeoutMs: 4500,
        reloadTokens: {},
        isReplay: false,
        available: false,
      };
    }
  }
  const endpoint = replay ? 'get_live_chat_replay' : 'get_live_chat';
  const payload = await innertubePost(`${YOUTUBE_API}/live_chat/${endpoint}?prettyPrint=false`, {
    context: webContext(),
    continuation,
    ...(replay
      ? {
          currentPlayerState: {
            playerOffsetMs: String(Math.max(0, Math.floor(options.offsetMs || 0))),
          },
        }
      : {}),
  });
  const parsed = parseYouTubeLiveChatPayload(payload);
  return {
    ...parsed,
    isReplay: Boolean(replay || parsed.isReplay),
    available: Boolean(parsed.nextContinuation || parsed.messages.length),
  };
}

export function getYouTubeErrorCode(error: unknown): string {
  return error instanceof YouTubeRequestError
    ? error.code
    : error instanceof Error && error.name === 'AbortError'
    ? 'TIMEOUT'
    : 'NETWORK_ERROR';
}
