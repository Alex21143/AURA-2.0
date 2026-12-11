import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import { stubAudiusEmpty } from "./audius-fixtures";

/**
 * The preview service (Apple's iTunes Search API) is external, so tests stub /api/preview
 * and serve one of AURA's own royalty-free files as the "preview". This exercises the
 * full resolve → load → play path deterministically and offline.
 */
export async function stubPreviews(page: Page, opts: { unavailable?: string[] } = {}) {
  // Audius is stubbed empty by default (tests that exercise it register mockAudius afterwards, which takes precedence).
  await stubAudiusEmpty(page);
  // Imagery services are external too; default to "nothing found" so the generated fallback is used.
  await page.route("**/api/artwork/**", (route) =>
    route.fulfill({
      json: route.request().url().includes("/albums") ? { albums: {} } : route.request().url().includes("/discography") ? { releases: [], matched: false } : { found: false },
    }),
  );
  // Pinned covers (data/album-artwork.json) load straight from Apple's CDN. Serve a fixture image so tests
  // never depend on the network; tests that need a broken or specific cover register their own route later.
  const pinnedCover = readFileSync(path.join(process.cwd(), "tests/fixtures/cover.jpg"));
  await page.route(/^https:\/\/is\d-ssl\.mzstatic\.com\/image\/thumb\//, (route) => route.fulfill({ status: 200, body: pinnedCover, headers: { "Content-Type": "image/jpeg", "Access-Control-Allow-Origin": "*" } }));
  await page.route("**/api/preview**", async (route) => {
    const url = new URL(route.request().url());
    const title = url.searchParams.get("title") ?? "";
    if (opts.unavailable?.includes(title)) {
      await route.fulfill({ status: 404, json: { error: "No preview available" } });
      return;
    }
    await route.fulfill({
      json: { previewUrl: `/media/Arthur%20Nery/Plorera%20-%20Arthur%20Nery.mp3?preview=${encodeURIComponent(title)}`, trackViewUrl: "https://music.apple.com/" },
    });
  });
}

export const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1440) < 768;

/** Audio element state, read from the single global engine element. */
export async function audioState(page: Page) {
  return page.evaluate(() => {
    const a = window.__auraAudio;
    return {
      exists: !!a,
      count: document.querySelectorAll("audio").length,
      paused: a?.paused ?? true,
      time: a?.currentTime ?? 0,
      src: a?.src ?? "",
      volume: a?.volume ?? 0,
      muted: a?.muted ?? false,
      marker: (a as (HTMLAudioElement & { __testMarker?: string }) | undefined)?.__testMarker,
    };
  });
}

export async function expectPlaying(page: Page) {
  await expect.poll(async () => (await audioState(page)).paused, { timeout: 15_000 }).toBe(false);
  const t0 = (await audioState(page)).time;
  await expect.poll(async () => (await audioState(page)).time, { timeout: 10_000 }).toBeGreaterThan(t0);
}

/**
 * The title the player is showing. The player fades the previous title out before the new one fades
 * in (AnimatePresence mode="wait"), so wait until exactly one title is fully shown before reading it.
 */
export async function currentTitle(page: Page): Promise<string> {
  const loc = page.getByTestId(isMobile(page) ? "mini-title" : "player-title");
  // Settled = one title, fully shown, and it belongs to the track the audio engine holds.
  const settled = async () =>
    (await loc.count()) === 1 &&
    (await loc.first().evaluate((el) => {
      const loaded = document.documentElement.dataset.auraTrack;
      if (loaded && (el as HTMLElement).dataset.trackId !== loaded) return false;
      for (let e: HTMLElement | null = el as HTMLElement; e; e = e.parentElement) if (parseFloat(getComputedStyle(e).opacity) < 0.99) return false;
      return true;
    }));
  const until = Date.now() + 5000;
  while (Date.now() < until && !(await settled())) await page.waitForTimeout(50);
  return (await loc.first().textContent())?.trim() ?? "";
}

/** Navigate with the app's own navigation (client-side), never page.goto. */
export async function navigate(page: Page, label: "Home" | "Search" | "Explore" | "Library" | "Favorites" | "Playlists") {
  if (isMobile(page)) {
    const primary = ["Home", "Search", "Explore", "Library"];
    if (primary.includes(label)) {
      await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: label, exact: true }).click();
    } else {
      await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Library", exact: true }).click();
      await page.getByRole("link", { name: new RegExp(`^${label}`) }).first().click();
    }
  } else {
    await page.locator("aside[aria-label='Primary']").getByRole("link", { name: label, exact: true }).click();
  }
  await page.waitForLoadState("domcontentloaded");
}

export async function dismissHero(page: Page) {
  // The home hero is a tall scroll scene; jump past it so the dashboard is in view.
  await page.evaluate(() => document.getElementById("dashboard")?.scrollIntoView());
}

/** Optional external sources are off by default (lib/features.ts); their tests run only when switched on. */
export const AUDIUS_ON = process.env.NEXT_PUBLIC_AURA_AUDIUS === "on";
export const APPLE_DISCOGRAPHY_ON = process.env.NEXT_PUBLIC_AURA_APPLE_DISCOGRAPHY === "on";
