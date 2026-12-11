/**
 * Brave Search image API: general web image discovery (the supported alternative to Google
 * Images, whose Custom Search JSON API is closed to new customers). Optional and paid:
 * used only when BRAVE_SEARCH_API_KEY is set. Results carry no licence information, so every
 * candidate needs a visual check AND a permission decision; a search result is not permission.
 */
import type { Candidate } from "@/lib/artwork/types";
import { getJson, ProviderError, type ProviderContext } from "./http";
import { albumVerdict, artistVerdict } from "./matching";

interface Result {
  title?: string;
  url?: string; // page the image was found on
  source?: string;
  thumbnail?: { src?: string };
  properties?: { url?: string; width?: number; height?: number };
}

async function search(q: string, ctx: ProviderContext) {
  if (!ctx.braveKey) throw new ProviderError("brave", "BRAVE_SEARCH_API_KEY is not set");
  const data = await getJson<{ results?: Result[] }>("brave", ctx.fetch, `https://api.search.brave.com/res/v1/images/search?count=20&safesearch=strict&spellcheck=0&q=${encodeURIComponent(q)}`, { "X-Subscription-Token": ctx.braveKey });
  return (data?.results ?? []).filter((r) => r.properties?.url && r.url);
}

const NO_LICENCE = "web result: no licence information; permission must come from the rights holder";
const base = (r: Result, q: string) => ({ provider: "brave" as const, query: q, imageUrl: r.properties!.url!, thumbnailUrl: r.thumbnail?.src, sourcePage: r.url!, title: r.title, width: r.properties?.width, height: r.properties?.height });

export async function braveArtistCandidates(artist: { name: string; aliases?: string[] }, ctx: ProviderContext): Promise<Candidate[]> {
  const q = `${artist.name} official artist press photo`;
  return (await search(q, ctx)).map((r) => {
    const v = artistVerdict({ text: `${r.title ?? ""} ${r.source ?? ""}`, fileName: r.properties?.url?.split("/").pop(), width: r.properties?.width, height: r.properties?.height }, artist);
    return { ...base(r, q), ...v, reasons: [...v.reasons, NO_LICENCE] };
  });
}

export async function braveAlbumCandidates(album: { artist: string; title: string }, ctx: ProviderContext): Promise<Candidate[]> {
  const q = `${album.artist} ${album.title} original album cover`;
  return (await search(q, ctx)).map((r) => {
    const v = albumVerdict({ artist: album.artist, title: r.title ?? "", structured: false, width: r.properties?.width, height: r.properties?.height }, album);
    return { ...base(r, q), ...v, reasons: [...v.reasons, NO_LICENCE] };
  });
}
