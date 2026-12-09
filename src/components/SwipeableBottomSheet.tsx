import React from 'react';
import { useSwipeDownSheet, type UseSwipeDownSheetResult } from '../hooks/useSwipeDownSheet';

interface SheetDragHandleBarProps {
  dragHandleProps: UseSwipeDownSheetResult['dragHandleProps'];
  isDragging: boolean;
  className?: string;
  barClassName?: string;
  testId?: string;
}

/**
 * Tactile, generously-sized touch hit target around the small white/light
 * bottom-sheet grab handle. Sets touch-action: none to prevent mobile browser
 * pull-to-refresh from hijacking downward drags.
 */
export const SheetDragHandleBar: React.FC<SheetDragHandleBarProps> = ({
  dragHandleProps,
  isDragging,
  className = 'pt-2 pb-1.5',
  barClassName = 'w-10 h-1 rounded-full bg-white/35',
  testId = 'yt-sheet-drag-handle',
}) => (
  <div
    data-testid={testId}
    data-dragging={isDragging ? 'true' : 'false'}
    {...dragHandleProps}
    className={`w-full flex items-center justify-center shrink-0 touch-none select-none cursor-grab active:cursor-grabbing group/handle ${className}`}
  >
    <span
      aria-hidden="true"
      className={`block transition-all duration-150 ${barClassName} ${
        isDragging
          ? 'bg-white/80 scale-x-[1.18]'
          : 'group-hover/handle:bg-white/55'
      }`}
    />
  </div>
);

interface SwipeableBottomSheetProps {
  enabled?: boolean;
  onClose: () => void;
  className?: string;
  role?: React.AriaRole;
  ariaLabel?: string;
  ariaModal?: boolean;
  testId?: string;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  children: (swipe: UseSwipeDownSheetResult) => React.ReactNode;
}

/**
 * Clean wrapper component so even conditionally rendered sheet blocks
 * (such as renderVideoDetailsPanel('mobile')) get isolated hook state
 * without violating Rules of Hooks.
 */
export const SwipeableBottomSheet: React.FC<SwipeableBottomSheetProps> = ({
  enabled = true,
  onClose,
  className,
  role,
  ariaLabel,
  ariaModal,
  testId,
  onClick,
  children,
}) => {
  const swipe = useSwipeDownSheet({ enabled, onClose });

  return (
    <div
      ref={swipe.sheetRef}
      data-testid={testId}
      data-sheet-dragging={swipe.isDragging ? 'true' : 'false'}
      role={role}
      aria-label={ariaLabel}
      aria-modal={ariaModal}
      onClick={onClick}
      style={swipe.sheetStyle}
      className={className}
    >
      {children(swipe)}
    </div>
  );
};
