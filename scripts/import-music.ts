/**
 * Build AURA's music library from the audio files in music/.
 *
 *   npm run music:import            # scan music/, write data/library.json + docs/MUSIC-IMPORT-REPORT.md
 *   npm run music:import -- --dir=D:\Music\AURA   # scan another folder (paths are stored relative to it)
 *
 * Nothing in music/ is changed, renamed or re-encoded. To add music later: drop files (any folder
 * layout) into music/, run this, then `npm run music:upload` for production. Fix anything the report
 * flags in data/library-config.json (aliases, per-file overrides, covers) and run it again.
 *
 * How a file is identified, most trusted first:
 *   1. embedded tags (title + artist), if present
 *   2. the file name ("Artist - Title", "Title - Artist", "Artist ~ Title", "ft." credits), checked
 *      against the folder name, which must agree with one side
 *   3. the folder name alone (flagged for review)
 * Then it is matched to AURA's existing catalog entry for the same artist + title, which supplies
 * album, year and genres (and keeps existing favorites/playlists pointing at the same id). The
 * catalog's album-version length is only a supporting signal: big differences are flagged.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { parseFile, type IAudioMetadata } from "music-metadata";
import { ARTISTS } from "@/data/artists";
import { TRACK_ROWS } from "@/data/tracks";
import { parseDuration, slugify, trackIdFor } from "@/lib/catalog";

const ROOT = path.resolve(__dirname, "..");
const dirArg = process.argv.find((a) => a.startsWith("--dir="))?.slice(6);
const MUSIC = path.resolve(ROOT, dirArg ?? "music");
const CONFIG = JSON.parse(fs.readFileSync(path.join(ROOT, "data/library-config.json"), "utf8")) as {
  defaultTrack: string;
  artistAliases: Record<string, string>;
  overrides: Record<string, Partial<{ title: string; artists: string[]; album: string; year: number; trackNumber: number; genres: string[]; cover: string; exclude: boolean }>>;
};

/** Formats browsers can decode: MP3 and AAC everywhere; FLAC, WAV, Ogg/Opus in Chrome/Firefox/Edge and recent Safari. */
const AUDIO_EXT = new Set([".mp3", ".m4a", ".aac", ".mp4", ".flac", ".wav", ".ogg", ".oga", ".opus", ".webm", ".wma", ".aiff", ".aif", ".alac", ".ape"]);
const UNSUPPORTED_EXT = new Set([".wma", ".aiff", ".aif", ".alac", ".ape"]);
const UNSUPPORTED_CODEC = /alac|wma|ape|dsd/i;

const norm = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const knownArtist = new Map(ARTISTS.map((a) => [norm(a.name), a]));
const aliases = new Map(Object.entries(CONFIG.artistAliases).map(([k, v]) => [norm(k), v]));
/** Canonical display name for any spelling, or null if AURA doesn't know the name. */
const canonical = (raw: string): string | null => aliases.get(norm(raw)) ?? knownArtist.get(norm(raw))?.name ?? null;
const artistIdFor = (name: string) => knownArtist.get(norm(name))?.id ?? slugify(name);

const splitArtists = (s: string) =>
  s
    .split(/\s*(?:,|\s&\s|\s+x\s+|\s+(?:ft|feat|featuring)\.?\s+)\s*/i)
    .map((x) => x.trim())
    .filter(Boolean);

interface Parsed {
  title: string;
  artists: string[];
  year?: number;
  confidence: "tags" | "filename" | "folder";
  notes: string[];
}

