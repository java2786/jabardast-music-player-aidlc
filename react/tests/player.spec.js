import { expect, test } from '@playwright/test';
import { songs } from '../src/songs.js';

function mockYouTube() {
  window.YT = {
    Player: class {
      constructor(target, options) {
        this.options = options;
        this.id = options.videoId;
        this.position = 0;
        this.state = 5;
        this.frame = document.createElement('iframe');
        this.frame.title = 'YouTube video player';
        target.replaceWith(this.frame);
        window.fakePlayer = this;
        setTimeout(() => {
          this.options.events.onReady({ target: this });
          this.emit(5);
        }, 0);
      }
      emit(state) {
        this.state = state;
        this.options.events.onStateChange({ target: this, data: state });
      }
      playVideo() { this.emit(1); }
      pauseVideo() { this.emit(2); }
      loadVideoById(id) {
        this.id = id;
        this.position = 0;
        this.emit(1);
      }
      getIframe() { return this.frame; }
      getCurrentTime() { return this.position; }
      getDuration() { return 240; }
      getPlayerState() { return this.state; }
      seekTo(value, allowSeekAhead) { this.position = value; this.allowSeekAhead = allowSeekAhead; }
      setVolume(value) { this.volume = value; }
      mute() { this.muted = true; }
      unMute() { this.muted = false; }
      destroy() { this.frame.remove(); }
    },
  };
}

