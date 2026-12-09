import React, { useEffect } from 'react';
import {
  X,
  Signal,
  Wifi,
  Sparkles,
  PictureInPicture2,
  SunMedium,
  PlayCircle,
  ArrowLeft,
  Settings,
} from 'lucide-react';
import { Lang } from '../i18n';
import type {
  CellularCapResolution,
  DataSaverSettings,
  DetectedNetworkInfo,
  NetworkDetectionMode,
} from '../utils/networkDataSaver';
import { SwipeableBottomSheet, SheetDragHandleBar } from './SwipeableBottomSheet';

export interface YouTubeSettingsModalProps {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  dataSaverSettings: DataSaverSettings;
  detectedNetwork: DetectedNetworkInfo;
  onUpdateDataSaverSettings: (patch: Partial<DataSaverSettings>) => void;
  bitDepth32Enabled: boolean;
  onToggleBitDepth32: () => void;
  ambientModeEnabled: boolean;
  onToggleAmbientMode: () => void;
  autoplayNext: boolean;
  onToggleAutoplayNext: () => void;
  autoPipOnLeave: boolean;
  onToggleAutoPipOnLeave: () => void;
  hasActiveVideo: boolean;
  onTriggerSystemPip?: () => void;
  onReturnToOmniTool?: () => void;
}

/**
 * Clean, editorial Settings modal opened exclusively from the Gear icon inside Account ("Bạn").
 * Consolidates Playback, OS Picture-in-Picture, Ambient Mode, 4G/5G Data Saver, and 32-bit
 * in one calm, structured sheet so the main Watch & Account surfaces remain uncluttered.
 */
