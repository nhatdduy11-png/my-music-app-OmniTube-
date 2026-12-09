import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMediaSessionArtwork,
  clampMediaSessionPositionState,
  clearBrowserMediaSession,
  createScreenWakeLockController,
  updateBrowserMediaSession,
  updateMediaSessionPositionState,
  type MediaSessionLike,
  type WakeLockDocumentLike,
  type WakeLockNavigatorLike,
  type WakeLockSentinelLike,
} from './screenWakeLock';
import { parseCsvLine, parseYouTubeSubscriptionsCsv } from './youtubeTakeoutParser';

function createMockDocument(initialVisibility = 'visible') {
  const listeners = new Map<string, Set<() => void>>();
  let visibilityState = initialVisibility;
  const doc: WakeLockDocumentLike & { setVisibility: (state: string) => void } = {
    get visibilityState() {
      return visibilityState;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    setVisibility(state: string) {
      visibilityState = state;
      listeners.get('visibilitychange')?.forEach((fn) => fn());
    },
  };
  return doc;
}

test('ScreenWakeLockController acquires, releases, and re-acquires on visibilitychange', async () => {
  let requestCount = 0;
  let releaseCount = 0;
  let currentReleaseListeners: (() => void)[] = [];
  let activeSentinel: WakeLockSentinelLike | null = null;

  const mockNav: WakeLockNavigatorLike = {
    wakeLock: {
      async request(type) {
        assert.equal(type, 'screen');
        requestCount += 1;
        currentReleaseListeners = [];
        const sentinel: WakeLockSentinelLike = {
          released: false,
          async release() {
            if (!sentinel.released) {
              sentinel.released = true;
              releaseCount += 1;
              currentReleaseListeners.forEach((fn) => fn());
            }
          },
          addEventListener(_t, fn) {
            currentReleaseListeners.push(fn);
          },
          removeEventListener(_t, fn) {
            currentReleaseListeners = currentReleaseListeners.filter((l) => l !== fn);
          },
        };
        activeSentinel = sentinel;
        return sentinel;
      },
    },
  };

  const mockDoc = createMockDocument('visible');
  const statusHistory: boolean[] = [];

  const controller = createScreenWakeLockController({
    navigatorObj: mockNav,
    documentObj: mockDoc,
    onStatusChange: (active) => statusHistory.push(active),
  });

  // 1. Acquire wake lock while video plays
  const acquired = await controller.setDesiredActive(true);
  assert.equal(acquired, true);
  assert.equal(controller.isActive(), true);
  assert.equal(requestCount, 1);

  // 2. Simulate OS releasing wake lock when tab goes hidden
  await activeSentinel!.release();
  assert.equal(controller.isActive(), false);
  mockDoc.setVisibility('hidden');

  // 3. Returning to visible automatically re-acquires wake lock
  mockDoc.setVisibility('visible');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(requestCount, 2);
  assert.equal(controller.isActive(), true);

  // 4. Pausing releases wake lock cleanly
  await controller.setDesiredActive(false);
  assert.equal(controller.isActive(), false);
  assert.equal(controller.isDesired(), false);
  assert.equal(releaseCount, 2);
  assert.ok(statusHistory.includes(true));
  assert.equal(statusHistory[statusHistory.length - 1], false);

  await controller.dispose();
});

test('ScreenWakeLockController falls back cleanly when navigator.wakeLock is unavailable', async () => {
  let fallbackStarted = 0;
  let fallbackStopped = 0;
  const mockDoc = createMockDocument('visible');

  const controller = createScreenWakeLockController({
    navigatorObj: {},
    documentObj: mockDoc,
    startFallbackKeepAlive: () => {
      fallbackStarted += 1;
      return () => {
        fallbackStopped += 1;
      };
    },
  });

  const ok = await controller.setDesiredActive(true);
  assert.equal(ok, true);
  assert.equal(controller.isActive(), true);
  assert.equal(fallbackStarted, 1);

  await controller.setDesiredActive(false);
  assert.equal(controller.isActive(), false);
  assert.equal(fallbackStopped, 1);

  await controller.dispose();
});

test('parseCsvLine handles quoted commas and escaped double quotes', () => {
  assert.deepEqual(
    parseCsvLine('UCX6OQ3DkcsbYNE6H8uQQuVA,http://www.youtube.com/channel/UCX6OQ3DkcsbYNE6H8uQQuVA,"MrBeast, ""Official"" Channel"'),
    [
      'UCX6OQ3DkcsbYNE6H8uQQuVA',
      'http://www.youtube.com/channel/UCX6OQ3DkcsbYNE6H8uQQuVA',
      'MrBeast, "Official" Channel',
    ]
  );
});

test('parseYouTubeSubscriptionsCsv parses Google Takeout CSV (EN & VI), handles, and deduplicates', () => {
  const sampleCsv = `\uFEFFChannel Id,Channel Url,Channel Title
UCX6OQ3DkcsbYNE6H8uQQuVA,http://www.youtube.com/channel/UCX6OQ3DkcsbYNE6H8uQQuVA,MrBeast
UC_x5XG1OV2P6uZZ5FSM9Ttw,http://www.youtube.com/channel/UC_x5XG1OV2P6uZZ5FSM9Ttw,"Google for Developers, Official"
UCX6OQ3DkcsbYNE6H8uQQuVA,http://www.youtube.com/channel/UCX6OQ3DkcsbYNE6H8uQQuVA,MrBeast Duplicate
https://www.youtube.com/@MixiGaming3con
@chuyenmachu3duy
`;

  const parsed = parseYouTubeSubscriptionsCsv(sampleCsv);
  assert.equal(parsed.length, 4);
  assert.equal(parsed[0].channelId, 'UCX6OQ3DkcsbYNE6H8uQQuVA');
  assert.equal(parsed[0].name, 'MrBeast');
  assert.equal(parsed[1].name, 'Google for Developers, Official');
  assert.equal(parsed[2].handle, '@MixiGaming3con');
  assert.equal(parsed[3].handle, '@chuyenmachu3duy');
});

test('buildMediaSessionArtwork returns multi-resolution entries with inferred MIME types', () => {
  assert.deepEqual(buildMediaSessionArtwork(''), []);
  assert.deepEqual(buildMediaSessionArtwork(undefined), []);

  const jpgArt = buildMediaSessionArtwork('https://i.ytimg.com/vi/abc123/maxresdefault.jpg');
  assert.equal(jpgArt.length, 4);
  assert.deepEqual(
    jpgArt.map((a) => a.sizes),
    ['96x96', '192x192', '256x256', '512x512']
  );
  assert.equal(jpgArt[0].type, 'image/jpeg');

  const pngArt = buildMediaSessionArtwork('https://cdn.example.com/cover.PNG');
  assert.equal(pngArt[0].type, 'image/png');

  const webpArt = buildMediaSessionArtwork('https://cdn.example.com/cover.webp?v=2');
  assert.equal(webpArt[0].type, 'image/webp');
});

test('clampMediaSessionPositionState rejects invalid durations and clamps out-of-range positions', () => {
  assert.equal(clampMediaSessionPositionState(10, 0), null);
  assert.equal(clampMediaSessionPositionState(10, -5), null);
  assert.equal(clampMediaSessionPositionState(10, Number.NaN), null);
  assert.equal(clampMediaSessionPositionState(10, Number.POSITIVE_INFINITY), null);

  assert.deepEqual(clampMediaSessionPositionState(-12, 200, 1), {
    duration: 200,
    position: 0,
    playbackRate: 1,
  });
  assert.deepEqual(clampMediaSessionPositionState(250, 200, 1.25), {
    duration: 200,
    position: 200,
    playbackRate: 1.25,
  });
  assert.deepEqual(clampMediaSessionPositionState(45, 200, 0), {
    duration: 200,
    position: 45,
    playbackRate: 1,
  });
});

test('updateBrowserMediaSession syncs metadata, playbackState, handlers, positionState, and clears cleanly', () => {
  const registered = new Map<string, ((details: MediaSessionActionDetails) => void) | null>();
  let lastPositionState: MediaPositionState | undefined;

  const mockMs: MediaSessionLike = {
    metadata: null,
    playbackState: 'none',
    setActionHandler(action, handler) {
      registered.set(action, handler);
    },
    setPositionState(state) {
      lastPositionState = state;
    },
  };

  class MockMediaMetadata {
    title: string;
    artist: string;
    album: string;
    artwork: MediaImage[];
    constructor(init: MediaMetadataInit) {
      this.title = init.title || '';
      this.artist = init.artist || '';
      this.album = init.album || '';
      this.artwork = [...(init.artwork || [])];
    }
  }

  const events: string[] = [];
  updateBrowserMediaSession({
    title: 'Chúng Ta Của Tương Lai',
    artist: 'Sơn Tùng M-TP',
    album: 'Omni Music · YouTube Music',
    artworkUrl: 'https://i.ytimg.com/vi/abc/hq720.jpg',
    isPlaying: true,
    duration: 245,
    position: 62,
    onPlay: () => events.push('play'),
    onPause: () => events.push('pause'),
    onPreviousTrack: () => events.push('prev'),
    onNextTrack: () => events.push('next'),
    onSeekTo: (t) => events.push(`seekto:${t}`),
    onSeekBackward: (o) => events.push(`back:${o}`),
    onSeekForward: (o) => events.push(`fwd:${o}`),
    mediaSessionObj: mockMs,
    MediaMetadataCtor: MockMediaMetadata,
  });

  const meta = mockMs.metadata as MockMediaMetadata;
  assert.equal(meta.title, 'Chúng Ta Của Tương Lai');
  assert.equal(meta.artist, 'Sơn Tùng M-TP');
  assert.equal(meta.album, 'Omni Music · YouTube Music');
  assert.equal(meta.artwork.length, 4);
  assert.equal(mockMs.playbackState, 'playing');
  assert.deepEqual(lastPositionState, { duration: 245, position: 62, playbackRate: 1 });

  registered.get('play')?.({ action: 'play' });
  registered.get('pause')?.({ action: 'pause' });
  registered.get('previoustrack')?.({ action: 'previoustrack' });
  registered.get('nexttrack')?.({ action: 'nexttrack' });
  registered.get('seekto')?.({ action: 'seekto', seekTime: 128 });
  registered.get('seekbackward')?.({ action: 'seekbackward', seekOffset: 15 });
  registered.get('seekforward')?.({ action: 'seekforward' });

  assert.deepEqual(events, [
    'play',
    'pause',
    'prev',
    'next',
    'seekto:128',
    'back:15',
    'fwd:10',
  ]);

  assert.equal(updateMediaSessionPositionState(130, 245, 1, mockMs), true);
  assert.deepEqual(lastPositionState, { duration: 245, position: 130, playbackRate: 1 });

  clearBrowserMediaSession(mockMs);
  assert.equal(mockMs.playbackState, 'none');
  assert.equal(registered.get('play'), null);
  assert.equal(registered.get('pause'), null);
  assert.equal(registered.get('previoustrack'), null);
  assert.equal(registered.get('nexttrack'), null);
  assert.equal(registered.get('seekto'), null);
});

