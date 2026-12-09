import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendYouTubeLocaleParams,
  buildVietnameseDubCategoryQueries,
  buildYouTubePlayerLocaleParams,
  detectVietnameseDubInfo,
  isForeignVietnameseDubCandidate,
  rankVietnameseDubVideos,
} from './youtubeVietnameseDubLogic';
import type { YTVideoResult } from './youtubeHiFiLogic';

function makeVideo(overrides: Partial<YTVideoResult> & { id: string; title: string; author: string }): YTVideoResult {
  return {
    id: overrides.id,
    title: overrides.title,
    author: overrides.author,
    authorHandle: overrides.authorHandle,
    authorAvatar: overrides.authorAvatar || '',
    cover: overrides.cover || `https://i.ytimg.com/vi/${overrides.id}/hqdefault.jpg`,
    duration: overrides.duration ?? 720,
    views: overrides.views ?? 1_500_000,
    viewText: overrides.viewText || '1,5 Tr lượt xem',
    uploadedDate: overrides.uploadedDate || '2 tuần trước',
    url: overrides.url || `https://www.youtube.com/watch?v=${overrides.id}`,
    isLive: overrides.isLive ?? false,
  };
}

test('detectVietnameseDubInfo identifies MrBeast Tiếng Việt and explicit Vietnamese dubbed foreign videos', () => {
  const mrBeastVi = detectVietnameseDubInfo({
    title: 'Tôi Đã Sống Sót 7 Ngày Ở Thành Phố Bị Bỏ Hoang!',
    author: 'MrBeast Tiếng Việt',
  });
  assert.ok(mrBeastVi);
  assert.equal(mrBeastVi.kind, 'explicit_dub');
  assert.equal(mrBeastVi.labelVi, 'Lồng tiếng VI');

  const docVi = detectVietnameseDubInfo({
    title: 'Khám Phá Bí Ẩn Hố Đen Vũ Trụ - National Geographic Thuyết Minh Tiếng Việt',
    author: 'Khoa Học Vũ Trụ TV',
  });
  assert.ok(docVi);
  assert.equal(docVi.kind, 'explicit_dub');
  assert.equal(docVi.labelVi, 'Thuyết minh VI');
});

test('detectVietnameseDubInfo identifies official Multi-Language Audio international channels like MrBeast and Mark Rober', () => {
  const mrBeastMain = detectVietnameseDubInfo({
    title: '$1 vs $1,000,000 Hotel Room!',
    author: 'MrBeast',
    authorHandle: '@MrBeast',
  });
  assert.ok(mrBeastMain);
  assert.equal(mrBeastMain.kind, 'official_mla');
  assert.equal(mrBeastMain.labelVi, 'Thuyết minh VI');
  assert.equal(mrBeastMain.creatorMatch, 'MrBeast');

  const markRober = detectVietnameseDubInfo({
    title: 'Glitter Bomb 5.0 vs Porch Pirates',
    author: 'Mark Rober',
  });
  assert.ok(markRober);
  assert.equal(markRober.kind, 'official_mla');

  const regularLocal = detectVietnameseDubInfo({
    title: 'Vlog Ăn Phở Bò Hà Nội Buổi Sáng',
    author: 'Ẩm Thực Phố Cổ',
  });
  assert.equal(regularLocal, null);
  assert.equal(isForeignVietnameseDubCandidate({ title: 'Vlog Ăn Phở Bò', author: 'Ẩm Thực Phố Cổ' }), false);
});

test('buildVietnameseDubCategoryQueries returns MrBeast + diverse foreign dubbed buckets and rotates across seeds', () => {
  const s0 = buildVietnameseDubCategoryQueries(0, 4);
  const s1 = buildVietnameseDubCategoryQueries(1, 4);
  const s2 = buildVietnameseDubCategoryQueries(2, 4);

  assert.equal(s0.length, 4);
  assert.ok(s0.some((b) => /mrbeast/i.test(b.query)), 'Seed 0 must include MrBeast Vietnamese dub query');
  assert.ok(s1.some((b) => /mrbeast/i.test(b.query)), 'Seed 1 must include MrBeast query');
  assert.ok(s2.some((b) => /mrbeast/i.test(b.query)), 'Seed 2 must include MrBeast query');

  const q0 = s0.map((b) => b.query).join('|');
  const q1 = s1.map((b) => b.query).join('|');
  assert.notEqual(q0, q1, 'Refresh seeds should rotate query sets');
});

