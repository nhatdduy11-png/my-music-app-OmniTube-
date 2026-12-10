import test from 'node:test';
import assert from 'node:assert/strict';
import {
  selectOptimalYouTubeMusicFormat,
  isSafeUpstreamAudioUrl,
  hasValidAudioMagicBytes,
  shouldAttemptYouTubeMusicAudio,
  computeAudioSyncAction,
  computeSmoothedDrift,
  hasSafePlaybackBufferAhead,
  shouldUseWebAudioMastering,
  resolveMasteringEqProfile,
  mergeTimeRanges,
  shouldWaitForGrowingBuffer,
  estimateMp3ByteOffset,
  classifyAudioPlayError,
  getOmniMusicAudioStreamUrl,
} from './youtubeMusicAudioSync';

test('selectOptimalYouTubeMusicFormat defaults to fast universal 48kHz MP3 and supports explicit Opus opt-in', () => {
  assert.equal(selectOptimalYouTubeMusicFormat('probably'), 'mp3');
  assert.equal(selectOptimalYouTubeMusicFormat('maybe'), 'mp3');
  assert.equal(selectOptimalYouTubeMusicFormat(''), 'mp3');
  assert.equal(selectOptimalYouTubeMusicFormat(undefined), 'mp3');
  assert.equal(selectOptimalYouTubeMusicFormat('probably', true), 'opus');
  assert.equal(selectOptimalYouTubeMusicFormat('', true), 'mp3');
});

test('isSafeUpstreamAudioUrl blocks loopback, metadata, private IPs, and mismatched vid params', () => {
  assert.equal(
    isSafeUpstreamAudioUrl('https://tunnel.yt-dl.click/stream?vid=kJQP7kiw5Fk', 'kJQP7kiw5Fk'),
    true
  );
  assert.equal(
    isSafeUpstreamAudioUrl('https://tunnel.yt-dl.click/stream?vid=OTHER_ID_11', 'kJQP7kiw5Fk'),
    false
  );
  assert.equal(isSafeUpstreamAudioUrl('http://127.0.0.1:8080/audio'), false);
  assert.equal(isSafeUpstreamAudioUrl('http://169.254.169.254/latest/meta-data'), false);
  assert.equal(isSafeUpstreamAudioUrl('http://10.0.0.5/internal'), false);
  assert.equal(isSafeUpstreamAudioUrl('http://192.168.1.10/audio'), false);
  assert.equal(isSafeUpstreamAudioUrl('http://localhost:3000/api/secret'), false);
  assert.equal(isSafeUpstreamAudioUrl('file:///etc/passwd'), false);
});

test('hasValidAudioMagicBytes validates Ogg/Opus and MP3 headers while rejecting HTML/JSON errors', () => {
  const oggBytes = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0x00, 0x02]);
  const id3Bytes = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00, 0x00]);
  const mp3FrameBytes = new Uint8Array([0xff, 0xfb, 0x90, 0x64]);
  const htmlBytes = new TextEncoder().encode('<!DOCTYPE html><html>Error</html>');
  const jsonBytes = new TextEncoder().encode('{"error":"unavailable"}');

  assert.equal(hasValidAudioMagicBytes(oggBytes, 'opus'), true);
  assert.equal(hasValidAudioMagicBytes(id3Bytes, 'opus'), false);
  assert.equal(hasValidAudioMagicBytes(id3Bytes, 'mp3'), true);
  assert.equal(hasValidAudioMagicBytes(mp3FrameBytes, 'mp3'), true);
  assert.equal(hasValidAudioMagicBytes(htmlBytes, 'opus'), false);
  assert.equal(hasValidAudioMagicBytes(htmlBytes, 'mp3'), false);
  assert.equal(hasValidAudioMagicBytes(jsonBytes, 'mp3'), false);
});

test('shouldAttemptYouTubeMusicAudio safely skips live streams, fallback embeds, and active OS PiP', () => {
  assert.equal(
    shouldAttemptYouTubeMusicAudio({
      enabled: true,
      isLive: false,
      videoId: 'kJQP7kiw5Fk',
      apiFailed: false,
      isSystemPipActive: false,
    }),
    true
  );
  assert.equal(
    shouldAttemptYouTubeMusicAudio({
      enabled: true,
      isLive: true,
      videoId: 'kJQP7kiw5Fk',
      apiFailed: false,
    }),
    false
  );
  assert.equal(
    shouldAttemptYouTubeMusicAudio({
      enabled: true,
      isLive: false,
      videoId: 'kJQP7kiw5Fk',
      apiFailed: true,
    }),
    false
  );
  assert.equal(
    shouldAttemptYouTubeMusicAudio({
      enabled: true,
      isLive: false,
      videoId: 'kJQP7kiw5Fk',
      apiFailed: false,
      isSystemPipActive: true,
    }),
    false
  );
  assert.equal(
    shouldAttemptYouTubeMusicAudio({
      enabled: false,
      isLive: false,
      videoId: 'kJQP7kiw5Fk',
      apiFailed: false,
    }),
    false
  );
});

