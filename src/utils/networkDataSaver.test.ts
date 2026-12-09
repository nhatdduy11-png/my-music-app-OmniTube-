import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DATA_SAVER_SETTINGS,
  detectBrowserNetworkProfile,
  resolveEffectivePlaybackPolicy,
  shouldPromptHighResOnCellular,
} from './networkDataSaver';

test('detectBrowserNetworkProfile identifies cellular 4G/5G, Wi-Fi, OS saveData, and manual overrides', () => {
  const cellular = detectBrowserNetworkProfile({ type: 'cellular', effectiveType: '4g' }, 'auto');
  assert.equal(cellular.effectiveProfile, 'cellular');
  assert.match(cellular.labelVi, /4G/i);

  const wifi = detectBrowserNetworkProfile({ type: 'wifi', effectiveType: '4g' }, 'auto');
  assert.equal(wifi.effectiveProfile, 'wifi');
  assert.equal(wifi.labelVi, 'Wi-Fi');

  const osSaver = detectBrowserNetworkProfile({ effectiveType: '4g', saveData: true }, 'auto');
  assert.equal(osSaver.effectiveProfile, 'cellular');
  assert.equal(osSaver.osSaveData, true);

  const forcedCell = detectBrowserNetworkProfile({ type: 'wifi' }, 'cellular');
  assert.equal(forcedCell.effectiveProfile, 'cellular');

  const forcedWifi = detectBrowserNetworkProfile({ type: 'cellular' }, 'wifi');
  assert.equal(forcedWifi.effectiveProfile, 'wifi');
});

test('resolveEffectivePlaybackPolicy caps quality on 4G/5G when Data Saver is enabled and runs max on Wi-Fi', () => {
  const cellularNet = detectBrowserNetworkProfile({ type: 'cellular', effectiveType: '4g' }, 'auto');
  const wifiNet = detectBrowserNetworkProfile({ type: 'wifi', effectiveType: '4g' }, 'auto');

  // 4G/5G with Data Saver ON -> capped at 480p, light thumbnails, no heavy prefetch
  const cellPolicy = resolveEffectivePlaybackPolicy({
    settings: { ...DEFAULT_DATA_SAVER_SETTINGS, enabledOnCellular: true, cellularMaxQuality: '480' },
    detectedNetwork: cellularNet,
    userSelectedQuality: 'auto',
    maxVideoHeight: 2160,
  });
  assert.equal(cellPolicy.isDataSaverActive, true);
  assert.equal(cellPolicy.resolvedQualityId, '480');
  assert.equal(cellPolicy.preferredIframeQuality, 'large');
  assert.equal(cellPolicy.thumbnailTier, 'mq');
  assert.equal(cellPolicy.prefetchEnabled, false);

  // Wi-Fi -> Unlimited Max Quality (4K)
  const wifiPolicy = resolveEffectivePlaybackPolicy({
    settings: { ...DEFAULT_DATA_SAVER_SETTINGS, enabledOnCellular: true, cellularMaxQuality: '480' },
    detectedNetwork: wifiNet,
    userSelectedQuality: 'auto',
    maxVideoHeight: 2160,
  });
  assert.equal(wifiPolicy.isDataSaverActive, false);
  assert.equal(wifiPolicy.resolvedQualityId, 'auto');
  assert.equal(wifiPolicy.preferredIframeQuality, 'highres');
  assert.equal(wifiPolicy.thumbnailTier, 'hq');
  assert.equal(wifiPolicy.prefetchEnabled, true);
  assert.match(wifiPolicy.statusLabelVi, /Wi-Fi.*4K/);
});

test('resolveEffectivePlaybackPolicy respects manual per-video quality override and Data Saver OFF', () => {
  const cellularNet = detectBrowserNetworkProfile({ type: 'cellular', effectiveType: '4g' }, 'auto');

  // User explicitly chooses 1080p on a single video -> respected
  const manualPolicy = resolveEffectivePlaybackPolicy({
    settings: { ...DEFAULT_DATA_SAVER_SETTINGS, enabledOnCellular: true, cellularMaxQuality: '360' },
    detectedNetwork: cellularNet,
    userSelectedQuality: '1080',
    maxVideoHeight: 1080,
  });
  assert.equal(manualPolicy.isDataSaverActive, false);
  assert.equal(manualPolicy.preferredIframeQuality, 'hd1080');

  // Data Saver OFF on 4G/5G -> full quality allowed
  const unlimitedCell = resolveEffectivePlaybackPolicy({
    settings: { ...DEFAULT_DATA_SAVER_SETTINGS, enabledOnCellular: false, cellularMaxQuality: '480' },
    detectedNetwork: cellularNet,
    userSelectedQuality: 'auto',
    maxVideoHeight: 1440,
  });
  assert.equal(unlimitedCell.isDataSaverActive, false);
  assert.equal(unlimitedCell.preferredIframeQuality, 'hd1440');
});

test('shouldPromptHighResOnCellular asks confirmation for HD/4K on 4G/5G but never on Wi-Fi or low-res', () => {
  const cellularNet = detectBrowserNetworkProfile({ type: 'cellular', effectiveType: '4g' }, 'auto');
  const wifiNet = detectBrowserNetworkProfile({ type: 'wifi', effectiveType: '4g' }, 'auto');
  const settings = { ...DEFAULT_DATA_SAVER_SETTINGS, enabledOnCellular: true, cellularMaxQuality: '480' as const };

  // On Wi-Fi -> never asks
  assert.equal(
    shouldPromptHighResOnCellular({ targetQualityId: '2160', detectedNetwork: wifiNet, settings }),
    false
  );
  assert.equal(
    shouldPromptHighResOnCellular({ targetQualityId: '1080', detectedNetwork: wifiNet, settings }),
    false
  );

  // On 4G/5G -> asks for 720p / 1080p / 2K / 4K, does NOT ask for 480p / 360p / auto
  assert.equal(
    shouldPromptHighResOnCellular({ targetQualityId: '1080', detectedNetwork: cellularNet, settings }),
    true
  );
  assert.equal(
    shouldPromptHighResOnCellular({ targetQualityId: '2160', detectedNetwork: cellularNet, settings }),
    true
  );
  assert.equal(
    shouldPromptHighResOnCellular({ targetQualityId: '480', detectedNetwork: cellularNet, settings }),
    false
  );
  assert.equal(
    shouldPromptHighResOnCellular({ targetQualityId: 'auto', detectedNetwork: cellularNet, settings }),
    false
  );
});
