# AURA 2.0: full-length streaming and one connected world (release report)

**Status:** ready for a Vercel **preview**. **Not verified against real Audius.** The build sandbox cannot reach `api.audius.co` (connections fail with HTTP 000 and the AURA routes correctly answer 502). Real streaming must be confirmed on the preview using the live test below.

## 1. Music streaming changes

- **Provider:** Audius (`api.audius.co/v1`), via server routes:

  | Route | Purpose | Cache |
  |---|---|---|
  | `GET /api/audius/shelf/:id` | 12 discovery shelves, each one real query (trending week/month, genre trending, underground, search) | 15 min |
  | `GET /api/audius/search?type=tracks\|users\|playlists&q=` | search | 10 min |
  | `GET /api/audius/tracks/:id` | metadata and playability | 1 h |
  | `GET /api/audius/users/:id` | artist profile and most-played tracks (paged) | 30 min |
  | `GET /api/audius/playlists/:id` | playlist or album and its tracks | 30 min |
  | `GET /api/audius/stream/:id` | checks the track is public, then **302 to Audius' stream** | private 5 min |

- **Rules enforced:**
  - Every route validates its input.
  - The 8 s timeout has one retry on 429/5xx; persistent failures map to 429/502/504 and are sent `no-store`.
  - A per-instance limit of 6 req/s sits under the free plan's 10/s.
  - Keys stay on the server: the bearer token goes only in a server-side header.
  - It works with no keys at all (`app_name`).
  - The `preview` flag is never sent, nothing is proxied, cached or stored, and deleted, gated, non-streamable or key-restricted tracks are never streamed (403).
- **Unified model:** `Track.source` is `file`, `preview` or `audius`. Remote tracks carry provider metadata (artwork, permalink, gated reason) and persist in `aura-remote-tracks-v1`, so favorites, playlists, history and the queue keep them.
- **Labels:**
  - Apple catalog songs say **Preview** everywhere, and the Now Playing credit reads "Preview courtesy of Apple Music".
  - Audius and AURA originals say **Full track**.
  - Audius songs credit "Streaming from Audius" with a link to the track.
- **Engine:**
  - It's still one global `<audio>`. All earlier engine behaviour is preserved (watchdog, silent-playback guard, iOS volume, diagnostics, Media Session).
  - The real duration drives the progress bar.
  - It validates duration: a "full" track that plays at 35 s or less is rejected as **preview-only** and never passed off as the song.
  - When a stream fails, it re-checks the track to explain why (gated, removed, rate-limited, network).
  - It **never substitutes another recording**.
- **UI:**
  - Home shelves have loading, empty and error-with-retry states and "More" pagination.
  - Search adds full-length Audius songs, artists, and playlists and albums above AURA's catalog.
  - New `/audius/artist/:id` and `/audius/playlist/:id` pages.
  - Play, queue, like and add to playlist work everywhere.

## 2. The world: one connected map

`lib/journey.ts` documents the geography:

| Place | Where (world units) | What's there |
|---|---|---|
| Lo-fi City | street z +16 … −135 | lamps, signs, floating album covers, traffic light and crossing, bicycle by a lamp, cherry trees, instanced districts with hundreds of windows, aviation beacons |
| (link) | viaduct at z −122 | a train crossing about once a minute; the camera passes under it |
| Moonlit Bridge | x 0, z −133 … −179 over the canal | arched bridge with vermilion rails, 14 swaying paper lanterns, stone lanterns, canal reflections, notes over the water |
| Moonlit Ocean | beach x ≈ 20–50, open sea east | sloped sand, animated foam, swell, moon path and glitter, reflected stars, boats with lights |
| Rooftop Overlook | terrace on a 28 m tower, (−16, 28, −196) | bench, plants, table lamp, string lights, water tank, a visiting cat; looks back north over the whole city |
| Music Garden | floating island at (70, 14, −300) | reached by glowing stepping stones; flowers, arches, crystals, a cherry tree, floating notes, a visualizer ring |

The sky, moon (a fixed direction) and clouds are anchored to the camera, so the horizon is consistent everywhere. Places are visible from one another: the garden island from the bridge and the beach, the skyline from the street and the rooftop.

## 3. Scroll-driven camera and transitions

