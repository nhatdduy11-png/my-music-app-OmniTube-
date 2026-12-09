import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCommunityMusicMixes,
  buildDailyMusicDiscoveryCards,
  buildMixPlaybackQueue,
  buildQuickSinglesStrip,
  cleanEditorialMusicTitle,
  formatCompactMusicPlays,
  formatCompactMusicViews,
  MUSIC_MIX_PRESETS,
} from './youtubeMusicShelfLogic';
import {
  createEmptyInterestProfile,
  recordNegativeFeedback,
} from './youtubeRecommendationEngine';
import type { YTVideoResult } from './youtubeHiFiLogic';

function makeTrack(
  id: string,
  title: string,
  author: string,
  views: number,
  duration = 215,
  isLive = false
): YTVideoResult {
  return {
    id,
    title,
    author,
    cover: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    url: `https://www.youtube.com/watch?v=${id}`,
    duration,
    views,
    isLive,
  };
}

test('formatCompactMusicViews formats billions, millions, and thousands cleanly in Vietnamese and English', () => {
  assert.equal(formatCompactMusicViews(4_500_000_000, true), '4,5 T lượt xem');
  assert.equal(formatCompactMusicViews(7_900_000, true), '7,9 Tr lượt xem');
  assert.equal(formatCompactMusicViews(420_000, true), '420 N lượt xem');
  assert.equal(formatCompactMusicViews(4_500_000, false), '4.5M views');
  assert.equal(formatCompactMusicViews(undefined, true, '1,8 Tr lượt xem'), '1,8 Tr lượt xem');
});

test('buildCommunityMusicMixes creates deduplicated 4-cover mixes, filters live streams, and respects negative feedback', () => {
  let profile = createEmptyInterestProfile();
  profile = recordNegativeFeedback(profile, {
    kind: 'not_interested',
    videoId: 'v-hidden',
    title: 'Blocked Song',
    channelName: 'Blocked Artist',
  });

  const bucket1 = [
    makeTrack('v1', 'We Dont Talk Anymore', 'Charlie Puth', 3_200_000_000, 230),
    makeTrack('v2', 'Shape of You', 'Ed Sheeran', 6_300_000_000, 263),
    makeTrack('v3', 'Waiting For Love', 'Avicii', 1_200_000_000, 231),
    makeTrack('v-hidden', 'Blocked Song', 'Blocked Artist', 500_000, 200),
    makeTrack('v-live', '24/7 Live Radio', 'Lofi Girl', 25_000, 0, true),
    makeTrack('v4', 'Faded', 'Alan Walker', 3_600_000_000, 212),
  ];

  const bucket2 = [
    makeTrack('v1', 'We Dont Talk Anymore', 'Charlie Puth', 3_200_000_000, 230), // duplicate across mixes
    makeTrack('v5', 'Chúng Ta Của Hiện Tại', 'Sơn Tùng M-TP', 120_000_000, 302),
    makeTrack('v6', 'Ngủ Một Mình', 'HIEUTHUHAI', 68_000_000, 210),
    makeTrack('v7', 'Từng Quen', 'Wren Evans', 45_000_000, 198),
  ];

  const mixes = buildCommunityMusicMixes(
    [
      { preset: MUSIC_MIX_PRESETS[0], items: bucket1 },
      { preset: MUSIC_MIX_PRESETS[1], items: bucket2 },
    ],
    { isVi: true, profile }
  );

  assert.equal(mixes.length, 2);
  assert.equal(mixes[0].coverGrid.length, 4);
  assert.equal(mixes[0].tracks.length, 4);
  assert.ok(!mixes[0].tracks.some((t) => t.video.id === 'v-hidden'));
  assert.ok(!mixes[0].tracks.some((t) => t.video.id === 'v-live'));

  // v1 must not be duplicated into mix #2
  assert.equal(mixes[1].tracks.length, 3);
  assert.ok(!mixes[1].tracks.some((t) => t.video.id === 'v1'));
  // coverGrid always fills 4 slots even with 3 tracks
  assert.equal(mixes[1].coverGrid.length, 4);
  assert.ok(mixes[1].coverGrid[3].includes('v5'));
});

test('buildMixPlaybackQueue starts at chosen track and rotates remaining tracks into queue', () => {
  const tracks = [
    makeTrack('a1', 'Track 1', 'Artist A', 1_000_000),
    makeTrack('a2', 'Track 2', 'Artist B', 2_000_000),
    makeTrack('a3', 'Track 3', 'Artist C', 3_000_000),
    makeTrack('a4', 'Track 4', 'Artist D', 4_000_000),
  ];
  const [mix] = buildCommunityMusicMixes(
    [{ preset: MUSIC_MIX_PRESETS[0], items: tracks }],
    { isVi: true }
  );

  const playAll = buildMixPlaybackQueue(mix, 0);
  assert.equal(playAll.activeTrack?.id, 'a1');
  assert.deepEqual(
    playAll.queue.map((v) => v.id),
    ['a2', 'a3', 'a4']
  );

  const fromSecond = buildMixPlaybackQueue(mix, 1);
  assert.equal(fromSecond.activeTrack?.id, 'a2');
  assert.deepEqual(
    fromSecond.queue.map((v) => v.id),
    ['a3', 'a4', 'a1']
  );
});

