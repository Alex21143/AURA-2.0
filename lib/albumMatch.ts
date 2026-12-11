/**
 * Strict matching of an Apple Music collection to a catalog album.
 *
 * Fixes three classes of wrong cover that the looser `norm()` comparison allowed:
 *  - symbol-only titles ("÷", "x", "+", "#3") normalised to "" or a single letter, so
 *    "÷ (Divide)" could match "x (Deluxe Edition)" (empty-prefix match);
 *  - bracketed qualifiers were thrown away, so "Fearless" matched "Fearless (Taylor's Version)";
 *  - artist names matched by substring, so a different act could be accepted.
 *
 * Result kinds:
 *   exact       same artist, same title, nothing extra (a " - Single"/" - EP" suffix is fine)
 *   edition     same base title with an edition qualifier (Deluxe, Remastered, Anniversary…)
 *   soundtrack  a soundtrack credited to "Various Artists" with the same title
 * Re-recordings, live/remix/karaoke/instrumental versions and any other title are rejected.
 */

const SYMBOLS: Record<string, string> = { "÷": " divide ", "×": " multiply ", "+": " plus ", "=": " equals ", "#": " hash ", "&": " and ", "@": " at " };

/** Title text → comparable key that keeps symbols as words, so "÷" ≠ "x" and neither is empty. */
export function titleKey(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[÷×+=#&@]/g, (c) => SYMBOLS[c])
    .replace(/['’`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** "÷ (Divide) [Deluxe] - Single" → { base: "÷", qualifiers: ["divide", "deluxe"], single: true } */
export function splitTitle(raw: string): { base: string; qualifiers: string[]; single: boolean } {
  let s = raw.trim();
  const single = /\s+-\s+(single|ep)\s*$/i.test(s);
  s = s.replace(/\s+-\s+(single|ep)\s*$/i, "");
  const qualifiers: string[] = [];
  s = s.replace(/[([]([^)\]]*)[)\]]/g, (_, q: string) => {
    const k = titleKey(q);
    if (k) qualifiers.push(k);
    return " ";
  });
  // "Title - Deluxe Edition" style suffix
  s = s.replace(/\s+-\s+([^-]*(deluxe|edition|remaster(ed)?|anniversary|version)[^-]*)$/i, (_, q: string) => {
    qualifiers.push(titleKey(q));
    return "";
  });
  return { base: titleKey(s), qualifiers, single };
}

const EDITION = /\b(deluxe|expanded|remaster(ed)?|anniversary|special|bonus|edition|platinum|collectors?|extended|super)\b/;
const OTHER_VERSION = /\b(taylors version|re ?recorded|rerecorded|live|remix(es)?|karaoke|instrumentals?|acoustic|sped up|slowed|reverb|commentary|demos?|a cappella|tribute|lullaby)\b/;
const SOUNDTRACK = /\b(soundtrack|motion picture|original score|ost)\b/;

export const artistKey = (s: string) => titleKey(s.replace(/\bfeat\..*$/i, ""));

/** Same artist: exact, or one of the credited acts in a collaboration credit. */
export function sameArtist(appleArtist: string, catalogArtist: string): boolean {
  const want = artistKey(catalogArtist);
  if (!want) return false;
  if (artistKey(appleArtist) === want) return true;
  return appleArtist
    .split(/\s*(?:,|\s&\s|\bfeat\.|\bwith\b|\bx\b|\band\b)\s*/i)
    .some((part) => artistKey(part) === want);
}

export type MatchKind = "exact" | "edition" | "soundtrack";
export type AlbumMatch = { ok: true; kind: MatchKind } | { ok: false; reason: string };

export function matchAlbum(apple: { artistName?: string; collectionName?: string }, album: { artist: string; title: string }): AlbumMatch {
  if (!apple.artistName || !apple.collectionName) return { ok: false, reason: "no artist or title" };
  const a = splitTitle(apple.collectionName);
  const c = splitTitle(album.title);
  const catalogIsSoundtrack = c.qualifiers.some((q) => SOUNDTRACK.test(q)) || SOUNDTRACK.test(c.base);
  const various = /^various artists$/i.test(apple.artistName.trim());
  if (!sameArtist(apple.artistName, album.artist) && !(various && catalogIsSoundtrack)) return { ok: false, reason: `different artist (${apple.artistName})` };

  // Compare base titles; if the base is empty (title entirely in brackets) compare the full key.
  const aBase = a.base || titleKey(apple.collectionName);
  const cBase = c.base || titleKey(album.title);
  if (!aBase || aBase !== cBase) return { ok: false, reason: `different title (${apple.collectionName})` };

  const extras = a.qualifiers.filter((q) => !c.qualifiers.includes(q));
  const other = extras.find((q) => OTHER_VERSION.test(q) && !c.qualifiers.some((cq) => OTHER_VERSION.test(cq)));
  if (other) return { ok: false, reason: `different version (${apple.collectionName})` };
  const unknown = extras.filter((q) => !EDITION.test(q) && !(SOUNDTRACK.test(q) && catalogIsSoundtrack));
  if (unknown.length) return { ok: false, reason: `different release (${apple.collectionName})` };
  if (extras.some((q) => EDITION.test(q))) return { ok: true, kind: "edition" };
  if (various) return { ok: true, kind: "soundtrack" };
  return { ok: true, kind: "exact" };
}
