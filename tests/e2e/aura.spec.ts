import { expect, test, type Page } from "@playwright/test";
import { audioState, currentTitle, expectPlaying, isMobile, navigate, stubPreviews } from "./helpers";

test.beforeEach(async ({ page }) => {
  await stubPreviews(page);
});

const noReloadFlag = (page: Page) => page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload === true);

async function openNowPlaying(page: Page) {
  if (isMobile(page)) await page.getByRole("button", { name: /^Open Now Playing/ }).click();
  else await page.getByRole("button", { name: "Expand player" }).first().click();
  await expect(page.getByRole("dialog", { name: "Now Playing" })).toBeVisible();
}

test("A — playback persists across client-side navigation", async ({ page }) => {
  await page.goto("/playlists/start-here");
  await page.getByTestId("play-all").click();
  await expectPlaying(page);
  expect(await currentTitle(page)).toBe("Alice");

  // A remounted element or a full page reload would lose these markers.
  await page.evaluate(() => {
    (window.__auraAudio as HTMLAudioElement & { __testMarker?: string }).__testMarker = "same-element";
    (window as unknown as { __noReload: boolean }).__noReload = true;
  });
  const before = (await audioState(page)).time;

  await navigate(page, "Search");
  await expect(page).toHaveURL(/\/search/);
  expect((await audioState(page)).paused).toBe(false);

  await page.getByRole("link", { name: /Midnight Thoughts/ }).first().click();
  await expect(page).toHaveURL(/\/playlists\/midnight-thoughts/);
  expect((await audioState(page)).paused).toBe(false);

  await navigate(page, "Favorites");
  await expect(page).toHaveURL(/\/favorites/);

  await navigate(page, "Home");
  await expect(page).toHaveURL(/\/$/);

  const state = await audioState(page);
  expect(state.count).toBe(1);
  expect(state.marker).toBe("same-element");
  expect(state.paused).toBe(false);
  expect(state.time).toBeGreaterThan(before); // never restarted
  expect(await noReloadFlag(page)).toBe(true);
  expect(await currentTitle(page)).toBe("Alice");
});

test("B — search finds artists, albums and plays the right track", async ({ page }) => {
  await page.goto("/search");
  const input = page.getByTestId("search-input");
  await input.fill("Mariah Carey");
  await expect(page.getByTestId("top-result")).toContainText("Mariah Carey");
  await expect(page.getByTestId("top-result")).toContainText("Artist");
  await expect(page.getByRole("button", { name: /Play Hero by Mariah Carey/ }).first()).toBeVisible();

  await input.fill("LANY");
  await expect(page.getByTestId("top-result")).toContainText("LANY");
  await page.getByRole("tab", { name: /Albums/ }).click();
  await page.getByRole("link", { name: /Malibu Nights by LANY/ }).click();
  await expect(page).toHaveURL(/\/albums\/lany-malibu-nights/);
  await expect(page.getByTestId("collection-title")).toHaveText("Malibu Nights");

  await page.getByRole("button", { name: "Play Thru These Tears by LANY" }).first().click();
  await expectPlaying(page);
  expect(await currentTitle(page)).toBe("Thru These Tears");
  expect(decodeURIComponent((await audioState(page)).src)).toContain("/media/Lany/LANY - Thru These Tears.mp3");
});

test("B2 — keyboard: Enter plays the highlighted result, Escape clears", async ({ page }) => {
  await page.goto("/search");
  const input = page.getByTestId("search-input");
  await input.fill("like i can");
  await input.press("Enter");
  await expectPlaying(page);
  expect(await currentTitle(page)).toBe("Like I Can");
  await input.press("Escape");
  await expect(input).toHaveValue("");
  await input.fill("qqqzzzxx");
  await expect(page.getByText(/No results for/)).toBeVisible();
});

test("C — queued track plays next", async ({ page }) => {
  await page.goto("/search?q=alice");
  await page.getByTestId("search-input").press("Enter");
  await expectPlaying(page);
  expect(await currentTitle(page)).toBe("Alice");

  await page.goto("/playlists/start-here");
  const row = page.getByTestId("track-row").filter({ hasText: "Like I Can" });
  await row.getByTestId("track-menu").click();
  await page.getByRole("menuitem", { name: "Add to queue" }).click();

  if (isMobile(page)) {
    await openNowPlaying(page);
    await page.getByRole("dialog", { name: "Now Playing" }).getByTestId("player-next").click();
    await expect(page.getByTestId("now-playing-title")).toHaveText("Like I Can");
  } else {
    await page.getByTestId("player-next").first().click();
    await expect.poll(() => currentTitle(page)).toBe("Like I Can");
  }
  await expectPlaying(page);
});

