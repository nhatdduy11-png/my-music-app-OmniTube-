import React, { useState } from 'react';
import {
  AudioWaveform,
  Check,
  ChevronRight,
  Disc3,
  Pencil,
  RotateCcw,
  Sliders,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { Lang } from '../i18n';
import {
  DEFAULT_AUDIO_LAB_SETTINGS,
  MOCHY_EQ_LABELS,
  MOCHY_EQ_PRESETS,
  clampEqGainDb,
  formatListeningDuration,
  formatProfileJoinDate,
  getAudioStreamSpecs,
  getPresetBands,
  type AudioLabSettings,
  type MochyAudioFormat,
  type MochyEqPresetId,
  type MochyPlayerStyle,
  type MochyReverbRoom,
  type MochyUserProfile,
} from '../utils/omniMusicLogic';
import { CustomLiquidSlider } from './CustomLiquidSlider';

interface OmniMusicAudioLabProps {
  lang: Lang;
  profile: MochyUserProfile;
  settings: AudioLabSettings;
  playerStyle: MochyPlayerStyle;
  listeningSeconds: number;
  likedCount: number;
  recentCount: number;
  savedPlaylistCount: number;
  topArtistName?: string;
  onUpdateProfileName: (name: string) => void;
  onUpdateSettings: (next: AudioLabSettings) => void;
  onChangePlayerStyle: (style: MochyPlayerStyle) => void;
}

const ROOM_OPTIONS: { id: MochyReverbRoom; label: string }[] = [
  { id: 'room', label: 'Room' },
  { id: 'studio', label: 'Studio' },
  { id: 'hall', label: 'Hall' },
  { id: 'plate', label: 'Plate' },
];

export const OmniMusicAudioLab: React.FC<OmniMusicAudioLabProps> = ({
  lang,
  profile,
  settings,
  playerStyle,
  listeningSeconds,
  likedCount,
  recentCount,
  savedPlaylistCount,
  topArtistName,
  onUpdateProfileName,
  onUpdateSettings,
  onChangePlayerStyle,
}) => {
  const isVi = lang === 'vi';
  const durationStats = formatListeningDuration(listeningSeconds);
  const specs = getAudioStreamSpecs(settings.audioFormat);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(profile.displayName);
  const [statsExpanded, setStatsExpanded] = useState(false);
  const [aboutExpanded, setAboutExpanded] = useState(false);

  const initials = profile.displayName
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || 'OM';

  const commitName = () => {
    const cleaned = draftName.trim().slice(0, 28);
    if (cleaned) onUpdateProfileName(cleaned);
    setEditingName(false);
  };

  const handleSelectPreset = (preset: MochyEqPresetId) => {
    onUpdateSettings({
      ...settings,
      eqPreset: preset,
      eqBands: getPresetBands(preset),
    });
  };

  const handleBandChange = (index: number, dbValue: number) => {
    const nextBands = [...settings.eqBands] as [number, number, number, number, number];
    nextBands[index] = clampEqGainDb(dbValue);
    onUpdateSettings({
      ...settings,
      eqBands: nextBands,
    });
  };

  const handleFormatChange = (audioFormat: MochyAudioFormat) => {
    onUpdateSettings({
      ...settings,
      audioFormat,
    });
  };

  const arcOffset = Math.round((settings.reverbSize / 100) * 34);
  const arcOpacity = settings.reverbEnabled ? Math.max(0.28, settings.reverbMix / 100) : 0.14;

  return (
    <div data-testid="omni-music-audiolab-view" className="mochy-view-enter space-y-6 pb-8">
      {/* ==================== TOP ROW: MOCHY PROFILE PASS + LISTENING STATS (Screenshot 4) ==================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left (7 cols): Mochy Dot-Matrix Greeting + Member Pass Ticket Card */}
        <section className="lg:col-span-7 relative rounded-[24px] mochy-liquid-glass p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[24px] overflow-hidden">
            <div className="absolute inset-0 mochy-dot-matrix opacity-55" />
            <div className="absolute -top-12 -right-8 w-56 h-56 rounded-full bg-white/[0.04] blur-3xl" />
          </div>

          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-white/55 text-xs font-num-rounded font-bold tracking-wider">
                <Disc3 className="w-4 h-4 text-white" />
                <span>OMNI MUSIC HUB</span>
              </div>
              <h2 className="font-display-rounded text-[28px] sm:text-[34px] font-extrabold text-white tracking-[-0.03em] leading-[1.08]">
                {isVi ? `Chào bạn, ${profile.displayName}!` : `Welcome back, ${profile.displayName}!`}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => onUpdateSettings({ ...DEFAULT_AUDIO_LAB_SETTINGS })}
              className="h-9 px-3.5 rounded-full mochy-nested-pill text-xs font-semibold text-zinc-100 inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isVi ? 'Đặt lại DSP' : 'Reset DSP'}</span>
            </button>
          </div>

          {/* Signature Mochy Member Pass Card (Rule 2: mochy-nested-card — ZERO nested backdrop-filter!) */}
          <div
            data-testid="omni-music-profile-card"
            className="relative z-10 rounded-[16px] mochy-nested-card overflow-hidden flex items-stretch"
          >
            <div className="flex-1 p-4 sm:p-5 space-y-4 min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-num-rounded font-bold tracking-[0.12em] text-white/50">
                <span>{isVi ? `HỒ SƠ ${profile.userCode}` : `PROFILE ${profile.userCode}`}</span>
              </div>

              <div className="flex items-center gap-4">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-br from-zinc-600/80 to-zinc-800 flex items-center justify-center font-display-rounded text-xl sm:text-2xl font-extrabold text-white tracking-tight shrink-0 shadow-inner">
                  {initials}
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-[10.5px] font-mono uppercase tracking-[0.16em] text-zinc-400">
                    {isVi ? 'THẺ CỦA' : 'CARD OF'}
                  </div>

                  {editingName ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitName();
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        data-testid="omni-music-profile-name-input"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        maxLength={28}
                        autoFocus
                        className="h-8 px-2.5 rounded-lg bg-black/55 text-sm font-bold text-white outline-none w-40 sm:w-48"
                      />
                      <button
                        type="submit"
                        aria-label={isVi ? 'Lưu tên' : 'Save name'}
                        className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="text-xl sm:text-2xl font-bold text-white tracking-[-0.03em] truncate">
                        {profile.displayName}
                      </span>
                      <button
                        type="button"
                        data-testid="omni-music-profile-edit-btn"
                        onClick={() => {
                          setDraftName(profile.displayName);
                          setEditingName(true);
                        }}
                        aria-label={isVi ? 'Đổi tên hồ sơ' : 'Edit profile name'}
                        className="w-7 h-7 rounded-full hover:bg-white/[0.1] text-zinc-400 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <div className="text-xs text-zinc-400 truncate">
                    {formatProfileJoinDate(profile.joinedIso, isVi ? 'vi' : 'en')}
                  </div>
                </div>
              </div>
            </div>

            {/* Signature Vertical Dark Ticket Strip on Right Edge */}
            <div
              aria-hidden="true"
              className="w-10 sm:w-11 bg-black/45 flex items-center justify-center py-3 shrink-0"
            >
              <span className="text-[10px] font-mono tracking-[0.2em] text-zinc-400 uppercase whitespace-nowrap [writing-mode:vertical-rl]">
                {profile.displayName} · {isVi ? 'OMNI PASS' : 'OMNI PASS'}
              </span>
            </div>
          </div>
        </section>

        {/* Right (5 cols): Oversized Mochy Listening Time Card + App Version Card */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {/* Oversized `Xh | Ym` Listening Time Stat Card */}
          <section className="rounded-[24px] mochy-liquid-glass p-5 sm:p-6 flex flex-col justify-between gap-4 flex-1">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-baseline gap-3 sm:gap-4 font-num-rounded">
                <div className="text-[40px] sm:text-[46px] font-extrabold text-white tracking-[-0.03em] leading-none">
                  {durationStats.hours}
                  <span className="text-lg font-bold text-white/45 ml-0.5">h</span>
                </div>
                <span aria-hidden="true" className="h-9 w-px bg-white/[0.12] self-center" />
                <div className="text-[40px] sm:text-[46px] font-extrabold text-white tracking-[-0.03em] leading-none">
                  {durationStats.minutes}
                  <span className="text-lg font-bold text-white/45 ml-0.5">m</span>
                </div>
              </div>

              <div className="text-right text-xs sm:text-[13px] text-white/55 leading-snug max-w-[96px]">
                {isVi ? 'Tổng thời gian nghe' : 'Total listening time'}
              </div>
            </div>

            <div className="pt-3">
              <button
                type="button"
                onClick={() => setStatsExpanded((v) => !v)}
                className="w-full flex items-center justify-between text-xs font-semibold text-white/80 hover:text-white transition cursor-pointer"
              >
                <span>{isVi ? 'Xem thống kê' : 'View insights'}</span>
                <ChevronRight
                  className={`w-4 h-4 transition-transform duration-200 ${
                    statsExpanded ? 'rotate-90' : ''
                  }`}
                />
              </button>

              {statsExpanded && (
                <div className="mt-3 pt-3 grid grid-cols-3 gap-2 text-center mochy-view-enter">
                  <div className="rounded-2xl bg-black/35 p-2.5">
                    <div className="font-num-rounded text-lg font-extrabold text-white">{likedCount}</div>
                    <div className="text-[10.5px] text-white/55 mt-0.5">{isVi ? 'Đã thích' : 'Liked'}</div>
                  </div>
                  <div className="rounded-2xl bg-black/35 p-2.5">
                    <div className="font-num-rounded text-lg font-extrabold text-white">{recentCount}</div>
                    <div className="text-[10.5px] text-white/55 mt-0.5">{isVi ? 'Đã nghe' : 'Recent'}</div>
                  </div>
                  <div className="rounded-2xl bg-black/35 p-2.5">
                    <div className="font-num-rounded text-lg font-extrabold text-white">{savedPlaylistCount}</div>
                    <div className="text-[10.5px] text-white/55 mt-0.5">Playlist</div>
                  </div>
                  {topArtistName && (
                    <div className="col-span-3 text-left px-3 py-2 rounded-2xl bg-white/[0.04] text-xs text-white/75 flex items-center justify-between">
                      <span className="text-white/50">{isVi ? 'Nghệ sĩ nổi bật' : 'Top artist'}</span>
                      <span className="font-bold text-white truncate max-w-[180px]">{topArtistName}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* App Version & Info Card */}
          <section className="rounded-[24px] mochy-liquid-glass p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-white/55">
                  {isVi ? 'Phiên bản & thông tin ứng dụng' : 'App version & info'}
                </div>
                <div className="mt-1 font-num-rounded text-[32px] font-extrabold text-white tracking-[-0.03em] leading-none">
                  8.5.2
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAboutExpanded((v) => !v)}
                className="h-9 px-4 rounded-full bg-white/[0.1] hover:bg-white/[0.18] text-xs font-semibold text-white transition cursor-pointer shrink-0"
              >
                {isVi ? 'Giới thiệu' : 'About'}
              </button>
            </div>
            {aboutExpanded && (
              <p className="text-xs text-zinc-400 leading-relaxed pt-2 mochy-view-enter">
                {isVi
                  ? 'Omni Music lấy cảm hứng từ thiết kế tối giản của Mochy Music, phát nhạc trực tiếp từ YouTube Music kèm Web Audio DSP 5 dải tần, Reverb không gian, chế độ đĩa than Vinyl và lời bài hát đồng bộ trực tiếp từ YouTube Music.'
                  : 'Omni Music combines Mochy Music minimalist craftsmanship with live YouTube Music streaming, real-time 5-band Web Audio DSP, spatial Reverb, Vinyl turntable mode, and live YouTube Music synced lyrics.'}
              </p>
            )}
          </section>
        </div>
      </div>

      {/* ==================== AUDIO LAB DSP STUDIO (5-BAND EQ + REVERB + STYLE + QUALITY) ==================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column (7 cols): 5-Band Equalizer + Audio Quality */}
        <div className="lg:col-span-7 space-y-5">
          <section className="relative overflow-hidden rounded-[24px] mochy-liquid-glass p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-num-rounded font-bold text-white/50 uppercase tracking-wider">
                  {MOCHY_EQ_PRESETS[settings.eqPreset][isVi ? 'labelVi' : 'labelEn']} · 5-Band EQ
                </div>
                <h3 className="mt-1 font-display-rounded text-[24px] font-extrabold text-white tracking-[-0.025em]">
                  Equalizer
                </h3>
              </div>
              <span className="w-10 h-10 rounded-2xl bg-white/[0.07] text-white/80 flex items-center justify-center shrink-0">
                <Sliders className="w-4.5 h-4.5" />
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(Object.keys(MOCHY_EQ_PRESETS) as MochyEqPresetId[]).map((presetId) => {
                const active = settings.eqPreset === presetId;
                return (
                  <button
                    key={presetId}
                    type="button"
                    data-testid={`omni-music-eq-preset-${presetId}`}
                    onClick={() => handleSelectPreset(presetId)}
                    aria-pressed={active}
                    className={`h-8 px-3.5 rounded-full text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-white text-black'
                        : 'bg-white/[0.07] hover:bg-white/[0.13] text-white/80 hover:text-white'
                    }`}
                  >
                    {isVi ? MOCHY_EQ_PRESETS[presetId].labelVi : MOCHY_EQ_PRESETS[presetId].labelEn}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-5 gap-2.5 sm:gap-3.5 pt-2">
              {MOCHY_EQ_LABELS.map((freqLabel, idx) => {
                const dbVal = settings.eqBands[idx];
                return (
                  <div
                    key={freqLabel}
                    className="rounded-[16px] bg-black/32 border border-white/[0.06] p-3 flex flex-col items-center gap-2.5"
                  >
                    <span className="text-[11.5px] font-num-rounded font-bold text-white/90 tabular-nums">
                      {dbVal > 0 ? `+${dbVal}` : dbVal}dB
                    </span>

                    <CustomLiquidSlider
                      orientation="vertical"
                      min={-12}
                      max={12}
                      step={0.5}
                      value={dbVal}
                      onChange={(nextVal) => handleBandChange(idx, nextVal)}
                      ariaLabel={`EQ ${freqLabel}`}
                      testId={`omni-music-eq-band-${idx}`}
                    />

                    <span className="text-[11px] font-num-rounded font-semibold text-white/55 tabular-nums">
                      {freqLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Audio Quality Selector */}
          <section className="rounded-[24px] mochy-liquid-glass p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-num-rounded font-bold text-white/50">YOUTUBE MUSIC STREAM</div>
                <h3 className="font-display-rounded text-[18px] font-extrabold text-white mt-0.5">
                  {isVi ? 'Chất lượng âm thanh' : 'Audio Quality'}
                </h3>
              </div>
              <AudioWaveform className="w-5 h-5 text-white/55 shrink-0" />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {(['opus', 'mp3'] as MochyAudioFormat[]).map((fmt) => {
                const active = settings.audioFormat === fmt;
                return (
                  <button
                    key={fmt}
                    type="button"
                    data-testid={`omni-music-format-${fmt}`}
                    onClick={() => handleFormatChange(fmt)}
                    aria-pressed={active}
                    className={`p-3.5 rounded-2xl text-left transition cursor-pointer ${
                      active
                        ? 'bg-white text-black'
                        : 'bg-black/35 hover:bg-white/[0.08] text-white/85'
                    }`}
                  >
                    <div className="text-xs font-extrabold font-num-rounded uppercase">{fmt}</div>
                    <div
                      className={`text-[11.5px] font-num-rounded font-semibold mt-0.5 ${
                        active ? 'text-black/70' : 'text-white/50'
                      }`}
                    >
                      {fmt === 'opus' ? '160k · 48kHz' : '256k · 48kHz'}
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="text-[11.5px] text-white/55 font-num-rounded font-semibold">
              {specs.extension} · {specs.bitrate} · {specs.channels}
            </p>
          </section>
        </div>

        {/* Right Column (5 cols): Spatial Reverb + 4 Player Styles (including Vinyl) */}
        <div className="lg:col-span-5 space-y-5">
          <section className="rounded-[24px] mochy-liquid-glass p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-num-rounded font-bold text-white/50 uppercase tracking-wider">
                  AUDIO FX · SPATIAL REVERB
                </div>
                <h3 className="mt-1 font-display-rounded text-[24px] font-extrabold text-white tracking-[-0.025em]">
                  Reverb
                </h3>
              </div>

              <button
                type="button"
                role="switch"
                data-testid="omni-music-reverb-toggle"
                aria-checked={settings.reverbEnabled}
                aria-label={isVi ? 'Bật hoặc tắt hiệu ứng Reverb' : 'Toggle Reverb effect'}
                onClick={() =>
                  onUpdateSettings({
                    ...settings,
                    reverbEnabled: !settings.reverbEnabled,
                  })
                }
                className={`relative w-12 h-7 rounded-full transition-colors duration-200 cursor-pointer shrink-0 ${
                  settings.reverbEnabled ? 'bg-white' : 'bg-white/[0.14]'
                }`}
              >
                <span
                  className={`absolute top-1 left-1 w-5 h-5 rounded-full transition-transform duration-200 ${
                    settings.reverbEnabled
                      ? 'translate-x-5 bg-black'
                      : 'translate-x-0 bg-zinc-300'
                  }`}
                />
              </button>
            </div>

            {/* Acoustic Chamber Visualizer */}
            <div className="h-32 rounded-[16px] bg-black/40 border border-white/[0.06] flex items-center justify-between px-7 relative overflow-hidden">
              <Volume2 className="w-5 h-5 text-white/85 shrink-0" />
              <svg viewBox="0 0 180 96" className="w-44 h-24 overflow-visible" aria-hidden="true">
                <path
                  d={`M ${58 + arcOffset * 0.35} 24 Q ${74 + arcOffset * 0.45} 48 ${58 + arcOffset * 0.35} 72`}
                  fill="none"
                  stroke="white"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  opacity={arcOpacity * 0.55}
                />
                <path
                  d={`M ${84 + arcOffset * 0.65} 14 Q ${106 + arcOffset * 0.8} 48 ${84 + arcOffset * 0.65} 82`}
                  fill="none"
                  stroke="white"
                  strokeWidth="2"
                  strokeLinecap="round"
                  opacity={arcOpacity}
                />
                <line
                  x1={146}
                  y1={12}
                  x2={146}
                  y2={84}
                  stroke="white"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  opacity={settings.reverbEnabled ? 0.92 : 0.3}
                />
              </svg>
              <span className="text-[10.5px] font-mono text-zinc-500 uppercase">
                {settings.reverbEnabled ? settings.reverbRoom : 'Bypass'}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {ROOM_OPTIONS.map((room) => {
                const active = settings.reverbRoom === room.id;
                return (
                  <button
                    key={room.id}
                    type="button"
                    data-testid={`omni-music-reverb-room-${room.id}`}
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        reverbRoom: room.id,
                        reverbEnabled: true,
                      })
                    }
                    aria-pressed={active}
                    className={`h-9 rounded-full text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-white text-black'
                        : 'bg-white/[0.07] hover:bg-white/[0.13] text-white/80 hover:text-white'
                    }`}
                  >
                    {room.label}
                  </button>
                );
              })}
            </div>

            {/* Custom Liquid Glass Mix & Room Size Sliders (Zero Native Range Inputs) */}
            <div className="space-y-4 pt-1">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white/75 font-semibold">Mix</span>
                  <span className="font-num-rounded font-bold text-white/85 tabular-nums">{settings.reverbMix}%</span>
                </div>
                <CustomLiquidSlider
                  min={0}
                  max={100}
                  step={1}
                  value={settings.reverbMix}
                  onChange={(nextVal) =>
                    onUpdateSettings({
                      ...settings,
                      reverbMix: Math.round(nextVal),
                      reverbEnabled: true,
                    })
                  }
                  ariaLabel="Reverb mix"
                  testId="omni-music-reverb-mix-slider"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white/75 font-semibold">
                    {isVi ? 'Không gian phòng' : 'Room size'}
                  </span>
                  <span className="font-num-rounded font-bold text-white/85 tabular-nums">{settings.reverbSize}%</span>
                </div>
                <CustomLiquidSlider
                  min={10}
                  max={100}
                  step={1}
                  value={settings.reverbSize}
                  onChange={(nextVal) =>
                    onUpdateSettings({
                      ...settings,
                      reverbSize: Math.round(nextVal),
                      reverbEnabled: true,
                    })
                  }
                  ariaLabel="Reverb room size"
                  testId="omni-music-reverb-size-slider"
                />
              </div>
            </div>
          </section>

          {/* Mochy Player Style Quick Selector */}
          <section className="rounded-[24px] mochy-liquid-glass p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] font-num-rounded font-bold text-white/50">PLAYER APPEARANCE</div>
                <h3 className="font-display-rounded text-[18px] font-extrabold text-white mt-0.5">
                  {isVi ? 'Giao diện trình phát' : 'Player Style'}
                </h3>
              </div>
              <Sparkles className="w-4.5 h-4.5 text-white/55" />
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'vinyl', label: 'Vinyl', subVi: 'Đĩa than xoay', subEn: 'Turntable disc' },
                  { id: 'poster', label: 'Arc Flow', subVi: 'Bìa cung tròn', subEn: 'Curved arc' },
                  { id: 'fullArt', label: 'Full Art', subVi: 'Bìa tràn viền', subEn: 'Edge art' },
                  { id: 'studio', label: 'Studio', subVi: 'Chia 2 cột', subEn: 'Split deck' },
                ] as const
              ).map((st) => {
                const active = playerStyle === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onChangePlayerStyle(st.id)}
                    aria-pressed={active}
                    className={`p-3 rounded-2xl text-left transition cursor-pointer ${
                      active
                        ? 'bg-white text-black'
                        : 'bg-black/35 hover:bg-white/[0.08] text-white/85'
                    }`}
                  >
                    <div className="font-display-rounded text-xs font-extrabold">{st.label}</div>
                    <div
                      className={`text-[10.5px] mt-0.5 truncate ${
                        active ? 'text-black/70' : 'text-white/50'
                      }`}
                    >
                      {isVi ? st.subVi : st.subEn}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