test.describe('player controls', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(mockYouTube);
    await page.goto('/');
  });

  test('boots paused with the default song and hides the embedded iframe', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(songs[0].title);
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
    await expect(page.locator('.song[aria-current=true]')).toContainText(songs[0].title);
    await expect(page.locator('.youtube iframe')).toHaveCount(1);
    await expect(page.locator('.youtube')).toHaveCSS('opacity', '0');
    await expect(page.locator('.youtube')).toHaveCSS('z-index', '-1');
    const embed = page.locator('.youtube');
    const iframe = embed.locator('iframe');
    await expect(embed).toHaveAttribute('aria-hidden', 'true');
    await expect(embed).toHaveJSProperty('inert', true);
    await expect(embed).toHaveCSS('pointer-events', 'none');
    await expect(embed).toHaveCSS('overflow', 'hidden');
    await expect(iframe).toHaveAttribute('tabindex', '-1');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
    await expect(embed).toHaveCSS('opacity', '0');
    expect(await page.evaluate(() => window.fakePlayer.options.playerVars.autoplay)).toBe(0);
  });

  test('plays, reads elapsed time, seeks with the keyboard, and pauses', async ({ page }) => {
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    const slider = page.getByRole('slider', { name: 'Playback position' });
    await page.evaluate(() => { window.fakePlayer.position = 125; });
    await expect(slider).toHaveAttribute('aria-valuetext', '2:05 of 4:00');
    await slider.press('Home');
    expect(await page.evaluate(() => window.fakePlayer.position)).toBe(0);
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
    expect(await page.evaluate(() => window.fakePlayer.state)).toBe(2);
  });

  test('scrubs with a pointer and pauses by clicking the playing row', async ({ page }) => {
    const row = page.locator('.song').first();
    await row.click();
    const slider = page.getByRole('slider', { name: 'Playback position' });
    await slider.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await slider.boundingBox();
    await page.mouse.move(x + width * 0.25, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width * 0.75, y + height / 2, { steps: 5 });
    await page.mouse.up();
    const { position, allowSeekAhead } = await page.evaluate(() => {
      const { position, allowSeekAhead } = window.fakePlayer;
      return { position, allowSeekAhead };
    });
    expect(position).toBeGreaterThan(165);
    expect(position).toBeLessThan(195);
    expect(allowSeekAhead).toBe(true);
    await slider.press('End');
    await expect(slider).toHaveAttribute('aria-valuetext', '4:00 of 4:00');

    await row.click();
    await expect(row).toHaveAttribute('aria-current', 'true');
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
    expect(await page.evaluate(() => window.fakePlayer.state)).toBe(2);
  });

  test('selects tracks, wraps the queue, and advances when playback ends', async ({ page }) => {
    await page.getByRole('button', { name: 'Previous' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(songs.at(-1).title);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(songs[0].title);
    await page.getByRole('region', { name: 'Playlist' }).locator('.song').nth(3).click();
    expect(await page.evaluate(() => window.fakePlayer.id)).toBe(songs[3].id);
    await page.evaluate(() => window.fakePlayer.emit(0));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(songs[4].title);
    await expect(page.locator('.song[aria-current=true]')).toContainText(songs[4].title);
  });

  test('shuffle applies to Next and automatic advancement and can be turned off', async ({ page }) => {
    await page.evaluate(() => { Math.random = () => 0.99; });
    await page.getByRole('button', { name: 'Shuffle', exact: true }).click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(songs.at(-1).title);
    await page.evaluate(() => window.fakePlayer.emit(0));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(songs.at(-2).title);
    await page.getByRole('button', { name: 'Shuffle', exact: true }).click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(songs.at(-1).title);
  });

  test('adjusts volume, clamps both limits, and restores volume after mute', async ({ page }) => {
    const level = page.getByLabel('Volume level');
    await page.getByText('Playback settings', { exact: true }).click();
    const up = page.getByRole('button', { name: 'Volume up' });
    const down = page.getByRole('button', { name: 'Volume down' });
    await expect(level).toHaveText('70%');
    await down.click();
    await expect(level).toHaveText('60%');
    await page.getByRole('button', { name: 'Mute', exact: true }).click();
    await expect(level).toHaveText('0%');
    expect(await page.evaluate(() => window.fakePlayer.muted)).toBe(true);
    await page.getByRole('button', { name: 'Unmute' }).click();
    await expect(level).toHaveText('60%');
    for (let count = 0; count < 7; count++) await down.click();
    await expect(level).toHaveText('0%');
    await expect.poll(() => page.evaluate(() => ({
      volume: window.fakePlayer.volume,
      muted: window.fakePlayer.muted,
    }))).toEqual({ volume: 0, muted: true });
    await page.getByRole('button', { name: 'Unmute' }).click();
    await expect(level).toHaveText('10%');
    expect(await page.evaluate(() => window.fakePlayer.muted)).toBe(false);
    for (let count = 0; count < 11; count++) await up.click();
    await expect(level).toHaveText('100%');
    expect(await page.evaluate(() => window.fakePlayer.volume)).toBe(100);
  });

  test('shows a modal for five seconds and wraps to the first song when the last is unavailable', async ({ page }) => {
    await page.getByRole('button', { name: 'Previous' }).click();
    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toHaveText(songs.at(-1).title);

    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    await page.evaluate(() => window.fakePlayer.options.events.onError({ data: 150 }));
    const modal = page.getByRole('dialog', { name: 'Song unavailable' });
    await expect(modal).toBeVisible();
    await expect(modal).toContainText(songs.at(-1).title);
    await expect(modal).toContainText('in 5 seconds');
    await expect(page.locator('dialog:modal')).toHaveCount(1);
    await expect(page.getByRole('slider', { name: 'Playback position' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(modal).toBeVisible();

    await page.clock.runFor(4999);
    await expect(modal).toBeVisible();
    await expect(heading).toHaveText(songs.at(-1).title);
    await page.clock.runFor(1);

    await expect(modal).toHaveCount(0);
    await expect(heading).toHaveText(songs[0].title);
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
    expect(await page.evaluate(() => window.fakePlayer.id)).toBe(songs[0].id);
  });

  test('stops automatic playback when every song is unavailable', async ({ page }) => {
    const play = page.getByRole('button', { name: 'Play', exact: true });
    await expect(play).toBeEnabled();
    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    await page.evaluate(() => {
      const player = window.fakePlayer;
      player.attempted = [];
      player.loadVideoById = id => {
        player.attempted.push(id);
        player.id = id;
        player.options.events.onError({ data: 150 });
      };
      player.playVideo = () => player.loadVideoById(player.id);
    });
    await play.click();
    const modal = page.getByRole('dialog', { name: 'Song unavailable' });
    for (const song of songs) {
      await expect(modal).toContainText(song.title);
      await page.clock.runFor(5000);
    }

    await expect(modal).toHaveCount(0);
    await expect(page.getByRole('status', { name: '', exact: true })).toContainText('Press Play to retry');
    await page.clock.runFor(30000);
    expect(await page.evaluate(() => window.fakePlayer.attempted)).toEqual(songs.map(song => song.id));
    await expect(play).toBeEnabled();
  });

  test('recovers from blocked playback', async ({ page }) => {
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await page.evaluate(() => window.fakePlayer.options.events.onAutoplayBlocked());
    await expect(page.getByText('Playback was blocked', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  });

  for (const [width, stacked] of [[280, true], [320, true], [375, true], [430, true], [767, true], [768, false], [1280, false], [1920, false]]) {
    test(`positions panels and preserves the desktop shell at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 });
      const player = await page.getByRole('region', { name: 'Music player' }).boundingBox();
      const playlist = await page.getByRole('region', { name: 'Playlist' }).boundingBox();
      expect(player).not.toBeNull();
      expect(playlist).not.toBeNull();
      if (stacked) {
        expect(playlist.x).toBeCloseTo(player.x);
        expect(playlist.width).toBeCloseTo(player.width);
        expect(playlist.y).toBeGreaterThan(player.y + player.height);
      } else {
        expect(playlist.y).toBeCloseTo(player.y);
        expect(playlist.height).toBeCloseTo(player.height);
        expect(playlist.x).toBeGreaterThan(player.x + player.width);
      }
      if (stacked || width >= 1228) {
        await expect.poll(() => page.evaluate(() =>
          document.documentElement.scrollWidth <= window.innerWidth,
        )).toBe(true);
      }
      if (width === 375 || width === 430) {
        const header = page.locator('.masthead');
        const search = await header.getByRole('searchbox').boundingBox();
        const years = await header.getByRole('combobox').boundingBox();
        expect(search.x + search.width).toBeLessThan(years.x);
        expect(years.x + years.width).toBeLessThan(width);
        const release = header.getByRole('combobox');
        await release.selectOption(`year:${songs[0].year}`);
        await expect(release).toHaveValue(`year:${songs[0].year}`);
        await release.selectOption('');
      }
      if (!stacked) {
        const shell = await page.locator('.shell').boundingBox();
        expect(shell.width).toBe(1180);
        if (width >= 1228) expect(shell.x).toBe((width - shell.width) / 2);
      }
      await page.getByRole('button', { name: 'Play', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
      await expect(page.locator('.youtube')).toHaveCSS('opacity', '0');
      await expect(page.locator('.youtube')).toHaveCSS('pointer-events', 'none');
      await page.getByRole('button', { name: 'Pause', exact: true }).click();
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(songs[1].title);
      await page.getByRole('button', { name: 'Previous', exact: true }).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(songs[0].title);
      await page.getByRole('button', { name: 'Shuffle', exact: true }).click();
      await page.getByRole('button', { name: 'Shuffle', exact: true }).click();
      await page.getByRole('slider', { name: 'Playback position' }).press('End');
      await expect(page.getByRole('slider', { name: 'Playback position' })).toHaveAttribute('aria-valuetext', '4:00 of 4:00');
      await page.getByRole('slider', { name: 'Volume', exact: true }).press('ArrowRight');
      await page.getByRole('slider', { name: 'Volume', exact: true }).press('ArrowLeft');
      await page.getByRole('button', { name: 'Mute', exact: true }).click();
      await expect(page.getByLabel('Volume level')).toHaveText('0%');
      await page.getByRole('button', { name: 'Unmute' }).click();
      await expect(page.getByLabel('Volume level')).toHaveText('70%');
    });
  }

  test('searches live, combines release filters, and resets without changing the playback queue', async ({ page }) => {
    const playlist = page.getByRole('region', { name: 'Playlist' });
    const search = page.getByRole('searchbox', { name: 'Search songs' });
    const release = page.getByRole('combobox', { name: 'Release year or decade' });
    const rows = playlist.locator('.song');
    const targetIndex = 3;
    const target = songs[targetIndex];
    const heading = page.getByRole('heading', { level: 1 });

    await search.fill(target.album.toUpperCase());
    const albumMatches = songs.filter(song => song.album === target.album);
    await expect(rows).toHaveCount(albumMatches.length);
    await release.selectOption(`year:${songs[0].year}`);
    await expect(playlist.getByText('No songs found', { exact: true })).toBeVisible();
    await expect(rows).toHaveCount(0);
    await expect(heading).toHaveText(songs[0].title);

    await playlist.getByRole('button', { name: 'Reset filters' }).click();
    await expect(search).toHaveValue('');
    await expect(release).toHaveValue('');
    await expect(rows).toHaveCount(songs.length);

    const decade = Math.floor(target.year / 10) * 10;
    await release.selectOption(`decade:${decade}`);
    await expect(rows).toHaveCount(songs.filter(song => song.year >= decade && song.year < decade + 10).length);
    await search.fill(target.title.toLowerCase());
    await expect(rows).toHaveCount(songs.filter(song => song.title === target.title).length);
    await release.selectOption(`year:${target.year}`);
    await rows.first().click();
    await expect(heading).toHaveText(target.title);
    expect(await page.evaluate(() => window.fakePlayer.id)).toBe(target.id);

    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(heading).toHaveText(songs[targetIndex + 1].title);
    await expect(search).toHaveValue(target.title.toLowerCase());
    await expect(playlist.locator('.song[aria-current=true]')).toHaveCount(0);
  });

  test('restores favorites, volume, and the last played song after reload', async ({ page }) => {
    const playlist = page.getByRole('region', { name: 'Playlist' });
    const target = songs[3];
    const rows = playlist.locator('.playlist-row');
    const favoritesOnly = playlist.getByRole('checkbox', { name: 'Favorites Only' });
    const favorite = () => rows.first().getByRole('button', { name: /^Favorite:/ });

    await favoritesOnly.check();
    await expect(playlist.getByText('No songs found')).toBeVisible();
    await playlist.getByRole('button', { name: 'Reset filters' }).click();
    await expect(favoritesOnly).not.toBeChecked();
    await rows.nth(3).getByRole('button', { name: /^Favorite:/ }).click();
    await favoritesOnly.check();
    await expect(rows).toHaveCount(songs.filter(song => song.id === target.id).length);
    await expect(favorite()).toHaveAttribute('aria-pressed', 'true');
    await rows.first().locator('.song').click();
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
    await page.getByText('Playback settings', { exact: true }).click();
    await page.getByRole('button', { name: 'Volume down' }).click();
    await expect(page.getByLabel('Volume level')).toHaveText('60%');

    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(target.title);
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
    await expect(page.getByLabel('Volume level')).toHaveText('60%');
    expect(await page.evaluate(() => ({ id: window.fakePlayer.id, volume: window.fakePlayer.volume })))
      .toEqual({ id: target.id, volume: 60 });
    await favoritesOnly.check();
    await expect(rows).toHaveCount(songs.filter(song => song.id === target.id).length);
    await expect(favorite()).toHaveAttribute('aria-pressed', 'true');
    await favorite().click();
    await expect(playlist.getByText('No songs found')).toBeVisible();
    await page.reload();
    await favoritesOnly.check();
    await expect(playlist.getByText('No songs found')).toBeVisible();
  });

  test('repeats the current track until repeat is turned off', async ({ page }) => {
    const repeat = page.getByRole('button', { name: 'Repeat track' });
    const play = page.getByRole('button', { name: 'Play', exact: true });
    await play.click();
    await repeat.click();
    await expect(repeat).toHaveAttribute('aria-pressed', 'true');
    await page.evaluate(() => window.fakePlayer.emit(0));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(songs[0].title);
    await repeat.click();
    await page.evaluate(() => window.fakePlayer.emit(0));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(songs[1].title);
  });

  test('switches playlist views and keeps mobile navigation and playback usable', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    const playlist = page.getByRole('region', { name: 'Playlist' });
    const mobile = page.getByRole('navigation', { name: 'Mobile navigation' });
    await expect(mobile).toBeInViewport();
    await page.getByRole('button', { name: 'Play mini player' }).click();
    await expect(page.getByRole('button', { name: 'Pause mini player' })).toBeVisible();
    await mobile.getByRole('button', { name: 'Playlist' }).click();
    await playlist.getByRole('button', { name: 'Collapse playlist' }).click();
    await expect(playlist.getByRole('list')).toBeHidden();
    await playlist.getByRole('button', { name: 'Expand playlist' }).click();
    await playlist.getByRole('button', { name: 'Grid view' }).click();
    await expect(playlist.getByRole('list')).toHaveClass(/grid-view/);
    await playlist.getByRole('button', { name: 'List view' }).click();
    await expect(playlist.getByRole('list')).not.toHaveClass(/grid-view/);
  });

  test('uses Up Next before shuffle for Next and automatic advancement', async ({ page }) => {
    const rows = page.getByRole('region', { name: 'Playlist' }).locator('.playlist-row');
    const queue = page.getByRole('region', { name: 'Up Next' });
    const queuedTitles = queue.getByRole('listitem').locator('strong');
    const enqueue = async index => {
      const row = rows.nth(index);
      await row.getByRole('button', { name: /^More actions:/ }).click();
      await row.getByRole('button', { name: /^Play next:/ }).click();
    };
    const heading = page.getByRole('heading', { level: 1 });

    await enqueue(3);
    await enqueue(5);
    await enqueue(3);
    await enqueue(7);
    await expect(queuedTitles).toHaveText([songs[7].title, songs[3].title, songs[5].title]);
    await queue.getByRole('button', { name: /^Remove from Up Next:/ }).first().click();
    await expect(queuedTitles).toHaveText([songs[3].title, songs[5].title]);
    await expect(heading).toHaveText(songs[0].title);

    await page.getByRole('button', { name: 'Shuffle', exact: true }).click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(heading).toHaveText(songs[3].title);
    await expect(queuedTitles).toHaveText([songs[5].title]);
    await page.evaluate(() => window.fakePlayer.emit(0));
    await expect(heading).toHaveText(songs[5].title);
    await expect(queue.getByText('Queue is empty')).toBeVisible();
  });

  test('plays, seeks, mutes, and navigates with global keyboard shortcuts', async ({ page }) => {
    const play = page.getByRole('button', { name: 'Play', exact: true });
    const pause = page.getByRole('button', { name: 'Pause', exact: true });
    const heading = page.getByRole('heading', { level: 1 });
    const slider = page.getByRole('slider', { name: 'Playback position' });
    await expect(play).toBeEnabled();
    await expect(play).toHaveAttribute('aria-keyshortcuts', 'Space');
    await page.keyboard.press('Space');
    await expect(pause).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(slider).toHaveAttribute('aria-valuetext', '0:05 of 4:00');
    await page.keyboard.press('ArrowLeft');
    await expect(slider).toHaveAttribute('aria-valuetext', '0:00 of 4:00');
    await page.keyboard.press('Space');
    await expect(play).toBeVisible();
    await page.keyboard.press('m');
    await expect(page.getByRole('button', { name: 'Unmute' })).toHaveAttribute('aria-keyshortcuts', 'M');
    await expect(page.getByLabel('Volume level')).toHaveText('0%');
    await page.keyboard.press('m');
    await expect(page.getByLabel('Volume level')).toHaveText('70%');
    await page.keyboard.press('n');
    await expect(heading).toHaveText(songs[1].title);
    await page.keyboard.press('p');
    await expect(heading).toHaveText(songs[0].title);
  });

  test('keeps typing and native button activation safe and shows keyboard focus', async ({ page }) => {
    const playlist = page.getByRole('region', { name: 'Playlist' });
    const search = page.getByRole('searchbox', { name: 'Search songs' });
    const play = page.getByRole('button', { name: 'Play', exact: true });
    const heading = page.getByRole('heading', { level: 1 });
    await expect(play).toBeEnabled();
    await search.focus();
    await page.keyboard.type('n p m');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowRight');
    await expect(search).toHaveValue('n p m');
    await expect(play).toBeVisible();
    await expect(heading).toHaveText(songs[0].title);
    await expect(page.getByLabel('Volume level')).toHaveText('70%');

    await search.fill('');
    await playlist.getByRole('checkbox', { name: 'Favorites Only' }).focus();
    await page.keyboard.press('Tab');
    const row = playlist.getByRole('button', { name: `Play: ${songs[0].title}`, exact: true }).first();
    await expect(row).toBeFocused();
    await expect(row).toHaveCSS('outline-style', 'solid');
    await expect(row).toHaveCSS('outline-offset', '-3px');
    await page.keyboard.press('Space');
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();

    const slider = page.getByRole('slider', { name: 'Playback position' });
    await slider.press('Home');
    await slider.press('ArrowRight');
    expect(await page.evaluate(() => window.fakePlayer.position)).toBeLessThan(5);
  });

  test('respects reduced motion while a song is playing', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(page.locator('.record')).toHaveCSS('animation-name', 'none');
    await expect(page.locator('.equalizer i').first()).toHaveCSS('animation-name', 'none');
  });

  test('keeps an overflowing playlist reachable without horizontal clipping', async ({ page }) => {
    await page.setViewportSize({ width: 280, height: 500 });
    const playlist = page.getByRole('region', { name: 'Playlist' });
    const rows = playlist.locator('.song');
    await expect(rows).toHaveCount(songs.length);
    const playlistWidth = await playlist.evaluate(element => ({
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
    }));
    expect(playlistWidth.scrollWidth).toBeLessThanOrEqual(playlistWidth.clientWidth + 2);
    expect(await rows.evaluateAll(elements => elements.every(row => row.scrollWidth <= row.clientWidth))).toBe(true);

    const last = rows.last();
    await expect(last).not.toBeInViewport();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 1 });
    await last.click();
    await expect(last).toHaveAttribute('aria-current', 'true');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(songs.at(-1).title);
  });
});

test('keeps controls disabled when the API fails and reconnects on retry', async ({ page }) => {
  let requests = 0;
  await page.route('https://www.youtube.com/iframe_api', async route => {
    requests += 1;
    if (requests === 1) await route.abort();
    else await route.fulfill({
      contentType: 'application/javascript',
      body: '(' + mockYouTube.toString() + ')(); window.onYouTubeIframeAPIReady();',
    });
  });

  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
  expect(requests).toBe(2);
});

for (const width of [320, 1280]) {
  test(`shows six of ninety songs at a time in the playlist at ${width}px`, async ({ page }) => {
    const catalog = Array.from({ length: 90 }, (_, index) => ({ ...songs[index % songs.length], id: `mock-${index}` }));
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(mockYouTube);
    await page.route('**/src/songs.js', route => route.fulfill({
      contentType: 'application/javascript',
      body: 'export const songs = ' + JSON.stringify(catalog),
    }));
    await page.goto('/');

    const playlist = page.getByRole('region', { name: 'Playlist' });
    const header = playlist.getByRole('heading', { name: 'Playlist' });
    const list = playlist.getByRole('list');
    const rows = list.locator('.song');
    await expect(rows).toHaveCount(90);
    await expect(playlist).toHaveCSS('overflow', 'hidden');
    await expect(list).toHaveCSS('overflow-y', 'auto');
    await expect(list).toHaveCSS('overflow-x', 'hidden');
    await list.scrollIntoViewIfNeeded();

    const visibleTracks = () => list.evaluate(element => {
      const { top, bottom } = element.getBoundingClientRect();
      return [...element.querySelectorAll('.song')].flatMap((row, index) => {
        const bounds = row.getBoundingClientRect();
        return bounds.bottom > top && bounds.top < bottom ? [index + 1] : [];
      });
    });
    expect(await visibleTracks()).toEqual([1, 2, 3, 4, 5, 6]);
    await expect(rows.nth(6)).not.toBeInViewport();

    const headingBefore = await header.boundingBox();
    const pageScrollBefore = await page.evaluate(() => window.scrollY);
    await list.hover();
    await page.mouse.wheel(0, 10000);
    await expect.poll(visibleTracks).toEqual([85, 86, 87, 88, 89, 90]);
    expect(await header.boundingBox()).toEqual(headingBefore);
    expect(await page.evaluate(() => window.scrollY)).toBe(pageScrollBefore);
    await expect(rows.first()).not.toBeInViewport();

    await rows.last().click();
    await expect(rows.last()).toHaveAttribute('aria-current', 'true');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(catalog.at(-1).title);
  });
}
