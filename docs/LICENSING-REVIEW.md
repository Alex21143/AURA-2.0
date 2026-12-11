# AURA: licensing and legal review (open questions)

This is an engineering summary to hand to whoever is responsible for a public launch. It is **not legal advice**, and none of the items below has been reviewed by a lawyer.

## 1. Apple Music previews and artwork (iTunes Search API): **unresolved, highest risk**

**What AURA does**
- `/api/preview` and `/api/artwork/albums` call `itunes.apple.com/search` on the server.
- They return Apple-hosted preview and artwork URLs.
- The browser streams previews and loads covers directly from Apple (`*.apple.com`, `*.mzstatic.com`).
- AURA never proxies, stores or caches the audio or images; the service worker excludes them explicitly.
- Now Playing shows "Preview courtesy of Apple Music ↗", linking to the track on Apple Music.

**Open questions**
- Apple's terms for the iTunes Search API and its affiliate and marketing guidelines say previews and artwork may be used to **promote the sale of the content** on Apple's stores, with a link back to it. AURA is a listening experience first, and it may not qualify as "promotional use".
- Apple's guidelines may require official "Listen on Apple Music" badges, rather than a text link.
- Apple's guidance asks for about 20 requests per minute or fewer per client. AURA caches lookups for a week (Next data cache plus CDN `s-maxage`) and makes them lazily, but there is no hard server-side rate limiter.
- Apple may require joining its affiliate or partner programme for a commercial deployment.

**Before a public launch**, read the current Apple Media Services / iTunes Search API terms and the Apple Music identity guidelines. Then decide whether AURA's use is allowed, or whether to switch to an officially licensed API (for example, MusicKit JS with Apple Music subscriber playback).

## 1b. Audius full-length streaming: **review before a public launch**

**What AURA does**
- Lists, search, artists and playlists come from the public Audius API (`api.audius.co/v1`) through AURA's server routes. Responses are cached for 10 to 60 minutes.
- To play a track, the browser requests `/api/audius/stream/<id>`. AURA's server first checks the track is public: not deleted, not gated, streamable and not restricted to particular API keys. It then answers with an HTTP 302 redirect to Audius' own stream endpoint.
- **AURA never proxies, transcodes, caches, stores or redistributes the audio.** It never requests previews (`preview` is never sent) and never bypasses gated content.
- Every track links to its Audius page, and every list names the Audius query behind it.
- Artwork is loaded from Audius' content nodes.

**Open questions**
- **Terms:** Audius' API terms and developer guidelines must be read and accepted by the operator. The fetch from this environment failed, so they have not been reviewed here. Check in particular:
  - attribution and branding requirements (an Audius logo, or "Powered by Audius"?)
  - whether commercial use needs a paid plan
  - whether showing play counts or trending lists in a third-party app is allowed
- **Keyless mode:** AURA works with only `app_name`. Audius now issues API keys and bearer tokens (https://api.audius.co/plans), and the keyless mode may be rate-limited or withdrawn. The live test (`tests/e2e/audius-live.spec.ts`) shows which mode works.
- **Content rights:** Audius content is uploaded by artists, who are responsible for the rights. AURA cannot verify that a given upload is licensed. Audius handles takedowns, and AURA re-checks each track's status before streaming (deleted tracks are refused).
- **Play counts:** streams through AURA count as plays on Audius (`skip_play_count` is not set). Confirm this is wanted.

## 2. Wikimedia Commons artist photos: **mostly addressed**

- Only files hosted on Commons with a Creative Commons or public-domain licence are accepted. Non-free local Wikipedia files are rejected.
- Each photo shows the author, the licence name and links to the licence and the file page on the artist page, as the CC BY / BY-SA terms require.
- **Open:** CC BY-SA "share-alike" applies to adaptations. AURA crops and blurs photos for display (object-fit, glass effects), which is generally treated as display rather than adaptation, but this should be confirmed.
- **Open:** these are photos of real people, and personality and publicity rights are separate from copyright. Commons flags some images with "personality rights" warnings, and using them in a commercial app may need consent.
- The User-Agent includes a contact address when `WIKIMEDIA_CONTACT` is set, following Wikimedia's API etiquette. **Set it in production.**

## 2b. Image audit (AURA 2.0)

- **Artist photographs:** only freely licensed Wikimedia Commons files that pass AURA's identity check (a photograph whose metadata names the artist; never a logo, signature or cover). They're bundled into `public/images/artists/` by `scripts/fetch-artist-images.ts`, with author, licence and source recorded in `docs/IMAGE-SOURCES.md`, and credited on artist pages. Credits show only while the photo is actually displayed.
- **Album covers:** these stay Apple's official artwork, hotlinked from Apple's CDN. They are **not** rehosted while §1 (Apple terms) is open. **No covers from Google Images or similar search results are used.** Search results carry no usage rights, so such covers can't be cleared for a public app without the rights holder's permission.
- **Audius artwork:** proxied and cached through `/api/audius/art` so the image CSP stays narrow. Confirm with Audius' terms that CDN caching of artwork is acceptable (it isn't stored in the project).

## 3. Song metadata

- Titles, artist names, album names and years are factual metadata typed into `data/tracks.ts`. Factual data is generally not copyrightable, but **artist names are trademarks.** AURA presents them only to identify the music, with no endorsement implied. The About page states that AURA is not affiliated with Apple or Wikimedia; it does not yet say this about the artists.

## 4. AURA's own assets: **cleared, provided the author confirms**

- The **AURA Studio tracks** were synthesized by `scripts/generate-originals.py` and contain no samples. They are no longer bundled (the app plays your own library); the script can recreate them in `public/audio`.
- The **lo-fi artwork** (`public/artwork/lofi/*`) was painted procedurally by `scripts/generate-lofi-art.py`.
- The **brand assets** (`public/brand/*`, `public/icons/*`, the favicon and the OG image) were built from vector geometry in `scripts/generate-brand.mjs` and painted backgrounds from `scripts/generate-icons.py`. They follow the user-supplied brand concept image, which is **not** shipped. **Confirm that the concept image itself was created by, or licensed to, the project owner**, because the logo is derived from it.
- The **"AURA" name:** no trademark search has been done. Several existing products and companies use "Aura" (including in audio and music). **Do a trademark clearance check before a public launch.**

## 5. Third-party software

- **npm dependencies:** all are permissively licensed (MIT, ISC, Apache-2.0, BSD). Run `npx license-checker --summary` before launch to confirm the transitive tree.
- **Geist font:** SIL Open Font License 1.1. Self-hosted through the `geist` package, so no request goes to Google Fonts or Vercel.

## 6. Privacy and terms pages

- `/privacy` and `/terms` describe the app's actual behaviour: no accounts, no analytics, localStorage only, and third-party requests to Apple, Wikimedia and the host.
- Both pages say that they have not been reviewed by a lawyer.
- **The operator must:**
  - Set `NEXT_PUBLIC_CONTACT_EMAIL`.
  - Name the operator (a person or company). The pages currently say "the operator of this deployment".
  - Review the pages against GDPR, Philippine Data Privacy Act 2012 and US state requirements for the audience they target.
