import { itunesCountry, pickArtist, toReleases, type ItunesArtistResult, type ItunesCollection, type Release } from "@/lib/itunes";

const WEEK = 60 * 60 * 24 * 7;

async function call<T>(path: "search" | "lookup", params: Record<string, string>): Promise<T[]> {
  const url = new URL(`https://itunes.apple.com/${path}`);
  for (const [k, v] of Object.entries({ country: itunesCountry(), ...params })) url.searchParams.set(k, v);
  const res = await fetch(url, { next: { revalidate: WEEK }, signal: AbortSignal.timeout(8000), headers: { Accept: "application/json" } });
  if (res.status === 429) throw Object.assign(new Error("rate-limited"), { status: 429 });
  if (!res.ok) throw Object.assign(new Error("upstream"), { status: 502 });
  const data = (await res.json()) as { results?: T[] } | null;
  return Array.isArray(data?.results) ? data.results : [];
}

/**
 * An artist's discography from Apple Music: find the Apple artist with exactly this name, then look
 * up that artist's collections by id (two requests, cached for a week). Returns null when there is
 * no exact artist match — callers then show an empty state rather than guessing.
 */
export async function appleDiscography(artistName: string): Promise<{ appleArtistId: number; releases: Release[]; raw: ItunesCollection[] } | null> {
  const artists = await call<ItunesArtistResult>("search", { term: artistName, media: "music", entity: "musicArtist", limit: "10" });
  const artist = pickArtist(artists, artistName);
  if (!artist?.artistId) return null;
  const raw = await call<ItunesCollection>("lookup", { id: String(artist.artistId), entity: "album", limit: "200" });
  return { appleArtistId: artist.artistId, releases: toReleases(raw, artist.artistId), raw };
}
