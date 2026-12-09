export type YouTubeShortcutAction =
  | { type: 'togglePlay' }
  | { type: 'seekBy'; seconds: number }
  | { type: 'seekPercent'; percent: number }
  | { type: 'seekToStart' }
  | { type: 'seekToEnd' }
  | { type: 'adjustVolume'; delta: number }
  | { type: 'toggleMute' }
  | { type: 'toggleFullscreen' }
  | { type: 'toggleTheater' }
  | { type: 'toggleMiniPlayer' }
  | { type: 'toggleCaptions' }
  | { type: 'adjustPlaybackRate'; delta: number }
  | { type: 'playNext' }
  | { type: 'focusSearch' }
  | { type: 'toggleShortcutsHelp' }
  | { type: 'escape' };

export interface YouTubeShortcutEventLike {
  key: string;
  code?: string;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  isEditableTarget?: boolean;
}

export interface YouTubeShortcutContext {
  isWatchView: boolean;
  hasActiveMedia: boolean;
  isShortcutsModalOpen?: boolean;
}

/**
 * Pure standard YouTube Web keyboard shortcut resolver.
 * Mirrors official youtube.com desktop shortcuts while safely ignoring
 * text inputs, textareas, contentEditable regions, and OS modifier combos.
 */
export function resolveYouTubeShortcut(
  ev: YouTubeShortcutEventLike,
  ctx: YouTubeShortcutContext
): YouTubeShortcutAction | null {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) {
    return null;
  }

  if (ev.key === 'Escape') {
    return { type: 'escape' };
  }

  // Never hijack typing inside search bars, comment boxes, or modals
  if (ev.isEditableTarget) {
    return null;
  }

  const key = ev.key;
  const lower = key.toLowerCase();

  // Global OmniTube shortcuts (work on Home, Search, Watch, etc.)
  if (key === '?' || ((key === '/' || ev.code === 'Slash') && ev.shiftKey)) {
    return { type: 'toggleShortcutsHelp' };
  }
  if ((key === '/' || ev.code === 'Slash') && !ev.shiftKey) {
    return { type: 'focusSearch' };
  }

  // If shortcuts modal is open, don't trigger playback actions behind it
  if (ctx.isShortcutsModalOpen) {
    return null;
  }

  // Playback / Watch shortcuts require an active video (either Watch or MiniPlayer)
  if (!ctx.isWatchView && !ctx.hasActiveMedia) {
    return null;
  }

  // Toggle MiniPlayer works from Watch (minimize) or MiniPlayer (expand)
  if (lower === 'i' && !ev.shiftKey) {
    return { type: 'toggleMiniPlayer' };
  }

  // Space / K -> Play/Pause
  if (lower === 'k' || (key === ' ' && ctx.isWatchView)) {
    return { type: 'togglePlay' };
  }

  // J / L -> Rewind / Fast-forward 10s
  if (lower === 'j' && !ev.shiftKey) {
    return { type: 'seekBy', seconds: -10 };
  }
  if (lower === 'l' && !ev.shiftKey) {
    return { type: 'seekBy', seconds: 10 };
  }

  // Mute -> M
  if (lower === 'm' && !ev.shiftKey) {
    return { type: 'toggleMute' };
  }

  // Watch-specific shortcuts (so arrows/numbers don't hijack Home scrolling unless watching)
  if (!ctx.isWatchView) {
    return null;
  }

  if (key === 'ArrowLeft') {
    return { type: 'seekBy', seconds: -5 };
  }
  if (key === 'ArrowRight') {
    return { type: 'seekBy', seconds: 5 };
  }
  if (key === 'ArrowUp') {
    return { type: 'adjustVolume', delta: 5 };
  }
  if (key === 'ArrowDown') {
    return { type: 'adjustVolume', delta: -5 };
  }
  if (lower === 'f' && !ev.shiftKey) {
    return { type: 'toggleFullscreen' };
  }
  if (lower === 't' && !ev.shiftKey) {
    return { type: 'toggleTheater' };
  }
  if (lower === 'c' && !ev.shiftKey) {
    return { type: 'toggleCaptions' };
  }
  if (key === '<' || (key === ',' && ev.shiftKey)) {
    return { type: 'adjustPlaybackRate', delta: -0.25 };
  }
  if (key === '>' || (key === '.' && ev.shiftKey)) {
    return { type: 'adjustPlaybackRate', delta: 0.25 };
  }
  if (lower === 'n' && ev.shiftKey) {
    return { type: 'playNext' };
  }
  if (key === 'Home') {
    return { type: 'seekToStart' };
  }
  if (key === 'End') {
    return { type: 'seekToEnd' };
  }
  if (key >= '0' && key <= '9' && !ev.shiftKey) {
    return { type: 'seekPercent', percent: Number(key) * 10 };
  }

  return null;
}

