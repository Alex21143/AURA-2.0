import type { NextRequest } from "next/server";
import { isAudiusId, normalizeList, normalizeTrack, normalizeUser } from "@/lib/audius/normalize";
import { bad, fail, ok } from "@/lib/audius/respond";
import { audiusApiKey, audiusGet, paging } from "@/lib/audius/server";
import type { AudiusTrack, AudiusUser, RemoteTrackDTO } from "@/lib/audius/types";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isAudiusId(id)) return bad("Invalid artist id");
  const { limit, offset } = paging(req.nextUrl.searchParams, 30);
  try {
    const [user, tracks] = await Promise.all([
      audiusGet<AudiusUser>(`/users/${id}`, {}, { revalidate: 3600 }),
      audiusGet<AudiusTrack[]>(`/users/${id}/tracks`, { limit, offset, sort_method: "plays" }, { revalidate: 1800 }),
    ]);
    const artist = normalizeUser(user);
    if (!artist) return fail({ status: 502 });
    const items = normalizeList<AudiusTrack, RemoteTrackDTO>(tracks, (t) => normalizeTrack(t, audiusApiKey()));
    return ok({ artist, tracks: { items, offset, limit, hasMore: Array.isArray(tracks) && tracks.length >= limit } }, 1800);
  } catch (err) {
    return fail(err);
  }
}
