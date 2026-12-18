Jabardast Music is a responsive React music player that uses the catalog in `src/songs.js` and the YouTube IFrame Player API.

## Running the project

1. Run `npm ci` in this directory.
2. Run `npm run dev` and open the URL printed by Vite.

## Song data

```ts
type Song = {
  year: number;
  artist: string;
  album: string;
  id: string;
  title: string;
};
```

The ID identifies a YouTube video. Playlist rows show the title and artist, with album and year available in the artist tooltip. The now-playing stage displays all four fields. Search matches titles, artists, and albums as you type and combines with a release-year or decade filter. Filters affect the visible rows while transport still uses the full playback queue. Reset filters restores the full list when there are no matches. Startup selects the last song confirmed playing, or the first entry if the saved song is unavailable in the catalog. Playback starts on user action.

## Layout and appearance

- Use one full-viewport nature bokeh background on the page root. Layer translucent frosted surfaces, soft white borders, and green accents above it. Use the same palette for focus, hover, selected rows, and the unavailable-track dialog. The year filter is a native select and its open menu follows the browser and platform.
- At widths of 768px and above, use a centered shell with width, min-width, and max-width all set to 1180px, with flex shrinking disabled. Keep the sidebar, player, and playlist in three columns with the Up Next strip below. At viewports narrower than the shell plus gutters, preserve the fixed shell and allow horizontal page scrolling.
- At widths of 767px and below, stack the player and collapsible playlist under the compact search and release filters. Constrain flex/grid children with `min-width: 0`, keep playlist rows and song buttons within the playlist width, and clip horizontal page overflow. Keep the mini-player and bottom navigation sticky. The responsive contract is covered at 280px, 320px, 375px, 430px, and 767px; desktop is covered at 768px, 1280px, and 1920px.
- List view shows up to six whole rows at once and scrolls inside the playlist while its header stays in place. Grid view uses the same tracks and actions. Desktop and mobile browser tests use a 90-track fixture to verify the last row is reachable and playable.
- The vinyl and waveform animate during playback and respect reduced-motion preferences.

## Behavior

- Global keyboard shortcuts are Space for Play/Pause, Left/Right arrows to seek five seconds, M for Mute/Unmute, and N/P for Next/Previous. Text fields and form controls retain their native keys. Space activates a focused button, and shortcuts are suspended while the unavailable-track modal is open.

- Favorite toggles are shared by playlist entries with the same YouTube ID. Favorites Only combines with text and release filters.
- The playlist row’s More actions button contains Play next, which puts a song at the front of the Up Next queue. Queuing the same row again moves it to the front. Next, automatic advancement, and unavailable-track recovery use the queue before playlist order or shuffle. Previous follows playlist order. Entries can also be removed from the queue.
- Favorites, the selected volume level, and the last successfully started song are stored locally when storage is available. The queue and the mute toggle are session state. A saved volume of 0% restores muted.

- The app creates one `window.YT.Player` and hides its embed using CSS opacity and z-index. The React deck supplies playback controls and track information.
- Play and Pause follow the state reported by YouTube. Clicking another song selects it and requests playback. Clicking the currently playing row pauses it.
- Previous and Next wrap around the playlist. With Shuffle On, Next and automatic advancement choose another song at random after the Up Next queue is empty. Repeat Track replays the current song on a natural end. Manual Next and Previous keep their normal behavior.
- The playing bar shows elapsed time and duration. Dragging it or using its keyboard controls seeks when a duration is available.
- Volume starts at 70%. The volume slider spans 0–100, and the playback settings buttons adjust it in 10-point steps. At 0% the app explicitly mutes YouTube and shows the Unmute control. Unmute at 0% raises volume to 10%. Muting above 0% preserves the selected level, and adjusting to a positive level clears mute.
- Playback controls are disabled until the API is ready. Connection failures provide a Retry action. An unavailable track opens a modal that names the song and explains the automatic skip. The modal blocks background controls for five seconds, then closes and requests playback of the next untried track using the current shuffle or wraparound rules. If every track fails in a recovery sequence, the final modal explains that playback has stopped. After five seconds it closes and Play can start a fresh attempt. Blocked starts show recovery text and can be retried with Play.

## Verification

From the `react` directory, run the following after `npm ci`.

1. Run `npm run test:coverage` to run the complete Vitest unit/component suite and produce coverage for the React source.
2. Run `npx playwright install chromium` once if the Playwright browser is not installed.
3. Run `npm run test:e2e` to run the complete Playwright suite across the desktop and mobile viewport matrix above. It starts and stops its own Vite server on port 4173.
4. Run `npm run build` to check the production build and write the bundle to `dist/`.

The final gate is PASS only when the vanilla and Angular sibling scopes are unchanged, the coverage suite passes, every desktop and mobile E2E test passes, and the production build succeeds.

Tests cover transport, pointer and keyboard seeking, volume and mute, live search and combined release filters, favorites, queue order, keyboard shortcuts, local storage, empty and single-song queues, rapid input, playback errors and recovery exhaustion, responsive layouts, and scrolling a 90-track fixture. Browser tests simulate the IFrame API. Live playback depends on connectivity, browser playback permissions, and YouTube embedding availability.

YouTube's developer policies restrict playback from hidden embeds. The requested hidden presentation is intended for local use and should be reviewed before distribution.