function parseName(file: string, folder: string, meta: IAudioMetadata | null): Parsed {
  const notes: string[] = [];
  const c = meta?.common;
  if (c?.title && (c.artist || c.artists?.length)) {
    return { title: c.title, artists: (c.artists?.length ? c.artists : splitArtists(c.artist!)).map((a) => canonical(a) ?? a), year: c.year, confidence: "tags", notes };
  }
  let base = path.basename(file, path.extname(file)).replace(/_/g, " ").replace(/\s+/g, " ").trim();
  if (/\blyrics?\b/i.test(base)) {
    base = base.replace(/\s*\blyrics?\b\s*/i, " ").replace(/\s+/g, " ").trim();
    notes.push('File name says "Lyrics": probably taken from a lyric video. Check the audio is the studio recording.');
  }
  let year: number | undefined;
  const y = /\s*\(((?:19|20)\d\d)\)\s*$/.exec(base);
  if (y) {
    year = Number(y[1]);
    base = base.slice(0, y.index).trim();
  }
  const folderArtist = canonical(folder) ?? folder;
  const sep = /\s+[-~–—]\s*|\s*[-~–—]\s+/.exec(base);
  if (!sep) {
    notes.push(`No "Artist - Title" in the file name; artist taken from the folder "${folder}".`);
    return { title: base, artists: [folderArtist], year, confidence: "folder", notes };
  }
  const left = base.slice(0, sep.index).trim();
  const right = base.slice(sep.index + sep[0].length).trim();
  const featOf = (s: string) => {
    const m = /\s*[([]?\s*\b(?:ft|feat|featuring)\.?\s+([^)\]]+)[)\]]?\s*$/i.exec(s);
    return m ? { rest: s.slice(0, m.index).trim(), feat: splitArtists(m[1]) } : { rest: s, feat: [] as string[] };
  };
  const isFolder = (n: string) => norm(canonical(n) ?? n) === norm(folderArtist);
  // Only a side's main credit can mark it as the artist side; a "ft." credit sits on the title side.
  const mainHasFolder = (s: string) => splitArtists(featOf(s).rest).some(isFolder);
  const featHasFolder = (s: string) => featOf(s).feat.some(isFolder);
  const known = (s: string) => splitArtists(featOf(s).rest).some((n) => canonical(n));
  let artistSide: "left" | "right";
  if (mainHasFolder(left) && !mainHasFolder(right)) artistSide = "left";
  else if (mainHasFolder(right) && !mainHasFolder(left)) artistSide = "right";
  else if (featHasFolder(right) && !featHasFolder(left)) artistSide = "left";
  else if (featHasFolder(left) && !featHasFolder(right)) artistSide = "right";
  else if (known(left) && !known(right)) artistSide = "left";
  else if (known(right) && !known(left)) artistSide = "right";
  else artistSide = "left";
  const artistPart = artistSide === "left" ? left : right;
  const titlePart = artistSide === "left" ? right : left;
  const a = featOf(artistPart);
  const t = featOf(titlePart);
  const artists = [...splitArtists(a.rest), ...a.feat, ...t.feat].map((n) => canonical(n) ?? n);
  if (!artists.some((n) => norm(n) === norm(folderArtist))) notes.push(`The file name credits ${artists.join(", ")}, not the folder "${folder}". Kept the file name's credit.`);
  return { title: t.rest, artists: [...new Set(artists)], year, confidence: "filename", notes };
}

function sha1(file: string) {
  return crypto.createHash("sha1").update(fs.readFileSync(file)).digest("hex");
}

function walk(dir: string, out: string[] = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith(".")) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const catalogByKey = new Map(
  TRACK_ROWS.map((r) => {
    const ids = Array.isArray(r[1]) ? r[1] : [r[1]];
    return [`${ids[0]}::${norm(r[0])}`, { row: r, ids }];
  }),
);

export interface LibraryTrack {
  id: string;
  file: string;
  title: string;
  artists: string[];
  artistIds: string[];
  album: string;
  year: number | null;
  trackNumber: number | null;
  genres: string[];
  /** Exact length of the file, in seconds. */
  duration: number;
  bytes: number;
  sha1: string;
  format: string;
  cover?: string;
  catalogId?: string;
  confidence: "tags" | "filename" | "folder" | "override";
  notes: string[];
}

