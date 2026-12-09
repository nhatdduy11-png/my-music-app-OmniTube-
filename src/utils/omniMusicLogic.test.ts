import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGenreDiscoveryCards,
  buildMochyTopArtists,
  buildPersonalizedRecommendationShelves,
  clampEqGainDb,
  computeActiveWordProgress,
  computeLiquidSliderValue,
  computeLyricDistanceTier,
  computeSmartDspHeadroomGain,
  computeSmoothLyricTokens,
  computeTargetLyricScrollTop,
  convertYtmTimedLyricsToLrc,
  createDefaultMochyProfile,
  deduplicateOmniMusicTracks,
  detectLyricInterludeAfter,
  easeOutQuint,
  extractAmbientPaletteFromSeed,
  filterLibraryTracks,
  findActiveLyricIndex,
  formatListeningDuration,
  formatLrcTimestamp,
  formatProfileJoinDate,
  getAudioStreamSpecs,
  getLyricsAnimationProfile,
  getPresetBands,
  isInstrumentalLyricLine,
  normalizePrewarmAudioFormat,
  normalizeYtmLyricsSource,
  parseLrcLyrics,
  parseYouTubeUrlOrId,
  pickGachaTrackIndex,
  shouldEngageOmniAudioDsp,
  toOmniMusicTrack,
  type OmniMusicTrack,
} from './omniMusicLogic';

test('parseLrcLyrics parses single and multi-timestamp LRC lines sorted chronologically', () => {
  const sample = `
[ar:Porter Robinson]
[ti:Shelter]
[00:16.50] I could never find the right way to tell you
[00:22.10][01:10.00] But I will carry it along
[00:08.00] Have you noticed I've been gone
`;
  const lines = parseLrcLyrics(sample);
  assert.equal(lines.length, 4);
  assert.equal(lines[0].timeSec, 8);
  assert.equal(lines[0].text, "Have you noticed I've been gone");
  assert.equal(lines[1].timeSec, 16.5);
  assert.equal(lines[2].timeSec, 22.1);
  assert.equal(lines[3].timeSec, 70);
  assert.equal(lines[3].text, 'But I will carry it along');
});

test('findActiveLyricIndex resolves exact lyric line at any playback timestamp', () => {
  const lines = parseLrcLyrics(`
[00:05.00] Line one
[00:12.50] Line two
[00:20.00] Line three
`);
  assert.equal(findActiveLyricIndex(lines, 2.0), -1);
  assert.equal(findActiveLyricIndex(lines, 5.0), 0);
  assert.equal(findActiveLyricIndex(lines, 12.45), 1); // +0.12s lookahead smoothness
  assert.equal(findActiveLyricIndex(lines, 18.0), 1);
  assert.equal(findActiveLyricIndex(lines, 25.0), 2);
  assert.equal(findActiveLyricIndex([], 10), -1);
});

test('buildMochyTopArtists groups tracks by primary artist and preserves top songs', () => {
  const tracks: OmniMusicTrack[] = [
    {
      id: 'v1',
      title: 'Song A',
      artist: 'Sơn Tùng M-TP - Topic',
      cover: 'https://i.ytimg.com/vi/v1/hqdefault.jpg',
      url: 'https://music.youtube.com/watch?v=v1',
      duration: 210,
      views: 50_000_000,
    },
    {
      id: 'v2',
      title: 'Song B',
      artist: 'Sơn Tùng M-TP feat. Snoop Dogg',
      cover: 'https://i.ytimg.com/vi/v2/hqdefault.jpg',
      url: 'https://music.youtube.com/watch?v=v2',
      duration: 240,
      views: 120_000_000,
    },
    {
      id: 'v3',
      title: 'Song C',
      artist: 'The Weeknd',
      cover: 'https://i.ytimg.com/vi/v3/hqdefault.jpg',
      url: 'https://music.youtube.com/watch?v=v3',
      duration: 200,
      views: 80_000_000,
    },
  ];
  const artists = buildMochyTopArtists(tracks, 6);
  assert.equal(artists.length, 2);
  assert.equal(artists[0].name, 'Sơn Tùng M-TP');
  assert.equal(artists[0].trackCount, 2);
  assert.equal(artists[0].featuredRelease.id, 'v2');
  assert.equal(artists[1].name, 'The Weeknd');
});

