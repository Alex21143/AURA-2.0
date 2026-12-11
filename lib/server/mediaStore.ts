import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { BlobError, get } from "@vercel/blob";
import { parseContentRange, parseRange, rangeHeader, resolveRange, sliceStream, type RangeSpec } from "./range";

/**
 * The two places /media can read your music from (lib/server/auth.ts `mediaStore()` decides which):
 *
 *   local  ./music on this machine (development, or `npm start` on your own computer)
 *   blob   a PRIVATE Vercel Blob store, read on the server with BLOB_READ_WRITE_TOKEN (or Vercel
 *          OIDC + BLOB_STORE_ID). Files live at music/<path inside your music folder>.
 *
 * Both stream: nothing is read into memory beyond the chunk being sent, and both honour HTTP Range
 * so the player can seek anywhere in a song. Responses are marked private and never stored by
 * shared caches.
 */

export const TYPES: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".mp4": "audio/mp4",
  ".aac": "audio/aac",
  ".flac": "audio/flac",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".oga": "audio/ogg",
  ".opus": "audio/ogg",
  ".webm": "audio/webm",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

/** Headers on every media response: private to this listener, never kept by the CDN or a proxy. */
export const PRIVATE_HEADERS: Record<string, string> = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
};

/**
 * Turns the URL's path segments into a safe path inside the music library, or null.
 * Rejects empty, "." and ".." segments, slashes/backslashes/NUL inside a segment, hidden files
 * (except the importer's .covers folder) and file types AURA doesn't serve.
 */
export function libraryPath(segments: string[]): string | null {
  if (!segments.length) return null;
  const parts: string[] = [];
  for (const raw of segments) {
    let seg: string;
    try {
      seg = decodeURIComponent(raw);
    } catch {
      return null;
    }
    if (!seg || seg === "." || seg === ".." || /[\\/\0]/.test(seg)) return null;
    if (seg.startsWith(".") && !(seg === ".covers" && parts.length === 0)) return null;
    parts.push(seg);
  }
  const rel = parts.join("/");
  return TYPES[path.extname(rel).toLowerCase()] ? rel : null;
}

const typeOf = (rel: string) => TYPES[path.extname(rel).toLowerCase()] ?? "application/octet-stream";

const notFound = () => new Response("Not found", { status: 404, headers: PRIVATE_HEADERS });
const unsatisfiable = (size: number) => new Response(null, { status: 416, headers: { ...PRIVATE_HEADERS, "Content-Range": `bytes */${size}` } });

function respond(method: string, body: ReadableStream<Uint8Array> | null, status: 200 | 206, headers: Record<string, string>) {
  if (method === "HEAD") {
    void body?.cancel().catch(() => {});
    return new Response(null, { status, headers });
  }
  return new Response(body, { status, headers });
}

// ── Local folder ─────────────────────────────────────────────────────────────

export async function serveLocal(rel: string, req: Request): Promise<Response> {
  // A fixed folder (./music next to the app), so the build's file tracing stays scoped to it.
  const root = path.join(process.cwd(), "music");
  const abs = path.resolve(root, rel);
  if (!abs.startsWith(root + path.sep)) return notFound();
  let stat: fs.Stats;
  try {
    stat = await fs.promises.stat(abs);
  } catch {
    return notFound();
  }
  if (!stat.isFile()) return notFound();
  const size = stat.size;
  const base = { ...PRIVATE_HEADERS, "Content-Type": typeOf(rel), "Accept-Ranges": "bytes" };
  const open = (start?: number, end?: number) =>
    req.method === "HEAD" ? null : (Readable.toWeb(fs.createReadStream(abs, start === undefined ? undefined : { start, end })) as ReadableStream<Uint8Array>);

  const spec = parseRange(req.headers.get("range"));
  if (spec.kind === "none") return respond(req.method, open(), 200, { ...base, "Content-Length": String(size) });
  const r = resolveRange(spec, size);
  if (r === "unsatisfiable") return unsatisfiable(size);
  return respond(req.method, open(r.start, r.end), 206, { ...base, "Content-Range": `bytes ${r.start}-${r.end}/${size}`, "Content-Length": String(r.end - r.start + 1) });
}

// ── Private Vercel Blob ─────────────────────────────────────────────────────

/**
 * What to pass to the SDK's get(): the pathname, percent-encoded segment by segment (the SDK puts
 * it into the URL as-is, so spaces, accents, "#" or "?" in file names must be encoded first).
 * With VERCEL_BLOB_API_URL set (the SDK's own override for local Blob emulators) the full URL is
 * built on that origin instead; that is how the tests exercise this code against a fake store.
 */
