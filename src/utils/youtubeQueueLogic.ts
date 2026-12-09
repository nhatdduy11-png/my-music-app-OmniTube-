export type QueueLoopMode = 'off' | 'all' | 'one';

export interface QueueTrackItem {
  id: string;
  title: string;
  author: string;
  authorAvatar?: string;
  avatar?: string;
  cover: string;
  url: string;
  duration: number;
  views?: number;
  viewText?: string;
  uploadedDate?: string;
  isLive?: boolean;
}

export interface PlaylistQueueState {
  title: string;
  subtitle: string;
  isPrivate: boolean;
  items: QueueTrackItem[];
  currentIndex: number;
  loopMode: QueueLoopMode;
  shuffled: boolean;
  originalOrderIds: string[];
}

export function createEmptyQueueState(): PlaylistQueueState {
  return {
    title: '',
    subtitle: '',
    isPrivate: false,
    items: [],
    currentIndex: -1,
    loopMode: 'off',
    shuffled: false,
    originalOrderIds: [],
  };
}

export function createQueueSession(params: {
  title: string;
  subtitle?: string;
  isPrivate?: boolean;
  items: QueueTrackItem[];
  startIndex?: number;
}): PlaylistQueueState {
  const deduped: QueueTrackItem[] = [];
  const seen = new Set<string>();
  for (const item of params.items) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    deduped.push(item);
  }
  if (deduped.length === 0) {
    return createEmptyQueueState();
  }
  const safeIdx = Math.max(
    0,
    Math.min(deduped.length - 1, Math.floor(params.startIndex ?? 0))
  );
  return {
    title: params.title.trim() || 'Danh sách chờ',
    subtitle: (params.subtitle || '').trim(),
    isPrivate: Boolean(params.isPrivate),
    items: deduped,
    currentIndex: safeIdx,
    loopMode: 'off',
    shuffled: false,
    originalOrderIds: deduped.map((i) => i.id),
  };
}

export function appendItemToQueue(
  state: PlaylistQueueState,
  item: QueueTrackItem,
  options: {
    currentPlayingItem?: QueueTrackItem | null;
    fallbackTitle?: string;
    fallbackSubtitle?: string;
  } = {}
): { nextState: PlaylistQueueState; added: boolean } {
  if (!item?.id) return { nextState: state, added: false };

  // Seed empty queue with currently playing item first (authentic YouTube queue behavior)
  if (state.items.length === 0) {
    const seedItems: QueueTrackItem[] = [];
    if (options.currentPlayingItem?.id && options.currentPlayingItem.id !== item.id) {
      seedItems.push(options.currentPlayingItem);
    }
    seedItems.push(item);
    return {
      nextState: createQueueSession({
        title: options.fallbackTitle || 'Danh sách chờ',
        subtitle: options.fallbackSubtitle || 'OmniTube',
        items: seedItems,
        startIndex: 0,
      }),
      added: true,
    };
  }

  if (state.items.some((existing) => existing.id === item.id)) {
    return { nextState: state, added: false };
  }

  return {
    nextState: {
      ...state,
      items: [...state.items, item],
      originalOrderIds: [...state.originalOrderIds, item.id],
    },
    added: true,
  };
}

export function playItemNextInQueue(
  state: PlaylistQueueState,
  item: QueueTrackItem,
  options: {
    currentPlayingItem?: QueueTrackItem | null;
    fallbackTitle?: string;
    fallbackSubtitle?: string;
  } = {}
): PlaylistQueueState {
  if (!item?.id) return state;

  if (state.items.length === 0) {
    return appendItemToQueue(state, item, options).nextState;
  }

  const activeId = state.items[state.currentIndex]?.id;
  if (activeId === item.id) return state;

  const filtered = state.items.filter((x) => x.id !== item.id);
  const newActiveIdx = activeId
    ? Math.max(0, filtered.findIndex((x) => x.id === activeId))
    : 0;
  const insertAt = Math.min(filtered.length, newActiveIdx + 1);
  const nextItems = [
    ...filtered.slice(0, insertAt),
    item,
    ...filtered.slice(insertAt),
  ];

  const origFiltered = state.originalOrderIds.filter((id) => id !== item.id);
  const origActivePos = activeId ? origFiltered.indexOf(activeId) : -1;
  const origInsertAt = origActivePos >= 0 ? origActivePos + 1 : origFiltered.length;
  const nextOrig = [
    ...origFiltered.slice(0, origInsertAt),
    item.id,
    ...origFiltered.slice(origInsertAt),
  ];

  return {
    ...state,
    items: nextItems,
    currentIndex: newActiveIdx,
    originalOrderIds: nextOrig,
  };
}

