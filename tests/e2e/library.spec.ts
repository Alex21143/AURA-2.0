import { expect, test, type Page } from "@playwright/test";
import library from "../../data/library.json";
import { audioState, currentTitle, isMobile } from "./helpers";

/**
 * REAL playback of the user's own music files (music/ → /media in this test server), through AURA's
 * real player. Nothing is stubbed: the browser fetches and decodes the actual MP3s, and the tests
 * wait in real time where it matters.
 */
type LibTrack = { id: string; file: string; title: string; artists: string[]; duration: number; album: string; artistIds: string[] };
const LIB = (library as unknown as { tracks: LibTrack[]; defaultTrackId: string }).tracks;
const byFile = (f: string) => LIB.find((t) => t.file === f)!;
const slug = (s: string) =>
  s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, " and ").replace(/÷/g, "divide").replace(/[²]/g, "2").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const albumUrl = (t: LibTrack) => `/albums/${slug(`${t.artistIds[0]} ${t.album}`)}`;
const display = (t: LibTrack) => (t.artists.length > 1 ? `${t.artists.slice(0, -1).join(", ")} & ${t.artists[t.artists.length - 1]}` : t.artists[0]);
const mediaDuration = (page: Page) => page.evaluate(() => window.__auraAudio?.duration ?? 0);

/** Seek with AURA's own controls: the seek bar where it's shown, else the →/← shortcut (5 s steps). */
async function seekTo(page: Page, seconds: number) {
  const bar = page.getByRole("slider", { name: "Seek" }).first();
  if (await bar.isVisible()) return bar.fill(String(seconds));
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const now = (await audioState(page)).time;
  const steps = Math.round((seconds - now) / 5);
  for (let i = 0; i < Math.abs(steps); i++) await page.keyboard.press(steps > 0 ? "ArrowRight" : "ArrowLeft");
}

async function playFromAlbum(page: Page, t: LibTrack) {
  await page.goto(albumUrl(t));
  await page.getByRole("button", { name: `Play ${t.title} by ${display(t)}` }).first().click();
  await expect.poll(async () => decodeURIComponent((await audioState(page)).src), { timeout: 15_000 }).toContain(t.file);
  await expect.poll(async () => (await audioState(page)).paused, { timeout: 15_000 }).toBe(false);
}

test.describe.configure({ mode: "serial" });

test("L1 Alice — GDee is selected on first launch; the first Play plays it in full: past 30 s, pause/resume, seek, real end, next song", async ({ page }) => {
  test.setTimeout(150_000);
  const alice = byFile("Gdee/GDEE - Alice.mp3");
  await page.goto("/");
  // Selected, not playing (no autoplay), with the real title, artist and the file's length.
  await expect.poll(() => currentTitle(page)).toBe("Alice");
  if (!isMobile(page)) {
    await expect(page.getByTestId("player-title").first().locator("xpath=../..")).toContainText("GDee");
    await expect(page.locator("input[aria-label='Seek']").first()).toHaveAttribute("aria-valuetext", /of 3:20$/);
  }
  expect((await audioState(page)).paused).toBe(true);
  const hero = page.getByTestId("hero-play");
  await expect(hero).toContainText("Play Alice");

  // The first Play starts Alice — the actual file.
  await hero.click();
  await expect.poll(async () => decodeURIComponent((await audioState(page)).src), { timeout: 15_000 }).toContain("Gdee/GDEE - Alice.mp3");
  await expect.poll(async () => (await audioState(page)).paused, { timeout: 15_000 }).toBe(false);
  expect(Math.abs((await mediaDuration(page)) - alice.duration)).toBeLessThan(0.6);

  // Real time past the 30-second mark.
  await page.waitForTimeout(32_000);
  expect((await audioState(page)).time).toBeGreaterThan(30);

  // Pause holds, resume continues.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Space");
  await expect.poll(async () => (await audioState(page)).paused).toBe(true);
  const held = (await audioState(page)).time;
  await page.waitForTimeout(1500);
  expect(Math.abs((await audioState(page)).time - held)).toBeLessThan(0.1);
  await page.keyboard.press("Space");
  await expect.poll(async () => (await audioState(page)).time, { timeout: 10_000 }).toBeGreaterThan(held + 0.5);

  // Seek near the end and let it reach the real `ended` event, then the next song starts by itself.
  await page.evaluate(() => {
    const a = window.__auraAudio!;
    const w = window as unknown as { __last: number; __endedAt: number | null };
    w.__last = 0;
    w.__endedAt = null;
    a.addEventListener("timeupdate", () => {
      if (decodeURIComponent(a.src).includes("GDEE - Alice")) w.__last = a.currentTime;
    });
    a.addEventListener("ended", () => (w.__endedAt = w.__last), { once: true });
  });
  await seekTo(page, 192);
  await expect.poll(async () => (await audioState(page)).time, { timeout: 8_000 }).toBeGreaterThan(185);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __endedAt: number | null }).__endedAt), { timeout: 25_000 }).not.toBeNull();
  expect(await page.evaluate(() => (window as unknown as { __endedAt: number }).__endedAt)).toBeGreaterThan(199);
  await expect.poll(async () => decodeURIComponent((await audioState(page)).src), { timeout: 15_000 }).not.toContain("GDEE - Alice");
  await expect.poll(async () => (await audioState(page)).paused, { timeout: 15_000 }).toBe(false);
  expect(await currentTitle(page)).not.toBe("Alice");
  expect((await audioState(page)).count).toBe(1);
});

