import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChannelRelatedQuery,
  buildPersonalizedHomeQueries,
  buildProfileFromAccountData,
  buildSmartHomeFeedPlan,
  computeFreshnessBonus,
  computePersonalSignalStrength,
  computeTimeDecayMultiplier,
  createEmptyInterestProfile,
  doesProfilePreferNews,
  extractEpisodeInfo,
  extractSemanticBigrams,
  extractTopicTokens,
  isLowValueOrNewsNoise,
  isVideoHiddenByFeedback,
  normalizeChannelKey,
  parseUploadAgeHours,
  rankSmartHomeFeed,
  rankSmartUpNextVideos,
  recordChannelInteraction,
  recordNegativeFeedback,
  recordSearchIntent,
  recordWatchCompletion,
  selectSmartChannelRelatedVideos,
  undoNegativeFeedback,
} from './youtubeRecommendationEngine';

test('extractTopicTokens and extractSemanticBigrams capture Vietnamese phrases and franchise models', () => {
  const tokens = extractTopicTokens('GTA 6 Ngày 3 - Dũng Senpai Livestream Chơi Game Mới Nhất 2026');
  assert.ok(tokens.includes('gta'));
  assert.ok(tokens.includes('dũng'));
  assert.ok(tokens.includes('senpai'));
  assert.ok(tokens.includes('livestream'));
  assert.ok(!tokens.includes('2026'));
  assert.ok(!tokens.includes('mới'));

  const bigrams = extractSemanticBigrams('Kể Truyện Ma Đêm Khuya - Đánh Giá iPhone 17 Pro Max');
  assert.ok(bigrams.includes('truyện ma'));
  assert.ok(bigrams.includes('iphone 17'));
});

test('extractEpisodeInfo detects Vietnamese Tập/Phần/Ngày and English Ep series markers', () => {
  const ep1 = extractEpisodeInfo('Anh Bike Vượt Ngàn Chông Gai - Tập 73: Bí Mật Cuối');
  assert.ok(ep1);
  assert.equal(ep1.episodeNumber, 73);
  assert.equal(ep1.markerKind, 'episode');
  assert.ok(ep1.seriesStem.includes('anh bike'));

  const ep2 = extractEpisodeInfo('GTA 6 Ngày 4 - Phá Đảo Thành Phố');
  assert.ok(ep2);
  assert.equal(ep2.episodeNumber, 4);
  assert.equal(ep2.markerKind, 'day');

  const ep3 = extractEpisodeInfo('Minecraft Hardcore Ep 12 - Nether Fortress');
  assert.ok(ep3);
  assert.equal(ep3.episodeNumber, 12);
  assert.equal(ep3.markerKind, 'episode');
});

test('parseUploadAgeHours and computeFreshnessBonus reward recent uploads over multi-year stale videos', () => {
  assert.equal(parseUploadAgeHours('3 giờ trước'), 3);
  assert.equal(parseUploadAgeHours('2 ngày trước'), 48);
  assert.equal(parseUploadAgeHours('3 years ago'), 3 * 24 * 365);

  const freshBonus = computeFreshnessBonus('4 giờ trước');
  const staleBonus = computeFreshnessBonus('3 năm trước');
  assert.ok(freshBonus > 10);
  assert.ok(staleBonus < 0);
});

test('recordChannelInteraction accumulates channel affinity, bigrams, and remembers last visited channel', () => {
  let profile = createEmptyInterestProfile();
  profile = recordChannelInteraction(profile, {
    channelName: 'Dũng Senpai',
    handle: '@dungsenpai',
    sampleTitles: ['GTA 6 Ngày 3', 'Review Elden Ring DLC'],
    weightDelta: 15,
    markAsVisited: true,
    nowMs: 1000,
  });

  const key = normalizeChannelKey('@dungsenpai');
  assert.ok(profile.channels[key]);
  assert.equal(profile.channels[key].score, 15);
  assert.equal(profile.lastVisitedChannel?.name, 'Dũng Senpai');
  assert.ok(profile.topicWeights['gta'] > 0);
  assert.ok((profile.bigramWeights?.['elden ring'] || 0) > 0);
});

