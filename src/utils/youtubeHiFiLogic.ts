export type YTResolutionQuality = 'auto' | '1080' | '720' | '480' | '360';

export interface YTQualityOption {
  id: YTResolutionQuality;
  ytApiLevel: string;
  label: string;
  badge: string;
  bitrateLabel: string;
}

export const YT_QUALITY_OPTIONS: YTQualityOption[] = [
  { id: 'auto', ytApiLevel: 'default', label: 'Tự động (Auto HD)', badge: 'AUTO', bitrateLabel: 'Tối ưu băng thông YouTube' },
  { id: '1080', ytApiLevel: 'hd1080', label: '1080p Full HD', badge: 'FHD', bitrateLabel: '1920×1080 · Sắc nét chuẩn rạp' },
  { id: '720', ytApiLevel: 'hd720', label: '720p HD', badge: 'HD', bitrateLabel: '1280×720 · Mượt & ổn định' },
  { id: '480', ytApiLevel: 'large', label: '480p Standard', badge: 'SD', bitrateLabel: '854×480 · Cân bằng tốc độ' },
  { id: '360', ytApiLevel: 'medium', label: '360p Tiết kiệm', badge: 'ECO', bitrateLabel: '640×360 · Siêu nhẹ cho 3G/4G' },
];

export type YTSearchUploadDate = 'any' | 'hour' | 'today' | 'week' | 'month' | 'year';
export type YTSearchType = 'all' | 'video' | 'channel' | 'playlist' | 'live';
export type YTSearchDuration = 'any' | 'short' | 'medium' | 'long';
export type YTSearchSortBy = 'relevance' | 'date' | 'views' | 'rating';

export interface YTSearchFilters {
  uploadDate: YTSearchUploadDate;
  type: YTSearchType;
  duration: YTSearchDuration;
  sortBy: YTSearchSortBy;
}

export const DEFAULT_YT_SEARCH_FILTERS: YTSearchFilters = {
  uploadDate: 'any',
  type: 'all',
  duration: 'any',
  sortBy: 'relevance',
};

export function hasActiveSearchFilters(filters: YTSearchFilters): boolean {
  return (
    filters.uploadDate !== 'any' ||
    filters.type !== 'all' ||
    filters.duration !== 'any' ||
    filters.sortBy !== 'relevance'
  );
}

function bytesToBase64(bytes: number[]): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/**
 * Encodes YouTube native SearchFilter protobuf `sp` / `params` string
 * compatible with `https://www.youtube.com/youtubei/v1/search`.
 */
export function encodeYouTubeSearchParams(filters: Partial<YTSearchFilters>): string | undefined {
  const f: YTSearchFilters = { ...DEFAULT_YT_SEARCH_FILTERS, ...filters };
  const outer: number[] = [];

  // Field 1: sortBy (0=relevance, 1=rating, 2=date, 3=views)
  const sortMap: Record<YTSearchSortBy, number> = {
    relevance: 0,
    rating: 1,
    date: 2,
    views: 3,
  };
  const sortCode = sortMap[f.sortBy] || 0;
  if (sortCode > 0) {
    outer.push(0x08, sortCode);
  }

  // Field 2: submessage of filters
  const inner: number[] = [];

  const dateMap: Record<YTSearchUploadDate, number> = {
    any: 0,
    hour: 1,
    today: 2,
    week: 3,
    month: 4,
    year: 5,
  };
  if (dateMap[f.uploadDate] > 0) {
    inner.push(0x08, dateMap[f.uploadDate]);
  }

  const typeMap: Record<YTSearchType, number> = {
    all: 0,
    video: 1,
    channel: 2,
    playlist: 3,
    live: 0,
  };
  if (typeMap[f.type] > 0) {
    inner.push(0x10, typeMap[f.type]);
  }

  const durMap: Record<YTSearchDuration, number> = {
    any: 0,
    short: 1, // < 4 min
    long: 2, // > 20 min
    medium: 3, // 4 - 20 min
  };
  if (durMap[f.duration] > 0) {
    inner.push(0x18, durMap[f.duration]);
  }

  if (f.type === 'live') {
    // Field 8 (live = 1): tag (8 << 3) | 0 = 0x40
    inner.push(0x40, 0x01);
  }

  if (inner.length > 0) {
    outer.push(0x12, inner.length, ...inner);
  }

  if (outer.length === 0) return undefined;
  return bytesToBase64(outer);
}

export function calculateScrubTimeFromClientX(
  clientX: number,
  rectLeft: number,
  rectWidth: number,
  durationSec: number
): number {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return 0;
  if (!Number.isFinite(rectWidth) || rectWidth <= 0) return 0;
  const ratio = Math.max(0, Math.min(1, (clientX - rectLeft) / rectWidth));
  return ratio * durationSec;
}

export function shouldResyncHiFiAudio(
  ytCurrentSec: number,
  audioCurrentSec: number,
  thresholdSec = 0.38
): boolean {
  if (!Number.isFinite(ytCurrentSec) || !Number.isFinite(audioCurrentSec)) return false;
  return Math.abs(ytCurrentSec - audioCurrentSec) > thresholdSec;
}

export function resolvePlaybackEndedAction(
  loopEnabled: boolean,
  autoplayNextEnabled: boolean,
  hasNextVideo: boolean
): 'loop' | 'next' | 'stop' {
  if (loopEnabled) return 'loop';
  if (autoplayNextEnabled && hasNextVideo) return 'next';
  return 'stop';
}

export function parseYouTubeSuggestPayload(payload: unknown): string[] {
  if (!Array.isArray(payload) || !Array.isArray(payload[1])) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of payload[1]) {
    const text = typeof entry === 'string' ? entry : Array.isArray(entry) ? String(entry[0] || '') : '';
    const clean = text.trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 10) break;
  }
  return out;
}

export interface YTChannelResult {
  id: string;
  name: string;
  handle?: string;
  avatar: string;
  subscribers: number;
  subscriberText?: string;
  videosCount: number;
  verified: boolean;
  description: string;
  url: string;
}

export interface YTVideoResult {
  id: string;
  title: string;
  author: string;
  authorId?: string;
  authorHandle?: string;
  authorAvatar?: string;
  authorVerified?: boolean;
  duration: number;
  cover: string;
  url: string;
  views?: number;
  viewText?: string;
  uploadedDate?: string;
  shortDescription?: string;
  isShort?: boolean;
  isLive?: boolean;
}

export function extractYouTubeVideoId(rawUrlOrPath: string): string {
  const s = String(rawUrlOrPath || '').trim();
  if (!s) return '';
  if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s;
  const m =
    s.match(/[?&]v=([a-zA-Z0-9_-]{11})/) ||
    s.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/) ||
    s.match(/\/(?:embed|shorts|live|v)\/([a-zA-Z0-9_-]{11})/);
  return m ? m[1] : '';
}

export function buildQualityStreamUrl(
  baseStreamUrl: string | undefined,
  videoId: string | undefined,
  quality: YTResolutionQuality
): string {
  const cleanId = extractYouTubeVideoId(videoId || '');
  const safeQ = quality === 'auto' ? '720' : quality;
  if (cleanId) {
    return `/api/media/yt-watch/${cleanId}?type=video&quality=${safeQ}`;
  }
  if (!baseStreamUrl) return '';
  const hasQuery = baseStreamUrl.includes('?');
  if (baseStreamUrl.includes('quality=')) {
    return baseStreamUrl.replace(/quality=\d+/, `quality=${safeQ}`);
  }
  return `${baseStreamUrl}${hasQuery ? '&' : '?'}quality=${safeQ}`;
}

export function clampSeekTime(currentSec: number, deltaSec: number, durationSec: number): number {
  const safeCurrent = Number.isFinite(currentSec) && currentSec >= 0 ? currentSec : 0;
  const safeMax = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
  const target = safeCurrent + deltaSec;
  if (safeMax > 0) {
    return Math.max(0, Math.min(safeMax, target));
  }
  return Math.max(0, target);
}

export function formatPlayerTimecode(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '00:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function parseDurationTextToSeconds(text: string | undefined): number {
  const raw = String(text || '').trim();
  if (!raw) return 0;
  const parts = raw.split(':').map((p) => parseInt(p.replace(/\D/g, ''), 10));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return parts[0] || 0;
}

export function parseViewCountText(text: string | undefined): number {
  const raw = String(text || '').replace(/\u00a0/g, ' ').trim();
  if (!raw) return 0;
  // Match Vietnamese/English shorthand like "1,84 Tr", "1.5M", "15 N", "15 nghìn", "420K", "1,2 T", "1.2B"
  const billionMatch = raw.match(/([\d]+(?:[.,]\d+)?)\s*(?:tỷ|t|b)(?=$|[\s,.;:!?()\-])/i);
  if (billionMatch) {
    const num = parseFloat(billionMatch[1].replace(',', '.'));
    return Number.isFinite(num) ? Math.round(num * 1_000_000_000) : 0;
  }
  const millionMatch = raw.match(/([\d]+(?:[.,]\d+)?)\s*(?:triệu|tr|m)(?=$|[\s,.;:!?()\-])/i);
  if (millionMatch) {
    const num = parseFloat(millionMatch[1].replace(',', '.'));
    return Number.isFinite(num) ? Math.round(num * 1_000_000) : 0;
  }
  const thousandMatch = raw.match(/([\d]+(?:[.,]\d+)?)\s*(?:nghìn|ngàn|n|k)(?=$|[\s,.;:!?()\-])/i);
  if (thousandMatch) {
    const num = parseFloat(thousandMatch[1].replace(',', '.'));
    return Number.isFinite(num) ? Math.round(num * 1_000) : 0;
  }
  const digitsOnly = raw.replace(/[^0-9]/g, '');
  return digitsOnly ? parseInt(digitsOnly, 10) || 0 : 0;
}

export function normalizeYouTubeAvatarUrl(rawUrl: string | undefined): string {
  const u = String(rawUrl || '').trim();
  if (!u) return '';
  const normalized = u.startsWith('//') ? `https:${u}` : u;
  // Upgrade tiny YouTube/Google channel avatars (=s48, =s68, =s88, =s96) to crisp Retina =s176
  if (/^https?:\/\/(?:yt3\.ggpht\.com|yt3\.googleusercontent\.com|lh3\.googleusercontent\.com)\//i.test(normalized)) {
    return normalized.replace(
      /=s(\d+)(-c-k-c0x00ffffff-no-rj(?:-[a-z0-9-]+)?)/i,
      (_match, sizeStr, suffix) => {
        const size = parseInt(sizeStr, 10);
        return Number.isFinite(size) && size > 0 && size < 160 ? `=s176${suffix}` : `=s${sizeStr}${suffix}`;
      }
    );
  }
  return normalized;
}

export interface YTThumbCandidate {
  url?: string;
  width?: number;
  height?: number;
}

function extractVideoIdFromYtImgUrl(url: string): string | null {
  const m = url.match(/\/vi(?:_webp)?\/([A-Za-z0-9_-]{11})\//);
  return m ? m[1] : null;
}

function normalizeImageProtocol(rawUrl: string | undefined): string {
  const u = String(rawUrl || '').trim();
  if (!u) return '';
  return u.startsWith('//') ? `https:${u}` : u;
}

function pickHighestResEntry(list: unknown): YTThumbCandidate | null {
  if (!Array.isArray(list) || list.length === 0) return null;
  let best: YTThumbCandidate | null = null;
  let bestArea = -1;
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const url = normalizeImageProtocol((item as any).url);
    if (!url) continue;
    const w = Number((item as any).width) || 0;
    const h = Number((item as any).height) || 0;
    const area = w > 0 && h > 0 ? w * h : w > 0 ? w * w : 0;
    if (!best || area >= bestArea) {
      best = { url, width: w, height: h };
      bestArea = area;
    }
  }
  return best;
}

/**
 * Upgrades low-resolution YouTube thumbnail URLs (hqdefault 480x360, mqdefault 320x180, default 120x90,
 * or small sqp-cropped crops) to crisp native 1280x720 16:9 `hq720.jpg` while preserving vertical Shorts
 * (`oar2`/`oardefault`/`frame0`), `maxresdefault.jpg`, and non-ytimg artwork.
 */
export function upgradeYouTubeThumbnailUrl(
  rawUrl: string | undefined,
  videoId?: string,
  options?: { isShort?: boolean; isLive?: boolean }
): string {
  const clean = normalizeImageProtocol(rawUrl);
  const extractedId = extractYouTubeVideoId(videoId || '') || (clean ? extractVideoIdFromYtImgUrl(clean) : null);

  if (!clean) {
    if (!extractedId) return '';
    return options?.isLive
      ? `https://i.ytimg.com/vi/${extractedId}/hq720_live.jpg`
      : `https://i.ytimg.com/vi/${extractedId}/hq720.jpg`;
  }

  // Non-ytimg CDN URLs (e.g. YouTube Music lh3.googleusercontent.com square album art): preserve or upsize small =w/=s
  if (!/i\d?\.ytimg\.com\/vi(?:_webp)?\//i.test(clean)) {
    if (/^https?:\/\/(?:lh3\.googleusercontent\.com|yt3\.ggpht\.com|yt3\.googleusercontent\.com)\//i.test(clean)) {
      return clean.replace(/=w(\d+)-h(\d+)/i, (_m, wStr, hStr) => {
        const w = parseInt(wStr, 10);
        const h = parseInt(hStr, 10);
        if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && w < 544) {
          const scale = Math.ceil(640 / w);
          return `=w${w * scale}-h${h * scale}`;
        }
        return `=w${wStr}-h${hStr}`;
      });
    }
    return clean;
  }

  // Preserve vertical Shorts native portrait covers (oar2, oardefault, frame0)
  if (/\/(?:oar\d*|oardefault|frame0)\.(?:jpg|webp)/i.test(clean)) {
    return clean;
  }

  // Preserve full 1080p/720p clean maxresdefault
  if (/\/maxresdefault(?:_live)?\.(?:jpg|webp)(?:\?.*)?$/i.test(clean)) {
    return extractedId && clean.includes('?sqp=')
      ? `https://i.ytimg.com/vi/${extractedId}/maxresdefault.jpg`
      : clean;
  }

  if (!extractedId) return clean;

  // Live stream thumbnails: upgrade to crisp 720p live frame
  if (options?.isLive || /_live\.(?:jpg|webp)/i.test(clean)) {
    return `https://i.ytimg.com/vi/${extractedId}/hq720_live.jpg`;
  }

  // Preserve explicit sddefault.jpg (640x480) when a parser already determined hq720 doesn't exist
  if (/\/sddefault(?:_live)?\.(?:jpg|webp)(?:\?.*)?$/i.test(clean)) {
    return extractedId && clean.includes('?sqp=')
      ? `https://i.ytimg.com/vi/${extractedId}/sddefault.jpg`
      : clean;
  }

  // Any ytimg low-res or sqp-cropped variant (hqdefault 480x360, mqdefault 320x180, default 120x90,
  // or 360x202/720x404 hq720?sqp=...) -> upgrade to full native 1280x720 16:9 hq720.jpg!
  return `https://i.ytimg.com/vi/${extractedId}/hq720.jpg`;
}

/**
 * Selects the sharpest thumbnail URL from an InnerTube `thumbnails` / `sources` array.
 */
