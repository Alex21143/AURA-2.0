# AURA — Where music meets atmosphere

AURA is a dark, Liquid Glass music web app built with Next.js. The whole app sits inside an animated **lo-fi city**: a 3D Japanese-style street with power lines, glowing violet windows, a moon over the skyline, drifting clouds and wet-road reflections. You scroll into the city before reaching a full music interface with a persistent player, queue, search, playlists, favorites and history. It also installs as a Progressive Web App (PWA).

- **Catalog:** 113 real songs (title, artists, album, year) from Mariah Carey, The Script, LANY, Arthur Nery and related R&B, pop, soft rock and OPM artists, plus 4 royalty-free originals. Songs are arranged into 11 curated playlists, and 86 albums and 53 artists are derived from the songs.
- **Audio:** catalog songs play Apple's official 30-second previews, looked up at runtime. The **AURA Originals** are full-length ambient tracks synthesized for this project (`scripts/generate-originals.py`), so they always play.
- **No backend, no secrets.** User data (favorites, playlists, history, queue and settings) is kept in `localStorage`.

---

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build
npm run start      # serve the production build
```

Requires Node.js 20.9+ (developed on Node 22).

| Script | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / server |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint (Next.js core-web-vitals + TypeScript rules) |
| `npm test` | Vitest unit tests (stores, search, catalog, iTunes matching) |
| `npm run test:e2e` | Playwright end-to-end tests (desktop, tablet and mobile). Run `npm run build` first |
| `npm run validate` | typecheck + lint + unit tests + build |

For the first end-to-end run, install a browser with `npx playwright install chromium`, or set `PLAYWRIGHT_CHROME_PATH=/path/to/chrome`.

## Environment variables

You don't need to set any. All of them are optional, and none is a secret. Details are in `.env.example`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `ITUNES_COUNTRY` | `US` | Two-letter Apple storefront for previews and covers. `PH` gives better OPM coverage. Invalid values fall back to `US` (unit-tested) |
| `NEXT_PUBLIC_CONTACT_EMAIL` | — | Contact shown on /about, /privacy and /terms |
| `WIKIMEDIA_CONTACT` | `https://vercel.com` | Contact sent in the User-Agent for Wikimedia API requests, as Wikimedia's policy asks |
| `NEXT_PUBLIC_SITE_URL` | Vercel URL, or `http://localhost:3000` | Absolute URL for metadata and Open Graph |

## Deploying to Vercel

See **[docs/DEPLOY-VERCEL.md](docs/DEPLOY-VERCEL.md)** for the exact preview-deployment steps (CLI or Git), the environment variables and the smoke tests. In short:

```bash
npm ci && npm run validate
npx vercel@latest          # preview only. Do not pass --prod until the release blockers are cleared
```

Then run [docs/MANUAL-QA.md](docs/MANUAL-QA.md) on real devices and read [docs/LICENSING-REVIEW.md](docs/LICENSING-REVIEW.md).

---

## AURA 2.0: full-length streaming and one connected world

**Music**
- **Audius** is the full-length provider. Server routes under `app/api/audius/*` handle discovery shelves, search (tracks, artists, playlists), artists, playlists, single tracks and streams, using `lib/audius/server.ts`. That client:
  - applies an 8 s timeout and one retry with backoff on 429/5xx
  - caps requests per instance at 6/s
  - caches through the Next data cache plus CDN `s-maxage`
  - maps errors to 400/403/404/429/502/504
  - keeps keys on the server
- `/api/audius/stream/<id>` checks that a track is public, then **302-redirects to Audius' own stream**. It never proxies or stores audio, never requests a preview, and never bypasses gated, deleted or restricted tracks.
- **Unified track model** (`lib/types.ts`): a track's `source` is `file` (AURA originals), `preview` (Apple, always labelled "Preview") or `audius` (full length).
  - Audius tracks are kept in a local registry (`lib/remoteTracks.ts`), so favorites, playlists, history and the queue keep working after a reload.
  - `getTrack()` and `hasTrack()` resolve every kind.
- **Engine:** still one global `<audio>`.
  - Progress uses the element's real duration.
  - A "full-length" stream that turns out to be 35 s or shorter is rejected as preview-only.
  - Stream errors are classified by re-checking the track (gated, removed, rate-limited or network) instead of guessing.
  - A different recording is never substituted.

**World**
- **One continuous map:** city street → train viaduct → arched bridge over the canal → beach and moonlit ocean → rooftop terrace → floating music garden.
- **One camera path:** `lib/journey.ts` holds 13 keyframes, a centripetal Catmull-Rom curve for position, and unwrapped yaw/pitch splines for rotation, plus a critically damped, speed-capped glide.
  - Home scroll maps to path position (`data-u-from` / `data-u-to` blocks).
  - Opening a collection, or choosing a place in the location rail, glides the camera to it.