test('computeAudioSyncAction uses wide zero-WSOLA deadband, gentle ±1.5% PLL, and only hard-seeks on real jumps', () => {
  // Paused video always pauses companion audio
  assert.deepEqual(
    computeAudioSyncAction({
      ytTimeSec: 10,
      audioLocalTimeSec: 10,
      audioStreamOffsetSec: 0,
      ytPlaybackRate: 1,
      seekableRanges: [{ start: 0, end: 180 }],
      isYtPlaying: false,
    }),
    { kind: 'pause' }
  );

  // Within 280ms YouTube IFrame postMessage jitter deadband -> hold exact locked 1.0x hardware rate!
  assert.deepEqual(
    computeAudioSyncAction({
      ytTimeSec: 15.22,
      audioLocalTimeSec: 15.0,
      audioStreamOffsetSec: 0,
      ytPlaybackRate: 1.25,
      seekableRanges: [{ start: 0, end: 180 }],
      isYtPlaying: true,
    }),
    { kind: 'hold', targetRate: 1.25 }
  );

  // Sustained 550ms behind -> ultra-gentle <= 1.5% PLL glide without WSOLA warble or clicking
  const pll = computeAudioSyncAction({
    ytTimeSec: 30.55,
    audioLocalTimeSec: 30.0,
    audioStreamOffsetSec: 0,
    ytPlaybackRate: 1,
    seekableRanges: [{ start: 0, end: 180 }],
    isYtPlaying: true,
    smoothedDriftSec: 0.55,
  });
  assert.equal(pll.kind, 'pll-nudge');
  if (pll.kind === 'pll-nudge') {
    assert.ok(pll.targetRate > 1.0 && pll.targetRate <= 1.015);
  }

  // Hysteresis: while already nudging, 0.16s still finishes gliding back to <= 0.10s
  const settling = computeAudioSyncAction({
    ytTimeSec: 30.16,
    audioLocalTimeSec: 30.0,
    audioStreamOffsetSec: 0,
    ytPlaybackRate: 1,
    seekableRanges: [{ start: 0, end: 180 }],
    isYtPlaying: true,
    smoothedDriftSec: 0.16,
    isCurrentlyNudging: true,
  });
  assert.equal(settling.kind, 'pll-nudge');

  // Once settled <= 0.10s -> locks back to exact 1.0x
  assert.deepEqual(
    computeAudioSyncAction({
      ytTimeSec: 30.07,
      audioLocalTimeSec: 30.0,
      audioStreamOffsetSec: 0,
      ytPlaybackRate: 1,
      seekableRanges: [{ start: 0, end: 180 }],
      isYtPlaying: true,
      smoothedDriftSec: 0.07,
      isCurrentlyNudging: true,
    }),
    { kind: 'hold', targetRate: 1 }
  );

  // User jumped forward inside seekable range -> instant local seek
  const localSeek = computeAudioSyncAction({
    ytTimeSec: 95,
    audioLocalTimeSec: 12,
    audioStreamOffsetSec: 0,
    ytPlaybackRate: 1,
    seekableRanges: [{ start: 0, end: 210 }],
    isYtPlaying: true,
  });
  assert.equal(localSeek.kind, 'local-seek');
  if (localSeek.kind === 'local-seek') {
    assert.equal(localSeek.targetLocalSec, 95);
  }

  // User jumped far ahead of buffered range on live uncached stream -> reload-stream at startSec
  const reload = computeAudioSyncAction({
    ytTimeSec: 142.7,
    audioLocalTimeSec: 12,
    audioStreamOffsetSec: 0,
    ytPlaybackRate: 1,
    seekableRanges: [{ start: 0, end: 32 }],
    isYtPlaying: true,
  });
  assert.equal(reload.kind, 'reload-stream');
  if (reload.kind === 'reload-stream') {
    assert.equal(reload.startSec, 142);
  }

  // Respects audioStreamOffsetSec when reloaded from ?start=142
  const syncedAfterReload = computeAudioSyncAction({
    ytTimeSec: 147.03,
    audioLocalTimeSec: 5.0,
    audioStreamOffsetSec: 142,
    ytPlaybackRate: 1,
    seekableRanges: [{ start: 0, end: 20 }],
    isYtPlaying: true,
  });
  assert.deepEqual(syncedAfterReload, { kind: 'hold', targetRate: 1 });
});

