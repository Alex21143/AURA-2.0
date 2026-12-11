import { NextResponse } from "next/server";
import { isAudiusId, playability } from "@/lib/audius/normalize";
import { bad, fail } from "@/lib/audius/respond";
import { audiusApiKey, audiusGet, audiusUrl } from "@/lib/audius/server";
import type { AudiusTrack } from "@/lib/audius/types";

/**
 * Full-length stream for a public Audius track. AURA does not proxy, transcode, cache or store the
 * audio: after checking the track is publicly streamable (not deleted, gated or restricted), it
 * redirects the browser to Audius' own stream endpoint, which serves the file with Range support.
 * No `preview` flag is ever sent.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isAudiusId(id)) return bad("Invalid track id");
  try {
    const track = await audiusGet<AudiusTrack>(`/tracks/${id}`, {}, { revalidate: 600 });
    const { playable, reason } = playability(track, audiusApiKey());
    if (!playable) return NextResponse.json({ error: "This track can't be streamed", reason }, { status: 403, headers: { "Cache-Control": "no-store" } });
    const target = audiusUrl(`/tracks/${id}/stream`);
    return NextResponse.redirect(target, { status: 302, headers: { "Cache-Control": "private, max-age=300" } });
  } catch (err) {
    return fail(err);
  }
}