export function pickBestYouTubeThumbnailUrl(
  thumbnails: unknown,
  videoId?: string,
  options?: { preferVertical?: boolean; isLive?: boolean; trustListMaxRes?: boolean }
): string {
  const list = Array.isArray(thumbnails) ? thumbnails : [];
  const extractedId = extractYouTubeVideoId(videoId || '');

  if (options?.preferVertical) {
    // Prefer true vertical Shorts covers (height > width or oar2/oardefault/frame0)
    let bestVertical: YTThumbCandidate | null = null;
    let bestVerticalArea = -1;
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const url = normalizeImageProtocol((item as any).url);
      if (!url) continue;
      const w = Number((item as any).width) || 0;
      const h = Number((item as any).height) || 0;
      const isVertical =
        (h > 0 && w > 0 && h > w) || /\/(?:oar\d*|oardefault|frame0)\.(?:jpg|webp)/i.test(url);
      if (!isVertical) continue;
      const area = w > 0 && h > 0 ? w * h : 0;
      if (!bestVertical || area >= bestVerticalArea) {
        bestVertical = { url, width: w, height: h };
        bestVerticalArea = area;
      }
    }
    if (bestVertical?.url) return bestVertical.url;
  }

  const best = pickHighestResEntry(list);

  // In full `videoRenderer` payloads (Search/Home/Channel), YouTube always lists `hq720` if a 720p thumbnail exists.
  // When only `hqdefault` is listed, pick 640x480 `sddefault.jpg` directly to avoid needless 404s on non-HD uploads.
  if (options?.trustListMaxRes && extractedId && !options?.isLive && list.length > 0) {
    const hasHdEntry = list.some((item: any) => {
      const u = String(item?.url || '').toLowerCase();
      return u.includes('/hq720') || u.includes('/maxresdefault') || Number(item?.width) >= 720;
    });
    if (!hasHdEntry && best?.url && /i\d?\.ytimg\.com\/vi(?:_webp)?\//i.test(best.url)) {
      return `https://i.ytimg.com/vi/${extractedId}/sddefault.jpg`;
    }
  }

  return upgradeYouTubeThumbnailUrl(best?.url, extractedId || videoId, {
    isShort: options?.preferVertical,
    isLive: options?.isLive,
  });
}

/**
 * Deterministic HD fallback cascade when a thumbnail 404s or returns YouTube's 120x90 grey placeholder.
 * Never degrades to blurry 320x180 `mqdefault.jpg`.
 */
