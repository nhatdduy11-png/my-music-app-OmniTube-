import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractSupportedResolutionsFromPlayerPayload,
  mapYouTubeQualityLevelsToHeights,
  buildAdaptiveQualityOptions,
  resolvePreferredQualitySelection,
  formatActiveQualityBadge,
} from './videoQualityLogic';

test('extractSupportedResolutionsFromPlayerPayload detects 4K HDR 60fps when genuinely present', () => {
  const payload = {
    streamingData: {
      adaptiveFormats: [
        { height: 2160, fps: 60, qualityLabel: '2160p60 HDR', mimeType: 'video/webm; codecs="vp9.2"' },
        { height: 1440, fps: 60, qualityLabel: '1440p60 HDR', mimeType: 'video/webm' },
        { height: 1080, fps: 60, qualityLabel: '1080p60', mimeType: 'video/mp4' },
        { height: 720, fps: 30, qualityLabel: '720p', mimeType: 'video/mp4' },
        { mimeType: 'audio/mp4; codecs="mp4a.40.2"' },
      ],
    },
  };
  const caps = extractSupportedResolutionsFromPlayerPayload(payload);
  assert.deepEqual(caps.heights, [2160, 1440, 1080, 720]);
  assert.equal(caps.maxHeight, 2160);
  assert.equal(caps.maxFps, 60);
  assert.equal(caps.isHdr, true);
});

test('Full HD upload NEVER shows 4K or 2K and upgrades 1080p with 32-bit mastering', () => {
  const fhdPayload = {
    streamingData: {
      adaptiveFormats: [
        { height: 1080, fps: 30, qualityLabel: '1080p', mimeType: 'video/mp4' },
        { height: 720, fps: 30, qualityLabel: '720p', mimeType: 'video/mp4' },
        { height: 480, fps: 30, qualityLabel: '480p', mimeType: 'video/mp4' },
        { height: 360, fps: 30, qualityLabel: '360p', mimeType: 'video/mp4' },
      ],
    },
  };
  const caps = extractSupportedResolutionsFromPlayerPayload(fhdPayload);
  const built = buildAdaptiveQualityOptions({
    backendHeights: caps.heights,
    maxFps: caps.maxFps,
    isHdr: caps.isHdr,
    isVi: true,
    bitDepth32Enabled: true,
  });

  assert.equal(built.has4K, false);
  assert.equal(built.has2K, false);
  assert.equal(built.maxHeight, 1080);
  assert.equal(built.options.some((o) => o.id === '2160'), false);
  assert.equal(built.options.some((o) => o.id === '1440'), false);
  const fhdOpt = built.options.find((o) => o.id === '1080');
  assert.ok(fhdOpt);
  assert.equal(fhdOpt.bitDepthLabel, '32-bit');
  assert.equal(formatActiveQualityBadge('auto', built.maxHeight, true), 'FHD · 32-bit');
});

test('2K upload shows 2K and 1080p but NEVER fabricates 4K', () => {
  const built = buildAdaptiveQualityOptions({
    iframeLevels: ['hd1440', 'hd1080', 'hd720', 'large', 'medium'],
    isVi: true,
    bitDepth32Enabled: true,
  });

  assert.equal(built.has4K, false);
  assert.equal(built.has2K, true);
  assert.equal(built.maxHeight, 1440);
  assert.equal(built.options.some((o) => o.id === '2160'), false);
  assert.equal(built.options.some((o) => o.id === '1440'), true);
  assert.equal(formatActiveQualityBadge('1440', built.maxHeight, true), '2K · 32-bit');
});

test('mapYouTubeQualityLevelsToHeights maps highres/hd2160/hd1440/hd1080 accurately', () => {
  assert.deepEqual(
    mapYouTubeQualityLevelsToHeights(['highres', 'hd1440', 'hd1080', 'hd720', 'large', 'medium']),
    [2160, 1440, 1080, 720, 480, 360]
  );
});

test('resolvePreferredQualitySelection safely falls back to auto when switching from 4K to Full HD video', () => {
  const fhdOptions = buildAdaptiveQualityOptions({
    backendHeights: [1080, 720, 480, 360],
    isVi: true,
  }).options;

  assert.equal(resolvePreferredQualitySelection('2160', fhdOptions), 'auto');
  assert.equal(resolvePreferredQualitySelection('1440', fhdOptions), 'auto');
  assert.equal(resolvePreferredQualitySelection('1080', fhdOptions), '1080');
  assert.equal(resolvePreferredQualitySelection('720', fhdOptions), '720');
});