- **Atmosphere** blends between neighbouring places (sky, fog distance, water, light, petals, wind), with the current collection's weather layered on top.
- **Details:** a train passes about once a minute; a cat sometimes visits the rooftop; there's a bicycle by a lamp, a traffic light, boats, aviation beacons, windows switching on, swaying lanterns and cherry trees, shooting stars, and the moon path on the water.
- **Optional interactions:**
  - Lanterns glow when clicked.
  - Notes glow on hover and release a burst of light when clicked.
  - Distant landmarks reveal a label with a "Go there" button.

  These only respond over open sky, never over the interface.
- **Music-reactive** effects use `HTMLMediaElement.captureStream()` into an `AnalyserNode` (`lib/audioAnalysis.ts`). This doesn't reroute playback and never connects to the speakers. Where there is no real signal (Safari, Firefox, or cross-origin audio without CORS), the world stays calm rather than faking a reaction.
- **Performance:**
  - Everything is instanced or merged.
  - Places stream in after the first frame and stay mounted; distant groups are culled.
  - Rendering is on demand: 60 fps while travelling, 30 while playing, 12 idle, 4 when dimmed, none in background tabs.
  - Weaker devices get a low tier.
- **Fallback:** without WebGL, or with reduced motion on, each place has a still, illustrated view that follows your location.

See **[docs/RELEASE-2.0.md](docs/RELEASE-2.0.md)** for the report and test results.

## v1.0: brand identity and release hardening

**Brand** (`scripts/generate-brand.mjs`, `scripts/generate-icons.py`, `components/brand/Brand.tsx`)

The logo is rebuilt as clean vector geometry from the brand concept image. The concept image is not shipped and no screenshot of it is used.
- **Wordmark:** a high-contrast "AURA" with a star cut into the first A, an orbit ring passing behind the letters and a sparkle. Saved as `public/brand/aura-wordmark.svg` (colour) and `aura-wordmark-mono.svg` (currentColor).
- **Mark:** the A with star and orbit (`aura-mark.svg`), used in the navigation and on app icons.
- **Insignia:** a monochrome ring and mark (`aura-insignia.svg`). It is placed **only** on AURA's original lo-fi artwork (`data-art-state="aura"`), never on official or loading artwork, and this is enforced by an e2e test.
- **Icons:** PWA icons at 192 and 512 px, maskable versions at 192 and 512 px (the mark sits inside the 80% safe zone), a 180 px Apple touch icon and 32/64 px favicon PNGs. The backgrounds are painted lo-fi scenes (moon, cherry blossoms, city) from the same engine as the album art. Also included: a `favicon.ico` (16–64), `app/icon.svg` and a 1200×630 Open Graph image with the tagline "Where music meets atmosphere".
- The old glowing-ring logo has been removed. The hero heading is now the wordmark, with an accessible name of "AURA".
- To regenerate the brand assets, run `npm run generate:brand` (needs Python with Pillow and numpy, and `rsvg-convert`).

**Reliability**
- The API routes share `itunesCountry()` and `upstreamStatus()`.
- Status codes:
  - Invalid input returns 400.
  - Upstream 429 is passed through as 429.
  - A timeout (8 s abort) returns 504.
  - Network errors, upstream 5xx and malformed bodies return 502.
  - "Not found" returns 200 with an empty result.
- Failures are sent with `no-store`; successes are CDN-cached.
- 21 route-handler unit tests use a mocked `fetch` (`tests/unit/api.test.ts`).

**Security**
- A strict Content-Security-Policy allows only self, Apple (`*.mzstatic.com`, `*.apple.com`) and `upload.wikimedia.org` for images and media; connect is self only.
- Also sent: `frame-ancestors 'none'`, `X-Frame-Options: DENY`, COOP, a tighter Permissions-Policy, and HSTS on Vercel.
- `poweredByHeader` is off.
- There are no secrets in the repository.

**Accessibility**
- axe-core reports no serious or critical WCAG 2.1 A/AA violations on 10 key routes at all three viewports.
- Fixes in this release:
  - Contrast: silver-500/600 raised to 6.1:1 and 4.9:1 on the base ink.
  - Accessible names now match visible text on cards and track rows.
  - Decorative artwork is hidden from assistive technology.
  - Inline links and titles have touch targets of at least 24 px.
- A polite live region announces "Now playing …", "Paused", "Resumed …", "No preview available …", "blocked" and network errors.

**Public pages:** `/about` (credits, attributions, known limitations), `/privacy`, `/terms`. They are linked from Settings. They describe only what the code actually does and state that they have not had legal review.

