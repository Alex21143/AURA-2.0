/**
 * Where the browser gets AURA's music files: always AURA's own authenticated endpoint,
 * /media/<path inside your music folder> (app/media/[...path]/route.ts). That route streams from
 * ./music in development and from the PRIVATE Vercel Blob store in production. The browser never
 * sees a storage URL, so there is no public link to any song.
 *
 * Paths are the files' paths inside music/, exactly as imported (data/library.json), each segment
 * percent-encoded.
 */
export const MEDIA_PREFIX = "/media";

export const encodeMediaPath = (rel: string) => rel.split("/").map(encodeURIComponent).join("/");

export function mediaUrl(rel: string): string {
  return `${MEDIA_PREFIX}/${encodeMediaPath(rel)}`;
}
