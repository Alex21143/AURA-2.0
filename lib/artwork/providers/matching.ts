/**
 * Verdicts for discovered candidates. A verdict is advice for the reviewer, never an approval:
 *   likely              exact artist + exact release (albums only, from structured metadata)
 *   needs-visual-check  plausible, but only a person looking at it can confirm
 *   rejected            wrong artist/release/version, logo, too small, …
 */
import { matchAlbum } from "@/lib/albumMatch";
import { MIN_SIDE, PREFERRED_SIDE } from "@/lib/artwork/approvals";
import type { Candidate, MatchKind } from "@/lib/artwork/types";

type Verdict = Pick<Candidate, "verdict" | "matchKind" | "reasons">;
const compact = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, "and").replace(/[^\p{L}\p{N}]+/gu, "");

function sizeNotes(width: number | undefined, height: number | undefined, out: Verdict): Verdict {
  if (width && height) {
    if (Math.min(width, height) < MIN_SIDE) return { verdict: "rejected", matchKind: out.matchKind, reasons: [...out.reasons, `too small (${width}×${height})`] };
    if (Math.min(width, height) < PREFERRED_SIDE) out.reasons.push(`below the preferred ${PREFERRED_SIDE}px (${width}×${height})`);
  } else out.reasons.push("dimensions unknown until downloaded");
  return out;
}

const OTHER_TYPES = /^(live|remix|compilation|dj-mix|demo|interview|spokenword|audiobook|mixtape\/street|field recording)$/i;

/** Album candidate from structured release metadata (MusicBrainz) or free text (web search). */
export function albumVerdict(
  meta: { artist?: string; title?: string; primaryType?: string; secondaryTypes?: string[]; structured: boolean; width?: number; height?: number },
  album: { artist: string; title: string },
): Verdict {
  if (!meta.artist || !meta.title) return { verdict: "rejected", reasons: ["no artist or title metadata"] };
  if (!meta.structured) {
    // Web search: only the page title is known, so the best possible verdict is a visual check.
    const hay = compact(`${meta.artist} ${meta.title}`);
    const base = compact(album.title.replace(/\s*[([].*?[)\]]/g, "").replace(/\s+-\s+(single|ep)$/i, "")) || compact(album.title);
    if (!hay.includes(compact(album.artist)) || !base || !hay.includes(base)) return sizeNotes(meta.width, meta.height, { verdict: "rejected", reasons: ["page title does not name this artist and album"] });
    if (/taylor'?s version|deluxe|anniversary|remaster|live|karaoke|instrumental|remix/i.test(meta.title) && !/taylor'?s version|deluxe|anniversary|remaster|live|karaoke|instrumental|remix/i.test(album.title)) {
      return sizeNotes(meta.width, meta.height, { verdict: "rejected", reasons: ["page is about another edition or version"] });
    }
    return sizeNotes(meta.width, meta.height, { verdict: "needs-visual-check", reasons: ["web search result: compare the cover with the original release and confirm the rights"] });
  }
  const m = matchAlbum({ artistName: meta.artist, collectionName: meta.title }, album);
  if (!m.ok) return { verdict: "rejected", reasons: [m.reason] };
  const other = (meta.secondaryTypes ?? []).find((t) => OTHER_TYPES.test(t));
  if (other) return { verdict: "rejected", matchKind: m.kind, reasons: [`${other} release`] };
  const soundtrack = (meta.secondaryTypes ?? []).some((t) => /soundtrack/i.test(t)) || m.kind === "soundtrack";
  const kind: MatchKind = soundtrack ? "soundtrack" : m.kind;
  const reasons: string[] = [];
  if (kind === "edition") reasons.push("an edition of the album; confirm the cover is the same as the original");
  if (kind === "soundtrack") reasons.push("soundtrack credited to various artists; confirm visually");
  const catalogSingle = /\s-\s(single|ep)$/i.test(album.title);
  if (meta.primaryType && /single|ep/i.test(meta.primaryType) !== catalogSingle) reasons.push(`release type is "${meta.primaryType}"; confirm it is the right release`);
  const verdict = kind === "exact" && reasons.length === 0 ? "likely" : "needs-visual-check";
  return sizeNotes(meta.width, meta.height, { verdict, matchKind: kind, reasons });
}

/** Artist photo candidate. Identity can only be confirmed by looking, so the best verdict is a visual check. */
export function artistVerdict(
  meta: { text: string; fileName?: string; width?: number; height?: number },
  artist: { name: string; aliases?: string[] },
): Verdict {
  const hay = compact(`${meta.fileName ?? ""} ${meta.text}`);
  if (/\b(logo|logotype|wordmark|signature|album cover|cover art|poster|flyer|tracklist)\b/i.test(`${meta.fileName ?? ""} ${meta.text}`.replace(/[_-]+/g, " "))) return { verdict: "rejected", reasons: ["logo, artwork or poster, not a photograph"] };
  if (meta.fileName && /\.(svg|gif)$/i.test(meta.fileName)) return { verdict: "rejected", reasons: ["not a photograph"] };
  const names = [artist.name, ...(artist.aliases ?? [])].map(compact).filter((n) => n.length >= 3);
  if (!names.some((n) => hay.includes(n))) return { verdict: "rejected", reasons: ["metadata does not name the artist"] };
  return sizeNotes(meta.width, meta.height, { verdict: "needs-visual-check", matchKind: "artist", reasons: ["confirm visually that the photo shows this artist"] });
}
