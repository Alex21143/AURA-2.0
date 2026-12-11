/**
 * Audio validation against the user's own music files (served by AURA from music/ in tests).
 * These exercise the real <audio> element in Chrome: source fetch, decoding, metadata,
 * playback, progress, pause/resume, transitions, volume and error reporting.
 * Live Apple previews are verified separately (tests/e2e/live.spec.ts, LIVE_APPLE=1).
 */
import { expect, test, type Page } from "@playwright/test";
import { audioState, currentTitle, expectPlaying, isMobile, navigate, stubPreviews } from "./helpers";

/** The "Start Here" playlist: four of the user's own files (music/ → /media), in playlist order. */
const ORIGINALS = [
  { file: "Gdee/GDEE - Alice.mp3", title: "Alice", duration: 200.42 },
  { file: "Gdee/GDEE - Wag Na.mp3", title: "Wag Na", duration: 166.71 },
  { file: "Arthur Nery/Plorera - Arthur Nery.mp3", title: "Plorera", duration: 196.28 },
  { file: "Sam Smith/Sam Smith - Like I Can.mp3", title: "Like I Can", duration: 165.3 },
];
const mediaPath = (file: string) => `/media/${file.split("/").map(encodeURIComponent).join("/")}`;

const status = (page: Page) => page.getByTestId("playback-status").filter({ visible: true }).first().getAttribute("data-status");
const store = (page: Page) =>
  page.evaluate(() => {
    const raw = localStorage.getItem("aura-player");
    return raw ? (JSON.parse(raw).state as { volume: number; muted: boolean }) : null;
  });

async function startOriginals(page: Page) {
  await page.goto("/playlists/start-here");
  await page.getByTestId("play-all").click();
  await expectPlaying(page);
}

test.beforeEach(async ({ page }) => stubPreviews(page));

test("A1 — every bundled source resolves to valid MP3 audio", async ({ request }) => {
  for (const o of ORIGINALS) {
    const res = await request.get(mediaPath(o.file));
    expect(res.status(), o.file).toBe(200);
    expect(res.headers()["content-type"]).toMatch(/audio\/mpeg/);
    const body = await res.body();
    expect(body.length).toBeGreaterThan(200_000);
    const id3 = body.subarray(0, 3).toString("latin1") === "ID3";
    const sync = body[0] === 0xff && (body[1] & 0xe0) === 0xe0;
    expect(id3 || sync, `${o.file} has an MP3 header`).toBe(true);
  }
});

test("A2 — metadata loads with the correct duration for each original", async ({ page }) => {
  await page.goto("/settings");
  for (const o of ORIGINALS) {
    const duration = await page.evaluate(
      (src) =>
        new Promise<number>((resolve, reject) => {
          const a = new Audio();
          a.preload = "metadata";
          a.onloadedmetadata = () => resolve(a.duration);
          a.onerror = () => reject(new Error(`media error ${a.error?.code}`));
          a.src = src;
        }),
      mediaPath(o.file),
    );
    // Browsers estimate MP3 duration from bitrate/frames, which can differ from ffprobe by ~2 s.
    expect(Math.abs(duration - o.duration), o.file).toBeLessThan(3);
    expect(duration).toBeGreaterThan(50);
  }
});

test("A3 — starts at 80% volume, unmuted, and plays audibly after a user gesture", async ({ page }) => {
  await page.goto("/");
  await expect.poll(async () => (await page.evaluate(() => window.__auraAudio?.volume)) ?? 0).toBeCloseTo(0.8, 2);
  await startOriginals(page);
  const s = await audioState(page);
  expect(s.muted).toBe(false);
  expect(s.volume).toBeCloseTo(0.8, 2);
  expect(s.src).toContain(mediaPath("Gdee/GDEE - Alice.mp3"));
  await expect.poll(() => status(page)).toBe("playing");
  const st = await store(page);
  expect(st?.volume).toBeCloseTo(0.8, 2);
  expect(st?.muted).toBe(false);
});

