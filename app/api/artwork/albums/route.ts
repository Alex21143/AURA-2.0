import { runtimeArtworkEnabled } from "@/lib/artwork/config";
import { NextResponse, type NextRequest } from "next/server";
import { ALBUMS, ARTIST_MAP } from "@/lib/catalog";
import { itunesCountry, pickAlbum, upscaleArtwork, upstreamStatus, type ItunesAlbum } from "@/lib/itunes";
import type { ArtworkRecord } from "@/data/artwork";
import { appleDiscography } from "@/lib/server/apple";

/**
 * Official album covers for every catalog album by one artist, from the Apple Music catalog.
 * One upstream request per artist (plus a few targeted fallbacks), cached for a week, keeps
 * AURA well inside the iTunes Search API's ~20 requests/minute guidance.
 *
 * GET /api/artwork/albums?artist=mariah-carey → { albums: { [albumId]: ArtworkRecord | null } }
 */
const WEEK = 60 * 60 * 24 * 7;

async function itunes(params: Record<string, string>): Promise<ItunesAlbum[]> {
  const url = new URL("https://itunes.apple.com/search");
  const country = itunesCountry();
  for (const [k, v] of Object.entries({ media: "music", entity: "album", country, ...params })) url.searchParams.set(k, v);
  const res = await fetch(url, { next: { revalidate: WEEK }, signal: AbortSignal.timeout(8000), headers: { Accept: "application/json" } });
  if (res.status === 429) throw Object.assign(new Error("rate-limited"), { status: 429 });
  if (!res.ok) throw Object.assign(new Error("upstream"), { status: 502 });
  const data = (await res.json()) as { results?: ItunesAlbum[] } | null;
  return Array.isArray(data?.results) ? data.results : [];
}

function toRecord(albumId: string, r: ItunesAlbum): ArtworkRecord {
  return {
    albumId,
    albumArtworkUrl: upscaleArtwork(r.artworkUrl100, 600),
    source: "apple-music",
    attribution: "Artwork via Apple Music",
    attributionUrl: r.collectionViewUrl,
    fallbackArtwork: "generated",
  };
}

export async function GET(request: NextRequest) {
  // Runtime lookups can be switched off (NEXT_PUBLIC_AURA_ARTWORK_RUNTIME); approved images don't need them.
  if (!runtimeArtworkEnabled("apple")) return NextResponse.json({ error: "Runtime artwork lookups are disabled" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  const artistId = (request.nextUrl.searchParams.get("artist") ?? "").slice(0, 80);
  const artist = ARTIST_MAP.get(artistId);
  const albums = ALBUMS.filter((a) => a.artistId === artistId);
  if (!artist || !albums.length || artistId === "aura-studio") {
    return NextResponse.json({ albums: {} }, { headers: { "Cache-Control": `public, s-maxage=${WEEK}` } });
  }

  const out: Record<string, ArtworkRecord | null> = {};
  try {
    // Prefer the exact artist's full discography (by Apple artist id): finds every release and
    // can't pick up a similarly named artist. Fall back to a name search if there's no exact match.
    const disc = await appleDiscography(artist.name).catch(() => null);
    const all = disc?.raw.length ? disc.raw : await itunes({ term: artist.name, attribute: "artistTerm", limit: "200" });
    const missing: typeof albums = [];
    for (const album of albums) {
      const hit = pickAlbum(all, album.title, artist.name);
      if (hit) out[album.id] = toRecord(album.id, hit);
      else missing.push(album);
    }
    // Targeted lookups for anything still missing (e.g. singles credited to a collaboration).
    for (const album of missing.slice(0, 6)) {
      const results = await itunes({ term: `${artist.name} ${album.title.replace(/\s*-\s*single$/i, "")}`, limit: "25" });
      const hit = pickAlbum(results, album.title, artist.name);
      out[album.id] = hit ? toRecord(album.id, hit) : null;
    }
    for (const album of missing.slice(6)) out[album.id] = null;
  } catch (err) {
    return NextResponse.json({ error: "Artwork service unavailable" }, { status: upstreamStatus(err), headers: { "Cache-Control": "no-store" } });
  }

  return NextResponse.json(
    { albums: out },
    { headers: { "Cache-Control": `public, s-maxage=${WEEK}, stale-while-revalidate=${60 * 60 * 24}` } },
  );
}