const SAMPLES = [
  "Taylor Swift/All Too Well (10 Minute Version) (Taylor's Version) (From The Vault).mp3", // longest (10:12), folder-identified
  "Sam Smith/Sam Smith - Like I Can.mp3", // shortest
  "Prince Royce/Prince Royce - Corazón Sin Cara.mp3", // accented file name
  "The Script/The Script - Science & Faith.mp3", // "&" in the path, catalog album
  "Lany/LANY - you!.mp3", // "!" in the path; file 58 s longer than the album version
  "Mindwave/We Belong Together (1988's R&B Version).mp3", // a cover: must NOT become Mariah Carey's song
  "Ne-yo/One in A Million - Neyo.mp3", // "Title - Artist" with an artist alias
];

for (const file of SAMPLES) {
  test(`L2 plays the real file with its real length and seeks past 30 s: ${file}`, async ({ page }) => {
    test.setTimeout(60_000);
    const t = byFile(file);
    await playFromAlbum(page, t);
    expect(await currentTitle(page)).toBe(t.title);
    // The media's own length matches the file measured at import (never a catalog value).
    await expect.poll(() => mediaDuration(page), { timeout: 10_000 }).toBeGreaterThan(t.duration - 0.6);
    expect(await mediaDuration(page)).toBeLessThan(t.duration + 0.6);
    const target = Math.min(t.duration - 25, 150);
    await seekTo(page, target);
    await expect.poll(async () => (await audioState(page)).time, { timeout: 8_000 }).toBeGreaterThan(target - 6);
    const at = (await audioState(page)).time;
    await page.waitForTimeout(2500);
    const later = await audioState(page);
    expect(later.paused).toBe(false);
    expect(later.time).toBeGreaterThan(at + 1);
  });
}

test("L3 the cover by Mindwave is never swapped for Mariah Carey's recording", async ({ page }) => {
  const cover = byFile("Mindwave/We Belong Together (1988's R&B Version).mp3");
  const mariah = byFile("Mariah Carey/Mariah Carey - We Belong Together.mp3");
  expect(cover.id).not.toBe(mariah.id);
  await playFromAlbum(page, cover);
  const src = decodeURIComponent((await audioState(page)).src);
  expect(src).toContain("Mindwave/");
  expect(src).not.toContain("Mariah Carey/");
});

test("L4 next and previous move through an album; a reload keeps the listener's own pick", async ({ page }) => {
  const hero = byFile("Mariah Carey/Mariah Carey - Hero.mp3");
  const withoutYou = byFile("Mariah Carey/Mariah Carey - Without You.mp3");
  await playFromAlbum(page, hero);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  // Phones keep Next/Previous in the Now Playing sheet; larger screens in the player bar.
  const controls = isMobile(page) ? page.getByRole("dialog", { name: "Now Playing" }) : page;
  if (isMobile(page)) await page.getByRole("button", { name: /^Open Now Playing/ }).click();
  await controls.getByRole("button", { name: "Next" }).first().click();
  await expect.poll(async () => decodeURIComponent((await audioState(page)).src), { timeout: 15_000 }).toContain(withoutYou.file);
  await controls.getByRole("button", { name: "Previous" }).first().click();
  await expect.poll(async () => decodeURIComponent((await audioState(page)).src), { timeout: 15_000 }).toContain(hero.file);
  await page.waitForTimeout(1200); // let the queue persist
  await page.reload();
  await expect.poll(() => currentTitle(page)).toBe("Hero"); // not reset to Alice
});

test("L5 artist and playlist playback start the right real files", async ({ page }) => {
  await page.goto("/artists/adele");
  await page.getByTestId("play-all").first().click();
  await expect.poll(async () => decodeURIComponent((await audioState(page)).src), { timeout: 15_000 }).toContain("Adele/");
  await page.goto("/playlists/mariahs-classics");
  await page.getByTestId("play-all").first().click();
  await expect.poll(async () => decodeURIComponent((await audioState(page)).src), { timeout: 15_000 }).toContain("Mariah Carey/");
  await expect.poll(async () => (await audioState(page)).paused, { timeout: 15_000 }).toBe(false);
});

test("L6 a missing file says so and does not pretend to play", async ({ page }) => {
  const t = byFile("Gdee/GDEE - Wag Na.mp3");
  await page.route(`**/media/${t.file.split("/").map(encodeURIComponent).join("/")}`, (r) => r.fulfill({ status: 404, body: "Not found" }));
  await page.goto(albumUrl(t));
  await page.getByRole("button", { name: `Play ${t.title} by ${display(t)}` }).first().click();
  await expect(page.getByText(/wasn't found in AURA's music storage/).first()).toBeVisible({ timeout: 15_000 });
  expect((await audioState(page)).paused).toBe(true);
});

test("L7 search finds library songs and plays them", async ({ page }) => {
  await page.goto("/search?q=Alice");
  const row = page.getByTestId("track-row").filter({ hasText: "Alice" }).first();
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "Play Alice by GDee" }).first().click();
  await expect.poll(async () => decodeURIComponent((await audioState(page)).src), { timeout: 15_000 }).toContain("Gdee/GDEE - Alice.mp3");
});
