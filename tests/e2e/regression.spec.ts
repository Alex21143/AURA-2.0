/**
 * Phase 4 functionality audit — one test per item of the regression checklist (#1–#30).
 * Each test drives the real UI (no store pokes) so it proves the control actually works.
 */
import { expect, test, type Page } from "@playwright/test";
import { audioState, currentTitle, expectPlaying, isMobile, navigate, stubPreviews } from "./helpers";

test.beforeEach(async ({ page }) => stubPreviews(page));

async function playOriginals(page: Page) {
  await page.goto("/playlists/start-here");
  await page.getByTestId("play-all").click();
  await expectPlaying(page);
}
async function openNowPlaying(page: Page) {
  if (isMobile(page)) await page.getByRole("button", { name: /^Open Now Playing/ }).click();
  else await page.getByRole("button", { name: "Expand player" }).first().click();
  const np = page.getByRole("dialog", { name: "Now Playing" });
  await expect(np).toBeVisible();
  return np;
}

test("#1 search songs", async ({ page }) => {
  await page.goto("/search");
  await page.getByTestId("search-input").fill("someone like");
  await page.getByRole("tab", { name: /Songs/ }).click();
  await expect(page.getByTestId("track-row").filter({ hasText: "Someone Like You" })).toBeVisible();
});

test("#2 search artists", async ({ page }) => {
  await page.goto("/search?q=arthur");
  await page.getByRole("tab", { name: /Artists/ }).click();
  await page.getByRole("link", { name: "Arthur Nery" }).click();
  await expect(page).toHaveURL(/\/artists\/arthur-nery/);
});

test("#3 search albums", async ({ page }) => {
  await page.goto("/search?q=butterfly");
  await page.getByRole("tab", { name: /Albums/ }).click();
  await page.getByRole("link", { name: "Butterfly by Mariah Carey" }).click();
  await expect(page.getByTestId("collection-title")).toHaveText("Butterfly");
});

test("#4 search playlists", async ({ page }) => {
  await page.goto("/search?q=heartbreak season");
  await page.getByRole("tab", { name: /Playlists/ }).click();
  await page.getByRole("link", { name: /Heartbreak Season/ }).first().click();
  await expect(page).toHaveURL(/\/playlists\/heartbreak-season/);
});

test("#5 search suggestions (header combobox)", async ({ page }) => {
  test.skip(isMobile(page), "header search is desktop/tablet; mobile uses the Search tab (covered by #1–#4)");
  await page.goto("/library");
  const box = page.getByRole("combobox", { name: /Search songs/ });
  await box.fill("malibu");
  const list = page.getByRole("listbox", { name: "Search suggestions" });
  await expect(list.getByRole("option").first()).toBeVisible();
  await expect(list).toContainText("Malibu Nights");
});

test("#6 keyboard navigation in suggestions (arrows, Enter, Escape)", async ({ page }) => {
  test.skip(isMobile(page), "physical keyboard scenario");
  await page.goto("/library");
  const box = page.getByRole("combobox", { name: /Search songs/ });
  await box.fill("lany");
  await expect(page.getByRole("listbox", { name: "Search suggestions" })).toBeVisible();
  await box.press("ArrowDown");
  await expect(box).toHaveAttribute("aria-activedescendant", /.+/);
  await box.press("Escape");
  await expect(page.getByRole("listbox", { name: "Search suggestions" })).toBeHidden();
  await box.press("ArrowDown");
  await expect(page.getByRole("listbox", { name: "Search suggestions" })).toBeVisible();
  await expect(box).toHaveAttribute("aria-activedescendant", /.+/);
  const activeId = await box.getAttribute("aria-activedescendant");
  const option = page.locator(`[id="${activeId}"]`);
  const isSong = (await option.textContent())?.includes("Play");
  await box.press("Enter");
  // Enter plays a highlighted song, or opens any other result.
  if (isSong) await expectPlaying(page);
  else await expect(page).toHaveURL(/\/artists\/|\/albums\/|\/playlists\//);
});

test("#7 #8 #9 playlist create, edit, delete", async ({ page }) => {
  await page.goto("/playlists");
  await page.getByTestId("create-playlist").click();
  await page.getByPlaceholder("Playlist name").fill("Audit List");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByTestId("collection-title")).toHaveText("Audit List");
  await page.getByTestId("rename-playlist").click();
  await page.getByRole("dialog").getByRole("textbox").first().fill("Audit List 2");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("collection-title")).toHaveText("Audit List 2");
  await page.getByRole("button", { name: "Delete playlist" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/playlists$/);
  await expect(page.getByText("Audit List 2")).toHaveCount(0);
});

