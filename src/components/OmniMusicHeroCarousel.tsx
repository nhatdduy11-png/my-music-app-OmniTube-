import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  Dices,
  Disc3,
  Heart,
  Loader2,
  Pause,
  Play,
  TrendingUp,
} from 'lucide-react';
import {
  handleYouTubeThumbError,
  handleYouTubeThumbLoad,
  upgradeYouTubeThumbnailUrl,
} from '../utils/youtubeHiFiLogic';
import type { MochyArtistProfile, OmniMusicTrack } from '../utils/omniMusicLogic';
import {
  HERO_AUTO_ADVANCE_MS,
  HERO_CAROUSEL_SLIDES,
  buildHeroCarouselDatasets,
  resolveHeroSwipeDelta,
  stepHeroSlideIndex,
} from '../utils/omniMusicHeroCarousel';
import { AnimatedActionIcon } from './AnimatedActionIcon';

interface OmniMusicHeroCarouselProps {
  isVi: boolean;
  gachaPool: OmniMusicTrack[];
  safeGachaIdx: number;
  heroTrack: OmniMusicTrack | null;
  gachaPrevTrack: OmniMusicTrack | null;
  gachaNextTrack: OmniMusicTrack | null;
  gachaSpinning: boolean;
  gachaRollCount: number;
  topArtists: MochyArtistProfile[];
  currentTrack: OmniMusicTrack | null;
  isPlaying: boolean;
  likedIdSet: Set<string>;
  audioCodecBadge: string;
  playerExpanded: boolean;
  heroLikePulse?: number;
  onPlayQueue: (tracks: OmniMusicTrack[], startIndex?: number, expandOverlay?: boolean, forceRestart?: boolean) => void;
  onPlayInVinylStyle: (tracks: OmniMusicTrack[], startIndex?: number) => void;
  onSpinGacha: () => void;
  onSetGachaIndex: (index: number) => void;
  onToggleLike: (track: OmniMusicTrack) => void;
  onSaveTrack: (track: OmniMusicTrack) => void;
  onSelectArtist: (artist: MochyArtistProfile) => void;
}

