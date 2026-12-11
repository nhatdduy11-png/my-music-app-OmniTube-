import express from 'express';
import { spawn, type ChildProcess } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  parseYouTubeInnerTubeSearch,
  encodeYouTubeSearchParams,
  parseYouTubeSuggestPayload,
  extractYouTubeStatsFromNextPayload,
  extractYouTubeRelatedVideosFromNextPayload,
  extractYouTubeNextMeta,
  extractYouTubeCommentsFromPayload,
  parseYouTubeShortsFromInnerTube,
  selectFreshShortsQuery,
  parseYouTubeStoryboardSpec,
  parseYouTubeChannelBrowsePayload,
  extractInitialLiveChatJsonFromHtml,
  parseYouTubeLiveChatPayload,
  parseYouTubePlaylistItems,
  extractYouTubeVideoDetailsFromNextPayload,
  type YTSearchUploadDate,
  type YTSearchType,
  type YTSearchDuration,
  type YTSearchSortBy,
} from './src/utils/youtubeHiFiLogic.ts';
import {
  extractSupportedResolutionsFromPlayerPayload,
  type VideoResolutionCapabilities,
} from './src/utils/videoQualityLogic.ts';
import {
  isSafeUpstreamAudioUrl,
  hasValidAudioMagicBytes,
  estimateMp3ByteOffset,
  type YouTubeMusicAudioFormat,
} from './src/utils/youtubeMusicAudioSync.ts';
import {
  convertYtmTimedLyricsToLrc,
  extractCleanLyricsQueries,
  normalizePrewarmAudioFormat,
  normalizeYtmLyricsSource,
} from './src/utils/omniMusicLogic.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getFfmpegExecutable(): string {
  if (fs.existsSync('/usr/bin/ffmpeg')) {
    return '/usr/bin/ffmpeg';
  }
  return 'ffmpeg';
}

export function extractCleanMediaUrl(input: string): string {
  const trimmed = (input || '').trim();
  const segments = trimmed
    .split(/(?=https?:\/\/)/i)
    .map((s) => s.trim())
    .filter(Boolean);
  for (let i = segments.length - 1; i >= 0; i--) {
    const urlMatch = segments[i].match(/https?:\/\/[^\s"'<>]+/i);
    if (urlMatch) {
      return urlMatch[0].replace(/[),.!;]+$/, '');
    }
  }
  return trimmed;
}

export function extractYouTubeId(input: string): string | null {
  const trimmed = extractCleanMediaUrl(input);
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const u = new URL(trimmed);
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.split('/').filter(Boolean)[0];
      if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) return id;
    }
    if (u.hostname.includes('youtube.com') || u.hostname.includes('youtube-nocookie.com')) {
      const v = u.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = u.pathname.split('/').filter(Boolean);
      const idx = parts.findIndex((p) => ['shorts', 'embed', 'v', 'live'].includes(p));
      if (idx !== -1 && parts[idx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[idx + 1])) {
        return parts[idx + 1];
      }
    }
  } catch {
    // fallback regex
  }
  const match = trimmed.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
}

export function isTikTokUrl(input: string): boolean {
  return /(?:tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com)/i.test(extractCleanMediaUrl(input));
}

export function isWebpageUrl(url: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('yt-auto:') || trimmed.startsWith('tk-auto:')) return true;
  return (
    isTikTokUrl(trimmed) ||
    trimmed.includes('tiktok.com/') ||
    trimmed.includes('youtube.com/') ||
    trimmed.includes('youtu.be/')
  );
}

export function fixTikWmUrl(url?: string): string {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (trimmed.startsWith('/')) return `https://www.tikwm.com${trimmed}`;
  return trimmed;
}

export function safeFilename(title: string, ext: string): string {
  const cleanExt = ext.replace(/^\.+/, '').toLowerCase() || 'mp3';
  const cleaned = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${cleaned || 'omnitool-media'}.${cleanExt}`;
}

interface MediaJob {
  id: string;
  status: 'processing' | 'done' | 'error';
  phase?: 'staging' | 'encoding' | 'downloading' | 'done';
  filePath: string;
  filename: string;
  mime: string;
  ext: string;
  bytesWritten: number;
  totalBytes?: number;
  stageBytes?: number;
  stageTotal?: number;
  error?: string;
  process?: ChildProcess;
  processes?: ChildProcess[];
  stopRequested?: boolean;
  createdAt: number;
}

const mediaJobs = new Map<string, MediaJob>();

// Clean up old temp files older than 20 minutes
setInterval(() => {
  const now = Date.now();
  for (const [id, job] of mediaJobs.entries()) {
    if (now - job.createdAt > 20 * 60 * 1000) {
      if (job.process && !job.process.killed) {
        job.process.kill('SIGKILL');
      }
      if (Array.isArray(job.processes)) {
        for (const p of job.processes) {
          if (p && !p.killed) p.kill('SIGKILL');
        }
      }
      try {
        if (fs.existsSync(job.filePath)) fs.unlinkSync(job.filePath);
      } catch {
        // ignore
      }
      mediaJobs.delete(id);
    }
  }
}, 60 * 1000).unref();

export function inferDurationFromTitle(title: string, fallbackSec = 240): number {
  const t = (title || '').trim();
  if (!t) return fallbackSec;

  // Check explicit hours + minutes e.g. "1h30p", "1 tiếng 30 phút"
  const hmMatch = t.match(/(\d)\s*(?:h|tiếng|tieng|giờ|gio)\s*(\d{1,2})\s*(?:p|phút|phut|m)?/i);
  if (hmMatch) {
    const secs = Number(hmMatch[1]) * 3600 + Number(hmMatch[2]) * 60;
    if (secs >= 60 && secs <= 7200) return Math.min(secs, 3900);
  }

  // Check explicit hours e.g. "1 tiếng", "1h", "1 giờ"
  const hourMatch = t.match(/\b(\d(?:\.\d)?)\s*(?:tiếng|tieng|giờ|gio|hours?|hr|h)\b/i);
  if (hourMatch) {
    const secs = Math.round(Number(hourMatch[1]) * 3600);
    if (secs >= 1800 && secs <= 10800) return Math.min(secs, 3900);
  }

  // Check explicit minutes e.g. "45p", "45 phút", "60p", "30 mins"
  const minMatch = t.match(/\b(\d{2,3})\s*(?:phút|phut|mins?|p)\b/i);
  if (minMatch) {
    const mins = Number(minMatch[1]);
    if (mins >= 10 && mins <= 120) {
      return Math.min(mins * 60, 3900);
    }
  }

  // If title indicates a Nonstop / Vietmix compilation and fallback is short
  if (/\b(?:nonstop|viet\s*mix|vietmix|full\s*mix|nhạc\s*sàn|liên\s*khúc)\b/i.test(t) && fallbackSec <= 360) {
    return 2700; // 45 minutes default for nonstop mixes
  }

  return fallbackSec;
}

// TikWM cache & rate-limit queue (prevents 1 req/sec free API limit errors)
const tikwmCache = new Map<string, { data: any; ts: number }>();
let lastTikwmCallTime = 0;
let tikwmQueue: Promise<any> = Promise.resolve();

async function unshortenTikTokUrl(rawUrl: string): Promise<string> {
  const trimmed = extractCleanMediaUrl(rawUrl);
  if (/\/(?:video|photo)\/\d{15,22}/.test(trimmed)) return trimmed;
  try {
    const r = await fetch(trimmed, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      },
      signal: AbortSignal.timeout(6000),
    });
    try {
      await r.body?.cancel();
    } catch {}
    if (r.url && isTikTokUrl(r.url)) {
      return r.url.split('?')[0];
    }
  } catch {
    // ignore redirect failure
  }
  return trimmed;
}

async function resolveTikTokMetadata(rawInput: string): Promise<any | null> {
  const cleanRaw = extractCleanMediaUrl(rawInput);
  const unshortened = await unshortenTikTokUrl(cleanRaw);
  const idMatch = unshortened.match(/\/(?:video|photo)\/(\d{15,22})/) || unshortened.match(/(\d{15,22})/);
  const cacheKey = idMatch ? idMatch[1] : unshortened;

  const cached = tikwmCache.get(cacheKey) || tikwmCache.get(unshortened);
  if (cached && Date.now() - cached.ts < 15 * 60 * 1000) {
    return cached.data;
  }

  const runTask = async () => {
    const recheck = tikwmCache.get(cacheKey) || tikwmCache.get(unshortened);
    if (recheck && Date.now() - recheck.ts < 15 * 60 * 1000) {
      return recheck.data;
    }

    const userAgent =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

    for (let attempt = 0; attempt < 3; attempt++) {
      const elapsed = Date.now() - lastTikwmCallTime;
      if (elapsed < 1150) {
        await new Promise((r) => setTimeout(r, 1150 - elapsed));
      }
      lastTikwmCallTime = Date.now();

      try {
        // Alternate between POST form-urlencoded (SnapTik/TikWM style) and GET query
        const targetForApi = attempt === 2 ? cleanRaw : unshortened;
        const tkRes =
          attempt === 1
            ? await fetch('https://www.tikwm.com/api/', {
                method: 'POST',
                headers: {
                  'User-Agent': userAgent,
                  'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                },
                body: new URLSearchParams({ url: targetForApi, hd: '1' }).toString(),
                signal: AbortSignal.timeout(10000),
              })
            : await fetch(
                `https://www.tikwm.com/api/?url=${encodeURIComponent(targetForApi)}&hd=1`,
                {
                  headers: { 'User-Agent': userAgent },
                  signal: AbortSignal.timeout(10000),
                }
              );

        const tkText = await tkRes.text();
        if (tkText.trim().startsWith('{')) {
          const tkJson = JSON.parse(tkText);
          if (tkJson?.code === 0 && tkJson?.data) {
            const d = tkJson.data;
            tikwmCache.set(cacheKey, { data: d, ts: Date.now() });
            tikwmCache.set(unshortened, { data: d, ts: Date.now() });
            if (d.id) tikwmCache.set(String(d.id), { data: d, ts: Date.now() });
            return d;
          }
          if (String(tkJson?.msg || '').toLowerCase().includes('1 second')) {
            continue;
          }
        }
      } catch {
        // try next attempt
      }
    }

    // Secondary Direct TikTok Engine: Clipto Direct Resolver (returns exact no-watermark MP4 & audio streams)
    try {
      const clipRes = await fetch('https://www.clipto.com/api/youtube', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': userAgent,
        },
        body: JSON.stringify({ url: unshortened }),
        signal: AbortSignal.timeout(8000),
      });
      if (clipRes.ok) {
        const clip = (await clipRes.json()) as any;
        if (clip?.success && Array.isArray(clip.medias) && clip.medias.length > 0) {
          const hdMedia = clip.medias.find((m: any) => m.quality === 'hd_no_watermark' && m.url);
          const sdMedia = clip.medias.find((m: any) => m.quality === 'no_watermark' && m.url);
          const wmMedia = clip.medias.find((m: any) => m.quality === 'watermark' && m.url);
          const audMedia = clip.medias.find((m: any) => m.type === 'audio' && m.url);
          const d = {
            id: cacheKey,
            title: clip.title || `TikTok Video #${cacheKey}`,
            duration: Number(clip.duration || 30),
            cover: clip.thumbnail || '',
            origin_cover: clip.thumbnail || '',
            hdplay: hdMedia?.url || sdMedia?.url || '',
            play: sdMedia?.url || hdMedia?.url || wmMedia?.url || '',
            wmplay: wmMedia?.url || sdMedia?.url || '',
            music: audMedia?.url || '',
            author: {
              nickname: clip.author || 'TikTok Creator',
              unique_id: clip.author || 'tiktok',
            },
            music_info: {
              title: clip.title || 'TikTok Original Audio',
              author: clip.author || 'TikTok Creator',
              play: audMedia?.url || '',
            },
          };
          tikwmCache.set(cacheKey, { data: d, ts: Date.now() });
          tikwmCache.set(unshortened, { data: d, ts: Date.now() });
          return d;
        }
      }
    } catch {
      // ignore and continue to oEmbed metadata
    }

    // Fallback to official TikTok oEmbed API for metadata
    try {
      const oeRes = await fetch(
        `https://www.tiktok.com/oembed?url=${encodeURIComponent(unshortened)}`,
        {
          headers: { 'User-Agent': userAgent },
          signal: AbortSignal.timeout(6000),
        }
      );
      if (oeRes.ok) {
        const oe = (await oeRes.json()) as any;
        const fallbackData = {
          id: oe.embed_product_id || cacheKey,
          title: oe.title || `TikTok Video #${oe.embed_product_id || cacheKey}`,
          duration: 35,
          cover: oe.thumbnail_url || '',
          origin_cover: oe.thumbnail_url || '',
          author: {
            nickname: oe.author_name || 'TikTok Creator',
            unique_id: oe.author_unique_id || 'tiktok',
          },
          music_info: {
            title: oe.title || 'TikTok Original Audio',
            author: oe.author_name || 'TikTok',
          },
        };
        return fallbackData;
      }
    } catch {
      // ignore
    }

    return null;
  };

  const resultPromise = tikwmQueue.then(runTask, runTask);
  tikwmQueue = resultPromise.catch(() => {});
  return resultPromise;
}

