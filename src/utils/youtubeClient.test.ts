import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { getYouTubeAudioStreamUrl, searchYouTube, searchYouTubeMusic } from './youtubeClient';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('YouTube search uses absolute HTTPS InnerTube requests and parses videos', async () => {
  const requestedUrls: string[] = [];
  globalThis.fetch = async (input, init) => {
    requestedUrls.push(String(input));
    assert.equal(init?.method, 'POST');
    return {
      ok: true,
      json: async () => ({
        contents: {
          videoRenderer: {
            videoId: 'abcdefghijk',
            title: { simpleText: 'Direct result' },
            ownerText: { runs: [{ text: 'Creator' }] },
            lengthText: { simpleText: '3:12' },
          },
        },
      }),
    } as Response;
  };

  const result = await searchYouTube('direct client', { type: 'video' });

  assert.equal(result.items[0]?.id, 'abcdefghijk');
  assert.ok(requestedUrls.length > 0);
  assert.ok(requestedUrls.every((url) => url.startsWith('https://www.youtube.com/youtubei/v1/')));
});

test('YouTube search falls back to Piped when InnerTube fails', async () => {
  const requestedUrls: string[] = [];
  globalThis.fetch = async (input) => {
    const url = String(input);
    requestedUrls.push(url);
    if (url.startsWith('https://www.youtube.com/')) {
      return { ok: false, status: 503 } as Response;
    }
    return {
      ok: true,
      json: async () => ({
        items: [
          {
            type: 'stream',
            url: '/watch?v=abcdefghijk',
            title: 'Piped result',
            uploaderName: 'Creator',
            duration: 192,
          },
        ],
      }),
    } as Response;
  };

  const result = await searchYouTube('fallback', { type: 'video' });

  assert.equal(result.items[0]?.id, 'abcdefghijk');
  assert.ok(requestedUrls.some((url) => url.startsWith('https://api.piped.private.coffee/')));
  assert.ok(requestedUrls.every((url) => url.startsWith('https://')));
});

test('YouTube Music search calls WEB_REMIX directly and parses tracks', async () => {
  let requestedUrl = '';
  globalThis.fetch = async (input) => {
    requestedUrl = String(input);
    return {
      ok: true,
      json: async () => ({
        contents: {
          musicResponsiveListItemRenderer: {
            playlistItemData: { videoId: 'abcdefghijk' },
            flexColumns: [
              { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: 'Song' }] } } },
              { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: 'Artist' }] } } },
            ],
          },
        },
      }),
    } as Response;
  };

  const tracks = await searchYouTubeMusic('song');

  assert.ok(requestedUrl.startsWith('https://music.youtube.com/youtubei/v1/search'));
  assert.equal(tracks[0]?.title, 'Song');
  assert.equal(tracks[0]?.author, 'Artist');
});

test('audio stream resolution uses the absolute YouTube player endpoint', async () => {
  let requestedUrl = '';
  globalThis.fetch = async (input) => {
    requestedUrl = String(input);
    return {
      ok: true,
      json: async () => ({
        streamingData: {
          adaptiveFormats: [
            { mimeType: 'audio/webm; codecs="opus"', url: 'https://rr.example/audio' },
          ],
        },
      }),
    } as Response;
  };

  const url = await getYouTubeAudioStreamUrl('abcdefghijk');

  assert.ok(requestedUrl.startsWith('https://www.youtube.com/youtubei/v1/player'));
  assert.equal(url, 'https://rr.example/audio');
});