test('recordWatchCompletion rewards high completion and penalizes quick clickbait bounces', () => {
  const now = 1_700_000_000_000;
  let profile = createEmptyInterestProfile();

  // Deep watch: 85% completion
  profile = recordWatchCompletion(profile, {
    videoId: 'good_vid',
    title: 'Phân Tích Chiến Thuật Liên Minh Huyền Thoại',
    channelName: 'LoL Esports VN',
    watchedSeconds: 510,
    durationSeconds: 600,
    nowMs: now,
  });

  // Quick bounce on a 10-minute video (watched only 8 seconds = 1.3%)
  profile = recordWatchCompletion(profile, {
    videoId: 'clickbait_vid',
    title: 'Sốc Cực Mạnh Bí Mật Động Trời',
    channelName: 'Clickbait Daily',
    watchedSeconds: 8,
    durationSeconds: 600,
    nowMs: now,
  });

  const goodKey = normalizeChannelKey('LoL Esports VN');
  const badKey = normalizeChannelKey('Clickbait Daily');
  assert.ok(profile.channels[goodKey].score >= 10);
  assert.equal(profile.channels[badKey].score, 0);
  assert.ok((profile.videoCompletions?.['good_vid'] || 0) >= 0.85);
});

test('rankSmartUpNextVideos puts exact next episode (Tập N+1) at slot #1 and respects negative feedback', () => {
  const now = 1_700_000_000_000;
  let profile = createEmptyInterestProfile();
  profile = recordNegativeFeedback(profile, {
    kind: 'dont_recommend_channel',
    channelName: 'Spam Channel',
    nowMs: now,
  });
  profile = recordNegativeFeedback(profile, {
    kind: 'not_interested',
    videoId: 'hidden_vid',
    title: 'Video Không Muốn Xem',
    channelName: 'Random TV',
    nowMs: now,
  });

  const ranked = rankSmartUpNextVideos(
    [
      {
        id: 'ep_72',
        title: 'Anh Bike Vượt Ngàn Chông Gai - Tập 72: Khởi Đầu',
        author: 'Bánh Bao Bự',
        views: 1_500_000,
        source: 'contextual',
      },
      {
        id: 'spam_1',
        title: 'Anh Bike Vượt Ngàn Chông Gai - Tập 74 Reup',
        author: 'Spam Channel',
        views: 9_000_000,
        source: 'contextual',
      },
      {
        id: 'hidden_vid',
        title: 'Anh Bike Hậu Trường',
        author: 'Random TV',
        source: 'contextual',
      },
      {
        id: 'ep_74',
        title: 'Anh Bike Vượt Ngàn Chông Gai - Tập 74: Cuộc Đua Mới',
        author: 'Bánh Bao Bự',
        views: 800_000,
        source: 'contextual',
      },
      {
        id: 'other_vid',
        title: 'Vlog Ăn Sáng Sài Gòn',
        author: 'Food Vlog',
        views: 2_000_000,
        source: 'home',
      },
    ],
    {
      activeVideoId: 'ep_73',
      activeTitle: 'Anh Bike Vượt Ngàn Chông Gai - Tập 73: Nỗi Khổ',
      activeAuthor: 'Bánh Bao Bự',
      profile,
      watchedVideoIds: new Set(),
      subscribedChannelKeys: new Set(),
      nowMs: now,
    }
  );

  assert.equal(ranked[0].id, 'ep_74', 'Exact next episode (Tập 74) must rank at slot #1');
  assert.ok(!ranked.some((v) => v.id === 'spam_1'), 'Blocked channel must be hard-filtered out');
  assert.ok(!ranked.some((v) => v.id === 'hidden_vid'), 'Not-interested video must be hard-filtered out');
});

