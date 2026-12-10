import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_LYRICS_PROVIDERS,
  loadLyricsProviders,
  normalizeLyricsQuery,
  normalizeLyricsTitle,
} from './lyricsProvider';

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

test('loads a validated provider order and appends providers omitted from saved settings', () => {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () =>
        JSON.stringify([
          { id: 'simpmusic', enabled: false },
          { id: 'youlyplus', enabled: true },
          { id: 'unknown', enabled: true },
          null,
        ]),
    },
  });

  try {
    const providers = loadLyricsProviders();
    assert.deepEqual(
      providers.slice(0, 2).map(({ id, enabled }) => ({ id, enabled })),
      [
        { id: 'simpmusic', enabled: false },
        { id: 'youlyplus', enabled: true },
      ]
    );
    assert.equal(providers.length, DEFAULT_LYRICS_PROVIDERS.length);
    assert.equal(new Set(providers.map(({ id }) => id)).size, providers.length);
  } finally {
    if (previousStorage) {
      Object.defineProperty(globalThis, 'localStorage', previousStorage);
    } else {
      Reflect.deleteProperty(globalThis, 'localStorage');
    }
  }
});

test('falls back safely when provider settings are malformed or storage is unavailable', () => {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => '{not json' },
  });

  try {
    assert.deepEqual(loadLyricsProviders(), DEFAULT_LYRICS_PROVIDERS);
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: () => {
          throw new Error('Storage unavailable');
        },
      },
    });
    assert.deepEqual(loadLyricsProviders(), DEFAULT_LYRICS_PROVIDERS);
  } finally {
    if (previousStorage) {
      Object.defineProperty(globalThis, 'localStorage', previousStorage);
    } else {
      Reflect.deleteProperty(globalThis, 'localStorage');
    }
  }
});
