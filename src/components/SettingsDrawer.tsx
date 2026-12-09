import React from 'react';
import {
  X,
  SlidersHorizontal,
  Sun,
  Moon,
  Sparkles,
  Square,
  Palette,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  RotateCcw,
  Check,
  PanelLeftClose,
  PanelLeftOpen,
  Grid,
} from 'lucide-react';
import { Lang, LANGUAGES } from '../i18n';

export type SurfaceMode = 'flat' | 'glass';
export type CanvasPreset = 'pure-white' | 'soft-slate' | 'flat-carbon' | 'midnight-navy';
export type RadiusPreset = 'sharp' | 'balanced' | 'rounded';
export type DensityPreset = 'compact' | 'comfortable';

export interface UiSettings {
  surfaceMode: SurfaceMode;
  glassBlur: number; // 4 to 32 px
  glassOpacity: number; // 60 to 95 %
  canvasPreset: CanvasPreset;
  showGrid: boolean;
  accentId: string;
  customAccentHex: string;
  borderRadius: RadiusPreset;
  density: DensityPreset;
}

export const DEFAULT_UI_SETTINGS: UiSettings = {
  surfaceMode: 'flat',
  glassBlur: 10,
  glassOpacity: 78,
  canvasPreset: 'flat-carbon',
  showGrid: false,
  accentId: 'ice-electric',
  customAccentHex: '#3b82f6',
  borderRadius: 'balanced',
  density: 'comfortable',
};

export interface FlatAccentPreset {
  id: string;
  label: { vi: string; en: string };
  hex: string;
  hexDark: string;
  fg: string;
  fgDark: string;
  signalHex?: string;
}

export const FLAT_ACCENT_PRESETS: FlatAccentPreset[] = [
  {
    id: 'ice-electric',
    label: { vi: 'Trắng Băng & Xanh Điện', en: 'Ice White & Electric' },
    hex: '#09090b',
    hexDark: '#f4f4f5',
    fg: '#ffffff',
    fgDark: '#09090b',
    signalHex: '#3b82f6',
  },
  {
    id: 'monochrome',
    label: { vi: 'Đen / Trắng Phẳng', en: 'Pure Monochrome' },
    hex: '#18181b',
    hexDark: '#fafafa',
    fg: '#ffffff',
    fgDark: '#09090b',
    signalHex: '#a1a1aa',
  },
  {
    id: 'cobalt',
    label: { vi: 'Xanh Điện Tử', en: 'Electric Blue' },
    hex: '#2563eb',
    hexDark: '#3b82f6',
    fg: '#ffffff',
    fgDark: '#ffffff',
    signalHex: '#3b82f6',
  },
  {
    id: 'emerald',
    label: { vi: 'Xanh Ngọc Lục Bảo', en: 'Emerald Green' },
    hex: '#059669',
    hexDark: '#10b981',
    fg: '#ffffff',
    fgDark: '#052e16',
    signalHex: '#10b981',
  },
  {
    id: 'violet',
    label: { vi: 'Tím Linear', en: 'Linear Violet' },
    hex: '#6d28d9',
    hexDark: '#8b5cf6',
    fg: '#ffffff',
    fgDark: '#ffffff',
    signalHex: '#8b5cf6',
  },
  {
    id: 'indigo',
    label: { vi: 'Xanh Chàm Stripe', en: 'Stripe Indigo' },
    hex: '#4f46e5',
    hexDark: '#6366f1',
    fg: '#ffffff',
    fgDark: '#ffffff',
    signalHex: '#6366f1',
  },
  {
    id: 'cyan',
    label: { vi: 'Xanh Băng Giá', en: 'Arctic Cyan' },
    hex: '#0891b2',
    hexDark: '#06b6d4',
    fg: '#ffffff',
    fgDark: '#083344',
    signalHex: '#06b6d4',
  },
  {
    id: 'teal',
    label: { vi: 'Xanh Cổ Vịt', en: 'Nordic Teal' },
    hex: '#0d9488',
    hexDark: '#14b8a6',
    fg: '#ffffff',
    fgDark: '#042f2e',
    signalHex: '#14b8a6',
  },
  {
    id: 'amber',
    label: { vi: 'Vàng Hổ Phách', en: 'Warm Amber' },
    hex: '#d97706',
    hexDark: '#f59e0b',
    fg: '#ffffff',
    fgDark: '#09090b',
    signalHex: '#f59e0b',
  },
  {
    id: 'rose',
    label: { vi: 'Đỏ Hồng Ngọc', en: 'Crimson Rose' },
    hex: '#e11d48',
    hexDark: '#f43f5e',
    fg: '#ffffff',
    fgDark: '#ffffff',
    signalHex: '#f43f5e',
  },
];

