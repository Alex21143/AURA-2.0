# AURA artwork system

Artist photos and album covers are resolved independently of music playback. Apple previews and Audius streaming play the music; they don't decide whether artwork shows.

## How the app picks an image

`lib/artwork/resolver.ts` resolves every artist and album in this order. The first hit wins:

| Tier | Source | Needs network? |
|---|---|---|
| 1. Override | `ARTWORK_OVERRIDES` in `data/artwork.ts` (images you hold permission for) | No |
| 2. Approved | `data/artwork-approvals.json`, records with `status: "approved"` that pass validation | No (local) |
| 3. Bundled | Legacy manifests: `data/artist-images.json` (Commons photos), `data/album-artwork.json` (pinned covers) | No |
| 4. Runtime | Live lookups (Apple covers, Commons portraits), only if enabled by `NEXT_PUBLIC_AURA_ARTWORK_RUNTIME` | Yes |
| 5. Fallback | AURA's placeholder and lo-fi artwork | No |

Tiers 1–3 show even when every provider is down or switched off. A record that is `pending-review` or `rejected`, or that fails validation, is never shown. The item keeps the AURA fallback.

`NEXT_PUBLIC_AURA_ARTWORK_RUNTIME` takes these values:

- `apple,wikimedia` (default): current behaviour.
- `wikimedia`: no Apple artwork lookups.
- `none`: only approved and bundled images, otherwise the fallback.

This setting doesn't affect Apple preview playback. Changing it needs a rebuild, because it is a `NEXT_PUBLIC_` variable.

## Pinned Apple covers (current state)

`data/album-artwork.json` holds 79 Apple Music covers, checked on 2026-12-08. Each is a 600×600 image hosted on Apple's CDN, with a link to the album's Apple Music page. The bytes are never downloaded or rehosted (see `docs/LICENSING-REVIEW.md` §1).

- 73 of them are exact matches under `sameRelease`: same artist, same title, no edition qualifier.
- 6 have a `visualMatch` note. These were checked by eye because Apple names the release differently: two singles with a featured-artist credit, "The Goo Goo Dolls", the 1992 *Boomerang* soundtrack credited to Various Artists, and two editions (*Science & Faith*, *As I Am*) whose artwork matches the original's cover on MusicBrainz/Cover Art Archive. `npm run images:albums` never overwrites these records, and the audit accepts them with their note.
- 6 albums stay unresolved. The reasons are in the manifest's `unresolved` list.

## Getting new artwork: discover → review → approve

### 1. Discover (official APIs only)

`npm run artwork:discover` queries these providers for every artist and album that has no approved or bundled image:

| Provider | Used for | Cost | Licence information |
|---|---|---|---|
| MusicBrainz + Cover Art Archive | Album covers, matched to the exact release group (original vs deluxe, live, soundtrack…) | Free, no key; 1 request/s | None: images stay copyrighted by their owners |
| Wikimedia Commons | Artist photos | Free, no key | Yes: only CC/public-domain files are offered |
| Openverse (WordPress.org) | Artist photos, sometimes covers | Free, no key; anonymous rate limit | Yes, from the source platform; check it on the source page |
| Brave Search image API (optional) | Web image discovery: press photos, covers on official sites | **Paid**: Brave lists $5 per 1,000 requests, with $5 of free credit a month; card required | None |

Google Images isn't used. Google's Custom Search JSON API is closed to new customers and ends on 1 January 2027, and scraping Google Images is not allowed. Bing's Search APIs were retired on 11 August 2025.

Discovery writes `artwork-review/index.html` and `artwork-review/candidates.json`. Both are git-ignored. For each candidate, the page shows the image, its dimensions, the source page, creator and licence when known, and a verdict:

- **likely**: exact artist and exact release, from structured MusicBrainz data. It still needs a licensing decision.
- **needs-visual-check**: plausible; a person must look at it.
- **rejected**: wrong artist, wrong edition or version, logo or poster, too small, or broken URL.

Discovery never approves anything and never changes what the app shows.

### 2. Review

Open the review page. For each candidate:

1. Open the source page.
2. Confirm it is this artist, or this exact release (not a deluxe edition, re-recording, live album or a different single).
3. Establish the licence or permission.

A search result, or a search engine's licence filter, isn't permission.

### 3. Approve, keep pending, or reject

The review page shows the command for each candidate:

```
npm run artwork:approve -- album:taylor-swift-fearless --candidate=1 --status=approved --confirmed --permission="Written permission from <label>, 2026-12-08"
npm run artwork:approve -- artist:mariah-carey --candidate=0 --status=approved --confirmed --license="CC BY-SA 4.0"
npm run artwork:approve -- album:ben-and-ben-ben-and-ben --candidate=2 --status=pending-review
npm run artwork:approve -- album:ben-and-ben-ben-and-ben --status=rejected --notes="unrelated single"
```

For an image you found yourself, for example via Google Images in your browser, give the original image and page. Never use a Google thumbnail or result URL:

```
npm run artwork:approve -- artist:arthur-nery --image-url=https://… --source-page=https://… --license="…" --rights-holder="…" --confirmed --status=approved
```

Rules enforced by the script and the audit:

- `approved` needs a licence or recorded permission. It also needs `--confirmed`, unless the album candidate was an exact structured match.
- Only approved images are downloaded, into `public/images/artists/<id>.jpg` or `public/images/albums/<id>.jpg`. The bytes must be a real JPEG, PNG or WebP with a shortest side of at least 300 px (600+ preferred). Images are never upscaled.
- An existing file is replaced only after the new one passes every check.
- Image-search URLs (google, gstatic, bing…) are refused as sources.
- `--storage=remote` is accepted only for hosts the CSP already allows (Wikimedia, Apple). Everything else is stored locally, so the CSP never has to be widened.
- `rejected` removes any bundled file for that item.

Each change regenerates the tables in `docs/IMAGE-SOURCES.md`.

### 4. Check

```
npm run images:audit -- --network --write
```

The audit reports totals, correctly matched images, approved local and remote assets, pending licensing reviews, runtime-only (unverified) lookups, missing images, broken URLs, undersized images and wrong-release matches. Its results go to `docs/IMAGE-AUDIT-REPORT.md`. An HTTP 200 alone never counts as verified.

## Setup on Windows

PowerShell or Command Prompt, from the project folder:

```
npm install
copy .env.example .env.local
```

Edit `.env.local`:

- `AURA_CONTACT`: your email or site, for the MusicBrainz User-Agent.
- `BRAVE_SEARCH_API_KEY`: only if you decide to use the paid Brave search.
- `NEXT_PUBLIC_AURA_ARTWORK_RUNTIME`: leave empty to keep current behaviour.

Then:

```
npm run artwork:discover
start artwork-review\index.html
npm run artwork:approve -- album:<id> --candidate=<n> --status=approved --confirmed --license="<licence>"
npm run images:audit -- --network --write
npm run typecheck
npm run lint
npm test
npm run build
```

A full discovery run over all 137 items takes roughly 10–15 minutes, because of the providers' rate limits. Use `--only=<id>,<id>` and `--kind=artists` or `--kind=albums` to run part of it. To include the paid Brave search, add `--providers=musicbrainz,wikimedia,openverse,brave --confirm-cost`. The script refuses to call Brave without `--confirm-cost` and prints the request count first.

In PowerShell, keep the quotes around values with spaces, as shown.