test('computeSmoothedDrift rejects single-frame YouTube postMessage spikes', () => {
  assert.equal(computeSmoothedDrift([0.05, 0.08, 0.72, 0.06]), 0.07);
  assert.equal(computeSmoothedDrift([-0.1, 0.02, 0.04]), 0.02);
  assert.equal(computeSmoothedDrift([]), 0);
});

test('hasSafePlaybackBufferAhead requires >= 2.2s buffered ahead (or readyState 4) to prevent startup stutter', () => {
  // Only 0.4s buffered at readyState 2 -> wait so decoder doesn't underrun
  assert.equal(
    hasSafePlaybackBufferAhead({
      targetLocalSec: 1.0,
      ranges: [{ start: 0, end: 1.4 }],
      readyState: 2,
    }),
    false
  );
  // 3.5s buffered ahead -> safe to activate cleanly
  assert.equal(
    hasSafePlaybackBufferAhead({
      targetLocalSec: 1.0,
      ranges: [{ start: 0, end: 4.5 }],
      readyState: 3,
    }),
    true
  );
  // readyState 4 (HAVE_ENOUGH_DATA) -> always safe
  assert.equal(
    hasSafePlaybackBufferAhead({
      targetLocalSec: 0,
      ranges: [{ start: 0, end: 1.0 }],
      readyState: 4,
    }),
    true
  );
});

test('shouldUseWebAudioMastering keeps auto and pure on native hardware pipeline and uses Web Audio only for deep-bass', () => {
  assert.equal(shouldUseWebAudioMastering('auto'), false);
  assert.equal(shouldUseWebAudioMastering('pure'), false);
  assert.equal(shouldUseWebAudioMastering('deep-bass'), true);
});

test('resolveMasteringEqProfile guarantees strict negative headroom so loud EDM/Remix tracks never clip', () => {
  // Simulate loud Music/Remix adaptive input with positive preampDb (+2.5dB) & high bass (+5.5dB)
  const loudRemixAdaptive = {
    bassDb: 5.5,
    midDb: 1.5,
    presenceDb: 3.2,
    trebleDb: 4.2,
    preampDb: 2.5,
    compressorOn: true,
  };

  const pure = resolveMasteringEqProfile('pure', loudRemixAdaptive);
  assert.equal(pure.bassDb, 0);
  assert.equal(pure.trebleDb, 0);
  assert.equal(pure.preampDb, 0);
  assert.equal(pure.compressorOn, false);

  const deep = resolveMasteringEqProfile('deep-bass', loudRemixAdaptive);
  assert.ok(deep.bassDb >= 2.5);
  // Preamp MUST more than offset peak bass boost -> zero clipping!
  assert.ok(deep.preampDb + deep.bassDb <= -0.8);
  assert.equal(deep.compressorOn, true);

  const auto = resolveMasteringEqProfile('auto', loudRemixAdaptive);
  assert.ok(auto.bassDb > 0 && auto.bassDb <= 1.8);
  // Even with positive input preampDb (+2.5), auto enforces strict negative headroom!
  const maxBand = Math.max(auto.bassDb, auto.midDb, auto.presenceDb, auto.trebleDb);
  assert.ok(auto.preampDb + maxBand <= -0.8);
});

test('mergeTimeRanges unions seekable and buffered ranges so chunked streams remain locally seekable', () => {
  const emptySeekable = { length: 0, start: () => 0, end: () => 0 };
  const activeBuffered = {
    length: 2,
    start: (i: number) => (i === 0 ? 0 : 12.0),
    end: (i: number) => (i === 0 ? 12.1 : 38.5),
  };
  const merged = mergeTimeRanges(emptySeekable, activeBuffered);
  assert.deepEqual(merged, [{ start: 0, end: 38.5 }]);

  const disjoint = mergeTimeRanges(
    [{ start: 0, end: 10 }],
    [{ start: 25, end: 40 }]
  );
  assert.deepEqual(disjoint, [
    { start: 0, end: 10 },
    { start: 25, end: 40 },
  ]);
});

