import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { expectPlaying, stubPreviews } from "./helpers";

/**
 * v1.0 release checks: brand assets, AURA insignia rules, legal pages, accessibility (axe),
 * security headers / CSP, playback announcements, request budget and broken images.
 */

test.beforeEach(async ({ page }) => {
  await stubPreviews(page);
});

test("V1 brand: wordmark, mark, favicon, apple-touch and PWA icons are served", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "AURA" })).toBeVisible();
  await expect(page.locator("h1 [data-brand='wordmark']")).toBeVisible();
  // The old glowing-ring logo is gone; the AURA mark is used instead.
  await expect(page.locator("[data-brand='mark']").first()).toBeAttached();

  const hrefs = await page.$$eval("link[rel='icon'], link[rel='apple-touch-icon'], link[rel='manifest']", (els) =>
    els.map((e) => (e as HTMLLinkElement).getAttribute("href")!),
  );
  expect(hrefs.some((h) => h.startsWith("/apple-touch-icon") || h.includes("apple-touch-icon"))).toBe(true);
  for (const href of hrefs) expect((await request.get(href)).status(), href).toBe(200);

  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBe(true);
  for (const icon of manifest.icons) {
    const res = await request.get(icon.src);
    expect(res.status(), icon.src).toBe(200);
    expect(res.headers()["content-type"]).toContain("image/png");
  }
  const og = await page.locator("meta[property='og:image']").getAttribute("content");
  expect(og).toContain("opengraph-image");
  expect((await request.get(new URL(og!).pathname)).status()).toBe(200);
});

test("V2 insignia appears only on original AURA artwork, never on official covers", async ({ page }) => {
  // One album gets an "official" cover (a local image standing in for Apple artwork).
  await page.unroute("**/api/artwork/**");
  await page.route("**/api/artwork/**", (route) => {
    const url = route.request().url();
    if (url.includes("/albums") && url.includes("artist=lany"))
      return route.fulfill({
        json: {
          albums: {
            "lany-malibu-nights": {
              albumId: "lany-malibu-nights",
              albumArtworkUrl: "/icons/icon-512.png",
              source: "apple-music",
              attribution: "Artwork via Apple Music",
              fallbackArtwork: "generated",
            },
          },
        },
      });
    return route.fulfill({ json: url.includes("/albums") ? { albums: {} } : { found: false } });
  });
  await page.goto("/albums/lany-malibu-nights");
  await expect(page.locator("[data-art-state='real']").first()).toBeVisible({ timeout: 15_000 });
  expect(await page.locator("[data-art-state='real'] [data-brand='insignia']").count()).toBe(0);
  await page.goto("/albums");
  await expect(page.locator("[data-art-state='aura'] [data-brand='insignia']").first()).toBeAttached({ timeout: 15_000 });
  expect(await page.locator("[data-art-state='real'] [data-brand='insignia']").count()).toBe(0);
  expect(await page.locator("[data-art-state='loading'] [data-brand='insignia'], [data-art-state='fallback'] [data-brand='insignia']").count()).toBe(0);
});

for (const [path, heading] of [
  ["/about", "About & credits"],
  ["/privacy", "Privacy policy"],
  ["/terms", "Terms of use"],
] as const) {
  test(`V3 legal page ${path} renders with attribution and contact section`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Legal" })).toBeVisible();
    await expect(page.locator("main")).toContainText(/contact/i);
  });
}

test("V3b attributions name Apple Music and Wikimedia Commons", async ({ page }) => {
  await page.goto("/about");
  await expect(page.locator("main")).toContainText("Apple Music");
  await expect(page.locator("main")).toContainText("Wikimedia Commons");
  await expect(page.locator("main")).toContainText(/not affiliated/);
});

test("V4 accessibility: no serious or critical axe violations on key routes", async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const routes = ["/", "/search?q=love", "/explore", "/library", "/playlists/midnight-thoughts", "/albums", "/artists", "/settings", "/about", "/privacy"];
  const failures: string[] = [];
  for (const route of routes) {
    await page.goto(route);
    await page.waitForTimeout(2500); // let entrance fades (≤1.9s) settle before measuring contrast
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    for (const v of violations.filter((v) => v.impact === "serious" || v.impact === "critical"))
      failures.push(`${route}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target.join(" ")}`);
  }
  expect(failures).toEqual([]);
});

