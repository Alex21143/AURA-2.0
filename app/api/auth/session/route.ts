import { authConfig, isSignedIn } from "@/lib/server/auth";

/** GET /api/auth/session → { required, configured, signedIn }. Says nothing secret. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const cfg = authConfig();
  return Response.json(
    { required: cfg.required, configured: cfg.configured, signedIn: cfg.required ? isSignedIn(req) : true },
    { headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } },
  );
}
