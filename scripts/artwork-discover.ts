/**
 * Artwork discovery: finds candidate images for artists and albums that have no approved or
 * bundled image yet, and writes a review page. It never approves, downloads into the app, or
 * changes what the app shows.
 *
 *   npm run artwork:discover                                  all unresolved artists and albums
 *   npm run artwork:discover -- --kind=albums --only=taylor-swift-fearless,ed-sheeran-divide-divide
 *   npm run artwork:discover -- --providers=musicbrainz,wikimedia,openverse,brave --confirm-cost
 *
 * Output (git-ignored): artwork-review/candidates.json and artwork-review/index.html.
 * Free providers: MusicBrainz + Cover Art Archive (albums), Wikimedia Commons (artists),
 * Openverse (both). Brave image search is paid and runs only with BRAVE_SEARCH_API_KEY set,
 * "brave" listed in --providers, and --confirm-cost.
 */
import fs from "node:fs";
import path from "node:path";
import { ALBUMS, ALL_ARTISTS } from "@/lib/catalog";
import { ARTIST_ALIASES } from "@/data/artwork";
import { approvalKey, type Candidate, type ProviderId } from "@/lib/artwork/types";
import { approvedArtwork } from "@/lib/artwork/approvals";
import { localArtistImage, pinnedAlbumArtwork } from "@/lib/localImages";
import { ALBUM_PROVIDERS, ARTIST_PROVIDERS, discoverAlbum, discoverArtist } from "@/lib/artwork/providers";
import { USER_AGENT, type Fetch } from "@/lib/artwork/providers/http";
import { imageSize } from "@/lib/imageAudit";
import { renderReviewPage, type ReviewItem } from "./artwork-review-page";

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "artwork-review");
const args = new Map(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=") as [string, string]));
const kind = args.get("kind") ?? "all";
const only = args.get("only")?.split(",").map((s) => s.trim());
const providers = (args.get("providers")?.split(",") ?? ["musicbrainz", "wikimedia", "openverse"]) as ProviderId[];
const braveKey = process.env.BRAVE_SEARCH_API_KEY?.trim() || undefined;
const userAgent = process.env.AURA_CONTACT ? `AURA/2.0 artwork-discovery (${process.env.AURA_CONTACT})` : USER_AGENT;

// Per-host spacing: MusicBrainz 1 req/s; Openverse anonymous ~20 req/min; Brave 1 req/s on the base plan.
const SPACING: Record<string, number> = { "musicbrainz.org": 1100, "api.openverse.org": 3100, "api.search.brave.com": 1100 };
const lastCall = new Map<string, number>();
const throttledFetch: Fetch = async (url, init) => {
  const host = new URL(url).host;
  const gap = SPACING[host] ?? 0;
  const wait = (lastCall.get(host) ?? 0) + gap - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCall.set(host, Date.now());
  return fetch(url, init);
};

/** Measure a candidate's real size (the bytes are only read, not stored). */
async function measure(c: Candidate) {
  if (!c.imageUrl || (c.width && c.height)) return;
  try {
    const res = await fetch(c.imageUrl, { headers: { "User-Agent": userAgent }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) {
      c.verdict = "rejected";
      c.reasons.push(`image URL returned HTTP ${res.status}`);
      return;
    }
    const size = imageSize(new Uint8Array(await res.arrayBuffer()));
    if (!size) {
      c.verdict = "rejected";
      c.reasons.push("image URL did not return a JPEG/PNG/WebP image");
      return;
    }
    c.width = size.width;
    c.height = size.height;
    c.reasons = c.reasons.filter((r) => r !== "dimensions unknown until downloaded");
    if (Math.min(size.width, size.height) < 300) {
      c.verdict = "rejected";
      c.reasons.push(`too small (${size.width}×${size.height})`);
    }
  } catch (e) {
    c.reasons.push(`could not measure: ${(e as Error).message}`);
  }
}

async function main() {
  const artists = kind === "albums" ? [] : ALL_ARTISTS.filter((a) => a.id !== "aura-studio" && (!only || only.includes(a.id)) && (args.has("include-resolved") || (!approvedArtwork("artist", a.id) && !localArtistImage(a.id))));
  const albums = kind === "artists" ? [] : ALBUMS.filter((a) => a.artistId !== "aura-studio" && (!only || only.includes(a.id)) && (args.has("include-resolved") || (!approvedArtwork("album", a.id) && !pinnedAlbumArtwork(a.id))));

  const useBrave = providers.includes("brave");
  if (useBrave) {
    const queries = artists.length + albums.length;
    if (!braveKey) {
      console.error("[discover] 'brave' was requested but BRAVE_SEARCH_API_KEY is not set (see docs/ARTWORK.md). Remove it from --providers or add the key.");
      process.exit(2);
    }
    if (!args.has("confirm-cost")) {
      console.error(`[discover] Brave image search is a paid API: this run would make about ${queries} requests (one per item).`);
      console.error("           Brave lists $5 per 1,000 requests with $5 of free credit a month (check your plan). Re-run with --confirm-cost to go ahead.");
      process.exit(2);
    }
  }

  const ctx = { fetch: throttledFetch, userAgent, braveKey: useBrave ? braveKey : undefined };
  const items: ReviewItem[] = [];
  const failures: Array<{ key: string; provider: string; message: string }> = [];
  console.log(`[discover] ${artists.length} artists, ${albums.length} albums; providers: ${providers.filter((p) => p !== "brave" || ctx.braveKey).join(", ")}`);

  for (const a of artists) {
    const r = await discoverArtist({ name: a.name, aliases: ARTIST_ALIASES[a.id] }, providers.filter((p) => ARTIST_PROVIDERS.includes(p)), ctx);
    for (const c of r.candidates.filter((c) => c.verdict !== "rejected").slice(0, 4)) await measure(c);
    items.push({ key: approvalKey("artist", a.id), kind: "artist", id: a.id, label: a.name, candidates: r.candidates });
    r.failures.forEach((f) => failures.push({ key: approvalKey("artist", a.id), ...f }));
    console.log(`[discover] artist ${a.name}: ${r.candidates.filter((c) => c.verdict !== "rejected").length} to review${r.failures.length ? `, ${r.failures.length} provider failure(s)` : ""}`);
  }
  for (const al of albums) {
    const r = await discoverAlbum({ artist: al.artist, title: al.title }, providers.filter((p) => ALBUM_PROVIDERS.includes(p)), ctx);
    for (const c of r.candidates.filter((c) => c.verdict !== "rejected").slice(0, 4)) await measure(c);
    items.push({ key: approvalKey("album", al.id), kind: "album", id: al.id, label: `${al.artist} — ${al.title}`, candidates: r.candidates });
    r.failures.forEach((f) => failures.push({ key: approvalKey("album", al.id), ...f }));
    console.log(`[discover] album ${al.artist} — ${al.title}: ${r.candidates.filter((c) => c.verdict !== "rejected").length} to review${r.failures.length ? `, ${r.failures.length} provider failure(s)` : ""}`);
  }

  fs.mkdirSync(OUT, { recursive: true });
  const generatedAt = new Date().toISOString();
  // Merge with an earlier run so a partial run (--only) doesn't drop other items.
  const file = path.join(OUT, "candidates.json");
  const prev = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as { items: ReviewItem[] }).items : [];
  const merged = [...prev.filter((p) => !items.some((i) => i.key === p.key)), ...items];
  fs.writeFileSync(file, JSON.stringify({ generatedAt, items: merged, failures }, null, 2) + "\n");
  fs.writeFileSync(path.join(OUT, "index.html"), renderReviewPage(merged, failures, generatedAt));

  const allFailed = items.length > 0 && failures.length > 0 && items.every((i) => i.candidates.length === 0);
  console.log(`\n[discover] wrote artwork-review/index.html (${merged.length} items). Open it in your browser to review.`);
  if (failures.length) console.log(`[discover] ${failures.length} provider failure(s); see the top of the review page.`);
  if (allFailed) process.exit(1);
}

main().catch((e) => {
  console.error("[discover] failed:", e);
  process.exit(1);
});