test("V5 security headers and no CSP violations while playing", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy|Refused to/.test(m.text())) violations.push(m.text());
  });
  const res = await page.goto("/playlists/start-here");
  const h = res!.headers();
  expect(h["content-security-policy"]).toContain("default-src 'self'");
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(h["x-powered-by"]).toBeUndefined();
  await page.getByTestId("play-all").click();
  await expectPlaying(page);
  await page.goto("/");
  await page.waitForTimeout(1500);
  expect(violations).toEqual([]);
});

test("V6 screen readers are told when a track starts and pauses", async ({ page }) => {
  await page.goto("/playlists/start-here");
  const live = page.getByTestId("playback-announcer");
  await expect(live).toHaveAttribute("aria-live", "polite");
  await page.getByTestId("play-all").click();
  await expectPlaying(page);
  await expect(live).toHaveText(/^Now playing .+ by GDee$/);
  // The collection's play button toggles to pause while it is playing (all viewports, incl. touch).
  await page.getByTestId("play-all").click();
  await expect(live).toHaveText("Paused");
  await page.getByTestId("play-all").click();
  await expect(live).toHaveText(/^Resumed /);
});

test("V7 request budget and no broken images on first load", async ({ page }) => {
  const api: string[] = [];
  const failed: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname.startsWith("/api/")) api.push(r.url());
  });
  page.on("requestfailed", (r) => failed.push(`${r.url()} ${r.failure()?.errorText}`));
  page.on("response", (r) => {
    if (r.status() >= 400 && !r.url().includes("favicon")) failed.push(`${r.status()} ${r.url()}`);
  });
  await page.goto("/");
  await page.evaluate(() => document.getElementById("dashboard")?.scrollIntoView());
  await page.waitForTimeout(4000);
  // Artwork lookups are lazy and batched per artist; previews resolve only on play.
  expect(api.filter((u) => u.includes("/api/preview")).length).toBe(0);
  expect(api.length).toBeLessThanOrEqual(30);
  expect(failed.filter((f) => !/ERR_ABORTED/.test(f))).toEqual([]);
  const broken = await page.$$eval("img", (imgs) =>
    imgs.filter((i) => i.complete && i.naturalWidth === 0 && i.getAttribute("src")).map((i) => i.getAttribute("src")),
  );
  expect(broken).toEqual([]);
});

test("V8 one audio element and one WebGL canvas across navigation", async ({ page }) => {
  await page.goto("/playlists/start-here");
  await page.getByTestId("play-all").click();
  await expectPlaying(page);
  const canvasMarker = await page.evaluate(() => {
    const c = document.querySelector("canvas");
    if (c) (c as HTMLCanvasElement & { __m?: number }).__m = 42;
    return !!c;
  });
  for (const path of ["/explore", "/albums", "/settings", "/about", "/"]) {
    // Client-side navigation through the App Router (no full reload).
    await page.evaluate((p) => (window as unknown as { next: { router: { push(p: string): void } } }).next.router.push(p), path);
    await page.waitForURL((u) => u.pathname === path);
    await page.waitForTimeout(400);
  }
  expect((await page.evaluate(() => window.__auraAudio?.paused)) ?? true).toBe(false);
  expect(await page.locator("audio").count()).toBeLessThanOrEqual(1);
  if (canvasMarker) {
    expect(await page.locator("canvas").count()).toBe(1);
    expect(await page.evaluate(() => (document.querySelector("canvas") as HTMLCanvasElement & { __m?: number }).__m)).toBe(42);
  }
});

test("V9 pausing right after playback starts never leaves a stale 'playing' status", async ({ page }) => {
  await page.goto("/playlists/start-here");
  const status = page.getByTestId("playback-status").first();
  await page.getByTestId("play-all").click();
  await expect(status).toHaveAttribute("data-status", "playing", { timeout: 15_000 });
  await page.getByTestId("play-all").click(); // immediately — inside the src-change window
  await expect.poll(() => page.evaluate(() => window.__auraAudio?.paused)).toBe(true);
  await expect(status).toHaveAttribute("data-status", "ready");
  await expect(page.getByTestId("playback-announcer")).toHaveText("Paused");
});
