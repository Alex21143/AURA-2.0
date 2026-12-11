import type { NextRequest } from "next/server";
import { normalizeList, normalizeTrack } from "@/lib/audius/normalize";
import { bad, fail, ok } from "@/lib/audius/respond";
import { audiusApiKey, audiusGet, paging } from "@/lib/audius/server";
import { SHELF_MAP } from "@/lib/audius/shelves";
import type { AudiusTrack, Page, RemoteTrackDTO } from "@/lib/audius/types";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const shelf = SHELF_MAP.get((await params).id);
  if (!shelf) return bad("Unknown shelf");
  const { limit, offset } = paging(req.nextUrl.searchParams, 24);
  const q = shelf.query;
  try {
    const raw =
      q.kind === "trending"
        ? await audiusGet<AudiusTrack[]>("/tracks/trending", { genre: q.genre, time: q.time, limit, offset }, { revalidate: 900 })
        : q.kind === "underground"
          ? await audiusGet<AudiusTrack[]>("/tracks/trending/underground", { limit, offset }, { revalidate: 900 })
          : await audiusGet<AudiusTrack[]>("/tracks/search", { query: q.q, sort_method: q.sort, genre: q.genre, limit, offset }, { revalidate: 900 });
    const items = normalizeList<AudiusTrack, RemoteTrackDTO>(raw, (t) => normalizeTrack(t, audiusApiKey()));
    return ok({ shelf: { id: shelf.id, title: shelf.title, source: shelf.source }, items, offset, limit, hasMore: Array.isArray(raw) && raw.length >= limit } satisfies Page<RemoteTrackDTO> & { shelf: unknown }, 900);
  } catch (err) {
    return fail(err);
  }
}
