import audiusMatches from "@/data/audius-matches.json";
import sources from "@/data/playback-sources.json";
import type { Track } from "@/lib/types";

/**
 * How a track can actually be played — decided from its *audio source*, never from catalog
 * metadata. Catalog duration (album version) is not proof that a full-length stream exists.
 *
 * Resolution order (first that applies):
 *   1. AURA Originals          bundled files                                 → full
 *   2. Audius tracks           searched/saved from Audius, streamed in full  → full
 *   3. Catalog song with a verified Audius source (data/audius-matches.json) → full
 *   4. Catalog song with a verified official YouTube upload, ONLY when the optional YouTube
 *      player is switched on (NEXT_PUBLIC_AURA_YOUTUBE=on)                     → full
 *   5. Apple's 30-second preview, ONLY if the listener allows previews        → preview (labelled)
 *   6. otherwise                                                              → unavailable
 *
 * Metadata and artwork (Apple, Commons…) stay independent of the playback provider. New providers
 * are added here and in lib/preview.ts → resolveSource; the player and its store don't change.
 */
export type PlaybackProvider = "aura" | "audius" | "youtube" | "apple-preview";

export interface YouTubeSource {
  provider: "youtube";
  videoId: string;
  title: string;
  channel: string;
  match: "official-video" | "official-audio" | "topic";
  durationSec: number;
  verifiedAt: string;
}

export interface AudiusMatch {
  audiusId: string;
  title: string;
  artist: string;
  handle: string;
  durationSec: number;
  isrc?: string;
  matchedBy: "isrc" | "verified-artist";
  verifiedAt: string;
}

export type Playback =
  | { kind: "full"; provider: "aura"; duration: number }
  | { kind: "full"; provider: "audius"; duration: number; audiusId: string }
  | { kind: "full"; provider: "youtube"; duration: number; youtube: YouTubeSource }
  | { kind: "preview"; provider: "apple-preview"; duration: number }
  | { kind: "unavailable"; provider: PlaybackProvider | "none"; duration: 0; reason: string };

/** Apple's previews are 30 seconds (sometimes a little less); the engine shows the real length once loaded. */
export const PREVIEW_SECONDS = 30;

/** Optional, and off unless the deployment turns it on: YouTube's official embedded player. */
export const YOUTUBE_ENABLED = process.env.NEXT_PUBLIC_AURA_YOUTUBE === "on";

const YT = (sources as { tracks: Record<string, YouTubeSource> }).tracks;
const AUDIUS = (audiusMatches as { matches: Record<string, AudiusMatch> }).matches;
const NOT_ON_AUDIUS = (audiusMatches as { notOnAudius: Record<string, string> }).notOnAudius;

export const youtubeSourceFor = (trackId: string): YouTubeSource | undefined => (YOUTUBE_ENABLED ? YT[trackId] : undefined);
export const audiusMatchFor = (trackId: string): AudiusMatch | undefined => AUDIUS[trackId];
export const notOnAudiusReason = (trackId: string): string | undefined => NOT_ON_AUDIUS[trackId];

/** Session-level failures (an embed refused, error 101/150): that source is not used again this session. */
const failedYouTube = new Set<string>();
export const markYouTubeFailed = (trackId: string) => failedYouTube.add(trackId);
export const youtubeFailed = (trackId: string) => failedYouTube.has(trackId);

/**
 * Whether the listener allows 30-second previews for songs that have no full-length source.
 * Mirrors the "Previews" setting (store/settings.ts keeps it in sync); on by default, always labelled.
 */
let previewsAllowed = true;
export const setPreviewsAllowed = (v: boolean) => {
  previewsAllowed = v;
};
export const arePreviewsAllowed = () => previewsAllowed;

export const NOT_FULL_REASON = "Not available in full on AURA";

export function playbackFor(track: Track): Playback {
  const s = track.source;
  if (s.kind === "file") return { kind: "full", provider: "aura", duration: track.duration };
  if (s.kind === "audius")
    return track.remote?.unavailable
      ? { kind: "unavailable", provider: "audius", duration: 0, reason: track.remote.unavailable === "gated" ? "Gated by the artist on Audius" : "Removed from Audius" }
      : { kind: "full", provider: "audius", duration: track.duration, audiusId: s.id };
  const au = AUDIUS[track.id];
  if (au) return { kind: "full", provider: "audius", duration: au.durationSec, audiusId: au.audiusId };
  const yt = YOUTUBE_ENABLED ? YT[track.id] : undefined;
  if (yt && !failedYouTube.has(track.id)) return { kind: "full", provider: "youtube", duration: yt.durationSec, youtube: yt };
  if (previewsAllowed) return { kind: "preview", provider: "apple-preview", duration: PREVIEW_SECONDS };
  return { kind: "unavailable", provider: "none", duration: 0, reason: NOT_FULL_REASON };
}

/** The length a listener will actually get: the full source's length, the preview's, or nothing. */
export const playableDuration = (track: Track) => playbackFor(track).duration;
