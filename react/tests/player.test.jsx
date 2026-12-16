// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { songs } from '../src/songs.js';
import { PREFERENCES_KEY } from '../src/preferences.js';

const { roots } = vi.hoisted(() => ({ roots: [] }));

vi.mock('react-dom/client', async importOriginal => {
  const { createRoot } = await importOriginal();
  return {
    createRoot(element) {
      const root = createRoot(element);
      roots.push(root);
      return root;
    },
  };
});

vi.mock('../src/songs.js', async importOriginal => ({
  songs: [...(await importOriginal()).songs],
}));

// jsdom has no native modal dialog methods. Playwright covers top-layer behavior.
Object.assign(HTMLDialogElement.prototype, {
  showModal() { this.setAttribute('open', ''); },
  close() { this.removeAttribute('open'); },
});

const catalog = [...songs];

let api;
let events;

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const storage = new Map();
  vi.stubGlobal('localStorage', {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  });
  document.body.innerHTML = '<div id="root"></div>';
  songs.splice(0, songs.length, ...catalog);
  api = {
    destroy: vi.fn(),
    getIframe: () => document.createElement('iframe'),
    getDuration: vi.fn(() => 0),
    getCurrentTime: () => 0,
    getPlayerState: () => 5,
    loadVideoById: vi.fn(),
    playVideo: vi.fn(),
    seekTo: vi.fn(),
    pauseVideo: vi.fn(),
    setVolume: vi.fn(),
    mute: vi.fn(),
    unMute: vi.fn(),
  };
  events = undefined;
  vi.stubGlobal('YT', {
    Player: vi.fn(function (_target, options) {
      events = options.events;
      return api;
    }),
  });
});

