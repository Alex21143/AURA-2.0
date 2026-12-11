/**
 * Spotify playlist import — metadata only. Spotify audio is never requested, downloaded or played.
 *
 * Uses Spotify's Authorization Code flow with PKCE (no client secret anywhere), so it runs in the
 * browser. Needs NEXT_PUBLIC_SPOTIFY_CLIENT_ID (public by design) and the redirect URI
 * `<your AURA origin>/import/spotify` registered in the Spotify app. The access token lives only in
 * this tab's sessionStorage.
 *
 * Spotify restrictions to be aware of: apps in Development Mode only work for users added to the
 * app's allowlist in the Spotify dashboard, and Spotify may refuse access to some playlists it
 * owns (editorial / algorithmic). AURA imports what the API returns and reports the rest.
 */
export const SPOTIFY_CLIENT_ID = (process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID ?? "").trim();
export const spotifyConfigured = () => /^[a-f0-9]{32}$/i.test(SPOTIFY_CLIENT_ID);

const SCOPES = "playlist-read-private playlist-read-collaborative";
const VERIFIER_KEY = "aura-spotify-verifier";
const TOKEN_KEY = "aura-spotify-token";

export const redirectUri = () => `${window.location.origin}/import/spotify`;

const b64url = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

export async function startSpotifyLogin() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  sessionStorage.setItem(VERIFIER_KEY, verifier);
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const url = new URL("https://accounts.spotify.com/authorize");
  url.search = new URLSearchParams({
    client_id: SPOTIFY_CLIENT_ID,
    response_type: "code",
    redirect_uri: redirectUri(),
    code_challenge_method: "S256",
    code_challenge: challenge,
    scope: SCOPES,
  }).toString();
  window.location.assign(url.toString());
}

export async function finishSpotifyLogin(code: string): Promise<string> {
  const verifier = sessionStorage.getItem(VERIFIER_KEY);
  if (!verifier) throw new Error("The Spotify sign-in expired. Try connecting again.");
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: SPOTIFY_CLIENT_ID, grant_type: "authorization_code", code, redirect_uri: redirectUri(), code_verifier: verifier }),
  });
  sessionStorage.removeItem(VERIFIER_KEY);
  if (!res.ok) throw new Error("Spotify didn't accept the sign-in.");
  const j = (await res.json()) as { access_token: string; expires_in: number };
  sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ t: j.access_token, exp: Date.now() + j.expires_in * 1000 - 60_000 }));
  return j.access_token;
}

export function spotifyToken(): string | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(TOKEN_KEY) ?? "null") as { t: string; exp: number } | null;
    return v && v.exp > Date.now() ? v.t : null;
  } catch {
    return null;
  }
}
export const forgetSpotify = () => sessionStorage.removeItem(TOKEN_KEY);

async function api<T>(token: string, path: string): Promise<T> {
  const res = await fetch(path.startsWith("http") ? path : `https://api.spotify.com/v1${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) {
    forgetSpotify();
    throw new Error("Your Spotify session ended. Connect again.");
  }
  if (res.status === 403) throw new Error("Spotify refused access (the app may be in Development Mode without you on its allowlist, or the playlist isn't available to apps).");
  if (res.status === 429) throw new Error("Spotify is rate limiting. Wait a minute and try again.");
  if (!res.ok) throw new Error(`Spotify error ${res.status}`);
  return (await res.json()) as T;
}

export interface SpotifyPlaylist {
  id: string;
  name: string;
  tracks: number;
  owner: string;
}
export interface SpotifySong {
  title: string;
  artist: string;
  album: string;
  durationSec: number;
  isrc?: string;
}

export async function myPlaylists(token: string): Promise<SpotifyPlaylist[]> {
  const out: SpotifyPlaylist[] = [];
  let next: string | null = "/me/playlists?limit=50";
  while (next && out.length < 500) {
    const page: { items: Array<{ id: string; name: string; tracks?: { total: number }; owner?: { display_name?: string } } | null>; next: string | null } = await api(token, next);
    for (const p of page.items) if (p) out.push({ id: p.id, name: p.name, tracks: p.tracks?.total ?? 0, owner: p.owner?.display_name ?? "" });
    next = page.next;
  }
  return out;
}

export async function playlistSongs(token: string, id: string, max = 300): Promise<SpotifySong[]> {
  const out: SpotifySong[] = [];
  const fields = "items(track(type,name,duration_ms,artists(name),album(name),external_ids(isrc))),next";
  let next: string | null = `/playlists/${encodeURIComponent(id)}/tracks?limit=100&fields=${encodeURIComponent(fields)}`;
  while (next && out.length < max) {
    const page: { items: Array<{ track: { type?: string; name: string; duration_ms: number; artists: { name: string }[]; album?: { name: string }; external_ids?: { isrc?: string } } | null }>; next: string | null } = await api(token, next);
    for (const it of page.items) {
      const t = it.track;
      if (!t || t.type === "episode" || !t.name) continue;
      out.push({ title: t.name, artist: t.artists.map((a) => a.name).join(", "), album: t.album?.name ?? "", durationSec: Math.round(t.duration_ms / 1000), isrc: t.external_ids?.isrc });
    }
    next = page.next;
  }
  return out.slice(0, max);
}