export function getNextYouTubeThumbnailFallback(
  currentSrc: string | undefined,
  videoId?: string
): string | null {
  const src = String(currentSrc || '').trim();
  const vid = extractYouTubeVideoId(videoId || '') || extractVideoIdFromYtImgUrl(src);
  if (!vid) return null;

  const lower = src.toLowerCase();
  if (lower.includes('/maxresdefault_live.')) {
    return `https://i.ytimg.com/vi/${vid}/hq720_live.jpg`;
  }
  if (lower.includes('/hq720_live.')) {
    return `https://i.ytimg.com/vi/${vid}/hq720.jpg`;
  }
  if (lower.includes('/maxresdefault.')) {
    return `https://i.ytimg.com/vi/${vid}/hq720.jpg`;
  }
  if (lower.includes('/oar') || lower.includes('/frame0.')) {
    return `https://i.ytimg.com/vi/${vid}/hq720.jpg`;
  }
  if (lower.includes('/hq720.')) {
    return `https://i.ytimg.com/vi/${vid}/sddefault.jpg`;
  }
  if (lower.includes('/sddefault.')) {
    return `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
  }
  if (lower.includes('/hqdefault.')) {
    return null;
  }
  return `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
}

/**
 * Shared DOM `onLoad` guard for YouTube thumbnails:
 * 1) Detects YouTube's 120x90 grey 404 placeholder and advances to the next HD fallback.
 * 2) Marks `data-letterboxed="true"` only when an image actually loaded in 4:3 (e.g. sddefault/hqdefault fallback)
 *    so square/portrait Music cards only crop-zoom 4:3 images while keeping 16:9 HD art crisp at native scale.
 */
export function handleYouTubeThumbLoad(img: HTMLImageElement, videoId?: string): void {
  const w = img.naturalWidth || 0;
  const h = img.naturalHeight || 0;
  if (w > 0 && w <= 120) {
    const next = getNextYouTubeThumbnailFallback(img.currentSrc || img.src, videoId);
    if (next && img.src !== next) {
      img.src = next;
    }
    return;
  }
  if (w > 0 && h > 0) {
    const ratio = w / h;
    img.dataset.letterboxed = ratio >= 1.15 && ratio < 1.55 ? 'true' : 'false';
  }
}

/**
 * Shared DOM `onError` fallback handler for YouTube thumbnails.
 */
export function handleYouTubeThumbError(img: HTMLImageElement, videoId?: string): void {
  const next = getNextYouTubeThumbnailFallback(img.currentSrc || img.src, videoId);
  if (next && img.src !== next) {
    img.src = next;
  }
}

function extractRunsText(node: any): string {
  if (!node) return '';
  if (typeof node.simpleText === 'string') return node.simpleText;
  if (Array.isArray(node.runs)) {
    return node.runs.map((r: any) => r?.text || '').join('');
  }
  return '';
}

function safeDecodeYouTubeHandle(raw: string | undefined): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export function parseYouTubeInnerTubeSearch(
  allPayload: any,
  channelPayload?: any
): {
  channels: YTChannelResult[];
  videos: YTVideoResult[];
} {
  const channels: YTChannelResult[] = [];
  const videos: YTVideoResult[] = [];
  const seenChannels = new Set<string>();
  const seenVideos = new Set<string>();

  const addChannel = (ch: YTChannelResult) => {
    const key = (ch.id || ch.name).toLowerCase();
    if (!key || seenChannels.has(key)) return;
    seenChannels.add(key);
    channels.push(ch);
  };

  const walkNode = (node: any) => {
    if (!node || typeof node !== 'object') return;

    if (node.channelRenderer && node.channelRenderer.channelId) {
      const c = node.channelRenderer;
      const cid = String(c.channelId);
      const name = extractRunsText(c.title) || 'YouTube Channel';
      const thumbs = c.thumbnail?.thumbnails;
      const rawAvatar = Array.isArray(thumbs) && thumbs.length > 0 ? thumbs[thumbs.length - 1]?.url : '';
      const subTextA = extractRunsText(c.videoCountText);
      const subTextB = extractRunsText(c.subscriberCountText);
      const subscriberText =
        subTextA.includes('đăng ký') || subTextA.includes('subscriber')
          ? subTextA
          : subTextB.includes('đăng ký') || subTextB.includes('subscriber')
          ? subTextB
          : subTextA || subTextB;
      const handle = safeDecodeYouTubeHandle(
        subTextB.startsWith('@')
          ? subTextB
          : c.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl?.replace(/^\//, '') || ''
      );
      const verified = Array.isArray(c.ownerBadges)
        ? c.ownerBadges.some((b: any) =>
            String(b?.metadataBadgeRenderer?.style || '').includes('VERIFIED')
          )
        : false;
      const desc = extractRunsText(c.descriptionSnippet);

      addChannel({
        id: cid,
        name,
        handle,
        avatar: normalizeYouTubeAvatarUrl(rawAvatar),
        subscribers: parseViewCountText(subscriberText),
        subscriberText: subscriberText || handle || 'Kênh YouTube',
        videosCount: 0,
        verified,
        description: desc,
        url: `https://www.youtube.com/channel/${cid}`,
      });
    }

    if (node.videoRenderer && node.videoRenderer.videoId) {
      const v = node.videoRenderer;
      const vid = String(v.videoId);
      if (!seenVideos.has(vid)) {
        seenVideos.add(vid);
        const title = extractRunsText(v.title) || 'YouTube Video';
        const ownerRun = v.ownerText?.runs?.[0] || v.longBylineText?.runs?.[0];
        const author = ownerRun?.text || 'YouTube Creator';
        const authorId = ownerRun?.navigationEndpoint?.browseEndpoint?.browseId || '';
        const authorHandle = safeDecodeYouTubeHandle(
          ownerRun?.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl?.replace(/^\//, '') || ''
        );
        const chThumbs =
          v.channelThumbnailSupportedRenderers?.channelThumbnailWithLinkRenderer?.thumbnail
            ?.thumbnails;
        const rawAuthorAvatar =
          Array.isArray(chThumbs) && chThumbs.length > 0 ? chThumbs[chThumbs.length - 1]?.url : '';
        const authorAvatar = normalizeYouTubeAvatarUrl(rawAuthorAvatar);
        const authorVerified = Array.isArray(v.ownerBadges)
          ? v.ownerBadges.some((b: any) =>
              String(b?.metadataBadgeRenderer?.style || '').includes('VERIFIED')
            )
          : false;
        const durText = extractRunsText(v.lengthText);
        const viewText = extractRunsText(v.viewCountText) || extractRunsText(v.shortViewCountText);
        const uploadedDate = extractRunsText(v.publishedTimeText);
        const shortDescription = extractRunsText(
          v.detailedMetadataSnippets?.[0]?.snippetText || v.descriptionSnippet
        );
        const hasLiveBadge = Array.isArray(v.badges)
          ? v.badges.some((b: any) => {
              const style = String(b?.metadataBadgeRenderer?.style || '').toUpperCase();
              const label = String(b?.metadataBadgeRenderer?.label || '').toUpperCase();
              return (
                style.includes('LIVE') ||
                label === 'LIVE' ||
                label === 'TRỰC TIẾP' ||
                label.includes('TRỰC TIẾP')
              );
            })
          : false;
        const hasLiveOverlay = Array.isArray(v.thumbnailOverlays)
          ? v.thumbnailOverlays.some(
              (o: any) =>
                String(o?.thumbnailOverlayTimeStatusRenderer?.style || '').toUpperCase() === 'LIVE'
            )
          : false;
        const lowerViews = viewText.toLowerCase();
        const isLive =
          hasLiveBadge ||
          hasLiveOverlay ||
          (!durText && (lowerViews.includes('đang xem') || lowerViews.includes('watching')));

        videos.push({
          id: vid,
          title,
          author,
          authorId,
          authorHandle,
          authorAvatar,
          authorVerified,
          duration: isLive ? 0 : parseDurationTextToSeconds(durText),
          cover: pickBestYouTubeThumbnailUrl(v.thumbnail?.thumbnails, vid, {
            isLive,
            trustListMaxRes: true,
          }),
          url: `https://www.youtube.com/watch?v=${vid}`,
          views: parseViewCountText(viewText),
          viewText,
          uploadedDate: isLive ? 'TRỰC TIẾP' : uploadedDate,
          shortDescription,
          isLive,
        });
      }
    }

    for (const key of Object.keys(node)) {
      const child = node[key];
      if (child && typeof child === 'object') {
        walkNode(child);
      }
    }
  };

  if (channelPayload) walkNode(channelPayload);
  if (allPayload) walkNode(allPayload);

  // Also synthesize channel cards from unique video creators so every active creator in the results is discoverable
  for (const v of videos) {
    if (v.author && (v.authorId || v.authorAvatar)) {
      addChannel({
        id: v.authorId || v.author,
        name: v.author,
        handle: v.authorHandle || '',
        avatar: v.authorAvatar || '',
        subscribers: 0,
        subscriberText: v.authorHandle || 'Kênh sáng tạo YouTube',
        videosCount: 0,
        verified: Boolean(v.authorVerified),
        description: `Xem các video từ kênh ${v.author}`,
        url: v.authorId
          ? `https://www.youtube.com/channel/${v.authorId}`
          : `https://www.youtube.com/results?search_query=${encodeURIComponent(v.author)}`,
      });
    }
  }

  return {
    channels: channels.slice(0, 16),
    videos: videos.slice(0, 32),
  };
}

export function parsePipedSearchPayload(rawItems: any[]): {
  channels: YTChannelResult[];
  videos: YTVideoResult[];
} {
  const channels: YTChannelResult[] = [];
  const videos: YTVideoResult[] = [];
  if (!Array.isArray(rawItems)) return { channels, videos };

  const seenVideos = new Set<string>();
  const seenChannels = new Set<string>();

  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue;

    if (item.type === 'channel' && (item.name || item.url)) {
      const chKey = String(item.url || item.name);
      if (seenChannels.has(chKey)) continue;
      seenChannels.add(chKey);
      channels.push({
        id: chKey,
        name: String(item.name || 'YouTube Channel'),
        avatar: normalizeYouTubeAvatarUrl(item.thumbnail),
        subscribers: Math.max(0, Number(item.subscribers) || 0),
        videosCount: Math.max(0, Number(item.videos) || 0),
        verified: Boolean(item.verified),
        description: String(item.description || ''),
        url: item.url ? `https://www.youtube.com${item.url}` : '',
      });
      continue;
    }

    if ((item.type === 'stream' || !item.type) && item.url) {
      const vid = extractYouTubeVideoId(String(item.url));
      const key = vid || String(item.url);
      if (seenVideos.has(key)) continue;
      seenVideos.add(key);

      videos.push({
        id: key,
        title: String(item.title || 'YouTube Video'),
        author: String(item.uploaderName || item.author || 'YouTube Creator'),
        authorAvatar: normalizeYouTubeAvatarUrl(item.uploaderAvatar || item.authorAvatar),
        authorVerified: Boolean(item.uploaderVerified ?? item.authorVerified),
        duration: Math.max(0, Number(item.duration) || 0),
        cover: vid
          ? upgradeYouTubeThumbnailUrl(String(item.thumbnail || item.cover || ''), vid)
          : String(item.thumbnail || item.cover || ''),
        url: vid
          ? `https://www.youtube.com/watch?v=${vid}`
          : String(item.url).startsWith('http')
          ? String(item.url)
          : `https://www.youtube.com${item.url}`,
        views: Math.max(0, Number(item.views ?? item.plays) || 0),
        uploadedDate: String(item.uploadedDate || ''),
        shortDescription: String(item.shortDescription || ''),
        isShort: Boolean(item.isShort),
      });
    }
  }

  return {
    channels: channels.slice(0, 16),
    videos: videos.slice(0, 32),
  };
}

export interface MiniPlayerDragEvaluation {
  active: boolean;
  progress: number;
  shouldTrigger: boolean;
  translateX: number;
  translateY: number;
  scale: number;
}

/**
 * Evaluates a downward drag gesture directly on the video stage to shrink into the floating Miniplayer.
 * Rejects horizontal swipes and produces smooth compositor transform values that follow the user's hand.
 */
export function evaluateMinimizeDragGesture(
  deltaY: number,
  deltaX: number,
  thresholdPx = 68
): MiniPlayerDragEvaluation {
  if (!Number.isFinite(deltaY) || !Number.isFinite(deltaX)) {
    return { active: false, progress: 0, shouldTrigger: false, translateX: 0, translateY: 0, scale: 1 };
  }
  const safeThreshold = Math.max(24, thresholdPx);
  const absX = Math.abs(deltaX);
  // Generous diagonal thumb tolerance while keeping horizontal scrub gestures rejected
  const isVerticalDown = deltaY > 10 && deltaY >= absX * 0.72;
  if (!isVerticalDown) {
    return { active: false, progress: 0, shouldTrigger: false, translateX: 0, translateY: 0, scale: 1 };
  }
  const clampedY = Math.min(180, Math.max(0, deltaY));
  const progress = Math.min(1, clampedY / safeThreshold);
  const scale = Number((1 - progress * 0.14).toFixed(3));
  return {
    active: true,
    progress,
    shouldTrigger: deltaY >= safeThreshold,
    translateX: 0,
    translateY: Math.round(clampedY * 0.62),
    scale,
  };
}

/**
 * Evaluates an upward drag gesture on the floating Miniplayer to expand back to full Watch view.
 */
export function evaluateExpandDragGesture(
  deltaY: number,
  deltaX: number,
  thresholdPx = 56
): MiniPlayerDragEvaluation {
  if (!Number.isFinite(deltaY) || !Number.isFinite(deltaX)) {
    return { active: false, progress: 0, shouldTrigger: false, translateX: 0, translateY: 0, scale: 1 };
  }
  const safeThreshold = Math.max(24, thresholdPx);
  const upDistance = -deltaY;
  const absX = Math.abs(deltaX);
  const isVerticalUp = upDistance > 8 && upDistance > absX * 1.15;
  if (!isVerticalUp) {
    return { active: false, progress: 0, shouldTrigger: false, translateX: 0, translateY: 0, scale: 1 };
  }
  const clampedUp = Math.min(120, Math.max(0, upDistance));
  const progress = Math.min(1, clampedUp / safeThreshold);
  return {
    active: true,
    progress,
    shouldTrigger: upDistance >= safeThreshold,
    translateX: 0,
    translateY: -Math.round(clampedUp * 0.55),
    scale: Number((1 + progress * 0.04).toFixed(3)),
  };
}

export interface MiniPlayerPosition {
  x: number;
  y: number;
}

export interface MiniPlayerSafeInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * Default landing insets for the floating YouTube PiP box on initial minimize
 * so it starts neatly in the bottom-right corner above the mobile navigation bar.
 */
export function getMiniPlayerSafeInsets(viewportWidth: number): MiniPlayerSafeInsets {
  const isMobile = viewportWidth < 768;
  return isMobile
    ? { top: 64, right: 10, bottom: 68, left: 10 }
    : { top: 68, right: 20, bottom: 20, left: 20 };
}

/**
 * Minimal edge insets used while free-dragging so the user can move the floating PiP video
 * freely all around the entire screen (top, bottom, left, right, and all 4 corners).
 */
export function getMiniPlayerDragBoundsInsets(): MiniPlayerSafeInsets {
  return { top: 8, right: 8, bottom: 8, left: 8 };
}

/**
 * Clamps a floating PiP card coordinate strictly inside the visible viewport bounds.
 */
export function clampMiniPlayerPosition(
  x: number,
  y: number,
  viewportWidth: number,
  viewportHeight: number,
  cardWidth: number,
  cardHeight: number,
  insets?: MiniPlayerSafeInsets
): MiniPlayerPosition {
  const safe = insets ?? getMiniPlayerDragBoundsInsets();
  const safeX = Number.isFinite(x) ? x : 0;
  const safeY = Number.isFinite(y) ? y : 0;
  const minX = safe.left;
  const maxX = Math.max(minX, viewportWidth - cardWidth - safe.right);
  const minY = safe.top;
  const maxY = Math.max(minY, viewportHeight - cardHeight - safe.bottom);
  return {
    x: Math.round(Math.max(minX, Math.min(maxX, safeX))),
    y: Math.round(Math.max(minY, Math.min(maxY, safeY))),
  };
}

/**
 * Computes the default bottom-right corner landing position for the floating PiP card.
 */
export function getDefaultMiniPlayerPosition(
  viewportWidth: number,
  viewportHeight: number,
  cardWidth: number,
  cardHeight: number,
  insets?: MiniPlayerSafeInsets
): MiniPlayerPosition {
  const safe = insets ?? getMiniPlayerSafeInsets(viewportWidth);
  return clampMiniPlayerPosition(
    viewportWidth - cardWidth - safe.right,
    viewportHeight - cardHeight - safe.bottom,
    viewportWidth,
    viewportHeight,
    cardWidth,
    cardHeight,
    safe
  );
}

/**
 * Projects a smooth, natural inertia glide from fast flick velocity (px/ms)
 * while preserving exact drop placement on slow/deliberate drags (deadzone < 0.28 px/ms).
 */
export function projectMiniPlayerInertia(
  x: number,
  y: number,
  velocityX: number,
  velocityY: number,
  viewportWidth: number,
  viewportHeight: number,
  cardWidth: number,
  cardHeight: number,
  insets?: MiniPlayerSafeInsets
): MiniPlayerPosition {
  const rawVx = Number.isFinite(velocityX) ? velocityX : 0;
  const rawVy = Number.isFinite(velocityY) ? velocityY : 0;
  const speed = Math.hypot(rawVx, rawVy);
  const vx = speed < 0.28 ? 0 : Math.max(-2.0, Math.min(2.0, rawVx));
  const vy = speed < 0.28 ? 0 : Math.max(-2.0, Math.min(2.0, rawVy));
  const glideMs = 80;
  return clampMiniPlayerPosition(
    x + vx * glideMs,
    y + vy * glideMs,
    viewportWidth,
    viewportHeight,
    cardWidth,
    cardHeight,
    insets ?? getMiniPlayerDragBoundsInsets()
  );
}

/**
 * Resolves the exact view to return to when minimizing a video from Watch mode:
 * preserves the user's previous browse view (Search results, Home feed, Library, History, etc.).
 */
export function resolveMinimizeReturnView<T extends string>(
  lastBrowseView: T | null | undefined,
  hasActiveSearch: boolean
): T | 'home' | 'explore' {
  if (lastBrowseView && lastBrowseView !== 'watch') {
    return lastBrowseView;
  }
  return hasActiveSearch ? 'explore' : 'home';
}

/**
 * Extracts real YouTube likes & views from a YouTube InnerTube `/youtubei/v1/next` payload.
 */
export function extractYouTubeStatsFromNextPayload(payload: any): { likes: number; views: number } {
  let likes = 0;
  let views = 0;
  if (!payload || typeof payload !== 'object') return { likes, views };

  const stack: any[] = [payload];
  let safety = 0;
  while (stack.length > 0 && safety < 25000) {
    safety++;
    const cur = stack.pop();
    if (!cur || typeof cur !== 'object') continue;

    if (Array.isArray(cur)) {
      for (let i = cur.length - 1; i >= 0; i--) stack.push(cur[i]);
      continue;
    }

    if (cur.factoidRenderer && typeof cur.factoidRenderer === 'object') {
      const f = cur.factoidRenderer;
      const label = String(f.label?.simpleText || '').toLowerCase();
      const acc = String(f.accessibilityText || '');
      const valText = String(f.value?.simpleText || '');
      if (
        likes === 0 &&
        (label.includes('thích') ||
          label.includes('like') ||
          acc.toLowerCase().includes('lượt thích') ||
          acc.toLowerCase().includes('like'))
      ) {
        const parsed = parseViewCountText(acc) || parseViewCountText(valText);
        if (parsed > 0) likes = parsed;
      }
      if (
        views === 0 &&
        (label.includes('lượt xem') ||
          label.includes('view') ||
          acc.toLowerCase().includes('lượt xem') ||
          acc.toLowerCase().includes('view'))
      ) {
        const parsed = parseViewCountText(valText) || parseViewCountText(acc);
        if (parsed > 0) views = parsed;
      }
    }

    if (cur.viewCountFactoidRenderer?.factoid?.factoidRenderer && views === 0) {
      const vf = cur.viewCountFactoidRenderer.factoid.factoidRenderer;
      const parsed =
        parseViewCountText(vf.value?.simpleText) || parseViewCountText(vf.accessibilityText);
      if (parsed > 0) views = parsed;
    }

    if (cur.iconName === 'LIKE') {
      const acc = String(cur.accessibilityText || '');
      const titleText = String(cur.title || '');
      const parsedAcc = parseViewCountText(acc);
      const parsedTitle = parseViewCountText(titleText);
      const best = Math.max(parsedAcc, parsedTitle);
      if (best > likes) {
        likes = best;
      }
    }

    if (typeof cur.likeCount === 'number' && Number.isFinite(cur.likeCount) && cur.likeCount > likes) {
      likes = Math.floor(cur.likeCount);
    }

    for (const key of Object.keys(cur)) {
      const child = cur[key];
      if (child && typeof child === 'object') {
        stack.push(child);
      }
    }
  }

  return { likes, views };
}

/**
 * Formats a real video like count with immediate +1 visual feedback when toggled.
 * Never fabricates a fake placeholder number when real likes are unavailable.
 */
export function formatRealLikeCount(
  baseLikes: number | undefined,
  isLiked: boolean,
  isVi: boolean
): string {
  const safeBase =
    typeof baseLikes === 'number' && Number.isFinite(baseLikes) && baseLikes > 0
      ? Math.floor(baseLikes)
      : 0;
  if (safeBase === 0) {
    return isLiked ? (isVi ? 'Đã thích' : 'Liked') : isVi ? 'Thích' : 'Like';
  }
  const total = safeBase + (isLiked ? 1 : 0);
  if (total >= 1_000_000) {
    const val = (total / 1_000_000).toFixed(total >= 10_000_000 ? 1 : 2).replace(/\.0+$/, '');
    return isVi ? `${val.replace('.', ',')} Tr` : `${val}M`;
  }
  return total.toLocaleString(isVi ? 'vi-VN' : 'en-US');
}

export interface YTRealComment {
  id: string;
  author: string;
  authorAvatar: string;
  text: string;
  publishedTime: string;
  likeCountText: string;
  likeCount: number;
  replyCount: number;
  isPinned?: boolean;
  isCreator?: boolean;
  isUserOwned?: boolean;
  uid?: string;
  parentId?: string;
  createdAtMs?: number;
  liveSortMs?: number;
}

/**
 * Extracts YouTube's real contextual Up Next / Related Videos from an InnerTube `/youtubei/v1/next` payload.
 * Supports modern `lockupViewModel` (2025/2026 YouTube) and legacy `compactVideoRenderer`, including LIVE detection.
 */
export function extractYouTubeRelatedVideosFromNextPayload(payload: any): YTVideoResult[] {
  const results: YTVideoResult[] = [];
  const seen = new Set<string>();
  const rawList =
    payload?.contents?.twoColumnWatchNextResults?.secondaryResults?.secondaryResults?.results;
  if (!Array.isArray(rawList)) return results;

  for (const entry of rawList) {
    if (!entry || typeof entry !== 'object') continue;

    // 1. Modern YouTube `lockupViewModel`
    if (entry.lockupViewModel) {
      const lm = entry.lockupViewModel;
      const vid = extractYouTubeVideoId(String(lm.contentId || ''));
      if (!vid || seen.has(vid)) continue;
      const title = String(lm.metadata?.lockupMetadataViewModel?.title?.content || '').trim();
      if (!title) continue;

      const metaRows =
        lm.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows || [];
      const rowTexts: string[] = [];
      for (const row of metaRows) {
        const parts = Array.isArray(row?.metadataParts) ? row.metadataParts : [];
        for (const p of parts) {
          const txt = String(p?.text?.content || '').trim();
          if (txt) rowTexts.push(txt);
        }
      }

      const author = rowTexts[0] || 'YouTube Creator';
      const viewText =
        rowTexts.find((t) => /lượt xem|view|đang xem|watching/i.test(t)) || rowTexts[1] || '';
      const uploadedDate =
        rowTexts.find((t) => /trước|ago|phát trực tiếp|streamed/i.test(t)) || rowTexts[2] || '';

      const overlays = lm.contentImage?.thumbnailViewModel?.overlays || [];
      let durText = '';
      let isLive = false;
      for (const ov of overlays) {
        const badges = ov?.thumbnailBottomOverlayViewModel?.badges || [];
        for (const b of badges) {
          const vm = b?.thumbnailBadgeViewModel;
          const badgeText = String(vm?.text || '').trim();
          const badgeStyle = String(vm?.badgeStyle || '').toUpperCase();
          if (
            badgeStyle.includes('LIVE') ||
            /^(live|trực tiếp)$/i.test(badgeText)
          ) {
            isLive = true;
          } else if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(badgeText)) {
            durText = badgeText;
          }
        }
      }
      if (!isLive && /đang xem|watching/i.test(viewText)) {
        isLive = true;
      }

      const avatarSources =
        lm.metadata?.lockupMetadataViewModel?.image?.decoratedAvatarViewModel?.avatar?.avatarViewModel
          ?.image?.sources || [];
      const authorAvatar = normalizeYouTubeAvatarUrl(
        avatarSources[avatarSources.length - 1]?.url || ''
      );

      const lockupThumbSources = lm.contentImage?.thumbnailViewModel?.image?.sources || [];

      seen.add(vid);
      results.push({
        id: vid,
        title,
        author,
        authorAvatar,
        duration: isLive ? 0 : parseDurationTextToSeconds(durText),
        cover: pickBestYouTubeThumbnailUrl(lockupThumbSources, vid, { isLive }),
        url: `https://www.youtube.com/watch?v=${vid}`,
        views: parseViewCountText(viewText),
        viewText,
        uploadedDate: isLive ? 'TRỰC TIẾP' : uploadedDate,
        isLive,
      });
      continue;
    }

    // 2. Legacy `compactVideoRenderer`
    if (entry.compactVideoRenderer?.videoId) {
      const c = entry.compactVideoRenderer;
      const vid = extractYouTubeVideoId(String(c.videoId || ''));
      if (!vid || seen.has(vid)) continue;
      const title = extractRunsText(c.title) || 'YouTube Video';
      const author = extractRunsText(c.longBylineText) || extractRunsText(c.shortBylineText) || 'YouTube Creator';
      const durText = extractRunsText(c.lengthText);
      const viewText = extractRunsText(c.viewCountText) || extractRunsText(c.shortViewCountText);
      const uploadedDate = extractRunsText(c.publishedTimeText);
      const hasLiveBadge = Array.isArray(c.badges)
        ? c.badges.some((b: any) =>
            String(b?.metadataBadgeRenderer?.style || '').toUpperCase().includes('LIVE')
          )
        : false;
      const isLive = hasLiveBadge || (!durText && /đang xem|watching/i.test(viewText));
      const chThumbs = c.channelThumbnail?.thumbnails || [];
      const authorAvatar = normalizeYouTubeAvatarUrl(chThumbs[chThumbs.length - 1]?.url || '');

      seen.add(vid);
      results.push({
        id: vid,
        title,
        author,
        authorAvatar,
        duration: isLive ? 0 : parseDurationTextToSeconds(durText),
        cover: pickBestYouTubeThumbnailUrl(c.thumbnail?.thumbnails, vid, { isLive }),
        url: `https://www.youtube.com/watch?v=${vid}`,
        views: parseViewCountText(viewText),
        viewText,
        uploadedDate: isLive ? 'TRỰC TIẾP' : uploadedDate,
        isLive,
      });
    }
  }

  return results.slice(0, 24);
}

/**
 * Extracts comment section continuation token and live status from `/youtubei/v1/next` payload.
 */
export function extractYouTubeNextMeta(payload: any): {
  commentToken: string;
  isLive: boolean;
  commentCountText: string;
} {
  let commentToken = '';
  let isLive = false;
  let commentCountText = '';

  const primary = payload?.contents?.twoColumnWatchNextResults?.results?.results?.contents;
  if (Array.isArray(primary)) {
    for (const item of primary) {
      if (item?.videoPrimaryInfoRenderer) {
        const vpi = item.videoPrimaryInfoRenderer;
        if (vpi.viewCount?.videoViewCountRenderer?.isLive) {
          isLive = true;
        }
      }
      if (item?.itemSectionRenderer?.sectionIdentifier === 'comment-item-section') {
        const cont =
          item.itemSectionRenderer?.contents?.[0]?.continuationItemRenderer?.continuationEndpoint
            ?.continuationCommand?.token;
        if (typeof cont === 'string' && cont.length > 10) {
          commentToken = cont;
        }
      }
    }
  }

  const panels = payload?.engagementPanels;
  if (Array.isArray(panels)) {
    for (const p of panels) {
      const hdr = p?.engagementPanelSectionListRenderer;
      if (hdr?.panelIdentifier === 'engagement-panel-comments-section') {
        const countStr = extractRunsText(
          hdr?.header?.engagementPanelTitleHeaderRenderer?.contextualInfo
        );
        if (countStr) commentCountText = countStr;
      }
    }
  }

  return { commentToken, isLive, commentCountText };
}

/**
 * Parses real YouTube comments from an InnerTube `/youtubei/v1/next` continuation response.
 * Supports modern `commentEntityPayload` mutations and legacy `commentRenderer`.
 */
export function extractYouTubeCommentsFromPayload(payload: any): {
  comments: YTRealComment[];
  sortTokens: { top?: string; newest?: string };
} {
  const comments: YTRealComment[] = [];
  const seen = new Set<string>();
  const sortTokens: { top?: string; newest?: string } = {};

  // Extract sort tokens (Top vs Newest) if present
  const endpoints = payload?.onResponseReceivedEndpoints;
  if (Array.isArray(endpoints)) {
    for (const ep of endpoints) {
      const items =
        ep?.reloadContinuationItemsCommand?.continuationItems ||
        ep?.appendContinuationItemsAction?.continuationItems ||
        [];
      for (const it of items) {
        const subItems =
          it?.commentsHeaderRenderer?.sortMenu?.sortFilterSubMenuRenderer?.subMenuItems;
        if (Array.isArray(subItems)) {
          if (subItems[0]?.serviceEndpoint?.continuationCommand?.token) {
            sortTokens.top = subItems[0].serviceEndpoint.continuationCommand.token;
          }
          if (subItems[1]?.serviceEndpoint?.continuationCommand?.token) {
            sortTokens.newest = subItems[1].serviceEndpoint.continuationCommand.token;
          }
        }
      }
    }
  }

  // Modern 2025/2026 `frameworkUpdates.entityBatchUpdate.mutations`
  const mutations = payload?.frameworkUpdates?.entityBatchUpdate?.mutations;
  if (Array.isArray(mutations)) {
    for (const m of mutations) {
      const p = m?.payload?.commentEntityPayload;
      if (!p) continue;
      const cid = String(p.properties?.commentId || m.entityKey || '').trim();
      const text = String(p.properties?.content?.content || '').trim();
      if (!cid || !text || seen.has(cid)) continue;
      seen.add(cid);

      const likeStr = String(
        p.toolbar?.likeCountNotliked || p.toolbar?.likeCountLiked || ''
      ).trim();
      const replyStr = String(p.toolbar?.replyCount || '').trim();

      comments.push({
        id: cid,
        author: String(p.author?.displayName || 'YouTube User').trim(),
        authorAvatar: normalizeYouTubeAvatarUrl(p.author?.avatarThumbnailUrl || ''),
        text,
        publishedTime: String(p.properties?.publishedTime || '').trim(),
        likeCountText: likeStr,
        likeCount: parseViewCountText(likeStr),
        replyCount: parseViewCountText(replyStr),
        isCreator: Boolean(p.author?.isCreator),
      });
    }
  }

  return { comments: comments.slice(0, 40), sortTokens };
}

/**
 * Curated rotating pool of fresh Home Feed discovery queries so every visit to the web app
 * surfaces fresh, diverse, newly uploaded videos instead of a static repeated feed.
 */
const FRESH_HOME_FEED_POOL: ReadonlyArray<{
  query: string;
  uploadDate: 'today' | 'week' | 'any';
  sortBy: 'relevance' | 'upload_date' | 'view_count';
}> = [
  { query: 'MrBeast Mark Rober Veritasium Dude Perfect', uploadDate: 'any', sortBy: 'relevance' },
  { query: 'Nhạc Trẻ Remix EDM Vinahouse Nonstop Hot Trend', uploadDate: 'week', sortBy: 'relevance' },
  { query: 'The Weeknd Billie Eilish Bruno Mars Alan Walker Official MV', uploadDate: 'any', sortBy: 'relevance' },
  { query: 'Review Phim Hay Phim Chiếu Rạp Hành Động Mới Nhất', uploadDate: 'week', sortBy: 'relevance' },
  { query: 'Kurzgesagt MKBHD Red Bull Gaming Esports Highlight', uploadDate: 'week', sortBy: 'relevance' },
  { query: 'Vlog Du Lịch Ẩm Thực Giải Trí Hài Kịch Hay Nhất', uploadDate: 'week', sortBy: 'relevance' },
];

export function selectFreshHomeFeedConfig(visitSeed: number): {
  primaryQuery: string;
  secondaryQuery: string;
  uploadDate: 'today' | 'week' | 'any';
  sortBy: 'relevance' | 'upload_date' | 'view_count';
} {
  const safeSeed = Number.isFinite(visitSeed) ? Math.abs(Math.floor(visitSeed)) : 0;
  const idxA = safeSeed % FRESH_HOME_FEED_POOL.length;
  const idxB = (idxA + 1 + (safeSeed % (FRESH_HOME_FEED_POOL.length - 1))) % FRESH_HOME_FEED_POOL.length;
  const a = FRESH_HOME_FEED_POOL[idxA];
  const b = FRESH_HOME_FEED_POOL[idxB];
  return {
    primaryQuery: a.query,
    secondaryQuery: b.query,
    uploadDate: a.uploadDate,
    sortBy: a.sortBy,
  };
}

/**
 * Interleaves and deduplicates multiple video feeds so Home feed feels fresh and varied on every visit.
 */
export function interleaveAndDedupeVideos(
  primary: YTVideoResult[],
  secondary: YTVideoResult[],
  liveItems: YTVideoResult[] = [],
  rotateOffset = 0
): YTVideoResult[] {
  const seen = new Set<string>();
  const merged: YTVideoResult[] = [];
  const pushUnique = (v: YTVideoResult | undefined) => {
    if (!v || !v.id || seen.has(v.id)) return;
    seen.add(v.id);
    merged.push(v);
  };

  // Sprinkle up to 3 live streams near the top so active live channels are immediately discoverable
  const topLive = liveItems.filter((v) => v.isLive).slice(0, 3);
  const rotPrimary =
    primary.length > 2
      ? [
          ...primary.slice(Math.abs(rotateOffset) % primary.length),
          ...primary.slice(0, Math.abs(rotateOffset) % primary.length),
        ]
      : primary;
  const maxLen = Math.max(rotPrimary.length, secondary.length);

  for (let i = 0; i < maxLen; i++) {
    if (i === 1 && topLive[0]) pushUnique(topLive[0]);
    if (i === 4 && topLive[1]) pushUnique(topLive[1]);
    if (i === 8 && topLive[2]) pushUnique(topLive[2]);
    pushUnique(rotPrimary[i]);
    pushUnique(secondary[i]);
  }
  for (const lv of topLive) pushUnique(lv);

  return merged.slice(0, 32);
}

const FRESH_SHORTS_QUERY_POOL: readonly string[] = [
  '#shorts Việt Nam hài hước giải trí mới nhất',
  '#shorts nhạc trẻ remix dance trend Việt Nam',
  '#shorts ẩm thực review món ngon đường phố',
  '#shorts gaming highlight pha xử lý đỉnh cao',
  '#shorts mẹo vặt công nghệ cuộc sống hay',
  '#shorts phim hay cắt cảnh ấn tượng',
];

export function selectFreshShortsQuery(seed: number): string {
  const safe = Number.isFinite(seed) ? Math.abs(Math.floor(seed)) : 0;
  return FRESH_SHORTS_QUERY_POOL[safe % FRESH_SHORTS_QUERY_POOL.length];
}

/**
 * Extracts vertical YouTube Shorts from InnerTube `/youtubei/v1/search` payloads.
 * Supports modern `shortsLockupViewModel`, `reelItemRenderer`, and short-form `videoRenderer` (<= 65s or #shorts).
 */
export function parseYouTubeShortsFromInnerTube(payload: any): YTVideoResult[] {
  const shorts: YTVideoResult[] = [];
  const seen = new Set<string>();

  const pushShort = (item: YTVideoResult) => {
    const vid = extractYouTubeVideoId(item.id);
    if (!vid || seen.has(vid)) return;
    seen.add(vid);
    shorts.push({
      ...item,
      id: vid,
      isShort: true,
      isLive: false,
      url: `https://www.youtube.com/shorts/${vid}`,
    });
  };

  const walk = (node: any) => {
    if (!node || typeof node !== 'object') return;

    // 1. Modern YouTube `shortsLockupViewModel` (2025/2026)
    if (node.shortsLockupViewModel) {
      const s = node.shortsLockupViewModel;
      const vid = extractYouTubeVideoId(
        String(
          s.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId ||
            s.entityId?.replace(/^shorts-shelf-item-/, '') ||
            ''
        )
      );
      if (vid) {
        const title =
          String(s.overlayMetadata?.primaryText?.content || s.accessibilityText || '').trim() ||
          'YouTube Shorts';
        const viewText = String(s.overlayMetadata?.secondaryText?.content || '').trim();
        const thumbSources = s.thumbnail?.sources || [];
        pushShort({
          id: vid,
          title,
          author: 'OmniTube Shorts',
          duration: 30,
          cover: pickBestYouTubeThumbnailUrl(thumbSources, vid, { preferVertical: true }),
          url: `https://www.youtube.com/shorts/${vid}`,
          views: parseViewCountText(viewText),
          viewText,
          uploadedDate: 'Shorts',
          isShort: true,
        });
      }
    }

    // 2. Classic `reelItemRenderer`
    if (node.reelItemRenderer?.videoId) {
      const r = node.reelItemRenderer;
      const vid = String(r.videoId);
      const title = extractRunsText(r.headline) || 'OmniTube Shorts';
      const viewText = extractRunsText(r.viewCountText);
      const thumbs = r.thumbnail?.thumbnails || [];
      pushShort({
        id: vid,
        title,
        author: 'OmniTube Shorts',
        duration: 30,
        cover: pickBestYouTubeThumbnailUrl(thumbs, vid, { preferVertical: true }),
        url: `https://www.youtube.com/shorts/${vid}`,
        views: parseViewCountText(viewText),
        viewText,
        uploadedDate: 'Shorts',
        isShort: true,
      });
    }

    // 3. Short-form `videoRenderer` (<= 65s or explicitly tagged #shorts / shorts endpoint)
    if (node.videoRenderer?.videoId) {
      const v = node.videoRenderer;
      const vid = String(v.videoId);
      const durText = extractRunsText(v.lengthText);
      const durSec = parseDurationTextToSeconds(durText);
      const title = extractRunsText(v.title) || 'YouTube Shorts';
      const isReelEndpoint = Boolean(v.navigationEndpoint?.reelWatchEndpoint);
      const hasShortOverlay = Array.isArray(v.thumbnailOverlays)
        ? v.thumbnailOverlays.some(
            (o: any) =>
              String(o?.thumbnailOverlayTimeStatusRenderer?.style || '').toUpperCase() === 'SHORTS'
          )
        : false;
      const looksShort =
        isReelEndpoint ||
        hasShortOverlay ||
        (durSec > 0 && durSec <= 65) ||
        /#shorts?\b/i.test(title);

      if (looksShort && durSec <= 180) {
        const ownerRun = v.ownerText?.runs?.[0] || v.longBylineText?.runs?.[0];
        const author = ownerRun?.text || 'YouTube Creator';
        const chThumbs =
          v.channelThumbnailSupportedRenderers?.channelThumbnailWithLinkRenderer?.thumbnail
            ?.thumbnails || [];
        const authorAvatar = normalizeYouTubeAvatarUrl(
          chThumbs.length > 0 ? chThumbs[chThumbs.length - 1]?.url : ''
        );
        const viewText = extractRunsText(v.viewCountText) || extractRunsText(v.shortViewCountText);
        pushShort({
          id: vid,
          title,
          author,
          authorAvatar,
          duration: durSec || 30,
          cover: pickBestYouTubeThumbnailUrl(v.thumbnail?.thumbnails, vid, { preferVertical: true }),
          url: `https://www.youtube.com/shorts/${vid}`,
          views: parseViewCountText(viewText),
          viewText,
          uploadedDate: extractRunsText(v.publishedTimeText) || 'Shorts',
          isShort: true,
        });
      }
    }

    for (const key of Object.keys(node)) {
      const child = node[key];
      if (child && typeof child === 'object') {
        walk(child);
      }
    }
  };

  if (payload) walk(payload);
  return shorts.slice(0, 24);
}

/**
 * Merges optimistic (just-posted), cloud (Firestore), local, and YouTube comments with strict deduplication
 * so user comments appear immediately with zero flicker and never duplicate once Firestore confirms.
 */
export function mergeCommentsWithReplies(
  optimistic: YTRealComment[],
  cloud: YTRealComment[],
  local: YTRealComment[],
  youtube: YTRealComment[]
): {
  topLevelComments: YTRealComment[];
  repliesByParent: Record<string, YTRealComment[]>;
  communityOnly: YTRealComment[];
} {
  const seen = new Set<string>();
  const communityAll: YTRealComment[] = [];

  for (const c of [...optimistic, ...cloud, ...local]) {
    if (!c?.id || seen.has(c.id)) continue;
    seen.add(c.id);
    communityAll.push(c);
  }

  communityAll.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));

  const repliesByParent: Record<string, YTRealComment[]> = {};
  const communityTop: YTRealComment[] = [];
  for (const c of communityAll) {
    if (c.parentId) {
      if (!repliesByParent[c.parentId]) repliesByParent[c.parentId] = [];
      repliesByParent[c.parentId].push(c);
    } else {
      communityTop.push(c);
    }
  }

  const ytTop = youtube.filter((c) => c?.id && !seen.has(c.id));
  return {
    topLevelComments: [...communityTop, ...ytTop],
    repliesByParent,
    communityOnly: communityTop,
  };
}

