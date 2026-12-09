export type AdaptiveResolutionId = 'auto' | '2160' | '1440' | '1080' | '720' | '480' | '360';

export interface VideoResolutionCapabilities {
  heights: number[];
  maxHeight: number;
  maxFps: number;
  isHdr: boolean;
}

export interface AdaptiveQualityOption {
  id: AdaptiveResolutionId;
  height: number;
  ytApiLevel: string;
  label: string;
  shortBadge: string;
  detailLabel: string;
  bitDepthLabel: string;
  fpsBadge?: string;
  isHdr?: boolean;
}

const STANDARD_HEIGHT_TIERS = [2160, 1440, 1080, 720, 480, 360] as const;

const YT_LEVEL_TO_HEIGHT: Record<string, number> = {
  highres: 2160,
  hd2160: 2160,
  hd1440: 1440,
  hd1080: 1080,
  hd720: 720,
  large: 480,
  medium: 360,
};

const HEIGHT_TO_YT_LEVEL: Record<number, string> = {
  2160: 'hd2160',
  1440: 'hd1440',
  1080: 'hd1080',
  720: 'hd720',
  480: 'large',
  360: 'medium',
};

export function normalizeHeightToStandardTier(rawHeight: number): number {
  if (!Number.isFinite(rawHeight) || rawHeight <= 0) return 0;
  if (rawHeight >= 2000) return 2160;
  if (rawHeight >= 1350) return 1440;
  if (rawHeight >= 1000) return 1080;
  if (rawHeight >= 680) return 720;
  if (rawHeight >= 440) return 480;
  if (rawHeight >= 300) return 360;
  return 0;
}

/**
 * Extracts real supported video resolutions (4K 2160p, 2K 1440p, 1080p Full HD, 720p, 480p, 360p),
 * max FPS, and HDR support from a YouTube InnerTube `/youtubei/v1/player` payload.
 * Never fabricates 4K or 2K if those heights do not exist in the video's formats.
 */
export function extractSupportedResolutionsFromPlayerPayload(
  playerPayload: any
): VideoResolutionCapabilities {
  const heightSet = new Set<number>();
  let maxFps = 30;
  let isHdr = false;

  const sd = playerPayload?.streamingData;
  const allFormats: any[] = [
    ...(Array.isArray(sd?.adaptiveFormats) ? sd.adaptiveFormats : []),
    ...(Array.isArray(sd?.formats) ? sd.formats : []),
  ];

  for (const fmt of allFormats) {
    if (!fmt || typeof fmt !== 'object') continue;
    const mime = String(fmt.mimeType || '').toLowerCase();
    // Skip audio-only formats
    if (mime.startsWith('audio/') && !fmt.height && !fmt.qualityLabel) continue;

    let h = Number(fmt.height) || 0;
    const qLabel = String(fmt.qualityLabel || '').toLowerCase();
    if (!h && qLabel) {
      const m = qLabel.match(/(\d{3,4})p/);
      if (m) h = Number(m[1]);
    }

    const tier = normalizeHeightToStandardTier(h);
    if (tier > 0) {
      heightSet.add(tier);
    }

    const fps = Number(fmt.fps) || 0;
    if (fps > maxFps) maxFps = fps;
    if (qLabel.includes('60') && maxFps < 60) maxFps = 60;

    const transfer = String(fmt?.colorInfo?.transferCharacteristics || '').toUpperCase();
    if (
      qLabel.includes('hdr') ||
      transfer.includes('SMPTEST2084') ||
      transfer.includes('ARIB_STD_B67') ||
      transfer.includes('BT2020_10')
    ) {
      isHdr = true;
    }
  }

  const heights = Array.from(heightSet).sort((a, b) => b - a);
  return {
    heights,
    maxHeight: heights[0] || 0,
    maxFps: maxFps >= 50 ? 60 : 30,
    isHdr,
  };
}

/**
 * Maps YouTube IFrame API `player.getAvailableQualityLevels()` strings to standard pixel heights.
 */
