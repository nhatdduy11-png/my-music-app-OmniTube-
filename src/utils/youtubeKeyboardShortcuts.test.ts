import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveYouTubeShortcut,
  stepPlaybackRate,
} from './youtubeKeyboardShortcuts';

test('resolveYouTubeShortcut maps core YouTube Web playback and navigation shortcuts accurately', () => {
  const watchCtx = { isWatchView: true, hasActiveMedia: true };

  assert.deepEqual(resolveYouTubeShortcut({ key: 'k' }, watchCtx), { type: 'togglePlay' });
  assert.deepEqual(resolveYouTubeShortcut({ key: ' ' }, watchCtx), { type: 'togglePlay' });
  assert.deepEqual(resolveYouTubeShortcut({ key: 'j' }, watchCtx), { type: 'seekBy', seconds: -10 });
  assert.deepEqual(resolveYouTubeShortcut({ key: 'l' }, watchCtx), { type: 'seekBy', seconds: 10 });
  assert.deepEqual(resolveYouTubeShortcut({ key: 'ArrowLeft' }, watchCtx), { type: 'seekBy', seconds: -5 });
  assert.deepEqual(resolveYouTubeShortcut({ key: 'ArrowRight' }, watchCtx), { type: 'seekBy', seconds: 5 });
  assert.deepEqual(resolveYouTubeShortcut({ key: 'ArrowUp' }, watchCtx), { type: 'adjustVolume', delta: 5 });
  assert.deepEqual(resolveYouTubeShortcut({ key: 'ArrowDown' }, watchCtx), { type: 'adjustVolume', delta: -5 });
  assert.deepEqual(resolveYouTubeShortcut({ key: 'm' }, watchCtx), { type: 'toggleMute' });
  assert.deepEqual(resolveYouTubeShortcut({ key: 'f' }, watchCtx), { type: 'toggleFullscreen' });
  assert.deepEqual(resolveYouTubeShortcut({ key: 't' }, watchCtx), { type: 'toggleTheater' });
  assert.deepEqual(resolveYouTubeShortcut({ key: 'i' }, watchCtx), { type: 'toggleMiniPlayer' });
  assert.deepEqual(resolveYouTubeShortcut({ key: 'c' }, watchCtx), { type: 'toggleCaptions' });
  assert.deepEqual(resolveYouTubeShortcut({ key: '5' }, watchCtx), { type: 'seekPercent', percent: 50 });
  assert.deepEqual(resolveYouTubeShortcut({ key: 'N', shiftKey: true }, watchCtx), { type: 'playNext' });
  assert.deepEqual(resolveYouTubeShortcut({ key: '>', shiftKey: true }, watchCtx), {
    type: 'adjustPlaybackRate',
    delta: 0.25,
  });
  assert.deepEqual(resolveYouTubeShortcut({ key: '<', shiftKey: true }, watchCtx), {
    type: 'adjustPlaybackRate',
    delta: -0.25,
  });
  assert.deepEqual(resolveYouTubeShortcut({ key: '/' }, watchCtx), { type: 'focusSearch' });
  assert.deepEqual(resolveYouTubeShortcut({ key: '?', shiftKey: true }, watchCtx), {
    type: 'toggleShortcutsHelp',
  });
});

test('resolveYouTubeShortcut ignores editable targets and modifier combos, and respects non-Watch browse views', () => {
  const watchCtx = { isWatchView: true, hasActiveMedia: true };
  // Never hijack typing in inputs/comment boxes
  assert.equal(resolveYouTubeShortcut({ key: 'k', isEditableTarget: true }, watchCtx), null);
  assert.equal(resolveYouTubeShortcut({ key: '/', isEditableTarget: true }, watchCtx), null);
  assert.deepEqual(resolveYouTubeShortcut({ key: 'Escape', isEditableTarget: true }, watchCtx), {
    type: 'escape',
  });

  // Never hijack browser Ctrl/Cmd/Alt shortcuts
  assert.equal(resolveYouTubeShortcut({ key: 'f', ctrlKey: true }, watchCtx), null);
  assert.equal(resolveYouTubeShortcut({ key: 't', metaKey: true }, watchCtx), null);

  // On Home feed without active media, only global shortcuts (/ and ?) fire
  const homeCtx = { isWatchView: false, hasActiveMedia: false };
  assert.deepEqual(resolveYouTubeShortcut({ key: '/' }, homeCtx), { type: 'focusSearch' });
  assert.equal(resolveYouTubeShortcut({ key: 'k' }, homeCtx), null);
  assert.equal(resolveYouTubeShortcut({ key: 'ArrowDown' }, homeCtx), null);

  // On Home feed WITH MiniPlayer active, k/j/l/m/i control MiniPlayer without hijacking Arrow scrolling
  const miniCtx = { isWatchView: false, hasActiveMedia: true };
  assert.deepEqual(resolveYouTubeShortcut({ key: 'k' }, miniCtx), { type: 'togglePlay' });
  assert.deepEqual(resolveYouTubeShortcut({ key: 'i' }, miniCtx), { type: 'toggleMiniPlayer' });
  assert.equal(resolveYouTubeShortcut({ key: 'ArrowDown' }, miniCtx), null);
});

test('stepPlaybackRate steps smoothly across standard YouTube speed stops and clamps bounds', () => {
  assert.equal(stepPlaybackRate(1, 0.25), 1.25);
  assert.equal(stepPlaybackRate(1, -0.25), 0.75);
  assert.equal(stepPlaybackRate(2, 0.25), 2);
  assert.equal(stepPlaybackRate(0.25, -0.25), 0.25);
});
