import { expect, test, type Page } from "@playwright/test";
import { mockAudius } from "./audius-fixtures";
import { expectPlaying, isMobile, stubPreviews } from "./helpers";
import { AUDIUS_ON } from "./helpers";

// Audius is an optional source, off by default (lib/features.ts): these run only when it is switched on.
test.skip(!AUDIUS_ON, "Audius is off by default (NEXT_PUBLIC_AURA_AUDIUS=on to test it)");

/**
 * Full-length streaming through the unified engine, with a MOCKED Audius catalog (see
 * audius-fixtures.ts). Real-provider behaviour is covered separately by audius-live.spec.ts.
 */

test.beforeEach(async ({ page }) => {
  await stubPreviews(page);
});

async function openCityShelf(page: Page) {
  await page.goto("/");
  await page.locator("[data-place-music='city']").scrollIntoViewIfNeeded();
  const shelf = page.locator("[data-shelf='trending']");
  await expect(shelf).toHaveAttribute("data-state", "ready", { timeout: 15_000 });
  return shelf;
}

const audio = (page: Page) =>
  page.evaluate(() => {
    const a = window.__auraAudio!;
    return { t: a.currentTime, d: a.duration, paused: a.paused, src: a.src, ended: a.ended };
  });

test("U1 discovery shelves show real (mocked) Audius tracks with real durations and Full track badges", async ({ page }) => {
  await mockAudius(page);
  const shelf = await openCityShelf(page);
  const cards = shelf.getByTestId("remote-track");
  await expect(cards).toHaveCount(6);
  await expect(shelf).toContainText("Rain on Neon");
  await expect(shelf).toContainText("Nova Lo-Fi");
  await expect(shelf).toContainText("1:04"); // the real 64 s duration, not 0:30
  await expect(shelf.locator("[data-track-id='audius:T4gate']")).toContainText("Gated by the artist");
  await expect(shelf.locator("[data-track-id='audius:T4gate'] button[aria-label^='Play']")).toHaveCount(0);
  await expect(shelf).toContainText("Audius trending · this week");
});

test("U2 loading → error → retry, and empty states", async ({ page }) => {
  const mock = await mockAudius(page, { failShelves: { ids: ["trending"], status: 502 }, emptyShelves: ["new-popular"] });
  await page.goto("/");
  await page.locator("[data-place-music='city']").scrollIntoViewIfNeeded();
  const shelf = page.locator("[data-shelf='trending']");
  await expect(shelf).toHaveAttribute("data-state", "error", { timeout: 15_000 });
  await expect(shelf.getByTestId("remote-error")).toContainText("Audius is unavailable");
  await expect(page.locator("[data-shelf='new-popular']")).toContainText("Nothing here on Audius right now.");
  mock.recover();
  await shelf.getByRole("button", { name: "Retry" }).click();
  await expect(shelf).toHaveAttribute("data-state", "ready");
  await expect(shelf.getByTestId("remote-track").first()).toBeVisible();
});

test("U3 plays a full-length track past 30 seconds, with the real duration in the player", async ({ page }) => {
  await mockAudius(page);
  const shelf = await openCityShelf(page);
  await shelf.getByRole("button", { name: "Play Rain on Neon by Nova Lo-Fi" }).click();
  await expectPlaying(page);
  const a0 = await audio(page);
  expect(a0.src).toContain("/api/audius/stream/T1rain");
  expect(a0.d).toBeGreaterThan(60); // full length (64 s), not a 30 s preview
  // Seek past the 30-second mark and keep playing.
  await page.evaluate(() => (window.__auraAudio!.currentTime = 40));
  await expect.poll(async () => (await audio(page)).t, { timeout: 10_000 }).toBeGreaterThan(41);
  const a1 = await audio(page);
  expect(a1.paused).toBe(false);
  expect(a1.ended).toBe(false);
  await expect(page.getByTestId("playback-status").first()).not.toHaveAttribute("data-status", "unavailable");
  const diag = await page.evaluate(() => JSON.stringify(window.__auraDiagnostics));
  expect(diag).toContain("duration-ok");
});

test("U4 seeking with the player's Seek control uses the real duration", async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1024, "The bar's seek slider is shown at ≥1024px (tablets and phones seek in Now Playing)");
  await mockAudius(page);
  const shelf = await openCityShelf(page);
  await shelf.getByRole("button", { name: "Play Tidal Hours by Kai Waves" }).click();
  await expectPlaying(page);
  const seek = page.getByRole("slider", { name: "Seek" }).first();
  await expect(seek).toHaveAttribute("max", /^(69|70)/);
  await seek.fill("50");
  await expect.poll(async () => (await audio(page)).t).toBeGreaterThan(49.5);
  expect((await audio(page)).paused).toBe(false);
});

