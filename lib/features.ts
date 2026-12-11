/**
 * Optional external sources. All are OFF by default: AURA plays only your own music files
 * (data/library.json). Turn one on only if you have the rights and want it.
 *
 *   NEXT_PUBLIC_AURA_AUDIUS=on   Audius search, shelves and Spotify→Audius import
 *   NEXT_PUBLIC_AURA_YOUTUBE=on  the optional YouTube player (lib/playback.ts)
 *   NEXT_PUBLIC_AURA_APPLE_DISCOGRAPHY=on   Apple Music discography lists on artist pages
 */
export const AUDIUS_ENABLED = process.env.NEXT_PUBLIC_AURA_AUDIUS === "on";
export const APPLE_DISCOGRAPHY_ENABLED = process.env.NEXT_PUBLIC_AURA_APPLE_DISCOGRAPHY === "on";
