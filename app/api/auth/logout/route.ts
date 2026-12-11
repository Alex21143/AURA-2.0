import { sessionCookie } from "@/lib/server/auth";

/** POST /api/auth/logout → clears the session cookie on this device. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store", "Set-Cookie": sessionCookie(req, null) } });
}
