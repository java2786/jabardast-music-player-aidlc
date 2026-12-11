import { test } from 'vitest';
import assert from 'node:assert/strict';
import { clamp, formatTime, nextIndex } from '../src/playback.js';
import { songs } from '../src/songs.js';

test('sequential playback wraps in both directions', () => {
  assert.equal(nextIndex(0, 5, 1, false), 1);
  assert.equal(nextIndex(4, 5, 1, false), 0);
  assert.equal(nextIndex(0, 5, -1, false), 4);
});

test('shuffle never immediately repeats and leaves Previous sequential', () => {
  assert.deepEqual([0, 0.25, 0.5, 0.99].map(value => nextIndex(2, 5, 1, true, () => value)), [0, 1, 3, 4]);
  assert.equal(nextIndex(2, 5, -1, true), 1);
  assert.equal(nextIndex(0, 1, 1, true), 0);
  assert.equal(nextIndex(0, 0, 1, true), -1);
});

test('seek and volume values clamp to their allowed ranges', () => {
  assert.equal(clamp(-10, 100), 0);
  assert.equal(clamp(110, 100), 100);
  assert.equal(clamp(12.25, 240), 12.25);
  assert.equal(clamp(NaN, 100), 0);
});

test('timeline formats fractional, long, and invalid times', () => {
  assert.equal(formatTime(65.9), '1:05');
  assert.equal(formatTime(3600), '60:00');
  assert.equal(formatTime(-1), '0:00');
  assert.equal(formatTime(Infinity), '0:00');
});

test('catalog supplies all five fields and valid video IDs', () => {
  assert.ok(songs.length > 1);
  for (const song of songs) {
    assert.deepEqual(Object.keys(song).sort(), ['album', 'artist', 'id', 'title', 'year']);
    assert.ok(Number.isInteger(song.year));
    assert.match(song.id, /^[\w-]{11}$/);
    for (const field of ['album', 'artist', 'title']) {
      assert.equal(typeof song[field], 'string');
      assert.ok(song[field].trim());
    }
  }
});