test('rankSmartUpNextVideos boosts same-channel + topic-similar + subscribed videos and demotes watched ones', () => {
  let profile = createEmptyInterestProfile();
  profile = recordChannelInteraction(profile, {
    channelName: 'MixiGaming',
    sampleTitles: ['GTA Roleplay MixiCity tập cuối'],
    weightDelta: 20,
    markAsVisited: true,
  });

  const ranked = rankSmartUpNextVideos(
    [
      {
        id: 'watched_old',
        title: 'Random cooking vlog',
        author: 'Chef X',
        source: 'home',
      },
      {
        id: 'topic_and_channel',
        title: 'GTA Roleplay MixiCity hành trình mới',
        author: 'MixiGaming',
        views: 500000,
        source: 'contextual',
      },
      {
        id: 'unrelated_low',
        title: 'Gardening tips for spring',
        author: 'Garden TV',
        source: 'home',
      },
      {
        id: 'already_seen_context',
        title: 'GTA Roleplay tập cũ đã xem',
        author: 'MixiGaming',
        source: 'contextual',
      },
    ],
    {
      activeVideoId: 'current_vid',
      activeTitle: 'GTA Roleplay MixiCity trực tiếp hôm nay',
      activeAuthor: 'MixiGaming',
      profile,
      watchedVideoIds: new Set(['already_seen_context', 'watched_old']),
      subscribedChannelKeys: new Set([normalizeChannelKey('MixiGaming')]),
    }
  );

  assert.equal(ranked[0].id, 'topic_and_channel');
  const seenIdx = ranked.findIndex((v) => v.id === 'already_seen_context');
  const topIdx = ranked.findIndex((v) => v.id === 'topic_and_channel');
  assert.ok(topIdx < seenIdx, 'Unwatched high-affinity video must rank ahead of already-watched video');
});

test('rankSmartUpNextVideos enforces diversity interleaving (max 2 consecutive from same channel)', () => {
  const profile = createEmptyInterestProfile();
  const candidates = [
    { id: 'a1', title: 'Guitar acoustic cover 1', author: 'Acoustic Lab', source: 'contextual' as const },
    { id: 'a2', title: 'Guitar acoustic cover 2', author: 'Acoustic Lab', source: 'contextual' as const },
    { id: 'a3', title: 'Guitar acoustic cover 3', author: 'Acoustic Lab', source: 'contextual' as const },
    { id: 'b1', title: 'Guitar fingerstyle chill', author: 'Indie Strings', source: 'contextual' as const },
  ];

  const ranked = rankSmartUpNextVideos(candidates, {
    activeVideoId: 'cur',
    activeTitle: 'Guitar acoustic night',
    activeAuthor: 'Acoustic Lab',
    profile,
    watchedVideoIds: new Set(),
    subscribedChannelKeys: new Set(),
  });

  assert.equal(ranked.length, 4);
  assert.equal(ranked[2].author, 'Indie Strings', 'Third slot should interleave a complementary creator');
});

test('buildSmartHomeFeedPlan blends fresh search intent, rotating channels, topic discovery, and exploration', () => {
  const now = 1_700_000_000_000;
  let profile = createEmptyInterestProfile();
  profile = recordChannelInteraction(profile, {
    channelName: 'Vật Vờ Studio',
    sampleTitles: ['Đánh giá iPhone 17 Pro Max'],
    weightDelta: 18,
    nowMs: now - 3600_000,
  });
  profile = recordChannelInteraction(profile, {
    channelName: 'MixiGaming',
    sampleTitles: ['GTA 6 Hành Trình Mới'],
    weightDelta: 16,
    nowMs: now - 7200_000,
  });
  profile = recordSearchIntent(profile, 'nhạc lofi chill đêm khuya', now - 600_000);

  const plan0 = buildSmartHomeFeedPlan(profile, [], [], 0, now);
  const plan1 = buildSmartHomeFeedPlan(profile, [], [], 1, now);

  assert.ok(plan0.buckets.some((b) => b.kind === 'session' && b.query.includes('lofi')));
  assert.ok(plan0.buckets.some((b) => b.kind === 'discovery'));
  assert.ok(plan0.buckets.some((b) => b.kind === 'explore'));
  assert.ok(plan0.buckets.some((b) => b.kind === 'live'));

  const aff0 = plan0.buckets.find((b) => b.kind === 'affinity')?.anchorLabel;
  const aff1 = plan1.buckets.find((b) => b.kind === 'affinity')?.anchorLabel;
  assert.notEqual(aff0, aff1, 'Refreshing Home feed rotates top affinity channels across seeds');
});

