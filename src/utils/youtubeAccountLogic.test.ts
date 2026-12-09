import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLUEPRINT_LIMITS,
  buildHistoryCreatePayload,
  buildHistoryUpdatePayload,
  buildSavedVideoCreatePayload,
  buildSavedVideoUpdatePayload,
  buildSubscriptionCreatePayload,
  buildSubscriptionUpdatePayload,
  buildUserProfileCreatePayload,
  buildUserProfileUpdatePayload,
  clampSeconds,
  computeWatchProgressPercent,
  createPathWriteQueue,
  filterHistoryByQuery,
  mergeHistoryRecords,
  normalizeSafeId,
  normalizeSafeVideoId,
  resolveResumeTimestamp,
  sanitizeSavedVideoInput,
  sanitizeSubscriptionInput,
  sanitizeWatchHistoryInput,
  shouldSkipDuplicateProgressSync,
} from './youtubeAccountLogic.ts';

test('normalizeSafeId and normalizeSafeVideoId guarantee ^[a-zA-Z0-9_-]+$ blueprint regex', () => {
  assert.equal(normalizeSafeVideoId('CHxps1Fznn0'), 'CHxps1Fznn0');
  assert.equal(normalizeSafeId('Chú Ba Duy Kể Chuyện Ma!@#'), 'Chu_Ba_Duy_Ke_Chuyen_Ma');
  assert.match(normalizeSafeId('   !!!   '), BLUEPRINT_LIMITS.SAFE_ID_REGEX);
  assert.ok(normalizeSafeId('a'.repeat(300)).length <= BLUEPRINT_LIMITS.CHANNEL_ID_MAX);
  assert.ok(normalizeSafeVideoId('x$y/z?a=1'.repeat(10)).length <= BLUEPRINT_LIMITS.VIDEO_ID_MAX);
});

test('sanitizeWatchHistoryInput enforces blueprint bounds and clamps watchedSeconds <= duration', () => {
  const item = sanitizeWatchHistoryInput({
    videoId: 'dQw4w9WgXcQ',
    title: 'A'.repeat(400),
    author: 'B'.repeat(250),
    duration: 212,
    watchedSeconds: 999,
  });
  assert.equal(item.videoId, 'dQw4w9WgXcQ');
  assert.equal(item.title.length, BLUEPRINT_LIMITS.TITLE_MAX);
  assert.equal(item.author.length, BLUEPRINT_LIMITS.AUTHOR_MAX);
  assert.equal(item.watchedSeconds, 212);
  assert.equal(item.url, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
});

test('sanitizeSavedVideoInput and sanitizeSubscriptionInput provide safe defaults and clamp lengths', () => {
  const saved = sanitizeSavedVideoInput({
    videoId: 'abc123XYZ_-',
    title: '',
    author: '',
    duration: -10,
  });
  assert.equal(saved.title, 'YouTube Video');
  assert.equal(saved.author, 'YouTube');
  assert.equal(saved.duration, 0);

  const sub = sanitizeSubscriptionInput({
    name: 'Nguyễn Huy Truyện Ma',
    subscriberText: '1,2 Tr người đăng ký',
    verified: true,
  });
  assert.match(sub.channelId, BLUEPRINT_LIMITS.SAFE_ID_REGEX);
  assert.equal(sub.verified, true);
  assert.equal(clampSeconds(999999), BLUEPRINT_LIMITS.MAX_SECONDS);
});

test('computeWatchProgressPercent and resolveResumeTimestamp mimic YouTube resume behavior', () => {
  assert.equal(computeWatchProgressPercent(0, 300), 0);
  assert.equal(computeWatchProgressPercent(150, 300), 50);
  assert.equal(computeWatchProgressPercent(292, 300), 100);
  assert.equal(resolveResumeTimestamp(3, 300), 0);
  assert.equal(resolveResumeTimestamp(87.9, 300), 87);
  assert.equal(resolveResumeTimestamp(295, 300), 0);
});

test('mergeHistoryRecords deduplicates by videoId keeping newest timestamp', () => {
  const merged = mergeHistoryRecords(
    [
      sanitizeWatchHistoryInput({
        videoId: 'vidA',
        title: 'Cloud A',
        author: 'Ch1',
        watchedSeconds: 60,
        duration: 200,
        updatedAtMs: 2000,
      }),
    ],
    [
      sanitizeWatchHistoryInput({
        videoId: 'vidA',
        title: 'Local A Older',
        author: 'Ch1',
        watchedSeconds: 30,
        duration: 200,
        updatedAtMs: 1000,
      }),
      sanitizeWatchHistoryInput({
        videoId: 'vidB',
        title: 'Local B Newer',
        author: 'Ch2',
        watchedSeconds: 15,
        duration: 180,
        updatedAtMs: 3000,
      }),
    ]
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0].videoId, 'vidB');
  assert.equal(merged[1].title, 'Cloud A');
});

test('filterHistoryByQuery matches Vietnamese titles & channel names accent-insensitively', () => {
  const list = [
    sanitizeWatchHistoryInput({
      videoId: 'v1',
      title: 'Chú Ba Duy Kể Chuyện Ma Đêm Khuya',
      author: 'Chú Ba Duy Official',
    }),
    sanitizeWatchHistoryInput({
      videoId: 'v2',
      title: 'Review Phim Hành Động 2026',
      author: 'Phê Phim',
    }),
  ];
  assert.equal(filterHistoryByQuery(list, 'chu ba duy').length, 1);
  assert.equal(filterHistoryByQuery(list, 'phe phim').length, 1);
  assert.equal(filterHistoryByQuery(list, '').length, 2);
});