export interface CanvasToneOption {
  id: CanvasPreset;
  isDark: boolean;
  label: { vi: string; en: string };
  sub: { vi: string; en: string };
  canvasBg: string;
  panelBg: string;
  cardBg: string;
  subcardBg: string;
  borderHex: string;
  panelRgb: string;
  cardRgb: string;
}

export const CANVAS_TONE_OPTIONS: CanvasToneOption[] = [
  {
    id: 'flat-carbon',
    isDark: true,
    label: { vi: 'Đen Carbon Linear', en: 'Linear Carbon' },
    sub: { vi: 'Chuẩn SaaS #09090B', en: 'Editorial #09090B' },
    canvasBg: '#09090b',
    panelBg: '#0e0e11',
    cardBg: '#141418',
    subcardBg: '#1a1a20',
    borderHex: '#232329',
    panelRgb: '14, 14, 17',
    cardRgb: '20, 20, 24',
  },
  {
    id: 'midnight-navy',
    isDark: true,
    label: { vi: 'Than Chì Ánh Thép', en: 'Obsidian Slate' },
    sub: { vi: 'Chiều sâu #0B0F17', en: 'Deep Slate #0B0F17' },
    canvasBg: '#0b0f17',
    panelBg: '#101622',
    cardBg: '#161e2e',
    subcardBg: '#1c2536',
    borderHex: '#263147',
    panelRgb: '16, 22, 34',
    cardRgb: '22, 30, 46',
  },
  {
    id: 'soft-slate',
    isDark: false,
    label: { vi: 'Trắng Xám Daylight', en: 'Daylight Zinc' },
    sub: { vi: 'Sáng dịu #FAFAFA', en: 'Crisp Light #FAFAFA' },
    canvasBg: '#fafafa',
    panelBg: '#ffffff',
    cardBg: '#ffffff',
    subcardBg: '#f4f4f5',
    borderHex: '#e4e4e7',
    panelRgb: '255, 255, 255',
    cardRgb: '255, 255, 255',
  },
  {
    id: 'pure-white',
    isDark: false,
    label: { vi: 'Trắng Tinh Khiết', en: 'Pure Paper' },
    sub: { vi: 'Tối giản #FFFFFF', en: 'Minimal #FFFFFF' },
    canvasBg: '#ffffff',
    panelBg: '#fafafa',
    cardBg: '#ffffff',
    subcardBg: '#f4f4f5',
    borderHex: '#e4e4e7',
    panelRgb: '250, 250, 250',
    cardRgb: '255, 255, 255',
  },
];