test('rankSmartHomeFeed enforces top-4 creator diversity, impression fatigue, finished demotion, and negative feedback undo', () => {
  const now = 1_700_000_000_000;
  let profile = createEmptyInterestProfile();
  profile = recordChannelInteraction(profile, {
    channelName: 'Tech Review VN',
    sampleTitles: ['Đánh giá MacBook Pro M5'],
    weightDelta: 25,
    nowMs: now - 1000,
  });
  profile = recordWatchCompletion(profile, {
    videoId: 'finished_vid',
    title: 'Đánh giá MacBook Pro M5 bản đầy đủ',
    channelName: 'Tech Review VN',
    watchedSeconds: 580,
    durationSeconds: 600,
    nowMs: now - 500,
  });
  profile = recordNegativeFeedback(profile, {
    kind: 'not_interested',
    videoId: 'hide_me',
    channelName: 'Other Channel',
    nowMs: now,
  });
  assert.equal(isVideoHiddenByFeedback(profile, { id: 'hide_me', author: 'Other Channel' }), true);

  const candidates = [
    { id: 't1', title: 'Đánh giá MacBook Pro M5 mới nhất', author: 'Tech Review VN', uploadedDate: '3 giờ trước', views: 200_000, source: 'personalized' as const },
    { id: 't2', title: 'So sánh MacBook Pro M5 và M4', author: 'Tech Review VN', uploadedDate: '5 giờ trước', views: 180_000, source: 'personalized' as const },
    { id: 'finished_vid', title: 'Đánh giá MacBook Pro M5 bản đầy đủ', author: 'Tech Review VN', uploadedDate: '1 ngày trước', views: 400_000, source: 'personalized' as const },
    { id: 'hide_me', title: 'Video bị ẩn', author: 'Other Channel', uploadedDate: '2 giờ trước', source: 'explore' as const },
    { id: 'c2', title: 'Mở hộp MacBook Pro M5 chính hãng', author: 'Tinh Tế', uploadedDate: '4 giờ trước', views: 150_000, source: 'session' as const },
    { id: 'c3', title: 'Trải nghiệm iPhone 17 Pro thực tế', author: 'Duy Luân', uploadedDate: '6 giờ trước', views: 140_000, source: 'personalized' as const },
    { id: 'e1', title: 'Ẩm thực đường phố Đà Lạt đêm mưa', author: 'Food Wanderer', uploadedDate: '8 giờ trước', views: 320_000, source: 'explore' as const },
    { id: 'e2', title: 'Nhạc Acoustic Chill cuối tuần', author: 'Indie Corner', uploadedDate: '1 ngày trước', views: 210_000, source: 'explore' as const },
  ];

  const feed1 = rankSmartHomeFeed(candidates, {
    profile,
    subscribedChannelKeys: new Set([normalizeChannelKey('Tech Review VN')]),
    watchedVideoIds: new Set(['finished_vid']),
    nowMs: now,
    limit: 10,
  });

  // Hidden video excluded
  assert.ok(!feed1.some((v) => v.id === 'hide_me'));
  // Top 4 slots have NO duplicate channel
  const top4Channels = feed1.slice(0, 4).map((v) => normalizeChannelKey(v.author));
  assert.equal(new Set(top4Channels).size, 4, 'Top 4 Home slots must feature 4 distinct creators');
  // Finished video demoted below fresh unwatched video from same channel
  assert.ok(
    feed1.findIndex((v) => v.id === 't1') < feed1.findIndex((v) => v.id === 'finished_vid'),
    'Completed video (>=82%) must rank below fresh unwatched videos'
  );

  // Impression fatigue on Refresh demotes t1 when passed in recentlyShownIds
  const feed2 = rankSmartHomeFeed(candidates, {
    profile,
    subscribedChannelKeys: new Set([normalizeChannelKey('Tech Review VN')]),
    watchedVideoIds: new Set(['finished_vid']),
    recentlyShownIds: new Set(['t1', 'c2']),
    nowMs: now,
    limit: 10,
  });
  assert.notEqual(feed2[0].id, 't1', 'Impression fatigue rotates fresh videos to slot #1 on Refresh');

  // Undo restores hidden video
  const restoredProfile = undoNegativeFeedback(profile, { videoId: 'hide_me' });
  assert.equal(isVideoHiddenByFeedback(restoredProfile, { id: 'hide_me', author: 'Other Channel' }), false);
});

test('computeTimeDecayMultiplier decays older signals smoothly', () => {
  const now = 1_700_000_000_000;
  const fresh = computeTimeDecayMultiplier(now - 60_000, now, 10);
  const tenDays = computeTimeDecayMultiplier(now - 10 * 24 * 3600_000, now, 10);
  assert.ok(fresh > 0.99);
  assert.ok(Math.abs(tenDays - 0.5) < 0.01);
});

