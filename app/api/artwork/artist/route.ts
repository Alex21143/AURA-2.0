import { runtimeArtworkEnabled } from "@/lib/artwork/config";
import { NextResponse, type NextRequest } from "next/server";
import { ARTIST_MAP } from "@/lib/catalog";
import { ARTIST_ALIASES, WIKIPEDIA_TITLES, type ArtworkRecord } from "@/data/artwork";
import { localArtistImage } from "@/lib/localImages";
import { upstreamStatus } from "@/lib/itunes";
import { pageImageName, portraitFromCommons, standardWidthFor, verifyPortrait, type CommonsImageInfoResponse, type PageImageResponse } from "@/lib/wikimedia";

/**
 * Freely licensed artist portrait from Wikimedia Commons (the lead image of the artist's
 * Wikipedia article). Rejects disambiguation pages, files not hosted on Commons, and any file
 * without a Creative Commons / public-domain licence. Returns attribution for display.
 *
 * GET /api/artwork/artist?artist=sza → ArtworkRecord | { found: false }
 */
const WEEK = 60 * 60 * 24 * 7;
const UA = `AURA-music-app/1.0 (${process.env.WIKIMEDIA_CONTACT || "https://vercel.com"}) Next.js`;

async function wiki<T>(host: string, params: Record<string, string>): Promise<T> {
  const url = new URL(`https://${host}/w/api.php`);
  for (const [k, v] of Object.entries({ action: "query", format: "json", formatversion: "2", origin: "*", ...params })) url.searchParams.set(k, v);
  const res = await fetch(url, { headers: { "User-Agent": UA, "Api-User-Agent": UA }, next: { revalidate: WEEK }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw Object.assign(new Error("upstream"), { status: res.status === 429 ? 429 : 502 });
  return (await res.json()) as T;
}

export async function GET(request: NextRequest) {
  // Runtime lookups can be switched off (NEXT_PUBLIC_AURA_ARTWORK_RUNTIME); approved images don't need them.
  if (!runtimeArtworkEnabled("wikimedia")) return NextResponse.json({ error: "Runtime artwork lookups are disabled" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  const artistId = (request.nextUrl.searchParams.get("artist") ?? "").slice(0, 80);
  const title = WIKIPEDIA_TITLES[artistId];
  const artist = ARTIST_MAP.get(artistId);
  if (!artist || !title) return notFound();

  // A verified photo bundled with the app wins (no third-party request at all).
  const local = localArtistImage(artistId);
  if (local) {
    const record: ArtworkRecord = { artistId, artistPortraitUrl: local.file, source: "wikimedia-commons", attribution: local.attribution, attributionUrl: local.sourceUrl, license: local.license, licenseUrl: local.licenseUrl, fallbackArtwork: "generated" };
    return NextResponse.json(record, { headers: { "Cache-Control": `public, s-maxage=${WEEK}` } });
  }

  try {
    const page = await wiki<PageImageResponse>("en.wikipedia.org", { titles: title, prop: "pageimages|pageprops", piprop: "name", redirects: "1" });
    const file = pageImageName(page);
    if (!file) return notFound();
    // First ask for size + metadata, then request a *standard* thumbnail width the original can provide.
    const meta = await wiki<CommonsImageInfoResponse>("commons.wikimedia.org", { titles: `File:${file}`, prop: "imageinfo", iiprop: "size|mime|extmetadata" });
    const info0 = meta.query?.pages?.[0]?.imageinfo?.[0] as { width?: number; mime?: string; extmetadata?: Record<string, { value?: string }> } | undefined;
    if (!info0) return notFound();
    const identity = verifyPortrait({ artistName: artist.name, aliases: ARTIST_ALIASES[artistId], fileName: file, mime: info0.mime, extmetadata: info0.extmetadata });
    if (!identity.ok) return notFound();
    const width = standardWidthFor(info0.width);
    const info = await wiki<CommonsImageInfoResponse>("commons.wikimedia.org", {
      titles: `File:${file}`,
      prop: "imageinfo",
      iiprop: "url|extmetadata",
      ...(width ? { iiurlwidth: String(width) } : {}),
    });
    const portrait = portraitFromCommons(info);
    if (!portrait) return notFound();
    const record: ArtworkRecord = {
      artistId,
      artistPortraitUrl: portrait.url,
      source: "wikimedia-commons",
      attribution: portrait.attribution,
      attributionUrl: portrait.attributionUrl,
      license: portrait.license,
      licenseUrl: portrait.licenseUrl,
      fallbackArtwork: "generated",
    };
    return NextResponse.json(record, { headers: { "Cache-Control": `public, s-maxage=${WEEK}, stale-while-revalidate=${60 * 60 * 24}` } });
  } catch (err) {
    return NextResponse.json({ error: "Portrait service unavailable" }, { status: upstreamStatus(err), headers: { "Cache-Control": "no-store" } });
  }
}

/** "Nothing suitable" is a normal answer (200 + found:false) so clients don't log network errors. */
function notFound() {
  return NextResponse.json({ found: false }, { headers: { "Cache-Control": `public, s-maxage=${60 * 60 * 24}` } });
}
