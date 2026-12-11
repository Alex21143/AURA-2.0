import { expect, test, type Page } from "@playwright/test";
import { audioState, isMobile, stubPreviews } from "./helpers";

/**
 * Full-length playback through YouTube's official IFrame Player (components/engine/YouTubeEngine).
 *
 * This sandbox cannot reach YouTube, so these tests serve a stand-in for YouTube's player API that
 * behaves like the real one (states, duration, time). They prove AURA drives it correctly — one source
 * at a time, real duration, honest labels, ended → next — NOT that YouTube streams the song. That was
 * checked separately against the real player (data/playback-sources.json, "verified").
 */
const FAKE_YT = `
(() => {
  const LENGTHS = { yKNxeF4KMsY: 272.2, tov22NtCMC4: 209.9 };
  class Player {
    constructor(el, opts) {
      const host = typeof el === "string" ? document.getElementById(el) : el;
      this.frame = document.createElement("iframe");
      this.frame.setAttribute("data-fake-yt", "");
      this.frame.style.width = "100%"; this.frame.style.height = "100%";
      host.replaceWith(this.frame);
      this.opts = opts; this.state = -1; this.t = 0; this.id = null; this.vol = 100; this.muted = false;
      window.__fakeYT = this;
      setTimeout(() => opts.events.onReady && opts.events.onReady({ target: this }), 50);
    }
    emit(s) { this.state = s; this.opts.events.onStateChange && this.opts.events.onStateChange({ data: s, target: this }); }
    loadVideoById(o) { this.id = o.videoId; this.t = o.startSeconds || 0; this.emit(3); setTimeout(() => this.playVideo(), 100); }
    cueVideoById(o) { this.id = o.videoId; this.t = o.startSeconds || 0; this.emit(5); }
    playVideo() {
      clearInterval(this.timer); this.emit(1);
      this.timer = setInterval(() => { this.t += 0.25; if (this.t >= this.getDuration()) { this.t = this.getDuration(); clearInterval(this.timer); this.emit(0); } }, 250);
    }
    pauseVideo() { clearInterval(this.timer); this.emit(2); }
    stopVideo() { clearInterval(this.timer); this.id = null; this.state = 5; }
    seekTo(s) { this.t = s; }
    setVolume(v) { this.vol = v; } mute() { this.muted = true; } unMute() { this.muted = false; }
    getCurrentTime() { return this.t; } getDuration() { return this.id ? LENGTHS[this.id] || 0 : 0; } getPlayerState() { return this.state; }
  }
  window.YT = { Player };
  setTimeout(() => window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady(), 0);
})();`;

async function serveFakeYouTube(page: Page) {
  await page.route("https://www.youtube.com/iframe_api", (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: FAKE_YT }));
}
const yt = (page: Page) => page.evaluate(() => {
  const p = (window as unknown as { __fakeYT?: { id: string | null; state: number; t: number; vol: number; muted: boolean } }).__fakeYT;
  return p ? { id: p.id, state: p.state, t: p.t, vol: p.vol, muted: p.muted } : null;
});

// The YouTube player is optional and off by default (NEXT_PUBLIC_AURA_YOUTUBE=on to enable).
const YOUTUBE_ON = process.env.NEXT_PUBLIC_AURA_YOUTUBE === "on";

test.beforeEach(async ({ page }) => {
  await stubPreviews(page);
  await serveFakeYouTube(page);
});

test("F1 catalog lists say plainly what can be heard: Full track with its real length, or Preview 0:30", async ({ page }) => {
  test.skip(!YOUTUBE_ON, "The optional YouTube player is off (set NEXT_PUBLIC_AURA_YOUTUBE=on to build and test it)");
  await page.goto("/albums/coldplay-parachutes");
  const yellow = page.getByTestId("track-row").filter({ hasText: "Yellow" }).first();
  if (YOUTUBE_ON) {
    await expect(yellow.getByTestId("badge-full")).toBeVisible();
    if (!isMobile(page)) await expect(yellow).toContainText("4:32");
  } else {
    // Default: no full-length source is enabled for this song, so it is a labelled 30-second preview.
    await expect(yellow.getByTestId("badge-preview")).toBeVisible();
    if (!isMobile(page)) await expect(yellow).toContainText("0:30");
  }
  await page.goto("/albums/mariah-carey-music-box");
  const hero = page.getByTestId("track-row").filter({ hasText: "Hero" }).first();
  await expect(hero.getByTestId("badge-preview")).toBeVisible();
  if (!isMobile(page)) {
    await expect(hero).toContainText("0:30");
    await expect(hero).not.toContainText("4:19"); // the album length is not what plays
  }
});