test('buildPersonalizedHomeQueries prioritizes recently visited channel and account signals', () => {
  let profile = createEmptyInterestProfile();
  profile = buildProfileFromAccountData(
    profile,
    [
      {
        videoId: 'v1',
        title: 'Nhạc Lofi Chill Đêm Khuya',
        author: 'Lofi Saigon',
        authorAvatar: '',
        cover: '',
        url: 'https://www.youtube.com/watch?v=v1',
        duration: 600,
        watchedSeconds: 500,
        updatedAtMs: 1000,
      },
    ],
    [],
    []
  );

  const queries = buildPersonalizedHomeQueries(profile, [], []);
  assert.equal(queries.anchorChannelName, 'Lofi Saigon');
  assert.ok(queries.topicQuery?.includes('Lofi Saigon'));
});

test('buildChannelRelatedQuery and selectSmartChannelRelatedVideos surface complementary non-duplicate videos', () => {
  const q = buildChannelRelatedQuery('Vật Vờ Studio', [
    'Đánh giá iPhone 17 Pro Max sau 1 tháng',
    'So sánh camera iPhone 17 Pro Max và Galaxy S26 Ultra',
    'Trên tay MacBook Pro M5 chính hãng',
  ]);
  assert.ok(q.toLowerCase().includes('iphone'));

  const picked = selectSmartChannelRelatedVideos(
    [
      { id: 'dup1', title: 'Đánh giá iPhone 17 Pro Max', author: 'Vật Vờ Studio', cover: '', duration: 600, url: '' },
      { id: 'rel1', title: 'Review iPhone 17 Pro Max chi tiết camera', author: 'Duy Luân Dễ Thương', views: 250000, cover: '', duration: 800, url: '' },
      { id: 'rel2', title: 'Mở hộp phụ kiện MacBook Pro M5', author: 'Tinh Tế', views: 120000, cover: '', duration: 500, url: '' },
    ],
    'Vật Vờ Studio',
    new Set(['dup1']),
    ['Đánh giá iPhone 17 Pro Max sau 1 tháng', 'Trên tay MacBook Pro M5'],
    10
  );

  assert.equal(picked.length, 2);
  assert.equal(picked[0].id, 'rel1');
  assert.ok(!picked.some((v) => v.id === 'dup1'));
});

test('cold-start device gets high-quality global/music/remix/movie discovery with zero news or junk queries', () => {
  const emptyProfile = createEmptyInterestProfile();
  assert.equal(computePersonalSignalStrength(emptyProfile, [], []), 0);

  const plan = buildSmartHomeFeedPlan(emptyProfile, [], [], 0, 1_700_000_000_000);
  assert.ok(plan.buckets.length >= 4, 'Cold-start plan should have 4 rich diverse discovery buckets');
  assert.equal(plan.anchorChannelName, null);

  for (const b of plan.buckets) {
    assert.ok(
      !/tin tức|thời sự|vtv24|supreme master/i.test(b.query),
      `Cold-start query must never pull news/junk: ${b.query}`
    );
  }
  assert.ok(
    plan.buckets.some((b) => /MrBeast|The Weeknd|Remix|Review phim|Kurzgesagt|US UK/i.test(b.query)),
    'Cold-start discovery must include curated international creators, music, remix, or movies'
  );
});

