# Playback queue and shuffle

AURA plays continuously, much like Spotify: starting a song, album, artist, playlist or search never
leaves you with a one-song queue that stops.

## One source of truth

`store/player.ts` holds everything. The single global `<audio>` element in
`components/engine/AudioEngine.tsx` follows it. `queue` is one list in play order:

| Part | Where in `queue` | What it is |
|---|---|---|
| History | `[0, index)` | Songs already played this session. **Previous** walks back through these. |
| Current track | `index` | The song the engine plays. |
| Next in queue | the next `manualCount` songs | Songs you added with **Add to queue** / **Play next**. Shown with a *Queued* tag. |
| Next from context | the rest | The album, playlist, artist, search results or library you started from. |

`context` records where playback started, for "Playing from …". `originalQueue` keeps that
context's own order so shuffle can be switched off again.

## Rules

- **Starting a context** replaces the context part and keeps your hand-queued songs. Every entry
  point uses `playTracks`: search, albums, artists, playlists, favorites, folders and the library.
- **A single song** (a search result or a track link) gets the rest of the library lined up
  straight after it.
- **When a longer context runs out**, Next or the end of the song continues with the library
  (`next()` → `lib/queue.ts` `buildContinuation`). Repeat All loops the context instead.
- **Continuation** never repeats anything still waiting in the queue, plays songs not yet heard
  this session first, leads with songs by the same artists or in the same genres, and avoids the
  same artist twice in a row. Once the whole library has been heard, a new pass starts, with the
  most recently played songs moved to the back.
- **Shuffle** reorders only the songs still to come. The current song keeps playing (it is not
  reloaded), history stays, and hand-queued songs keep their place. Turning shuffle off puts the
  same upcoming songs back into the context's order, continuing after the current song.
- **Failed songs** (missing file, undecodable file) are marked unavailable for the session and
  skipped. Next and Previous step over them. Five failures in a row stop playback, since that
  usually means the music storage can't be reached at all.
- **Autoplay** (Settings → Playback, on by default) controls library continuation. Off: a context
  stops at its end, as before.

Tests: `tests/unit/queue.test.ts` and `tests/unit/player.test.ts` cover the store logic.
`tests/e2e/queue.spec.ts` covers real playback of the music files in a browser.