test("A4 — progress advances, pause holds position, resume continues", async ({ page }) => {
  await startOriginals(page);
  await page.waitForTimeout(1500);
  const before = (await audioState(page)).time;
  expect(before).toBeGreaterThan(0.5);
  await page.keyboard.press("k"); // global shortcut, independent of focus
  await expect.poll(async () => (await audioState(page)).paused).toBe(true);
  await expect.poll(() => status(page)).toBe("ready");
  const paused = (await audioState(page)).time;
  await page.waitForTimeout(1000);
  expect((await audioState(page)).time).toBeCloseTo(paused, 1);
  await page.keyboard.press("k");
  await expectPlaying(page);
  expect((await audioState(page)).time).toBeGreaterThanOrEqual(paused); // resumed, not restarted
});

test("A5 — the next track starts automatically at the end of a track", async ({ page }) => {
  await startOriginals(page);
  const d = await page.evaluate(() => window.__auraAudio!.duration);
  await page.evaluate((t) => (window.__auraAudio!.currentTime = t), d - 1.2);
  await expect.poll(() => currentTitle(page), { timeout: 10_000 }).toBe("Wag Na");
  await expectPlaying(page);
  expect((await audioState(page)).time).toBeLessThan(10);
  expect((await audioState(page)).src).toContain(mediaPath("Gdee/GDEE - Wag Na.mp3"));
});

test("A6 — volume and mute controls drive the element (desktop bar / mobile Now Playing)", async ({ page }) => {
  await startOriginals(page);
  let scope = page.locator("section[aria-label='Player']");
  // The bar shows a slider on desktop widths (≥1024px); tablets and phones use Now Playing.
  if ((page.viewportSize()?.width ?? 1440) < 1024) {
    await page.getByRole("button", { name: /^Open Now Playing/ }).click();
    scope = page.getByRole("dialog", { name: "Now Playing" });
    await expect(scope.getByTestId("volume-large")).toBeVisible();
  }
  await scope.getByRole("slider", { name: "Volume" }).first().fill("0.35");
  await expect.poll(async () => (await audioState(page)).volume).toBeCloseTo(0.35, 2);
  await expect(scope.getByText("35%").first()).toBeVisible();
  await scope.getByRole("button", { name: "Mute" }).first().click();
  await expect.poll(async () => (await audioState(page)).muted).toBe(true);
  await scope.getByRole("button", { name: "Unmute" }).first().click();
  await expect.poll(async () => (await audioState(page)).muted).toBe(false);
  // Moving the slider while muted restores sound.
  await scope.getByRole("button", { name: "Mute" }).first().click();
  await scope.getByRole("slider", { name: "Volume" }).first().fill("0.6");
  await expect.poll(async () => (await audioState(page)).muted).toBe(false);
  await expect.poll(async () => (await audioState(page)).volume).toBeCloseTo(0.6, 2);
  expect((await audioState(page)).paused).toBe(false);
});

test("A7 — muted playback is flagged instead of playing silently", async ({ page }) => {
  await page.goto("/playlists/start-here");
  // Seed the saved state in the *new* document, before the app boots. Writing it from the old page
  // raced the app's own pagehide save (which persists the in-memory, unmuted state) under load.
  await page.addInitScript(() => {
    if (sessionStorage.getItem("a7-seeded")) return;
    sessionStorage.setItem("a7-seeded", "1");
    localStorage.setItem("aura-player", JSON.stringify({ state: { volume: 0.8, muted: true }, version: 1 }));
  });
  await page.reload();
  await page.getByTestId("play-all").click();
  await expect(page.getByText("Sound is muted")).toBeVisible();
  await page.getByRole("button", { name: "Unmute" }).first().click();
  await expect.poll(async () => (await audioState(page)).muted).toBe(false);
  await expectPlaying(page);
});

test("A8 — a browser-rejected play() is reported as blocked, never as playing", async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLMediaElement.prototype.play;
    let rejected = false;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      if (!rejected && !this.src.startsWith("data:")) {
        rejected = true;
        return Promise.reject(new DOMException("play() requires a user gesture", "NotAllowedError"));
      }
      return real.call(this);
    };
  });
  await page.goto("/playlists/start-here");
  await page.getByTestId("play-all").click();
  await expect.poll(() => status(page)).toBe("blocked");
  await expect(page.getByText(/Tap play to start/).filter({ visible: true }).first()).toBeVisible();
  expect((await audioState(page)).paused).toBe(true);
  const toggle = page.getByTestId("player-toggle").filter({ visible: true }).first();
  await expect(toggle).toHaveAttribute("aria-label", "Play");
  // A real tap afterwards plays normally.
  await toggle.click();
  await expectPlaying(page);
  await expect.poll(() => status(page)).toBe("playing");
});

