import React, { useEffect, useRef } from 'react';

function setCssProgress(element: HTMLElement | null, progress: number): void {
  if (!element) return;
  const bounded = Math.min(1, Math.max(0, progress));
  element.style.transform = `scaleX(${bounded})`;
}

interface RafAudioProgressProps {
  audioRef: React.RefObject<HTMLAudioElement | null>;
  duration: number;
  isPlaying: boolean;
  className?: string;
  testId?: string;
}

export const RafAudioProgress = React.memo<RafAudioProgressProps>(
  ({ audioRef, duration, isPlaying, className = '', testId }) => {
    const fillRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
      let frame = 0;
      const update = () => {
        const audio = audioRef.current;
        const position = audio?.currentTime || 0;
        setCssProgress(fillRef.current, duration > 0 ? position / duration : 0);
        if (isPlaying) frame = window.requestAnimationFrame(update);
      };
      update();
      return () => {
        if (frame) window.cancelAnimationFrame(frame);
      };
    }, [audioRef, duration, isPlaying]);

    return React.createElement('div', {
      ref: fillRef,
      'data-testid': testId,
      'aria-hidden': 'true',
      className,
      style: { transform: 'scaleX(0)', transformOrigin: 'left center' },
    });
  }
);
