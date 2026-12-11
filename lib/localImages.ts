import manifest from "@/data/artist-images.json";
import albumManifest from "@/data/album-artwork.json";

/**
 * Artist photos bundled with the app (public/images/artists), produced by
 * scripts/fetch-artist-images.ts from verified, freely licensed Wikimedia Commons files.
 * When present they are used instead of a runtime lookup: no third-party request, no hotlink.
 */
export interface LocalArtistImage {
  file: string; // e.g. /images/artists/sza.jpg
  width: number;
  height: number;
  attribution: string;
  sourceUrl: string; // Commons file page
  license: string;
  licenseUrl?: string;
  author?: string;
  attributionRequired?: boolean;
}

/**
 * Album covers pinned by scripts/fetch-album-artwork.ts: an exact Apple Music catalog match
 * (same artist, same release), provider-hosted on Apple's CDN. Never downloaded.
 */
export interface PinnedAlbumArtwork {
  /**
   * "apple" (default): pinned by scripts/fetch-album-artwork.ts, provider-hosted.
   * "manual": researched by hand (e.g. found via image search, verified at the original source)
   * and saved as public/images/albums/<album-id>.jpg. Shown only once `licenseCleared` is true.
   */
  origin?: "apple" | "manual";
  url: string; // https://is1-ssl.mzstatic.com/…/600x600bb.jpg, or /images/albums/<album-id>.jpg
  width: number;
  height: number;
  collectionId: number;
  collectionName: string;
  artistName: string;
  storeUrl: string; // Apple Music album page
  copyright?: string;
  verifiedAt: string;
  // manual entries
  sourceUrl?: string; // original source page (never an image-search result URL)
  creator?: string;
  license?: string; // licence or written permission, as recorded
  licenseCleared?: boolean;
  /**
   * Set when a person checked the cover by eye because Apple names the release differently from the
   * catalog (a featured-artist credit, a band-name variant, a "Various Artists" soundtrack, or an
   * edition whose artwork is identical to the original's). The fetch script never overwrites these.
   */
  visualMatch?: { note: string; checkedAt: string };
}

const artists = (manifest as { artists: Record<string, LocalArtistImage> }).artists ?? {};
const albums = (albumManifest as { albums: Record<string, PinnedAlbumArtwork> }).albums ?? {};

export const localArtistImage = (id: string): LocalArtistImage | undefined => artists[id];
export const localArtistCount = () => Object.keys(artists).length;
/** A pinned cover that may be shown: Apple pins always; manual covers only once cleared. */
export const pinnedAlbumArtwork = (id: string): PinnedAlbumArtwork | undefined => {
  const p = albums[id];
  return p && (p.origin !== "manual" || p.licenseCleared === true) ? p : undefined;
};
export const pinnedAlbumCount = () => Object.keys(albums).length;