export const YouTubeSettingsModal: React.FC<YouTubeSettingsModalProps> = ({
  lang,
  open,
  onClose,
  dataSaverSettings,
  detectedNetwork,
  onUpdateDataSaverSettings,
  bitDepth32Enabled,
  onToggleBitDepth32,
  ambientModeEnabled,
  onToggleAmbientMode,
  autoplayNext,
  onToggleAutoplayNext,
  autoPipOnLeave,
  onToggleAutoPipOnLeave,
  hasActiveVideo,
  onTriggerSystemPip,
  onReturnToOmniTool,
}) => {
  const isVi = lang === 'vi';

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const renderSwitch = (
    checked: boolean,
    onClick: () => void,
    testId: string,
    label: string
  ) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-testid={testId}
      onClick={onClick}
      className={`w-10 h-[22px] rounded-full p-0.5 flex items-center transition-colors duration-200 shrink-0 cursor-pointer ${
        checked ? 'bg-white justify-end' : 'bg-zinc-700 justify-start'
      }`}
    >
      <span
        className={`w-[18px] h-[18px] rounded-full transition-colors duration-200 ${
          checked ? 'bg-[#0f0f0f]' : 'bg-zinc-300'
        }`}
      />
    </button>
  );

  return (
    <div
      data-testid="yt-settings-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isVi ? 'Cài đặt OmniTube' : 'OmniTube Settings'}
      onClick={onClose}
      className="fixed inset-0 z-[150] bg-black/75 flex items-end sm:items-center justify-center sm:p-4"
    >
      <SwipeableBottomSheet
        enabled={true}
        onClose={onClose}
        testId="yt-settings-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[460px] max-h-[88dvh] bg-[#141416] border-t sm:border border-white/[0.1] rounded-t-2xl sm:rounded-2xl yt-sheet-rise flex flex-col overflow-hidden"
      >
        {(swipe) => (
          <>
            {/* Mobile Grab Handle — Swipe Down to Close */}
            <SheetDragHandleBar
              dragHandleProps={swipe.dragHandleProps}
              isDragging={swipe.isDragging}
              testId="yt-settings-drag-handle"
              className="sm:hidden pt-2.5 pb-1"
              barClassName="w-10 h-1 rounded-full bg-white/35"
            />
            {/* Header */}
            <div className="px-4 sm:px-5 py-3 sm:py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <Settings className="w-4 h-4 text-zinc-300" strokeWidth={1.8} />
                <h2 className="text-[15px] font-semibold tracking-tight text-white">
                  {isVi ? 'Cài đặt' : 'Settings'}
                </h2>
              </div>
              <button
                type="button"
                data-testid="yt-settings-close-btn"
                onClick={onClose}
                aria-label={isVi ? 'Đóng cài đặt' : 'Close settings'}
                className="w-8 h-8 rounded-full hover:bg-white/[0.08] text-zinc-400 hover:text-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

        {/* Scrollable Settings Sections */}
        <div className="flex-1 overflow-y-auto divide-y divide-white/[0.07]">
          {/* SECTION 1: Playback, Ambient Mode & Floating PiP */}
          <div className="px-4 sm:px-5 py-4 space-y-4">
            <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-zinc-500">
              {isVi ? 'Phát lại & Hiển thị' : 'Playback & Display'}
            </div>

            {/* OS PiP on Leave */}
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[13.5px] font-medium text-white flex items-center gap-2">
                    <PictureInPicture2 className="w-4 h-4 text-zinc-400 shrink-0" strokeWidth={1.75} />
                    <span>
                      {isVi ? 'Hình trong hình (PiP) khi thoát web' : 'Picture-in-Picture on leave'}
                    </span>
                  </div>
                  <p className="text-[12px] text-zinc-400 leading-relaxed pl-6">
                    {isVi
                      ? 'Hỗ trợ giữ cửa sổ video nổi nhỏ khi ra màn hình chính hoặc chuyển ứng dụng (trên trình duyệt hỗ trợ PiP).'
                      : 'Keep a floating mini video window when switching apps or returning to the home screen (on supported browsers).'}
                  </p>
                </div>
                {renderSwitch(
                  autoPipOnLeave,
                  onToggleAutoPipOnLeave,
                  'yt-settings-auto-pip-toggle',
                  isVi ? 'Bật Hình trong hình khi thoát web' : 'Toggle Picture-in-Picture on leave'
                )}
              </div>

              {hasActiveVideo && onTriggerSystemPip && (
                <div className="pl-6">
                  <button
                    type="button"
                    data-testid="yt-settings-open-pip-now-btn"
                    onClick={() => {
                      onTriggerSystemPip();
                      onClose();
                    }}
                    className="h-8 px-3 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-medium text-zinc-100 inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <PictureInPicture2 className="w-3.5 h-3.5" />
                    <span>{isVi ? 'Mở cửa sổ nổi ngay' : 'Open floating PiP now'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Ambient Mode */}
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="text-[13.5px] font-medium text-white flex items-center gap-2">
                  <SunMedium className="w-4 h-4 text-zinc-400 shrink-0" strokeWidth={1.75} />
                  <span>{isVi ? 'Chế độ môi trường xung quanh' : 'Ambient mode'}</span>
                </div>
                <p className="text-[12px] text-zinc-400 pl-6">
                  {isVi
                    ? 'Phản chiếu ánh sáng dịu theo màu video lên thanh trên.'
                    : 'Subtly reflects video colors onto the top bar.'}
                </p>
              </div>
              {renderSwitch(
                ambientModeEnabled,
                onToggleAmbientMode,
                'yt-settings-ambient-toggle',
                isVi ? 'Chế độ môi trường xung quanh' : 'Ambient mode'
              )}
            </div>

            {/* Autoplay Next */}
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium text-white flex items-center gap-2">
                  <PlayCircle className="w-4 h-4 text-zinc-400 shrink-0" strokeWidth={1.75} />
                  <span>{isVi ? 'Tự động phát tiếp theo' : 'Autoplay next video'}</span>
                </div>
              </div>
              {renderSwitch(
                autoplayNext,
                onToggleAutoplayNext,
                'yt-settings-autoplay-toggle',
                isVi ? 'Tự động phát tiếp theo' : 'Autoplay next'
              )}
            </div>
          </div>

          {/* SECTION 2: 4G/5G Data Saver & Video Quality */}
          <div className="px-4 sm:px-5 py-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-zinc-500">
                {isVi ? 'Dữ liệu di động & Hình ảnh' : 'Cellular Data & Visuals'}
              </span>
              <span
                data-testid="yt-network-status-pill"
                className="inline-flex items-center gap-1.5 text-[11px] font-mono text-zinc-400"
              >
                {detectedNetwork.effectiveProfile === 'cellular' ? (
                  <Signal className="w-3 h-3 text-zinc-300" />
                ) : (
                  <Wifi className="w-3 h-3 text-zinc-300" />
                )}
                <span>
                  {detectedNetwork.effectiveProfile === 'cellular'
                    ? dataSaverSettings.enabledOnCellular
                      ? `4G/5G · ${dataSaverSettings.cellularMaxQuality}p`
                      : '4G/5G · Max'
                    : isVi
                    ? 'Wi-Fi · Tối đa'
                    : 'Wi-Fi · Max'}
                </span>
              </span>
            </div>

            {/* 4G/5G Data Saver Switch */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="text-[13.5px] font-medium text-white flex items-center gap-2">
                  <Signal className="w-4 h-4 text-zinc-400 shrink-0" strokeWidth={1.75} />
                  <span>
                    {isVi ? 'Tiết kiệm dữ liệu khi dùng 4G / 5G' : 'Data Saver on 4G / 5G'}
                  </span>
                </div>
                <p className="text-[12px] text-zinc-400 leading-relaxed pl-6">
                  {isVi
                    ? 'Tự giới hạn độ phân giải trên 4G/5G; khi dùng Wi-Fi luôn phát chất lượng cao nhất.'
                    : 'Caps resolution on cellular data while streaming full quality on Wi-Fi.'}
                </p>
              </div>
              {renderSwitch(
                dataSaverSettings.enabledOnCellular,
                () =>
                  onUpdateDataSaverSettings({
                    enabledOnCellular: !dataSaverSettings.enabledOnCellular,
                  }),
                'yt-data-saver-toggle',
                isVi ? 'Tiết kiệm dữ liệu 4G/5G' : 'Data Saver on 4G/5G'
              )}
            </div>

            {/* Compact Network Mode & Cellular Cap Segmented Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pl-6">
              <div className="space-y-1.5">
                <div className="text-[11px] text-zinc-400">
                  {isVi ? 'Nhận diện mạng' : 'Network mode'}
                </div>
                <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.07]">
                  {(
                    [
                      { id: 'auto', labelVi: 'Tự động', labelEn: 'Auto' },
                      { id: 'wifi', labelVi: 'Wi-Fi', labelEn: 'Wi-Fi' },
                      { id: 'cellular', labelVi: '4G/5G', labelEn: '4G/5G' },
                    ] as { id: NetworkDetectionMode; labelVi: string; labelEn: string }[]
                  ).map((opt) => {
                    const active = dataSaverSettings.networkOverride === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`yt-network-mode-${opt.id}`}
                        onClick={() => onUpdateDataSaverSettings({ networkOverride: opt.id })}
                        className={`h-7 rounded-md text-[11px] font-medium transition cursor-pointer ${
                          active
                            ? 'bg-white text-[#0f0f0f] font-semibold'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {isVi ? opt.labelVi : opt.labelEn}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] text-zinc-400">
                  {isVi ? 'Giới hạn 4G / 5G' : '4G / 5G cap'}
                </div>
                <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.07]">
                  {(
                    [
                      { id: '360', label: '360p' },
                      { id: '480', label: '480p' },
                      { id: '720', label: '720p' },
                    ] as { id: CellularCapResolution; label: string }[]
                  ).map((cap) => {
                    const active = dataSaverSettings.cellularMaxQuality === cap.id;
                    return (
                      <button
                        key={cap.id}
                        type="button"
                        disabled={!dataSaverSettings.enabledOnCellular}
                        data-testid={`yt-cellular-cap-${cap.id}`}
                        onClick={() =>
                          onUpdateDataSaverSettings({ cellularMaxQuality: cap.id })
                        }
                        className={`h-7 rounded-md text-[11px] font-mono font-medium transition cursor-pointer disabled:opacity-35 ${
                          active
                            ? 'bg-white text-[#0f0f0f] font-semibold'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {cap.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 32-bit Deep Color Toggle */}
            <div className="flex items-start justify-between gap-3 pt-1">
              <div className="min-w-0 space-y-0.5">
                <div className="text-[13.5px] font-medium text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-zinc-400 shrink-0" strokeWidth={1.75} />
                  <span>{isVi ? 'Màu sâu 32-bit Deep Color' : '32-bit Deep Color'}</span>
                </div>
                <p className="text-[12px] text-zinc-400 pl-6">
                  {isVi
                    ? 'Tăng nhẹ độ tương phản và dải màu khi phát video.'
                    : 'Subtle contrast and color-depth enhancement during playback.'}
                </p>
              </div>
              {renderSwitch(
                bitDepth32Enabled,
                onToggleBitDepth32,
                'yt-account-32bit-toggle',
                isVi ? 'Màu sâu 32-bit Deep Color' : '32-bit Deep Color'
              )}
            </div>
          </div>
        </div>

        {/* Pinned Footer: Workspace Switch (Never half-clipped on mobile) */}
        {onReturnToOmniTool && (
          <div className="px-4 sm:px-5 py-2.5 pb-[calc(10px+env(safe-area-inset-bottom,0px))] border-t border-white/[0.08] bg-[#111114] shrink-0">
            <button
              type="button"
              data-testid="yt-return-omnitool-btn"
              onClick={() => {
                onClose();
                onReturnToOmniTool();
              }}
              className="w-full py-2 px-2.5 -mx-2.5 rounded-lg hover:bg-white/[0.05] flex items-center justify-between gap-3 text-left transition cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ArrowLeft className="w-4 h-4 text-zinc-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-zinc-100">
                    {isVi ? 'Quay lại bộ công cụ OmniTool' : 'Return to OmniTool Suite'}
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    {isVi ? 'Tải MP3, PDF, nén ảnh & các công cụ khác' : 'MP3 Studio, PDF, image & utility tools'}
                  </div>
                </div>
              </div>
            </button>
          </div>
        )}
          </>
        )}
      </SwipeableBottomSheet>
    </div>
  );
};