test('shouldWaitForGrowingBuffer prevents unnecessary reload loops during startup buffering', () => {
  // Video is at 4.5s while fresh stream from 0s has buffered 2.1s after 1.5s -> wait briefly
  assert.equal(
    shouldWaitForGrowingBuffer({
      targetLocalSec: 4.5,
      bufferedEndSec: 2.1,
      streamOffsetSec: 0,
      elapsedLoadMs: 1500,
    }),
    true
  );
  // User jumped way ahead to 90s while buffered only 4s -> reload immediately with ?start=90
  assert.equal(
    shouldWaitForGrowingBuffer({
      targetLocalSec: 90,
      bufferedEndSec: 4,
      streamOffsetSec: 0,
      elapsedLoadMs: 1500,
    }),
    false
  );
  // Wait budget expired (> 4.5s) -> stop waiting
  assert.equal(
    shouldWaitForGrowingBuffer({
      targetLocalSec: 6,
      bufferedEndSec: 2,
      streamOffsetSec: 0,
      elapsedLoadMs: 5000,
    }),
    false
  );
});

test('estimateMp3ByteOffset calculates conservative byte threshold for local .part seeking', () => {
  // At 256kbps (32KB/s), 30s + 6s cushion = 36 * 32000 + 98304 = 1,250,304 bytes
  const offset30 = estimateMp3ByteOffset(30, 256);
  assert.ok(offset30 >= 1_200_000 && offset30 <= 1_350_000);
  assert.ok(estimateMp3ByteOffset(60, 256) > offset30);
});

test('classifyAudioPlayError distinguishes autoplay blocks and benign aborts from real media errors', () => {
  const notAllowed = Object.assign(new Error('play() failed because the user didn\'t interact'), {
    name: 'NotAllowedError',
  });
  const abortErr = Object.assign(new Error('The play() request was interrupted by a new load'), {
    name: 'AbortError',
  });
  const decodeErr = Object.assign(new Error('Media decoding failed'), {
    name: 'NotSupportedError',
  });

  assert.equal(classifyAudioPlayError(notAllowed), 'autoplay-blocked');
  assert.equal(classifyAudioPlayError(abortErr), 'aborted');
  assert.equal(classifyAudioPlayError(decodeErr), 'media-error');
});

test('Omni Music resolves audio directly through the Android Innertube player client', async () => {
  const originalFetch = globalThis.fetch;
  const requests: string[] = [];
  const clients: string[] = [];
  globalThis.fetch = async (input, init) => {
    requests.push(String(input));
    const body = JSON.parse(String(init?.body));
    clients.push(body.context.client.clientName);
    assert.equal(body.videoId, 'abcdefghijk');
    return {
      ok: true,
      status: 200,
      json: async () => ({
        streamingData: {
          adaptiveFormats: [
            { mimeType: 'audio/mp4; codecs="mp4a.40.2"', url: 'https://rr.example/audio' },
          ],
        },
      }),
    } as Response;
  };

  try {
    assert.equal(
      await getOmniMusicAudioStreamUrl('abcdefghijk', { forceRefresh: true }),
      'https://rr.example/audio'
    );
    assert.deepEqual(clients, ['ANDROID', 'IOS']);
    assert.ok(
      requests.every(
        (url) => url === 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false'
      )
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Omni Music tries the iOS Innertube client before external audio fallbacks', async () => {
  const originalFetch = globalThis.fetch;
  const clients: string[] = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.includes('/youtubei/v1/player')) {
      const body = JSON.parse(String(init?.body));
      clients.push(body.context.client.clientName);
      return {
        ok: true,
        status: 200,
        json: async () =>
          body.context.client.clientName === 'IOS'
            ? {
                streamingData: {
                  adaptiveFormats: [
                    { mimeType: 'audio/mp4', url: 'https://rr.example/ios-audio' },
                  ],
                },
              }
            : { playabilityStatus: { status: 'UNPLAYABLE' } },
      } as Response;
    }
    throw new Error('External fallbacks should not be needed when iOS returns a stream');
  };

  try {
    assert.equal(
      await getOmniMusicAudioStreamUrl('lmnopqrstuv', { forceRefresh: true }),
      'https://rr.example/ios-audio'
    );
    assert.deepEqual(clients, ['ANDROID', 'IOS']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Omni Music falls back to public Piped audio streams when Innertube has no direct URL', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes('/youtubei/v1/player')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ playabilityStatus: { status: 'UNPLAYABLE' } }),
      } as Response;
    }
    if (url.startsWith('https://pipedapi.kavin.rocks/streams/')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          audioStreams: [{ url: 'https://rr.example/piped-audio', bitrate: 128_000 }],
        }),
      } as Response;
    }
    throw new Error('Other public fallbacks are not expected in this case');
  };

  try {
    assert.equal(
      await getOmniMusicAudioStreamUrl('mnopqrstvwx', { forceRefresh: true }),
      'https://rr.example/piped-audio'
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
