import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMobileHeaderScrollState,
  computeWatchScrollDockState,
  computeMobileTopNavVisibility,
  shouldCollapseMobileSearchOnNavigate,
  computeMobileTopSpacerHeightPx,
} from './mobileNavScrollLogic';

test('computeMobileHeaderScrollState stays visible near top, collapses on scroll down, and reveals on scroll up', () => {
  // At rest near top -> always visible
  const atTop = computeMobileHeaderScrollState({
    currentScrollTop: 8,
    lastScrollTop: 0,
    currentlyHidden: true,
  });
  assert.equal(atTop.hidden, false);

  // Scrolling down past threshold -> collapses
  const scrolledDown = computeMobileHeaderScrollState({
    currentScrollTop: 120,
    lastScrollTop: 60,
    currentlyHidden: false,
  });
  assert.equal(scrolledDown.hidden, true);
  assert.equal(scrolledDown.nextLastScrollTop, 120);

  // Micro-jitter (+2px) -> preserves hidden state without flickering
  const jitter = computeMobileHeaderScrollState({
    currentScrollTop: 122,
    lastScrollTop: 120,
    currentlyHidden: true,
  });
  assert.equal(jitter.hidden, true);

  // Scrolling back up by >= 6px -> reveals immediately
  const scrolledUp = computeMobileHeaderScrollState({
    currentScrollTop: 105,
    lastScrollTop: 120,
    currentlyHidden: true,
  });
  assert.equal(scrolledUp.hidden, false);
  assert.equal(scrolledUp.nextLastScrollTop, 105);
});

test('computeWatchScrollDockState tracks mobile Watch Up-Next chip docking cleanly', () => {
  assert.deepEqual(computeWatchScrollDockState({ scrollTop: 0 }), {
    isDocked: false,
    dockProgress: 0,
  });

  const mid = computeWatchScrollDockState({ scrollTop: 90, dockThresholdPx: 180 });
  assert.equal(mid.isDocked, false);
  assert.equal(mid.dockProgress, 0.5);

  const docked = computeWatchScrollDockState({ scrollTop: 220, dockThresholdPx: 180 });
  assert.equal(docked.isDocked, true);
  assert.equal(docked.dockProgress, 1);

  // Handles negative/NaN defensively
  assert.deepEqual(computeWatchScrollDockState({ scrollTop: -20 }), {
    isDocked: false,
    dockProgress: 0,
  });
});

test('computeMobileTopNavVisibility keeps top bar visible in Watch, hides in Shorts/Channel, and elevates z-index for search & popovers', () => {
  // Mobile Watch: top bar stays steadily visible & top spacer stays active even if previously scroll-hidden
  assert.deepEqual(
    computeMobileTopNavVisibility({
      activeView: 'watch',
      mobileHeaderHidden: true,
      mobileSearchOpen: false,
      hasActiveOverlay: false,
    }),
    {
      isHiddenByRoute: false,
      isCollapsed: false,
      showTopSpacer: true,
      zIndexClass: 'z-30',
    }
  );

  // Shorts & Channel remain full-bleed (hidden outer mobile top bar)
  assert.equal(
    computeMobileTopNavVisibility({
      activeView: 'shorts',
      mobileHeaderHidden: false,
      mobileSearchOpen: false,
      hasActiveOverlay: false,
    }).isHiddenByRoute,
    true
  );
  assert.equal(
    computeMobileTopNavVisibility({
      activeView: 'channel',
      mobileHeaderHidden: false,
      mobileSearchOpen: false,
      hasActiveOverlay: false,
    }).isHiddenByRoute,
    true
  );
  assert.equal(
    computeMobileTopNavVisibility({
      activeView: 'omniMusic',
      mobileHeaderHidden: false,
      mobileSearchOpen: false,
      hasActiveOverlay: false,
    }).isHiddenByRoute,
    true
  );

  // Opening mobile search overrides scroll collapse and elevates stacking context above sticky elements
  assert.deepEqual(
    computeMobileTopNavVisibility({
      activeView: 'home',
      mobileHeaderHidden: true,
      mobileSearchOpen: true,
      hasActiveOverlay: false,
    }),
    {
      isHiddenByRoute: false,
      isCollapsed: false,
      showTopSpacer: true,
      zIndexClass: 'z-[60]',
    }
  );

  // Active dropdown/popover on desktop or mobile also elevates stacking context
  assert.equal(
    computeMobileTopNavVisibility({
      activeView: 'watch',
      mobileHeaderHidden: false,
      mobileSearchOpen: true,
      hasActiveOverlay: false,
    }).zIndexClass,
    'z-[60]'
  );
});

test('shouldCollapseMobileSearchOnNavigate collapses search bar when clicking a video into Watch or switching tabs', () => {
  assert.equal(shouldCollapseMobileSearchOnNavigate('watch'), true);
  assert.equal(shouldCollapseMobileSearchOnNavigate('home'), true);
  assert.equal(shouldCollapseMobileSearchOnNavigate('shorts'), true);
  assert.equal(shouldCollapseMobileSearchOnNavigate('channel'), true);
  assert.equal(shouldCollapseMobileSearchOnNavigate('library'), true);
  assert.equal(shouldCollapseMobileSearchOnNavigate('explore'), false);
});

test('computeMobileTopSpacerHeightPx matches exact mobile header height across views and search states', () => {
  assert.equal(
    computeMobileTopSpacerHeightPx({ activeView: 'watch', mobileSearchOpen: false }),
    44
  );
  assert.equal(
    computeMobileTopSpacerHeightPx({ activeView: 'home', mobileSearchOpen: false }),
    76
  );
  assert.equal(
    computeMobileTopSpacerHeightPx({ activeView: 'explore', mobileSearchOpen: true }),
    44
  );
  assert.equal(
    computeMobileTopSpacerHeightPx({ activeView: 'explore', mobileSearchOpen: false }),
    76
  );
  assert.equal(
    computeMobileTopSpacerHeightPx({ activeView: 'library', mobileSearchOpen: false }),
    44
  );
});