- There are **13 keyframes**. A centripetal Catmull-Rom curve gives position, and **unwrapped yaw/pitch splines** give rotation, so the 180° turn at the rooftop is smooth.
- `stepTravel` is a critically damped smooth-damp: natural acceleration and deceleration, no overshoot, speed-capped.
  - **Scroll** mode follows closely, capped at 3.5 keyframes/s.
  - **Travel** mode, used for destinations, glides at 1.8/s.
- Home scroll maps to the path through `data-u-from` / `data-u-to` blocks: open "travel" stretches (place title, world fully visible) alternate with "music" stretches (glass panels, dimmed world). Browser scrolling is never hijacked.
- **Collections → places:** lo-fi and study go to the city and garden, chill to the bridge, sleep and relax to the ocean, electronic and instrumental to the rooftop. Opening one glides there without interrupting playback. The location rail (desktop) or pill (mobile) shows where you are and lets you go anywhere.
- **Atmosphere** blends between neighbouring places: sky, fog colour **and distance**, water, lights, petals, wind and haze. The collection's weather (rain, lightning, wind) layers on top.

## 4. Interactions

- Click a **lantern**: it blooms and swings.
- Hover a **note**: it glows. Click it: a small burst of light.
- Click a **distant landmark** (bridge, viaduct, ocean, tower, garden): a label appears, with **Go there** for places.
- The pointer gives a gentle camera parallax (fine pointers only).
- Interactions fire only over open sky. They're disabled over any UI and when the world is dimmed, and the world layer is `pointer-events: none`.
- **Music-reactive:** `captureStream()` feeds an `AnalyserNode`, which drives glitter, lantern glow, flower pulse, window brightness and the garden visualizer, all subtly. It never fakes a signal: Safari, Firefox and non-CORS audio report "no signal", and the world stays calm. It can be switched off in Settings.

## 5. Existing functionality preserved

The full earlier test suites pass unchanged: Phases 1–5, audio A1–A13, regression #1–#30 and release V1–V9. That covers:
- play, pause, previous, next, seek, volume, shuffle, repeat, queue
- favorites, history, playlists, Media Session, keyboard shortcuts
- persistence across navigation, PWA, reduced motion and the WebGL fallback
- legal pages and brand assets

The only test-helper change is that `stubPreviews` now also stubs `/api/audius/**` with empty results. This is additive, so existing tests make no network calls. No assertions were changed or removed.

## 6. Performance (and limits)

- **Draw calls are bounded:**
  - one instanced mesh for all district buildings
  - merged static geometry per place
  - Points for glows, notes and beacons
  - GPU-animated petals, rain and motes, which now wrap around the camera so they stream past as you travel
- Places other than the city mount about 1.2 s after start, or as soon as the journey heads their way, and **stay mounted**: nothing is torn down during travel. Distant groups are culled by path position.
- Rendering is on demand: 60 fps while travelling, 30 while playing, 12 idle, 4 when dimmed, 0 in background tabs (test P1).
- `PerformanceMonitor` lowers the resolution on slow devices. The low tier, used on mobile and weak GPUs, roughly halves the counts.
- **Limits:**
  - Rendering was tested only in headless Chrome with SwiftShader (software WebGL). No real GPU, phone or tablet was tested, and frame rates on real devices are unknown.
  - The memory check (P3: under 40 MB heap growth over three full journeys) is a coarse guard, not a leak profiler.

## 7. Real streaming test results

**Not verified.** From the build sandbox:

```
node scripts/audius-smoke.mjs http://localhost:3100
FAIL  trending shelf  HTTP 502: {"error":"Audius is unavailable"}
FAIL  search  HTTP 502
FAIL  full-length stream redirect + bytes  (no data)
```

The failure is the sandbox's lack of network access, not AURA's logic, but **no real Audius stream has been played by this build**. On the preview, run:

```bash
node scripts/audius-smoke.mjs https://<preview-url>
LIVE_AUDIUS=1 E2E_BASE_URL=https://<preview-url> npx playwright test tests/e2e/audius-live.spec.ts --project=desktop
```

The live test checks real trending and search results, a 302 to `api.audius.co`, and a real browser playing a track longer than 90 s **past 45 s**, with a duration that matches Audius' metadata. It also checks that a gated track gets a 403.

## 8. Automated test counts (actual, 7 Dec 2026, headless Chrome + SwiftShader WebGL, Node 22)

