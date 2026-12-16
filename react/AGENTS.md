# Jabardast Music

- Keep implementation, configuration, docs, and generated outputs inside this React directory. The sibling vanilla project is a read-only reference and the sibling Angular directory is outside this work.
- Keep track entries in `src/songs.js` with the five fields described in `SPEC.md`. Use unique YouTube video IDs.
- Keep the IFrame API boundary in the player code. Let YouTube events drive playback state and clean up the player and timers on unmount.
- Run `npm test`, `npm run test:e2e`, and `npm run build` after playback changes. Keep automated browser tests independent of live YouTube.
