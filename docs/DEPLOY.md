# Deploying AURA with your private music (Vercel)

AURA plays only your own audio files. On your computer they live in `music/`. A deployed AURA streams them from a **private Vercel Blob store**: no song has a public URL, and only a device that has signed in with your passphrase can play anything.

```
music/ (your PC) ── npm run music:import ──▶ data/library.json   (titles, artists, albums, lengths, file paths)
       └──────── npm run music:upload ──▶ PRIVATE Vercel Blob   music/<same paths>   (needs the store's token)

Browser ── /media/<path> (+ session cookie) ──▶ AURA on Vercel ── checks the cookie, then reads the
        ◀──────── 206 partial content ─────────  private blob on the server with BLOB_READ_WRITE_TOKEN
```

The music is never bundled into the app: `next.config.ts` excludes `music/` from serverless functions, and `.vercelignore` keeps it out of CLI uploads.

## How private streaming works

1. The player only ever loads `/media/<path inside your music folder>` from AURA itself (`lib/media.ts`). The browser never sees a storage URL, and the Content Security Policy only allows audio from AURA's own origin.
2. On every request, `app/media/[...path]/route.ts` first checks the signed session cookie (`lib/server/auth.ts`). No valid cookie gives **401**, and the store is never contacted. Deployment Protection, middleware and the page you came from are not relied on.
3. The path is validated: no `..`, no hidden files (except the importer's `.covers` folder), and audio or image types only.
4. The route reads the file from the private store on the server with the SDK's `get(…, { access: "private" })`, using `BLOB_READ_WRITE_TOKEN`, which never leaves the server. It forwards the browser's `Range` header:
   - `Range: bytes=a-b` → **206 Partial Content** with `Content-Range` and `Accept-Ranges: bytes`. This is how seeking works.
   - Open ranges (`bytes=a-`, what `<audio>` sends) are answered **4 MB at a time**. The browser asks for the next piece by itself, so each serverless call stays short.
   - A range past the end of the file → **416** with `Content-Range: bytes */<size>`.
   - `HEAD` → size and type, fetched as a 1-byte read rather than downloading the file.
   - A missing file → **404**. A store error → **502**. There is no fallback to public storage.
5. Bytes are streamed straight through, never buffered. If the store ever answers a range request with the whole file, the route cuts out the requested bytes as they pass and then cancels the download. When the browser disconnects (skip, seek, close), the upstream download is cancelled too.
6. Every media response is `Cache-Control: private, no-store` with `Vary: Cookie`, so Vercel's CDN and other shared caches never store your music.

## Before you deploy: rights

Your collection is mostly commercial recordings. Keep AURA private: that is what the passphrase and the private store are for. Don't share the passphrase. Deployment Protection (Vercel Authentication) is still a good extra layer for Preview deployments, but AURA doesn't depend on it.

## One-time setup

### 1. Create a PRIVATE Blob store

Blob stores are **public by default**, and the access mode is chosen when the store is created. Pick **Private**:

- **Dashboard:** Vercel → your AURA project → **Storage → Create → Blob**. Name it (e.g. `aura-music`), choose a region near you, select **Private** access, and **Connect** it to the project for Production, Preview and Development.
- **Or the CLI**, from the linked project folder:
  ```powershell
  vercel blob create-store aura-music --access private --yes
  ```

Connecting the store adds `BLOB_READ_WRITE_TOKEN` to the project's environment variables. Check the store page says **Private** before uploading anything.

### 2. Set the sign-in variables in Vercel

Vercel → **Settings → Environment Variables**. Add each one for **Production** and **Preview**:

| Name | Value |
|---|---|
| `AURA_ACCESS_PASSWORD` | Your passphrase. Make it long, e.g. four or more random words. |
| `AURA_SESSION_SECRET` | 32+ random characters. Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` |

Never prefix these with `NEXT_PUBLIC_`. The build refuses to run if you do, and also if the old `NEXT_PUBLIC_AURA_MEDIA_BASE` is still set: delete that variable if you added it earlier.

### 3. Upload your 140 songs from your PC

In PowerShell, in the AURA folder, with your music in `music/`:

```powershell
# put the store's token into .env.local (either copy it from the store's ".env.local" tab, or:)
vercel env pull .env.local

npm run music:import
npm run music:upload -- --dry-run   # lists the files; uploads nothing
npm run music:upload
```

- The upload is about 700 MB (140 songs plus covers) and goes to `music/<same path>` in the private store, with no random suffix, so `data/library.json` and the store always agree.
- Each file prints a progress line. Files over 8 MB go up in parts (multipart).
- A file already in the store with the same size is skipped, so re-running after an interruption, or after adding songs, only uploads what's missing. A file whose size changed is overwritten.
- The script only uploads privately. If the store is public, the upload fails with a hint.

### 4. Deploy a Preview first

Push a branch or run `vercel deploy` (without `--prod`). Open the Preview URL:

- [ ] You are sent to **/signin**. A wrong passphrase is refused; yours signs you in.
- [ ] Alice is selected, and Play plays it in full.
- [ ] Seeking into the middle of a long song (All Too Well, 10:12) works.
- [ ] The next song starts automatically at the end.
- [ ] In a private/incognito window, opening `https://<preview>/media/Gdee/GDEE%20-%20Alice.mp3` gives **401**.

### 5. Promote

Promote the checked Preview to Production in the dashboard (Deployments → ⋯ → Promote) or with `vercel deploy --prod`.

## Environment variables

| Variable | Where | Secret | Required | Purpose |
|---|---|---|---|---|
| `BLOB_READ_WRITE_TOKEN` | Vercel (added when you connect the store); your PC's `.env.local` for uploading | **Yes** | On Vercel | Lets the server read the private store, and the upload script write to it. Never sent to the browser. |
| `AURA_ACCESS_PASSWORD` | Vercel (Production + Preview) | **Yes** | On Vercel | The passphrase typed on /signin. Changing it signs every device out. |
| `AURA_SESSION_SECRET` | Vercel (Production + Preview) | **Yes** | On Vercel | Signs the session cookie (32+ characters). Changing it signs every device out. |
| `AURA_MEDIA_STORE` | Anywhere | No | No | `blob` or `local`. Default: `blob` on Vercel (`VERCEL=1`), `local` elsewhere. |

Rules the server applies:
- **Sign-in is required** on Vercel, whenever `AURA_MEDIA_STORE=blob`, and whenever `AURA_ACCESS_PASSWORD` is set.
- If sign-in is required but `AURA_ACCESS_PASSWORD` or a 32+ character `AURA_SESSION_SECRET` is missing, every `/media` request gets **503** ("not set up"). Nothing is served openly by mistake.
- The session cookie (`aura_session`) is HttpOnly, SameSite=Lax, Secure over HTTPS, and lasts 30 days. It holds only an expiry and an HMAC signature; nothing is stored on the server. Settings → **Music access → Sign out** clears it on that device.

The optional external sources (`NEXT_PUBLIC_AURA_AUDIUS`, `NEXT_PUBLIC_AURA_YOUTUBE`, `NEXT_PUBLIC_AURA_APPLE_DISCOGRAPHY`, `NEXT_PUBLIC_SPOTIFY_CLIENT_ID`) are all off when unset. Leave them unset for a library made only of your own files.

## Local development

- **Default:** `npm run dev`. Music streams from `./music`, with no sign-in, exactly as before.
- **To try sign-in locally:** set `AURA_ACCESS_PASSWORD` and `AURA_SESSION_SECRET` in `.env.local`.
- **To play from the private store locally:** also set `AURA_MEDIA_STORE=blob` and `BLOB_READ_WRITE_TOKEN`.

## Costs (check Vercel's current pricing pages)

Private songs reach the browser through a function, so listening uses **Blob data transfer** (store → function), **function time** (each 4 MB piece is one short call), and **Fast Data Transfer** (function → browser). Storage for about 700 MB is small. Data transfer grows with listening: every play moves the whole 3–12 MB file. Check your plan's allowances in the Vercel dashboard's Usage tab after a few days of real use.

## Adding music later

1. Drop the new files into `music/`, in any folder.
2. Run `npm run music:import`. Read `docs/MUSIC-IMPORT-REPORT.md` for anything to review, and fix it in `data/library-config.json`.
3. Run `npm run music:upload`. Only the new files are uploaded.
4. Commit `data/library.json`, push, check the Preview, then promote.

Existing favorites and playlists keep working, because a song's id comes from its artist and title, not from its file.

## Known limitations

- **Song titles aren't secret.** The passphrase protects the audio and covers. The song list itself (titles, artists, file names in `data/library.json`) is part of the app's JavaScript, which anyone who opens the site can download.
- **One passphrase, no per-user accounts.** Slow guessing is the only rate limit (each wrong attempt takes 0.6 s), so use a long passphrase.
- **`Content-Length` doesn't reach the browser.** The route sets it, but Next.js's server removes `Content-Length` from route-handler responses (`next/dist/server/send-response.js`) and sends them chunked. `Content-Range` (which carries the total size) is kept, and browsers seek with it. This has been checked with `next start`, not on Vercel itself.
- **Not yet verified against real Vercel Blob.** The private path has been tested with the real `@vercel/blob` SDK against a local fake store that behaves like a CDN. Vercel documents Range requests for Blob URLs, but its examples use public stores. If the private store ever ignored `Range`, the route still answers correctly by slicing the stream. Check seeking on the first Preview.
