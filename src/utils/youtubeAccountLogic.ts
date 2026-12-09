/**
 * Pure decoupled business logic for YouTube Hi-Fi Account, History, Liked Videos,
 * Watch Later, and Channel Subscriptions.
 * Schema bounds mirror firebase-blueprint.json verbatim so client mutations never violate rules.
 */

export const BLUEPRINT_LIMITS = {
  UID_MAX: 128,
  EMAIL_MAX: 254,
  DISPLAY_NAME_MAX: 100,
  VIDEO_ID_MAX: 32,
  CHANNEL_ID_MAX: 128,
  TITLE_MAX: 300,
  AUTHOR_MAX: 150,
  HANDLE_MAX: 100,
  URL_MAX: 500,
  SUBSCRIBER_TEXT_MAX: 80,
  MAX_SECONDS: 86400,
  SAFE_ID_REGEX: /^[a-zA-Z0-9_-]+$/,
} as const;

export interface SyncedWatchHistoryRecord {
  videoId: string;
  title: string;
  author: string;
  authorAvatar: string;
  cover: string;
  url: string;
  duration: number;
  watchedSeconds: number;
  updatedAtMs: number;
}

export interface SyncedSavedVideoRecord {
  videoId: string;
  title: string;
  author: string;
  authorAvatar: string;
  cover: string;
  url: string;
  duration: number;
  updatedAtMs: number;
}

export interface SyncedSubscriptionRecord {
  channelId: string;
  name: string;
  handle: string;
  avatar: string;
  subscriberText: string;
  verified: boolean;
  updatedAtMs: number;
}

export function clampString(val: unknown, maxLen: number, fallback = ''): string {
  const str = typeof val === 'string' ? val.trim() : '';
  const safe = str.length > 0 ? str : fallback;
  return safe.length > maxLen ? safe.slice(0, maxLen) : safe;
}

export function clampSeconds(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(BLUEPRINT_LIMITS.MAX_SECONDS, Math.floor(n));
}

export function normalizeSafeId(
  raw: string,
  maxLen: number = BLUEPRINT_LIMITS.CHANNEL_ID_MAX
): string {
  const cleaned = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : 'ch_default';
}

export function normalizeSafeVideoId(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (BLUEPRINT_LIMITS.SAFE_ID_REGEX.test(trimmed) && trimmed.length <= BLUEPRINT_LIMITS.VIDEO_ID_MAX) {
    return trimmed;
  }
  return normalizeSafeId(trimmed, BLUEPRINT_LIMITS.VIDEO_ID_MAX);
}

export function sanitizeWatchHistoryInput(input: {
  videoId: string;
  title: string;
  author: string;
  authorAvatar?: string;
  cover?: string;
  url?: string;
  duration?: number;
  watchedSeconds?: number;
  updatedAtMs?: number;
}): SyncedWatchHistoryRecord {
  const videoId = normalizeSafeVideoId(input.videoId);
  const duration = clampSeconds(input.duration);
  const rawWatched = clampSeconds(input.watchedSeconds);
  const watchedSeconds = duration > 0 ? Math.min(rawWatched, duration) : rawWatched;
  return {
    videoId,
    title: clampString(input.title, BLUEPRINT_LIMITS.TITLE_MAX, 'YouTube Video'),
    author: clampString(input.author, BLUEPRINT_LIMITS.AUTHOR_MAX, 'YouTube'),
    authorAvatar: clampString(input.authorAvatar, BLUEPRINT_LIMITS.URL_MAX, ''),
    cover: clampString(
      input.cover,
      BLUEPRINT_LIMITS.URL_MAX,
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
    ),
    url: clampString(
      input.url,
      BLUEPRINT_LIMITS.URL_MAX,
      `https://www.youtube.com/watch?v=${videoId}`
    ),
    duration,
    watchedSeconds,
    updatedAtMs:
      typeof input.updatedAtMs === 'number' && Number.isFinite(input.updatedAtMs)
        ? input.updatedAtMs
        : Date.now(),
  };
}

export function sanitizeSavedVideoInput(input: {
  videoId: string;
  title: string;
  author: string;
  authorAvatar?: string;
  cover?: string;
  url?: string;
  duration?: number;
  updatedAtMs?: number;
}): SyncedSavedVideoRecord {
  const videoId = normalizeSafeVideoId(input.videoId);
  return {
    videoId,
    title: clampString(input.title, BLUEPRINT_LIMITS.TITLE_MAX, 'YouTube Video'),
    author: clampString(input.author, BLUEPRINT_LIMITS.AUTHOR_MAX, 'YouTube'),
    authorAvatar: clampString(input.authorAvatar, BLUEPRINT_LIMITS.URL_MAX, ''),
    cover: clampString(
      input.cover,
      BLUEPRINT_LIMITS.URL_MAX,
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
    ),
    url: clampString(
      input.url,
      BLUEPRINT_LIMITS.URL_MAX,
      `https://www.youtube.com/watch?v=${videoId}`
    ),
    duration: clampSeconds(input.duration),
    updatedAtMs:
      typeof input.updatedAtMs === 'number' && Number.isFinite(input.updatedAtMs)
        ? input.updatedAtMs
        : Date.now(),
  };
}