test('extractAmbientPaletteFromSeed returns deterministic palette and formatListeningDuration formats cleanly', () => {
  const p1 = extractAmbientPaletteFromSeed('track-xyz');
  const p2 = extractAmbientPaletteFromSeed('track-xyz');
  assert.deepEqual(p1, p2);
  assert.ok(p1.surfaceFrom.startsWith('rgba('));

  assert.deepEqual(formatListeningDuration(0), { hours: 0, minutes: 0, label: '0m' });
  assert.deepEqual(formatListeningDuration(185 * 60), { hours: 3, minutes: 5, label: '3h 5m' });
  assert.deepEqual(formatListeningDuration(42 * 60 + 20), { hours: 0, minutes: 42, label: '42m' });
});

test('deduplicateOmniMusicTracks, filterLibraryTracks, EQ clamping and stream specs behave accurately', () => {
  const t1 = toOmniMusicTrack({
    id: 'abc12345678',
    title: 'Midnight Rain',
    author: 'Taylor Swift - Topic',
    cover: '',
    url: '',
    duration: 175,
    views: 1000,
  });
  assert.equal(t1.artist, 'Taylor Swift');
  assert.equal(deduplicateOmniMusicTracks([t1, t1]).length, 1);
  assert.equal(filterLibraryTracks([t1], 'taylor').length, 1);
  assert.equal(filterLibraryTracks([t1], 'nonexistent').length, 0);

  assert.equal(clampEqGainDb(20), 12);
  assert.equal(clampEqGainDb(-18), -12);
  assert.equal(clampEqGainDb(3.26), 3.5);
  assert.equal(getPresetBands('bassBoost')[0], 5.5);
  assert.equal(getAudioStreamSpecs('opus').extension, '.OPUS');
  assert.equal(getAudioStreamSpecs('mp3').bitrate, '256 kbps');
});

test('pickGachaTrackIndex never repeats current index when pool has multiple tracks', () => {
  for (let current = 0; current < 5; current++) {
    for (const r of [0, 0.25, 0.5, 0.75, 0.99]) {
      const next = pickGachaTrackIndex(5, current, () => r);
      assert.notEqual(next, current);
      assert.ok(next >= 0 && next < 5);
    }
  }
  assert.equal(pickGachaTrackIndex(1, 0), 0);
  assert.equal(pickGachaTrackIndex(0, 0), 0);
});

test('buildPersonalizedRecommendationShelves creates non-overlapping multi-shelf feeds and prioritizes liked artists', () => {
  const samplePool: OmniMusicTrack[] = Array.from({ length: 24 }, (_, i) => ({
    id: `trk_${String(i).padStart(2, '0')}aaaaa`.slice(0, 11),
    title: i % 3 === 0 ? `Chill Night ${i}` : i % 3 === 1 ? `V-Pop Remix ${i}` : `Acoustic Song ${i}`,
    artist: i === 22 ? 'Vũ.' : `Artist ${i}`,
    cover: `https://i.ytimg.com/vi/id${i}/hqdefault.jpg`,
    url: `https://music.youtube.com/watch?v=id${i}`,
    duration: 200 + i,
    views: (24 - i) * 1000,
  }));

  const liked = [samplePool[22]];
  const shelves = buildPersonalizedRecommendationShelves(samplePool, [], liked, []);
  assert.ok(shelves.length >= 3);
  assert.equal(shelves[0].id, 'for-you');
  // Artist affinity boost puts Vũ. at #1 in Made for you
  assert.equal(shelves[0].tracks[0].artist, 'Vũ.');

  // Zero duplicate IDs across shelves
  const seen = new Set<string>();
  for (const s of shelves) {
    for (const tr of s.tracks) {
      assert.equal(seen.has(tr.id), false);
      seen.add(tr.id);
    }
  }
});

test('buildGenreDiscoveryCards, parseYouTubeUrlOrId and profile formatters work accurately', () => {
  const pool: OmniMusicTrack[] = [
    {
      id: 'qHpE45b4INk',
      title: 'Nơi Này Có Anh',
      artist: 'Sơn Tùng M-TP',
      cover: 'https://example.com/c1.jpg',
      url: 'https://music.youtube.com/watch?v=qHpE45b4INk',
      duration: 261,
    },
    {
      id: 'L9igl6Q7LM4',
      title: 'SUPERCAR',
      artist: 'Sơn Tùng M-TP',
      cover: 'https://example.com/c2.jpg',
      url: 'https://music.youtube.com/watch?v=L9igl6Q7LM4',
      duration: 155,
    },
  ];
  const cards = buildGenreDiscoveryCards(pool);
  assert.equal(cards.length, 12);
  assert.equal(cards.filter((c) => c.group === 'forYou').length, 6);
  assert.equal(cards.filter((c) => c.group === 'moods').length, 6);
  assert.equal(cards[0].covers[0], 'https://example.com/c1.jpg');
  assert.equal(cards[0].covers[1], 'https://example.com/c2.jpg');

  assert.equal(parseYouTubeUrlOrId('https://music.youtube.com/watch?v=qHpE45b4INk&si=abc'), 'qHpE45b4INk');
  assert.equal(parseYouTubeUrlOrId('https://youtu.be/L9igl6Q7LM4'), 'L9igl6Q7LM4');
  assert.equal(parseYouTubeUrlOrId('cnHHCR7EW10'), 'cnHHCR7EW10');
  assert.equal(parseYouTubeUrlOrId('not-a-valid-url'), null);

  const prof = createDefaultMochyProfile(new Date('2026-12-05T10:00:00Z'));
  assert.ok(prof.userCode.startsWith('USR#'));
  assert.equal(formatProfileJoinDate('2026-12-05T10:00:00Z', 'vi'), 'tham gia vào 5 Tháng 12, 2026');
  assert.equal(formatProfileJoinDate('2026-12-05T10:00:00Z', 'en'), 'joined Dec 5, 2026');
});

