import type React from 'react';

/**
 * Pure motion-timing and transition-key helpers for Spotify-style
 * staggered list reveals when switching between playlists, albums, or queues.
 * Decoupled from DOM/React rendering for deterministic unit testing.
 */

export interface StaggerTimingOptions {
  /** Base delay before the first item starts revealing (ms). Default: 18 */
  baseDelayMs?: number;
  /** Per-item stagger step (ms). Default: 28 */
  stepMs?: number;
  /** Maximum number of items that receive progressive delay before capping. Default: 12 */
  maxStaggeredItems?: number;
  /** Slight ease-out compression so deeper rows land briskly without sluggish tails. Default: true */
  easeOutCompression?: boolean;
}

/**
 * Compute deterministic per-row animation delay in milliseconds.
 * Early rows cascade smoothly (~28ms apart like Spotify's tracklist), while
 * rows beyond `maxStaggeredItems` clamp cleanly so long playlists stay snappy.
 */
export function computeStaggerDelayMs(
  index: number,
  options: StaggerTimingOptions = {}
): number {
  const safeIndex = Number.isFinite(index) ? Math.max(0, Math.floor(index)) : 0;
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? 18);
  const stepMs = Math.max(0, options.stepMs ?? 28);
  const maxStaggeredItems = Math.max(1, Math.floor(options.maxStaggeredItems ?? 12));
  const easeOutCompression = options.easeOutCompression ?? true;

  const clampedIndex = Math.min(safeIndex, maxStaggeredItems);

  if (!easeOutCompression || clampedIndex === 0) {
    return Math.round(baseDelayMs + clampedIndex * stepMs);
  }

  // Gentle ease-out curve (index^0.88) keeps top 6 rows rhythmic while preventing
  // rows 8..12 from feeling delayed.
  const curved = Math.pow(clampedIndex, 0.88);
  return Math.round(baseDelayMs + curved * stepMs);
}

/**
 * Build inline CSS custom properties consumed by `.sp-stagger-row` and `.sp-card-stagger`.
 */
export function computeStaggerRowStyle(
  index: number,
  options: StaggerTimingOptions = {}
): React.CSSProperties {
  const safeIndex = Number.isFinite(index) ? Math.max(0, Math.floor(index)) : 0;
  const delayMs = computeStaggerDelayMs(safeIndex, options);
  return {
    '--sp-i': safeIndex,
    '--sp-delay': `${delayMs}ms`,
  } as React.CSSProperties;
}

/**
 * Compute a deterministic React key for a playlist, album, or shelf collection.
 * Changing this key remounts the list container to replay the CSS staggered reveal
 * cleanly when switching collections (even if two collections share tracks).
 */
export function computeCollectionTransitionKey(
  kind: 'album' | 'playlist' | 'queue' | 'shelf' | 'library',
  collectionId: string,
  revision?: string | number
): string {
  const normalizedId = String(collectionId || 'default')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 80);
  if (revision === undefined || revision === null || revision === '') {
    return `${kind}:${normalizedId}`;
  }
  return `${kind}:${normalizedId}:${String(revision)}`;
}

/**
 * Compute a stable signature for an active playback queue collection.
 * Changes when switching to a different playlist/album/mix or toggling shuffle,
 * while remaining STABLE when simply skipping tracks (`currentIndex` change) or
 * making a minor single-item edit inside the same active session.
 */
export function computeQueueCollectionSignature(params: {
  title: string;
  subtitle?: string;
  shuffled: boolean;
  itemIds: string[];
}): string {
  const safeTitle = (params.title || 'queue').trim().toLowerCase();
  const safeSubtitle = (params.subtitle || '').trim().toLowerCase();
  const firstId = params.itemIds[0] || 'empty';
  const lastId = params.itemIds[params.itemIds.length - 1] || 'empty';
  const shuffleFlag = params.shuffled ? 'shuf' : 'ord';
  // Include firstId + lastId + shuffle flag + title so switching playlists/albums
  // or toggling shuffle replays the staggered cascade, whereas advancing currentIndex
  // or liking a track inside the same queue does NOT replay.
  return `queue:${safeTitle}|${safeSubtitle}|${shuffleFlag}|${firstId}|${lastId}`;
}

/**
 * Resolve the previous or next index when cycling through albums or playlists
 * in a switcher strip (supports keyboard arrows and prev/next buttons).
 */
export function resolveAdjacentCollectionIndex(
  currentIndex: number,
  total: number,
  direction: 'prev' | 'next',
  wrap = true
): number {
  if (!Number.isFinite(total) || total <= 0) return -1;
  if (total === 1) return 0;
  const safeCurrent = Number.isFinite(currentIndex)
    ? Math.max(0, Math.min(total - 1, Math.floor(currentIndex)))
    : 0;
  const delta = direction === 'next' ? 1 : -1;
  const raw = safeCurrent + delta;
  if (wrap) {
    return (raw + total) % total;
  }
  return Math.max(0, Math.min(total - 1, raw));
}

export type CollectionSwitchDirection = 'open' | 'next' | 'prev';

/**
 * Resolves the natural horizontal glide direction when switching between albums or playlists
 * (including wrap-around from last -> first as 'next' and first -> last as 'prev').
 */
export function resolveCollectionSwitchDirection(
  prevIndex: number,
  nextIndex: number,
  total: number
): CollectionSwitchDirection {
  if (
    !Number.isFinite(prevIndex) ||
    !Number.isFinite(nextIndex) ||
    prevIndex < 0 ||
    nextIndex < 0 ||
    prevIndex === nextIndex ||
    total <= 1
  ) {
    return 'open';
  }
  if (total > 2) {
    if (prevIndex === total - 1 && nextIndex === 0) return 'next';
    if (prevIndex === 0 && nextIndex === total - 1) return 'prev';
  }
  return nextIndex > prevIndex ? 'next' : 'prev';
}
