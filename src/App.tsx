/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Lang, LANGUAGES } from './i18n';
import { ensureAudio, playBeep } from './utils/browser';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { YouTubeHiFiWatchTab } from './components/YouTubeHiFiWatchTab';

export default function App() {
  const [lang] = useState<Lang>(() => {
    try {
      const saved = localStorage.getItem('omni_lang');
      return LANGUAGES.find((language) => language.code === saved)?.code ?? 'vi';
    } catch {
      return 'vi';
    }
  });
  const [soundOn] = useState(() => {
    try {
      return localStorage.getItem('omni_sound') !== '0';
    } catch {
      return true;
    }
  });
  const [dark] = useState(() => {
    try {
      return localStorage.getItem('omni_theme') !== 'light';
    } catch {
      return true;
    }
  });
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (message: string, durationMs = 2200) => {
      setToast(message);
      playBeep(soundOn, 620, 0.04);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToast(null), durationMs);
    },
    [soundOn]
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem('omni_theme', dark ? 'dark' : 'light');
    } catch {
      // Storage may be unavailable in the WebView.
    }
  }, [dark]);

  useEffect(() => {
    try {
      localStorage.setItem('omni_lang', lang);
    } catch {
      // Storage may be unavailable in the WebView.
    }
  }, [lang]);

  useEffect(
    () => () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    },
    []
  );

  return (
    <div onPointerDown={() => ensureAudio()}>
      <AppErrorBoundary>
        <YouTubeHiFiWatchTab
          lang={lang}
          soundOn={soundOn}
          showToast={showToast}
          musicOnly
          media={null}
          loading={false}
          searchResults={[]}
          searchLoading={false}
          onSelectVideoUrl={() => undefined}
          onSearchKeyword={() => undefined}
          onSwitchToDownloadMp3={() => undefined}
          onCloseTab={() => undefined}
        />
      </AppErrorBoundary>
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom,0px))] right-5 z-[300] rounded-lg border border-white/10 bg-zinc-900 px-3.5 py-2.5 text-xs font-medium text-white shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