afterEach(() => {
  act(() => roots.splice(0).forEach(root => root.unmount()));
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function mountPlayer() {
  await act(async () => { await import('../src/main.jsx'); });
}

function button(name) {
  return document.querySelector(`button[aria-label="${name}"]`);
}

function emit(state) {
  act(() => events.onStateChange({ data: state, target: api }));
}

test('an empty playlist renders with disabled controls and never creates a player', async () => {
  songs.length = 0;
  await mountPlayer();
  expect(document.querySelector('.playlist-head').textContent).toContain('0 tracks');
  expect(document.querySelectorAll('.song')).toHaveLength(0);
  for (const name of ['Play', 'Previous', 'Next', 'Mute', 'Volume up', 'Volume down']) {
    expect(button(name).disabled).toBe(true);
    act(() => button(name).click());
  }
  expect(document.querySelector('input[type=range]').disabled).toBe(true);
  expect(window.YT.Player).not.toHaveBeenCalled();
});

test('an ended event on the final track wraps to the first and requests playback', async () => {
  await mountPlayer();
  act(() => events.onReady({ target: api }));
  act(() => button('Previous').click());
  expect(api.loadVideoById).toHaveBeenLastCalledWith(songs.at(-1).id);
  emit(1);
  emit(0);
  expect(api.loadVideoById.mock.calls).toEqual([[songs.at(-1).id], [songs[0].id]]);
  expect(document.querySelector('.song[aria-current=true] strong').textContent).toBe(songs[0].title);
  expect(document.querySelector('[role=status]').textContent).toBe('Buffering…');
});

test('rapid navigation uses the latest selected index before React renders again', async () => {
  await mountPlayer();
  act(() => events.onReady({ target: api }));
  act(() => {
    button('Previous').click();
    button('Next').click();
    button('Next').click();
    button('Next').click();
  });
  expect(api.loadVideoById.mock.calls).toEqual(
    [songs.at(-1), songs[0], songs[1], songs[2]].map(song => [song.id]),
  );
  expect(document.querySelectorAll('.song[aria-current=true]')).toHaveLength(1);
  expect(document.querySelector('h1').textContent).toBe(songs[2].title);
});

test('controls wait for readiness and transport follows YouTube state', async () => {
  await mountPlayer();
  const slider = document.querySelector('input[type=range]');
  const controls = ['Play', 'Previous', 'Next', 'Mute', 'Volume up', 'Volume down'];
  for (const name of controls) expect(button(name).disabled).toBe(true);
  expect([...document.querySelectorAll('.song')].every(row => row.disabled)).toBe(true);
  act(() => button('Play').click());
  expect(api.playVideo).not.toHaveBeenCalled();

  act(() => events.onReady({ target: api }));
  for (const name of controls) expect(button(name).disabled).toBe(false);
  expect([...document.querySelectorAll('.song')].every(row => !row.disabled)).toBe(true);
  expect(api.setVolume).toHaveBeenCalledWith(70);
  expect(slider.disabled).toBe(true);
  act(() => button('Play').click());
  expect(api.playVideo).toHaveBeenCalledOnce();
  expect(button('Play')).not.toBeNull();

  api.getDuration.mockReturnValue(240);
  emit(1);
  expect(slider.disabled).toBe(false);
  expect(slider.getAttribute('aria-valuetext')).toBe('0:00 of 4:00');
  act(() => button('Pause').click());
  expect(api.pauseVideo).toHaveBeenCalledOnce();
  expect(button('Pause')).not.toBeNull();
  emit(2);
  expect(button('Play').disabled).toBe(false);
});

test('rapid volume clicks apply every step and clear mute', async () => {
  await mountPlayer();
  act(() => events.onReady({ target: api }));
  act(() => button('Mute').click());
  expect(api.mute).toHaveBeenCalledOnce();
  expect(document.querySelector('output').textContent).toBe('0%');
  act(() => {
    for (let click = 0; click < 4; click++) button('Volume up').click();
  });
  expect(api.setVolume.mock.calls).toEqual([[70], [80], [90], [100], [100]]);
  expect(api.unMute).toHaveBeenCalled();
  expect(document.querySelector('output').textContent).toBe('100%');
  expect(button('Mute')).not.toBeNull();
});

test('reaching zero explicitly mutes the player and raising volume unmutes it', async () => {
  await mountPlayer();
  act(() => events.onReady({ target: api }));
  act(() => {
    for (let click = 0; click < 8; click++) button('Volume down').click();
  });
  expect(api.setVolume).toHaveBeenLastCalledWith(0);
  expect(api.mute).toHaveBeenCalledTimes(2);
  expect(api.unMute).toHaveBeenCalledTimes(6);
  expect(button('Unmute')).not.toBeNull();

  act(() => button('Volume up').click());
  expect(api.setVolume).toHaveBeenLastCalledWith(10);
  expect(api.unMute).toHaveBeenCalledTimes(7);
  expect(document.querySelector('output').textContent).toBe('10%');
});

test('duplicate errors share the same countdown and skip follows shuffle', async () => {
  await mountPlayer();
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0.99);
  act(() => events.onReady({ target: api }));
  act(() => document.querySelectorAll('input[name=shuffle]')[1].click());
  act(() => events.onError({ data: 100 }));
  act(() => vi.advanceTimersByTime(4000));
  act(() => events.onError({ data: 150 }));
  emit(0);
  act(() => vi.advanceTimersByTime(999));
  expect(document.querySelector('dialog[open]').textContent).toContain('5 seconds');
  expect(api.loadVideoById).not.toHaveBeenCalled();

  act(() => vi.advanceTimersByTime(1));
  expect(api.loadVideoById.mock.calls).toEqual([[songs.at(-1).id]]);
  expect(document.querySelector('dialog')).toBeNull();
});

test('unmount closes the dialog and cancels the pending skip', async () => {
  await mountPlayer();
  vi.useFakeTimers();
  act(() => events.onReady({ target: api }));
  act(() => events.onError({ data: 150 }));
  expect(document.querySelector('dialog[open]').textContent).toContain(songs[0].title);

  act(() => roots.pop().unmount());
  act(() => vi.advanceTimersByTime(5000));
  expect(document.querySelector('dialog')).toBeNull();
  expect(api.loadVideoById).not.toHaveBeenCalled();
  expect(api.destroy).toHaveBeenCalledOnce();
});

test('a single song repeats on Next, Previous, and end even with shuffle enabled', async () => {
  songs.splice(1);
  await mountPlayer();
  act(() => events.onReady({ target: api }));
  const shuffleOn = document.querySelectorAll('input[name=shuffle]')[1];
  act(() => shuffleOn.click());
  act(() => button('Next').click());
  act(() => button('Previous').click());
  emit(1);
  emit(0);
  expect(api.loadVideoById.mock.calls).toEqual(Array.from({ length: 3 }, () => [songs[0].id]));
  expect(document.querySelectorAll('.song[aria-current=true]')).toHaveLength(1);
});

test.each([false, true])('all failed songs stop recovery and let Play retry (shuffle=%s)', async shuffle => {
  songs.splice(3);
  await mountPlayer();
  vi.useFakeTimers();
  act(() => events.onReady({ target: api }));
  if (shuffle) act(() => document.querySelectorAll('input[name=shuffle]')[1].click());
  vi.spyOn(Math, 'random').mockReturnValue(0.99);

  const order = shuffle ? [0, 2, 1] : [0, 1, 2];
  for (const index of order) {
    expect(document.querySelector('h1').textContent).toBe(songs[index].title);
    act(() => events.onError({ data: index === 0 ? 2 : 150 }));
    expect(document.querySelector('dialog[open]').textContent).toContain(songs[index].title);
    if (index === order.at(-1)) {
      expect(document.querySelector('dialog[open]').textContent).toContain('Playback has stopped');
    }
    act(() => vi.advanceTimersByTime(5000));
  }
  expect(document.querySelector('dialog')).toBeNull();
  expect(document.querySelector('[role=status]').textContent).toContain('Press Play to retry');
  emit(0);
  act(() => events.onError({ data: 150 }));
  act(() => vi.advanceTimersByTime(60000));
  expect(api.loadVideoById.mock.calls).toEqual(order.slice(1).map(index => [songs[index].id]));

  act(() => button('Play').click());
  expect(api.loadVideoById).toHaveBeenLastCalledWith(songs[order.at(-1)].id);
  act(() => events.onError({ data: 150 }));
  act(() => vi.advanceTimersByTime(5000));
  expect(api.loadVideoById).toHaveBeenLastCalledWith(songs[shuffle ? 2 : 0].id);
});

test('one unavailable song shows the modal once without reloading itself', async () => {
  songs.splice(1);
  await mountPlayer();
  vi.useFakeTimers();
  act(() => events.onReady({ target: api }));
  act(() => events.onError({ data: 2 }));
  act(() => vi.advanceTimersByTime(4999));
  expect(document.querySelector('dialog[open]')).not.toBeNull();
  act(() => vi.advanceTimersByTime(1));
  expect(document.querySelector('dialog')).toBeNull();
  act(() => vi.advanceTimersByTime(60000));
  expect(api.loadVideoById).not.toHaveBeenCalled();
});

test('restores zero as muted and falls back when the saved track is missing from the catalog', async () => {
  localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ volume: 0, lastPlayedId: 'unknown_123' }));
  await mountPlayer();
  act(() => events.onReady({ target: api }));
  expect(window.YT.Player.mock.calls[0][1].videoId).toBe(songs[0].id);
  expect(api.setVolume).toHaveBeenCalledWith(0);
  expect(api.mute).toHaveBeenCalledOnce();
  expect(button('Unmute')).not.toBeNull();
});

