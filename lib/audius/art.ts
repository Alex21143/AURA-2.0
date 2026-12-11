import type { AudiusArtwork } from "@/lib/audius/types";

export const ART_SIZES = { "150": "150x150", "480": "480x480", "1000": "1000x1000" } as const;

/** Artwork URLs to try for an item: the size asked for on the primary node, then the same path on each listed mirror. */
export function artCandidates(art: AudiusArtwork | null | undefined, size: keyof typeof ART_SIZES): string[] {
  if (!art) return [];
  const key = ART_SIZES[size];
  const primary = art[key] ?? art["480x480"] ?? art["1000x1000"] ?? art["150x150"];
  if (!primary || !/^https:\/\//.test(primary)) return [];
  const out = [primary];
  for (const m of art.mirrors ?? []) {
    try {
      const u = new URL(primary);
      const host = new URL(m);
      if (host.protocol !== "https:") continue;
      u.protocol = host.protocol;
      u.host = host.host;
      out.push(u.toString());
    } catch {
      /* ignore malformed mirror */
    }
  }
  return [...new Set(out)].slice(0, 4);
}