**Release tests:** `tests/e2e/release.spec.ts`, V1–V8, covering:
- brand assets
- the insignia rule
- legal pages
- axe
- headers and CSP
- live announcements
- the request budget and broken images
- a single audio element and a single canvas across navigation

## Phase 4: living city, audio reliability, glass polish

**Environment animation** (`components/world/env.ts`, `effects.tsx`, `LofiWorld.tsx`). All of these read one shared live environment, so nothing moves to its own random rhythm.
- **Wind:** a single wind system holds a heading, a strength and smooth gusts, and keeps a running total of drift. That drift moves the clouds, slants and pushes the rain, carries petals, leaves and dust, and sways the telephone cables (most in the middle of each span, not at all at the poles). Because the shaders read the accumulated drift rather than the instantaneous speed, a change in wind never makes particles jump.
- **Shooting stars:** a pool of three. They appear at irregular, exponentially spaced intervals scaled by each playlist's rate, with varied trajectories and speeds, a glowing head and a fading trail. They only appear when stars are out.
- **Petals and leaves:** instanced quads animated entirely on the GPU (falling, tumbling, fluttering, carried by the wind). There is no per-frame CPU work.
- **Dust motes** drift with the wind and the music's activity level.
- **Lightning:** distant flickers that light the sky, clouds and fog, only in rainy presets.
- **Haze:** a soft band of atmosphere at the horizon, and fog distance that varies with the haze level.
- **Windows:** each lit window slowly varies in brightness, and the occasional window switches off and on.
- **Lamps** breathe very gently, and wet roads reflect more of them.

**Playlist weather** (`lib/environments.ts`). Each preset sets wind heading and strength, shooting-star rate, lightning, petals, leaves, dust, particle color, haze and key-light color:

| Playlist | Weather |
| --- | --- |
| Midnight Thoughts | Rain driven by the wind, wet reflections, occasional shooting stars, distant lightning |
| Soft Hours | Pastel sky, falling petals, warm sunlight, very light wind |
| R&B Therapy | Purple night, drifting clouds, purple particles, frequent shooting stars |
| The Nostalgia Room | Golden sunset, warm wind, falling leaves, warm windows |
| OPM After Hours | Warm evening, warm drifting particles |
| AURA Originals | Deep night, all stars out, frequent shooting stars, almost no weather |

Every preset blends from the previous one over about two seconds, in the same canvas. A test confirms the `<canvas>` element is the same one before and after switching.

**Audio reliability** (`components/engine/AudioEngine.tsx`, `store/player.ts`, `lib/diagnostics.ts`):
- **Status is honest.** It becomes `playing` only when the audio element itself reports that it started. A rejected `play()` is never shown as playing: the browser's autoplay block shows **"Tap play to start"**, a missing preview shows **"Playback unavailable"**, an unreachable source shows **"Network error"**, and slow data shows **"Buffering"** or **"Loading"**. Apple previews are labelled **"Playing preview"**.
- **Silent-playback guard.** Starting playback while muted or at 0% shows "Sound is muted" with an Unmute button.
- **Volume is always valid.** The default is 80% and unmuted. Values are kept between 0% and 100%, invalid values are ignored, a corrupted saved value is reset, raising the slider unmutes, and unmuting from 0% restores 50%.
- **A watchdog** checks every second that the play/pause state the app intends matches what the audio element is doing, and corrects and logs any mismatch that lasts more than 3 seconds.
- **iOS Safari** ignores page volume, so AURA detects this and replaces the slider with "Use your device's volume buttons". Mute still works there.
- **Volume controls:** desktop has a slider with a percentage in the player bar (1024 px and wider). Tablets and phones get a large, touch-friendly slider with a percentage and mute button in Now Playing. All of them use the same player state.
- **Diagnostics:** Settings → *Playback diagnostics* shows the app's intent next to the audio element's actual state (ready and network state), position, the app's and the element's volume, whether volume is scriptable, the source host, the last 60 events, and a "Copy report" button. The same data is available as `window.__auraDiagnostics`.

**Liquid Glass:**
- **Specular depth:** a top-left highlight, a lit top edge, an inner bottom shadow and a soft two-stage drop shadow.
- **Controlled blur:** 22–30 px, with saturation and brightness kept in check.
- **Accent lighting:** a `--world-accent` color taken from the visible artwork tints the glass edges. The floating player is lit along its top edge by it.
- **Artwork and cards:** Now Playing art is a tilting print with a floor reflection, and cards lift on hover.

## Phase 5: AURA lo-fi artwork

