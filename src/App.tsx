/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Sun,
  Moon,
  SlidersHorizontal,
  Heart,
  CheckCircle2,
  Film,
} from 'lucide-react';
import { Lang, LANGUAGES } from './i18n';
import { playBeep, ensureAudio } from './utils/browser';
import { DonateModal } from './components/DonateModal';
import {
  SettingsDrawer,
  UiSettings,
  DEFAULT_UI_SETTINGS,
  FLAT_ACCENT_PRESETS,
  CANVAS_TONE_OPTIONS,
  getContrastingFg,
  hexToRgba,
} from './components/SettingsDrawer';
import { YouTubeTikTokDownloaderTool } from './components/MediaDownloaderTool';

export default function App() {
  const [lang, setLang] = useState<Lang>(() => {
    try {
      const saved = localStorage.getItem('omni_lang');
      return LANGUAGES.find((language) => language.code === saved)?.code ?? 'vi';
    } catch {
      return 'vi';
    }
  });

  const [dark, setDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('omni_theme') !== 'light';
    } catch {
      return true;
    }
  });

  const [soundOn, setSoundOn] = useState<boolean>(() => {
    try {
      return localStorage.getItem('omni_sound') !== '0';
    } catch {
      return true;
    }
  });

  const [uiSettings, setUiSettings] = useState<UiSettings>(() => {
    try {
      const raw = localStorage.getItem('omni_ui_settings_v1');
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const candidate = { ...DEFAULT_UI_SETTINGS, ...parsed };
          const valid =
            (candidate.surfaceMode === 'flat' || candidate.surfaceMode === 'glass') &&
            typeof candidate.glassBlur === 'number' &&
            Number.isFinite(candidate.glassBlur) &&
            typeof candidate.glassOpacity === 'number' &&
            Number.isFinite(candidate.glassOpacity) &&
            ['pure-white', 'soft-slate', 'flat-carbon', 'midnight-navy'].includes(candidate.canvasPreset) &&
            typeof candidate.showGrid === 'boolean' &&
            typeof candidate.accentId === 'string' &&
            typeof candidate.customAccentHex === 'string' &&
            ['sharp', 'balanced', 'rounded'].includes(candidate.borderRadius) &&
            ['compact', 'comfortable'].includes(candidate.density);
          if (valid) return candidate;
        }
        localStorage.removeItem('omni_ui_settings_v1');
      }
    } catch {
      try {
        localStorage.removeItem('omni_ui_settings_v1');
      } catch {
        // Storage may be unavailable in the WebView.
      }
    }
    return DEFAULT_UI_SETTINGS;
  });

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [donateOpen, setDonateOpen] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const updateUiSettings = useCallback((partial: Partial<UiSettings>) => {
    setUiSettings((prev) => {
      const next = { ...prev, ...partial };
      try {
        localStorage.setItem('omni_ui_settings_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const resetUiSettings = useCallback(() => {
    setDark(true);
    setUiSettings(DEFAULT_UI_SETTINGS);
    try {
      localStorage.setItem('omni_ui_settings_v1', JSON.stringify(DEFAULT_UI_SETTINGS));
    } catch {
      // ignore
    }
  }, []);

  const showToast = useCallback(
    (msg: string, ms = 2200) => {
      setToast(msg);
      playBeep(soundOn, 620, 0.04);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToast(null), ms);
    },
    [soundOn]
  );

  // Sync dark mode class on documentElement
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem('omni_theme', dark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [dark]);

  // Sync language preference
  useEffect(() => {
    try {
      localStorage.setItem('omni_lang', lang);
    } catch {
      // ignore
    }
  }, [lang]);

  // Sync UI settings & CSS custom properties
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.surface = uiSettings.surfaceMode;
    root.dataset.density = uiSettings.density;
    root.dataset.grid = uiSettings.showGrid ? 'true' : 'false';

    const matchingTone =
      CANVAS_TONE_OPTIONS.find((t) => t.id === uiSettings.canvasPreset && t.isDark === dark) ||
      CANVAS_TONE_OPTIONS.find((t) => t.isDark === dark) ||
      CANVAS_TONE_OPTIONS[0];

    root.style.setProperty('--omni-canvas-bg', matchingTone.canvasBg);
    root.style.setProperty('--omni-panel-bg', matchingTone.panelBg);
    root.style.setProperty('--omni-card-bg', matchingTone.cardBg);
    root.style.setProperty('--omni-subcard-bg', matchingTone.subcardBg);
    root.style.setProperty('--omni-border-color', matchingTone.borderHex);
    root.style.setProperty('--omni-panel-rgb', matchingTone.panelRgb);
    root.style.setProperty('--omni-card-rgb', matchingTone.cardRgb);

    if (uiSettings.accentId === 'custom') {
      const validHex = /^#[0-9A-Fa-f]{6}$/.test(uiSettings.customAccentHex)
        ? uiSettings.customAccentHex
        : '#3b82f6';
      const fg = getContrastingFg(validHex);
      root.style.setProperty('--omni-accent-solid', validHex);
      root.style.setProperty('--omni-accent-bg', validHex);
      root.style.setProperty('--omni-accent-fg', fg);
      root.style.setProperty('--omni-accent-border', validHex);
      root.style.setProperty('--omni-accent-ring', hexToRgba(validHex, 0.24));
      root.style.setProperty('--omni-electric-blue', validHex);
    } else {
      const preset =
        FLAT_ACCENT_PRESETS.find((p) => p.id === uiSettings.accentId) || FLAT_ACCENT_PRESETS[0];
      const activeHex = dark ? preset.hexDark : preset.hex;
      const activeFg = dark ? preset.fgDark : preset.fg;
      const signalHex = preset.signalHex || (dark ? '#3b82f6' : '#2563eb');
      root.style.setProperty('--omni-accent-solid', activeHex);
      root.style.setProperty('--omni-accent-bg', activeHex);
      root.style.setProperty('--omni-accent-fg', activeFg);
      root.style.setProperty('--omni-accent-border', activeHex);
      root.style.setProperty('--omni-accent-ring', hexToRgba(signalHex, 0.24));
      root.style.setProperty('--omni-electric-blue', signalHex);
    }

    root.style.setProperty('--omni-glass-blur', `${uiSettings.glassBlur}px`);
    root.style.setProperty('--omni-glass-opacity', String(uiSettings.glassOpacity / 100));

    const radiusMap = {
      sharp: { panel: '8px', card: '6px', subcard: '5px' },
      balanced: { panel: '14px', card: '12px', subcard: '9px' },
      rounded: { panel: '20px', card: '16px', subcard: '12px' },
    }[uiSettings.borderRadius];

    root.style.setProperty('--omni-radius-panel', radiusMap.panel);
    root.style.setProperty('--omni-radius-card', radiusMap.card);
    root.style.setProperty('--omni-radius-subcard', radiusMap.subcard);
  }, [uiSettings, dark]);

  // Keyboard shortcuts (Ctrl+, for settings, Escape to close modals)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault();
        setSettingsOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSettingsOpen(false);
        setDonateOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleToggleTheme = () => {
    const nextDark = !dark;
    setDark(nextDark);
    const currentTone = CANVAS_TONE_OPTIONS.find((tone) => tone.id === uiSettings.canvasPreset);
    if (!currentTone || currentTone.isDark !== nextDark) {
      updateUiSettings({
        canvasPreset: nextDark ? 'flat-carbon' : 'soft-slate',
      });
    }
    playBeep(soundOn, 520, 0.03);
  };

  const isVi = lang === 'vi';

  return (
    <div
      onPointerDown={() => ensureAudio()}
      className="min-h-screen flex flex-col omni-bg-canvas text-zinc-900 dark:text-zinc-100 antialiased selection:bg-blue-600 selection:text-white"
    >
      {/* Minimal Focused Top Header */}
      <header className="sticky top-0 z-40 omni-glass-nav border-b pt-[env(safe-area-inset-top,0px)]">
        <div className="max-w-[1320px] mx-auto flex items-center justify-between gap-3 px-3 sm:px-6 h-13">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 flex items-center justify-center shrink-0">
              <Film className="w-4 h-4" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-bold tracking-tight text-zinc-950 dark:text-white font-display truncate">
                {isVi ? 'Tải Video YouTube & Nhạc TikTok' : 'YouTube & TikTok Media Studio'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="Toggle Light/Dark theme"
              title={dark ? (isVi ? 'Chuyển nền sáng' : 'Switch to Light') : isVi ? 'Chuyển nền tối' : 'Switch to Dark'}
              className="w-8 h-8 rounded-md omni-btn-secondary flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition cursor-pointer shrink-0"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setDonateOpen(true)}
              aria-label={isVi ? 'Ủng hộ nhà phát triển' : 'Support developer'}
              title={isVi ? 'Ủng hộ nhà phát triển' : 'Support developer'}
              className="px-2.5 h-8 rounded-md omni-btn-secondary flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition cursor-pointer shrink-0"
            >
              <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500/20" />
              <span className="hidden sm:inline">{isVi ? 'Ủng hộ' : 'Support'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label={isVi ? 'Cài đặt giao diện (Ctrl+,)' : 'Appearance settings (Ctrl+,)'}
              title={isVi ? 'Cài đặt giao diện (Ctrl+,)' : 'Appearance settings (Ctrl+,)'}
              className="px-2.5 h-8 rounded-md omni-btn-secondary flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition cursor-pointer shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isVi ? 'Cài đặt' : 'Settings'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Dedicated YouTube / TikTok & OmniTube / Omni Music Workspace */}
      <main className="flex-1 max-w-[1320px] w-full mx-auto px-2 sm:px-6 pt-3 sm:pt-6 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
        <section
          aria-label="YouTube & TikTok Media Workspace"
          className="min-w-0 omni-panel px-3 py-3.5 sm:p-6 overflow-x-hidden omni-view-enter"
        >
          <div className="pb-3 sm:pb-4 mb-4 sm:mb-5 border-b border-zinc-200/80 dark:border-zinc-800/80">
            <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-zinc-950 dark:text-white font-display">
              {isVi ? 'Tải Nhạc & Video YouTube / TikTok' : 'YouTube & TikTok Video & MP3 Downloader'}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
              {isVi
                ? 'Dán link YouTube hoặc TikTok để tải nhạc MP3 (320kbps/128kbps), âm thanh M4A, video MP4 không logo HD, xem OmniTube PRO và nghe nhạc Hi-Fi trên Omni Music.'
                : 'Paste a YouTube or TikTok link to download 320kbps MP3, M4A audio, watermark-free HD MP4 video, watch OmniTube PRO, and stream Hi-Fi on Omni Music.'}
            </p>
          </div>

          <YouTubeTikTokDownloaderTool lang={lang} soundOn={soundOn} showToast={showToast} />
        </section>
      </main>

      {/* Settings Drawer */}
      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        lang={lang}
        setLang={setLang}
        dark={dark}
        setDark={setDark}
        soundOn={soundOn}
        setSoundOn={(next) => {
          setSoundOn(next);
          try {
            localStorage.setItem('omni_sound', next ? '1' : '0');
          } catch {
            // ignore
          }
        }}
        settings={uiSettings}
        onUpdateSettings={updateUiSettings}
        onResetSettings={resetUiSettings}
      />

      {/* Donate Support Modal */}
      <DonateModal
        open={donateOpen}
        onClose={() => setDonateOpen(false)}
        lang={lang}
        showToast={showToast}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom,0px))] right-5 z-[300] px-3.5 py-2.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-xs font-medium shadow-xl border border-white/10 dark:border-zinc-200 flex items-center gap-2"
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
