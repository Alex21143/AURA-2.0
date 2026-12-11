import { expect, test, type Page } from "@playwright/test";
import { expectPlaying, isMobile, stubPreviews } from "./helpers";

/**
 * The connected 3D world: one scene, one canvas, one camera path. Uses window.__auraJourney
 * (path parameter u, current place, camera position) published by the camera rig every frame.
 */

const journey = (page: Page) => page.evaluate(() => window.__auraJourney ?? null);
const PLACES = ["city", "bridge", "ocean", "rooftop", "garden"] as const;

async function settle(page: Page, timeout = 30_000) {
  await page.waitForTimeout(300);
  await expect
    .poll(
      async () => {
        const j = await journey(page);
        return !!j && !j.moving && Math.abs(j.u - j.target) < 0.003;
      },
      { timeout, intervals: [150] },
    )
    .toBe(true);
  return (await journey(page))!;
}

async function scrollToPlace(page: Page, place: (typeof PLACES)[number]) {
  await page.evaluate((p) => {
    const el = document.querySelector<HTMLElement>(`[data-place-music='${p}']`)!;
    // Put the middle of the place's music under the focus line.
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + Math.min(el.offsetHeight * 0.2, 120) - window.innerHeight * 0.5);
  }, place);
}

test.beforeEach(async ({ page }) => {
  await stubPreviews(page);
});

test("W1 one persistent scene initialises in the city with a single canvas", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("[data-world]")).toHaveAttribute("data-world", "3d");
  await expect(page.locator("[data-world] canvas")).toHaveCount(1);
  const j = await settle(page);
  expect(j.place).toBe("city");
  expect(j.u).toBeLessThan(1);
  await expect(page.locator("[data-world]")).toHaveAttribute("data-place", "city");
});

test("W2 scrolling the home page travels through every place, in order, along one continuous path", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/");
  await settle(page);
  const visited: string[] = [];
  const zs: number[] = [];
  for (const p of PLACES) {
    await scrollToPlace(page, p);
    const j = await settle(page);
    visited.push(j.place);
    zs.push(j.camera[2]);
    await expect(page.locator("[data-world]")).toHaveAttribute("data-place", p);
  }
  expect(visited).toEqual([...PLACES]);
  // Real travel through the world (≈300 units from the street to the garden), not a back-and-forth.
  expect(zs[0] - zs[zs.length - 1]).toBeGreaterThan(250);
  // And back: scrolling up returns along the same path.
  await page.evaluate(() => window.scrollTo(0, 0));
  expect((await settle(page)).place).toBe("city");
});

test("W3 camera motion is continuous while scrolling (speed-capped: no cuts or teleports)", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/");
  await settle(page);
  const samples: Array<{ t: number; u: number }> = [];
  const total = await page.evaluate(() => document.querySelector<HTMLElement>("[data-place-music='ocean']")!.getBoundingClientRect().top + window.scrollY);
  for (let y = 0; y <= total; y += Math.max(120, Math.round(total / 60))) {
    const s = await page.evaluate((yy) => {
      window.scrollTo(0, yy);
      return { t: performance.now(), u: window.__auraJourney?.u ?? 0 };
    }, y);
    samples.push(s);
    await page.waitForTimeout(60);
  }
  expect(samples.length).toBeGreaterThan(20);
  // Even when the page jumps by a whole screen at a time, the camera never moves along the path
  // faster than its cap (3.5 keyframes/s, lib/journey.ts) — i.e. it never cuts or teleports.
  let maxRate = 0;
  for (let i = 1; i < samples.length; i++) {
    const dt = (samples[i].t - samples[i - 1].t) / 1000;
    if (dt > 0.02) maxRate = Math.max(maxRate, Math.abs(samples[i].u - samples[i - 1].u) / dt);
  }
  expect(maxRate).toBeLessThan(3.5 * 1.15);
  // …and it comes to rest where the scroll position says (arrival at each place is checked in W2).
  const end = await settle(page);
  expect(end.u).toBeCloseTo(end.target, 2);
});

test("W4 opening a collection travels to its place without recreating the scene or stopping music", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/playlists/start-here");
  await page.getByTestId("play-all").click();
  await expectPlaying(page);
  await page.evaluate(() => ((document.querySelector("[data-world] canvas") as HTMLCanvasElement & { __m?: number }).__m = 7));
  expect((await settle(page, 45_000)).place).toBe("garden");
  // Client-side navigation to a collection that lives by the ocean.
  await page.evaluate(() => (window as unknown as { next: { router: { push(p: string): void } } }).next.router.push("/playlists/the-script-collection"));
  await page.waitForURL(/the-script-collection/);
  await expect.poll(async () => (await journey(page))?.target).toBe(7);
  expect((await settle(page, 45_000)).place).toBe("ocean");
  await expect(page.locator("[data-world]")).toHaveAttribute("data-env", "the-script-collection");
  expect(await page.evaluate(() => (document.querySelector("[data-world] canvas") as HTMLCanvasElement & { __m?: number }).__m)).toBe(7);
  expect(await page.evaluate(() => window.__auraAudio?.paused)).toBe(false);
});

