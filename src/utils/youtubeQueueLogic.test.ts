import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendItemToQueue,
  createEmptyQueueState,
  createQueueSession,
  cycleQueueLoopMode,
  playItemNextInQueue,
  removeItemFromQueue,
  reorderQueueItem,
  resolveNextQueueIndex,
  resolvePrevQueueIndex,
  toggleQueueShuffle,
  type QueueTrackItem,
} from './youtubeQueueLogic';

function makeItem(id: string): QueueTrackItem {
  return {
    id,
    title: `Track ${id}`,
    author: `Artist ${id}`,
    cover: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    url: `https://www.youtube.com/watch?v=${id}`,
    duration: 210,
    views: 150_000,
  };
}

test('createQueueSession deduplicates tracks and clamps startIndex cleanly', () => {
  const session = createQueueSession({
    title: 'Video đã thích',
    subtitle: 'Duy Nguyễn',
    isPrivate: true,
    items: [makeItem('a'), makeItem('b'), makeItem('a'), makeItem('c')],
    startIndex: 1,
  });

  assert.equal(session.title, 'Video đã thích');
  assert.equal(session.isPrivate, true);
  assert.deepEqual(
    session.items.map((i) => i.id),
    ['a', 'b', 'c']
  );
  assert.equal(session.currentIndex, 1);
});

test('appendItemToQueue seeds empty queue with active video and prevents duplicates', () => {
  const empty = createEmptyQueueState();
  const { nextState: seeded, added: added1 } = appendItemToQueue(empty, makeItem('b'), {
    currentPlayingItem: makeItem('a'),
    fallbackTitle: 'Danh sách chờ',
  });

  assert.equal(added1, true);
  assert.deepEqual(
    seeded.items.map((i) => i.id),
    ['a', 'b']
  );
  assert.equal(seeded.currentIndex, 0);

  const { nextState: dupTry, added: added2 } = appendItemToQueue(seeded, makeItem('b'));
  assert.equal(added2, false);
  assert.equal(dupTry.items.length, 2);
});

test('playItemNextInQueue inserts track immediately after active index', () => {
  const session = createQueueSession({
    title: 'Mix',
    items: [makeItem('a'), makeItem('b'), makeItem('c')],
    startIndex: 0,
  });

  const updated = playItemNextInQueue(session, makeItem('c'));
  assert.deepEqual(
    updated.items.map((i) => i.id),
    ['a', 'c', 'b']
  );
  assert.equal(updated.currentIndex, 0);
});

test('reorderQueueItem moves tracks while tracking the currently playing video accurately', () => {
  const session = createQueueSession({
    title: 'Mix',
    items: [makeItem('a'), makeItem('b'), makeItem('c'), makeItem('d')],
    startIndex: 1, // 'b' is playing
  });

  // Move 'd' (index 3) to index 0 -> 'b' shifts to index 2
  const moved = reorderQueueItem(session, 3, 0);
  assert.deepEqual(
    moved.items.map((i) => i.id),
    ['d', 'a', 'b', 'c']
  );
  assert.equal(moved.currentIndex, 2);
  assert.equal(moved.items[moved.currentIndex].id, 'b');

  // Remove index 0 ('d') -> 'b' shifts to index 1
  const afterRemove = removeItemFromQueue(moved, 0);
  assert.equal(afterRemove.currentIndex, 1);
  assert.equal(afterRemove.items[afterRemove.currentIndex].id, 'b');
});

test('toggleQueueShuffle keeps active track at index 0 and restores original order when turned off', () => {
  const session = createQueueSession({
    title: 'Mix',
    items: [makeItem('a'), makeItem('b'), makeItem('c'), makeItem('d')],
    startIndex: 2, // 'c' is playing
  });

  const shuffled = toggleQueueShuffle(session, () => 0.1);
  assert.equal(shuffled.shuffled, true);
  assert.equal(shuffled.currentIndex, 0);
  assert.equal(shuffled.items[0].id, 'c');
  assert.equal(shuffled.items.length, 4);

  const restored = toggleQueueShuffle(shuffled);
  assert.equal(restored.shuffled, false);
  assert.deepEqual(
    restored.items.map((i) => i.id),
    ['a', 'b', 'c', 'd']
  );
  assert.equal(restored.currentIndex, 2);
  assert.equal(restored.items[restored.currentIndex].id, 'c');
});

test('cycleQueueLoopMode and resolveNextQueueIndex / resolvePrevQueueIndex honor off, all, and one modes', () => {
  assert.equal(cycleQueueLoopMode('off'), 'all');
  assert.equal(cycleQueueLoopMode('all'), 'one');
  assert.equal(cycleQueueLoopMode('one'), 'off');

  const base = createQueueSession({
    title: 'Mix',
    items: [makeItem('a'), makeItem('b')],
    startIndex: 1,
  });

  assert.equal(resolveNextQueueIndex(base), null);
  assert.equal(resolveNextQueueIndex({ ...base, loopMode: 'all' }), 0);
  assert.equal(resolveNextQueueIndex({ ...base, loopMode: 'one' }), 1);

  assert.equal(resolvePrevQueueIndex({ ...base, currentIndex: 0, loopMode: 'all' }), 1);
  assert.equal(resolvePrevQueueIndex({ ...base, currentIndex: 1, loopMode: 'off' }), 0);
});
