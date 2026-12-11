import { expect, test } from 'vitest';
import { filterPlaylist, getReleaseOptions } from '../src/playlist-filter.js';

const tracks = [
  Object.freeze({ title: 'Morning Light', artist: 'Écho', album: 'First Light', year: 1999 }),
  Object.freeze({ title: 'Late Night', artist: 'The Lights', album: 'City Sounds', year: 2000 }),
  Object.freeze({ title: 'Daybreak', artist: 'North', album: 'Morning Light', year: 2009 }),
  Object.freeze({ title: 'Sunrise', artist: 'North', album: 'City Sounds', year: 2010 }),
];
const catalog = Object.freeze([...tracks, tracks[0]]);

function indices(query, release) {
  return filterPlaylist(catalog, query, release).map(result => result.index);
}

test('searches title, artist, and album using case- and accent-insensitive substrings', () => {
  expect(indices('  MORNING light ')).toEqual([0, 2, 4]);
  expect(indices('echo')).toEqual([0, 4]);
  expect(indices('ity sound')).toEqual([1, 3]);
  expect(indices('1999')).toEqual([]);
});

test('combines exact-year or decade matches with search and respects decade boundaries', () => {
  expect(indices('north', 'year:2009')).toEqual([2]);
  expect(indices('', 'decade:2000')).toEqual([1, 2]);
  expect(indices('city', 'decade:2000')).toEqual([1]);
  expect(indices('city', 'year:1999')).toEqual([]);
  expect(indices('', 'year:2001')).toEqual([]);
});

test('preserves duplicate rows, original track identity, and playback indexes', () => {
  expect(indices()).toEqual([0, 1, 2, 3, 4]);
  expect(indices('   ')).toEqual([0, 1, 2, 3, 4]);
  expect(filterPlaylist(catalog, 'echo')[1].track).toBe(catalog[4]);
  expect(filterPlaylist([], 'anything', 'year:2000')).toEqual([]);
});

test('lists unique years and decades newest first, including an empty catalog', () => {
  expect(getReleaseOptions(catalog)).toEqual({ years: [2010, 2009, 2000, 1999], decades: [2010, 2000, 1990] });
  expect(getReleaseOptions([])).toEqual({ years: [], decades: [] });
});
