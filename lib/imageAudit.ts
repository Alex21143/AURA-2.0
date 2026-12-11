/**
 * Pure helpers for the image audit (scripts/audit-images.ts) and album-artwork pinning
 * (scripts/fetch-album-artwork.ts). No network, no Node APIs: unit-tested.
 */
import { matchAlbum } from "@/lib/albumMatch";

/** Pixel size of a JPEG, PNG or WebP from its bytes (header only); null if unrecognised. */
export function imageSize(b: Uint8Array): { width: number; height: number; type: "jpeg" | "png" | "webp" } | null {
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    return { width: v.getUint32(16), height: v.getUint32(20), type: "png" };
  }
  if (b.length > 30 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const chunk = String.fromCharCode(b[12], b[13], b[14], b[15]);
    if (chunk === "VP8X") return { width: 1 + (v.getUint16(24, true) | (b[26] << 16)), height: 1 + (v.getUint16(27, true) | (b[29] << 16)), type: "webp" };
    if (chunk === "VP8 ") return { width: v.getUint16(26, true) & 0x3fff, height: v.getUint16(28, true) & 0x3fff, type: "webp" };
    if (chunk === "VP8L") {
      const n = v.getUint32(21, true);
      return { width: (n & 0x3fff) + 1, height: ((n >> 14) & 0x3fff) + 1, type: "webp" };
    }
    return null;
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1];
      const len = (b[i + 2] << 8) | b[i + 3];
      // SOF0–SOF15 except DHT(C4), JPG(C8), DAC(CC)
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: (b[i + 5] << 8) | b[i + 6], width: (b[i + 7] << 8) | b[i + 8], type: "jpeg" };
      }
      i += 2 + len;
    }
  }
  return null;
}

/** Hosts the production CSP allows for images (next.config.ts img-src). */
export const CSP_IMAGE_HOSTS = [/^https:\/\/[a-z0-9-]+\.mzstatic\.com\//, /^https:\/\/upload\.wikimedia\.org\//];
export const allowedByCsp = (url: string) => url.startsWith("/") || CSP_IMAGE_HOSTS.some((re) => re.test(url));

/**
 * Is an Apple collection exactly this catalog album? Used for pinning and the audit: only an
 * exact release counts. Editions and soundtrack credits are left for a visual check.
 */
export function sameRelease(apple: { artistName?: string; collectionName?: string }, album: { artist: string; title: string }): boolean {
  const m = matchAlbum(apple, album);
  return m.ok && m.kind === "exact";
}

export type ItemStatus = "integrated" | "provider-hosted" | "runtime-lookup" | "licensing-review" | "aura-artwork" | "missing" | "broken";

export interface AuditRow {
  kind: "artist" | "album";
  id: string;
  name: string;
  status: ItemStatus;
  ref?: string;
  detail: string;
  ok: boolean;
  /** Where the image comes from: a reviewed approval, a legacy manifest, a runtime lookup or none. */
  source?: "approved" | "legacy" | "runtime" | "fallback" | "aura";
  /** Specific defect, for the counts. */
  defect?: "small" | "mismatch" | "missing-file" | "broken-url" | "invalid";
}

/** Overall verdict lines for the report (an image *reference* is not proof an image loads). */
export function summarize(rows: AuditRow[], networkChecked: boolean) {
  const by = (k: AuditRow["kind"], s: ItemStatus) => rows.filter((r) => r.kind === k && r.status === s).length;
  return {
    artists: { total: rows.filter((r) => r.kind === "artist").length, integrated: by("artist", "integrated"), review: by("artist", "licensing-review"), runtime: by("artist", "runtime-lookup"), aura: by("artist", "aura-artwork"), missing: by("artist", "missing"), broken: by("artist", "broken") },
    albums: { total: rows.filter((r) => r.kind === "album").length, integrated: by("album", "integrated"), review: by("album", "licensing-review"), provider: by("album", "provider-hosted"), runtime: by("album", "runtime-lookup"), aura: by("album", "aura-artwork"), missing: by("album", "missing"), broken: by("album", "broken") },
    failures: rows.filter((r) => !r.ok),
    networkChecked,
  };
}

/** Image-search and other unstable URLs that must never be recorded as an image's source. */
export const UNSTABLE_SOURCE = /(^|\.)(google\.[a-z.]+|gstatic\.com|googleusercontent\.com|bing\.com|duckduckgo\.com)\//i;
