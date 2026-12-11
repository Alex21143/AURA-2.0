import { NextResponse } from "next/server";
import { audiusStatus } from "@/lib/audius/server";

const ERR: Record<number, string> = { 400: "Invalid request", 404: "Not found on Audius", 429: "Audius rate limit — try again shortly", 502: "Audius is unavailable", 504: "Audius timed out" };

/** JSON success with CDN caching (browser revalidates, edge keeps it `sMaxAge` seconds). */
export const ok = (body: unknown, sMaxAge = 300) =>
  NextResponse.json(body, { headers: { "Cache-Control": `public, max-age=0, s-maxage=${sMaxAge}, stale-while-revalidate=${sMaxAge * 4}` } });

/** Failures are never cached so the next request retries. */
export function fail(err: unknown) {
  const status = audiusStatus(err);
  return NextResponse.json({ error: ERR[status] }, { status, headers: { "Cache-Control": "no-store" } });
}

export const bad = (msg = "Invalid request") => NextResponse.json({ error: msg }, { status: 400, headers: { "Cache-Control": "no-store" } });
