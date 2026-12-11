import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { audioState, currentTitle, expectPlaying, isMobile, stubPreviews } from "./helpers";

const cover = readFileSync(path.join(__dirname, "../fixtures/cover.png"));
const portrait = readFileSync(path.join(__dirname, "../fixtures/portrait.jpg"));

test.beforeEach(async ({ page }) => {
  await stubPreviews(page);
  // Apple's CDN and Wikimedia's upload server, intercepted (no network). Real hostnames are used so the
  // requests also pass the production Content-Security-Policy (img-src *.mzstatic.com upload.wikimedia.org).
  await page.route(/^https:\/\/(is1-ssl\.mzstatic\.com|upload\.wikimedia\.org)\/aura-test\//, (route) => {
    const url = route.request().url();
    if (url.includes("missing")) return route.fulfill({ status: 404, body: "" });
    return route.fulfill({ status: 200, body: url.includes("portrait") ? portrait : cover, contentType: url.includes("portrait") ? "image/jpeg" : "image/png", headers: { "Access-Control-Allow-Origin": "*" } });
  });
});

test("L — official album artwork renders with credit", async ({ page }) => {
  // Pinned Apple covers (data/album-artwork.json) load from Apple's CDN, served here from a fixture.
  await page.route(/^https:\/\/is1-ssl\.mzstatic\.com\/image\/thumb\//, (route) => route.fulfill({ status: 200, body: cover, contentType: "image/png", headers: { "Access-Control-Allow-Origin": "*" } }));
  // The runtime lookup finds nothing for Arthur Nery's "Singles" (songs with no known album).
  await page.route("**/api/artwork/albums?artist=arthur-nery", (route) => route.fulfill({ json: { albums: { "arthur-nery-singles": null } } }));
  await page.goto("/albums/lany-malibu-nights");
  const header = page.locator("header [data-album-art='lany-malibu-nights'] [data-art-state]").first();
  await expect(header).toHaveAttribute("data-art-state", "real");
  await expect(page.getByTestId("image-credit")).toContainText("Artwork via Apple Music");
  await page.goto("/artists/lany");
  await expect(page.locator("[data-album-art='lany-malibu-nights'] [data-art-state]").first()).toHaveAttribute("data-art-state", "real");
  // No official cover → AURA's original lo-fi illustration (never a fake cover).
  await page.goto("/artists/arthur-nery");
  await expect(page.locator("[data-album-art='arthur-nery-letters-never-sent'] [data-art-state]").first()).toHaveAttribute("data-art-state", "real");
  await expect(page.locator("[data-album-art='arthur-nery-singles'] [data-art-state]").first()).toHaveAttribute("data-art-state", "aura");
});

test("M — licensed artist photo renders with attribution and licence", async ({ page }) => {
  await page.route("**/api/artwork/artist?artist=sza", (route) =>
    route.fulfill({
      json: {
        artistId: "sza", artistPortraitUrl: "https://upload.wikimedia.org/aura-test/portrait/640px-SZA.jpg", source: "wikimedia-commons",
        attribution: "Photo: Test Photographer · CC BY 2.0", attributionUrl: "https://commons.wikimedia.org/wiki/File:SZA.jpg",
        license: "CC BY 2.0", licenseUrl: "https://creativecommons.org/licenses/by/2.0", fallbackArtwork: "generated",
      },
    }),
  );
  await page.goto("/artists/sza");
  await expect(page.locator("header [data-artist-photo='sza'] [data-art-state]").first()).toHaveAttribute("data-art-state", "real");
  const credit = page.getByTestId("image-credit");
  await expect(credit).toContainText("Photo: Test Photographer");
  await expect(credit.getByRole("link", { name: "CC BY 2.0" })).toHaveAttribute("href", /creativecommons/);
});

test("N — broken or missing images fall back to AURA lo-fi artwork", async ({ page }) => {
  // SOS has a pinned Apple cover (data/album-artwork.json); make Apple's CDN fail for it.
  await page.route(/^https:\/\/is1-ssl\.mzstatic\.com\/image\/thumb\/Music122\/v4\/bd\/3b\/a9\//, (route) => route.fulfill({ status: 404, body: "" }));
  await page.goto("/albums/sza-sos");
  await expect(page.locator("header [data-album-art='sza-sos'] [data-art-state]").first()).toHaveAttribute("data-art-state", "aura");
  await page.goto("/artists/giveon"); // artist endpoint stubbed: nothing found
  await expect(page.locator("header [data-artist-photo='giveon'] [data-art-state]").first()).toHaveAttribute("data-art-state", "aura");
  await expect(page.getByTestId("image-credit")).toHaveCount(0);
});

test("O — lo-fi world renders and playlists change the environment", async ({ page }) => {
  await page.goto("/");
  const world = page.locator("[data-world]");
  await expect(world).toHaveAttribute("data-world", "3d");
  await expect(world.locator("canvas")).toHaveCount(1);
  await page.goto("/playlists/midnight-thoughts");
  await expect(world).toHaveAttribute("data-env", "midnight-thoughts");
  await page.getByTestId("play-all").click();
  if (isMobile(page)) await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Home", exact: true }).click();
  else await page.locator("aside[aria-label='Primary']").getByRole("link", { name: "Home", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  // Playing from a playlist keeps its atmosphere while browsing elsewhere.
  await expect(world).toHaveAttribute("data-env", "midnight-thoughts");
  await expect(world.locator("canvas")).toHaveCount(1); // the same canvas survives navigation
});

test("P — selecting an album keeps playback going through the cinematic transition", async ({ page }) => {
  await page.goto("/playlists/start-here");
  await page.getByTestId("play-all").click();
  await expectPlaying(page);
  await page.evaluate(() => ((window.__auraAudio as HTMLAudioElement & { __m?: number }).__m = 7));
  if (isMobile(page)) {
    await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Library", exact: true }).click();
    await page.locator("main").getByRole("link", { name: /^Albums/ }).first().click();
  } else {
    await page.locator("aside[aria-label='Primary']").getByRole("link", { name: "Albums", exact: true }).click();
  }
  await expect(page).toHaveURL(/\/albums$/);
  await page.getByRole("link", { name: "Daydream by Mariah Carey" }).click();
  await expect(page).toHaveURL(/\/albums\/mariah-carey-daydream/);
  await expect(page.getByTestId("collection-title")).toHaveText("Daydream");
  await expect(page.getByTestId("track-row").first()).toBeVisible();
  const s = await audioState(page);
  expect(s.paused).toBe(false);
  expect(await page.evaluate(() => (window.__auraAudio as HTMLAudioElement & { __m?: number }).__m)).toBe(7);
  expect(await currentTitle(page)).toBe("Alice");
});

test("Q — mobile player stays above the nav and is never covered by the 3D scene", async ({ page }) => {
  test.skip(!isMobile(page), "mobile only");
  await page.goto("/playlists/start-here");
  await page.getByTestId("play-all").click();
  await expectPlaying(page);
  const mini = page.locator("section[aria-label='Mini player']");
  const nav = page.getByRole("navigation", { name: "Primary" });
  const m = (await mini.boundingBox())!;
  const n = (await nav.boundingBox())!;
  expect(m.y + m.height).toBeLessThanOrEqual(n.y + 1);
  const hit = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest("section[aria-label='Mini player']"), [m.x + m.width / 2, m.y + m.height / 2]);
  expect(hit).toBe(true);
});

test("R — reduced motion uses the illustrated fallback", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await stubPreviews(page);
  await page.goto("/");
  await expect(page.locator("[data-world]")).toHaveAttribute("data-world", "fallback");
  await expect(page.locator("[data-world] canvas")).toHaveCount(0);
  await ctx.close();
});