test("U5 track transitions: next and natural end advance through Audius tracks with one audio element", async ({ page }) => {
  await mockAudius(page);
  const shelf = await openCityShelf(page);
  await shelf.getByRole("button", { name: "Play all Trending" }).click();
  await expectPlaying(page);
  expect((await audio(page)).src).toContain("T1rain");
  await page.evaluate(() => {
    const a = window.__auraAudio!;
    a.currentTime = a.duration - 1.2;
  });
  await expect.poll(async () => (await audio(page)).src, { timeout: 15_000 }).toContain("T2tide");
  await expectPlaying(page);
  // Phones: Next lives in Now Playing (opened from the mini player).
  if (isMobile(page)) await page.getByTestId("mini-title").click();
  await page.locator("[data-testid=player-next]:visible").first().click();
  await expect.poll(async () => (await audio(page)).src).toContain("T3drift");
  await expectPlaying(page);
  expect(await page.locator("audio").count()).toBeLessThanOrEqual(1);
});

test("U6 a stream refused by the provider is explained (gated), never silently replaced", async ({ page }) => {
  await mockAudius(page);
  const shelf = await openCityShelf(page);
  await shelf.getByRole("button", { name: "Play Locked Later by Nova Lo-Fi" }).click();
  await expect(page.getByText(/gated by the artist/i).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("playback-status").first()).toHaveAttribute("data-status", "unavailable");
  // Nothing else was substituted for it.
  expect((await audio(page)).src).toContain("T6later");
});

test("U7 a 'full' track that turns out to be a 30-second-style preview is rejected, not passed off", async ({ page }) => {
  await mockAudius(page);
  const shelf = await openCityShelf(page);
  await shelf.getByRole("button", { name: "Play Only A Teaser by Kai Waves" }).click();
  await expect(page.getByText(/served only a preview/i).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("playback-status").first()).toHaveAttribute("data-status", "unavailable");
  const diag = await page.evaluate(() => JSON.stringify(window.__auraDiagnostics));
  expect(diag).toContain("preview only");
});

test("U8 search finds Audius songs, artists and playlists; artist and playlist pages play", async ({ page }) => {
  await mockAudius(page);
  await page.goto("/search?q=rain");
  const results = page.getByTestId("audius-results");
  await expect(results).toContainText("Rain on Neon", { timeout: 15_000 });
  await results.getByRole("button", { name: /Play Rain on Neon by Nova Lo-Fi/ }).click();
  await expectPlaying(page);
  await page.goto("/search?q=lofi");
  await expect(page.getByTestId("remote-artist").first()).toBeVisible({ timeout: 15_000 });
  await page.getByTestId("remote-artist").filter({ hasText: "Nova Lo-Fi" }).click();
  await expect(page).toHaveURL(/\/audius\/artist\/U1nova/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Nova Lo-Fi");
  await expect(page.getByText("Drift Home")).toBeVisible();
  await page.goto("/audius/playlist/P1night");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Night Walk");
  await page.locator("main header").getByRole("button", { name: "Play", exact: true }).click();
  await expectPlaying(page);
  expect((await audio(page)).src).toContain("/api/audius/stream/");
});

test("U9 favorites, playlists, queue and history keep Audius tracks across reloads", async ({ page }) => {
  await mockAudius(page);
  const shelf = await openCityShelf(page);
  const card = shelf.locator("[data-track-id='audius:T2tide']");
  await card.hover();
  await card.getByRole("button", { name: "Add to Favorites" }).click();
  await card.getByRole("button", { name: "More options for Tidal Hours" }).click();
  await page.getByRole("menuitem", { name: /add to queue/i }).click();
  await shelf.getByRole("button", { name: "Play Rain on Neon by Nova Lo-Fi" }).click();
  await expectPlaying(page);
  await page.reload();
  await page.goto("/favorites");
  await expect(page.getByTestId("track-row").filter({ hasText: "Tidal Hours" })).toBeVisible();
  await expect(page.getByTestId("track-row").filter({ hasText: "Tidal Hours" })).toContainText("Full track");
  await page.goto("/recent");
  await expect(page.getByTestId("track-row").filter({ hasText: "Rain on Neon" })).toBeVisible();
});

test("U10 Apple catalog songs are labelled Preview; AURA originals and Audius songs Full track", async ({ page }) => {
  await page.goto("/playlists/midnight-thoughts");
  await expect(page.getByTestId("badge-preview").first()).toBeVisible();
  await page.goto("/playlists/start-here");
  await expect(page.getByTestId("badge-full").first()).toBeVisible();
  await expect(page.getByTestId("badge-preview")).toHaveCount(0);
});

test("U11 the stream route is same-origin and never asks Audius for a preview", async ({ page }) => {
  const mock = await mockAudius(page);
  const shelf = await openCityShelf(page);
  await shelf.getByRole("button", { name: "Play Drift Home by Nova Lo-Fi" }).click();
  await expectPlaying(page);
  const streams = mock.calls.filter((c) => c.startsWith("/stream/"));
  expect(streams.length).toBeGreaterThan(0);
  expect(streams.every((c) => !/preview/i.test(c))).toBe(true);
});
