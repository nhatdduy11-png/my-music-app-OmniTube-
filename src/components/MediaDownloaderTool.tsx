import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  Music,
  Video,
  Image as ImageIcon,
  Search,
  Sparkles,
  ClipboardPaste,
  Loader2,
  ExternalLink,
  CheckCircle2,
  Radio,
  Scissors,
  XCircle,
  Tv,
  Film,
  Zap,
  Clock,
  Eye,
  Flame,
  Copy,
  Check,
  QrCode,
  X,
  Sliders,
  Tag,
  History,
  Trash2,
  Wand2,
  Headphones,
  Gauge,
} from 'lucide-react';
import { Lang } from '../i18n';
import { playBeep, copyToClipboard } from '../utils/browser';
import {
  analyzeSmartMediaInput,
  parseFlexibleTimecode,
  formatTimecodeMMSS,
  parseSmartTrackMetadata,
  estimateMediaFileSize,
  buildCustomMediaFilename,
  FilenameTemplateMode,
} from '../utils/logic';
import {
  getYouTubeAudioStreamUrl,
  getYouTubeErrorCode,
  searchYouTube,
} from '../utils/youtubeClient';
import { YouTubeHiFiWatchTab } from './YouTubeHiFiWatchTab';

export type AudioDspPreset =
  | 'original'
  | 'bass-boost'
  | 'nightcore'
  | 'slowed-reverb'
  | 'vocal-clarity';

export interface MediaVaultItem {
  id: string;
  title: string;
  author: string;
  platform: 'youtube' | 'tiktok';
  sourceUrl: string;
  thumbnail: string;
  filename: string;
  ext: string;
  size: number;
  type: 'audio' | 'video' | 'image';
  dspLabel?: string;
  blobUrl?: string;
  createdAt: string;
}

function isMediaVaultItem(value: unknown): value is MediaVaultItem {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const item = value as Partial<MediaVaultItem>;
  return (
    typeof item.id === 'string' &&
    typeof item.title === 'string' &&
    typeof item.author === 'string' &&
    (item.platform === 'youtube' || item.platform === 'tiktok') &&
    typeof item.sourceUrl === 'string' &&
    typeof item.thumbnail === 'string' &&
    typeof item.filename === 'string' &&
    typeof item.ext === 'string' &&
    typeof item.size === 'number' &&
    Number.isFinite(item.size) &&
    (item.type === 'audio' || item.type === 'video' || item.type === 'image') &&
    typeof item.createdAt === 'string'
  );
}

const DSP_PRESET_LIST: {
  id: AudioDspPreset;
  labelVi: string;
  labelEn: string;
  badge: string;
  descVi: string;
  descEn: string;
  rate: number;
}[] = [
  {
    id: 'original',
    labelVi: 'Chuẩn Studio Gốc (Bit-Perfect)',
    labelEn: 'Original Studio (Bit-Perfect)',
    badge: '1.0x · Flat EQ',
    descVi: 'Giữ nguyên dải tần số gốc 320kbps CBR không nén lại',
    descEn: 'Unaltered 320kbps CBR bit-perfect stream',
    rate: 1.0,
  },
  {
    id: 'bass-boost',
    labelVi: 'Bass Boost Remix (+6dB Sub)',
    labelEn: 'Bass Boost Remix (+6dB Sub)',
    badge: '+6dB @ 85Hz',
    descVi: 'Tăng lực âm trầm Sub-Bass ấm & căng cho nhạc Remix / VinaHouse',
    descEn: 'Punchy low-shelf 85Hz boost for EDM & Remix tracks',
    rate: 1.0,
  },
  {
    id: 'nightcore',
    labelVi: 'Speed Up / Nightcore (1.15x)',
    labelEn: 'Speed Up / Nightcore (1.15x)',
    badge: '1.15x Tempo',
    descVi: 'Tăng tốc độ & nâng tông nhẹ theo chuẩn TikTok Speed Up',
    descEn: '1.15x tempo & pitch lift for upbeat TikTok vibe',
    rate: 1.15,
  },
  {
    id: 'slowed-reverb',
    labelVi: 'Slowed + Chill (0.88x)',
    labelEn: 'Slowed + Chill (0.88x)',
    badge: '0.88x Lofi',
    descVi: 'Hạ tốc độ 0.88x trầm ấm, lọc mượt dải cao kiểu Lofi Chill',
    descEn: '0.88x warm slowed tempo with smooth high-rolloff',
    rate: 0.88,
  },
  {
    id: 'vocal-clarity',
    labelVi: 'Tách Lời Rõ / Podcast (Vocal)',
    labelEn: 'Vocal & Podcast Clarity',
    badge: '+4dB @ 3kHz',
    descVi: 'Khử ù âm trầm <100Hz & làm sáng giọng hát / lời thoại',
    descEn: '100Hz low-cut + 3kHz vocal presence boost',
    rate: 1.0,
  },
];

const DEV_SUPPORT_INFO = {
  bankName: 'Vietcombank',
  bankCode: 'VCB · VietQR Napas 247',
  accountName: 'NGUYEN NHAT DUY',
  accountNo: '9977362643',
  qrCroppedPath: './assets/aistudio/vietcombank_qr_cropped.jpg',
  qrImagePath:
    './assets/aistudio/Vietcombank_Vietcombank_6239c1b1-80b7-4d89-ab6f-438cf1a44728_399aa7ad.jpg',
};

interface ToolProps {
  lang: Lang;
  soundOn: boolean;
  showToast: (msg: string, ms?: number) => void;
}

interface MediaFormatItem {
  id: string;
  label: string;
  badge: string;
  ext: string;
  type: 'audio' | 'video' | 'image';
  quality: string;
  streamUrl: string;
  transcodeMode: 'direct' | 'mp3-320' | 'mp3-128' | 'm4a';
  mime: string;
}

interface ResolvedMediaData {
  platform: 'youtube' | 'tiktok';
  id: string;
  sourceUrl?: string;
  title: string;
  author: string;
  authorHandle?: string;
  authorAvatar?: string;
  avatar?: string;
  duration: number;
  thumbnail: string;
  maxResThumbnail?: string;
  previewVideoUrl?: string;
  previewAudioUrl?: string;
  embedUrl?: string;
  directStreamUrl?: string;
  musicInfo?: {
    title: string;
    author: string;
  };
  stats?: {
    views?: number;
    likes?: number;
    comments?: number;
    shares?: number;
  };
  relatedVideos?: TikTokSearchItem[];
  formats: MediaFormatItem[];
}

interface TikTokSearchItem {
  id: string;
  title: string;
  author: string;
  authorAvatar?: string;
  avatar?: string;
  duration: number;
  cover: string;
  url: string;
  musicTitle: string;
  plays: number;
  views?: number;
}

export type DownloadStatus =
  | 'idle'
  | 'preparing'
  | 'staging'
  | 'encoding'
  | 'downloading'
  | 'completed'
  | 'error';

export interface CompletedFileReady {
  filename: string;
  serverUrl: string;
  blobUrl: string;
  sourceUrl: string;
  size: number;
  ext: string;
  mime: string;
  type: 'audio' | 'video' | 'image';
}

export interface DownloadSuccessModalState {
  open: boolean;
  file: CompletedFileReady | null;
  sourceUrl: string;
}

const SAMPLE_LINKS = [
  {
    label: 'YouTube · Nhìn Em Lần Cuối Remix (Qiz)',
    platform: 'youtube',
    url: 'https://www.youtube.com/watch?v=CHxps1Fznn0',
  },
  {
    label: 'YouTube · Giá Như Anh Là Em Remix (4:30)',
    platform: 'youtube',
    url: 'https://www.youtube.com/watch?v=1M7JVSFTOus',
  },
  {
    label: 'TikTok · Official Clip & Nhạc MP3',
    platform: 'tiktok',
    url: 'https://www.tiktok.com/@tiktok/video/7106594312292453675',
  },
];