test('cleanEditorialMusicTitle strips noisy Official MV / Visualizer suffixes while preserving clean title', () => {
  assert.equal(cleanEditorialMusicTitle('Trust No One (Official Music Video)'), 'Trust No One');
  assert.equal(cleanEditorialMusicTitle('Bad Girl [Visualizer] | Official Audio'), 'Bad Girl');
  assert.equal(cleanEditorialMusicTitle('Lạc Trôi (Official MV)'), 'Lạc Trôi');
});

test('formatCompactMusicPlays outputs lượt phát / plays cleanly', () => {
  assert.equal(formatCompactMusicPlays(307_000, true), '307 N lượt phát');
  assert.equal(formatCompactMusicPlays(14_200_000, true), '14,2 Tr lượt phát');
  assert.equal(formatCompactMusicPlays(540_000, false), '540K plays');
});

test('buildDailyMusicDiscoveryCards interleaves buckets, formats metaLine, and uses personalized reason captions', () => {
  const b1 = [
    makeTrack('d1', 'Trust No One (Official Audio)', 'Jennifer Francis', 307_000, 210),
    makeTrack('d2', 'Attention (Official MV)', 'Charlie Puth', 1_500_000_000, 220),
  ];
  const b2 = [
    makeTrack('d3', 'Đừng Làm Trái Tim Anh Đau (Official MV)', 'Sơn Tùng M-TP', 150_000_000, 290),
    makeTrack('d4', 'Live Radio', '24/7 Stream', 12_000, 0, true),
  ];

  const cards = buildDailyMusicDiscoveryCards(
    [
      { preset: MUSIC_MIX_PRESETS[0], items: b1 },
      { preset: MUSIC_MIX_PRESETS[1], items: b2 },
    ],
    {
      isVi: true,
      seedTitles: ['SOUNDYXI – Bad Girl (Visualizer)'],
      limit: 6,
    }
  );

  assert.equal(cards.length, 3);
  // Interleaved order: d1 (bucket 1), d3 (bucket 2), d2 (bucket 1)
  assert.deepEqual(
    cards.map((c) => c.id),
    ['d1', 'd3', 'd2']
  );
  assert.equal(cards[0].displayTitle, 'Trust No One');
  assert.equal(cards[0].metaLine, 'Jennifer Francis • 307 N lượt phát');
  assert.equal(cards[0].reasonCaption, 'Vì bạn thích SOUNDYXI – Bad Girl');
});

test('buildQuickSinglesStrip returns compact single items with Đĩa đơn / Single subtitles', () => {
  const b1 = [
    makeTrack('s1', 'Tequila (Official Audio)', 'SOUNDYXI', 180_000, 195),
    makeTrack('s2', 'Running To You (Visualizer)', 'SOUNDYXI', 240_000, 205),
    makeTrack('s3', '2 Hour Study Mix', 'Lofi Mix', 900_000, 7200), // excluded > 12 min
  ];
  const singles = buildQuickSinglesStrip(
    [{ preset: MUSIC_MIX_PRESETS[0], items: b1 }],
    { isVi: true, limit: 6 }
  );
  assert.equal(singles.length, 2);
  assert.equal(singles[0].displayTitle, 'Tequila');
  assert.equal(singles[0].subtitle, 'Đĩa đơn • SOUNDYXI');
});

test('selectDailyTrendingPresets and selectDailyDiscoveryQueries rotate lists across different calendar days', async () => {
  const mod = await import('./youtubeMusicShelfLogic');
  const day1Trending = mod.selectDailyTrendingPresets('2026-11-23', 0, 4).map((p) => p.id);
  const day2Trending = mod.selectDailyTrendingPresets('2026-11-24', 0, 4).map((p) => p.id);
  const day3Trending = mod.selectDailyTrendingPresets('2026-11-25', 0, 4).map((p) => p.id);

  assert.equal(day1Trending.length, 4);
  assert.equal(new Set(day1Trending).size, 4);
  assert.notDeepEqual(day1Trending, day2Trending);
  assert.notDeepEqual(day2Trending, day3Trending);

  // Manual refresh offset also rotates immediately on the same day
  const refreshedTrending = mod.selectDailyTrendingPresets('2026-11-23', 1, 4).map((p) => p.id);
  assert.notDeepEqual(day1Trending, refreshedTrending);

  const day1Daily = mod.selectDailyDiscoveryQueries('2026-11-23', 0, 3).map((q) => q.id);
  const day2Daily = mod.selectDailyDiscoveryQueries('2026-11-24', 0, 3).map((q) => q.id);
  assert.equal(day1Daily.length, 3);
  assert.notDeepEqual(day1Daily, day2Daily);
});