function pressKey(key, target = document.body, options = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options });
  act(() => target.dispatchEvent(event));
  return event.defaultPrevented;
}

test('global shortcuts drive playback, mute, navigation, and bounded seeking', async () => {
  await mountPlayer();
  expect(pressKey(' ')).toBe(false);
  expect(api.playVideo).not.toHaveBeenCalled();
  act(() => events.onReady({ target: api }));
  expect(pressKey('ArrowRight')).toBe(false);
  expect(api.seekTo).not.toHaveBeenCalled();
  expect(pressKey(' ')).toBe(true);
  expect(api.playVideo).toHaveBeenCalledOnce();
  expect(pressKey(' ', document.body, { repeat: true })).toBe(true);
  expect(api.playVideo).toHaveBeenCalledOnce();

  api.getDuration.mockReturnValue(120);
  emit(1);
  expect(pressKey(' ')).toBe(true);
  expect(api.pauseVideo).toHaveBeenCalledOnce();
  expect(pressKey('ArrowLeft')).toBe(true);
  expect(api.seekTo).toHaveBeenLastCalledWith(0, true);
  api.getCurrentTime = () => 118;
  expect(pressKey('ArrowRight', document.body, { repeat: true })).toBe(true);
  expect(api.seekTo).toHaveBeenLastCalledWith(120, true);

  expect(pressKey('M')).toBe(true);
  expect(api.mute).toHaveBeenCalledOnce();
  expect(pressKey('m')).toBe(true);
  expect(api.unMute).toHaveBeenCalledOnce();
  expect(pressKey('n')).toBe(true);
  expect(pressKey('P')).toBe(true);
  expect(api.loadVideoById.mock.calls).toEqual([[songs[1].id], [songs[0].id]]);

  act(() => roots.pop().unmount());
  expect(pressKey('n')).toBe(false);
});