test("#10 add and remove songs (track menu + in-playlist search)", async ({ page }) => {
  await page.goto("/playlists");
  await page.getByTestId("create-playlist").click();
  await page.getByPlaceholder("Playlist name").fill("Mix");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByTestId("add-songs-input").fill("alice");
  await page.getByRole("button", { name: "Add Alice to Mix" }).click();
  await page.goto("/playlists/start-here");
  await page.getByTestId("track-row").filter({ hasText: "Like I Can" }).getByTestId("track-menu").click();
  await page.getByRole("menuitem", { name: "Add to playlist…" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Mix/ }).click();
  await page.getByRole("link", { name: "View" }).click();
  await expect(page.getByTestId("track-row")).toHaveCount(2);
  await page.getByTestId("track-row").first().getByTestId("track-menu").click();
  await page.getByRole("menuitem", { name: "Remove from this playlist" }).click();
  await expect(page.getByTestId("track-row")).toHaveCount(1);
});

test("#11 favorites (add, list, remove)", async ({ page }) => {
  await page.goto("/playlists/start-here");
  const row = page.getByTestId("track-row").filter({ hasText: "Alice" });
  await row.hover().catch(() => undefined);
  await row.getByRole("button", { name: "Add to Favorites" }).click();
  await page.goto("/favorites");
  const fav = page.getByTestId("track-row").filter({ hasText: "Alice" });
  await expect(fav).toBeVisible();
  await fav.hover().catch(() => undefined);
  await fav.getByRole("button", { name: "Remove from Favorites" }).click();
  await expect(page.getByText("No favorites yet")).toBeVisible();
});

test("#12 recently played", async ({ page }) => {
  await playOriginals(page);
  await page.goto("/recent");
  await expect(page.getByTestId("track-row").filter({ hasText: "Alice" })).toBeVisible();
  await page.getByRole("button", { name: "Clear history" }).click();
  await expect(page.getByText("No listening history")).toBeVisible();
});

test("#13 queue additions (add to queue + play next)", async ({ page }) => {
  await playOriginals(page);
  await page.goto("/albums/mariah-carey-daydream");
  await page.getByTestId("track-row").filter({ hasText: "Fantasy" }).getByTestId("track-menu").click();
  await page.getByRole("menuitem", { name: "Play next" }).click();
  await page.goto("/queue");
  await expect(page.getByTestId("queue-item").first()).toContainText("Fantasy");
  await expect(page.getByTestId("queue-item")).toHaveCount(4);
});

test("#14 queue reordering", async ({ page }) => {
  await playOriginals(page);
  await page.goto("/queue");
  const items = page.getByTestId("queue-item");
  await expect(items.first()).toContainText("Wag Na");
  await page.getByRole("button", { name: "Move down" }).first().click();
  await expect(items.first()).toContainText("Plorera");
  await expect(items.nth(1)).toContainText("Wag Na");
});

test("#15 shuffle", async ({ page }) => {
  await playOriginals(page);
  const np = await openNowPlaying(page);
  await np.getByRole("button", { name: "Enable shuffle" }).click();
  await expect(np.getByRole("button", { name: "Disable shuffle" })).toHaveAttribute("aria-pressed", "true");
  await expect(np.getByTestId("now-playing-title")).toHaveText("Alice"); // current track stays
});

test("#16 repeat (one replays the same song at its end)", async ({ page }) => {
  await playOriginals(page);
  const np = await openNowPlaying(page);
  const repeat = np.locator("[data-repeat]");
  await repeat.click();
  await repeat.click();
  await expect(repeat).toHaveAttribute("data-repeat", "one");
  const d = await page.evaluate(() => window.__auraAudio!.duration);
  await page.evaluate((t) => (window.__auraAudio!.currentTime = t), d - 1);
  await expect.poll(async () => (await audioState(page)).time, { timeout: 10_000 }).toBeLessThan(5);
  await expect(np.getByTestId("now-playing-title")).toHaveText("Alice");
});

test("#17 play / pause", async ({ page }) => {
  await playOriginals(page);
  const toggle = page.getByTestId("player-toggle").filter({ visible: true }).first();
  await toggle.click();
  await expect.poll(async () => (await audioState(page)).paused).toBe(true);
  await toggle.click();
  await expectPlaying(page);
});

test("#18 previous / next", async ({ page }) => {
  await playOriginals(page);
  const np = await openNowPlaying(page);
  await np.getByTestId("player-next").click();
  await expect(np.getByTestId("now-playing-title")).toHaveText("Wag Na");
  await np.getByRole("button", { name: "Previous" }).click();
  await expect(np.getByTestId("now-playing-title")).toHaveText("Alice");
});