test('rankSmartHomeFeed filters out news broadcasts and 24/7 junk streams unless the device follows news', () => {
  const emptyProfile = createEmptyInterestProfile();
  assert.equal(
    isLowValueOrNewsNoise({ title: 'Bản tin Thời sự 19h hôm nay', author: 'VTV24' }, false),
    true
  );
  assert.equal(
    isLowValueOrNewsNoise({ title: 'Supreme Master TV Live 24/7', author: 'SupremeMasterTV' }, false),
    true
  );
  assert.equal(
    isLowValueOrNewsNoise({ title: '$1 vs $1,000,000 Hotel Room!', author: 'MrBeast' }, false),
    false
  );

  const candidates = [
    { id: 'news1', title: 'Tin tức 24h mới nhất: Điểm nóng hôm nay', author: 'VTV24', views: 500000, source: 'explore' as const },
    { id: 'spam1', title: 'Supreme Master TV 24/7 Live', author: 'SupremeMasterTV', isLive: true, views: 1000, source: 'live' as const },
    { id: 'good1', title: 'I Survived 7 Days In An Abandoned City', author: 'MrBeast', views: 85_000_000, source: 'explore' as const },
    { id: 'good2', title: 'The Weeknd - Blinding Lights (Official Video)', author: 'The Weeknd', views: 900_000_000, source: 'explore' as const },
    { id: 'good3', title: 'Nhạc Remix EDM Vinahouse Nonstop Cực Cháy', author: 'Remix Club', views: 2_000_000, source: 'explore' as const },
    { id: 'good4', title: 'Review Phim Khoa Học Viễn Tưởng Hay Nhất', author: 'Phê Phim', views: 1_200_000, source: 'explore' as const },
    { id: 'good5', title: 'Glitter Bomb 5.0 vs Porch Pirates', author: 'Mark Rober', views: 45_000_000, source: 'explore' as const },
    { id: 'good6', title: 'Why Black Holes Could Delete The Universe', author: 'Kurzgesagt', views: 22_000_000, source: 'explore' as const },
    { id: 'good7', title: 'T1 vs Gen.G Worlds Highlights', author: 'LoL Esports', views: 4_500_000, source: 'explore' as const },
    { id: 'good8', title: 'Alan Walker - Faded (Live Orchestra)', author: 'Alan Walker', views: 30_000_000, source: 'explore' as const },
  ];

  const ranked = rankSmartHomeFeed(candidates, {
    profile: emptyProfile,
    subscribedChannelKeys: new Set(),
    watchedVideoIds: new Set(),
    limit: 10,
  });

  assert.ok(!ranked.some((v) => v.id === 'news1'), 'News bulletin must be filtered out for non-news users');
  assert.ok(!ranked.some((v) => v.id === 'spam1'), '24/7 prayer/junk live must be filtered out');

  // If THIS device explicitly searches/follows news, news is allowed
  let newsProfile = createEmptyInterestProfile();
  newsProfile = recordSearchIntent(newsProfile, 'thời sự vtv24 hôm nay', 1_700_000_000_000);
  assert.equal(doesProfilePreferNews(newsProfile), true);
  assert.equal(
    isLowValueOrNewsNoise({ title: 'Bản tin Thời sự 19h', author: 'VTV24' }, true),
    false
  );
});

test('per-device personalization strictly adapts to each device own watched topics without forcing unrelated creators', () => {
  const now = 1_700_000_000_000;

  // Device A watches Cooking & Baking
  let deviceA = createEmptyInterestProfile();
  deviceA = recordChannelInteraction(deviceA, {
    channelName: 'Nino Home Cooking',
    sampleTitles: ['Cách làm bánh tiramisu Ý mềm mịn', 'Công thức phở bò chuẩn vị Hà Nội'],
    weightDelta: 22,
    markAsVisited: true,
    nowMs: now,
  });
  deviceA = recordSearchIntent(deviceA, 'cách làm bánh tiramisu', now);

  // Device B watches TypeScript & AI Engineering
  let deviceB = createEmptyInterestProfile();
  deviceB = recordChannelInteraction(deviceB, {
    channelName: 'Fireship',
    sampleTitles: ['TypeScript 6 in 100 Seconds', 'Building AI Agents with React'],
    weightDelta: 22,
    markAsVisited: true,
    nowMs: now,
  });
  deviceB = recordSearchIntent(deviceB, 'typescript react architecture', now);

  const planA = buildSmartHomeFeedPlan(deviceA, [], [], 0, now);
  const planB = buildSmartHomeFeedPlan(deviceB, [], [], 0, now);

  assert.equal(planA.anchorChannelName, 'Nino Home Cooking');
  assert.equal(planB.anchorChannelName, 'Fireship');

  const queriesA = planA.buckets.map((b) => b.query.toLowerCase()).join(' | ');
  const queriesB = planB.buckets.map((b) => b.query.toLowerCase()).join(' | ');
  assert.ok(queriesA.includes('tiramisu') && queriesA.includes('nino home cooking'));
  assert.ok(queriesB.includes('typescript') && queriesB.includes('fireship'));
  assert.ok(!queriesA.includes('fireship') && !queriesB.includes('tiramisu'));

  const sharedPool = [
    { id: 'mrbeast', title: 'Last To Leave Circle Wins $500,000', author: 'MrBeast', views: 90_000_000, source: 'explore' as const },
    { id: 'cook1', title: 'Cách làm bánh tiramisu không cần lò nướng', author: 'Nino Home Cooking', views: 800_000, source: 'session' as const },
    { id: 'code1', title: 'TypeScript React Architecture Best Practices', author: 'Fireship', views: 900_000, source: 'session' as const },
  ];

  const feedA = rankSmartHomeFeed(sharedPool, {
    profile: deviceA,
    subscribedChannelKeys: new Set(),
    watchedVideoIds: new Set(),
    nowMs: now,
    limit: 5,
  });
  const feedB = rankSmartHomeFeed(sharedPool, {
    profile: deviceB,
    subscribedChannelKeys: new Set(),
    watchedVideoIds: new Set(),
    nowMs: now,
    limit: 5,
  });

  assert.equal(feedA[0].id, 'cook1', 'Device A must rank cooking video #1 over generic MrBeast explore');
  assert.equal(feedB[0].id, 'code1', 'Device B must rank coding video #1 over generic MrBeast explore');
});

