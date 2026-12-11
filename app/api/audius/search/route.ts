import type { NextRequest } from "next/server";
import { normalizeList, normalizePlaylist, normalizeTrack, normalizeUser } from "@/lib/audius/normalize";
import { bad, fail, ok } from "@/lib/audius/respond";
import { audiusApiKey, audiusGet, cleanQuery, paging } from "@/lib/audius/server";
import type { AudiusPlaylist, AudiusTrack, AudiusUser } from "@/lib/audius/types";

const TYPES = new Set(["tracks", "users", "playlists"]);

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const query = cleanQuery(sp.get("q"));
  const type = sp.get("type") ?? "tracks";
  if (query.length < 2) return bad("Query must be at least 2 characters");
  if (!TYPES.has(type)) return bad("Unknown type");
  const { limit, offset } = paging(sp, 20);
  try {
    const raw = await audiusGet<unknown[]>(`/${type}/search`, { query, limit, offset }, { revalidate: 600 });
    const items =
      type === "tracks"
        ? normalizeList<AudiusTrack, ReturnType<typeof normalizeTrack>>(raw, (t) => normalizeTrack(t, audiusApiKey()))
        : type === "users"
          ? normalizeList<AudiusUser, ReturnType<typeof normalizeUser>>(raw, normalizeUser)
          : normalizeList<AudiusPlaylist, ReturnType<typeof normalizePlaylist>>(raw, normalizePlaylist);
    return ok({ type, query, items, offset, limit, hasMore: Array.isArray(raw) && raw.length >= limit }, 600);
  } catch (err) {
    return fail(err);
  }
}
