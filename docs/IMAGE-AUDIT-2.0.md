# AURA 2.0: artist image and album artwork audit

## 1. Root causes found

1. **Non-standard Wikimedia thumbnail widths (all artist photos).** `sizedImage()` rewrote every Commons URL to 160, 400 or 640 px, and the portrait route asked the API for 640 px. Wikimedia now serves only its standard widths (20, 40, 60, 120, 250, 330, 500, 960, 1280, 1920, 3840 px) and has been curtailing other sizes. So portraits could fail to load in production and silently drop to the fallback. **Fix:** AURA only uses standard widths, never asks for more than the original provides, and uses the original file for very small images.
2. **Audius artist and playlist images had no fallback.** `RemoteImage` was an empty gradient box, and a broken URL was hidden with `display:none`, so the container went blank. **Fix:** a designed placeholder is always the base layer.
3. **Album covers were given up on too early.** After one name search, at most 3 targeted lookups were made per artist; any other unmatched album was stored as `null` for a week. **Fix:** the route uses the exact artist's full discography (by Apple artist ID), so it finds every release and can't mix up similar names. Targeted lookups were raised to 6.
4. **No identity check on portraits.** Whatever the Wikipedia lead image was got used, including logos. **Fix:** a portrait must be a freely licensed photograph whose Commons metadata names the artist, and never a logo, signature, cover, poster or SVG.
5. **Credits for images that weren't shown.** The photo credit stayed visible when the photo failed to load. **Fix:** the credit appears only while the photo is displayed.
6. **CSP had been widened to `img-src https:`** (in 2.0) for Audius content nodes. **Fix:** Audius artwork is served same-origin by `/api/audius/art/:kind/:id/:size`, which looks the item up and fetches only the artwork named in its metadata, trying mirror hosts. `img-src` is back to `'self'`, `*.mzstatic.com` and `upload.wikimedia.org`.

## 2. What was added

- **Fallback chain:**
  1. Bundled verified photo, or official artwork (Apple, Commons, Audius).
  2. AURA lo-fi artwork. For artists, a portrait silhouette with initials is drawn on top, so it never looks like an album.
  3. A designed placeholder (`components/ui/Placeholders.tsx`): a **moonlit portrait** for artists and a **vinyl under a crescent moon** for releases.

  The placeholder is always underneath, so no box is ever empty and no broken-image icon ever shows. Sizes are fixed squares with `object-fit: cover`, so there's no layout shift (test I9).
- **Discography:**
  - Catalog artist pages have **Albums, EPs & singles** from Apple Music, with official artwork, release year, type filters, and links. Releases that are in AURA link to their playable album page with its track listing; the others open Apple Music.
  - With no exact artist match, the page says so instead of guessing.
  - Audius artist pages list **Albums & EPs** and playlists from the artist's own collections, with playable track listings, and show an empty state when there are none.
- **Local artist photos:** `scripts/fetch-artist-images.ts` (`npm run images:artists`, or `AURA_FETCH_IMAGES=1` during `npm run build`) runs the same checks and downloads each verified Commons photo at a standard width into `public/images/artists/`. It writes `data/artist-images.json` and the source table in `docs/IMAGE-SOURCES.md` (file, source URL, website, licence, author and attribution). The app uses bundled photos first, with no third-party request.

## 3. Numbers

| | |
|---|---|
| Catalog artists audited | **53** (52 real artists + AURA Studio, which always uses AURA artwork). All 52 are mapped to their own Wikipedia article, checked by a unit test. Audius artists are handled generically. |
| Artist-image root cause fixed | **All 52** real artists' portrait requests now use standard Wikimedia widths and pass identity and licence checks. |
| Artist photos verified **and rendering in production** | **Not verified here.** Wikimedia is unreachable from this environment, and web fetch and Chrome weren't usable for it. |
| Artist photos bundled locally | **0 so far.** The download script ran, found no network, and changed nothing. All 52 are listed as *pending* in `docs/IMAGE-SOURCES.md`. |
| Catalog albums audited | **86** (82 real-artist releases + 4 AURA Originals with their own covers). The cover lookup now uses each artist's exact Apple discography. How many additional covers that recovers is unknown until it runs against Apple. |
| Blank image containers fixed | **Every** Audius artist, playlist and album image now has a designed fallback, and every catalog image has a placeholder base layer. |

