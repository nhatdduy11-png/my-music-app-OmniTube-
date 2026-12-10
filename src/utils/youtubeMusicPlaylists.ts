import { upgradeYouTubeThumbnailUrl, type YTVideoResult } from './youtubeHiFiLogic';
import type { QueueTrackItem } from './youtubeQueueLogic';

export const SAVED_MUSIC_PLAYLISTS_STORAGE_KEY = 'omnitube_saved_music_playlists_v1';
export const MAX_SAVED_MUSIC_PLAYLISTS = 30;
export const MAX_TRACKS_PER_MUSIC_PLAYLIST = 150;
export const MAX_PLAYLIST_NAME_LENGTH = 60;

export interface SavedMusicTrack {
  videoId: string;
  title: string;
  author: string;
  cover: string;
  url: string;
  duration: number;
  views?: number;
  viewText?: string;
  addedAtMs: number;
}

export interface SavedMusicPlaylist {
  id: string;
  name: string;
  description: string;
  accentTint: string;
  tracks: SavedMusicTrack[];
  createdAtMs: number;
  updatedAtMs: number;
}

const PLAYLIST_ACCENT_TINTS: readonly string[] = [
  'rgba(62, 86, 114, 0.44)',
  'rgba(92, 62, 102, 0.44)',
  'rgba(52, 92, 82, 0.44)',
  'rgba(108, 72, 54, 0.44)',
  'rgba(78, 76, 112, 0.44)',
  'rgba(98, 56, 70, 0.44)',
];

export function pickPlaylistAccentTint(seedText: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const idx = Math.abs(hash) % PLAYLIST_ACCENT_TINTS.length;
  return PLAYLIST_ACCENT_TINTS[idx] || PLAYLIST_ACCENT_TINTS[0];
}

export function validateMusicPlaylistName(
  rawName: string,
  isVi: boolean
): { valid: boolean; normalized: string; error: string } {
  const normalized = (rawName || '').replace(/\s+/g, ' ').trim();
  if (!normalized) {
    return {
      valid: false,
      normalized: '',
      error: isVi
        ? 'Vui lòng nhập tên danh sách nhạc.'
        : 'Please enter a playlist name.',
    };
  }
  if (normalized.length > MAX_PLAYLIST_NAME_LENGTH) {
    return {
      valid: false,
      normalized: normalized.slice(0, MAX_PLAYLIST_NAME_LENGTH),
      error: isVi
        ? `Tên danh sách tối đa ${MAX_PLAYLIST_NAME_LENGTH} ký tự.`
        : `Playlist name must be ${MAX_PLAYLIST_NAME_LENGTH} characters or less.`,
    };
  }
  return { valid: true, normalized, error: '' };
}

export function toSavedMusicTrack(
  source: Pick<
    YTVideoResult,
    'id' | 'title' | 'author' | 'cover' | 'url' | 'duration' | 'views' | 'viewText'
  > | QueueTrackItem,
  nowMs = Date.now()
): SavedMusicTrack {
  const videoId = String(source.id || '').trim();
  return {
    videoId,
    title: (source.title || 'Untitled Track').trim().slice(0, 180),
    author: (source.author || 'YouTube Music').trim().slice(0, 100),
    cover: upgradeYouTubeThumbnailUrl(source.cover || '', videoId),
    url: source.url || `https://www.youtube.com/watch?v=${videoId}`,
    duration:
      typeof source.duration === 'number' && Number.isFinite(source.duration) && source.duration > 0
        ? Math.floor(source.duration)
        : 0,
    views:
      typeof source.views === 'number' && Number.isFinite(source.views) && source.views > 0
        ? source.views
        : undefined,
    viewText: source.viewText ? String(source.viewText).trim() : undefined,
    addedAtMs: nowMs,
  };
}

export function savedMusicTrackToQueueItem(track: SavedMusicTrack): QueueTrackItem {
  return {
    id: track.videoId,
    title: track.title,
    author: track.author,
    cover: upgradeYouTubeThumbnailUrl(track.cover, track.videoId),
    url: track.url || `https://www.youtube.com/watch?v=${track.videoId}`,
    duration: track.duration || 0,
    views: track.views,
    viewText: track.viewText,
  };
}

function dedupeTracks(tracks: SavedMusicTrack[]): SavedMusicTrack[] {
  const seen = new Set<string>();
  const out: SavedMusicTrack[] = [];
  for (const t of tracks) {
    if (!t?.videoId || seen.has(t.videoId)) continue;
    seen.add(t.videoId);
    out.push(t);
    if (out.length >= MAX_TRACKS_PER_MUSIC_PLAYLIST) break;
  }
  return out;
}