function formatDuration(sec: number): string {
  if (!sec || sec <= 0) return '00:00';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatNumber(n?: number): string {
  if (!n) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function extractCleanClientUrl(rawInput: string): string {
  const trimmed = (rawInput || '').trim();
  const segments = trimmed
    .split(/(?=https?:\/\/)/i)
    .map((s) => s.trim())
    .filter((s) => /^https?:\/\//i.test(s));
  if (segments.length > 0) {
    const lastSegment = segments[segments.length - 1];
    const m = lastSegment.match(/https?:\/\/[^\s"'<>]+/i);
    if (m) {
      return m[0].replace(/[),.!;]+$/, '');
    }
  }
  const m = trimmed.match(/https?:\/\/[^\s"'<>]+/i);
  if (m) {
    return m[0].replace(/[),.!;]+$/, '');
  }
  return trimmed;
}

function makeSafeClientFilename(title: string, ext: string): string {
  const cleanExt = (ext || 'mp3').replace(/^\.+/, '').toLowerCase() || 'mp3';
  const cleaned = (title || 'omnitool-media')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${cleaned || 'omnitool-media'}.${cleanExt}`;
}

function buildClientId3v2Header(title: string, artist: string): Uint8Array {
  const toAsciiBytes = (str: string): Uint8Array => {
    const clean = (str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .slice(0, 120);
    const arr = new Uint8Array(clean.length);
    for (let i = 0; i < clean.length; i++) {
      const code = clean.charCodeAt(i);
      arr[i] = code < 256 ? code : 63;
    }
    return arr;
  };

  const makeFrame = (id: string, text: string): Uint8Array => {
    const strBytes = toAsciiBytes(text);
    const payloadLen = 1 + strBytes.length;
    const frame = new Uint8Array(10 + payloadLen);
    for (let i = 0; i < 4; i++) frame[i] = id.charCodeAt(i);
    frame[4] = (payloadLen >>> 24) & 0xff;
    frame[5] = (payloadLen >>> 16) & 0xff;
    frame[6] = (payloadLen >>> 8) & 0xff;
    frame[7] = payloadLen & 0xff;
    frame[8] = 0;
    frame[9] = 0;
    frame[10] = 0; // ISO-8859-1
    frame.set(strBytes, 11);
    return frame;
  };

  const f1 = makeFrame('TIT2', title || 'OmniTube Audio');
  const f2 = makeFrame('TPE1', artist || 'OmniTube Studio');
  const framesLen = f1.length + f2.length;

  const out = new Uint8Array(10 + framesLen);
  out[0] = 0x49; // 'I'
  out[1] = 0x44; // 'D'
  out[2] = 0x33; // '3'
  out[3] = 3; // v2.3
  out[4] = 0;
  out[5] = 0;
  out[6] = (framesLen >> 21) & 0x7f;
  out[7] = (framesLen >> 14) & 0x7f;
  out[8] = (framesLen >> 7) & 0x7f;
  out[9] = framesLen & 0x7f;
  out.set(f1, 10);
  out.set(f2, 10 + f1.length);
  return out;
}

function fixClientTikWmUrl(url?: string): string {
  if (!url) return '';
  const t = String(url).trim();
  if (t.startsWith('//')) return `https:${t}`;
  if (t.startsWith('/')) return `https://www.tikwm.com${t}`;
  return t;
}

function extractClientMediaId(rawUrl: string): { platform: 'youtube' | 'tiktok'; id: string } {
  const trimmed = extractCleanClientUrl(rawUrl);
  if (/(?:tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com)/i.test(trimmed)) {
    const m =
      trimmed.match(/\/(?:video|photo|v)\/(\d+)/) ||
      trimmed.match(/[?&]item_id=(\d+)/) ||
      trimmed.match(/(\d{15,22})/) ||
      trimmed.match(/(?:vt|vm)\.tiktok\.com\/([A-Za-z0-9_-]+)/) ||
      trimmed.match(/tiktok\.com\/t\/([A-Za-z0-9_-]+)/) ||
      trimmed.match(/tiktok\.com\/([A-Za-z0-9_-]{6,16})/);
    return { platform: 'tiktok', id: m ? m[1] : '' };
  }
  const ytMatch =
    trimmed.match(/(?:[?&]v=|youtu\.be\/|shorts\/|embed\/|live\/|\/v\/)([a-zA-Z0-9_-]{11})/) ||
    (/^[a-zA-Z0-9_-]{11}$/.test(trimmed) ? [trimmed, trimmed] : null);
  return { platform: 'youtube', id: ytMatch ? ytMatch[1] : '' };
}

function isValidMediaLink(rawUrl: string): boolean {
  const trimmed = extractCleanClientUrl(rawUrl);
  if (!trimmed) return false;
  if (/(?:tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com)/i.test(trimmed)) return true;
  if (
    /(?:youtube\.com|youtu\.be)/i.test(trimmed) &&
    /(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([a-zA-Z0-9_-]{11})/.test(trimmed)
  ) {
    return true;
  }
  return /^[a-zA-Z0-9_-]{11}$/.test(trimmed);
}

// Client-Side Direct SnapTik/TikWM Resolver (Runs directly in user's browser over CORS *)
function hasAsciiMarker(bytes: Uint8Array, marker: string): boolean {
  const mLen = marker.length;
  if (bytes.length < mLen) return false;
  const c0 = marker.charCodeAt(0);
  const limit = bytes.length - mLen;
  for (let i = 0; i <= limit; i++) {
    if (bytes[i] === c0) {
      let match = true;
      for (let j = 1; j < mLen; j++) {
        if (bytes[i + j] !== marker.charCodeAt(j)) {
          match = false;
          break;
        }
      }
      if (match) return true;
    }
  }
  return false;
}

async function inspectClientMediaBlob(
  blob: Blob
): Promise<{ isMp4Container: boolean; hasVideoTrack: boolean }> {
  try {
    const headBytes = new Uint8Array(
      await blob.slice(0, Math.min(blob.size, 256 * 1024)).arrayBuffer()
    );
    const isMp4Container =
      headBytes.length >= 8 &&
      headBytes[4] === 0x66 &&
      headBytes[5] === 0x74 &&
      headBytes[6] === 0x79 &&
      headBytes[7] === 0x70; // 'ftyp'
    if (!isMp4Container) {
      return { isMp4Container: false, hasVideoTrack: false };
    }
    const videoMarkers = ['vide', 'vmhd', 'avc1', 'hev1', 'hvc1', 'mp4v', 'vp09', 'av01'];
    for (const m of videoMarkers) {
      if (hasAsciiMarker(headBytes, m)) {
        return { isMp4Container: true, hasVideoTrack: true };
      }
    }
    if (blob.size > 256 * 1024) {
      const tailBytes = new Uint8Array(
        await blob.slice(Math.max(0, blob.size - 256 * 1024), blob.size).arrayBuffer()
      );
      for (const m of videoMarkers) {
        if (hasAsciiMarker(tailBytes, m)) {
          return { isMp4Container: true, hasVideoTrack: true };
        }
      }
    }
    return { isMp4Container: true, hasVideoTrack: false };
  } catch {
    return { isMp4Container: false, hasVideoTrack: false };
  }
}

function encodeAudioBufferToWavBlob(audioBuffer: AudioBuffer, mime: string): Blob {
  const numChannels = Math.min(2, Math.max(1, audioBuffer.numberOfChannels));
  const sampleRate = audioBuffer.sampleRate;
  const samples = audioBuffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = samples * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const ch0 = audioBuffer.getChannelData(0);
  const ch1 = numChannels > 1 ? audioBuffer.getChannelData(1) : ch0;
  let offset = 44;
  for (let i = 0; i < samples; i++) {
    const s0 = Math.max(-1, Math.min(1, ch0[i]));
    view.setInt16(offset, s0 < 0 ? s0 * 0x8000 : s0 * 0x7fff, true);
    offset += 2;
    if (numChannels > 1) {
      const s1 = Math.max(-1, Math.min(1, ch1[i]));
      view.setInt16(offset, s1 < 0 ? s1 * 0x8000 : s1 * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([buffer], { type: mime });
}

async function stripVideoTrackClientSide(
  videoBlob: Blob,
  exactMime: string
): Promise<Blob | null> {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    const ctx = new AudioCtx();
    try {
      const ab = await videoBlob.arrayBuffer();
      const decoded = await ctx.decodeAudioData(ab.slice(0));
      return encodeAudioBufferToWavBlob(decoded, exactMime);
    } finally {
      try {
        await ctx.close();
      } catch {}
    }
  } catch {
    return null;
  }
}

// Client-Side Direct SnapTik/TikWM Resolver (Runs directly in user's browser over CORS *)
async function resolveTikTokClientSide(rawUrl: string): Promise<ResolvedMediaData | null> {
  const cleanUrl = extractCleanClientUrl(rawUrl);
  try {
    const res = await fetch(
      `https://www.tikwm.com/api/?url=${encodeURIComponent(cleanUrl)}&hd=1`
    );
    const json = await res.json();
    if (json?.code === 0 && json?.data) {
      const d = json.data;
      const tkId = String(d.id || 'tiktok');
      const title = d.title || `TikTok_${tkId}`;
      const playUrl = fixClientTikWmUrl(d.play || d.wmplay);
      const hdPlayUrl = fixClientTikWmUrl(d.hdplay || d.play);
      const pureMusicUrl = fixClientTikWmUrl(d.music || d.music_info?.play);
      // Prioritize the actual video stream (playUrl / hdPlayUrl) for audio extraction so the exact audio of the clip is downloaded
      const audioStreamUrl = playUrl || hdPlayUrl || pureMusicUrl;
      const coverUrl =
        fixClientTikWmUrl(d.origin_cover || d.cover) ||
        'https://i.ytimg.com/vi/CHxps1Fznn0/hqdefault.jpg';

      const formats: MediaFormatItem[] = [
        {
          id: 'tiktok-mp3-320',
          label: 'Âm thanh Gốc Video MP3 (320kbps · Chỉ Âm Thanh)',
          badge: 'MP3 320k',
          ext: 'mp3',
          type: 'audio',
          quality: '320 kbps · Tách & mã hóa thuần âm thanh từ đúng video',
          streamUrl: audioStreamUrl,
          transcodeMode: 'mp3-320',
          mime: 'audio/mpeg',
        },
        {
          id: 'tiktok-mp3-orig',
          label: 'Âm thanh Gốc Video MP3 Nhanh (128kbps · Chỉ Âm Thanh)',
          badge: 'MP3 128k',
          ext: 'mp3',
          type: 'audio',
          quality: '128 kbps · Tách & mã hóa thuần âm thanh từ đúng video',
          streamUrl: audioStreamUrl,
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
          streamUrl: audioStreamUrl,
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
          streamUrl: hdPlayUrl || playUrl,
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
      ];

      return {
        platform: 'tiktok',
        id: tkId,
        sourceUrl: cleanUrl,
        title,
        author: d.author?.nickname || d.author?.unique_id || 'TikTok Creator',
        authorHandle: d.author?.unique_id ? `@${d.author.unique_id}` : '',
        avatar: fixClientTikWmUrl(d.author?.avatar) || '',
        duration: Number(d.duration || 30),
        thumbnail: coverUrl,
        previewVideoUrl: playUrl || '',
        previewAudioUrl: pureMusicUrl || audioStreamUrl || '',
        musicInfo: {
          title: d.music_info?.title || title,
          author: d.music_info?.author || d.author?.nickname || '',
        },
        stats: {
          views: d.play_count || 0,
          likes: d.digg_count || 0,
          comments: d.comment_count || 0,
          shares: d.share_count || 0,
        },
        formats,
      };
    }
  } catch {
    // ignore client fallback error
  }
  return null;
}

function inferClientDurationFromTitle(title: string, fallbackSec = 240): number {
  const lower = (title || '').toLowerCase();
  const hmMatch = lower.match(/\b([1-3])\s*(?:h|g|giờ|gio|tiếng|tieng)\s*([0-5]?\d)?\b/);
  if (hmMatch) {
    const h = parseInt(hmMatch[1], 10);
    const m = hmMatch[2] ? parseInt(hmMatch[2], 10) : 0;
    return h * 3600 + m * 60;
  }
  const minMatch = lower.match(/\b([1-9]\d)\s*(?:phút|phut|mins?|p)\b/);
  if (minMatch) {
    const mins = parseInt(minMatch[1], 10);
    if (mins >= 10 && mins <= 180) return mins * 60;
  }
  if (/\b(?:nonstop|liên khúc|lien khuc|list nhạc|list nhac|nhạc sàn|vietmix)\b/i.test(lower)) {
    return Math.max(fallbackSec, 2700);
  }
  return fallbackSec;
}

// Client-Side Direct YouTube Metadata Resolver (CORS *)
async function resolveYouTubeClientSide(
  rawUrl: string,
  ytId: string
): Promise<ResolvedMediaData | null> {
  const search = await searchYouTube(ytId, { type: 'video' });
  const hit = search.items.find((item) => item.id === ytId);
  if (!hit?.title) return null;

  const cleanUrl = extractCleanClientUrl(rawUrl);
  return {
    platform: 'youtube',
    id: ytId,
    sourceUrl: cleanUrl,
    title: hit.title,
    author: hit.author || 'YouTube Studio',
    duration: Number(hit.duration || 240),
    thumbnail: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
    maxResThumbnail: `https://i.ytimg.com/vi/${ytId}/maxresdefault.jpg`,
    previewAudioUrl: await getYouTubeAudioStreamUrl(ytId).catch(() => undefined),
    embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}?playsinline=1&rel=0&modestbranding=1`,
    stats: hit.views ? { views: Number(hit.views) } : undefined,
    formats: buildGuaranteedFormats('youtube', ytId, cleanUrl),
  };
}

function buildGuaranteedFormats(
  platform: 'youtube' | 'tiktok',
  id: string,
  rawUrl: string,
  existing?: MediaFormatItem[]
): MediaFormatItem[] {
  const list = Array.isArray(existing) ? [...existing] : [];
  const hasAudio = list.some((f) => f.type === 'audio');
  const hasVideo = list.some((f) => f.type === 'video');
  const hasImage = list.some((f) => f.type === 'image');

  const fallbackStream =
    platform === 'tiktok'
      ? `tk-auto:${/^\d{15,22}$/.test(id) ? id : encodeURIComponent(rawUrl)}`
      : `yt-auto:${id}`;
  const thumbUrl =
    platform === 'youtube' && id
      ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
      : 'https://i.ytimg.com/vi/1M7JVSFTOus/hqdefault.jpg';

  if (!hasAudio) {
    list.unshift(
      {
        id: `${platform}-mp3-320`,
        label: 'Âm thanh Gốc MP3 Studio (320kbps · Chỉ Âm Thanh)',
        badge: 'MP3 320k',
        ext: 'mp3',
        type: 'audio',
        quality: '320 kbps High-Fidelity · Tách & mã hóa thuần âm thanh',
        streamUrl: fallbackStream,
        transcodeMode: 'mp3-320',
        mime: 'audio/mpeg',
      },
      {
        id: `${platform}-mp3-128`,
        label: 'Âm thanh Gốc MP3 Tốc độ cao (128kbps · Chỉ Âm Thanh)',
        badge: 'MP3 128k',
        ext: 'mp3',
        type: 'audio',
        quality: '128 kbps · Chuẩn MP3 ID3v2 (Không hình)',
        streamUrl: fallbackStream,
        transcodeMode: 'mp3-128',
        mime: 'audio/mpeg',
      },
      {
        id: `${platform}-m4a`,
        label: 'Âm thanh Gốc M4A / AAC (Apple / Mobile)',
        badge: 'M4A Audio',
        ext: 'm4a',
        type: 'audio',
        quality: '192 kbps AAC · Tương thích Android/iOS (Không hình)',
        streamUrl: fallbackStream,
        transcodeMode: 'm4a',
        mime: 'audio/mp4',
      }
    );
  } else if (!list.some((f) => f.type === 'audio' && f.ext === 'm4a')) {
    const existingAudio = list.find((f) => f.type === 'audio');
    const lastAudioIdx = list.reduce(
      (acc, item, idx) => (item.type === 'audio' ? idx : acc),
      0
    );
    list.splice(lastAudioIdx + 1, 0, {
      id: `${platform}-m4a`,
      label: 'Âm thanh Gốc M4A / AAC (Apple / Mobile)',
      badge: 'M4A Audio',
      ext: 'm4a',
      type: 'audio',
      quality: '192 kbps AAC · Tương thích Android/iOS (Không hình)',
      streamUrl: existingAudio?.streamUrl || fallbackStream,
      transcodeMode: 'm4a',
      mime: 'audio/mp4',
    });
  }

  if (!hasVideo) {
    list.push({
      id: `${platform}-mp4-360p`,
      label:
        platform === 'tiktok'
          ? 'Video Không Logo HD (No Watermark .MP4)'
          : 'Video MP4 (360p Đầy đủ âm thanh)',
      badge: 'MP4 Video',
      ext: 'mp4',
      type: 'video',
      quality: 'MPEG-4 · H.264 + AAC',
      streamUrl: fallbackStream,
      transcodeMode: 'direct',
      mime: 'video/mp4',
    });
  }

  if (!hasImage) {
    list.push({
      id: `${platform}-thumb-max`,
      label: 'Ảnh bìa Thumbnail Gốc (HD .JPG)',
      badge: 'JPG HD',
      ext: 'jpg',
      type: 'image',
      quality: '1280×720 / HQ Cover',
      streamUrl: thumbUrl,
      transcodeMode: 'direct',
      mime: 'image/jpeg',
    });
  }

  return list;
}

function buildInstantMediaState(rawUrl: string): ResolvedMediaData {
  const cleanUrl = extractCleanClientUrl(rawUrl);
  const { platform, id } = extractClientMediaId(cleanUrl);
  const safeId = id || (platform === 'tiktok' ? 'tiktok' : 'CHxps1Fznn0');
  const isDefaultCompare = safeId === 'CHxps1Fznn0';
  return {
    platform,
    id: safeId,
    sourceUrl: cleanUrl,
    title: isDefaultCompare
      ? 'NHÌN EM LẦN CUỐI X EM NÀO CÓ TỘI | QIZ X CUONWGF | NHAC REMIX 2025'
      : platform === 'tiktok'
      ? `TikTok Video #${safeId}`
      : `YouTube Media (${safeId})`,
    author: isDefaultCompare ? 'Qiz remix' : platform === 'tiktok' ? 'TikTok Creator' : 'YouTube Studio',
    duration: isDefaultCompare ? 476 : 270,
    thumbnail:
      platform === 'youtube'
        ? `https://i.ytimg.com/vi/${safeId}/hqdefault.jpg`
        : 'https://i.ytimg.com/vi/CHxps1Fznn0/hqdefault.jpg',
    maxResThumbnail:
      platform === 'youtube'
        ? `https://i.ytimg.com/vi/${safeId}/maxresdefault.jpg`
        : undefined,
    embedUrl:
      platform === 'youtube'
        ? `https://www.youtube-nocookie.com/embed/${safeId}?playsinline=1&rel=0&modestbranding=1`
        : undefined,
    stats: isDefaultCompare ? { views: 1583643 } : undefined,
    formats: buildGuaranteedFormats(platform, safeId, cleanUrl),
  };
}

export const YouTubeTikTokDownloaderTool: React.FC<ToolProps> = ({
  lang,
  soundOn,
  showToast,
}) => {
  const [modeTab, setModeTab] = useState<'url' | 'search' | 'vault' | 'youtube-beta'>('youtube-beta');
  const [urlInput, setUrlInput] = useState('https://www.youtube.com/watch?v=CHxps1Fznn0');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [media, setMedia] = useState<ResolvedMediaData | null>(() =>
    buildInstantMediaState('https://www.youtube.com/watch?v=CHxps1Fznn0')
  );
  const [filterType, setFilterType] = useState<'all' | 'audio' | 'video' | 'image'>('all');
  const [playerMode, setPlayerMode] = useState<'embed' | 'direct'>('embed');

  // Duration / Clip Trim Mode supporting Ringtone (30s), Chorus (60s), up to 1+ Hour (60 minutes = 3600s)
  const [durationPreset, setDurationPreset] = useState<
    'full' | '30' | '60' | '300' | '900' | '1800' | '2700' | '3600' | 'custom'
  >('full');
  const [customStartSec, setCustomStartSec] = useState(0);
  const [customDurationSec, setCustomDurationSec] = useState(2700);
  const [customStartText, setCustomStartText] = useState('00:00');
  const [customDurText, setCustomDurText] = useState('45:00');

  // Smart Pro Audio Studio & ID3v2 Tagging State
  const [studioRackTab, setStudioRackTab] = useState<'none' | 'dsp' | 'tags'>('none');
  const [dspPreset, setDspPreset] = useState<AudioDspPreset>('original');
  const [fadeInOut, setFadeInOut] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customArtist, setCustomArtist] = useState('');
  const [filenameTemplate, setFilenameTemplate] = useState<FilenameTemplateMode>('title');
  const [previewPlaybackRate, setPreviewPlaybackRate] = useState<number>(1.0);

  // Media Vault (Persisted Download History + In-Memory Session Blobs)
  const [vaultItems, setVaultItems] = useState<MediaVaultItem[]>(() => {
    try {
      const raw = localStorage.getItem('omni_media_vault_v1');
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.filter(isMediaVaultItem).slice(0, 20);
      }
    } catch {}
    return [];
  });

  // Live Smart Input Analysis
  const inputAnalysis = useMemo(() => analyzeSmartMediaInput(urlInput), [urlInput]);
  const smartMeta = useMemo(
    () =>
      parseSmartTrackMetadata(
        media?.title || 'OmniTube Audio',
        media?.author || 'OmniTube Studio'
      ),
    [media?.title, media?.author]
  );

  // Sync smart cleaned metadata into custom ID3 tag fields whenever media changes
  useEffect(() => {
    if (media) {
      const parsed = parseSmartTrackMetadata(media.title, media.author);
      setCustomTitle(parsed.cleanTitle);
      setCustomArtist(parsed.cleanArtist);
    }
  }, [media?.id, media?.title, media?.author]);

  // Active Background Job & Download Status Tracking
  const [downloadStatus, setDownloadStatus] = useState<DownloadStatus>('idle');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const [estimatedBytes, setEstimatedBytes] = useState(0);
  const [serverTotalBytes, setServerTotalBytes] = useState(0);
  const [stageBytes, setStageBytes] = useState(0);
  const [stageTotal, setStageTotal] = useState(0);
  const [jobPhase, setJobPhase] = useState<'staging' | 'encoding' | 'downloading' | 'done'>('downloading');
  const [downloadSpeed, setDownloadSpeed] = useState<string>('');
  const [readyFile, setReadyFile] = useState<CompletedFileReady | null>(null);
  const cancelledRef = useRef<boolean>(false);
  const lastResolvedUrlRef = useRef<string>('');

  // Universal YouTube Channels, Videos, Truyện Ma, Gaming, Phim & Music search state
  const [searchQuery, setSearchQuery] = useState('Nhìn Em Lần Cuối Remix');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResults, setSearchResults] = useState<TikTokSearchItem[]>([]);
  const [searchChannels, setSearchChannels] = useState<any[]>([]);

  // DownloadSuccessModal & Developer Support QR Modal state
  const [copiedDonateField, setCopiedDonateField] = useState<'stk' | 'name' | null>(null);
  const [downloadSuccessModal, setDownloadSuccessModal] = useState<DownloadSuccessModalState>({
    open: false,
    file: null,
    sourceUrl: '',
  });
  const [donateQrModalOpen, setDonateQrModalOpen] = useState(false);

  const saveToMediaVault = useCallback(
    (fileDetails: CompletedFileReady, sourceUrl: string) => {
      const activePresetObj = DSP_PRESET_LIST.find((p) => p.id === dspPreset);
      const newItem: MediaVaultItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: customTitle.trim() || media?.title || fileDetails.filename,
        author: customArtist.trim() || media?.author || 'Studio',
        platform: media?.platform || 'youtube',
        sourceUrl: sourceUrl || media?.sourceUrl || urlInput,
        thumbnail:
          media?.thumbnail || 'https://i.ytimg.com/vi/CHxps1Fznn0/hqdefault.jpg',
        filename: fileDetails.filename,
        ext: fileDetails.ext,
        size: fileDetails.size,
        type: fileDetails.type,
        dspLabel:
          fileDetails.type === 'audio' && dspPreset !== 'original'
            ? activePresetObj?.badge
            : undefined,
        blobUrl: fileDetails.blobUrl,
        createdAt: new Date().toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
      setVaultItems((prev) => {
        const next = [
          newItem,
          ...prev.filter((x) => x.filename !== newItem.filename),
        ].slice(0, 18);
        try {
          // Persist metadata without transient blobUrl to localStorage
          const serializable = next.map(({ blobUrl: _b, ...rest }) => rest);
          localStorage.setItem('omni_media_vault_v1', JSON.stringify(serializable));
        } catch {}
        return next;
      });
    },
    [customTitle, customArtist, media, urlInput, dspPreset]
  );

  // Callback triggered once the download process is completed: opens DownloadSuccessModal with file details and sourceUrl for playback preview
  const handleDownloadCompleted = useCallback(
    (fileDetails: CompletedFileReady, sourceUrl: string) => {
      setReadyFile(fileDetails);
      setDownloadStatus('completed');
      saveToMediaVault(fileDetails, sourceUrl);
      setDownloadSuccessModal({
        open: true,
        file: fileDetails,
        sourceUrl: sourceUrl || fileDetails.sourceUrl || fileDetails.blobUrl,
      });
      playBeep(soundOn, 880, 0.05);
      showToast(
        lang === 'vi'
          ? `Tải hoàn tất: ${fileDetails.filename} (${formatBytes(fileDetails.size)})`
          : `Download ready: ${fileDetails.filename} (${formatBytes(fileDetails.size)})`,
        4000
      );
    },
    [lang, soundOn, showToast, saveToMediaVault]
  );

  const handleCopyDonate = async (value: string, field: 'stk' | 'name') => {
    const ok = await copyToClipboard(value);
    if (ok) {
      playBeep(soundOn, 740, 0.04);
      setCopiedDonateField(field);
      showToast(
        lang === 'vi'
          ? field === 'stk'
            ? `Đã sao chép STK: ${value}`
            : `Đã sao chép Tên TK: ${value}`
          : `Copied: ${value}`
      );
      setTimeout(() => {
        setCopiedDonateField((prev) => (prev === field ? null : prev));
      }, 2000);
    }
  };

  const runTikTokKeywordSearch = async (queryText: string, switchTab = true) => {
    const q = queryText.trim();
    if (!q) return;
    setSearchQuery(q);
    if (switchTab) setModeTab('search');
    setSearchLoading(true);
    try {
      const res = await fetch(
        `/api/media/tiktok-search?q=${encodeURIComponent(q)}`
      );
      const data = await res.json();
      setSearchResults(Array.isArray(data.items) ? data.items : []);
      setSearchChannels(Array.isArray(data.channels) ? data.channels : []);
    } catch {
      showToast(lang === 'vi' ? 'Lỗi tìm kiếm YouTube' : 'YouTube search failed');
    } finally {
      setSearchLoading(false);
    }
  };

  const resolveMediaUrl = async (targetUrl: string, silent = false) => {
    const analysis = analyzeSmartMediaInput(targetUrl);
    if (analysis.kind === 'search-keyword' && !silent) {
      // Smart Omnibox: If the user typed a song keyword instead of a URL, automatically search tracks!
      showToast(
        lang === 'vi'
          ? `Đang tìm bài hát: "${analysis.cleanUrl}"...`
          : `Searching music for: "${analysis.cleanUrl}"...`
      );
      await runTikTokKeywordSearch(analysis.cleanUrl);
      return;
    }

    const trimmed = extractCleanClientUrl(targetUrl);
    if (!trimmed) {
      setError(
        lang === 'vi'
          ? 'Vui lòng dán đường dẫn YouTube / TikTok hoặc nhập tên bài hát.'
          : 'Please enter a YouTube / TikTok URL or song keyword.'
      );
      return;
    }

    lastResolvedUrlRef.current = trimmed;
    setLoading(true);
    setError(null);
    setReadyFile(null);
    setDownloadStatus('idle');
    setDownloadSuccessModal((prev) => ({ ...prev, open: false }));
    if (!silent) playBeep(soundOn, 600, 0.03);

    // Immediately populate guaranteed client-side formats locked to the exact URL so download buttons are NEVER empty or stale
    const instantFallback = buildInstantMediaState(trimmed);
    setMedia((prev) =>
      prev &&
      prev.sourceUrl === trimmed &&
      prev.id === instantFallback.id &&
      prev.platform === instantFallback.platform
        ? {
            ...prev,
            sourceUrl: trimmed,
            formats: buildGuaranteedFormats(
              prev.platform,
              prev.id,
              trimmed,
              prev.formats
            ),
          }
        : instantFallback
    );

    if (instantFallback.platform === 'youtube') {
      try {
        const clientResolved = await resolveYouTubeClientSide(trimmed, instantFallback.id);
        if (lastResolvedUrlRef.current !== trimmed) return;
        if (clientResolved) {
          setMedia({
            ...clientResolved,
            sourceUrl: trimmed,
            formats: buildGuaranteedFormats(
              clientResolved.platform,
              clientResolved.id,
              trimmed,
              clientResolved.formats
            ),
          });
        } else {
          setMedia(instantFallback);
          setError('YouTube data unavailable (EMPTY_RESULTS).');
        }
        setPlayerMode('embed');
      } catch (error) {
        if (lastResolvedUrlRef.current !== trimmed) return;
        setMedia(instantFallback);
        setError(`YouTube data unavailable (${getYouTubeErrorCode(error)}).`);
      } finally {
        if (lastResolvedUrlRef.current === trimmed) setLoading(false);
      }
      return;
    }

    try {
      const res = await fetch(
        `/api/media/resolve?url=${encodeURIComponent(trimmed)}&_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Server resolve unavailable');
      }
      if (lastResolvedUrlRef.current !== trimmed) return;

      const resolved = data as ResolvedMediaData;
      const normalized: ResolvedMediaData = {
        ...resolved,
        sourceUrl: trimmed,
        formats: buildGuaranteedFormats(
          resolved.platform,
          resolved.id,
          trimmed,
          resolved.formats
        ),
      };
      setMedia(normalized);
      setFilterType('all');
      setPlayerMode('embed');
      // Always default to 'full' so 45-minute and 1-hour tracks download completely without unexpected trimming
      setDurationPreset('full');
      if (!silent) {
        showToast(
          lang === 'vi'
            ? `Đã phân tích: ${normalized.title.slice(0, 36)}...`
            : `Resolved: ${normalized.title.slice(0, 36)}...`
        );
      }
    } catch {
      if (lastResolvedUrlRef.current !== trimmed) return;
      // Fallback: Client-Side Direct Resolution (works even when packaged as a standalone web link!)
      const clientResolved = await resolveTikTokClientSide(trimmed);

      if (lastResolvedUrlRef.current !== trimmed) return;
      if (clientResolved) {
        setMedia({
          ...clientResolved,
          sourceUrl: trimmed,
          formats: buildGuaranteedFormats(
            clientResolved.platform,
            clientResolved.id,
            trimmed,
            clientResolved.formats
          ),
        });
      } else {
        setMedia(instantFallback);
      }
    } finally {
      if (lastResolvedUrlRef.current === trimmed) {
        setLoading(false);
      }
    }
  };

  // Auto-resolve whenever the user pastes or edits a valid YouTube or TikTok URL
  useEffect(() => {
    const trimmed = extractCleanClientUrl(urlInput);
    if (!isValidMediaLink(trimmed)) return;
    if (trimmed === lastResolvedUrlRef.current) return;

    const timer = setTimeout(() => {
      resolveMediaUrl(trimmed, true);
    }, 300);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlInput]);

  const handleSearchTikTok = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    await runTikTokKeywordSearch(searchQuery);
  };

  const getEffectiveTrim = (): { start: number; duration: number } => {
    if (!media) return { start: 0, duration: 0 };
    if (durationPreset === '30') return { start: customStartSec > 0 ? customStartSec : 0, duration: 30 };
    if (durationPreset === '60') return { start: customStartSec > 0 ? customStartSec : 0, duration: 60 };
    if (durationPreset === '300') return { start: 0, duration: 300 };
    if (durationPreset === '900') return { start: 0, duration: 900 };
    if (durationPreset === '1800') return { start: 0, duration: 1800 };
    if (durationPreset === '2700') return { start: 0, duration: 2700 };
    if (durationPreset === '3600') return { start: 0, duration: 3600 };
    if (durationPreset === 'custom') {
      return {
        start: Math.max(0, customStartSec),
        duration: Math.min(3900, Math.max(10, customDurationSec)),
      };
    }
    return { start: 0, duration: 0 };
  };

  const triggerSaveLink = (href: string, filename: string) => {
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      try {
        a.remove();
      } catch {}
    }, 3000);
  };

  // Client-Side Direct SnapTik / TikWM CDN Downloader (Works 100% in browser without any backend server!)
  const tryClientDirectTikTokDownload = async (
    rawUrl: string,
    fmt: MediaFormatItem,
    fallbackTitle: string,
    fallbackAuthor: string
  ): Promise<{ blob: Blob; filename: string } | null> => {
    try {
      const exactExt = (fmt.ext || 'mp3').replace(/^\.+/, '').toLowerCase();
      const exactMime =
        exactExt === 'mp3'
          ? 'audio/mpeg'
          : exactExt === 'm4a'
          ? 'audio/mp4'
          : exactExt === 'mp4'
          ? 'video/mp4'
          : 'image/jpeg';

      const candidateUrls: string[] = [];
      let realTitle = fallbackTitle;
      let realAuthor = fallbackAuthor;

      // Query TikWM directly from user's browser IP to get fresh CDN URLs first
      const tkResolved = await resolveTikTokClientSide(rawUrl);
      if (tkResolved) {
        realTitle = tkResolved.title || realTitle;
        realAuthor = tkResolved.author || realAuthor;

        // When downloading audio in client-side fallback, prioritize the video's own stream (previewVideoUrl = d.play) first so we extract the exact audio of this clip!
        if (
          fmt.type === 'audio' &&
          tkResolved.previewVideoUrl &&
          /^https?:\/\//i.test(tkResolved.previewVideoUrl) &&
          !candidateUrls.includes(tkResolved.previewVideoUrl)
        ) {
          candidateUrls.push(tkResolved.previewVideoUrl);
        }

        for (const f of tkResolved.formats) {
          if (
            f.type === fmt.type &&
            f.streamUrl &&
            /^https?:\/\//i.test(f.streamUrl) &&
            !candidateUrls.includes(f.streamUrl)
          ) {
            candidateUrls.push(f.streamUrl);
          }
        }
      }

      if (
        fmt.streamUrl &&
        /^https?:\/\//i.test(fmt.streamUrl) &&
        !fmt.streamUrl.includes('tiktok.com/@') &&
        !candidateUrls.includes(fmt.streamUrl)
      ) {
        candidateUrls.push(fmt.streamUrl);
      }

      if (
        fmt.type === 'audio' &&
        tkResolved?.previewAudioUrl &&
        /^https?:\/\//i.test(tkResolved.previewAudioUrl) &&
        !candidateUrls.includes(tkResolved.previewAudioUrl)
      ) {
        candidateUrls.push(tkResolved.previewAudioUrl);
      }

      let fallbackVideoBlobForAudio: Blob | null = null;

      for (const cdnUrl of candidateUrls) {
        try {
          setJobPhase('downloading');
          const res = await fetch(cdnUrl);
          if (!res.ok) continue;
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('text/html') || ct.includes('application/json')) continue;

          const contentLen = Number(res.headers.get('content-length')) || 0;
          if (contentLen > 0) setServerTotalBytes(contentLen);

          const chunks: BlobPart[] = [];
          let transferred = 0;

          if (res.body) {
            const reader = res.body.getReader();
            while (!cancelledRef.current) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value && value.byteLength > 0) {
                chunks.push(new Uint8Array(value));
                transferred += value.byteLength;
                setDownloadedBytes(transferred);
              }
            }
          } else {
            const ab = await res.arrayBuffer();
            chunks.push(new Uint8Array(ab));
            transferred = ab.byteLength;
          }

          if (transferred <= 4096) continue;

          const rawBlob = new Blob(chunks, { type: exactMime });

          // If downloading an audio format (MP3 or M4A), inspect binary to ensure it is NOT a video container!
          if (fmt.type === 'audio') {
            const { isMp4Container, hasVideoTrack } = await inspectClientMediaBlob(rawBlob);
            if (hasVideoTrack || (exactExt === 'mp3' && isMp4Container)) {
              if (!fallbackVideoBlobForAudio) {
                fallbackVideoBlobForAudio = rawBlob;
              }
              // Continue loop to try pure audio stream candidates first
              continue;
            }
          }

          if (exactExt === 'mp3') {
            const firstChunk = new Uint8Array(await rawBlob.slice(0, 16).arrayBuffer());
            const hasId3 =
              firstChunk[0] === 0x49 && firstChunk[1] === 0x44 && firstChunk[2] === 0x33;
            const finalParts: BlobPart[] = hasId3
              ? [rawBlob]
              : [new Uint8Array(buildClientId3v2Header(realTitle, realAuthor)), rawBlob];
            return {
              blob: new Blob(finalParts, { type: exactMime }),
              filename: makeSafeClientFilename(realTitle, exactExt),
            };
          }

          return {
            blob: rawBlob,
            filename: makeSafeClientFilename(realTitle, exactExt),
          };
        } catch {
          // try next CDN URL
        }
      }

      // If client-side fallback only had a video stream for an audio request, strip the video track via Web Audio API
      if (fmt.type === 'audio' && fallbackVideoBlobForAudio) {
        setJobPhase('encoding');
        const strippedAudioBlob = await stripVideoTrackClientSide(
          fallbackVideoBlobForAudio,
          exactMime
        );
        if (strippedAudioBlob && strippedAudioBlob.size > 4096) {
          return {
            blob: strippedAudioBlob,
            filename: makeSafeClientFilename(realTitle, exactExt),
          };
        }
      }
    } catch {}
    return null;
  };

  const handleDownloadFormat = async (fmt: MediaFormatItem) => {
    if (!media) return;

    cancelledRef.current = false;
    setError(null);
    setReadyFile(null);
    setDownloadStatus('preparing');
    setDownloadSuccessModal((prev) => ({ ...prev, open: false }));

    const cleanInputUrl = extractCleanClientUrl(urlInput);
    const currentInputParsed = extractClientMediaId(cleanInputUrl);
    const isUrlChanged = Boolean(media.sourceUrl && cleanInputUrl && cleanInputUrl !== media.sourceUrl);
    const isIdChanged =
      isValidMediaLink(cleanInputUrl) &&
      (currentInputParsed.platform !== media.platform ||
        (Boolean(currentInputParsed.id) && currentInputParsed.id !== media.id));
    const isInputDifferentFromMedia = isUrlChanged || isIdChanged;

    const activePlatform = isInputDifferentFromMedia ? currentInputParsed.platform : media.platform;
    const activeVideoId = isInputDifferentFromMedia
      ? currentInputParsed.id || (activePlatform === 'tiktok' ? 'tiktok' : '')
      : media.id;
    const activeTitle = isInputDifferentFromMedia
      ? activePlatform === 'tiktok'
        ? `TikTok Video #${activeVideoId}`
        : `YouTube Media (${activeVideoId})`
      : media.title;
    const activeAuthor = isInputDifferentFromMedia
      ? activePlatform === 'tiktok'
        ? 'TikTok Creator'
        : 'YouTube Studio'
      : media.author;
    // Lock YouTube audio/video and any changed URL strictly to the original videoId / sourceUrl (never pass stale streamUrl)
    const activeStreamUrl =
      isInputDifferentFromMedia || (activePlatform === 'youtube' && fmt.type !== 'image')
        ? activePlatform === 'tiktok'
          ? `tk-auto:${/^\d{15,22}$/.test(activeVideoId) ? activeVideoId : encodeURIComponent(cleanInputUrl)}`
          : `yt-auto:${activeVideoId}`
        : fmt.streamUrl;

    const { start, duration } = fmt.type === 'image' ? { start: 0, duration: 0 } : getEffectiveTrim();
    const effectiveDur =
      duration > 0
        ? duration
        : activePlatform === 'tiktok'
        ? Math.max(5, Math.min(media.duration || 35, 600))
        : Math.max(media.duration || 180, inferClientDurationFromTitle(activeTitle, 180));

    let estBytes = 0;
    if (fmt.transcodeMode === 'mp3-320') {
      estBytes = effectiveDur * 40000;
    } else if (fmt.transcodeMode === 'mp3-128') {
      estBytes = effectiveDur * 16000;
    } else if (fmt.transcodeMode === 'm4a') {
      estBytes = effectiveDur * 14000;
    } else if (fmt.type === 'video') {
      estBytes = effectiveDur * 65000;
    } else {
      estBytes = 100000;
    }

    const exactExt = (fmt.ext || 'mp3').replace(/^\.+/, '').toLowerCase();
    const exactMime =
      exactExt === 'mp3'
        ? 'audio/mpeg'
        : exactExt === 'm4a'
        ? 'audio/mp4'
        : exactExt === 'mp4'
        ? 'video/mp4'
        : exactExt === 'jpg' || exactExt === 'jpeg'
        ? 'image/jpeg'
        : fmt.mime || 'application/octet-stream';

    const initialPhase =
      fmt.transcodeMode.startsWith('mp3') || fmt.transcodeMode === 'm4a' ? 'staging' : 'downloading';
    setDownloadingId(fmt.id);
    setDownloadedBytes(0);
    setEstimatedBytes(estBytes);
    setServerTotalBytes(0);
    setStageBytes(0);
    setStageTotal(0);
    setJobPhase(initialPhase);
    setDownloadStatus(initialPhase);
    setDownloadSpeed('');
    playBeep(soundOn, 680, 0.04);

    const requestPayload = {
      platform: activePlatform,
      videoId: activeVideoId,
      sourceUrl: cleanInputUrl,
      streamUrl: activeStreamUrl,
      mode: fmt.transcodeMode,
      title: activeTitle,
      author: activeAuthor,
      ext: exactExt,
      mime: exactMime,
      type: fmt.type,
      start,
      duration,
      mediaDuration: isInputDifferentFromMedia ? 0 : media.duration || 0,
    };

    try {
      let verifiedBlob: Blob | null = null;
      let guaranteedFilename = makeSafeClientFilename(activeTitle, exactExt);

      // For TikTok untrimmed downloads, try ultra-fast Client-Side Direct SnapTik/TikWM CDN extraction first!
      // Only use client-side direct extraction for video/image or when audio is already genuine MP3
      if (activePlatform === 'tiktok' && start === 0 && duration === 0 && fmt.type !== 'audio') {
        const clientTk = await tryClientDirectTikTokDownload(
          cleanInputUrl,
          { ...fmt, streamUrl: activeStreamUrl },
          activeTitle,
          activeAuthor
        );
        if (clientTk && clientTk.blob.size > 4096) {
          verifiedBlob = clientTk.blob;
          guaranteedFilename = clientTk.filename;
        }
      }

      // Tier 2: Background Server Job (/api/media/prepare + /api/media/job/:jobId)
      if (!verifiedBlob && !cancelledRef.current) {
        try {
          const prepRes = await fetch('/api/media/prepare', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(requestPayload),
          });

          const prepData = await prepRes.json();
          if (!prepRes.ok || !prepData.jobId) {
            throw new Error(prepData.error || 'Prepare failed');
          }

          const jobId = String(prepData.jobId);
          setActiveJobId(jobId);

          let finalJob: any = null;
          let lastBytes = 0;
          let lastPhase = initialPhase;
          let lastTime = Date.now();
          let pollErrorStreak = 0;

          while (!cancelledRef.current) {
            await new Promise((r) => setTimeout(r, 250));
            if (cancelledRef.current) break;

            let jobRes: Response;
            try {
              jobRes = await fetch(
                `/api/media/job/${encodeURIComponent(jobId)}?_t=${Date.now()}`,
                { credentials: 'include', cache: 'no-store' }
              );
            } catch {
              pollErrorStreak++;
              if (pollErrorStreak > 6) throw new Error('Job poll network failure');
              continue;
            }
            if (!jobRes.ok) {
              pollErrorStreak++;
              if (pollErrorStreak > 4) {
                throw new Error('Job status unavailable on this instance');
              }
              continue;
            }
            pollErrorStreak = 0;
            const jobData = await jobRes.json();
            const currentBytes = Number(jobData.bytesWritten) || 0;
            const totalBytesServer = Number(jobData.totalBytes) || 0;
            const stageBytesServer = Number(jobData.stageBytes) || 0;
            const stageTotalServer = Number(jobData.stageTotal) || 0;
            const phase =
              (jobData.phase as any) || (jobData.status === 'done' ? 'done' : 'downloading');

            if (phase !== lastPhase) {
              lastBytes = 0;
              lastPhase = phase;
            }

            setJobPhase(phase);
            if (phase === 'staging' || phase === 'encoding' || phase === 'downloading') {
              setDownloadStatus(phase);
            }
            if (totalBytesServer > 0) setServerTotalBytes(totalBytesServer);
            if (stageBytesServer > 0) setStageBytes(stageBytesServer);
            if (stageTotalServer > 0) setStageTotal(stageTotalServer);
            if (currentBytes > 0) setDownloadedBytes(currentBytes);

            const now = Date.now();
            const elapsedSec = (now - lastTime) / 1000;
            const activeTrackingBytes = phase === 'staging' ? stageBytesServer : currentBytes;

            if (activeTrackingBytes > 0 && elapsedSec > 0.25) {
              const bytesDiff = activeTrackingBytes - lastBytes;
              if (bytesDiff > 0) {
                const speedBps = bytesDiff / elapsedSec;
                if (speedBps > 1024 * 1024) {
                  setDownloadSpeed(`${(speedBps / (1024 * 1024)).toFixed(1)} MB/s`);
                } else if (speedBps > 1024) {
                  setDownloadSpeed(`${(speedBps / 1024).toFixed(0)} KB/s`);
                }
              }
              lastBytes = activeTrackingBytes;
              lastTime = now;
            }

            if (jobData.status === 'done') {
              finalJob = jobData;
              break;
            }
            if (jobData.status === 'error') {
              throw new Error(jobData.error || 'Job extraction error');
            }
          }

          if (finalJob && finalJob.downloadUrl && !cancelledRef.current) {
            const rawFilename = String(finalJob.filename || guaranteedFilename);
            guaranteedFilename = rawFilename.toLowerCase().endsWith(`.${exactExt}`)
              ? rawFilename
              : `${rawFilename.replace(/\.[^/.]+$/, '')}.${exactExt}`;

            const expectedFileBytes = Number(finalJob.bytesWritten) || 0;
            setJobPhase('downloading');
            setDownloadStatus('downloading');
            if (expectedFileBytes > 0) {
              setServerTotalBytes(expectedFileBytes);
            }

            const transferStart = Date.now();
            // Always use direct single-stream transfer for TikTok or files <= 10MB; only use multi-chunk Range for large >10MB YouTube compilations
            if (activePlatform !== 'tiktok' && expectedFileBytes > 10 * 1024 * 1024) {
              try {
                const chunkSize = 2 * 1024 * 1024;
                const numChunks = Math.ceil(expectedFileBytes / chunkSize);
                const concurrency = Math.min(8, numChunks);
                const chunks: ArrayBuffer[] = new Array(numChunks);
                const chunkLoaded: number[] = new Array(numChunks).fill(0);
                let nextIdx = 0;

                const worker = async () => {
                  while (nextIdx < numChunks && !cancelledRef.current) {
                    const idx = nextIdx++;
                    const startByte = idx * chunkSize;
                    const endByte = Math.min(expectedFileBytes - 1, (idx + 1) * chunkSize - 1);
                    const expectedChunkLen = endByte - startByte + 1;

                    let chunkBuf: ArrayBuffer | null = null;
                    for (let attempt = 0; attempt < 3; attempt++) {
                      try {
                        const res = await fetch(finalJob.downloadUrl, {
                          headers: { Range: `bytes=${startByte}-${endByte}` },
                          credentials: 'include',
                          cache: 'no-store',
                        });
                        if (res.status !== 206) {
                          throw new Error(`Expected 206 Partial Content, got ${res.status}`);
                        }
                        const ct = (res.headers.get('content-type') || '').toLowerCase();
                        if (ct.includes('text/html')) {
                          throw new Error('Unexpected HTML in chunk');
                        }
                        const buf = await res.arrayBuffer();
                        if (buf.byteLength !== expectedChunkLen) {
                          throw new Error(
                            `Chunk length mismatch: ${buf.byteLength} !== ${expectedChunkLen}`
                          );
                        }
                        chunkBuf = buf;
                        break;
                      } catch (e) {
                        if (attempt === 2) throw e;
                        await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
                      }
                    }

                    if (!chunkBuf) {
                      throw new Error('Failed to fetch chunk');
                    }
                    chunks[idx] = chunkBuf;
                    chunkLoaded[idx] = chunkBuf.byteLength;
                    const transferred = chunkLoaded.reduce((a, b) => a + b, 0);
                    setDownloadedBytes(Math.min(transferred, expectedFileBytes));
                    const elapsed = (Date.now() - transferStart) / 1000;
                    if (elapsed > 0.15) {
                      const bps = transferred / elapsed;
                      if (bps > 1024 * 1024) {
                        setDownloadSpeed(`${(bps / (1024 * 1024)).toFixed(1)} MB/s`);
                      } else if (bps > 1024) {
                        setDownloadSpeed(`${(bps / 1024).toFixed(0)} KB/s`);
                      }
                    }
                  }
                };

                await Promise.all(Array.from({ length: concurrency }, () => worker()));
                if (!cancelledRef.current) {
                  const candidateBlob = new Blob(chunks, { type: exactMime });
                  if (candidateBlob.size === expectedFileBytes) {
                    verifiedBlob = candidateBlob;
                  }
                }
              } catch {
                verifiedBlob = null;
              }
            }

            if (!verifiedBlob && !cancelledRef.current) {
              const fileRes = await fetch(finalJob.downloadUrl, {
                credentials: 'include',
                cache: 'no-store',
              });
              if (fileRes.ok) {
                if (fileRes.body) {
                  const reader = fileRes.body.getReader();
                  const streamParts: BlobPart[] = [];
                  let received = 0;
                  while (!cancelledRef.current) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    if (value && value.byteLength > 0) {
                      streamParts.push(new Uint8Array(value));
                      received += value.byteLength;
                      setDownloadedBytes(
                        expectedFileBytes > 0 ? Math.min(received, expectedFileBytes) : received
                      );
                    }
                  }
                  if (!cancelledRef.current) {
                    verifiedBlob = new Blob(streamParts, { type: exactMime });
                  }
                } else {
                  const ab = await fileRes.arrayBuffer();
                  verifiedBlob = new Blob([ab], { type: exactMime });
                }
              }
            }
          }
        } catch {
          // Proceed to Tier 3 stateless single-request extraction below
        }
      }

      // Tier 3: Stateless Single-Request Extraction (/api/media/extract-direct)
      // Solves Multi-Instance Cloud Run routing when the app is deployed/shared as a web link!
      if (!verifiedBlob && !cancelledRef.current) {
        try {
          setJobPhase('downloading');
          setDownloadStatus('downloading');
          const directRes = await fetch('/api/media/extract-direct', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(requestPayload),
          });
          if (directRes.ok) {
            const resolvedHeader = directRes.headers.get('x-resolved-filename');
            if (resolvedHeader) {
              const decoded = decodeURIComponent(resolvedHeader);
              guaranteedFilename = decoded.toLowerCase().endsWith(`.${exactExt}`)
                ? decoded
                : `${decoded.replace(/\.[^/.]+$/, '')}.${exactExt}`;
            }
            const totalLen = Number(directRes.headers.get('content-length')) || 0;
            if (totalLen > 0) setServerTotalBytes(totalLen);

            if (directRes.body) {
              const reader = directRes.body.getReader();
              const streamChunks: BlobPart[] = [];
              let transferred = 0;
              while (!cancelledRef.current) {
                const { done, value } = await reader.read();
                if (done) break;
                if (value && value.byteLength > 0) {
                  streamChunks.push(new Uint8Array(value));
                  transferred += value.byteLength;
                  setDownloadedBytes(transferred);
                }
              }
              verifiedBlob = new Blob(streamChunks, { type: exactMime });
            } else {
              const ab = await directRes.arrayBuffer();
              verifiedBlob = new Blob([ab], { type: exactMime });
            }
          }
        } catch {}
      }

      // Tier 4: Final Client-Side TikTok Fallback (if server extraction is unreachable)
      if (!verifiedBlob && activePlatform === 'tiktok' && !cancelledRef.current) {
        const clientTk = await tryClientDirectTikTokDownload(
          cleanInputUrl,
          { ...fmt, streamUrl: activeStreamUrl },
          activeTitle,
          activeAuthor
        );
        if (clientTk && clientTk.blob.size > 4096) {
          verifiedBlob = clientTk.blob;
          guaranteedFilename = clientTk.filename;
        }
      }

      if (cancelledRef.current) {
        setDownloadStatus('idle');
        return;
      }

      if (!verifiedBlob || verifiedBlob.size < 4096) {
        throw new Error(
          lang === 'vi'
            ? 'Không thể trích xuất file từ liên kết này. Hãy kiểm tra lại đường dẫn và thử lại.'
            : 'Unable to extract media from this link. Please check the URL and try again.'
        );
      }

      const headerSlice = new Uint8Array(await verifiedBlob.slice(0, 64).arrayBuffer());
      const headerText = new TextDecoder().decode(headerSlice).toLowerCase();
      if (
        headerText.includes('<!doctype') ||
        headerText.includes('<html') ||
        headerText.includes('__cookie_check')
      ) {
        throw new Error('Phiên tải bị chặn bởi trình duyệt. Vui lòng thử bấm Tải lại.');
      }

      // Final binary safeguard: if user requested audio (MP3 or M4A), ensure blob has zero video tracks
      if (fmt.type === 'audio') {
        const { hasVideoTrack } = await inspectClientMediaBlob(verifiedBlob);
        if (hasVideoTrack) {
          setJobPhase('encoding');
          setDownloadStatus('encoding');
          const pureAudio = await stripVideoTrackClientSide(verifiedBlob, exactMime);
          if (pureAudio && pureAudio.size > 4096) {
            verifiedBlob = pureAudio;
          }
        }
      }

      // Apply Smart ID3v2 Metadata Header & Custom Filename Template
      const finalTitleTag = (customTitle || activeTitle || 'OmniTube Audio').trim();
      const finalArtistTag = (customArtist || activeAuthor || 'OmniTube Studio').trim();
      guaranteedFilename = buildCustomMediaFilename(
        filenameTemplate,
        {
          title: finalTitleTag,
          artist: finalArtistTag,
          badge: fmt.badge,
          dspLabel: fmt.type === 'audio' && dspPreset !== 'original' ? dspPreset : undefined,
        },
        exactExt
      );

      if (exactExt === 'mp3' && verifiedBlob) {
        const headBytes = new Uint8Array(await verifiedBlob.slice(0, 10).arrayBuffer());
        const hasId3 =
          headBytes.length >= 10 &&
          headBytes[0] === 0x49 &&
          headBytes[1] === 0x44 &&
          headBytes[2] === 0x33;
        let audioPayloadBlob = verifiedBlob;
        if (hasId3) {
          const tagSize =
            ((headBytes[6] & 0x7f) << 21) |
            ((headBytes[7] & 0x7f) << 14) |
            ((headBytes[8] & 0x7f) << 7) |
            (headBytes[9] & 0x7f);
          const totalHeaderBytes = 10 + tagSize;
          if (verifiedBlob.size > totalHeaderBytes + 2048) {
            audioPayloadBlob = verifiedBlob.slice(totalHeaderBytes);
          }
        }
        const customId3Header = buildClientId3v2Header(finalTitleTag, finalArtistTag);
        verifiedBlob = new Blob([new Uint8Array(customId3Header), audioPayloadBlob], {
          type: exactMime,
        });
      }

      const blobUrl = URL.createObjectURL(verifiedBlob);

      // Trigger instant browser save from the in-memory typed Blob URL (bypasses Android DownloadManager cookie bug!)
      triggerSaveLink(blobUrl, guaranteedFilename);

      const completed: CompletedFileReady = {
        filename: guaranteedFilename,
        serverUrl: blobUrl,
        blobUrl,
        sourceUrl: cleanInputUrl,
        size: verifiedBlob.size,
        ext: exactExt,
        mime: exactMime,
        type: fmt.type,
      };

      // Trigger completion callback to open DownloadSuccessModal with file details and sourceUrl for playback preview
      handleDownloadCompleted(completed, cleanInputUrl);
    } catch (err: any) {
      if (!cancelledRef.current) {
        setDownloadStatus('error');
        setError(
          err?.message ||
            (lang === 'vi'
              ? 'Đã xảy ra lỗi khi tải file. Vui lòng thử lại.'
              : 'Error downloading file. Please try again.')
        );
      }
    } finally {
      setDownloadingId(null);
      setActiveJobId(null);
      setDownloadedBytes(0);
      setServerTotalBytes(0);
      setStageBytes(0);
      setStageTotal(0);
      setDownloadSpeed('');
    }
  };

  const handleSaveEarly = async () => {
    if (!activeJobId) return;
    try {
      await fetch(`/api/media/job/${encodeURIComponent(activeJobId)}/stop`, {
        method: 'POST',
      });
    } catch {
      // ignore
    }
  };

  const handleCancelDownload = async () => {
    cancelledRef.current = true;
    if (activeJobId) {
      try {
        await fetch(`/api/media/job/${encodeURIComponent(activeJobId)}/stop`, {
          method: 'POST',
        });
      } catch {
        // ignore
      }
    }
    setDownloadStatus('idle');
    setDownloadingId(null);
    setActiveJobId(null);
    setDownloadedBytes(0);
    setServerTotalBytes(0);
    setStageBytes(0);
    setStageTotal(0);
    showToast(lang === 'vi' ? 'Đã hủy tải xuống.' : 'Download cancelled.');
  };

  const visibleFormats = media
    ? media.formats.filter((f) => (filterType === 'all' ? true : f.type === filterType))
    : [];

  const effectiveTotal =
    serverTotalBytes > 0 ? serverTotalBytes : Math.max(estimatedBytes, downloadedBytes);

  let progressPercent = 0;
  if (jobPhase === 'staging') {
    if (stageTotal > 0) {
      progressPercent = Math.min(85, Math.round((stageBytes / stageTotal) * 85));
    } else if (stageBytes > 0) {
      progressPercent = Math.min(75, Math.round((stageBytes / Math.max(1024 * 1024, stageBytes * 1.2)) * 75));
    } else {
      progressPercent = 15;
    }
  } else if (jobPhase === 'encoding') {
    if (effectiveTotal > 0 && downloadedBytes > 0) {
      progressPercent = Math.min(98, 70 + Math.round((downloadedBytes / effectiveTotal) * 28));
    } else {
      progressPercent = 88;
    }
  } else if (jobPhase === 'done') {
    progressPercent = 100;
  } else {
    progressPercent =
      effectiveTotal > 0
        ? Math.min(99, Math.round((downloadedBytes / effectiveTotal) * 100))
        : 50;
  }

  return (
    <div className="space-y-3.5 sm:space-y-6">
      {/* Top Mode Switcher & Smart Omnibox Input Bar */}
      <div className="p-3 sm:p-5 rounded-2xl omni-subcard space-y-3.5 sm:space-y-4">
        <div className="flex items-center justify-between gap-2.5 flex-wrap">
          <div className="grid grid-cols-2 sm:flex items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setModeTab('url')}
              className={`px-2.5 sm:px-3.5 py-2 sm:py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                modeTab === 'url' ? 'omni-btn-primary' : 'omni-btn-secondary'
              }`}
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {lang === 'vi' ? 'Studio Tải MP3' : 'MP3 Studio'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setModeTab('youtube-beta');
                if (searchResults.length === 0) {
                  void runTikTokKeywordSearch('Nhạc Remix TikTok Hay Nhất 2025', false);
                }
              }}
              className={`px-2.5 sm:px-3.5 py-2 sm:py-1.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                modeTab === 'youtube-beta'
                  ? 'bg-[#FF0000] text-white shadow-md'
                  : 'omni-btn-secondary border-red-500/30 text-red-600 dark:text-red-400'
              }`}
            >
              <Tv className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">OmniTube</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-extrabold uppercase tracking-wider ${
                  modeTab === 'youtube-beta'
                    ? 'bg-white text-red-600'
                    : 'bg-red-500/15 text-red-500'
                }`}
              >
                PRO
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setModeTab('search');
                if (searchResults.length === 0) handleSearchTikTok();
              }}
              className={`px-2.5 sm:px-3.5 py-2 sm:py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                modeTab === 'search' ? 'omni-btn-primary' : 'omni-btn-secondary'
              }`}
            >
              <Radio className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {lang === 'vi' ? 'Tìm Kênh, Video & Nhạc' : 'Search All YouTube'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setModeTab('vault')}
              className={`px-2.5 sm:px-3.5 py-2 sm:py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                modeTab === 'vault' ? 'omni-btn-primary' : 'omni-btn-secondary'
              }`}
            >
              <History className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {lang === 'vi' ? 'Tủ Nhạc' : 'Vault'}
              </span>
              {vaultItems.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-md bg-zinc-500/20 text-[10px] font-mono tabular-nums">
                  {vaultItems.length}
                </span>
              )}
            </button>
          </div>

          <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
            {lang === 'vi'
              ? 'MP3 320kbps · ID3v2 · Hỗ trợ tới 1 giờ+'
              : 'MP3 320kbps · ID3v2 · Up to 1h+'}
          </span>
        </div>

        {modeTab === 'url' ? (
          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <input
                  type="text"
                  aria-label="YouTube or TikTok URL or Song Keyword"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  onPaste={(e) => {
                    const pastedText = e.clipboardData?.getData('text') || '';
                    if (/https?:\/\//i.test(pastedText)) {
                      e.preventDefault();
                      const cleanPasted = extractCleanClientUrl(pastedText);
                      setUrlInput(cleanPasted);
                      resolveMediaUrl(cleanPasted, true);
                    }
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && resolveMediaUrl(urlInput)}
                  placeholder={
                    lang === 'vi'
                      ? 'Dán link YouTube, Shorts, TikTok hoặc gõ trực tiếp tên bài hát để tìm...'
                      : 'Paste YouTube, Shorts, TikTok link or type song title to search...'
                  }
                  className="w-full pl-3.5 pr-28 py-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs sm:text-sm font-mono outline-none focus:border-zinc-400 dark:focus:border-zinc-600 transition"
                />
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  {urlInput && (
                    <button
                      type="button"
                      title={lang === 'vi' ? 'Xóa link hiện tại' : 'Clear URL'}
                      onClick={() => {
                        setUrlInput('');
                        setError(null);
                      }}
                      className="p-1.5 rounded-lg omni-btn-secondary text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const clip = await navigator.clipboard.readText();
                        if (clip) {
                          const cleanClip = extractCleanClientUrl(clip);
                          setUrlInput(cleanClip);
                          resolveMediaUrl(cleanClip);
                        }
                      } catch {
                        showToast(
                          lang === 'vi' ? 'Hãy nhấn giữ hoặc Ctrl+V để dán link' : 'Press Ctrl+V to paste'
                        );
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg omni-btn-secondary text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <ClipboardPaste className="w-3 h-3" />
                    <span>{lang === 'vi' ? 'Dán' : 'Paste'}</span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={() => resolveMediaUrl(urlInput)}
                className="w-full sm:w-auto px-5 py-3 rounded-xl omni-btn-primary text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{lang === 'vi' ? 'Đang phân tích...' : 'Analyzing...'}</span>
                  </>
                ) : inputAnalysis.kind === 'search-keyword' ? (
                  <>
                    <Search className="w-4 h-4" />
                    <span>{lang === 'vi' ? 'Tìm Nhạc Ngay' : 'Search Track'}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>{lang === 'vi' ? 'Phân tích Studio' : 'Analyze Link'}</span>
                  </>
                )}
              </button>
            </div>

            {/* Smart Detector Bar + Timestamp Auto-Trim + Sample Links */}
            <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                {inputAnalysis.kind !== 'empty' && (
                  <span className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                    <Wand2 className="w-3 h-3 shrink-0" />
                    <span>
                      {lang === 'vi' ? inputAnalysis.badgeLabelVi : inputAnalysis.badgeLabelEn}
                    </span>
                  </span>
                )}

                {inputAnalysis.timestampSec > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setDurationPreset('custom');
                      setCustomStartSec(inputAnalysis.timestampSec);
                      setCustomStartText(formatTimecodeMMSS(inputAnalysis.timestampSec));
                      showToast(
                        lang === 'vi'
                          ? `Đã đặt điểm cắt bắt đầu từ ${formatTimecodeMMSS(inputAnalysis.timestampSec)}`
                          : `Trim start set to ${formatTimecodeMMSS(inputAnalysis.timestampSec)}`
                      );
                    }}
                    className="px-2.5 py-1 rounded-lg omni-btn-primary text-[11px] font-mono font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Scissors className="w-3 h-3" />
                    <span>
                      {lang === 'vi'
                        ? `Cắt từ mốc ${formatTimecodeMMSS(inputAnalysis.timestampSec)} trong link`
                        : `Trim from ${formatTimecodeMMSS(inputAnalysis.timestampSec)}`}
                    </span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-semibold text-zinc-400">
                  {lang === 'vi' ? 'Mẫu thử:' : 'Sample:'}
                </span>
                {SAMPLE_LINKS.map((sample) => (
                  <button
                    key={sample.url}
                    type="button"
                    onClick={() => {
                      setUrlInput(sample.url);
                      resolveMediaUrl(sample.url);
                    }}
                    className="px-2 py-1 rounded-lg omni-btn-secondary text-[11px] font-medium cursor-pointer"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : modeTab === 'search' ? (
          <div className="space-y-4">
            <form onSubmit={handleSearchTikTok} className="flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  lang === 'vi'
                    ? 'Tìm mọi kênh & nội dung YouTube (VD: chú ba duy kể chuyện ma, MixiGaming, review phim, nhạc remix...)'
                    : 'Search any YouTube channel, ghost stories, movies, gaming, music...'
                }
                className="flex-1 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs sm:text-sm outline-none"
              />
              <button
                type="submit"
                disabled={searchLoading}
                className="px-5 py-3 rounded-xl omni-btn-primary text-xs font-bold flex items-center gap-2 shrink-0 cursor-pointer"
              >
                {searchLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                <span>{lang === 'vi' ? 'Tìm kiếm' : 'Search'}</span>
              </button>
            </form>

            {/* Quick Creator & Topic Search Chips */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { label: '👻 Chú Ba Duy Kể Chuyện Ma', q: 'chú ba duy kể chuyện ma' },
                { label: '🕯️ Truyện Ma Nguyễn Huy', q: 'truyện ma nguyễn huy mới nhất' },
                { label: '🕵️ Chú 3 Duy Soi Án', q: 'Chú 3 Duy Soi Án' },
                { label: '🎮 MixiGaming', q: 'MixiGaming mới nhất' },
                { label: '🎬 Review Phim Hay', q: 'review phim hay tóm tắt phim' },
                { label: '😂 Hài Kịch & Giải Trí', q: 'hài kịch việt nam mới nhất' },
                { label: '🎵 Nhạc Remix 2025', q: 'Nhìn Em Lần Cuối Remix' },
              ].map((chip) => (
                <button
                  key={chip.q}
                  type="button"
                  onClick={() => void runTikTokKeywordSearch(chip.q, false)}
                  className="px-2.5 py-1 rounded-lg omni-btn-secondary text-[11px] font-semibold cursor-pointer"
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {/* Matching YouTube Channels Section */}
            {searchChannels.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-500 flex items-center justify-between">
                  <span>
                    {lang === 'vi'
                      ? `Kênh YouTube Tìm Thấy (${searchChannels.length} Kênh)`
                      : `Matching YouTube Channels (${searchChannels.length})`}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {searchChannels.slice(0, 9).map((ch) => (
                    <div
                      key={ch.id}
                      className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2.5 hover:border-red-500/40 transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {ch.avatar ? (
                          <img
                            src={ch.avatar}
                            alt={ch.name}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-full object-cover shrink-0 border border-zinc-200 dark:border-zinc-800"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-red-600/20 border border-red-500/30 flex items-center justify-center text-xs font-bold text-red-500 shrink-0">
                            {String(ch.name || 'YT').slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate flex items-center gap-1">
                            <span className="truncate">{ch.name}</span>
                          </div>
                          <div className="text-[10px] font-mono text-zinc-500 truncate">
                            {ch.subscriberText ||
                              (ch.subscribers > 0
                                ? `${Number(ch.subscribers).toLocaleString('vi-VN')} đăng ký`
                                : 'Kênh YouTube')}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void runTikTokKeywordSearch(ch.name, false)}
                          className="px-2 py-1.5 rounded-lg omni-btn-secondary text-[10px] font-bold cursor-pointer"
                        >
                          {lang === 'vi' ? 'Xem Kênh' : 'Videos'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void runTikTokKeywordSearch(ch.name, false);
                            setModeTab('youtube-beta');
                          }}
                          className="px-2 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold cursor-pointer"
                        >
                          Hi-Fi
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {searchResults.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {searchResults.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex gap-3 items-center justify-between hover:border-zinc-400 dark:hover:border-zinc-600 transition"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {item.cover && (
                        <img
                          src={item.cover}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-lg object-cover shrink-0 border border-zinc-200 dark:border-zinc-800"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{item.title}</div>
                        <div className="text-[11px] text-zinc-500 font-mono tabular-nums truncate">
                          {item.author} · {formatDuration(item.duration)}
                        </div>
                        <div className="text-[10px] font-mono text-zinc-400 truncate flex items-center gap-1">
                          <Music className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                          <span className="truncate">{item.musicTitle}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setUrlInput(item.url);
                          setModeTab('url');
                          resolveMediaUrl(item.url);
                        }}
                        className="px-2.5 py-1 rounded-lg omni-btn-primary text-[10px] font-bold shrink-0 cursor-pointer"
                      >
                        {lang === 'vi' ? 'Tải MP3' : 'Load'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const { id: ytId } = extractClientMediaId(item.url);
                          const safeYtId = ytId || item.id;
                          setUrlInput(item.url);
                          setMedia((prev) => ({
                            platform: 'youtube',
                            id: safeYtId,
                            sourceUrl: item.url,
                            title: item.title,
                            author: item.author,
                            authorAvatar: item.avatar || prev?.authorAvatar,
                            duration: item.duration || 240,
                            thumbnail: item.cover || `https://i.ytimg.com/vi/${safeYtId}/hqdefault.jpg`,
                            maxResThumbnail: `https://i.ytimg.com/vi/${safeYtId}/maxresdefault.jpg`,
                            embedUrl: `https://www.youtube-nocookie.com/embed/${safeYtId}?playsinline=1&rel=0&modestbranding=1`,
                            stats: { views: item.views || 0 },
                            formats: buildGuaranteedFormats('youtube', safeYtId, item.url),
                            relatedVideos: prev?.relatedVideos,
                          }));
                          setModeTab('youtube-beta');
                          void resolveMediaUrl(item.url, true);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-red-600/15 text-red-600 dark:text-red-400 border border-red-500/30 text-[10px] font-bold shrink-0 cursor-pointer"
                      >
                        {lang === 'vi' ? 'Xem Hi-Fi' : 'Watch'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : modeTab === 'vault' ? (
          /* Media Vault Tab: History & In-Memory Instant Replay / Save */
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold flex items-center gap-1.5">
                <History className="w-3.5 h-3.5" />
                <span>
                  {lang === 'vi'
                    ? `Tủ Nhạc & Video Đã Tải (${vaultItems.length})`
                    : `Downloaded Media Vault (${vaultItems.length})`}
                </span>
              </div>
              {vaultItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setVaultItems([]);
                    try {
                      localStorage.removeItem('omni_media_vault_v1');
                    } catch {}
                    showToast(lang === 'vi' ? 'Đã xóa lịch sử tủ nhạc.' : 'Vault cleared.');
                  }}
                  className="px-2.5 py-1 rounded-lg omni-btn-secondary text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{lang === 'vi' ? 'Xóa lịch sử' : 'Clear'}</span>
                </button>
              )}
            </div>

            {vaultItems.length === 0 ? (
              <div className="p-6 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-center space-y-1">
                <div className="text-xs font-bold text-zinc-600 dark:text-zinc-300">
                  {lang === 'vi'
                    ? 'Chưa có bài nhạc hoặc video nào trong Tủ lưu trữ'
                    : 'No tracks or videos in your Vault yet'}
                </div>
                <div className="text-[11px] text-zinc-500">
                  {lang === 'vi'
                    ? 'Mọi file MP3 / MP4 bạn tải sẽ tự động lưu tại đây để nghe lại hoặc tải lại 1 chạm.'
                    : 'Downloaded MP3 / MP4 files appear here for instant replay or re-saving.'}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {vaultItems.map((v) => (
                  <div
                    key={v.id}
                    className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={v.thumbnail}
                        alt={v.title}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-lg object-cover shrink-0 border border-zinc-200 dark:border-zinc-800"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{v.title}</div>
                        <div className="text-[10px] font-mono text-zinc-500 tabular-nums truncate">
                          {v.author} · .{v.ext.toUpperCase()} · {formatBytes(v.size)} · {v.createdAt}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {v.blobUrl ? (
                        <a
                          href={v.blobUrl}
                          download={v.filename}
                          className="px-2.5 py-1.5 rounded-lg omni-btn-primary text-[11px] font-bold flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" />
                          <span>{lang === 'vi' ? 'Lưu' : 'Save'}</span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setUrlInput(v.sourceUrl);
                            setModeTab('url');
                            resolveMediaUrl(v.sourceUrl);
                          }}
                          className="px-2.5 py-1.5 rounded-lg omni-btn-secondary text-[11px] font-bold cursor-pointer"
                        >
                          {lang === 'vi' ? 'Nạp lại' : 'Reload'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </div>

      {/* Error Banner */}
      {error && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs sm:text-sm font-medium">
          {error}
        </div>
      )}

      {/* Brand-New Dedicated YouTube Hi-Fi Beta Watch Interface */}
      {modeTab === 'youtube-beta' && (
        <YouTubeHiFiWatchTab
          lang={lang}
          soundOn={soundOn}
          showToast={showToast}
          media={media}
          loading={loading}
          searchResults={searchResults}
          searchLoading={searchLoading}
          onSelectVideoUrl={(targetUrl, preloadedItem) => {
            setUrlInput(targetUrl);
            if (preloadedItem) {
              const { id: ytId } = extractClientMediaId(targetUrl);
              const safeYtId = ytId || preloadedItem.id || 'CHxps1Fznn0';
              setMedia((prev) => ({
                platform: 'youtube',
                id: safeYtId,
                sourceUrl: targetUrl,
                title: preloadedItem.title || prev?.title || safeYtId,
                author: preloadedItem.author || prev?.author || 'YouTube Creator',
                authorAvatar: preloadedItem.avatar || prev?.authorAvatar,
                duration: preloadedItem.duration || prev?.duration || 240,
                thumbnail:
                  preloadedItem.cover ||
                  `https://i.ytimg.com/vi/${safeYtId}/hqdefault.jpg`,
                maxResThumbnail: `https://i.ytimg.com/vi/${safeYtId}/maxresdefault.jpg`,
                embedUrl: `https://www.youtube-nocookie.com/embed/${safeYtId}?playsinline=1&rel=0&modestbranding=1`,
                stats: {
                  views: preloadedItem.views || 0,
                },
                formats: buildGuaranteedFormats('youtube', safeYtId, targetUrl),
                relatedVideos: prev?.relatedVideos,
              }));
              void resolveMediaUrl(targetUrl, true);
            } else {
              void resolveMediaUrl(targetUrl);
            }
          }}
          onSearchKeyword={async (q) => {
            setSearchLoading(true);
            try {
              const res = await fetch(`/api/media/tiktok-search?q=${encodeURIComponent(q)}`);
              const data = await res.json();
              const items = Array.isArray(data.items) ? data.items : [];
              const channels = Array.isArray(data.channels) ? data.channels : [];
              setSearchResults(items);
              setSearchChannels(channels);
            } catch {
              showToast(lang === 'vi' ? 'Không thể tìm kiếm YouTube' : 'YouTube search failed');
            } finally {
              setSearchLoading(false);
            }
          }}
          onSwitchToDownloadMp3={() => {
            setModeTab('url');
            showToast(
              lang === 'vi'
                ? 'Đã chuyển sang Studio Tải MP3 320kbps cho video này!'
                : 'Switched to MP3 320kbps Download Studio!'
            );
          }}
          onCloseTab={() => {
            playBeep(soundOn, 620, 0.03);
            setModeTab('url');
          }}
        />
      )}

      {/* Main Resolved Media Studio (Hidden when inside YouTube Hi-Fi Beta Watch Mode) */}
      {modeTab !== 'youtube-beta' && media && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
          {/* Left 5 Cols: Studio Deck Preview, Smart Track Analysis & 1-Click Hero Download */}
          <div className="lg:col-span-5 space-y-4">
            <div className="p-3 sm:p-5 rounded-2xl omni-subcard space-y-3.5 sm:space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 min-w-0 tabular-nums">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100 shrink-0">
                    {media.platform === 'youtube' ? 'YouTube' : 'TikTok'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono shrink-0">{formatDuration(media.duration)}</span>
                  {media.stats?.views ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{formatNumber(media.stats.views)}</span>
                    </>
                  ) : null}
                </div>

                {media.platform === 'youtube' && media.directStreamUrl && (
                  <div className="flex items-center rounded-lg p-0.5 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPlayerMode('embed')}
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition ${
                        playerMode === 'embed'
                          ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900'
                          : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                      }`}
                    >
                      <Tv className="w-3 h-3" />
                      <span>60fps</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlayerMode('direct')}
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition ${
                        playerMode === 'direct'
                          ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900'
                          : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                      }`}
                    >
                      <Film className="w-3 h-3" />
                      <span>MP4</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Zero-Lag Video Player */}
              <div className="rounded-xl overflow-hidden bg-black border border-zinc-200 dark:border-zinc-800 aspect-video flex items-center justify-center relative">
                {media.platform === 'youtube' &&
                media.embedUrl &&
                (playerMode === 'embed' || !media.directStreamUrl) ? (
                  <iframe
                    key={media.embedUrl}
                    src={media.embedUrl}
                    title={media.title}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : media.previewVideoUrl || media.directStreamUrl ? (
                  <video
                    key={media.previewVideoUrl || media.directStreamUrl}
                    src={media.previewVideoUrl || media.directStreamUrl}
                    poster={media.thumbnail}
                    preload="metadata"
                    controls
                    playsInline
                    onLoadedMetadata={(e) => {
                      e.currentTarget.playbackRate = previewPlaybackRate;
                    }}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <img
                    src={media.thumbnail}
                    alt={media.title}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>

              {/* Title & Smart Metadata Strip */}
              <div className="space-y-2">
                <h2 className="text-sm sm:text-base font-extrabold leading-snug line-clamp-2">
                  {media.title}
                </h2>
                <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400 flex-wrap">
                  <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                    {media.author} {media.authorHandle ? `(${media.authorHandle})` : ''}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-zinc-400">
                      {smartMeta.genreHint}
                    </span>
                    <a
                      href={urlInput}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 hover:underline font-mono text-[11px]"
                    >
                      <span>Link gốc</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>

              {/* 1-Click Hero Quick-Download Deck (Instant MP3 320kbps & MP4 HD) */}
              {(() => {
                const heroAudioFmt =
                  media.formats.find((f) => f.transcodeMode === 'mp3-320') ||
                  media.formats.find((f) => f.type === 'audio');
                const heroVideoFmt = media.formats.find((f) => f.type === 'video');
                const trimObj = getEffectiveTrim();
                const effDur =
                  trimObj.duration > 0 ? trimObj.duration : Math.max(30, media.duration || 240);
                const estMp3 = estimateMediaFileSize(effDur, 'mp3-320', 'audio');
                const estMp4 = estimateMediaFileSize(effDur, 'direct', 'video');

                return (
                  <div className="pt-1 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500">
                      <span className="flex items-center gap-1 font-bold text-zinc-700 dark:text-zinc-300">
                        <Headphones className="w-3.5 h-3.5" />
                        <span>
                          {lang === 'vi' ? 'Tải Nhanh 1 Chạm (Chuẩn Studio):' : '1-Click Quick Download:'}
                        </span>
                      </span>
                      <span className="tabular-nums">{estMp3.sizeLabel} · 320kbps</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {heroAudioFmt && (
                        <button
                          type="button"
                          disabled={Boolean(downloadingId)}
                          onClick={() => handleDownloadFormat(heroAudioFmt)}
                          className="py-2.5 px-3 rounded-xl omni-btn-primary text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Music className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            {lang === 'vi'
                              ? `Tải MP3 320k (${estMp3.sizeLabel})`
                              : `MP3 320k (${estMp3.sizeLabel})`}
                          </span>
                        </button>
                      )}
                      {heroVideoFmt && (
                        <button
                          type="button"
                          disabled={Boolean(downloadingId)}
                          onClick={() => handleDownloadFormat(heroVideoFmt)}
                          className="py-2.5 px-3 rounded-xl omni-btn-secondary text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Video className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            {lang === 'vi'
                              ? `Tải MP4 (${estMp4.sizeLabel})`
                              : `MP4 (${estMp4.sizeLabel})`}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* TikTok Original Music Preview Player + Speed Control */}
              {media.previewAudioUrl && (
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <div className="flex items-center gap-2 min-w-0">
                      <Music className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {media.musicInfo?.title || 'Original TikTok Audio'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {[0.88, 1.0, 1.15].map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => setPreviewPlaybackRate(spd)}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold cursor-pointer ${
                            previewPlaybackRate === spd
                              ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900'
                              : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                          }`}
                        >
                          {spd}x
                        </button>
                      ))}
                    </div>
                  </div>
                  <audio
                    key={`${media.previewAudioUrl}-${previewPlaybackRate}`}
                    src={media.previewAudioUrl}
                    preload="metadata"
                    controls
                    onLoadedMetadata={(e) => {
                      e.currentTarget.playbackRate = previewPlaybackRate;
                    }}
                    className="w-full h-8"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Right 7 Cols: Pro Studio Rack, Smart Trimmer & Formats Matrix */}
          <div className="lg:col-span-7 space-y-4">
            <div className="p-4 sm:p-5 rounded-2xl omni-subcard space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-200/80 dark:border-zinc-800/80 pb-3.5">
                <div>
                  <h3 className="text-sm sm:text-base font-bold tracking-tight">
                    {lang === 'vi' ? 'Tải xuống MP3 & Video' : 'Audio & Video Downloads'}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {lang === 'vi'
                      ? 'Tự động gắn thẻ ID3v2 · Chuẩn CBR · Hỗ trợ bài dài 1 giờ+'
                      : 'Auto ID3v2 tags · CBR bitrate · 1-hour+ support'}
                  </p>
                </div>

                {/* Format Type Filter Tabs */}
                <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900/90 border border-zinc-200/80 dark:border-zinc-800 shrink-0">
                  {(
                    [
                      { id: 'all', label: lang === 'vi' ? 'Tất cả' : 'All' },
                      { id: 'audio', label: 'Audio' },
                      { id: 'video', label: 'Video' },
                      { id: 'image', label: lang === 'vi' ? 'Ảnh bìa' : 'Cover' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilterType(tab.id)}
                      className={`px-2.5 py-1.5 sm:py-1 rounded-lg text-xs font-semibold text-center whitespace-nowrap flex-1 sm:flex-none transition cursor-pointer ${
                        filterType === tab.id
                          ? 'omni-btn-primary'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Smart Studio Rack Bar: Audio DSP Preset + ID3v2 Metadata & Filename Customizer */}
              <div className="pb-3.5 border-b border-zinc-200/80 dark:border-zinc-800/80 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() =>
                        setStudioRackTab((prev) => (prev === 'dsp' ? 'none' : 'dsp'))
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer ${
                        studioRackTab === 'dsp' || dspPreset !== 'original'
                          ? 'omni-btn-primary'
                          : 'omni-btn-secondary'
                      }`}
                    >
                      <Sliders className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {lang === 'vi' ? 'Chế độ Âm thanh DSP' : 'Audio DSP Mode'}
                      </span>
                      <span className="px-1.5 py-0.2 rounded bg-black/15 dark:bg-white/15 font-mono text-[10px]">
                        {DSP_PRESET_LIST.find((p) => p.id === dspPreset)?.badge}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setStudioRackTab((prev) => (prev === 'tags' ? 'none' : 'tags'))
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer ${
                        studioRackTab === 'tags' ? 'omni-btn-primary' : 'omni-btn-secondary'
                      }`}
                    >
                      <Tag className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {lang === 'vi' ? 'Nhãn ID3v2 & Tên File' : 'ID3v2 Tags & Filename'}
                      </span>
                    </button>
                  </div>

                  <span className="text-[10px] font-mono text-zinc-500 truncate max-w-full sm:max-w-[260px]">
                    File:{' '}
                    <strong className="text-zinc-800 dark:text-zinc-200">
                      {buildCustomMediaFilename(
                        filenameTemplate,
                        {
                          title: customTitle || media.title,
                          artist: customArtist || media.author,
                          badge: 'MP3-320k',
                          dspLabel: dspPreset !== 'original' ? dspPreset : undefined,
                        },
                        'mp3'
                      )}
                    </strong>
                  </span>
                </div>

                {studioRackTab === 'dsp' && (
                  <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {DSP_PRESET_LIST.map((preset) => {
                        const active = dspPreset === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setDspPreset(preset.id);
                              setPreviewPlaybackRate(preset.rate);
                            }}
                            className={`p-2.5 rounded-xl text-left border transition cursor-pointer ${
                              active
                                ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-white dark:text-zinc-950 dark:border-white'
                                : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs font-bold truncate">
                                {lang === 'vi' ? preset.labelVi : preset.labelEn}
                              </span>
                              <span className="text-[10px] font-mono opacity-75 shrink-0">
                                {preset.badge}
                              </span>
                            </div>
                            <p className="text-[10px] opacity-75 mt-0.5 line-clamp-1">
                              {lang === 'vi' ? preset.descVi : preset.descEn}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                      <label className="inline-flex items-center gap-2 text-[11px] font-semibold cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={fadeInOut}
                          onChange={(e) => setFadeInOut(e.target.checked)}
                          className="rounded border-zinc-300"
                        />
                        <span>
                          {lang === 'vi'
                            ? 'Làm mượt đầu & cuối bài (Auto Fade In/Out 2s)'
                            : 'Smooth Auto Fade In/Out (2s)'}
                        </span>
                      </label>

                      <div className="flex items-center gap-1 text-[11px] font-mono">
                        <Gauge className="w-3.5 h-3.5 text-zinc-500" />
                        <span className="text-zinc-500">
                          {lang === 'vi' ? 'Tốc độ nghe:' : 'Preview speed:'}
                        </span>
                        {[0.88, 1.0, 1.15, 1.25].map((spd) => (
                          <button
                            key={spd}
                            type="button"
                            onClick={() => setPreviewPlaybackRate(spd)}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                              previewPlaybackRate === spd
                                ? 'omni-btn-primary'
                                : 'omni-btn-secondary'
                            }`}
                          >
                            {spd}x
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {studioRackTab === 'tags' && (
                  <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">
                          {lang === 'vi' ? 'Tên bài hát (Thẻ ID3v2 Title)' : 'Track Title (ID3v2)'}
                        </label>
                        <input
                          type="text"
                          value={customTitle}
                          onChange={(e) => setCustomTitle(e.target.value)}
                          placeholder={media.title}
                          className="w-full p-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">
                          {lang === 'vi' ? 'Nghệ sĩ / Kênh (Thẻ ID3v2 Artist)' : 'Artist / Creator (ID3v2)'}
                        </label>
                        <input
                          type="text"
                          value={customArtist}
                          onChange={(e) => setCustomArtist(e.target.value)}
                          placeholder={media.author}
                          className="w-full p-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px] font-semibold text-zinc-500">
                        {lang === 'vi' ? 'Cấu trúc đặt tên file:' : 'Filename format:'}
                      </span>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {(
                          [
                            { id: 'title', label: lang === 'vi' ? 'Tên-Bài-Hát.mp3' : 'Title.mp3' },
                            {
                              id: 'artist-title',
                              label: lang === 'vi' ? 'Nghệ-Sĩ_Tên-Bài.mp3' : 'Artist_Title.mp3',
                            },
                            {
                              id: 'title-quality',
                              label: lang === 'vi' ? 'Tên-Bài_320kbps.mp3' : 'Title_320kbps.mp3',
                            },
                          ] as const
                        ).map((tpl) => (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => setFilenameTemplate(tpl.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold cursor-pointer ${
                              filenameTemplate === tpl.id
                                ? 'omni-btn-primary'
                                : 'omni-btn-secondary'
                            }`}
                          >
                            {tpl.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Smart Duration / Ringtone / Long-Track Selector — Zero Truncation */}
              <div className="pb-3.5 border-b border-zinc-200/80 dark:border-zinc-800/80 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    <Scissors className="w-3.5 h-3.5 text-zinc-500" />
                    <span>
                      {lang === 'vi'
                        ? 'Cắt đoạn / Thời lượng tải'
                        : 'Trim & Duration Limit'}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                    {(() => {
                      const tr = getEffectiveTrim();
                      const totalTrackSec = Math.max(30, media.duration || 240);
                      const activeDur = tr.duration > 0 ? tr.duration : totalTrackSec;
                      return `${formatTimecodeMMSS(tr.start)} → ${formatTimecodeMMSS(
                        tr.start + activeDur
                      )} (${formatTimecodeMMSS(activeDur)})`;
                    })()}
                  </span>
                </div>

                <div className="flex items-center flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'full', labelVi: 'Toàn bộ', labelEn: 'Full' },
                      { id: '30', labelVi: '30 giây', labelEn: '30s' },
                      { id: '60', labelVi: '60 giây', labelEn: '60s' },
                      { id: '900', labelVi: '15 phút', labelEn: '15m' },
                      { id: '1800', labelVi: '30 phút', labelEn: '30m' },
                      { id: '2700', labelVi: '45 phút', labelEn: '45m' },
                      { id: '3600', labelVi: '1 giờ', labelEn: '1h' },
                      { id: 'custom', labelVi: 'Tùy chỉnh', labelEn: 'Custom' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setDurationPreset(p.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                        durationPreset === p.id ? 'omni-btn-primary' : 'omni-btn-secondary'
                      }`}
                    >
                      {lang === 'vi' ? p.labelVi : p.labelEn}
                    </button>
                  ))}
                </div>

                {(durationPreset === 'custom' ||
                  durationPreset === '30' ||
                  durationPreset === '60') && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">
                        {lang === 'vi'
                          ? 'Bắt đầu cắt từ (Nhập MM:SS hoặc số giây)'
                          : 'Start at (MM:SS or seconds)'}
                      </label>
                      <input
                        type="text"
                        value={customStartText}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCustomStartText(val);
                          setCustomStartSec(parseFlexibleTimecode(val));
                        }}
                        placeholder="00:00 (VD: 01:15 hoặc 75)"
                        className="w-full p-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono tabular-nums"
                      />
                    </div>
                    {durationPreset === 'custom' && (
                      <div>
                        <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">
                          {lang === 'vi'
                            ? 'Độ dài đoạn tải (MM:SS hoặc giây · tối đa 65p)'
                            : 'Clip duration (MM:SS or seconds · max 65m)'}
                        </label>
                        <input
                          type="text"
                          value={customDurText}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCustomDurText(val);
                            setCustomDurationSec(
                              Math.min(3900, Math.max(10, parseFlexibleTimecode(val) || 60))
                            );
                          }}
                          placeholder="05:00 (VD: 45:00 hoặc 300)"
                          className="w-full p-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono tabular-nums"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Active Download Live Progress Box */}
              {downloadingId && (
                <div className="p-4 rounded-xl bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 space-y-3 shadow-lg">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      <span className="flex items-center gap-1.5">
                        {jobPhase === 'staging' ? (
                          <>
                            <Zap className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                            <span>
                              {lang === 'vi' ? 'Tải luồng gốc siêu tốc: ' : 'Staging media source: '}
                              {formatBytes(stageBytes)}
                              {stageTotal > 0 ? ` / ${formatBytes(stageTotal)}` : ''}
                            </span>
                          </>
                        ) : jobPhase === 'encoding' ? (
                          <>
                            <Music className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                            <span>
                              {lang === 'vi' ? 'Xuất chuẩn file MP3 (4-Core): ' : 'Generating MP3 audio (4-Core): '}
                              {formatBytes(downloadedBytes)}
                              {effectiveTotal > 0 ? ` / ~${formatBytes(effectiveTotal)}` : ''}
                            </span>
                          </>
                        ) : (
                          <>
                            <Zap className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                            <span>
                              {lang === 'vi' ? 'Đang tải file: ' : 'Downloading file: '}
                              {formatBytes(downloadedBytes)}
                              {effectiveTotal > 0 ? ` / ${formatBytes(effectiveTotal)}` : ''}
                            </span>
                          </>
                        )}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {downloadSpeed && (
                        <span className="px-2 py-0.5 rounded bg-white/15 dark:bg-zinc-900/15 text-[10px] font-mono tabular-nums font-bold flex items-center gap-1">
                          <Zap className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                          <span>{downloadSpeed}</span>
                        </span>
                      )}
                      <span className="text-xs font-mono tabular-nums font-bold">{progressPercent}%</span>
                    </div>
                  </div>

                  <div className="w-full h-2 rounded-full bg-white/20 dark:bg-zinc-900/20 overflow-hidden">
                    <div
                      className="h-full bg-white dark:bg-zinc-950 transition-all duration-200"
                      style={{ width: `${Math.max(8, progressPercent)}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                    <div className="flex items-center gap-1.5 text-[11px] opacity-80">
                      <span>
                        {jobPhase === 'staging'
                          ? (lang === 'vi' ? 'Tối đa mạng WiFi · 24 Luồng tải song song (Hỗ trợ tới 65 phút)' : 'Max WiFi Bandwidth · 24 Parallel Streams (Up to 65 mins)')
                          : jobPhase === 'encoding'
                          ? (lang === 'vi' ? 'Mã hóa song song 4 nhân CPU · Chuẩn CBR ID3v2 không lỗi 0:00' : '4-Core parallel CBR ID3v2 audio encoding')
                          : (lang === 'vi' ? 'Tải trực tiếp đa luồng tốc độ cao' : 'High-speed multi-threaded download')}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {downloadedBytes > 250 * 1024 && (
                        <button
                          type="button"
                          onClick={handleSaveEarly}
                          className="px-3 py-1.5 rounded-lg bg-white text-zinc-900 dark:bg-zinc-900 dark:text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {lang === 'vi'
                              ? `Lưu ngay (${formatBytes(downloadedBytes)})`
                              : `Save now (${formatBytes(downloadedBytes)})`}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleCancelDownload}
                        className="px-2.5 py-1.5 rounded-lg bg-white/15 dark:bg-zinc-900/15 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{lang === 'vi' ? 'Hủy' : 'Cancel'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Ready File Card (With In-Browser Audio/Video Preview + Direct Blob Save Button for Mobile Browsers) */}
              {readyFile && !downloadingId && (
                <div className="p-4 rounded-xl bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 space-y-3 shadow-lg">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400 dark:text-emerald-600" />
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-extrabold truncate">
                          {readyFile.filename}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums opacity-80">
                          {lang === 'vi' ? 'Đã sẵn sàng' : 'File Ready'} ·{' '}
                          {formatBytes(readyFile.size)} · Chuẩn .{readyFile.ext.toUpperCase()} · ID3v2.3
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:flex items-center gap-2 w-full sm:w-auto">
                      <a
                        href={readyFile.blobUrl}
                        download={readyFile.filename}
                        className="px-4 py-2 rounded-xl bg-white text-zinc-950 dark:bg-zinc-950 dark:text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shrink-0 shadow-sm whitespace-nowrap"
                      >
                        <Download className="w-4 h-4" />
                        <span>
                          {lang === 'vi'
                            ? `Lưu lại .${readyFile.ext.toUpperCase()} (${formatBytes(readyFile.size)})`
                            : `Save .${readyFile.ext.toUpperCase()} (${formatBytes(readyFile.size)})`}
                        </span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          playBeep(soundOn, 720, 0.04);
                          setDonateQrModalOpen(true);
                        }}
                        className="px-3 py-2 rounded-xl bg-white/15 dark:bg-zinc-900/15 text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
                      >
                        <QrCode className="w-4 h-4" />
                        <span>{lang === 'vi' ? 'Mở QR Ủng hộ' : 'Support QR'}</span>
                      </button>
                    </div>
                  </div>

                  {readyFile.type === 'audio' && (
                    <div className="pt-1 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-mono uppercase opacity-75">
                        <span>
                          {lang === 'vi'
                            ? 'Nghe thử trực tiếp file .MP3 trên bàn phát Studio:'
                            : 'Preview extracted .MP3 audio:'}
                        </span>
                        <span>{previewPlaybackRate}x Speed</span>
                      </div>
                      <audio
                        key={`${readyFile.blobUrl}-${previewPlaybackRate}`}
                        src={readyFile.blobUrl}
                        controls
                        onLoadedMetadata={(e) => {
                          e.currentTarget.playbackRate = previewPlaybackRate;
                        }}
                        className="w-full h-9"
                      />
                    </div>
                  )}

                  {readyFile.type === 'video' && (
                    <div className="pt-1">
                      <div className="text-[10px] font-mono uppercase opacity-75 mb-1">
                        {lang === 'vi'
                          ? 'Xem thử trực tiếp file .MP4:'
                          : 'Preview extracted .MP4 video:'}
                      </div>
                      <video
                        key={readyFile.blobUrl}
                        src={readyFile.blobUrl}
                        controls
                        playsInline
                        className="w-full max-h-56 rounded-lg bg-black"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Formats List — Clean Hairline Divided Matrix Without Nested Boxes or Truncated Labels */}
              <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
                {visibleFormats.map((fmt) => {
                  const isDownloading = downloadingId === fmt.id;
                  const trimInfo = getEffectiveTrim();
                  const effectiveTrackDur =
                    trimInfo.duration > 0
                      ? trimInfo.duration
                      : Math.max(15, media.duration || 240);
                  const sizeEst = estimateMediaFileSize(
                    effectiveTrackDur,
                    fmt.transcodeMode,
                    fmt.type
                  );

                  return (
                    <div
                      key={fmt.id}
                      className="py-3 first:pt-0.5 last:pb-0.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-center shrink-0 text-zinc-600 dark:text-zinc-300">
                          {fmt.type === 'audio' ? (
                            <Music className="w-4 h-4" />
                          ) : fmt.type === 'video' ? (
                            <Video className="w-4 h-4" />
                          ) : (
                            <ImageIcon className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
                            {fmt.label}
                          </div>
                          <div className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono font-semibold text-zinc-700 dark:text-zinc-300">
                              {fmt.badge}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{sizeEst.sizeLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{sizeEst.specLabel}</span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={Boolean(downloadingId)}
                        onClick={() => handleDownloadFormat(fmt)}
                        className="w-full sm:w-auto px-3.5 py-2 rounded-lg omni-btn-primary text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        {isDownloading ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span className="tabular-nums">
                              {lang === 'vi'
                                ? `Đang xử lý (${formatBytes(downloadedBytes)})`
                                : `Processing (${formatBytes(downloadedBytes)})`}
                            </span>
                          </>
                        ) : (
                          <>
                            <Download className="w-3.5 h-3.5" />
                            <span className="tabular-nums">
                              {lang === 'vi'
                                ? `Tải .${fmt.ext.toUpperCase()} (${sizeEst.sizeLabel})`
                                : `Download .${fmt.ext.toUpperCase()} (${sizeEst.sizeLabel})`}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Popup 1: DownloadSuccessModal (Portaled to document.body so it always floats in the exact center of the mobile screen) */}
      {downloadSuccessModal.open &&
        downloadSuccessModal.file &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] h-[100dvh] w-screen bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
            onClick={() => setDownloadSuccessModal((prev) => ({ ...prev, open: false }))}
          >
            <div
              className="w-full max-w-[350px] sm:max-w-md rounded-2xl omni-subcard bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-3.5 sm:p-4 space-y-3 shadow-2xl max-h-[88dvh] overflow-y-auto text-zinc-900 dark:text-zinc-100"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Compact Header */}
              <div className="flex items-center justify-between gap-2.5 border-b border-zinc-200 dark:border-zinc-800 pb-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h4 className="text-xs sm:text-sm font-extrabold truncate">
                        {lang === 'vi'
                          ? downloadSuccessModal.file.type === 'audio'
                            ? 'Đã tải xong âm thanh!'
                            : downloadSuccessModal.file.type === 'video'
                            ? 'Đã tải xong video!'
                            : 'Đã tải file hoàn tất!'
                          : 'Download Complete!'}
                      </h4>
                      <span className="text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        · {formatBytes(downloadSuccessModal.file.size)}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                      {downloadSuccessModal.file.filename}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDownloadSuccessModal((prev) => ({ ...prev, open: false }))}
                  className="p-1.5 rounded-lg omni-btn-secondary cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Direct Audio / Video / Image Playback Preview */}
              {downloadSuccessModal.file.type === 'audio' && (
                <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5 text-[11px] font-bold">
                    <span className="flex items-center gap-1.5">
                      <Music className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {lang === 'vi'
                          ? `Nghe thử (.${downloadSuccessModal.file.ext.toUpperCase()}):`
                          : `Preview (.${downloadSuccessModal.file.ext.toUpperCase()}):`}
                      </span>
                    </span>
                    {downloadSuccessModal.sourceUrl && (
                      <a
                        href={downloadSuccessModal.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] font-mono text-zinc-500 hover:underline"
                      >
                        <span>{lang === 'vi' ? 'Link gốc' : 'Source'}</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                  </div>
                  <audio
                    key={downloadSuccessModal.file.blobUrl || downloadSuccessModal.sourceUrl}
                    src={downloadSuccessModal.file.blobUrl || downloadSuccessModal.sourceUrl}
                    controls
                    className="w-full h-9"
                  />
                </div>
              )}

              {downloadSuccessModal.file.type === 'video' && (
                <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5 text-[11px] font-bold">
                    <span className="flex items-center gap-1.5">
                      <Video className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {lang === 'vi'
                          ? `Xem thử (.${downloadSuccessModal.file.ext.toUpperCase()}):`
                          : `Preview (.${downloadSuccessModal.file.ext.toUpperCase()}):`}
                      </span>
                    </span>
                    {downloadSuccessModal.sourceUrl && (
                      <a
                        href={downloadSuccessModal.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] font-mono text-zinc-500 hover:underline"
                      >
                        <span>{lang === 'vi' ? 'Link gốc' : 'Source'}</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                  </div>
                  <video
                    key={downloadSuccessModal.file.blobUrl || downloadSuccessModal.sourceUrl}
                    src={downloadSuccessModal.file.blobUrl || downloadSuccessModal.sourceUrl}
                    controls
                    playsInline
                    className="w-full max-h-44 rounded-lg bg-black"
                  />
                </div>
              )}

              {downloadSuccessModal.file.type === 'image' && (
                <div className="p-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center">
                  <img
                    src={downloadSuccessModal.file.blobUrl || downloadSuccessModal.sourceUrl}
                    alt={downloadSuccessModal.file.filename}
                    referrerPolicy="no-referrer"
                    className="max-h-40 w-auto rounded-lg object-contain"
                  />
                </div>
              )}

              {/* Compact Action Buttons */}
              <div className="space-y-1.5">
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={downloadSuccessModal.file.blobUrl}
                    download={downloadSuccessModal.file.filename}
                    className="py-2.5 px-3 rounded-xl omni-btn-primary text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {lang === 'vi'
                        ? `Lưu .${downloadSuccessModal.file.ext.toUpperCase()}`
                        : `Save .${downloadSuccessModal.file.ext.toUpperCase()}`}
                    </span>
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      playBeep(soundOn, 720, 0.04);
                      setDownloadSuccessModal((prev) => ({ ...prev, open: false }));
                      setDonateQrModalOpen(true);
                    }}
                    className="py-2.5 px-3 rounded-xl omni-btn-secondary text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <QrCode className="w-3.5 h-3.5 shrink-0" />
                    <span>{lang === 'vi' ? 'QR Ủng hộ' : 'Support QR'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setDownloadSuccessModal((prev) => ({ ...prev, open: false }))}
                  className="w-full py-1.5 px-3 rounded-xl text-xs font-semibold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 transition cursor-pointer"
                >
                  {lang === 'vi' ? 'Đóng thông báo' : 'Close'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Popup 2: Ultra-Compact Cropped Vietcombank QR + 1-Line STK Copy Modal (Portaled to document.body) */}
      {donateQrModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] h-[100dvh] w-screen bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
            onClick={() => setDonateQrModalOpen(false)}
          >
            <div
              className="w-full max-w-[320px] sm:max-w-[340px] rounded-2xl omni-subcard bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-3.5 sm:p-4 space-y-3 shadow-2xl text-zinc-900 dark:text-zinc-100"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Compact 1-Line Header */}
              <div className="flex items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2.5">
                <div className="min-w-0">
                  <h4 className="text-xs sm:text-sm font-extrabold truncate">
                    {lang === 'vi' ? 'Ủng hộ Nhà phát triển' : 'Developer Support'}
                  </h4>
                  <p className="text-[10px] font-mono text-zinc-500 truncate">
                    {DEV_SUPPORT_INFO.bankName} · {DEV_SUPPORT_INFO.bankCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDonateQrModalOpen(false)}
                  className="p-1.5 rounded-lg omni-btn-secondary cursor-pointer shrink-0"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Centered White VietQR Square + VietQR / napas 247 Logos (Zero Corner Clipping) */}
              <div className="w-48 sm:w-52 aspect-[660/712] mx-auto rounded-xl overflow-hidden bg-[#e8e2f5] border border-zinc-200 dark:border-zinc-700 shadow-xs p-1">
                <img
                  src={DEV_SUPPORT_INFO.qrCroppedPath}
                  alt="Vietcombank VietQR - NGUYEN NHAT DUY - 9977362643"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain rounded-lg block select-none"
                />
              </div>

              {/* Single-Line Account Info & Copy STK Bar */}
              <div className="px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-mono font-extrabold tabular-nums tracking-wide text-zinc-900 dark:text-zinc-100 truncate">
                    {DEV_SUPPORT_INFO.accountNo}
                  </div>
                  <div className="text-[10px] font-mono text-zinc-500 truncate">
                    VCB · {DEV_SUPPORT_INFO.accountName}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyDonate(DEV_SUPPORT_INFO.accountNo, 'stk')}
                  className="px-2.5 py-1.5 rounded-lg omni-btn-primary text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
                >
                  {copiedDonateField === 'stk' ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>{lang === 'vi' ? 'Đã chép' : 'Copied'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>{lang === 'vi' ? 'Chép STK' : 'Copy STK'}</span>
                    </>
                  )}
                </button>
              </div>

              {/* Compact Bottom Action Row */}
              <div className="flex items-center gap-1.5">
                {downloadSuccessModal.file && (
                  <button
                    type="button"
                    onClick={() => {
                      setDonateQrModalOpen(false);
                      setDownloadSuccessModal((prev) => ({ ...prev, open: true }));
                    }}
                    className="py-2 px-2.5 rounded-xl omni-btn-secondary text-[11px] font-bold flex items-center justify-center cursor-pointer whitespace-nowrap"
                  >
                    <span>{lang === 'vi' ? '← File tải' : '← File'}</span>
                  </button>
                )}
                <a
                  href={DEV_SUPPORT_INFO.qrImagePath}
                  download="Vietcombank_QR_NGUYEN_NHAT_DUY_9977362643.jpg"
                  className="py-2 px-3 rounded-xl omni-btn-secondary text-[11px] font-bold flex items-center justify-center gap-1 shrink-0 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lang === 'vi' ? 'Tải QR' : 'Save QR'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setDonateQrModalOpen(false)}
                  className="flex-1 py-2 px-3 rounded-xl omni-btn-primary text-[11px] font-bold flex items-center justify-center cursor-pointer"
                >
                  <span>{lang === 'vi' ? 'Đóng' : 'Close'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
