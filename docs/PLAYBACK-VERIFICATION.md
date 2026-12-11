# Playback verification report (2026-12-09)

Each count below is separate; none includes another. "Real browser" means real media played from the real source. Tests against stand-in providers are listed apart and aren't counted.

| # | Category | Count | What it means |
|---|---|---:|---|
| 1 | Catalog tracks | **117** | 113 commercial songs + 4 AURA Originals |
| 2 | Audius matches | **0 of 113** | No catalog artist (0 of 49) has a verified Audius account. 50 songs return nothing on Audius; 63 return only covers, remixes, DJ edits or re-uploads by other accounts, all rejected. |
| 3 | API-validated tracks | **2** | Audius tracks the API reported streamable and that were then played: "Jump In" (Avvz, `2lajGWK`) and "Pluck Dub" (Submana, `0v3kX3V`) |
| 4 | Actually playback-tested tracks | **4** | Jump In and Pluck Dub (Audius, real Chrome); Lumen and Glass Horizon (AURA Originals, real audio files through AURA's own player in Chromium) |
| 5 | Verified beyond 30 seconds | **2** | Jump In (33 s, Chrome); Lumen (past 30 s in real time, on desktop, tablet and mobile layouts) |
| 6 | Verified through completion | **2** | Jump In (`ended` event observed at 2:15); Lumen (`ended` event observed at 1:04, then Glass Horizon started by itself) |
| 7 | Preview-only tracks | **113** | Labelled **Preview · 0:30** everywhere, while Settings → 30-second previews is on (the default) |
| 8 | Unavailable tracks | **0** (previews on) / **113** (previews off) | With previews off they show **Unavailable**, play nothing and are skipped in queues |

## What each real test did
- **Audius, in the user's Chrome, through the official `/v1/tracks/{id}/stream` endpoint** (`api.audius.co`, keyless with `app_name=AURA`):
  - Jump In: loaded at its real 2:15; playing at 0:33; pause held the position; resume advanced; seek to 1:30 continued from 1:33; the `ended` event fired at 2:15.
  - Pluck Dub then loaded as the next track and was playing at 0:04 with a real length of 3:18, on the only `<audio>` element on the page.
- **AURA Originals** (`tests/e2e/realplay.spec.ts`, R1, nothing stubbed), run in desktop, tablet and mobile layouts:
  - Lumen's media length is 64.0 s, measured from the file. It played past 30 s in real time, and Space paused it with the position held, then resumed it.
  - It seeked with AURA's own seek bar (keyboard on touch layouts), the `ended` event fired at the end of the file, and AURA started Glass Horizon on the same single `<audio>` element.
- **Previews off** (R2): Hero shows Unavailable, pressing play says "not available in full on AURA", and nothing plays.

## Not counted above
- **Earlier (2026-12-08), optional YouTube player:** Vision of Love and Yellow played through YouTube's official player in Chrome, past 30 s and to their `ended` state. YouTube is now off by default, so those two count as preview-only above.
- **Stand-in YouTube player:** the `tests/e2e/fullplay.spec.ts` tests for the YouTube adapter run against a stand-in and only when YouTube is enabled. They aren't proof of playback.
- **Spotify import:** built, but not tested against Spotify, because there is no Spotify client id in this environment. Only its "not set up" screen was tested.