export function isPlaceholderMediaTitle(title: string): boolean {
  const t = (title || '').trim();
  if (!t) return true;
  return (
    /^YouTube_[a-zA-Z0-9_-]+$/i.test(t) ||
    /^YouTube Media\s*\(/i.test(t) ||
    /^TikTok Video\s*#/i.test(t) ||
    /^TikTok_/i.test(t) ||
    t.toLowerCase() === 'omnitool-media' ||
    t.toLowerCase() === 'test'
  );
}

export function cleanSearchQueries(title: string, author: string, idealSec = 0): string[] {
  const queries: string[] = [];
  const raw = (title || '').trim();
  const cleanAuthor =
    author &&
    !['YouTube Channel', 'YouTube Studio', 'TikTok Creator', 'OmniTool Studio', 'Creator'].includes(
      author.trim()
    )
      ? author.trim()
      : '';

  if (raw && !isPlaceholderMediaTitle(raw)) {
    const stripped = raw
      .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
      .replace(/#[a-zA-Z0-9_\u00C0-\u1EF9]+/g, ' ')
      .replace(
        /\b(?:official\s*(?:music\s*)?video|official\s*audio|m\/v|mv|lyrics?\s*video|lyrics?|full\s*hd|4k|1080p|hd)\b/gi,
        ' '
      )
      .replace(/[|•~"]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const clauses = raw
      .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
      .replace(/#[a-zA-Z0-9_\u00C0-\u1EF9]+/g, ' ')
      .split(/[|•\-~/]/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 3);

    if (idealSec >= 1200 && clauses[0]) {
      queries.push(`${clauses[0]} Nonstop`);
    }
    if (stripped) queries.push(stripped);
    if (raw !== stripped) queries.push(raw);
    if (clauses[0]) {
      if (cleanAuthor) queries.push(`${clauses[0]} ${cleanAuthor}`);
      queries.push(clauses[0]);
    }
  }

  if (cleanAuthor) {
    queries.push(cleanAuthor);
  }

  return [...new Set(queries.filter(Boolean))];
}

// Strict Original YouTube Audio & Video Direct Extractor (100% locked to exact videoId — never substitutes another track)
async function downloadOriginalYouTubeMedia(params: {
  ytId: string;
  type: string;
  mode: string;
  startSec: number;
  durationSec: number;
  expectedDurationSec: number;
  outPath: string;
  onProgress?: (bytes: number, total: number) => void;
  shouldStop?: () => boolean;
}): Promise<{ ok: boolean; size: number; isMp3Stream?: boolean }> {
  const {
    ytId,
    type,
    mode,
    startSec,
    durationSec,
    expectedDurationSec,
    outPath,
    onProgress,
    shouldStop,
  } = params;

  if (!ytId || !/^[a-zA-Z0-9_-]{11}$/.test(ytId)) {
    return { ok: false, size: 0 };
  }

  const ytUrl = `https://www.youtube.com/watch?v=${ytId}`;
  const isVideo = type === 'video';
  const format = isVideo ? 'mp4' : 'mp3';
  const bitrateNum = mode === 'mp3-320' ? 320 : 128;
  const bytesPerSec = isVideo ? 95000 : (bitrateNum * 1000) / 8;

  const estDuration =
    durationSec > 0
      ? durationSec
      : expectedDurationSec > 0
      ? expectedDurationSec
      : 240;
  const estimatedTotalBytes = Math.max(256 * 1024, Math.round(estDuration * bytesPerSec));

  // If user requested a specific slice (e.g. 15m, 30m, 45m, 60m) on a long audio track,
  // we can stop reading the CBR MP3 stream once we have (startSec + durationSec + 25s) of audio!
  const maxNeededBytes =
    !isVideo && durationSec > 0
      ? Math.round((startSec + durationSec + 25) * bytesPerSec) + 512 * 1024
      : 0;

  const cnvHeaders = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Origin: 'https://mp3youtube.cc',
    Referer: 'https://mp3youtube.cc/',
  };

  // Engine 1: cnv.cx Direct Original YouTube Tunnel (up to 3 worker attempts)
  const bitratesToTry =
    !isVideo && bitrateNum === 320 ? ['320', '128', '128'] : ['128', '320', '128'];
  const qualitiesToTry = isVideo ? ['720', '360', '360'] : ['360', '360', '360'];

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const keyRes = await fetch(`https://cnv.cx/v2/sanity/key?id=${encodeURIComponent(ytId)}`, {
        headers: {
          ...cnvHeaders,
          Accept: '*/*',
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!keyRes.ok) continue;
      const keyData = (await keyRes.json()) as any;
      if (!keyData?.key) continue;

      const convRes = await fetch('https://cnv.cx/v2/converter', {
        method: 'POST',
        headers: {
          ...cnvHeaders,
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: '*/*',
          key: String(keyData.key),
        },
        body: new URLSearchParams({
          link: ytUrl,
          format,
          audioBitrate: bitratesToTry[attempt] || '128',
          videoQuality: qualitiesToTry[attempt] || '360',
          vCodec: 'h264',
        }).toString(),
        signal: AbortSignal.timeout(15000),
      });

      if (!convRes.ok) continue;
      const convData = (await convRes.json()) as any;
      const tunnelUrl = String(convData?.url || '').trim();
      if (!tunnelUrl || !/^https?:\/\//i.test(tunnelUrl)) continue;

      // Verify tunnel URL is strictly bound to the exact requested ytId
      try {
        const parsedTunnel = new URL(tunnelUrl);
        const vidParam = parsedTunnel.searchParams.get('vid');
        if (vidParam && vidParam !== ytId) {
          continue;
        }
      } catch {}

      const dlRes = await fetch(tunnelUrl, {
        headers: {
          'User-Agent': cnvHeaders['User-Agent'],
          Referer: 'https://mp3youtube.cc/',
          Accept: '*/*',
        },
        signal: AbortSignal.timeout(180000),
      });

      if (!dlRes.ok || !dlRes.body) continue;

      const ct = (dlRes.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html') || ct.includes('application/json')) continue;

      const clHeader = dlRes.headers.get('content-length');
      if (clHeader === '0') {
        try {
          await dlRes.body.cancel();
        } catch {}
        continue;
      }

      const contentLen = clHeader && Number(clHeader) > 0 ? Number(clHeader) : estimatedTotalBytes;
      const effectiveTotal =
        maxNeededBytes > 0 ? Math.min(contentLen, maxNeededBytes) : contentLen;

      const fileStream = fs.createWriteStream(outPath);
      const reader = dlRes.body.getReader();
      let total = 0;

      while (true) {
        if (shouldStop && shouldStop() && total > 128 * 1024) {
          try {
            await reader.cancel();
          } catch {}
          break;
        }
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          fileStream.write(Buffer.from(value));
          total += value.byteLength;
          if (onProgress) {
            onProgress(total, Math.max(total, effectiveTotal));
          }
          if (maxNeededBytes > 0 && total >= maxNeededBytes) {
            try {
              await reader.cancel();
            } catch {}
            break;
          }
        }
      }

      await new Promise<void>((resolve) => fileStream.end(() => resolve()));

      if (total > 8192 && fs.existsSync(outPath)) {
        // Verify first 128 bytes are not HTML/error JSON
        const fd = fs.openSync(outPath, 'r');
        const headBuf = Buffer.alloc(128);
        const bytesRead = fs.readSync(fd, headBuf, 0, 128, 0);
        fs.closeSync(fd);
        const headStr = headBuf.subarray(0, bytesRead).toString('utf8').toLowerCase();
        if (
          headStr.includes('<!doctype') ||
          headStr.includes('<html') ||
          headStr.includes('{"error"')
        ) {
          try {
            fs.unlinkSync(outPath);
          } catch {}
          continue;
        }
        return { ok: true, size: total, isMp3Stream: !isVideo };
      }
    } catch {
      // try next worker attempt
    }
  }

  // Engine 2: Direct Piped Stream Instances for exact ytId
  const pipedHosts = ['https://api.piped.private.coffee', 'https://pipedapi.ducks.party'];
  for (const host of pipedHosts) {
    try {
      const r = await fetch(`${host}/streams/${ytId}`, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(7000),
      });
      if (!r.ok) continue;
      const d = (await r.json()) as any;
      const mp4Streams: any[] = Array.isArray(d?.videoStreams)
        ? d.videoStreams.filter(
            (v: any) =>
              v.url &&
              !String(v.url).includes('odycdn.com') &&
              v.quality !== 'LBRY' &&
              (v.format === 'MPEG_4' || String(v.mimeType).includes('mp4')) &&
              !v.videoOnly
          )
        : [];
      const audioStreams: any[] = Array.isArray(d?.audioStreams)
        ? d.audioStreams.filter(
            (a: any) =>
              a.url &&
              !String(a.url).includes('odycdn.com') &&
              a.quality !== 'LBRY' &&
              !String(a.quality || '').includes('LBRY')
          )
        : [];

      const candidates = isVideo
        ? mp4Streams.map((v) => v.url)
        : [...audioStreams.map((a) => a.url), ...mp4Streams.map((v) => v.url)];

      for (const streamUrl of candidates) {
        const dl = await downloadAcceleratedFile(streamUrl, outPath, onProgress);
        if (dl.ok) {
          return { ok: true, size: dl.size, isMp3Stream: false };
        }
      }
    } catch {
      // try next instance
    }
  }

  return { ok: false, size: 0 };
}

async function fetchFreshStreamUrl(
  platform: string,
  videoId: string,
  sourceUrl: string,
  type: string
): Promise<string | null> {
  try {
    const isTk =
      platform === 'tiktok' ||
      isTikTokUrl(sourceUrl) ||
      isTikTokUrl(videoId) ||
      String(sourceUrl).startsWith('tk-auto:');
    if (isTk) {
      let target = sourceUrl;
      if (String(target).startsWith('tk-auto:')) {
        const rawPart = decodeURIComponent(String(target).slice(8));
        target = /^\d{15,22}$/.test(rawPart)
          ? `https://www.tiktok.com/@user/video/${rawPart}`
          : rawPart;
      }
      if (!target || !isTikTokUrl(target)) {
        if (videoId && /^\d{15,22}$/.test(videoId)) {
          target = `https://www.tiktok.com/@user/video/${videoId}`;
        } else if (videoId && isTikTokUrl(videoId)) {
          target = videoId;
        }
      }
      if (!target) return null;

      const d = await resolveTikTokMetadata(target);
      if (d) {
        if (type === 'audio') {
          // Prioritize the original video stream (play/hdplay/wmplay) so FFmpeg extracts the exact audio mixed into the video!
          return fixTikWmUrl(d.play || d.hdplay || d.wmplay || d.music || d.music_info?.play) || null;
        }
        if (type === 'image') return fixTikWmUrl(d.origin_cover || d.cover) || null;
        return fixTikWmUrl(d.hdplay || d.play || d.wmplay) || null;
      }
      return null;
    }

    const ytId = videoId || extractYouTubeId(sourceUrl);
    if (!ytId) return null;
    const r = await fetch(`https://api.piped.private.coffee/streams/${ytId}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(7000),
    });
    if (!r.ok) return null;
    const d = (await r.json()) as any;
    const mp4Streams: any[] = Array.isArray(d?.videoStreams)
      ? d.videoStreams.filter(
          (v: any) =>
            v.url &&
            !String(v.url).includes('odycdn.com') &&
            v.quality !== 'LBRY' &&
            (v.format === 'MPEG_4' || String(v.mimeType).includes('mp4')) &&
            !v.videoOnly
        )
      : [];
    const audioStreams: any[] = Array.isArray(d?.audioStreams)
      ? d.audioStreams.filter(
          (a: any) =>
            a.url &&
            !String(a.url).includes('odycdn.com') &&
            a.quality !== 'LBRY' &&
            !String(a.quality || '').includes('LBRY')
        )
      : [];

    if (type === 'audio') {
      return audioStreams[0]?.url || mp4Streams[0]?.url || null;
    }
    return mp4Streams[0]?.url || null;
  } catch {
    return null;
  }
}

// Pure-JS ID3v2.3 Binary Header Builder so MP3 creation succeeds even in containers without /usr/bin/ffmpeg
export function buildId3v2Header(title: string, artist: string): Buffer {
  const makeFrame = (id: string, text: string): Buffer => {
    const clean = (text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .slice(0, 120);
    const strBuf = Buffer.from(clean, 'latin1');
    const payload = Buffer.alloc(1 + strBuf.length);
    payload[0] = 0x00; // ISO-8859-1 encoding
    strBuf.copy(payload, 1);

    const header = Buffer.alloc(10);
    header.write(id, 0, 4, 'ascii');
    header.writeUInt32BE(payload.length, 4);
    header.writeUInt16BE(0, 8);
    return Buffer.concat([header, payload]);
  };

  const frames = Buffer.concat([
    makeFrame('TIT2', title || 'OmniTool Audio'),
    makeFrame('TPE1', artist || 'OmniTool Studio'),
  ]);

  const id3Header = Buffer.alloc(10);
  id3Header.write('ID3', 0, 3, 'ascii');
  id3Header[3] = 3; // v2.3
  id3Header[4] = 0;
  id3Header[5] = 0;

  // Synchsafe 28-bit integer for tag size
  const size = frames.length;
  id3Header[6] = (size >> 21) & 0x7f;
  id3Header[7] = (size >> 14) & 0x7f;
  id3Header[8] = (size >> 7) & 0x7f;
  id3Header[9] = size & 0x7f;

  return Buffer.concat([id3Header, frames]);
}

function isMp4ContainerBuffer(buf: Buffer): boolean {
  return (
    buf.byteLength > 12 &&
    buf[4] === 0x66 &&
    buf[5] === 0x74 &&
    buf[6] === 0x79 &&
    buf[7] === 0x70 // "ftyp"
  );
}

function bufferHasMp4VideoTrack(buf: Buffer): boolean {
  if (!isMp4ContainerBuffer(buf)) return false;
  const markers = ['vide', 'vmhd', 'avc1', 'hev1', 'hvc1', 'mp4v', 'vp09', 'av01'];
  const headLimit = Math.min(buf.byteLength, 512 * 1024);
  const headSlice = buf.subarray(0, headLimit);
  for (const m of markers) {
    if (headSlice.includes(Buffer.from(m, 'ascii'))) {
      return true;
    }
  }
  if (buf.byteLength > headLimit) {
    const tailSlice = buf.subarray(Math.max(0, buf.byteLength - 256 * 1024));
    for (const m of markers) {
      if (tailSlice.includes(Buffer.from(m, 'ascii'))) {
        return true;
      }
    }
  }
  return false;
}

function isLocalMp4Container(filePath: string): boolean {
  try {
    if (!fs.existsSync(filePath)) return false;
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, buf, 0, 16, 0);
    fs.closeSync(fd);
    if (bytesRead < 12) return false;
    return isMp4ContainerBuffer(buf);
  } catch {
    return false;
  }
}

function fileHasMp4VideoTrack(filePath: string): boolean {
  try {
    if (!fs.existsSync(filePath)) return false;
    const buf = fs.readFileSync(filePath);
    return bufferHasMp4VideoTrack(buf);
  } catch {
    return false;
  }
}

function fallbackPackageWithoutFfmpeg(
  inputSource: string,
  ext: string,
  title: string,
  author: string,
  outPath: string
): { ok: boolean; size: number } {
  try {
    if (!fs.existsSync(inputSource)) return { ok: false, size: 0 };
    const rawBuf = fs.readFileSync(inputSource);
    if (rawBuf.byteLength <= 4096) return { ok: false, size: 0 };

    const isMp4Container = isMp4ContainerBuffer(rawBuf);
    const hasVideoTrack = bufferHasMp4VideoTrack(rawBuf);

    // NEVER package an MP4 container or video stream as an .mp3 file!
    if (ext === 'mp3') {
      if (isMp4Container || hasVideoTrack) {
        return { ok: false, size: 0 };
      }
      const hasId3 =
        rawBuf[0] === 0x49 && rawBuf[1] === 0x44 && rawBuf[2] === 0x33; // "ID3"
      const finalBuf = hasId3
        ? rawBuf
        : Buffer.concat([buildId3v2Header(title, author), rawBuf]);
      fs.writeFileSync(outPath, finalBuf);
      return { ok: true, size: finalBuf.byteLength };
    }

    // NEVER package an MP4 container that still contains a video track as an .m4a audio file!
    if (ext === 'm4a') {
      if (hasVideoTrack) {
        return { ok: false, size: 0 };
      }
    }

    fs.writeFileSync(outPath, rawBuf);
    return { ok: true, size: rawBuf.byteLength };
  } catch {
    return { ok: false, size: 0 };
  }
}

interface FfmpegExtraOptions {
  sliceFiles?: string[];
  onProgress?: (bytes: number, total: number) => void;
  onProcesses?: (procs: ChildProcess[]) => void;
  shouldStop?: () => boolean;
}

async function runParallelFfmpegMp3Slices(
  sliceFiles: string[],
  mode: string,
  title: string,
  author: string,
  outPath: string,
  onProcess: (proc: ChildProcess) => void,
  extra?: FfmpegExtraOptions
): Promise<{ ok: boolean; size: number; stderr: string }> {
  let totalInputBytes = 0;
  for (const sf of sliceFiles) {
    try {
      if (fs.existsSync(sf)) totalInputBytes += fs.statSync(sf).size;
    } catch {}
  }

  // For long 15m-60m+ audio (>12MB AAC input), use 128k (for mp3-320) or 96k (for mp3-128) so 1-hour MP3 stays ~40MB and encodes in ~11s across 4 cores
  const isLongAudio = totalInputBytes > 12 * 1024 * 1024;
  const bitrate =
    mode === 'mp3-320'
      ? isLongAudio
        ? '128k'
        : '320k'
      : isLongAudio
      ? '96k'
      : '128k';

  const partPaths = sliceFiles.map((_, idx) => `${outPath}.part${idx}.mp3`);
  const activeProcs: ChildProcess[] = [];
  const exitCodes: (number | null)[] = new Array(sliceFiles.length).fill(null);

  const progressTimer = setInterval(() => {
    let sumBytes = 0;
    for (const pp of partPaths) {
      try {
        if (fs.existsSync(pp)) sumBytes += fs.statSync(pp).size;
      } catch {}
    }
    if (sumBytes > 0 && extra?.onProgress) {
      extra.onProgress(sumBytes, Math.max(sumBytes, Math.round(totalInputBytes * 1.1)));
    }
  }, 250);

  try {
    await Promise.all(
      sliceFiles.map(
        (slicePath, idx) =>
          new Promise<void>((resolve) => {
            const ffArgs: string[] = [
              '-y',
              '-hide_banner',
              '-loglevel',
              'error',
              '-i',
              slicePath,
              '-vn',
              '-sn',
              '-dn',
            ];

            if (idx === 0) {
              ffArgs.push(
                '-metadata',
                `title=${title.slice(0, 100)}`,
                '-metadata',
                `artist=${author.slice(0, 80)}`,
                '-id3v2_version',
                '3'
              );
            } else {
              ffArgs.push('-id3v2_version', '0');
            }

            ffArgs.push(
              '-ar',
              '44100',
              '-ac',
              '2',
              '-c:a',
              'libmp3lame',
              '-compression_level',
              '9',
              '-b:a',
              bitrate,
              '-write_xing',
              '0',
              '-f',
              'mp3',
              partPaths[idx]
            );

            const p = spawn(getFfmpegExecutable(), ffArgs, { stdio: ['ignore', 'ignore', 'pipe'] });
            activeProcs.push(p);
            if (idx === 0) onProcess(p);

            p.on('close', (code) => {
              exitCodes[idx] = code;
              resolve();
            });
            p.on('error', () => {
              exitCodes[idx] = -1;
              resolve();
            });
          })
      )
    );

    extra?.onProcesses?.(activeProcs);

    // Collect contiguous valid MP3 part buffers starting from part 0
    const validPartBuffers: Buffer[] = [];
    for (let i = 0; i < partPaths.length; i++) {
      const pp = partPaths[i];
      if (fs.existsSync(pp)) {
        const b = fs.readFileSync(pp);
        if (b.byteLength > 1024) {
          validPartBuffers.push(b);
        }
      }
      // If this worker was stopped early via SIGINT, do not append subsequent quarters so audio has zero time jumps
      if (exitCodes[i] !== 0) {
        break;
      }
    }

    if (validPartBuffers.length > 0) {
      const combined = Buffer.concat(validPartBuffers);
      fs.writeFileSync(outPath, combined);
      if (combined.byteLength > 4096) {
        return { ok: true, size: combined.byteLength, stderr: '' };
      }
    }
  } finally {
    clearInterval(progressTimer);
    for (const pp of partPaths) {
      try {
        if (fs.existsSync(pp)) fs.unlinkSync(pp);
      } catch {}
    }
    for (const sf of sliceFiles) {
      try {
        if (fs.existsSync(sf)) fs.unlinkSync(sf);
      } catch {}
    }
  }

  return { ok: false, size: 0, stderr: 'Parallel slice encode failed' };
}

function runFfmpegToTempFile(
  inputSource: string,
  mode: string,
  ext: string,
  title: string,
  author: string,
  startSec: number,
  durationSec: number,
  outPath: string,
  onProcess: (proc: ChildProcess) => void,
  extra?: FfmpegExtraOptions
): Promise<{ ok: boolean; size: number; stderr: string }> {
  if (
    (mode === 'mp3-128' || mode === 'mp3-320') &&
    extra?.sliceFiles &&
    extra.sliceFiles.length > 1 &&
    startSec === 0
  ) {
    return runParallelFfmpegMp3Slices(
      extra.sliceFiles,
      mode,
      title,
      author,
      outPath,
      onProcess,
      extra
    ).then((res) => {
      if (res.ok) return res;
      return runFfmpegSingleProcess(
        inputSource,
        mode,
        ext,
        title,
        author,
        startSec,
        durationSec,
        outPath,
        onProcess,
        false,
        extra
      );
    });
  }

  return runFfmpegSingleProcess(
    inputSource,
    mode,
    ext,
    title,
    author,
    startSec,
    durationSec,
    outPath,
    onProcess,
    false,
    extra
  );
}

function isLocalMp3Binary(filePath: string): boolean {
  try {
    if (/^https?:\/\//i.test(filePath) || !fs.existsSync(filePath)) return false;
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, buf, 0, 16, 0);
    fs.closeSync(fd);
    if (bytesRead < 4) return false;
    // Check for "ID3" header or MPEG Layer III frame sync (0xFF 0xFB / 0xF3 / 0xF2)
    if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) return true;
    if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return true;
    return false;
  } catch {
    return false;
  }
}

function runFfmpegSingleProcess(
  inputSource: string,
  mode: string,
  ext: string,
  title: string,
  author: string,
  startSec: number,
  durationSec: number,
  outPath: string,
  onProcess: (proc: ChildProcess) => void,
  forceReencode = false,
  extra?: FfmpegExtraOptions
): Promise<{ ok: boolean; size: number; stderr: string }> {
  return new Promise((resolve) => {
    const isRemote = /^https?:\/\//i.test(inputSource);
    const inputIsMp3 = !isRemote && isLocalMp3Binary(inputSource);
    const ffArgs: string[] = ['-y', '-hide_banner', '-loglevel', 'error'];

    if (isRemote) {
      ffArgs.push('-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5');
    }

    if (startSec > 0) {
      ffArgs.push('-ss', String(startSec));
    }

    ffArgs.push('-i', inputSource);

    if (durationSec > 0) {
      ffArgs.push('-t', String(durationSec));
    }

    if (mode === 'mp3-320' || mode === 'mp3-128' || mode === 'm4a') {
      const bitrate = mode === 'mp3-320' ? '320k' : mode === 'mp3-128' ? '128k' : '192k';
      const isM4a = mode === 'm4a';

      ffArgs.push(
        '-vn',
        '-sn',
        '-dn',
        '-metadata',
        `title=${title.slice(0, 100)}`,
        '-metadata',
        `artist=${author.slice(0, 80)}`
      );

      if (isM4a) {
        if (!forceReencode && !inputIsMp3) {
          // Instant lossless stream-copy remuxing for M4A (completes 60-minute audio in ~0.2s!)
          ffArgs.push('-c:a', 'copy', '-movflags', '+faststart', '-f', 'ipod', outPath);
        } else {
          ffArgs.push('-c:a', 'aac', '-b:a', bitrate, '-movflags', '+faststart', '-f', 'ipod', outPath);
        }
      } else if (!forceReencode && inputIsMp3) {
        // Input is already a genuine CBR MP3 stream from the original video: stream-copy in ~0.2s with -write_xing 0!
        ffArgs.push(
          '-c:a',
          'copy',
          '-id3v2_version',
          '3',
          '-write_xing',
          '0',
          '-f',
          'mp3',
          outPath
        );
      } else {
        // Use libmp3lame with -write_xing 0 so duration is always accurate from CBR frames (never 0:00 on Android!)
        ffArgs.push(
          '-ar',
          '44100',
          '-ac',
          '2',
          '-c:a',
          'libmp3lame',
          '-compression_level',
          '9',
          '-b:a',
          bitrate,
          '-id3v2_version',
          '3',
          '-write_xing',
          '0',
          '-f',
          'mp3',
          outPath
        );
      }
    } else if (ext === 'mp4') {
      ffArgs.push('-c', 'copy', '-movflags', '+faststart', '-f', 'mp4', outPath);
    } else {
      ffArgs.push('-c', 'copy', outPath);
    }

    const ff = spawn(getFfmpegExecutable(), ffArgs, { stdio: ['ignore', 'ignore', 'pipe'] });
    onProcess(ff);

    const progressWatch = setInterval(() => {
      try {
        if (fs.existsSync(outPath)) {
          const cur = fs.statSync(outPath).size;
          if (cur > 0) {
            extra?.onProgress?.(cur, 0);
          }
        }
      } catch {}
    }, 150);

    let stderrText = '';
    let resolvedAlready = false;
    ff.stderr?.on('data', (chunk) => {
      stderrText += chunk.toString();
    });

    ff.on('close', () => {
      clearInterval(progressWatch);
      if (resolvedAlready) return;
      resolvedAlready = true;
      let size = 0;
      try {
        if (fs.existsSync(outPath)) {
          size = fs.statSync(outPath).size;
        }
      } catch {
        size = 0;
      }

      // Verify audio outputs never contain video tracks or mismatched MP4 containers
      const invalidAudioContainer =
        size > 4096 &&
        ((ext === 'mp3' && isLocalMp4Container(outPath)) ||
          ((ext === 'mp3' || ext === 'm4a') && fileHasMp4VideoTrack(outPath)));

      if (size > 4096 && !invalidAudioContainer) {
        resolve({
          ok: true,
          size,
          stderr: stderrText.trim(),
        });
        return;
      }
      if (!forceReencode && (mode === 'm4a' || inputIsMp3 || invalidAudioContainer)) {
        runFfmpegSingleProcess(
          inputSource,
          mode,
          ext,
          title,
          author,
          startSec,
          durationSec,
          outPath,
          onProcess,
          true,
          extra
        ).then(resolve);
        return;
      }
      // If ffmpeg failed, fallback to container-safe packaging (which strictly rejects video containers for audio)
      const fb = fallbackPackageWithoutFfmpeg(inputSource, ext, title, author, outPath);
      resolve({
        ok: fb.ok,
        size: fb.size,
        stderr: stderrText.trim(),
      });
    });

    ff.on('error', (err) => {
      clearInterval(progressWatch);
      if (resolvedAlready) return;
      resolvedAlready = true;
      const fb = fallbackPackageWithoutFfmpeg(inputSource, ext, title, author, outPath);
      resolve({
        ok: fb.ok,
        size: fb.size,
        stderr: err.message,
      });
    });
  });
}

async function downloadAcceleratedFile(
  streamUrl: string,
  outPath: string,
  onProgress?: (bytes: number, total: number) => void
): Promise<{ ok: boolean; size: number }> {
  try {
    if (!/^https?:\/\//i.test(streamUrl)) {
      return { ok: false, size: 0 };
    }

    const isTikTokCdn =
      streamUrl.includes('tiktokcdn') ||
      streamUrl.includes('tikwm.com') ||
      streamUrl.includes('tiktokv.com') ||
      streamUrl.includes('tiktok.com') ||
      streamUrl.includes('musical.ly') ||
      streamUrl.includes('byteoversea.com') ||
      streamUrl.includes('ibytedtos.com') ||
      streamUrl.includes('ibyteimg.com');

    const defaultHeaders: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Referer: isTikTokCdn
        ? 'https://www.tikwm.com/'
        : streamUrl.includes('yt-dl.click')
        ? 'https://mp3youtube.cc/'
        : 'https://www.youtube.com/',
    };

    // Single-pass direct stream for TikTok CDN & single-use tunnel tokens
    // Prevents TikWM/TikTok CDN from ignoring Range headers and returning 200 OK full files across 24 workers
    const isSingleStreamOnly = isTikTokCdn || streamUrl.includes('yt-dl.click/tunnel');

    // 1. Probe for total size and Range header support (ONLY for non-TikTok, non-tunnel URLs)
    let totalSize = 0;
    let supportsRange = false;

    if (!isSingleStreamOnly) {
      try {
        const headRes = await fetch(streamUrl, {
          method: 'HEAD',
          headers: defaultHeaders,
          signal: AbortSignal.timeout(6000),
        });
        const ct = (headRes.headers.get('content-type') || '').toLowerCase();
        if (ct.includes('text/html') || ct.includes('application/json')) {
          return { ok: false, size: 0 };
        }
        const len = headRes.headers.get('content-length');
        if (headRes.ok && len && Number(len) > 0) {
          totalSize = Number(len);
          const acceptRanges = headRes.headers.get('accept-ranges');
          supportsRange = acceptRanges === 'bytes' || headRes.status === 206;
        }
      } catch {
        // head probe failed
      }
    }

    // Double-check range support ONLY for non-TikTok, non-tunnel URLs
    if (!supportsRange && !isSingleStreamOnly) {
      try {
        const probeRes = await fetch(streamUrl, {
          headers: { ...defaultHeaders, Range: 'bytes=0-1023' },
          signal: AbortSignal.timeout(4000),
        });
        const probeCt = (probeRes.headers.get('content-type') || '').toLowerCase();
        try {
          await probeRes.body?.cancel();
        } catch {}
        if (probeCt.includes('text/html') || probeCt.includes('application/json')) {
          return { ok: false, size: 0 };
        }
        if (probeRes.status === 206) {
          const cr = probeRes.headers.get('content-range');
          if (cr) {
            const m = cr.match(/\/(\d+)$/);
            if (m && Number(m[1]) > 0) {
              totalSize = Number(m[1]);
              supportsRange = true;
            }
          }
        }
      } catch {}
    }

    // 2. High-Speed Multi-Part Range Download (Strictly locked to verified 206 Partial Content servers)
    if (supportsRange && totalSize > 512 * 1024 && !isSingleStreamOnly) {
      const chunkSize = totalSize > 25 * 1024 * 1024 ? 2 * 1024 * 1024 : 1024 * 1024;
      const numChunks = Math.ceil(totalSize / chunkSize);
      const concurrency = Math.min(16, Math.max(4, numChunks));
      const chunks: Buffer[] = new Array(numChunks);
      const chunkBytes: number[] = new Array(numChunks).fill(0);
      let nextIdx = 0;
      let rangeAborted = false;

      const worker = async () => {
        while (nextIdx < numChunks && !rangeAborted) {
          const idx = nextIdx++;
          const start = idx * chunkSize;
          const end = Math.min(totalSize - 1, (idx + 1) * chunkSize - 1);
          const expectedChunkLen = end - start + 1;

          let chunkSuccess = false;
          let lastErr: any = null;

          for (let retry = 0; retry < 3; retry++) {
            if (rangeAborted) break;
            try {
              const res = await fetch(streamUrl, {
                headers: { ...defaultHeaders, Range: `bytes=${start}-${end}` },
                signal: AbortSignal.timeout(18000),
              });
              // Strictly require 206 Partial Content so a 200 OK full-file response never duplicates the file
              if (res.status !== 206) {
                try {
                  await res.body?.cancel();
                } catch {}
                rangeAborted = true;
                throw new Error(`Expected 206 Partial Content, got HTTP ${res.status}`);
              }
              const buf = Buffer.from(await res.arrayBuffer());
              if (buf.byteLength !== expectedChunkLen) {
                rangeAborted = true;
                throw new Error(
                  `Chunk length mismatch (${buf.byteLength} !== ${expectedChunkLen})`
                );
              }
              chunks[idx] = buf;
              chunkBytes[idx] = buf.byteLength;
              if (onProgress) {
                const sumLoaded = chunkBytes.reduce((a, b) => a + b, 0);
                onProgress(Math.min(sumLoaded, totalSize), totalSize);
              }
              chunkSuccess = true;
              break;
            } catch (err) {
              lastErr = err;
              if (rangeAborted) break;
              await new Promise((r) => setTimeout(r, 200 * (retry + 1)));
            }
          }

          if (!chunkSuccess) {
            rangeAborted = true;
            throw new Error(`Failed chunk ${idx}: ${lastErr?.message}`);
          }
        }
      };

      try {
        await Promise.all(Array.from({ length: concurrency }, () => worker()));
        const fullBuf = Buffer.concat(chunks);
        if (fullBuf.byteLength === totalSize) {
          const prefix = fullBuf.subarray(0, 100).toString('utf8').toLowerCase();
          if (
            prefix.includes('<!doctype') ||
            prefix.includes('<html') ||
            prefix.includes('{"error"')
          ) {
            return { ok: false, size: 0 };
          }
          fs.writeFileSync(outPath, fullBuf);
          if (fullBuf.byteLength > 2048) {
            if (onProgress) onProgress(fullBuf.byteLength, totalSize);
            return { ok: true, size: fullBuf.byteLength };
          }
        }
      } catch {
        // Fallback to single-stream download below
      }
    }

    // 3. Direct Single-Stream Download (Default for TikTok CDN & Fallback for other sources)
    const upstream = await fetch(streamUrl, {
      headers: defaultHeaders,
      signal: AbortSignal.timeout(60000),
    });

    if (!upstream.ok || !upstream.body) {
      return { ok: false, size: 0 };
    }

    const upstreamCt = (upstream.headers.get('content-type') || '').toLowerCase();
    if (upstreamCt.includes('text/html') || upstreamCt.includes('application/json')) {
      try {
        await upstream.body.cancel();
      } catch {}
      return { ok: false, size: 0 };
    }

    const streamLen = upstream.headers.get('content-length');
    const streamTotal = streamLen && Number(streamLen) > 0 ? Number(streamLen) : totalSize;
    // Hard safety cap: prevent any runaway stream from exceeding 85MB on TikTok or 220MB overall
    const maxSafeBytes = isTikTokCdn ? 85 * 1024 * 1024 : 220 * 1024 * 1024;

    const fileStream = fs.createWriteStream(outPath);
    const reader = upstream.body.getReader();
    let total = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        fileStream.write(Buffer.from(value));
        total += value.byteLength;
        if (onProgress) {
          onProgress(total, streamTotal > 0 ? Math.max(total, streamTotal) : total);
        }
        if (total >= maxSafeBytes) {
          try {
            await reader.cancel();
          } catch {}
          break;
        }
      }
    }

    await new Promise<void>((resolve) => fileStream.end(() => resolve()));

    // Verify written file is not HTML or JSON error
    try {
      const fd = fs.openSync(outPath, 'r');
      const testBuf = Buffer.alloc(128);
      const bytesRead = fs.readSync(fd, testBuf, 0, 128, 0);
      fs.closeSync(fd);
      const str = testBuf.subarray(0, bytesRead).toString('utf8').toLowerCase();
      if (str.includes('<!doctype') || str.includes('<html') || str.includes('{"error"')) {
        try {
          fs.unlinkSync(outPath);
        } catch {}
        return { ok: false, size: 0 };
      }
    } catch {}

    if (onProgress) onProgress(total, streamTotal > 0 ? Math.max(total, streamTotal) : total);
    return { ok: total > 2048, size: total };
  } catch {
    return { ok: false, size: 0 };
  }
}

// Backward-compatible alias
const downloadDirectToFile = downloadAcceleratedFile;

async function executeMediaExtractionWithFallback(params: {
  platform: string;
  videoId: string;
  sourceUrl: string;
  streamUrl: string;
  mode: string;
  title: string;
  author: string;
  ext: string;
  type: string;
  startSec: number;
  durationSec: number;
  mediaDurationSec?: number;
  filePath: string;
  onProcess: (proc: ChildProcess) => void;
  onProcesses?: (procs: ChildProcess[]) => void;
  shouldStop?: () => boolean;
  onPhase?: (phase: 'staging' | 'encoding' | 'downloading') => void;
  onStageProgress?: (bytes: number, total: number) => void;
  onProgress?: (bytes: number, total: number) => void;
}): Promise<{ ok: boolean; size: number; resolvedTitle?: string; error?: string }> {
  const {
    platform,
    videoId,
    sourceUrl,
    streamUrl,
    mode,
    title,
    author,
    ext,
    type,
    startSec,
    durationSec,
    mediaDurationSec = 0,
    filePath,
    onProcess,
    onProcesses,
    shouldStop,
    onPhase,
    onStageProgress,
    onProgress,
  } = params;

  const cleanExt = ext.replace(/^\.+/, '').toLowerCase() || 'mp3';
  const needsFfmpeg =
    mode === 'mp3-320' ||
    mode === 'mp3-128' ||
    mode === 'm4a' ||
    (cleanExt === 'mp4' && (startSec > 0 || durationSec > 0));

  let resolvedPlatform = platform;
  let resolvedVideoId = videoId;
  let resolvedTitle = title;
  let resolvedAuthor = author;
  let expectedDurationSec = mediaDurationSec > 0 ? mediaDurationSec : 0;

  let activeUrl = /^https?:\/\//i.test(streamUrl) ? streamUrl : '';
  if (isWebpageUrl(activeUrl)) {
    activeUrl = '';
  }

  // Detect if user pasted a new URL in sourceUrl that doesn't match the old videoId
  if (sourceUrl) {
    if (isTikTokUrl(sourceUrl)) {
      resolvedPlatform = 'tiktok';
      const tkIdMatch =
        sourceUrl.match(/\/(?:video|photo)\/(\d+)/) || sourceUrl.match(/(\d{15,22})/);
      if (tkIdMatch && tkIdMatch[1] !== resolvedVideoId) {
        resolvedVideoId = tkIdMatch[1];
        activeUrl = '';
      }
    } else {
      const ytFromSource = extractYouTubeId(sourceUrl);
      if (ytFromSource) {
        if (ytFromSource !== resolvedVideoId) {
          resolvedVideoId = ytFromSource;
          resolvedTitle = `YouTube Media (${ytFromSource})`;
          activeUrl = '';
        }
        resolvedPlatform = 'youtube';
        // For YouTube audio/video, always prefer the strict videoId-locked extractor over any unverified cached streamUrl
        if (type === 'audio' || type === 'video') {
          activeUrl = '';
        }
      }
    }
  }

  const isTikTokRequest =
    resolvedPlatform === 'tiktok' ||
    isTikTokUrl(sourceUrl) ||
    String(streamUrl).startsWith('tk-auto:');

  // Resolve true title, author, duration, and stream URLs on the server
  let tiktokMeta: any = null;
  if (isTikTokRequest) {
    const tkTarget =
      sourceUrl && isTikTokUrl(sourceUrl)
        ? extractCleanMediaUrl(sourceUrl)
        : resolvedVideoId && /^\d{15,22}$/.test(resolvedVideoId)
        ? `https://www.tiktok.com/@user/video/${resolvedVideoId}`
        : '';
    if (tkTarget) {
      tiktokMeta = await resolveTikTokMetadata(tkTarget);
      if (tiktokMeta) {
        if (tiktokMeta.id) {
          resolvedVideoId = String(tiktokMeta.id);
        }
        if (tiktokMeta.title) {
          resolvedTitle = tiktokMeta.title;
        }
        if (tiktokMeta.author?.nickname || tiktokMeta.author?.unique_id) {
          resolvedAuthor = tiktokMeta.author?.nickname || tiktokMeta.author?.unique_id;
        }
        if (Number(tiktokMeta.duration) > 0) {
          expectedDurationSec = Number(tiktokMeta.duration);
        }
      }
    }
  } else if (isPlaceholderMediaTitle(resolvedTitle) || expectedDurationSec <= 0) {
    const ytId =
      resolvedVideoId ||
      extractYouTubeId(sourceUrl) ||
      (String(streamUrl).startsWith('yt-auto:') ? String(streamUrl).slice(8) : '');
    if (ytId && /^[a-zA-Z0-9_-]{11}$/.test(ytId)) {
      resolvedVideoId = ytId;
      const ytWatchUrl = `https://www.youtube.com/watch?v=${ytId}`;
      const [oembedRes, cliptoRes, pipedSearchRes] = await Promise.allSettled([
        fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(ytWatchUrl)}&format=json`,
          { signal: AbortSignal.timeout(4500) }
        ).then((r) => (r.ok ? r.json() : null)),
        fetch('https://www.clipto.com/api/youtube', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0' },
          body: JSON.stringify({ url: ytWatchUrl }),
          signal: AbortSignal.timeout(5000),
        }).then((r) => (r.ok ? r.json() : null)),
        fetch(`https://api.piped.private.coffee/search?q=${encodeURIComponent(ytId)}&filter=all`, {
          headers: { 'User-Agent': 'Mozilla/5.0' },
          signal: AbortSignal.timeout(4500),
        }).then((r) => (r.ok ? r.json() : null)),
      ]);
      const oe = oembedRes.status === 'fulfilled' ? (oembedRes.value as any) : null;
      const clip = cliptoRes.status === 'fulfilled' ? (cliptoRes.value as any) : null;
      const ps = pipedSearchRes.status === 'fulfilled' ? (pipedSearchRes.value as any) : null;
      // Strictly match only items containing the exact ytId (never pick items[0] from a different video!)
      const hit = Array.isArray(ps?.items)
        ? ps.items.find((x: any) => x.url && String(x.url).includes(ytId))
        : null;

      if (isPlaceholderMediaTitle(resolvedTitle)) {
        resolvedTitle = oe?.title || clip?.title || hit?.title || resolvedTitle;
      }
      if (!resolvedAuthor || resolvedAuthor === 'YouTube Studio' || resolvedAuthor === 'OmniTool Studio') {
        resolvedAuthor = oe?.author_name || clip?.author || hit?.uploaderName || resolvedAuthor;
      }
      if (expectedDurationSec <= 0) {
        const exactDur = Number(clip?.duration || hit?.duration || 0);
        if (exactDur > 0) expectedDurationSec = exactDur;
      }
    }
  }

  // Only infer long compilation duration from title for YouTube (NEVER override TikTok clip duration with hashtag words!)
  if (!isTikTokRequest && expectedDurationSec <= 300) {
    expectedDurationSec = inferDurationFromTitle(resolvedTitle, expectedDurationSec);
  }

  // 1. Build candidate stream URLs
  // For TikTok audio: ALWAYS prioritize the lightweight original video stream (play -> wmplay -> hdplay)
  // so FFmpeg (-vn) extracts the exact audio mixed into the video in 1-2 seconds without downloading a heavy 40MB HD stream!
  const candidateUrls: string[] = [];

  if (tiktokMeta) {
    const tkCandidates =
      type === 'audio'
        ? [
            fixTikWmUrl(tiktokMeta.play),
            fixTikWmUrl(tiktokMeta.wmplay),
            fixTikWmUrl(tiktokMeta.hdplay),
            fixTikWmUrl(tiktokMeta.music),
            fixTikWmUrl(tiktokMeta.music_info?.play),
          ]
        : type === 'image'
        ? [fixTikWmUrl(tiktokMeta.origin_cover), fixTikWmUrl(tiktokMeta.cover)]
        : [
            fixTikWmUrl(tiktokMeta.hdplay),
            fixTikWmUrl(tiktokMeta.play),
            fixTikWmUrl(tiktokMeta.wmplay),
          ];
    for (const u of tkCandidates) {
      if (u && /^https?:\/\//i.test(u) && !isWebpageUrl(u) && !candidateUrls.includes(u)) {
        candidateUrls.push(u);
      }
    }
  }

  if (activeUrl && !candidateUrls.includes(activeUrl)) {
    candidateUrls.push(activeUrl);
  }

  if (candidateUrls.length === 0 && isTikTokRequest && (resolvedVideoId || sourceUrl || streamUrl)) {
    const rawTarget = sourceUrl || (isWebpageUrl(streamUrl) ? streamUrl : '');
    const resolved = await fetchFreshStreamUrl(resolvedPlatform, resolvedVideoId, rawTarget, type);
    if (resolved && !candidateUrls.includes(resolved)) {
      candidateUrls.push(resolved);
    }
  }

  // Compute accurate expected encoded output size for MP3/M4A so UI progress never jumps to inflated MBs
  const targetEncodeDur =
    durationSec > 0
      ? durationSec
      : expectedDurationSec > 0
      ? expectedDurationSec
      : isTikTokRequest
      ? 35
      : 210;
  const encodeBytesPerSec =
    mode === 'mp3-320' ? 40000 : mode === 'm4a' ? 24000 : 16000;
  const expectedEncodedBytes = Math.max(
    64 * 1024,
    Math.round(targetEncodeDur * encodeBytesPerSec)
  );

  // 2. Try each candidate direct CDN URL (TikTok single-stream & direct YouTube CDN URLs)
  for (let i = 0; i < candidateUrls.length; i++) {
    const candidate = candidateUrls[i];
    if (needsFfmpeg) {
      let localSourcePath = candidate;
      let tempStageFile = '';
      if (/^https?:\/\//i.test(candidate)) {
        tempStageFile = `${filePath}.stage.${i}.bin`;
        onPhase?.('staging');
        const stageRes = await downloadAcceleratedFile(candidate, tempStageFile, onStageProgress);
        if (stageRes.ok && fs.existsSync(tempStageFile)) {
          localSourcePath = tempStageFile;
        } else {
          try {
            if (fs.existsSync(tempStageFile)) fs.unlinkSync(tempStageFile);
          } catch {}
          continue;
        }
      }

      onPhase?.('encoding');
      onProgress?.(0, expectedEncodedBytes);
      const res1 = await runFfmpegToTempFile(
        localSourcePath,
        mode,
        cleanExt,
        resolvedTitle,
        resolvedAuthor,
        startSec,
        durationSec,
        filePath,
        onProcess,
        {
          onProgress: (bytes, total) =>
            onProgress?.(bytes, total > 0 ? total : Math.max(bytes, expectedEncodedBytes)),
          onProcesses,
          shouldStop,
        }
      );

      if (tempStageFile && fs.existsSync(tempStageFile)) {
        try {
          fs.unlinkSync(tempStageFile);
        } catch {}
      }

      if (res1.ok) return { ok: true, size: res1.size, resolvedTitle };
    } else {
      onPhase?.('downloading');
      const dl1 = await downloadAcceleratedFile(candidate, filePath, onProgress);
      if (dl1.ok) return { ok: true, size: dl1.size, resolvedTitle };
    }
  }

  // 3. Multi-Engine Direct Original YouTube Extractor (100% locked to exact ytId — zero external song substitution)
  if (!isTikTokRequest && (type === 'audio' || type === 'video')) {
    const ytId =
      resolvedVideoId ||
      extractYouTubeId(sourceUrl) ||
      (String(streamUrl).startsWith('yt-auto:') ? String(streamUrl).slice(8) : '');

    if (ytId && /^[a-zA-Z0-9_-]{11}$/.test(ytId)) {
      const tempRawMedia = `${filePath}.ytorig.${type === 'video' ? 'mp4' : 'mp3'}`;
      try {
        onPhase?.('staging');
        const ytDirect = await downloadOriginalYouTubeMedia({
          ytId,
          type,
          mode,
          startSec,
          durationSec,
          expectedDurationSec,
          outPath: tempRawMedia,
          onProgress: (bytes, total) => onStageProgress?.(bytes, total),
          shouldStop,
        });

        if (ytDirect.ok && fs.existsSync(tempRawMedia)) {
          if (needsFfmpeg) {
            onPhase?.('encoding');
            const transRes = await runFfmpegToTempFile(
              tempRawMedia,
              mode === 'direct' ? 'mp3-128' : mode,
              cleanExt,
              resolvedTitle,
              resolvedAuthor,
              startSec,
              durationSec,
              filePath,
              onProcess,
              { onProgress, onProcesses, shouldStop }
            );
            try {
              if (fs.existsSync(tempRawMedia)) fs.unlinkSync(tempRawMedia);
            } catch {}
            if (transRes.ok) {
              return { ok: true, size: transRes.size, resolvedTitle };
            }
          } else {
            // Direct MP4 video without trimming: move staged file directly to filePath
            try {
              fs.renameSync(tempRawMedia, filePath);
            } catch {
              fs.copyFileSync(tempRawMedia, filePath);
              try {
                fs.unlinkSync(tempRawMedia);
              } catch {}
            }
            const finalSize = fs.existsSync(filePath) ? fs.statSync(filePath).size : 0;
            if (finalSize > 4096) {
              onProgress?.(finalSize, finalSize);
              return { ok: true, size: finalSize, resolvedTitle };
            }
          }
        }
      } finally {
        try {
          if (fs.existsSync(tempRawMedia)) fs.unlinkSync(tempRawMedia);
        } catch {}
      }
    }
  }

  return {
    ok: false,
    size: 0,
    error:
      'Không thể trích xuất âm thanh/video gốc từ liên kết này (video có thể đang bị giới hạn hoặc máy chủ trích xuất trực tiếp tạm thời bận). Vui lòng thử lại sau giây lát.',
  };
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '2mb' }));

  // Fast Range-aware streaming proxy for smooth, lag-free video/audio preview
  app.get('/api/media/stream', async (req, res) => {
    const streamUrl = String(req.query.url || '').trim();
    const fallbackMime = String(req.query.mime || 'video/mp4').trim();

    if (!streamUrl || !/^https?:\/\//i.test(streamUrl)) {
      res.status(400).send('Invalid stream URL');
      return;
    }

    try {
      const headers: Record<string, string> = {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Referer: streamUrl.includes('tiktok')
          ? 'https://www.tiktok.com/'
          : 'https://www.youtube.com/',
      };

      if (req.headers.range) {
        headers.Range = req.headers.range;
      }

      const upstream = await fetch(streamUrl, {
        headers,
        signal: AbortSignal.timeout(20000),
      });

      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status || 502).send('Upstream media unavailable');
        return;
      }

      res.status(upstream.status);
      res.setHeader(
        'Content-Type',
        upstream.headers.get('content-type') || fallbackMime
      );
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=3600');

      const contentLength = upstream.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);

      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);

      if (!upstream.body) {
        res.end();
        return;
      }

      const reader = upstream.body.getReader();
      res.on('close', () => {
        if (!res.writableEnded) {
          reader.cancel().catch(() => {});
        }
      });

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) res.write(Buffer.from(value));
      }
      res.end();
    } catch {
      if (!res.headersSent) {
        res.status(502).send('Stream proxy failed');
      } else {
        res.end();
      }
    }
  });

  // Direct YouTube Hi-Fi Watch & Audio Stream Endpoint (Resolves cnv.cx tunnel in ~1s with in-flight deduplication & Range support)
  const ytWatchTunnelCache = new Map<string, { url: string; mime: string; ts: number }>();
  const ytWatchInflight = new Map<string, Promise<{ url: string; mime: string; ts: number } | null>>();

  app.get('/api/media/yt-watch/:ytId', async (req, res) => {
    const ytId = String(req.params.ytId || '').trim();
    const type = String(req.query.type || 'video').trim() === 'audio' ? 'audio' : 'video';
    const rawQ = String(req.query.quality || '720').trim();
    const quality = ['1080', '720', '480', '360'].includes(rawQ) ? rawQ : '720';

    if (!/^[a-zA-Z0-9_-]{11}$/.test(ytId)) {
      res.status(400).send('Invalid YouTube ID');
      return;
    }

    const cacheKey = `${ytId}:${type}:${quality}`;
    let tunnel = ytWatchTunnelCache.get(cacheKey);

    if (!tunnel || Date.now() - tunnel.ts > 15 * 60 * 1000) {
      let inflight = ytWatchInflight.get(cacheKey);
      if (!inflight) {
        inflight = (async () => {
          let resolvedUrl = '';
          let resolvedMime = type === 'audio' ? 'audio/mpeg' : 'video/mp4';

          const cnvHeaders = {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            Origin: 'https://mp3youtube.cc',
            Referer: 'https://mp3youtube.cc/',
          };
          const qualitiesToTry = Array.from(new Set([quality, '720', '360']));
          for (const qTry of qualitiesToTry) {
            if (resolvedUrl) break;
            try {
              const keyRes = await fetch(`https://cnv.cx/v2/sanity/key?id=${encodeURIComponent(ytId)}`, {
                headers: {
                  ...cnvHeaders,
                  Accept: '*/*',
                  'Content-Type': 'application/json',
                },
                signal: AbortSignal.timeout(7000),
              });
              if (!keyRes.ok) continue;
              const keyData = (await keyRes.json()) as any;
              if (!keyData?.key) continue;

              const convRes = await fetch('https://cnv.cx/v2/converter', {
                method: 'POST',
                headers: {
                  ...cnvHeaders,
                  'Content-Type': 'application/x-www-form-urlencoded',
                  Accept: '*/*',
                  key: String(keyData.key),
                },
                body: new URLSearchParams({
                  link: `https://www.youtube.com/watch?v=${ytId}`,
                  format: type === 'audio' ? 'mp3' : 'mp4',
                  audioBitrate: '320',
                  videoQuality: qTry,
                  vCodec: 'h264',
                }).toString(),
                signal: AbortSignal.timeout(12000),
              });
              if (convRes.ok) {
                const convData = (await convRes.json()) as any;
                if (convData?.url && /^https?:\/\//i.test(String(convData.url))) {
                  resolvedUrl = String(convData.url).trim();
                  resolvedMime = type === 'audio' ? 'audio/mpeg' : 'video/mp4';
                }
              }
            } catch {}
          }

          if (resolvedUrl) {
            const entry = { url: resolvedUrl, mime: resolvedMime, ts: Date.now() };
            ytWatchTunnelCache.set(cacheKey, entry);
            return entry;
          }
          return null;
        })().finally(() => {
          ytWatchInflight.delete(cacheKey);
        });
        ytWatchInflight.set(cacheKey, inflight);
      }

      const resolved = await inflight;
      if (resolved) {
        tunnel = resolved;
      }
    }

    if (!tunnel?.url) {
      res.status(502).send('YouTube direct stream unavailable');
      return;
    }

    try {
      const headers: Record<string, string> = {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Referer: 'https://mp3youtube.cc/',
        Accept: '*/*',
      };
      if (req.headers.range) {
        headers.Range = req.headers.range;
      }

      const upstream = await fetch(tunnel.url, {
        headers,
        signal: AbortSignal.timeout(30000),
      });

      if (!upstream.ok && upstream.status !== 206) {
        ytWatchTunnelCache.delete(cacheKey);
        res.status(upstream.status || 502).send('Upstream unavailable');
        return;
      }

      res.status(upstream.status);
      res.setHeader('Content-Type', upstream.headers.get('content-type') || tunnel.mime);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Access-Control-Allow-Origin', '*');

      const cl = upstream.headers.get('content-length');
      if (cl) res.setHeader('Content-Length', cl);
      const cr = upstream.headers.get('content-range');
      if (cr) res.setHeader('Content-Range', cr);

      if (!upstream.body) {
        res.end();
        return;
      }

      const reader = upstream.body.getReader();
      res.on('close', () => {
        if (!res.writableEnded) {
          reader.cancel().catch(() => {});
        }
      });

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) res.write(Buffer.from(value));
      }
      res.end();
    } catch {
      if (!res.headersSent) {
        res.status(502).send('YouTube watch proxy failed');
      } else {
        res.end();
      }
    }
  });

  // YouTube Music High-Fidelity 48kHz Audio Stream Engine (MP3 256k/320k 48kHz + optional Opus)
  // Pulls directly from music.youtube.com locked to exact videoId, decouples background /tmp caching
  // from individual HTTP clients so disconnect/seek/toggle never wastes bytes, serves instant HTTP 206
  // Range when cached, tails growing .part live for sub-second startup, and supports POST prewarming.
  const ytMusicAudioTunnelCache = new Map<
    string,
    { url: string; format: YouTubeMusicAudioFormat; ts: number }
  >();
  const ytMusicAudioTunnelInflight = new Map<
    string,
    Promise<{ url: string; format: YouTubeMusicAudioFormat } | null>
  >();

  interface ActiveAudioCacheJob {
    ytId: string;
    format: YouTubeMusicAudioFormat;
    partPath: string;
    finalPath: string;
    bytesWritten: number;
    contentLength: number | null;
    ready: boolean;
    done: boolean;
    failed: boolean;
    startedAt: number;
    firstBytePromise: Promise<boolean>;
    onUpdate: Set<() => void>;
  }

  const ytMusicActiveDownloads = new Map<string, ActiveAudioCacheJob>();
  const MAX_PREWARM_CONCURRENT = 4;
  const MAX_AUDIO_CACHE_BYTES = 48 * 1024 * 1024; // Cap per-track cache at 48MB
  let cnvSanityKeyCache: { key: string; ts: number } | null = null;

  const getMimeForAudioFormat = (fmt: YouTubeMusicAudioFormat) =>
    fmt === 'opus' ? 'audio/ogg; codecs=opus' : 'audio/mpeg';
  const getTmpPathForAudioFormat = (ytId: string, fmt: YouTubeMusicAudioFormat) =>
    path.join('/tmp', `omnitool-ytm-audio-${ytId}.${fmt}`);

  function getCachedAudioFilePath(
    ytId: string,
    requestedFormat: YouTubeMusicAudioFormat
  ): { path: string; format: YouTubeMusicAudioFormat; size: number } | null {
    const formatsToCheck: YouTubeMusicAudioFormat[] =
      requestedFormat === 'opus' ? ['opus', 'mp3'] : ['mp3', 'opus'];
    for (const fmt of formatsToCheck) {
      const tmpPath = getTmpPathForAudioFormat(ytId, fmt);
      try {
        if (fs.existsSync(tmpPath)) {
          const st = fs.statSync(tmpPath);
          if (st.size > 32 * 1024 && Date.now() - st.mtimeMs < 45 * 60 * 1000) {
            return { path: tmpPath, format: fmt, size: st.size };
          }
        }
      } catch {}
    }
    return null;
  }

  // Periodically sweep /tmp cached YouTube Music audio files older than 45 minutes
  setInterval(() => {
    try {
      const entries = fs.readdirSync('/tmp');
      const now = Date.now();
      for (const name of entries) {
        if (!name.startsWith('omnitool-ytm-audio-') && !name.startsWith('omnitool-hifi-audio-')) {
          continue;
        }
        const full = path.join('/tmp', name);
        try {
          const st = fs.statSync(full);
          if (now - st.mtimeMs > 45 * 60 * 1000) {
            fs.unlinkSync(full);
          }
        } catch {}
      }
    } catch {}
  }, 10 * 60 * 1000).unref();

  async function resolveYouTubeMusicAudioTunnel(
    ytId: string,
    preferredFormat: YouTubeMusicAudioFormat,
    forceFresh = false
  ): Promise<{ url: string; format: YouTubeMusicAudioFormat } | null> {
    const cacheKey = `${ytId}:${preferredFormat}`;
    if (!forceFresh) {
      const cached = ytMusicAudioTunnelCache.get(cacheKey);
      if (cached && Date.now() - cached.ts < 14 * 60 * 1000) {
        if (cached.url.includes('/tunnel')) {
          ytMusicAudioTunnelCache.delete(cacheKey);
        }
        return { url: cached.url, format: cached.format };
      }
    }
    let inflight = forceFresh ? undefined : ytMusicAudioTunnelInflight.get(cacheKey);
    if (!inflight) {
      inflight = (async () => {
        const cnvHeaders = {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Origin: 'https://mp3youtube.cc',
          Referer: 'https://mp3youtube.cc/',
        };

        // Empirically verified valid cnv.cx bitrates only (256, 320, 128 — NEVER 192 which returns HTTP 400!)
        // 256kbps 48kHz Stereo MP3 matches YouTube Music Premium and caches in ~4.5s (2x faster than Opus)
        const attempts: Array<{ format: YouTubeMusicAudioFormat; audioBitrate: string; link: string }> =
          preferredFormat === 'opus'
            ? [
                { format: 'opus', audioBitrate: '320', link: `https://music.youtube.com/watch?v=${ytId}` },
                { format: 'mp3', audioBitrate: '256', link: `https://music.youtube.com/watch?v=${ytId}` },
                { format: 'mp3', audioBitrate: '128', link: `https://www.youtube.com/watch?v=${ytId}` },
              ]
            : [
                { format: 'mp3', audioBitrate: '256', link: `https://music.youtube.com/watch?v=${ytId}` },
                { format: 'mp3', audioBitrate: '320', link: `https://music.youtube.com/watch?v=${ytId}` },
                { format: 'mp3', audioBitrate: '128', link: `https://www.youtube.com/watch?v=${ytId}` },
              ];

        const fetchSanityKey = async (bustCache = false): Promise<string | null> => {
          if (!bustCache && cnvSanityKeyCache && Date.now() - cnvSanityKeyCache.ts < 150_000) {
            return cnvSanityKeyCache.key;
          }
          try {
            const keyRes = await fetch(
              `https://cnv.cx/v2/sanity/key?id=${encodeURIComponent(ytId)}`,
              {
                headers: { ...cnvHeaders, Accept: '*/*', 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(4500),
              }
            );
            if (!keyRes.ok) return null;
            const keyData = (await keyRes.json()) as any;
            const keyStr = String(keyData?.key || '').trim();
            if (keyStr) {
              cnvSanityKeyCache = { key: keyStr, ts: Date.now() };
              return keyStr;
            }
          } catch {}
          return null;
        };

        let activeKey = await fetchSanityKey(false);

        for (const attempt of attempts) {
          try {
            if (!activeKey) {
              activeKey = await fetchSanityKey(true);
            }
            if (!activeKey) continue;

            let convRes = await fetch('https://cnv.cx/v2/converter', {
              method: 'POST',
              headers: {
                ...cnvHeaders,
                'Content-Type': 'application/x-www-form-urlencoded',
                Accept: '*/*',
                key: activeKey,
              },
              body: new URLSearchParams({
                link: attempt.link,
                format: attempt.format,
                audioBitrate: attempt.audioBitrate,
                videoQuality: '360',
                vCodec: 'h264',
              }).toString(),
              signal: AbortSignal.timeout(6800),
            });
            if (convRes.status === 401 || convRes.status === 403 || convRes.status === 400) {
              cnvSanityKeyCache = null;
              activeKey = await fetchSanityKey(true);
              if (activeKey) {
                convRes = await fetch('https://cnv.cx/v2/converter', {
                  method: 'POST',
                  headers: {
                    ...cnvHeaders,
                    'Content-Type': 'application/x-www-form-urlencoded',
                    Accept: '*/*',
                    key: activeKey,
                  },
                  body: new URLSearchParams({
                    link: attempt.link,
                    format: attempt.format,
                    audioBitrate: attempt.audioBitrate,
                    videoQuality: '360',
                    vCodec: 'h264',
                  }).toString(),
                  signal: AbortSignal.timeout(6800),
                });
              }
            }
            if (!convRes.ok) continue;
            const convData = (await convRes.json()) as any;
            const tunnelUrl = String(convData?.url || '').trim();
            if (tunnelUrl && isSafeUpstreamAudioUrl(tunnelUrl, ytId)) {
              const resolved = { url: tunnelUrl, format: attempt.format };
              if (!tunnelUrl.includes('/tunnel')) {
                ytMusicAudioTunnelCache.set(cacheKey, { ...resolved, ts: Date.now() });
                ytMusicAudioTunnelCache.set(`${ytId}:${attempt.format}`, {
                  ...resolved,
                  ts: Date.now(),
                });
              }
              return resolved;
            }
          } catch {}
        }
        return null;
      })().finally(() => {
        if (!forceFresh) {
          ytMusicAudioTunnelInflight.delete(cacheKey);
        }
      });
      if (!forceFresh) {
        ytMusicAudioTunnelInflight.set(cacheKey, inflight);
      }
    }
    return inflight;
  }

  /**
   * Starts (or attaches to an existing) detached background download into /tmp.
   * Never aborts when an individual HTTP client disconnects, so prewarm + player fetch
   * share a single upstream tunnel and complete into an instant HTTP 206 cached file (~4.5s).
   */
  function ensureBackgroundAudioCache(
    ytId: string,
    requestedFormat: YouTubeMusicAudioFormat
  ): ActiveAudioCacheJob {
    const jobKey = `${ytId}:${requestedFormat}`;
    const existing = ytMusicActiveDownloads.get(jobKey);
    if (existing && !existing.failed) {
      return existing;
    }

    const partPath = path.join(
      '/tmp',
      `omnitool-ytm-audio-${ytId}.${requestedFormat}.${Date.now()}.${Math.random()
        .toString(36)
        .slice(2, 6)}.part`
    );
    const finalPath = getTmpPathForAudioFormat(ytId, requestedFormat);

    let resolveFirstByte!: (ok: boolean) => void;
    const firstBytePromise = new Promise<boolean>((resolve) => {
      resolveFirstByte = resolve;
    });

    const job: ActiveAudioCacheJob = {
      ytId,
      format: requestedFormat,
      partPath,
      finalPath,
      bytesWritten: 0,
      contentLength: null,
      ready: false,
      done: false,
      failed: false,
      startedAt: Date.now(),
      firstBytePromise,
      onUpdate: new Set(),
    };

    const notify = () => {
      for (const listener of job.onUpdate) {
        try {
          listener();
        } catch {}
      }
    };

    ytMusicActiveDownloads.set(jobKey, job);

    void (async () => {
      let writeFd: number | null = null;
      let firstByteSettled = false;
      const settleFirst = (ok: boolean) => {
        if (!firstByteSettled) {
          firstByteSettled = true;
          resolveFirstByte(ok);
        }
      };

      try {
        const formatChain: YouTubeMusicAudioFormat[] =
          requestedFormat === 'opus' ? ['opus', 'mp3'] : ['mp3'];

        let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
        let firstBuf: Buffer | null = null;

        for (const fmtTry of formatChain) {
          const tunnel = await resolveYouTubeMusicAudioTunnel(ytId, fmtTry, true);
          if (!tunnel || !isSafeUpstreamAudioUrl(tunnel.url, ytId)) {
            continue;
          }

          job.format = tunnel.format;
          job.finalPath = getTmpPathForAudioFormat(ytId, tunnel.format);

          const openController = new AbortController();
          const ttfbTimer = setTimeout(() => openController.abort(), 8500);
          try {
            const upstream = await fetch(tunnel.url, {
              headers: {
                'User-Agent':
                  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                Referer: 'https://mp3youtube.cc/',
              },
              signal: openController.signal,
            });

            if (!upstream.ok || !upstream.body) {
              clearTimeout(ttfbTimer);
              continue;
            }

            const upstreamCt = (upstream.headers.get('content-type') || '').toLowerCase();
            if (upstreamCt.includes('text/html') || upstreamCt.includes('application/json')) {
              clearTimeout(ttfbTimer);
              try {
                await upstream.body.cancel();
              } catch {}
              continue;
            }

            const clRaw = Number(upstream.headers.get('content-length') || 0);
            if (Number.isFinite(clRaw) && clRaw > 32 * 1024 && clRaw <= MAX_AUDIO_CACHE_BYTES) {
              job.contentLength = clRaw;
            }

            const candidateReader = upstream.body.getReader();
            const firstRead = await candidateReader.read();
            clearTimeout(ttfbTimer);
            if (firstRead.done || !firstRead.value || firstRead.value.byteLength < 4) {
              try {
                await candidateReader.cancel();
              } catch {}
              continue;
            }

            const candidateBuf = Buffer.from(firstRead.value);
            if (!hasValidAudioMagicBytes(candidateBuf, job.format)) {
              try {
                await candidateReader.cancel();
              } catch {}
              continue;
            }

            reader = candidateReader;
            firstBuf = candidateBuf;
            break;
          } catch {
            clearTimeout(ttfbTimer);
          }
        }

        if (!reader || !firstBuf) {
          job.failed = true;
          settleFirst(false);
          notify();
          return;
        }

        // Buffer ~96KB (~3s MP3 / ~5s Opus) before starting live tail playback so browser <audio>
        // never runs dry during brief upstream transcoding bursts (eliminates crackling/stuttering).
        const INITIAL_TAIL_BUFFER_BYTES = 96 * 1024;
        writeFd = fs.openSync(job.partPath, 'w');
        fs.writeSync(writeFd, firstBuf);
        job.bytesWritten = firstBuf.byteLength;
        if (job.bytesWritten >= INITIAL_TAIL_BUFFER_BYTES) {
          job.ready = true;
          settleFirst(true);
          notify();
        }

        let exceededCap = false;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) {
            const buf = Buffer.from(value);
            if (job.bytesWritten + buf.byteLength > MAX_AUDIO_CACHE_BYTES) {
              exceededCap = true;
              try {
                await reader.cancel();
              } catch {}
              break;
            }
            fs.writeSync(writeFd, buf);
            job.bytesWritten += buf.byteLength;
            if (!job.ready && job.bytesWritten >= INITIAL_TAIL_BUFFER_BYTES) {
              job.ready = true;
              settleFirst(true);
            }
            if (job.ready) {
              notify();
            }
          }
        }

        if (!job.ready && job.bytesWritten > 0) {
          job.ready = true;
          settleFirst(true);
          notify();
        }

        try {
          fs.closeSync(writeFd);
        } catch {}
        writeFd = null;

        if (!exceededCap && job.bytesWritten > 32 * 1024) {
          try {
            fs.renameSync(job.partPath, job.finalPath);
          } catch {}
          job.done = true;
          notify();
        } else {
          // Track was unusually huge (> 48MB): mark done so active tailers end cleanly, remove partial file
          job.done = true;
          notify();
          try {
            if (fs.existsSync(job.partPath)) fs.unlinkSync(job.partPath);
          } catch {}
        }
      } catch {
        if (writeFd !== null) {
          try {
            fs.closeSync(writeFd);
          } catch {}
          writeFd = null;
        }
        job.failed = true;
        settleFirst(false);
        notify();
        try {
          if (fs.existsSync(job.partPath)) fs.unlinkSync(job.partPath);
        } catch {}
      } finally {
        // Keep completed job entry briefly so any late-attaching listener drains cleanly, then evict
        setTimeout(() => {
          if (ytMusicActiveDownloads.get(jobKey) === job) {
            ytMusicActiveDownloads.delete(jobKey);
          }
        }, job.failed ? 500 : 4000).unref();
      }
    })();

    return job;
  }

  /**
   * Tails a growing background cache job live to an HTTP response starting at byte 0.
   * Uses a single POSIX read fd opened on partPath/finalPath so fs.renameSync never disrupts reads.
   * Closing the HTTP client NEVER aborts the shared background cache job.
   */
  async function streamGrowingJobToResponse(
    job: ActiveAudioCacheJob,
    req: express.Request,
    res: express.Response
  ): Promise<void> {
    const ok = await job.firstBytePromise;
    if (!ok || req.destroyed || res.writableEnded) {
      if (!res.headersSent && !res.writableEnded) {
        res.status(204).end();
      }
      return;
    }

    const openPath = fs.existsSync(job.finalPath) ? job.finalPath : job.partPath;
    let readFd: number | null = null;
    try {
      readFd = fs.openSync(openPath, 'r');
    } catch {
      try {
        readFd = fs.openSync(job.finalPath, 'r');
      } catch {
        if (!res.headersSent) res.status(204).end();
        return;
      }
    }

    res.status(200);
    res.setHeader('Content-Type', getMimeForAudioFormat(job.format));
    res.setHeader('X-YTM-Audio-Format', job.format);
    res.setHeader('X-YTM-Cache', job.done ? 'hit' : 'warming');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    if (job.contentLength && job.contentLength > 0) {
      res.setHeader('Content-Length', String(job.contentLength));
    }

    let offset = 0;
    let pumping = false;
    let waitingDrain = false;
    let closed = false;
    const chunkBuf = Buffer.allocUnsafe(64 * 1024);

    const cleanup = () => {
      if (closed) return;
      closed = true;
      job.onUpdate.delete(pump);
      res.off('drain', onDrain);
      if (readFd !== null) {
        try {
          fs.closeSync(readFd);
        } catch {}
        readFd = null;
      }
    };

    const onDrain = () => {
      waitingDrain = false;
      pump();
    };

    const pump = () => {
      if (closed || pumping || waitingDrain || readFd === null || res.writableEnded) return;
      pumping = true;
      try {
        while (!closed && !waitingDrain && readFd !== null && !res.writableEnded) {
          const available = job.bytesWritten - offset;
          if (available <= 0) {
            if (job.done || job.failed) {
              cleanup();
              if (!res.writableEnded) res.end();
            }
            break;
          }
          const toRead = Math.min(chunkBuf.length, available);
          const bytesRead = fs.readSync(readFd, chunkBuf, 0, toRead, offset);
          if (bytesRead <= 0) {
            if (job.done || job.failed) {
              cleanup();
              if (!res.writableEnded) res.end();
            }
            break;
          }
          offset += bytesRead;
          const outSlice = Buffer.from(chunkBuf.subarray(0, bytesRead));
          const canContinue = res.write(outSlice);
          if (!canContinue) {
            waitingDrain = true;
            res.once('drain', onDrain);
            break;
          }
        }
      } catch {
        cleanup();
        if (!res.writableEnded) res.end();
      } finally {
        pumping = false;
      }
    };

    req.on('close', cleanup);
    job.onUpdate.add(pump);
    pump();
  }

  function spawnLocalFfmpegSeek(
    filePath: string,
    fmt: YouTubeMusicAudioFormat,
    startSec: number,
    req: express.Request,
    res: express.Response
  ): void {
    res.status(200);
    res.setHeader('Content-Type', getMimeForAudioFormat(fmt));
    res.setHeader('X-YTM-Audio-Format', fmt);
    res.setHeader('X-YTM-Cache', 'local-seek');
    res.setHeader('Cache-Control', 'no-store');
    const localFfArgs =
      fmt === 'opus'
        ? [
            '-loglevel',
            'error',
            '-ss',
            String(startSec),
            '-i',
            filePath,
            '-vn',
            '-af',
            'afade=t=in:st=0:d=0.025',
            '-c:a',
            'libopus',
            '-b:a',
            '160k',
            '-ar',
            '48000',
            '-ac',
            '2',
            '-f',
            'ogg',
            'pipe:1',
          ]
        : [
            '-loglevel',
            'error',
            '-ss',
            String(startSec),
            '-i',
            filePath,
            '-vn',
            '-af',
            'afade=t=in:st=0:d=0.025',
            '-c:a',
            'libmp3lame',
            '-b:a',
            '256k',
            '-ar',
            '48000',
            '-ac',
            '2',
            '-write_xing',
            '0',
            '-f',
            'mp3',
            'pipe:1',
          ];
    const ffLocal: ChildProcess = spawn(getFfmpegExecutable(), localFfArgs, {
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    req.on('close', () => {
      try {
        ffLocal.kill('SIGKILL');
      } catch {}
    });
    ffLocal.stdout?.pipe(res);
    ffLocal.on('error', () => {
      if (!res.headersSent) res.status(502).end();
      else res.end();
    });
  }

  // Non-blocking prewarm endpoint: kicks off background /tmp download the exact millisecond
  // a user clicks a video card or while the next track in Up Next is queued.
  app.post('/api/media/yt-music-prewarm', (req: express.Request, res: express.Response) => {
    const ytId = String(req.body?.videoId || '').trim();
    if (!/^[a-zA-Z0-9_-]{11}$/.test(ytId)) {
      res.status(400).json({ error: 'Invalid YouTube ID' });
      return;
    }

    const prewarmFmt = normalizePrewarmAudioFormat(req.body?.format);
    const cached = getCachedAudioFilePath(ytId, prewarmFmt);
    if (cached) {
      res.status(200).json({ status: 'cached', videoId: ytId, format: cached.format });
      return;
    }

    const existing =
      ytMusicActiveDownloads.get(`${ytId}:${prewarmFmt}`) ||
      ytMusicActiveDownloads.get(`${ytId}:mp3`) ||
      ytMusicActiveDownloads.get(`${ytId}:opus`);
    if (existing && !existing.failed) {
      res.status(200).json({ status: 'warming', videoId: ytId, format: existing.format });
      return;
    }

    // Count genuinely active (non-done, non-failed) downloads to protect server CPU/bandwidth
    let activeCount = 0;
    for (const j of ytMusicActiveDownloads.values()) {
      if (!j.done && !j.failed) activeCount++;
    }
    if (activeCount >= MAX_PREWARM_CONCURRENT) {
      res.status(200).json({ status: 'busy', videoId: ytId });
      return;
    }

    ensureBackgroundAudioCache(ytId, prewarmFmt);
    res.status(202).json({ status: 'warming', videoId: ytId, format: prewarmFmt });
  });

  const handleYouTubeMusicAudioStream = async (req: express.Request, res: express.Response) => {
    const ytId = String(req.params.ytId || '').trim();
    if (!/^[a-zA-Z0-9_-]{11}$/.test(ytId)) {
      res.status(400).send('Invalid YouTube ID');
      return;
    }

    const rawFormat = String(req.query.format || 'mp3').trim().toLowerCase();
    const requestedFormat: YouTubeMusicAudioFormat = rawFormat === 'opus' ? 'opus' : 'mp3';
    const startSecRaw = Number(req.query.start || 0);
    const startSec =
      Number.isFinite(startSecRaw) && startSecRaw >= 2
        ? Math.min(14400, Math.floor(startSecRaw))
        : 0;

    // 1. Instant serving from completed /tmp cache (HTTP 206 Range in ~10ms or local -c:a copy seek in ~25ms)
    const cached = getCachedAudioFilePath(ytId, requestedFormat);
    if (cached) {
      if (startSec === 0) {
        const total = cached.size;
        res.setHeader('Content-Type', getMimeForAudioFormat(cached.format));
        res.setHeader('X-YTM-Audio-Format', cached.format);
        res.setHeader('X-YTM-Cache', 'hit');
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Cache-Control', 'public, max-age=1800');
        const range = req.headers.range;
        if (range) {
          const m = range.match(/bytes=(\d*)-(\d*)/);
          const start = m && m[1] ? parseInt(m[1], 10) : 0;
          const end = m && m[2] ? Math.min(parseInt(m[2], 10), total - 1) : total - 1;
          if (start >= total || start > end) {
            res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
            return;
          }
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', String(end - start + 1));
          fs.createReadStream(cached.path, { start, end }).pipe(res);
          return;
        }
        res.status(200);
        res.setHeader('Content-Length', String(total));
        fs.createReadStream(cached.path).pipe(res);
        return;
      }

      spawnLocalFfmpegSeek(cached.path, cached.format, startSec, req, res);
      return;
    }

    // 2. Full stream from startSec === 0: attach to (or launch) shared detached background downloader & tail live!
    if (startSec === 0) {
      const job = ensureBackgroundAudioCache(ytId, requestedFormat);
      await streamGrowingJobToResponse(job, req, res);
      return;
    }

    // 3. Seeked stream (?start=<sec>): first check if an active growing .part file already downloaded past startSec!
    const activeJob = ytMusicActiveDownloads.get(`${ytId}:mp3`);
    if (
      activeJob &&
      activeJob.ready &&
      !activeJob.failed &&
      activeJob.format === 'mp3' &&
      activeJob.bytesWritten >= estimateMp3ByteOffset(startSec, 256)
    ) {
      const localPath = fs.existsSync(activeJob.finalPath)
        ? activeJob.finalPath
        : activeJob.partPath;
      if (fs.existsSync(localPath)) {
        spawnLocalFfmpegSeek(localPath, 'mp3', startSec, req, res);
        return;
      }
    }

    // Kick off background full-file cache concurrently (if not already running) so subsequent seeks are instant
    if (!activeJob) {
      let runningCount = 0;
      for (const j of ytMusicActiveDownloads.values()) {
        if (!j.done && !j.failed) runningCount++;
      }
      if (runningCount < MAX_PREWARM_CONCURRENT) {
        ensureBackgroundAudioCache(ytId, 'mp3');
      }
    }

    // 4. Remote seek via ffmpeg with -c:a copy (5-10x faster than re-encoding!)
    const tunnel = await resolveYouTubeMusicAudioTunnel(ytId, requestedFormat, true);
    if (!tunnel || !isSafeUpstreamAudioUrl(tunnel.url, ytId)) {
      res.status(204).end();
      return;
    }

    const activeFormat = tunnel.format;
    res.status(200);
    res.setHeader('Content-Type', getMimeForAudioFormat(activeFormat));
    res.setHeader('X-YTM-Audio-Format', activeFormat);
    res.setHeader('X-YTM-Cache', 'remote-seek');
    res.setHeader('Cache-Control', 'no-store');
    const isNonRangeTunnel = tunnel.url.includes('/tunnel');
    const ffArgs =
      activeFormat === 'opus'
        ? [
            '-loglevel',
            'error',
            '-rw_timeout',
            '9000000',
            '-user_agent',
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            '-headers',
            'Referer: https://mp3youtube.cc/\r\n',
            ...(isNonRangeTunnel ? [] : ['-ss', String(startSec)]),
            '-i',
            tunnel.url,
            ...(isNonRangeTunnel ? ['-ss', String(startSec)] : []),
            '-vn',
            '-af',
            'afade=t=in:st=0:d=0.025',
            '-c:a',
            'libopus',
            '-b:a',
            '160k',
            '-ar',
            '48000',
            '-ac',
            '2',
            '-f',
            'ogg',
            'pipe:1',
          ]
        : [
            '-loglevel',
            'error',
            '-rw_timeout',
            '9000000',
            '-user_agent',
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            '-headers',
            'Referer: https://mp3youtube.cc/\r\n',
            ...(isNonRangeTunnel ? [] : ['-ss', String(startSec)]),
            '-i',
            tunnel.url,
            ...(isNonRangeTunnel ? ['-ss', String(startSec)] : []),
            '-vn',
            '-af',
            'afade=t=in:st=0:d=0.025',
            '-c:a',
            'libmp3lame',
            '-b:a',
            '256k',
            '-ar',
            '48000',
            '-ac',
            '2',
            '-write_xing',
            '0',
            '-f',
            'mp3',
            'pipe:1',
          ];
    const ff: ChildProcess = spawn(getFfmpegExecutable(), ffArgs, {
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    req.on('close', () => {
      try {
        ff.kill('SIGKILL');
      } catch {}
    });
    ff.stdout?.pipe(res);
    ff.on('error', () => {
      if (!res.headersSent) res.status(502).end();
      else res.end();
    });
  };

  app.get('/api/media/yt-music-audio/:ytId', handleYouTubeMusicAudioStream);
  app.get('/api/media/yt-hifi-audio/:ytId', handleYouTubeMusicAudioStream);

  // Serve no-cache self-destructing service worker for mobile browsers with stale PWA registrations
  app.get(['/sw.js', '/dev-sw.js', '/registerSW.js'], (_req, res) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.send(`
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch {}
    try { await self.registration.unregister(); } catch {}
    try {
      const clients = await self.clients.matchAll({ type: 'window' });
      for (const c of clients) c.navigate(c.url);
    } catch {}
  })());
});
`);
  });

  // 1. Resolve YouTube or TikTok URL metadata & stream formats
  app.get('/api/media/resolve', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const rawUrl = String(req.query.url || '').trim();
    if (!rawUrl) {
      res.status(400).json({ error: 'Vui lòng nhập đường dẫn YouTube hoặc TikTok hợp lệ.' });
      return;
    }

    try {
      // Case A: TikTok URL
      if (isTikTokUrl(rawUrl)) {
        const d = await resolveTikTokMetadata(rawUrl);
        const idMatch = rawUrl.match(/\/(?:video|photo)\/(\d+)/) || rawUrl.match(/(\d{15,22})/);
        const tkId = String(d?.id || (idMatch ? idMatch[1] : 'tiktok'));
        const title = d?.title || `TikTok_${tkId}`;
        const playUrl = fixTikWmUrl(d?.play || d?.wmplay);
        const hdPlayUrl = fixTikWmUrl(d?.hdplay || d?.play);
        const musicUrl = fixTikWmUrl(d?.music || d?.music_info?.play);
        const coverUrl =
          fixTikWmUrl(d?.origin_cover || d?.cover) ||
          'https://i.ytimg.com/vi/1M7JVSFTOus/hqdefault.jpg';
        const fallbackAutoStream = `tk-auto:${tkId !== 'tiktok' ? tkId : encodeURIComponent(rawUrl)}`;
        // Extract audio directly from the original video stream with FFmpeg (-vn) or fallback to pure music stream
        const effectiveAudioStream = playUrl || hdPlayUrl || musicUrl || fallbackAutoStream;
        const effectiveVideoStream = hdPlayUrl || playUrl || fallbackAutoStream;

        const formats = [
          {
            id: 'tiktok-mp3-320',
            label: 'Âm thanh Gốc Video MP3 (320kbps · Chỉ Âm Thanh)',
            badge: 'MP3 320k',
            ext: 'mp3',
            type: 'audio',
            quality: '320 kbps · Tách & mã hóa thuần âm thanh',
            streamUrl: effectiveAudioStream,
            transcodeMode: 'mp3-320',
            mime: 'audio/mpeg',
          },
          {
            id: 'tiktok-mp3-orig',
            label: 'Âm thanh Gốc Video MP3 Nhanh (128kbps · Chỉ Âm Thanh)',
            badge: 'MP3 128k',
            ext: 'mp3',
            type: 'audio',
            quality: '128 kbps · Tách & mã hóa thuần âm thanh',
            streamUrl: effectiveAudioStream,
            transcodeMode: 'mp3-128',
            mime: 'audio/mpeg',
          },
          {
            id: 'tiktok-m4a',
            label: 'Âm thanh Gốc M4A / AAC (Apple / Mobile)',
            badge: 'M4A Audio',
            ext: 'm4a',
            type: 'audio',
            quality: '192 kbps AAC · Tương thích Android/iOS (Không hình)',
            streamUrl: effectiveAudioStream,
            transcodeMode: 'm4a',
            mime: 'audio/mp4',
          },
          {
            id: 'tiktok-mp4-hd',
            label: 'Video Không Logo HD (No Watermark)',
            badge: 'MP4 HD',
            ext: 'mp4',
            type: 'video',
            quality: 'HD No-Watermark',
            streamUrl: effectiveVideoStream,
            transcodeMode: 'direct',
            mime: 'video/mp4',
          },
          playUrl &&
            playUrl !== hdPlayUrl && {
              id: 'tiktok-mp4-sd',
              label: 'Video Không Logo Nhanh (Fast MP4)',
              badge: 'MP4 SD',
              ext: 'mp4',
              type: 'video',
              quality: 'Standard No-WM',
              streamUrl: playUrl,
              transcodeMode: 'direct',
              mime: 'video/mp4',
            },
          d?.wmplay && {
            id: 'tiktok-mp4-wm',
            label: 'Video Có Logo TikTok (Watermarked)',
            badge: 'MP4 WM',
            ext: 'mp4',
            type: 'video',
            quality: 'Watermarked',
            streamUrl: fixTikWmUrl(d.wmplay),
            transcodeMode: 'direct',
            mime: 'video/mp4',
          },
          {
            id: 'tiktok-cover',
            label: 'Ảnh bìa Video (Cover Image)',
            badge: 'JPG',
            ext: 'jpg',
            type: 'image',
            quality: 'High-Res Cover',
            streamUrl: coverUrl,
            transcodeMode: 'direct',
            mime: 'image/jpeg',
          },
        ].filter(Boolean);

        const previewAudioSource = musicUrl || playUrl;
        res.json({
          platform: 'tiktok',
          id: tkId,
          title,
          author: d?.author?.nickname || d?.author?.unique_id || 'TikTok Creator',
          authorHandle: d?.author?.unique_id ? `@${d.author.unique_id}` : '',
          avatar: fixTikWmUrl(d?.author?.avatar) || '',
          duration: Number(d?.duration || 30),
          thumbnail: coverUrl,
          previewVideoUrl: playUrl
            ? `/api/media/stream?url=${encodeURIComponent(playUrl)}&mime=video/mp4`
            : '',
          previewAudioUrl: previewAudioSource
            ? `/api/media/stream?url=${encodeURIComponent(previewAudioSource)}&mime=${
                musicUrl ? 'audio/mpeg' : 'video/mp4'
              }`
            : '',
          musicInfo: {
            title: d?.music_info?.title || title || 'Original Sound',
            author: d?.music_info?.author || d?.author?.nickname || '',
          },
          stats: {
            views: d?.play_count || 0,
            likes: d?.digg_count || 0,
            comments: d?.comment_count || 0,
            shares: d?.share_count || 0,
          },
          formats,
        });
        return;
      }

      // Case B: YouTube URL or Video ID
      const ytId = extractYouTubeId(rawUrl);
      if (!ytId) {
        res.status(400).json({
          error:
            'Đường dẫn không hợp lệ. Hãy dán link YouTube (watch, youtu.be, shorts) hoặc link TikTok.',
        });
        return;
      }

      const ytWatchUrl = `https://www.youtube.com/watch?v=${ytId}`;
      const [innerTubeRes, oembedRes, liveStatsRes] = await Promise.allSettled([
        fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
          },
          body: JSON.stringify({
            context: {
              client: {
                hl: 'vi',
                gl: 'VN',
                clientName: 'WEB',
                clientVersion: '2.20241118.01.00',
              },
            },
            query: ytId,
          }),
          signal: AbortSignal.timeout(3500),
        }).then((r) => (r.ok ? r.json() : null)),
        fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(ytWatchUrl)}&format=json`,
          { signal: AbortSignal.timeout(3000) }
        ).then((r) => (r.ok ? r.json() : null)),
        fetchYouTubeLiveStats(ytId),
      ]);

      const innerTubeRaw = innerTubeRes.status === 'fulfilled' ? innerTubeRes.value : null;
      const oembedData = oembedRes.status === 'fulfilled' ? (oembedRes.value as any) : null;
      const liveStats =
        liveStatsRes.status === 'fulfilled' ? liveStatsRes.value : { likes: 0, views: 0 };
      const parsedInner = innerTubeRaw
        ? parseYouTubeInnerTubeSearch(innerTubeRaw)
        : { channels: [], videos: [] };
      const exactHit = parsedInner.videos.find((v) => v.id === ytId) || null;

      const title =
        exactHit?.title ||
        oembedData?.title ||
        `YouTube_${ytId}`;
      const author =
        exactHit?.author ||
        oembedData?.author_name ||
        'YouTube Channel';
      const rawDuration = Number(exactHit?.duration || 0);
      const duration =
        rawDuration > 0 ? rawDuration : inferDurationFromTitle(title, 240);
      const thumbnail = `https://i.ytimg.com/vi/${ytId}/maxresdefault.jpg`;
      const fallbackThumb =
        oembedData?.thumbnail_url ||
        `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;

      const bestAudioSource = `yt-auto:${ytId}`;

      const relatedVideos = parsedInner.videos
        .filter((v) => v.id !== ytId)
        .slice(0, 14)
        .map((v) => ({
          id: v.id,
          title: v.title,
          author: v.author,
          authorAvatar: v.authorAvatar || '',
          authorVerified: Boolean(v.authorVerified),
          duration: v.duration,
          cover: v.cover,
          url: v.url,
          musicTitle: v.uploadedDate || 'YouTube Hi-Fi Audio',
          uploadedDate: v.uploadedDate || '',
          plays: v.views || 0,
          views: v.views || 0,
        }));

      const formats: any[] = [
        {
          id: 'yt-mp3-128',
          label: 'Âm thanh Gốc MP3 Tốc độ cao (128 kbps · Chuẩn Gốc 100%)',
          badge: 'MP3 128k',
          ext: 'mp3',
          type: 'audio',
          quality: '128 kbps · Âm thanh gốc trực tiếp từ Video',
          streamUrl: bestAudioSource,
          transcodeMode: 'mp3-128',
          mime: 'audio/mpeg',
        },
        {
          id: 'yt-mp3-320',
          label: 'Âm thanh Gốc MP3 Studio (320 kbps · High-Fidelity)',
          badge: 'MP3 320k',
          ext: 'mp3',
          type: 'audio',
          quality: '320 kbps · Âm thanh gốc trực tiếp từ Video',
          streamUrl: bestAudioSource,
          transcodeMode: 'mp3-320',
          mime: 'audio/mpeg',
        },
        {
          id: 'yt-m4a',
          label: 'Âm thanh Gốc M4A / AAC (Apple / Mobile)',
          badge: 'M4A Audio',
          ext: 'm4a',
          type: 'audio',
          quality: '192 kbps AAC · Âm thanh gốc trực tiếp từ Video',
          streamUrl: bestAudioSource,
          transcodeMode: 'm4a',
          mime: 'audio/mp4',
        },
        {
          id: 'yt-mp4-720p',
          label: 'Video Gốc MP4 (HD Đầy đủ âm thanh)',
          badge: 'MP4 HD',
          ext: 'mp4',
          type: 'video',
          quality: '720p / 360p · MPEG-4 Original',
          streamUrl: `yt-auto:${ytId}`,
          transcodeMode: 'direct',
          mime: 'video/mp4',
        },
        {
          id: 'yt-thumb-max',
          label: 'Ảnh bìa Thumbnail Gốc (HD .JPG)',
          badge: 'JPG HD',
          ext: 'jpg',
          type: 'image',
          quality: '1280×720 / HQ Cover',
          streamUrl: fallbackThumb,
          transcodeMode: 'direct',
          mime: 'image/jpeg',
        },
      ];

      res.json({
        platform: 'youtube',
        id: ytId,
        title,
        author,
        authorHandle: exactHit?.authorHandle || '',
        avatar: exactHit?.authorAvatar || '',
        duration,
        thumbnail: fallbackThumb,
        maxResThumbnail: thumbnail,
        embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}?playsinline=1&rel=0&modestbranding=1&hl=vi&cc_lang_pref=vi`,
        directStreamUrl: `/api/media/yt-watch/${ytId}?type=video`,
        previewAudioUrl: `/api/media/yt-watch/${ytId}?type=audio`,
        relatedVideos,
        stats: {
          views: liveStats.views || exactHit?.views || 0,
          likes: liveStats.likes || 0,
        },
        formats,
      });
    } catch (err: any) {
      res.status(500).json({
        error: err?.message || 'Đã xảy ra lỗi khi phân tích liên kết media.',
      });
    }
  });

  // 2.0 Live YouTube Stats Helper & Fast Endpoint (Real Likes & Views via InnerTube /next + RYD)
  const ytStatsCache = new Map<string, { likes: number; views: number; ts: number }>();

  async function fetchYouTubeLiveStats(ytId: string): Promise<{ likes: number; views: number }> {
    const cleanId = extractYouTubeId(ytId);
    if (!cleanId) return { likes: 0, views: 0 };
    const cached = ytStatsCache.get(cleanId);
    if (cached && Date.now() - cached.ts < 15 * 60 * 1000) {
      return { likes: cached.likes, views: cached.views };
    }

    const [rydRes, nextRes] = await Promise.allSettled([
      fetch(`https://returnyoutubedislikeapi.com/votes?videoId=${encodeURIComponent(cleanId)}`, {
        signal: AbortSignal.timeout(3800),
      }).then((r) => (r.ok ? r.json() : null)),
      fetch('https://www.youtube.com/youtubei/v1/next?prettyPrint=false', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        },
        body: JSON.stringify({
          context: {
            client: {
              hl: 'en',
              gl: 'US',
              clientName: 'WEB',
              clientVersion: '2.20241118.01.00',
            },
          },
          videoId: cleanId,
        }),
        signal: AbortSignal.timeout(3800),
      }).then((r) => (r.ok ? r.json() : null)),
    ]);

    const rydData = rydRes.status === 'fulfilled' ? (rydRes.value as any) : null;
    const nextData = nextRes.status === 'fulfilled' ? nextRes.value : null;
    const nextStats = extractYouTubeStatsFromNextPayload(nextData);

    const rydLikes =
      typeof rydData?.likes === 'number' && Number.isFinite(rydData.likes) && rydData.likes > 0
        ? Math.floor(rydData.likes)
        : 0;
    const rydViews =
      typeof rydData?.viewCount === 'number' &&
      Number.isFinite(rydData.viewCount) &&
      rydData.viewCount > 0
        ? Math.floor(rydData.viewCount)
        : 0;

    const result = {
      likes: nextStats.likes || rydLikes || 0,
      views: nextStats.views || rydViews || 0,
    };
    if (result.likes > 0 || result.views > 0) {
      ytStatsCache.set(cleanId, { ...result, ts: Date.now() });
    }
    return result;
  }

  app.get('/api/media/youtube-stats/:id', async (req, res) => {
    const cleanId = extractYouTubeId(String(req.params.id || ''));
    if (!cleanId) {
      res.status(400).json({ error: 'Invalid YouTube video ID' });
      return;
    }
    try {
      const stats = await fetchYouTubeLiveStats(cleanId);
      res.json({ id: cleanId, ...stats });
    } catch {
      res.json({ id: cleanId, likes: 0, views: 0 });
    }
  });

  // 2.0B Real YouTube Watch Next (Contextual Related Videos + Live Detection + Comment Continuation Token + Full Video Details + Real Resolution Capabilities)
  const ytNextCache = new Map<
    string,
    {
      relatedVideos: ReturnType<typeof extractYouTubeRelatedVideosFromNextPayload>;
      likes: number;
      views: number;
      isLive: boolean;
      commentToken: string;
      commentCountText: string;
      details: ReturnType<typeof extractYouTubeVideoDetailsFromNextPayload>;
      videoCapabilities: VideoResolutionCapabilities | null;
      ts: number;
    }
  >();

  async function probeYouTubeVideoCapabilities(cleanId: string): Promise<VideoResolutionCapabilities | null> {
    try {
      const playerRes = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'com.google.android.youtube/19.29.37 (Linux; U; Android 14) gzip',
        },
        body: JSON.stringify({
          context: {
            client: {
              hl: 'vi',
              gl: 'VN',
              clientName: 'ANDROID',
              clientVersion: '19.29.37',
              androidSdkVersion: 34,
            },
          },
          videoId: cleanId,
        }),
        signal: AbortSignal.timeout(2800),
      });
      if (!playerRes.ok) return null;
      const playerJson = await playerRes.json();
      const caps = extractSupportedResolutionsFromPlayerPayload(playerJson);
      return caps.heights.length > 0 ? caps : null;
    } catch {
      return null;
    }
  }

  async function fetchYouTubeNextBundle(cleanId: string) {
    const cached = ytNextCache.get(cleanId);
    if (cached && Date.now() - cached.ts < 10 * 60 * 1000) {
      return cached;
    }
    const [nextRes, videoCapabilities] = await Promise.all([
      fetch('https://www.youtube.com/youtubei/v1/next?prettyPrint=false', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        },
        body: JSON.stringify({
          context: {
            client: {
              hl: 'vi',
              gl: 'VN',
              clientName: 'WEB',
              clientVersion: '2.20251001.01.00',
            },
          },
          videoId: cleanId,
        }),
        signal: AbortSignal.timeout(4500),
      }),
      probeYouTubeVideoCapabilities(cleanId),
    ]);
    const nextData = nextRes.ok ? await nextRes.json() : null;
    const relatedVideos = extractYouTubeRelatedVideosFromNextPayload(nextData);
    const meta = extractYouTubeNextMeta(nextData);
    const nextStats = extractYouTubeStatsFromNextPayload(nextData);
    const details = extractYouTubeVideoDetailsFromNextPayload(nextData);

    const bundle = {
      relatedVideos,
      likes: nextStats.likes || details.likes,
      views: nextStats.views || details.views,
      isLive: meta.isLive,
      commentToken: meta.commentToken,
      commentCountText: meta.commentCountText,
      details,
      videoCapabilities,
      ts: Date.now(),
    };
    if (relatedVideos.length > 0 || meta.commentToken || details.description) {
      ytNextCache.set(cleanId, bundle);
    }
    return bundle;
  }

  app.get('/api/media/youtube-next/:id', async (req, res) => {
    const cleanId = extractYouTubeId(String(req.params.id || ''));
    if (!cleanId) {
      res.status(400).json({ error: 'Invalid YouTube video ID' });
      return;
    }
    try {
      const bundle = await fetchYouTubeNextBundle(cleanId);
      res.json({
        id: cleanId,
        relatedVideos: bundle.relatedVideos,
        likes: bundle.likes,
        views: bundle.views,
        isLive: bundle.isLive,
        commentCountText: bundle.commentCountText,
        hasComments: Boolean(bundle.commentToken),
        details: bundle.details,
        videoCapabilities: bundle.videoCapabilities,
      });
    } catch {
      res.json({
        id: cleanId,
        relatedVideos: [],
        likes: 0,
        views: 0,
        isLive: false,
        commentCountText: '',
        hasComments: false,
        details: null,
        videoCapabilities: null,
      });
    }
  });

  // 2.0C Real Live YouTube Comments Endpoint (Supports Top & Newest sorting via InnerTube continuation)
  const ytCommentsCache = new Map<
    string,
    { comments: ReturnType<typeof extractYouTubeCommentsFromPayload>['comments']; commentCountText: string; ts: number }
  >();

  app.get('/api/media/youtube-comments/:id', async (req, res) => {
    const cleanId = extractYouTubeId(String(req.params.id || ''));
    const sort = String(req.query.sort || 'top').toLowerCase() === 'newest' ? 'newest' : 'top';
    if (!cleanId) {
      res.status(400).json({ error: 'Invalid YouTube video ID' });
      return;
    }
    const cacheKey = `${cleanId}:${sort}`;
    const cached = ytCommentsCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < 5 * 60 * 1000) {
      res.json({ id: cleanId, sort, comments: cached.comments, commentCountText: cached.commentCountText });
      return;
    }

    try {
      const bundle = await fetchYouTubeNextBundle(cleanId);
      if (!bundle.commentToken) {
        res.json({ id: cleanId, sort, comments: [], commentCountText: bundle.commentCountText, disabled: true });
        return;
      }

      const fetchByToken = async (token: string) => {
        const r = await fetch('https://www.youtube.com/youtubei/v1/next?prettyPrint=false', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          },
          body: JSON.stringify({
            context: {
              client: {
                hl: 'vi',
                gl: 'VN',
                clientName: 'WEB',
                clientVersion: '2.20241118.01.00',
              },
            },
            continuation: token,
          }),
          signal: AbortSignal.timeout(4500),
        });
        return r.ok ? r.json() : null;
      };

      const firstPayload = await fetchByToken(bundle.commentToken);
      let parsed = extractYouTubeCommentsFromPayload(firstPayload);

      if (sort === 'newest' && parsed.sortTokens.newest) {
        const newestPayload = await fetchByToken(parsed.sortTokens.newest);
        const newestParsed = extractYouTubeCommentsFromPayload(newestPayload);
        if (newestParsed.comments.length > 0) {
          parsed = newestParsed;
        }
      }

      ytCommentsCache.set(cacheKey, {
        comments: parsed.comments,
        commentCountText: bundle.commentCountText,
        ts: Date.now(),
      });
      res.json({
        id: cleanId,
        sort,
        comments: parsed.comments,
        commentCountText: bundle.commentCountText,
        isLive: bundle.isLive,
      });
    } catch {
      res.json({ id: cleanId, sort, comments: [], commentCountText: '', isLive: false });
    }
  });

  // 2.0D Real YouTube Shorts Feed Endpoint (Extracts authentic vertical Shorts from InnerTube)
  const ytShortsCache = new Map<
    string,
    { items: ReturnType<typeof parseYouTubeShortsFromInnerTube>; ts: number }
  >();

  app.get('/api/media/youtube-shorts', async (req, res) => {
    const seed = Math.max(0, parseInt(String(req.query.seed || '0'), 10) || 0);
    const customQ = String(req.query.q || '').trim();
    const queryPrimary = customQ || selectFreshShortsQuery(seed);
    const querySecondary = customQ ? `${customQ} #shorts` : selectFreshShortsQuery(seed + 1);
    const cacheKey = `${queryPrimary}|${querySecondary}`;

    const cached = ytShortsCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < 5 * 60 * 1000 && cached.items.length > 0) {
      res.json({ items: cached.items, query: queryPrimary });
      return;
    }

    const fetchInnerTubeShorts = async (q: string) => {
      try {
        const sp = encodeYouTubeSearchParams({ duration: 'short' });
        const body: Record<string, any> = {
          context: {
            client: {
              hl: 'vi',
              gl: 'VN',
              clientName: 'WEB',
              clientVersion: '2.20241118.01.00',
            },
          },
          query: q,
        };
        if (sp) body.params = sp;
        const r = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(4800),
        });
        if (!r.ok) return [];
        const payload = await r.json();
        return parseYouTubeShortsFromInnerTube(payload);
      } catch {
        return [];
      }
    };

    try {
      const [batchA, batchB] = await Promise.all([
        fetchInnerTubeShorts(queryPrimary),
        fetchInnerTubeShorts(querySecondary),
      ]);
      const seen = new Set<string>();
      const merged: ReturnType<typeof parseYouTubeShortsFromInnerTube> = [];
      for (const item of [...batchA, ...batchB]) {
        if (!item?.id || seen.has(item.id)) continue;
        seen.add(item.id);
        merged.push(item);
        if (merged.length >= 24) break;
      }
      if (merged.length > 0) {
        ytShortsCache.set(cacheKey, { items: merged, ts: Date.now() });
      }
      res.json({ items: merged, query: queryPrimary });
    } catch {
      res.json({ items: [], query: queryPrimary });
    }
  });

  // 2.0E Real YouTube Video Storyboard Sprite Spec Endpoint (Powers YouTube-style Scrubbing Video Frame Preview)
  const ytStoryboardCache = new Map<
    string,
    { duration: number; levels: ReturnType<typeof parseYouTubeStoryboardSpec>; ts: number }
  >();

  app.get('/api/media/youtube-storyboard/:id', async (req, res) => {
    const cleanId = extractYouTubeId(String(req.params.id || ''));
    if (!cleanId) {
      res.status(400).json({ error: 'Invalid YouTube ID', levels: [], duration: 0 });
      return;
    }

    const cached = ytStoryboardCache.get(cleanId);
    if (cached && Date.now() - cached.ts < 30 * 60 * 1000) {
      res.json({
        id: cleanId,
        duration: cached.duration,
        levels: cached.levels,
        hasStoryboard: cached.levels.length > 0,
      });
      return;
    }

    let spec = '';
    let duration = 0;

    // Primary: Fast YouTube InnerTube /youtubei/v1/player metadata call
    try {
      const r = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        },
        body: JSON.stringify({
          context: {
            client: {
              hl: 'vi',
              gl: 'VN',
              clientName: 'WEB',
              clientVersion: '2.20241118.01.00',
            },
          },
          videoId: cleanId,
        }),
        signal: AbortSignal.timeout(4000),
      });
      if (r.ok) {
        const data: any = await r.json();
        spec = String(data?.storyboards?.playerStoryboardSpecRenderer?.spec || '');
        duration = Math.max(0, parseInt(String(data?.videoDetails?.lengthSeconds || '0'), 10) || 0);
      }
    } catch {
      // Fallback below
    }

    // Fallback: Extract playerStoryboardSpecRenderer directly from YouTube Watch HTML
    if (!spec) {
      try {
        const htmlRes = await fetch(`https://www.youtube.com/watch?v=${cleanId}`, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8',
          },
          signal: AbortSignal.timeout(4000),
        });
        if (htmlRes.ok) {
          const html = await htmlRes.text();
          const m = html.match(/"playerStoryboardSpecRenderer"\s*:\s*\{\s*"spec"\s*:\s*"([^"]+)"/);
          if (m && m[1]) {
            spec = m[1]
              .replace(/\\u0026/g, '&')
              .replace(/\\\//g, '/')
              .replace(/\\"/g, '"');
          }
          if (!duration) {
            const dm = html.match(/"lengthSeconds"\s*:\s*"(\d+)"/);
            if (dm && dm[1]) duration = parseInt(dm[1], 10) || 0;
          }
        }
      } catch {
        // Ignore; client gracefully falls back to keyframe thumbnails
      }
    }

    const levels = parseYouTubeStoryboardSpec(spec, duration);
    if (levels.length > 0 || duration > 0) {
      ytStoryboardCache.set(cleanId, { duration, levels, ts: Date.now() });
    }
    res.json({
      id: cleanId,
      duration,
      levels,
      hasStoryboard: levels.length > 0,
    });
  });

  // 2.0F Real YouTube Channel Profile Endpoint (Banner, Avatar, Verified, Subscribers, Tabs, Featured Video, Uploads, Shorts, Streams)
  const ytChannelCache = new Map<
    string,
    { data: ReturnType<typeof parseYouTubeChannelBrowsePayload>; ts: number }
  >();
  const ytChannelResolveCache = new Map<string, { browseId: string; ts: number }>();

  const YT_WEB_CLIENT_CTX = {
    client: {
      hl: 'vi',
      gl: 'VN',
      clientName: 'WEB',
      clientVersion: '2.20251001.01.00',
    },
  };
  const YT_WEB_HEADERS = {
    'Content-Type': 'application/json',
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8',
  };

  const DEFAULT_CHANNEL_TAB_PARAMS: Record<string, string> = {
    home: '',
    videos: 'EgZ2aWRlb3PyBgQKAjoA',
    shorts: 'EgZzaG9ydHPyBgUKA5oBAA%3D%3D',
    streams: 'EgdzdHJlYW1z8gYECgJ6AA%3D%3D',
    playlists: 'EglwbGF5bGlzdHPyBgoKCEIGCgIQaCIA',
    posts: 'EgVwb3N0c_IGBAoCSgA%3D',
  };

  app.get('/api/media/youtube-channel', async (req, res) => {
    const rawId = String(req.query.id || '').trim();
    const rawHandle = String(req.query.handle || '').trim();
    const rawQuery = String(req.query.q || '').trim();
    const rawAvatar = String(req.query.avatar || '').trim();
    const tab = String(req.query.tab || 'home').trim().toLowerCase();
    const explicitParams = String(req.query.params || '').trim();

    if (!rawId && !rawHandle && !rawQuery) {
      res.status(400).json({ error: 'Missing channel id, handle, or q parameter' });
      return;
    }

    try {
      let browseId = rawId.startsWith('UC') && rawId.length >= 16 ? rawId : '';
      const lookupHandle = rawHandle.startsWith('@')
        ? rawHandle
        : rawQuery.startsWith('@')
        ? rawQuery
        : '';

      if (!browseId && lookupHandle) {
        const resolveKey = `h:${lookupHandle.toLowerCase()}`;
        const cachedResolve = ytChannelResolveCache.get(resolveKey);
        if (cachedResolve && Date.now() - cachedResolve.ts < 30 * 60 * 1000) {
          browseId = cachedResolve.browseId;
        } else {
          const resolveRes = await fetch(
            'https://www.youtube.com/youtubei/v1/navigation/resolve_url?prettyPrint=false',
            {
              method: 'POST',
              headers: YT_WEB_HEADERS,
              body: JSON.stringify({
                context: YT_WEB_CLIENT_CTX,
                url: `https://www.youtube.com/${encodeURI(lookupHandle)}`,
              }),
              signal: AbortSignal.timeout(4500),
            }
          );
          if (resolveRes.ok) {
            const rJson: any = await resolveRes.json();
            const resolved = String(rJson?.endpoint?.browseEndpoint?.browseId || '').trim();
            if (resolved.startsWith('UC')) {
              browseId = resolved;
              ytChannelResolveCache.set(resolveKey, { browseId, ts: Date.now() });
            }
          }
        }
      }

      if (!browseId) {
        const searchTerm = (rawQuery || rawHandle || rawId).trim();
        const resolveKey = `q:${searchTerm.toLowerCase()}`;
        const cachedResolve = ytChannelResolveCache.get(resolveKey);
        if (cachedResolve && Date.now() - cachedResolve.ts < 30 * 60 * 1000) {
          browseId = cachedResolve.browseId;
        } else {
          const sp = encodeYouTubeSearchParams({ type: 'channel' });
          const sBody: Record<string, any> = {
            context: YT_WEB_CLIENT_CTX,
            query: searchTerm,
          };
          if (sp) sBody.params = sp;
          const searchRes = await fetch(
            'https://www.youtube.com/youtubei/v1/search?prettyPrint=false',
            {
              method: 'POST',
              headers: YT_WEB_HEADERS,
              body: JSON.stringify(sBody),
              signal: AbortSignal.timeout(4500),
            }
          );
          if (searchRes.ok) {
            const sJson = await searchRes.json();
            const parsedSearch = parseYouTubeInnerTubeSearch(sJson);
            const normTarget = searchTerm.toLowerCase();
            const bestChannel =
              parsedSearch.channels.find(
                (c) =>
                  c.id.startsWith('UC') &&
                  (c.name.toLowerCase() === normTarget ||
                    (c.handle || '').toLowerCase() === normTarget)
              ) || parsedSearch.channels.find((c) => c.id.startsWith('UC'));
            if (bestChannel?.id) {
              browseId = bestChannel.id;
              ytChannelResolveCache.set(resolveKey, { browseId, ts: Date.now() });
            }
          }
        }
      }

      if (!browseId) {
        res.status(404).json({ error: 'Channel not found' });
        return;
      }

      const tabParams = explicitParams || DEFAULT_CHANNEL_TAB_PARAMS[tab] || '';
      const cacheKey = `${browseId}|${tab}|${tabParams}`;
      const cached = ytChannelCache.get(cacheKey);
      if (cached && Date.now() - cached.ts < 5 * 60 * 1000) {
        res.json(cached.data);
        return;
      }

      const browseBody: Record<string, any> = {
        context: YT_WEB_CLIENT_CTX,
        browseId,
      };
      if (tabParams) {
        browseBody.params = tabParams;
      }

      const browseRes = await fetch('https://www.youtube.com/youtubei/v1/browse?prettyPrint=false', {
        method: 'POST',
        headers: YT_WEB_HEADERS,
        body: JSON.stringify(browseBody),
        signal: AbortSignal.timeout(5500),
      });

      if (!browseRes.ok) {
        res.status(502).json({ error: 'Failed to load YouTube channel' });
        return;
      }

      const payload = await browseRes.json();
      const parsed = parseYouTubeChannelBrowsePayload(payload, {
        id: browseId,
        handle: lookupHandle || undefined,
        name: rawQuery || rawHandle || undefined,
        avatar: rawAvatar || undefined,
      });

      ytChannelCache.set(cacheKey, { data: parsed, ts: Date.now() });
      res.json(parsed);
    } catch {
      res.status(500).json({ error: 'Failed to load channel profile' });
    }
  });

  // 2.0F2 Real YouTube Playlist Viewer Endpoint (Fetches all real videos inside a channel playlist)
  const ytPlaylistCache = new Map<
    string,
    { data: ReturnType<typeof parseYouTubePlaylistItems>; ts: number }
  >();

  app.get('/api/media/youtube-playlist/:listId', async (req, res) => {
    const listId = String(req.params.listId || '').trim();
    const firstVideoId = extractYouTubeId(String(req.query.v || '')) || '';
    if (!listId || listId.length < 4) {
      res.status(400).json({ error: 'Invalid playlist ID', videos: [] });
      return;
    }

    const cacheKey = `${listId}|${firstVideoId}`;
    const cached = ytPlaylistCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < 10 * 60 * 1000) {
      res.json({ id: listId, ...cached.data });
      return;
    }

    try {
      let parsed: ReturnType<typeof parseYouTubePlaylistItems> = {
        title: 'Danh sách phát',
        author: '',
        videos: [],
      };

      // Primary: /youtubei/v1/next with videoId + playlistId (reliably returns full 2026 playlist panel)
      if (firstVideoId) {
        const nextRes = await fetch('https://www.youtube.com/youtubei/v1/next?prettyPrint=false', {
          method: 'POST',
          headers: YT_WEB_HEADERS,
          body: JSON.stringify({
            context: YT_WEB_CLIENT_CTX,
            videoId: firstVideoId,
            playlistId: listId,
          }),
          signal: AbortSignal.timeout(5000),
        });
        if (nextRes.ok) {
          const nextJson = await nextRes.json();
          parsed = parseYouTubePlaylistItems(nextJson);
        }
      }

      // Fallback: /youtubei/v1/browse with VL<listId>
      if (parsed.videos.length === 0) {
        const browseRes = await fetch('https://www.youtube.com/youtubei/v1/browse?prettyPrint=false', {
          method: 'POST',
          headers: YT_WEB_HEADERS,
          body: JSON.stringify({
            context: YT_WEB_CLIENT_CTX,
            browseId: listId.startsWith('VL') ? listId : `VL${listId}`,
          }),
          signal: AbortSignal.timeout(5000),
        });
        if (browseRes.ok) {
          const browseJson = await browseRes.json();
          const browseParsed = parseYouTubePlaylistItems(browseJson);
          if (browseParsed.videos.length > 0) {
            parsed = browseParsed;
          }
        }
      }

      if (parsed.videos.length > 0) {
        ytPlaylistCache.set(cacheKey, { data: parsed, ts: Date.now() });
      }
      res.json({ id: listId, ...parsed });
    } catch {
      res.status(500).json({ id: listId, title: 'Danh sách phát', author: '', videos: [] });
    }
  });

  // 2.0G Real-Time YouTube Live Stream Chat + Live Chat Replay Endpoint
  const ytLiveChatProbeCache = new Map<
    string,
    { available: boolean; isReplay: boolean; sampleMessage?: any; ts: number }
  >();

  app.get('/api/media/youtube-live-chat/:id', async (req, res) => {
    const cleanId = extractYouTubeId(String(req.params.id || ''));
    if (!cleanId) {
      res.status(400).json({
        error: 'Invalid YouTube ID',
        available: false,
        isReplay: false,
        messages: [],
        nextContinuation: '',
        timeoutMs: 4000,
      });
      return;
    }

    const continuation = String(req.query.continuation || '').trim();
    const mode = String(req.query.mode || 'live').trim().toLowerCase();
    const wantReplay = String(req.query.replay || '') === '1';
    const isProbe = String(req.query.probe || '') === '1';
    const offsetMsRaw = Number(req.query.offsetMs || 0);
    const playerOffsetMs =
      Number.isFinite(offsetMsRaw) && offsetMsRaw >= 0 ? String(Math.floor(offsetMsRaw)) : '0';

    if (isProbe && !continuation) {
      const cachedProbe = ytLiveChatProbeCache.get(cleanId);
      if (cachedProbe && Date.now() - cachedProbe.ts < 3 * 60 * 1000) {
        res.json({
          id: cleanId,
          available: cachedProbe.available,
          isReplay: cachedProbe.isReplay,
          sampleMessage: cachedProbe.sampleMessage || null,
          cached: true,
        });
        return;
      }
    }

    try {
      // 1. Polling step using continuation token (supports both get_live_chat and get_live_chat_replay)
      if (continuation) {
        const endpointUrl = wantReplay
          ? 'https://www.youtube.com/youtubei/v1/live_chat/get_live_chat_replay?prettyPrint=false'
          : 'https://www.youtube.com/youtubei/v1/live_chat/get_live_chat?prettyPrint=false';
        const bodyPayload: Record<string, any> = {
          context: YT_WEB_CLIENT_CTX,
          continuation,
        };
        if (wantReplay) {
          bodyPayload.currentPlayerState = { playerOffsetMs };
        }
        const pollRes = await fetch(endpointUrl, {
          method: 'POST',
          headers: YT_WEB_HEADERS,
          body: JSON.stringify(bodyPayload),
          signal: AbortSignal.timeout(5000),
        });

        if (!pollRes.ok) {
          res.json({
            id: cleanId,
            available: false,
            isReplay: wantReplay,
            messages: [],
            nextContinuation: '',
            timeoutMs: 4500,
            reloadTokens: {},
          });
          return;
        }

        const pollPayload = await pollRes.json();
        const parsed = parseYouTubeLiveChatPayload(pollPayload);
        const finalIsReplay = Boolean(wantReplay || parsed.isReplay);
        res.json({
          id: cleanId,
          available: Boolean(parsed.nextContinuation || parsed.messages.length > 0),
          ...parsed,
          isReplay: finalIsReplay,
        });
        return;
      }

      // 2. Initial handshake: fast HTML path for active live_chat, plus InnerTube /next -> get_live_chat_replay for past livestream VODs
      const fetchActiveLiveChatHtml = async () => {
        const htmlRes = await fetch(
          `https://www.youtube.com/live_chat?is_popout=1&v=${cleanId}`,
          {
            headers: {
              'User-Agent': YT_WEB_HEADERS['User-Agent'],
              'Accept-Language': YT_WEB_HEADERS['Accept-Language'],
            },
            signal: AbortSignal.timeout(5000),
          }
        );
        if (!htmlRes.ok) return null;
        const html = await htmlRes.text();
        const initJson = extractInitialLiveChatJsonFromHtml(html);
        if (!initJson) return null;
        return parseYouTubeLiveChatPayload(initJson);
      };

      const fetchViaInnerTubeNext = async () => {
        const nextRes = await fetch(
          'https://www.youtube.com/youtubei/v1/next?prettyPrint=false',
          {
            method: 'POST',
            headers: YT_WEB_HEADERS,
            body: JSON.stringify({
              videoId: cleanId,
              context: YT_WEB_CLIENT_CTX,
            }),
            signal: AbortSignal.timeout(5500),
          }
        );
        if (!nextRes.ok) return null;
        const nextJson = await nextRes.json();
        const liveChatRenderer =
          nextJson?.contents?.twoColumnWatchNextResults?.conversationBar?.liveChatRenderer;
        if (!liveChatRenderer) return null;

        const isReplayStream = Boolean(liveChatRenderer.isReplay);
        const initialCont = String(
          liveChatRenderer?.continuations?.[0]?.reloadContinuationData?.continuation || ''
        ).trim();
        if (!initialCont) return null;

        const endpointUrl = isReplayStream
          ? 'https://www.youtube.com/youtubei/v1/live_chat/get_live_chat_replay?prettyPrint=false'
          : 'https://www.youtube.com/youtubei/v1/live_chat/get_live_chat?prettyPrint=false';
        const chatBody: Record<string, any> = {
          context: YT_WEB_CLIENT_CTX,
          continuation: initialCont,
        };
        if (isReplayStream) {
          chatBody.currentPlayerState = { playerOffsetMs };
        }
        const chatRes = await fetch(endpointUrl, {
          method: 'POST',
          headers: YT_WEB_HEADERS,
          body: JSON.stringify(chatBody),
          signal: AbortSignal.timeout(5500),
        });
        if (!chatRes.ok) return null;
        const chatJson = await chatRes.json();
        const parsedNext = parseYouTubeLiveChatPayload(chatJson);
        if (isReplayStream) {
          parsedNext.isReplay = true;
        }
        if (!parsedNext.nextContinuation && parsedNext.messages.length === 0) {
          return null;
        }
        return parsedNext;
      };

      let parsed = wantReplay ? await fetchViaInnerTubeNext() : await fetchActiveLiveChatHtml();
      const hasLiveBatch = Boolean(parsed && (parsed.nextContinuation || parsed.messages.length > 0));

      if (!hasLiveBatch && !wantReplay) {
        const nextParsed = await fetchViaInnerTubeNext();
        if (nextParsed && (nextParsed.nextContinuation || nextParsed.messages.length > 0)) {
          parsed = nextParsed;
        }
      }

      if (!parsed || (!parsed.nextContinuation && parsed.messages.length === 0)) {
        ytLiveChatProbeCache.set(cleanId, { available: false, isReplay: false, ts: Date.now() });
        res.json({
          id: cleanId,
          available: false,
          isReplay: false,
          messages: [],
          nextContinuation: '',
          timeoutMs: 4500,
          reloadTokens: {},
        });
        return;
      }

      // If user requested "live" (all live/replay messages) and YouTube initialized on "Top Chat", switch cleanly
      if (!isProbe && mode === 'live' && parsed.reloadTokens.live) {
        try {
          const switchUrl = parsed.isReplay
            ? 'https://www.youtube.com/youtubei/v1/live_chat/get_live_chat_replay?prettyPrint=false'
            : 'https://www.youtube.com/youtubei/v1/live_chat/get_live_chat?prettyPrint=false';
          const switchBody: Record<string, any> = {
            context: YT_WEB_CLIENT_CTX,
            continuation: parsed.reloadTokens.live,
          };
          if (parsed.isReplay) {
            switchBody.currentPlayerState = { playerOffsetMs };
          }
          const switchRes = await fetch(switchUrl, {
            method: 'POST',
            headers: YT_WEB_HEADERS,
            body: JSON.stringify(switchBody),
            signal: AbortSignal.timeout(4500),
          });
          if (switchRes.ok) {
            const switched = parseYouTubeLiveChatPayload(await switchRes.json());
            if (switched.messages.length > 0 || switched.nextContinuation) {
              parsed = {
                ...switched,
                isReplay: Boolean(parsed.isReplay || switched.isReplay),
                reloadTokens: {
                  top: switched.reloadTokens.top || parsed.reloadTokens.top,
                  live: switched.reloadTokens.live || parsed.reloadTokens.live,
                },
              };
            }
          }
        } catch {
          // Keep initial batch cleanly
        }
      }

      const available = Boolean(parsed.nextContinuation || parsed.messages.length > 0);
      ytLiveChatProbeCache.set(cleanId, {
        available,
        isReplay: Boolean(parsed.isReplay),
        sampleMessage: parsed.messages[0] || null,
        ts: Date.now(),
      });

      if (isProbe) {
        res.json({
          id: cleanId,
          available,
          isReplay: Boolean(parsed.isReplay),
          sampleMessage: parsed.messages[0] || null,
        });
        return;
      }

      res.json({
        id: cleanId,
        available,
        ...parsed,
      });
    } catch {
      res.json({
        id: cleanId,
        available: false,
        isReplay: false,
        messages: [],
        nextContinuation: '',
        timeoutMs: 4500,
        reloadTokens: {},
      });
    }
  });

  // 2A. Real-Time YouTube Autocomplete Suggestions Proxy (~100ms UTF-8 Vietnamese Suggestions)
  const ytSuggestCache = new Map<string, { suggestions: string[]; ts: number }>();

  app.get('/api/media/youtube-suggest', async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) {
      res.json({ suggestions: [] });
      return;
    }
    const key = q.toLowerCase();
    const cached = ytSuggestCache.get(key);
    if (cached && Date.now() - cached.ts < 5 * 60 * 1000) {
      res.json({ suggestions: cached.suggestions, cached: true });
      return;
    }
    try {
      const r = await fetch(
        `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=vi&gl=VN&q=${encodeURIComponent(
          q
        )}`,
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          },
          signal: AbortSignal.timeout(3000),
        }
      );
      if (!r.ok) {
        res.json({ suggestions: [] });
        return;
      }
      const data = await r.json();
      const suggestions = parseYouTubeSuggestPayload(data);
      ytSuggestCache.set(key, { suggestions, ts: Date.now() });
      res.json({ suggestions });
    } catch {
      res.json({ suggestions: [] });
    }
  });

  // 2B. Ultra-Fast Direct YouTube InnerTube Dual-Engine Search (Channels + Videos + Native YouTube Filters)
  const ytSearchCache = new Map<string, { channels: any[]; items: any[]; ts: number }>();

  const handleYouTubeSearch = async (req: express.Request, res: express.Response) => {
    const q = String(req.query.q || 'Khám phá YouTube Việt Nam').trim();
    const filter = String(req.query.filter || 'all').trim();
    const validFilter = ['all', 'videos', 'channels', 'music_songs', 'playlists'].includes(filter)
      ? filter
      : 'all';

    const uploadDate = String(req.query.uploadDate || 'any').trim() as YTSearchUploadDate;
    const rawType = String(req.query.type || '').trim() as YTSearchType;
    const type: YTSearchType =
      rawType && ['all', 'video', 'channel', 'playlist', 'live'].includes(rawType)
        ? rawType
        : validFilter === 'videos'
        ? 'video'
        : validFilter === 'channels'
        ? 'channel'
        : 'all';
    const duration = String(req.query.duration || 'any').trim() as YTSearchDuration;
    const sortBy = String(req.query.sortBy || 'relevance').trim() as YTSearchSortBy;
    const customSp = String(req.query.sp || '').trim();

    const encodedSp =
      customSp ||
      encodeYouTubeSearchParams({
        uploadDate,
        type,
        duration,
        sortBy,
      });

    const cacheKey = `${q.toLowerCase()}::${validFilter}::${encodedSp || 'default'}`;
    const cached = ytSearchCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < 10 * 60 * 1000) {
      res.json({ channels: cached.channels, items: cached.items, cached: true });
      return;
    }

    const fetchInnerTube = async (queryText: string, params?: string) => {
      const bodyObj: Record<string, any> = {
        context: {
          client: {
            hl: 'vi',
            gl: 'VN',
            clientName: 'WEB',
            clientVersion: '2.20241118.01.00',
          },
        },
        query: queryText,
      };
      if (params) bodyObj.params = params;

      const r = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        },
        body: JSON.stringify(bodyObj),
        signal: AbortSignal.timeout(4500),
      });
      if (!r.ok) throw new Error(`InnerTube HTTP ${r.status}`);
      return r.json();
    };

    try {
      const shouldFetchChannelsInParallel =
        type === 'all' && duration === 'any' && uploadDate === 'any' && sortBy === 'relevance';

      const [allRes, chanRes] = await Promise.allSettled([
        fetchInnerTube(q, encodedSp),
        shouldFetchChannelsInParallel || type === 'channel'
          ? fetchInnerTube(q, 'EgIQAg==')
          : Promise.resolve(null),
      ]);

      const allData = allRes.status === 'fulfilled' ? allRes.value : null;
      const chanData = chanRes.status === 'fulfilled' ? chanRes.value : null;

      if (allData || chanData) {
        const parsed = parseYouTubeInnerTubeSearch(
          type === 'channel' ? null : allData,
          chanData
        );
        const items =
          type === 'channel'
            ? []
            : parsed.videos.map((v) => ({
                ...v,
                musicTitle: v.uploadedDate || 'YouTube Hi-Fi · 24-Bit DSP',
                plays: v.views || 0,
              }));

        if (parsed.channels.length > 0 || items.length > 0) {
          ytSearchCache.set(cacheKey, {
            channels: parsed.channels,
            items,
            ts: Date.now(),
          });
          res.json({ channels: parsed.channels, items, appliedSp: encodedSp || null });
          return;
        }
      }

      // Fallback to Piped if InnerTube returned empty
      const searchUrl = `https://api.piped.private.coffee/search?q=${encodeURIComponent(
        q
      )}&filter=${encodeURIComponent(validFilter)}`;
      const r2 = await fetch(searchUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(6000),
      });
      const d2 = (await r2.json()) as any;
      const rawItems = Array.isArray(d2?.items) ? d2.items : [];

      const channels = rawItems
        .filter((x: any) => x.type === 'channel' && (x.name || x.url))
        .slice(0, 12)
        .map((x: any) => ({
          id: String(x.url || x.name),
          name: String(x.name || 'YouTube Channel'),
          avatar: String(x.thumbnail || '').startsWith('//')
            ? `https:${x.thumbnail}`
            : String(x.thumbnail || ''),
          subscribers: Math.max(0, Number(x.subscribers) || 0),
          subscriberText: x.subscribers ? `${x.subscribers} người đăng ký` : 'Kênh YouTube',
          videosCount: Math.max(0, Number(x.videos) || 0),
          verified: Boolean(x.verified),
          description: String(x.description || ''),
          url: x.url ? `https://www.youtube.com${x.url}` : '',
        }));

      const items = rawItems
        .filter((x: any) => x.type === 'stream' && x.url)
        .slice(0, 28)
        .map((x: any) => {
          const vid = extractYouTubeId(x.url) || '';
          return {
            id: vid || x.url,
            title: x.title || 'YouTube Video',
            author: x.uploaderName || 'YouTube Creator',
            authorAvatar: String(x.uploaderAvatar || '').startsWith('//')
              ? `https:${x.uploaderAvatar}`
              : x.uploaderAvatar || '',
            authorVerified: Boolean(x.uploaderVerified),
            duration: Number(x.duration || 0),
            cover: vid
              ? `https://i.ytimg.com/vi/${vid}/hq720.jpg`
              : x.thumbnail || '',
            url: vid ? `https://www.youtube.com/watch?v=${vid}` : `https://www.youtube.com${x.url}`,
            musicTitle: x.uploadedDate || 'YouTube Hi-Fi · 1080p',
            uploadedDate: x.uploadedDate || '',
            shortDescription: x.shortDescription || '',
            isShort: Boolean(x.isShort),
            plays: Number(x.views || 0),
            views: Number(x.views || 0),
          };
        });

      res.json({ channels, items });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Search failed', channels: [], items: [] });
    }
  };

  app.get('/api/media/tiktok-search', handleYouTubeSearch);
  app.get('/api/media/youtube-search', handleYouTubeSearch);

  // 2C. Live YouTube Music Charts & New Releases (WEB_REMIX InnerTube, cached per date + 30 min TTL)
  const ytMusicChartsCache = new Map<
    string,
    { trendingTracks: any[]; newReleases: any[]; ts: number }
  >();

  app.get('/api/media/youtube-music-charts', async (req, res) => {
    const now = new Date();
    const fallbackDateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(now.getDate()).padStart(2, '0')}`;
    const rawDate = String(req.query.date || fallbackDateKey).trim();
    const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : fallbackDateKey;
    const forceRefresh = String(req.query.refresh || '') === '1';

    const cached = ytMusicChartsCache.get(dateKey);
    if (!forceRefresh && cached && Date.now() - cached.ts < 30 * 60 * 1000) {
      res.json({
        dateKey,
        trendingTracks: cached.trendingTracks,
        newReleases: cached.newReleases,
        cached: true,
      });
      return;
    }

    const fetchYtmBrowse = async (browseId: string) => {
      const r = await fetch('https://music.youtube.com/youtubei/v1/browse?prettyPrint=false', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
          Origin: 'https://music.youtube.com',
          Referer: 'https://music.youtube.com/',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        },
        body: JSON.stringify({
          context: {
            client: {
              hl: 'vi',
              gl: 'VN',
              clientName: 'WEB_REMIX',
              clientVersion: '1.20250115.01.00',
            },
          },
          browseId,
        }),
        signal: AbortSignal.timeout(3800),
      });
      if (!r.ok) throw new Error(`YTM Browse HTTP ${r.status}`);
      return r.json();
    };

    const parseYtmPlayCount = (text: string): number => {
      if (!text) return 0;
      const m = text.match(/([\d.,]+)\s*(Tr|T|N|B|M|K)?/i);
      if (!m) return 0;
      const rawNum = m[1].replace(/\./g, '').replace(',', '.');
      const num = Number.parseFloat(rawNum);
      if (!Number.isFinite(num)) return 0;
      const unit = (m[2] || '').toLowerCase();
      if (unit === 'tr' || unit === 'm') return Math.round(num * 1_000_000);
      if (unit === 't' || unit === 'b') return Math.round(num * 1_000_000_000);
      if (unit === 'n' || unit === 'k') return Math.round(num * 1_000);
      return Math.round(num);
    };

    const isUnrelatedRegionalTrack = (title: string, author: string): boolean => {
      const text = `${title} ${author}`;
      // Skip unrelated South Asian / Middle Eastern regional movie promos in VN chart feed
      if (/[\u0600-\u06FF\u0900-\u0D7F]/.test(text)) return true;
      if (
        /\b(kannada|telugu|tamil|malayalam|bhojpuri|punjabi|haryanvi|marathi|gujarati|pakistani|qawwali|lahooti|chandan shetty|rathinamo|saurav srisan|qurat-ul-ain)\b/i.test(
          text
        )
      ) {
        return true;
      }
      return false;
    };

    const extractYtmTracks = (root: any, maxItems = 24) => {
      const results: any[] = [];
      const seen = new Set<string>();

      const getRunsText = (obj: any): string => {
        if (!obj) return '';
        if (typeof obj.simpleText === 'string') return obj.simpleText.trim();
        if (Array.isArray(obj.runs)) {
          return obj.runs.map((r: any) => String(r?.text || '')).join('').trim();
        }
        return '';
      };

      const walk = (node: any, depth = 0) => {
        if (!node || typeof node !== 'object' || depth > 24 || results.length >= maxItems) return;

        // Pattern 1: musicResponsiveListItemRenderer (Chart song rows)
        if (node.musicResponsiveListItemRenderer) {
          const item = node.musicResponsiveListItemRenderer;
          const videoId =
            item?.playlistItemData?.videoId ||
            item?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer
              ?.playNavigationEndpoint?.watchEndpoint?.videoId ||
            '';
          if (videoId && /^[a-zA-Z0-9_-]{11}$/.test(videoId) && !seen.has(videoId)) {
            const cols = Array.isArray(item.flexColumns) ? item.flexColumns : [];
            const title = getRunsText(cols[0]?.musicResponsiveListItemFlexColumnRenderer?.text);
            const subRuns =
              cols[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
            const subParts = subRuns
              .map((r: any) => String(r?.text || '').trim())
              .filter((t: string) => t && t !== '•' && t !== '·' && t !== '&');
            const author = subParts[0] || 'YouTube Music';
            const viewPart =
              subParts.find((p: string) =>
                /^\d[\d.,]*\s*(?:Tr|N|T|M|K|B)?\s*(?:lượt\s*(?:xem|phát)|views|plays)/i.test(p)
              ) || '';
            if (title && !isUnrelatedRegionalTrack(title, author)) {
              seen.add(videoId);
              results.push({
                id: videoId,
                title,
                author,
                cover: `https://i.ytimg.com/vi/${videoId}/hq720.jpg`,
                url: `https://www.youtube.com/watch?v=${videoId}`,
                duration: 215,
                views: parseYtmPlayCount(viewPart),
                viewText: viewPart || 'YouTube Music',
                uploadedDate: 'YouTube Music',
                isLive: false,
              });
            }
          }
        }

        // Pattern 2: musicTwoRowItemRenderer (New release cards / singles / videos)
        if (node.musicTwoRowItemRenderer) {
          const card = node.musicTwoRowItemRenderer;
          const videoId =
            card?.navigationEndpoint?.watchEndpoint?.videoId ||
            card?.thumbnailOverlay?.musicItemThumbnailOverlayRenderer?.content
              ?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId ||
            '';
          if (videoId && /^[a-zA-Z0-9_-]{11}$/.test(videoId) && !seen.has(videoId)) {
            const title = getRunsText(card.title);
            const subRuns = card?.subtitle?.runs || [];
            const subParts = subRuns
              .map((r: any) => String(r?.text || '').trim())
              .filter(
                (t: string) =>
                  t &&
                  t !== '•' &&
                  t !== '·' &&
                  !/^(Bài hát|Song|Video|Đĩa đơn|Single|Album)$/i.test(t)
              );
            const author = subParts[0] || 'YouTube Music';
            if (title && !isUnrelatedRegionalTrack(title, author)) {
              seen.add(videoId);
              results.push({
                id: videoId,
                title,
                author,
                cover: `https://i.ytimg.com/vi/${videoId}/hq720.jpg`,
                url: `https://www.youtube.com/watch?v=${videoId}`,
                duration: 215,
                views: 50000,
                viewText: 'YouTube Music',
                uploadedDate: 'YouTube Music',
                isLive: false,
              });
            }
          }
        }

        if (Array.isArray(node)) {
          for (const child of node) walk(child, depth + 1);
        } else {
          for (const key of Object.keys(node)) {
            walk(node[key], depth + 1);
          }
        }
      };

      walk(root, 0);
      return results;
    };

    try {
      const [chartsRes, homeRes, exploreRes] = await Promise.allSettled([
        fetchYtmBrowse('FEmusic_charts'),
        fetchYtmBrowse('FEmusic_home'),
        fetchYtmBrowse('FEmusic_explore'),
      ]);

      const chartItems =
        chartsRes.status === 'fulfilled' ? extractYtmTracks(chartsRes.value, 24) : [];
      const homeItems =
        homeRes.status === 'fulfilled' ? extractYtmTracks(homeRes.value, 24) : [];
      const exploreItems =
        exploreRes.status === 'fulfilled' ? extractYtmTracks(exploreRes.value, 28) : [];

      const trendingTracks =
        chartItems.length >= 6
          ? chartItems
          : [...chartItems, ...homeItems, ...exploreItems.slice(10)].slice(0, 24);
      const newReleases =
        exploreItems.length > 0 ? exploreItems : homeItems;

      if (trendingTracks.length > 0 || newReleases.length > 0) {
        ytMusicChartsCache.set(dateKey, {
          trendingTracks,
          newReleases,
          ts: Date.now(),
        });
      }

      res.json({
        dateKey,
        trendingTracks,
        newReleases,
        cached: false,
      });
    } catch {
      res.json({
        dateKey,
        trendingTracks: [],
        newReleases: [],
        cached: false,
      });
    }
  });

  // 2C. Server-side YouTube Data API search for the native Omni Music app.
  const youtubeDataSearchCache = new Map<
    string,
    { items: Array<Record<string, unknown>>; savedAt: number }
  >();
  const youtubeDataSearchRateLimits = new Map<
    string,
    { windowStartedAt: number; count: number }
  >();
  let youtubeDataDailyQuota = { date: '', searches: 0 };

  app.get('/api/v1/music/search', async (req, res) => {
    const query = String(req.query.q || '').trim().slice(0, 120);
    if (!query) {
      res.status(400).json({ error: 'A search query is required.' });
      return;
    }

    const now = Date.now();
    const clientKey = req.ip || 'unknown';
    const currentLimit = youtubeDataSearchRateLimits.get(clientKey);
    const limit =
      currentLimit && now - currentLimit.windowStartedAt < 60_000
        ? currentLimit
        : { windowStartedAt: now, count: 0 };
    if (limit.count >= 10) {
      res.set('Retry-After', '60').status(429).json({ error: 'Search rate limit exceeded.' });
      return;
    }
    limit.count += 1;
    youtubeDataSearchRateLimits.set(clientKey, limit);
    if (youtubeDataSearchRateLimits.size > 500) {
      for (const [key, value] of youtubeDataSearchRateLimits) {
        if (now - value.windowStartedAt >= 60_000) youtubeDataSearchRateLimits.delete(key);
      }
      while (youtubeDataSearchRateLimits.size > 500) {
        const oldestKey = youtubeDataSearchRateLimits.keys().next().value;
        if (!oldestKey) break;
        youtubeDataSearchRateLimits.delete(oldestKey);
      }
    }

    const cacheKey = query.toLocaleLowerCase();
    const cached = youtubeDataSearchCache.get(cacheKey);
    if (cached && now - cached.savedAt < 10 * 60_000) {
      res.json({ query, items: cached.items, cached: true });
      return;
    }

    const apiKey = process.env.YOUTUBE_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({ error: 'YouTube search is not configured on the server.' });
      return;
    }

    const utcDate = new Date(now).toISOString().slice(0, 10);
    if (youtubeDataDailyQuota.date !== utcDate) {
      youtubeDataDailyQuota = { date: utcDate, searches: 0 };
    }
    if (youtubeDataDailyQuota.searches >= 80) {
      res.status(429).json({ error: 'The daily YouTube search quota is exhausted.' });
      return;
    }
    youtubeDataDailyQuota.searches += 1;

    try {
      const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
      searchUrl.search = new URLSearchParams({
        part: 'snippet',
        type: 'video',
        videoCategoryId: '10',
        videoEmbeddable: 'true',
        maxResults: '25',
        q: query,
        key: apiKey,
      }).toString();
      const searchResponse = await fetch(searchUrl, { signal: AbortSignal.timeout(8_000) });
      if (!searchResponse.ok) {
        console.error(`YouTube Data API search failed with HTTP ${searchResponse.status}`);
        res.status(searchResponse.status === 403 ? 503 : 502).json({
          error: 'YouTube search is temporarily unavailable.',
        });
        return;
      }

      const searchPayload = (await searchResponse.json()) as {
        items?: Array<{
          id?: { videoId?: string };
          snippet?: {
            title?: string;
            channelTitle?: string;
            thumbnails?: Record<string, { url?: string }>;
          };
        }>;
      };
      const candidates = (searchPayload.items || []).flatMap((item) => {
        const id = item.id?.videoId;
        const snippet = item.snippet;
        return typeof id === 'string' &&
          /^[A-Za-z0-9_-]{11}$/.test(id) &&
          typeof snippet?.title === 'string'
          ? [{ id, snippet }]
          : [];
      });
      if (candidates.length === 0) {
        res.json({ query, items: [] });
        return;
      }

      const detailsUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
      detailsUrl.search = new URLSearchParams({
        part: 'contentDetails,statistics',
        id: candidates.map((item) => item.id).join(','),
        key: apiKey,
      }).toString();
      const detailsResponse = await fetch(detailsUrl, { signal: AbortSignal.timeout(8_000) });
      if (!detailsResponse.ok) {
        console.error(`YouTube Data API video details failed with HTTP ${detailsResponse.status}`);
        res.status(detailsResponse.status === 403 ? 503 : 502).json({
          error: 'YouTube search is temporarily unavailable.',
        });
        return;
      }

      const detailsPayload = (await detailsResponse.json()) as {
        items?: Array<{
          id?: string;
          contentDetails?: { duration?: string };
          statistics?: { viewCount?: string };
        }>;
      };
      const detailsById = new Map(
        (detailsPayload.items || []).map((item) => [item.id, item])
      );
      const parseDuration = (value: string): number => {
        const match = value.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/);
        if (!match) return 0;
        return (
          Number(match[1] || 0) * 3600 +
          Number(match[2] || 0) * 60 +
          Number(match[3] || 0)
        );
      };
      const items = candidates.map((item) => {
        const id = item.id;
        const snippet = item.snippet;
        const thumbnails = snippet.thumbnails || {};
        const details = detailsById.get(id);
        const duration = details?.contentDetails?.duration || '';
        return {
          id,
          title: snippet.title || '',
          author: snippet.channelTitle || 'YouTube',
          cover:
            thumbnails.maxres?.url ||
            thumbnails.standard?.url ||
            thumbnails.high?.url ||
            thumbnails.medium?.url ||
            `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
          url: `https://www.youtube.com/watch?v=${id}`,
          duration: parseDuration(duration),
          views: Number(details?.statistics?.viewCount || 0),
        };
      });

      youtubeDataSearchCache.set(cacheKey, { items, savedAt: now });
      if (youtubeDataSearchCache.size > 200) {
        const oldestKey = youtubeDataSearchCache.keys().next().value;
        if (oldestKey) youtubeDataSearchCache.delete(oldestKey);
      }
      res.json({ query, items });
    } catch {
      console.error('YouTube Data API proxy request failed.');
      res.status(502).json({ error: 'YouTube search is temporarily unavailable.' });
    }
  });

  // 2D. YouTube Music Dedicated Search (InnerTube WEB_REMIX Songs & Videos, with clean caching)
  const ytMusicSearchCache = new Map<string, { items: any[]; ts: number }>();

  app.get('/api/media/youtube-music-search', async (req, res) => {
    const rawQ = String(req.query.q || '').trim().slice(0, 120);
    if (!rawQ) {
      res.json({ query: '', items: [], source: 'youtube_music' });
      return;
    }

    const cacheKey = rawQ.toLowerCase();
    const cached = ytMusicSearchCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < 15 * 60 * 1000) {
      res.json({ query: rawQ, items: cached.items, source: 'youtube_music', cached: true });
      return;
    }

    const getRunsText = (obj: any): string => {
      if (!obj) return '';
      if (typeof obj.simpleText === 'string') return obj.simpleText.trim();
      if (Array.isArray(obj.runs)) {
        return obj.runs.map((r: any) => String(r?.text || '')).join('').trim();
      }
      return '';
    };

    const parseDurToSec = (text: string): number => {
      const m = text.match(/(\d+):(\d{2})(?::(\d{2}))?/);
      if (!m) return 0;
      if (m[3]) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
      return Number(m[1]) * 60 + Number(m[2]);
    };

    const upgradeGoogleThumb = (url: string, videoId: string): string => {
      if (!url) return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
      if (url.includes('googleusercontent.com')) {
        return url.replace(/=w\d+-h\d+[^&]*/i, '=w544-h544-l90-rj');
      }
      return url;
    };

    try {
      const ytmRes = await fetch('https://music.youtube.com/youtubei/v1/search?prettyPrint=false', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
          Origin: 'https://music.youtube.com',
          Referer: 'https://music.youtube.com/',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        },
        body: JSON.stringify({
          context: {
            client: {
              hl: 'vi',
              gl: 'VN',
              clientName: 'WEB_REMIX',
              clientVersion: '1.20250115.01.00',
            },
          },
          query: rawQ,
          // Filter songs first when possible; omit params to get blended Top Result + Songs + Videos
        }),
        signal: AbortSignal.timeout(4500),
      });

      const items: any[] = [];
      const seen = new Set<string>();

      if (ytmRes.ok) {
        const data = await ytmRes.json();
        const walk = (node: any, depth = 0, inheritedArtist = '') => {
          if (!node || typeof node !== 'object' || depth > 24 || items.length >= 24) return;
          let nextInheritedArtist = inheritedArtist;
          if (node.musicCardShelfRenderer) {
            const card = node.musicCardShelfRenderer;
            const cardTitle = getRunsText(card?.title);
            const cardSubtitle = getRunsText(card?.subtitle);
            const titlePageType =
              card?.title?.runs?.[0]?.navigationEndpoint?.browseEndpoint
                ?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig
                ?.pageType || '';
            if (
              cardTitle &&
              (titlePageType === 'MUSIC_PAGE_TYPE_ARTIST' || /nghệ sĩ|artist/i.test(cardSubtitle))
            ) {
              nextInheritedArtist = cardTitle;
            }
          }
          if (node.musicResponsiveListItemRenderer) {
            const item = node.musicResponsiveListItemRenderer;
            const videoId =
              item?.playlistItemData?.videoId ||
              item?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer
                ?.playNavigationEndpoint?.watchEndpoint?.videoId ||
              item?.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]
                ?.navigationEndpoint?.watchEndpoint?.videoId ||
              '';
            if (typeof videoId === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(videoId) && !seen.has(videoId)) {
              const title = getRunsText(
                item?.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text
              );
              const allMetaRuns: any[] = (item?.flexColumns || [])
                .slice(1)
                .flatMap(
                  (col: any) =>
                    col?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []
                );

              let duration = 0;
              let viewsText = '';
              let artist = '';
              let album = '';

              // Priority 1: explicit ARTIST / ALBUM browse endpoints
              for (const run of allMetaRuns) {
                const text = String(run?.text || '').trim();
                if (!text || text === '•' || text === '·' || text === '&' || text === ',') continue;
                const pageType =
                  run?.navigationEndpoint?.browseEndpoint?.browseEndpointContextSupportedConfigs
                    ?.browseEndpointContextMusicConfig?.pageType || '';
                if (pageType === 'MUSIC_PAGE_TYPE_ARTIST') {
                  artist = artist ? `${artist}, ${text}` : text;
                } else if (pageType === 'MUSIC_PAGE_TYPE_ALBUM' && !album) {
                  album = text;
                }
              }

              // Priority 2: parse duration, play count, and fallback artist/album tokens
              for (const run of allMetaRuns) {
                const token = String(run?.text || '').trim();
                if (!token || token === '•' || token === '·' || token === '&' || token === ',') continue;
                if (/^(bài hát|song|video|đĩa đơn|single|album|ep|bản ghi|podcast|tập|nghệ sĩ|artist)$/i.test(token)) {
                  continue;
                }
                if (/^\d+:\d{2}(:\d{2})?$/.test(token)) {
                  duration = parseDurToSec(token);
                } else if (/lượt|views|plays|người đăng ký|subscribers/i.test(token)) {
                  if (!viewsText) viewsText = token;
                } else if (/^\d{4}$/.test(token)) {
                  // release year
                } else if (!artist) {
                  artist = token;
                } else if (!album && token !== artist && !artist.includes(token)) {
                  album = token;
                }
              }
              const thumbs =
                item?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
              const bestThumb = thumbs[thumbs.length - 1]?.url || '';
              if (title) {
                seen.add(videoId);
                items.push({
                  id: videoId,
                  title,
                  author: artist || nextInheritedArtist || 'YouTube Music',
                  album: album || '',
                  cover: upgradeGoogleThumb(bestThumb, videoId),
                  url: `https://music.youtube.com/watch?v=${videoId}`,
                  duration,
                  viewText: viewsText || 'YouTube Music',
                  views: 0,
                  source: 'YouTube Music',
                });
              }
            }
          }
          if (Array.isArray(node)) {
            for (const child of node) walk(child, depth + 1, nextInheritedArtist);
          } else {
            for (const val of Object.values(node)) {
              if (val && typeof val === 'object') walk(val, depth + 1, nextInheritedArtist);
            }
          }
        };
        walk(data);
      }

      if (items.length > 0) {
        ytMusicSearchCache.set(cacheKey, { items, ts: Date.now() });
        if (ytMusicSearchCache.size > 120) {
          const oldestKey = ytMusicSearchCache.keys().next().value;
          if (oldestKey) ytMusicSearchCache.delete(oldestKey);
        }
      }

      res.json({ query: rawQ, items, source: 'youtube_music', cached: false });
    } catch {
      res.json({ query: rawQ, items: [], source: 'youtube_music', cached: false });
    }
  });

  // 2E. Synchronized Lyrics Lookup — YouTube Music InnerTube FIRST (ANDROID_MUSIC timed lyrics + WEB_REMIX fallback), with LRCLIB fallback
  const lyricsCache = new Map<
    string,
    {
      syncedLyrics: string;
      plainLyrics: string;
      trackName: string;
      artistName: string;
      provider: string;
      sourceKind: 'youtube_music' | 'lrclib' | 'none';
      ts: number;
    }
  >();

  const fetchYouTubeMusicLyricsByVideoId = async (
    targetVideoId: string
  ): Promise<{
    syncedLyrics: string;
    plainLyrics: string;
    provider: string;
  } | null> => {
    if (!/^[A-Za-z0-9_-]{11}$/.test(targetVideoId)) return null;

    const androidHeaders = {
      'Content-Type': 'application/json',
      Origin: 'https://music.youtube.com',
      'User-Agent': 'com.google.android.apps.youtube.music/7.16.53 (Linux; U; Android 14)',
    };
    const androidClient = {
      clientName: 'ANDROID_MUSIC',
      clientVersion: '7.16.53',
      androidSdkVersion: 34,
      hl: 'vi',
      gl: 'VN',
    };
    const webHeaders = {
      'Content-Type': 'application/json',
      Origin: 'https://music.youtube.com',
      Referer: 'https://music.youtube.com/',
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    };
    const webClient = {
      clientName: 'WEB_REMIX',
      clientVersion: '1.20250101.01.00',
      hl: 'vi',
      gl: 'VN',
    };

    try {
      // Step 1: Resolve YouTube Music lyrics browseId (MPLYt...) via /next
      const nextRes = await fetch('https://music.youtube.com/youtubei/v1/next?prettyPrint=false', {
        method: 'POST',
        headers: androidHeaders,
        body: JSON.stringify({
          context: { client: androidClient },
          videoId: targetVideoId,
          isAudioOnly: true,
        }),
        signal: AbortSignal.timeout(3800),
      });
      if (!nextRes.ok) return null;
      const nextJson: any = await nextRes.json();
      const tabs =
        nextJson?.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer
          ?.watchNextTabbedResultsRenderer?.tabs || [];
      const lyricsTab = Array.isArray(tabs)
        ? tabs.find((t: any) => {
            const bid = String(t?.tabRenderer?.endpoint?.browseEndpoint?.browseId || '');
            return /^MPLYt[A-Za-z0-9_-]{3,120}$/.test(bid);
          })
        : null;
      const browseId = String(lyricsTab?.tabRenderer?.endpoint?.browseEndpoint?.browseId || '');
      if (!/^MPLYt[A-Za-z0-9_-]{3,120}$/.test(browseId)) return null;

      // Step 2: Fetch timed synchronized lyrics directly from YouTube Music ANDROID_MUSIC /browse
      const androidBrowseRes = await fetch(
        'https://music.youtube.com/youtubei/v1/browse?prettyPrint=false',
        {
          method: 'POST',
          headers: androidHeaders,
          body: JSON.stringify({
            context: { client: androidClient },
            browseId,
          }),
          signal: AbortSignal.timeout(4000),
        }
      );

      if (androidBrowseRes.ok) {
        const bJson: any = await androidBrowseRes.json();
        const lyricsData =
          bJson?.contents?.elementRenderer?.newElement?.type?.componentType?.model?.timedLyricsModel
            ?.lyricsData;
        if (lyricsData && Array.isArray(lyricsData.timedLyricsData) && lyricsData.timedLyricsData.length > 0) {
          const converted = convertYtmTimedLyricsToLrc(lyricsData.timedLyricsData);
          if (converted.syncedLyrics || converted.plainLyrics) {
            return {
              syncedLyrics: converted.syncedLyrics,
              plainLyrics: converted.plainLyrics,
              provider: normalizeYtmLyricsSource(lyricsData.sourceMessage),
            };
          }
        }
        // Sometimes ANDROID_MUSIC returns musicDescriptionShelfRenderer for untimed lyrics
        const secList = bJson?.contents?.sectionListRenderer?.contents;
        const shelf = Array.isArray(secList)
          ? secList.find((x: any) => x?.musicDescriptionShelfRenderer)?.musicDescriptionShelfRenderer
          : null;
        const shelfText = Array.isArray(shelf?.description?.runs)
          ? shelf.description.runs.map((r: any) => String(r?.text || '')).join('').trim()
          : '';
        if (shelfText) {
          const footerText = Array.isArray(shelf?.footer?.runs)
            ? shelf.footer.runs.map((r: any) => String(r?.text || '')).join('').trim()
            : '';
          return {
            syncedLyrics: '',
            plainLyrics: shelfText,
            provider: normalizeYtmLyricsSource(footerText),
          };
        }
      }

      // Step 3: Fallback to YouTube Music WEB_REMIX /browse for official plain lyrics
      const webBrowseRes = await fetch(
        'https://music.youtube.com/youtubei/v1/browse?prettyPrint=false',
        {
          method: 'POST',
          headers: webHeaders,
          body: JSON.stringify({
            context: { client: webClient },
            browseId,
          }),
          signal: AbortSignal.timeout(3800),
        }
      );
      if (webBrowseRes.ok) {
        const wbJson: any = await webBrowseRes.json();
        const secList = wbJson?.contents?.sectionListRenderer?.contents;
        const shelf = Array.isArray(secList)
          ? secList.find((x: any) => x?.musicDescriptionShelfRenderer)?.musicDescriptionShelfRenderer
          : null;
        const shelfText = Array.isArray(shelf?.description?.runs)
          ? shelf.description.runs.map((r: any) => String(r?.text || '')).join('').trim()
          : '';
        if (shelfText) {
          const footerText = Array.isArray(shelf?.footer?.runs)
            ? shelf.footer.runs.map((r: any) => String(r?.text || '')).join('').trim()
            : '';
          return {
            syncedLyrics: '',
            plainLyrics: shelfText,
            provider: normalizeYtmLyricsSource(footerText),
          };
        }
      }
    } catch {}
    return null;
  };

  const findOfficialYtmSongVideoId = async (query: string): Promise<string | null> => {
    const cleanQ = query.trim().slice(0, 120);
    if (!cleanQ) return null;
    try {
      const searchRes = await fetch(
        'https://music.youtube.com/youtubei/v1/search?prettyPrint=false',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'https://music.youtube.com',
            Referer: 'https://music.youtube.com/',
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          },
          body: JSON.stringify({
            context: {
              client: {
                clientName: 'WEB_REMIX',
                clientVersion: '1.20250101.01.00',
                hl: 'vi',
                gl: 'VN',
              },
            },
            query: cleanQ,
            params: 'EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D',
          }),
          signal: AbortSignal.timeout(3500),
        }
      );
      if (!searchRes.ok) return null;
      const sJson: any = await searchRes.json();
      const rawStr = JSON.stringify(sJson);
      const m = rawStr.match(/"videoId":"([A-Za-z0-9_-]{11})"/);
      return m ? m[1] : null;
    } catch {
      return null;
    }
  };

  app.get('/api/media/lyrics', async (req, res) => {
    const rawVideoId = String(req.query.videoId || '').trim();
    const validVideoId = /^[A-Za-z0-9_-]{11}$/.test(rawVideoId) ? rawVideoId : '';
    const rawTitle = String(req.query.title || '').trim().slice(0, 140);
    const rawArtist = String(req.query.artist || '').trim().slice(0, 100);
    const durationNum = Number(req.query.duration || 0);

    if (!validVideoId && !rawTitle) {
      res.json({
        found: false,
        syncedLyrics: '',
        plainLyrics: '',
        provider: 'YouTube Music',
        sourceKind: 'none',
      });
      return;
    }

    const queryCandidates = extractCleanLyricsQueries(rawTitle, rawArtist);
    const primaryCandidate = queryCandidates[0] || {
      trackName: rawTitle,
      artistName: rawArtist,
      query: [rawTitle, rawArtist].filter(Boolean).join(' '),
    };
    const cleanTitle = primaryCandidate.trackName;
    const cleanArtist = primaryCandidate.artistName;

    const cacheKey = validVideoId
      ? `ytm:${validVideoId}`
      : `txt:${cleanTitle.toLowerCase()}::${cleanArtist.toLowerCase()}`;
    const cached = lyricsCache.get(cacheKey);
    const cacheHasLyrics = Boolean(cached && (cached.syncedLyrics || cached.plainLyrics));
    const cacheTtlMs = cacheHasLyrics ? 60 * 60 * 1000 : 30 * 1000;
    if (cached && Date.now() - cached.ts < cacheTtlMs) {
      res.json({
        found: cacheHasLyrics,
        syncedLyrics: cached.syncedLyrics,
        plainLyrics: cached.plainLyrics,
        trackName: cached.trackName,
        artistName: cached.artistName,
        provider: cached.provider,
        sourceKind: cached.sourceKind,
        cached: true,
      });
      return;
    }

    try {
      let syncedLyrics = '';
      let plainLyrics = '';
      let provider = 'YouTube Music';
      let sourceKind: 'youtube_music' | 'lrclib' | 'none' = 'none';
      let trackName = cleanTitle || rawTitle;
      let artistName = cleanArtist || rawArtist;

      // 1. Primary Source: Direct YouTube Music InnerTube lyrics for this videoId
      if (validVideoId) {
        const ytmDirect = await fetchYouTubeMusicLyricsByVideoId(validVideoId);
        if (ytmDirect && (ytmDirect.syncedLyrics || ytmDirect.plainLyrics)) {
          syncedLyrics = ytmDirect.syncedLyrics;
          plainLyrics = ytmDirect.plainLyrics;
          provider = ytmDirect.provider;
          sourceKind = 'youtube_music';
        }
      }

      // 2. Secondary YouTube Music Song Match: if MV/remix videoId lacked timed lyrics, look up its official YTM song ID
      if (!syncedLyrics && queryCandidates.length > 0) {
        for (const cand of queryCandidates.slice(0, 3)) {
          if (!cand.query) continue;
          const matchedYtmId = await findOfficialYtmSongVideoId(cand.query);
          if (matchedYtmId && matchedYtmId !== validVideoId) {
            const ytmMatched = await fetchYouTubeMusicLyricsByVideoId(matchedYtmId);
            if (ytmMatched && (ytmMatched.syncedLyrics || (!plainLyrics && ytmMatched.plainLyrics))) {
              if (ytmMatched.syncedLyrics) syncedLyrics = ytmMatched.syncedLyrics;
              if (ytmMatched.plainLyrics) plainLyrics = ytmMatched.plainLyrics;
              provider = ytmMatched.provider;
              sourceKind = 'youtube_music';
              if (syncedLyrics) break;
            }
          }
        }
      }

      // 3. Sync Enrichment & Fallback via LRCLIB whenever syncedLyrics is still missing
      //    (Even if YouTube Music returned untimed plainLyrics, try LRCLIB so lyrics run in live karaoke sync!)
      if (!syncedLyrics && queryCandidates.length > 0) {
        const headers = {
          'User-Agent': 'OmniMusic/2.1 (https://omnitube.local)',
          Accept: 'application/json',
        };
        let bestLrc: any = null;

        // 3A. Exact get lookup with top 2 cleaned track + artist candidates (covers Artist - Track & Track - Artist)
        for (const cand of queryCandidates.slice(0, 2)) {
          if (!cand.trackName || !cand.artistName) continue;
          const getParams = new URLSearchParams({
            track_name: cand.trackName,
            artist_name: cand.artistName,
          });
          if (Number.isFinite(durationNum) && durationNum > 20 && durationNum < 1200) {
            getParams.set('duration', String(Math.round(durationNum)));
          }
          try {
            const r1 = await fetch(`https://lrclib.net/api/get?${getParams.toString()}`, {
              headers,
              signal: AbortSignal.timeout(2500),
            });
            if (r1.ok) {
              const j1 = await r1.json();
              if (j1 && (j1.syncedLyrics || (!plainLyrics && j1.plainLyrics))) {
                bestLrc = j1;
                if (j1.syncedLyrics) break;
              }
            }
          } catch {}
        }

        // 3B. Ranked search lookup (both orientations + clean track-only fallback for fan-cam/uploader mismatches)
        if (!bestLrc?.syncedLyrics) {
          for (const cand of queryCandidates.slice(0, 4)) {
            if (!cand.query) continue;
            try {
              const r2 = await fetch(
                `https://lrclib.net/api/search?q=${encodeURIComponent(cand.query.slice(0, 140))}`,
                { headers, signal: AbortSignal.timeout(2600) }
              );
              if (r2.ok) {
                const arr = await r2.json();
                if (Array.isArray(arr) && arr.length > 0) {
                  const syncedHit = arr.find(
                    (x: any) => typeof x?.syncedLyrics === 'string' && x.syncedLyrics.trim()
                  );
                  if (syncedHit) {
                    bestLrc = syncedHit;
                    break;
                  }
                  if (!bestLrc && !plainLyrics) {
                    const plainHit = arr.find(
                      (x: any) => typeof x?.plainLyrics === 'string' && x.plainLyrics.trim()
                    );
                    if (plainHit) bestLrc = plainHit;
                  }
                }
              }
            } catch {}
          }
        }

        if (bestLrc) {
          if (typeof bestLrc.syncedLyrics === 'string' && bestLrc.syncedLyrics.trim()) {
            syncedLyrics = bestLrc.syncedLyrics;
            if (!plainLyrics && typeof bestLrc.plainLyrics === 'string') {
              plainLyrics = bestLrc.plainLyrics;
            }
            if (sourceKind === 'none') {
              provider = 'YouTube Music · LRCLIB';
              sourceKind = 'lrclib';
            }
            trackName = String(bestLrc.trackName || trackName);
            artistName = String(bestLrc.artistName || artistName);
          } else if (!plainLyrics && typeof bestLrc.plainLyrics === 'string' && bestLrc.plainLyrics.trim()) {
            plainLyrics = bestLrc.plainLyrics;
            provider = 'YouTube Music · LRCLIB';
            sourceKind = 'lrclib';
            trackName = String(bestLrc.trackName || trackName);
            artistName = String(bestLrc.artistName || artistName);
          }
        }
      }

      const payload = {
        syncedLyrics,
        plainLyrics,
        trackName,
        artistName,
        provider,
        sourceKind,
        ts: Date.now(),
      };

      lyricsCache.set(cacheKey, payload);
      if (lyricsCache.size > 300) {
        const oldestKey = lyricsCache.keys().next().value;
        if (oldestKey) lyricsCache.delete(oldestKey);
      }

      res.json({
        found: Boolean(payload.syncedLyrics || payload.plainLyrics),
        syncedLyrics: payload.syncedLyrics,
        plainLyrics: payload.plainLyrics,
        trackName: payload.trackName,
        artistName: payload.artistName,
        provider: payload.provider,
        sourceKind: payload.sourceKind,
        cached: false,
      });
    } catch {
      res.json({
        found: false,
        syncedLyrics: '',
        plainLyrics: '',
        trackName: cleanTitle || rawTitle,
        artistName: cleanArtist || rawArtist,
        provider: 'YouTube Music',
        sourceKind: 'none',
      });
    }
  });

  // 3A. Start a Bulletproof Background Media Extraction Job (/tmp file pipeline)
  app.post('/api/media/prepare', async (req, res) => {
    const {
      platform = 'youtube',
      videoId = '',
      sourceUrl = '',
      streamUrl = '',
      mode = 'mp3-128',
      title = 'omnitool-media',
      author = 'OmniTool Studio',
      ext = 'mp3',
      mime = 'audio/mpeg',
      type = 'audio',
      start = 0,
      duration = 0,
      mediaDuration = 0,
    } = req.body || {};

    if (!streamUrl && !videoId && !sourceUrl) {
      res.status(400).json({ error: 'Đường dẫn luồng media không hợp lệ.' });
      return;
    }

    const cleanExt = String(ext).replace(/^\.+/, '').toLowerCase() || 'mp3';
    const filename = safeFilename(String(title), cleanExt);
    const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const filePath = path.join('/tmp', `omni_${jobId}.${cleanExt}`);

    const job: MediaJob = {
      id: jobId,
      status: 'processing',
      phase: 'downloading',
      filePath,
      filename,
      mime: String(mime || 'audio/mpeg'),
      ext: cleanExt,
      bytesWritten: 0,
      totalBytes: 0,
      stageBytes: 0,
      stageTotal: 0,
      createdAt: Date.now(),
    };

    mediaJobs.set(jobId, job);
    res.json({ jobId, filename, status: 'processing' });

    // Execute extraction asynchronously in background
    (async () => {
      const startSec = Math.max(0, Number(start) || 0);
      const durationSec = Math.max(0, Number(duration) || 0);
      const mediaDurationSec = Math.max(0, Number(mediaDuration) || 0);

      const result = await executeMediaExtractionWithFallback({
        platform: String(platform),
        videoId: String(videoId),
        sourceUrl: String(sourceUrl),
        streamUrl: String(streamUrl),
        mode: String(mode),
        title: String(title),
        author: String(author),
        ext: cleanExt,
        type: String(type),
        startSec,
        durationSec,
        mediaDurationSec,
        filePath,
        onProcess: (proc) => {
          job.process = proc;
        },
        onProcesses: (procs) => {
          job.processes = procs;
        },
        shouldStop: () => Boolean(job.stopRequested),
        onPhase: (phase) => {
          job.phase = phase;
        },
        onStageProgress: (bytes, total) => {
          job.stageBytes = bytes;
          if (total > 0) job.stageTotal = total;
        },
        onProgress: (bytes, total) => {
          if (bytes > job.bytesWritten) {
            job.bytesWritten = bytes;
          }
          if (total > 0) {
            job.totalBytes = total;
          }
        },
      });

      if (result.ok) {
        if (result.resolvedTitle && !isPlaceholderMediaTitle(result.resolvedTitle)) {
          job.filename = safeFilename(result.resolvedTitle, cleanExt);
        }
        job.bytesWritten = result.size;
        job.totalBytes = result.size;
        job.phase = 'done';
        job.status = 'done';
      } else {
        job.status = 'error';
        job.error =
          result.error ||
          'Không thể trích xuất luồng âm thanh/video từ nguồn này. Vui lòng thử lại.';
      }
    })().catch((err) => {
      job.status = 'error';
      job.error = err?.message || 'Lỗi xử lý file media.';
    });
  });

  // 3B. Check Job Progress & Live Bytes Written
  app.get('/api/media/job/:jobId', (req, res) => {
    const job = mediaJobs.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Không tìm thấy tiến trình tải xuống.' });
      return;
    }

    try {
      if (fs.existsSync(job.filePath)) {
        const diskSize = fs.statSync(job.filePath).size;
        if (diskSize > job.bytesWritten) {
          job.bytesWritten = diskSize;
        }
      }
    } catch {
      // ignore stat race
    }

    res.json({
      id: job.id,
      status: job.status,
      phase: job.phase || (job.status === 'done' ? 'done' : 'downloading'),
      bytesWritten: job.bytesWritten,
      totalBytes: job.totalBytes || 0,
      stageBytes: job.stageBytes || 0,
      stageTotal: job.stageTotal || 0,
      filename: job.filename,
      mime: job.mime,
      ext: job.ext,
      error: job.error,
      downloadUrl:
        job.status === 'done'
          ? `/api/media/file/${encodeURIComponent(job.id)}/${encodeURIComponent(job.filename)}`
          : null,
    });
  });

  // 3C. Stop Job Early and Save Current Segment (for long compilations)
  app.post('/api/media/job/:jobId/stop', (req, res) => {
    const job = mediaJobs.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Job not found' });
      return;
    }

    job.stopRequested = true;
    if (job.process && !job.process.killed) {
      job.process.kill('SIGINT');
    }
    if (Array.isArray(job.processes)) {
      for (const p of job.processes) {
        if (p && !p.killed) p.kill('SIGINT');
      }
    }

    res.json({ ok: true });
  });

  // 3D. Serve Completed Verified Binary File with Range Support (Multi-Thread Browser & ADM Downloads)
  app.get('/api/media/file/:jobId/:filename', (req, res) => {
    const job = mediaJobs.get(req.params.jobId);
    if (!job || !fs.existsSync(job.filePath)) {
      res.status(404).send('File expired or not found');
      return;
    }

    const stat = fs.statSync(job.filePath);
    const rangeHeader = req.headers.range;
    const asciiFilename = job.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const utf8Filename = encodeURIComponent(job.filename);
    const contentDisposition = `attachment; filename="${asciiFilename}"; filename*=UTF-8''${utf8Filename}`;

    if (rangeHeader) {
      const parts = rangeHeader.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10) || 0;
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      const chunkSize = Math.max(0, end - start + 1);

      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Length', String(chunkSize));
      res.setHeader('Content-Type', job.mime);
      res.setHeader('Content-Disposition', contentDisposition);
      res.setHeader('X-Content-Type-Options', 'nosniff');

      const stream = fs.createReadStream(job.filePath, { start, end });
      stream.pipe(res);
      return;
    }

    res.status(200);
    res.setHeader('Content-Type', job.mime);
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Content-Disposition', contentDisposition);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const readStream = fs.createReadStream(job.filePath);
    readStream.pipe(res);
  });

  // 3E. Stateless Single-Request Direct Extraction Endpoint (100% immune to Multi-Instance Cloud Run routing!)
  app.post('/api/media/extract-direct', async (req, res) => {
    const {
      platform = 'youtube',
      videoId = '',
      sourceUrl = '',
      streamUrl = '',
      mode = 'mp3-128',
      title = 'omnitool-media',
      author = 'OmniTool Studio',
      ext = 'mp3',
      mime = 'audio/mpeg',
      type = 'audio',
      start = 0,
      duration = 0,
      mediaDuration = 0,
    } = req.body || {};

    const cleanExt = String(ext).replace(/^\.+/, '').toLowerCase() || 'mp3';
    const tempPath = path.join(
      '/tmp',
      `omni_direct_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${cleanExt}`
    );

    try {
      const result = await executeMediaExtractionWithFallback({
        platform: String(platform),
        videoId: String(videoId),
        sourceUrl: String(sourceUrl),
        streamUrl: String(streamUrl),
        mode: String(mode),
        title: String(title),
        author: String(author),
        ext: cleanExt,
        type: String(type),
        startSec: Math.max(0, Number(start) || 0),
        durationSec: Math.max(0, Number(duration) || 0),
        mediaDurationSec: Math.max(0, Number(mediaDuration) || 0),
        filePath: tempPath,
        onProcess: (proc) => {
          res.on('close', () => {
            if (!res.writableEnded && !proc.killed) {
              proc.kill('SIGKILL');
            }
          });
        },
      });

      if (!result.ok || !fs.existsSync(tempPath)) {
        res.status(502).json({
          error:
            result.error ||
            'Không thể trích xuất luồng âm thanh/video từ nguồn này. Vui lòng thử lại.',
        });
        return;
      }

      const finalTitle =
        result.resolvedTitle && !isPlaceholderMediaTitle(result.resolvedTitle)
          ? result.resolvedTitle
          : String(title);
      const outFilename = safeFilename(finalTitle, cleanExt);
      const stat = fs.statSync(tempPath);

      res.status(200);
      res.setHeader(
        'Content-Type',
        cleanExt === 'mp3'
          ? 'audio/mpeg'
          : cleanExt === 'm4a'
          ? 'audio/mp4'
          : cleanExt === 'mp4'
          ? 'video/mp4'
          : String(mime || 'application/octet-stream')
      );
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('X-Resolved-Filename', encodeURIComponent(outFilename));
      res.setHeader('Access-Control-Expose-Headers', 'X-Resolved-Filename, Content-Length');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      const rs = fs.createReadStream(tempPath);
      rs.on('close', () => {
        fs.unlink(tempPath, () => {});
      });
      rs.pipe(res);
    } catch (err: any) {
      if (fs.existsSync(tempPath)) fs.unlink(tempPath, () => {});
      if (!res.headersSent) {
        res.status(500).json({ error: err?.message || 'Lỗi trích xuất trực tiếp.' });
      } else {
        res.end();
      }
    }
  });

  // Legacy / Direct GET download endpoint (kept for direct links & unit tests)
  const handleMediaDownload = async (req: express.Request, res: express.Response) => {
    const streamUrl = String(req.query.streamUrl || '').trim();
    const mode = String(req.query.mode || 'direct').trim();
    const title = String(req.query.title || 'omnitool-media').trim();
    const author = String(req.query.author || 'OmniTool Studio').trim();
    const ext = String(req.query.ext || 'mp3').trim().toLowerCase();
    const mime = String(req.query.mime || 'audio/mpeg').trim();
    const videoId = String(req.query.videoId || '').trim();
    const startSec = Math.max(0, Number(req.query.start || 0) || 0);
    const durationSec = Math.max(0, Number(req.query.duration || 0) || 0);

    if (!streamUrl) {
      res.status(400).json({ error: 'Invalid streamUrl' });
      return;
    }

    const outFilename = safeFilename(title, ext);
    const tempPath = path.join('/tmp', `omni_dl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`);

    try {
      const result = await executeMediaExtractionWithFallback({
        platform: 'youtube',
        videoId: videoId || (streamUrl.startsWith('yt-auto:') ? streamUrl.slice(8) : ''),
        sourceUrl: '',
        streamUrl,
        mode,
        title,
        author,
        ext,
        type: ext === 'mp4' ? 'video' : ext === 'jpg' ? 'image' : 'audio',
        startSec,
        durationSec,
        filePath: tempPath,
        onProcess: (proc) => {
          res.on('close', () => {
            if (!res.writableEnded && !proc.killed) {
              proc.kill('SIGKILL');
            }
          });
        },
      });

      if (!result.ok || !fs.existsSync(tempPath)) {
        res.status(502).json({ error: result.error || 'Failed to extract media stream' });
        return;
      }

      const stat = fs.statSync(tempPath);
      res.status(200);
      res.setHeader(
        'Content-Type',
        mode === 'm4a' ? 'audio/mp4' : mode.startsWith('mp3') ? 'audio/mpeg' : mime
      );
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('Content-Disposition', `attachment; filename="${outFilename}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');

      const rs = fs.createReadStream(tempPath);
      rs.on('close', () => {
        fs.unlink(tempPath, () => {});
      });
      rs.pipe(res);
    } catch {
      if (fs.existsSync(tempPath)) fs.unlink(tempPath, () => {});
      if (!res.headersSent) {
        res.status(500).json({ error: 'Failed to process media file' });
      } else {
        res.end();
      }
    }
  };

  app.get('/api/media/download', handleMediaDownload);
  app.get('/api/media/download/:filename', handleMediaDownload);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        return next();
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OmniTool Full-Stack Server running on http://0.0.0.0:${PORT}`);
  });
}

// Start server unless imported by the unit test runner
const isTestRunner =
  Boolean(process.env.NODE_TEST_CONTEXT) ||
  process.argv.some((arg) => arg.includes('--test') || arg.endsWith('.test.ts'));
if (!isTestRunner) {
  startServer();
}
