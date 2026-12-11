/**
 * Download verified, freely licensed artist photographs into the project.
 *
 *   npm run images:artists              # all catalog artists
 *   npm run images:artists -- --only=sza,lany
 *   AURA_FETCH_IMAGES=1 npm run build   # also runs as a tolerant pre-build step on Vercel
 *
 * For each catalog artist: the lead image of the artist's own Wikipedia article (curated by
 * Wikipedia editors) → its Wikimedia Commons file → accepted only if
 *   - it is on Commons with a Creative Commons / public-domain licence,
 *   - it is a photograph (not a logo, signature, cover, poster or SVG), and
 *   - its title, description or categories name the artist (see verifyPortrait).
 * The file is downloaded at a standard Wikimedia width, saved to public/images/artists/<id>.<ext>,
 * and recorded with full attribution in data/artist-images.json and docs/IMAGE-SOURCES.md.
 * Nothing that fails a check is downloaded; those artists keep AURA's designed placeholder.
 */
import fs from "node:fs";
import path from "node:path";
import { ARTISTS } from "../data/artists";
import { ARTIST_ALIASES, WIKIPEDIA_TITLES } from "../data/artwork";
import { renderImageSources } from "./write-image-sources";
import { imageSize } from "../lib/imageAudit";
import { isFreeLicense, pageImageName, standardWidthFor, stripHtml, verifyPortrait, type PageImageResponse } from "../lib/wikimedia";

