/**
 * Pure viewport-clamped floating menu positioning math for OmniTube popovers,
 * 3-dot action menus, and the Notifications panel.
 * Ensures menus NEVER overflow or clip off Desktop, iPad, or Mobile viewports.
 */

export interface AnchorRectLike {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

export interface FloatingMenuPositionInput {
  anchor: AnchorRectLike;
  menuWidth: number;
  menuHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  preferredAlign?: 'right' | 'left';
  preferredSide?: 'bottom' | 'top';
  gapPx?: number;
  edgePaddingPx?: number;
}

export interface FloatingMenuPositionResult {
  top: number;
  left: number;
  side: 'bottom' | 'top';
  transformOrigin: string;
}

export function computeFloatingMenuPosition(
  input: FloatingMenuPositionInput
): FloatingMenuPositionResult {
  const {
    anchor,
    menuWidth,
    menuHeight,
    viewportWidth,
    viewportHeight,
    preferredAlign = 'right',
    preferredSide = 'bottom',
    gapPx = 8,
    edgePaddingPx = 12,
  } = input;

  const safeW = Math.max(0, Math.min(menuWidth, viewportWidth - edgePaddingPx * 2));
  const safeH = Math.max(0, Math.min(menuHeight, viewportHeight - edgePaddingPx * 2));

  // Horizontal alignment: align right edge with anchor right (typical for 3-dot & Bell icons),
  // then strictly clamp inside [edgePaddingPx, viewportWidth - safeW - edgePaddingPx]
  const rawLeft = preferredAlign === 'left' ? anchor.left : anchor.right - safeW;
  const maxLeft = Math.max(edgePaddingPx, viewportWidth - safeW - edgePaddingPx);
  const left = Math.round(Math.min(maxLeft, Math.max(edgePaddingPx, rawLeft)));

  // Vertical placement: prefer bottom (or top), automatically flip if there isn't enough room
  const spaceBelow = viewportHeight - anchor.bottom - gapPx - edgePaddingPx;
  const spaceAbove = anchor.top - gapPx - edgePaddingPx;

  let side: 'bottom' | 'top' = preferredSide;
  if (preferredSide === 'bottom' && spaceBelow < safeH && spaceAbove > spaceBelow) {
    side = 'top';
  } else if (preferredSide === 'top' && spaceAbove < safeH && spaceBelow > spaceAbove) {
    side = 'bottom';
  }

  const rawTop =
    side === 'bottom' ? anchor.bottom + gapPx : anchor.top - gapPx - safeH;
  const maxTop = Math.max(edgePaddingPx, viewportHeight - safeH - edgePaddingPx);
  const top = Math.round(Math.min(maxTop, Math.max(edgePaddingPx, rawTop)));

  const anchorCenterX = anchor.left + anchor.width / 2;
  const originX =
    safeW > 0
      ? Math.round(Math.max(12, Math.min(safeW - 12, anchorCenterX - left)))
      : 0;
  const originY = side === 'bottom' ? '0%' : '100%';

  return {
    top,
    left,
    side,
    transformOrigin: `${originX}px ${originY}`,
  };
}
