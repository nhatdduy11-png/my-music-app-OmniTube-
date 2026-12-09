import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ICON_MOTION_SPECS,
  buildIconSpringKeyframes,
  evaluateToggleMotionTransition,
  generateIconBurstSparks,
  resolveIconBurstColors,
} from './iconMicroInteractionPhysics';

test('generateIconBurstSparks returns evenly distributed polar sparks for celebratory actions and empty for non-burst actions', () => {
  const likeSparks = generateIconBurstSparks('like');
  assert.equal(likeSparks.length, 8);
  assert.equal(likeSparks[0].color, '#ff3b5c');
  assert.equal(likeSparks[1].color, '#fda4af');
  assert.ok(likeSparks[0].distancePx > likeSparks[1].distancePx);

  const compactLike = generateIconBurstSparks('like', { compact: true });
  assert.equal(compactLike.length, 6);
  assert.ok(compactLike[0].distancePx <= 14, 'compact sparks stay cleanly inside rounded cards');

  const dislikeSparks = generateIconBurstSparks('dislike');
  assert.equal(dislikeSparks.length, 0);

  const shareSparks = generateIconBurstSparks('share');
  assert.equal(shareSparks.length, 0);
});

test('evaluateToggleMotionTransition never triggers on mount, bursts on activation, and softens on deactivation', () => {
  assert.deepEqual(
    evaluateToggleMotionTransition({ kind: 'like', prevActive: undefined, nextActive: true }),
    { mode: null, shouldBurst: false }
  );

  assert.deepEqual(
    evaluateToggleMotionTransition({ kind: 'like', prevActive: true, nextActive: true }),
    { mode: null, shouldBurst: false }
  );

  assert.deepEqual(
    evaluateToggleMotionTransition({ kind: 'like', prevActive: false, nextActive: true }),
    { mode: 'activate', shouldBurst: true }
  );

  assert.deepEqual(
    evaluateToggleMotionTransition({ kind: 'like', prevActive: true, nextActive: false }),
    { mode: 'deactivate', shouldBurst: false }
  );

  assert.deepEqual(
    evaluateToggleMotionTransition({ kind: 'dislike', prevActive: false, nextActive: true }),
    { mode: 'activate', shouldBurst: false }
  );
});

test('buildIconSpringKeyframes produces densely-sampled C1 curves ending on snap-free identity geometry', () => {
  const likeFrames = buildIconSpringKeyframes('like', 'activate');
  assert.equal(likeFrames.length, 17);
  assert.equal(likeFrames[0].offset, 0);
  assert.equal(likeFrames[likeFrames.length - 1].offset, 1);
  assert.equal(
    likeFrames[likeFrames.length - 1].transform,
    'translate3d(0px, 0px, 0px) scale(1, 1) rotate(0deg)'
  );
  // Peak around index 3..5 should scale UP cleanly above 1.15
  assert.ok(likeFrames.some((f) => /scale\(1\.[12]\d/.test(f.transform)));

  // Ambient ends cleanly on 45deg (8-fold rotational symmetry of SunMedium => zero visual snap!)
  const ambientFrames = buildIconSpringKeyframes('ambient', 'activate');
  assert.equal(
    ambientFrames[ambientFrames.length - 1].transform,
    'translate3d(0px, 0px, 0px) scale(1, 1) rotate(45deg)'
  );

  // Repeat ends cleanly on 360deg === 0deg
  const repeatFrames = buildIconSpringKeyframes('repeat', 'activate');
  assert.equal(
    repeatFrames[repeatFrames.length - 1].transform,
    'translate3d(0px, 0px, 0px) scale(1, 1) rotate(360deg)'
  );

  // Deactivate produces gentle dip ending at neutral identity
  const unlikeFrames = buildIconSpringKeyframes('like', 'deactivate');
  assert.equal(unlikeFrames.length, 11);
  assert.equal(
    unlikeFrames[unlikeFrames.length - 1].transform,
    'translate3d(0px, 0px, 0px) scale(1) rotate(0deg)'
  );
});

test('resolveIconBurstColors respects explicit tone overrides and all motion specs are valid', () => {
  assert.deepEqual(resolveIconBurstColors('bookmark'), ['#1ed760', '#86efac']);
  assert.deepEqual(resolveIconBurstColors('bookmark', 'light'), ['#ffffff', '#d4d4d8']);

  for (const [kind, spec] of Object.entries(ICON_MOTION_SPECS)) {
    assert.ok(spec.hoverClass.startsWith('omni-icon-hover-'), `invalid hoverClass for ${kind}`);
    assert.ok(spec.durationMs >= 300 && spec.durationMs <= 620, `duration out of range for ${kind}`);
  }
});
