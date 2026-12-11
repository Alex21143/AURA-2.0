# Running AURA locally (Windows)

## 1. Install
1. Install **Node.js 20 LTS or newer** from https://nodejs.org (the Windows installer; keep "Add to PATH" ticked).
2. Unzip the project, e.g. to `C:\Users\<you>\Projects\aura`.
3. Put your music in a folder named `music` inside the project. Unzip both of your music ZIPs into it, keeping their folders: `aura\music\Adele\…`, `aura\music\Gdee\GDEE - Alice.mp3`, and so on.
4. Open **PowerShell** in the project folder (Shift + right-click → "Open PowerShell window here") and run:
   ```powershell
   npm ci
   copy .env.example .env.local
   npm run music:import
   npm run dev
   ```
5. Open http://localhost:3000. Alice by GDee is selected; press Play.

Music is served from `music\` on your PC while developing. To deploy, see `docs/DEPLOY.md`.

For a production-like run instead: `npm run build`, then `npm start`.

## 2. Environment variables (`.env.local`)
All are optional; AURA runs with none of them.

| Variable | Needed for | Secret? |
|---|---|---|
| `AUDIUS_API_KEY` | Higher Audius limits (create at https://api.audius.co/plans). Without it AURA uses Audius' keyless mode with `app_name=AURA`. | No (public key) |
| `AUDIUS_BEARER_TOKEN` | Only if your Audius plan gives you one. Server-side only, never prefix with `NEXT_PUBLIC_`. | **Yes** |
| `AUDIUS_APP_NAME` | Name reported to Audius (default `AURA`). | No |
| `NEXT_PUBLIC_SPOTIFY_CLIENT_ID` | Spotify playlist import. | No (PKCE client id) |
| `NEXT_PUBLIC_AURA_YOUTUBE` | `on` enables the optional YouTube player. Off by default. | No |
| `YOUTUBE_API_KEY` | Only for the `npm run playback:resolve` script. Never used by the app. | Yes, keep it local |

`.env.local` is git-ignored, so don't commit it.

## 3. Audius setup
Nothing is required: search, artist pages, playlists and full-length streaming work keyless. For production traffic, create a free key at https://api.audius.co/plans and set `AUDIUS_API_KEY`. AURA rate-limits itself to 6 requests/second per server (`AUDIUS_MAX_RPS`).

Re-check the catalog against Audius at any time:
```powershell
npm run audius:match
npm run playback:audit
```

## 4. Spotify import setup (optional)
1. Go to https://developer.spotify.com/dashboard, then **Create app**.
2. Under **Redirect URIs**, add `http://127.0.0.1:3000/import/spotify`, plus your deployed address, e.g. `https://<your-app>.vercel.app/import/spotify`. Spotify doesn't accept `localhost` redirect URIs for new apps, so open AURA at http://127.0.0.1:3000 when testing locally.
3. Tick **Web API**, save, and copy the **Client ID** into `.env.local` as `NEXT_PUBLIC_SPOTIFY_CLIENT_ID=…`.
4. While the app is in **Development Mode**, add each person who will use the import under **User Management** (Spotify only lets allowlisted users sign in).
5. Restart `npm run dev`. Go to Library, then **Import from Spotify**.

The import reads titles, artists, albums, lengths and ISRCs only. Each song is matched on Audius by ISRC first, then by the artist's own verified account, with the exact title and length. Matches are saved as an AURA playlist, and songs that aren't on Audius are listed, never substituted. Spotify audio is never used.

## 5. Settings that affect playback
**Settings → 30-second previews.** When on (the default), songs with no full-length source play Apple's preview, always labelled **Preview · 0:30**. When off, those songs are marked **Unavailable** and skipped.
