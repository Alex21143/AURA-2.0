import type { NextRequest } from "next/server";
import { pickAudius, primaryArtist, type AudiusCandidate } from "@/lib/audiusMatch";
import { normalizeTrack } from "@/lib/audius/normalize";
import { bad, fail, ok } from "@/lib/audius/respond";
import { audiusApiKey, audiusGet, cleanQuery } from "@/lib/audius/server";
import type { AudiusTrack } from "@/lib/audius/types";

/**
 * GET /api/audius/match?title=…&artist=…&duration=…&isrc=…
 * Finds the artist's own full-length upload of one song (ISRC first), using lib/audiusMatch.ts.
 * Used by the Spotify import. Returns { match: RemoteTrackDTO | null, matchedBy?, reason? }.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const title = cleanQuery(sp.get("title"));
  const artist = cleanQuery(sp.get("artist"));
  const duration = Math.max(0, Math.min(3600, Number(sp.get("duration")) || 0));
  const isrcRaw = (sp.get("isrc") ?? "").trim().toUpperCase();
  const isrc = /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(isrcRaw) ? isrcRaw : undefined;
  if (!title || !artist) return bad("title and artist are required");
  try {
    const byIsrc = isrc ? await audiusGet<AudiusCandidate[]>("/tracks", { isrc }, { revalidate: 3600 }).catch(() => []) : [];
    const bySearch = await audiusGet<AudiusCandidate[]>("/tracks/search", { query: `${primaryArtist(artist)} ${title}`, limit: 10 }, { revalidate: 3600 });
    const pick = pickAudius(Array.isArray(byIsrc) ? byIsrc : [], Array.isArray(bySearch) ? bySearch : [], { title, artist, duration, isrc });
    if (!pick.ok) return ok({ match: null, reason: pick.reason }, 3600);
    const dto = normalizeTrack(pick.candidate as unknown as AudiusTrack, audiusApiKey());
    return dto ? ok({ match: dto, matchedBy: pick.matchedBy }, 3600) : ok({ match: null, reason: "not streamable" }, 3600);
  } catch (err) {
    return fail(err);
  }
}