export function blobTarget(rel: string): string {
  const encoded = ["music", ...rel.split("/")].map(encodeURIComponent).join("/");
  const emulator = (process.env.VERCEL_BLOB_API_URL ?? "").trim().replace(/\/+$/, "");
  return emulator ? `${emulator}/${encoded}` : encoded;
}

function blobStatus(e: unknown): number | null {
  const m = e instanceof BlobError ? /Failed to fetch blob: (\d{3})/.exec(e.message) : null;
  return m ? Number(m[1]) : null;
}

/** Total size of a blob, from a 1-byte range read (no download). null if it doesn't exist. */
async function blobSize(target: string, signal: AbortSignal): Promise<number | null> {
  const res = await get(target, { access: "private", headers: { Range: "bytes=0-0" }, abortSignal: signal });
  if (!res || res.statusCode !== 200) return null;
  void res.stream.cancel().catch(() => {});
  const cr = parseContentRange(res.headers.get("content-range"));
  return cr?.total ?? res.blob.size;
}

/**
 * Open-ended ranges (`bytes=N-`, what <audio> sends) are answered with at most this many bytes; the
 * browser then asks for the next piece by itself. This keeps each serverless invocation short
 * instead of holding a function open while the browser slowly buffers a whole song.
 */
export const BLOB_CHUNK = 4 * 1024 * 1024;

export async function serveBlob(rel: string, req: Request): Promise<Response> {
  const target = blobTarget(rel);
  let spec: RangeSpec = parseRange(req.headers.get("range"));
  if (spec.kind === "from" && spec.end === undefined) spec = { kind: "from", start: spec.start, end: spec.start + BLOB_CHUNK - 1 };
  // HEAD only needs the size and type: ask the store for one byte rather than the whole file.
  const upstreamRange = spec.kind !== "none" ? rangeHeader(spec) : req.method === "HEAD" ? "bytes=0-0" : undefined;
  let res: Awaited<ReturnType<typeof get>>;
  try {
    res = await get(target, { access: "private", abortSignal: req.signal, ...(upstreamRange ? { headers: { Range: upstreamRange } } : {}) });
  } catch (e) {
    const status = blobStatus(e);
    if (status === 416) {
      // The range lies outside the file: report the real size, as RFC 9110 asks.
      const size = await blobSize(target, req.signal).catch(() => null);
      return size === null ? notFound() : unsatisfiable(size);
    }
    if (status === 403 || status === 401) {
      console.error(`[media] private Blob refused the read (${status}): check BLOB_READ_WRITE_TOKEN / the store connection`);
      return new Response("Music storage refused the request", { status: 502, headers: PRIVATE_HEADERS });
    }
    if ((e as Error)?.name === "AbortError") return new Response(null, { status: 499, headers: PRIVATE_HEADERS });
    console.error(`[media] private Blob read failed: ${(e as Error)?.message ?? e}`);
    return new Response("Music storage unavailable", { status: 502, headers: PRIVATE_HEADERS });
  }
  if (!res || res.statusCode !== 200) return notFound();

  const type = typeOf(rel);
  const base = { ...PRIVATE_HEADERS, "Content-Type": type, "Accept-Ranges": "bytes", ...(res.blob.etag ? { ETag: res.blob.etag } : {}) };
  const cr = parseContentRange(res.headers.get("content-range"));
  const upstreamLength = Number(res.headers.get("content-length") ?? NaN);

  if (cr && cr.start !== undefined && cr.end !== undefined && cr.total !== undefined) {
    // The store answered with a partial (206) response.
    if (spec.kind === "none") {
      // Only HEAD gets here (it asked for byte 0): report the whole file.
      return respond(req.method, res.stream, 200, { ...base, "Content-Length": String(cr.total) });
    }
    return respond(req.method, res.stream, 206, { ...base, "Content-Range": `bytes ${cr.start}-${cr.end}/${cr.total}`, "Content-Length": String(cr.end - cr.start + 1) });
  }

  // The store sent the whole file.
  const size = Number.isFinite(upstreamLength) ? upstreamLength : res.blob.size;
  if (spec.kind === "none") return respond(req.method, res.stream, 200, { ...base, "Content-Length": String(size) });
  // It ignored our Range header: cut the requested bytes out of the stream as it passes.
  const r = resolveRange(spec, size);
  if (r === "unsatisfiable") {
    void res.stream.cancel().catch(() => {});
    return unsatisfiable(size);
  }
  return respond(req.method, sliceStream(res.stream, r.start, r.end), 206, { ...base, "Content-Range": `bytes ${r.start}-${r.end}/${size}`, "Content-Length": String(r.end - r.start + 1) });
}
