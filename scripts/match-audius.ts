/**
 * Match the catalog to Audius: `npm run audius:match` (needs internet; no key required —
 * set AUDIUS_API_KEY for higher limits). Rewrites data/audius-matches.json.
 *
 * Applies lib/audiusMatch.ts: ISRC first (when known), otherwise the artist's own verified account,
 * exact title, same version, same length, streamable. Then it opens each accepted stream and checks
 * that it is a full-length file (Content-Length / duration), not a preview. Nothing is assumed from
 * search results.
 */
import fs from "node:fs";
import path from "node:path";
import { TRACKS } from "@/lib/catalog";
import { pickAudius, primaryArtist, type AudiusCandidate } from "@/lib/audiusMatch";
import { audiusGet, audiusUrl } from "@/lib/audius/server";

const FILE = path.resolve(__dirname, "../data/audius-matches.json");
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",");

async function streamLooksFull(id: string, seconds: number): Promise<boolean> {
  // A 30-second preview at typical Audius bitrates (128–320 kbps) is under ~1.3 MB; a full song is several MB.
  const res = await fetch(audiusUrl(`/tracks/${id}/stream`), { method: "GET", headers: { Range: "bytes=0-1" }, redirect: "follow", signal: AbortSignal.timeout(15000) });
  const total = Number(res.headers.get("content-range")?.split("/")[1] ?? res.headers.get("content-length") ?? 0);
  await res.body?.cancel();
  return res.ok && total > Math.max(1_400_000, seconds * 10_000);
}

async function main() {
  const data = JSON.parse(fs.readFileSync(FILE, "utf8"));
  const matches: Record<string, unknown> = only ? data.matches : {};
  const notOnAudius: Record<string, string> = only ? data.notOnAudius : {};
  for (const t of TRACKS) {
    if (t.source.kind !== "preview" || (only && !only.includes(t.id))) continue;
    try {
      const search = await audiusGet<AudiusCandidate[]>("/tracks/search", { query: `${primaryArtist(t.artist)} ${t.title}`, limit: 10 });
      const pick = pickAudius([], Array.isArray(search) ? search : [], { title: t.title, artist: t.artist, duration: t.duration });
      if (!pick.ok) throw new Error(pick.reason);
      if (!(await streamLooksFull(pick.candidate.id, t.duration))) throw new Error("stream is not a full-length file");
      const c = pick.candidate;
      matches[t.id] = { audiusId: c.id, title: c.title, artist: c.user?.name, handle: c.user?.handle, durationSec: c.duration, isrc: c.isrc ?? undefined, matchedBy: pick.matchedBy, verifiedAt: new Date().toISOString().slice(0, 10) };
      delete notOnAudius[t.id];
      console.log(`[audius] ✓ ${t.artist} — ${t.title} → ${c.user?.name}: ${c.title}`);
    } catch (e) {
      notOnAudius[t.id] = (e as Error).message;
      delete matches[t.id];
      console.log(`[audius] ✗ ${t.artist} — ${t.title}: ${(e as Error).message}`);
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  const out = { ...data, checkedAt: new Date().toISOString().slice(0, 10), checkedWith: "scripts/match-audius.ts", matches, notOnAudius, summary: { ...data.summary, matched: Object.keys(matches).length } };
  fs.writeFileSync(FILE, JSON.stringify(out, null, 2) + "\n");
  console.log(`[audius] ${Object.keys(matches).length} matched, ${Object.keys(notOnAudius).length} not on Audius.`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
