# Jabardast Music specification

Jabardast Music is a responsive React music player that uses the vanilla project's catalog and the YouTube IFrame Player API.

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

The ID identifies a YouTube video. Each playlist entry displays the title, artist, album, and year. The playlist reserves space for six rows, including when filters return fewer tracks, and scrolls within the panel when there are more tracks. Search matches titles, artists, and albums as you type and combines with a release-year or decade filter. Filters affect the visible rows while transport still uses the full playback queue. Reset filters restores the full list when there are no matches. Startup selects the last song confirmed playing, or the first entry if the saved song is unavailable in the catalog. Playback starts on user action.

## Behavior

- Shuffle and Repeat are transport toggles. Repeat restarts the current track when it ends. Next and Previous still navigate normally. The volume slider adjusts the level directly alongside the step buttons.

- Global keyboard shortcuts are Space for Play/Pause, Left/Right arrows to seek five seconds, M for Mute/Unmute, and N/P for Next/Previous. Text fields and form controls retain their native keys. Space activates a focused button, and shortcuts are suspended while the unavailable-track modal is open.

- Favorite toggles are shared by playlist entries with the same YouTube ID. Favorites Only combines with text and release filters.
- Play next puts a song at the front of the Up Next queue. Queuing the same row again moves it to the front. Next, automatic advancement, and unavailable-track recovery use the queue before playlist order or shuffle. Previous follows playlist order. Entries can also be removed from the queue.
- Favorites, the selected volume level, and the last successfully started song are stored locally when storage is available. The queue and the mute toggle are session state. A saved volume of 0% restores muted.

- The app creates one `window.YT.Player` and hides its embed using CSS opacity and z-index. The React deck supplies playback controls and track information.
- Play and Pause follow the state reported by YouTube. Clicking another song selects it and requests playback. Clicking the currently playing row pauses it.
- Previous and Next wrap around the playlist. With Shuffle On, Next and automatic advancement choose another song at random. Previous follows playlist order in both modes.
- The playing bar shows elapsed time and duration. Dragging it or using its keyboard controls seeks when a duration is available.
- Volume starts at 70%. Volume buttons adjust it in 10-point steps, clamped to 0–100. At 0% the app explicitly mutes YouTube and shows the Unmute control. Unmute at 0% raises volume to 10%. Muting above 0% preserves the selected level, and adjusting to a positive level clears mute.
- Playback controls are disabled until the API is ready. Connection failures provide a Retry action. An unavailable track opens a modal that names the song and explains the automatic skip. The modal blocks background controls for five seconds, then closes and requests playback of the next untried track using the current shuffle or wraparound rules. If every track fails in a recovery sequence, the final modal explains that playback has stopped. After five seconds it closes and Play can start a fresh attempt. Blocked starts show recovery text and can be retried with Play.
- The layout stacks on narrow screens and respects reduced-motion preferences.

## Verification

From the `react` directory, run the following after `npm ci`.

1. Run `npm test` to run the Vitest unit and React component tests once.
2. Run `npx playwright install chromium` once to install the test browser.
3. Run `npm run test:e2e` to run the Playwright suite. It starts and stops its own Vite server on port 4173.
4. Run `npm run test:coverage` to see Vitest coverage for the React source.
5. Run `npm run build` to check the production build and write the bundle to `dist/`.

Tests cover transport, pointer and keyboard seeking, volume and mute, empty and single-song queues, rapid input, playback errors and recovery exhaustion, and responsive layouts. Browser tests simulate the IFrame API. Live playback depends on connectivity, browser playback permissions, and YouTube embedding availability.

YouTube's developer policies restrict playback from hidden embeds. The requested hidden presentation is intended for local use and should be reviewed before distribution.
