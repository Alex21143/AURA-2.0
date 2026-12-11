import type { NextRequest } from "next/server";
import { checkAccess, mediaStore } from "@/lib/server/auth";
import { PRIVATE_HEADERS, libraryPath, serveBlob, serveLocal } from "@/lib/server/mediaStore";

/**
 * /media/<path inside your music folder>: the only way the browser gets your music.
 *
 * 1. Authorisation is checked here, on every request (lib/server/auth.ts). Deployment Protection,
 *    middleware or the page you came from are not relied on.
 * 2. The path is validated (no traversal, no hidden files, only audio/image types).
 * 3. The file is streamed from ./music (development) or the private Vercel Blob store
 *    (production), with full HTTP Range support (206 / 416 / HEAD) so seeking works.
 *
 * There is no public fallback: if private storage isn't reachable the request fails.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ path: string[] }> };

async function handle(req: NextRequest, ctx: Ctx): Promise<Response> {
  const access = checkAccess(req);
  if (!access.ok) return new Response(access.message, { status: access.status, headers: PRIVATE_HEADERS });
  const { path: segments } = await ctx.params;
  const rel = libraryPath(segments);
  if (!rel) return new Response("Not found", { status: 404, headers: PRIVATE_HEADERS });
  return mediaStore() === "blob" ? serveBlob(rel, req) : serveLocal(rel, req);
}

export const GET = handle;
export const HEAD = handle;
