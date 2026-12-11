/**
 * Renders the artist and album tables of docs/IMAGE-SOURCES.md from the catalog and the two
 * image manifests. Pure (no I/O) so the audit can check the document is in step with the data.
 *
 * Status vocabulary (fixed):
 *   "Verified and integrated"            local file, source inspected by the script, free licence
 *   "Provider-hosted and verified"       exact catalog match on the provider, hotlinked, not rehosted
 *   "Requires attribution"               added to a verified row whose licence needs a credit
 *   "Licensing review required"          an image exists but its terms are not settled
 *   "Not found — AURA fallback retained" nothing verified yet; AURA's placeholder is shown
 */
import type { LocalArtistImage, PinnedAlbumArtwork } from "./localImages";
import type { ArtworkApproval } from "./artwork/types";

/** A row for a reviewed approval record (data/artwork-approvals.json); same columns as the tables. */
function approvalCells(r: ArtworkApproval): { file: string; source: string; site: string; creator: string; licence: string; attribution: string; where: string; status: string } {
  const host = (() => {
    try {
      return new URL(r.sourcePage).host;
    } catch {
      return "—";
    }
  })();
  const status =
    r.status === "approved"
      ? `${r.storage === "local" ? STATUS.verified : STATUS.provider}${r.license && !/cc0|public domain/i.test(r.license) ? ` · ${STATUS.attribution}` : ""} (reviewed ${(r.reviewedAt ?? r.retrievedAt).slice(0, 10)})`
      : r.status === "pending-review"
        ? `${STATUS.review} (not shown; AURA fallback until approved)`
        : `${STATUS.fallback} (candidate rejected${r.notes ? `: ${cell(r.notes)}` : ""})`;
  return {
    file: r.status === "approved" ? `\`${r.imageUrl}\` (${r.width}×${r.height})` : r.imageUrl ? md("candidate image", r.imageUrl) : "—",
    source: r.sourcePage ? md("source page", r.sourcePage) : "—",
    site: cell(host),
    creator: cell(r.creator ?? "unknown"),
    licence: cell([r.license, r.permission ? `permission: ${r.permission}` : ""].filter(Boolean).join("; ") || "not established"),
    attribution: cell(r.status === "approved" ? `${r.kind === "artist" ? "Photo" : "Artwork"}${r.creator ? `: ${r.creator}` : ""}${r.license ? ` · ${r.license}` : ""}` : "—"),
    where: r.status === "approved" ? (r.storage === "local" ? "Local" : "Provider-hosted") : "—",
    status,
  };
}

export const STATUS = {
  verified: "Verified and integrated",
  provider: "Provider-hosted and verified",
  attribution: "Requires attribution",
  review: "Licensing review required",
  fallback: "Not found — AURA fallback retained",
} as const;

export interface DocArtist {
  id: string;
  name: string;
  wikipediaTitle?: string;
}
export interface DocAlbum {
  id: string;
  title: string;
  artist: string;
  artistId: string;
  year: number;
}
export interface Unresolved {
  id: string;
  reason: string;
}

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n+/g, " ").trim();
const md = (label: string, url: string) => `[${cell(label)}](${url.replace(/\)/g, "%29").replace(/ /g, "_")})`;

const ARTIST_HEAD = [
  "| Artist | File / provider URL | Original source URL | Source site | Photographer / creator | Licence | Attribution | Local / provider-hosted | Verification status |",
  "|---|---|---|---|---|---|---|---|---|",
];
const ALBUM_HEAD = [
  "| Album | Artist | File / provider URL | Original source URL | Source site | Creator | Licence / terms | Attribution | Local / provider-hosted | Verification status |",
  "|---|---|---|---|---|---|---|---|---|---|",
];

