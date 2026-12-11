/** Subset of the Audius REST API (api.audius.co/v1) that AURA reads. Field names as documented. */

export interface AudiusArtwork {
  "150x150"?: string;
  "480x480"?: string;
  "1000x1000"?: string;
  mirrors?: string[];
}

export interface AudiusUser {
  id: string;
  handle: string;
  name: string;
  bio?: string | null;
  location?: string | null;
  follower_count?: number;
  track_count?: number;
  is_verified?: boolean;
  is_deactivated?: boolean;
  profile_picture?: AudiusArtwork | null;
  cover_photo?: { "640x"?: string; "2000x"?: string } | null;
}

export interface AudiusTrack {
  id: string;
  title: string;
  duration: number;
  user: AudiusUser;
  artwork?: AudiusArtwork | null;
  genre?: string | null;
  mood?: string | null;
  release_date?: string | null;
  permalink?: string | null;
  play_count?: number;
  is_streamable?: boolean;
  is_delete?: boolean;
  is_available?: boolean;
  is_unlisted?: boolean;
  is_stream_gated?: boolean;
  stream_conditions?: unknown;
  access?: { stream?: boolean; download?: boolean } | null;
  /** Restricts streaming to specific API keys (allowlisted apps). */
  allowed_api_keys?: string[] | null;
}

export interface AudiusPlaylist {
  id: string;
  playlist_name: string;
  description?: string | null;
  is_album?: boolean;
  artwork?: AudiusArtwork | null;
  user: AudiusUser;
  track_count?: number;
  permalink?: string | null;
}

/** What AURA's /api/audius routes return to the browser (already normalised and safe to render). */
export interface RemoteTrackDTO {
  /** AURA track id: "audius:<audius id>". */
  id: string;
  providerId: string;
  title: string;
  artist: string;
  artistId: string;
  artistHandle: string;
  artworkUrl?: string;
  artworkLargeUrl?: string;
  /** Seconds, as reported by Audius. */
  duration: number;
  genre?: string;
  mood?: string;
  year?: number;
  permalink: string;
  playCount?: number;
  playable: boolean;
  unavailableReason?: UnavailableReason;
}

export type UnavailableReason = "deleted" | "gated" | "not-streamable" | "restricted" | "unavailable";

export interface RemoteArtistDTO {
  id: string;
  providerId: string;
  name: string;
  handle: string;
  bio?: string;
  location?: string;
  followers?: number;
  trackCount?: number;
  verified: boolean;
  pictureUrl?: string;
  coverUrl?: string;
  permalink: string;
}

export interface RemotePlaylistDTO {
  id: string;
  providerId: string;
  title: string;
  description?: string;
  isAlbum: boolean;
  artworkUrl?: string;
  owner: string;
  ownerId: string;
  trackCount?: number;
  permalink: string;
}

export interface Page<T> {
  items: T[];
  offset: number;
  limit: number;
  /** True when the provider returned a full page (there may be more). */
  hasMore: boolean;
}
