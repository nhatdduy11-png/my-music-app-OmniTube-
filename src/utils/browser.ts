/**
 * Browser & Audio helper utilities
 */

let audioCtx: AudioContext | null = null;
let audioSuspendTimer: ReturnType<typeof setTimeout> | null = null;

export function ensureAudio() {
  try {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!audioCtx && AudioContextClass) {
      audioCtx = new AudioContextClass({ latencyHint: 'playback' });
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
  } catch {
    // ignore audio block
  }
}

export function playBeep(soundOn: boolean, freq = 520, duration = 0.04, force = false) {
  if (!soundOn && !force) return;
  try {
    ensureAudio();
    if (!audioCtx) return;
    if (audioSuspendTimer !== null) {
      clearTimeout(audioSuspendTimer);
      audioSuspendTimer = null;
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(force ? 0.14 : 0.035, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
    // Suspend idle UI-sound AudioContext after playback so mobile OS keeps deep playback audio buffers
    audioSuspendTimer = setTimeout(() => {
      audioSuspendTimer = null;
      if (audioCtx && audioCtx.state === 'running') {
        void audioCtx.suspend().catch(() => {});
      }
    }, Math.max(400, Math.ceil(duration * 1000) + 250));
  } catch {
    // ignore
  }
}

export function ringAlarmSound() {
  [0, 350, 700].forEach((t) => setTimeout(() => playBeep(true, 880, 0.25, true), t));
  try {
    if (navigator.vibrate) navigator.vibrate([200, 100, 200, 100, 300]);
  } catch {
    // ignore
  }
}

export async function copyToClipboard(txt: string): Promise<boolean> {
  if (!txt) return false;
  try {
    await navigator.clipboard.writeText(txt);
    return true;
  } catch {
    try {
      const el = document.createElement('textarea');
      el.value = txt;
      el.style.cssText = 'position:fixed;opacity:0;top:0';
      document.body.appendChild(el);
      el.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(el);
      return ok;
    } catch {
      return false;
    }
  }
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function randInt(max: number): number {
  const lim = Math.floor(0xffffffff / max) * max;
  const a = new Uint32Array(1);
  do {
    crypto.getRandomValues(a);
  } while (a[0] >= lim);
  return a[0] % max;
}

export function loadImg(file: File): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => {
      URL.revokeObjectURL(url);
      rej(new Error('Failed to load image: ' + file.name));
    };
    img.src = url;
  });
}

const canvasToBlob = (cvs: HTMLCanvasElement, type: string, q: number): Promise<Blob | null> =>
  new Promise((res) => cvs.toBlob(res, type, q));

export function canvasToBmpBlob(cvs: HTMLCanvasElement): Blob {
  const w = cvs.width;
  const h = cvs.height;
  const ctx = cvs.getContext('2d');
  if (!ctx) return new Blob([], { type: 'image/bmp' });
  const data = ctx.getImageData(0, 0, w, h).data;
  const rowSize = Math.ceil((w * 3) / 4) * 4;
  const size = 54 + rowSize * h;
  const buf = new ArrayBuffer(size);
  const v = new DataView(buf);
  v.setUint8(0, 0x42);
  v.setUint8(1, 0x4d);
  v.setUint32(2, size, true);
  v.setUint32(10, 54, true);
  v.setUint32(14, 40, true);
  v.setInt32(18, w, true);
  v.setInt32(22, h, true);
  v.setUint16(26, 1, true);
  v.setUint16(28, 24, true);
  v.setUint32(34, rowSize * h, true);
  v.setUint32(38, 2835, true);
  v.setUint32(42, 2835, true);
  let off = 54;
  for (let y = h - 1; y >= 0; y--) {
    let p = off;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = data[i + 3] / 255;
      v.setUint8(p++, Math.round(data[i + 2] * a + 255 * (1 - a)));
      v.setUint8(p++, Math.round(data[i + 1] * a + 255 * (1 - a)));
      v.setUint8(p++, Math.round(data[i] * a + 255 * (1 - a)));
    }
    off += rowSize;
  }
  return new Blob([buf], { type: 'image/bmp' });
}

export async function encodeImage(
  src: HTMLImageElement,
  w: number,
  h: number,
  fmt: 'png' | 'jpeg' | 'webp' | 'bmp',
  q = 0.92
): Promise<Blob | null> {
  const cvs = document.createElement('canvas');
  cvs.width = w;
  cvs.height = h;
  const ctx = cvs.getContext('2d');
  if (!ctx) return null;
  if (fmt === 'jpeg' || fmt === 'bmp') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(src, 0, 0, w, h);
  if (fmt === 'bmp') return canvasToBmpBlob(cvs);
  return await canvasToBlob(cvs, 'image/' + fmt, q);
}

export function extOfBlob(blob: Blob): string {
  return (
    {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/bmp': 'bmp',
    }[blob.type] || 'png'
  );
}

export function extractPalette(img: HTMLImageElement, count = 6): [number, number, number][] {
  const max = 80;
  const sc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * sc));
  const h = Math.max(1, Math.round(img.naturalHeight * sc));
  const cvs = document.createElement('canvas');
  cvs.width = w;
  cvs.height = h;
  const ctx = cvs.getContext('2d');
  if (!ctx) return [];
  ctx.drawImage(img, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 125) continue;
    const key = ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4);
    const b = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
    b.n++;
    b.r += d[i];
    b.g += d[i + 1];
    b.b += d[i + 2];
    buckets.set(key, b);
  }
  const sorted = [...buckets.values()]
    .sort((a, b) => b.n - a.n)
    .map((b) => [Math.round(b.r / b.n), Math.round(b.g / b.n), Math.round(b.b / b.n)] as [number, number, number]);
  const picked: [number, number, number][] = [];
  for (const col of sorted) {
    if (picked.every((p) => Math.hypot(p[0] - col[0], p[1] - col[1], p[2] - col[2]) > 45)) {
      picked.push(col);
    }
    if (picked.length >= count) break;
  }
  return picked;
}

export function parseCssColor(str: string): [number, number, number] | null {
  const el = document.createElement('div');
  el.style.color = str;
  if (!el.style.color) return null;
  document.body.appendChild(el);
  const col = getComputedStyle(el).color;
  el.remove();
  const m = col.match(/[\d.]+/g);
  return m ? [+m[0], +m[1], +m[2]] : null;
}
