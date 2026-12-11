/**
 * Artist photos: Wikimedia Commons (free licences with machine-readable metadata).
 * Uses the Commons search API; only CC / public-domain photos are offered as candidates.
 */
import type { Candidate } from "@/lib/artwork/types";
import { isFreeLicense, stripHtml, verifyPortrait } from "@/lib/wikimedia";
import { getJson, USER_AGENT, type ProviderContext } from "./http";
import { artistVerdict } from "./matching";

interface Page {
  title: string;
  imageinfo?: Array<{ url: string; thumburl?: string; width: number; height: number; thumbwidth?: number; thumbheight?: number; mime?: string; descriptionurl: string; extmetadata?: Record<string, { value?: string }> }>;
}

export async function wikimediaArtistCandidates(artist: { name: string; aliases?: string[] }, ctx: ProviderContext): Promise<Candidate[]> {
  const query = `"${artist.name}" filetype:bitmap`;
  const params = new URLSearchParams({ action: "query", format: "json", formatversion: "2", generator: "search", gsrnamespace: "6", gsrlimit: "15", gsrsearch: query, prop: "imageinfo", iiprop: "url|size|mime|extmetadata", iiurlwidth: "960" });
  const data = await getJson<{ query?: { pages?: Page[] } }>("wikimedia", ctx.fetch, `https://commons.wikimedia.org/w/api.php?${params}`, { "User-Agent": ctx.userAgent ?? USER_AGENT });
  const out: Candidate[] = [];
  for (const page of data?.query?.pages ?? []) {
    const ii = page.imageinfo?.[0];
    if (!ii) continue;
    const em = ii.extmetadata ?? {};
    const license = em.LicenseShortName?.value?.trim();
    const fileName = page.title.replace(/^File:/, "");
    const base = { provider: "wikimedia" as const, query, imageUrl: ii.thumburl ?? ii.url, thumbnailUrl: ii.thumburl ?? ii.url, sourcePage: ii.descriptionurl, title: fileName, creator: stripHtml(em.Artist?.value ?? "") || undefined, license, licenseUrl: em.LicenseUrl?.value };
    const width = ii.thumbwidth ?? ii.width;
    const height = ii.thumbheight ?? ii.height;
    if (!isFreeLicense(license)) {
      out.push({ ...base, width, height, verdict: "rejected", reasons: [`licence not free: ${license ?? "unknown"}`] });
      continue;
    }
    const id = verifyPortrait({ artistName: artist.name, aliases: artist.aliases, fileName, mime: ii.mime, extmetadata: em as never });
    if (!id.ok) {
      out.push({ ...base, width, height, verdict: "rejected", reasons: [id.reason] });
      continue;
    }
    const v = artistVerdict({ text: `${em.ObjectName?.value ?? ""} ${stripHtml(em.ImageDescription?.value ?? "")}`, fileName, width: ii.width, height: ii.height }, artist);
    out.push({ ...base, width, height, ...v, reasons: [...v.reasons, `free licence on Commons (${license}); attribution required unless public domain`] });
  }
  return out;
}
