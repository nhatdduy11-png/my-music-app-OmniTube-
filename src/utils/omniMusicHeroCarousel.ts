import type { MochyArtistProfile, OmniMusicTrack } from './omniMusicLogic';

export type HeroCarouselSlideId = 'rewrap' | 'gacha' | 'vinyl' | 'charts' | 'spotlight';

export interface HeroCarouselSlideMeta {
  id: HeroCarouselSlideId;
  labelVi: string;
  labelEn: string;
  accentHex: string;
}

export const HERO_CAROUSEL_SLIDES: readonly HeroCarouselSlideMeta[] = [
  { id: 'rewrap', labelVi: '2026 Rewrap', labelEn: '2026 Rewrap', accentHex: '#E0A96D' },
  { id: 'gacha', labelVi: 'Music Gacha', labelEn: 'Music Gacha', accentHex: '#5EEAD4' },
  { id: 'vinyl', labelVi: 'Đêm Đĩa Than', labelEn: 'Vinyl Session', accentHex: '#FB7185' },
  { id: 'charts', labelVi: 'BXH Thịnh Hành', labelEn: 'Top Charts', accentHex: '#60A5FA' },
  { id: 'spotlight', labelVi: 'Nghệ Sĩ Nổi Bật', labelEn: 'Artist Spotlight', accentHex: '#C084FC' },
] as const;

export const HERO_AUTO_ADVANCE_MS = 5600;

/**
 * Wraps slide index cleanly in [0, total - 1] for both forward and backward swipes.
 */
export function stepHeroSlideIndex(current: number, delta: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  const safeTotal = Math.floor(total);
  const safeCurrent = Number.isFinite(current) ? Math.floor(current) : 0;
  const safeDelta = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  return (((safeCurrent + safeDelta) % safeTotal) + safeTotal) % safeTotal;
}

/**
 * Resolves whether a horizontal touch/pointer gesture should advance (+1),
 * go back (-1), or snap back (0), while ignoring predominantly vertical scrolls.
 */
export function resolveHeroSwipeDelta(
  deltaX: number,
  deltaY: number,
  elapsedMs: number,
  containerWidth: number
): -1 | 0 | 1 {
  if (!Number.isFinite(deltaX) || !Number.isFinite(deltaY)) return 0;
  const absX = Math.abs(deltaX);
  const absY = Math.abs(deltaY);

  // Ignore vertical scroll gestures
  if (absY > absX * 1.15) return 0;
  if (absX < 22) return 0;

  const safeWidth = Math.max(240, Number.isFinite(containerWidth) ? containerWidth : 360);
  const safeElapsed = Math.max(16, Number.isFinite(elapsedMs) ? elapsedMs : 250);
  const velocityPxPerMs = absX / safeElapsed;

  const distanceThreshold = Math.min(84, safeWidth * 0.16);
  const triggered = absX >= distanceThreshold || (absX >= 32 && velocityPxPerMs >= 0.32);
  if (!triggered) return 0;

  return deltaX < 0 ? 1 : -1;
}

/**
 * Picks a rotating slice of tracks from the catalog so each carousel slide
 * showcases distinct album covers when the pool has enough songs.
 */
export function pickSlideTracks(
  pool: OmniMusicTrack[],
  offset: number,
  count: number
): OmniMusicTrack[] {
  if (!Array.isArray(pool) || pool.length === 0 || count <= 0) return [];
  const unique: OmniMusicTrack[] = [];
  const seen = new Set<string>();
  const len = pool.length;
  const start = ((Math.floor(offset) % len) + len) % len;

  for (let i = 0; i < len && unique.length < count; i++) {
    const candidate = pool[(start + i) % len];
    if (!candidate || seen.has(candidate.id)) continue;
    seen.add(candidate.id);
    unique.push(candidate);
  }
  return unique;
}

export interface HeroCarouselDatasets {
  rewrapTracks: OmniMusicTrack[];
  vinylTracks: OmniMusicTrack[];
  chartTracks: OmniMusicTrack[];
  spotlightTracks: OmniMusicTrack[];
  spotlightArtist: MochyArtistProfile | null;
}

/**
 * Deterministically assigns distinct slices of real YouTube Music tracks
 * across the 5 editorial hero showcase styles.
 */
export function buildHeroCarouselDatasets(
  pool: OmniMusicTrack[],
  topArtists: MochyArtistProfile[]
): HeroCarouselDatasets {
  const safePool = Array.isArray(pool) ? pool : [];
  const safeArtists = Array.isArray(topArtists) ? topArtists : [];

  const rewrapTracks = pickSlideTracks(safePool, 0, 3);
  const vinylTracks = pickSlideTracks(safePool, Math.min(3, safePool.length), 4);
  const chartTracks = pickSlideTracks(safePool, Math.min(5, safePool.length), 3);

  const spotlightArtist = safeArtists[0] || null;
  const spotlightTracks =
    spotlightArtist && spotlightArtist.topSongs.length >= 2
      ? pickSlideTracks([...spotlightArtist.topSongs, ...safePool], 0, 4)
      : pickSlideTracks(safePool, Math.min(8, safePool.length), 4);

  return {
    rewrapTracks,
    vinylTracks,
    chartTracks,
    spotlightTracks,
    spotlightArtist,
  };
}