export function artistRows(
  artists: DocArtist[],
  local: Record<string, LocalArtistImage & { author?: string; website?: string; attributionRequired?: boolean }>,
  unresolved: Unresolved[],
  pendingReason: string,
  approvals: Record<string, ArtworkApproval> = {},
): string[] {
  const why = new Map(unresolved.map((u) => [u.id, u.reason]));
  return artists.map((a) => {
    if (a.id === "aura-studio") {
      return `| ${a.name} | AURA artwork (generated) | — | AURA | AURA | AURA's own | — | — | ${STATUS.verified} (AURA's own project; no photograph needed) |`;
    }
    const ap = approvals[`artist:${a.id}`];
    if (ap) {
      const c = approvalCells(ap);
      return `| ${a.name} | ${c.file} | ${c.source} | ${c.site} | ${c.creator} | ${c.licence} | ${c.attribution} | ${c.where} | ${c.status} |`;
    }
    const l = local[a.id];
    if (l) {
      const status = l.attributionRequired === false ? STATUS.verified : `${STATUS.verified} · ${STATUS.attribution}`;
      return `| ${a.name} | \`${l.file}\` (${l.width}×${l.height}) | ${md("Commons file page", l.sourceUrl)} | ${cell(l.website ?? "Wikimedia Commons")} | ${cell(l.author ?? "—")} | ${l.licenseUrl ? md(l.license, l.licenseUrl) : cell(l.license)} | ${cell(l.attribution)} | Local | ${status} |`;
    }
    const reason = why.get(a.id);
    const status = reason && /licen[cs]e|rights|permission/i.test(reason) ? STATUS.review : STATUS.fallback;
    const article = a.wikipediaTitle ? md(`Wikipedia: ${a.wikipediaTitle}`, `https://en.wikipedia.org/wiki/${a.wikipediaTitle}`) : "—";
    return `| ${a.name} | — (\`/images/artists/${a.id}.jpg\` once sourced) | ${article} (candidate only, not inspected) | — | — | — | — | — | ${status}: ${cell(reason ?? pendingReason)} |`;
  });
}

export function albumRows(albums: DocAlbum[], pinned: Record<string, PinnedAlbumArtwork>, unresolved: Unresolved[], pendingReason: string, approvals: Record<string, ArtworkApproval> = {}): string[] {
  const why = new Map(unresolved.map((u) => [u.id, u.reason]));
  return albums.map((a) => {
    if (a.artistId === "aura-studio") {
      return `| ${cell(a.title)} | ${a.artist} | AURA artwork (generated) | — | AURA | AURA | AURA's own | — | Local (generated) | ${STATUS.verified} (AURA's own release) |`;
    }
    const ap = approvals[`album:${a.id}`];
    if (ap) {
      const c = approvalCells(ap);
      return `| ${cell(a.title)} | ${cell(a.artist)} | ${c.file} | ${c.source} | ${c.site} | ${c.creator} | ${c.licence} | ${c.attribution} | ${c.where} | ${c.status} |`;
    }
    const p = pinned[a.id];
    if (p?.origin === "manual") {
      const status = p.licenseCleared ? STATUS.verified : `${STATUS.review} (not shown; AURA fallback until cleared)`;
      return `| ${cell(a.title)} | ${cell(a.artist)} | \`${p.url}\` (${p.width}×${p.height}) | ${p.sourceUrl ? md("source page", p.sourceUrl) : "—"} | ${p.sourceUrl ? cell(new URL(p.sourceUrl).host) : "—"} | ${cell(p.creator ?? "—")} | ${cell(p.license ?? "not established")} | ${cell(p.creator ? `Artwork: ${p.creator}` : "—")} | Local | ${status} (retrieved ${p.verifiedAt.slice(0, 10)}) |`;
    }
    if (p) {
      return `| ${cell(a.title)} | ${cell(a.artist)} | ${md("600×600 cover", p.url)} | ${md("Apple Music album page", p.storeUrl)} | Apple Music | ${cell(p.copyright ?? `Label of “${p.collectionName}”`)} | Apple Media Services terms: shown from Apple's CDN with a link back, not rehosted | Artwork via Apple Music | Provider-hosted (Apple) | ${STATUS.provider} (collection ${p.collectionId}, ${p.verifiedAt.slice(0, 10)}) |`;
    }
    return `| ${cell(a.title)} | ${cell(a.artist)} | — (runtime Apple lookup) | — | Apple Music (candidate) | — | Apple Media Services terms (provider-hosted only) | — | Provider-hosted when found at runtime | ${STATUS.fallback}: ${cell(why.get(a.id) ?? pendingReason)} |`;
  });
}

export const artistTable = (rows: string[]) => [...ARTIST_HEAD, ...rows].join("\n");
export const albumTable = (rows: string[]) => [...ALBUM_HEAD, ...rows].join("\n");

/** Replace the text between `<!-- name:start -->` and `<!-- name:end -->`. */
export function replaceBlock(doc: string, name: string, body: string): string {
  const start = `<!-- ${name}:start -->`;
  const end = `<!-- ${name}:end -->`;
  const i = doc.indexOf(start);
  const j = doc.indexOf(end);
  if (i < 0 || j < 0 || j < i) throw new Error(`docs block "${name}" not found`);
  return `${doc.slice(0, i)}${start}\n${body}\n${doc.slice(j)}`;
}

/** The text between the markers, for consistency checks. */
export function readBlock(doc: string, name: string): string | null {
  const start = `<!-- ${name}:start -->`;
  const i = doc.indexOf(start);
  const j = doc.indexOf(`<!-- ${name}:end -->`);
  return i < 0 || j < 0 ? null : doc.slice(i + start.length, j).trim();
}
