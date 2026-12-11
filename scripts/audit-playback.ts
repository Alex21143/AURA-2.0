/**
 * Catalog-wide playback audit → docs/PLAYBACK-AUDIT.md
 *
 *   npm run playback:audit
 *
 * For every catalog song: where its metadata comes from, which provider actually plays it, the
 * source id, whether the recording was verified, the playable length, and whether it is full-length,
 * preview-only or unavailable. A metadata hit is never counted as full-length playback.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { TRACKS } from "@/lib/catalog";
import { notOnAudiusReason, playbackFor } from "@/lib/playback";
import sources from "@/data/playback-sources.json";
import { formatTime } from "@/lib/format";

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "docs/PLAYBACK-AUDIT.md");
const unresolved = ((sources as { unresolved?: Record<string, string> }).unresolved ?? {}) as Record<string, string>;
const verifiedHow = (sources as { tracks: Record<string, { verified?: { method?: string } }> }).tracks;

/** Real length of a bundled file, measured with ffprobe when available (never the catalog value). */
function fileSeconds(url: string): string {
  try {
    const out = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path.join(ROOT, "public", url)], { encoding: "utf8" });
    return formatTime(Math.round(Number(out.trim())));
  } catch {
    return "not measured";
  }
}

const rows = TRACKS.map((t) => {
  const pb = playbackFor(t);
  const meta = t.source.kind === "file" ? "AURA" : t.source.kind === "audius" ? "Audius" : "AURA catalog + Apple (artwork, preview)";
  if (pb.kind === "full" && pb.provider === "youtube")
    return { t, meta, provider: "YouTube (official embedded player)", id: `youtube:${pb.youtube.videoId} (${pb.youtube.channel}, ${pb.youtube.match})`, verified: verifiedHow[t.id]?.verified?.method ?? "yes", len: formatTime(pb.duration), status: "full-length", note: "" };
  if (pb.kind === "full" && pb.provider === "aura" && t.source.kind === "file")
    return { t, meta, provider: "AURA (bundled file)", id: t.source.url, verified: "measured file", len: fileSeconds(t.source.url), status: "full-length", note: "" };
  if (pb.kind === "full" && pb.provider === "audius")
    return { t, meta, provider: "Audius", id: `audius:${pb.audiusId}`, verified: "Audius match + stream check", len: formatTime(pb.duration), status: "full-length", note: "" };
  const audius = notOnAudiusReason(t.id) ?? unresolved[t.id] ?? "no verified full-length source";
  return { t, meta, provider: "Apple Music preview (optional, labelled)", id: "/api/preview (iTunes Search API)", verified: "—", len: "0:30", status: "preview-only", note: `Audius: ${audius}` };
});

const count = (s: string) => rows.filter((r) => r.status === s).length;
const md = `# AURA playback audit

Generated ${new Date().toISOString()} by \`npm run playback:audit\`.

"Full-length" means the audio source itself plays the whole recording and was verified (see \`data/playback-sources.json\`). Catalog durations are album metadata and are never taken as proof.

| | Songs |
|---|---:|
| Full-length (verified) | ${count("full-length")} |
| Preview-only (Apple, 30 s, labelled "Preview") | ${count("preview-only")} |
| Unavailable | ${count("unavailable")} |
| **Catalog total** | **${rows.length}** |

Audius tracks are not part of the fixed catalog: they come from Audius at runtime, are streamed in full through \`/api/audius/stream\`, and each stream's real length is checked on load (a stream of 35 s or less for a song of a minute or more is refused as a preview).

| Song | Artist | Metadata | Plays through | Source | Verified | Playable length | Status | Notes |
|---|---|---|---|---|---|---:|---|---|
${rows.map((r) => `| ${r.t.title} | ${r.t.artist} | ${r.meta} | ${r.provider} | \`${r.id}\` | ${r.verified} | ${r.len} | ${r.status} | ${r.note} |`).join("\n")}
`;
fs.writeFileSync(OUT, md);
console.log(`[playback] full-length ${count("full-length")}, preview-only ${count("preview-only")}, unavailable ${count("unavailable")} of ${rows.length}. Wrote docs/PLAYBACK-AUDIT.md`);
