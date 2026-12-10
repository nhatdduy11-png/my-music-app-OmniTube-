import type { AdaptiveResolutionId } from './videoQualityLogic';

export type NetworkProfile = 'wifi' | 'cellular' | 'unknown';
export type NetworkDetectionMode = 'auto' | 'wifi' | 'cellular';
export type CellularCapResolution = '360' | '480' | '720';

export interface DataSaverSettings {
  enabledOnCellular: boolean;
  cellularMaxQuality: CellularCapResolution;
  networkOverride: NetworkDetectionMode;
  wifiUnlimitedMax: boolean;
}

export interface BrowserNetworkConnection {
  type?: string;
  effectiveType?: string;
  saveData?: boolean;
  downlink?: number;
}

export interface DetectedNetworkInfo {
  profile: NetworkProfile;
  effectiveProfile: 'wifi' | 'cellular';
  labelVi: string;
  labelEn: string;
  detailVi: string;
  detailEn: string;
  osSaveData: boolean;
}

export interface EffectivePlaybackPolicy {
  effectiveProfile: 'wifi' | 'cellular';
  isDataSaverActive: boolean;
  resolvedQualityId: AdaptiveResolutionId;
  preferredIframeQuality: string;
  thumbnailTier: 'mq' | 'hq';
  prefetchEnabled: boolean;
  statusLabelVi: string;
  statusLabelEn: string;
}

export const DATA_SAVER_STORAGE_KEY = 'omnitube_data_saver_v1';
export const BIT_DEPTH_32_STORAGE_KEY = 'omnitube_32bit_master_v1';

