/**
 * Regenerates the artist and album tables in docs/IMAGE-SOURCES.md from the catalog and the
 * manifests (data/artist-images.json, data/album-artwork.json).
 *
 *   npm run images:docs
 *
 * Also called by fetch-artist-images.ts and fetch-album-artwork.ts after they change a manifest.
 */
import fs from "node:fs";
import path from "node:path";
import { ALBUMS } from "@/lib/catalog";
import { ARTISTS } from "@/data/artists";
import { WIKIPEDIA_TITLES } from "@/data/artwork";
import { albumRows, albumTable, artistRows, artistTable, replaceBlock, STATUS } from "@/lib/imageSourcesDoc";

const ROOT = path.resolve(__dirname, "..");
const DOC = path.join(ROOT, "docs/IMAGE-SOURCES.md");

export const ARTIST_PENDING = "not sourced; Wikimedia unreachable from the build environment (see status note)";
export const ALBUM_PENDING = "not pinned; itunes.apple.com unreachable from the build environment (see status note). Runtime Apple lookup still runs, unverified";

export function renderImageSources(doc: string) {
  const artistManifest = JSON.parse(fs.readFileSync(path.join(ROOT, "data/artist-images.json"), "utf8"));
  const albumManifest = JSON.parse(fs.readFileSync(path.join(ROOT, "data/album-artwork.json"), "utf8"));
  const artists = ARTISTS.map((a) => ({ id: a.id, name: a.name, wikipediaTitle: WIKIPEDIA_TITLES[a.id] }));
  const approvals = JSON.parse(fs.readFileSync(path.join(ROOT, "data/artwork-approvals.json"), "utf8")).records ?? {};
  const aRows = artistRows(artists, artistManifest.artists ?? {}, artistManifest.unresolved ?? [], ARTIST_PENDING, approvals);
  const bRows = albumRows(ALBUMS, albumManifest.albums ?? {}, albumManifest.unresolved ?? [], ALBUM_PENDING, approvals);
  const approved = (k: string) => Object.values(approvals as Record<string, { kind: string; status: string }>).filter((r) => r.kind === k && r.status === "approved").length;
  const pending = (k: string) => Object.values(approvals as Record<string, { kind: string; status: string }>).filter((r) => r.kind === k && r.status === "pending-review").length;
  const real = artists.filter((a) => a.id !== "aura-studio").length;
  const realAlbums = ALBUMS.filter((a) => a.artistId !== "aura-studio").length;
  const nLocal = Object.keys(artistManifest.artists ?? {}).length;
  const nPinned = Object.keys(albumManifest.albums ?? {}).length;
  const artistSummary = `_Artist manifest generated: ${artistManifest.generatedAt ?? "never"}. ${nLocal} of ${real} real artists ${STATUS.verified.toLowerCase()}; ${real - nLocal} "${STATUS.fallback}"._`;
  const albumSummary = `_Album manifest generated: ${albumManifest.generatedAt ?? "never"}. ${nPinned} of ${realAlbums} real albums "${STATUS.provider}"; ${realAlbums - nPinned} "${STATUS.fallback}" (runtime lookup only). No album cover is downloaded or rehosted._`;
  const reviewLine = (k: string) => `_Reviewed records (data/artwork-approvals.json): ${approved(k)} approved, ${pending(k)} pending licensing review._`;
  let out = replaceBlock(doc, "artists", `${artistSummary}\n${reviewLine("artist")}\n\n${artistTable(aRows)}`);
  out = replaceBlock(out, "albums", `${albumSummary}\n${reviewLine("album")}\n\n${albumTable(bRows)}`);
  return out;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]).endsWith("write-image-sources.ts");
if (isMain) {
  fs.writeFileSync(DOC, renderImageSources(fs.readFileSync(DOC, "utf8")));
  console.log("[images] docs/IMAGE-SOURCES.md regenerated.");
}
