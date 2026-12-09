import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { Lang } from '../i18n';
import { YOUTUBE_SHORTCUT_GROUPS } from '../utils/youtubeKeyboardShortcuts';

export interface YouTubeShortcutsModalProps {
  lang: Lang;
  onClose: () => void;
}

export const YouTubeShortcutsModal: React.FC<YouTubeShortcutsModalProps> = ({ lang, onClose }) => {
  const isVi = lang === 'vi';
  return (
    <div
      data-testid="yt-shortcuts-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isVi ? 'Phím tắt bàn phím' : 'Keyboard shortcuts'}
      onClick={onClose}
      className="fixed inset-0 z-[150] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        data-testid="yt-shortcuts-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[85vh] rounded-2xl bg-[#18181b] border border-white/[0.1] shadow-2xl overflow-hidden flex flex-col yt-soft-enter"
      >
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-white/[0.08] flex items-center justify-center text-white">
              <Keyboard className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-white leading-tight">
                {isVi ? 'Phím tắt bàn phím chuẩn YouTube' : 'YouTube Keyboard Shortcuts'}
              </h2>
              <p className="text-xs text-zinc-400">
                {isVi ? 'Nhấn ? bất kỳ lúc nào để mở hoặc đóng bảng này' : 'Press ? anytime to toggle this panel'}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="yt-close-shortcuts-modal-btn"
            onClick={onClose}
            aria-label={isVi ? 'Đóng bảng phím tắt' : 'Close keyboard shortcuts'}
            className="w-8 h-8 rounded-full hover:bg-white/[0.1] text-zinc-300 hover:text-white flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-6">
          {YOUTUBE_SHORTCUT_GROUPS.map((group) => (
            <div key={group.titleEn} className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                {isVi ? group.titleVi : group.titleEn}
              </h3>
              <div className="divide-y divide-white/[0.06]">
                {group.items.map((item) => (
                  <div
                    key={item.labelEn}
                    className="py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="text-zinc-200">{isVi ? item.labelVi : item.labelEn}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k, idx) => (
                        <React.Fragment key={k}>
                          {idx > 0 && <span className="text-zinc-500 text-[10px]">/</span>}
                          <kbd className="min-w-[24px] px-1.5 py-0.5 rounded-md bg-white/[0.08] border border-white/[0.14] text-white font-mono text-[11px] font-semibold text-center">
                            {k}
                          </kbd>
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