test('convertYtmTimedLyricsToLrc converts YouTube Music InnerTube timed lyrics into synced LRC & clean plain text', () => {
  assert.equal(formatLrcTimestamp(20950), '[00:20.95]');
  assert.equal(formatLrcTimestamp(125430), '[02:05.43]');

  const result = convertYtmTimedLyricsToLrc([
    { lyricLine: 'Ngắm em thật lâu', cueRange: { startTimeMilliseconds: '31400' } },
    { lyricLine: '♪', cueRange: { startTimeMilliseconds: '0' } },
    { lyricLine: 'Em là ai từ đâu bước đến nơi đây', cueRange: { startTimeMilliseconds: '20950' } },
    { lyricLine: '   ', cueRange: { startTimeMilliseconds: '40000' } },
  ]);

  assert.equal(result.lineCount, 3);
  assert.equal(
    result.syncedLyrics,
    '[00:00.00] ♪\n[00:20.95] Em là ai từ đâu bước đến nơi đây\n[00:31.40] Ngắm em thật lâu'
  );
  // Plain lyrics omit pure musical note placeholders
  assert.equal(
    result.plainLyrics,
    'Em là ai từ đâu bước đến nơi đây\nNgắm em thật lâu'
  );

  // Round-trip into parseLrcLyrics & findActiveLyricIndex
  const parsed = parseLrcLyrics(result.syncedLyrics);
  assert.equal(parsed.length, 3);
  assert.equal(findActiveLyricIndex(parsed, 22), 1);
  assert.equal(parsed[1].text, 'Em là ai từ đâu bước đến nơi đây');

  // Source attribution & instrumental cue helpers
  assert.equal(normalizeYtmLyricsSource('Nguồn: LyricFind'), 'YouTube Music · LyricFind');
  assert.equal(normalizeYtmLyricsSource('Source: Musixmatch'), 'YouTube Music · Musixmatch');
  assert.equal(normalizeYtmLyricsSource(''), 'YouTube Music');
  assert.equal(isInstrumentalLyricLine('♪'), true);
  assert.equal(isInstrumentalLyricLine('[Instrumental]'), true);
  assert.equal(isInstrumentalLyricLine('Em là ai từ đâu bước đến'), false);
});

test('shouldEngageOmniAudioDsp, computeSmartDspHeadroomGain, and normalizePrewarmAudioFormat prevent clipping and cache misses', () => {
  assert.equal(shouldEngageOmniAudioDsp([0, 0, 0, 0, 0], false, 28), false);
  assert.equal(shouldEngageOmniAudioDsp([0, 0, 0, 0, 0], true, 0), false);
  assert.equal(shouldEngageOmniAudioDsp([4, 0, 0, 0, 0], false, 0), true);
  assert.equal(shouldEngageOmniAudioDsp([0, 0, 0, 0, 0], true, 30), true);

  const flatHeadroom = computeSmartDspHeadroomGain([0, 0, 0, 0, 0], false, 0);
  const boostedHeadroom = computeSmartDspHeadroomGain([8, 4, 0, 2, 5], true, 50);
  assert.equal(flatHeadroom, 0.96);
  assert.ok(boostedHeadroom < 0.75 && boostedHeadroom >= 0.62);

  assert.equal(normalizePrewarmAudioFormat('opus'), 'opus');
  assert.equal(normalizePrewarmAudioFormat('OPUS'), 'opus');
  assert.equal(normalizePrewarmAudioFormat('mp3'), 'mp3');
  assert.equal(normalizePrewarmAudioFormat(''), 'mp3');
  assert.equal(normalizePrewarmAudioFormat(undefined), 'mp3');
});