export function sanitizeSubscriptionInput(input: {
  channelId?: string;
  name: string;
  handle?: string;
  avatar?: string;
  subscriberText?: string;
  verified?: boolean;
  updatedAtMs?: number;
}): SyncedSubscriptionRecord {
  const name = clampString(input.name, BLUEPRINT_LIMITS.AUTHOR_MAX, 'YouTube Channel');
  const channelId = normalizeSafeId(
    input.channelId || input.handle || name,
    BLUEPRINT_LIMITS.CHANNEL_ID_MAX
  );
  return {
    channelId,
    name,
    handle: clampString(input.handle, BLUEPRINT_LIMITS.HANDLE_MAX, ''),
    avatar: clampString(input.avatar, BLUEPRINT_LIMITS.URL_MAX, ''),
    subscriberText: clampString(input.subscriberText, BLUEPRINT_LIMITS.SUBSCRIBER_TEXT_MAX, ''),
    verified: Boolean(input.verified),
    updatedAtMs:
      typeof input.updatedAtMs === 'number' && Number.isFinite(input.updatedAtMs)
        ? input.updatedAtMs
        : Date.now(),
  };
}

/**
 * Compute progress bar percentage (0..100) for watched video thumbnails (like real YouTube red progress bar).
 */
export function computeWatchProgressPercent(watchedSeconds: number, duration: number): number {
  if (!Number.isFinite(watchedSeconds) || !Number.isFinite(duration) || duration <= 0 || watchedSeconds <= 0) {
    return 0;
  }
  const pct = (watchedSeconds / duration) * 100;
  if (pct >= 96) return 100;
  return Math.max(2, Math.min(100, Math.round(pct)));
}

/**
 * Determine whether a video should resume from saved watchedSeconds or restart from 0.
 * Videos within 10s of the end or < 5s in restart cleanly from 0.
 */
export function resolveResumeTimestamp(watchedSeconds: number, duration: number): number {
  if (!Number.isFinite(watchedSeconds) || watchedSeconds < 5) return 0;
  if (Number.isFinite(duration) && duration > 20 && watchedSeconds >= duration - 10) return 0;
  return Math.floor(watchedSeconds);
}

/**
 * Merge local guest history with cloud history (keeping newest updatedAtMs per videoId, sorted desc).
 */