export const OmniMusicHeroCarousel: React.FC<OmniMusicHeroCarouselProps> = ({
  isVi,
  gachaPool,
  safeGachaIdx,
  heroTrack,
  gachaPrevTrack,
  gachaNextTrack,
  gachaSpinning,
  gachaRollCount,
  topArtists,
  currentTrack,
  isPlaying,
  likedIdSet,
  audioCodecBadge,
  playerExpanded,
  heroLikePulse = 0,
  onPlayQueue,
  onPlayInVinylStyle,
  onSpinGacha,
  onSetGachaIndex,
  onToggleLike,
  onSaveTrack,
  onSelectArtist,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [cycleKey, setCycleKey] = useState(0);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const gestureRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    startTime: number;
    lockedAxis: 'x' | 'y' | null;
    dragged: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    startTime: 0,
    lockedAxis: null,
    dragged: false,
  });

  const slideCount = HERO_CAROUSEL_SLIDES.length;

  const datasets = useMemo(
    () => buildHeroCarouselDatasets(gachaPool, topArtists),
    [gachaPool, topArtists]
  );

  const goToSlide = useCallback(
    (nextIndex: number) => {
      const wrapped = stepHeroSlideIndex(nextIndex, 0, slideCount);
      setActiveIndex(wrapped);
      setCycleKey((k) => k + 1);
    },
    [slideCount]
  );

  const stepSlide = useCallback(
    (delta: number) => {
      setActiveIndex((prev) => stepHeroSlideIndex(prev, delta, slideCount));
      setCycleKey((k) => k + 1);
    },
    [slideCount]
  );

  // Respect prefers-reduced-motion for initial auto-swipe state
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) setAutoPlay(false);
  }, []);

  const autoPlayPaused = !autoPlay || isHovered || isDragging || playerExpanded || gachaSpinning;

  useEffect(() => {
    if (autoPlayPaused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => stepHeroSlideIndex(prev, 1, slideCount));
      setCycleKey((k) => k + 1);
    }, HERO_AUTO_ADVANCE_MS);
    return () => window.clearInterval(timer);
  }, [autoPlayPaused, slideCount]);

  // Unified horizontal touch & mouse drag handlers (never hijacks button clicks or vertical scrolls)
  const beginGesture = useCallback((clientX: number, clientY: number, pointerId: number | null) => {
    gestureRef.current = {
      active: true,
      pointerId,
      startX: clientX,
      startY: clientY,
      startTime: performance.now(),
      lockedAxis: null,
      dragged: false,
    };
  }, []);

  const moveGesture = useCallback((clientX: number, clientY: number) => {
    const g = gestureRef.current;
    if (!g.active) return;
    const dx = clientX - g.startX;
    const dy = clientY - g.startY;

    if (!g.lockedAxis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      g.lockedAxis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      if (g.lockedAxis === 'x') {
        setIsDragging(true);
      }
    }

    if (g.lockedAxis === 'x') {
      g.dragged = true;
      const width = viewportRef.current?.clientWidth || 360;
      const clamped = Math.max(-width * 0.48, Math.min(width * 0.48, dx));
      setDragOffsetPx(clamped);
    }
  }, []);

  const endGesture = useCallback(
    (clientX: number, clientY: number) => {
      const g = gestureRef.current;
      if (!g.active) return;
      const dx = clientX - g.startX;
      const dy = clientY - g.startY;
      const elapsed = performance.now() - g.startTime;
      const width = viewportRef.current?.clientWidth || 360;

      if (g.lockedAxis === 'x') {
        const delta = resolveHeroSwipeDelta(dx, dy, elapsed, width);
        if (delta !== 0) {
          stepSlide(delta);
        }
      }

      g.active = false;
      g.pointerId = null;
      g.lockedAxis = null;
      setIsDragging(false);
      setDragOffsetPx(0);
    },
    [stepSlide]
  );

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (!t) return;
    beginGesture(t.clientX, t.clientY, null);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (!t) return;
    moveGesture(t.clientX, t.clientY);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.changedTouches[0];
    if (!t) {
      gestureRef.current.active = false;
      setIsDragging(false);
      setDragOffsetPx(0);
      return;
    }
    endGesture(t.clientX, t.clientY);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return; // handled natively by touch events
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input')) return;
    beginGesture(e.clientX, e.clientY, e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    if (!gestureRef.current.active || gestureRef.current.pointerId !== e.pointerId) return;
    moveGesture(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    if (!gestureRef.current.active || gestureRef.current.pointerId !== e.pointerId) return;
    endGesture(e.clientX, e.clientY);
  };

  const vinylFeaturedTrack = datasets.vinylTracks[0] || heroTrack;
  const spotlightArtist = datasets.spotlightArtist;
  const activeSlideMeta = HERO_CAROUSEL_SLIDES[activeIndex] || HERO_CAROUSEL_SLIDES[0];

  return (
    <section
      data-testid="omni-music-hero-card"
      data-active-slide={activeSlideMeta.id}
      data-active-index={activeIndex}
      aria-roledescription="carousel"
      aria-label={isVi ? 'Bộ sưu tập nổi bật Omni Music' : 'Omni Music featured showcase'}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="relative space-y-3"
    >
      {/* Horizontal Swipe Viewport (pure compositor translate3d, zero nested backdrop-filter) */}
      <div
        ref={viewportRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={() => {
          gestureRef.current.active = false;
          setIsDragging(false);
          setDragOffsetPx(0);
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          gestureRef.current.active = false;
          setIsDragging(false);
          setDragOffsetPx(0);
        }}
        className="relative rounded-[24px] overflow-hidden border border-white/[0.1] bg-[#0B0B0E] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.92),inset_0_1px_0_rgba(255,255,255,0.12)] touch-pan-y select-none"
      >
        {/* Sliding 5-Panel Track */}
        <div
          data-testid="omni-music-hero-track"
          className="flex w-full"
          style={{
            transform: `translate3d(calc(-${activeIndex * 100}% + ${dragOffsetPx}px), 0, 0)`,
            transition: isDragging ? 'none' : 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* ==================== SLIDE 1: 2026 REWRAP (Warm Espresso-Amber Editorial Collage) ==================== */}
          <article
            data-testid="omni-music-hero-slide-rewrap"
            aria-hidden={activeIndex !== 0}
            className="relative w-full shrink-0 min-h-[364px] sm:min-h-[382px] grid grid-cols-1 md:grid-cols-12 items-stretch overflow-hidden"
            style={{
              background:
                'radial-gradient(ellipse 92% 96% at 14% 12%, rgba(168, 114, 72, 0.34) 0%, rgba(36, 26, 20, 0.72) 48%, #09090B 100%)',
              filter: activeIndex === 0 || isDragging ? 'blur(0px)' : 'blur(6px)',
              opacity: activeIndex === 0 || isDragging ? 1 : 0.58,
              transition: 'filter 480ms cubic-bezier(0.22, 1, 0.36, 1), opacity 480ms ease',
            }}
          >
            {/* Subtle cover atmospheric bloom */}
            {datasets.rewrapTracks[0] && (
              <img
                src={upgradeYouTubeThumbnailUrl(datasets.rewrapTracks[0].cover, datasets.rewrapTracks[0].id)}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                onError={(e) => handleYouTubeThumbError(e.currentTarget, datasets.rewrapTracks[0].id)}
                className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-[0.16] blur-3xl scale-125"
              />
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/55 via-black/25 to-black/35"
            />
            {/* Editorial "26" Corner Numeral Accent */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-6 -left-2 sm:-top-8 sm:left-3 font-display-rounded text-[146px] sm:text-[188px] lg:text-[216px] font-black leading-none tracking-[-0.06em] text-white/[0.08]"
            >
              26
            </div>

            <div className="relative z-10 md:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-5">
              <div className="flex flex-wrap items-center gap-2.5 text-xs font-num-rounded font-bold text-amber-100/75">
                <span>YouTube Music</span>
                <span aria-hidden="true">·</span>
                <span>2026 Rewrap</span>
              </div>

              <div className="space-y-4 mt-auto pt-6 sm:pt-10">
                <div>
                  <h1 className="font-display-rounded text-[30px] sm:text-[40px] lg:text-[44px] font-extrabold text-white tracking-[-0.035em] leading-[1.06] text-balance max-w-md">
                    {isVi ? 'Nhìn lại năm 2026 của bạn' : 'Your yearly rewrap is here'}
                  </h1>
                  {datasets.rewrapTracks[0] && (
                    <p className="mt-2.5 text-xs sm:text-[13.5px] text-white/65 truncate max-w-md">
                      {isVi ? 'Nổi bật hôm nay:' : 'Top pick:'}{' '}
                      <span className="text-white font-bold">{datasets.rewrapTracks[0].title}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{datasets.rewrapTracks[0].artist}</span>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    data-testid="omni-music-hero-play-btn"
                    onClick={() => {
                      if (gachaPool.length > 0) onPlayQueue(gachaPool, safeGachaIdx);
                    }}
                    className="h-11 px-6 rounded-full bg-white hover:bg-zinc-100 text-black text-sm font-bold inline-flex items-center gap-2 transition active:scale-95 cursor-pointer shadow-[0_12px_28px_rgba(0,0,0,0.45)] whitespace-nowrap shrink-0"
                  >
                    <span>{isVi ? 'Nghe ngay' : 'Explore'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    data-testid="omni-music-hero-mode-toggle"
                    onClick={() => {
                      goToSlide(1);
                      onSpinGacha();
                    }}
                    className="h-11 px-5 rounded-full mochy-nested-pill text-sm font-bold text-white inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Dices className="w-4 h-4" />
                    <span>{isVi ? 'Quay Gacha' : 'Spin Gacha'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right: 3-Card Diagonal Cascading Collage */}
            <div className="relative z-10 md:col-span-5 h-[238px] sm:h-[278px] md:h-auto flex items-center justify-center md:justify-end px-6 pb-6 md:py-6 md:pr-8">
              {datasets.rewrapTracks.length > 0 ? (
                <div className="relative w-[262px] sm:w-[294px] h-[222px] sm:h-[268px]">
                  {datasets.rewrapTracks.map((tr, i) => {
                    const posClass =
                      i === 0
                        ? 'right-0 top-1/2 -translate-y-1/2 z-30 w-[162px] h-[162px] sm:w-[186px] sm:h-[186px] rotate-[5deg] hover:rotate-[2deg] hover:scale-[1.03]'
                        : i === 1
                        ? 'left-2 top-0 z-20 w-[126px] h-[126px] sm:w-[144px] sm:h-[144px] -rotate-[9deg] opacity-85 hover:opacity-100 hover:-rotate-[6deg]'
                        : 'left-8 bottom-0 z-10 w-[118px] h-[118px] sm:w-[136px] sm:h-[136px] rotate-[8deg] opacity-72 hover:opacity-100 hover:rotate-[4deg]';
                    return (
                      <button
                        key={`rewrap-${tr.id}`}
                        type="button"
                        data-testid={i === 0 ? 'omni-music-gacha-center-card' : undefined}
                        onClick={() => onPlayQueue(gachaPool, i)}
                        className={`absolute rounded-[16px] overflow-hidden bg-gradient-to-br from-zinc-800/80 via-zinc-900 to-black border border-white/[0.12] shadow-[0_22px_48px_rgba(0,0,0,0.7)] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer group ${posClass}`}
                      >
                        <img
                          src={upgradeYouTubeThumbnailUrl(tr.cover, tr.id)}
                          alt={tr.title}
                          referrerPolicy="no-referrer"
                          onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, tr.id)}
                          onError={(e) => handleYouTubeThumbError(e.currentTarget, tr.id)}
                          className="w-full h-full object-cover data-[letterboxed=true]:scale-[1.32]"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                        {i === 0 && (
                          <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2 text-left">
                            <div className="min-w-0">
                              <div className="font-display-rounded text-[13px] font-bold text-white truncate">
                                {tr.title}
                              </div>
                              <div className="text-[11px] text-white/75 truncate">{tr.artist}</div>
                            </div>
                            <span className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center shrink-0 shadow-lg">
                              {currentTrack?.id === tr.id && isPlaying ? (
                                <Pause className="w-3.5 h-3.5 fill-current" />
                              ) : (
                                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                              )}
                            </span>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex items-center gap-2 text-sm text-zinc-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isVi ? 'Đang tải YouTube Music...' : 'Loading YouTube Music...'}</span>
                </div>
              )}
            </div>
          </article>

          {/* ==================== SLIDE 2: MUSIC GACHA (Nocturnal Emerald-Teal Kinetic Reel) ==================== */}
          <article
            data-testid="omni-music-hero-slide-gacha"
            aria-hidden={activeIndex !== 1}
            className="relative w-full shrink-0 min-h-[364px] sm:min-h-[382px] grid grid-cols-1 md:grid-cols-12 items-stretch overflow-hidden"
            style={{
              background:
                'radial-gradient(ellipse 88% 92% at 18% 20%, rgba(20, 128, 108, 0.34) 0%, rgba(12, 34, 30, 0.72) 48%, #09090B 100%)',
              filter: activeIndex === 1 || isDragging ? 'blur(0px)' : 'blur(6px)',
              opacity: activeIndex === 1 || isDragging ? 1 : 0.58,
              transition: 'filter 480ms cubic-bezier(0.22, 1, 0.36, 1), opacity 480ms ease',
            }}
          >
            {heroTrack && (
              <img
                src={upgradeYouTubeThumbnailUrl(heroTrack.cover, heroTrack.id)}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                onError={(e) => handleYouTubeThumbError(e.currentTarget, heroTrack.id)}
                className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-[0.14] blur-3xl scale-125"
              />
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/55 via-black/25 to-black/35"
            />

            <div className="relative z-10 md:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-5">
              <div className="flex items-center gap-2 text-xs font-num-rounded font-bold text-teal-200/75">
                <span>YouTube Music</span>
                {gachaPool.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {gachaPool.length} {isVi ? 'bài sẵn sàng' : 'tracks ready'}
                    </span>
                  </>
                )}
              </div>

              <div className="space-y-4 my-auto">
                <button
                  type="button"
                  onClick={() => onPlayQueue(gachaPool, safeGachaIdx)}
                  aria-label={isVi ? 'Phát bài Gacha hiện tại' : 'Play current Gacha track'}
                  className="group w-16 h-16 sm:w-20 sm:h-20 rounded-[18px] mochy-nested-pill flex items-center justify-center transition-transform duration-300 hover:scale-[1.04] cursor-pointer"
                >
                  {currentTrack?.id === heroTrack?.id && isPlaying ? (
                    <Pause className="w-8 h-8 sm:w-10 sm:h-10 fill-current text-teal-200" />
                  ) : (
                    <Play className="w-8 h-8 sm:w-10 sm:h-10 fill-current ml-1 text-teal-200" />
                  )}
                </button>

                <div>
                  <div className="font-playful-rounded text-[14px] sm:text-[16px] font-semibold text-teal-200/80">
                    {isVi ? 'Gacha đây!' : 'Music Gacha!'}
                  </div>
                  <h2 className="font-display-rounded text-[30px] sm:text-[40px] font-extrabold text-white tracking-[-0.035em] leading-[1.05] mt-0.5 text-balance">
                    {isVi ? 'Phát ngẫu nhiên' : 'Shuffle Discovery'}
                  </h2>
                  {heroTrack && (
                    <p className="mt-2 text-xs sm:text-[13.5px] text-white/65 truncate max-w-md">
                      {isVi ? 'Đang chọn:' : 'Featured:'}{' '}
                      <span className="text-white font-bold">{heroTrack.title}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{heroTrack.artist}</span>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    data-testid="omni-music-gacha-spin-btn"
                    onClick={onSpinGacha}
                    className="font-playful-rounded h-11 px-5.5 rounded-full bg-white hover:bg-zinc-100 text-black text-[14px] font-bold inline-flex items-center gap-2 transition active:scale-95 cursor-pointer shadow-[0_12px_28px_rgba(0,0,0,0.45)] whitespace-nowrap shrink-0"
                  >
                    <Dices
                      key={gachaRollCount}
                      className={`w-4 h-4 ${gachaSpinning ? 'mochy-dice-rolling' : ''}`}
                    />
                    <span>{isVi ? 'quay thôi!!' : 'spin now!!'}</span>
                  </button>

                  {heroTrack && (
                    <>
                      <button
                        type="button"
                        onClick={() => onToggleLike(heroTrack)}
                        aria-label={isVi ? 'Thích bài hiện tại' : 'Like featured track'}
                        className={`w-11 h-11 rounded-full flex items-center justify-center transition cursor-pointer ${
                          likedIdSet.has(heroTrack.id)
                            ? 'bg-white text-black shadow-lg'
                            : 'mochy-nested-pill text-white'
                        }`}
                      >
                        <AnimatedActionIcon
                          kind="like"
                          active={likedIdSet.has(heroTrack.id)}
                          pulseKey={heroLikePulse}
                          tone="crimson"
                          compact
                        >
                          <Heart className={`w-4 h-4 ${likedIdSet.has(heroTrack.id) ? 'fill-current' : ''}`} />
                        </AnimatedActionIcon>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSaveTrack(heroTrack)}
                        aria-label={isVi ? 'Lưu bài vào playlist' : 'Save to playlist'}
                        className="w-11 h-11 rounded-full mochy-nested-pill text-white flex items-center justify-center transition cursor-pointer"
                      >
                        <BookmarkPlus className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Vertical Cascading Gacha Reel */}
            <div className="relative z-10 md:col-span-5 h-[250px] sm:h-[290px] md:h-auto overflow-hidden flex items-center justify-center md:justify-end px-5 sm:px-8 lg:pr-10 pb-6 md:py-5">
              {heroTrack ? (
                <div
                  className={`relative w-[224px] sm:w-[258px] h-[236px] sm:h-[296px] flex flex-col items-center justify-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    gachaSpinning ? '-translate-y-4 scale-[0.96] opacity-75' : 'translate-y-0 scale-100 opacity-100'
                  }`}
                >
                  {gachaPrevTrack && gachaPrevTrack.id !== heroTrack.id && (
                    <button
                      type="button"
                      onClick={() => {
                        const prevIdx = (safeGachaIdx - 1 + gachaPool.length) % gachaPool.length;
                        onSetGachaIndex(prevIdx);
                      }}
                      aria-label={gachaPrevTrack.title}
                      className="absolute -top-20 inset-x-3 h-24 rounded-[16px] overflow-hidden border border-white/[0.08] opacity-45 hover:opacity-75 transition cursor-pointer"
                    >
                      <img
                        src={upgradeYouTubeThumbnailUrl(gachaPrevTrack.cover, gachaPrevTrack.id)}
                        alt=""
                        referrerPolicy="no-referrer"
                        onError={(e) => handleYouTubeThumbError(e.currentTarget, gachaPrevTrack.id)}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-b from-black/75 to-black/15" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onPlayQueue(gachaPool, safeGachaIdx)}
                    className="relative z-20 w-[216px] h-[216px] sm:w-[250px] sm:h-[250px] rounded-[16px] overflow-hidden bg-zinc-950 border border-white/[0.12] shadow-[0_24px_54px_rgba(0,0,0,0.72)] text-left group cursor-pointer"
                  >
                    <img
                      src={upgradeYouTubeThumbnailUrl(heroTrack.cover, heroTrack.id)}
                      alt={heroTrack.title}
                      referrerPolicy="no-referrer"
                      onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, heroTrack.id)}
                      onError={(e) => handleYouTubeThumbError(e.currentTarget, heroTrack.id)}
                      className="w-full h-full object-cover data-[letterboxed=true]:scale-[1.32] group-hover:scale-[1.04] transition-transform duration-500"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 p-3.5 flex items-end justify-between gap-2.5">
                      <div className="min-w-0">
                        <div className="font-display-rounded text-[15px] font-bold text-white tracking-[-0.02em] truncate">
                          {heroTrack.title}
                        </div>
                        <div className="text-xs text-white/75 truncate mt-0.5">{heroTrack.artist}</div>
                      </div>
                      <span className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center shrink-0 shadow-lg">
                        {currentTrack?.id === heroTrack.id && isPlaying ? (
                          <Pause className="w-4 h-4 fill-current" />
                        ) : (
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        )}
                      </span>
                    </div>
                  </button>

                  {gachaNextTrack && gachaNextTrack.id !== heroTrack.id && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextIdx = (safeGachaIdx + 1) % gachaPool.length;
                        onSetGachaIndex(nextIdx);
                      }}
                      aria-label={gachaNextTrack.title}
                      className="absolute -bottom-20 inset-x-3 h-24 rounded-[16px] overflow-hidden border border-white/[0.08] opacity-45 hover:opacity-75 transition cursor-pointer"
                    >
                      <img
                        src={upgradeYouTubeThumbnailUrl(gachaNextTrack.cover, gachaNextTrack.id)}
                        alt=""
                        referrerPolicy="no-referrer"
                        onError={(e) => handleYouTubeThumbError(e.currentTarget, gachaNextTrack.id)}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-black/15" />
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2 text-sm text-zinc-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isVi ? 'Đang tải YouTube Music...' : 'Loading YouTube Music...'}</span>
                </div>
              )}
            </div>
          </article>

          {/* ==================== SLIDE 3: MIDNIGHT VINYL SESSION (Deep Crimson-Noir Sleeve + Record) ==================== */}
          <article
            data-testid="omni-music-hero-slide-vinyl"
            aria-hidden={activeIndex !== 2}
            className="relative w-full shrink-0 min-h-[364px] sm:min-h-[382px] grid grid-cols-1 md:grid-cols-12 items-stretch overflow-hidden"
            style={{
              background:
                'radial-gradient(ellipse 86% 92% at 80% 35%, rgba(164, 42, 68, 0.34) 0%, rgba(36, 14, 20, 0.7) 48%, #09090B 100%)',
              filter: activeIndex === 2 || isDragging ? 'blur(0px)' : 'blur(6px)',
              opacity: activeIndex === 2 || isDragging ? 1 : 0.58,
              transition: 'filter 480ms cubic-bezier(0.22, 1, 0.36, 1), opacity 480ms ease',
            }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/70 via-black/30 to-transparent"
            />

            <div className="relative z-10 md:col-span-6 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-5">
              <div className="flex items-center gap-2 text-xs font-num-rounded font-bold text-rose-200/80">
                <span>{isVi ? 'Vinyl Session' : 'Vinyl Session'}</span>
                <span aria-hidden="true">·</span>
                <span>{audioCodecBadge}</span>
              </div>

              <div className="space-y-4 mt-auto pt-4">
                <div>
                  <h2 className="font-display-rounded text-[30px] sm:text-[40px] lg:text-[42px] font-extrabold text-white tracking-[-0.035em] leading-[1.06] text-balance">
                    {isVi ? 'Giai điệu đĩa than đêm khuya' : 'Midnight vinyl listening room'}
                  </h2>
                  {vinylFeaturedTrack && (
                    <p className="mt-2.5 text-xs sm:text-[13.5px] text-white/65 truncate max-w-md">
                      {isVi ? 'Đĩa chọn lọc:' : 'Featured pressing:'}{' '}
                      <span className="text-white font-bold">{vinylFeaturedTrack.title}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{vinylFeaturedTrack.artist}</span>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const tracks = datasets.vinylTracks.length > 0 ? datasets.vinylTracks : gachaPool;
                      if (tracks.length > 0) onPlayInVinylStyle(tracks, 0);
                    }}
                    className="h-11 px-6 rounded-full bg-white hover:bg-zinc-100 text-black text-sm font-bold inline-flex items-center gap-2 transition active:scale-95 cursor-pointer shadow-[0_12px_28px_rgba(0,0,0,0.45)] whitespace-nowrap shrink-0"
                  >
                    <Disc3 className="w-4 h-4" />
                    <span>{isVi ? 'Nghe kiểu Vinyl' : 'Play in Vinyl'}</span>
                  </button>
                  {vinylFeaturedTrack && (
                    <button
                      type="button"
                      onClick={() => onSaveTrack(vinylFeaturedTrack)}
                      className="h-11 px-4.5 rounded-full mochy-nested-pill text-sm font-bold text-white inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <BookmarkPlus className="w-4 h-4" />
                      <span>{isVi ? 'Lưu đĩa' : 'Save'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Matte Album Sleeve + Emerging Grooved Spinning Vinyl Disc */}
            <div className="relative z-10 md:col-span-6 h-[238px] sm:h-[278px] md:h-auto flex items-center justify-center px-6 pb-6 md:py-6 md:pr-10">
              {vinylFeaturedTrack ? (
                <button
                  type="button"
                  onClick={() => {
                    const tracks = datasets.vinylTracks.length > 0 ? datasets.vinylTracks : gachaPool;
                    if (tracks.length > 0) onPlayInVinylStyle(tracks, 0);
                  }}
                  aria-label={vinylFeaturedTrack.title}
                  className="group relative w-[264px] sm:w-[318px] h-[196px] sm:h-[234px] flex items-center cursor-pointer"
                >
                  {/* Spinning Grooved Vinyl Record protruding right */}
                  <div
                    className="mochy-vinyl-spin absolute right-1 sm:right-2 w-[178px] h-[178px] sm:w-[216px] sm:h-[216px] rounded-full border border-white/[0.12] shadow-[0_20px_50px_rgba(0,0,0,0.85)] flex items-center justify-center transition-transform duration-500 group-hover:translate-x-2"
                    style={{
                      animationPlayState: activeIndex === 2 ? 'running' : 'paused',
                      background:
                        'radial-gradient(circle at 50% 50%, #18181d 0%, #09090b 38%, #15151a 48%, #070709 64%, #121217 80%, #060608 100%)',
                    }}
                  >
                    <div className="pointer-events-none absolute inset-[6%] rounded-full border border-white/[0.08]" />
                    <div className="pointer-events-none absolute inset-[14%] rounded-full border border-white/[0.05]" />
                    <div className="pointer-events-none absolute inset-[22%] rounded-full border border-white/[0.06]" />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-full opacity-40"
                      style={{
                        background:
                          'conic-gradient(from 25deg, transparent 0deg, rgba(255,255,255,0.22) 26deg, transparent 58deg, transparent 190deg, rgba(255,255,255,0.16) 220deg, transparent 255deg)',
                      }}
                    />
                    <div className="relative w-[44%] h-[44%] rounded-full overflow-hidden ring-2 ring-black/85">
                      <img
                        src={upgradeYouTubeThumbnailUrl(vinylFeaturedTrack.cover, vinylFeaturedTrack.id)}
                        alt=""
                        referrerPolicy="no-referrer"
                        onError={(e) => handleYouTubeThumbError(e.currentTarget, vinylFeaturedTrack.id)}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-black ring-2 ring-white/30" />
                    </div>
                  </div>

                  {/* Matte Front Album Sleeve */}
                  <div className="relative z-10 w-[178px] h-[178px] sm:w-[216px] sm:h-[216px] rounded-[16px] overflow-hidden border border-white/[0.14] bg-zinc-950 shadow-[0_24px_54px_rgba(0,0,0,0.85)]">
                    <img
                      src={upgradeYouTubeThumbnailUrl(vinylFeaturedTrack.cover, vinylFeaturedTrack.id)}
                      alt={vinylFeaturedTrack.title}
                      referrerPolicy="no-referrer"
                      onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, vinylFeaturedTrack.id)}
                      onError={(e) => handleYouTubeThumbError(e.currentTarget, vinylFeaturedTrack.id)}
                      className="w-full h-full object-cover data-[letterboxed=true]:scale-[1.32] group-hover:scale-[1.03] transition-transform duration-500"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-white/[0.06]" />
                    <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2 text-left">
                      <div className="min-w-0">
                        <div className="font-display-rounded text-[13px] font-bold text-white truncate">
                          {vinylFeaturedTrack.title}
                        </div>
                        <div className="text-[11px] text-white/75 truncate">{vinylFeaturedTrack.artist}</div>
                      </div>
                      <span className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center shrink-0 shadow-lg">
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      </span>
                    </div>
                  </div>
                </button>
              ) : (
                <div className="flex items-center gap-2 text-sm text-zinc-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                </div>
              )}
            </div>
          </article>

          {/* ==================== SLIDE 4: BXH THỊNH HÀNH (Deep Cobalt-Steel Ranked Top 3 Podium) ==================== */}
          <article
            data-testid="omni-music-hero-slide-charts"
            aria-hidden={activeIndex !== 3}
            className="relative w-full shrink-0 min-h-[364px] sm:min-h-[382px] grid grid-cols-1 md:grid-cols-12 items-stretch overflow-hidden"
            style={{
              background:
                'radial-gradient(ellipse 90% 90% at 15% 15%, rgba(42, 92, 186, 0.34) 0%, rgba(13, 24, 48, 0.72) 50%, #09090B 100%)',
              filter: activeIndex === 3 || isDragging ? 'blur(0px)' : 'blur(6px)',
              opacity: activeIndex === 3 || isDragging ? 1 : 0.58,
              transition: 'filter 480ms cubic-bezier(0.22, 1, 0.36, 1), opacity 480ms ease',
            }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/55 via-black/25 to-black/35"
            />

            <div className="relative z-10 md:col-span-5 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-5">
              <div className="flex items-center gap-2 text-xs font-num-rounded font-bold text-sky-200/80">
                <span>{isVi ? 'Bảng xếp hạng' : 'Top Charts'}</span>
                <span aria-hidden="true">·</span>
                <span>{isVi ? 'Cập nhật hôm nay' : 'Updated today'}</span>
              </div>

              <div className="space-y-4 mt-auto pt-3">
                <div>
                  <h2 className="font-display-rounded text-[30px] sm:text-[38px] lg:text-[42px] font-extrabold text-white tracking-[-0.035em] leading-[1.06] text-balance">
                    {isVi ? 'Đang dẫn đầu thịnh hành' : 'Leading the charts today'}
                  </h2>
                  <p className="mt-2 text-xs sm:text-[13.5px] text-white/65 max-w-sm">
                    {isVi
                      ? 'Những ca khúc được nghe nhiều nhất trên YouTube Music ngay lúc này.'
                      : 'Most streamed hits rising across YouTube Music right now.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const tracks = datasets.chartTracks.length > 0 ? datasets.chartTracks : gachaPool;
                      if (tracks.length > 0) onPlayQueue(tracks, 0);
                    }}
                    className="h-11 px-6 rounded-full bg-white hover:bg-zinc-100 text-black text-sm font-bold inline-flex items-center gap-2 transition active:scale-95 cursor-pointer shadow-[0_12px_28px_rgba(0,0,0,0.45)] whitespace-nowrap shrink-0"
                  >
                    <TrendingUp className="w-4 h-4" />
                    <span>{isVi ? 'Phát Top Hits' : 'Play Top Hits'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right: Crisp 3-Track Live Ranked Stack */}
            <div className="relative z-10 md:col-span-7 px-6 pb-6 md:py-7 md:pr-8 flex flex-col justify-center gap-2.5">
              {datasets.chartTracks.map((tr, idx) => {
                const active = currentTrack?.id === tr.id;
                return (
                  <button
                    key={`hero-chart-${tr.id}`}
                    type="button"
                    onClick={() => onPlayQueue(datasets.chartTracks, idx)}
                    className={`w-full p-2.5 sm:p-3 rounded-[16px] flex items-center gap-3.5 text-left transition cursor-pointer group ${
                      active
                        ? 'bg-white/[0.14] border border-white/[0.2]'
                        : 'bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08]'
                    }`}
                  >
                    <span className="w-7 text-center font-num-rounded text-base sm:text-lg font-extrabold text-sky-200/90 tabular-nums shrink-0">
                      0{idx + 1}
                    </span>
                    <div className="w-12 h-12 rounded-[12px] overflow-hidden bg-zinc-900 shrink-0 shadow-md">
                      <img
                        src={upgradeYouTubeThumbnailUrl(tr.cover, tr.id)}
                        alt={tr.title}
                        referrerPolicy="no-referrer"
                        onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, tr.id)}
                        onError={(e) => handleYouTubeThumbError(e.currentTarget, tr.id)}
                        className="w-full h-full object-cover data-[letterboxed=true]:scale-[1.32]"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-display-rounded text-[14px] sm:text-[15px] font-bold text-white truncate">
                        {tr.title}
                      </div>
                      <div className="text-xs text-white/65 truncate mt-0.5">{tr.artist}</div>
                    </div>
                    <span className="w-9 h-9 rounded-full bg-white/[0.1] group-hover:bg-white group-hover:text-black text-white flex items-center justify-center shrink-0 transition">
                      {active && isPlaying ? (
                        <Pause className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </article>

          {/* ==================== SLIDE 5: ARTIST SPOTLIGHT & MOSAIC (Deep Plum-Violet Cinema) ==================== */}
          <article
            data-testid="omni-music-hero-slide-spotlight"
            aria-hidden={activeIndex !== 4}
            className="relative w-full shrink-0 min-h-[364px] sm:min-h-[382px] grid grid-cols-1 md:grid-cols-12 items-stretch overflow-hidden"
            style={{
              background:
                'radial-gradient(ellipse 90% 92% at 78% 18%, rgba(132, 68, 186, 0.34) 0%, rgba(30, 16, 46, 0.72) 50%, #09090B 100%)',
              filter: activeIndex === 4 || isDragging ? 'blur(0px)' : 'blur(6px)',
              opacity: activeIndex === 4 || isDragging ? 1 : 0.58,
              transition: 'filter 480ms cubic-bezier(0.22, 1, 0.36, 1), opacity 480ms ease',
            }}
          >
            {spotlightArtist && (
              <img
                src={upgradeYouTubeThumbnailUrl(spotlightArtist.banner, spotlightArtist.featuredRelease.id)}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                onError={(e) => handleYouTubeThumbError(e.currentTarget, spotlightArtist.featuredRelease.id)}
                className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-[0.16] blur-3xl scale-125"
              />
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/65 via-black/30 to-black/25"
            />

            <div className="relative z-10 md:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-5">
              <div className="flex items-center gap-2 text-xs font-num-rounded font-bold text-purple-200/80">
                <span>{isVi ? 'Tiêu điểm nghệ sĩ' : 'Artist Spotlight'}</span>
                <span aria-hidden="true">·</span>
                <span>YouTube Music</span>
              </div>

              <div className="space-y-4 mt-auto pt-4">
                <div>
                  <h2 className="font-display-rounded text-[30px] sm:text-[40px] lg:text-[42px] font-extrabold text-white tracking-[-0.035em] leading-[1.06] text-balance max-w-md">
                    {spotlightArtist
                      ? isVi
                        ? `Không gian của ${spotlightArtist.name}`
                        : `Essential ${spotlightArtist.name}`
                      : isVi
                      ? 'Tuyển tập âm nhạc chọn lọc'
                      : 'Curated soundscape showcase'}
                  </h2>
                  <p className="mt-2 text-xs sm:text-[13.5px] text-white/65 max-w-md">
                    {spotlightArtist
                      ? `${spotlightArtist.trackCount} ${
                          isVi ? 'ca khúc nổi bật sẵn sàng phát ngay' : 'essential tracks ready to stream'
                        }`
                      : isVi
                      ? 'Khám phá loạt bản phối Chill, Pop và Indie mới nhất.'
                      : 'Discover fresh Chill, Pop, and Indie highlights.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const tracks =
                        spotlightArtist && spotlightArtist.topSongs.length > 0
                          ? spotlightArtist.topSongs
                          : datasets.spotlightTracks;
                      if (tracks.length > 0) onPlayQueue(tracks, 0);
                    }}
                    className="h-11 px-6 rounded-full bg-white hover:bg-zinc-100 text-black text-sm font-bold inline-flex items-center gap-2 transition active:scale-95 cursor-pointer shadow-[0_12px_28px_rgba(0,0,0,0.45)] whitespace-nowrap shrink-0"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>{isVi ? 'Phát tuyển tập' : 'Play Essentials'}</span>
                  </button>
                  {spotlightArtist && (
                    <button
                      type="button"
                      onClick={() => onSelectArtist(spotlightArtist)}
                      className="h-11 px-5 rounded-full mochy-nested-pill text-sm font-bold text-white inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>{isVi ? 'Xem nghệ sĩ' : 'View Artist'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Right: 2x2 Mosaic Artwork Grid with Centered Circular Artist Portrait Medallion */}
            <div className="relative z-10 md:col-span-5 h-[236px] sm:h-[272px] md:h-auto flex items-center justify-center md:justify-end px-6 pb-6 md:py-6 md:pr-8">
              <div className="relative w-[224px] h-[224px] sm:w-[258px] sm:h-[258px] grid grid-cols-2 grid-rows-2 gap-2.5">
                {datasets.spotlightTracks.slice(0, 4).map((tr) => (
                  <button
                    key={`spot-${tr.id}`}
                    type="button"
                    onClick={() => onPlayQueue(datasets.spotlightTracks, datasets.spotlightTracks.indexOf(tr))}
                    aria-label={tr.title}
                    className="rounded-[16px] overflow-hidden bg-zinc-950 border border-white/[0.1] shadow-xl group cursor-pointer"
                  >
                    <img
                      src={upgradeYouTubeThumbnailUrl(tr.cover, tr.id)}
                      alt={tr.title}
                      referrerPolicy="no-referrer"
                      onLoad={(e) => handleYouTubeThumbLoad(e.currentTarget, tr.id)}
                      onError={(e) => handleYouTubeThumbError(e.currentTarget, tr.id)}
                      className="w-full h-full object-cover data-[letterboxed=true]:scale-[1.32] group-hover:scale-105 transition-transform duration-500"
                    />
                  </button>
                ))}
                {spotlightArtist && (
                  <button
                    type="button"
                    onClick={() => onSelectArtist(spotlightArtist)}
                    aria-label={spotlightArtist.name}
                    className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[78px] h-[78px] sm:w-[88px] sm:h-[88px] rounded-full overflow-hidden ring-[3px] ring-black border border-white/25 shadow-[0_14px_34px_rgba(0,0,0,0.85)] hover:scale-105 transition-transform cursor-pointer"
                  >
                    <img
                      src={upgradeYouTubeThumbnailUrl(spotlightArtist.avatar, spotlightArtist.featuredRelease.id)}
                      alt={spotlightArtist.name}
                      referrerPolicy="no-referrer"
                      onError={(e) => handleYouTubeThumbError(e.currentTarget, spotlightArtist.featuredRelease.id)}
                      className="w-full h-full object-cover"
                    />
                  </button>
                )}
              </div>
            </div>
          </article>
        </div>
      </div>

      {/* Bottom Swipe Progress Indicator Bar + Style Quick-Jump + Auto-Swipe Pause/Play */}
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-1.5" role="tablist" aria-label={isVi ? 'Chọn phong cách thẻ nổi bật' : 'Choose hero slide'}>
            {HERO_CAROUSEL_SLIDES.map((slide, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-testid={`omni-music-hero-dot-${idx}`}
                  onClick={() => goToSlide(idx)}
                  aria-label={isVi ? slide.labelVi : slide.labelEn}
                  className="py-2 px-0.5 flex items-center cursor-pointer group"
                >
                  <span
                    className={`relative block h-1.5 rounded-full overflow-hidden transition-all duration-300 ${
                      isActive ? 'w-9 bg-white/25' : 'w-2 bg-white/25 group-hover:bg-white/45'
                    }`}
                  >
                    {isActive && (
                      <span
                        key={`${idx}-${cycleKey}-${autoPlayPaused ? 'p' : 'r'}`}
                        className="absolute inset-y-0 left-0 rounded-full"
                        style={{
                          backgroundColor: slide.accentHex,
                          width: autoPlayPaused ? '100%' : undefined,
                          animation: autoPlayPaused
                            ? 'none'
                            : `omniHeroProgress ${HERO_AUTO_ADVANCE_MS}ms linear forwards`,
                        }}
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          <span className="text-[11.5px] font-medium text-zinc-400 truncate">
            {isVi ? activeSlideMeta.labelVi : activeSlideMeta.labelEn}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="omni-music-hero-prev"
            onClick={() => stepSlide(-1)}
            aria-label={isVi ? 'Vuốt về thẻ trước' : 'Previous slide'}
            className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.08] text-zinc-300 hover:text-white flex items-center justify-center transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-testid="omni-music-hero-next"
            onClick={() => stepSlide(1)}
            aria-label={isVi ? 'Vuốt sang thẻ sau' : 'Next slide'}
            className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.08] text-zinc-300 hover:text-white flex items-center justify-center transition cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-testid="omni-music-hero-autoplay-toggle"
            onClick={() => setAutoPlay((v) => !v)}
            aria-pressed={autoPlay}
            aria-label={
              autoPlay
                ? isVi
                  ? 'Tạm dừng tự động vuốt ngang'
                  : 'Pause auto-swipe'
                : isVi
                ? 'Bật tự động vuốt ngang'
                : 'Resume auto-swipe'
            }
            className="h-8 px-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.08] text-[11px] font-semibold text-zinc-300 hover:text-white inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            {autoPlay ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
            <span className="hidden sm:inline">{autoPlay ? (isVi ? 'Tự động' : 'Auto') : (isVi ? 'Đang dừng' : 'Paused')}</span>
          </button>
        </div>
      </div>
    </section>
  );
};
