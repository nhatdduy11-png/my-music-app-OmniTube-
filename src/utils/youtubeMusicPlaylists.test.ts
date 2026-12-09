import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addMultipleTracksToMusicPlaylist,
  addTrackToMusicPlaylist,
  computePlaylistCoverGrid,
  computePlaylistTotalDuration,
  createMusicPlaylist,
  deleteMusicPlaylist,
  formatPlaylistTotalDuration,
  isTrackInAnyMusicPlaylist,
  removeTrackFromMusicPlaylist,
  renameMusicPlaylist,
  reorderTrackInMusicPlaylist,
  toggleTrackInMusicPlaylist,
  toSavedMusicTrack,
  validateMusicPlaylistName,
  type SavedMusicTrack,
} from './youtubeMusicPlaylists';

function makeTrack(id: string, title: string, duration = 210): SavedMusicTrack {
  return toSavedMusicTrack(
    {
      id,
      title,
      author: 'Artist ' + id,
      cover: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      url: `https://www.youtube.com/watch?v=${id}`,
      duration,
      views: 1_200_000,
    },
    1000
  );
}

test('validateMusicPlaylistName rejects empty whitespace and enforces max length', () => {
  assert.equal(validateMusicPlaylistName('   ', true).valid, false);
  assert.ok(validateMusicPlaylistName('', true).error.length > 0);
  const ok = validateMusicPlaylistName('  Nhạc Chill   2026  ', true);
  assert.equal(ok.valid, true);
  assert.equal(ok.normalized, 'Nhạc Chill 2026');
  assert.equal(validateMusicPlaylistName('a'.repeat(65), false).valid, false);
});

test('createMusicPlaylist, addTrack, batch add, toggle, reorder, rename, and delete work deterministically', () => {
  const t1 = makeTrack('t1', 'Song One', 200);
  const t2 = makeTrack('t2', 'Song Two', 240);
  const t3 = makeTrack('t3', 'Song Three', 180);

  const { playlists: p1, created } = createMusicPlaylist([], {
    name: 'Nhạc hay 2026',
    initialTracks: [t1, t1], // duplicate should dedupe
    nowMs: 1000,
  });
  assert.ok(created);
  assert.equal(p1.length, 1);
  assert.equal(p1[0].tracks.length, 1);

  // Batch add t1 (duplicate) + t2 + t3 -> only 2 added
  const batch = addMultipleTracksToMusicPlaylist(p1, created.id, [t1, t2, t3], 2000);
  assert.equal(batch.addedCount, 2);
  assert.deepEqual(
    batch.playlists[0].tracks.map((t) => t.videoId),
    ['t1', 't2', 't3']
  );

  // Duplicate single add is ignored
  const dupAdd = addTrackToMusicPlaylist(batch.playlists, created.id, t2, 2500);
  assert.equal(dupAdd.added, false);
  assert.equal(dupAdd.playlists[0].tracks.length, 3);

  // Reorder moves t3 to index 0
  const reordered = reorderTrackInMusicPlaylist(batch.playlists, created.id, 2, 0, 3000);
  assert.deepEqual(
    reordered[0].tracks.map((t) => t.videoId),
    ['t3', 't1', 't2']
  );

  // Toggle removes existing, then re-adds
  const toggledOff = toggleTrackInMusicPlaylist(reordered, created.id, t1, 3500);
  assert.equal(toggledOff.saved, false);
  assert.equal(isTrackInAnyMusicPlaylist(toggledOff.playlists, 't1'), false);
  assert.equal(isTrackInAnyMusicPlaylist(toggledOff.playlists, 't3'), true);

  const toggledOn = toggleTrackInMusicPlaylist(toggledOff.playlists, created.id, t1, 4000);
  assert.equal(toggledOn.saved, true);
  assert.equal(isTrackInAnyMusicPlaylist(toggledOn.playlists, 't1'), true);

  // Rename
  const renamed = renameMusicPlaylist(toggledOn.playlists, created.id, 'Top Hits 2026', 4500);
  assert.equal(renamed[0].name, 'Top Hits 2026');

  // Remove track
  const removed = removeTrackFromMusicPlaylist(renamed, created.id, 't2', 5000);
  assert.equal(removed[0].tracks.length, 2);

  // Delete playlist
  const deleted = deleteMusicPlaylist(removed, created.id);
  assert.equal(deleted.length, 0);
});

test('computePlaylistCoverGrid and duration formatting handle varied track counts', () => {
  assert.deepEqual(computePlaylistCoverGrid([]), []);
  const tracks = [makeTrack('a1', 'A1', 210), makeTrack('a2', 'A2', 240)];
  const grid = computePlaylistCoverGrid(tracks);
  assert.equal(grid.length, 4);
  assert.ok(grid[0].includes('a1'));
  assert.ok(grid[1].includes('a2'));
  assert.ok(grid[2].includes('a1'));

  assert.equal(computePlaylistTotalDuration(tracks), 450);
  assert.equal(formatPlaylistTotalDuration(450, true), '8 phút');
  assert.equal(formatPlaylistTotalDuration(3900, true), '1 giờ 5 phút');
  assert.equal(formatPlaylistTotalDuration(3600, false), '1 hr');
});
