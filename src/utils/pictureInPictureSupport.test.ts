import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSystemPipWindowSize,
  detectPictureInPictureCapabilities,
} from './pictureInPictureSupport';

test('detectPictureInPictureCapabilities accurately detects Document PiP, Video PiP, and MediaSession', () => {
  const full = detectPictureInPictureCapabilities(
    {
      documentPictureInPicture: {
        requestWindow: async () => ({} as Window),
      },
    },
    { pictureInPictureEnabled: true } as Partial<Document>,
    { mediaSession: {} as MediaSession } as Partial<Navigator>
  );
  assert.deepEqual(full, {
    documentPiP: true,
    videoPiP: true,
    mediaSession: true,
  });

  const none = detectPictureInPictureCapabilities({}, {}, {});
  assert.deepEqual(none, {
    documentPiP: false,
    videoPiP: false,
    mediaSession: false,
  });
});

test('computeSystemPipWindowSize returns crisp 16:9 floating dimensions for mobile and desktop', () => {
  const mobile = computeSystemPipWindowSize(390);
  assert.equal(mobile.width, 280);
  assert.equal(mobile.height, Math.round((280 * 9) / 16));

  const desktop = computeSystemPipWindowSize(1440);
  assert.equal(desktop.width, 384);
  assert.equal(desktop.height, 216);
});
