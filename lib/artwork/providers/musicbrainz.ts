/**
 * Album covers: MusicBrainz (release metadata) + Cover Art Archive (cover images).
 * Free, no key. MusicBrainz allows one request per second and needs a descriptive User-Agent.
 * Cover Art Archive images stay copyrighted by their owners: a candidate from here is matched
 * precisely (release group + type), but its use still needs a licensing decision.
 */
import type { Candidate } from "@/lib/artwork/types";
import { getJson, ProviderError, USER_AGENT, type ProviderContext } from "./http";
import { albumVerdict } from "./matching";

interface ReleaseGroup {
  id: string;
  title: string;
  "primary-type"?: string;
  "secondary-types"?: string[];
  "first-release-date"?: string;
  "artist-credit"?: Array<{ name: string; joinphrase?: string }>;
}
interface CaaImage {
  image: string;
  front: boolean;
  types?: string[];
  thumbnails?: Record<string, string>;
}

const quote = (s: string) => `"${s.replace(/["\\]/g, "\\$&")}"`;
/** "÷ (Divide)" → "÷", "Pagsamo - Single" → "Pagsamo": the title as MusicBrainz stores it. */
export const searchTitle = (t: string) => t.replace(/\s+-\s+(single|ep)\s*$/i, "").replace(/\s*[([][^)\]]*[)\]]/g, "").trim() || t;
const credit = (rg: ReleaseGroup) => (rg["artist-credit"] ?? []).map((c) => `${c.name}${c.joinphrase ?? ""}`).join("") || undefined;

export async function musicbrainzAlbumCandidates(album: { artist: string; title: string }, ctx: ProviderContext): Promise<Candidate[]> {
  const ua = { "User-Agent": ctx.userAgent ?? USER_AGENT };
  const soundtrack = /soundtrack/i.test(album.title);
  const query = soundtrack ? `releasegroup:${quote(searchTitle(album.title))} AND secondarytype:soundtrack` : `releasegroup:${quote(searchTitle(album.title))} AND artist:${quote(album.artist)}`;
  const search = await getJson<{ "release-groups"?: ReleaseGroup[] }>("musicbrainz", ctx.fetch, `https://musicbrainz.org/ws/2/release-group/?fmt=json&limit=10&query=${encodeURIComponent(query)}`, ua);
  const groups = search?.["release-groups"] ?? [];
  const out: Candidate[] = [];
  let looked = 0;
  for (const rg of groups) {
    const meta = { artist: credit(rg), title: rg.title, primaryType: rg["primary-type"], secondaryTypes: rg["secondary-types"], structured: true };
    const v = albumVerdict(meta, album);
    const sourcePage = `https://musicbrainz.org/release-group/${rg.id}`;
    if (v.verdict === "rejected" || looked >= 3) {
      out.push({ provider: "musicbrainz", query, imageUrl: "", sourcePage, title: `${meta.artist ?? "?"} — ${rg.title}`, ...v, verdict: "rejected", reasons: v.verdict === "rejected" ? v.reasons : ["not checked (lower-ranked result)"] });
      continue;
    }
    looked++;
    await ctx.sleep?.(1100);
    let art: { images?: CaaImage[] } | null = null;
    try {
      art = await getJson<{ images?: CaaImage[] }>("coverartarchive", ctx.fetch, `https://coverartarchive.org/release-group/${rg.id}`, ua);
    } catch (e) {
      if (!(e instanceof ProviderError)) throw e;
      out.push({ provider: "musicbrainz", query, imageUrl: "", sourcePage, title: `${meta.artist} — ${rg.title}`, verdict: "rejected", reasons: [`cover lookup failed: ${e.message}`] });
      continue;
    }
    const front = art?.images?.find((i) => i.front) ?? art?.images?.find((i) => i.types?.includes("Front"));
    if (!front) {
      out.push({ provider: "musicbrainz", query, imageUrl: "", sourcePage, title: `${meta.artist} — ${rg.title}`, verdict: "rejected", matchKind: v.matchKind, reasons: ["release found, but it has no front cover in the Cover Art Archive"] });
      continue;
    }
    out.push({
      provider: "musicbrainz",
      query,
      imageUrl: front.thumbnails?.["1200"] ?? front.image,
      thumbnailUrl: front.thumbnails?.["500"] ?? front.thumbnails?.large ?? front.image,
      sourcePage,
      title: `${meta.artist} — ${rg.title}${rg["first-release-date"] ? ` (${rg["first-release-date"].slice(0, 4)})` : ""}`,
      license: undefined, // Cover Art Archive: "copyrighted by their respective copyright owners"
      ...v,
      reasons: [...v.reasons, "cover art is copyrighted by its owner: record the permission or licence before approving"],
    });
  }
  return out;
}