test("C2 — queue management: play next, remove, clear", async ({ page }) => {
  await page.goto("/playlists/start-here");
  await page.getByTestId("play-all").click();
  await expectPlaying(page);
  await page.goto("/queue");
  await expect(page.getByTestId("queue-item")).toHaveCount(3);
  await page.getByRole("button", { name: "Remove Wag Na from queue" }).click();
  await expect(page.getByTestId("queue-item")).toHaveCount(2);
  await page.getByTestId("queue-clear").click();
  await expect(page.getByText("Nothing queued after this song.")).toBeVisible();
});

test("D — favorites persist after reload", async ({ page }) => {
  await page.goto("/playlists/start-here");
  const row = page.getByTestId("track-row").filter({ hasText: "Wag Na" });
  await row.hover().catch(() => undefined);
  await row.getByRole("button", { name: "Add to Favorites" }).click();
  await navigate(page, "Favorites");
  await expect(page.getByTestId("track-row").filter({ hasText: "Wag Na" })).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("track-row").filter({ hasText: "Wag Na" })).toBeVisible();
});

test("E — create, edit and persist a playlist", async ({ page }) => {
  await page.goto("/playlists");
  await page.getByTestId("create-playlist").click();
  await page.getByPlaceholder("Playlist name").fill("Night Drive");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page).toHaveURL(/\/playlists\/my-/);
  await expect(page.getByTestId("collection-title")).toHaveText("Night Drive");

  const add = page.getByTestId("add-songs-input");
  for (const [q, title] of [["alice", "Alice"], ["wag na", "Wag Na"], ["pagsamo", "Pagsamo"]]) {
    await add.fill(q);
    await page.getByRole("button", { name: `Add ${title} to Night Drive` }).click();
  }
  await expect(page.getByTestId("track-row")).toHaveCount(3);

  await page.getByTestId("track-row").filter({ hasText: "Wag Na" }).getByTestId("track-menu").click();
  await page.getByRole("menuitem", { name: "Remove from this playlist" }).click();
  await expect(page.getByTestId("track-row")).toHaveCount(2);

  await page.getByTestId("rename-playlist").click();
  const name = page.getByRole("dialog").getByRole("textbox").first();
  await name.fill("Night Drive II");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("collection-title")).toHaveText("Night Drive II");

  await page.reload();
  await expect(page.getByTestId("collection-title")).toHaveText("Night Drive II");
  await expect(page.getByTestId("track-row")).toHaveCount(2);
  await expect(page.getByTestId("track-row").filter({ hasText: "Wag Na" })).toHaveCount(0);
});

test("F — responsive player and controls", async ({ page }) => {
  await page.goto("/playlists/start-here");
  await page.getByTestId("play-all").click();
  await expectPlaying(page);

  if (isMobile(page)) {
    await expect(page.getByTestId("mini-title")).toHaveText("Alice");
    await expect(page.locator("section[aria-label='Player']")).toBeHidden();
  } else {
    await expect(page.getByTestId("player-title")).toHaveText("Alice");
  }

  await openNowPlaying(page);
  const np = page.getByRole("dialog", { name: "Now Playing" });
  await expect(np.getByTestId("now-playing-title")).toHaveText("Alice");

  await np.getByTestId("player-toggle").click();
  await expect.poll(async () => (await audioState(page)).paused).toBe(true);
  await np.getByTestId("player-toggle").click();
  await expect.poll(async () => (await audioState(page)).paused).toBe(false);

  await np.getByTestId("player-next").click();
  await expect(np.getByTestId("now-playing-title")).toHaveText("Wag Na");
  await np.getByRole("button", { name: "Previous" }).click();
  await expect(np.getByTestId("now-playing-title")).toHaveText("Alice");

  const shuffle = np.getByRole("button", { name: "Enable shuffle" });
  await shuffle.click();
  await expect(np.getByRole("button", { name: "Disable shuffle" })).toHaveAttribute("aria-pressed", "true");

  const repeat = np.locator("[data-repeat]");
  await repeat.click();
  await expect(repeat).toHaveAttribute("data-repeat", "all");
  await repeat.click();
  await expect(repeat).toHaveAttribute("data-repeat", "one");

  const seek = np.getByRole("slider", { name: "Seek" });
  await seek.fill("20");
  await expect.poll(async () => (await audioState(page)).time).toBeGreaterThan(19);

  if (!isMobile(page)) {
    await np.getByRole("slider", { name: "Volume" }).fill("0.3");
    await expect.poll(async () => (await audioState(page)).volume).toBeCloseTo(0.3, 1);
    await np.getByRole("button", { name: "Mute" }).click();
    await expect.poll(async () => (await audioState(page)).muted).toBe(true);
  }

  await np.getByRole("button", { name: "Close Now Playing" }).click();
  await expect(np).toBeHidden();
});

