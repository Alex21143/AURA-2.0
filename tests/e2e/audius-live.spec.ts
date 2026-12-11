import { expect, test } from "@playwright/test";

/**
 * REAL Audius integration (no mocks). Skipped unless LIVE_AUDIUS=1, because it needs network access
 * to api.audius.co from the AURA server and the browser. Run it against a deployment, e.g.
 *
 *   LIVE_AUDIUS=1 E2E_BASE_URL=https://<preview-url> npx playwright test tests/e2e/audius-live.spec.ts --project=desktop
 *
 * Whether it passed is only known from an actual run — nothing here is assumed.
 */
test.skip(process.env.LIVE_AUDIUS !== "1", "Live Audius test: set LIVE_AUDIUS=1 (needs network access to Audius)");
test.describe.configure({ mode: "serial" });

test("L-A1 trending returns real tracks with real durations", async ({ request }) => {
  const res = await request.get("/api/audius/shelf/trending?limit=10");
  expect(res.status(), await res.text()).toBe(200);
  const body = await res.json();
  expect(body.items.length).toBeGreaterThan(0);
  for (const t of body.items) {
    expect(t.id).toMatch(/^audius:/);
    expect(t.duration).toBeGreaterThan(0);
    expect(t.permalink).toMatch(/^https:\/\/audius\.co\//);
  }
});

test("L-A2 search for tracks, artists and playlists", async ({ request }) => {
  for (const type of ["tracks", "users", "playlists"]) {
    const res = await request.get(`/api/audius/search?type=${type}&q=lofi&limit=5`);
    expect(res.status(), `${type}: ${await res.text()}`).toBe(200);
    expect((await res.json()).items.length).toBeGreaterThan(0);
  }
});

test("L-A3 a public track streams in full in the browser (beyond 30 s, real duration)", async ({ page, request }) => {
  test.setTimeout(120_000);
  const body = await (await request.get("/api/audius/shelf/trending?limit=20")).json();
  const t = (body.items as Array<{ id: string; providerId: string; duration: number; playable: boolean; title: string }>).find((x) => x.playable && x.duration > 90);
  test.skip(!t, "No playable trending track longer than 90 s right now");
  const redirect = await request.get(`/api/audius/stream/${t!.providerId}`, { maxRedirects: 0 });
  expect(redirect.status()).toBe(302);
  expect(redirect.headers()["location"]).toMatch(/^https:\/\/api\.audius\.co\/v1\/tracks\/.+\/stream/);
  await page.goto("/");
  const result = await page.evaluate(async ({ id, expected }) => {
    const a = new Audio(`/api/audius/stream/${id}`);
    a.muted = true;
    await new Promise<void>((resolve, reject) => {
      a.addEventListener("loadedmetadata", () => resolve(), { once: true });
      a.addEventListener("error", () => reject(new Error(`media error ${a.error?.code}`)), { once: true });
      setTimeout(() => reject(new Error("timeout loading metadata")), 30_000);
    });
    const duration = a.duration;
    a.currentTime = 45;
    await a.play();
    await new Promise((r) => setTimeout(r, 2500));
    const t = a.currentTime;
    a.pause();
    return { duration, t, expected };
  }, { id: t!.providerId, expected: t!.duration });
  console.log("live stream", t!.title, result);
  expect(result.duration).toBeGreaterThan(60);
  expect(Math.abs(result.duration - result.expected)).toBeLessThan(Math.max(10, result.expected * 0.1));
  expect(result.t).toBeGreaterThan(45);
});

test("L-A4 a gated track (if one is found) is refused with 403, not streamed", async ({ request }) => {
  const body = await (await request.get("/api/audius/search?type=tracks&q=premium&limit=50")).json();
  const gated = (body.items as Array<{ providerId: string; playable: boolean; unavailableReason?: string }>).find((x) => !x.playable && x.unavailableReason === "gated");
  test.skip(!gated, "No gated track in these results right now");
  const res = await request.get(`/api/audius/stream/${gated!.providerId}`, { maxRedirects: 0 });
  expect(res.status()).toBe(403);
});
