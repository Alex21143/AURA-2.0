export type Genre =
  | "R&B"
  | "Contemporary R&B"
  | "Alternative R&B"
  | "Soul"
  | "Pop"
  | "Pop Rock"
  | "Soft Rock"
  | "Ballad"
  | "Acoustic"
  | "OPM"
  | "Ambient"
  // Remote providers (Audius) use their own open genre vocabulary.
  | (string & {});

export interface ArtistRecord {
  id: string;
  name: string;
  genres: string[];
  hue: number;
  blurb: string;
}

/**
 * Where a track's audio comes from.
 * - "preview": a 30-second preview resolved at runtime from the iTunes Search API
 *   (legitimate, licensed previews served by Apple's CDN).
 * - "file": a royalty-free file shipped with the app (or a user-provided URL).
 */
export type AudioSource =
  | { kind: "preview" }
  | { kind: "file"; url: string }
  /** A full-length, publicly streamable Audius track (streamed from Audius, never proxied or stored). */
  | { kind: "audius"; id: string };

/** Which service a track's audio comes from. */
export type Provider = "aura" | "apple-preview" | "audius";

export interface Track {
  id: string;
  title: string;
  artistIds: string[];
  /** Display string, e.g. "Mariah Carey & Boyz II Men". */
  artist: string;
  album: string;
  albumId: string;
  year: number;
  /** Album-version duration in seconds (approximate for catalogued commercial tracks). */
  duration: number;
  genres: Genre[];
  source: AudioSource;
  /** Set for tracks that come from a remote catalog (Audius) rather than AURA's bundled catalog. */
  remote?: {
    provider: "audius";
    artworkUrl?: string;
    artworkLargeUrl?: string;
    /** Public page on the provider, for attribution. */
    permalink: string;
    artistHandle?: string;
    mood?: string;
    playCount?: number;
    /** Set when the provider says the track can't be streamed (deleted, gated, restricted…). */
    unavailable?: "deleted" | "gated" | "not-streamable" | "restricted" | "unavailable";
  };
}

export interface Album {
  id: string;
  title: string;
  artistId: string;
  artist: string;
  year: number;
  trackIds: string[];
  hue: number;
}

export interface Artist extends ArtistRecord {
  trackIds: string[];
  albumIds: string[];
}

export interface CuratedPlaylist {
  id: string;
  title: string;
  tagline: string;
  description: string;
  /** Three colors used for the generated cover artwork. */
  palette: [string, string, string];
  trackIds: string[];
}

export interface UserPlaylist {
  id: string;
  title: string;
  description: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
}

export type RepeatMode = "off" | "all" | "one";

export interface PlayContext {
  type: "playlist" | "album" | "artist" | "search" | "favorites" | "recent" | "queue" | "explore" | "track";
  id?: string;
  label: string;
  href?: string;
}
