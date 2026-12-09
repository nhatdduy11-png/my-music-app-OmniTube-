import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractYouTubeVideoId,
  buildQualityStreamUrl,
  clampSeekTime,
  formatPlayerTimecode,
  parseDurationTextToSeconds,
  parseViewCountText,
  parseYouTubeInnerTubeSearch,
  parsePipedSearchPayload,
  encodeYouTubeSearchParams,
  calculateScrubTimeFromClientX,
  shouldResyncHiFiAudio,
  resolvePlaybackEndedAction,
  parseYouTubeSuggestPayload,
  evaluateMinimizeDragGesture,
  evaluateExpandDragGesture,
  getMiniPlayerSafeInsets,
  getMiniPlayerDragBoundsInsets,
  clampMiniPlayerPosition,
  getDefaultMiniPlayerPosition,
  projectMiniPlayerInertia,
  resolveMinimizeReturnView,
  extractYouTubeStatsFromNextPayload,
  formatRealLikeCount,
  extractYouTubeRelatedVideosFromNextPayload,
  extractYouTubeNextMeta,
  extractYouTubeCommentsFromPayload,
  selectFreshHomeFeedConfig,
  interleaveAndDedupeVideos,
  selectFreshShortsQuery,
  parseYouTubeShortsFromInnerTube,
  mergeCommentsWithReplies,
  parseYouTubeStoryboardSpec,
  resolveStoryboardFrameAtTime,
  computeScrubPreviewLeftPx,
  evaluateShortsVerticalSwipe,
  parseYouTubeChannelBrowsePayload,
  extractInitialLiveChatJsonFromHtml,
  parseYouTubeLiveChatPayload,
  mergeLiveChatMessages,
  parseYouTubePlaylistItems,
  extractDescriptionTimestamps,
  extractYouTubeVideoDetailsFromNextPayload,
  detectAdaptiveAudioProfile,
  buildYouTubeShareUrl,
  buildYouTubeEmbedCode,
  buildSharePlatformLinks,
  shouldShowInVideoHud,
  resolveVideoSurfaceTapAction,
  computeYouTubeIframeOverscanPx,
  computePlayToggleCommand,
  resolvePlaybackRecoveryAction,
  reconcilePlaybackEngineState,
  formatLiveChatClockTime,
  selectVisibleReplayMessages,
  shouldResetReplayCursor,
  computeContainedVideoBox,
  normalizeYouTubeAvatarUrl,
  upgradeYouTubeThumbnailUrl,
  pickBestYouTubeThumbnailUrl,
  getNextYouTubeThumbnailFallback,
} from './youtubeHiFiLogic';

