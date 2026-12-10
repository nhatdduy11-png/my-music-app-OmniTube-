import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeLyricsQuery, normalizeLyricsTitle } from './lyricsProvider';

test('normalizes noisy song titles while preserving Vietnamese accents', () => {
  const title = normalizeLyricsTitle('Em Của Ngày Hôm Qua [LỜI VIỆT] (Official MV) feat. Sơn Tùng');
  assert.equal(title, 'Em Của Ngày Hôm Qua');
  assert.equal(normalizeLyricsQuery(title), 'em của ngày hôm qua');
});

test('keeps CJK lyrics search terms intact and strips remix tags', () => {
  assert.equal(
    normalizeLyricsTitle('周杰伦 - 晴天 (Remix)'),
    '周杰伦 晴天'
  );
});