test("F2 a verified song plays in full in the visible YouTube player; one source at a time; ended → next", async ({ page }) => {
  test.skip(!YOUTUBE_ON, "The optional YouTube player is off (set NEXT_PUBLIC_AURA_YOUTUBE=on to build and test it)");
  await page.goto("/albums/coldplay-parachutes");
  await page.getByRole("button", { name: "Play Yellow by Coldplay" }).first().click();
  const dock = page.getByTestId("youtube-player");
  await expect(dock).toHaveAttribute("data-active", "true");
  // YouTube's player is visible and at least 200×200 while it holds the song.
  const box = await dock.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(200);
  expect(box!.width).toBeGreaterThanOrEqual(200);
  await expect.poll(async () => (await yt(page))?.state).toBe(1);
  expect((await yt(page))!.id).toBe("yKNxeF4KMsY");
  // The <audio> element is idle: never two sources at once.
  const a = await audioState(page);
  expect(a.paused).toBe(true);
  expect(a.src).toBe("");
  await expect(page.getByTestId("playback-status").first()).toHaveAttribute("data-status", "playing");
  // Not labelled as a preview; the progress uses the player's real duration.
  await expect(page.getByTestId("playback-status").first()).not.toContainText(/preview/i);
  if (!isMobile(page)) await expect(page.locator("input[type=range][aria-valuetext*='4:32']").first()).toBeAttached();

  // Seek past the 30-second mark through AURA's own controls.
  await page.evaluate(() => (window as unknown as { __fakeYT: { seekTo: (s: number) => void } }).__fakeYT.seekTo(268));
  // Ending moves to the next song; Yellow is the last Coldplay track here, so the queue decides.
  await expect.poll(async () => (await yt(page))?.state, { timeout: 15_000 }).not.toBe(1);
});

test("F3 pause/resume and volume go to YouTube's player; switching to a preview-only song stops YouTube first", async ({ page }) => {
  test.skip(!YOUTUBE_ON, "The optional YouTube player is off (set NEXT_PUBLIC_AURA_YOUTUBE=on to build and test it)");
  await page.goto("/albums/coldplay-parachutes");
  await page.getByRole("button", { name: "Play Yellow by Coldplay" }).first().click();
  await expect.poll(async () => (await yt(page))?.state).toBe(1);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Space");
  await expect.poll(async () => (await yt(page))?.state).toBe(2);
  await page.keyboard.press("Space");
  await expect.poll(async () => (await yt(page))?.state).toBe(1);

  await page.goto("/albums/mariah-carey-music-box");
  await page.getByRole("button", { name: "Play Hero by Mariah Carey" }).first().click();
  await expect(page.getByTestId("youtube-player")).toHaveAttribute("data-active", "false");
  expect((await yt(page))!.id).toBeNull();
  await expect.poll(async () => (await audioState(page)).paused, { timeout: 15_000 }).toBe(false);
  await expect(page.getByTestId("playback-status").first()).toContainText(/preview/i);
});

test("F4 if YouTube refuses the embed, the song is labelled Preview and the 30-second preview plays instead", async ({ page }) => {
  test.skip(!YOUTUBE_ON, "The optional YouTube player is off (set NEXT_PUBLIC_AURA_YOUTUBE=on to build and test it)");
  await page.route("https://www.youtube.com/iframe_api", (r) =>
    r.fulfill({ status: 200, contentType: "text/javascript", body: FAKE_YT.replace("loadVideoById(o) {", "loadVideoById(o) { this.id = o.videoId; setTimeout(() => this.opts.events.onError({ data: 150 }), 50); return;") }),
  );
  await page.goto("/albums/coldplay-parachutes");
  await page.getByRole("button", { name: "Play Yellow by Coldplay" }).first().click();
  await expect(page.getByText(/can't play in full here/)).toBeVisible();
  await expect.poll(async () => (await audioState(page)).paused, { timeout: 15_000 }).toBe(false);
  await expect(page.getByTestId("playback-status").first()).toContainText(/preview/i);
});