// ==================== YOUTUBE STORYBOARD SCRUB PREVIEW & SHORTS SWIPE PHYSICS ====================

export interface YTStoryboardLevel {
  levelIndex: number;
  width: number;
  height: number;
  frameCount: number;
  cols: number;
  rows: number;
  intervalMs: number;
  sheetUrlTemplate: string;
}

export type YTResolvedStoryboardFrame =
  | {
      kind: 'sprite';
      url: string;
      col: number;
      row: number;
      cols: number;
      rows: number;
      tileWidth: number;
      tileHeight: number;
      frameIndex: number;
    }
  | {
      kind: 'image';
      url: string;
    };

/**
 * Parses YouTube's native `storyboards.playerStoryboardSpecRenderer.spec` string
 * into structured sprite-sheet levels ready for instant scrub frame previews.
 */
export function parseYouTubeStoryboardSpec(
  rawSpec: string | undefined | null,
  durationSec = 0
): YTStoryboardLevel[] {
  const spec = String(rawSpec || '').trim();
  if (!spec || !spec.includes('|')) return [];

  const parts = spec.split('|');
  const baseUrl = parts[0]?.trim();
  if (!baseUrl || !baseUrl.startsWith('http')) return [];

  const levels: YTStoryboardLevel[] = [];
  for (let i = 1; i < parts.length; i++) {
    const seg = parts[i]?.trim();
    if (!seg) continue;
    const fields = seg.split('#');
    if (fields.length < 8) continue;

    const width = parseInt(fields[0], 10);
    const height = parseInt(fields[1], 10);
    const frameCount = parseInt(fields[2], 10);
    const cols = parseInt(fields[3], 10);
    const rows = parseInt(fields[4], 10);
    let intervalMs = parseInt(fields[5], 10);
    const nameTemplate = fields[6] || 'M$M';
    const sigh = fields[7] || '';

    if (
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      !Number.isFinite(frameCount) ||
      !Number.isFinite(cols) ||
      !Number.isFinite(rows) ||
      width <= 0 ||
      height <= 0 ||
      frameCount <= 0 ||
      cols <= 0 ||
      rows <= 0
    ) {
      continue;
    }

    const levelIndex = i - 1;
    if (!Number.isFinite(intervalMs) || intervalMs <= 0) {
      intervalMs =
        durationSec > 0 ? Math.max(500, Math.round((durationSec * 1000) / frameCount)) : 2000;
    }

    let urlTpl = baseUrl
      .replace(/\$L/g, String(levelIndex))
      .replace(/\$N/g, nameTemplate);
    if (sigh) {
      urlTpl += (urlTpl.includes('?') ? '&' : '?') + `sigh=${encodeURIComponent(sigh)}`;
    }

    levels.push({
      levelIndex,
      width,
      height,
      frameCount,
      cols,
      rows,
      intervalMs,
      sheetUrlTemplate: urlTpl,
    });
  }

  return levels;
}