test('keyboard shortcuts leave inputs, native button activation, and modal focus alone', async () => {
  await mountPlayer();
  act(() => events.onReady({ target: api }));
  const search = document.querySelector('input[type=search]');
  search.focus();
  for (const key of [' ', 'n', 'p', 'm', 'ArrowLeft', 'ArrowRight']) {
    expect(pressKey(key, search)).toBe(false);
  }
  const editor = document.createElement('div');
  editor.setAttribute('contenteditable', 'true');
  editor.append(document.createElement('span'));
  document.body.append(editor);
  expect(pressKey('n', editor.firstChild)).toBe(false);
  expect(pressKey('ArrowLeft', document.querySelector('select'))).toBe(false);
  expect(pressKey(' ', button('Play'))).toBe(false);
  expect(pressKey('n', document.body, { ctrlKey: true })).toBe(false);
  expect(pressKey('n', document.body, { metaKey: true })).toBe(false);
  expect(pressKey('n', document.body, { altKey: true })).toBe(false);
  expect(pressKey('n', document.body, { isComposing: true })).toBe(false);
  act(() => events.onError({ data: 150 }));
  expect(pressKey('n', document.querySelector('dialog'))).toBe(false);
  expect(api.playVideo).not.toHaveBeenCalled();
  expect(api.loadVideoById).not.toHaveBeenCalled();
  expect(api.seekTo).not.toHaveBeenCalled();
  expect(api.mute).not.toHaveBeenCalled();
});

function status() {
  return document.querySelector('[role=status]').textContent;
}

function clickRetry() {
  act(() => document.querySelector('[role=status] button').click());
}

test('preserves the script failure message and retries the connection', async () => {
  vi.useFakeTimers();
  const yt = window.YT;
  window.YT = undefined;
  await mountPlayer();
  const script = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
  await act(async () => script.dispatchEvent(new Event('error')));
  expect(status()).toContain('YouTube could not connect');
  expect(button('Play').disabled).toBe(true);
  act(() => vi.advanceTimersByTime(20000));
  expect(status()).toContain('YouTube could not connect');

  window.YT = yt;
  await act(async () => clickRetry());
  expect(status()).toContain('Connecting to YouTube');
  expect(yt.Player).toHaveBeenCalledOnce();
  act(() => events.onReady({ target: api }));
  expect(status()).toBe('');
  expect(button('Play').disabled).toBe(false);
});

test('times out if the constructed player never becomes ready and ignores stale events after retry', async () => {
  vi.useFakeTimers();
  await mountPlayer();
  const oldEvents = events;
  act(() => vi.advanceTimersByTime(20000));
  expect(status()).toContain('took too long');
  expect(button('Next').disabled).toBe(true);
  await act(async () => clickRetry());
  expect(api.destroy).toHaveBeenCalledOnce();
  expect(window.YT.Player).toHaveBeenCalledTimes(2);

  act(() => {
    oldEvents.onReady({ target: api });
    oldEvents.onStateChange({ data: 0 });
    oldEvents.onAutoplayBlocked();
    oldEvents.onError();
  });
  expect(status()).toContain('Connecting to YouTube');
  expect(api.setVolume).not.toHaveBeenCalled();
  expect(api.loadVideoById).not.toHaveBeenCalled();
  expect(document.querySelector('dialog')).toBeNull();
  act(() => {
    events.onReady({ target: api });
    events.onReady({ target: api });
  });
  expect(api.setVolume).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(1);
});