## 4. Images not sourced, and why

- **Artist photos (52):** pending the download script being run with network access. Until then, the same verified lookup runs at runtime in production, and any artist without a free, verified photo shows the artist placeholder.
- **Album covers: not downloaded.** Apple's artwork stays hotlinked from Apple's CDN while its rehosting terms are an open question (`docs/LICENSING-REVIEW.md` §1).
- **Google Images:** covers and photos from search results have **not** been used. They carry no usage rights, and copying them into a public app needs the rights holder's permission. They're flagged in `docs/IMAGE-SOURCES.md`.

## 5. Tests

See the README's release report for the exact runs. New tests:
- **Unit (`tests/unit/images.test.ts`, 20):** standard widths, downsizing only, identity checks (including another person, logos, signatures, covers and SVGs), the portrait route, discography (exact match, classification, catalog linking, empty when unmatched), Audius art (validation, mirrors, non-image rejection, 404) and collections.
- **E2E (`tests/e2e/images.spec.ts`, I1–I10, × 3 viewports):**
  - artist photo at standard widths, with attribution
  - broken photo → placeholder, with no credit and no broken icon
  - artist placeholders distinct from album placeholders
  - Apple covers on album pages and search
  - Audius artwork across shelves, the player, queue, favorites and recent, plus broken and missing artwork
  - discography filters, in-AURA links and track listing
  - honest empty states
  - Audius artist page with and without a picture
  - fixed square boxes and no layout shift
  - CSP allows only Apple, Wikimedia and same-origin images, and blocks other hosts

## 6. Production and Vercel notes

- Set `AURA_FETCH_IMAGES=1` in Vercel to bundle the photos at build time, or run `npm run images:artists` locally and commit `public/images/artists/`, `data/artist-images.json` and `docs/IMAGE-SOURCES.md`. **Review the generated table before a public launch.**
- Set `WIKIMEDIA_CONTACT` (Wikimedia's User-Agent policy).
- The `/api/audius/art` route runs on Vercel functions with CDN caching (one week). Check that Audius' terms allow this caching (`docs/LICENSING-REVIEW.md` §2b).
- `next/image` isn't used for remote images: AURA requests exact sizes from Apple and Wikimedia and same-origin sizes from Audius, which avoids paid Vercel image optimisation. The bundled photos are pre-sized.

## Final integration pass (8 December 2026)

- **Sourcing was not possible from the build environment.** Its network refused Wikipedia, Wikimedia Commons, itunes.apple.com and mzstatic.com (proxy HTTP 403), and Claude in Chrome was unavailable because the chat was not linked to a computer. `npm run images:artists` and `npm run images:albums` were executed and stopped without changing anything. **No artist photo or album cover was sourced, downloaded or pinned; none is marked verified.**
- **Added album pinning:** `scripts/fetch-album-artwork.ts` (`npm run images:albums`) records exact Apple Music matches in `data/album-artwork.json` (provider-hosted, not downloaded). The app uses a pinned cover before any runtime lookup.
- **Added the automated audit:** `scripts/audit-images.ts` (`npm run images:audit`, options `--network`, `--base-url=…`, `--write`). It checks references for all 53 artists and 86 albums, local files and their sizes, manifest-to-catalog associations, unrecorded files, fallback images, CSP compatibility, remote URLs, the running build, and that `docs/IMAGE-SOURCES.md` matches the manifests. Latest results are in `docs/IMAGE-AUDIT-REPORT.md`.
- **`docs/IMAGE-SOURCES.md`** is now generated (`npm run images:docs`) with the requested columns and the fixed status vocabulary.
