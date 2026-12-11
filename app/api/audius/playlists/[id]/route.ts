import { isAudiusId, normalizeList, normalizePlaylist, normalizeTrack } from "@/lib/audius/normalize";
import { bad, fail, ok } from "@/lib/audius/respond";
import { audiusApiKey, audiusGet } from "@/lib/audius/server";
import type { AudiusPlaylist, AudiusTrack, RemoteTrackDTO } from "@/lib/audius/types";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isAudiusId(id)) return bad("Invalid playlist id");
  try {
    const [meta, tracks] = await Promise.all([
      audiusGet<AudiusPlaylist[] | AudiusPlaylist>(`/playlists/${id}`, {}, { revalidate: 1800 }),
      audiusGet<AudiusTrack[]>(`/playlists/${id}/tracks`, {}, { revalidate: 1800 }),
    ]);
    const playlist = normalizePlaylist(Array.isArray(meta) ? meta[0] : meta);
    if (!playlist) return fail({ status: 404 });
    const items = normalizeList<AudiusTrack, RemoteTrackDTO>(tracks, (t) => normalizeTrack(t, audiusApiKey()));
    return ok({ playlist, tracks: items }, 1800);
  } catch (err) {
    return fail(err);
  }
}
