/**
 * Find verified full-length sources for catalog songs, using YouTube's official Data API v3.
 *
 *   YOUTUBE_API_KEY=… npm run playback:resolve                 # songs without a source yet
 *   YOUTUBE_API_KEY=… npm run playback:resolve -- --only=coldplay--yellow,adele--hello
 *   YOUTUBE_API_KEY=… npm run playback:resolve -- --limit=40   # stay inside the daily quota
 *
 * Quota: search.list costs 100 units, videos.list 1 unit; the default daily quota is 10,000 units,
 * so about 95 songs a day. The script is resumable: songs already in data/playback-sources.json
 * are skipped. No API key is invented or bundled: the key stays in your environment.
 *
 * A candidate is accepted only if ALL hold (lib/playbackMatch.ts):
 *   - the uploader is official: "<Artist> - Topic" (label art track), the artist's channel, or its VEVO
 *   - the title contains the exact song title, and no live / cover / remix / karaoke / instrumental /
 *     sped-up / re-recorded marker the catalog title doesn't have
 *   - its length is within 8 s (or 4 %) of the album version
 *   - YouTube says it is public and embeddable
 * Priority: Topic art track (the album recording itself) > official audio > official video.
 * Anything else is left on Apple's preview and stays labelled Preview — never a guess.
 */
import fs from "node:fs";
import path from "node:path";
import { TRACKS } from "@/lib/catalog";
import { pickOfficialUpload, type YtCandidate } from "@/lib/playbackMatch";

const ROOT = path.resolve(__dirname, "..");
const FILE = path.join(ROOT, "data/playback-sources.json");
const args = new Map(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=") as [string, string]));
const KEY = process.env.YOUTUBE_API_KEY;

if (!KEY) {
  console.error("[playback] YOUTUBE_API_KEY is not set. Create a key for the YouTube Data API v3 in Google Cloud (free quota) and run again.");
  process.exit(1);
}

const isoSeconds = (iso: string) => {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
};

async function api<T>(endpoint: string, params: Record<string, string>): Promise<T> {
  const url = new URL(`https://www.googleapis.com/youtube/v3/${endpoint}`);
  for (const [k, v] of Object.entries({ ...params, key: KEY! })) url.searchParams.set(k, v);
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (res.status === 403) throw new Error("quota exhausted or key not allowed for the YouTube Data API (HTTP 403)");
  if (!res.ok) throw new Error(`YouTube API HTTP ${res.status}`);
  return (await res.json()) as T;
}

async function main() {
  const data = JSON.parse(fs.readFileSync(FILE, "utf8")) as { note: string; tracks: Record<string, unknown>; unresolved?: Record<string, string> };
  const only = args.get("only")?.split(",");
  const limit = Number(args.get("limit") ?? Infinity);
  const unresolved: Record<string, string> = { ...(data.unresolved ?? {}) };
  let searched = 0;
  let added = 0;

  for (const t of TRACKS) {
    if (t.source.kind !== "preview" || (only && !only.includes(t.id)) || (!only && data.tracks[t.id])) continue;
    if (searched >= limit) break;
    searched++;
    const primary = t.artist.split(/, | & /)[0];
    try {
      const search = await api<{ items?: Array<{ id: { videoId?: string } }> }>("search", {
        part: "snippet",
        q: `${primary} ${t.title}`,
        type: "video",
        videoEmbeddable: "true",
        videoCategoryId: "10",
        maxResults: "10",
        regionCode: process.env.YOUTUBE_REGION || "US",
      });
      const ids = (search.items ?? []).map((i) => i.id.videoId).filter(Boolean) as string[];
      if (!ids.length) throw new Error("no results");
      const videos = await api<{ items?: Array<{ id: string; snippet: { title: string; channelTitle: string }; contentDetails: { duration: string }; status: { embeddable: boolean; privacyStatus: string } }> }>("videos", {
        part: "snippet,contentDetails,status",
        id: ids.join(","),
      });
      const candidates: YtCandidate[] = (videos.items ?? []).map((v) => ({
        videoId: v.id,
        title: v.snippet.title,
        channel: v.snippet.channelTitle,
        durationSec: isoSeconds(v.contentDetails.duration),
        embeddable: v.status.embeddable && v.status.privacyStatus === "public",
      }));
      const pick = pickOfficialUpload(candidates, { title: t.title, artist: primary, duration: t.duration });
      if (!pick.ok) throw new Error(pick.reason);
      data.tracks[t.id] = {
        provider: "youtube",
        videoId: pick.candidate.videoId,
        title: pick.candidate.title,
        channel: pick.candidate.channel,
        match: pick.match,
        durationSec: pick.candidate.durationSec,
        verifiedAt: new Date().toISOString().slice(0, 10),
        verified: { embedPlays: "api: public + embeddable", beyond30s: "length from YouTube API", reachedEnd: "not checked", method: "YouTube Data API v3 (scripts/resolve-playback.ts)" },
      };
      delete unresolved[t.id];
      added++;
      console.log(`[playback] ✓ ${t.artist} — ${t.title} → ${pick.candidate.channel}: ${pick.candidate.title} (${pick.match}, ${pick.candidate.durationSec}s)`);
    } catch (e) {
      const msg = (e as Error).message;
      if (/quota|403/.test(msg)) {
        console.log(`[playback] stopping: ${msg}`);
        break;
      }
      unresolved[t.id] = msg;
      console.log(`[playback] ✗ ${t.artist} — ${t.title}: ${msg}`);
    }
  }
  fs.writeFileSync(FILE, JSON.stringify({ ...data, unresolved }, null, 2) + "\n");
  console.log(`[playback] ${added} added, ${Object.keys(data.tracks).length} songs with a full-length source. Run npm run playback:audit to refresh the report.`);
}

main().catch((e) => {
  console.error("[playback] failed:", e);
  process.exit(1);
});