test('shows constructor errors and recovers from an autoplay block', async () => {
  window.YT.Player.mockImplementationOnce(function () { throw new Error('Player initialization failed'); });
  await mountPlayer();
  expect(status()).toContain('Player initialization failed');
  await act(async () => clickRetry());
  act(() => events.onReady({ target: api }));
  emit(1);
  act(() => events.onAutoplayBlocked());
  expect(status()).toContain('Playback was blocked');
  act(() => button('Play').click());
  expect(api.playVideo).toHaveBeenCalledOnce();
  emit(1);
  expect(status()).toBe('');
});

test('polls only while playing and clamps out-of-range timeline values', async () => {
  vi.useFakeTimers();
  await mountPlayer();
  act(() => events.onReady({ target: api }));
  const slider = document.querySelector('input[type=range]');
  api.getDuration.mockReturnValue(120);
  api.getCurrentTime = () => 200;
  act(() => vi.advanceTimersByTime(250));
  expect(slider.disabled).toBe(true);

  api.getPlayerState = () => 1;
  act(() => vi.advanceTimersByTime(250));
  expect(slider.getAttribute('aria-valuetext')).toBe('2:00 of 2:00');
  api.getCurrentTime = () => -5;
  act(() => vi.advanceTimersByTime(250));
  expect(slider.getAttribute('aria-valuetext')).toBe('0:00 of 2:00');
});

test('Unmute at a saved zero volume restores ten percent', async () => {
  localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ volume: 0 }));
  await mountPlayer();
  act(() => events.onReady({ target: api }));
  act(() => button('Unmute').click());
  expect(api.setVolume.mock.calls).toEqual([[0], [10]]);
  expect(api.unMute).toHaveBeenCalledOnce();
  expect(document.querySelector('output').textContent).toBe('10%');
  expect(JSON.parse(localStorage.getItem(PREFERENCES_KEY)).volume).toBe(10);
});

test('Up Next reorders and removes entries, and recovery consumes the next queued song', async () => {
  await mountPlayer();
  vi.useFakeTimers();
  act(() => events.onReady({ target: api }));
  const queue = document.querySelector('.up-next');
  const enqueue = index => act(() => document.querySelectorAll('.playlist-row button[title="Play next"]')[index].click());
  const queuedTitles = () => [...queue.querySelectorAll('li strong')].map(title => title.textContent);
  enqueue(2);
  enqueue(3);
  enqueue(2);
  expect(queuedTitles()).toEqual([songs[2].title, songs[3].title]);
  act(() => queue.querySelector('li button').click());
  expect(queuedTitles()).toEqual([songs[3].title]);

  act(() => events.onError({ data: 150 }));
  const cancel = new Event('cancel', { cancelable: true });
  act(() => document.querySelector('dialog').dispatchEvent(cancel));
  expect(cancel.defaultPrevented).toBe(true);
  act(() => vi.advanceTimersByTime(5000));
  expect(api.loadVideoById.mock.calls).toEqual([[songs[3].id]]);
  expect(queue.textContent).toContain('Queue is empty');
});

test('Reset filters clears search, release, and favorites and restores the full playlist', async () => {
  await mountPlayer();
  const search = document.querySelector('input[type=search]');
  const release = document.querySelector('.playlist-filters select');
  const favoritesOnly = document.querySelector('.favorites-filter input');
  const favorite = document.querySelector('.playlist-row button[title=Favorite]');
  act(() => favorite.click());
  expect(favorite.getAttribute('aria-pressed')).toBe('true');
  act(() => favorite.click());
  expect(favorite.getAttribute('aria-pressed')).toBe('false');
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(search, 'no-match');
    search.dispatchEvent(new Event('input', { bubbles: true }));
    release.value = `year:${songs[0].year}`;
    release.dispatchEvent(new Event('change', { bubbles: true }));
    favoritesOnly.click();
  });
  expect(search.value).toBe('no-match');
  expect(release.value).toBe(`year:${songs[0].year}`);
  expect(favoritesOnly.checked).toBe(true);
  expect(document.querySelector('.playlist-empty').textContent).toContain('No songs found');
  act(() => document.querySelector('.playlist-empty button').click());
  expect(search.value).toBe('');
  expect(release.value).toBe('');
  expect(favoritesOnly.checked).toBe(false);
  expect(document.querySelectorAll('.song')).toHaveLength(songs.length);
});
