import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveAmbientThumbnailUrl,
  selectTopCommentPreviews,
  buildMobileWatchMetaTokens,
  nextTeaserPreviewIndex,
  resolveCommentTeaserMode,
  formatCompactMobileCardViews,
} from './ambientGlassTheme';
import type { YTRealComment } from './youtubeHiFiLogic';

test('resolveAmbientThumbnailUrl prefers thumbnail, falls back to maxRes or YouTube hqdefault', () => {
  assert.equal(
    resolveAmbientThumbnailUrl({
      id: 'dQw4w9WgXcQ',
      thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
      maxResThumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
    }),
    'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'
  );

  assert.equal(
    resolveAmbientThumbnailUrl({
      id: 'dQw4w9WgXcQ',
      maxResThumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
    }),
    'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg'
  );

  assert.equal(
    resolveAmbientThumbnailUrl({ id: 'dQw4w9WgXcQ' }),
    'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'
  );

  assert.equal(resolveAmbientThumbnailUrl(null), '');
});

test('selectTopCommentPreviews prioritizes user-owned comments, skips replies & blanks, and caps at limit', () => {
  const comments: YTRealComment[] = [
    {
      id: 'c1',
      author: '@SkyRemix95',
      authorAvatar: 'https://yt3.ggpht.com/avatar1.jpg',
      text: 'Nếu playlist này hợp gu bạn thì nhớ ĐĂNG KÝ kênh nhé!',
      publishedTime: '1 tháng trước',
      likeCount: 120,
      likeCountText: '120',
      replyCount: 0,
    },
    {
      id: 'c-reply',
      parentId: 'c1',
      author: '@ReplyUser',
      authorAvatar: '',
      text: 'Reply should not show in top teaser',
      publishedTime: '2 ngày trước',
      likeCount: 5,
      likeCountText: '5',
      replyCount: 0,
    },
    {
      id: 'c-empty',
      author: '@Empty',
      authorAvatar: '',
      text: '   ',
      publishedTime: '1 ngày trước',
      likeCount: 0,
      likeCountText: '',
      replyCount: 0,
    },
    {
      id: 'c-mine',
      author: 'Bạn',
      authorAvatar: '',
      text: 'Nhạc quá cuốn luôn!\n   Đỉnh thực sự',
      publishedTime: 'Vừa xong',
      likeCount: 1,
      likeCountText: '1',
      replyCount: 0,
      isUserOwned: true,
    },
    {
      id: 'c2',
      author: '@Fan2',
      authorAvatar: '',
      text: 'Track số 3 quá cháy!',
      publishedTime: '2 tuần trước',
      likeCount: 88,
      likeCountText: '88',
      replyCount: 0,
    },
  ];

  const previews = selectTopCommentPreviews(comments, 2);
  assert.equal(previews.length, 2);
  assert.equal(previews[0].id, 'c-mine');
  assert.equal(previews[0].text, 'Nhạc quá cuốn luôn! Đỉnh thực sự');
  assert.equal(previews[1].id, 'c1');
});

test('buildMobileWatchMetaTokens orders handle and secondary stats cleanly without empty entries', () => {
  const res = buildMobileWatchMetaTokens({
    handle: '@SkyRemix95',
    likesLabel: '2,2 N lượt thích',
    viewsLabel: '1 Tr lượt xem',
    publishLabel: '1 tháng trước',
  });
  assert.equal(res.handle, '@SkyRemix95');
  assert.deepEqual(res.secondaryTokens, [
    '2,2 N lượt thích',
    '1 Tr lượt xem',
    '1 tháng trước',
  ]);

  const partial = buildMobileWatchMetaTokens({
    handle: '  ',
    likesLabel: '',
    viewsLabel: '540 N lượt xem',
    publishLabel: '',
  });
  assert.equal(partial.handle, '');
  assert.deepEqual(partial.secondaryTokens, ['540 N lượt xem']);
});

test('nextTeaserPreviewIndex cycles smoothly across available previews', () => {
  assert.equal(nextTeaserPreviewIndex(0, 0), 0);
  assert.equal(nextTeaserPreviewIndex(0, 1), 0);
  assert.equal(nextTeaserPreviewIndex(0, 2), 1);
  assert.equal(nextTeaserPreviewIndex(1, 2), 0);
});

test('resolveCommentTeaserMode enforces 2-dot teaser strictly on live streams & livestream chat replays only', () => {
  const normal = resolveCommentTeaserMode({ isLive: false, hasLiveChatReplay: false, isVi: true });
  assert.equal(normal.showDots, false);
  assert.equal(normal.hasLiveChat, false);
  assert.equal(normal.isReplay, false);
  assert.equal(normal.commentsTitle, 'Bình luận');

  const live = resolveCommentTeaserMode({ isLive: true, hasLiveChatReplay: false, isVi: true });
  assert.equal(live.showDots, true);
  assert.equal(live.hasLiveChat, true);
  assert.equal(live.isReplay, false);
  assert.equal(live.liveChatTitle, 'Trò chuyện trực tiếp');

  const replayVi = resolveCommentTeaserMode({ isLive: false, hasLiveChatReplay: true, isVi: true });
  assert.equal(replayVi.showDots, true);
  assert.equal(replayVi.hasLiveChat, true);
  assert.equal(replayVi.isReplay, true);
  assert.equal(replayVi.liveChatTitle, 'Xem lại trò chuyện trực tiếp');

  const replayEn = resolveCommentTeaserMode({ isLive: false, hasLiveChatReplay: true, isVi: false });
  assert.equal(replayEn.showDots, true);
  assert.equal(replayEn.liveChatTitle, 'Live chat replay');
});

test('formatCompactMobileCardViews strips verbose labels and compacts full numeric strings for mobile', () => {
  assert.equal(formatCompactMobileCardViews('1,7 Tr lượt xem', 1700000, true), '1,7 Tr');
  assert.equal(formatCompactMobileCardViews('53 N lượt xem', 53000, true), '53 N');
  assert.equal(formatCompactMobileCardViews('1,8 N người đang xem', 1800, true), '1,8 N');
  assert.equal(formatCompactMobileCardViews('2.4M views', 2400000, false), '2.4M');
  assert.equal(formatCompactMobileCardViews('26.002.940 lượt xem', 26002940, true), '26 Tr');
  assert.equal(formatCompactMobileCardViews('1.540.000 lượt xem', 1540000, true), '1,5 Tr');
  assert.equal(formatCompactMobileCardViews('184.500 lượt xem', 184500, true), '185 N');
  assert.equal(formatCompactMobileCardViews('1,234,567 views', 1234567, false), '1.2M');
  assert.equal(formatCompactMobileCardViews('', 1720000, true), '1,7 Tr');
  assert.equal(formatCompactMobileCardViews('', 53400, true), '53 N');
  assert.equal(formatCompactMobileCardViews('', 842, true), '842');
});
