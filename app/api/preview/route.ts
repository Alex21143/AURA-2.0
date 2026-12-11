import { NextResponse, type NextRequest } from "next/server";
import { itunesCountry, pickBest, upscaleArtwork, upstreamStatus, type ItunesResult } from "@/lib/itunes";

/**
 * Resolves a legitimate 30-second preview for a catalog track via Apple's public
 * iTunes Search API (no key required). Only metadata and Apple-hosted preview/artwork
 * URLs are returned — no audio is proxied, stored or cached by AURA.
 *
 * GET /api/preview?title=Hero&artist=Mariah%20Carey&album=Music%20Box
 */

const ITUNES_ENDPOINT = "https://itunes.apple.com/search";
const ONE_WEEK = 60 * 60 * 24 * 7;

const clean = (v: string | null, max = 160) => (v ?? "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, max);

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const title = clean(searchParams.get("title"));
  const artist = clean(searchParams.get("artist"));
  const album = clean(searchParams.get("album"));
  if (!title || !artist) {
    return NextResponse.json({ error: "title and artist are required" }, { status: 400 });
  }

  const country = itunesCountry();
  const url = new URL(ITUNES_ENDPOINT);
  url.searchParams.set("term", `${artist} ${title}`);
  url.searchParams.set("media", "music");
  url.searchParams.set("entity", "song");
  url.searchParams.set("limit", "15");
  url.searchParams.set("country", country);

  let results: ItunesResult[];
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      next: { revalidate: ONE_WEEK },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return NextResponse.json(
        { error: `Preview service responded ${res.status}` },
        { status: res.status === 429 ? 429 : 502, headers: { "Cache-Control": "no-store" } },
      );
    }
    const data = (await res.json()) as { results?: ItunesResult[] };
    results = Array.isArray(data?.results) ? data.results : [];
  } catch (err) {
    // Network failure, timeout or a malformed body. Never cached, so the next request retries.
    return NextResponse.json({ error: "Preview service unreachable" }, { status: upstreamStatus(err), headers: { "Cache-Control": "no-store" } });
  }

  const best = pickBest(results, title, artist, album);

  if (!best?.previewUrl) {
    // A missing preview is an expected outcome, not an error: 200 with previewUrl null.
    return NextResponse.json({ previewUrl: null }, { headers: { "Cache-Control": `public, s-maxage=${60 * 60 * 24}` } });
  }

  return NextResponse.json(
    {
      previewUrl: best.previewUrl,
      artworkUrl: upscaleArtwork(best.artworkUrl100),
      trackViewUrl: best.trackViewUrl,
      durationMs: best.trackTimeMillis,
      matched: { title: best.trackName, artist: best.artistName, album: best.collectionName },
    },
    { headers: { "Cache-Control": `public, s-maxage=${ONE_WEEK}, stale-while-revalidate=${60 * 60 * 24}` } },
  );
}
