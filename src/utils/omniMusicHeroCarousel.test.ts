import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HERO_CAROUSEL_SLIDES,
  buildHeroCarouselDatasets,
  pickSlideTracks,
  resolveHeroSwipeDelta,
  stepHeroSlideIndex,
} from './omniMusicHeroCarousel';
import type { MochyArtistProfile, OmniMusicTrack } from './omniMusicLogic';

function makeTrack(n: number): OmniMusicTrack {
  return {
    id: `trk_${String(n).padStart(7, '0')}`,
    title: `Track ${n}`,
    artist: `Artist ${n % 4}`,
    cover: `https://i.ytimg.com/vi/trk_${n}/hqdefault.jpg`,
    url: `https://music.youtube.com/watch?v=trk_${n}`,
    duration: 210 + n,
    source: 'YouTube Music',
  };
}

test('HERO_CAROUSEL_SLIDES defines 5 distinct visual showcase styles', () => {
  assert.equal(HERO_CAROUSEL_SLIDES.length, 5);
  const ids = new Set(HERO_CAROUSEL_SLIDES.map((s) => s.id));
  assert.equal(ids.size, 5);
});

test('stepHeroSlideIndex wraps forward and backward cleanly', () => {
  assert.equal(stepHeroSlideIndex(0, 1, 5), 1);
  assert.equal(stepHeroSlideIndex(4, 1, 5), 0);
  assert.equal(stepHeroSlideIndex(0, -1, 5), 4);
  assert.equal(stepHeroSlideIndex(2, -7, 5), 0);
  assert.equal(stepHeroSlideIndex(0, 1, 0), 0);
});

test('resolveHeroSwipeDelta triggers on horizontal drag or fast flick and ignores vertical scrolls', () => {
  // Left drag -> next slide (+1)
  assert.equal(resolveHeroSwipeDelta(-90, 8, 300, 390), 1);
  // Right drag -> prev slide (-1)
  assert.equal(resolveHeroSwipeDelta(85, -10, 320, 390), -1);
  // Fast short flick -> triggers
  assert.equal(resolveHeroSwipeDelta(-42, 4, 80, 390), 1);
  // Predominantly vertical scroll -> ignored (0)
  assert.equal(resolveHeroSwipeDelta(-45, 70, 180, 390), 0);
  // Tiny accidental tap jitter -> ignored (0)
  assert.equal(resolveHeroSwipeDelta(-14, 2, 120, 390), 0);
});

test('pickSlideTracks rotates cleanly without duplicates even on small catalogs', () => {
  const tracks = Array.from({ length: 10 }, (_, i) => makeTrack(i + 1));
  const sliceA = pickSlideTracks(tracks, 0, 3);
  const sliceB = pickSlideTracks(tracks, 3, 4);

  assert.deepEqual(
    sliceA.map((t) => t.id),
    ['trk_0000001', 'trk_0000002', 'trk_0000003']
  );
  assert.deepEqual(
    sliceB.map((t) => t.id),
    ['trk_0000004', 'trk_0000005', 'trk_0000006', 'trk_0000007']
  );

  const small = [makeTrack(1), makeTrack(2)];
  const smallSlice = pickSlideTracks(small, 1, 4);
  assert.equal(smallSlice.length, 2);
  assert.equal(smallSlice[0].id, 'trk_0000002');
});

test('buildHeroCarouselDatasets populates all 5 slides with real tracks and artist spotlight', () => {
  const pool = Array.from({ length: 12 }, (_, i) => makeTrack(i + 1));
  const artist: MochyArtistProfile = {
    id: 'artist-1',
    name: 'Sơn Tùng M-TP',
    avatar: pool[0].cover,
    banner: pool[0].cover,
    trackCount: 3,
    totalViews: 1500000,
    topSongs: [pool[9], pool[10], pool[11]],
    featuredRelease: pool[9],
  };

  const data = buildHeroCarouselDatasets(pool, [artist]);
  assert.equal(data.rewrapTracks.length, 3);
  assert.equal(data.vinylTracks.length, 4);
  assert.equal(data.chartTracks.length, 3);
  assert.equal(data.spotlightTracks.length, 4);
  assert.equal(data.spotlightArtist?.name, 'Sơn Tùng M-TP');
  assert.equal(data.spotlightTracks[0].id, pool[9].id);
});
