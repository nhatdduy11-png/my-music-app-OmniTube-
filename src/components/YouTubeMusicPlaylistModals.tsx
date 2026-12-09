import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Disc3,
  ListMusic,
  ListPlus,
  Pencil,
  Play,
  Plus,
  Search,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import type { Lang } from '../i18n';
import {
  formatPlayerTimecode,
  handleYouTubeThumbError,
  handleYouTubeThumbLoad,
  upgradeYouTubeThumbnailUrl,
  type YTVideoResult,
} from '../utils/youtubeHiFiLogic';
import type { MusicAlbum2026 } from '../utils/youtubeMusicShelfLogic';
import {
  computePlaylistCoverGrid,
  computePlaylistTotalDuration,
  formatPlaylistTotalDuration,
  toSavedMusicTrack,
  validateMusicPlaylistName,
  type SavedMusicPlaylist,
  type SavedMusicTrack,
} from '../utils/youtubeMusicPlaylists';
import {
  computeCollectionTransitionKey,
  computeStaggerRowStyle,
  resolveAdjacentCollectionIndex,
  resolveCollectionSwitchDirection,
  type CollectionSwitchDirection,
} from '../utils/staggerListMotion';
import { AnimatedActionIcon, useIconPulseMap } from './AnimatedActionIcon';

// ==================== SHARED HELPERS ====================

function useEscapeToClose(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);
}

const SpotifyActiveEqualizer: React.FC = () => (
  <span aria-label="Playing" className="inline-flex items-end gap-[2px] h-3.5">
    <span className="w-[2.5px] rounded-full bg-[#1ed760] yt-eq-bar-1" />
    <span className="w-[2.5px] rounded-full bg-[#1ed760] yt-eq-bar-2" />
    <span className="w-[2.5px] rounded-full bg-[#1ed760] yt-eq-bar-3" />
  </span>
);

// ==================== 1. SAVE TO MUSIC PLAYLIST & CURATE GREAT TRACKS MODAL ====================

export interface SaveMusicPlaylistModalRequest {
  mode: 'single' | 'batch' | 'curate';
  tracks: SavedMusicTrack[];
  suggestedName?: string;
  targetPlaylistId?: string;
}

interface YouTubeSaveMusicPlaylistModalProps {
  lang: Lang;
  request: SaveMusicPlaylistModalRequest | null;
  playlists: SavedMusicPlaylist[];
  catalogTracks: SavedMusicTrack[];
  onClose: () => void;
  onToggleTrackInPlaylist: (playlistId: string, track: SavedMusicTrack) => void;
  onAddTracksToPlaylist: (playlistId: string, tracks: SavedMusicTrack[]) => void;
  onCreatePlaylistWithTracks: (name: string, tracks: SavedMusicTrack[]) => void;
}

