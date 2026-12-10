import React, { useCallback, useRef, useState } from 'react';
import { computeLiquidSliderValue } from '../utils/omniMusicLogic';

interface CustomLiquidSliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (nextValue: number) => void;
  ariaLabel: string;
  orientation?: 'horizontal' | 'vertical';
  testId?: string;
  className?: string;
  /** Optional subtle ambient accent tint for active glow */
  glowColor?: string;
}

/**
 * Custom Liquid Glass touch & pointer scrub slider (ZERO native <input type="range">).
 * Rests at a sleek 4px track and expands smoothly to 8px with a soft luminous glow
 * on hover, touch, or active dragging.
 */
export const CustomLiquidSlider = React.memo<CustomLiquidSliderProps>(({
  value,
  min,
  max,
  step = 0.5,
  onChange,
  ariaLabel,
  orientation = 'horizontal',
  testId,
  className = '',
  glowColor = 'rgba(255, 255, 255, 0.42)',
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const safeSpan = Math.max(0.0001, max - min);
  const pct = Math.max(0, Math.min(100, ((value - min) / safeSpan) * 100));
  const expanded = isDragging || isHovered;
  const isVertical = orientation === 'vertical';

  const commitPointerPosition = useCallback(
    (clientX: number, clientY: number) => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect) return;
      const next = computeLiquidSliderValue(
        isVertical ? clientY : clientX,
        isVertical ? rect.top : rect.left,
        isVertical ? rect.height : rect.width,
        min,
        max,
        step,
        isVertical
      );
      onChange(next);
    },
    [isVertical, min, max, step, onChange]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setIsDragging(true);
    commitPointerPosition(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    e.preventDefault();
    commitPointerPosition(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    setIsDragging(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const bigStep = Math.max(step * 5, (max - min) * 0.08);
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(Math.min(max, Number((value + step).toFixed(4))));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(Math.max(min, Number((value - step).toFixed(4))));
    } else if (e.key === 'PageUp') {
      e.preventDefault();
      onChange(Math.min(max, Number((value + bigStep).toFixed(4))));
    } else if (e.key === 'PageDown') {
      e.preventDefault();
      onChange(Math.max(min, Number((value - bigStep).toFixed(4))));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(min);
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(max);
    }
  };

  if (isVertical) {
    return (
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        data-testid={testId}
        data-dragging={isDragging ? 'true' : 'false'}
        aria-label={ariaLabel}
        aria-orientation="vertical"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Number(value.toFixed(2))}
        onPointerEnter={() => setIsHovered(true)}
        onPointerLeave={() => {
          setIsHovered(false);
          setIsDragging(false);
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
        className={`relative w-8 h-28 flex items-center justify-center touch-none select-none cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-full ${className}`}
      >
        <div
          className={`relative h-full rounded-full bg-white/[0.14] overflow-hidden transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            expanded ? 'w-[8px]' : 'w-[4px]'
          }`}
          style={{
            boxShadow: expanded ? `0 0 14px ${glowColor}` : 'none',
          }}
        >
          <div
            className="absolute bottom-0 inset-x-0 rounded-full bg-white transition-[height] duration-75"
            style={{ height: `${pct}%` }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      data-testid={testId}
      data-dragging={isDragging ? 'true' : 'false'}
      data-expanded={expanded ? 'true' : 'false'}
      aria-label={ariaLabel}
      aria-orientation="horizontal"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Number(value.toFixed(2))}
      onPointerEnter={() => setIsHovered(true)}
      onPointerLeave={() => {
        setIsHovered(false);
        setIsDragging(false);
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={handleKeyDown}
      className={`relative w-full h-7 flex items-center touch-none select-none cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-white/50 rounded-full ${className}`}
    >
      {/* Sleek 4px track that smoothly swells to 8px with subtle luminous glow on touch/hover/drag */}
      <div
        className={`relative w-full rounded-full bg-white/[0.16] overflow-hidden transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          expanded ? 'h-[8px] bg-white/[0.22]' : 'h-[4px]'
        }`}
        style={{
          boxShadow: expanded ? `0 0 18px ${glowColor}` : 'none',
        }}
      >
        <div
          className="h-full rounded-full bg-white transition-[width,box-shadow] duration-100"
          style={{
            width: `${pct}%`,
            boxShadow: expanded ? `0 0 12px rgba(255, 255, 255, 0.65)` : 'none',
          }}
        />
      </div>
    </div>
  );
});
