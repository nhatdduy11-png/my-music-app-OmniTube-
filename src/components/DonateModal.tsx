import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Copy, Check, Download } from 'lucide-react';
import { Lang } from '../i18n';
import { copyToClipboard } from '../utils/browser';

export const DEV_SUPPORT_INFO = {
  bankName: 'Vietcombank',
  bankCode: 'VCB · VietQR Napas 247',
  accountName: 'NGUYEN NHAT DUY',
  accountNo: '9977362643',
  qrCroppedPath: './assets/aistudio/vietcombank_qr_cropped.jpg',
  qrImagePath:
    './assets/aistudio/Vietcombank_Vietcombank_6239c1b1-80b7-4d89-ab6f-438cf1a44728_399aa7ad.jpg',
};

interface DonateModalProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  showToast: (msg: string) => void;
}

export const DonateModal: React.FC<DonateModalProps> = ({
  open,
  onClose,
  lang,
  showToast,
}) => {
  const [copiedStk, setCopiedStk] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const handleCopyStk = () => {
    void copyToClipboard(DEV_SUPPORT_INFO.accountNo).then((ok) => {
      if (!ok) return;
      setCopiedStk(true);
      showToast(
        lang === 'vi'
          ? `Đã sao chép STK Vietcombank: ${DEV_SUPPORT_INFO.accountNo}`
          : `Copied Vietcombank Account: ${DEV_SUPPORT_INFO.accountNo}`
      );
      setTimeout(() => {
        setCopiedStk(false);
      }, 1800);
    });
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'vi' ? 'Ủng hộ Nhà phát triển' : 'Developer Support'}
      className="fixed inset-0 z-[100] h-[100dvh] w-screen bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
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
            onClick={onClose}
            className="p-1.5 rounded-lg omni-btn-secondary cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Centered White VietQR Square + VietQR / napas 247 Logos */}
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
            onClick={handleCopyStk}
            className="px-2.5 py-1.5 rounded-lg omni-btn-primary text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
          >
            {copiedStk ? (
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
            onClick={onClose}
            className="flex-1 py-2 px-3 rounded-xl omni-btn-primary text-[11px] font-bold flex items-center justify-center cursor-pointer"
          >
            <span>{lang === 'vi' ? 'Đóng' : 'Close'}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