test("G — Media Session metadata follows the current track", async ({ page }) => {
  await page.goto("/playlists/start-here");
  await page.getByTestId("play-all").click();
  await expectPlaying(page);
  const meta = () => page.evaluate(() => ({ title: navigator.mediaSession.metadata?.title, artist: navigator.mediaSession.metadata?.artist, album: navigator.mediaSession.metadata?.album, state: navigator.mediaSession.playbackState, art: navigator.mediaSession.metadata?.artwork.length }));
  await expect.poll(async () => (await meta()).title).toBe("Alice");
  expect(await meta()).toMatchObject({ artist: "GDee", album: "Singles", state: "playing" });
  expect((await meta()).art).toBeGreaterThan(0);
  await page.keyboard.press("Shift+ArrowRight");
  await expect.poll(async () => (await meta()).title).toBe("Wag Na");
  // Global shortcut (focus on the page itself, not on a button that Space would activate).
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Space");
  await expect.poll(async () => (await meta()).state).toBe("paused");
});

test("H — a missing music file is reported and skipped", async ({ page }) => {
  // Heartbreak Anniversary's file is missing from storage; the playlist moves on to the next song.
  await page.route("**/media/Giveon/GIVEON%20-%20Heartbreak%20Anniversary.mp3", (route) => route.fulfill({ status: 404, body: "Not found" }));
  await page.goto("/playlists/midnight-thoughts");
  await page.getByTestId("play-all").click();
  await expect(page.getByText(/wasn't found in AURA's music storage — skipping/)).toBeVisible();
  await expect.poll(() => currentTitle(page), { timeout: 15_000 }).toBe("The Weekend");
  await expectPlaying(page);
  await expect(page.getByTestId("track-row").filter({ hasText: "Heartbreak Anniversary" }).getByText("Playback unavailable")).toBeVisible();
});

test("I — unknown routes return a 404 page", async ({ page }) => {
  const res = await page.goto("/albums/not-a-real-album");
  expect(res?.status()).toBe(404);
  await expect(page.getByText("Lost in the static.")).toBeVisible();
});

test("J — restored session shows the last track without autoplaying", async ({ page }) => {
  await page.goto("/playlists/start-here");
  await page.getByTestId("play-all").click();
  await expectPlaying(page);
  await page.reload();
  await expect.poll(() => currentTitle(page)).toBe("Alice");
  expect((await audioState(page)).paused).toBe(true);
});

test("K — every route renders without console or hydration errors", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(`${page.url()} → ${m.text()}`);
  });
  page.on("pageerror", (e) => problems.push(`${page.url()} → ${e.message}`));
  const routes = [
    "/", "/search", "/search?q=lany", "/explore", "/explore?genre=OPM", "/library", "/playlists", "/playlists/opm-after-hours",
    "/albums", "/albums/mariah-carey-daydream", "/artists", "/artists/the-script", "/favorites", "/recent", "/queue",
    "/settings", "/now-playing", "/offline",
  ];
  for (const r of routes) {
    const res = await page.goto(r, { waitUntil: "networkidle" });
    expect(res?.status(), r).toBe(200);
    await expect(page.locator("main#main")).toBeVisible();
  }
  expect(problems).toEqual([]);
});
