# Jabardast Music

- Keep implementation, configuration, docs, and generated outputs inside this React directory. The sibling vanilla project is a read-only reference and the sibling Angular directory is outside this work.
- Keep track entries in `src/songs.js` with the five fields described in `SPEC.md`. Use unique YouTube video IDs.
- Keep the IFrame API boundary in the player code. Let YouTube events drive playback state and clean up the player and timers on unmount.
- Keep the nature bokeh background on the page root and the glass panels above it. At 768px and above, keep the centered desktop shell fixed at 1180px for width, min-width, and max-width with flex shrinking disabled. Below 768px, scope the stacked layout, collapsible playlist, and sticky mini-player and navigation to the mobile media query; constrain flex/grid children with `min-width: 0` and clip horizontal page overflow.
- Keep six complete rows visible in playlist list view and scroll the list independently of its header. Verify the fixed desktop shell, the 375px and 430px mobile layouts, and 90-track scrolling after layout changes. Keep existing interaction and recovery assertions when updating selectors for markup changes.
- Before CI/CD deployment, run `npm run test:coverage`, `npm run test:e2e`, and `npm run build` from this directory. The browser suite must remain independent of live YouTube and must pass its desktop matrix (768px, 1280px, and 1920px) plus mobile matrix (280px, 320px, 375px, 430px, and 767px).
