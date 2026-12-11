import { runtimeArtworkEnabled } from "@/lib/artwork/config";
import { NextResponse, type NextRequest } from "next/server";
import { ALBUMS, ARTIST_MAP } from "@/lib/catalog";
import { upstreamStatus } from "@/lib/itunes";
import { matchAlbum } from "@/lib/albumMatch";
import { appleDiscography } from "@/lib/server/apple";

/**
 * A catalog artist's discography from Apple Music (albums, EPs, singles, compilations) with official
 * artwork and release years. Releases that are also in AURA's catalog carry `catalogAlbumId`, so the
 * UI links them to the playable in-app album. Nothing is invented: no exact artist match → empty.
 *
 * GET /api/artwork/discography?artist=lany → { releases: Release[], matched: boolean }
 */
const WEEK = 60 * 60 * 24 * 7;

export async function GET(request: NextRequest) {
  if (!runtimeArtworkEnabled("apple")) return NextResponse.json({ releases: [], matched: false }, { headers: { "Cache-Control": "no-store" } });
  const artistId = (request.nextUrl.searchParams.get("artist") ?? "").slice(0, 80);
  const artist = ARTIST_MAP.get(artistId);
  if (!artist || artistId === "aura-studio") return NextResponse.json({ releases: [], matched: false }, { headers: { "Cache-Control": `public, s-maxage=${WEEK}` } });
  try {
    const d = await appleDiscography(artist.name);
    if (!d) return NextResponse.json({ releases: [], matched: false }, { headers: { "Cache-Control": `public, s-maxage=${60 * 60 * 24}` } });
    const catalog = ALBUMS.filter((a) => a.artistId === artistId);
    // Link a release to a catalog album only on an exact match (not an edition or re-recording).
    const link = (title: string) => catalog.find((a) => { const m = matchAlbum({ artistName: artist.name, collectionName: title }, a); return m.ok && m.kind === "exact"; })?.id;
    const releases = d.releases.map((r) => ({ ...r, catalogAlbumId: link(r.title) }));
    return NextResponse.json({ releases, matched: true }, { headers: { "Cache-Control": `public, s-maxage=${WEEK}, stale-while-revalidate=${60 * 60 * 24}` } });
  } catch (err) {
    return NextResponse.json({ error: "Discography unavailable" }, { status: upstreamStatus(err), headers: { "Cache-Control": "no-store" } });
  }
}