test('rankVietnameseDubVideos filters news/shorts, prioritizes VN dubbed foreign videos, and enforces creator diversity', () => {
  const candidates: YTVideoResult[] = [
    makeVideo({ id: 'news1', title: 'Bản tin Thời sự 19h hôm nay', author: 'VTV24', views: 5_000_000 }),
    makeVideo({ id: 'short1', title: 'MrBeast Tiếng Việt short clip', author: 'MrBeast Tiếng Việt', duration: 35, views: 9_000_000 }),
    makeVideo({ id: 'mb1', title: '100 Người Trong Vòng Tròn Thắng 500.000$ - MrBeast Tiếng Việt', author: 'MrBeast Tiếng Việt', views: 12_000_000 }),
    makeVideo({ id: 'mb2', title: 'Sống Sót 7 Ngày Trên Biển - MrBeast Tiếng Việt', author: 'MrBeast Tiếng Việt', views: 11_000_000 }),
    makeVideo({ id: 'mb3', title: 'Thử Thách $1 vs $100,000 - MrBeast Tiếng Việt', author: 'MrBeast Tiếng Việt', views: 10_000_000 }),
    makeVideo({ id: 'mr1', title: 'Glitter Bomb 6.0 - Mark Rober Lồng Tiếng Việt', author: 'Mark Rober', views: 8_000_000 }),
    makeVideo({ id: 'doc1', title: 'Hành Tinh Trái Đất BBC Earth Thuyết Minh Tiếng Việt 4K', author: 'Thế Giới Hoang Dã', views: 2_500_000 }),
    makeVideo({ id: 'plain1', title: 'Random unlabelled video', author: 'Some Channel', views: 100_000 }),
  ];

  const ranked = rankVietnameseDubVideos(candidates, { limit: 6, maxPerChannel: 3 });

  assert.ok(!ranked.some((v) => v.id === 'news1'), 'News broadcast must be excluded');
  assert.ok(!ranked.some((v) => v.id === 'short1'), 'Sub-65s Shorts clip must be excluded');

  // Top 4 should contain diverse creators (max 2 from MrBeast Tiếng Việt in top slots)
  const top4 = ranked.slice(0, 4);
  const mrBeastCountInTop4 = top4.filter((v) => v.author === 'MrBeast Tiếng Việt').length;
  assert.ok(mrBeastCountInTop4 <= 2, `Expected at most 2 MrBeast videos in top 4, got ${mrBeastCountInTop4}`);
  assert.ok(top4.some((v) => v.id === 'mr1'), 'Mark Rober VN dub should rank in top 4');
  assert.ok(top4.some((v) => v.id === 'doc1'), 'BBC Earth VN voiceover documentary should rank in top 4');
  assert.equal(ranked[ranked.length - 1].id, 'plain1', 'Non-dubbed generic video should rank last');
});

test('buildYouTubePlayerLocaleParams and appendYouTubeLocaleParams attach hl=vi and cc_lang_pref=vi', () => {
  assert.deepEqual(buildYouTubePlayerLocaleParams('vi'), { hl: 'vi', cc_lang_pref: 'vi' });
  assert.deepEqual(buildYouTubePlayerLocaleParams('en'), { hl: 'en', cc_lang_pref: 'en' });

  const url = appendYouTubeLocaleParams(
    'https://www.youtube.com/embed/0e3GPea1Tyg?autoplay=1&controls=1&rel=0',
    'vi'
  );
  const parsed = new URL(url);
  assert.equal(parsed.searchParams.get('hl'), 'vi');
  assert.equal(parsed.searchParams.get('cc_lang_pref'), 'vi');
  assert.equal(parsed.searchParams.get('autoplay'), '1');
});