test("#19 seeking", async ({ page }) => {
  await playOriginals(page);
  const np = await openNowPlaying(page);
  await np.getByRole("slider", { name: "Seek" }).fill("30");
  await expect.poll(async () => (await audioState(page)).time).toBeGreaterThan(29);
  await expectPlaying(page);
});

test("#20 #21 volume and mute/unmute", async ({ page }) => {
  await playOriginals(page);
  const np = await openNowPlaying(page);
  await np.getByRole("slider", { name: "Volume" }).fill("0.5");
  await expect.poll(async () => (await audioState(page)).volume).toBeCloseTo(0.5, 2);
  await np.getByRole("button", { name: "Mute" }).click();
  await expect.poll(async () => (await audioState(page)).muted).toBe(true);
  await np.getByRole("button", { name: "Unmute" }).click();
  await expect.poll(async () => (await audioState(page)).muted).toBe(false);
});

test("#22 persistent playback across navigation", async ({ page }) => {
  await playOriginals(page);
  const t0 = (await audioState(page)).time;
  for (const stop of ["Search", "Explore", "Library", "Home"] as const) await navigate(page, stop);
  const s = await audioState(page);
  expect(s.paused).toBe(false);
  expect(s.count).toBe(1);
  expect(s.time).toBeGreaterThan(t0);
});

test("#23 Media Session metadata", async ({ page }) => {
  await playOriginals(page);
  await expect.poll(() => page.evaluate(() => navigator.mediaSession.metadata?.title)).toBe("Alice");
  expect(await page.evaluate(() => navigator.mediaSession.playbackState)).toBe("playing");
});

test("#24 mobile mini-player", async ({ page }) => {
  test.skip(!isMobile(page), "mobile only");
  await playOriginals(page);
  await expect(page.getByTestId("mini-title")).toHaveText("Alice");
  await page.locator("section[aria-label='Mini player']").getByTestId("player-toggle").click();
  await expect.poll(async () => (await audioState(page)).paused).toBe(true);
});

test("#25 expanded Now Playing (open, controls, close)", async ({ page }) => {
  await playOriginals(page);
  const np = await openNowPlaying(page);
  await expect(np.getByTestId("now-playing-title")).toHaveText("Alice");
  await expect(np.locator("[data-art-state]").first()).toHaveAttribute("data-art-state", /aura|real/);
  await np.getByRole("button", { name: "Close Now Playing" }).click();
  await expect(np).toBeHidden();
  expect(await currentTitle(page)).toBe("Alice");
});

test("#26 PWA installability (manifest, icons, service worker)", async ({ page, request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ name: expect.stringContaining("AURA"), display: "standalone", start_url: "/" });
  for (const icon of manifest.icons) expect((await request.get(icon.src)).status()).toBe(200);
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBe(true);
  await page.goto("/");
  await expect(page.locator("link[rel='manifest']")).toHaveCount(1);
  await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())), { timeout: 15_000 }).toBe(true);
});

test("#27 offline fallback page", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload(); // now controlled by the service worker
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15_000 }).toBe(true);
  await context.setOffline(true);
  await page.goto("/explore?offline-test=1").catch(() => undefined);
  await expect(page.getByText("You're offline.")).toBeVisible();
  await context.setOffline(false);
});

test("#28 3D environment renders", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("[data-world]")).toHaveAttribute("data-world", "3d");
  await expect.poll(() => page.evaluate(() => (window as Window & { __auraWorldFrames?: number }).__auraWorldFrames ?? 0)).toBeGreaterThan(3);
});

test("#29 playlist environment transitions (same canvas)", async ({ page }) => {
  await page.goto("/playlists/soft-hours");
  const world = page.locator("[data-world]");
  await expect(world).toHaveAttribute("data-env", "soft-hours");
  const canvas = await world.locator("canvas").elementHandle();
  if (isMobile(page)) {
    await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Library", exact: true }).click();
    await page.locator("main").getByRole("link", { name: /^Playlists/ }).first().click();
  } else await page.locator("aside[aria-label='Primary']").getByRole("link", { name: "Playlists", exact: true }).click();
  await expect(page).toHaveURL(/\/playlists$/);
  await page.getByRole("link", { name: /Midnight Thoughts/ }).first().click();
  await expect(world).toHaveAttribute("data-env", "midnight-thoughts");
  expect(await world.locator("canvas").evaluate((c, prev) => c === prev, canvas)).toBe(true);
});

test("#30 reduced-motion fallback", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await stubPreviews(page);
  await page.goto("/");
  await expect(page.locator("[data-world]")).toHaveAttribute("data-world", "fallback");
  await expect(page.locator("section[aria-label='Welcome to AURA']")).toHaveClass(/h-\[100dvh\]/);
  await ctx.close();
});
