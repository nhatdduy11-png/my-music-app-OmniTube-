import { YTRealComment } from './youtubeHiFiLogic';

export interface AmbientThumbSource {
  id?: string;
  thumbnail?: string;
  maxResThumbnail?: string;
}

export interface MobileWatchMetaInput {
  handle?: string;
  likesLabel?: string;
  viewsLabel?: string;
  publishLabel?: string;
}

export interface CommentTeaserPreview {
  id: string;
  author: string;
  authorAvatar?: string;
  text: string;
  isUserOwned?: boolean;
}

/**
 * Resolves the highest-reliability thumbnail URL for Ambient Mode color-reactive
 * blurred projection behind the Watch header, player stage, and glass cards.
 */
export function resolveAmbientThumbnailUrl(source: AmbientThumbSource | null | undefined): string {
  if (!source) return '';
  const candidate = (source.thumbnail || source.maxResThumbnail || '').trim();
  if (candidate) return candidate;
  const cleanId = (source.id || '').trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(cleanId)) {
    return `https://i.ytimg.com/vi/${cleanId}/hqdefault.jpg`;
  }
  return '';
}

/**
 * Selects up to `limit` clean, non-empty comments for the YouTube Mobile
 * frosted glass Comments Teaser card (with the 2-dot carousel indicator).
 * Prioritizes user-owned comments first, then top-ranked comments.
 */
export function selectTopCommentPreviews(
  comments: readonly YTRealComment[],
  limit = 2
): CommentTeaserPreview[] {
  if (!Array.isArray(comments) || comments.length === 0 || limit <= 0) return [];

  const seen = new Set<string>();
  const valid: YTRealComment[] = [];

  for (const item of comments) {
    if (!item || item.parentId) continue;
    const cleanText = (item.text || '').replace(/\s+/g, ' ').trim();
    if (!cleanText) continue;
    const key = item.id || `${item.author}:${cleanText.slice(0, 48)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    valid.push({ ...item, text: cleanText });
  }

  const userOwned = valid.filter((c) => Boolean(c.isUserOwned));
  const others = valid.filter((c) => !c.isUserOwned);
  const ordered = [...userOwned, ...others];

  return ordered.slice(0, limit).map((c) => ({
    id: c.id,
    author: c.author || 'YouTube',
    authorAvatar: c.authorAvatar,
    text: c.text,
    isUserOwned: c.isUserOwned,
  }));
}

/**
 * Builds the ordered metadata tokens shown directly under the video title on
 * YouTube Mobile Watch (`@handle  2,2 N lượt thích  1 Tr lượt xem  1 tháng trước`).
 */
export function buildMobileWatchMetaTokens(input: MobileWatchMetaInput): {
  handle: string;
  secondaryTokens: string[];
} {
  const handle = (input.handle || '').trim();
  const secondaryTokens: string[] = [];

  const likes = (input.likesLabel || '').trim();
  const views = (input.viewsLabel || '').trim();
  const publish = (input.publishLabel || '').trim();

  if (likes) secondaryTokens.push(likes);
  if (views) secondaryTokens.push(views);
  if (publish) secondaryTokens.push(publish);

  return { handle, secondaryTokens };
}

/**
 * Computes the next active dot index for the 2-dot comment teaser preview.
 */
export function nextTeaserPreviewIndex(currentIndex: number, totalPreviews: number): number {
  if (totalPreviews <= 1) return 0;
  return (Math.max(0, currentIndex) + 1) % totalPreviews;
}

export interface CommentTeaserModeResolution {
  showDots: boolean;
  hasLiveChat: boolean;
  isReplay: boolean;
  commentsTitle: string;
  liveChatTitle: string;
}

/**
 * Authentic YouTube 2-Dot Teaser Rule:
 * - Normal videos: strictly NO 2 dots (`showDots: false`), single Comments teaser.
 * - Live streams: 2 dots (`showDots: true`) switching between "Bình luận" & "Trò chuyện trực tiếp".
 * - Past livestreams with Live Chat Replay: 2 dots (`showDots: true`) switching between
 *   "Bình luận" & "Xem lại trò chuyện trực tiếp".
 */
export function resolveCommentTeaserMode(params: {
  isLive: boolean;
  hasLiveChatReplay: boolean;
  isVi: boolean;
}): CommentTeaserModeResolution {
  const isLive = Boolean(params.isLive);
  const hasReplay = Boolean(params.hasLiveChatReplay);
  const hasLiveChat = isLive || hasReplay;
  const isReplay = !isLive && hasReplay;

  return {
    showDots: hasLiveChat,
    hasLiveChat,
    isReplay,
    commentsTitle: params.isVi ? 'Bình luận' : 'Comments',
    liveChatTitle: isLive
      ? params.isVi
        ? 'Trò chuyện trực tiếp'
        : 'Live chat'
      : params.isVi
      ? 'Xem lại trò chuyện trực tiếp'
      : 'Live chat replay',
  };
}

/**
 * Formats compact mobile video card views matching YouTube Android ("1,7 Tr", "53 N", "124")
 * without verbose "lượt xem" / "views" suffix so it sits cleanly next to the hollow play icon `▷`.
 */
function formatCompactNumericViews(n: number, isVi: boolean): string {
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n >= 1_000_000_000) {
    const v = (n / 1_000_000_000).toFixed(n >= 10_000_000_000 ? 0 : 1).replace(/\.0$/, '');
    return isVi ? `${v.replace('.', ',')} T` : `${v}B`;
  }
  if (n >= 1_000_000) {
    const v = (n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(/\.0$/, '');
    return isVi ? `${v.replace('.', ',')} Tr` : `${v}M`;
  }
  if (n >= 1_000) {
    const v = (n / 1_000).toFixed(n >= 10_000 ? 0 : 1).replace(/\.0$/, '');
    return isVi ? `${v.replace('.', ',')} N` : `${v}K`;
  }
  return String(Math.floor(n));
}

export function formatCompactMobileCardViews(
  viewText: string | undefined,
  views: number | undefined,
  isVi: boolean
): string {
  const raw = String(viewText || '').trim();
  if (raw) {
    const cleaned = raw
      .replace(/\s*(lượt xem|người đang xem|watching|views|view)\b.*$/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned) {
      // Compact full uncompacted numbers such as "26.002.940", "1,234,567", or "184500"
      if (/^\d{1,3}([.,\s]\d{3})+$/.test(cleaned) || /^\d{4,}$/.test(cleaned)) {
        const parsed = Number(cleaned.replace(/[.,\s]/g, ''));
        if (Number.isFinite(parsed) && parsed > 0) {
          return formatCompactNumericViews(parsed, isVi);
        }
      }
      return cleaned;
    }
  }
  const n = typeof views === 'number' && Number.isFinite(views) && views > 0 ? Math.floor(views) : 0;
  return formatCompactNumericViews(n, isVi);
}

