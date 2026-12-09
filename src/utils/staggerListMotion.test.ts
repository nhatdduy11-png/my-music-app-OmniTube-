import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStaggerDelayMs,
  computeStaggerRowStyle,
  computeCollectionTransitionKey,
  computeQueueCollectionSignature,
  resolveAdjacentCollectionIndex,
  resolveCollectionSwitchDirection,
} from './staggerListMotion';

test('computeStaggerDelayMs produces monotonic capped delays and handles invalid indices safely', () => {
  const d0 = computeStaggerDelayMs(0);
  const d1 = computeStaggerDelayMs(1);
  const d2 = computeStaggerDelayMs(2);
  const d6 = computeStaggerDelayMs(6);
  const d12 = computeStaggerDelayMs(12);
  const d30 = computeStaggerDelayMs(30);

  assert.equal(d0, 18);
  assert.ok(d1 > d0 && d2 > d1 && d6 > d2 && d12 > d6);
  // Long lists cap cleanly at maxStaggeredItems so lower rows never feel sluggish
  assert.equal(d30, d12);
  assert.ok(d12 <= 320, `Expected max stagger delay <= 320ms, got ${d12}`);

  // Invalid / negative indices clamp to row 0
  assert.equal(computeStaggerDelayMs(-5), d0);
  assert.equal(computeStaggerDelayMs(Number.NaN), d0);

  // Linear mode without compression
  assert.equal(
    computeStaggerDelayMs(3, { baseDelayMs: 10, stepMs: 25, easeOutCompression: false }),
    85
  );
});

test('computeStaggerRowStyle outputs CSS custom properties for GPU keyframes', () => {
  const style = computeStaggerRowStyle(4, { baseDelayMs: 20, stepMs: 30, easeOutCompression: false }) as Record<
    string,
    string | number
  >;
  assert.equal(style['--sp-i'], 4);
  assert.equal(style['--sp-delay'], '140ms');
});

test('computeCollectionTransitionKey creates distinct stable keys across albums and playlists', () => {
  const a1 = computeCollectionTransitionKey('album', 'album-vpop-2026');
  const a2 = computeCollectionTransitionKey('album', 'album-kpop-2026');
  const p1 = computeCollectionTransitionKey('playlist', 'pl-chill-night');
  const s1 = computeCollectionTransitionKey('shelf', 'trending', '2026-11-24-r1');
  const s2 = computeCollectionTransitionKey('shelf', 'trending', '2026-11-24-r2');

  assert.notEqual(a1, a2);
  assert.notEqual(a1, p1);
  assert.notEqual(s1, s2);
  assert.equal(a1, 'album:album-vpop-2026');
});

test('computeQueueCollectionSignature changes on playlist switch or shuffle, stays stable on track skip', () => {
  const base = computeQueueCollectionSignature({
    title: 'V-Pop 2026',
    subtitle: 'Album 2026',
    shuffled: false,
    itemIds: ['v1', 'v2', 'v3'],
  });

  // Same queue, user just clicked track 2 -> signature unchanged (no flicker)
  const sameQueue = computeQueueCollectionSignature({
    title: 'V-Pop 2026',
    subtitle: 'Album 2026',
    shuffled: false,
    itemIds: ['v1', 'v2', 'v3'],
  });
  assert.equal(base, sameQueue);

  // User switches to a different album/playlist -> signature changes -> staggered reveal replays!
  const switchedAlbum = computeQueueCollectionSignature({
    title: 'Midnight R&B 2026',
    subtitle: 'Album 2026',
    shuffled: false,
    itemIds: ['v9', 'v10', 'v11'],
  });
  assert.notEqual(base, switchedAlbum);

  // User toggles shuffle -> signature changes -> newly ordered tracks cascade in smoothly!
  const shuffled = computeQueueCollectionSignature({
    title: 'V-Pop 2026',
    subtitle: 'Album 2026',
    shuffled: true,
    itemIds: ['v1', 'v3', 'v2'],
  });
  assert.notEqual(base, shuffled);
});

test('resolveAdjacentCollectionIndex cycles cleanly for switcher navigation', () => {
  assert.equal(resolveAdjacentCollectionIndex(0, 4, 'next'), 1);
  assert.equal(resolveAdjacentCollectionIndex(3, 4, 'next'), 0);
  assert.equal(resolveAdjacentCollectionIndex(0, 4, 'prev'), 3);
  assert.equal(resolveAdjacentCollectionIndex(0, 4, 'prev', false), 0);
  assert.equal(resolveAdjacentCollectionIndex(0, 1, 'next'), 0);
  assert.equal(resolveAdjacentCollectionIndex(0, 0, 'next'), -1);
});

test('resolveCollectionSwitchDirection returns directional glide including wrap-around', () => {
  assert.equal(resolveCollectionSwitchDirection(-1, 0, 5), 'open');
  assert.equal(resolveCollectionSwitchDirection(2, 2, 5), 'open');
  assert.equal(resolveCollectionSwitchDirection(1, 2, 5), 'next');
  assert.equal(resolveCollectionSwitchDirection(3, 1, 5), 'prev');
  assert.equal(resolveCollectionSwitchDirection(4, 0, 5), 'next');
  assert.equal(resolveCollectionSwitchDirection(0, 4, 5), 'prev');
});
