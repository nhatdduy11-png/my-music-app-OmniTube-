/**
 * Pure & browser-safe Picture-in-Picture (PiP) capability detection and preference storage.
 * Supports:
 * - Document Picture-in-Picture API (Chromium / Brave OS-level floating window)
 * - Media Session `enterpictureinpicture` auto-PiP when switching tabs or leaving the browser
 * - Standard HTMLVideoElement Picture-in-Picture fallback
 */

export const AUTO_PIP_STORAGE_KEY = 'omnitube_auto_pip_on_leave_v1';

export interface DocumentPictureInPictureLike {
  window?: Window | null;
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
}

export interface PictureInPictureCapabilities {
  documentPiP: boolean;
  videoPiP: boolean;
  mediaSession: boolean;
}

export function detectPictureInPictureCapabilities(
  win?: Partial<Window & { documentPictureInPicture?: DocumentPictureInPictureLike }> | null,
  doc?: Partial<Document> | null,
  nav?: Partial<Navigator> | null
): PictureInPictureCapabilities {
  const w =
    win !== undefined
      ? win
      : typeof window !== 'undefined'
      ? (window as unknown as Window & { documentPictureInPicture?: DocumentPictureInPictureLike })
      : null;
  const d = doc !== undefined ? doc : typeof document !== 'undefined' ? document : null;
  const n = nav !== undefined ? nav : typeof navigator !== 'undefined' ? navigator : null;

  const documentPiP = Boolean(
    w?.documentPictureInPicture && typeof w.documentPictureInPicture.requestWindow === 'function'
  );
  const videoPiP = Boolean(d && 'pictureInPictureEnabled' in d && d.pictureInPictureEnabled);
  const mediaSession = Boolean(n && 'mediaSession' in n && n.mediaSession);

  return { documentPiP, videoPiP, mediaSession };
}

export function loadAutoPipOnLeaveSetting(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(AUTO_PIP_STORAGE_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function saveAutoPipOnLeaveSetting(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUTO_PIP_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage quota / private mode failures
  }
}

/**
 * Computes optimal 16:9 Document PiP window dimensions for desktop & mobile screens.
 */
export function computeSystemPipWindowSize(screenWidth = 1280): { width: number; height: number } {
  const safeW = Number.isFinite(screenWidth) && screenWidth > 0 ? screenWidth : 1280;
  const width = safeW < 640 ? 280 : 384;
  const height = Math.round((width * 9) / 16);
  return { width, height };
}

/**
 * Opens an OS-level Document Picture-in-Picture floating window containing the active YouTube video
 * when supported by the browser (Chromium / Brave / Edge). Returns the opened Window or null.
 */
export async function openSystemDocumentPipWindow(params: {
  videoId: string;
  title: string;
  startSeconds?: number;
  isLive?: boolean;
  onClose?: () => void;
}): Promise<Window | null> {
  if (typeof window === 'undefined') return null;
  const dpip = (
    window as unknown as { documentPictureInPicture?: DocumentPictureInPictureLike }
  ).documentPictureInPicture;
  if (!dpip || typeof dpip.requestWindow !== 'function') return null;

  try {
    // Close any previous PiP window cleanly before opening a new one
    if (dpip.window && !dpip.window.closed) {
      dpip.window.close();
    }
    const size = computeSystemPipWindowSize(window.innerWidth);
    const pipWin = await dpip.requestWindow({ width: size.width, height: size.height });

    const doc = pipWin.document;
    doc.title = params.title || 'OmniTube';
    doc.documentElement.style.cssText = 'margin:0;padding:0;width:100%;height:100%;background:#000;overflow:hidden;';
    doc.body.style.cssText = 'margin:0;padding:0;width:100%;height:100%;background:#000;overflow:hidden;';

    const startParam =
      !params.isLive && params.startSeconds && params.startSeconds > 2
        ? `&start=${Math.floor(params.startSeconds)}`
        : '';
    const iframe = doc.createElement('iframe');
    iframe.src = `https://www.youtube.com/embed/${encodeURIComponent(
      params.videoId
    )}?autoplay=1&controls=1&playsinline=1&rel=0&modestbranding=1${startParam}`;
    iframe.title = params.title || 'OmniTube PiP';
    iframe.allow =
      'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
    iframe.style.cssText = 'width:100%;height:100%;border:0;display:block;background:#000;';
    doc.body.appendChild(iframe);

    if (params.onClose) {
      pipWin.addEventListener('pagehide', params.onClose, { once: true });
    }
    return pipWin;
  } catch {
    return null;
  }
}