export const YouTubeSaveMusicPlaylistModal: React.FC<YouTubeSaveMusicPlaylistModalProps> = ({
  lang,
  request,
  playlists,
  catalogTracks,
  onClose,
  onToggleTrackInPlaylist,
  onAddTracksToPlaylist,
  onCreatePlaylistWithTracks,
}) => {
  const isVi = lang === 'vi';
  const open = Boolean(request);
  useEscapeToClose(open, onClose);

  const [newName, setNewName] = useState('');
  const [nameError, setNameError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [showCreateForm, setShowCreateForm] = useState(false);

  const selectablePool = useMemo(() => {
    if (!request) return [] as SavedMusicTrack[];
    const source =
      request.mode === 'curate'
        ? [...request.tracks, ...catalogTracks]
        : request.tracks;
    const seen = new Set<string>();
    const out: SavedMusicTrack[] = [];
    for (const t of source) {
      if (!t?.videoId || seen.has(t.videoId)) continue;
      seen.add(t.videoId);
      out.push(t);
    }
    return out;
  }, [request, catalogTracks]);

  useEffect(() => {
    if (!request) return;
    setNameError('');
    setSearchQuery('');
    setNewName(request.suggestedName || '');
    setShowCreateForm(
      request.mode === 'curate'
        ? !request.targetPlaylistId
        : playlists.length === 0 || request.mode === 'batch'
    );
    if (request.mode === 'single' || request.mode === 'batch') {
      setSelectedIds(new Set(request.tracks.map((t) => t.videoId)));
    } else if (request.tracks.length > 0) {
      setSelectedIds(new Set(request.tracks.map((t) => t.videoId)));
    } else {
      setSelectedIds(new Set(selectablePool.slice(0, 4).map((t) => t.videoId)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  const filteredPool = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return selectablePool;
    return selectablePool.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.author.toLowerCase().includes(q)
    );
  }, [selectablePool, searchQuery]);

  const selectedTracks = useMemo(
    () => selectablePool.filter((t) => selectedIds.has(t.videoId)),
    [selectablePool, selectedIds]
  );

  if (!open || !request || typeof document === 'undefined') return null;

  const isSingleMode = request.mode === 'single' && request.tracks.length === 1;
  const singleTrack = isSingleMode ? request.tracks[0] : null;
  const targetPlaylist = request.targetPlaylistId
    ? playlists.find((p) => p.id === request.targetPlaylistId) || null
    : null;

  const toggleSelectId = (videoId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(videoId)) next.delete(videoId);
      else next.add(videoId);
      return next;
    });
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateMusicPlaylistName(newName, isVi);
    if (!check.valid) {
      setNameError(check.error);
      return;
    }
    const tracksToSave = isSingleMode ? request.tracks : selectedTracks;
    onCreatePlaylistWithTracks(check.normalized, tracksToSave);
    setNewName('');
    setNameError('');
    onClose();
  };

  const handleSaveToExistingTarget = (playlistId: string) => {
    if (isSingleMode && singleTrack) {
      onToggleTrackInPlaylist(playlistId, singleTrack);
      return;
    }
    if (selectedTracks.length === 0) return;
    onAddTracksToPlaylist(playlistId, selectedTracks);
    onClose();
  };

  return createPortal(
    <div
      data-testid="yt-save-music-playlist-modal"
      role="dialog"
      aria-modal="true"
      aria-label={isVi ? 'Lưu danh sách nhạc' : 'Save to music playlist'}
      onClick={onClose}
      className="sp-backdrop-fade fixed inset-0 z-[240] bg-black/78 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="sp-modal-enter w-full sm:max-w-[540px] max-h-[88vh] sm:max-h-[84vh] rounded-t-2xl sm:rounded-2xl bg-[#111115] border border-white/[0.1] shadow-[0_28px_72px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-[16px] sm:text-[17px] font-bold text-white tracking-[-0.02em] truncate">
              {targetPlaylist
                ? isVi
                  ? `Chọn thêm bài hay vào "${targetPlaylist.name}"`
                  : `Add tracks to "${targetPlaylist.name}"`
                : request.mode === 'curate'
                ? isVi
                  ? 'Tạo danh sách nhạc & chọn bài hay'
                  : 'Create playlist & pick favorite tracks'
                : request.mode === 'batch'
                ? isVi
                  ? 'Lưu danh sách nhạc'
                  : 'Save music collection'
                : isVi
                ? 'Lưu bài hát vào danh sách nhạc'
                : 'Save track to music playlist'}
            </h3>
            {isSingleMode && singleTrack && (
              <p className="text-xs text-zinc-400 truncate mt-0.5">
                {singleTrack.title} · {singleTrack.author}
              </p>
            )}
            {!isSingleMode && (
              <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                {isVi
                  ? `Đã chọn ${selectedTracks.length} / ${selectablePool.length} bài hát`
                  : `${selectedTracks.length} of ${selectablePool.length} tracks selected`}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isVi ? 'Đóng' : 'Close'}
            className="w-8 h-8 rounded-full hover:bg-white/[0.1] text-zinc-400 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Track Picker for Batch / Curate Modes */}
          {!isSingleMode && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      isVi ? 'Lọc bài hát hay hôm nay...' : 'Filter today’s tracks...'
                    }
                    className="w-full h-9 pl-8.5 pr-3 rounded-lg bg-[#0b0b0e] border border-white/[0.09] focus:border-white/30 text-xs text-white placeholder:text-zinc-500 outline-none transition"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (selectedIds.size === selectablePool.length) {
                      setSelectedIds(new Set());
                    } else {
                      setSelectedIds(new Set(selectablePool.map((t) => t.videoId)));
                    }
                  }}
                  className="h-9 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-medium text-zinc-200 whitespace-nowrap transition cursor-pointer shrink-0"
                >
                  {selectedIds.size === selectablePool.length
                    ? isVi
                      ? 'Bỏ chọn'
                      : 'Clear'
                    : isVi
                    ? 'Chọn tất cả'
                    : 'Select all'}
                </button>
              </div>

              {filteredPool.length === 0 ? (
                <div className="py-6 text-center text-xs text-zinc-500 border border-white/[0.06] rounded-xl bg-white/[0.02]">
                  {isVi
                    ? 'Không tìm thấy bài hát phù hợp.'
                    : 'No matching tracks found.'}
                </div>
              ) : (
                <div
                  data-testid="yt-music-track-picker-list"
                  className="max-h-[228px] overflow-y-auto rounded-xl border border-white/[0.08] bg-[#0b0b0e] divide-y divide-white/[0.05]"
                >
                  {filteredPool.map((track, idx) => {
                    const checked = selectedIds.has(track.videoId);
                    return (
                      <button
                        key={track.videoId}
                        type="button"
                        data-testid="yt-music-picker-row"
                        aria-pressed={checked}
                        style={computeStaggerRowStyle(idx, { baseDelayMs: 8, stepMs: 18, maxStaggeredItems: 10 })}
                        onClick={() => toggleSelectId(track.videoId)}
                        className={`sp-stagger-row w-full px-3 py-2 flex items-center gap-3 text-left transition-colors duration-150 cursor-pointer ${
                          checked ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                        }`}
                      >
                        <span
                          className={`w-4.5 h-4.5 rounded-[5px] border flex items-center justify-center shrink-0 transition duration-150 ${
                            checked
                              ? 'bg-[#1ed760] border-[#1ed760] text-black'
                              : 'border-zinc-600 text-transparent'
                          }`}
                        >
                          <Check className="w-3 h-3" strokeWidth={3} />
                        </span>
                        <div className="w-9 h-9 rounded-md overflow-hidden bg-zinc-900 shrink-0 ring-1 ring-white/[0.08]">
                          <img
                            src={upgradeYouTubeThumbnailUrl(track.cover, track.videoId)}
                            alt={track.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, track.videoId)}
                            onError={(e) => handleYouTubeThumbError(e.currentTarget, track.videoId)}
                            className="w-full h-full object-cover data-[letterboxed=true]:scale-[1.35]"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-medium text-zinc-100 truncate">
                            {track.title}
                          </div>
                          <div className="text-[11.5px] text-zinc-400 truncate tabular-nums">
                            {track.author}
                            {track.duration > 0 ? ` · ${formatPlayerTimecode(track.duration)}` : ''}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Direct Target Playlist Confirm CTA */}
          {targetPlaylist ? (
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-4 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-zinc-200 transition cursor-pointer"
              >
                {isVi ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="button"
                data-testid="yt-save-to-target-playlist-btn"
                disabled={selectedTracks.length === 0}
                onClick={() => handleSaveToExistingTarget(targetPlaylist.id)}
                className="h-9 px-4 rounded-full bg-[#1ed760] hover:bg-[#3be477] disabled:opacity-40 text-black text-xs font-bold transition duration-150 active:scale-95 cursor-pointer"
              >
                {isVi
                  ? `Thêm ${selectedTracks.length} bài vào danh sách`
                  : `Add ${selectedTracks.length} tracks`}
              </button>
            </div>
          ) : (
            <>
              {/* Existing Playlists Section */}
              {playlists.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-zinc-400">
                    {isSingleMode
                      ? isVi
                        ? 'Chọn danh sách để lưu'
                        : 'Save to existing playlist'
                      : isVi
                      ? 'Hoặc thêm vào danh sách đã lưu'
                      : 'Or add to existing playlist'}
                  </div>
                  <div className="space-y-1.5">
                    {playlists.map((pl, plIdx) => {
                      const alreadyIn =
                        isSingleMode && singleTrack
                          ? pl.tracks.some((t) => t.videoId === singleTrack.videoId)
                          : false;
                      const thumb = pl.tracks[0]
                        ? upgradeYouTubeThumbnailUrl(pl.tracks[0].cover, pl.tracks[0].videoId)
                        : '';
                      return (
                        <button
                          key={pl.id}
                          type="button"
                          data-testid={`yt-existing-playlist-row-${pl.id}`}
                          disabled={!isSingleMode && selectedTracks.length === 0}
                          style={computeStaggerRowStyle(plIdx, { baseDelayMs: 12, stepMs: 22, maxStaggeredItems: 8 })}
                          onClick={() => handleSaveToExistingTarget(pl.id)}
                          className={`sp-stagger-row w-full px-3 py-2.5 rounded-xl border flex items-center gap-3 text-left transition cursor-pointer disabled:opacity-45 ${
                            alreadyIn
                              ? 'bg-[#1ed760]/[0.08] border-[#1ed760]/35'
                              : 'bg-white/[0.03] hover:bg-white/[0.07] border-white/[0.07]'
                          }`}
                        >
                          <div className="w-10 h-10 rounded-lg bg-zinc-900 overflow-hidden shrink-0 flex items-center justify-center ring-1 ring-white/[0.08]">
                            {thumb ? (
                              <img
                                src={thumb}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <ListMusic className="w-4 h-4 text-zinc-500" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-[13.5px] font-semibold text-white truncate">
                              {pl.name}
                            </div>
                            <div className="text-[11.5px] text-zinc-400 tabular-nums">
                              {isVi ? `${pl.tracks.length} bài hát` : `${pl.tracks.length} tracks`}
                            </div>
                          </div>
                          {isSingleMode ? (
                            <span
                              className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition ${
                                alreadyIn
                                  ? 'bg-[#1ed760] border-[#1ed760] text-black'
                                  : 'border-zinc-600 text-transparent'
                              }`}
                            >
                              <Check className="w-3 h-3" strokeWidth={3} />
                            </span>
                          ) : (
                            <span className="text-xs font-semibold text-[#1ed760] shrink-0">
                              {isVi ? '+ Thêm' : '+ Add'}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Create New Playlist Form */}
              <div className="pt-2 border-t border-white/[0.08]">
                {!showCreateForm ? (
                  <button
                    type="button"
                    data-testid="yt-open-create-playlist-form-btn"
                    onClick={() => setShowCreateForm(true)}
                    className="w-full h-10 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-[13px] font-semibold text-white flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isVi ? 'Tạo danh sách nhạc mới' : 'New music playlist'}</span>
                  </button>
                ) : (
                  <form onSubmit={handleCreateSubmit} className="space-y-2.5 pt-1">
                    <label
                      htmlFor="yt-new-music-playlist-name"
                      className="block text-xs font-semibold text-zinc-300"
                    >
                      {isVi ? 'Tên danh sách nhạc mới' : 'New playlist name'}
                    </label>
                    <input
                      id="yt-new-music-playlist-name"
                      data-testid="yt-new-music-playlist-input"
                      type="text"
                      value={newName}
                      onChange={(e) => {
                        setNewName(e.target.value);
                        if (nameError) setNameError('');
                      }}
                      maxLength={60}
                      placeholder={
                        isVi
                          ? 'Ví dụ: Nhạc hay 2026, Chill đêm khuya...'
                          : 'e.g. Best of 2026, Late Night Chill...'
                      }
                      className="w-full h-10 px-3.5 rounded-xl bg-[#0b0b0e] border border-white/[0.13] focus:border-white/40 text-[13.5px] text-white placeholder:text-zinc-500 outline-none transition"
                    />
                    {nameError && (
                      <p
                        data-testid="yt-playlist-name-error"
                        className="text-xs text-red-400"
                        role="alert"
                      >
                        {nameError}
                      </p>
                    )}
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={onClose}
                        className="h-9 px-4 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-zinc-200 transition cursor-pointer"
                      >
                        {isVi ? 'Đóng' : 'Cancel'}
                      </button>
                      <button
                        type="submit"
                        data-testid="yt-create-music-playlist-submit"
                        className="h-9 px-4 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-black text-xs font-bold inline-flex items-center gap-1.5 transition duration-150 active:scale-95 cursor-pointer shadow-[0_6px_18px_rgba(30,215,96,0.22)]"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" />
                        <span>
                          {isSingleMode
                            ? isVi
                              ? 'Tạo & Lưu bài này'
                              : 'Create & Save'
                            : isVi
                            ? `Tạo danh sách (${selectedTracks.length} bài)`
                            : `Create playlist (${selectedTracks.length})`}
                        </span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

// ==================== 2. 2026 ALBUM DETAIL MODAL (SPOTIFY STUDIO LAYOUT) ====================

interface YouTubeMusicAlbumModalProps {
  lang: Lang;
  album: MusicAlbum2026 | null;
  allAlbums?: MusicAlbum2026[];
  activeVideoId?: string;
  isTrackSaved: (videoId: string) => boolean;
  onClose: () => void;
  onSelectAlbum?: (album: MusicAlbum2026) => void;
  onPlayAlbum: (album: MusicAlbum2026, startIndex?: number) => void;
  onAddToQueue?: (video: YTVideoResult) => void;
  onSaveAlbumToPlaylist: (album: MusicAlbum2026) => void;
  onSaveTrackToPlaylist: (video: YTVideoResult) => void;
}

export const YouTubeMusicAlbumModal: React.FC<YouTubeMusicAlbumModalProps> = ({
  lang,
  album,
  allAlbums = [],
  activeVideoId,
  isTrackSaved,
  onClose,
  onSelectAlbum,
  onPlayAlbum,
  onAddToQueue,
  onSaveAlbumToPlaylist,
  onSaveTrackToPlaylist,
}) => {
  const isVi = lang === 'vi';
  const trackListRef = useRef<HTMLDivElement | null>(null);
  const switcherListRef = useRef<HTMLDivElement | null>(null);
  const prevAlbumIdxRef = useRef<number>(-1);
  const [switchDir, setSwitchDir] = useState<CollectionSwitchDirection>('open');
  const [modalPulses, pulseModalIcon] = useIconPulseMap();
  useEscapeToClose(Boolean(album), onClose);

  const currentAlbumIdx = useMemo(() => {
    if (!album || allAlbums.length === 0) return -1;
    return allAlbums.findIndex((a) => a.id === album.id);
  }, [album, allAlbums]);

  const canSwitchAlbums = Boolean(onSelectAlbum && allAlbums.length > 1);

  // Track directional glide & reset scroll cleanly when switching between albums
  useEffect(() => {
    if (!album) {
      prevAlbumIdxRef.current = -1;
      setSwitchDir('open');
      return;
    }
    const dir = resolveCollectionSwitchDirection(
      prevAlbumIdxRef.current,
      currentAlbumIdx,
      allAlbums.length
    );
    setSwitchDir(dir);
    prevAlbumIdxRef.current = currentAlbumIdx;

    if (trackListRef.current) {
      trackListRef.current.scrollTop = 0;
    }
    // Smoothly keep the active album pill centered inside the switcher strip
    const activeTab = switcherListRef.current?.querySelector<HTMLElement>(
      '[aria-selected="true"]'
    );
    activeTab?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [album?.id, currentAlbumIdx, allAlbums.length]);

  // Smooth keyboard ArrowLeft / ArrowRight switching between albums
  useEffect(() => {
    if (!album || !canSwitchAlbums || !onSelectAlbum) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const nextIdx = resolveAdjacentCollectionIndex(
          currentAlbumIdx,
          allAlbums.length,
          e.key === 'ArrowRight' ? 'next' : 'prev'
        );
        if (nextIdx >= 0 && allAlbums[nextIdx]) {
          onSelectAlbum(allAlbums[nextIdx]);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [album, allAlbums, canSwitchAlbums, currentAlbumIdx, onSelectAlbum]);

  if (!album || typeof document === 'undefined') return null;

  const collectionKey = computeCollectionTransitionKey('album', album.id);
  const heroFirstVid = album.tracks[0]?.video.id || '';
  const heroArtworkUrl = album.artworkUrl
    ? upgradeYouTubeThumbnailUrl(album.artworkUrl, heroFirstVid)
    : '';

  const handleStepAlbum = (direction: 'prev' | 'next') => {
    if (!onSelectAlbum || allAlbums.length < 2) return;
    const nextIdx = resolveAdjacentCollectionIndex(currentAlbumIdx, allAlbums.length, direction);
    if (nextIdx >= 0 && allAlbums[nextIdx]) {
      onSelectAlbum(allAlbums[nextIdx]);
    }
  };

  return createPortal(
    <div
      data-testid="yt-album-2026-modal"
      role="dialog"
      aria-modal="true"
      aria-label={album.title}
      onClick={onClose}
      className="sp-backdrop-fade fixed inset-0 z-[235] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="sp-modal-enter relative w-full sm:max-w-[680px] max-h-[90vh] sm:max-h-[86vh] rounded-t-2xl sm:rounded-2xl bg-[#111115] border border-white/[0.1] shadow-[0_32px_80px_rgba(0,0,0,0.88)] flex flex-col overflow-hidden"
      >
        {/* Compact Spotify-Style Album Switcher Bar (switch albums in-place with staggered reveal) */}
        {canSwitchAlbums && (
          <div
            data-testid="yt-album-switcher-strip"
            className="px-3.5 sm:px-5 py-2.5 bg-[#0c0c10] border-b border-white/[0.08] flex items-center gap-2 shrink-0"
          >
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                data-testid="yt-album-switcher-prev"
                onClick={() => handleStepAlbum('prev')}
                aria-label={isVi ? 'Album trước' : 'Previous album'}
                className="w-7 h-7 rounded-full bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.08] text-zinc-300 hover:text-white flex items-center justify-center transition cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-testid="yt-album-switcher-next"
                onClick={() => handleStepAlbum('next')}
                aria-label={isVi ? 'Album tiếp theo' : 'Next album'}
                className="w-7 h-7 rounded-full bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.08] text-zinc-300 hover:text-white flex items-center justify-center transition cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div
              ref={switcherListRef}
              role="tablist"
              aria-label={isVi ? 'Chuyển đổi album 2026' : 'Switch 2026 album'}
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 min-w-0 py-0.5 scroll-smooth"
            >
              {allAlbums.map((item) => {
                const isActive = item.id === album.id;
                const firstVid = item.tracks[0]?.video.id || '';
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    data-testid={`yt-album-switch-tab-${item.id}`}
                    onClick={() => onSelectAlbum?.(item)}
                    className={`h-8 pl-1.5 pr-3 rounded-lg border text-xs font-medium inline-flex items-center gap-2 transition-all duration-150 shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-white/[0.11] border-white/[0.22] text-white'
                        : 'bg-white/[0.02] hover:bg-white/[0.06] border-white/[0.06] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <span className="w-5 h-5 rounded overflow-hidden bg-zinc-900 ring-1 ring-white/[0.1] shrink-0 flex items-center justify-center">
                      {item.artworkUrl ? (
                        <img
                          src={upgradeYouTubeThumbnailUrl(item.artworkUrl, firstVid)}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Disc3 className="w-3 h-3 text-zinc-500" />
                      )}
                    </span>
                    <span className="max-w-[132px] truncate">{item.title}</span>
                    {isActive && (
                      <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#1ed760] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={isVi ? 'Đóng album' : 'Close album'}
              className="w-7 h-7 rounded-full hover:bg-white/[0.1] text-zinc-400 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Immersive Spotify-Style Album Hero Header */}
        <div className="relative px-5 pt-5 pb-4 sm:px-6 sm:pt-6 sm:pb-5 overflow-hidden shrink-0">
          {heroArtworkUrl && (
            <img
              key={`wash-${collectionKey}`}
              src={heroArtworkUrl}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              onError={(e) => handleYouTubeThumbError(e.currentTarget, heroFirstVid)}
              className="sp-ambient-wash-fade pointer-events-none absolute inset-0 w-full h-full object-cover scale-150 blur-[48px] saturate-[1.35]"
            />
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-all duration-500"
            style={{
              background: `linear-gradient(180deg, ${album.accentTint} 0%, rgba(17, 17, 21, 0.92) 78%, rgba(17, 17, 21, 1) 100%)`,
            }}
          />

          {!canSwitchAlbums && (
            <button
              type="button"
              onClick={onClose}
              aria-label={isVi ? 'Đóng album' : 'Close album'}
              className="absolute top-4 right-4 z-10 w-8 h-8 rounded-full bg-black/48 hover:bg-black/78 border border-white/[0.12] text-zinc-200 hover:text-white flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <div
            key={`hero-${collectionKey}`}
            data-switch-dir={switchDir}
            className={`sp-collection-hero-enter relative z-10 flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-5 ${
              canSwitchAlbums ? '' : 'pr-8 sm:pr-6'
            }`}
          >
            {/* Crisp 1:1 Cover Art */}
            <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-xl overflow-hidden bg-zinc-900 ring-1 ring-white/[0.14] shadow-[0_18px_42px_rgba(0,0,0,0.65)] shrink-0">
              {heroArtworkUrl ? (
                <img
                  src={heroArtworkUrl}
                  alt={album.title}
                  loading="eager"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, heroFirstVid)}
                  onError={(e) => handleYouTubeThumbError(e.currentTarget, heroFirstVid)}
                  className="w-full h-full object-cover data-[letterboxed=true]:scale-[1.36]"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-zinc-600">
                  <Disc3 className="w-10 h-10" />
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="text-[11.5px] font-mono text-zinc-300/90 tabular-nums">
                {album.releaseLabel} · {album.genre}
              </div>
              <h2 className="text-[22px] sm:text-[26px] font-bold text-white tracking-[-0.03em] leading-[1.15]">
                {album.title}
              </h2>
              <p className="text-[13px] text-zinc-300 truncate tabular-nums">
                <span className="font-semibold text-white">{album.artist}</span>
                <span className="text-zinc-500 mx-1.5">·</span>
                <span>
                  {isVi ? `${album.tracks.length} bài hát` : `${album.tracks.length} tracks`}
                </span>
                {album.totalDurationLabel && (
                  <>
                    <span className="text-zinc-500 mx-1.5">·</span>
                    <span className="text-zinc-400">{album.totalDurationLabel}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          {/* Dedicated Spotify Action Bar */}
          <div className="relative z-10 mt-5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-testid="yt-album-modal-play-all"
              onClick={() => {
                onPlayAlbum(album, 0);
                onClose();
              }}
              aria-label={isVi ? 'Phát album' : 'Play album'}
              className="sp-play-fab w-12 h-12 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-black hover:scale-[1.05] active:scale-95 flex items-center justify-center shadow-[0_10px_26px_rgba(30,215,96,0.3)] cursor-pointer shrink-0"
            >
              <Play className="w-5 h-5 fill-current ml-0.5" />
            </button>

            {album.tracks.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  const randIdx = Math.floor(Math.random() * album.tracks.length);
                  onPlayAlbum(album, randIdx);
                  onClose();
                }}
                title={isVi ? 'Phát ngẫu nhiên' : 'Shuffle play'}
                aria-label={isVi ? 'Phát ngẫu nhiên' : 'Shuffle play'}
                className="w-10 h-10 rounded-full bg-white/[0.07] hover:bg-white/[0.15] border border-white/[0.1] text-zinc-200 hover:text-white flex items-center justify-center transition duration-150 active:scale-95 cursor-pointer shrink-0"
              >
                <Shuffle className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              data-testid="yt-album-modal-save-playlist"
              onClick={() => onSaveAlbumToPlaylist(album)}
              className="h-10 px-4 rounded-full bg-white/[0.07] hover:bg-white/[0.15] border border-white/[0.12] text-white text-xs font-semibold inline-flex items-center gap-2 transition duration-150 active:scale-95 cursor-pointer whitespace-nowrap"
            >
              <BookmarkPlus className="w-4 h-4" />
              <span>{isVi ? 'Lưu danh sách nhạc' : 'Save as playlist'}</span>
            </button>
          </div>
        </div>

        {/* Sticky Spotify Table Header */}
        <div className="px-5 sm:px-6 py-2 border-y border-white/[0.07] bg-[#111115] flex items-center gap-3 text-[11px] font-mono uppercase tracking-wider text-zinc-500 shrink-0">
          <span className="w-6 text-center">#</span>
          <span className="flex-1">{isVi ? 'Bài hát' : 'Title'}</span>
          <span className="hidden sm:inline-flex items-center justify-end w-12">
            <Clock className="w-3.5 h-3.5" />
          </span>
          <span className="w-[68px]" aria-hidden="true" />
        </div>

        {/* Staggered Tracklist (keyed by collectionKey so album switches always cascade smoothly) */}
        <div ref={trackListRef} className="flex-1 overflow-y-auto px-3 sm:px-4 py-2">
          <div
            key={collectionKey}
            data-testid="yt-album-modal-tracklist"
            data-collection-key={collectionKey}
            data-switch-dir={switchDir}
            className="space-y-0.5"
          >
            {album.tracks.map((track, idx) => {
              const v = track.video;
              const saved = isTrackSaved(v.id);
              const isPlayingThis = Boolean(activeVideoId && activeVideoId === v.id);

              return (
                <div
                  key={`${album.id}:${v.id}`}
                  data-testid="yt-album-modal-track-row"
                  style={computeStaggerRowStyle(idx, {
                    baseDelayMs: switchDir === 'open' ? 12 : 0,
                    stepMs: switchDir === 'open' ? 22 : 16,
                    maxStaggeredItems: 10,
                  })}
                  className={`sp-stagger-row flex items-center gap-3 px-2.5 py-2 rounded-xl transition-colors duration-150 group ${
                    isPlayingThis ? 'bg-white/[0.07]' : 'hover:bg-white/[0.055]'
                  }`}
                >
                {/* Index / Active Equalizer / Hover Play */}
                <button
                  type="button"
                  onClick={() => {
                    onPlayAlbum(album, idx);
                    onClose();
                  }}
                  aria-label={isVi ? `Phát ${v.title}` : `Play ${v.title}`}
                  className="relative w-6 h-6 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  {isPlayingThis ? (
                    <SpotifyActiveEqualizer />
                  ) : (
                    <>
                      <span className="text-xs font-mono text-zinc-500 tabular-nums sm:group-hover:opacity-0 transition-opacity duration-150">
                        {idx + 1}
                      </span>
                      <Play className="hidden sm:block absolute w-3.5 h-3.5 text-white fill-white opacity-0 scale-75 group-hover:opacity-100 group-hover:scale-100 transition-all duration-150 ml-0.5" />
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onPlayAlbum(album, idx);
                    onClose();
                  }}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-zinc-900 shrink-0 ring-1 ring-white/[0.08]">
                    <img
                      src={upgradeYouTubeThumbnailUrl(v.cover, v.id)}
                      alt={v.title}
                      loading={idx < 6 ? 'eager' : 'lazy'}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, v.id)}
                      onError={(e) => handleYouTubeThumbError(e.currentTarget, v.id)}
                      className="w-full h-full object-cover data-[letterboxed=true]:scale-[1.35]"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-[13.5px] font-semibold truncate ${
                        isPlayingThis ? 'text-[#1ed760]' : 'text-zinc-100 group-hover:text-white'
                      }`}
                    >
                      {v.title}
                    </div>
                    <div className="text-[12px] text-zinc-400 truncate tabular-nums">
                      {track.subtitle}
                    </div>
                  </div>
                </button>

                <span className="hidden sm:inline-block w-12 text-right text-xs font-mono text-zinc-500 tabular-nums shrink-0">
                  {v.duration > 0 ? formatPlayerTimecode(v.duration) : '—'}
                </span>

                <div className="flex items-center justify-end gap-1 w-[68px] shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      pulseModalIcon(`save-${v.id}`);
                      onSaveTrackToPlaylist(v);
                    }}
                    title={isVi ? 'Lưu bài vào danh sách nhạc' : 'Save track to playlist'}
                    aria-label={isVi ? `Lưu ${v.title}` : `Save ${v.title}`}
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                      saved
                        ? 'text-[#1ed760] bg-[#1ed760]/12'
                        : 'text-zinc-400 hover:text-white hover:bg-white/[0.1]'
                    }`}
                  >
                    <AnimatedActionIcon
                      kind="bookmark"
                      active={saved}
                      pulseKey={modalPulses[`save-${v.id}`]}
                      tone="emerald"
                      compact
                    >
                      {saved ? (
                        <BookmarkCheck className="w-4 h-4" />
                      ) : (
                        <BookmarkPlus className="w-4 h-4" />
                      )}
                    </AnimatedActionIcon>
                  </button>
                  {onAddToQueue && (
                    <button
                      type="button"
                      onClick={() => {
                        pulseModalIcon(`queue-${v.id}`);
                        onAddToQueue(v);
                      }}
                      title={isVi ? 'Thêm vào danh sách chờ' : 'Add to queue'}
                      aria-label={isVi ? `Thêm ${v.title} vào danh sách chờ` : `Add ${v.title} to queue`}
                      className="w-8 h-8 rounded-full text-zinc-400 hover:text-white hover:bg-white/[0.1] flex items-center justify-center transition cursor-pointer"
                    >
                      <AnimatedActionIcon
                        kind="queue"
                        pulseKey={modalPulses[`queue-${v.id}`]}
                        tone="emerald"
                        compact
                      >
                        <ListPlus className="w-4 h-4" />
                      </AnimatedActionIcon>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

// ==================== 3. SAVED MUSIC PLAYLIST DETAIL MODAL (SPOTIFY STUDIO LAYOUT) ====================

interface YouTubeSavedPlaylistDetailModalProps {
  lang: Lang;
  playlist: SavedMusicPlaylist | null;
  allPlaylists?: SavedMusicPlaylist[];
  activeVideoId?: string;
  onClose: () => void;
  onSelectPlaylist?: (playlist: SavedMusicPlaylist) => void;
  onPlayPlaylist: (playlist: SavedMusicPlaylist, startIndex?: number, shuffle?: boolean) => void;
  onAddMoreTracks: (playlist: SavedMusicPlaylist) => void;
  onRenamePlaylist: (playlistId: string, newName: string) => void;
  onRemoveTrack: (playlistId: string, videoId: string) => void;
  onReorderTrack: (playlistId: string, fromIdx: number, toIdx: number) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onAddToQueue?: (video: YTVideoResult) => void;
}

export const YouTubeSavedPlaylistDetailModal: React.FC<YouTubeSavedPlaylistDetailModalProps> = ({
  lang,
  playlist,
  allPlaylists = [],
  activeVideoId,
  onClose,
  onSelectPlaylist,
  onPlayPlaylist,
  onAddMoreTracks,
  onRenamePlaylist,
  onRemoveTrack,
  onReorderTrack,
  onDeletePlaylist,
  onAddToQueue,
}) => {
  const isVi = lang === 'vi';
  const trackListRef = useRef<HTMLDivElement | null>(null);
  const switcherListRef = useRef<HTMLDivElement | null>(null);
  const prevPlaylistIdxRef = useRef<number>(-1);
  const [switchDir, setSwitchDir] = useState<CollectionSwitchDirection>('open');
  const [playlistPulses, pulsePlaylistIcon] = useIconPulseMap();
  useEscapeToClose(Boolean(playlist), onClose);

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [nameError, setNameError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const currentPlaylistIdx = useMemo(() => {
    if (!playlist || allPlaylists.length === 0) return -1;
    return allPlaylists.findIndex((p) => p.id === playlist.id);
  }, [playlist, allPlaylists]);

  const canSwitchPlaylists = Boolean(onSelectPlaylist && allPlaylists.length > 1);

  useEffect(() => {
    if (!playlist) {
      prevPlaylistIdxRef.current = -1;
      setSwitchDir('open');
      return;
    }
    const dir = resolveCollectionSwitchDirection(
      prevPlaylistIdxRef.current,
      currentPlaylistIdx,
      allPlaylists.length
    );
    setSwitchDir(dir);
    prevPlaylistIdxRef.current = currentPlaylistIdx;

    setEditingName(false);
    setNameDraft(playlist.name);
    setNameError('');
    setConfirmDelete(false);
    if (trackListRef.current) {
      trackListRef.current.scrollTop = 0;
    }
    const activeTab = switcherListRef.current?.querySelector<HTMLElement>(
      '[aria-selected="true"]'
    );
    activeTab?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [playlist?.id, currentPlaylistIdx, allPlaylists.length]);

  // Smooth keyboard ArrowLeft / ArrowRight switching between saved playlists
  useEffect(() => {
    if (!playlist || !canSwitchPlaylists || !onSelectPlaylist || editingName) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const nextIdx = resolveAdjacentCollectionIndex(
          currentPlaylistIdx,
          allPlaylists.length,
          e.key === 'ArrowRight' ? 'next' : 'prev'
        );
        if (nextIdx >= 0 && allPlaylists[nextIdx]) {
          onSelectPlaylist(allPlaylists[nextIdx]);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playlist, allPlaylists, canSwitchPlaylists, currentPlaylistIdx, editingName, onSelectPlaylist]);

  if (!playlist || typeof document === 'undefined') return null;

  const collectionKey = computeCollectionTransitionKey('playlist', playlist.id);
  const coverGrid = computePlaylistCoverGrid(playlist.tracks);
  const heroWashCover = coverGrid[0] || '';
  const totalDurLabel = formatPlaylistTotalDuration(
    computePlaylistTotalDuration(playlist.tracks),
    isVi
  );

  const handleStepPlaylist = (direction: 'prev' | 'next') => {
    if (!onSelectPlaylist || allPlaylists.length < 2) return;
    const nextIdx = resolveAdjacentCollectionIndex(
      currentPlaylistIdx,
      allPlaylists.length,
      direction
    );
    if (nextIdx >= 0 && allPlaylists[nextIdx]) {
      onSelectPlaylist(allPlaylists[nextIdx]);
    }
  };

  const submitRename = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateMusicPlaylistName(nameDraft, isVi);
    if (!check.valid) {
      setNameError(check.error);
      return;
    }
    onRenamePlaylist(playlist.id, check.normalized);
    setEditingName(false);
    setNameError('');
  };

  return createPortal(
    <div
      data-testid="yt-saved-playlist-detail-modal"
      role="dialog"
      aria-modal="true"
      aria-label={playlist.name}
      onClick={onClose}
      className="sp-backdrop-fade fixed inset-0 z-[235] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="sp-modal-enter relative w-full sm:max-w-[680px] max-h-[90vh] sm:max-h-[86vh] rounded-t-2xl sm:rounded-2xl bg-[#111115] border border-white/[0.1] shadow-[0_32px_80px_rgba(0,0,0,0.88)] flex flex-col overflow-hidden"
      >
        {/* Compact Spotify-Style Playlist Switcher Bar */}
        {canSwitchPlaylists && (
          <div
            data-testid="yt-playlist-switcher-strip"
            className="px-3.5 sm:px-5 py-2.5 bg-[#0c0c10] border-b border-white/[0.08] flex items-center gap-2 shrink-0"
          >
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                data-testid="yt-playlist-switcher-prev"
                onClick={() => handleStepPlaylist('prev')}
                aria-label={isVi ? 'Danh sách trước' : 'Previous playlist'}
                className="w-7 h-7 rounded-full bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.08] text-zinc-300 hover:text-white flex items-center justify-center transition cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-testid="yt-playlist-switcher-next"
                onClick={() => handleStepPlaylist('next')}
                aria-label={isVi ? 'Danh sách tiếp theo' : 'Next playlist'}
                className="w-7 h-7 rounded-full bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.08] text-zinc-300 hover:text-white flex items-center justify-center transition cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div
              ref={switcherListRef}
              role="tablist"
              aria-label={isVi ? 'Chuyển đổi danh sách nhạc' : 'Switch saved playlist'}
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 min-w-0 py-0.5 scroll-smooth"
            >
              {allPlaylists.map((item) => {
                const isActive = item.id === playlist.id;
                const thumb = item.tracks[0]
                  ? upgradeYouTubeThumbnailUrl(item.tracks[0].cover, item.tracks[0].videoId)
                  : '';
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    data-testid={`yt-playlist-switch-tab-${item.id}`}
                    onClick={() => onSelectPlaylist?.(item)}
                    className={`h-8 pl-1.5 pr-3 rounded-lg border text-xs font-medium inline-flex items-center gap-2 transition-all duration-150 shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-white/[0.11] border-white/[0.22] text-white'
                        : 'bg-white/[0.02] hover:bg-white/[0.06] border-white/[0.06] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <span className="w-5 h-5 rounded overflow-hidden bg-zinc-900 ring-1 ring-white/[0.1] shrink-0 flex items-center justify-center">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ListMusic className="w-3 h-3 text-zinc-500" />
                      )}
                    </span>
                    <span className="max-w-[128px] truncate">{item.name}</span>
                    <span className="text-[10.5px] font-mono text-zinc-400 tabular-nums">
                      {item.tracks.length}
                    </span>
                    {isActive && (
                      <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#1ed760] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={isVi ? 'Đóng danh sách nhạc' : 'Close playlist'}
              className="w-7 h-7 rounded-full hover:bg-white/[0.1] text-zinc-400 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Immersive Spotify Header */}
        <div className="relative px-5 pt-5 pb-4 sm:px-6 sm:pt-6 sm:pb-5 overflow-hidden shrink-0">
          {heroWashCover && (
            <img
              key={`wash-${collectionKey}`}
              src={heroWashCover}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              onError={(e) => handleYouTubeThumbError(e.currentTarget, playlist.tracks[0]?.videoId)}
              className="sp-ambient-wash-fade pointer-events-none absolute inset-0 w-full h-full object-cover scale-150 blur-[48px] saturate-[1.3]"
            />
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-all duration-500"
            style={{
              background: `linear-gradient(180deg, ${playlist.accentTint} 0%, rgba(17, 17, 21, 0.92) 78%, rgba(17, 17, 21, 1) 100%)`,
            }}
          />

          {!canSwitchPlaylists && (
            <button
              type="button"
              onClick={onClose}
              aria-label={isVi ? 'Đóng danh sách nhạc' : 'Close playlist'}
              className="absolute top-4 right-4 z-10 w-8 h-8 rounded-full bg-black/48 hover:bg-black/78 border border-white/[0.12] text-zinc-200 hover:text-white flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <div
            key={`hero-${collectionKey}`}
            data-switch-dir={switchDir}
            className={`sp-collection-hero-enter relative z-10 flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-5 ${
              canSwitchPlaylists ? '' : 'pr-8 sm:pr-6'
            }`}
          >
            {/* 2x2 Mosaic Cover */}
            <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-xl overflow-hidden bg-zinc-900 ring-1 ring-white/[0.14] shadow-[0_18px_42px_rgba(0,0,0,0.65)] shrink-0 grid grid-cols-2 grid-rows-2">
              {coverGrid.length > 0 ? (
                coverGrid.map((thumb, idx) => {
                  const vid = playlist.tracks[idx % playlist.tracks.length]?.videoId || '';
                  return (
                    <div key={`${playlist.id}-g-${idx}`} className="w-full h-full overflow-hidden bg-zinc-900">
                      <img
                        src={thumb}
                        alt=""
                        loading="eager"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, vid)}
                        onError={(e) => handleYouTubeThumbError(e.currentTarget, vid)}
                        className="w-full h-full object-cover data-[letterboxed=true]:scale-[1.36]"
                      />
                    </div>
                  );
                })
              ) : (
                <div className="col-span-2 row-span-2 flex items-center justify-center text-zinc-600">
                  <ListMusic className="w-10 h-10" />
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="text-[11.5px] font-mono text-zinc-300/90 tabular-nums">
                {isVi ? 'Danh sách nhạc đã lưu' : 'Saved Playlist'}
              </div>

              {editingName ? (
                <form onSubmit={submitRename} className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={nameDraft}
                      onChange={(e) => {
                        setNameDraft(e.target.value);
                        if (nameError) setNameError('');
                      }}
                      maxLength={60}
                      className="flex-1 h-9 px-3 rounded-lg bg-[#0b0b0e] border border-white/25 text-sm font-semibold text-white outline-none"
                    />
                    <button
                      type="submit"
                      className="h-9 px-3.5 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-black text-xs font-bold cursor-pointer"
                    >
                      {isVi ? 'Lưu' : 'Save'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingName(false);
                        setNameDraft(playlist.name);
                        setNameError('');
                      }}
                      className="h-9 px-3 rounded-full bg-white/[0.08] text-zinc-200 text-xs cursor-pointer"
                    >
                      {isVi ? 'Hủy' : 'Cancel'}
                    </button>
                  </div>
                  {nameError && <p className="text-xs text-red-400">{nameError}</p>}
                </form>
              ) : (
                <div className="flex items-center gap-2 min-w-0">
                  <h2 className="text-[22px] sm:text-[26px] font-bold text-white tracking-[-0.03em] leading-[1.15] truncate">
                    {playlist.name}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setNameDraft(playlist.name);
                      setEditingName(true);
                    }}
                    title={isVi ? 'Đổi tên danh sách' : 'Rename playlist'}
                    aria-label={isVi ? 'Đổi tên danh sách' : 'Rename playlist'}
                    className="w-7 h-7 rounded-full hover:bg-white/[0.12] text-zinc-400 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <p className="text-[13px] text-zinc-300 tabular-nums">
                {isVi ? `${playlist.tracks.length} bài hát` : `${playlist.tracks.length} tracks`}
                {totalDurLabel ? ` · ${totalDurLabel}` : ''}
              </p>
            </div>
          </div>

          {/* Dedicated Spotify Action Bar */}
          <div className="relative z-10 mt-5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-testid="yt-saved-playlist-play-all"
              disabled={playlist.tracks.length === 0}
              onClick={() => {
                onPlayPlaylist(playlist, 0, false);
                onClose();
              }}
              aria-label={isVi ? 'Phát tất cả' : 'Play all'}
              className="sp-play-fab w-12 h-12 rounded-full bg-[#1ed760] hover:bg-[#3be477] disabled:opacity-35 text-black hover:scale-[1.05] active:scale-95 flex items-center justify-center shadow-[0_10px_26px_rgba(30,215,96,0.3)] cursor-pointer shrink-0"
            >
              <Play className="w-5 h-5 fill-current ml-0.5" />
            </button>

            <button
              type="button"
              disabled={playlist.tracks.length < 2}
              onClick={() => {
                onPlayPlaylist(playlist, 0, true);
                onClose();
              }}
              title={isVi ? 'Trộn bài' : 'Shuffle'}
              aria-label={isVi ? 'Trộn bài' : 'Shuffle'}
              className="w-10 h-10 rounded-full bg-white/[0.07] hover:bg-white/[0.15] disabled:opacity-35 border border-white/[0.1] text-zinc-200 hover:text-white flex items-center justify-center transition duration-150 active:scale-95 cursor-pointer shrink-0"
            >
              <Shuffle className="w-4 h-4" />
            </button>

            <button
              type="button"
              data-testid="yt-saved-playlist-add-more"
              onClick={() => onAddMoreTracks(playlist)}
              className="h-10 px-4 rounded-full bg-white/[0.07] hover:bg-white/[0.15] border border-white/[0.12] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition duration-150 active:scale-95 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{isVi ? 'Thêm bài hay' : 'Add tracks'}</span>
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                data-testid="yt-saved-playlist-delete-btn"
                onClick={() => setConfirmDelete(true)}
                title={isVi ? 'Xóa danh sách nhạc' : 'Delete playlist'}
                aria-label={isVi ? `Xóa danh sách ${playlist.name}` : `Delete ${playlist.name}`}
                className="w-10 h-10 rounded-full bg-white/[0.05] hover:bg-red-500/20 border border-white/[0.09] text-zinc-400 hover:text-red-300 inline-flex items-center justify-center transition cursor-pointer shrink-0 ml-auto"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5 ml-auto">
                <button
                  type="button"
                  data-testid="yt-saved-playlist-delete-confirm"
                  onClick={() => {
                    onDeletePlaylist(playlist.id);
                    onClose();
                  }}
                  className="h-9 px-3.5 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  {isVi ? 'Xác nhận xóa' : 'Confirm delete'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="h-9 px-3 rounded-full bg-white/[0.08] text-zinc-200 text-xs cursor-pointer whitespace-nowrap"
                >
                  {isVi ? 'Hủy' : 'Cancel'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Track Table Header */}
        {playlist.tracks.length > 0 && (
          <div className="px-5 sm:px-6 py-2 border-y border-white/[0.07] bg-[#111115] flex items-center gap-3 text-[11px] font-mono uppercase tracking-wider text-zinc-500 shrink-0">
            <span className="w-6 text-center">#</span>
            <span className="flex-1">{isVi ? 'Bài hát' : 'Title'}</span>
            <span className="hidden sm:inline-flex items-center justify-end w-12">
              <Clock className="w-3.5 h-3.5" />
            </span>
            <span className="w-[62px] sm:w-[116px]" aria-hidden="true" />
          </div>
        )}

        {/* Saved Track Rows (keyed by collectionKey so switching playlists replays staggered reveal) */}
        <div ref={trackListRef} className="flex-1 overflow-y-auto px-3 sm:px-4 py-2">
          {playlist.tracks.length === 0 ? (
            <div
              key={`empty-${collectionKey}`}
              data-testid="yt-saved-playlist-tracklist"
              data-collection-key={collectionKey}
              data-switch-dir={switchDir}
              className="sp-collection-hero-enter py-12 px-4 text-center space-y-3"
            >
              <ListMusic className="w-8 h-8 text-zinc-600 mx-auto" />
              <div className="text-sm font-semibold text-zinc-200">
                {isVi ? 'Danh sách nhạc đang trống' : 'This playlist has no tracks yet'}
              </div>
              <button
                type="button"
                onClick={() => onAddMoreTracks(playlist)}
                className="h-9 px-4 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-black text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
                <span>{isVi ? 'Chọn bài hay ngay' : 'Pick great tracks'}</span>
              </button>
            </div>
          ) : (
            <div
              key={collectionKey}
              data-testid="yt-saved-playlist-tracklist"
              data-collection-key={collectionKey}
              data-switch-dir={switchDir}
              className="space-y-0.5"
            >
            {playlist.tracks.map((track, idx) => {
              const isPlayingThis = Boolean(activeVideoId && activeVideoId === track.videoId);
              return (
                <div
                  key={`${playlist.id}:${track.videoId}`}
                  data-testid="yt-saved-playlist-track-row"
                  style={computeStaggerRowStyle(idx, {
                    baseDelayMs: switchDir === 'open' ? 12 : 0,
                    stepMs: switchDir === 'open' ? 22 : 16,
                    maxStaggeredItems: 10,
                  })}
                  className={`sp-stagger-row flex items-center gap-2.5 px-2.5 py-2 rounded-xl transition-colors duration-150 group ${
                    isPlayingThis ? 'bg-white/[0.07]' : 'hover:bg-white/[0.055]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onPlayPlaylist(playlist, idx, false);
                      onClose();
                    }}
                    aria-label={isVi ? `Phát ${track.title}` : `Play ${track.title}`}
                    className="relative w-6 h-6 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    {isPlayingThis ? (
                      <SpotifyActiveEqualizer />
                    ) : (
                      <>
                        <span className="text-xs font-mono text-zinc-500 tabular-nums sm:group-hover:opacity-0 transition-opacity duration-150">
                          {idx + 1}
                        </span>
                        <Play className="hidden sm:block absolute w-3.5 h-3.5 text-white fill-white opacity-0 scale-75 group-hover:opacity-100 group-hover:scale-100 transition-all duration-150 ml-0.5" />
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onPlayPlaylist(playlist, idx, false);
                      onClose();
                    }}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-lg overflow-hidden bg-zinc-900 shrink-0 ring-1 ring-white/[0.08]">
                      <img
                        src={upgradeYouTubeThumbnailUrl(track.cover, track.videoId)}
                        alt={track.title}
                        loading={idx < 6 ? 'eager' : 'lazy'}
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, track.videoId)}
                        onError={(e) => handleYouTubeThumbError(e.currentTarget, track.videoId)}
                        className="w-full h-full object-cover data-[letterboxed=true]:scale-[1.35]"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-[13.5px] font-semibold truncate ${
                          isPlayingThis ? 'text-[#1ed760]' : 'text-zinc-100 group-hover:text-white'
                        }`}
                      >
                        {track.title}
                      </div>
                      <div className="text-[12px] text-zinc-400 truncate tabular-nums">
                        {track.author}
                      </div>
                    </div>
                  </button>

                  <span className="hidden sm:inline-block w-12 text-right text-xs font-mono text-zinc-500 tabular-nums shrink-0">
                    {track.duration > 0 ? formatPlayerTimecode(track.duration) : '—'}
                  </span>

                  <div className="flex items-center justify-end gap-0.5 w-[62px] sm:w-[116px] shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onReorderTrack(playlist.id, idx, idx - 1)}
                      title={isVi ? 'Đưa lên' : 'Move up'}
                      aria-label={isVi ? `Đưa ${track.title} lên` : `Move ${track.title} up`}
                      className="hidden sm:flex w-7 h-7 rounded-full text-zinc-400 hover:text-white hover:bg-white/[0.1] disabled:opacity-25 items-center justify-center transition cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === playlist.tracks.length - 1}
                      onClick={() => onReorderTrack(playlist.id, idx, idx + 1)}
                      title={isVi ? 'Đưa xuống' : 'Move down'}
                      aria-label={isVi ? `Đưa ${track.title} xuống` : `Move ${track.title} down`}
                      className="hidden sm:flex w-7 h-7 rounded-full text-zinc-400 hover:text-white hover:bg-white/[0.1] disabled:opacity-25 items-center justify-center transition cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    {onAddToQueue && (
                      <button
                        type="button"
                        onClick={() => {
                          pulsePlaylistIcon(`queue-${track.videoId}`);
                          onAddToQueue({
                            id: track.videoId,
                            title: track.title,
                            author: track.author,
                            cover: track.cover,
                            url: track.url,
                            duration: track.duration,
                            views: track.views,
                            viewText: track.viewText,
                          });
                        }}
                        title={isVi ? 'Thêm vào danh sách chờ' : 'Add to queue'}
                        aria-label={isVi ? `Thêm ${track.title} vào hàng đợi` : `Queue ${track.title}`}
                        className="w-7 h-7 rounded-full text-zinc-400 hover:text-white hover:bg-white/[0.1] flex items-center justify-center transition cursor-pointer"
                      >
                        <AnimatedActionIcon
                          kind="queue"
                          pulseKey={playlistPulses[`queue-${track.videoId}`]}
                          tone="emerald"
                          compact
                        >
                          <ListPlus className="w-3.5 h-3.5" />
                        </AnimatedActionIcon>
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid={`yt-saved-playlist-remove-${track.videoId}`}
                      onClick={() => onRemoveTrack(playlist.id, track.videoId)}
                      title={isVi ? 'Xóa khỏi danh sách' : 'Remove track'}
                      aria-label={isVi ? `Xóa ${track.title}` : `Remove ${track.title}`}
                      className="w-7 h-7 rounded-full text-zinc-500 hover:text-red-400 hover:bg-white/[0.1] flex items-center justify-center transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export function videoToSavedTrack(video: YTVideoResult): SavedMusicTrack {
  return toSavedMusicTrack(video);
}