| Command | Result |
|---|---|
| `npm run typecheck` | ✅ 0 errors |
| `npm run lint` | ✅ 0 errors, 0 warnings |
| `npm test` (Vitest) | ✅ **120 / 120** in 11 files (74 earlier + 13 journey maths + 26 Audius client/routes/normalisation + 4 registry + 3 more API) |
| `npm run build` | ✅ success |
| `npm run test:e2e`, final full run (300 tests across desktop, tablet and mobile) | **270 passed, 3 failed, 27 skipped** |
| Re-run of `tests/e2e/world.spec.ts` after fixing W3 (all 3 viewports) | ✅ **33 / 33 passed** |

- **The 3 failures in the full run** were the new test W3's last assertion (it expected the camera to end at the ocean, but short placeholder shelves put the focus line a little past it). Its speed-cap assertion, the point of the test, passed on all three viewports. The assertion was replaced by "comes to rest at its target" (arrival at each place is W2's job), and the world suite then passed 33/33. **No pre-existing test failed in either full run.**
- **The 27 skipped tests:**
  - 12 live Audius tests (4 × 3 viewports; need `LIVE_AUDIUS=1` and network access)
  - 6 live Apple tests
  - 2 seek-slider tests on tablet and mobile (that slider exists only at 1024 px and up)
  - 7 earlier viewport-specific tests
- **New e2e suites:**
  - `audius.spec.ts`, U1–U11 with a mocked provider: shelves, error/retry/empty states, playback **past 30 s**, seek, transitions, gated refusal, preview-only rejection, search, artist and playlist pages, persistence, labels, no preview requests
  - `world.spec.ts`, W1–W8 and P1–P3: init, scroll sync through all 5 places, speed-capped continuity, collection travel without scene rebuild or music stopping, location menu, cleanup (one canvas, no errors), reduced-motion fallback, pointer-safety, frame-rate throttling, player responsiveness while travelling, memory growth
- **Real-provider tests:** `audius-live.spec.ts` and `scripts/audius-smoke.mjs` were **not run successfully**, because there is no network access here (see §7).

## 9. Environment variables

All are optional. See `.env.example` and `docs/DEPLOY-VERCEL.md`.
- **Existing:** `ITUNES_COUNTRY`, `NEXT_PUBLIC_CONTACT_EMAIL`, `WIKIMEDIA_CONTACT`, `NEXT_PUBLIC_SITE_URL`.
- **New:**
  - `AUDIUS_API_KEY` (public)
  - `AUDIUS_BEARER_TOKEN` (**secret**, server-only)
  - `AUDIUS_APP_NAME`
  - `AUDIUS_MAX_RPS`
  - `AUDIUS_API_URL` (testing only)

## 10. Remaining issues

1. **Real Audius streaming is unverified.** Run the live test on the preview. If keyless `app_name` access has been withdrawn, set `AUDIUS_API_KEY` and, if needed, `AUDIUS_BEARER_TOKEN`.
2. **Audius API terms and attribution requirements** need operator review (`docs/LICENSING-REVIEW.md` §1b). The Apple preview terms question (§1) is still open too.
3. **The CSP is wider:** `img-src` and `media-src` now allow `https:`, because Audius content nodes are operator-run hosts with varied domains. `connect-src` is still `'self'`.
4. **Music reactivity** works only in Chromium browsers, and only for same-origin or CORS-enabled audio. Whether Audius content nodes send CORS headers (which would make Audius tracks reactive) is unverified.
5. **No real-device testing** was done (iPhone, Android, tablets, Safari, Firefox): `docs/MANUAL-QA.md` applies, plus the world checks in §11.
6. The cat, train and boat timings are simple loops (rare enough not to be noticed as loops in normal use).
7. Search across Audius is not merged into the command-palette suggestions. It appears on the search page.

## 11. Preview deployment

See `docs/DEPLOY-VERCEL.md`. In short:

```bash
npm ci && npm run validate
npx vercel@latest link
npx vercel@latest env add AUDIUS_API_KEY preview       # optional
npx vercel@latest env add AUDIUS_BEARER_TOKEN preview  # optional, mark Sensitive
npx vercel@latest                                      # preview only; do NOT pass --prod
node scripts/audius-smoke.mjs https://<preview-url>
```

Manual world checks on real devices:
- scroll the whole journey and confirm it stays smooth
- confirm the rooftop turn isn't disorienting
- tap shelves over the world
- open a sleep playlist and confirm the camera glides to the ocean while music continues
- try reduced motion
- try a device without WebGL