test('extractYouTubeVideoId extracts 11-char ID from watch, short, and raw ID strings', () => {
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=CHxps1Fznn0'), 'CHxps1Fznn0');
  assert.equal(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=15'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('/watch?v=1M7JVSFTOus'), '1M7JVSFTOus');
  assert.equal(extractYouTubeVideoId('CHxps1Fznn0'), 'CHxps1Fznn0');
});

test('buildQualityStreamUrl builds resolution-aware stream proxy URL', () => {
  assert.equal(
    buildQualityStreamUrl('/api/media/yt-watch/CHxps1Fznn0?type=video', 'CHxps1Fznn0', '1080'),
    '/api/media/yt-watch/CHxps1Fznn0?type=video&quality=1080'
  );
  assert.equal(
    buildQualityStreamUrl('/api/media/yt-watch/CHxps1Fznn0?type=video&quality=720', 'CHxps1Fznn0', '360'),
    '/api/media/yt-watch/CHxps1Fznn0?type=video&quality=360'
  );
});

test('clampSeekTime clamps forward and backward seeks within [0, duration]', () => {
  assert.equal(clampSeekTime(45, -10, 300), 35);
  assert.equal(clampSeekTime(4, -10, 300), 0);
  assert.equal(clampSeekTime(295, 10, 300), 300);
});

test('formatPlayerTimecode and parseDurationTextToSeconds handle MM:SS and H:MM:SS', () => {
  assert.equal(formatPlayerTimecode(0), '00:00');
  assert.equal(formatPlayerTimecode(75), '01:15');
  assert.equal(formatPlayerTimecode(3665), '1:01:05');
  assert.equal(parseDurationTextToSeconds('36:31'), 2191);
  assert.equal(parseDurationTextToSeconds('1:17:22'), 4642);
});

test('parseViewCountText parses Vietnamese and English view/subscriber counts', () => {
  assert.equal(parseViewCountText('816.889 lượt xem'), 816889);
  assert.equal(parseViewCountText('1,84 Tr người đăng ký'), 1840000);
  assert.equal(parseViewCountText('450K views'), 450000);
});

test('encodeYouTubeSearchParams generates authentic YouTube protobuf sp parameters', () => {
  assert.equal(encodeYouTubeSearchParams({}), undefined);
  assert.equal(encodeYouTubeSearchParams({ type: 'video' }), 'EgIQAQ==');
  assert.equal(encodeYouTubeSearchParams({ type: 'channel' }), 'EgIQAg==');
  assert.equal(encodeYouTubeSearchParams({ uploadDate: 'today' }), 'EgIIAg==');
  assert.equal(encodeYouTubeSearchParams({ duration: 'long' }), 'EgIYAg==');
  assert.equal(encodeYouTubeSearchParams({ sortBy: 'date' }), 'CAI=');
  assert.equal(encodeYouTubeSearchParams({ sortBy: 'views' }), 'CAM=');
  assert.equal(encodeYouTubeSearchParams({ sortBy: 'date', duration: 'long' }), 'CAISAhgC');
});

test('calculateScrubTimeFromClientX maps pointer coordinates accurately to timeline duration', () => {
  assert.equal(calculateScrubTimeFromClientX(150, 100, 200, 400), 100);
  assert.equal(calculateScrubTimeFromClientX(50, 100, 200, 400), 0);
  assert.equal(calculateScrubTimeFromClientX(500, 100, 200, 400), 400);
  assert.equal(calculateScrubTimeFromClientX(150, 100, 0, 400), 0);
});

test('shouldResyncHiFiAudio detects drift beyond threshold without false triggers', () => {
  assert.equal(shouldResyncHiFiAudio(12.0, 12.1), false);
  assert.equal(shouldResyncHiFiAudio(12.0, 12.6), true);
  assert.equal(shouldResyncHiFiAudio(12.0, 11.4), true);
});

test('resolvePlaybackEndedAction respects loop, autoplay, and queue availability', () => {
  assert.equal(resolvePlaybackEndedAction(true, true, true), 'loop');
  assert.equal(resolvePlaybackEndedAction(false, true, true), 'next');
  assert.equal(resolvePlaybackEndedAction(false, false, true), 'stop');
  assert.equal(resolvePlaybackEndedAction(false, true, false), 'stop');
});

test('parseYouTubeSuggestPayload extracts clean deduplicated Vietnamese suggestions', () => {
  const payload = [
    'chú ba duy',
    ['chú ba duy', 'chú ba duy kể chuyện ma', 'Chú Ba Duy', 'chú ba duy soi án'],
  ];
  assert.deepEqual(parseYouTubeSuggestPayload(payload), [
    'chú ba duy',
    'chú ba duy kể chuyện ma',
    'chú ba duy soi án',
  ]);
});

test('parseYouTubeInnerTubeSearch extracts multiple channels and videos from InnerTube JSON', () => {
  const mockChannelPayload = {
    contents: [
      {
        channelRenderer: {
          channelId: 'UCOoPlGpHO_HceMssbuIB8-w',
          title: { simpleText: 'CHUYỆN MA CHÚ 3 DUY' },
          thumbnail: {
            thumbnails: [{ url: '//yt3.ggpht.com/chu3duy.jpg' }],
          },
          videoCountText: { simpleText: '1,84 Tr người đăng ký' },
          subscriberCountText: { simpleText: '@chuyenmachu3duy' },
          ownerBadges: [{ metadataBadgeRenderer: { style: 'BADGE_STYLE_TYPE_VERIFIED' } }],
        },
      },
      {
        channelRenderer: {
          channelId: 'UCVECVRgCyheYN1hwWP7ZBow',
          title: { simpleText: 'Chú 3 Duy Soi Án' },
          thumbnail: {
            thumbnails: [{ url: 'https://yt3.ggpht.com/soian.jpg' }],
          },
          videoCountText: { simpleText: '250 N người đăng ký' },
          subscriberCountText: { simpleText: '@Chu3DuySoiAn' },
        },
      },
    ],
  };

  const mockVideoPayload = {
    contents: [
      {
        videoRenderer: {
          videoId: 'HKnHVUjXJ4g',
          title: { runs: [{ text: 'CHUYỆN MA CHÚ 3 DUY | TẬP 624 : ẾM QUỶ NƯỚC K13' }] },
          lengthText: { simpleText: '1:17:22' },
          viewCountText: { simpleText: '816.889 lượt xem' },
          publishedTimeText: { simpleText: '2 ngày trước' },
          ownerText: {
            runs: [
              {
                text: 'CHUYỆN MA CHÚ 3 DUY',
                navigationEndpoint: {
                  browseEndpoint: {
                    browseId: 'UCOoPlGpHO_HceMssbuIB8-w',
                    canonicalBaseUrl: '/@chuyenmachu3duy',
                  },
                },
              },
            ],
          },
        },
      },
    ],
  };

  const result = parseYouTubeInnerTubeSearch(mockVideoPayload, mockChannelPayload);
  assert.equal(result.channels.length, 2);
  assert.equal(result.channels[0].name, 'CHUYỆN MA CHÚ 3 DUY');
  assert.equal(result.channels[0].avatar, 'https://yt3.ggpht.com/chu3duy.jpg');
  assert.equal(result.channels[0].subscribers, 1840000);
  assert.equal(result.channels[1].name, 'Chú 3 Duy Soi Án');
  assert.equal(result.videos.length, 1);
  assert.equal(result.videos[0].id, 'HKnHVUjXJ4g');
  assert.equal(result.videos[0].duration, 4642);
  assert.equal(result.videos[0].views, 816889);
});

test('parsePipedSearchPayload separates channels and videos across all categories', () => {
  const payload = [
    {
      type: 'channel',
      name: 'MixiGaming',
      url: '/channel/UC123456',
      thumbnail: 'https://example.com/mixi.jpg',
      subscribers: 7500000,
      videos: 1850,
      verified: true,
      description: 'Kênh Gaming & Stream chính thức',
    },
    {
      type: 'stream',
      url: '/watch?v=CHxps1Fznn0',
      title: 'Review Phim Hành Động Bom Tấn 2026',
      uploaderName: 'Phê Phim',
      uploaderAvatar: 'https://example.com/phephim.jpg',
      uploaderVerified: true,
      duration: 940,
      views: 420000,
      uploadedDate: '2 days ago',
    },
  ];

  const parsed = parsePipedSearchPayload(payload);
  assert.equal(parsed.channels.length, 1);
  assert.equal(parsed.channels[0].name, 'MixiGaming');
  assert.equal(parsed.videos.length, 1);
  assert.equal(parsed.videos[0].id, 'CHxps1Fznn0');
});

test('evaluateMinimizeDragGesture triggers only on deliberate downward drag and ignores horizontal scrubs', () => {
  const horiz = evaluateMinimizeDragGesture(30, 80);
  assert.equal(horiz.active, false);
  assert.equal(horiz.shouldTrigger, false);

  const partial = evaluateMinimizeDragGesture(34, 4, 68);
  assert.equal(partial.active, true);
  assert.equal(partial.shouldTrigger, false);
  assert.equal(partial.progress, 0.5);
  assert.ok(partial.scale < 1 && partial.scale > 0.86);

  const triggered = evaluateMinimizeDragGesture(90, 10, 68);
  assert.equal(triggered.active, true);
  assert.equal(triggered.shouldTrigger, true);
  assert.equal(triggered.progress, 1);
});

test('evaluateExpandDragGesture triggers on upward drag from floating miniplayer', () => {
  const down = evaluateExpandDragGesture(40, 0);
  assert.equal(down.active, false);
  assert.equal(down.shouldTrigger, false);

  const up = evaluateExpandDragGesture(-72, 6, 56);
  assert.equal(up.active, true);
  assert.equal(up.shouldTrigger, true);
  assert.ok(up.translateY < 0);
  assert.ok(up.scale > 1);
});

test('floating PiP positioning allows dragging freely all around viewport while defaulting bottom-right', () => {
  // Mobile default landing sits cleanly above bottom nav bar
  const mobileDef = getDefaultMiniPlayerPosition(390, 844, 208, 117);
  const defaultInsets = getMiniPlayerSafeInsets(390);
  assert.equal(mobileDef.x, 390 - 208 - defaultInsets.right);
  assert.equal(mobileDef.y, 844 - 117 - defaultInsets.bottom);

  // Free drag can reach top edge, bottom edge, left edge, and right edge (8px margin)
  const dragInsets = getMiniPlayerDragBoundsInsets();
  assert.deepEqual(clampMiniPlayerPosition(12, 12, 390, 844, 208, 117), { x: 12, y: 12 });
  assert.deepEqual(clampMiniPlayerPosition(-40, -20, 390, 844, 208, 117), {
    x: dragInsets.left,
    y: dragInsets.top,
  });
  assert.deepEqual(clampMiniPlayerPosition(300, 820, 390, 844, 208, 117), {
    x: 390 - 208 - dragInsets.right,
    y: 844 - 117 - dragInsets.bottom,
  });

  // Slow deliberate drop has zero unwanted drift (velocity deadzone)
  const exactDrop = projectMiniPlayerInertia(120, 520, 0.1, -0.1, 390, 844, 208, 117);
  assert.deepEqual(exactDrop, { x: 120, y: 520 });

  // Fast flick glides smoothly and clamps inside full-screen bounds
  const glided = projectMiniPlayerInertia(100, 100, -1.8, -1.5, 1440, 900, 304, 171);
  assert.equal(glided.x, dragInsets.left);
  assert.equal(glided.y, dragInsets.top);
});

test('resolveMinimizeReturnView returns to exact prior browse view (search results or home)', () => {
  assert.equal(resolveMinimizeReturnView('explore', true), 'explore');
  assert.equal(resolveMinimizeReturnView('home', true), 'home');
  assert.equal(resolveMinimizeReturnView('history', false), 'history');
  assert.equal(resolveMinimizeReturnView(null, true), 'explore');
  assert.equal(resolveMinimizeReturnView(null, false), 'home');
});

test('extractYouTubeStatsFromNextPayload and formatRealLikeCount handle live YouTube likes accurately', () => {
  const mockNext = {
    factoid: [
      {
        factoidRenderer: {
          value: { simpleText: '7 N' },
          label: { simpleText: 'Lượt thích' },
          accessibilityText: '7.070 lượt thích',
        },
      },
      {
        viewCountFactoidRenderer: {
          factoid: {
            factoidRenderer: {
              value: { simpleText: '1.600.642' },
              label: { simpleText: 'Lượt xem' },
            },
          },
        },
      },
    ],
  };

  const stats = extractYouTubeStatsFromNextPayload(mockNext);
  assert.equal(stats.likes, 7070);
  assert.equal(stats.views, 1600642);

  // Modern InnerTube segmentedLikeDislikeButtonViewModel payload
  const modernNext = {
    defaultButtonViewModel: {
      buttonViewModel: {
        iconName: 'LIKE',
        title: '4.2M',
        accessibilityText: 'like this video along with 4,223,720 other people',
      },
    },
  };
  assert.equal(extractYouTubeStatsFromNextPayload(modernNext).likes, 4223720);

  // Exact +1 increment visible on like toggle, never fake 12.5K when 0
  assert.equal(formatRealLikeCount(7070, false, true), '7.070');
  assert.equal(formatRealLikeCount(7070, true, true), '7.071');
  assert.equal(formatRealLikeCount(4223720, false, true), '4,22 Tr');
  assert.equal(formatRealLikeCount(0, false, true), 'Thích');
  assert.equal(formatRealLikeCount(0, true, true), 'Đã thích');
});

test('evaluateMinimizeDragGesture allows natural diagonal thumb drag with zero horizontal wobble', () => {
  const diag = evaluateMinimizeDragGesture(80, 65, 68);
  assert.equal(diag.active, true);
  assert.equal(diag.shouldTrigger, true);
  assert.equal(diag.translateX, 0);
  assert.ok(diag.translateY > 0);
});

test('extractYouTubeRelatedVideosFromNextPayload parses modern lockupViewModel including LIVE streams', () => {
  const payload = {
    contents: {
      twoColumnWatchNextResults: {
        secondaryResults: {
          secondaryResults: {
            results: [
              {
                lockupViewModel: {
                  contentId: 'WX7dUj14Z00',
                  metadata: {
                    lockupMetadataViewModel: {
                      title: { content: 'Remix Nonstop 2026' },
                      metadata: {
                        contentMetadataViewModel: {
                          metadataRows: [
                            { metadataParts: [{ text: { content: 'Việt Mix TV' } }] },
                            { metadataParts: [{ text: { content: '125 N lượt xem' } }, { text: { content: '2 ngày trước' } }] },
                          ],
                        },
                      },
                    },
                  },
                  contentImage: {
                    thumbnailViewModel: {
                      overlays: [
                        {
                          thumbnailBottomOverlayViewModel: {
                            badges: [{ thumbnailBadgeViewModel: { text: '42:15', badgeStyle: 'DEFAULT' } }],
                          },
                        },
                      ],
                    },
                  },
                },
              },
              {
                lockupViewModel: {
                  contentId: 'jfKfPfyJRdk',
                  metadata: {
                    lockupMetadataViewModel: {
                      title: { content: 'Lofi Girl Live 24/7' },
                      metadata: {
                        contentMetadataViewModel: {
                          metadataRows: [
                            { metadataParts: [{ text: { content: 'Lofi Girl' } }] },
                            { metadataParts: [{ text: { content: '28 N người đang xem' } }] },
                          ],
                        },
                      },
                    },
                  },
                  contentImage: {
                    thumbnailViewModel: {
                      overlays: [
                        {
                          thumbnailBottomOverlayViewModel: {
                            badges: [{ thumbnailBadgeViewModel: { text: 'TRỰC TIẾP', badgeStyle: 'THUMBNAIL_OVERLAY_BADGE_STYLE_LIVE' } }],
                          },
                        },
                      ],
                    },
                  },
                },
              },
            ],
          },
        },
      },
    },
  };

  const related = extractYouTubeRelatedVideosFromNextPayload(payload);
  assert.equal(related.length, 2);
  assert.equal(related[0].id, 'WX7dUj14Z00');
  assert.equal(related[0].duration, 42 * 60 + 15);
  assert.equal(related[0].isLive, false);
  assert.equal(related[1].id, 'jfKfPfyJRdk');
  assert.equal(related[1].isLive, true);
  assert.equal(related[1].duration, 0);
});

test('extractYouTubeNextMeta and extractYouTubeCommentsFromPayload parse real YouTube comments', () => {
  const nextPayload = {
    contents: {
      twoColumnWatchNextResults: {
        results: {
          results: {
            contents: [
              { videoPrimaryInfoRenderer: { viewCount: { videoViewCountRenderer: { isLive: true } } } },
              {
                itemSectionRenderer: {
                  sectionIdentifier: 'comment-item-section',
                  contents: [
                    {
                      continuationItemRenderer: {
                        continuationEndpoint: { continuationCommand: { token: 'TOK_COMMENTS_123456789' } },
                      },
                    },
                  ],
                },
              },
            ],
          },
        },
      },
    },
  };
  const meta = extractYouTubeNextMeta(nextPayload);
  assert.equal(meta.commentToken, 'TOK_COMMENTS_123456789');
  assert.equal(meta.isLive, true);

  const commentsPayload = {
    frameworkUpdates: {
      entityBatchUpdate: {
        mutations: [
          {
            payload: {
              commentEntityPayload: {
                properties: {
                  commentId: 'Ugz123',
                  content: { content: 'Bài này remix nghe quá cuốn!' },
                  publishedTime: '2 giờ trước',
                },
                author: {
                  displayName: '@nguoinghenhac',
                  avatarThumbnailUrl: '//yt3.ggpht.com/avatar.jpg',
                  isCreator: false,
                },
                toolbar: {
                  likeCountNotliked: '1,2 N',
                  replyCount: '5',
                },
              },
            },
          },
        ],
      },
    },
  };
  const parsed = extractYouTubeCommentsFromPayload(commentsPayload);
  assert.equal(parsed.comments.length, 1);
  assert.equal(parsed.comments[0].author, '@nguoinghenhac');
  assert.equal(parsed.comments[0].authorAvatar, 'https://yt3.ggpht.com/avatar.jpg');
  assert.equal(parsed.comments[0].text, 'Bài này remix nghe quá cuốn!');
  assert.equal(parsed.comments[0].replyCount, 5);
});

test('selectFreshHomeFeedConfig and interleaveAndDedupeVideos rotate fresh home videos & sprinkle live streams', () => {
  const cfgA = selectFreshHomeFeedConfig(0);
  const cfgB = selectFreshHomeFeedConfig(3);
  assert.notEqual(cfgA.primaryQuery, cfgB.primaryQuery);
  assert.notEqual(cfgA.primaryQuery, cfgA.secondaryQuery);

  const mk = (id: string, isLive = false) => ({
    id,
    title: id,
    author: 'ch',
    duration: isLive ? 0 : 120,
    cover: '',
    url: `https://www.youtube.com/watch?v=${id}`,
    isLive,
  });
  const merged = interleaveAndDedupeVideos(
    [mk('a1'), mk('a2'), mk('a3')],
    [mk('b1'), mk('a1'), mk('b2')],
    [mk('live1', true)],
    1
  );
  assert.equal(new Set(merged.map((v) => v.id)).size, merged.length);
  assert.ok(merged.some((v) => v.id === 'live1' && v.isLive));
});

test('parseYouTubeShortsFromInnerTube extracts modern shortsLockupViewModel, reelItemRenderer, and short videoRenderer', () => {
  const mockPayload = {
    contents: [
      {
        shortsLockupViewModel: {
          entityId: 'shorts-shelf-item-dQw4w9WgXcQ',
          onTap: { innertubeCommand: { reelWatchEndpoint: { videoId: 'dQw4w9WgXcQ' } } },
          overlayMetadata: {
            primaryText: { content: 'Pha xử lý cực đỉnh #shorts' },
            secondaryText: { content: '1,2 Tr lượt xem' },
          },
          thumbnail: { sources: [{ url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/oar2.jpg' }] },
        },
      },
      {
        reelItemRenderer: {
          videoId: 'CHxps1Fznn0',
          headline: { simpleText: 'Ẩm thực đường phố Sài Gòn' },
          viewCountText: { simpleText: '420 N lượt xem' },
        },
      },
      {
        videoRenderer: {
          videoId: '1M7JVSFTOus',
          title: { simpleText: 'Nhạc remix 45 giây #shorts' },
          lengthText: { simpleText: '0:45' },
          viewCountText: { simpleText: '95 N lượt xem' },
          ownerText: { runs: [{ text: 'DJ Việt' }] },
        },
      },
      {
        videoRenderer: {
          videoId: 'HKnHVUjXJ4g',
          title: { simpleText: 'Podcast dài 1 tiếng không phải short' },
          lengthText: { simpleText: '1:05:00' },
        },
      },
    ],
  };

  const shorts = parseYouTubeShortsFromInnerTube(mockPayload);
  assert.equal(shorts.length, 3);
  assert.equal(shorts[0].id, 'dQw4w9WgXcQ');
  assert.equal(shorts[0].isShort, true);
  assert.equal(shorts[0].url, 'https://www.youtube.com/shorts/dQw4w9WgXcQ');
  assert.equal(shorts[1].id, 'CHxps1Fznn0');
  assert.equal(shorts[2].id, '1M7JVSFTOus');
  assert.equal(shorts[2].duration, 45);
  assert.notEqual(selectFreshShortsQuery(0), selectFreshShortsQuery(2));
});

test('mergeCommentsWithReplies prepends optimistic comments immediately and deduplicates cloud echoes', () => {
  const mkCmt = (id: string, text: string, createdAtMs: number, parentId = '') => ({
    id,
    author: 'Tester',
    authorAvatar: '',
    text,
    publishedTime: 'Vừa xong',
    likeCountText: '',
    likeCount: 0,
    replyCount: 0,
    isUserOwned: true,
    parentId,
    createdAtMs,
  });

  const opt = [mkCmt('c1', 'Bình luận mới nhất', 2000)];
  const cloud = [mkCmt('c1', 'Bình luận mới nhất', 2000), mkCmt('r1', 'Trả lời c1', 2100, 'c1')];
  const local = [mkCmt('c2', 'Bình luận local cũ hơn', 1000)];
  const yt = [mkCmt('yt1', 'YouTube real comment', 500)];

  const merged = mergeCommentsWithReplies(opt, cloud, local, yt);
  assert.equal(merged.topLevelComments.length, 3);
  assert.equal(merged.topLevelComments[0].id, 'c1');
  assert.equal(merged.topLevelComments[1].id, 'c2');
  assert.equal(merged.topLevelComments[2].id, 'yt1');
  assert.equal(merged.repliesByParent['c1']?.length, 1);
  assert.equal(merged.communityOnly.length, 2);
});

test('parseYouTubeStoryboardSpec and resolveStoryboardFrameAtTime resolve exact sprite tiles and graceful fallbacks', () => {
  const sampleSpec =
    'https://i.ytimg.com/sb/dQw4w9WgXcQ/storyboard3_L$L/$N.jpg?sqp=abc|48#27#100#10#10#0#default#sig0|80#45#100#10#10#2000#M$M#sig1|160#90#50#5#5#4000#M$M#sig2';
  const levels = parseYouTubeStoryboardSpec(sampleSpec, 200);
  assert.equal(levels.length, 3);
  assert.equal(levels[2].width, 160);
  assert.equal(levels[2].height, 90);
  assert.equal(levels[2].cols, 5);
  assert.equal(levels[2].rows, 5);

  // Midpoint (100s / 200s = 50% -> frame 25 -> sheet 1, local 0 -> col 0, row 0)
  const midFrame = resolveStoryboardFrameAtTime(levels, 100, 200, 'dQw4w9WgXcQ');
  assert.equal(midFrame.kind, 'sprite');
  if (midFrame.kind === 'sprite') {
    assert.equal(midFrame.frameIndex, 25);
    assert.equal(midFrame.col, 0);
    assert.equal(midFrame.row, 0);
    assert.ok(midFrame.url.includes('storyboard3_L2/M1.jpg'));
    assert.ok(midFrame.url.includes('sigh=sig2'));
  }

  // Fallback when no storyboard levels exist
  const fallbackEarly = resolveStoryboardFrameAtTime([], 10, 200, 'dQw4w9WgXcQ');
  const fallbackLate = resolveStoryboardFrameAtTime([], 180, 200, 'dQw4w9WgXcQ');
  assert.equal(fallbackEarly.kind, 'image');
  assert.equal(fallbackLate.kind, 'image');
  assert.ok(fallbackEarly.url.includes('hqdefault.jpg'));
  assert.ok(fallbackLate.url.includes('hq3.jpg'));

  // Preview card horizontal edge clamping
  assert.equal(computeScrubPreviewLeftPx(0.01, 600, 160, 6), 86);
  assert.equal(computeScrubPreviewLeftPx(0.99, 600, 160, 6), 514);
  assert.equal(computeScrubPreviewLeftPx(0.5, 600, 160, 6), 300);
});

test('evaluateShortsVerticalSwipe handles upward/downward swipes, flicks, boundary rubber-band, and horizontal rejection', () => {
  // Dragging UP (-80px) advances to NEXT Short
  const nextDrag = evaluateShortsVerticalSwipe(-80, 5, -0.1, true, true);
  assert.equal(nextDrag.action, 'next');

  // Fast upward flick (-32px at -0.5px/ms) also advances
  const nextFlick = evaluateShortsVerticalSwipe(-32, 0, -0.5, true, true);
  assert.equal(nextFlick.action, 'next');

  // Dragging DOWN (+75px) returns to PREV Short
  const prevDrag = evaluateShortsVerticalSwipe(75, -8, 0.2, true, true);
  assert.equal(prevDrag.action, 'prev');

  // Boundary rubber-band at first Short (cannot go prev)
  const atTop = evaluateShortsVerticalSwipe(100, 0, 0.6, false, true);
  assert.equal(atTop.action, 'stay');
  assert.ok(atTop.clampedOffsetY > 0 && atTop.clampedOffsetY < 30);

  // Horizontal gesture ignored
  const horiz = evaluateShortsVerticalSwipe(-20, 90, -0.4, true, true);
  assert.equal(horiz.action, 'stay');
  assert.equal(horiz.clampedOffsetY, 0);
});

test('parseYouTubeChannelBrowsePayload extracts banner, avatar, verified checkmark, metadata, tabs, featured video, and uploads', () => {
  const mockBrowse = {
    metadata: {
      channelMetadataRenderer: {
        externalId: 'UCW48Ka31iPW-EVa3aOr4fmQ',
        title: 'Dũng Senpai',
        description: 'Làm video vì rảnh.\nLiên hệ công việc: dungsenpai@example.com',
        vanityChannelUrl: 'https://www.youtube.com/@dungsenpai',
      },
    },
    header: {
      pageHeaderRenderer: {
        pageTitle: 'Dũng Senpai',
        content: {
          pageHeaderViewModel: {
            title: {
              dynamicTextViewModel: {
                text: {
                  attachmentRuns: [
                    {
                      element: {
                        type: {
                          imageType: {
                            image: { sources: [{ clientResource: { imageName: 'CHECK_CIRCLE_FILLED' } }] },
                          },
                        },
                      },
                    },
                  ],
                },
              },
            },
            banner: {
              imageBannerViewModel: {
                image: {
                  sources: [
                    { url: 'https://yt3.googleusercontent.com/banner-sm' },
                    { url: 'https://yt3.googleusercontent.com/banner-lg' },
                  ],
                },
              },
            },
            image: {
              decoratedAvatarViewModel: {
                avatar: {
                  avatarViewModel: {
                    image: { sources: [{ url: 'https://yt3.googleusercontent.com/avatar-lg' }] },
                  },
                },
              },
            },
            metadata: {
              contentMetadataViewModel: {
                metadataRows: [
                  { metadataParts: [{ text: { content: '@dungsenpai' } }] },
                  {
                    metadataParts: [
                      { text: { content: '1,99 Tr người đăng ký' } },
                      { text: { content: '1,1 N video' } },
                    ],
                  },
                ],
              },
            },
            description: {
              descriptionPreviewViewModel: {
                description: { content: 'Làm video vì rảnh.' },
              },
            },
          },
        },
      },
    },
    contents: {
      twoColumnBrowseResultsRenderer: {
        tabs: [
          {
            tabRenderer: {
              title: 'Trang chủ',
              selected: true,
              endpoint: {
                commandMetadata: { webCommandMetadata: { url: '/@dungsenpai/featured' } },
                browseEndpoint: { params: 'EghmZWF0dXJlZPIGBAoCMgA%3D' },
              },
              content: {
                sectionListRenderer: {
                  contents: [
                    {
                      itemSectionRenderer: {
                        contents: [
                          {
                            channelVideoPlayerRenderer: {
                              videoId: '2qf6QyqpcH4',
                              title: { runs: [{ text: 'CrisDevilGamer mời tôi sang nhà nấu ăn.' }] },
                              viewCountText: { simpleText: '747 N lượt xem' },
                              publishedTimeText: { simpleText: '1 tháng trước' },
                            },
                          },
                        ],
                      },
                    },
                    {
                      itemSectionRenderer: {
                        contents: [
                          {
                            gridVideoRenderer: {
                              videoId: '2qf6QyqpcH4',
                              title: { simpleText: 'CrisDevilGamer mời tôi sang nhà nấu ăn.' },
                              lengthText: { simpleText: '1:18' },
                              viewCountText: { simpleText: '747 N lượt xem' },
                              publishedTimeText: { simpleText: '1 tháng trước' },
                            },
                          },
                          {
                            videoRenderer: {
                              videoId: 'dQw4w9WgXcQ',
                              title: { simpleText: 'GTA 6 - Ngày 2 - Dũng Senpai' },
                              viewCountText: { simpleText: '1,8 N người đang xem' },
                              badges: [{ metadataBadgeRenderer: { style: 'BADGE_STYLE_TYPE_LIVE_NOW', label: 'TRỰC TIẾP' } }],
                            },
                          },
                        ],
                      },
                    },
                  ],
                },
              },
            },
          },
          {
            tabRenderer: {
              title: 'Video',
              endpoint: {
                commandMetadata: { webCommandMetadata: { url: '/@dungsenpai/videos' } },
                browseEndpoint: { params: 'EgZ2aWRlb3PyBgQKAjoA' },
              },
            },
          },
          {
            tabRenderer: {
              title: 'Video phát trực tiếp',
              endpoint: {
                commandMetadata: { webCommandMetadata: { url: '/@dungsenpai/streams' } },
                browseEndpoint: { params: 'EgdzdHJlYW1z8gYECgJ6AA%3D%3D' },
              },
            },
          },
        ],
      },
    },
  };

  const parsed = parseYouTubeChannelBrowsePayload(mockBrowse);
  assert.equal(parsed.channel.id, 'UCW48Ka31iPW-EVa3aOr4fmQ');
  assert.equal(parsed.channel.name, 'Dũng Senpai');
  assert.equal(parsed.channel.handle, '@dungsenpai');
  assert.equal(parsed.channel.verified, true);
  assert.equal(parsed.channel.banner, 'https://yt3.googleusercontent.com/banner-lg');
  assert.equal(parsed.channel.avatar, 'https://yt3.googleusercontent.com/avatar-lg');
  assert.equal(parsed.channel.subscriberText, '1,99 Tr người đăng ký');
  assert.equal(parsed.channel.videoCountText, '1,1 N video');
  assert.equal(parsed.tabs.length, 3);
  assert.deepEqual(
    parsed.tabs.map((t) => t.key),
    ['home', 'videos', 'streams']
  );
  assert.equal(parsed.featuredVideo?.id, '2qf6QyqpcH4');
  assert.equal(parsed.featuredVideo?.duration, 78);
  assert.equal(parsed.videos.length, 2);
  assert.equal(parsed.videos[1].isLive, true);
});

test('extractInitialLiveChatJsonFromHtml, parseYouTubeLiveChatPayload, and mergeLiveChatMessages handle real-time live chat streams', () => {
  const sampleInitial = {
    contents: {
      liveChatRenderer: {
        actions: [
          {
            addChatItemAction: {
              item: {
                liveChatTextMessageRenderer: {
                  id: 'msg-1',
                  authorName: { simpleText: '@ajollyanomalyx' },
                  authorPhoto: { thumbnails: [{ url: 'https://yt4.ggpht.com/u1.jpg' }] },
                  message: {
                    runs: [
                      { text: 'Hello livestream! ' },
                      {
                        emoji: {
                          emojiId: '🔥',
                          image: { thumbnails: [{ url: 'https://fonts.gstatic.com/fire.png' }] },
                        },
                      },
                    ],
                  },
                  timestampUsec: '1795165528269000',
                  authorBadges: [{ liveChatAuthorBadgeRenderer: { tooltip: 'Hội viên (1 năm)' } }],
                },
              },
            },
          },
          {
            addChatItemAction: {
              item: {
                liveChatPaidMessageRenderer: {
                  id: 'msg-2',
                  authorName: { simpleText: '@SuperFan' },
                  authorPhoto: { thumbnails: [{ url: 'https://yt4.ggpht.com/u2.jpg' }] },
                  purchaseAmountText: { simpleText: '50.000 ₫' },
                  message: { runs: [{ text: 'Chúc kênh ngày càng phát triển!' }] },
                  timestampUsec: '1795165533000000',
                },
              },
            },
          },
        ],
        continuations: [
          {
            invalidationContinuationData: {
              continuation: 'CONT_TOKEN_ABC123',
              timeoutMs: 10000,
            },
          },
        ],
        header: {
          liveChatHeaderRenderer: {
            viewSelector: {
              sortFilterSubMenuRenderer: {
                subMenuItems: [
                  { title: 'Tin nhắn hàng đầu', continuation: { reloadContinuationData: { continuation: 'TOP_CONT' } } },
                  { title: 'Trò chuyện trực tiếp', continuation: { reloadContinuationData: { continuation: 'LIVE_CONT' } } },
                ],
              },
            },
          },
        },
      },
    },
  };

  const fakeHtml = `<html><head><script>window["ytInitialData"] = ${JSON.stringify(sampleInitial)};</script></head></html>`;
  const extracted = extractInitialLiveChatJsonFromHtml(fakeHtml);
  assert.ok(extracted);

  const parsed = parseYouTubeLiveChatPayload(extracted);
  assert.equal(parsed.messages.length, 2);
  assert.equal(parsed.messages[0].author, '@ajollyanomalyx');
  assert.equal(parsed.messages[0].isMember, true);
  assert.equal(parsed.messages[0].runs?.length, 2);
  assert.equal(parsed.messages[0].runs?.[1].emojiUrl, 'https://fonts.gstatic.com/fire.png');
  assert.equal(parsed.messages[1].superChatAmount, '50.000 ₫');
  assert.equal(parsed.nextContinuation, 'CONT_TOKEN_ABC123');
  assert.equal(parsed.timeoutMs, 5500);
  assert.equal(parsed.reloadTokens.top, 'TOP_CONT');
  assert.equal(parsed.reloadTokens.live, 'LIVE_CONT');

  // Merge with user's own posted message and verify chronological order & dedupe
  const merged = mergeLiveChatMessages(parsed.messages, [
    {
      id: 'user-msg-1',
      author: 'Bạn',
      authorAvatar: '',
      text: 'Test gửi tin nhắn trực tiếp',
      timestampMs: 1795165540000,
      isUserOwned: true,
    },
    parsed.messages[0],
  ]);
  assert.equal(merged.length, 3);
  assert.equal(merged[0].id, 'msg-1');
  assert.equal(merged[1].id, 'msg-2');
  assert.equal(merged[2].id, 'user-msg-1');
});

test('parseYouTubeChannelBrowsePayload extracts channel playlists (lockupViewModel) and community posts (backstagePostRenderer)', () => {
  const mockBrowseWithPlaylistsAndPosts = {
    metadata: {
      channelMetadataRenderer: {
        externalId: 'UCW48Ka31iPW-EVa3aOr4fmQ',
        title: 'Dũng Senpai',
        vanityChannelUrl: 'https://www.youtube.com/@dungsenpai',
      },
    },
    contents: {
      twoColumnBrowseResultsRenderer: {
        tabs: [
          {
            tabRenderer: {
              title: 'Danh sách phát',
              selected: true,
              endpoint: {
                commandMetadata: { webCommandMetadata: { url: '/@dungsenpai/playlists' } },
                browseEndpoint: { params: 'EglwbGF5bGlzdHPyBgoKCEIGCgIQaCIA' },
              },
              content: {
                sectionListRenderer: {
                  contents: [
                    {
                      itemSectionRenderer: {
                        contents: [
                          {
                            lockupViewModel: {
                              contentType: 'LOCKUP_CONTENT_TYPE_PLAYLIST',
                              contentId: 'PLtestGTA6Music',
                              rendererContext: {
                                commandContext: {
                                  onTap: {
                                    innertubeCommand: {
                                      watchEndpoint: {
                                        playlistId: 'PLtestGTA6Music',
                                        videoId: 'dQw4w9WgXcQ',
                                      },
                                    },
                                  },
                                },
                              },
                              metadata: {
                                lockupMetadataViewModel: {
                                  title: { content: 'GTA6 Music' },
                                  metadata: {
                                    contentMetadataViewModel: {
                                      metadataRows: [
                                        { metadataParts: [{ text: { content: 'Dũng Senpai' } }] },
                                        { metadataParts: [{ text: { content: 'Cập nhật hôm qua' } }] },
                                      ],
                                    },
                                  },
                                },
                              },
                              contentImage: {
                                collectionThumbnailViewModel: {
                                  primaryThumbnail: {
                                    thumbnailViewModel: {
                                      image: { sources: [{ url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' }] },
                                      overlays: [
                                        {
                                          thumbnailOverlayBadgeViewModel: {
                                            thumbnailBadges: [
                                              { thumbnailBadgeViewModel: { text: '8 video' } },
                                            ],
                                          },
                                        },
                                      ],
                                    },
                                  },
                                },
                              },
                            },
                          },
                          {
                            backstagePostRenderer: {
                              postId: 'UgkxPost123',
                              authorText: { runs: [{ text: 'Dũng Senpai' }] },
                              authorThumbnail: { thumbnails: [{ url: '//yt3.ggpht.com/dung.jpg' }] },
                              publishedTimeText: { runs: [{ text: '6 giờ trước' }] },
                              contentText: { runs: [{ text: 'Tối nay 20h livestream GTA 6 nha anh em!' }] },
                              voteCount: { simpleText: '2,4 N' },
                              actionButtons: {
                                commentActionButtonsRenderer: {
                                  replyButton: { buttonRenderer: { text: { simpleText: '184' } } },
                                },
                              },
                              backstageAttachment: {
                                pollRenderer: {
                                  choices: [
                                    { text: { runs: [{ text: 'Chơi GTA 6' }] } },
                                    { text: { runs: [{ text: 'Chơi Phantom Blade Zero' }] } },
                                  ],
                                },
                              },
                            },
                          },
                        ],
                      },
                    },
                  ],
                },
              },
            },
          },
          {
            tabRenderer: {
              title: 'Bài đăng',
              endpoint: {
                commandMetadata: { webCommandMetadata: { url: '/@dungsenpai/posts' } },
                browseEndpoint: { params: 'EgVwb3N0c_IGBAoCSgA%3D' },
              },
            },
          },
        ],
      },
    },
  };

  const parsed = parseYouTubeChannelBrowsePayload(mockBrowseWithPlaylistsAndPosts);
  assert.deepEqual(
    parsed.tabs.map((t) => t.key),
    ['playlists', 'posts']
  );
  assert.equal(parsed.playlists.length, 1);
  assert.equal(parsed.playlists[0].id, 'PLtestGTA6Music');
  assert.equal(parsed.playlists[0].title, 'GTA6 Music');
  assert.equal(parsed.playlists[0].firstVideoId, 'dQw4w9WgXcQ');
  assert.equal(parsed.playlists[0].videoCount, 8);
  assert.equal(parsed.playlists[0].updatedText, 'Cập nhật hôm qua');

  assert.equal(parsed.posts.length, 1);
  assert.equal(parsed.posts[0].id, 'UgkxPost123');
  assert.equal(parsed.posts[0].authorAvatar, 'https://yt3.ggpht.com/dung.jpg');
  assert.equal(parsed.posts[0].voteCountText, '2,4 N');
  assert.equal(parsed.posts[0].commentCountText, '184');
  assert.deepEqual(parsed.posts[0].pollChoices, ['Chơi GTA 6', 'Chơi Phantom Blade Zero']);
});

test('parseYouTubePlaylistItems parses playlistPanelVideoRenderer items accurately', () => {
  const mockNextPlaylist = {
    contents: {
      twoColumnWatchNextResults: {
        playlist: {
          playlist: {
            title: 'GTA6 Music',
            ownerName: { simpleText: 'Dũng Senpai' },
            contents: [
              {
                playlistPanelVideoRenderer: {
                  videoId: 'dQw4w9WgXcQ',
                  title: { simpleText: 'GTA 6 Official Theme Song' },
                  shortBylineText: { runs: [{ text: 'Rockstar' }] },
                  lengthText: { simpleText: '3:42' },
                },
              },
              {
                playlistPanelVideoRenderer: {
                  videoId: 'CHxps1Fznn0',
                  title: { simpleText: 'Vice City Synthwave Mix' },
                  shortBylineText: { runs: [{ text: 'Dũng Senpai' }] },
                  lengthText: { simpleText: '4:15' },
                },
              },
            ],
          },
        },
      },
    },
  };

  const parsed = parseYouTubePlaylistItems(mockNextPlaylist);
  assert.equal(parsed.title, 'GTA6 Music');
  assert.equal(parsed.author, 'Dũng Senpai');
  assert.equal(parsed.videos.length, 2);
  assert.equal(parsed.videos[0].id, 'dQw4w9WgXcQ');
  assert.equal(parsed.videos[0].duration, 222);
  assert.equal(parsed.videos[1].id, 'CHxps1Fznn0');
});

test('extractDescriptionTimestamps and extractYouTubeVideoDetailsFromNextPayload extract full watch details and chapters', () => {
  const desc = [
    'Video này đã tắt kiếm tiền vì chỉ làm cho vui.',
    '00:00 Giới thiệu',
    '00:35 Bắt đầu nấu ăn',
    '01:12 Thành phẩm bất ngờ',
  ].join('\n');

  const chapters = extractDescriptionTimestamps(desc);
  assert.equal(chapters.length, 3);
  assert.deepEqual(chapters[1], { timeText: '00:35', seconds: 35, label: 'Bắt đầu nấu ăn' });

  const mockNext = {
    contents: {
      twoColumnWatchNextResults: {
        results: {
          results: {
            contents: [
              {
                videoPrimaryInfoRenderer: {
                  dateText: { simpleText: '28 thg 9, 2026' },
                  viewCount: {
                    videoViewCountRenderer: {
                      viewCount: { simpleText: '747.553 lượt xem' },
                      shortViewCount: { simpleText: '747 N lượt xem' },
                    },
                  },
                },
              },
              {
                videoSecondaryInfoRenderer: {
                  attributedDescription: { content: desc },
                  owner: {
                    videoOwnerRenderer: {
                      subscriberCountText: { simpleText: '1,99 Tr người đăng ký' },
                      navigationEndpoint: {
                        browseEndpoint: {
                          browseId: 'UCW48Ka31iPW-EVa3aOr4fmQ',
                          canonicalBaseUrl: '/@dungsenpai',
                        },
                      },
                      thumbnail: { thumbnails: [{ url: '//yt3.ggpht.com/avatar.jpg' }] },
                    },
                  },
                },
              },
            ],
          },
        },
      },
    },
  };

  const details = extractYouTubeVideoDetailsFromNextPayload(mockNext);
  assert.equal(details.publishDateText, '28 thg 9, 2026');
  assert.equal(details.views, 747553);
  assert.equal(details.shortViewsText, '747 N lượt xem');
  assert.equal(details.channelId, 'UCW48Ka31iPW-EVa3aOr4fmQ');
  assert.equal(details.channelHandle, '@dungsenpai');
  assert.equal(details.channelAvatar, 'https://yt3.ggpht.com/avatar.jpg');
  assert.equal(details.subscriberText, '1,99 Tr người đăng ký');
  assert.equal(details.chapters.length, 3);
});

test('detectAdaptiveAudioProfile automatically selects optimal sound mastering curve per video context', () => {
  assert.equal(detectAdaptiveAudioProfile('Nhạc Trẻ Remix Nonstop 2026', 'DJ Việt', false).profileId, 'music');
  assert.equal(detectAdaptiveAudioProfile('Truyện Ma Chú Ba Duy Tập 624', 'Chú Ba Duy', false).profileId, 'voice');
  assert.equal(detectAdaptiveAudioProfile('Phantom Blade Zero Gameplay Boss', 'Dũng Senpai', false).profileId, 'gaming');
  assert.equal(detectAdaptiveAudioProfile('Livestream tối thứ 7', 'MixiGaming', true).profileId, 'live');
  assert.equal(detectAdaptiveAudioProfile('CrisDevilGamer mời tôi sang nhà nấu ăn.', 'Dũng Senpai', false).profileId, 'balanced');
});

test('parseViewCountText and extractYouTubeStatsFromNextPayload handle Vietnamese abbreviated likes (15 N / 15 nghìn)', () => {
  assert.equal(parseViewCountText('15 N'), 15000);
  assert.equal(parseViewCountText('15 nghìn lượt thích'), 15000);
  assert.equal(parseViewCountText('nhấn thích video này cùng với 15 N người khác'), 15000);
  assert.equal(parseViewCountText('15.423 lượt thích'), 15423);
  assert.equal(parseViewCountText('1,2 Tr lượt thích'), 1200000);

  const mockPayload = {
    buttonViewModel: {
      iconName: 'LIKE',
      title: '15 N',
      accessibilityText: 'nhấn thích video này cùng với 15 N người khác',
    },
  };
  const stats = extractYouTubeStatsFromNextPayload(mockPayload);
  assert.equal(stats.likes, 15000);
});

test('buildYouTubeShareUrl, buildYouTubeEmbedCode, and buildSharePlatformLinks generate accurate timestamped links', () => {
  assert.equal(
    buildYouTubeShareUrl('2qf6QyqpcH4', false, 3088),
    'https://youtu.be/2qf6QyqpcH4'
  );
  assert.equal(
    buildYouTubeShareUrl('2qf6QyqpcH4', true, 3088.9),
    'https://youtu.be/2qf6QyqpcH4?t=3088'
  );
  assert.equal(
    buildYouTubeShareUrl('2qf6QyqpcH4', true, 0),
    'https://youtu.be/2qf6QyqpcH4'
  );

  const embedClean = buildYouTubeEmbedCode('2qf6QyqpcH4', false, 90);
  assert.ok(embedClean.includes('https://www.youtube.com/embed/2qf6QyqpcH4"'));
  const embedWithStart = buildYouTubeEmbedCode('2qf6QyqpcH4', true, 90);
  assert.ok(embedWithStart.includes('https://www.youtube.com/embed/2qf6QyqpcH4?start=90"'));

  const platforms = buildSharePlatformLinks(
    'https://youtu.be/2qf6QyqpcH4?t=90',
    'Phantom Blade Zero'
  );
  assert.equal(platforms.length, 7);
  assert.deepEqual(
    platforms.map((p) => p.id),
    ['messenger', 'whatsapp', 'facebook', 'gmail', 'telegram', 'x', 'sms']
  );
  assert.ok(platforms[1].href.includes('api.whatsapp.com/send'));
  assert.ok(platforms[2].href.includes('facebook.com/sharer'));
  assert.ok(platforms[3].href.startsWith('mailto:'));
});

test('shouldShowInVideoHud and resolveVideoSurfaceTapAction govern modern in-video HUD ergonomics', () => {
  // Always visible when paused (unless locked or dragging)
  assert.equal(
    shouldShowInVideoHud({
      isPlaying: false,
      hudAwake: false,
      isScrubbing: false,
      showSettings: false,
      screenLocked: false,
      isDragging: false,
    }),
    true
  );

  // Auto-hides while playing and idle
  assert.equal(
    shouldShowInVideoHud({
      isPlaying: true,
      hudAwake: false,
      isScrubbing: false,
      showSettings: false,
      screenLocked: false,
      isDragging: false,
    }),
    false
  );

  // Stays visible while scrubbing, hovering/awake, or settings open
  assert.equal(
    shouldShowInVideoHud({
      isPlaying: true,
      hudAwake: true,
      isScrubbing: false,
      showSettings: false,
      screenLocked: false,
      isDragging: false,
    }),
    true
  );
  assert.equal(
    shouldShowInVideoHud({
      isPlaying: true,
      hudAwake: false,
      isScrubbing: true,
      showSettings: false,
      screenLocked: false,
      isDragging: false,
    }),
    true
  );

  // Always hidden when screen locked, dragging down, or holding 2x
  assert.equal(
    shouldShowInVideoHud({
      isPlaying: false,
      hudAwake: true,
      isScrubbing: false,
      showSettings: true,
      screenLocked: true,
      isDragging: false,
    }),
    false
  );
  assert.equal(
    shouldShowInVideoHud({
      isPlaying: true,
      hudAwake: true,
      isScrubbing: false,
      showSettings: false,
      screenLocked: false,
      isDragging: false,
      isHolding2x: true,
    }),
    false
  );

  // Touch while playing toggles HUD without abruptly pausing
  assert.equal(
    resolveVideoSurfaceTapAction({ pointerType: 'touch', isPlaying: true, hudAwake: false }),
    'show-hud'
  );
  assert.equal(
    resolveVideoSurfaceTapAction({ pointerType: 'touch', isPlaying: true, hudAwake: true }),
    'hide-hud'
  );
  // Touch while paused or mouse click toggles play immediately
  assert.equal(
    resolveVideoSurfaceTapAction({ pointerType: 'touch', isPlaying: false, hudAwake: true }),
    'toggle-play'
  );
  assert.equal(
    resolveVideoSurfaceTapAction({ pointerType: 'mouse', isPlaying: true, hudAwake: true }),
    'toggle-play'
  );
});

test('computeYouTubeIframeOverscanPx clips YouTube native chrome while preserving captions and fallback', () => {
  assert.equal(computeYouTubeIframeOverscanPx({ isMiniPlayer: false, captionsOn: false }), 150);
  assert.equal(computeYouTubeIframeOverscanPx({ isMiniPlayer: true, captionsOn: false }), 120);
  assert.equal(computeYouTubeIframeOverscanPx({ isMiniPlayer: false, captionsOn: true }), 0);
  assert.equal(
    computeYouTubeIframeOverscanPx({ isMiniPlayer: false, captionsOn: false, apiFailed: true }),
    0
  );
});

test('instant-play state machine prevents play-button freeze and recovers mobile autoplay blocks', () => {
  // Queue early taps before iframe onReady instead of dropping them
  assert.equal(
    computePlayToggleCommand({ isYtReady: false, hasPlayerApi: true, ytState: -1, isPlaying: false }),
    'queue-until-ready'
  );
  assert.equal(
    computePlayToggleCommand({ isYtReady: true, hasPlayerApi: true, ytState: 2, isPlaying: false }),
    'play'
  );
  assert.equal(
    computePlayToggleCommand({ isYtReady: true, hasPlayerApi: true, ytState: 1, isPlaying: true }),
    'pause'
  );
  assert.equal(
    computePlayToggleCommand({ isYtReady: true, hasPlayerApi: true, ytState: 0, isPlaying: false }),
    'restart-and-play'
  );

  // Recovery escalation: wait -> retry-play -> muted-kickstart -> give-up
  assert.equal(
    resolvePlaybackRecoveryAction({
      awaitingPlaySinceMs: 1000,
      nowMs: 1200,
      ytState: -1,
      isMuted: false,
      retriedPlay: false,
      retriedMuted: false,
    }),
    'wait'
  );
  assert.equal(
    resolvePlaybackRecoveryAction({
      awaitingPlaySinceMs: 1000,
      nowMs: 1500,
      ytState: -1,
      isMuted: false,
      retriedPlay: false,
      retriedMuted: false,
    }),
    'retry-play'
  );
  assert.equal(
    resolvePlaybackRecoveryAction({
      awaitingPlaySinceMs: 1000,
      nowMs: 2050,
      ytState: -1,
      isMuted: false,
      retriedPlay: true,
      retriedMuted: false,
    }),
    'muted-kickstart'
  );
  assert.equal(
    resolvePlaybackRecoveryAction({
      awaitingPlaySinceMs: 1000,
      nowMs: 3300,
      ytState: -1,
      isMuted: true,
      retriedPlay: true,
      retriedMuted: true,
    }),
    'give-up'
  );

  // Reconcile dropped iframe events only after user toggle grace period
  assert.deepEqual(
    reconcilePlaybackEngineState({
      ytState: 1,
      currentIsPlaying: false,
      lastUserToggleAtMs: 1000,
      nowMs: 1200,
    }),
    { shouldUpdate: false, nextIsPlaying: false, clearBuffering: false }
  );
  assert.deepEqual(
    reconcilePlaybackEngineState({
      ytState: 1,
      currentIsPlaying: false,
      lastUserToggleAtMs: 1000,
      nowMs: 1800,
    }),
    { shouldUpdate: true, nextIsPlaying: true, clearBuffering: true }
  );
  assert.deepEqual(
    reconcilePlaybackEngineState({
      ytState: 2,
      currentIsPlaying: true,
      lastUserToggleAtMs: 1000,
      nowMs: 1900,
    }),
    { shouldUpdate: true, nextIsPlaying: false, clearBuffering: true }
  );
});

test('formatLiveChatClockTime displays second-level precision and respects fallbackText', () => {
  const t1 = new Date(2026, 10, 20, 20, 57, 4).getTime();
  const t2 = new Date(2026, 10, 20, 20, 57, 19).getTime();
  assert.equal(formatLiveChatClockTime(t1), '20:57:04');
  assert.equal(formatLiveChatClockTime(t2), '20:57:19');
  assert.notEqual(formatLiveChatClockTime(t1), formatLiveChatClockTime(t2));
  assert.equal(formatLiveChatClockTime(0, '1:12:34'), '1:12:34');
  assert.equal(formatLiveChatClockTime(0, ''), '');
});

test('mergeLiveChatMessages preserves user-owned messages under high traffic and honors sortTimestampMs', () => {
  const ytMsgs = Array.from({ length: 10 }, (_, idx) => ({
    id: `yt_${idx}`,
    author: `User${idx}`,
    authorAvatar: '',
    text: `Msg ${idx}`,
    timestampMs: 20000 + idx * 1000,
  }));
  const ownMsg = {
    id: 'own_1',
    author: 'Duy',
    authorAvatar: '',
    text: 'Hello livestream!',
    timestampMs: 1000, // Simulated behind-clock client time
    sortTimestampMs: 35000, // Anchored to live edge
    isUserOwned: true,
  };
  const merged = mergeLiveChatMessages(ytMsgs, [ownMsg], 5);
  assert.equal(merged.length, 5);
  assert.equal(merged[merged.length - 1].id, 'own_1');

  // Even an older user-owned message is retained when buffer trims
  const olderOwn = {
    id: 'own_old',
    author: 'Duy',
    authorAvatar: '',
    text: 'Earlier comment',
    timestampMs: 5000,
    isUserOwned: true,
  };
  const mergedTrimmed = mergeLiveChatMessages(ytMsgs, [olderOwn], 5);
  assert.equal(mergedTrimmed.some((m) => m.id === 'own_old'), true);
});

test('computeContainedVideoBox fits exact 16:9 inside 20:9 landscape and portrait containers without cropping', () => {
  // 20:9 landscape mobile phone fullscreen (844x390) -> shrinks width to 693x390
  assert.deepEqual(computeContainedVideoBox(844, 390), { width: 693, height: 390 });
  // Portrait mobile (390x219) -> fills full width
  assert.deepEqual(computeContainedVideoBox(390, 219), { width: 389, height: 219 });
  // Standard 16:9 desktop (1280x720) -> exact 1:1
  assert.deepEqual(computeContainedVideoBox(1280, 720), { width: 1280, height: 720 });
});

test('parseYouTubeLiveChatPayload unwraps Live Chat Replay (replayChatItemAction + liveChatReplayContinuationData)', () => {
  const replayPayload = {
    continuationContents: {
      liveChatContinuation: {
        isReplay: true,
        actions: [
          {
            replayChatItemAction: {
              videoOffsetTimeMsec: '754000',
              actions: [
                {
                  addChatItemAction: {
                    item: {
                      liveChatTextMessageRenderer: {
                        id: 'replay-1',
                        authorName: { simpleText: '@fan_livestream' },
                        authorPhoto: { thumbnails: [{ url: 'https://yt4.ggpht.com/r1.jpg' }] },
                        message: { runs: [{ text: 'Đoạn đánh boss này quá đỉnh!' }] },
                        timestampUsec: '1795165528000000',
                      },
                    },
                  },
                },
              ],
            },
          },
        ],
        continuations: [
          {
            liveChatReplayContinuationData: {
              continuation: 'REPLAY_CONT_XYZ',
              timeUntilLastMessageMsec: 3200,
            },
          },
        ],
      },
    },
  };

  const parsed = parseYouTubeLiveChatPayload(replayPayload);
  assert.equal(parsed.isReplay, true);
  assert.equal(parsed.nextContinuation, 'REPLAY_CONT_XYZ');
  assert.equal(parsed.messages.length, 1);
  assert.equal(parsed.messages[0].id, 'replay-1');
  assert.equal(parsed.messages[0].videoOffsetMs, 754000);
  assert.equal(parsed.messages[0].timestampText, '12:34');
  assert.equal(
    formatLiveChatClockTime(parsed.messages[0].timestampMs, parsed.messages[0].timestampText, true),
    '12:34'
  );
});

test('selectVisibleReplayMessages reveals messages smoothly in sync with video time and shouldResetReplayCursor detects seeks', () => {
  const buffer = [
    { id: 'r1', author: 'A', authorAvatar: '', text: 'hi', timestampMs: 1000, videoOffsetMs: 10000 },
    { id: 'r2', author: 'B', authorAvatar: '', text: 'gg', timestampMs: 2000, videoOffsetMs: 20000 },
    { id: 'r3', author: 'C', authorAvatar: '', text: 'wow', timestampMs: 3000, videoOffsetMs: 45000 },
    { id: 'u1', author: 'Me', authorAvatar: '', text: 'nice', timestampMs: 4000, isUserOwned: true },
  ];

  // At 21s playback, r1 (10s), r2 (20s), and user-owned u1 are visible, while r3 (45s) waits smoothly
  const at21s = selectVisibleReplayMessages(buffer, 21000);
  assert.deepEqual(
    at21s.map((m) => m.id),
    ['r1', 'r2', 'u1']
  );

  // At 50s playback, r3 appears cleanly
  const at50s = selectVisibleReplayMessages(buffer, 50000);
  assert.deepEqual(
    at50s.map((m) => m.id),
    ['r1', 'r2', 'r3', 'u1']
  );

  // Small playback drift does not reset continuation; explicit >20s seek does
  assert.equal(shouldResetReplayCursor(30000, 38000), false);
  assert.equal(shouldResetReplayCursor(30000, 75000), true);
  assert.equal(shouldResetReplayCursor(90000, 10000), true);
});

test('upgradeYouTubeThumbnailUrl upgrades blurry hqdefault/mqdefault/sqp thumbs to crisp 1280x720 hq720.jpg', () => {
  assert.equal(
    upgradeYouTubeThumbnailUrl('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg', 'dQw4w9WgXcQ'),
    'https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg'
  );
  assert.equal(
    upgradeYouTubeThumbnailUrl('https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg', 'dQw4w9WgXcQ'),
    'https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg'
  );
  assert.equal(
    upgradeYouTubeThumbnailUrl(
      'https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg?sqp=-oaymwEcCNAFEJQDSFXyq4qpAw4IARUAAIhCGAFwAcABBg==&rs=ABC',
      'dQw4w9WgXcQ'
    ),
    'https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg'
  );
  // Preserves vertical Shorts covers and maxresdefault
  assert.equal(
    upgradeYouTubeThumbnailUrl('https://i.ytimg.com/vi/dQw4w9WgXcQ/oar2.jpg?sqp=123', 'dQw4w9WgXcQ', {
      isShort: true,
    }),
    'https://i.ytimg.com/vi/dQw4w9WgXcQ/oar2.jpg?sqp=123'
  );
  assert.equal(
    upgradeYouTubeThumbnailUrl('https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg', 'dQw4w9WgXcQ'),
    'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg'
  );
  // Upgrades live thumbnails to hq720_live.jpg
  assert.equal(
    upgradeYouTubeThumbnailUrl('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault_live.jpg', 'dQw4w9WgXcQ', {
      isLive: true,
    }),
    'https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720_live.jpg'
  );
  // Upsizes small Google Music square covers
  assert.equal(
    upgradeYouTubeThumbnailUrl('https://lh3.googleusercontent.com/abc=w120-h120-l90-rj'),
    'https://lh3.googleusercontent.com/abc=w720-h720-l90-rj'
  );
});

test('pickBestYouTubeThumbnailUrl, getNextYouTubeThumbnailFallback, and normalizeYouTubeAvatarUrl preserve HD quality without mqdefault degradation', () => {
  // Shorts prefer vertical portrait source
  const shortThumb = pickBestYouTubeThumbnailUrl(
    [
      { url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg', width: 480, height: 360 },
      { url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/oar2.jpg?sqp=xyz', width: 405, height: 720 },
    ],
    'dQw4w9WgXcQ',
    { preferVertical: true }
  );
  assert.equal(shortThumb, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/oar2.jpg?sqp=xyz');

  // Full videoRenderer list with hq720 upgrades to 1280x720; list without hq720 selects 640x480 sddefault cleanly (0 404s)
  assert.equal(
    pickBestYouTubeThumbnailUrl(
      [
        { url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg?sqp=abc', width: 720, height: 404 },
      ],
      'dQw4w9WgXcQ',
      { trustListMaxRes: true }
    ),
    'https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg'
  );
  assert.equal(
    pickBestYouTubeThumbnailUrl(
      [
        { url: 'https://i.ytimg.com/vi/suHyMFtWtFw/hqdefault.jpg?sqp=abc', width: 480, height: 360 },
      ],
      'suHyMFtWtFw',
      { trustListMaxRes: true }
    ),
    'https://i.ytimg.com/vi/suHyMFtWtFw/sddefault.jpg'
  );
  assert.equal(
    upgradeYouTubeThumbnailUrl('https://i.ytimg.com/vi/suHyMFtWtFw/sddefault.jpg', 'suHyMFtWtFw'),
    'https://i.ytimg.com/vi/suHyMFtWtFw/sddefault.jpg'
  );

  // Fallback ladder never steps down to blurry 320x180 mqdefault.jpg
  assert.equal(
    getNextYouTubeThumbnailFallback('https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720_live.jpg', 'dQw4w9WgXcQ'),
    'https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg'
  );
  assert.equal(
    getNextYouTubeThumbnailFallback('https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg', 'dQw4w9WgXcQ'),
    'https://i.ytimg.com/vi/dQw4w9WgXcQ/sddefault.jpg'
  );
  assert.equal(
    getNextYouTubeThumbnailFallback('https://i.ytimg.com/vi/dQw4w9WgXcQ/sddefault.jpg', 'dQw4w9WgXcQ'),
    'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'
  );
  assert.equal(
    getNextYouTubeThumbnailFallback('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg', 'dQw4w9WgXcQ'),
    null
  );

  // Small YouTube channel avatars upgrade to crisp Retina =s176
  assert.equal(
    normalizeYouTubeAvatarUrl('//yt3.ggpht.com/abc=s68-c-k-c0x00ffffff-no-rj'),
    'https://yt3.ggpht.com/abc=s176-c-k-c0x00ffffff-no-rj'
  );
  assert.equal(
    normalizeYouTubeAvatarUrl('https://yt3.ggpht.com/abc=s800-c-k-c0x00ffffff-no-rj'),
    'https://yt3.ggpht.com/abc=s800-c-k-c0x00ffffff-no-rj'
  );
});


