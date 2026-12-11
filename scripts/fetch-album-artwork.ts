/**
 * Pin official album covers from the Apple Music catalog (provider-hosted, never downloaded).
 *
 *   npm run images:albums                 # every catalog album
 *   npm run images:albums -- --only=lany-a-beautiful-blur
 *   AURA_FETCH_IMAGES=1 npm run build     # also runs as a tolerant pre-build step
 *
 * For each catalog artist: the Apple artist with exactly this name → that artist's collections
 * (lookup by Apple artist id). Each catalog album is matched to a collection with the same
 * artist and title (`sameRelease`); if the artist lookup finds nothing, an album search is tried
 * with the same strict match. The 600×600 cover is then fetched once to check it is a real image
 * of the right size, and recorded (URL, collection id, Apple Music page) in data/album-artwork.json.
 * The bytes are not stored: Apple's artwork stays on Apple's CDN (see docs/LICENSING-REVIEW.md §1).
 */
import fs from "node:fs";
import path from "node:path";
import { ALBUMS } from "@/lib/catalog";
import { itunesCountry, pickArtist, type ItunesArtistResult, type ItunesCollection } from "@/lib/itunes";
import { allowedByCsp, imageSize, sameRelease } from "@/lib/imageAudit";
import { matchAlbum } from "@/lib/albumMatch";
import type { PinnedAlbumArtwork } from "@/lib/localImages";
import { renderImageSources } from "./write-image-sources";

const ROOT = path.resolve(__dirname, "..");
const MANIFEST = path.join(ROOT, "data/album-artwork.json");
const DOC = path.join(ROOT, "docs/IMAGE-SOURCES.md");
const args = new Map(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=") as [string, string]));

if (args.has("if-env") && process.env.AURA_FETCH_IMAGES !== "1") {
  console.log("[albums] AURA_FETCH_IMAGES is not 1 — skipping album artwork pinning.");
  process.exit(0);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Coll = ItunesCollection & { copyright?: string };

async function itunes<T>(endpoint: "search" | "lookup", params: Record<string, string>): Promise<T[]> {
  const url = new URL(`https://itunes.apple.com/${endpoint}`);
  for (const [k, v] of Object.entries({ country: itunesCountry(), ...params })) url.searchParams.set(k, v);
  const res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`iTunes HTTP ${res.status}`);
  const data = (await res.json()) as { results?: T[] };
  return data.results ?? [];
}

const cover600 = (u: string) => u.replace(/\/\d+x\d+(bb)?(-\d+)?\.(jpg|png|webp)$/i, "/600x600bb.jpg");

async function main() {
  const prev = JSON.parse(fs.readFileSync(MANIFEST, "utf8")) as { note: string; albums: Record<string, PinnedAlbumArtwork> };
  const only = args.get("only")?.split(",");
  const pinned: Record<string, PinnedAlbumArtwork> = { ...prev.albums };
  const unresolved: Array<{ id: string; reason: string }> = [];
  let networkFailures = 0;
  let attempted = 0;

  const byArtist = new Map<string, typeof ALBUMS>();
  for (const a of ALBUMS) {
    if (a.artistId === "aura-studio" || (only && !only.includes(a.id))) continue;
    if (prev.albums[a.id]?.origin === "manual" || prev.albums[a.id]?.visualMatch) continue; // checked by hand: never overwritten
    byArtist.set(a.artist, [...(byArtist.get(a.artist) ?? []), a]);
  }

  for (const [artistName, albums] of byArtist) {
    let collections: Coll[] = [];
    try {
      const found = pickArtist(await itunes<ItunesArtistResult>("search", { term: artistName, media: "music", entity: "musicArtist", limit: "10" }), artistName);
      if (found?.artistId) collections = (await itunes<Coll>("lookup", { id: String(found.artistId), entity: "album", limit: "200" })).filter((c) => c.wrapperType === "collection");
    } catch (e) {
      networkFailures++;
      console.log(`[albums] ✗ ${artistName}: ${(e as Error).message}`);
    }
    for (const album of albums) {
      attempted++;
      try {
        let pool: Coll[] = collections;
        let match = pool.find((c) => sameRelease(c, album));
        if (!match) {
          pool = [...collections, ...(await itunes<Coll>("search", { term: `${album.artist} ${album.title}`, media: "music", entity: "album", limit: "25" }))];
          match = pool.find((c) => sameRelease(c, album));
        }
        if (!match?.artworkUrl100 || !match.collectionId) {
          // Say what was close, so a person can check it visually instead of the script guessing.
          const near = pool.map((c) => ({ c, m: matchAlbum(c, album) })).find((x) => x.m.ok);
          throw new Error(near ? `no exact Apple Music release; only "${near.c.artistName} — ${near.c.collectionName}" (${near.m.ok ? near.m.kind : ""}), needs a visual check` : "no exact Apple Music match");
        }
        const url = cover600(match.artworkUrl100);
        if (!allowedByCsp(url)) throw new Error(`artwork host not allowed by CSP: ${new URL(url).host}`);
        const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
        if (!res.ok) throw new Error(`artwork HTTP ${res.status}`);
        const size = imageSize(new Uint8Array(await res.arrayBuffer()));
        if (!size) throw new Error("artwork is not a readable image");
        if (size.width < 300 || size.height < 300) throw new Error(`artwork too small (${size.width}×${size.height})`);
        pinned[album.id] = {
          url,
          width: size.width,
          height: size.height,
          collectionId: match.collectionId,
          collectionName: match.collectionName ?? album.title,
          artistName: match.artistName ?? album.artist,
          storeUrl: (match.collectionViewUrl ?? `https://music.apple.com/album/${match.collectionId}`).replace(/[?&]uo=\d+/, ""),
          ...(match.copyright ? { copyright: match.copyright } : {}),
          verifiedAt: new Date().toISOString(),
        };
        console.log(`[albums] ✓ ${album.artist} — ${album.title} → ${match.collectionName} (${match.collectionId})`);
      } catch (e) {
        const msg = (e as Error).message;
        if (/fetch failed|timeout|ENOTFOUND|ECONN|HTTP 403|HTTP 429|HTTP 5|network/i.test(msg)) {
          networkFailures++; // a network error says nothing about the match: keep any earlier pin
        } else delete pinned[album.id];
        unresolved.push({ id: album.id, reason: msg });
        console.log(`[albums] ✗ ${album.artist} — ${album.title}: ${msg}`);
      }
      await sleep(3100); // the iTunes Search API allows roughly 20 calls a minute per client
    }
  }

  if (attempted > 0 && networkFailures >= attempted && Object.keys(pinned).length === 0) {
    console.log("[albums] itunes.apple.com is unreachable from here — nothing changed.");
    process.exit(args.has("if-env") ? 0 : 1);
  }
  fs.writeFileSync(MANIFEST, JSON.stringify({ note: prev.note, generatedAt: new Date().toISOString(), albums: pinned, unresolved }, null, 2) + "\n");
  fs.writeFileSync(DOC, renderImageSources(fs.readFileSync(DOC, "utf8")));
  console.log(`[albums] ${Object.keys(pinned).length} covers pinned (provider-hosted), ${unresolved.length} unresolved (runtime lookup / placeholder).`);
}

main().catch((e) => {
  console.error("[albums] failed:", e);
  process.exit(args.has("if-env") ? 0 : 1);
});
