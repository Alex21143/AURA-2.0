/**
 * Provider-independent artwork resolver.
 *
 * Order (first hit wins):
 *   1. override  ARTWORK_OVERRIDES in data/artwork.ts (images you hold permission for)
 *   2. approved  data/artwork-approvals.json, status "approved" and valid
 *   3. bundled   legacy manifests: data/artist-images.json (Commons photos), data/album-artwork.json
 *   4. runtime   cached results of runtime lookups (Apple covers, Commons portraits), only for
 *                providers enabled by NEXT_PUBLIC_AURA_ARTWORK_RUNTIME
 *   5. fallback  null → the UI draws AURA's placeholder / lo-fi artwork
 *
 * Tiers 1–3 need no network and no third-party service, so the app shows them even when
 * every provider is down or disabled.
 */
import type { ArtworkRecord } from "@/data/artwork";
import { approvalCredit, approvedArtwork } from "./approvals";
import type { ArtworkApproval, ArtworkKind } from "./types";

export type Tier = "override" | "approved" | "bundled" | "runtime" | "fallback";

export interface StaticSources {
  override?: (kind: ArtworkKind, id: string) => ArtworkRecord | undefined;
  approved?: (kind: ArtworkKind, id: string) => ArtworkApproval | undefined;
  bundled?: (kind: ArtworkKind, id: string) => ArtworkRecord | undefined;
}

export function approvalToRecord(r: ArtworkApproval): ArtworkRecord {
  const base = { source: "approved" as const, attribution: approvalCredit(r), attributionUrl: r.sourcePage, license: r.license, licenseUrl: r.licenseUrl, fallbackArtwork: "generated" as const };
  return r.kind === "artist" ? { artistId: r.id, artistPortraitUrl: r.imageUrl, ...base } : { albumId: r.id, albumArtworkUrl: r.imageUrl, ...base };
}

/** Tiers 1–3: everything that needs no network. */
export function resolveStatic(kind: ArtworkKind, id: string, s: StaticSources): { record: ArtworkRecord; tier: Exclude<Tier, "runtime" | "fallback"> } | null {
  const o = s.override?.(kind, id);
  if (o) return { record: o, tier: "override" };
  const a = (s.approved ?? approvedArtwork)(kind, id);
  if (a) return { record: approvalToRecord(a), tier: "approved" };
  const b = s.bundled?.(kind, id);
  if (b) return { record: b, tier: "bundled" };
  return null;
}

/**
 * Full resolution. `runtime` is the cached runtime-lookup result: undefined = not looked up yet,
 * null = looked up, nothing found. Returns undefined only while a permitted lookup is pending.
 */
export function resolveArtwork(
  kind: ArtworkKind,
  id: string,
  s: StaticSources,
  runtime: { enabled: boolean; cached: ArtworkRecord | null | undefined },
): { record: ArtworkRecord | null; tier: Tier } | undefined {
  const hit = resolveStatic(kind, id, s);
  if (hit) return hit;
  if (!runtime.enabled) return { record: null, tier: "fallback" };
  if (runtime.cached === undefined) return undefined;
  return runtime.cached ? { record: runtime.cached, tier: "runtime" } : { record: null, tier: "fallback" };
}
