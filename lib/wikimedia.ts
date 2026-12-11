/** Pure helpers for selecting a freely licensed artist portrait from Wikipedia / Wikimedia Commons. */

export interface PageImageResponse {
  query?: {
    pages?: Array<{ title?: string; missing?: boolean; pageimage?: string; pageprops?: { disambiguation?: string } }>;
  };
}

export interface CommonsImageInfoResponse {
  query?: {
    pages?: Array<{
      title?: string;
      missing?: boolean;
      imageinfo?: Array<{
        url?: string;
        thumburl?: string;
        thumbwidth?: number;
        descriptionurl?: string;
        extmetadata?: Record<string, { value?: string } | undefined>;
      }>;
    }>;
  };
}

export interface Portrait {
  url: string;
  width?: number;
  attribution: string;
  attributionUrl?: string;
  license: string;
  licenseUrl?: string;
}

/** Returns the lead image file name of an article, or null for missing/disambiguation pages. */
export function pageImageName(res: PageImageResponse): string | null {
  const page = res.query?.pages?.[0];
  if (!page || page.missing || page.pageprops?.disambiguation !== undefined) return null;
  return page.pageimage ?? null;
}

export function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Only free licences are acceptable for display: Creative Commons (any version) or public domain. */
export function isFreeLicense(shortName: string | undefined): boolean {
  if (!shortName) return false;
  if (/non-?free|fair use|copyrighted|all rights reserved/i.test(shortName)) return false;
  return /^(cc[\s-]|cc0|cc-by|public domain|pd\b|pd-)/i.test(shortName.trim());
}

/**
 * Picks the usable portrait from a Commons imageinfo response. Files that are not on Commons
 * (e.g. non-free images hosted locally on Wikipedia) come back as `missing` and are rejected.
 */
export function portraitFromCommons(res: CommonsImageInfoResponse): Portrait | null {
  const page = res.query?.pages?.[0];
  const info = page?.imageinfo?.[0];
  if (!page || page.missing || !info) return null;
  const meta = info.extmetadata ?? {};
  const license = meta.LicenseShortName?.value?.trim();
  if (!isFreeLicense(license)) return null;
  const url = info.thumburl ?? info.url;
  if (!url || !/^https:\/\/upload\.wikimedia\.org\//.test(url)) return null;
  const author = stripHtml(meta.Artist?.value ?? "") || "Unknown author";
  return {
    url,
    width: info.thumbwidth,
    attribution: `Photo: ${author.slice(0, 120)} · ${license}`,
    attributionUrl: info.descriptionurl,
    license: license!,
    licenseUrl: meta.LicenseUrl?.value,
  };
}

/** Request a different width from a Commons thumbnail URL (…/640px-File.jpg → …/320px-File.jpg). */
export function resizeCommonsThumb(url: string, width: number): string {
  return url.replace(/\/(\d+)px-([^/]+)$/, `/${width}px-$2`);
}

/* ── 2.0 image audit: standard thumbnail widths + identity checks ───────────────────────── */

/**
 * Wikimedia only serves (and is increasingly limiting everything but) its standard thumbnail
 * widths: https://www.mediawiki.org/wiki/Common_thumbnail_sizes. Requesting e.g. 160/400/640 px
 * thumbnails is what made portraits fail to load.
 */
export const WIKIMEDIA_STEPS = [120, 250, 330, 500, 960, 1280] as const;

/**
 * Largest standard width (≤ `wanted`) that the original can provide. Returns null — use the
 * original file — when the original is too small for a useful (≥ 250 px) standard thumbnail.
 */
export function standardWidthFor(originalWidth: number | undefined, wanted = 960): number | null {
  if (!originalWidth) return 500;
  const fits = WIKIMEDIA_STEPS.filter((w) => w <= Math.min(wanted, originalWidth - 1));
  const best = fits[fits.length - 1];
  return best && best >= 250 ? best : null;
}

/** Rewrite a Commons thumbnail URL to a smaller standard width (never larger than the given URL). */
export function downsizeCommonsThumb(url: string, displayPx: number): string {
  const m = url.match(/\/(\d+)px-([^/]+)$/);
  if (!m || !/upload\.wikimedia\.org\/.*\/thumb\//.test(url)) return url;
  const have = Number(m[1]);
  const need = displayPx * 2; // retina
  const pick = WIKIMEDIA_STEPS.find((w) => w >= need) ?? WIKIMEDIA_STEPS[WIKIMEDIA_STEPS.length - 1];
  const width = Math.min(have, pick);
  return width === have ? url : url.replace(/\/(\d+)px-([^/]+)$/, `/${width}px-${m[2]}`);
}

const compact = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]/g, "");

export interface IdentityInput {
  artistName: string;
  /** Extra names the artist is known by (e.g. "Usher Raymond", "Juan Karlos Labajo"). */
  aliases?: string[];
  fileName: string;
  mime?: string;
  extmetadata?: Record<string, { value?: string } | undefined>;
}

/**
 * Does this Commons file actually depict the artist? It must be a photograph (not an SVG/logo,
 * signature, album cover or poster) and the artist's name must appear in the file name, title,
 * description or categories. Anything ambiguous is rejected: a missing photo is better than the
 * wrong person.
 */
export function verifyPortrait({ artistName, aliases = [], fileName, mime, extmetadata = {} }: IdentityInput): { ok: true } | { ok: false; reason: string } {
  if (mime && !/^image\/(jpeg|png|webp)$/.test(mime)) return { ok: false, reason: `not a photograph (${mime})` };
  if (/\.svg$/i.test(fileName)) return { ok: false, reason: "vector graphic" };
  const cats = extmetadata.Categories?.value ?? "";
  const text = [fileName, extmetadata.ObjectName?.value, stripHtml(extmetadata.ImageDescription?.value ?? ""), cats].join(" ");
  // Commons file names use "_" for spaces, and "_" counts as a word character for \b.
  if (/\b(logo|logotype|wordmark|signature|album cover|cover art|poster|flyer)\b/i.test(`${fileName} ${extmetadata.ObjectName?.value ?? ""} ${cats}`.replace(/_/g, " "))) return { ok: false, reason: "logo, signature or artwork, not a photo of the artist" };
  const hay = compact(text);
  const names = [artistName, ...aliases].map(compact).filter((n) => n.length >= 3);
  if (!names.some((n) => hay.includes(n))) return { ok: false, reason: "file metadata does not name the artist" };
  return { ok: true };
}
