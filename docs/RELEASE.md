# AURA v1.0: release report

**Status: ready for a Vercel _preview_ deployment. NOT production-ready.** The production blockers are listed at the end.

## 1. Branding

- The concept image was rebuilt as **clean vector assets**. No screenshot or crop of the concept is shipped.
  - `public/brand/aura-wordmark.svg` and `aura-wordmark-mono.svg`: the main horizontal logo, with the star in the first A, the orbit ring behind the letters and a sparkle.
  - `public/brand/aura-mark.svg`: the A, star and orbit.
  - `public/brand/aura-insignia.svg`: a monochrome ring and mark.
  - `public/brand/aura-favicon.svg` and `app/icon.svg`: the favicon, as the mark on a violet tile.
  - `public/brand/aura-social.jpg` and `app/opengraph-image.jpg`: 1200×630, with the wordmark and "WHERE MUSIC MEETS ATMOSPHERE".
  - `public/icons/`:
    - `icon-192.png` and `icon-512.png`
    - `icon-maskable-192.png` and `icon-maskable-512.png`
    - `apple-touch-icon.png` (180)
    - `favicon-32.png` and `favicon-64.png`
  - `app/favicon.ico` (16/32/48/64).
- The app icons composite the mark over a painted lo-fi scene (moon, cherry blossoms, clouds, a lit city), made with AURA's own art engine.
- Wiring:
  - `components/brand/Brand.tsx` renders the wordmark, mark and insignia inline from `lib/brand.json`, the same geometry as the SVG files.
  - **Navigation:** the old conic-gradient ring logo is removed; the mark and wordmark replace it.
  - **Hero:** the wordmark is now the `<h1>` (accessible name "AURA"), with the tagline below.
  - **Metadata and manifest:** names, theme colours, icons, Open Graph and the Twitter card are updated.
- **The insignia rule:** the insignia appears only on AURA's original artwork (`data-art-state="aura"`). It never appears on official covers, or on loading or failed states. Test V2 enforces this.

## 2. Issues found and fixed

| Area | Issue | Fix |
|---|---|---|
| API | All failures returned 502; timeouts couldn't be told apart; a malformed JSON body was not handled consistently | Shared `upstreamStatus()`: 429 passed through, timeout → 504, other failures → 502, all `no-store`. A non-array `results` is handled |
| API | The country check was duplicated in two routes, and `ph` (lowercase) was rejected | A single `itunesCountry()`: trims, upper-cases, falls back to US |
| Security | No Content-Security-Policy; `X-Frame-Options: SAMEORIGIN` | Strict CSP (Apple and Wikimedia hosts only, `connect-src 'self'`, `frame-ancestors 'none'`), `DENY`, COOP, a tighter Permissions-Policy, and HSTS on Vercel |
| A11y | Contrast 2.8:1 and 4.49:1 on secondary text (silver-600/500) | Raised to 4.9:1 and 6.1:1 |
| A11y | Card, link and track-row accessible names didn't include their visible text (axe `label-content-name-mismatch`, about 160 nodes) | Names now come from visible content; decorative artwork is `aria-hidden` |
| A11y | Decorative artwork had `role="img"` with an empty name | It is now hidden from assistive technology when it has no alt text |
| A11y | Inline links and titles were 17–23 px tall (WCAG 2.5.8) | A `tap` utility gives hit areas of at least 24 px with no layout shift |
| A11y | Audio state changes were not announced | A polite live region (`PlaybackAnnouncer`) |
| A11y | "Sound is muted · Unmute" and other action toasts disappeared after 3.2 s, before keyboard or screen-reader users could reach them (WCAG 2.2.1) | Action toasts last 10 s, and the timer pauses on hover or focus |
| Audio | A saved muted state restored *after* a fast first tap was applied without warning | The engine re-checks for silence when hydration finishes |
| Privacy | "Reset AURA" left the artwork-lookup cache behind | Reset now clears every `aura*` key |
| Docs | No privacy, terms, about or attribution pages | `/about`, `/privacy` and `/terms`, linked from Settings |
| Release | No engines field; env docs incomplete | `"engines": {"node": ">=20.9.0"}`, a complete `.env.example`, and `.gitignore` hardened |
| PWA | Service worker cache still held the old icons | `VERSION` bumped to `aura-v3`, so the old caches are purged on activate |

## 3. Test changes (disclosed)

No test was removed and no assertion was weakened.

- **`phase3.spec.ts` (L, M, N):** the fixture image host `https://images.test/…` was blocked by the new CSP, which is correct behaviour. The fixture now uses the real hostnames (`is1-ssl.mzstatic.com`, `upload.wikimedia.org`) under an `/aura-test/` path. These are still intercepted, with no network involved, so the tests now also prove that the CSP allows the hosts AURA really uses.
- **`audio.spec.ts` (A7):** the diagnostics showed `muted:false` at failure. The test seeded `localStorage` from the old page and reloaded, and under load the app's own `pagehide` save overwrote the seed. The seed now runs in an init script in the new document. The assertions are unchanged.

## 4. Test results (actual, 7 Dec 2026, Node 22.23, headless Chrome on Linux)

| Command | Result |
|---|---|
| `npm run typecheck` | ✅ 0 errors |
| `npm run lint` | ✅ 0 errors, 0 warnings |
| `npm test` (Vitest) | ✅ **74 / 74** passed in 8 files (53 existing + 21 new API route tests) |
| `npm run build` | ✅ success; every page static or SSG; 3 API functions |
| `npm run test:e2e` (Playwright: desktop 1440, tablet 834, Pixel 7) | ✅ **209 passed, 0 failed, 13 skipped** (222 total, 14.6 min) |

- **What was skipped:**
  - 6 are live Apple/Wikimedia tests, which need `LIVE_APPLE=1` and network access.
  - 7 only apply at a different viewport (for example, desktop-only keyboard tests).
- **Earlier runs during this release** surfaced 10, then 1, failing tests. All were fixed at the root (see sections 2 and 3), not by loosening assertions:
  - The CSP blocked a fake fixture host.
  - A7's storage seeding raced the app's own save.
  - The engine reported "playing" after an early pause, which V9 now covers.
- **axe-core (WCAG 2.1 A/AA):** no serious or critical violations on 10 routes at all three viewports (V4).
- **Live APIs:** `curl https://itunes.apple.com/…` and `https://en.wikipedia.org/…` both fail to connect from the build sandbox (HTTP 000). **The live tests were not run, and live lookups are unverified.**
- **Real devices:** none tested.

## 5. Limitations and production blockers

These remain open:

1. **Live Apple and Wikimedia lookups are untested.** The build sandbox cannot reach `itunes.apple.com` or `wikipedia.org`; every request returns HTTP 502. All live-API behaviour is covered only by mocked unit tests and stubbed e2e tests. Run the smoke tests in `docs/DEPLOY-VERCEL.md` on the preview.
2. **Apple preview and artwork terms:** whether AURA's use qualifies under Apple's terms is unresolved. See `docs/LICENSING-REVIEW.md` §1.
3. **No real-device testing was performed.** `docs/MANUAL-QA.md` has not been run.
4. **Operator details:** no operator name or contact address is set (`NEXT_PUBLIC_CONTACT_EMAIL`), and the privacy policy and terms have had no legal review.
5. **Trademark:** no clearance search for "AURA". The origin and licence of the brand concept image need confirming.
6. **No server-side rate limiter** on `/api/*`. CDN caching absorbs repeat traffic, but cold-cache bursts go straight to Apple.
