function normalize(text) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function decadeOf(year) {
  return Math.floor(year / 10) * 10;
}

export function getReleaseOptions(songs) {
  const years = [...new Set(songs.map(song => song.year))].sort((a, b) => b - a);
  return { years, decades: [...new Set(years.map(decadeOf))] };
}

export function filterPlaylist(songs, query = '', release = '') {
  const search = normalize(query.trim());
  return songs.flatMap((track, index) => {
    const matchesRelease = !release || release === `year:${track.year}` ||
      release === `decade:${decadeOf(track.year)}`;
    const matchesSearch = !search || [track.title, track.artist, track.album]
      .some(field => normalize(field).includes(search));
    return matchesRelease && matchesSearch ? [{ track, index }] : [];
  });
}