export function createMusicPlaylist(
  playlists: SavedMusicPlaylist[],
  params: {
    name: string;
    description?: string;
    initialTracks?: SavedMusicTrack[];
    nowMs?: number;
  }
): { playlists: SavedMusicPlaylist[]; created: SavedMusicPlaylist | null } {
  const cleanName = (params.name || '').replace(/\s+/g, ' ').trim().slice(0, MAX_PLAYLIST_NAME_LENGTH);
  if (!cleanName) {
    return { playlists, created: null };
  }
  const now = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
  const id = `mpl_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const created: SavedMusicPlaylist = {
    id,
    name: cleanName,
    description: (params.description || '').trim().slice(0, 160),
    accentTint: pickPlaylistAccentTint(cleanName),
    tracks: dedupeTracks(params.initialTracks || []),
    createdAtMs: now,
    updatedAtMs: now,
  };
  return {
    playlists: [created, ...playlists].slice(0, MAX_SAVED_MUSIC_PLAYLISTS),
    created,
  };
}

export function renameMusicPlaylist(
  playlists: SavedMusicPlaylist[],
  playlistId: string,
  newName: string,
  nowMs = Date.now()
): SavedMusicPlaylist[] {
  const cleanName = (newName || '').replace(/\s+/g, ' ').trim().slice(0, MAX_PLAYLIST_NAME_LENGTH);
  if (!cleanName) return playlists;
  return playlists.map((pl) =>
    pl.id === playlistId
      ? {
          ...pl,
          name: cleanName,
          accentTint: pickPlaylistAccentTint(cleanName),
          updatedAtMs: nowMs,
        }
      : pl
  );
}

export function deleteMusicPlaylist(
  playlists: SavedMusicPlaylist[],
  playlistId: string
): SavedMusicPlaylist[] {
  return playlists.filter((pl) => pl.id !== playlistId);
}

export function addTrackToMusicPlaylist(
  playlists: SavedMusicPlaylist[],
  playlistId: string,
  track: SavedMusicTrack,
  nowMs = Date.now()
): { playlists: SavedMusicPlaylist[]; added: boolean } {
  if (!track?.videoId) return { playlists, added: false };
  let added = false;
  const next = playlists.map((pl) => {
    if (pl.id !== playlistId) return pl;
    if (pl.tracks.some((t) => t.videoId === track.videoId)) return pl;
    if (pl.tracks.length >= MAX_TRACKS_PER_MUSIC_PLAYLIST) return pl;
    added = true;
    return {
      ...pl,
      tracks: [...pl.tracks, { ...track, addedAtMs: nowMs }],
      updatedAtMs: nowMs,
    };
  });
  return { playlists: next, added };
}

export function addMultipleTracksToMusicPlaylist(
  playlists: SavedMusicPlaylist[],
  playlistId: string,
  tracks: SavedMusicTrack[],
  nowMs = Date.now()
): { playlists: SavedMusicPlaylist[]; addedCount: number } {
  if (!Array.isArray(tracks) || tracks.length === 0) {
    return { playlists, addedCount: 0 };
  }
  let addedCount = 0;
  const next = playlists.map((pl) => {
    if (pl.id !== playlistId) return pl;
    const existingIds = new Set(pl.tracks.map((t) => t.videoId));
    const toAppend: SavedMusicTrack[] = [];
    for (const raw of tracks) {
      if (!raw?.videoId || existingIds.has(raw.videoId)) continue;
      if (pl.tracks.length + toAppend.length >= MAX_TRACKS_PER_MUSIC_PLAYLIST) break;
      existingIds.add(raw.videoId);
      toAppend.push({ ...raw, addedAtMs: nowMs });
    }
    if (toAppend.length === 0) return pl;
    addedCount = toAppend.length;
    return {
      ...pl,
      tracks: [...pl.tracks, ...toAppend],
      updatedAtMs: nowMs,
    };
  });
  return { playlists: next, addedCount };
}

export function removeTrackFromMusicPlaylist(
  playlists: SavedMusicPlaylist[],
  playlistId: string,
  videoId: string,
  nowMs = Date.now()
): SavedMusicPlaylist[] {
  return playlists.map((pl) => {
    if (pl.id !== playlistId) return pl;
    const filtered = pl.tracks.filter((t) => t.videoId !== videoId);
    if (filtered.length === pl.tracks.length) return pl;
    return {
      ...pl,
      tracks: filtered,
      updatedAtMs: nowMs,
    };
  });
}

export function toggleTrackInMusicPlaylist(
  playlists: SavedMusicPlaylist[],
  playlistId: string,
  track: SavedMusicTrack,
  nowMs = Date.now()
): { playlists: SavedMusicPlaylist[]; saved: boolean } {
  const target = playlists.find((p) => p.id === playlistId);
  if (!target || !track?.videoId) return { playlists, saved: false };
  const exists = target.tracks.some((t) => t.videoId === track.videoId);
  if (exists) {
    return {
      playlists: removeTrackFromMusicPlaylist(playlists, playlistId, track.videoId, nowMs),
      saved: false,
    };
  }
  const res = addTrackToMusicPlaylist(playlists, playlistId, track, nowMs);
  return { playlists: res.playlists, saved: res.added };
}

export function reorderTrackInMusicPlaylist(
  playlists: SavedMusicPlaylist[],
  playlistId: string,
  fromIndex: number,
  toIndex: number,
  nowMs = Date.now()
): SavedMusicPlaylist[] {
  return playlists.map((pl) => {
    if (pl.id !== playlistId) return pl;
    const len = pl.tracks.length;
    if (
      len < 2 ||
      fromIndex < 0 ||
      fromIndex >= len ||
      toIndex < 0 ||
      toIndex >= len ||
      fromIndex === toIndex
    ) {
      return pl;
    }
    const nextTracks = [...pl.tracks];
    const [moved] = nextTracks.splice(fromIndex, 1);
    nextTracks.splice(toIndex, 0, moved);
    return {
      ...pl,
      tracks: nextTracks,
      updatedAtMs: nowMs,
    };
  });
}

export function isTrackInAnyMusicPlaylist(
  playlists: SavedMusicPlaylist[],
  videoId: string
): boolean {
  if (!videoId) return false;
  return playlists.some((pl) => pl.tracks.some((t) => t.videoId === videoId));
}

export function computePlaylistCoverGrid(tracks: SavedMusicTrack[]): string[] {
  const covers = tracks
    .map((t) => upgradeYouTubeThumbnailUrl(t.cover, t.videoId))
    .filter((src) => src.length > 0);
  if (covers.length === 0) return [];
  const grid: string[] = [];
  for (let i = 0; i < 4; i++) {
    grid.push(covers[i % covers.length]);
  }
  return grid;
}

export function computePlaylistTotalDuration(tracks: SavedMusicTrack[]): number {
  return tracks.reduce(
    (sum, t) => sum + (typeof t.duration === 'number' && t.duration > 0 ? t.duration : 0),
    0
  );
}

export function formatPlaylistTotalDuration(totalSec: number, isVi: boolean): string {
  if (!Number.isFinite(totalSec) || totalSec <= 0) return '';
  const mins = Math.round(totalSec / 60);
  if (mins < 60) {
    return isVi ? `${Math.max(1, mins)} phút` : `${Math.max(1, mins)} min`;
  }
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  if (rem === 0) {
    return isVi ? `${hrs} giờ` : `${hrs} hr`;
  }
  return isVi ? `${hrs} giờ ${rem} phút` : `${hrs} hr ${rem} min`;
}

export function loadSavedMusicPlaylists(): SavedMusicPlaylist[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_MUSIC_PLAYLISTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is SavedMusicPlaylist => Boolean(item && typeof item.id === 'string' && typeof item.name === 'string'))
      .slice(0, MAX_SAVED_MUSIC_PLAYLISTS)
      .map((pl) => ({
        id: String(pl.id),
        name: String(pl.name).trim().slice(0, MAX_PLAYLIST_NAME_LENGTH) || 'Playlist',
        description: typeof pl.description === 'string' ? pl.description.slice(0, 160) : '',
        accentTint: typeof pl.accentTint === 'string' ? pl.accentTint : pickPlaylistAccentTint(pl.name),
        tracks: Array.isArray(pl.tracks)
          ? dedupeTracks(
              pl.tracks
                .filter((t) => Boolean(t && typeof t.videoId === 'string' && t.videoId.trim()))
                .map((t) => ({
                  videoId: String(t.videoId).trim(),
                  title: String(t.title || 'Untitled Track').slice(0, 180),
                  author: String(t.author || 'YouTube Music').slice(0, 100),
                  cover: upgradeYouTubeThumbnailUrl(String(t.cover || ''), String(t.videoId).trim()),
                  url: String(t.url || `https://www.youtube.com/watch?v=${t.videoId}`),
                  duration: typeof t.duration === 'number' && Number.isFinite(t.duration) ? Math.max(0, Math.floor(t.duration)) : 0,
                  views: typeof t.views === 'number' && Number.isFinite(t.views) ? t.views : undefined,
                  viewText: typeof t.viewText === 'string' ? t.viewText : undefined,
                  addedAtMs: typeof t.addedAtMs === 'number' && Number.isFinite(t.addedAtMs) ? t.addedAtMs : Date.now(),
                }))
            )
          : [],
        createdAtMs: typeof pl.createdAtMs === 'number' && Number.isFinite(pl.createdAtMs) ? pl.createdAtMs : Date.now(),
        updatedAtMs: typeof pl.updatedAtMs === 'number' && Number.isFinite(pl.updatedAtMs) ? pl.updatedAtMs : Date.now(),
      }));
  } catch {
    return [];
  }
}

export function persistSavedMusicPlaylists(playlists: SavedMusicPlaylist[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      SAVED_MUSIC_PLAYLISTS_STORAGE_KEY,
      JSON.stringify(playlists.slice(0, MAX_SAVED_MUSIC_PLAYLISTS))
    );
  } catch {
    // Ignore quota errors gracefully
  }
}