export function selectQueueIndex(
  state: PlaylistQueueState,
  index: number
): PlaylistQueueState {
  if (state.items.length === 0) return state;
  const safeIdx = Math.max(0, Math.min(state.items.length - 1, Math.floor(index)));
  return {
    ...state,
    currentIndex: safeIdx,
  };
}

export function removeItemFromQueue(
  state: PlaylistQueueState,
  index: number
): PlaylistQueueState {
  if (index < 0 || index >= state.items.length) return state;
  const removed = state.items[index];
  const nextItems = state.items.filter((_, idx) => idx !== index);
  if (nextItems.length === 0) {
    return createEmptyQueueState();
  }
  let nextCurrent = state.currentIndex;
  if (index < state.currentIndex) {
    nextCurrent = state.currentIndex - 1;
  } else if (index === state.currentIndex) {
    nextCurrent = Math.min(state.currentIndex, nextItems.length - 1);
  }
  return {
    ...state,
    items: nextItems,
    currentIndex: nextCurrent,
    originalOrderIds: state.originalOrderIds.filter((id) => id !== removed.id),
  };
}

export function reorderQueueItem(
  state: PlaylistQueueState,
  fromIndex: number,
  toIndex: number
): PlaylistQueueState {
  const len = state.items.length;
  if (
    len < 2 ||
    fromIndex < 0 ||
    fromIndex >= len ||
    toIndex < 0 ||
    toIndex >= len ||
    fromIndex === toIndex
  ) {
    return state;
  }
  const activeId = state.items[state.currentIndex]?.id;
  const nextItems = [...state.items];
  const [moved] = nextItems.splice(fromIndex, 1);
  nextItems.splice(toIndex, 0, moved);

  const nextCurrent = activeId
    ? Math.max(0, nextItems.findIndex((x) => x.id === activeId))
    : state.currentIndex;

  return {
    ...state,
    items: nextItems,
    currentIndex: nextCurrent,
    originalOrderIds: state.shuffled
      ? state.originalOrderIds
      : nextItems.map((x) => x.id),
  };
}

export function cycleQueueLoopMode(mode: QueueLoopMode): QueueLoopMode {
  if (mode === 'off') return 'all';
  if (mode === 'all') return 'one';
  return 'off';
}

export function toggleQueueShuffle(
  state: PlaylistQueueState,
  rng: () => number = Math.random
): PlaylistQueueState {
  if (state.items.length <= 1) {
    return { ...state, shuffled: !state.shuffled };
  }

  const activeItem = state.items[state.currentIndex] || state.items[0];

  if (!state.shuffled) {
    // Enable shuffle: keep active item at index 0, Fisher-Yates shuffle the rest
    const rest = state.items.filter((x) => x.id !== activeItem.id);
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = rest[i];
      rest[i] = rest[j];
      rest[j] = tmp;
    }
    return {
      ...state,
      shuffled: true,
      items: [activeItem, ...rest],
      currentIndex: 0,
      originalOrderIds:
        state.originalOrderIds.length > 0
          ? state.originalOrderIds
          : state.items.map((x) => x.id),
    };
  }

  // Disable shuffle: restore original order while preserving currently playing track index
  const byId = new Map(state.items.map((x) => [x.id, x]));
  const restored: QueueTrackItem[] = [];
  const added = new Set<string>();
  for (const id of state.originalOrderIds) {
    const found = byId.get(id);
    if (found && !added.has(id)) {
      restored.push(found);
      added.add(id);
    }
  }
  for (const item of state.items) {
    if (!added.has(item.id)) {
      restored.push(item);
      added.add(item.id);
    }
  }
  const restoredActiveIdx = Math.max(
    0,
    restored.findIndex((x) => x.id === activeItem.id)
  );
  return {
    ...state,
    shuffled: false,
    items: restored,
    currentIndex: restoredActiveIdx,
  };
}

export function resolveNextQueueIndex(state: PlaylistQueueState): number | null {
  const len = state.items.length;
  if (len === 0) return null;
  if (state.loopMode === 'one') {
    return Math.max(0, Math.min(len - 1, state.currentIndex));
  }
  if (state.currentIndex + 1 < len) {
    return state.currentIndex + 1;
  }
  if (state.loopMode === 'all') {
    return 0;
  }
  return null;
}

export function resolvePrevQueueIndex(state: PlaylistQueueState): number | null {
  const len = state.items.length;
  if (len === 0) return null;
  if (state.currentIndex > 0) {
    return state.currentIndex - 1;
  }
  if (state.loopMode === 'all') {
    return len - 1;
  }
  return 0;
}