/**
 * Resolves the exact storyboard sprite sheet tile (or real YouTube keyframe fallback)
 * for any hovered or scrubbed timestamp along the player timeline.
 */
export function resolveStoryboardFrameAtTime(
  levels: YTStoryboardLevel[] | undefined | null,
  timeSec: number,
  durationSec: number,
  videoId: string
): YTResolvedStoryboardFrame {
  const safeDur = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
  const safeTime = Number.isFinite(timeSec)
    ? Math.max(0, safeDur > 0 ? Math.min(safeDur, timeSec) : timeSec)
    : 0;

  const validLevels = Array.isArray(levels)
    ? levels.filter((l) => l && l.frameCount > 0 && l.cols > 0 && l.rows > 0 && l.width > 0)
    : [];

  if (validLevels.length > 0) {
    // Prefer crisp YouTube L2 (160x90) or highest-resolution level <= 320px wide
    const preferred =
      validLevels.find((l) => l.width >= 120 && l.width <= 240) ||
      validLevels[validLevels.length - 1];

    let frameIndex = 0;
    if (safeDur > 0) {
      const ratio = Math.max(0, Math.min(0.9999, safeTime / safeDur));
      frameIndex = Math.min(
        preferred.frameCount - 1,
        Math.max(0, Math.floor(ratio * preferred.frameCount))
      );
    } else if (preferred.intervalMs > 0) {
      frameIndex = Math.min(
        preferred.frameCount - 1,
        Math.max(0, Math.floor((safeTime * 1000) / preferred.intervalMs))
      );
    }

    const framesPerSheet = preferred.cols * preferred.rows;
    const sheetIndex = Math.floor(frameIndex / framesPerSheet);
    const localIndex = frameIndex % framesPerSheet;
    const col = localIndex % preferred.cols;
    const row = Math.floor(localIndex / preferred.cols);
    const url = preferred.sheetUrlTemplate.replace(/\$M/g, String(sheetIndex));

    return {
      kind: 'sprite',
      url,
      col,
      row,
      cols: preferred.cols,
      rows: preferred.rows,
      tileWidth: preferred.width,
      tileHeight: preferred.height,
      frameIndex,
    };
  }

  // Graceful fallback to YouTube's real multi-point keyframe captures (hq1/hq2/hq3/hqdefault)
  const cleanId = extractYouTubeVideoId(videoId) || videoId;
  const ratio = safeDur > 0 ? safeTime / safeDur : 0;
  let frameFile = 'hqdefault.jpg';
  if (ratio >= 0.72) frameFile = 'hq3.jpg';
  else if (ratio >= 0.44) frameFile = 'hq2.jpg';
  else if (ratio >= 0.16) frameFile = 'hq1.jpg';

  return {
    kind: 'image',
    url: `https://i.ytimg.com/vi/${cleanId}/${frameFile}`,
  };
}

/**
 * Clamps the center-x pixel offset of the floating scrub preview card
 * so it tracks the cursor/finger while never clipping past the player edges.
 */
export function computeScrubPreviewLeftPx(
  pointerRatio: number,
  barWidthPx: number,
  previewWidthPx: number,
  edgePaddingPx = 4
): number {
  if (!Number.isFinite(barWidthPx) || barWidthPx <= 0) return 0;
  const ratio = Math.max(0, Math.min(1, Number.isFinite(pointerRatio) ? pointerRatio : 0));
  const half = Math.max(0, previewWidthPx / 2);
  const minCenter = half + edgePaddingPx;
  const maxCenter = Math.max(minCenter, barWidthPx - half - edgePaddingPx);
  const rawCenter = ratio * barWidthPx;
  return Math.round(Math.max(minCenter, Math.min(maxCenter, rawCenter)));
}

export interface ShortsVerticalSwipeResult {
  action: 'next' | 'prev' | 'stay';
  direction: 'up' | 'down' | 'none';
  clampedOffsetY: number;
}

/**
 * Evaluates vertical touch/pointer swipe gestures for mobile & desktop Shorts feed.
 * DeltaY < 0 means dragging finger UP (go to NEXT Short); DeltaY > 0 means dragging DOWN (PREV Short).
 */
export function evaluateShortsVerticalSwipe(
  deltaY: number,
  deltaX: number,
  velocityY: number,
  canGoPrev: boolean,
  canGoNext: boolean,
  thresholdPx = 60
): ShortsVerticalSwipeResult {
  const dy = Number.isFinite(deltaY) ? deltaY : 0;
  const dx = Number.isFinite(deltaX) ? deltaX : 0;
  const vy = Number.isFinite(velocityY) ? velocityY : 0;

  if (Math.abs(dx) > Math.abs(dy) * 1.15 && Math.abs(dx) > 12) {
    return { action: 'stay', direction: 'none', clampedOffsetY: 0 };
  }

  // Rubber-band resistance when pulling past the first or last Short
  let clampedOffsetY = dy;
  if (dy > 0 && !canGoPrev) clampedOffsetY = Math.round(dy * 0.22);
  if (dy < 0 && !canGoNext) clampedOffsetY = Math.round(dy * 0.22);
  clampedOffsetY = Math.max(-260, Math.min(260, clampedOffsetY));

  const direction: 'up' | 'down' | 'none' = dy < -4 ? 'up' : dy > 4 ? 'down' : 'none';

  const triggerNext = canGoNext && (dy <= -thresholdPx || (dy <= -26 && vy <= -0.35));
  if (triggerNext) {
    return { action: 'next', direction: 'up', clampedOffsetY };
  }

  const triggerPrev = canGoPrev && (dy >= thresholdPx || (dy >= 26 && vy >= 0.35));
  if (triggerPrev) {
    return { action: 'prev', direction: 'down', clampedOffsetY };
  }

  return { action: 'stay', direction, clampedOffsetY };
}

// ==================== YOUTUBE CHANNEL PROFILE PARSER ====================

export interface YTChannelTarget {
  id?: string;
  handle?: string;
  name: string;
  avatar?: string;
}

export type YTChannelTabKey = 'home' | 'videos' | 'shorts' | 'streams' | 'playlists' | 'posts';

export interface YTChannelTabInfo {
  key: YTChannelTabKey;
  title: string;
  params: string;
  selected?: boolean;
}

export interface YTChannelPlaylist {
  id: string;
  title: string;
  cover: string;
  videoCountText: string;
  videoCount: number;
  firstVideoId?: string;
  updatedText?: string;
  author: string;
}

export interface YTChannelPost {
  id: string;
  author: string;
  authorAvatar: string;
  publishedTime: string;
  text: string;
  voteCountText: string;
  commentCountText: string;
  images: string[];
  pollChoices?: string[];
  attachedVideo?: YTVideoResult;
}

export interface YTChannelProfile {
  id: string;
  name: string;
  handle: string;
  avatar: string;
  banner: string;
  subscriberText: string;
  videoCountText: string;
  subscribers: number;
  verified: boolean;
  description: string;
  descriptionPreview: string;
  url: string;
}

export interface YTChannelBrowseResult {
  channel: YTChannelProfile;
  tabs: YTChannelTabInfo[];
  featuredVideo: YTVideoResult | null;
  videos: YTVideoResult[];
  shorts: YTVideoResult[];
  playlists: YTChannelPlaylist[];
  posts: YTChannelPost[];
}

function classifyChannelTabKey(title: string, urlPath: string): YTChannelTabKey | null {
  const u = String(urlPath || '').toLowerCase();
  const t = String(title || '').toLowerCase();
  if (u.endsWith('/featured') || t.includes('trang chủ') || t.includes('trang chu') || t === 'home') {
    return 'home';
  }
  if (u.endsWith('/videos') || t === 'video' || t === 'videos') {
    return 'videos';
  }
  if (u.endsWith('/shorts') || t === 'shorts') {
    return 'shorts';
  }
  if (
    u.endsWith('/streams') ||
    t.includes('trực tiếp') ||
    t.includes('truc tiep') ||
    t === 'live' ||
    t === 'streams'
  ) {
    return 'streams';
  }
  if (
    u.endsWith('/playlists') ||
    t.includes('danh sách phát') ||
    t.includes('danh sach phat') ||
    t === 'playlists'
  ) {
    return 'playlists';
  }
  if (
    u.endsWith('/posts') ||
    u.endsWith('/community') ||
    t.includes('bài đăng') ||
    t.includes('bai dang') ||
    t.includes('cộng đồng') ||
    t === 'posts' ||
    t === 'community'
  ) {
    return 'posts';
  }
  return null;
}

function parseChannelVideoItem(
  v: any,
  channelFallback: { id: string; name: string; handle: string; avatar: string; verified: boolean },
  forceLive = false
): YTVideoResult | null {
  if (!v || typeof v !== 'object') return null;
  const vid = extractYouTubeVideoId(String(v.videoId || ''));
  if (!vid) return null;

  const title = extractRunsText(v.title) || 'YouTube Video';
  const durText = extractRunsText(v.lengthText);
  const viewText = extractRunsText(v.viewCountText) || extractRunsText(v.shortViewCountText);
  const uploadedDate = extractRunsText(v.publishedTimeText);
  const shortDescription = extractRunsText(v.descriptionSnippet || v.description);

  const hasLiveBadge = Array.isArray(v.badges)
    ? v.badges.some((b: any) => {
        const style = String(b?.metadataBadgeRenderer?.style || '').toUpperCase();
        const label = String(b?.metadataBadgeRenderer?.label || '').toUpperCase();
        return style.includes('LIVE') || label === 'LIVE' || label.includes('TRỰC TIẾP');
      })
    : false;
  const hasLiveOverlay = Array.isArray(v.thumbnailOverlays)
    ? v.thumbnailOverlays.some(
        (o: any) =>
          String(o?.thumbnailOverlayTimeStatusRenderer?.style || '').toUpperCase() === 'LIVE'
      )
    : false;
  const lowerViews = viewText.toLowerCase();
  const isLive =
    forceLive ||
    hasLiveBadge ||
    hasLiveOverlay ||
    (!durText && (lowerViews.includes('đang xem') || lowerViews.includes('watching')));

  return {
    id: vid,
    title,
    author: channelFallback.name,
    authorId: channelFallback.id,
    authorHandle: channelFallback.handle,
    authorAvatar: channelFallback.avatar,
    authorVerified: channelFallback.verified,
    duration: isLive ? 0 : parseDurationTextToSeconds(durText),
    cover: pickBestYouTubeThumbnailUrl(v.thumbnail?.thumbnails, vid, { isLive }),
    url: `https://www.youtube.com/watch?v=${vid}`,
    views: parseViewCountText(viewText),
    viewText,
    uploadedDate: isLive ? 'TRỰC TIẾP' : uploadedDate,
    shortDescription,
    isLive,
  };
}

/**
 * Parses a YouTube InnerTube `/youtubei/v1/browse` response for a channel page
 * (supports 2025/2026 `pageHeaderViewModel` and legacy `c4TabbedHeaderRenderer`).
 */
