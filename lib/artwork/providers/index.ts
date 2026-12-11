/**
 * Runs the enabled discovery providers for one catalog item. A provider failure is recorded,
 * never thrown: the other providers still run, and nothing in the app depends on the result.
 */
import type { Candidate, ProviderId } from "@/lib/artwork/types";
import { braveAlbumCandidates, braveArtistCandidates } from "./brave";
import type { ProviderContext } from "./http";
import { musicbrainzAlbumCandidates } from "./musicbrainz";
import { openverseAlbumCandidates, openverseArtistCandidates } from "./openverse";
import { wikimediaArtistCandidates } from "./wikimedia";

export const ARTIST_PROVIDERS: ProviderId[] = ["wikimedia", "openverse", "brave"];
export const ALBUM_PROVIDERS: ProviderId[] = ["musicbrainz", "openverse", "brave"];

export interface DiscoveryResult {
  candidates: Candidate[];
  failures: Array<{ provider: ProviderId; message: string }>;
}

async function collect(jobs: Array<[ProviderId, () => Promise<Candidate[]>]>): Promise<DiscoveryResult> {
  const out: DiscoveryResult = { candidates: [], failures: [] };
  for (const [provider, run] of jobs) {
    try {
      out.candidates.push(...(await run()));
    } catch (e) {
      out.failures.push({ provider, message: (e as Error).message });
    }
  }
  const rank = { likely: 0, "needs-visual-check": 1, rejected: 2 } as const;
  out.candidates.sort((a, b) => rank[a.verdict] - rank[b.verdict] || Math.min(b.width ?? 0, b.height ?? 0) - Math.min(a.width ?? 0, a.height ?? 0));
  return out;
}

export function discoverArtist(artist: { name: string; aliases?: string[] }, providers: ProviderId[], ctx: ProviderContext) {
  const jobs: Array<[ProviderId, () => Promise<Candidate[]>]> = [];
  if (providers.includes("wikimedia")) jobs.push(["wikimedia", () => wikimediaArtistCandidates(artist, ctx)]);
  if (providers.includes("openverse")) jobs.push(["openverse", () => openverseArtistCandidates(artist, ctx)]);
  if (providers.includes("brave") && ctx.braveKey) jobs.push(["brave", () => braveArtistCandidates(artist, ctx)]);
  return collect(jobs);
}

export function discoverAlbum(album: { artist: string; title: string }, providers: ProviderId[], ctx: ProviderContext) {
  const jobs: Array<[ProviderId, () => Promise<Candidate[]>]> = [];
  if (providers.includes("musicbrainz")) jobs.push(["musicbrainz", () => musicbrainzAlbumCandidates(album, ctx)]);
  if (providers.includes("openverse")) jobs.push(["openverse", () => openverseAlbumCandidates(album, ctx)]);
  if (providers.includes("brave") && ctx.braveKey) jobs.push(["brave", () => braveAlbumCandidates(album, ctx)]);
  return collect(jobs);
}
