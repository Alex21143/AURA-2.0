/**
 * Openverse (WordPress.org): search across openly licensed images with licence metadata.
 * Free; anonymous use is rate-limited. Licence data comes from the original platform and
 * must still be checked on the source page before approval.
 */
import type { Candidate } from "@/lib/artwork/types";
import { getJson, USER_AGENT, type ProviderContext } from "./http";
import { albumVerdict, artistVerdict } from "./matching";

interface Result {
  title?: string;
  url: string;
  thumbnail?: string;
  foreign_landing_url?: string;
  creator?: string;
  license?: string;
  license_version?: string;
  license_url?: string;
  width?: number;
  height?: number;
  tags?: Array<{ name: string }>;
}

const licenceName = (r: Result) => (!r.license ? undefined : r.license === "cc0" ? "CC0" : r.license === "pdm" ? "Public Domain Mark" : `CC ${r.license.toUpperCase()} ${r.license_version ?? ""}`.trim());

async function search(q: string, ctx: ProviderContext) {
  const data = await getJson<{ results?: Result[] }>("openverse", ctx.fetch, `https://api.openverse.org/v1/images/?page_size=20&q=${encodeURIComponent(q)}`, { "User-Agent": ctx.userAgent ?? USER_AGENT });
  return data?.results ?? [];
}

const toCandidate = (r: Result, q: string) => ({ provider: "openverse" as const, query: q, imageUrl: r.url, thumbnailUrl: r.thumbnail ?? r.url, sourcePage: r.foreign_landing_url ?? r.url, title: r.title, creator: r.creator, license: licenceName(r), licenseUrl: r.license_url, width: r.width, height: r.height });

export async function openverseArtistCandidates(artist: { name: string; aliases?: string[] }, ctx: ProviderContext): Promise<Candidate[]> {
  const q = artist.name;
  return (await search(q, ctx)).map((r) => {
    const v = artistVerdict({ text: `${r.title ?? ""} ${(r.tags ?? []).map((t) => t.name).join(" ")}`, fileName: r.url.split("/").pop(), width: r.width, height: r.height }, artist);
    return { ...toCandidate(r, q), ...v, reasons: [...v.reasons, "check the licence on the source page"] };
  });
}

export async function openverseAlbumCandidates(album: { artist: string; title: string }, ctx: ProviderContext): Promise<Candidate[]> {
  const q = `${album.artist} ${album.title} album cover`;
  return (await search(q, ctx)).map((r) => {
    const text = `${r.title ?? ""} ${(r.tags ?? []).map((t) => t.name).join(" ")}`;
    return { ...toCandidate(r, q), ...albumVerdict({ artist: text, title: text, structured: false, width: r.width, height: r.height }, album) };
  });
}