export function mergeHistoryRecords(
  cloudItems: SyncedWatchHistoryRecord[],
  localItems: SyncedWatchHistoryRecord[],
  maxItems = 100
): SyncedWatchHistoryRecord[] {
  const map = new Map<string, SyncedWatchHistoryRecord>();
  for (const item of [...localItems, ...cloudItems]) {
    const existing = map.get(item.videoId);
    if (!existing || item.updatedAtMs > existing.updatedAtMs) {
      map.set(item.videoId, item);
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
    .slice(0, maxItems);
}

/**
 * Filter watch history by keyword across title or channel name (accent-insensitive for Vietnamese).
 */
export function filterHistoryByQuery(
  items: SyncedWatchHistoryRecord[],
  query: string
): SyncedWatchHistoryRecord[] {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  const q = norm(query);
  if (!q) return items;
  return items.filter((item) => norm(item.title).includes(q) || norm(item.author).includes(q));
}

export interface ProgressSyncSnapshot {
  syncedAt: number;
  watchedSeconds: number;
  duration: number;
  title: string;
  author: string;
}

/**
 * Determines whether a watch-progress Firestore write should be skipped to avoid
 * redundant back-to-back writes (e.g. click handler + Watch view mount effect + player state event).
 */
export function shouldSkipDuplicateProgressSync(
  prev: ProgressSyncSnapshot | undefined,
  next: { watchedSeconds: number; duration: number; title: string; author: string },
  forceSync: boolean,
  nowMs: number
): boolean {
  if (!prev) return false;
  const elapsed = nowMs - prev.syncedAt;
  if (!forceSync) {
    return elapsed < 8000;
  }
  const sameMetadata =
    prev.title === next.title &&
    prev.author === next.author &&
    prev.duration === next.duration;
  const samePosition = Math.abs(prev.watchedSeconds - next.watchedSeconds) < 2;
  return elapsed < 2500 && sameMetadata && samePosition;
}

/**
 * Per-document-path FIFO async serial queue.
 * Guarantees concurrent writes to the same Firestore document never overlap,
 * preventing duplicate CREATE races that would illegally mutate immutable createdAt fields.
 */
export function createPathWriteQueue() {
  const tails = new Map<string, Promise<unknown>>();

  const enqueue = <T>(path: string, task: () => Promise<T>): Promise<T> => {
    const previous = tails.get(path) ?? Promise.resolve();
    const run = previous.catch(() => undefined).then(() => task());
    const tracked = run.finally(() => {
      if (tails.get(path) === tracked) {
        tails.delete(path);
      }
    });
    tails.set(path, tracked);
    return run;
  };

  const pendingCount = () => tails.size;

  return { enqueue, pendingCount };
}

// ==================== STRICT CREATE / UPDATE PAYLOAD BUILDERS ====================
// Keys mirror firestore.rules verbatim: UPDATE payloads NEVER include immutable fields
// (uid, email, videoId, channelId, createdAt).

export function buildUserProfileCreatePayload<TTime>(
  uid: string,
  email: string,
  displayName: string,
  photoURL: string,
  nowTimestamp: TTime
) {
  return {
    uid: clampString(uid, BLUEPRINT_LIMITS.UID_MAX),
    email: clampString(email, BLUEPRINT_LIMITS.EMAIL_MAX),
    displayName: clampString(displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX, 'YouTube User'),
    photoURL: clampString(photoURL, BLUEPRINT_LIMITS.URL_MAX, ''),
    historyPaused: false,
    createdAt: nowTimestamp,
    updatedAt: nowTimestamp,
  };
}

export function buildUserProfileUpdatePayload<TTime>(
  displayName: string,
  photoURL: string,
  nowTimestamp: TTime
) {
  return {
    displayName: clampString(displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX, 'YouTube User'),
    photoURL: clampString(photoURL, BLUEPRINT_LIMITS.URL_MAX, ''),
    updatedAt: nowTimestamp,
  };
}

export function buildHistoryCreatePayload<TTime>(
  uid: string,
  safe: SyncedWatchHistoryRecord,
  nowTimestamp: TTime
) {
  return {
    uid: clampString(uid, BLUEPRINT_LIMITS.UID_MAX),
    videoId: safe.videoId,
    title: safe.title,
    author: safe.author,
    authorAvatar: safe.authorAvatar,
    cover: safe.cover,
    url: safe.url,
    duration: safe.duration,
    watchedSeconds: safe.watchedSeconds,
    createdAt: nowTimestamp,
    updatedAt: nowTimestamp,
  };
}

export function buildHistoryUpdatePayload<TTime>(
  safe: SyncedWatchHistoryRecord,
  nowTimestamp: TTime
) {
  return {
    title: safe.title,
    author: safe.author,
    authorAvatar: safe.authorAvatar,
    cover: safe.cover,
    url: safe.url,
    duration: safe.duration,
    watchedSeconds: safe.watchedSeconds,
    updatedAt: nowTimestamp,
  };
}

export function buildSavedVideoCreatePayload<TTime>(
  uid: string,
  safe: SyncedSavedVideoRecord,
  nowTimestamp: TTime
) {
  return {
    uid: clampString(uid, BLUEPRINT_LIMITS.UID_MAX),
    videoId: safe.videoId,
    title: safe.title,
    author: safe.author,
    authorAvatar: safe.authorAvatar,
    cover: safe.cover,
    url: safe.url,
    duration: safe.duration,
    createdAt: nowTimestamp,
    updatedAt: nowTimestamp,
  };
}

export function buildSavedVideoUpdatePayload<TTime>(
  safe: SyncedSavedVideoRecord,
  nowTimestamp: TTime
) {
  return {
    title: safe.title,
    author: safe.author,
    authorAvatar: safe.authorAvatar,
    cover: safe.cover,
    url: safe.url,
    duration: safe.duration,
    updatedAt: nowTimestamp,
  };
}

export function buildSubscriptionCreatePayload<TTime>(
  uid: string,
  safe: SyncedSubscriptionRecord,
  nowTimestamp: TTime
) {
  return {
    uid: clampString(uid, BLUEPRINT_LIMITS.UID_MAX),
    channelId: safe.channelId,
    name: safe.name,
    handle: safe.handle,
    avatar: safe.avatar,
    subscriberText: safe.subscriberText,
    verified: safe.verified,
    createdAt: nowTimestamp,
    updatedAt: nowTimestamp,
  };
}

export function buildSubscriptionUpdatePayload<TTime>(
  safe: SyncedSubscriptionRecord,
  nowTimestamp: TTime
) {
  return {
    name: safe.name,
    handle: safe.handle,
    avatar: safe.avatar,
    subscriberText: safe.subscriberText,
    verified: safe.verified,
    updatedAt: nowTimestamp,
  };
}

