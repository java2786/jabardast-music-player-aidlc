export const PREFERENCES_KEY = 'jabardast-music.preferences';

const videoId = /^[\w-]{11}$/;

function isVideoId(value) {
  return typeof value === 'string' && videoId.test(value);
}

export function loadPreferences(host = globalThis) {
  let saved;
  try {
    saved = JSON.parse(host.localStorage?.getItem(PREFERENCES_KEY) ?? 'null');
  } catch {
    saved = null;
  }

  const volume = saved?.volume;
  return {
    favorites: Array.isArray(saved?.favorites) ? [...new Set(saved.favorites.filter(isVideoId))] : [],
    volume: Number.isFinite(volume) && volume >= 0 && volume <= 100 ? volume : 70,
    lastPlayedId: isVideoId(saved?.lastPlayedId) ? saved.lastPlayedId : null,
  };
}

export function savePreferences(preferences, host = globalThis) {
  try {
    host.localStorage?.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
  } catch {
    // The player still works when storage is blocked or full.
  }
}
