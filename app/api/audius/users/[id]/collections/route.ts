import { isAudiusId, normalizeList, normalizePlaylist } from "@/lib/audius/normalize";
import { bad, fail, ok } from "@/lib/audius/respond";
import { audiusGet } from "@/lib/audius/server";
import type { AudiusPlaylist, RemotePlaylistDTO } from "@/lib/audius/types";

/**
 * An Audius artist's own collections, split into albums/EPs (`is_album`) and playlists.
 * Albums link to /audius/playlist/:id, which shows the playable track listing.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isAudiusId(id)) return bad("Invalid artist id");
  try {
    const raw = await audiusGet<AudiusPlaylist[]>(`/users/${id}/playlists`, { limit: 50 }, { revalidate: 1800 });
    // Only collections the artist owns (not ones they reposted).
    const own = (Array.isArray(raw) ? raw : []).filter((p) => p?.user?.id === id);
    const items = normalizeList<AudiusPlaylist, RemotePlaylistDTO>(own, normalizePlaylist);
    return ok({ albums: items.filter((p) => p.isAlbum), playlists: items.filter((p) => !p.isAlbum) }, 1800);
  } catch (err) {
    return fail(err);
  }
}