export const DEFAULT_DATA_SAVER_SETTINGS: DataSaverSettings = {
  enabledOnCellular: true,
  cellularMaxQuality: '480',
  networkOverride: 'auto',
  wifiUnlimitedMax: true,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

export function detectBrowserNetworkProfile(
  conn?: BrowserNetworkConnection | null,
  override: NetworkDetectionMode = 'auto'
): DetectedNetworkInfo {
  const osSaveData = Boolean(conn?.saveData);

  if (override === 'cellular') {
    return {
      profile: 'cellular',
      effectiveProfile: 'cellular',
      labelVi: '4G / 5G',
      labelEn: '4G / 5G Cellular',
      detailVi: 'Đang chọn chế độ mạng di động 4G/5G',
      detailEn: 'Manual 4G/5G cellular mode active',
      osSaveData,
    };
  }

  if (override === 'wifi') {
    return {
      profile: 'wifi',
      effectiveProfile: 'wifi',
      labelVi: 'Wi-Fi',
      labelEn: 'Wi-Fi',
      detailVi: 'Đang chọn chế độ Wi-Fi không giới hạn',
      detailEn: 'Manual Wi-Fi unlimited mode active',
      osSaveData,
    };
  }

  const rawType = (conn?.type || '').toLowerCase();
  const effType = (conn?.effectiveType || '').toLowerCase();

  if (rawType === 'cellular' || rawType === 'wimax' || rawType === 'bluetooth') {
    const genTag = effType ? effType.toUpperCase() : '4G/5G';
    return {
      profile: 'cellular',
      effectiveProfile: 'cellular',
      labelVi: `Di động (${genTag})`,
      labelEn: `Cellular (${genTag})`,
      detailVi: 'Tự động phát hiện kết nối dữ liệu di động',
      detailEn: 'Auto-detected mobile cellular connection',
      osSaveData,
    };
  }

  if (rawType === 'wifi' || rawType === 'ethernet') {
    return {
      profile: 'wifi',
      effectiveProfile: 'wifi',
      labelVi: rawType === 'ethernet' ? 'Mạng dây' : 'Wi-Fi',
      labelEn: rawType === 'ethernet' ? 'Ethernet' : 'Wi-Fi',
      detailVi: 'Kết nối băng thông rộng — phát chất lượng tối đa',
      detailEn: 'Broadband connection — unlimited max quality',
      osSaveData,
    };
  }

  // Fallback when browser omits `connection.type` (e.g. desktop Chrome or iOS Safari):
  // If OS Data Saver is enabled or effectiveType is slow 2G/3G, treat as cellular; otherwise Wi-Fi max.
  if (osSaveData || effType === 'slow-2g' || effType === '2g' || effType === '3g') {
    const tag = osSaveData ? 'Tiết kiệm OS' : effType.toUpperCase();
    return {
      profile: 'cellular',
      effectiveProfile: 'cellular',
      labelVi: `4G / 5G (${tag})`,
      labelEn: `Cellular (${tag})`,
      detailVi: 'Phát hiện mạng di động hoặc chế độ tiết kiệm từ hệ thống',
      detailEn: 'Detected low-bandwidth or OS Save-Data signal',
      osSaveData,
    };
  }

  return {
    profile: 'unknown',
    effectiveProfile: 'wifi',
    labelVi: 'Wi-Fi',
    labelEn: 'Wi-Fi',
    detailVi: 'Mạng ổn định — tự động phát chất lượng tối đa',
    detailEn: 'Fast connection — streaming at maximum quality',
    osSaveData,
  };
}

export function mapResolutionToIframeQuality(
  resId: AdaptiveResolutionId,
  maxVideoHeight: number
): string {
  const effectiveHeight =
    resId === 'auto' ? maxVideoHeight : Math.min(Number(resId) || 1080, maxVideoHeight);

  if (effectiveHeight >= 2160) return 'highres';
  if (effectiveHeight >= 1440) return 'hd1440';
  if (effectiveHeight >= 1080) return 'hd1080';
  if (effectiveHeight >= 720) return 'hd720';
  if (effectiveHeight >= 480) return 'large';
  if (effectiveHeight >= 360) return 'medium';
  return 'small';
}

export function resolveEffectivePlaybackPolicy(params: {
  settings: DataSaverSettings;
  detectedNetwork: DetectedNetworkInfo;
  userSelectedQuality: AdaptiveResolutionId;
  maxVideoHeight: number;
}): EffectivePlaybackPolicy {
  const { settings, detectedNetwork, userSelectedQuality, maxVideoHeight } = params;
  const safeMaxHeight = Math.max(360, maxVideoHeight || 1080);
  const effectiveProfile = detectedNetwork.effectiveProfile;

  // Explicit manual quality chosen on this video overrides Auto data-saver cap for that video
  if (userSelectedQuality !== 'auto') {
    const manualNum = Number(userSelectedQuality) || 1080;
    const clamped = Math.min(manualNum, safeMaxHeight);
    return {
      effectiveProfile,
      isDataSaverActive: false,
      resolvedQualityId: userSelectedQuality,
      preferredIframeQuality: mapResolutionToIframeQuality(userSelectedQuality, safeMaxHeight),
      thumbnailTier: effectiveProfile === 'cellular' && settings.enabledOnCellular ? 'mq' : 'hq',
      prefetchEnabled: !(effectiveProfile === 'cellular' && settings.enabledOnCellular),
      statusLabelVi: `Thủ công · ${clamped >= 2160 ? '4K' : clamped >= 1440 ? '2K' : `${clamped}p`}`,
      statusLabelEn: `Manual · ${clamped >= 2160 ? '4K' : clamped >= 1440 ? '2K' : `${clamped}p`}`,
    };
  }

  // Cellular + Data Saver ON -> Cap resolution to save 4G/5G mobile data
  if (effectiveProfile === 'cellular' && settings.enabledOnCellular) {
    const capNum = Number(settings.cellularMaxQuality) || 480;
    const effectiveCap = Math.min(capNum, safeMaxHeight);
    const resolvedId = String(effectiveCap) as AdaptiveResolutionId;
    return {
      effectiveProfile: 'cellular',
      isDataSaverActive: true,
      resolvedQualityId: resolvedId,
      preferredIframeQuality: mapResolutionToIframeQuality(resolvedId, safeMaxHeight),
      thumbnailTier: 'mq',
      prefetchEnabled: false,
      statusLabelVi: `4G/5G · Tiết kiệm ${effectiveCap}p`,
      statusLabelEn: `4G/5G · Data Saver ${effectiveCap}p`,
    };
  }

  // Wi-Fi (or Data Saver OFF) -> Unlimited max native quality ("tẹt ga")
  const maxTag =
    safeMaxHeight >= 2160
      ? '4K'
      : safeMaxHeight >= 1440
      ? '2K'
      : safeMaxHeight >= 1080
      ? 'FHD'
      : `${safeMaxHeight}p`;

  return {
    effectiveProfile,
    isDataSaverActive: false,
    resolvedQualityId: 'auto',
    preferredIframeQuality: mapResolutionToIframeQuality('auto', safeMaxHeight),
    thumbnailTier: 'hq',
    prefetchEnabled: true,
    statusLabelVi:
      effectiveProfile === 'wifi'
        ? `Wi-Fi · Tối đa (${maxTag})`
        : `4G/5G · Tối đa (${maxTag})`,
    statusLabelEn:
      effectiveProfile === 'wifi'
        ? `Wi-Fi · Max (${maxTag})`
        : `4G/5G · Max (${maxTag})`,
  };
}

/**
 * Determines whether selecting a resolution on the Watch screen should prompt
 * the user to confirm extra mobile data usage.
 * - On Wi-Fi: NEVER prompts (works normally).
 * - On 4G / 5G cellular: prompts when user picks any resolution higher than
 *   the Data Saver cap (or >= 720p when cellular data is active).
 */
export function shouldPromptHighResOnCellular(params: {
  targetQualityId: AdaptiveResolutionId;
  detectedNetwork: DetectedNetworkInfo;
  settings: DataSaverSettings;
}): boolean {
  const { targetQualityId, detectedNetwork, settings } = params;
  if (detectedNetwork.effectiveProfile !== 'cellular') return false;
  if (targetQualityId === 'auto') return false;
  const targetHeight = Number(targetQualityId) || 0;
  if (targetHeight <= 0) return false;
  const capHeight = settings.enabledOnCellular
    ? Number(settings.cellularMaxQuality) || 480
    : 480;
  return targetHeight > capHeight;
}

export function loadDataSaverSettings(): DataSaverSettings {
  try {
    const raw = localStorage.getItem(DATA_SAVER_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_DATA_SAVER_SETTINGS };
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return { ...DEFAULT_DATA_SAVER_SETTINGS };
    const cap = parsed.cellularMaxQuality;
    const override = parsed.networkOverride;
    return {
      enabledOnCellular:
        typeof parsed.enabledOnCellular === 'boolean'
          ? parsed.enabledOnCellular
          : DEFAULT_DATA_SAVER_SETTINGS.enabledOnCellular,
      cellularMaxQuality: cap === '360' || cap === '480' || cap === '720' ? cap : '480',
      networkOverride:
        override === 'auto' || override === 'wifi' || override === 'cellular'
          ? override
          : 'auto',
      wifiUnlimitedMax:
        typeof parsed.wifiUnlimitedMax === 'boolean'
          ? parsed.wifiUnlimitedMax
          : true,
    };
  } catch {
    return { ...DEFAULT_DATA_SAVER_SETTINGS };
  }
}

export function saveDataSaverSettings(settings: DataSaverSettings): void {
  try {
    localStorage.setItem(DATA_SAVER_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function loadBitDepth32Setting(): boolean {
  try {
    const raw = localStorage.getItem(BIT_DEPTH_32_STORAGE_KEY);
    if (raw === null) return false;
    return raw === '1';
  } catch {
    return false;
  }
}

export function saveBitDepth32Setting(enabled: boolean): void {
  try {
    localStorage.setItem(BIT_DEPTH_32_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}