test("A9 — unreachable music storage shows a network error; a missing file says so", async ({ page }) => {
  // The storage can't be reached at all.
  await page.route("**/media/**", (route) => route.abort("internetdisconnected"));
  await page.goto("/playlists/midnight-thoughts");
  await page.getByTestId("play-all").click();
  await expect.poll(() => status(page)).toBe("network-error");
  await expect(page.getByText(/Couldn't load the song/).first()).toBeVisible();
  expect((await audioState(page)).paused).toBe(true);

  // The storage answers, but the file isn't there.
  await page.unroute("**/media/**");
  await page.route("**/media/**", (route) => route.fulfill({ status: 404, body: "Not found" }));
  await page.goto("/playlists/heartbreak-season");
  await page.getByTestId("play-all").click();
  await expect(page.getByText(/wasn't found in AURA's music storage/).first()).toBeVisible();
});

test("A10 — playback continues through search, artist, album, settings and back", async ({ page }) => {
  await startOriginals(page);
  await page.evaluate(() => ((window.__auraAudio as HTMLAudioElement & { __m?: string }).__m = "one"));
  let last = (await audioState(page)).time;
  const checkpoint = async () => {
    const s = await audioState(page);
    expect(s.count).toBe(1);
    expect(s.paused).toBe(false);
    expect(s.time).toBeGreaterThanOrEqual(last);
    expect(await page.evaluate(() => (window.__auraAudio as HTMLAudioElement & { __m?: string }).__m)).toBe("one");
    last = s.time;
  };
  await navigate(page, "Search");
  await page.getByTestId("search-input").fill("lany");
  await page.getByTestId("top-result").click();
  await expect(page).toHaveURL(/\/artists\/lany/);
  await checkpoint();
  await page.getByRole("link", { name: /Malibu Nights by LANY/ }).first().click();
  await expect(page).toHaveURL(/\/albums\/lany-malibu-nights/);
  await checkpoint();
  if (isMobile(page)) await page.locator("header").getByRole("link", { name: "Settings" }).click();
  else await page.locator("aside[aria-label='Primary']").getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings/);
  await checkpoint();
  await navigate(page, "Home");
  await checkpoint();
  expect(await currentTitle(page)).toBe("Alice");
});

test("A11 — hidden tabs keep the music playing but stop rendering the 3D city", async ({ page }) => {
  test.skip(isMobile(page), "desktop/tablet check");
  await startOriginals(page);
  await expect.poll(() => page.evaluate(() => (window as Window & { __auraWorldFrames?: number }).__auraWorldFrames ?? 0)).toBeGreaterThan(5);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const f0 = await page.evaluate(() => (window as Window & { __auraWorldFrames?: number }).__auraWorldFrames ?? 0);
  const t0 = (await audioState(page)).time;
  await page.waitForTimeout(1500);
  const f1 = await page.evaluate(() => (window as Window & { __auraWorldFrames?: number }).__auraWorldFrames ?? 0);
  expect(f1 - f0).toBeLessThanOrEqual(1);
  expect((await audioState(page)).time).toBeGreaterThan(t0 + 0.8);
});

test("A12 — refresh restores the track and position, paused", async ({ page }) => {
  await startOriginals(page);
  await page.evaluate(() => (window.__auraAudio!.currentTime = 20));
  await page.waitForTimeout(6000); // resume point is saved every ~5 s (and on pagehide)
  await page.reload();
  await expect.poll(() => currentTitle(page)).toBe("Alice");
  await expect.poll(async () => (await audioState(page)).time, { timeout: 10_000 }).toBeGreaterThan(19);
  expect((await audioState(page)).paused).toBe(true);
});

test("A13 — playback works with WebGL unavailable (engine independent of the 3D scene)", async ({ page }) => {
  await page.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (type === "webgl" || type === "webgl2" || type === "experimental-webgl") return null;
      return (orig as (...a: unknown[]) => RenderingContext | null).call(this, type, ...rest);
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  await page.goto("/");
  await expect(page.locator("[data-world]")).toHaveAttribute("data-world", "fallback");
  await startOriginals(page);
  expect((await audioState(page)).muted).toBe(false);
});