export function getContrastingFg(hex: string): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return '#ffffff';
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.62 ? '#09090b' : '#ffffff';
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return `rgba(59, 130, 246, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  setLang: (lang: Lang) => void;
  dark: boolean;
  setDark: (dark: boolean) => void;
  soundOn: boolean;
  setSoundOn: (on: boolean) => void;
  sidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
  settings: UiSettings;
  onUpdateSettings: (partial: Partial<UiSettings>) => void;
  onResetSettings: () => void;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  onClose,
  lang,
  setLang,
  dark,
  setDark,
  soundOn,
  setSoundOn,
  sidebarCollapsed,
  onToggleSidebar,
  settings,
  onUpdateSettings,
  onResetSettings,
}) => {
  if (!open) return null;

  const isVi = lang === 'vi';

  const handleSelectCanvasTone = (tone: CanvasToneOption) => {
    setDark(tone.isDark);
    onUpdateSettings({ canvasPreset: tone.id });
  };

  const handleToggleThemeMode = (targetDark: boolean) => {
    setDark(targetDark);
    const currentTone = CANVAS_TONE_OPTIONS.find((t) => t.id === settings.canvasPreset);
    if (!currentTone || currentTone.isDark !== targetDark) {
      onUpdateSettings({
        canvasPreset: targetDark ? 'flat-carbon' : 'soft-slate',
      });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isVi ? 'Tùy chỉnh giao diện' : 'Appearance Settings'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex justify-end"
    >
      <aside className="w-full max-w-md h-full omni-panel border-l border-zinc-200 dark:border-zinc-800 flex flex-col justify-between overflow-hidden omni-view-enter">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800/80 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg omni-subcard flex items-center justify-center shrink-0 text-zinc-900 dark:text-zinc-100">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate font-display">
                {isVi ? 'Cấu hình Giao diện Studio' : 'Studio Appearance'}
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                {isVi ? 'Linear Carbon · Viền mảnh 1px' : 'Linear Carbon · 1px Hairline Architecture'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-8 h-8 rounded-lg omni-btn-secondary flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drawer Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Section 1: Theme & Carbon Canvas Tones */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                <Moon className="w-3.5 h-3.5 text-zinc-500" />
                <span>{isVi ? 'Môi trường & Tông nền' : 'Canvas Atmosphere'}</span>
              </span>

              <div className="flex items-center p-0.5 rounded-md omni-subcard text-[11px] font-medium">
                <button
                  type="button"
                  onClick={() => handleToggleThemeMode(true)}
                  className={`px-2.5 py-1 rounded flex items-center gap-1 transition cursor-pointer ${
                    dark ? 'omni-btn-primary font-semibold' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <Moon className="w-3 h-3" />
                  <span>{isVi ? 'Tối' : 'Dark'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleThemeMode(false)}
                  className={`px-2.5 py-1 rounded flex items-center gap-1 transition cursor-pointer ${
                    !dark ? 'omni-btn-primary font-semibold' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <Sun className="w-3 h-3" />
                  <span>{isVi ? 'Sáng' : 'Light'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {CANVAS_TONE_OPTIONS.map((tone) => {
                const active = settings.canvasPreset === tone.id;
                return (
                  <button
                    key={tone.id}
                    type="button"
                    onClick={() => handleSelectCanvasTone(tone)}
                    className={`p-2.5 rounded-lg text-left border transition flex items-center gap-2.5 cursor-pointer ${
                      active
                        ? 'border-blue-500/80 dark:border-blue-500/80 bg-blue-500/5 dark:bg-blue-500/10'
                        : 'omni-subcard hover:border-zinc-400 dark:hover:border-zinc-600'
                    }`}
                  >
                    <span
                      style={{
                        backgroundColor: tone.canvasBg,
                        borderColor: tone.borderHex,
                      }}
                      className="w-6 h-6 rounded-md border shrink-0 flex items-center justify-center"
                    >
                      {active && (
                        <Check
                          className="w-3.5 h-3.5"
                          style={{ color: tone.isDark ? '#3b82f6' : '#2563eb' }}
                        />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {tone.label[isVi ? 'vi' : 'en']}
                      </div>
                      <div className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400 truncate">
                        {tone.sub[isVi ? 'vi' : 'en']}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Subtle architectural 1px grid toggle */}
            <div className="flex items-center justify-between p-2.5 rounded-lg omni-subcard">
              <div className="flex items-center gap-2">
                <Grid className="w-3.5 h-3.5 text-zinc-500" />
                <div>
                  <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                    {isVi ? 'Khung lưới kỹ thuật 1px' : 'Technical 1px Blueprint Grid'}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {isVi ? 'Lưới tọa độ mảnh trên nền' : 'Subtle coordinate background lines'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onUpdateSettings({ showGrid: !settings.showGrid })}
                className={`px-2.5 py-1 rounded text-[11px] font-mono font-semibold transition cursor-pointer ${
                  settings.showGrid ? 'omni-btn-primary' : 'omni-btn-secondary'
                }`}
              >
                {settings.showGrid ? 'ON' : 'OFF'}
              </button>
            </div>
          </section>

          {/* Section 2: Accent Color Palette (Ice White + Electric Blue default) */}
          <section className="space-y-2.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800/80">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-zinc-500" />
                <span>{isVi ? 'Màu nhấn hành động' : 'Primary Accent'}</span>
              </span>
              <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                {settings.accentId === 'custom'
                  ? settings.customAccentHex.toUpperCase()
                  : FLAT_ACCENT_PRESETS.find((p) => p.id === settings.accentId)?.label[
                      isVi ? 'vi' : 'en'
                    ]}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {FLAT_ACCENT_PRESETS.map((preset) => {
                const isSelected = settings.accentId === preset.id;
                const displayHex = dark ? preset.hexDark : preset.hex;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onUpdateSettings({ accentId: preset.id })}
                    title={preset.label[isVi ? 'vi' : 'en']}
                    className={`p-2 rounded-lg border transition flex flex-col items-center gap-1.5 cursor-pointer ${
                      isSelected
                        ? 'border-blue-500/80 bg-blue-500/5 dark:bg-blue-500/10'
                        : 'omni-subcard hover:border-zinc-400 dark:hover:border-zinc-600'
                    }`}
                  >
                    <span
                      style={{ backgroundColor: displayHex }}
                      className="w-5 h-5 rounded-full border border-black/15 dark:border-white/20 flex items-center justify-center relative"
                    >
                      {preset.id === 'ice-electric' && (
                        <span className="w-2 h-2 rounded-full bg-blue-500 absolute -bottom-0.5 -right-0.5 ring-1 ring-zinc-950" />
                      )}
                      {isSelected && preset.id !== 'ice-electric' && (
                        <Check
                          className="w-3 h-3"
                          style={{ color: dark ? preset.fgDark : preset.fg }}
                        />
                      )}
                    </span>
                    <span className="text-[10px] font-medium text-zinc-700 dark:text-zinc-300 truncate max-w-full">
                      {preset.label[isVi ? 'vi' : 'en'].split(' ').pop()}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Custom HEX Color Picker Bar */}
            <div className="p-2.5 rounded-lg omni-subcard flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <input
                  type="color"
                  aria-label={isVi ? 'Chọn màu tùy chỉnh' : 'Pick custom color'}
                  value={
                    /^#[0-9A-Fa-f]{6}$/.test(settings.customAccentHex)
                      ? settings.customAccentHex
                      : '#3b82f6'
                  }
                  onChange={(e) =>
                    onUpdateSettings({
                      accentId: 'custom',
                      customAccentHex: e.target.value,
                    })
                  }
                  className="w-7 h-7 rounded border border-zinc-300 dark:border-zinc-700 cursor-pointer bg-transparent shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                    {isVi ? 'Mã màu HEX tùy chỉnh' : 'Custom HEX Accent'}
                  </div>
                </div>
              </div>

              <input
                type="text"
                value={settings.customAccentHex}
                onChange={(e) => {
                  const val = e.target.value;
                  onUpdateSettings({
                    accentId: 'custom',
                    customAccentHex: val.startsWith('#') ? val : `#${val}`,
                  });
                }}
                maxLength={7}
                placeholder="#3B82F6"
                className="w-24 px-2 py-1 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-mono uppercase text-center text-zinc-900 dark:text-zinc-100"
              />
            </div>
          </section>

          {/* Section 3: Surface Finish (Flat Solid vs Featherlight Glass) */}
          <section className="space-y-2.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800/80">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                <Square className="w-3.5 h-3.5 text-zinc-500" />
                <span>{isVi ? 'Chất liệu bề mặt' : 'Surface Finish'}</span>
              </span>
              <span className="text-[11px] font-mono text-zinc-500">
                {settings.surfaceMode === 'flat'
                  ? isVi
                    ? 'Phẳng 1px'
                    : 'Flat 1px'
                  : isVi
                  ? 'Kính mờ'
                  : 'Translucent'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onUpdateSettings({ surfaceMode: 'flat' })}
                className={`p-3 rounded-lg text-left border transition flex flex-col justify-between gap-1.5 cursor-pointer ${
                  settings.surfaceMode === 'flat'
                    ? 'border-blue-500/80 bg-blue-500/5 dark:bg-blue-500/10'
                    : 'omni-subcard hover:border-zinc-400 dark:hover:border-zinc-600'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <Square className="w-3.5 h-3.5 text-zinc-900 dark:text-zinc-100" />
                  {settings.surfaceMode === 'flat' && (
                    <Check className="w-3.5 h-3.5 text-blue-500" />
                  )}
                </div>
                <div>
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {isVi ? 'Phẳng Sắc Nét' : 'Crisp Flat Solid'}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {isVi ? 'Chuẩn Linear / Vercel' : 'Linear / Vercel standard'}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    surfaceMode: 'glass',
                    glassBlur: 10,
                    glassOpacity: 78,
                  })
                }
                className={`p-3 rounded-lg text-left border transition flex flex-col justify-between gap-1.5 cursor-pointer ${
                  settings.surfaceMode === 'glass'
                    ? 'border-blue-500/80 bg-blue-500/5 dark:bg-blue-500/10'
                    : 'omni-subcard hover:border-zinc-400 dark:hover:border-zinc-600'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <Sparkles className="w-3.5 h-3.5 text-zinc-900 dark:text-zinc-100" />
                  {settings.surfaceMode === 'glass' && (
                    <Check className="w-3.5 h-3.5 text-blue-500" />
                  )}
                </div>
                <div>
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {isVi ? 'Kính Bán Trong Suốt' : 'Translucent Acrylic'}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {isVi ? 'Thanh tiêu đề mờ nhẹ' : 'Subtle header blur'}
                  </div>
                </div>
              </button>
            </div>

            {settings.surfaceMode === 'glass' && (
              <div className="p-3 rounded-lg omni-subcard space-y-2.5">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">
                      {isVi ? 'Độ đục bề mặt' : 'Surface Opacity'}
                    </span>
                    <span className="font-mono text-zinc-500">{settings.glassOpacity}%</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={94}
                    step={2}
                    value={settings.glassOpacity}
                    onChange={(e) => onUpdateSettings({ glassOpacity: Number(e.target.value) })}
                    className="w-full cursor-pointer"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">
                      {isVi ? 'Độ tán xạ thanh trên' : 'Header Blur'}
                    </span>
                    <span className="font-mono text-zinc-500">{settings.glassBlur}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={16}
                    step={2}
                    value={settings.glassBlur}
                    onChange={(e) => onUpdateSettings({ glassBlur: Number(e.target.value) })}
                    className="w-full cursor-pointer"
                  />
                </div>
              </div>
            )}
          </section>

          {/* Section 4: Geometry & Density */}
          <section className="space-y-2.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800/80">
            <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
              <LayoutGrid className="w-3.5 h-3.5 text-zinc-500" />
              <span>{isVi ? 'Hình học & Mật độ hiển thị' : 'Geometry & Density'}</span>
            </span>

            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'sharp', label: isVi ? 'Sắc cạnh (4px)' : 'Sharp (4px)' },
                  { id: 'balanced', label: isVi ? 'Chuẩn (8px)' : 'Linear (8px)' },
                  { id: 'rounded', label: isVi ? 'Mềm (14px)' : 'Soft (14px)' },
                ] as { id: RadiusPreset; label: string }[]
              ).map((rad) => {
                const active = settings.borderRadius === rad.id;
                return (
                  <button
                    key={rad.id}
                    type="button"
                    onClick={() => onUpdateSettings({ borderRadius: rad.id })}
                    className={`py-1.5 px-2 rounded-md text-xs font-medium border transition cursor-pointer ${
                      active
                        ? 'omni-btn-primary font-semibold'
                        : 'omni-subcard text-zinc-700 dark:text-zinc-300 hover:border-zinc-400'
                    }`}
                  >
                    {rad.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onUpdateSettings({ density: 'compact' })}
                className={`py-1.5 px-3 rounded-md text-xs font-medium border flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  settings.density === 'compact'
                    ? 'omni-btn-primary font-semibold'
                    : 'omni-subcard text-zinc-700 dark:text-zinc-300'
                }`}
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>{isVi ? 'Mật độ cao (Compact)' : 'Compact'}</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ density: 'comfortable' })}
                className={`py-1.5 px-3 rounded-md text-xs font-medium border flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  settings.density === 'comfortable'
                    ? 'omni-btn-primary font-semibold'
                    : 'omni-subcard text-zinc-700 dark:text-zinc-300'
                }`}
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>{isVi ? 'Tiêu chuẩn (Standard)' : 'Comfortable'}</span>
              </button>
            </div>
          </section>

          {/* Section 5: Language & System Preferences */}
          <section className="space-y-2.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800/80">
            <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 block">
              {isVi ? 'Ngôn ngữ & Tùy chọn hệ thống' : 'Language & System'}
            </span>

            <div className="grid grid-cols-5 gap-1 p-1 rounded-lg omni-subcard">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setLang(l.code)}
                  className={`py-1.5 rounded text-xs font-mono font-semibold transition cursor-pointer ${
                    lang === l.code
                      ? 'omni-btn-primary'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  {l.short}
                </button>
              ))}
            </div>

            <div className={`grid gap-2 ${onToggleSidebar ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <button
                type="button"
                onClick={() => setSoundOn(!soundOn)}
                className="p-2.5 rounded-lg omni-subcard flex items-center justify-between text-xs font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  <span>{isVi ? 'Âm phản hồi' : 'UI Sound'}</span>
                </span>
                <span className="font-mono text-[11px] text-zinc-500">
                  {soundOn ? 'ON' : 'OFF'}
                </span>
              </button>

              {onToggleSidebar && (
                <button
                  type="button"
                  onClick={onToggleSidebar}
                  className="p-2.5 rounded-lg omni-subcard flex items-center justify-between text-xs font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    {sidebarCollapsed ? (
                      <PanelLeftOpen className="w-3.5 h-3.5" />
                    ) : (
                      <PanelLeftClose className="w-3.5 h-3.5" />
                    )}
                    <span>{isVi ? 'Thanh bên' : 'Sidebar'}</span>
                  </span>
                  <span className="font-mono text-[11px] text-zinc-500">
                    {sidebarCollapsed ? (isVi ? 'Rail' : 'Rail') : isVi ? 'Đầy đủ' : 'Full'}
                  </span>
                </button>
              )}
            </div>
          </section>
        </div>

        {/* Drawer Footer */}
        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800/80 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onResetSettings}
            className="px-3 py-1.5 rounded-md omni-btn-secondary text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isVi ? 'Mặc định' : 'Reset'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-md omni-btn-primary text-xs font-semibold cursor-pointer"
          >
            {isVi ? 'Hoàn tất' : 'Done'}
          </button>
        </div>
      </aside>
    </div>
  );
};
