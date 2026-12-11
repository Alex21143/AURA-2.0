import { expect, test, type Page } from "@playwright/test";
import library from "../../data/library.json";
import { audioState, isMobile } from "./helpers";

/**
 * Continuous playback with the shared queue, on the user's REAL music files (music/ → /media):
 * Search → Next, album → Next, shuffle skipping without repeats, a song ending on its own,
 * missing/undecodable files being skipped, Play/Pause + seek, and the queue view staying in step.
 */
type LibTrack = { id: string; file: string; title: string; duration: number };
const LIB = (library as unknown as { tracks: LibTrack[] }).tracks;
const byId = (id: string) => LIB.find((t) => t.id === id)!;
const mediaPath = (file: string) => `**/media/${file.split("/").map(encodeURIComponent).join("/")}`;

/** The track the single audio engine currently holds. */
const loadedId = (page: Page) => page.evaluate(() => document.documentElement.dataset.auraTrack ?? "");

async function expectAudible(page: Page) {
  await expect.poll(async () => (await audioState(page)).paused, { timeout: 15_000 }).toBe(false);
  const t0 = (await audioState(page)).time;
  await expect.poll(async () => (await audioState(page)).time, { timeout: 10_000 }).toBeGreaterThan(t0);
}

/** The player's controls: the bar on desktop/tablet, the Now Playing sheet on phones. */
async function controls(page: Page) {
  if (!isMobile(page)) return page.getByTestId("player-bar").first().or(page.locator("body")).first();
  const dialog = page.getByRole("dialog", { name: "Now Playing" });
  if (!(await dialog.isVisible())) await page.getByRole("button", { name: /^Open Now Playing/ }).click();
  await expect(dialog).toBeVisible();
  return dialog;
}

async function pressNext(page: Page) {
  const np = page.getByRole("dialog", { name: "Now Playing" });
  const scope = (await np.isVisible()) ? np : await controls(page);
  await scope.getByTestId("player-next").first().click();
}

async function toggleShuffle(page: Page, on: boolean) {
  let scope = await controls(page);
  const name = on ? "Enable shuffle" : "Disable shuffle";
  if (!isMobile(page) && !(await page.getByRole("button", { name }).first().isVisible())) {
    // Compact player bar (tablet): shuffle lives in the expanded player.
    await page.getByRole("button", { name: "Expand player" }).first().click();
    scope = page.getByRole("dialog", { name: "Now Playing" });
    await expect(scope).toBeVisible();
  }
  await scope.getByRole("button", { name: on ? "Enable shuffle" : "Disable shuffle" }).first().click();
  await expect(scope.getByRole("button", { name: on ? "Disable shuffle" : "Enable shuffle" }).first()).toBeVisible();
}

/** Press Next and wait until a different song is loaded and actually playing. */
async function nextAndExpectNewSong(page: Page, before: string) {
  await pressNext(page);
  await expect.poll(() => loadedId(page), { timeout: 15_000 }).not.toBe(before);
  await expectAudible(page);
  return loadedId(page);
}

async function playFromSearch(page: Page, title: string) {
  await page.goto(`/search?q=${encodeURIComponent(title)}`);
  const row = page.getByTestId("track-row").filter({ hasText: title }).first();
  await row.getByRole("button", { name: new RegExp(`Play ${title} by`) }).first().click();
  await expect.poll(() => loadedId(page), { timeout: 15_000 }).not.toBe("");
  await expectAudible(page);
}

test.describe.configure({ mode: "serial" });

test("Q1 a song played from Search keeps going: Next moves straight to another song and plays it", async ({ page }) => {
  await playFromSearch(page, "Plorera");
  const first = await loadedId(page);
  expect(byId(first).title).toBe("Plorera");
  const second = await nextAndExpectNewSong(page, first);
  await nextAndExpectNewSong(page, second);
  expect((await audioState(page)).paused).toBe(false);
});

test("Q1b the header search box plays a result with the library queued after it", async ({ page }) => {
  test.skip(isMobile(page), "the header search box is the desktop/tablet entry point");
  await page.goto("/library"); // on Home the intro covers the header until you enter AURA
  const box = page.getByRole("combobox").first();
  await box.fill("Like I Can");
  await page.getByRole("option", { name: /Like I Can/ }).first().click();
  await expect.poll(async () => byId(await loadedId(page))?.title, { timeout: 15_000 }).toBe("Like I Can");
  await expectAudible(page);
  await page.goto("/queue");
  await expect(page.getByText(/Next up · from your library/)).toBeVisible();
  expect(await page.getByTestId("queue-item").count()).toBeGreaterThan(50);
});

test("Q2 an album plays in order and Next goes to the album's next song", async ({ page }) => {
  await page.goto("/albums/adele-singles");
  const rows = page.getByTestId("track-row");
  const ids = await rows.evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.trackId!));
  expect(ids.length).toBeGreaterThan(3);
  await page.getByTestId("play-all").click();
  await expect.poll(() => loadedId(page), { timeout: 15_000 }).toBe(ids[0]);
  await expectAudible(page);
  await pressNext(page);
  await expect.poll(() => loadedId(page), { timeout: 15_000 }).toBe(ids[1]);
  await expectAudible(page);
});

