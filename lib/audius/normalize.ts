import type {
  AudiusArtwork,
  AudiusPlaylist,
  AudiusTrack,
  AudiusUser,
  RemoteArtistDTO,
  RemotePlaylistDTO,
  RemoteTrackDTO,
  UnavailableReason,
} from "@/lib/audius/types";
import type { Track } from "@/lib/types";

export const AUDIUS_WEB = "https://audius.co";
export const TRACK_PREFIX = "audius:";
export const USER_PREFIX = "audius-user:";
export const PLAYLIST_PREFIX = "audius-playlist:";

/** Audius ids are short hashids (e.g. "D7KyD"). Anything else is rejected before it reaches upstream. */
export const isAudiusId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9]{1,16}$/.test(v);

export const isAudiusTrackId = (id: string) => id.startsWith(TRACK_PREFIX);
export const audiusIdOf = (id: string) => id.slice(id.indexOf(":") + 1);

const httpsOnly = (u?: string | null) => (u && /^https:\/\//.test(u) ? u : undefined);

function art(a: AudiusArtwork | null | undefined, size: "150x150" | "480x480" | "1000x1000"): string | undefined {
  if (!a) return undefined;
  return httpsOnly(a[size]) ?? httpsOnly(a["480x480"]) ?? httpsOnly(a["1000x1000"]) ?? httpsOnly(a["150x150"]);
}

/**
 * Whether AURA may stream a track. Never bypasses access rules: deleted, gated (tip/follow/purchase/
 * token), non-streamable, app-restricted or unavailable tracks are shown but not played.
 */
export function playability(t: AudiusTrack, apiKey?: string): { playable: boolean; reason?: UnavailableReason } {
  if (t.is_delete) return { playable: false, reason: "deleted" };
  if (t.is_available === false || t.user?.is_deactivated) return { playable: false, reason: "unavailable" };
  if (t.is_stream_gated || (t.stream_conditions && Object.keys(t.stream_conditions as object).length > 0)) return { playable: false, reason: "gated" };
  if (t.access && t.access.stream === false) return { playable: false, reason: "gated" };
  if (t.is_streamable === false) return { playable: false, reason: "not-streamable" };
  if (t.allowed_api_keys && t.allowed_api_keys.length > 0 && !(apiKey && t.allowed_api_keys.includes(apiKey))) return { playable: false, reason: "restricted" };
  if (!(Number(t.duration) > 0)) return { playable: false, reason: "unavailable" };
  return { playable: true };
}

export function normalizeTrack(t: AudiusTrack, apiKey?: string): RemoteTrackDTO | null {
  if (!t || !isAudiusId(t.id) || typeof t.title !== "string" || !t.user || !isAudiusId(t.user.id)) return null;
  const { playable, reason } = playability(t, apiKey);
  const year = t.release_date ? new Date(t.release_date).getUTCFullYear() : undefined;
  return {
    id: `${TRACK_PREFIX}${t.id}`,
    providerId: t.id,
    title: t.title.trim().slice(0, 200),
    artist: (t.user.name || t.user.handle || "Unknown artist").trim().slice(0, 120),
    artistId: `${USER_PREFIX}${t.user.id}`,
    artistHandle: t.user.handle,
    // Served same-origin by /api/audius/art (keeps the image CSP narrow; see that route).
    artworkUrl: art(t.artwork, "480x480") ? `/api/audius/art/track/${t.id}/480` : undefined,
    artworkLargeUrl: art(t.artwork, "1000x1000") ? `/api/audius/art/track/${t.id}/1000` : undefined,
    duration: Math.max(0, Math.round(Number(t.duration) || 0)),
    genre: t.genre || undefined,
    mood: t.mood || undefined,
    year: year && Number.isFinite(year) && year > 1900 ? year : undefined,
    permalink: t.permalink ? `${AUDIUS_WEB}${t.permalink.startsWith("/") ? "" : "/"}${t.permalink}` : `${AUDIUS_WEB}/${t.user.handle}`,
    playCount: typeof t.play_count === "number" ? t.play_count : undefined,
    playable,
    unavailableReason: reason,
  };
}

export function normalizeUser(u: AudiusUser): RemoteArtistDTO | null {
  if (!u || !isAudiusId(u.id) || !u.handle) return null;
  return {
    id: `${USER_PREFIX}${u.id}`,
    providerId: u.id,
    name: (u.name || u.handle).trim().slice(0, 120),
    handle: u.handle,
    bio: u.bio?.slice(0, 600) || undefined,
    location: u.location || undefined,
    followers: u.follower_count,
    trackCount: u.track_count,
    verified: !!u.is_verified,
    pictureUrl: art(u.profile_picture ?? undefined, "480x480") ? `/api/audius/art/user/${u.id}/480` : undefined,
    coverUrl: undefined,
    permalink: `${AUDIUS_WEB}/${u.handle}`,
  };
}

export function normalizePlaylist(p: AudiusPlaylist): RemotePlaylistDTO | null {
  if (!p || !isAudiusId(p.id) || !p.user || !isAudiusId(p.user.id)) return null;
  return {
    id: `${PLAYLIST_PREFIX}${p.id}`,
    providerId: p.id,
    title: (p.playlist_name || "Untitled").trim().slice(0, 200),
    description: p.description?.slice(0, 600) || undefined,
    isAlbum: !!p.is_album,
    artworkUrl: art(p.artwork, "480x480") ? `/api/audius/art/playlist/${p.id}/480` : undefined,
    owner: p.user.name || p.user.handle,
    ownerId: `${USER_PREFIX}${p.user.id}`,
    trackCount: p.track_count,
    permalink: p.permalink ? `${AUDIUS_WEB}${p.permalink.startsWith("/") ? "" : "/"}${p.permalink}` : `${AUDIUS_WEB}/${p.user.handle}`,
  };
}

export function normalizeList<T, R>(items: unknown, fn: (x: T) => R | null): R[] {
  if (!Array.isArray(items)) return [];
  const out: R[] = [];
  const seen = new Set<string>();
  for (const it of items) {
    const r = fn(it as T);
    const id = (r as { id?: string } | null)?.id;
    if (r && id && !seen.has(id)) {
      seen.add(id);
      out.push(r);
    }
  }
  return out;
}

/** The unified AURA Track for a remote Audius track. */
export function toTrack(d: RemoteTrackDTO): Track {
  return {
    id: d.id,
    title: d.title,
    artistIds: [d.artistId],
    artist: d.artist,
    album: "Single · Audius",
    albumId: d.id,
    year: d.year ?? 0,
    duration: d.duration,
    genres: d.genre ? [d.genre] : [],
    source: { kind: "audius", id: d.providerId },
    remote: {
      provider: "audius",
      artworkUrl: d.artworkUrl,
      artworkLargeUrl: d.artworkLargeUrl,
      permalink: d.permalink,
      artistHandle: d.artistHandle,
      mood: d.mood,
      playCount: d.playCount,
      unavailable: d.playable ? undefined : (d.unavailableReason ?? "unavailable"),
    },
  };
}
