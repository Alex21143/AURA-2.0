/**
 * LIVE Apple Music preview verification — no stubs.
 * Skipped unless LIVE_APPLE=1, because it needs outbound access to itunes.apple.com and Apple's
 * audio CDN. Run it against a local build or a deployment:
 *   LIVE_APPLE=1 npm run test:e2e -- --project=desktop tests/e2e/live.spec.ts
 *   LIVE_APPLE=1 E2E_BASE_URL=https://your-app.vercel.app npm run test:e2e -- --project=desktop tests/e2e/live.spec.ts
 * A song without an Apple preview is reported as unavailable — never treated as a pass.
 */
import { expect, test } from "@playwright/test";

const LIVE = process.env.LIVE_APPLE === "1";
const SAMPLE = [
  { title: "Hero", artist: "Mariah Carey", album: "Music Box" },
  { title: "Breakeven", artist: "The Script", album: "The Script" },
  { title: "ILYSB", artist: "LANY", album: "LANY" },
  { title: "Pagsamo", artist: "Arthur Nery", album: "Pagsamo - Single" },
  { title: "Get You", artist: "Daniel Caesar", album: "Freudian" },
];

test.describe("live Apple previews", () => {
  test.skip(!LIVE, "set LIVE_APPLE=1 to run against the real iTunes Search API");

  test("preview API resolves real, playable audio for sample songs", async ({ request }) => {
    const results: string[] = [];
    let playable = 0;
    for (const s of SAMPLE) {
      const res = await request.get(`/api/preview?${new URLSearchParams(s)}`);
      expect(res.status(), `${s.title}: API status`).toBe(200);
      const body = await res.json();
      if (!body.previewUrl) {
        results.push(`${s.title}: UNAVAILABLE (no Apple preview)`);
        continue;
      }
      const audio = await request.get(body.previewUrl, { headers: { Range: "bytes=0-2047" } });
      expect([200, 206], `${s.title}: preview HTTP`).toContain(audio.status());
      expect(audio.headers()["content-type"] ?? "", `${s.title}: content type`).toMatch(/audio|octet-stream|mp4/);
      playable++;
      results.push(`${s.title}: OK ${body.previewUrl.slice(0, 60)}…`);
    }
    console.log(results.join("\n"));
    expect(playable, "at least one sample song should have a live preview").toBeGreaterThan(0);
  });

  test("a real preview plays in the app (decodes, advances, unmuted)", async ({ page }) => {
    await page.goto("/search?q=breakeven");
    await page.getByTestId("search-input").press("Enter");
    await expect.poll(() => page.evaluate(() => !window.__auraAudio?.paused), { timeout: 20_000 }).toBe(true);
    const t0 = await page.evaluate(() => window.__auraAudio!.currentTime);
    await page.waitForTimeout(2000);
    const s = await page.evaluate(() => ({ t: window.__auraAudio!.currentTime, src: window.__auraAudio!.src, muted: window.__auraAudio!.muted }));
    expect(s.src).toMatch(/^https:\/\/.*apple\.com\//);
    expect(s.t).toBeGreaterThan(t0);
    expect(s.muted).toBe(false);
    await expect(page.getByTestId("playback-status").first()).toHaveAttribute("data-status", "playing");
  });
});
