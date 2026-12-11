import { expect, test } from "@playwright/test";
import { audioState } from "./helpers";

/**
 * Private music, end to end in a real browser, against the production build running with:
 *   AURA_MEDIA_STORE=blob, BLOB_READ_WRITE_TOKEN, VERCEL_BLOB_API_URL → tests/e2e/fake-private-blob.mjs
 *   AURA_ACCESS_PASSWORD, AURA_SESSION_SECRET
 * so the real /media route reads through the real @vercel/blob SDK from a private-style store.
 * Run with AURA_E2E_PRIVATE=1 and AURA_E2E_PASSWORD (skipped otherwise). Real Vercel Blob isn't used.
 */
const ON = process.env.AURA_E2E_PRIVATE === "1";
const PASSWORD = process.env.AURA_E2E_PASSWORD ?? "";
const ALICE = "/media/Gdee/GDEE%20-%20Alice.mp3";

test.skip(!ON, "private-storage run only (AURA_E2E_PRIVATE=1)");

test("X1 a signed-out visitor is sent to sign in and can't fetch any song", async ({ page, request }) => {
  const res = await request.get(ALICE, { headers: { range: "bytes=0-99" } });
  expect(res.status()).toBe(401);
  expect(res.headers()["cache-control"]).toContain("no-store");
  await page.goto("/library");
  await expect(page).toHaveURL(/\/signin\?next=%2Flibrary/);
  await page.getByLabel("Passphrase").fill("wrong passphrase");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("signin-form").getByRole("alert")).toContainText("isn't right");
  const after = await page.request.get(ALICE, { headers: { range: "bytes=0-99" } });
  expect(after.status()).toBe(401);
});

test("X2 after signing in, Alice plays in full from private storage, seeks, and the next song plays", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/signin?next=/library");
  await page.getByLabel("Passphrase").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/library$/);
  const cookie = (await page.context().cookies()).find((c) => c.name === "aura_session");
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Lax");

  await page.goto("/");
  await page.getByTestId("hero-play").click();
  await expect.poll(async () => (await audioState(page)).paused, { timeout: 20_000 }).toBe(false);
  const a = await audioState(page);
  expect(a.src).toContain(ALICE);
  await expect.poll(() => page.evaluate(() => window.__auraAudio?.duration ?? 0), { timeout: 15_000 }).toBeGreaterThan(190); // full 3:20, not a preview
  // Seek deep into the song: the browser range-requests the middle of the file through /media.
  await page.evaluate(() => (window.__auraAudio!.currentTime = 150));
  await expect.poll(async () => (await audioState(page)).time, { timeout: 15_000 }).toBeGreaterThan(151);
  expect((await audioState(page)).paused).toBe(false);
  // Let it finish on its own: the next song starts, also from private storage.
  await page.evaluate(() => (window.__auraAudio!.currentTime = window.__auraAudio!.duration - 3));
  await expect.poll(async () => (await audioState(page)).src, { timeout: 20_000 }).not.toContain(ALICE);
  await expect.poll(async () => (await audioState(page)).paused, { timeout: 15_000 }).toBe(false);
  expect((await audioState(page)).src).toContain("/media/");
});

test("X3 signing out on one device stops its access", async ({ page }) => {
  await page.goto("/signin");
  await page.getByLabel("Passphrase").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/$/);
  expect((await page.request.get(ALICE, { headers: { range: "bytes=0-99" } })).status()).toBe(206);
  await page.goto("/settings");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/signin/);
  expect((await page.request.get(ALICE, { headers: { range: "bytes=0-99" } })).status()).toBe(401);
});

test("X4 a long song plays straight through several 4 MB pieces without stalling", async ({ page }) => {
  test.setTimeout(120_000);
  test.skip((page.viewportSize()?.width ?? 0) < 1024, "one size is enough: the pieces are fetched by the same audio element everywhere");
  await page.goto("/signin?next=/search%3Fq%3DAll%2520Too%2520Well");
  await page.getByLabel("Passphrase").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByTestId("track-row").filter({ hasText: "All Too Well" }).first().getByRole("button", { name: /Play All Too Well/ }).first().click();
  await expect.poll(async () => (await audioState(page)).src, { timeout: 20_000 }).toContain("All%20Too%20Well");
  await expect.poll(async () => (await audioState(page)).paused, { timeout: 20_000 }).toBe(false);
  // 14.7 MB, 10:12 → about 24 KB per second of audio, so a 4 MB piece is about 2:50 of music.
  // Play at 16× and require it to get past 7:00 (two piece boundaries) on its own, without seeking.
  await page.evaluate(() => (window.__auraAudio!.playbackRate = 16));
  await expect.poll(async () => (await audioState(page)).time, { timeout: 60_000, intervals: [1000] }).toBeGreaterThan(420);
  expect((await audioState(page)).paused).toBe(false);
});