When there is no official cover, AURA shows its own original illustration instead of a gradient.
- **Priority:** (1) official Apple Music artwork → (2) authorized overrides (`ARTWORK_OVERRIDES`) → (3) AURA lo-fi illustration → (4) basic gradient, only if the illustration fails to load. A valid official cover is never replaced.
- **The set:** 70 original illustrations, 7 themes × 10 variants: Moonlight, Shooting Stars, Cloud Nine, Midnight City, Rainy Nights, Sunset Dreams and Nostalgia. `scripts/generate-lofi-art.py` paints them from fixed seeds using only geometric primitives, gradients and noise. No source images and no AI image generation are involved, and nothing is copied from existing artwork. They ship pre-rendered as WebP at 640 px and 200 px (5.8 MB total), are cached immutably, and the service worker caches them as well.
- **Assignment:** deterministic, from `lib/lofiArt.ts`. The theme comes from the playlist mood (the curated playlist that holds most of the album's songs) or else from the genre, and the variant comes from a hash of the song, album, artist or playlist id. Songs therefore keep their art across refreshes, and different songs on the same album get different compositions.
- **Never a fake cover:** on real releases the illustration carries no album title, shows a small "AURA" mark, and its accessible label says "AURA illustration — official artwork unavailable". Curated playlists use them as designed covers with the playlist name, since those are AURA's own collections.
- **In the 3D city:** floating covers without official art use the same illustrations.

## Phase 3: lo-fi world and real imagery

**The city** (`components/world/`) is a single persistent React Three Fiber canvas, mounted once in the app shell behind every page. It has three layers:
- **Background:** a shader sky with stars and a sunset glow, the moon and its halo, anime-style clouds with moonlit edges, and two skyline layers with lit windows.
- **Midground:** procedurally generated buildings with lit window atlases, eaves, balconies, awnings, signs, telephone poles with sagging wires, street lamps with light pools, bushes and a wet road.
- **Foreground:** floating album covers with glass frames, plus a larger "now playing" cover.

All the geometry is merged into a handful of draw calls. Buildings, wires and the other static parts are generated with a fixed seed, so the city looks the same on every visit.

- **Camera:** scrolling the home hero moves the camera from looking up at the sky, down to street level, then in among the covers. Each dashboard section has its own framing (skyline, balcony, wires, covers), and the camera moves to it as you scroll through. Other pages get their own resting shots. Pointer parallax adds a small amount of depth.
- **Playlist environments** (`lib/environments.ts`): each curated playlist has a set of parameters for the same scene, so switching never loads a new scene. Midnight Thoughts brings rain and a wet street, The Nostalgia Room a warm sunset, Soft Hours a pastel sky, R&B Therapy purple city light, and OPM After Hours a warm evening. The environment follows the playlist you are viewing, or else the one that is playing, and blends over about two seconds.
- **Reacting to the music:** the current cover's dominant color tints the ambient light, moon halo, horizon and floating particles. A track change brings a soft lighting swell, and pausing slows the particles and clouds. No Web Audio processing is used, so playback compatibility is unaffected.
- **Performance:** the scene renders only on demand, at 60 fps in the hero, about 30 fps while music plays and 4–12 fps when idle. It stops completely in hidden tabs. `PerformanceMonitor` lowers the pixel ratio when frame rate drops. A low tier (mobile or weaker hardware) uses fewer buildings, no balconies, less rain and fewer covers. A dimming layer keeps page content readable.
- **Fallbacks:** when reduced motion is on, WebGL is unavailable, Save-Data is set or 3D is switched off in Settings, an illustrated SVG version of the city is shown instead. It uses the same environment colors.
- **Album selection:** clicking a cover, whether a card or a floating cover in 3D, lifts it toward the camera and squares it up at center while the camera pushes in. It then opens into the album page, the cover settles and the track list fades in. Playback is not interrupted, and tests cover this.

**Real imagery** (`data/artwork.ts`, `lib/imagery.ts`, `/api/artwork/*`). No image URLs are hardcoded or guessed. Everything is normalized into `ArtworkRecord { artistId, artistPortraitUrl, albumId, albumArtworkUrl, source, attribution, attributionUrl, license, licenseUrl, fallbackArtwork }`.
- **Album covers** come from the Apple Music catalog. `/api/artwork/albums?artist=…` makes one request per artist to find that artist's albums, plus up to three targeted lookups for singles. Exact titles win over deluxe or remastered editions, and compilations and karaoke albums are rejected. A song's preview lookup also supplies its album cover.
- **Artist photos** come from Wikimedia Commons. The artist's Wikipedia lead image is accepted only if the file is on Commons and has a Creative Commons or public-domain license. Disambiguation pages, local non-free files and anything without a free license are rejected. The photographer and license are shown, with links, on artist pages.
- **Overrides:** `ARTWORK_OVERRIDES` takes precedence over both sources. Add press images there only if you have permission to use them.
- **Loading:** images load lazily as they scroll into view, at most 2 requests at a time, and are cached in `localStorage` (found images for 7 days, misses for 1 day). Transient failures back off before retrying. The CDN and Next.js Data Cache keep results for a week. Images are requested at the size they are displayed (160, 400 or 600 px).
- **Fallbacks:** AURA's generated artwork shows while an image loads and replaces any image that fails. Playlists stay as AURA-designed covers, because they are AURA's own collections, not commercial releases.
- Set `WIKIMEDIA_CONTACT` (an email address or URL) so Wikimedia can identify your traffic, as its API policy asks.

## Architecture

```
app/                      Routes (App Router) + /api/preview + manifest
components/
  engine/AudioEngine.tsx  The single <audio> element + store reconciliation
  engine/MediaSession.tsx Lock screen / media key integration
  providers/              Store hydration, keyboard shortcuts, SW registration
  shell/                  App shell: sidebar, mobile nav, overlays, cursor, ambient light
  player/                 Player bar, mini player, Now Playing, queue
  world/                  Persistent lo-fi city (R3F, lazy-loaded), environments director, SVG fallback
  hero/                   Home entry sequence (drives the world camera from scroll)
  collection/ library/ search/ explore/ settings/ cards/ tracks/ ui/
data/                     Catalog: artists.ts, tracks.ts, playlists.ts (no UI code)
lib/                      catalog derivation, search engine, preview resolver, iTunes matching
store/                    Zustand stores: player, library, settings, ui
public/                   audio originals, icons, service worker
tests/unit, tests/e2e     Vitest + Playwright
```

**Persistent playback.** `AudioEngine` is mounted once in the root layout, above every route. It creates a single module-level `HTMLAudioElement` (`window.__auraAudio`) that survives route changes, React Strict Mode and remounts. UI components never touch the element. They change state in the Zustand player store, and the engine reconciles the element with that state. All navigation is client-side (`next/link`), so playback, position and queue carry across pages. Tests confirm that only one `<audio>` element exists and that it is the same element after navigating.

**Player store** (`store/player.ts`) tracks the queue, the original order (for un-shuffling), the current index, play intent, engine status, position and duration, volume and mute, shuffle, repeat (off, all or one), favorites, recently played, the context (what is playing from where) and per-session availability. Playback preferences, the queue and a resume point are persisted, so a reload brings back the last song, paused at the same spot.

**Audio sources** (`lib/preview.ts` → `/api/preview`): previews are resolved on demand, the next track is resolved in advance, and results are cached in `localStorage` for 3 days. If a song has no preview, it is marked **Playback unavailable**, a toast says so, and the player skips ahead. It gives up after a few songs in a row fail, so it never loops endlessly. Network failures are reported separately from missing previews.

**Search** (`lib/search.ts`) runs over the real catalog plus your own playlists. It ignores case and accents and matches the start of a word, any substring, multiple words and words split across fields ("mariah hero"). Results are ranked by category.

**3D (Phase 1–2, superseded by the lo-fi world above).** The hero used to load as a dynamically imported Canvas. As you scroll, the camera dollies into a distorted glass orb, while playlist "plates" orbit around it and fade away from the center of the screen to keep the wordmark readable. The orb pulses faster while music is playing. The scene's detail adapts to the device (WebGL support, memory, CPU cores, screen size, Save-Data). `PerformanceMonitor` lowers the pixel ratio when frame rate drops, and rendering stops once the hero scrolls out of view. If WebGL is unavailable, 3D is turned off or reduced motion is on, a CSS-only scene is used instead.

## Features

- Scroll-driven entry: logo → "Step inside" → interface; scrolling up reverses it. Opening a playlist, album or artist expands its artwork into the next page.
- Custom magnetic cursor with a follow ring and a soft light, cards that tilt toward the pointer, and magnetic play buttons. Only active with a mouse or trackpad and when reduced motion is off. It can be turned off in Settings, and focus outlines are never removed.
- Desktop: floating glass sidebar, a full player bar (shuffle, previous, play, next, repeat, seek, volume, queue, expand) and a queue drawer.
- Tablet: an icon rail and a compact player bar.
- Mobile: bottom navigation, a mini player docked above it (swipe up to expand, sideways to skip), and a full-screen Now Playing (drag down to close, swipe the artwork to skip).
- Queue: play next, add to queue, remove, clear, drag to reorder (with up/down buttons for keyboard users) and jump to any song.
- Library: create, rename and delete playlists, add songs from any track's menu or the in-playlist search, remove songs, save curated playlists, favorites, history, album and artist discographies, and Explore filters by genre and decade.
- Keyboard shortcuts (press `?` to see them): Space/K play or pause, ←/→ seek, Shift+←/→ previous/next, Shift+↑/↓ volume, M mute, S shuffle, R repeat, L like, Q queue, N Now Playing, / search, Esc close.
- Media Session: title, artist, album and artwork, plus play, pause, previous, next, seek and stop actions and the position state.
- PWA: manifest, standard and maskable icons, standalone display, a service worker and an offline page.
- Accessibility: skip link, real buttons and links, ARIA combobox/listbox for search, menus with arrow-key navigation, dialogs that trap focus, labelled sliders, reduced-motion support (system setting or the app's own) and live-region toasts.

## Adding music

Add a row to `data/tracks.ts`:

```ts
["Song Title", "artist-id", "Album Title", 2024, "3:45", ["R&B", "Ballad"]],
// or with your own legally usable file in /public/audio:
["My Song", "aura-studio", "AURA Originals", 2026, "2:10", ["Ambient"], "/audio/my-song.mp3"],
```

The artist id must exist in `data/artists.ts`. Album and artist pages and search update automatically. To add a song to a playlist, reference it as `"artist-id/Exact Title"` in `data/playlists.ts`. The unit tests fail if any reference doesn't resolve.

---

## What needs an internet connection

- **Needs a connection:** catalog previews and their official artwork (from Apple's CDN), opening pages you haven't visited yet, and the first load of the app.
- **Works without a preview lookup:** AURA Originals, which are files served by AURA itself. They still have to download or be in the browser's HTTP cache.
- **Service worker caching:** the app shell (hashed JS/CSS), icons, the manifest, pages you've visited and `/offline`. It **never** caches audio, Apple artwork or API responses, so no licensed material is stored.

## Background playback and platform limits

These are documented, not guaranteed:
- **Navigating inside the app** never interrupts playback. This is covered by automated tests.
- **Desktop Chrome, Edge, Firefox and Safari** keep playing in background tabs. Media keys and the OS media overlay work through the Media Session API.
- **Android Chrome** shows a media notification with artwork and controls, and usually keeps playing with the screen locked. The OS may still stop the tab to save battery.
- **iOS / iPadOS Safari**
  - Audio can only start after a tap, so AURA unlocks its audio element on your first touch.
  - Lock-screen controls and metadata appear while audio is playing.
  - iOS may pause web audio when the app is in the background, when another app takes the audio session, after a while with the screen locked, or when the PWA is swiped away.
  - Installing to the Home Screen (standalone mode) does **not** guarantee uninterrupted background audio.
  - Seek actions on the lock screen depend on the iOS version.
- Once the browser or OS terminates the page, playback stops. Reopening AURA brings back the last song and position, paused.

## Known limitations

- **30-second previews.** The full commercial recordings are not licensed, so catalog songs play Apple's official 30-second previews. **Apple's terms** allow previews and artwork only to promote store content and require a link back to the store. AURA shows "Preview courtesy of Apple Music ↗" in Now Playing, but if you deploy publicly, review Apple's terms and add store badges where needed.
- **Preview coverage** depends on the storefront. Some OPM songs may only be found with `ITUNES_COUNTRY=PH`. Songs without a match are marked unavailable rather than played from an unofficial source.
- **Durations** in the catalog are approximate album-version lengths. The progress bar shows the actual length of the audio that is playing.
- **Albums** list only the selected songs that are in the AURA catalog, not full track listings.
- **Your data stays on this device.** Playlists and favorites live in `localStorage`, with no accounts or cross-device sync. Tabs on the same device stay in sync.
- **Artist photos:** some artists have no freely licensed Wikipedia lead image (often newer OPM artists). They show the generated initials artwork until you add an authorized image to `ARTWORK_OVERRIDES`.
- **Cover matching:** some singles or regional releases may not appear in the configured Apple storefront and keep the generated cover. Matching is by title and artist, so spot-check covers after deploying.
- **Cross-origin covers in 3D:** if Apple's image CDN ever stops sending CORS headers, the floating 3D covers keep their generated textures. The page covers still show the real images.
- The console may show a `THREE.Clock` deprecation warning from React Three Fiber's internals. It comes from the library, not from AURA, and does not affect anything.

## Testing

```bash
npm run typecheck && npm run lint && npm run test && npm run build
npm run test:e2e                      # needs a production build; set PLAYWRIGHT_CHROME_PATH to use a system Chrome
LIVE_APPLE=1 npm run test:e2e -- --project=desktop tests/e2e/live.spec.ts   # real Apple previews (needs internet)
```

The end-to-end suite runs three device profiles: desktop 1440×900, tablet 834×1112 touch, and mobile Pixel 7.

| Spec | Covers |
| --- | --- |
| `aura.spec.ts` (A–K) | The Phase 2 plan: persistent playback, search, queue, favorites, playlists, responsive player, Media Session, unavailable previews, 404 pages, session restore, console and hydration errors |
| `phase3.spec.ts` (L–R) | Real covers and photos with credits, lo-fi fallbacks, environments, the album transition, mobile layering, the reduced-motion fallback |
| `audio.spec.ts` (A1–A13) | **Audio validation on the bundled MP3s:** valid MP3 responses, metadata and duration, 80% unmuted start, progress, pause and resume, automatic next track, desktop and mobile volume and mute, the silent-playback guard, a browser-blocked `play()`, network and broken-file errors, playback through every page type, hidden tabs (music continues, 3D stops), refresh and resume, playback with WebGL disabled |
| `regression.spec.ts` (#1–#30) | The Phase 4 checklist, one test per item: search (songs, artists, albums, playlists, suggestions, keyboard), playlist create, edit and delete, adding and removing songs, favorites, recently played, queue additions and reordering, shuffle, repeat, play/pause, previous/next, seeking, volume, mute, persistent playback, Media Session, the mini player, Now Playing, PWA manifest and service worker, offline fallback, the 3D scene, environment transitions, reduced motion |
| `live.spec.ts` | **Live** Apple preview resolution and real-preview playback. Skipped unless `LIVE_APPLE=1` |

Unit tests (Vitest) cover the stores (queue, shuffle, repeat, volume and mute validation, persistence sanitizing), search, catalog integrity, Apple song and album matching, Wikimedia license filtering, environment and weather presets, and the lo-fi artwork set and its assignment.

The release report below lists the exact results of the latest run.

## Image audit (2.0)

See **[docs/IMAGE-AUDIT-2.0.md](docs/IMAGE-AUDIT-2.0.md)** and **[docs/IMAGE-SOURCES.md](docs/IMAGE-SOURCES.md)**:
- 140/140 unit tests passed.
- The full e2e run had 300 passed, 3 failed and 27 skipped. The three failures were one fixed defect; the affected suites then passed 116/116, with 4 viewport skips.
- Artwork is resolved independently of Apple (see `docs/ARTWORK.md`): approved images first, optional runtime lookups second, AURA fallback last. New artwork goes through `npm run artwork:discover` → review → `npm run artwork:approve`.
- Artist photos aren't bundled and album covers aren't pinned yet: the build sandbox couldn't reach Wikimedia or Apple. Where they are reachable, run `npm run images:artists` and `npm run images:albums`, then `npm run images:audit -- --network --write`. See "What still needs doing" in `docs/IMAGE-SOURCES.md`.

## Release report (2.0)

See **[docs/RELEASE-2.0.md](docs/RELEASE-2.0.md)**:
- 120/120 unit tests passed.
- The full e2e run had 270 passed, 3 failed (fixed; the world suite then passed 33/33) and 27 skipped.
- **Real Audius streaming and real devices were not tested.**

## Release report (v1.0)

See **[docs/RELEASE.md](docs/RELEASE.md)**: 74/74 unit tests and 209/222 e2e tests passed, with 13 skipped and 0 failed. Live Apple and Wikimedia lookups and real devices were **not** tested.

## Release report (Phases 4 & 5)

Latest run on 2026-12-06/07, production build, Chrome for Testing 158 (headless), Node 22:

| Command | Result |
| --- | --- |
| `npm run typecheck` | ✅ exit 0, no errors |
| `npm run lint` | ✅ exit 0, no errors or warnings |
| `npm run test` (Vitest) | ✅ **53 passed**, 0 failed, 0 skipped (7 files) |
| `npm run build` | ✅ exit 0, 167 static pages plus 4 route handlers |
| `npm run test:e2e` (Playwright) | ✅ **173 passed, 0 failed, 13 skipped** (13.6 min) |
| `LIVE_APPLE=1 … live.spec.ts` | ❌ **2 failed (not verified).** The build sandbox cannot reach `itunes.apple.com`, so `/api/preview` returned 502. This is an environment limitation, not evidence that previews work or fail |

**The 13 skipped tests:**
- 6 are the live Apple tests (2 per device profile), which skip unless `LIVE_APPLE=1`.
- 4 are mobile-only checks that skip on desktop and tablet (Q, and regression #24).
- 2 are header-search keyboard checks that skip on mobile (#5 and #6). Mobile search is covered by #1–#4.
- 1 is the hidden-tab check, which skips on mobile.

**Audio tests performed** (on the bundled MP3s, real decoding in Chrome):
- valid `audio/mpeg` responses with MP3 headers
- metadata and duration for all four originals
- 80% unmuted start
- real playback after a user gesture, with progress advancing
- pause holding its position, and resume continuing rather than restarting
- the next track starting automatically
- slider, mute and unmute driving the audio element on desktop and in the mobile Now Playing view
- the silent-playback guard
- a browser-blocked `play()` shown as "blocked", never as playing
- network errors and broken files reported
- playback continuing through search, artist, album and settings pages
- hidden tabs keeping the music playing while 3D rendering stops
- refresh-and-resume
- playback with WebGL disabled

**Real Apple preview tests:** none passed here (see above). Song, album and portrait matching is unit-tested against realistic API response data only.

**Animation features implemented:** wind (clouds, rain, petals, leaves, dust, cables), shooting stars, petals, leaves, dust, distant lightning, horizon haze, window-light variation, lamp breathing, and playlist weather presets, all within a single persistent canvas.

**Desktop validation:** the automated suites at 1440×900, and screenshots of every environment.

**Mobile validation:** emulated Pixel 7 and a touch tablet in Chrome. No physical devices were used.

**Remaining release blockers.** AURA is **not yet production-ready**:
1. **Live Apple previews are unverified.** Run `LIVE_APPLE=1 E2E_BASE_URL=https://<deployment> npm run test:e2e -- --project=desktop tests/e2e/live.spec.ts` after deploying.
2. **Real devices are untested.** iOS background audio, hardware volume, lock-screen controls and low-end Android performance need the real-device checklist below.
3. **Other browsers are untested.** Firefox and Safari engines were not run in the automated suite (Chromium only). Add `firefox` and `webkit` Playwright projects in CI.
4. **Live imagery is unverified.** Album cover and Wikimedia portrait lookups need checking on the deployment.
5. **Apple's preview terms need review.** Previews and artwork are licensed only to promote store content. Confirm your use is compliant before a public launch.

## Manual testing checklist

**Real-device checklist (Phase 4)**, for each of iPhone (Safari and installed PWA), Android (Chrome and installed PWA), iPad, and desktop Chrome, Safari and Firefox:
1. Tap a catalog song. "Loading" should appear, then "Playing preview", and the progress bar should move. A song without a preview should show "Playback unavailable" and skip.
2. Play an AURA Original. It should play the full track, with no "Preview" label.
3. Volume: on desktop, drag the bar slider and confirm the loudness changes and the percentage updates. On Android, use the Now Playing slider. On iPhone the slider is replaced by the hardware-buttons note; confirm mute works and the side buttons change loudness.
4. Mute, then press play. The "Sound is muted" toast should appear, and Unmute should restore sound.
5. Lock the screen. Check the lock-screen title, artist and artwork, and that play/pause, next and previous work. On iOS, check how long background playback lasts and note it.
6. Switch tabs or apps for 30 seconds and come back. The music should have kept playing, and the 3D city should resume.
7. Go to Midnight Thoughts, Soft Hours, The Nostalgia Room, R&B Therapy and AURA Originals in turn. Rain, petals, leaves, particles and shooting stars should blend in and out. Watch for any stutter.
8. On a low-end Android phone, scroll the home hero and check that playback never glitches while the city renders.
9. Pull to refresh mid-song. The same song should come back paused at about the same position.
10. Go offline and open a page you haven't visited. The offline page should appear. Pages you visited before should still load.
11. Settings → Playback diagnostics → Copy report, and attach it to any bug.

Phase 3 checks to do on a real deployment:
- Check that album cards and artist pages show real covers and photos, with credits.
- Spot-check a few covers to confirm each matches the right album.
- Open Midnight Thoughts, then Soft Hours, and confirm the sky, rain and window light blend from one to the other.
- Check the frame rate on a mid-range phone.

1. Open `/` and scroll slowly. The camera should move into the orb, the "Step inside" line should appear, and the interface should fade in. Scroll back up to reverse it.
2. Play **Midnight Thoughts**. The first song's preview should start, the official artwork should fade into the player, and "Preview" should appear next to the title.
3. While it plays, move between Search, Explore, Library, an album, an artist and Settings. The music should never stop or restart.
4. Lock your phone or use your keyboard's media keys. Title, artwork, play/pause and next should all work.
5. Create a playlist, add songs, rename it, reload, and check that everything is still there.
6. In DevTools → Application, confirm the manifest and service worker are present. Install the app, then go offline: pages you've visited should still load, and new pages should show `/offline`.
7. In Settings, switch Motion to "Reduced". The hero should become static and parallax and tilt should stop.

## Credits

Song titles, artist names and album names are factual metadata and belong to their respective rights holders. Previews and official artwork are provided by Apple through the iTunes Search API. The AURA Originals, the generated artwork, the icons and all code are original to this project.