export function mapYouTubeQualityLevelsToHeights(levels: readonly string[]): number[] {
  if (!Array.isArray(levels)) return [];
  const set = new Set<number>();
  for (const lvl of levels) {
    const mapped = YT_LEVEL_TO_HEIGHT[String(lvl || '').toLowerCase().trim()];
    if (mapped) set.add(mapped);
  }
  return Array.from(set).sort((a, b) => b - a);
}

/**
 * Builds the adaptive quality menu strictly from the video's REAL supported resolutions.
 * - Shows 4K (2160p) ONLY if the video actually supports 2160p.
 * - Shows 2K (1440p) ONLY if the video actually supports 1440p.
 * - For standard Full HD uploads, caps strictly at 1080p Full HD with 32-bit mastering!
 */
export function buildAdaptiveQualityOptions(params: {
  backendHeights?: readonly number[];
  iframeLevels?: readonly string[];
  maxFps?: number;
  isHdr?: boolean;
  isVi: boolean;
  bitDepth32Enabled?: boolean;
}): {
  options: AdaptiveQualityOption[];
  maxHeight: number;
  has4K: boolean;
  has2K: boolean;
} {
  const {
    backendHeights = [],
    iframeLevels = [],
    maxFps = 30,
    isHdr = false,
    isVi,
    bitDepth32Enabled = true,
  } = params;

  const detectedSet = new Set<number>();
  for (const h of backendHeights) {
    const tier = normalizeHeightToStandardTier(h);
    if (tier > 0) detectedSet.add(tier);
  }
  for (const h of mapYouTubeQualityLevelsToHeights(iframeLevels)) {
    detectedSet.add(h);
  }

  // If neither backend nor iframe reported levels yet, default strictly to standard Full HD (1080p max)
  // — NEVER fabricate 4K or 2K on unknown/Full HD videos.
  const effectiveHeights: number[] =
    detectedSet.size > 0
      ? STANDARD_HEIGHT_TIERS.filter((t) => detectedSet.has(t))
      : [1080, 720, 480, 360];

  const maxHeight = effectiveHeights[0] || 1080;
  const has4K = effectiveHeights.includes(2160);
  const has2K = effectiveHeights.includes(1440);
  const fpsSuffix = maxFps >= 50 ? '60' : '';
  const bitTag = bitDepth32Enabled ? '32-bit' : 'Standard';

  const autoMaxLabel =
    maxHeight >= 2160
      ? '4K'
      : maxHeight >= 1440
      ? '2K'
      : maxHeight >= 1080
      ? 'Full HD'
      : `${maxHeight}p`;

  const options: AdaptiveQualityOption[] = [
    {
      id: 'auto',
      height: maxHeight,
      ytApiLevel: 'default',
      label: isVi ? `Tự động (${autoMaxLabel})` : `Auto (${autoMaxLabel})`,
      shortBadge: maxHeight >= 2160 ? '4K' : maxHeight >= 1440 ? '2K' : maxHeight >= 1080 ? 'FHD' : `${maxHeight}p`,
      detailLabel: bitDepth32Enabled
        ? isVi
          ? `Tối ưu tối đa ${autoMaxLabel} · Nâng cấp dải màu 32-bit`
          : `Adaptive up to ${autoMaxLabel} · 32-bit Deep Color`
        : isVi
        ? `Tự động theo mạng (tối đa ${autoMaxLabel})`
        : `Adaptive network (up to ${autoMaxLabel})`,
      bitDepthLabel: bitTag,
      fpsBadge: fpsSuffix ? `${fpsSuffix}fps` : undefined,
      isHdr: isHdr && maxHeight >= 1080,
    },
  ];

  for (const h of effectiveHeights) {
    const id = String(h) as AdaptiveResolutionId;
    const ytApiLevel = HEIGHT_TO_YT_LEVEL[h] || 'hd1080';
    const showFps = h >= 720 && Boolean(fpsSuffix);
    const showHdr = isHdr && h >= 1080;

    let label = `${h}p`;
    let shortBadge = `${h}p`;
    let detailLabel = '';

    if (h === 2160) {
      label = `2160p${showFps ? '60' : ''} 4K${showHdr ? ' HDR' : ''}`;
      shortBadge = '4K';
      detailLabel = bitDepth32Enabled
        ? isVi
          ? '3840×2160 Ultra HD · 32-bit Deep Color'
          : '3840×2160 Ultra HD · 32-bit Deep Color'
        : '3840×2160 Ultra HD';
    } else if (h === 1440) {
      label = `1440p${showFps ? '60' : ''} 2K${showHdr ? ' HDR' : ''}`;
      shortBadge = '2K';
      detailLabel = bitDepth32Enabled
        ? isVi
          ? '2560×1440 Quad HD · 32-bit Deep Color'
          : '2560×1440 Quad HD · 32-bit Deep Color'
        : '2560×1440 Quad HD';
    } else if (h === 1080) {
      label = `1080p${showFps ? '60' : ''} Full HD${showHdr ? ' HDR' : ''}`;
      shortBadge = 'FHD';
      detailLabel = bitDepth32Enabled
        ? isVi
          ? '1920×1080 Full HD · Nâng cấp màu 32-bit & Hi-Fi'
          : '1920×1080 Full HD · 32-bit Enhanced Mastering'
        : '1920×1080 Full HD';
    } else if (h === 720) {
      label = `720p${showFps ? '60' : ''} HD`;
      shortBadge = 'HD';
      detailLabel = bitDepth32Enabled ? '1280×720 HD · 32-bit' : '1280×720 HD';
    } else if (h === 480) {
      label = '480p';
      shortBadge = '480p';
      detailLabel = isVi ? '854×480 · Ổn định mạng di động' : '854×480 · Balanced streaming';
    } else {
      label = '360p';
      shortBadge = '360p';
      detailLabel = isVi ? '640×360 · Tiết kiệm dữ liệu' : '640×360 · Data saver';
    }

    options.push({
      id,
      height: h,
      ytApiLevel,
      label,
      shortBadge,
      detailLabel,
      bitDepthLabel: h >= 720 && bitDepth32Enabled ? '32-bit' : '',
      fpsBadge: showFps ? '60fps' : undefined,
      isHdr: showHdr,
    });
  }

  return { options, maxHeight, has4K, has2K };
}