async function main() {
  if (!fs.existsSync(MUSIC)) {
    console.error(`[music] ${MUSIC} doesn't exist. Put your music there (any folder layout) and run again.`);
    process.exit(1);
  }
  const files = walk(MUSIC).sort((a, b) => a.localeCompare(b));
  const tracks: LibraryTrack[] = [];
  const unsupported: Array<{ file: string; reason: string }> = [];
  const duplicates: Array<{ file: string; sameAs: string }> = [];
  const excluded: string[] = [];
  const bySha = new Map<string, string>();
  const ids = new Set<string>();
  const artistImages: Record<string, string> = {};

  for (const abs of files) {
    const rel = path.relative(MUSIC, abs).split(path.sep).join("/");
    const ext = path.extname(abs).toLowerCase();
    const folder = rel.includes("/") ? rel.split("/").slice(-2)[0] : "";
    if (/^(artist)\.(jpe?g|png|webp)$/i.test(path.basename(abs))) {
      const who = canonical(folder) ?? folder;
      artistImages[artistIdFor(who)] = rel;
      continue;
    }
    if (!AUDIO_EXT.has(ext)) continue;
    const ov = CONFIG.overrides[rel] ?? {};
    if (ov.exclude) {
      excluded.push(rel);
      continue;
    }
    if (UNSUPPORTED_EXT.has(ext)) {
      unsupported.push({ file: rel, reason: `${ext} files can't be played by web browsers; convert to MP3, AAC or FLAC.` });
      continue;
    }
    let meta: IAudioMetadata | null = null;
    try {
      meta = await parseFile(abs, { duration: true });
    } catch (e) {
      unsupported.push({ file: rel, reason: `can't be read: ${(e as Error).message}` });
      continue;
    }
    const duration = meta.format.duration ?? 0;
    if (!duration || duration < 1) {
      unsupported.push({ file: rel, reason: "no audio could be decoded (corrupt or empty)" });
      continue;
    }
    if (UNSUPPORTED_CODEC.test(meta.format.codec ?? "")) {
      unsupported.push({ file: rel, reason: `codec ${meta.format.codec} isn't playable in browsers` });
      continue;
    }
    const hash = sha1(abs);
    if (bySha.has(hash)) {
      duplicates.push({ file: rel, sameAs: bySha.get(hash)! });
      continue;
    }
    bySha.set(hash, rel);

    const p = parseName(rel, folder, meta);
    let confidence: LibraryTrack["confidence"] = p.confidence;
    let title = ov.title ?? p.title;
    let artists = ov.artists ?? p.artists;
    if (ov.title || ov.artists) confidence = "override";
    const primaryId = artistIdFor(artists[0]);
    const hit = catalogByKey.get(`${primaryId}::${norm(title)}`);
    const notes = [...p.notes];
    let album = ov.album ?? meta.common.album ?? "";
    let year: number | null = ov.year ?? meta.common.year ?? p.year ?? null;
    let genres: string[] = ov.genres ?? meta.common.genres ?? [];
    let artistIds = artists.map(artistIdFor);
    let id = trackIdFor(primaryId, title);
    if (hit) {
      const [cTitle, , cAlbum, cYear, cDur, cGenres] = hit.row;
      title = ov.title ?? cTitle; // the catalog's spelling ("Cowboy in LA", "The Man Who Can't Be Moved")
      album = ov.album ?? cAlbum;
      year = ov.year ?? cYear;
      genres = ov.genres ?? cGenres;
      // Keep the catalog's credits when the file name agrees on the primary artist.
      artistIds = ov.artists ? artistIds : [...new Set([...hit.ids, ...artistIds])];
      artists = ov.artists ? artists : artistIds.map((aid) => ARTISTS.find((a) => a.id === aid)?.name ?? artists[artistIds.indexOf(aid)] ?? aid);
      id = trackIdFor(hit.ids[0], cTitle);
      const diff = Math.round(duration - parseDuration(cDur));
      if (Math.abs(diff) > 12) notes.push(`The file is ${Math.abs(diff)} s ${diff > 0 ? "longer" : "shorter"} than the album version (${cDur}); it may be a music-video or radio edit. AURA shows the file's real length.`);
    }
    if (!album) album = "Singles";
    let n = 2;
    const baseId = id;
    while (ids.has(id)) id = `${baseId}-${n++}`;
    if (id !== baseId) notes.push(`Another file already has the id ${baseId}; this one is ${id}.`);
    ids.add(id);

    let cover = ov.cover;
    const pic = meta.common.picture?.[0];
    if (!cover && pic) {
      const ext2 = pic.format.includes("png") ? "png" : "jpg";
      const coverRel = `.covers/${hash.slice(0, 16)}.${ext2}`;
      const coverAbs = path.join(MUSIC, coverRel);
      if (!fs.existsSync(coverAbs)) {
        fs.mkdirSync(path.dirname(coverAbs), { recursive: true });
        fs.writeFileSync(coverAbs, pic.data);
      }
      cover = coverRel;
    }

    tracks.push({
      id,
      file: rel,
      title,
      artists,
      artistIds,
      album,
      year,
      trackNumber: ov.trackNumber ?? meta.common.trackNumber ?? null,
      genres,
      duration: Math.round(duration * 100) / 100,
      bytes: fs.statSync(abs).size,
      sha1: hash,
      format: (meta.format.codec ?? ext.slice(1)).toLowerCase(),
      cover,
      catalogId: hit ? id : undefined,
      confidence,
      notes,
    });
  }

  // Same song twice under different files (not byte-identical): keep both, flag for review.
  const byKey = new Map<string, LibraryTrack[]>();
  for (const t of tracks) {
    const k = `${t.artistIds[0]}::${norm(t.title)}`;
    byKey.set(k, [...(byKey.get(k) ?? []), t]);
  }
  for (const group of byKey.values())
    if (group.length > 1) for (const t of group) t.notes.push(`Possible duplicate: ${group.filter((g) => g !== t).map((g) => g.file).join(", ")}`);

  const defaultTrack = tracks.find((t) => t.file === CONFIG.defaultTrack);
  const library = {
    note: "Generated by `npm run music:import` from music/. Do not edit by hand: change data/library-config.json and re-run.",
    generatedAt: new Date().toISOString(),
    defaultTrackId: defaultTrack?.id ?? null,
    // Only what the app needs ships to the browser; hashes, sizes and review notes stay in the report.
    tracks: tracks.map((t) => ({ id: t.id, file: t.file, title: t.title, artists: t.artists, artistIds: t.artistIds, album: t.album, year: t.year, trackNumber: t.trackNumber, genres: t.genres, duration: t.duration, ...(t.cover ? { cover: t.cover } : {}) })),
    artistImages,
  };
  fs.writeFileSync(path.join(ROOT, "data/library.json"), JSON.stringify(library, null, 1) + "\n");

  const review = tracks.filter((t) => t.confidence === "folder" || t.notes.length);
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
  const md = `# Music import report

Generated ${library.generatedAt} by \`npm run music:import\` from \`${path.relative(ROOT, MUSIC) || "."}/\`.

| | Count |
|---|---:|
| Audio files found | ${tracks.length + duplicates.length + unsupported.length + excluded.length} |
| Imported and playable | ${tracks.length} |
| Identified from tags | ${tracks.filter((t) => t.confidence === "tags").length} |
| Identified from the file name (and its folder agrees) | ${tracks.filter((t) => t.confidence === "filename" && !t.notes.some((n) => n.startsWith("The file name credits"))).length} |
| Matched to an existing AURA catalog entry (album, year, genres) | ${tracks.filter((t) => t.catalogId).length} |
| Need review (see below) | ${review.length} |
| Exact duplicate files (skipped) | ${duplicates.length} |
| Unsupported or corrupt files (skipped) | ${unsupported.length} |
| Excluded in library-config.json | ${excluded.length} |

**Default track:** ${defaultTrack ? `${defaultTrack.title} — ${defaultTrack.artists.join(", ")} (\`${defaultTrack.file}\`, ${fmt(defaultTrack.duration)})` : `**MISSING**: \`${CONFIG.defaultTrack}\` was not found. AURA will not substitute another song.`}

## Needs review
${review.length ? review.map((t) => `- \`${t.file}\` → **${t.title}** — ${t.artists.join(", ")}${t.catalogId ? ` (${t.album})` : ""}: ${t.notes.join(" ")}`).join("\n") : "Nothing."}

## Skipped
${[...duplicates.map((d) => `- \`${d.file}\`: identical to \`${d.sameAs}\``), ...unsupported.map((u) => `- \`${u.file}\`: ${u.reason}`), ...excluded.map((e) => `- \`${e}\`: excluded in library-config.json`)].join("\n") || "Nothing."}

## Library
| File | Title | Artist | Album | Year | Length | From |
|---|---|---|---|---|---:|---|
${tracks.map((t) => `| \`${t.file}\` | ${t.title} | ${t.artists.join(", ")} | ${t.album} | ${t.year ?? ""} | ${fmt(t.duration)} | ${t.confidence}${t.catalogId ? " + catalog" : ""} |`).join("\n")}
`;
  fs.writeFileSync(path.join(ROOT, "docs/MUSIC-IMPORT-REPORT.md"), md);
  console.log(`[music] ${tracks.length} tracks imported, ${tracks.filter((t) => t.catalogId).length} matched to the catalog, ${review.length} to review, ${duplicates.length} duplicates, ${unsupported.length} unsupported.`);
  if (!defaultTrack) {
    console.error(`[music] ERROR: the default track ${CONFIG.defaultTrack} is missing. Not substituting another song.`);
    process.exitCode = 1;
  } else console.log(`[music] default track: ${defaultTrack.title} — ${defaultTrack.artists.join(", ")} (${fmt(defaultTrack.duration)})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
