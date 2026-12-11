# Deploying AURA to a Vercel **preview**

AURA needs no database, no secrets and no environment variables to build or run. These steps create a **preview** deployment only. Do not promote it to production until the blockers in `docs/RELEASE.md` are resolved.

## Requirements

- Node.js **20.9 or later**. This is enforced by `"engines"` in `package.json`; Vercel's default Node 22 works.
- A Vercel account.

The build has been verified locally with Node 22.23 and npm 10.9.

## Option A: Vercel CLI (no Git needed)

```bash
cd aura
npm ci                      # installs exactly what package-lock.json pins
npm run validate            # typecheck + lint + unit tests + production build
npx vercel@latest login
npx vercel@latest link      # create/link a project; framework is auto-detected as Next.js
# optional, non-secret settings for the Preview environment:
npx vercel@latest env add ITUNES_COUNTRY preview             # e.g. PH
npx vercel@latest env add NEXT_PUBLIC_CONTACT_EMAIL preview  # e.g. hello@example.com
npx vercel@latest env add WIKIMEDIA_CONTACT preview          # e.g. hello@example.com
npx vercel@latest           # ← preview deployment. Do NOT pass --prod.
```

The CLI prints a `https://aura-<hash>-<team>.vercel.app` preview URL.

## Option B: Git integration

1. Push the repository to GitHub, GitLab or Bitbucket. `.gitignore` already excludes `node_modules`, `.next`, `.env*`, `.vercel` and test output.
2. In Vercel, choose **Add New → Project** and import the repo. Keep the detected settings:
   - Framework: Next.js
   - Build command: `next build`
   - Output: default
   - Install command: `npm ci` (or the default, `npm install`, which respects the lockfile)
3. Under **Settings → Environment Variables**, add the optional variables below to **Preview** only.
4. Push to any branch other than the production branch, for example `git checkout -b release/v1.0 && git push -u origin release/v1.0`. Vercel builds a preview for that branch. Merging to the production branch would deploy to production, so don't merge yet.

## Environment variables (all optional, none secret)

| Variable | Default | Purpose |
|---|---|---|
| `ITUNES_COUNTRY` | `US` | Apple storefront for preview and artwork lookups. Use `PH` for the Philippine store. Invalid values fall back to `US` (unit-tested). |
| `NEXT_PUBLIC_CONTACT_EMAIL` | — | Shown on /about, /privacy and /terms. If empty, the pages say no contact has been published. |
| `WIKIMEDIA_CONTACT` | `https://vercel.com` | Contact sent in the Wikimedia API User-Agent. Set a real address. |
| `NEXT_PUBLIC_SITE_URL` | Vercel URL | Canonical and Open Graph base URL. On Vercel, `VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL` are used automatically. |
| `AUDIUS_API_KEY` | — | Optional public Audius app key (sent as `api_key`). Create at https://api.audius.co/plans. |
| `AUDIUS_BEARER_TOKEN` | — | Optional **secret**, server-only (sent as `Authorization: Bearer`). Add it as a *Sensitive* variable. Never use a `NEXT_PUBLIC_` name. |
| `AUDIUS_APP_NAME` | `AURA` | App name reported to Audius. |
| `AUDIUS_MAX_RPS` | `6` | Per-instance ceiling on requests per second to Audius (the free plan allows 10/s). |
| `AUDIUS_API_URL` | `https://api.audius.co/v1` | Override only for testing. Leave unset in deployments. |
| `AURA_FETCH_IMAGES` | — | Set to `1` (Preview and Production) to download the verified, freely licensed artist photos from Wikimedia Commons into `public/images/artists/` during `npm run build`. Tolerant: if Wikimedia is unreachable the build continues, and photos are looked up at runtime instead. It also pins exact Apple Music album covers (provider-hosted, never downloaded) into `data/album-artwork.json`; this step waits about 3 s per album to respect Apple's rate limit, so expect a few extra minutes of build time. |

`NEXT_PUBLIC_*` values are embedded in the browser bundle, so never put secrets in them. AURA has no secrets.

## What Vercel serves

- **Static:** almost every page (prerendered), `/audio/*` and `/artwork/*` (immutable, cached for a year), `/icons/*`, `/brand/*`, `/sw.js` (no-cache), and `/manifest.webmanifest`.
- **Serverless functions:**
  - `/api/preview`
  - `/api/artwork/albums`
  - `/api/artwork/artist`

  These are cached on the CDN through `s-maxage` (one week; one day for "not found"). Failures are `no-store`, so they retry.
- **Security headers:** set in `next.config.ts` (CSP, `X-Frame-Options: DENY`, nosniff, Referrer-Policy, Permissions-Policy, COOP, and HSTS on Vercel). On **preview** deployments (`VERCEL_ENV=preview`), the CSP also allows `vercel.live` so the Vercel Toolbar works.

## Smoke test on the preview URL

These checks use the **live** Apple and Wikimedia APIs. They were never reachable from the development sandbox, so this is the first real test of them:

```bash
curl -s "https://<preview-url>/api/preview?title=Hero&artist=Mariah%20Carey&album=Music%20Box" | head -c 300
curl -s "https://<preview-url>/api/artwork/albums?artist=lany" | head -c 300
curl -s "https://<preview-url>/api/artwork/artist?artist=mariah-carey" | head -c 300
curl -sI "https://<preview-url>/" | grep -i "content-security-policy\|strict-transport"
# Full live-API e2e suite against the preview:
LIVE_APPLE=1 E2E_BASE_URL=https://<preview-url> npx playwright test tests/e2e/live.spec.ts
# Audius: real trending, search, and a full-length stream played past 45 s in a real browser
node scripts/audius-smoke.mjs https://<preview-url>
LIVE_AUDIUS=1 E2E_BASE_URL=https://<preview-url> npx playwright test tests/e2e/audius-live.spec.ts --project=desktop
```

> **Vercel Deployment Protection:** previews are behind Vercel authentication by default. To run automated tests against a protected preview, create a *Protection Bypass for Automation* secret and send the `x-vercel-protection-bypass` header, or temporarily disable protection for previews. Don't commit the bypass secret.

Then work through `docs/MANUAL-QA.md` on real devices.

## Promote later (not now)

Once the blockers are cleared, promote with `npx vercel@latest promote <preview-url>`, or by merging to the production branch.
