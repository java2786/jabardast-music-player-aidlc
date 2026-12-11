import { expect, test, vi } from 'vitest';
import { loadPreferences, PREFERENCES_KEY, savePreferences } from '../src/preferences.js';

const firstId = 'abcdefghijk';
const secondId = 'ABCDEFGHIJK';
const defaults = { favorites: [], volume: 70, lastPlayedId: null };

function storageWith(raw) {
  return { localStorage: { getItem: vi.fn(() => raw) } };
}

test.each([null, '', '{broken', 'null', '[]', '42'])('falls back for an unusable storage record (%s)', raw => {
  expect(loadPreferences(storageWith(raw))).toEqual(defaults);
});

test('validates fields independently and deduplicates favorite video IDs', () => {
  const host = storageWith(JSON.stringify({
    favorites: [firstId, firstId, secondId, null, 'invalid'],
    volume: 0,
    lastPlayedId: 'invalid',
  }));
  expect(loadPreferences(host)).toEqual({ favorites: [firstId, secondId], volume: 0, lastPlayedId: null });
  expect(host.localStorage.getItem).toHaveBeenCalledWith(PREFERENCES_KEY);
});

test.each([-1, 101, '50', null])('rejects invalid volume %s while keeping a valid last song', volume => {
  const host = storageWith(JSON.stringify({ favorites: 'invalid', volume, lastPlayedId: firstId }));
  expect(loadPreferences(host)).toEqual({ ...defaults, lastPlayedId: firstId });
});

test('uses one key to round-trip favorites, volume, and the last played song', () => {
  const entries = new Map();
  const host = { localStorage: { getItem: key => entries.get(key), setItem: (key, value) => entries.set(key, value) } };
  const saved = { favorites: [firstId], volume: 100, lastPlayedId: secondId };
  savePreferences(saved, host);
  expect(entries.size).toBe(1);
  expect(loadPreferences(host)).toEqual(saved);
});

test('continues without storage when access, reads, or writes throw', () => {
  const blocked = { get localStorage() { throw new Error('Access denied'); } };
  const unavailable = { localStorage: {
    getItem() { throw new Error('Read failed'); },
    setItem() { throw new Error('Quota exceeded'); },
  } };
  for (const host of [{}, blocked, unavailable]) {
    expect(loadPreferences(host)).toEqual(defaults);
    expect(() => savePreferences(defaults, host)).not.toThrow();
  }
});
