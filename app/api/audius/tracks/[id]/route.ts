import { isAudiusId, normalizeTrack } from "@/lib/audius/normalize";
import { bad, fail, ok } from "@/lib/audius/respond";
import { audiusApiKey, audiusGet } from "@/lib/audius/server";
import type { AudiusTrack } from "@/lib/audius/types";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isAudiusId(id)) return bad("Invalid track id");
  try {
    const track = normalizeTrack(await audiusGet<AudiusTrack>(`/tracks/${id}`, {}, { revalidate: 3600 }), audiusApiKey());
    if (!track) return fail({ status: 502 });
    return ok({ track }, 3600);
  } catch (err) {
    return fail(err);
  }
}