export interface ShortcutDisplayItem {
  keys: string[];
  labelVi: string;
  labelEn: string;
}

export interface ShortcutDisplayGroup {
  titleVi: string;
  titleEn: string;
  items: ShortcutDisplayItem[];
}

export const YOUTUBE_SHORTCUT_GROUPS: ShortcutDisplayGroup[] = [
  {
    titleVi: 'Phát lại & Tua video',
    titleEn: 'Playback & Seeking',
    items: [
      { keys: ['K', 'Space'], labelVi: 'Phát / Tạm dừng', labelEn: 'Play / Pause' },
      { keys: ['J'], labelVi: 'Tua lùi 10 giây', labelEn: 'Rewind 10 seconds' },
      { keys: ['L'], labelVi: 'Tua tới 10 giây', labelEn: 'Forward 10 seconds' },
      { keys: ['←', '→'], labelVi: 'Tua lùi / tới 5 giây', labelEn: 'Seek backward / forward 5s' },
      { keys: ['0–9'], labelVi: 'Nhảy tới 0% – 90% video', labelEn: 'Jump to 0% – 90%' },
      { keys: ['Shift', 'N'], labelVi: 'Chuyển video tiếp theo', labelEn: 'Next video' },
      { keys: ['<', '>'], labelVi: 'Giảm / Tăng tốc độ phát', labelEn: 'Decrease / Increase speed' },
    ],
  },
  {
    titleVi: 'Âm thanh, Hiển thị & Điều hướng',
    titleEn: 'Audio, Display & Navigation',
    items: [
      { keys: ['↑', '↓'], labelVi: 'Tăng / Giảm âm lượng 5%', labelEn: 'Volume up / down 5%' },
      { keys: ['M'], labelVi: 'Tắt / Bật tiếng', labelEn: 'Mute / Unmute' },
      { keys: ['F'], labelVi: 'Toàn màn hình', labelEn: 'Fullscreen' },
      { keys: ['T'], labelVi: 'Chế độ rạp chiếu phim', labelEn: 'Theater mode' },
      { keys: ['I'], labelVi: 'Trình phát thu nhỏ (MiniPlayer)', labelEn: 'MiniPlayer' },
      { keys: ['C'], labelVi: 'Bật / Tắt phụ đề', labelEn: 'Toggle captions' },
      { keys: ['/'], labelVi: 'Nhảy tới ô tìm kiếm', labelEn: 'Focus search bar' },
      { keys: ['?'], labelVi: 'Mở / Đóng bảng phím tắt', labelEn: 'Show keyboard shortcuts' },
    ],
  },
];

export const PLAYBACK_SPEED_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export function stepPlaybackRate(current: number, delta: number): number {
  const safeCurrent = Number.isFinite(current) ? current : 1;
  let closestIdx = 3; // 1.0x
  let minDiff = Infinity;
  for (let i = 0; i < PLAYBACK_SPEED_STEPS.length; i++) {
    const diff = Math.abs(PLAYBACK_SPEED_STEPS[i] - safeCurrent);
    if (diff < minDiff) {
      minDiff = diff;
      closestIdx = i;
    }
  }
  const nextIdx = Math.max(
    0,
    Math.min(PLAYBACK_SPEED_STEPS.length - 1, closestIdx + (delta >= 0 ? 1 : -1))
  );
  return PLAYBACK_SPEED_STEPS[nextIdx];
}
