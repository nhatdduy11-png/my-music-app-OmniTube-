import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { computeFloatingMenuPosition } from '../utils/floatingMenuPosition';

const FLOATING_MENU_OPEN_EVENT = 'omnitube:floating-menu-open';

interface YouTubeFloatingMenuProps {
  open: boolean;
  anchorEl: HTMLElement | null;
  onClose: () => void;
  children: React.ReactNode;
  /** Preferred horizontal alignment relative to anchor button (default: 'right') */
  align?: 'right' | 'left';
  /** Preferred vertical side relative to anchor button (default: 'bottom') */
  side?: 'bottom' | 'top';
  /** Gap in px between anchor and menu (default: 8) */
  gapPx?: number;
  /** Optional width/className for the floating surface */
  className?: string;
  /** Optional test id rendered directly on the menu surface */
  testId?: string;
  /** Optional aria-label for menu/dialog accessibility */
  ariaLabel?: string;
  /** Whether distant scrolling closes the menu once anchor moves significantly or off-screen (default: true) */
  closeOnScroll?: boolean;
}

/**
 * Portal-rendered, viewport-clamped floating menu / popover surface.
 * - Escapes overflow-hidden cards, horizontal carousels, sticky/backdrop-blur headers,
 *   and CSS transform stacking contexts so 3-dot menus and Notifications NEVER clip or hide behind cards.
 * - Coordinates globally so opening a new floating menu automatically closes any other open menu.
 * - Tracks anchor smoothly on slight momentum scroll and auto-closes if anchor scrolls away.
 */
export const YouTubeFloatingMenu: React.FC<YouTubeFloatingMenuProps> = ({
  open,
  anchorEl,
  onClose,
  children,
  align = 'right',
  side = 'bottom',
  gapPx = 8,
  className = '',
  testId,
  ariaLabel,
  closeOnScroll = true,
}) => {
  const instanceId = useId();
  const menuRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const openedAtRef = useRef<number>(0);

  const [pos, setPos] = useState<{
    top: number;
    left: number;
    transformOrigin: string;
    ready: boolean;
  }>({
    top: -9999,
    left: -9999,
    transformOrigin: 'top right',
    ready: false,
  });

  useLayoutEffect(() => {
    if (!open || !anchorEl || typeof window === 'undefined') {
      setPos((p) => (p.ready ? { ...p, ready: false } : p));
      return;
    }

    openedAtRef.current = performance.now();

    // Notify all other floating menus to close so two popovers never overlap
    window.dispatchEvent(new CustomEvent(FLOATING_MENU_OPEN_EVENT, { detail: instanceId }));

    const updatePosition = () => {
      const menuEl = menuRef.current;
      if (!anchorEl.isConnected) {
        onCloseRef.current();
        return;
      }
      const anchorRect = anchorEl.getBoundingClientRect();
      // If anchor scrolled completely out of the visible viewport, dismiss cleanly
      if (
        closeOnScroll &&
        (anchorRect.bottom < 0 ||
          anchorRect.top > window.innerHeight ||
          anchorRect.right < 0 ||
          anchorRect.left > window.innerWidth)
      ) {
        onCloseRef.current();
        return;
      }

      const menuRect = menuEl?.getBoundingClientRect();
      const menuWidth = menuRect && menuRect.width > 0 ? menuRect.width : 240;
      const menuHeight = menuRect && menuRect.height > 0 ? menuRect.height : 180;

      const computed = computeFloatingMenuPosition({
        anchor: anchorRect,
        menuWidth,
        menuHeight,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        preferredAlign: align,
        preferredSide: side,
        gapPx,
        edgePaddingPx: 12,
      });

      setPos({
        top: computed.top,
        left: computed.left,
        transformOrigin: computed.transformOrigin,
        ready: true,
      });
    };

    updatePosition();
    const raf = window.requestAnimationFrame(updatePosition);

    const onResize = () => updatePosition();
    const onScroll = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return; // Allow scrolling inside scrollable popovers (e.g. notifications list)
      }
      // During slight scroll/momentum, smoothly keep menu glued to its anchor (closes automatically if anchor scrolls off-screen)
      updatePosition();
    };

    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open, anchorEl, align, side, gapPx, closeOnScroll, instanceId]);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;

    const handleOtherMenuOpen = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail && detail !== instanceId) {
        onCloseRef.current();
      }
    };

    const handleOutsideInteraction = (e: Event) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target)) return;
      if (anchorEl?.contains(target)) return;
      // Ignore synthetic click immediately following the open tick
      if (e.type === 'click' && performance.now() - openedAtRef.current < 80) return;
      onCloseRef.current();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
      }
    };

    window.addEventListener(FLOATING_MENU_OPEN_EVENT, handleOtherMenuOpen);
    document.addEventListener('mousedown', handleOutsideInteraction, true);
    document.addEventListener('touchstart', handleOutsideInteraction, true);
    document.addEventListener('click', handleOutsideInteraction, true);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener(FLOATING_MENU_OPEN_EVENT, handleOtherMenuOpen);
      document.removeEventListener('mousedown', handleOutsideInteraction, true);
      document.removeEventListener('touchstart', handleOutsideInteraction, true);
      document.removeEventListener('click', handleOutsideInteraction, true);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open, anchorEl, instanceId]);

  if (!open || !anchorEl || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={ariaLabel}
      data-testid={testId}
      onClick={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        top: `${pos.top}px`,
        left: `${pos.left}px`,
        transformOrigin: pos.transformOrigin,
        visibility: pos.ready ? 'visible' : 'hidden',
        zIndex: 230,
      }}
      className={`yt-menu-pop ${className}`}
    >
      {children}
    </div>,
    document.body
  );
};