const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "public/images/artists");
const MANIFEST = path.join(ROOT, "data/artist-images.json");
const DOC = path.join(ROOT, "docs/IMAGE-SOURCES.md");
const UA = `AURA-music-app/2.0 (${process.env.WIKIMEDIA_CONTACT || "https://github.com"}) image-manifest-script`;
const args = new Map(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=") as [string, string]));

if (args.has("if-env") && process.env.AURA_FETCH_IMAGES !== "1") {
  console.log("[images] AURA_FETCH_IMAGES is not 1 — skipping artist image download.");
  process.exit(0);
}

type Info = { width?: number; height?: number; mime?: string; url?: string; thumburl?: string; thumbwidth?: number; thumbheight?: number; descriptionurl?: string; extmetadata?: Record<string, { value?: string }> };

async function api<T>(host: string, params: Record<string, string>): Promise<T> {
  const url = new URL(`https://${host}/w/api.php`);
  for (const [k, v] of Object.entries({ action: "query", format: "json", formatversion: "2", ...params })) url.searchParams.set(k, v);
  const res = await fetch(url, { headers: { "User-Agent": UA, "Api-User-Agent": UA }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`${host} HTTP ${res.status}`);
  return (await res.json()) as T;
}
const info = async (file: string, extra: Record<string, string> = {}) =>
  (await api<{ query?: { pages?: Array<{ missing?: boolean; imageinfo?: Info[] }> } }>("commons.wikimedia.org", { titles: `File:${file}`, prop: "imageinfo", ...extra })).query?.pages?.[0];
/** Shortest side a bundled photo must have (profile hero is 300 CSS px). 600+ preferred. */
const MIN_SIDE = 300;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Entry {
  file: string;
  width: number;
  height: number;
  attribution: string;
  author: string;
  sourceUrl: string;
  website: string;
  originalUrl: string;
  license: string;
  licenseUrl?: string;
  attributionRequired: boolean;
  commonsFile: string;
  retrievedAt: string;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const prev = JSON.parse(fs.readFileSync(MANIFEST, "utf8")) as { artists: Record<string, Entry> };
  const only = args.get("only")?.split(",");
  const results: Record<string, Entry> = { ...prev.artists };
  const unresolved: Array<{ id: string; name: string; reason: string }> = [];
  let networkFailures = 0;

  for (const a of ARTISTS) {
    if (a.id === "aura-studio" || (only && !only.includes(a.id))) continue;
    const title = WIKIPEDIA_TITLES[a.id];
    if (!title) {
      unresolved.push({ id: a.id, name: a.name, reason: "no Wikipedia article mapped" });
      continue;
    }
    try {
      const file = pageImageName(await api<PageImageResponse>("en.wikipedia.org", { titles: title, prop: "pageimages|pageprops", piprop: "name", redirects: "1" }));
      if (!file) throw new Error("article has no lead image");
      const page = await info(file, { iiprop: "size|mime|extmetadata" });
      const i0 = page?.imageinfo?.[0];
      if (!page || page.missing || !i0) throw new Error("lead image is not on Wikimedia Commons (likely non-free)");
      const license = i0.extmetadata?.LicenseShortName?.value?.trim();
      if (!isFreeLicense(license)) throw new Error(`licence not free: ${license ?? "unknown"}`);
      const id = verifyPortrait({ artistName: a.name, aliases: ARTIST_ALIASES[a.id], fileName: file, mime: i0.mime, extmetadata: i0.extmetadata });
      if (!id.ok) throw new Error(`identity check failed: ${id.reason}`);
      // Too small for the 300 px profile hero: leave on the placeholder rather than upscale it.
      const shortest = Math.min(i0.width ?? 0, i0.height ?? 0);
      if (shortest > 0 && shortest < MIN_SIDE) throw new Error(`Commons image too small (${i0.width}×${i0.height}); needs a higher-resolution photo, not upscaling`);
      const width = standardWidthFor(i0.width, 960);
      const sized = (await info(file, { iiprop: "url", ...(width ? { iiurlwidth: String(width) } : {}) }))?.imageinfo?.[0];
      const src = sized?.thumburl ?? sized?.url;
      if (!src || !/^https:\/\/upload\.wikimedia\.org\//.test(src)) throw new Error("no usable image URL");
      const res = await fetch(src, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`download HTTP ${res.status}`);
      const bytes = Buffer.from(await res.arrayBuffer());
      const real = imageSize(new Uint8Array(bytes));
      if (!real || real.type === "webp") throw new Error("downloaded file is not a JPEG or PNG");
      if (Math.min(real.width, real.height) < MIN_SIDE) throw new Error(`downloaded image too small (${real.width}×${real.height})`);
      const ext = real.type === "png" ? "png" : "jpg";
      for (const old of fs.readdirSync(OUT_DIR).filter((f) => f.startsWith(`${a.id}.`))) fs.unlinkSync(path.join(OUT_DIR, old));
      fs.writeFileSync(path.join(OUT_DIR, `${a.id}.${ext}`), bytes);
      const author = stripHtml(i0.extmetadata?.Artist?.value ?? "") || "Unknown author";
      const w = real.width;
      const h = real.height;
      results[a.id] = {
        file: `/images/artists/${a.id}.${ext}`,
        width: w,
        height: h,
        attribution: `Photo: ${author.slice(0, 120)} · ${license}`,
        author: author.slice(0, 200),
        sourceUrl: sized?.descriptionurl ?? i0.descriptionurl ?? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`,
        website: "Wikimedia Commons",
        retrievedAt: new Date().toISOString(),
        originalUrl: src,
        license: license!,
        licenseUrl: i0.extmetadata?.LicenseUrl?.value,
        attributionRequired: !/public domain|cc0|^pd/i.test(license!),
        commonsFile: file,
      };
      console.log(`[images] ✓ ${a.name}: ${file} (${license})`);
    } catch (e) {
      const msg = (e as Error).message;
      if (/HTTP 5|fetch failed|timeout|ENOTFOUND|ECONN|network/i.test(msg)) networkFailures++;
      delete results[a.id];
      unresolved.push({ id: a.id, name: a.name, reason: msg });
      console.log(`[images] ✗ ${a.name}: ${msg}`);
    }
    await sleep(350); // be polite to Wikimedia
  }

  if (networkFailures > 0 && networkFailures === unresolved.length && Object.keys(results).length === 0) {
    console.log("[images] Wikimedia is unreachable from here — nothing changed.");
    process.exit(args.has("if-env") ? 0 : 1);
  }
  fs.writeFileSync(MANIFEST, JSON.stringify({ note: JSON.parse(fs.readFileSync(MANIFEST, "utf8")).note, generatedAt: new Date().toISOString(), artists: results, unresolved }, null, 2) + "\n");
  writeDoc();
  console.log(`[images] ${Object.keys(results).length} artist photos bundled, ${unresolved.length} unresolved (placeholder shown).`);
}

function writeDoc() {
  fs.writeFileSync(DOC, renderImageSources(fs.readFileSync(DOC, "utf8")));
}

main().catch((e) => {
  console.error("[images] failed:", e);
  process.exit(args.has("if-env") ? 0 : 1);
});