export function parseYouTubeChannelBrowsePayload(
  payload: any,
  fallback?: Partial<YTChannelTarget>
): YTChannelBrowseResult {
  const meta = payload?.metadata?.channelMetadataRenderer || {};
  const ph = payload?.header?.pageHeaderRenderer?.content?.pageHeaderViewModel;
  const legacyHeader = payload?.header?.c4TabbedHeaderRenderer;

  const id = String(meta.externalId || legacyHeader?.channelId || fallback?.id || '').trim();
  const name = String(
    payload?.header?.pageHeaderRenderer?.pageTitle ||
      meta.title ||
      legacyHeader?.title ||
      fallback?.name ||
      'YouTube Channel'
  ).trim();

  // Verified checkmark detection
  const attachmentRuns = ph?.title?.dynamicTextViewModel?.text?.attachmentRuns;
  const hasModernVerified = Array.isArray(attachmentRuns)
    ? attachmentRuns.some((r: any) => {
        const iconName = String(
          r?.element?.type?.imageType?.image?.sources?.[0]?.clientResource?.imageName || ''
        ).toUpperCase();
        return iconName.includes('CHECK') || iconName.includes('VERIFIED') || iconName.includes('AUDIO_BADGE');
      })
    : false;
  const hasLegacyVerified = Array.isArray(legacyHeader?.badges)
    ? legacyHeader.badges.some((b: any) =>
        String(b?.metadataBadgeRenderer?.style || '').toUpperCase().includes('VERIFIED')
      )
    : false;
  const verified = hasModernVerified || hasLegacyVerified;

  // Banner (pick highest resolution source)
  const bannerSources =
    ph?.banner?.imageBannerViewModel?.image?.sources ||
    legacyHeader?.banner?.thumbnails ||
    [];
  const banner = normalizeImageProtocol(pickHighestResEntry(bannerSources)?.url);

  // Avatar (pick highest resolution source)
  const avatarSources =
    ph?.image?.decoratedAvatarViewModel?.avatar?.avatarViewModel?.image?.sources ||
    legacyHeader?.avatar?.thumbnails ||
    meta.avatar?.thumbnails ||
    [];
  const avatar = normalizeYouTubeAvatarUrl(
    pickHighestResEntry(avatarSources)?.url || fallback?.avatar
  );

  // Metadata rows: @handle, subscriber count, video count
  let handle = safeDecodeYouTubeHandle(fallback?.handle || '');
  let subscriberText = '';
  let videoCountText = '';

  const metaRows = ph?.metadata?.contentMetadataViewModel?.metadataRows;
  if (Array.isArray(metaRows)) {
    for (const row of metaRows) {
      const parts = Array.isArray(row?.metadataParts) ? row.metadataParts : [];
      for (const p of parts) {
        const txt = String(p?.text?.content || '').trim();
        if (!txt) continue;
        if (txt.startsWith('@') && !handle) {
          handle = safeDecodeYouTubeHandle(txt);
        } else if (/đăng ký|subscriber/i.test(txt) && !subscriberText) {
          subscriberText = txt;
        } else if (/video/i.test(txt) && !videoCountText) {
          videoCountText = txt;
        }
      }
    }
  }

  if (!handle && typeof meta.vanityChannelUrl === 'string') {
    const m = meta.vanityChannelUrl.match(/(@[^/?#]+)/);
    if (m) handle = safeDecodeYouTubeHandle(m[1]);
  }
  if (!subscriberText && legacyHeader?.subscriberCountText) {
    subscriberText = extractRunsText(legacyHeader.subscriberCountText);
  }
  if (!videoCountText && legacyHeader?.videosCountText) {
    videoCountText = extractRunsText(legacyHeader.videosCountText);
  }

  const fullDescription = String(meta.description || '').trim();
  const descriptionPreview = String(
    ph?.description?.descriptionPreviewViewModel?.description?.content || fullDescription
  ).trim();

  const channel: YTChannelProfile = {
    id,
    name,
    handle: handle || '',
    avatar,
    banner,
    subscriberText: subscriberText || '',
    videoCountText: videoCountText || '',
    subscribers: parseViewCountText(subscriberText),
    verified,
    description: fullDescription || descriptionPreview,
    descriptionPreview: descriptionPreview || fullDescription,
    url: id ? `https://www.youtube.com/channel/${id}` : '',
  };

  // Extract available supported tabs
  const rawTabs = payload?.contents?.twoColumnBrowseResultsRenderer?.tabs || [];
  const tabs: YTChannelTabInfo[] = [];
  const seenTabKeys = new Set<YTChannelTabKey>();
  let selectedTabObj: any = null;

  for (const t of rawTabs) {
    const tr = t?.tabRenderer;
    if (!tr) continue;
    if (tr.selected) selectedTabObj = tr;
    const urlPath = String(tr.endpoint?.commandMetadata?.webCommandMetadata?.url || '');
    const key = classifyChannelTabKey(String(tr.title || ''), urlPath);
    if (!key || seenTabKeys.has(key)) continue;
    seenTabKeys.add(key);
    tabs.push({
      key,
      title: String(tr.title || ''),
      params: String(tr.endpoint?.browseEndpoint?.params || ''),
      selected: Boolean(tr.selected),
    });
  }

  // Extract featured video + video items + Shorts + Playlists + Posts from the selected tab content
  let featuredVideo: YTVideoResult | null = null;
  const videos: YTVideoResult[] = [];
  const shorts: YTVideoResult[] = [];
  const playlists: YTChannelPlaylist[] = [];
  const posts: YTChannelPost[] = [];
  const seenVideos = new Set<string>();
  const seenShorts = new Set<string>();
  const seenPlaylists = new Set<string>();
  const seenPosts = new Set<string>();

  const tabContentRoot = selectedTabObj?.content || payload?.contents;
  const fallbackChannelMeta = {
    id: channel.id,
    name: channel.name,
    handle: channel.handle,
    avatar: channel.avatar,
    verified: channel.verified,
  };

  const pushVideo = (v: YTVideoResult | null) => {
    if (!v || !v.id || seenVideos.has(v.id)) return;
    seenVideos.add(v.id);
    videos.push(v);
  };

  const walkTab = (node: any) => {
    if (!node || typeof node !== 'object') return;

    if (node.channelVideoPlayerRenderer && !featuredVideo) {
      const f = parseChannelVideoItem(node.channelVideoPlayerRenderer, fallbackChannelMeta);
      if (f) featuredVideo = f;
    }

    if (node.channelFeaturedContentRenderer?.items && !featuredVideo) {
      const first = node.channelFeaturedContentRenderer.items[0]?.videoRenderer;
      const f = parseChannelVideoItem(first, fallbackChannelMeta);
      if (f) featuredVideo = f;
    }

    if (node.videoRenderer?.videoId) {
      pushVideo(parseChannelVideoItem(node.videoRenderer, fallbackChannelMeta));
    }

    if (node.gridVideoRenderer?.videoId) {
      pushVideo(parseChannelVideoItem(node.gridVideoRenderer, fallbackChannelMeta));
    }

    // Modern 2025/2026 YouTube channel shelf & grid `lockupViewModel` (Videos AND Playlists)
    if (node.lockupViewModel) {
      const lm = node.lockupViewModel;
      const contentType = String(lm.contentType || '').toUpperCase();

      if (contentType.includes('PLAYLIST')) {
        const ep = lm.rendererContext?.commandContext?.onTap?.innertubeCommand?.watchEndpoint;
        const plId = String(ep?.playlistId || lm.contentId || '').trim();
        const title = String(lm.metadata?.lockupMetadataViewModel?.title?.content || '').trim();
        if (plId && title && !seenPlaylists.has(plId)) {
          seenPlaylists.add(plId);
          const firstVideoId = extractYouTubeVideoId(String(ep?.videoId || '')) || undefined;
          const thumbSources =
            lm.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel
              ?.image?.sources ||
            lm.contentImage?.thumbnailViewModel?.image?.sources ||
            [];
          const rawCover =
            Array.isArray(thumbSources) && thumbSources.length > 0
              ? thumbSources[thumbSources.length - 1]?.url
              : '';
          const overlays =
            lm.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel
              ?.overlays || [];
          let videoCountText = '';
          for (const ov of overlays) {
            const badges =
              ov?.thumbnailOverlayBadgeViewModel?.thumbnailBadges ||
              ov?.thumbnailBottomOverlayViewModel?.badges ||
              [];
            for (const b of badges) {
              const txt = String(b?.thumbnailBadgeViewModel?.text || '').trim();
              if (txt) {
                videoCountText = txt;
                break;
              }
            }
            if (videoCountText) break;
          }
          const metaRows =
            lm.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel
              ?.metadataRows || [];
          let updatedText = '';
          for (const row of metaRows) {
            for (const p of row?.metadataParts || []) {
              const txt = String(p?.text?.content || '').trim();
              if (/cập nhật|updated|trước|ago|hôm qua|hôm nay/i.test(txt)) {
                updatedText = txt;
              }
            }
          }
          playlists.push({
            id: plId,
            title,
            cover:
              normalizeYouTubeAvatarUrl(rawCover) ||
              (firstVideoId ? `https://i.ytimg.com/vi/${firstVideoId}/hqdefault.jpg` : ''),
            videoCountText: videoCountText || 'Danh sách phát',
            videoCount: parseViewCountText(videoCountText),
            firstVideoId,
            updatedText: updatedText || undefined,
            author: channel.name,
          });
        }
      }

      const vid = extractYouTubeVideoId(String(lm.contentId || ''));
      if (vid && !contentType.includes('PLAYLIST')) {
        const title = String(lm.metadata?.lockupMetadataViewModel?.title?.content || '').trim();
        if (title) {
          const metaRows =
            lm.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel
              ?.metadataRows || [];
          const rowTexts: string[] = [];
          for (const row of metaRows) {
            const parts = Array.isArray(row?.metadataParts) ? row.metadataParts : [];
            for (const p of parts) {
              const txt = String(p?.text?.content || '').trim();
              if (txt) rowTexts.push(txt);
            }
          }
          const viewText =
            rowTexts.find((t) => /lượt xem|view|đang xem|watching/i.test(t)) || rowTexts[0] || '';
          const uploadedDate =
            rowTexts.find((t) => /trước|ago|phát trực tiếp|streamed/i.test(t)) ||
            (rowTexts.length > 1 ? rowTexts[rowTexts.length - 1] : '');

          const overlays = lm.contentImage?.thumbnailViewModel?.overlays || [];
          let durText = '';
          let isLive = false;
          for (const ov of overlays) {
            const badges = ov?.thumbnailBottomOverlayViewModel?.badges || [];
            for (const b of badges) {
              const vm = b?.thumbnailBadgeViewModel;
              const badgeText = String(vm?.text || '').trim();
              const badgeStyle = String(vm?.badgeStyle || '').toUpperCase();
              if (badgeStyle.includes('LIVE') || /^(live|trực tiếp)$/i.test(badgeText)) {
                isLive = true;
              } else if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(badgeText)) {
                durText = badgeText;
              }
            }
          }
          if (!isLive && /đang xem|watching/i.test(viewText)) {
            isLive = true;
          }

          const thumbSources = lm.contentImage?.thumbnailViewModel?.image?.sources || [];

          pushVideo({
            id: vid,
            title,
            author: channel.name,
            authorId: channel.id,
            authorHandle: channel.handle,
            authorAvatar: channel.avatar,
            authorVerified: channel.verified,
            duration: isLive ? 0 : parseDurationTextToSeconds(durText),
            cover: pickBestYouTubeThumbnailUrl(thumbSources, vid, { isLive }),
            url: `https://www.youtube.com/watch?v=${vid}`,
            views: parseViewCountText(viewText),
            viewText,
            uploadedDate: isLive ? 'TRỰC TIẾP' : uploadedDate,
            isLive,
          });
        }
      }
    }

    if (node.shortsLockupViewModel) {
      const s = node.shortsLockupViewModel;
      const vid = extractYouTubeVideoId(
        String(
          s.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId ||
            s.entityId?.replace(/^shorts-shelf-item-/, '') ||
            ''
        )
      );
      if (vid && !seenShorts.has(vid)) {
        seenShorts.add(vid);
        const title = String(
          s.overlayMetadata?.primaryText?.content || s.accessibilityText || 'YouTube Short'
        ).trim();
        const viewText = String(s.overlayMetadata?.secondaryText?.content || '').trim();
        const thumbSources = s.thumbnail?.sources || [];
        shorts.push({
          id: vid,
          title,
          author: channel.name,
          authorId: channel.id,
          authorHandle: channel.handle,
          authorAvatar: channel.avatar,
          authorVerified: channel.verified,
          duration: 30,
          cover: pickBestYouTubeThumbnailUrl(thumbSources, vid, { preferVertical: true }),
          url: `https://www.youtube.com/shorts/${vid}`,
          views: parseViewCountText(viewText),
          viewText,
          isShort: true,
          isLive: false,
        });
      }
    }

    if (node.reelItemRenderer?.videoId) {
      const r = node.reelItemRenderer;
      const vid = extractYouTubeVideoId(String(r.videoId));
      if (vid && !seenShorts.has(vid)) {
        seenShorts.add(vid);
        const title = extractRunsText(r.headline) || 'YouTube Short';
        const viewText = extractRunsText(r.viewCountText);
        const thumbs = r.thumbnail?.thumbnails || [];
        shorts.push({
          id: vid,
          title,
          author: channel.name,
          authorId: channel.id,
          authorHandle: channel.handle,
          authorAvatar: channel.avatar,
          authorVerified: channel.verified,
          duration: 30,
          cover: pickBestYouTubeThumbnailUrl(thumbs, vid, { preferVertical: true }),
          url: `https://www.youtube.com/shorts/${vid}`,
          views: parseViewCountText(viewText),
          viewText,
          isShort: true,
          isLive: false,
        });
      }
    }

    // Legacy Playlist renderer (`gridPlaylistRenderer` / `playlistRenderer`)
    const legacyPl = node.gridPlaylistRenderer || node.playlistRenderer;
    if (legacyPl?.playlistId) {
      const plId = String(legacyPl.playlistId).trim();
      const title = extractRunsText(legacyPl.title);
      if (plId && title && !seenPlaylists.has(plId)) {
        seenPlaylists.add(plId);
        const thumbs = legacyPl.thumbnail?.thumbnails || legacyPl.thumbnails?.[0]?.thumbnails || [];
        const countText = extractRunsText(legacyPl.videoCountShortText || legacyPl.videoCountText);
        const firstVideoId =
          extractYouTubeVideoId(
            String(legacyPl.navigationEndpoint?.watchEndpoint?.videoId || '')
          ) || undefined;
        playlists.push({
          id: plId,
          title,
          cover: pickBestYouTubeThumbnailUrl(thumbs, firstVideoId),
          videoCountText: countText ? `${countText} video` : 'Danh sách phát',
          videoCount: parseViewCountText(countText),
          firstVideoId,
          updatedText: extractRunsText(legacyPl.publishedTimeText) || undefined,
          author: channel.name,
        });
      }
    }

    // Channel Community Posts (`backstagePostRenderer`)
    if (node.backstagePostRenderer?.postId) {
      const p = node.backstagePostRenderer;
      const postId = String(p.postId).trim();
      if (postId && !seenPosts.has(postId)) {
        seenPosts.add(postId);
        const authorName = extractRunsText(p.authorText) || channel.name;
        const aThumbs = p.authorThumbnail?.thumbnails || [];
        const authorAvatar =
          normalizeYouTubeAvatarUrl(aThumbs.length > 0 ? aThumbs[aThumbs.length - 1]?.url : '') ||
          channel.avatar;
        const publishedTime = extractRunsText(p.publishedTimeText);
        const text = extractRunsText(p.contentText);
        const voteCountText = extractRunsText(p.voteCount);
        const commentCountText = extractRunsText(
          p.actionButtons?.commentActionButtonsRenderer?.replyButton?.buttonRenderer?.text
        );

        const images: string[] = [];
        const att = p.backstageAttachment;
        if (att?.backstageImageRenderer?.image?.thumbnails) {
          const t = att.backstageImageRenderer.image.thumbnails;
          const u = normalizeYouTubeAvatarUrl(t[t.length - 1]?.url);
          if (u) images.push(u);
        }
        if (Array.isArray(att?.postMultiImageRenderer?.images)) {
          for (const imgWrap of att.postMultiImageRenderer.images) {
            const t = imgWrap?.backstageImageRenderer?.image?.thumbnails || [];
            const u = normalizeYouTubeAvatarUrl(t[t.length - 1]?.url);
            if (u) images.push(u);
          }
        }

        const pollChoices = Array.isArray(att?.pollRenderer?.choices)
          ? att.pollRenderer.choices
              .map((ch: any) => extractRunsText(ch?.text))
              .filter(Boolean)
          : undefined;

        const attachedVideo = att?.videoRenderer
          ? parseChannelVideoItem(att.videoRenderer, fallbackChannelMeta) || undefined
          : undefined;

        if (text || images.length > 0 || (pollChoices && pollChoices.length > 0) || attachedVideo) {
          posts.push({
            id: postId,
            author: authorName,
            authorAvatar,
            publishedTime,
            text,
            voteCountText,
            commentCountText,
            images,
            pollChoices: pollChoices && pollChoices.length > 0 ? pollChoices : undefined,
            attachedVideo,
          });
        }
      }
    }

    for (const k of Object.keys(node)) {
      const child = node[k];
      if (child && typeof child === 'object') {
        walkTab(child);
      }
    }
  };

  if (tabContentRoot) walkTab(tabContentRoot);

  let resolvedFeatured = featuredVideo as YTVideoResult | null;
  if (resolvedFeatured) {
    const match = videos.find((v) => v.id === resolvedFeatured!.id);
    if (match) {
      resolvedFeatured = {
        ...resolvedFeatured,
        duration: resolvedFeatured.duration || match.duration,
        views: resolvedFeatured.views || match.views,
        viewText: resolvedFeatured.viewText || match.viewText,
        uploadedDate: resolvedFeatured.uploadedDate || match.uploadedDate,
      };
    }
  }

  return {
    channel,
    tabs,
    featuredVideo: resolvedFeatured,
    videos: videos.slice(0, 48),
    shorts: shorts.slice(0, 36),
    playlists: playlists.slice(0, 40),
    posts: posts.slice(0, 25),
  };
}

// ==================== YOUTUBE PLAYLIST ITEMS, VIDEO DETAILS & ADAPTIVE AUDIO ====================

export function parseYouTubePlaylistItems(payload: any): {
  title: string;
  author: string;
  videos: YTVideoResult[];
} {
  const videos: YTVideoResult[] = [];
  const seen = new Set<string>();
  const panel = payload?.contents?.twoColumnWatchNextResults?.playlist?.playlist;
  let title = String(panel?.title || payload?.metadata?.playlistMetadataRenderer?.title || '').trim();
  let author = String(panel?.ownerName?.simpleText || '').trim();

  const walk = (node: any) => {
    if (!node || typeof node !== 'object') return;
    const item = node.playlistPanelVideoRenderer || node.playlistVideoRenderer;
    if (item?.videoId) {
      const vid = extractYouTubeVideoId(String(item.videoId));
      if (vid && !seen.has(vid)) {
        seen.add(vid);
        const itemTitle = extractRunsText(item.title) || 'YouTube Video';
        const itemAuthor =
          extractRunsText(item.shortBylineText) ||
          extractRunsText(item.longBylineText) ||
          author ||
          'YouTube';
        if (!author && itemAuthor) author = itemAuthor;
        const durText = extractRunsText(item.lengthText);
        const thumbs = item.thumbnail?.thumbnails || [];
        videos.push({
          id: vid,
          title: itemTitle,
          author: itemAuthor,
          duration: parseDurationTextToSeconds(durText),
          cover: pickBestYouTubeThumbnailUrl(thumbs, vid),
          url: `https://www.youtube.com/watch?v=${vid}`,
          isLive: false,
        });
      }
    }
    for (const k of Object.keys(node)) {
      const child = node[k];
      if (child && typeof child === 'object') walk(child);
    }
  };

  walk(payload);
  return { title: title || 'Danh sách phát', author, videos: videos.slice(0, 100) };
}

export interface YTVideoChapter {
  timeText: string;
  seconds: number;
  label: string;
}

export interface YTVideoDetails {
  description: string;
  publishDateText: string;
  viewsText: string;
  shortViewsText: string;
  views: number;
  likes: number;
  channelId: string;
  channelHandle: string;
  channelAvatar: string;
  subscriberText: string;
  chapters: YTVideoChapter[];
}

/**
 * Extracts clickable timeline chapters / timestamps (e.g. "01:25 Intro") from a YouTube video description.
 */
export function extractDescriptionTimestamps(description: string): YTVideoChapter[] {
  if (!description || typeof description !== 'string') return [];
  const chapters: YTVideoChapter[] = [];
  const seen = new Set<number>();
  const lines = description.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(/(?:^|\s)(\d{1,2}:\d{2}(?::\d{2})?)\s*[-–—|:.]?\s*(.+)$/);
    if (!match) continue;
    const timeText = match[1];
    const seconds = parseDurationTextToSeconds(timeText);
    const label = match[2].replace(/^[-–—|:.\s]+/, '').trim().slice(0, 80);
    if (!label || seen.has(seconds)) continue;
    seen.add(seconds);
    chapters.push({ timeText, seconds, label });
    if (chapters.length >= 24) break;
  }
  return chapters;
}

/**
 * Extracts full YouTube Watch Details (exact publish date, full description, views/likes, channel ID/avatar/subs, chapters)
 * from an InnerTube `/youtubei/v1/next` payload.
 */
export function extractYouTubeVideoDetailsFromNextPayload(payload: any): YTVideoDetails {
  const stats = extractYouTubeStatsFromNextPayload(payload);
  const primary = payload?.contents?.twoColumnWatchNextResults?.results?.results?.contents;
  let publishDateText = '';
  let viewsText = '';
  let shortViewsText = '';
  let description = '';
  let channelId = '';
  let channelHandle = '';
  let channelAvatar = '';
  let subscriberText = '';

  if (Array.isArray(primary)) {
    for (const item of primary) {
      const vpi = item?.videoPrimaryInfoRenderer;
      if (vpi) {
        publishDateText =
          extractRunsText(vpi.dateText) || extractRunsText(vpi.relativeDateText) || publishDateText;
        const vc = vpi.viewCount?.videoViewCountRenderer;
        if (vc) {
          viewsText = extractRunsText(vc.viewCount) || viewsText;
          shortViewsText = extractRunsText(vc.shortViewCount) || shortViewsText;
        }
      }
      const vsi = item?.videoSecondaryInfoRenderer;
      if (vsi) {
        const attrDesc = String(vsi.attributedDescription?.content || '').trim();
        const legacyDesc = extractRunsText(vsi.description);
        description = attrDesc || legacyDesc || description;

        const owner = vsi.owner?.videoOwnerRenderer;
        if (owner) {
          subscriberText = extractRunsText(owner.subscriberCountText) || subscriberText;
          channelId = String(owner.navigationEndpoint?.browseEndpoint?.browseId || channelId);
          channelHandle = safeDecodeYouTubeHandle(
            owner.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl?.replace(/^\//, '') ||
              channelHandle
          );
          const thumbs = owner.thumbnail?.thumbnails || [];
          if (thumbs.length > 0) {
            channelAvatar = normalizeYouTubeAvatarUrl(thumbs[thumbs.length - 1]?.url);
          }
        }
      }
    }
  }

  return {
    description,
    publishDateText,
    viewsText,
    shortViewsText,
    views: stats.views || parseViewCountText(viewsText),
    likes: stats.likes,
    channelId,
    channelHandle,
    channelAvatar,
    subscriberText,
    chapters: extractDescriptionTimestamps(description),
  };
}

export interface AdaptiveAudioProfile {
  profileId: 'music' | 'cinema' | 'voice' | 'gaming' | 'live' | 'balanced';
  bassDb: number;
  midDb: number;
  presenceDb: number;
  trebleDb: number;
  preampDb: number;
  compressorOn: boolean;
}

/**
 * Automatically chooses the optimal acoustic mastering curve based on the video's title, creator, and live status.
 * Runs invisibly behind the scenes (zero manual EQ UI needed) for warmer, fuller, clearer audio than stock playback.
 */
export function detectAdaptiveAudioProfile(
  title: string | undefined,
  author: string | undefined,
  isLive = false
): AdaptiveAudioProfile {
  if (isLive) {
    return {
      profileId: 'live',
      bassDb: 2.0,
      midDb: 2.5,
      presenceDb: 3.5,
      trebleDb: 2.0,
      preampDb: 1.5,
      compressorOn: true,
    };
  }
  const combined = `${title || ''} ${author || ''}`.toLowerCase();

  // Voice / Podcast / Story / News / Review -> crisp vocal presence, clean low end
  if (
    /truyện ma|kể chuyện|sách nói|podcast|thời sự|tin tức|phỏng vấn|talkshow|hồ sơ|review phim|phân tích|thuyết minh|audiobook|interview|news/i.test(
      combined
    )
  ) {
    return {
      profileId: 'voice',
      bassDb: 1.5,
      midDb: 3.8,
      presenceDb: 4.8,
      trebleDb: 2.2,
      preampDb: 2.0,
      compressorOn: true,
    };
  }

  // Music / Remix / EDM / MV / Lofi / Concert -> rich sub-bass & sparkling airy highs
  if (
    /remix|edm|vinahouse|nonstop|bass|mv|official music|lyric|lofi|beats|piano|acoustic|nhạc|ca khúc|concert|live session|song|album|theme music|ost/i.test(
      combined
    )
  ) {
    return {
      profileId: 'music',
      bassDb: 5.5,
      midDb: 1.5,
      presenceDb: 3.2,
      trebleDb: 4.2,
      preampDb: 2.5,
      compressorOn: true,
    };
  }

  // Gaming / Action / Trailer / Cinema -> wide punchy sub-bass & sharp spatial detail
  if (
    /\b(gta|game|gaming|gameplay|boss|phantom blade|dead space|valorant|pubg|minecraft|trailer|movie|highlight|esports|fps)\b|liên quân/i.test(
      (title || '').toLowerCase()
    )
  ) {
    return {
      profileId: 'gaming',
      bassDb: 4.5,
      midDb: 2.2,
      presenceDb: 4.0,
      trebleDb: 3.5,
      preampDb: 2.0,
      compressorOn: true,
    };
  }

  // Default balanced cinema mastering (subtle warmth + vocal clarity + studio sheen)
  return {
    profileId: 'balanced',
    bassDb: 3.5,
    midDb: 2.0,
    presenceDb: 3.5,
    trebleDb: 3.0,
    preampDb: 2.0,
    compressorOn: true,
  };
}

// ==================== REAL-TIME YOUTUBE LIVE CHAT PARSER ====================

export interface YTLiveChatMessageRun {
  text?: string;
  emojiUrl?: string;
  emojiAlt?: string;
}

export interface YTLiveChatMessage {
  id: string;
  author: string;
  authorAvatar: string;
  text: string;
  runs?: YTLiveChatMessageRun[];
  timestampMs: number;
  timestampText?: string;
  videoOffsetMs?: number;
  sortTimestampMs?: number;
  isCreator?: boolean;
  isModerator?: boolean;
  isMember?: boolean;
  badgeLabel?: string;
  superChatAmount?: string;
  isUserOwned?: boolean;
}

export interface YTLiveChatParseResult {
  messages: YTLiveChatMessage[];
  nextContinuation: string;
  timeoutMs: number;
  isReplay: boolean;
  reloadTokens: {
    top?: string;
    live?: string;
  };
}

/**
 * Extracts `ytInitialData` JSON object from YouTube `https://www.youtube.com/live_chat?is_popout=1&v=<id>`
 * or `https://www.youtube.com/live_chat_replay?is_popout=1&v=<id>` HTML.
 */
export function extractInitialLiveChatJsonFromHtml(html: string): any | null {
  if (!html || typeof html !== 'string') return null;
  const markers = ['window["ytInitialData"] = ', 'var ytInitialData = '];
  for (const marker of markers) {
    const startIdx = html.indexOf(marker);
    if (startIdx === -1) continue;
    const after = html.slice(startIdx + marker.length);
    const endIdx = after.indexOf(';</script>');
    if (endIdx === -1) continue;
    const rawJson = after.slice(0, endIdx).trim();
    try {
      return JSON.parse(rawJson);
    } catch {
      continue;
    }
  }
  return null;
}

function parseLiveChatRuns(messageObj: any): { text: string; runs: YTLiveChatMessageRun[] } {
  const runs: YTLiveChatMessageRun[] = [];
  const textParts: string[] = [];
  if (typeof messageObj?.simpleText === 'string') {
    const t = messageObj.simpleText;
    return { text: t, runs: [{ text: t }] };
  }
  const rawRuns = Array.isArray(messageObj?.runs) ? messageObj.runs : [];
  for (const r of rawRuns) {
    if (typeof r?.text === 'string') {
      runs.push({ text: r.text });
      textParts.push(r.text);
    } else if (r?.emoji) {
      const emoji = r.emoji;
      const thumbs = emoji.image?.thumbnails;
      const emojiUrl = normalizeYouTubeAvatarUrl(
        Array.isArray(thumbs) && thumbs.length > 0 ? thumbs[thumbs.length - 1]?.url : ''
      );
      const label =
        emoji.emojiId && emoji.emojiId.length <= 4
          ? emoji.emojiId
          : emoji.shortcuts?.[0] || emoji.image?.accessibility?.accessibilityData?.label || '';
      if (emojiUrl) {
        runs.push({ emojiUrl, emojiAlt: label || 'emoji' });
      } else if (label) {
        runs.push({ text: label });
      }
      if (label) textParts.push(label);
    }
  }
  return { text: textParts.join('').trim(), runs };
}

function parseLiveChatBadges(rawBadges: any): {
  isCreator: boolean;
  isModerator: boolean;
  isMember: boolean;
  badgeLabel: string;
} {
  let isCreator = false;
  let isModerator = false;
  let isMember = false;
  let badgeLabel = '';

  if (!Array.isArray(rawBadges)) {
    return { isCreator, isModerator, isMember, badgeLabel };
  }

  for (const b of rawBadges) {
    const r = b?.liveChatAuthorBadgeRenderer;
    if (!r) continue;
    const iconType = String(r.icon?.iconType || '').toUpperCase();
    const tooltip = String(r.tooltip || '').trim();
    if (iconType === 'OWNER') {
      isCreator = true;
      badgeLabel = tooltip || 'Chủ kênh';
    } else if (iconType === 'MODERATOR') {
      isModerator = true;
      if (!badgeLabel) badgeLabel = tooltip || 'Mod';
    } else if (r.customThumbnail || /member|hội viên/i.test(tooltip)) {
      isMember = true;
      if (!badgeLabel) badgeLabel = tooltip || 'Hội viên';
    }
  }
  return { isCreator, isModerator, isMember, badgeLabel };
}

function formatReplayOffsetMs(offsetMs: number): string {
  if (!Number.isFinite(offsetMs) || offsetMs < 0) return '';
  const totalSec = Math.floor(offsetMs / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Parses real-time YouTube live chat & Live Chat Replay messages + next continuation from:
 * - Initial `live_chat` or `live_chat_replay` HTML `ytInitialData` (`contents.liveChatRenderer`)
 * - Polling `POST /youtubei/v1/live_chat/get_live_chat` or `get_live_chat_replay` (`continuationContents.liveChatContinuation`)
 */
export function parseYouTubeLiveChatPayload(payload: any): YTLiveChatParseResult {
  const root =
    payload?.continuationContents?.liveChatContinuation ||
    payload?.contents?.liveChatRenderer ||
    null;

  if (!root || typeof root !== 'object') {
    return { messages: [], nextContinuation: '', timeoutMs: 3500, isReplay: false, reloadTokens: {} };
  }

  let isReplay = Boolean(root.isReplay);
  const actions = Array.isArray(root.actions) ? root.actions : [];
  const messages: YTLiveChatMessage[] = [];
  const seen = new Set<string>();

  for (const action of actions) {
    const replayWrapper = action?.replayChatItemAction;
    if (replayWrapper) {
      isReplay = true;
    }
    const rawOffsetMs = replayWrapper ? Number(replayWrapper.videoOffsetTimeMsec) : NaN;
    const videoOffsetMs =
      Number.isFinite(rawOffsetMs) && rawOffsetMs >= 0 ? Math.floor(rawOffsetMs) : undefined;

    const innerActions = Array.isArray(replayWrapper?.actions)
      ? replayWrapper.actions
      : [action];

    for (const inner of innerActions) {
      const item = inner?.addChatItemAction?.item;
      if (!item || typeof item !== 'object') continue;

      const textRenderer = item.liveChatTextMessageRenderer;
      const paidRenderer = item.liveChatPaidMessageRenderer;
      const memberRenderer = item.liveChatMembershipItemRenderer;
      const r = textRenderer || paidRenderer || memberRenderer;
      if (!r) continue;

      const id = String(r.id || '').trim();
      if (!id || seen.has(id)) continue;

      const author = extractRunsText(r.authorName) || 'Viewer';
      const thumbs = r.authorPhoto?.thumbnails;
      const authorAvatar = normalizeYouTubeAvatarUrl(
        Array.isArray(thumbs) && thumbs.length > 0 ? thumbs[thumbs.length - 1]?.url : ''
      );
      const { text, runs } = parseLiveChatRuns(r.message || r.headerSubtext);
      const superChatAmount = paidRenderer ? extractRunsText(paidRenderer.purchaseAmountText) : '';
      const finalText = text || (superChatAmount ? `Super Chat ${superChatAmount}` : '');
      if (!finalText && runs.length === 0) continue;

      const rawTsUsec = Number(r.timestampUsec);
      const timestampMs =
        Number.isFinite(rawTsUsec) && rawTsUsec > 0
          ? Math.floor(rawTsUsec / 1000)
          : 0;
      const rawTimestampText = extractRunsText(r.timestampText).trim();
      const timestampText =
        rawTimestampText ||
        (videoOffsetMs !== undefined ? formatReplayOffsetMs(videoOffsetMs) : '');

      const badges = parseLiveChatBadges(r.authorBadges);

      seen.add(id);
      messages.push({
        id,
        author,
        authorAvatar,
        text: finalText,
        runs: runs.length > 0 ? runs : undefined,
        timestampMs,
        timestampText: timestampText || undefined,
        videoOffsetMs,
        isCreator: badges.isCreator,
        isModerator: badges.isModerator,
        isMember: badges.isMember,
        badgeLabel: badges.badgeLabel || undefined,
        superChatAmount: superChatAmount || undefined,
      });
    }
  }

  let nextContinuation = '';
  let timeoutMs = 3500;
  const continuations = Array.isArray(root.continuations) ? root.continuations : [];
  for (const c of continuations) {
    if (c?.liveChatReplayContinuationData?.continuation) {
      isReplay = true;
      nextContinuation = String(c.liveChatReplayContinuationData.continuation);
      const rawTimeout = Number(c.liveChatReplayContinuationData.timeUntilLastMessageMsec);
      if (Number.isFinite(rawTimeout) && rawTimeout > 0) {
        timeoutMs = Math.max(2500, Math.min(6000, rawTimeout));
      }
      break;
    }
    const data =
      c?.invalidationContinuationData ||
      c?.timedContinuationData ||
      c?.reloadContinuationData;
    if (data?.continuation) {
      nextContinuation = String(data.continuation);
      const rawTimeout = Number(data.timeoutMs);
      if (Number.isFinite(rawTimeout) && rawTimeout > 0) {
        timeoutMs = Math.max(2000, Math.min(5500, rawTimeout));
      }
      break;
    }
  }

  const reloadTokens: { top?: string; live?: string } = {};
  const subMenu =
    root.header?.liveChatHeaderRenderer?.viewSelector?.sortFilterSubMenuRenderer?.subMenuItems;
  if (Array.isArray(subMenu)) {
    const topCont = subMenu[0]?.continuation?.reloadContinuationData?.continuation;
    const liveCont = subMenu[1]?.continuation?.reloadContinuationData?.continuation;
    if (typeof topCont === 'string' && topCont) reloadTokens.top = topCont;
    if (typeof liveCont === 'string' && liveCont) reloadTokens.live = liveCont;
  }

  return {
    messages,
    nextContinuation,
    timeoutMs,
    isReplay,
    reloadTokens,
  };
}

/**
 * Merges real-time YouTube live chat messages with user-posted community live chat messages,
 * deduplicating by ID, ordering chronologically (oldest -> newest), and capping buffer size.
 */
export function mergeLiveChatMessages(
  ytMessages: YTLiveChatMessage[],
  userMessages: YTLiveChatMessage[],
  maxItems = 180
): YTLiveChatMessage[] {
  const byId = new Map<string, { msg: YTLiveChatMessage; order: number }>();
  let seq = 0;
  for (const m of ytMessages) {
    if (!m?.id) continue;
    const prev = byId.get(m.id);
    byId.set(m.id, { msg: m, order: prev ? prev.order : seq++ });
  }
  for (const m of userMessages) {
    if (!m?.id) continue;
    const prev = byId.get(m.id);
    byId.set(m.id, { msg: m, order: prev ? prev.order : seq++ });
  }
  const combined = Array.from(byId.values())
    .sort((a, b) => {
      const tsA = a.msg.sortTimestampMs ?? a.msg.videoOffsetMs ?? a.msg.timestampMs;
      const tsB = b.msg.sortTimestampMs ?? b.msg.videoOffsetMs ?? b.msg.timestampMs;
      if (tsA > 0 && tsB > 0 && tsA !== tsB) return tsA - tsB;
      return a.order - b.order;
    })
    .map((entry) => entry.msg);

  if (combined.length <= maxItems) {
    return combined;
  }

  // Never evict user-owned messages when high-traffic live chat trims the rolling buffer
  const tail = combined.slice(combined.length - maxItems);
  const tailIds = new Set(tail.map((m) => m.id));
  const preservedOwned = combined.filter((m) => m.isUserOwned && !tailIds.has(m.id));
  if (preservedOwned.length === 0) return tail;
  const keepTailCount = Math.max(1, maxItems - preservedOwned.length);
  return [...preservedOwned, ...tail.slice(tail.length - keepTailCount)];
}

/**
 * Formats a live chat timestamp with second-level precision (`HH:MM:SS`) for real-time streams,
 * or preserves video offset timecodes (`12:34` / `1:12:34`) for Live Chat Replay.
 */
export function formatLiveChatClockTime(
  timestampMs?: number,
  fallbackText?: string,
  preferFallbackText = false
): string {
  const cleanFallback = String(fallbackText || '').trim();
  if (preferFallbackText && cleanFallback) {
    return cleanFallback;
  }
  if (typeof timestampMs === 'number' && Number.isFinite(timestampMs) && timestampMs > 0) {
    const d = new Date(timestampMs);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }
  return cleanFallback;
}

/**
 * Selects the replay chat messages that should be visible at the current video playback time,
 * preventing replay batches from jumping ahead while paused or dumping 30+ seconds of chat at once.
 */
export function selectVisibleReplayMessages(
  buffer: YTLiveChatMessage[],
  playbackMs: number,
  maxVisible = 180
): YTLiveChatMessage[] {
  if (buffer.length === 0) return [];
  const hasTimedOffsets = buffer.some(
    (m) => typeof m.videoOffsetMs === 'number' && Number.isFinite(m.videoOffsetMs) && m.videoOffsetMs >= 0
  );
  if (!hasTimedOffsets) {
    return buffer.length > maxVisible ? buffer.slice(buffer.length - maxVisible) : buffer;
  }

  const safePlaybackMs = Number.isFinite(playbackMs) && playbackMs > 0 ? playbackMs : 0;
  // Before playback starts (0s), show a small opening preview (up to 16 earliest messages) so chat is immediately informative without jumping
  if (safePlaybackMs <= 0) {
    const openingCutoff = Math.min(buffer.length, 16);
    const earliestOffset = buffer[0]?.videoOffsetMs ?? 0;
    const withinIntro = buffer.filter(
      (m) => m.isUserOwned || (typeof m.videoOffsetMs === 'number' && m.videoOffsetMs <= earliestOffset + 15000)
    );
    const preview = withinIntro.length > 0 ? withinIntro.slice(0, 24) : buffer.slice(0, openingCutoff);
    return preview.length > maxVisible ? preview.slice(preview.length - maxVisible) : preview;
  }

  const horizonMs = safePlaybackMs + 1500;
  const visible = buffer.filter(
    (m) =>
      m.isUserOwned ||
      typeof m.videoOffsetMs !== 'number' ||
      !Number.isFinite(m.videoOffsetMs) ||
      m.videoOffsetMs <= horizonMs
  );

  if (visible.length === 0) {
    // If playbackMs is slightly before the first buffered replay message, keep a subtle 1-8 message lead-in instead of flashing empty
    const firstOffset = buffer[0]?.videoOffsetMs ?? 0;
    if (firstOffset > safePlaybackMs && firstOffset - safePlaybackMs <= 30000) {
      return buffer.slice(0, Math.min(8, buffer.length));
    }
    return [];
  }

  return visible.length > maxVisible ? visible.slice(visible.length - maxVisible) : visible;
}

/**
 * Determines whether the user scrubbed/seeked far enough away from the active replay window
 * to require fetching a fresh replay continuation at the new playback offset.
 */
export function shouldResetReplayCursor(
  lastFetchedOffsetMs: number,
  currentPlaybackMs: number,
  thresholdMs = 20000
): boolean {
  if (!Number.isFinite(lastFetchedOffsetMs) || lastFetchedOffsetMs < 0) return false;
  if (!Number.isFinite(currentPlaybackMs) || currentPlaybackMs < 0) return false;
  return Math.abs(currentPlaybackMs - lastFetchedOffsetMs) > thresholdMs;
}

/**
 * Computes the largest exact targetAspect (16:9) box that fits completely inside a stage container
 * without zooming or cropping top/bottom content on ultrawide / 20:9 landscape mobile viewports.
 */
export function computeContainedVideoBox(
  containerWidth: number,
  containerHeight: number,
  targetAspect = 16 / 9
): { width: number; height: number } {
  const cw = Number.isFinite(containerWidth) && containerWidth > 0 ? containerWidth : 0;
  const ch = Number.isFinite(containerHeight) && containerHeight > 0 ? containerHeight : 0;
  const aspect = Number.isFinite(targetAspect) && targetAspect > 0 ? targetAspect : 16 / 9;
  if (cw === 0 || ch === 0) return { width: 0, height: 0 };
  const containerAspect = cw / ch;
  if (containerAspect > aspect) {
    // Container is wider than 16:9 (e.g. 20:9 landscape phone fullscreen or max-h constrained bar)
    const height = ch;
    const width = Math.round(height * aspect);
    return { width: Math.min(cw, width), height };
  }
  // Container is taller or equal to 16:9 -> fit full width
  const width = cw;
  const height = Math.round(width / aspect);
  return { width, height: Math.min(ch, height) };
}

export function buildYouTubeShareUrl(
  videoId: string,
  includeTimestamp: boolean,
  currentTimeSec: number
): string {
  const cleanId = extractYouTubeVideoId(videoId) || String(videoId || '').trim();
  if (!cleanId) return 'https://youtu.be/';
  const sec = Math.max(0, Math.floor(Number.isFinite(currentTimeSec) ? currentTimeSec : 0));
  if (includeTimestamp && sec > 0) {
    return `https://youtu.be/${cleanId}?t=${sec}`;
  }
  return `https://youtu.be/${cleanId}`;
}

export function buildYouTubeEmbedCode(
  videoId: string,
  includeTimestamp: boolean,
  currentTimeSec: number
): string {
  const cleanId = extractYouTubeVideoId(videoId) || String(videoId || '').trim();
  const sec = Math.max(0, Math.floor(Number.isFinite(currentTimeSec) ? currentTimeSec : 0));
  const query = includeTimestamp && sec > 0 ? `?start=${sec}` : '';
  return `<iframe width="560" height="315" src="https://www.youtube.com/embed/${cleanId}${query}" title="YouTube video player" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>`;
}

export interface YTSharePlatformLink {
  id: 'messenger' | 'whatsapp' | 'facebook' | 'gmail' | 'telegram' | 'x' | 'sms';
  label: string;
  href: string;
}

export function buildSharePlatformLinks(shareUrl: string, title: string): YTSharePlatformLink[] {
  const u = encodeURIComponent(shareUrl);
  const t = encodeURIComponent(title || 'OmniTube Video');
  const combined = encodeURIComponent(`${title ? `${title} — ` : ''}${shareUrl}`);
  return [
    {
      id: 'messenger',
      label: 'Messenger',
      href: `https://www.facebook.com/dialog/send?link=${u}&app_id=87741124305&redirect_uri=${u}`,
    },
    {
      id: 'whatsapp',
      label: 'WhatsApp',
      href: `https://api.whatsapp.com/send?text=${combined}`,
    },
    {
      id: 'facebook',
      label: 'Bảng tin',
      href: `https://www.facebook.com/sharer/sharer.php?u=${u}`,
    },
    {
      id: 'gmail',
      label: 'Gmail',
      href: `mailto:?subject=${t}&body=${combined}`,
    },
    {
      id: 'telegram',
      label: 'Telegram',
      href: `https://t.me/share/url?url=${u}&text=${t}`,
    },
    {
      id: 'x',
      label: 'X',
      href: `https://twitter.com/intent/tweet?url=${u}&text=${t}`,
    },
    {
      id: 'sms',
      label: 'Tin nhắn',
      href: `sms:?body=${combined}`,
    },
  ];
}

export interface InVideoHudVisibilityState {
  isPlaying: boolean;
  hudAwake: boolean;
  isScrubbing: boolean;
  showSettings: boolean;
  screenLocked: boolean;
  isDragging: boolean;
  isHolding2x?: boolean;
}

/**
 * Determines whether the unified modern in-video control HUD should be shown.
 * Hides cleanly during active playback once idle, during drag-down minimize,
 * screen-lock, or 2x hold-speedup; always visible when paused, scrubbing, or in settings.
 */
export function shouldShowInVideoHud(state: InVideoHudVisibilityState): boolean {
  if (state.screenLocked || state.isDragging || state.isHolding2x) return false;
  return !state.isPlaying || state.hudAwake || state.isScrubbing || state.showSettings;
}

export type VideoSurfaceTapAction = 'show-hud' | 'hide-hud' | 'toggle-play';

/**
 * Resolves single-tap behavior on the empty video stage:
 * - Touch while playing: toggles HUD visibility without abruptly pausing playback.
 * - Touch while paused: starts playback immediately.
 * - Mouse/pen: toggles play/pause immediately (classic desktop player ergonomics).
 */
export function resolveVideoSurfaceTapAction(params: {
  pointerType: string;
  isPlaying: boolean;
  hudAwake: boolean;
}): VideoSurfaceTapAction {
  if (params.pointerType === 'touch' && params.isPlaying) {
    return params.hudAwake ? 'hide-hud' : 'show-hud';
  }
  return 'toggle-play';
}

/**
 * Computes vertical overscan (px per top/bottom edge) for the YouTube embed iframe.
 * Inside a taller 16:9-width iframe (`height: calc(100% + 2*P); top: -P`), YouTube's
 * 16:9 <video> remains pixel-exact 1:1 centered while YouTube's top chrome (title,
 * avatar, (i) badge) and bottom chrome (Share, Watch Later, More Videos, YouTube logo)
 * are physically clipped outside the visible overflow-hidden stage.
 * Drops to 0 when user explicitly enables YouTube CC subtitles so captions stay visible.
 */
export function computeYouTubeIframeOverscanPx(params: {
  isMiniPlayer: boolean;
  captionsOn: boolean;
  apiFailed?: boolean;
}): number {
  if (params.apiFailed || params.captionsOn) return 0;
  return params.isMiniPlayer ? 120 : 150;
}

export type PlayToggleCommand = 'queue-until-ready' | 'pause' | 'restart-and-play' | 'play';

/**
 * Resolves the exact zero-latency command when the user presses Play/Pause.
 * Guarantees early clicks before iframe `onReady` are queued cleanly instead of freezing.
 */
export function computePlayToggleCommand(params: {
  isYtReady: boolean;
  hasPlayerApi: boolean;
  ytState: number | null | undefined;
  isPlaying: boolean;
}): PlayToggleCommand {
  if (!params.hasPlayerApi || !params.isYtReady) {
    return 'queue-until-ready';
  }
  if (params.ytState === 1 || params.isPlaying) {
    return 'pause';
  }
  if (params.ytState === 0) {
    return 'restart-and-play';
  }
  return 'play';
}

export type PlaybackRecoveryAction = 'none' | 'wait' | 'retry-play' | 'muted-kickstart' | 'give-up';

/**
 * Prevents the Play button from ever hanging on mobile Chrome/Safari when an unmuted
 * cross-origin `playVideo()` call is delayed or rejected by autoplay policy.
 */
export function resolvePlaybackRecoveryAction(params: {
  awaitingPlaySinceMs: number | null;
  nowMs: number;
  ytState: number | null | undefined;
  isMuted: boolean;
  retriedPlay: boolean;
  retriedMuted: boolean;
}): PlaybackRecoveryAction {
  if (params.awaitingPlaySinceMs === null) return 'none';
  // Already playing or actively buffering stream bytes -> no intervention needed yet
  if (params.ytState === 1) return 'none';
  const elapsed = params.nowMs - params.awaitingPlaySinceMs;
  if (params.ytState === 3) {
    // Buffering is normal up to 2.8s; only clear stuck spinner if stalled longer
    return elapsed >= 2800 ? 'give-up' : 'wait';
  }
  if (elapsed < 420) return 'wait';
  if (!params.retriedPlay && elapsed < 950) return 'retry-play';
  if (!params.isMuted && !params.retriedMuted && elapsed >= 950 && elapsed < 2200) {
    return 'muted-kickstart';
  }
  if (elapsed >= 2200) return 'give-up';
  return 'wait';
}

/**
 * Keeps UI play/pause state synchronized with the real YouTube iframe state even if
 * a mobile browser drops or throttles an `onStateChange` callback.
 */
export function reconcilePlaybackEngineState(params: {
  ytState: number | null | undefined;
  currentIsPlaying: boolean;
  lastUserToggleAtMs: number;
  nowMs: number;
  graceMs?: number;
}): { shouldUpdate: boolean; nextIsPlaying: boolean; clearBuffering: boolean } {
  const grace = params.graceMs ?? 650;
  if (params.nowMs - params.lastUserToggleAtMs < grace) {
    return { shouldUpdate: false, nextIsPlaying: params.currentIsPlaying, clearBuffering: false };
  }
  if (params.ytState === 1 && !params.currentIsPlaying) {
    return { shouldUpdate: true, nextIsPlaying: true, clearBuffering: true };
  }
  if ((params.ytState === 2 || params.ytState === 0 || params.ytState === 5) && params.currentIsPlaying) {
    return { shouldUpdate: true, nextIsPlaying: false, clearBuffering: true };
  }
  return { shouldUpdate: false, nextIsPlaying: params.currentIsPlaying, clearBuffering: false };
}