test('createPathWriteQueue serializes concurrent writes on the same path and recovers from errors', async () => {
  const queue = createPathWriteQueue();
  const events: string[] = [];

  const p1 = queue.enqueue('users/u1/history/PdUV_VYW0js', async () => {
    events.push('start-1');
    await new Promise((r) => setTimeout(r, 25));
    events.push('end-1');
    return 'ok-1';
  });

  const p2 = queue.enqueue('users/u1/history/PdUV_VYW0js', async () => {
    events.push('start-2');
    throw new Error('simulated failure');
  });

  const p3 = queue.enqueue('users/u1/history/PdUV_VYW0js', async () => {
    events.push('start-3');
    events.push('end-3');
    return 'ok-3';
  });

  const pOther = queue.enqueue('users/u1/history/ZeIpOzoPJsY', async () => {
    events.push('other-path');
    return 'ok-other';
  });

  assert.equal(await p1, 'ok-1');
  await assert.rejects(p2, /simulated failure/);
  assert.equal(await p3, 'ok-3');
  assert.equal(await pOther, 'ok-other');

  // Strict FIFO order on the same path: 1 finishes before 2 starts, 2 runs before 3 starts
  assert.ok(events.indexOf('end-1') < events.indexOf('start-2'));
  assert.ok(events.indexOf('start-2') < events.indexOf('start-3'));
  assert.equal(queue.pendingCount(), 0);
});

test('shouldSkipDuplicateProgressSync prevents duplicate rapid forceSync calls while allowing real updates', () => {
  const prev = {
    syncedAt: 10000,
    watchedSeconds: 0,
    duration: 300,
    title: 'Test Video',
    author: 'Test Channel',
  };

  // Immediate duplicate forceSync (e.g. click + watch effect 5ms later) is skipped
  assert.equal(
    shouldSkipDuplicateProgressSync(
      prev,
      { watchedSeconds: 0, duration: 300, title: 'Test Video', author: 'Test Channel' },
      true,
      10050
    ),
    true
  );

  // Real progress jump (>= 2s) on forceSync (e.g. seek/pause) is NOT skipped
  assert.equal(
    shouldSkipDuplicateProgressSync(
      prev,
      { watchedSeconds: 15, duration: 300, title: 'Test Video', author: 'Test Channel' },
      true,
      10500
    ),
    false
  );

  // Metadata refinement (e.g. duration updated from 0 -> 300) is NOT skipped
  assert.equal(
    shouldSkipDuplicateProgressSync(
      { ...prev, duration: 0 },
      { watchedSeconds: 0, duration: 300, title: 'Test Video', author: 'Test Channel' },
      true,
      10500
    ),
    false
  );

  // Regular periodic non-forced updates throttle for 8 seconds
  assert.equal(
    shouldSkipDuplicateProgressSync(
      prev,
      { watchedSeconds: 5, duration: 300, title: 'Test Video', author: 'Test Channel' },
      false,
      15000
    ),
    true
  );
  assert.equal(
    shouldSkipDuplicateProgressSync(
      prev,
      { watchedSeconds: 9, duration: 300, title: 'Test Video', author: 'Test Channel' },
      false,
      18500
    ),
    false
  );
});

test('create vs update payload builders strictly match firestore.rules mutable allowlists', () => {
  const ts = { _sentinel: 'serverTimestamp' };
  const hist = sanitizeWatchHistoryInput({
    videoId: 'PdUV_VYW0js',
    title: 'Truyện Ma Đêm Khuya',
    author: 'Chú Ba Duy',
    duration: 1800,
    watchedSeconds: 45,
  });
  const histCreate = buildHistoryCreatePayload('uid123', hist, ts);
  const histUpdate = buildHistoryUpdatePayload(hist, ts);

  assert.deepEqual(Object.keys(histCreate).sort(), [
    'author',
    'authorAvatar',
    'cover',
    'createdAt',
    'duration',
    'title',
    'uid',
    'updatedAt',
    'url',
    'videoId',
    'watchedSeconds',
  ]);
  assert.deepEqual(Object.keys(histUpdate).sort(), [
    'author',
    'authorAvatar',
    'cover',
    'duration',
    'title',
    'updatedAt',
    'url',
    'watchedSeconds',
  ]);
  assert.equal('createdAt' in histUpdate, false);
  assert.equal('uid' in histUpdate, false);
  assert.equal('videoId' in histUpdate, false);

  const saved = sanitizeSavedVideoInput({
    videoId: 'ZeIpOzoPJsY',
    title: 'Saved Video',
    author: 'Channel',
    duration: 320,
  });
  const savedCreate = buildSavedVideoCreatePayload('uid123', saved, ts);
  const savedUpdate = buildSavedVideoUpdatePayload(saved, ts);
  assert.equal('createdAt' in savedCreate, true);
  assert.equal('createdAt' in savedUpdate, false);
  assert.equal('uid' in savedUpdate, false);
  assert.equal('videoId' in savedUpdate, false);

  const sub = sanitizeSubscriptionInput({ name: 'Chú Ba Duy', verified: true });
  const subCreate = buildSubscriptionCreatePayload('uid123', sub, ts);
  const subUpdate = buildSubscriptionUpdatePayload(sub, ts);
  assert.equal('createdAt' in subCreate, true);
  assert.equal('createdAt' in subUpdate, false);
  assert.equal('channelId' in subUpdate, false);

  const profileCreate = buildUserProfileCreatePayload('uid123', 'a@b.com', 'User', '', ts);
  const profileUpdate = buildUserProfileUpdatePayload('User', '', ts);
  assert.equal('createdAt' in profileCreate, true);
  assert.equal('email' in profileCreate, true);
  assert.equal('createdAt' in profileUpdate, false);
  assert.equal('email' in profileUpdate, false);
  assert.equal('uid' in profileUpdate, false);
});