test('Home icon refresh rotates to disjoint explore pools and promotes unseen videos via mergeRecentlyShownVideoIds', async () => {
  const { mergeRecentlyShownVideoIds } = await import('./youtubeRecommendationEngine');
  const emptyProfile = createEmptyInterestProfile();
  const now = 1_700_000_000_000;

  const plan1 = buildSmartHomeFeedPlan(emptyProfile, [], [], 0, now);
  const plan2 = buildSmartHomeFeedPlan(emptyProfile, [], [], 1, now);
  const plan3 = buildSmartHomeFeedPlan(emptyProfile, [], [], 2, now);

  const q1 = new Set(plan1.buckets.map((b) => b.query));
  const q2 = new Set(plan2.buckets.map((b) => b.query));
  const q3 = new Set(plan3.buckets.map((b) => b.query));

  for (const q of q2) {
    assert.ok(!q1.has(q), `Consecutive Home refresh should not repeat query: ${q}`);
  }
  for (const q of q3) {
    assert.ok(!q2.has(q) && !q1.has(q), `Third Home refresh should surface distinct pool: ${q}`);
  }

  // Rolling bounded history keeps newest batch first and caps size
  const rolling1 = mergeRecentlyShownVideoIds(new Set(), ['v1', 'v2', 'v3', 'v4'], 14);
  const rolling2 = mergeRecentlyShownVideoIds(
    rolling1,
    ['v5', 'v6', 'v7', 'v8', 'v9', 'v10', 'v11', 'v12', 'v13', 'v14', 'v15'],
    14
  );
  assert.equal(rolling2.size, 14);
  assert.ok(rolling2.has('v15'));
  assert.ok(rolling2.has('v1'));

  // Strong preferFresh demotion pushes previously shown batch below genuinely new videos
  const pool = [
    { id: 'old1', title: 'Old Hit 1', author: 'Creator A', views: 5_000_000, source: 'explore' as const },
    { id: 'old2', title: 'Old Hit 2', author: 'Creator B', views: 4_000_000, source: 'explore' as const },
    { id: 'new1', title: 'Brand New Video 1', author: 'Creator C', views: 900_000, source: 'explore' as const },
    { id: 'new2', title: 'Brand New Video 2', author: 'Creator D', views: 850_000, source: 'explore' as const },
    { id: 'new3', title: 'Brand New Video 3', author: 'Creator E', views: 700_000, source: 'explore' as const },
    { id: 'new4', title: 'Brand New Video 4', author: 'Creator F', views: 650_000, source: 'explore' as const },
  ];

  const refreshed = rankSmartHomeFeed(pool, {
    profile: emptyProfile,
    subscribedChannelKeys: new Set(),
    watchedVideoIds: new Set(),
    recentlyShownIds: new Set(['old1', 'old2']),
    preferFresh: true,
    refreshSeed: 2,
    nowMs: now,
    limit: 6,
  });

  const top4Ids = refreshed.slice(0, 4).map((v) => v.id);
  assert.ok(!top4Ids.includes('old1') && !top4Ids.includes('old2'), 'Top 4 after Home icon click must prioritize unseen videos');
});
