import type { Track } from "@/lib/types";

export const isRemoteArtist = (id: string) => id.startsWith("audius-user:");

/** In-app page for an artist id (bundled catalog or Audius). */
export const artistHref = (id: string) => (isRemoteArtist(id) ? `/audius/artist/${encodeURIComponent(id.slice("audius-user:".length))}` : `/artists/${id}`);

/** In-app album page, or null for remote singles (they link out to the provider instead). */
export const albumHref = (t: Pick<Track, "albumId" | "remote">) => (t.remote ? null : `/albums/${t.albumId}`);
