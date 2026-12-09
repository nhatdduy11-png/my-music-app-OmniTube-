import React, { useState, useMemo } from 'react';
import {
  X,
  Copy,
  Check,
  Share2,
  Code2,
  QrCode,
  Clock,
  Download,
  MessageCircle,
  Mail,
  Send,
  Link2,
} from 'lucide-react';
import { Lang } from '../i18n';
import { copyToClipboard } from '../utils/browser';
import {
  formatPlayerTimecode,
  buildYouTubeShareUrl,
  buildYouTubeEmbedCode,
  buildSharePlatformLinks,
} from '../utils/youtubeHiFiLogic';
import { useSwipeDownSheet } from '../hooks/useSwipeDownSheet';
import { SheetDragHandleBar } from './SwipeableBottomSheet';

export interface YouTubeShareSheetProps {
  lang: Lang;
  videoId: string;
  title: string;
  currentTimeSec: number;
  isLive?: boolean;
  isInWatchLater: boolean;
  onToggleWatchLater: () => void;
  onDownloadMp3: () => void;
  onClose: () => void;
  showToast: (msg: string, ms?: number) => void;
  /** When true, renders docked cleanly below the sticky mobile player without dimming the video */
  inlineMobile?: boolean;
}

export const YouTubeShareSheet: React.FC<YouTubeShareSheetProps> = ({
  lang,
  videoId,
  title,
  currentTimeSec,
  isLive = false,
  isInWatchLater,
  onToggleWatchLater,
  onDownloadMp3,
  onClose,
  showToast,
  inlineMobile = false,
}) => {
  const isVi = lang === 'vi';
  const safeSec = Math.max(0, Math.floor(currentTimeSec || 0));
  const [includeTimestamp, setIncludeTimestamp] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedEmbed, setCopiedEmbed] = useState(false);
  const [showEmbedBox, setShowEmbedBox] = useState(false);
  const [showQrBox, setShowQrBox] = useState(false);

  const shareUrl = useMemo(
    () => buildYouTubeShareUrl(videoId, includeTimestamp && !isLive, safeSec),
    [videoId, includeTimestamp, isLive, safeSec]
  );

  const embedCode = useMemo(
    () => buildYouTubeEmbedCode(videoId, includeTimestamp && !isLive, safeSec),
    [videoId, includeTimestamp, isLive, safeSec]
  );

  const platforms = useMemo(() => buildSharePlatformLinks(shareUrl, title), [shareUrl, title]);

  const handleCopyLink = async () => {
    const ok = await copyToClipboard(shareUrl);
    if (!ok) return;
    setCopiedUrl(true);
    showToast(
      includeTimestamp && safeSec > 0 && !isLive
        ? isVi
          ? `Đã sao chép liên kết bắt đầu từ ${formatPlayerTimecode(safeSec)}`
          : `Copied link starting at ${formatPlayerTimecode(safeSec)}`
        : isVi
        ? 'Đã sao chép liên kết video!'
        : 'Video link copied!'
    );
    window.setTimeout(() => setCopiedUrl(false), 1800);
  };

  const handleNativeQuickShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, url: shareUrl });
        return;
      } catch {
        // Fallback to formatted copy if user cancelled or unsupported
      }
    }
    const ok = await copyToClipboard(`${title}\n${shareUrl}`);
    if (ok) {
      showToast(
        isVi ? 'Đã sao chép tiêu đề kèm liên kết để chia sẻ nhanh!' : 'Copied title & link!'
      );
    }
  };

  const handleCopyEmbed = async () => {
    const ok = await copyToClipboard(embedCode);
    if (!ok) return;
    setCopiedEmbed(true);
    showToast(isVi ? 'Đã sao chép mã nhúng iframe!' : 'Embed code copied!');
    window.setTimeout(() => setCopiedEmbed(false), 1800);
  };

  const renderPlatformBadge = (id: (typeof platforms)[number]['id']) => {
    switch (id) {
      case 'messenger':
        return (
          <span className="w-12 h-12 rounded-full bg-gradient-to-tr from-[#006AFF] via-[#A033FF] to-[#FF5280] flex items-center justify-center text-white shadow-md">
            <svg viewBox="0 0 24 24" className="w-6 h-6 fill-current" aria-hidden="true">
              <path d="M12 2C6.48 2 2 6.14 2 11.25c0 2.91 1.45 5.5 3.72 7.2V22l3.42-1.88c.91.25 1.87.38 2.86.38 5.52 0 10-4.14 10-9.25S17.52 2 12 2zm1.03 12.44-2.55-2.72-4.97 2.72 5.47-5.8 2.61 2.72 4.91-2.72-5.47 5.8z" />
            </svg>
          </span>
        );
      case 'whatsapp':
        return (
          <span className="w-12 h-12 rounded-full bg-[#25D366] flex items-center justify-center text-white shadow-md">
            <MessageCircle className="w-6 h-6 fill-white/15" />
          </span>
        );
      case 'facebook':
        return (
          <span className="w-12 h-12 rounded-full bg-[#1877F2] flex items-center justify-center text-white font-bold text-2xl leading-none shadow-md">
            f
          </span>
        );
      case 'gmail':
        return (
          <span className="w-12 h-12 rounded-full bg-white flex items-center justify-center text-[#EA4335] shadow-md">
            <Mail className="w-6 h-6" />
          </span>
        );
      case 'telegram':
        return (
          <span className="w-12 h-12 rounded-full bg-[#229ED9] flex items-center justify-center text-white shadow-md">
            <Send className="w-5 h-5 -ml-0.5 mt-0.5" />
          </span>
        );
      case 'x':
        return (
          <span className="w-12 h-12 rounded-full bg-zinc-900 border border-white/15 flex items-center justify-center text-white font-bold text-lg shadow-md">
            𝕏
          </span>
        );
      case 'sms':
        return (
          <span className="w-12 h-12 rounded-full bg-[#1A73E8] flex items-center justify-center text-white shadow-md">
            <MessageCircle className="w-5 h-5" />
          </span>
        );
    }
  };

  const swipe = useSwipeDownSheet({
    enabled: inlineMobile,
    onClose,
  });

  const sheetBody = (
    <div
      ref={inlineMobile ? swipe.sheetRef : undefined}
      data-testid="yt-share-sheet"
      data-sheet-dragging={inlineMobile && swipe.isDragging ? 'true' : 'false'}
      role="dialog"
      aria-modal={!inlineMobile}
      aria-label={isVi ? 'Chia sẻ video' : 'Share video'}
      onClick={(e) => e.stopPropagation()}
      style={inlineMobile ? swipe.sheetStyle : undefined}
      className={
        inlineMobile
          ? 'w-full bg-[#141416] border-t border-white/[0.1] rounded-t-xl -mt-px yt-sheet-rise shadow-2xl flex flex-col overflow-hidden'
          : 'w-full sm:max-w-md max-h-[85vh] bg-[#141416] border border-white/[0.1] rounded-2xl yt-soft-enter shadow-2xl flex flex-col overflow-hidden'
      }
    >
      {/* Top Drag Handle Pill (Mobile — Swipe Down to Close) */}
      {inlineMobile && (
        <SheetDragHandleBar
          dragHandleProps={swipe.dragHandleProps}
          isDragging={swipe.isDragging}
          testId="yt-share-drag-handle"
          className="pt-2.5 pb-1"
          barClassName="w-10 h-1 rounded-full bg-white/35"
        />
      )}

      {/* Header: Chia sẻ + Live Timestamp Toggle (51:28 [switch]) + Close */}
      <div
        {...(inlineMobile ? swipe.dragHeaderProps : {})}
        className={`px-4 sm:px-5 pt-1.5 sm:pt-4 pb-3 flex items-center justify-between gap-3 border-b border-white/[0.08] shrink-0 ${
          inlineMobile ? 'touch-none select-none' : ''
        }`}
      >
        <h2 className="text-lg font-bold text-white tracking-tight">
          {isVi ? 'Chia sẻ' : 'Share'}
        </h2>

        <div className="flex items-center gap-3">
          {!isLive && (
            <label
              data-testid="yt-share-timestamp-toggle"
              className="flex items-center gap-2 cursor-pointer select-none"
            >
              <span className="text-sm font-mono font-semibold text-zinc-200 tabular-nums">
                {formatPlayerTimecode(safeSec)}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={includeTimestamp}
                aria-label={
                  isVi
                    ? `Bắt đầu chia sẻ từ ${formatPlayerTimecode(safeSec)}`
                    : `Start at ${formatPlayerTimecode(safeSec)}`
                }
                onClick={() => setIncludeTimestamp((v) => !v)}
                className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                  includeTimestamp ? 'bg-red-600' : 'bg-zinc-700'
                }`}
              >
                <span
                  className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    includeTimestamp ? 'left-[22px]' : 'left-0.5'
                  }`}
                />
              </button>
            </label>
          )}

          <button
            type="button"
            data-testid="yt-close-share-sheet-btn"
            onClick={onClose}
            aria-label={isVi ? 'Đóng bảng chia sẻ' : 'Close share sheet'}
            className="w-8 h-8 rounded-full hover:bg-white/10 text-zinc-300 hover:text-white flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Scrollable Share Content */}
      <div className="overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
        {/* Horizontal Social App Icons Row (Matches YouTube Share Sheet) */}
        <div className="flex items-start gap-4 overflow-x-auto no-scrollbar pb-1">
          {platforms.map((p) => (
            <a
              key={p.id}
              href={p.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-col items-center gap-1.5 w-16 shrink-0 group text-center"
            >
              <div className="group-hover:scale-105 transition-transform">
                {renderPlatformBadge(p.id)}
              </div>
              <span className="text-[11px] text-zinc-300 group-hover:text-white leading-tight line-clamp-2">
                {p.label}
              </span>
            </a>
          ))}
        </div>

        {/* Live Shareable Link Preview Bar */}
        <div className="flex items-center gap-2 p-2 pl-3 rounded-xl bg-zinc-900/90 border border-white/[0.08]">
          <Link2 className="w-4 h-4 text-zinc-400 shrink-0" />
          <input
            type="text"
            readOnly
            data-testid="yt-share-url-input"
            value={shareUrl}
            onFocus={(e) => e.currentTarget.select()}
            aria-label={isVi ? 'Liên kết chia sẻ video' : 'Video share URL'}
            className="flex-1 min-w-0 bg-transparent text-xs font-mono text-zinc-200 outline-none truncate"
          />
          <button
            type="button"
            data-testid="yt-share-copy-pill-btn"
            onClick={() => void handleCopyLink()}
            className="px-3 py-1.5 rounded-full bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-semibold transition cursor-pointer shrink-0"
          >
            {copiedUrl ? (isVi ? 'Đã chép' : 'Copied') : isVi ? 'Sao chép' : 'Copy'}
          </button>
        </div>

        {/* Authentic YouTube Vertical Action List */}
        <div className="border-t border-white/[0.08] pt-2 -mx-2 space-y-0.5">
          <button
            type="button"
            data-testid="yt-share-copy-row-btn"
            onClick={() => void handleCopyLink()}
            className="w-full px-3 py-3 rounded-xl hover:bg-white/[0.06] flex items-center gap-3.5 text-left transition cursor-pointer"
          >
            <span className="w-10 h-10 rounded-full bg-zinc-800/90 flex items-center justify-center text-zinc-100 shrink-0">
              {copiedUrl ? (
                <Check className="w-5 h-5 text-emerald-400" />
              ) : (
                <Copy className="w-5 h-5" />
              )}
            </span>
            <span className="text-sm font-medium text-white">
              {copiedUrl
                ? isVi
                  ? 'Đã sao chép liên kết'
                  : 'Link copied'
                : isVi
                ? 'Sao chép liên kết'
                : 'Copy link'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleNativeQuickShare()}
            className="w-full px-3 py-3 rounded-xl hover:bg-white/[0.06] flex items-center gap-3.5 text-left transition cursor-pointer"
          >
            <span className="w-10 h-10 rounded-full bg-zinc-800/90 flex items-center justify-center text-zinc-100 shrink-0">
              <Share2 className="w-5 h-5" />
            </span>
            <span className="text-sm font-medium text-white">
              {isVi ? 'Chia sẻ nhanh' : 'Quick share'}
            </span>
          </button>

          <button
            type="button"
            data-testid="yt-share-embed-toggle-btn"
            onClick={() => {
              setShowEmbedBox((v) => !v);
              setShowQrBox(false);
            }}
            className="w-full px-3 py-3 rounded-xl hover:bg-white/[0.06] flex items-center gap-3.5 text-left transition cursor-pointer"
          >
            <span className="w-10 h-10 rounded-full bg-zinc-800/90 flex items-center justify-center text-zinc-100 shrink-0">
              <Code2 className="w-5 h-5" />
            </span>
            <span className="text-sm font-medium text-white">
              {isVi ? 'Nhúng video (HTML Iframe)' : 'Embed video'}
            </span>
          </button>

          {showEmbedBox && (
            <div className="mx-3 mb-2 p-3 rounded-xl bg-zinc-950 border border-white/[0.08] space-y-2">
              <textarea
                readOnly
                rows={3}
                value={embedCode}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full bg-transparent text-[11px] font-mono text-zinc-300 outline-none resize-none"
              />
              <button
                type="button"
                onClick={() => void handleCopyEmbed()}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white transition cursor-pointer"
              >
                {copiedEmbed
                  ? isVi
                    ? 'Đã sao chép mã nhúng'
                    : 'Embed copied'
                  : isVi
                  ? 'Sao chép mã nhúng'
                  : 'Copy embed code'}
              </button>
            </div>
          )}

          <button
            type="button"
            data-testid="yt-share-qr-toggle-btn"
            onClick={() => {
              setShowQrBox((v) => !v);
              setShowEmbedBox(false);
            }}
            className="w-full px-3 py-3 rounded-xl hover:bg-white/[0.06] flex items-center gap-3.5 text-left transition cursor-pointer"
          >
            <span className="w-10 h-10 rounded-full bg-zinc-800/90 flex items-center justify-center text-zinc-100 shrink-0">
              <QrCode className="w-5 h-5" />
            </span>
            <span className="text-sm font-medium text-white">
              {isVi ? 'Mã QR mở nhanh trên điện thoại' : 'QR code for mobile'}
            </span>
          </button>

          {showQrBox && (
            <div className="mx-3 mb-2 p-4 rounded-xl bg-zinc-950 border border-white/[0.08] flex flex-col items-center gap-2.5 text-center">
              <div className="p-2.5 rounded-xl bg-white">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
                    shareUrl
                  )}`}
                  alt="QR Code"
                  className="w-36 h-36 block"
                />
              </div>
              <p className="text-xs text-zinc-400">
                {isVi
                  ? 'Quét mã bằng camera điện thoại để mở video tại đúng mốc thời gian'
                  : 'Scan with your phone camera to open this video'}
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              onToggleWatchLater();
              onClose();
            }}
            className="w-full px-3 py-3 rounded-xl hover:bg-white/[0.06] flex items-center gap-3.5 text-left transition cursor-pointer"
          >
            <span className="w-10 h-10 rounded-full bg-zinc-800/90 flex items-center justify-center text-zinc-100 shrink-0">
              <Clock className="w-5 h-5" />
            </span>
            <span className="text-sm font-medium text-white">
              {isInWatchLater
                ? isVi
                  ? 'Đã lưu trong Xem sau'
                  : 'Saved in Watch later'
                : isVi
                ? 'Lưu vào Xem sau'
                : 'Save to Watch later'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onDownloadMp3();
            }}
            className="w-full px-3 py-3 rounded-xl hover:bg-white/[0.06] flex items-center gap-3.5 text-left transition cursor-pointer"
          >
            <span className="w-10 h-10 rounded-full bg-zinc-800/90 flex items-center justify-center text-red-400 shrink-0">
              <Download className="w-5 h-5" />
            </span>
            <span className="text-sm font-medium text-white">
              {isVi ? 'Tải âm thanh MP3 / Video' : 'Download MP3 / Video'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );

  if (inlineMobile) {
    return sheetBody;
  }

  return (
    <div
      className="fixed inset-0 z-[95] bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      {sheetBody}
    </div>
  );
};
