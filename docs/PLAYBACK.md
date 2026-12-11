# AURA playback: full-length or preview

AURA never presents a 30-second preview as a full song. How a song plays is decided by its **audio source**, not by catalog metadata: `lib/playback.ts`, `playbackFor(track)`.

Resolution order: the first rule that applies wins.

| # | Source | Plays | Engine | Label |
|---|---|---|---|---|
| 1 | AURA Originals (`/public/audio`; no longer bundled — `python3 scripts/generate-originals.py` recreates them) | full | `<audio>` | Full track |
| 2 | Audius tracks (search, shelves, imports) | full | `<audio>` via `/api/audius/stream` | Full track |
| 3 | Catalog song with a verified Audius match (`data/audius-matches.json`) | full | `<audio>` via `/api/audius/stream` | Full track |
| 4 | Catalog song with a verified YouTube upload, **only if `NEXT_PUBLIC_AURA_YOUTUBE=on`** | full | YouTube's official embedded player | Full track |
| 5 | Apple preview, **only if Settings → 30-second previews is on** (default) | 30 s | `<audio>` | Preview · 0:30 |
| 6 | Otherwise | — | none | Unavailable (skipped) |

While a song plays, the player bar and seek bar always use the real length reported by the source that is actually playing.

## How the YouTube player works

`components/engine/YouTubeEngine.tsx` drives YouTube's official IFrame Player API from the same Zustand store as the audio engine, covering play, pause, seek, volume, mute, ended → next, repeat and shuffle.

- **One source at a time.** For a YouTube song, AudioEngine pauses and clears its `<audio>` element. When the next song isn't a YouTube song, the YouTube player is stopped.
- **Visible player.** YouTube requires the player to be visible while it plays (at least 200×200 px). It docks above the player bar, with YouTube's own controls, branding and any ads untouched. Nothing is extracted, downloaded or hidden.
- **Refused embeds.** If YouTube refuses the embed (error 101/150, region or removal), the song switches to Apple's preview, is labelled Preview, and the listener is told.
- **Scripted start blocked.** iOS may refuse to start the player from a script. The app then says "tap play in the YouTube player" instead of spinning.
- **CSP.** Only `www.youtube.com` is added, for `script-src` and `frame-src`.

## Matching the catalog to Audius

`npm run audius:match` rewrites `data/audius-matches.json` using `lib/audiusMatch.ts`. A match needs ISRC first, otherwise the artist's own verified account, plus the exact title, the same version, the same length and a streamable file. The same rules serve the Spotify import (`/api/audius/match`).

## Adding YouTube sources (optional provider)

```
YOUTUBE_API_KEY=… npm run playback:resolve   # official YouTube Data API v3; resumable, quota-aware
npm run playback:audit                        # rewrites docs/PLAYBACK-AUDIT.md
```

A candidate is accepted only if all of these hold (`lib/playbackMatch.ts`):

- **Official uploader:** "<Artist> - Topic" (the label's art track of the album recording), the artist's channel, or its VEVO channel.
- **Exact title:** the same song title once the artist and packaging such as "(Official Video)" are removed.
- **Same recording:** no live, cover, remix, karaoke, instrumental, sped-up or Taylor's Version marker.
- **Same length:** within 8 s or 4 % of the album version.
- **Playable:** public and embeddable.

Uploads are ranked Topic, then official audio, then official video. Anything else stays a labelled preview.

## Providers considered

- **SoundCloud (not used yet):** the official Widget API plays only what the uploader allows. Major-label songs on SoundCloud are often SoundCloud Go+ tracks, which the widget plays as 30-second snippets. Matching official uploads also needs a SoundCloud API app, and SoundCloud has restricted new API app registrations at times. YouTube official uploads cover far more of this catalog with fewer restrictions, so SoundCloud was left out rather than shipped half-verified.
- **Apple MusicKit (not used):** full songs need an Apple Developer membership, a MusicKit key, and a listener with an Apple Music subscription who signs in. That is possible later, but it isn't a drop-in fix.
