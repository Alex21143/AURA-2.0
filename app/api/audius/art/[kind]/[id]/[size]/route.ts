import { NextResponse } from "next/server";
import { isAudiusId } from "@/lib/audius/normalize";
import { audiusGet } from "@/lib/audius/server";
import { ART_SIZES as SIZES, artCandidates as candidates } from "@/lib/audius/art";
import type { AudiusArtwork, AudiusPlaylist, AudiusTrack, AudiusUser } from "@/lib/audius/types";

/**
 * Same-origin artwork for Audius tracks, artist pictures and playlists.
 *
 * Audius serves artwork from many operator-run content nodes (varied domains), which would
 * otherwise force a CSP of `img-src https:`. This route looks the item up on Audius, takes the
 * artwork URL *from its metadata* (no caller-supplied URLs, so it can't be used as an open
 * proxy), tries the primary node then the listed mirrors, and returns the image with long-lived
 * CDN caching. Nothing is stored in the project.
 *
 * GET /api/audius/art/track/D7KyD/480 → image/jpeg   (kind: track | user | playlist; size: 150 | 480 | 1000)
 */
const MAX_BYTES = 5 * 1024 * 1024;

const none = (status = 404) => NextResponse.json({ error: "No artwork" }, { status, headers: { "Cache-Control": status === 404 ? "public, s-maxage=86400" : "no-store" } });

export async function GET(_req: Request, { params }: { params: Promise<{ kind: string; id: string; size: string }> }) {
  const { kind, id, size } = await params;
  if (!isAudiusId(id) || !(size in SIZES) || !["track", "user", "playlist"].includes(kind)) return none(400);
  let art: AudiusArtwork | null | undefined;
  try {
    if (kind === "track") art = (await audiusGet<AudiusTrack>(`/tracks/${id}`, {}, { revalidate: 86400 })).artwork;
    else if (kind === "user") art = (await audiusGet<AudiusUser>(`/users/${id}`, {}, { revalidate: 86400 })).profile_picture;
    else {
      const p = await audiusGet<AudiusPlaylist[] | AudiusPlaylist>(`/playlists/${id}`, {}, { revalidate: 86400 });
      art = (Array.isArray(p) ? p[0] : p)?.artwork;
    }
  } catch (e) {
    return none((e as { status?: number }).status === 404 ? 404 : 502);
  }
  for (const url of candidates(art, size as keyof typeof SIZES)) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000), next: { revalidate: 604800 } });
      const type = res.headers.get("content-type") ?? "";
      if (!res.ok || !/^image\/(jpeg|png|webp|gif)/.test(type)) continue;
      const len = Number(res.headers.get("content-length") ?? 0);
      if (len > MAX_BYTES) continue;
      const body = await res.arrayBuffer();
      if (body.byteLength > MAX_BYTES || body.byteLength === 0) continue;
      return new NextResponse(body, {
        headers: { "Content-Type": type, "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000", "X-Content-Type-Options": "nosniff" },
      });
    } catch {
      /* try the next mirror */
    }
  }
  return none(art ? 502 : 404);
}