test('extractCleanLyricsQueries parses Artist - Song, strips emojis/MV tags, and includes track-only fallback', async () => {
  const { extractCleanLyricsQueries, computeEstimatedPlainLyricIndex } = await import('./omniMusicLogic');

  const c1 = extractCleanLyricsQueries(
    'Shakira & Burna Boy - DAI DAI 🔥 | Latin Pop x Afrobeat',
    'AURIX'
  );
  assert.equal(c1[0].trackName, 'DAI DAI');
  assert.equal(c1[0].artistName, 'Shakira & Burna Boy');
  assert.ok(c1.some((c) => c.trackName === 'DAI DAI' && c.artistName === ''));

  const c2 = extractCleanLyricsQueries(
    'HIEUTHUHAI - Ngủ Một Mình (tình rất tình) ft. Negav [Official MV 4K]',
    'HIEUTHUHAI Official'
  );
  assert.equal(c2[0].trackName, 'Ngủ Một Mình');
  assert.equal(c2[0].artistName, 'HIEUTHUHAI');

  const c3 = extractCleanLyricsQueries(
    'NƠI NÀY CÓ ANH - SƠN TÙNG M-TP ( SKY WAVE HẠ LONG )',
    'Homestay Villa Resort Hạ Long'
  );
  assert.ok(
    c3.some((c) => c.trackName === 'NƠI NÀY CÓ ANH' && c.artistName === 'SƠN TÙNG M-TP'),
    'must include Vietnamese Track - Artist orientation with venue tag stripped'
  );

  // Estimated plain lyric progression reserves intro/outro margins and advances monotonically
  assert.equal(computeEstimatedPlainLyricIndex(0, 50, 200), -1);
  assert.equal(computeEstimatedPlainLyricIndex(20, 0, 200), 0);
  const mid = computeEstimatedPlainLyricIndex(20, 100, 200);
  assert.ok(mid >= 8 && mid <= 11);
  assert.equal(computeEstimatedPlainLyricIndex(20, 198, 200), 19);
});

test('extractAmbientPaletteFromSeed returns 3-tone Obsidian mesh palette without neon purple-blue and computeLiquidSliderValue clamps accurately', () => {
  const pal = extractAmbientPaletteFromSeed('track-obsidian-2026');
  assert.equal(pal.surfaceTo, '#09090b');
  assert.ok(pal.meshPrimary.startsWith('rgba('));
  assert.ok(pal.meshSecondary.startsWith('rgba('));
  assert.ok(pal.meshTertiary.startsWith('rgba('));
  assert.ok(pal.coverShadow.startsWith('rgba('));

  // Horizontal scrub bar mapping (0..200s, step 0.5)
  assert.equal(computeLiquidSliderValue(150, 50, 200, 0, 200, 0.5, false), 100);
  assert.equal(computeLiquidSliderValue(10, 50, 200, 0, 200, 0.5, false), 0);
  assert.equal(computeLiquidSliderValue(400, 50, 200, 0, 200, 0.5, false), 200);

  // Vertical EQ fader mapping (-12..+12dB, step 0.5)
  assert.equal(computeLiquidSliderValue(100, 100, 100, -12, 12, 0.5, true), 12);
  assert.equal(computeLiquidSliderValue(200, 100, 100, -12, 12, 0.5, true), -12);
  assert.equal(computeLiquidSliderValue(150, 100, 100, -12, 12, 0.5, true), 0);
});

test('computeActiveWordProgress advances word-by-word across active lyric line and getLyricsAnimationProfile differentiates all 4 themes', () => {
  const lines = [
    { timeSec: 10, text: 'Bota na boca bota na cara' },
    { timeSec: 16, text: 'Bota onde quiser' },
  ];

  const start = computeActiveWordProgress(lines, 0, 10.1, 200);
  assert.equal(start.words.length, 6);
  assert.equal(start.activeWordIndex, 0);

  const mid = computeActiveWordProgress(lines, 0, 13.0, 200);
  assert.ok(mid.activeWordIndex >= 2 && mid.activeWordIndex <= 4);

  const nearEnd = computeActiveWordProgress(lines, 0, 15.8, 200);
  assert.equal(nearEnd.activeWordIndex, 5);

  const invalid = computeActiveWordProgress(lines, -1, 5, 200);
  assert.equal(invalid.activeWordIndex, -1);

  const vinyl = getLyricsAnimationProfile('vinyl');
  const arc = getLyricsAnimationProfile('poster');
  const fullArt = getLyricsAnimationProfile('fullArt');
  const studio = getLyricsAnimationProfile('studio');

  assert.equal(vinyl.mode, 'vinyl-wave');
  assert.equal(arc.mode, 'arc-kinetic');
  assert.ok(arc.wordPopScale > vinyl.wordPopScale);
  assert.equal(fullArt.mode, 'apple-blur');
  assert.equal(studio.mode, 'studio-focus');
});

