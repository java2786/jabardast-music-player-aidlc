// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const scriptUrl = 'https://www.youtube.com/iframe_api';
const failure = 'YouTube could not connect. Check your connection and retry.';
const scripts = () => [...document.head.querySelectorAll(`script[src="${scriptUrl}"]`)];

let loadYouTube;

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubGlobal('YT', undefined);
  vi.stubGlobal('onYouTubeIframeAPIReady', undefined);
  ({ loadYouTube } = await import('../src/youtube.js'));
});

afterEach(() => {
  for (const script of scripts()) script.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('uses a preloaded Player without installing a script or replacing a readiness callback', async () => {
  const ready = vi.fn();
  window.onYouTubeIframeAPIReady = ready;
  window.YT = { Player: vi.fn() };
  await expect(loadYouTube()).resolves.toBeUndefined();
  expect(scripts()).toHaveLength(0);
  expect(window.onYouTubeIframeAPIReady).toBe(ready);
});

test('shares an in-flight load and restores the previous callback when the API is ready', async () => {
  const previous = vi.fn();
  window.onYouTubeIframeAPIReady = previous;
  const first = loadYouTube();
  expect(loadYouTube()).toBe(first);
  expect(scripts()).toHaveLength(1);
  expect(scripts()[0].async).toBe(true);
  scripts()[0].dispatchEvent(new Event('load'));
  let completed = false;
  first.then(() => { completed = true; });
  await Promise.resolve();
  expect(completed).toBe(false);

  const ready = window.onYouTubeIframeAPIReady;
  window.YT = { Player: vi.fn() };
  expect(loadYouTube()).toBe(first);
  ready();
  await expect(first).resolves.toBeUndefined();
  ready();
  expect(previous).toHaveBeenCalledOnce();
  expect(window.onYouTubeIframeAPIReady).toBe(previous);
  expect(vi.getTimerCount()).toBe(0);
  await loadYouTube();
  expect(scripts()).toHaveLength(1);
});

test.each([undefined, {}, { Player: true }])('rejects readiness without a usable Player (%j)', async yt => {
  const pending = loadYouTube();
  window.YT = yt;
  window.onYouTubeIframeAPIReady();
  await expect(pending).rejects.toThrow(failure);
  expect(scripts()).toHaveLength(0);
  expect(window.onYouTubeIframeAPIReady).toBeUndefined();
  expect(vi.getTimerCount()).toBe(0);
});

test('script errors reject all callers and allow a clean retry', async () => {
  const pending = loadYouTube();
  const duplicate = loadYouTube();
  const [script] = scripts();
  const oldReady = window.onYouTubeIframeAPIReady;
  script.dispatchEvent(new Event('error'));
  await expect(pending).rejects.toThrow(failure);
  await expect(duplicate).rejects.toThrow(failure);
  expect(script.isConnected).toBe(false);

  const retry = loadYouTube();
  expect(scripts()).toHaveLength(1);
  const retryReady = window.onYouTubeIframeAPIReady;
  oldReady();
  expect(window.onYouTubeIframeAPIReady).toBe(retryReady);
  window.YT = { Player: vi.fn() };
  retryReady();
  await expect(retry).resolves.toBeUndefined();
});

test('times out without readiness and leaves a callback installed by other code intact', async () => {
  const pending = loadYouTube();
  const external = vi.fn();
  window.onYouTubeIframeAPIReady = external;
  const rejected = expect(pending).rejects.toThrow(failure);
  await vi.advanceTimersByTimeAsync(15000);
  await rejected;
  expect(scripts()).toHaveLength(0);
  expect(window.onYouTubeIframeAPIReady).toBe(external);
  expect(external).not.toHaveBeenCalled();
});