test("Q3 shuffle: toggling keeps the current song playing; skipping never repeats a song", async ({ page }) => {
  test.setTimeout(120_000);
  await playFromSearch(page, "Plorera");
  const playing = await loadedId(page);
  await page.waitForTimeout(1500);
  const before = (await audioState(page)).time;
  await toggleShuffle(page, true);
  await page.waitForTimeout(800);
  expect(await loadedId(page)).toBe(playing); // same song…
  const after = await audioState(page);
  expect(after.paused).toBe(false); // …still playing…
  expect(after.time).toBeGreaterThan(before); // …and not restarted
  const heard = [playing];
  for (let i = 0; i < 8; i++) heard.push(await nextAndExpectNewSong(page, heard[heard.length - 1]));
  expect(new Set(heard).size).toBe(heard.length);
  await toggleShuffle(page, false);
  expect(await loadedId(page)).toBe(heard[heard.length - 1]);
  expect((await audioState(page)).paused).toBe(false);
});

test("Q4 when a song ends on its own, the next one starts automatically", async ({ page }) => {
  test.setTimeout(60_000);
  await playFromSearch(page, "Plorera");
  const first = await loadedId(page);
  const dur = byId(first).duration;
  // Jump close to the real end on the audio element itself, then let the file finish on its own.
  await page.evaluate((t) => {
    const a = window.__auraAudio!;
    a.currentTime = t;
  }, dur - 4);
  await expect.poll(() => loadedId(page), { timeout: 20_000 }).not.toBe(first);
  await expectAudible(page);
});

test("Q5 a missing file and an undecodable file are skipped and playback carries on", async ({ page }) => {
  await page.goto("/albums/adele-singles");
  const ids = await page.getByTestId("track-row").evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.trackId!));
  await page.route(mediaPath(byId(ids[1]).file), (r) => r.fulfill({ status: 404, body: "Not found" }));
  await page.route(mediaPath(byId(ids[2]).file), (r) => r.fulfill({ status: 200, contentType: "audio/mpeg", body: Buffer.from("this is not audio") }));
  await page.reload(); // the file rules apply from a fresh page load
  await page.getByTestId("play-all").click();
  await expect.poll(() => loadedId(page), { timeout: 15_000 }).toBe(ids[0]);
  await expectAudible(page);
  await pressNext(page);
  await expect(page.getByText(/wasn't found in AURA's music storage/).first()).toBeVisible({ timeout: 15_000 });
  // The missing file and the broken one are both skipped; the album's 4th song plays.
  await expect.poll(() => loadedId(page), { timeout: 20_000 }).toBe(ids[3]);
  await expectAudible(page);
});

test("Q6 Play/Pause and seeking still work after skipping", async ({ page }) => {
  await playFromSearch(page, "Plorera");
  const first = await loadedId(page);
  await nextAndExpectNewSong(page, first);
  const scope = await controls(page);
  await scope.getByTestId("player-toggle").first().click();
  await expect.poll(async () => (await audioState(page)).paused).toBe(true);
  await scope.getByTestId("player-toggle").first().click();
  await expectAudible(page);
  let seek = scope.getByRole("slider", { name: "Seek" }).first();
  if (!(await seek.isVisible())) {
    // Compact player bar (tablet): the seek bar lives in the expanded player.
    await page.getByRole("button", { name: "Expand player" }).first().click();
    seek = page.getByRole("dialog", { name: "Now Playing" }).getByRole("slider", { name: "Seek" }).first();
  }
  await seek.fill("60");
  await expect.poll(async () => (await audioState(page)).time, { timeout: 10_000 }).toBeGreaterThan(59);
  expect((await audioState(page)).paused).toBe(false);
});

test("Q7 the queue view and the player stay in step", async ({ page }) => {
  test.skip(isMobile(page), "same store on every size; the /queue page layout is checked on desktop and tablet");
  await playFromSearch(page, "Plorera");
  await page.goto("/queue");
  const nextTitle = (await page.getByTestId("queue-item").first().getByRole("button", { name: /^Play / }).first().getAttribute("aria-label"))!
    .replace(/^Play /, "")
    .replace(/ by .*$/, "");
  await page.getByTestId("player-next").first().click();
  await expect.poll(async () => byId(await loadedId(page))?.title, { timeout: 15_000 }).toBe(nextTitle);
  await expectAudible(page);
  // "Now playing" on the queue page shows the same song, and Plorera is not queued again.
  await expect(page.locator("section").filter({ hasText: "Now playing" }).first()).toContainText(nextTitle);
  await expect(page.getByTestId("queue-item").filter({ hasText: "Plorera" })).toHaveCount(0);
});