test('progressive-blur distance tiers, easeOutQuint scroll math, and >5s interlude gap detection behave accurately', () => {
  // Distance tiers: 0 -> active, 1 -> near, >=2 -> far
  assert.equal(computeLyricDistanceTier(4, 4), 'active');
  assert.equal(computeLyricDistanceTier(3, 4), 'near');
  assert.equal(computeLyricDistanceTier(5, 4), 'near');
  assert.equal(computeLyricDistanceTier(2, 4), 'far');
  assert.equal(computeLyricDistanceTier(7, 4), 'far');
  assert.equal(computeLyricDistanceTier(0, -1), 'near');
  assert.equal(computeLyricDistanceTier(2, -1), 'far');

  // easeOutQuint curve monotonicity & boundary bounds
  assert.equal(easeOutQuint(-0.2), 0);
  assert.equal(easeOutQuint(0), 0);
  assert.ok(easeOutQuint(0.25) > 0.7 && easeOutQuint(0.25) < 0.85);
  assert.ok(easeOutQuint(0.5) > easeOutQuint(0.25));
  assert.equal(easeOutQuint(1), 1);
  assert.equal(easeOutQuint(1.5), 1);

  // Target scrollTop places line at 37.5% from top and clamps safely
  const target = computeTargetLyricScrollTop({
    currentScrollTop: 100,
    elementTopRelativeToContainer: 400,
    elementHeight: 40,
    containerHeight: 600,
    scrollHeight: 2000,
    anchorRatio: 0.375,
  });
  // 100 + 400 - 225 + 20 = 295
  assert.equal(target, 295);

  const clampedTop = computeTargetLyricScrollTop({
    currentScrollTop: 0,
    elementTopRelativeToContainer: 20,
    elementHeight: 36,
    containerHeight: 600,
    scrollHeight: 1500,
  });
  assert.equal(clampedTop, 0);

  // Interlude detection strictly > 5 seconds
  const sampleLines = [
    { timeSec: 12, text: 'First line' },
    { timeSec: 16.5, text: 'Quick follow-up (4.5s)' },
    { timeSec: 25.0, text: 'After instrumental break (8.5s)' },
    { timeSec: 30.0, text: 'Exactly 5.0s gap (not interlude)' },
  ];
  assert.equal(detectLyricInterludeAfter(sampleLines, 0, 5).hasInterlude, false);
  const gap = detectLyricInterludeAfter(sampleLines, 1, 5);
  assert.equal(gap.hasInterlude, true);
  assert.equal(gap.gapSec, 8.5);
  assert.equal(gap.startSec, 16.5);
  assert.equal(gap.endSec, 25.0);
  assert.equal(detectLyricInterludeAfter(sampleLines, 2, 5).hasInterlude, false);
  assert.equal(detectLyricInterludeAfter(sampleLines, 3, 5).hasInterlude, false);
});

test('computeSmoothLyricTokens splits CJK phrases per glyph and glides smoothly across Vietnamese/Latin lines', () => {
  // CJK phrase should split per character (not 2 stiff chunks)
  const cjk = computeSmoothLyricTokens('轉身之後 當作我們沒有愛過', 0.45);
  const cjkVisible = cjk.filter((t) => !t.isSpace);
  assert.equal(cjkVisible.length, 12);
  assert.equal(cjkVisible[0].text, '轉');
  assert.equal(cjkVisible[11].text, '過');
  // Smooth monotonic falloff from leading sung glyphs to upcoming glyphs
  assert.ok(cjkVisible[0].intensity > cjkVisible[6].intensity);
  assert.ok(cjkVisible[0].opacity > cjkVisible[11].opacity);
  assert.ok(cjkVisible[0].blurPx <= cjkVisible[11].blurPx);

  // Near end of line -> every token converges smoothly to crisp full focus
  const endState = computeSmoothLyricTokens('Em ơi đừng khóc bóng tối trước mắt', 1);
  const endVisible = endState.filter((t) => !t.isSpace);
  assert.equal(endVisible.length, 8);
  for (const tok of endVisible) {
    assert.equal(tok.opacity, 1);
    assert.equal(tok.blurPx, 0);
    assert.equal(tok.liftPx, 0);
  }

  // Empty line returns empty array safely
  assert.deepEqual(computeSmoothLyricTokens('   ', 0.5), []);
});