/**
 * Ensures the active quality selection is always valid for the current video.
 * E.g. if user chose 4K on a 4K video and then plays a Full HD video, automatically falls back to 'auto'.
 */
export function resolvePreferredQualitySelection(
  currentSelection: AdaptiveResolutionId,
  options: readonly AdaptiveQualityOption[]
): AdaptiveResolutionId {
  if (currentSelection === 'auto') return 'auto';
  const exists = options.some((opt) => opt.id === currentSelection);
  return exists ? currentSelection : 'auto';
}

/**
 * Formats the compact sculpted glass pill badge displayed in the Watch bar.
 */
export function formatActiveQualityBadge(
  selectedId: AdaptiveResolutionId,
  maxHeight: number,
  bitDepth32Enabled: boolean
): string {
  const effectiveHeight =
    selectedId === 'auto' ? maxHeight || 1080 : Number(selectedId) || maxHeight || 1080;

  let resTag = 'FHD';
  if (effectiveHeight >= 2160) resTag = '4K';
  else if (effectiveHeight >= 1440) resTag = '2K';
  else if (effectiveHeight >= 1080) resTag = 'FHD';
  else if (effectiveHeight >= 720) resTag = 'HD';
  else resTag = `${effectiveHeight}p`;

  return bitDepth32Enabled && effectiveHeight >= 720 ? `${resTag} · 32-bit` : resTag;
}

export function resolutionIdToYouTubeApiLevel(id: AdaptiveResolutionId): string {
  if (id === 'auto') return 'default';
  const h = Number(id);
  return HEIGHT_TO_YT_LEVEL[h] || 'default';
}
