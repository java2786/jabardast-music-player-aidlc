export function nextIndex(current, length, direction, shuffle, random = Math.random) {
  if (length === 0) return -1;
  if (shuffle && direction === 1 && length > 1) {
    const candidate = Math.floor(random() * (length - 1));
    return candidate < current ? candidate : candidate + 1;
  }
  return (current + direction + length) % length;
}

export function clamp(value, max) {
  return Number.isFinite(value) ? Math.min(Math.max(value, 0), max) : 0;
}

export function formatTime(seconds) {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
}