test('buildAlbums2026 produces deduplicated 2026 album cards with real tracks and filters out news noise', async () => {
  const mod = await import('./youtubeMusicShelfLogic');
  const presets = mod.selectDailyAlbums2026Presets('2026-11-23', 0, 2);
  const items1 = [
    makeTrack('al1', 'Midnight Echoes (Official Audio)', 'Luna Park', 4_100_000, 210),
    makeTrack('al2', 'Thời sự 19h VTV24 hôm nay', 'VTV24', 800_000, 300), // news noise -> must be filtered
    makeTrack('al3', 'Neon Skyline (Official Audio)', 'Luna Park', 2_300_000, 195),
    makeTrack('al4', 'Velvet Horizon (Official MV)', 'Kairo', 1_750_000, 230),
  ];
  const albums = mod.buildAlbums2026(
    [{ preset: presets[0], items: items1 }],
    { isVi: true, dateKey: '2026-11-23' }
  );

  assert.equal(albums.length, 1);
  assert.equal(albums[0].year, 2026);
  assert.equal(albums[0].releaseLabel, 'Album · 2026');
  assert.equal(albums[0].tracks.length, 3);
  assert.ok(!albums[0].tracks.some((t) => t.video.id === 'al2'));
  assert.ok(albums[0].totalDurationLabel.includes('phút'));
  assert.equal(mod.formatMusicDateBadge('2026-11-23', true), '23/11/2026');
});

test('isValidMusicTrack rejects unrelated regional promo noise and buildAlbums2026 prioritizes high-view songs over obscure uploads', async () => {
  const mod = await import('./youtubeMusicShelfLogic');
  const regionalPromo = makeTrack('reg1', 'MAIMATA | Chandan Shetty | Kannada Official', 'Chandan Shetty', 5_000_000, 200);
  const vpopHit = makeTrack('vp1', 'Lạc Trôi (Official MV)', 'Sơn Tùng M-TP', 250_000_000, 232);
  assert.equal(mod.isValidMusicTrack(regionalPromo), false);
  assert.equal(mod.isValidMusicTrack(vpopHit), true);

  const presets = mod.selectDailyAlbums2026Presets('2026-11-24', 0, 1);
  const mixed = [
    makeTrack('low1', 'Obscure Bedroom Upload', 'Random', 13, 210),
    makeTrack('hit1', 'Starboy (Official Video)', 'The Weeknd', 2_400_000_000, 230),
    makeTrack('hit2', 'Die With A Smile', 'Lady Gaga & Bruno Mars', 850_000_000, 250),
    makeTrack('hit3', 'APT. (Official MV)', 'ROSÉ & Bruno Mars', 920_000_000, 175),
    regionalPromo,
  ];
  const albums = mod.buildAlbums2026(
    [{ preset: presets[0], items: mixed }],
    { isVi: true, maxTracksPerAlbum: 3, dateKey: '2026-11-24' }
  );
  assert.equal(albums.length, 1);
  const pickedIds = albums[0].tracks.map((t) => t.video.id);
  assert.ok(!pickedIds.includes('reg1'));
  assert.ok(!pickedIds.includes('low1'));
  assert.equal(pickedIds.length, 3);
});

test('buildCommunityMusicMixes and buildAlbums2026 deduplicate repeated video IDs inside the same bucket', async () => {
  const mod = await import('./youtubeMusicShelfLogic');
  const dupBucket = [
    makeTrack('dupA', 'Switchblade MV', 'SMTOWN', 20_000_000, 201),
    makeTrack('dupA', 'Switchblade MV', 'SMTOWN', 20_000_000, 201),
    makeTrack('dupB', 'Lemonade MV', 'SMTOWN', 100_000_000, 192),
    makeTrack('dupB', 'Lemonade MV', 'SMTOWN', 100_000_000, 192),
    makeTrack('dupC', 'Supernova MV', 'SMTOWN', 260_000_000, 194),
  ];

  const mixes = mod.buildCommunityMusicMixes(
    [{ preset: MUSIC_MIX_PRESETS[0], items: dupBucket }],
    { isVi: true, dateKey: '2026-11-24' }
  );
  assert.equal(mixes.length, 1);
  assert.equal(mixes[0].tracks.length, 3);
  assert.equal(new Set(mixes[0].tracks.map((t) => t.video.id)).size, 3);

  const presets = mod.selectDailyAlbums2026Presets('2026-11-24', 0, 1);
  const albums = mod.buildAlbums2026(
    [{ preset: presets[0], items: dupBucket }],
    { isVi: true, dateKey: '2026-11-24' }
  );
  assert.equal(albums.length, 1);
  assert.equal(albums[0].tracks.length, 3);
  assert.equal(new Set(albums[0].tracks.map((t) => t.video.id)).size, 3);
});