test("W5 the location menu shows where you are and lets you travel (home: scroll; elsewhere: glide)", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/settings");
  await settle(page);
  if (isMobile(page) || (page.viewportSize()?.width ?? 0) < 1024) {
    await page.getByTestId("journey-pill").click();
    await page.getByRole("list", { name: "World locations" }).getByRole("button", { name: /Rooftop Overlook/ }).click();
  } else {
    await page.getByTestId("journey-nav").getByRole("button", { name: "Rooftop Overlook" }).click();
  }
  expect((await settle(page, 45_000)).place).toBe("rooftop");
  await expect(page).toHaveURL(/\/settings$/); // travelling never navigates away
  if (!isMobile(page) && (page.viewportSize()?.width ?? 0) >= 1024) await expect(page.getByTestId("journey-nav").getByRole("button", { name: "Rooftop Overlook" })).toHaveAttribute("aria-current", "location");
  await page.goto("/");
  await settle(page);
  const y0 = await page.evaluate(() => window.scrollY);
  if ((page.viewportSize()?.width ?? 0) >= 1024) await page.getByTestId("journey-nav").getByRole("button", { name: "Moonlit Ocean" }).click();
  else {
    await page.getByTestId("journey-pill").click();
    await page.getByRole("list", { name: "World locations" }).getByRole("button", { name: /Moonlit Ocean/ }).click();
  }
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y0 + 1000);
  expect((await settle(page, 45_000)).place).toBe("ocean");
});

test("W6 navigation keeps exactly one canvas and frames keep flowing; no page errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await settle(page);
  for (const p of ["/explore", "/albums", "/playlists/midnight-thoughts", "/library", "/"]) {
    await page.evaluate((path) => (window as unknown as { next: { router: { push(p: string): void } } }).next.router.push(path), p);
    await page.waitForURL((u) => u.pathname === p);
    await page.waitForTimeout(500);
  }
  await expect(page.locator("canvas")).toHaveCount(1);
  const f0 = await page.evaluate(() => window.__auraWorldFrames ?? 0);
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => window.__auraWorldFrames ?? 0)).toBeGreaterThan(f0);
  expect(errors).toEqual([]);
});

test("W7 reduced motion: no 3D, a still illustration that follows the current place", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("[data-world]")).toHaveAttribute("data-world", "fallback");
  await expect(page.locator("[data-world] canvas")).toHaveCount(0);
  await expect(page.locator("[data-fallback-place]")).toHaveAttribute("data-fallback-place", "city");
  await scrollToPlace(page, "ocean");
  await expect(page.locator("[data-fallback-place]")).toHaveAttribute("data-fallback-place", "ocean");
  // The app stays fully usable without 3D.
  await page.goto("/playlists/start-here");
  await page.getByTestId("play-all").click();
  await expectPlaying(page);
});

test("W8 the world never blocks taps or clicks on the interface (mobile included)", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("[data-world]")).toHaveCSS("pointer-events", "none");
  await page.locator("[data-place-music='city']").scrollIntoViewIfNeeded();
  const shelf = page.locator("[data-shelf='start']");
  await expect(shelf).toBeVisible({ timeout: 15_000 });
  await shelf.getByRole("button", { name: "Play Alice by GDee" }).click();
  await expectPlaying(page);
  // Clicking UI over the world never produces a world label.
  await expect(page.getByTestId("world-label")).toHaveCount(0);
});

test("P1 frame policy: display rate on home, 30 fps behind a content page, nothing in a background tab", async ({ page }) => {
  const frames = () => page.evaluate(() => window.__auraWorldFrames ?? 0);
  const stats = () => page.evaluate(() => window.__auraFrames);
  // Home: no AURA cap — the world renders at the display's refresh rate (60/90/120 Hz) when the device keeps up.
  await page.goto("/");
  await settle(page);
  await page.mouse.move(400, 300);
  await expect.poll(async () => (await stats())?.cap, { timeout: 10_000 }).toBe("display");
  // Behind a content page (dimmed world, nothing playing, camera at rest): capped at 30.
  await page.goto("/settings");
  await settle(page);
  await expect.poll(async () => (await stats())?.cap, { timeout: 10_000 }).toBe(30);
  const a = await frames();
  await page.waitForTimeout(3000);
  const fps = ((await frames()) - a) / 3;
  expect(fps).toBeLessThanOrEqual(31);
  expect(fps).toBeGreaterThan(0);
  // Background tab: nothing.
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const b = await frames();
  await page.waitForTimeout(1500);
  expect((await frames()) - b).toBeLessThanOrEqual(1);
});

test("P2 the player stays responsive while the world travels", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/playlists/start-here");
  await page.getByTestId("play-all").click();
  await expectPlaying(page);
  // Client-side navigation (music keeps playing), then scroll the journey continuously while pausing.
  await page.evaluate(() => (window as unknown as { next: { router: { push(p: string): void } } }).next.router.push("/"));
  await page.waitForURL((u) => u.pathname === "/");
  await expectPlaying(page);
  // Scroll continuously through the journey while issuing a pause.
  const scroller = page.evaluate(async () => {
    for (let i = 0; i < 40; i++) {
      window.scrollBy(0, 260);
      await new Promise((r) => setTimeout(r, 50));
    }
  });
  await page.waitForTimeout(600);
  const t0 = Date.now();
  await page.locator("[data-testid=player-toggle]:visible").first().click();
  await expect.poll(() => page.evaluate(() => window.__auraAudio?.paused)).toBe(true);
  expect(Date.now() - t0).toBeLessThan(3000);
  await scroller;
  expect(await page.locator("audio").count()).toBeLessThanOrEqual(1);
});

test("P3 no runaway memory growth across repeated journeys", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "performance.memory is Chromium-only");
  test.setTimeout(180_000);
  await page.goto("/");
  await settle(page);
  const heap = () => page.evaluate(() => (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0);
  const down = async () => {
    for (const p of PLACES) {
      await scrollToPlace(page, p);
      await page.waitForTimeout(400);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await settle(page, 45_000);
  };
  await down();
  const h1 = await heap();
  await down();
  await down();
  const h2 = await heap();
  expect(h2 - h1).toBeLessThan(40 * 1024 * 1024);
});
