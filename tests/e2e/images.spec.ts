import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { mockAudius } from "./audius-fixtures";
import { APPLE_DISCOGRAPHY_ON, AUDIUS_ON } from "./helpers";
import { expectPlaying, isMobile, stubPreviews } from "./helpers";
import pinnedManifest from "../../data/album-artwork.json";

/**
 * Artist images, album artwork, fallbacks and discography (2.0 image audit). Real image bytes are
 * served under the real Apple / Wikimedia hostnames (intercepted — no network), so these tests also
 * prove the production CSP allows exactly those hosts.
 */
const PORTRAIT = fs.readFileSync(path.join(process.cwd(), "tests/fixtures/portrait.jpg"));
const COVER = fs.readFileSync(path.join(process.cwd(), "tests/fixtures/cover.jpg"));
const COMMONS = "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/SZA_2018.jpg/960px-SZA_2018.jpg";
const APPLE = "https://is1-ssl.mzstatic.com/image/thumb/Music/aa/bb/cc/600x600bb.jpg";

async function serveImageHosts(page: Page, opts: { brokenCommons?: boolean } = {}) {
  const wiki: string[] = [];
  await page.route(/^https:\/\/upload\.wikimedia\.org\//, (r) => {
    wiki.push(r.request().url());
    return opts.brokenCommons ? r.fulfill({ status: 429, body: "Use thumbnail steps" }) : r.fulfill({ status: 200, body: PORTRAIT, headers: { "Content-Type": "image/jpeg" } });
  });
  await page.route(/^https:\/\/is\d-ssl\.mzstatic\.com\//, (r) => r.fulfill({ status: 200, body: COVER, headers: { "Content-Type": "image/jpeg" } }));
  return wiki;
}

async function stubPortrait(page: Page, artist: string, found: boolean) {
  await page.route(`**/api/artwork/artist?artist=${artist}`, (r) =>
    r.fulfill({
      json: found
        ? { artistId: artist, artistPortraitUrl: COMMONS, source: "wikimedia-commons", attribution: "Photo: Jane Photographer · CC BY-SA 4.0", attributionUrl: "https://commons.wikimedia.org/wiki/File:SZA_2018.jpg", license: "CC BY-SA 4.0", fallbackArtwork: "generated" }
        : { found: false },
    }),
  );
}

/** No <img> on the page is a visible broken image (loaded with zero size but not hidden). */
async function expectNoBrokenImages(page: Page) {
  const broken = await page.$$eval("img", (imgs) =>
    imgs
      .filter((i) => {
        const cs = getComputedStyle(i);
        const visible = cs.display !== "none" && cs.visibility !== "hidden" && Number(cs.opacity) > 0.05 && i.getBoundingClientRect().width > 0;
        return visible && i.complete && i.naturalWidth === 0;
      })
      .map((i) => i.getAttribute("src")),
  );
  expect(broken).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await stubPreviews(page);
});

test("I1 artist photo loads at a standard Wikimedia width, with attribution", async ({ page }) => {
  const wiki = await serveImageHosts(page);
  await stubPortrait(page, "sza", true);
  await page.goto("/artists/sza");
  const art = page.locator("header [data-artist-photo='sza'] [data-art-state]").first();
  await expect(art).toHaveAttribute("data-art-state", "real");
  await expect(page.getByTestId("image-credit")).toContainText("Jane Photographer");
  // Every Wikimedia request uses a standard thumbnail width (the root cause of missing photos).
  expect(wiki.length).toBeGreaterThan(0);
  for (const u of wiki) expect([120, 250, 330, 500, 960]).toContain(Number(u.match(/\/(\d+)px-/)![1]));
  await expectNoBrokenImages(page);
});

test("I2 a broken artist photo URL shows the designed artist fallback, never a broken icon", async ({ page }) => {
  await serveImageHosts(page, { brokenCommons: true });
  await stubPortrait(page, "sza", true);
  await page.goto("/artists/sza");
  const art = page.locator("header [data-artist-photo='sza'] [data-art-state]").first();
  await expect(art).toHaveAttribute("data-art-state", "aura");
  await expect(art.locator("[data-placeholder='artist-overlay']")).toBeAttached();
  await expect(art.locator("[data-placeholder='artist']")).toBeAttached();
  await expect(page.getByTestId("image-credit")).toHaveCount(0);
  await expectNoBrokenImages(page);
});

test("I3 artists without a legitimate photo get a distinct artist placeholder (not album art)", async ({ page }) => {
  await page.goto("/artists");
  const first = page.locator("[data-artist-photo]").first();
  await expect(first.locator("[data-placeholder='artist']")).toBeAttached();
  await expect(first.locator("[data-placeholder='album']")).toHaveCount(0);
  await page.goto("/albums");
  const album = page.locator("[data-album-art]").first();
  await expect(album.locator("[data-placeholder='album']")).toBeAttached();
  await expect(album.locator("[data-placeholder='artist']")).toHaveCount(0);
  await expectNoBrokenImages(page);
});

test("I4 Apple album covers render on albums, album pages, playlists and search", async ({ page }) => {
  await serveImageHosts(page);
  await page.unroute("**/api/artwork/**");
  await page.route("**/api/artwork/**", (r) => {
    const u = new URL(r.request().url());
    if (u.pathname.endsWith("/albums") && u.searchParams.get("artist") === "lany")
      return r.fulfill({ json: { albums: { "lany-malibu-nights": { albumId: "lany-malibu-nights", albumArtworkUrl: APPLE, source: "apple-music", attribution: "Artwork via Apple Music", fallbackArtwork: "generated" } } } });
    return r.fulfill({ json: u.pathname.endsWith("/albums") ? { albums: {} } : u.pathname.endsWith("/discography") ? { releases: [], matched: false } : { found: false } });
  });
  await page.goto("/albums/lany-malibu-nights");
  await expect(page.locator("header [data-album-art='lany-malibu-nights'] [data-art-state]").first()).toHaveAttribute("data-art-state", "real");
  await page.goto("/search?q=malibu");
  // Artwork loads lazily as it nears the viewport.
  await page.locator("[data-album-art='lany-malibu-nights']").first().scrollIntoViewIfNeeded();
  await expect(page.locator("[data-album-art='lany-malibu-nights'] [data-art-state='real']").first()).toBeVisible({ timeout: 15_000 });
  await expectNoBrokenImages(page);
});

test("I11 pinned Apple covers show without any artwork API, each on its own album; unresolved albums fall back", async ({ page }) => {
  const pins = (pinnedManifest as { albums: Record<string, { url: string }> }).albums;
  const seen: string[] = [];
  await page.route(/^https:\/\/is\d-ssl\.mzstatic\.com\//, (r) => {
    seen.push(r.request().url());
    return r.fulfill({ status: 200, body: COVER, headers: { "Content-Type": "image/jpeg" } });
  });
  // Every artwork provider is down: pinned covers must not depend on them.
  await page.unroute("**/api/artwork/**");
  await page.route("**/api/artwork/**", (r) => r.fulfill({ status: 503, json: { error: "down" } }));
  for (const id of ["taylor-swift-fearless", "ed-sheeran-divide-divide", "mariah-carey-music-box", "the-script-science-and-faith"]) {
    await page.goto(`/albums/${id}`);
    const art = page.locator(`header [data-album-art='${id}']`).first();
    await expect(art.locator("[data-art-state]").first()).toHaveAttribute("data-art-state", "real");
    const src = await art.locator("img").first().getAttribute("src");
    // The image shown is this album's pinned cover (possibly resized by sizedImage), never another album's.
    const base = pins[id].url.replace(/\/\d+x\d+bb\.jpg$/, "/");
    expect(src, id).toContain(base);
  }
  // GDee's songs have no album or cover anywhere: AURA's own art, never a borrowed cover.
  await page.goto("/albums/gdee-singles");
  await expect(page.locator("header [data-album-art='gdee-singles'] [data-art-state]").first()).not.toHaveAttribute("data-art-state", "real");
  await expectNoBrokenImages(page);
  expect(seen.length).toBeGreaterThan(0);
});

test("I5 Audius artwork renders across shelves, Now Playing, queue, favorites and recent; broken artwork falls back", async ({ page }) => {
  test.skip(!AUDIUS_ON, "Audius is off by default (NEXT_PUBLIC_AURA_AUDIUS=on to test it)");
  await mockAudius(page);
  await page.goto("/");
  await page.locator("[data-place-music='city']").scrollIntoViewIfNeeded();
  const shelf = page.locator("[data-shelf='trending']");
  await expect(shelf).toHaveAttribute("data-state", "ready", { timeout: 15_000 });
  const rain = shelf.locator("[data-track-id='audius:T1rain'] [data-art-state]").first();
  await expect(rain).toHaveAttribute("data-art-state", "real");
  // Broken artwork (upstream 502) → AURA artwork, never an empty box.
  const tide = shelf.locator("[data-track-id='audius:T2tide'] [data-art-state]").first();
  await expect(tide).toHaveAttribute("data-art-state", "aura");
  // No artwork at all → AURA artwork with the album placeholder underneath.
  await expect(shelf.locator("[data-track-id='audius:T3drift'] [data-placeholder='album']").first()).toBeAttached();
  const card = shelf.locator("[data-track-id='audius:T1rain']");
  await card.hover();
  await card.getByRole("button", { name: "Add to Favorites" }).click();
  await shelf.getByRole("button", { name: "Play Rain on Neon by Nova Lo-Fi" }).click();
  await expectPlaying(page);
  if (!isMobile(page)) {
    // Now Playing (player bar) shows the real cover; upcoming queue items are never blank.
    await expect(page.getByRole("button", { name: /^Open Now Playing/ }).locator("[data-art-state='real']").first()).toBeVisible();
    await page.getByTestId("queue-toggle").first().click();
    const states = await page.locator("[data-testid=queue-item] [data-art-state]").evaluateAll((els) => els.map((e) => e.getAttribute("data-art-state")));
    expect(states.length).toBeGreaterThan(0);
    for (const s of states) expect(["real", "aura", "loading"]).toContain(s);
    await page.keyboard.press("Escape");
  }
  await page.goto("/favorites");
  await expect(page.getByTestId("track-row").filter({ hasText: "Rain on Neon" }).locator("[data-art-state='real']")).toBeVisible();
  await page.goto("/recent");
  await expect(page.getByTestId("track-row").filter({ hasText: "Rain on Neon" }).locator("[data-art-state='real']")).toBeVisible();
  await expectNoBrokenImages(page);
});

test("I6 artist profile: discography from Apple with filters, in-AURA links and track listing", async ({ page }) => {
  test.skip(!APPLE_DISCOGRAPHY_ON, "Apple discography is off by default (NEXT_PUBLIC_AURA_APPLE_DISCOGRAPHY=on to test it)");
  await serveImageHosts(page);
  await page.unroute("**/api/artwork/**");
  await page.route("**/api/artwork/**", (r) => {
    const u = new URL(r.request().url());
    if (u.pathname.endsWith("/discography"))
      return r.fulfill({
        json: {
          matched: true,
          releases: [
            { id: "1", title: "Malibu Nights", type: "album", year: 2018, artworkUrl: APPLE, appleUrl: "https://music.apple.com/album/1", catalogAlbumId: "lany-malibu-nights" },
            { id: "2", title: "a beautiful blur", type: "album", year: 2023, artworkUrl: APPLE, appleUrl: "https://music.apple.com/album/2" },
            { id: "3", title: "ILYSB", type: "single", year: 2015, artworkUrl: APPLE, appleUrl: "https://music.apple.com/album/3" },
          ],
        },
      });
    return r.fulfill({ json: u.pathname.endsWith("/albums") ? { albums: {} } : { found: false } });
  });
  await page.goto("/artists/lany");
  const disc = page.getByTestId("discography");
  await expect(disc).toHaveAttribute("data-state", "ready");
  await expect(disc.getByTestId("release")).toHaveCount(3);
  await expect(disc).toContainText("2023");
  await disc.getByRole("button", { name: "Singles & EPs" }).click();
  await expect(disc.getByTestId("release")).toHaveCount(1);
  await expect(disc.getByTestId("release")).toContainText("ILYSB");
  await expect(disc.getByRole("link", { name: /ILYSB.*Apple Music/ })).toHaveAttribute("href", "https://music.apple.com/album/3");
  await disc.getByRole("button", { name: "All" }).click();
  await disc.getByRole("link", { name: /Malibu Nights.*play in AURA/ }).click();
  await expect(page).toHaveURL(/\/albums\/lany-malibu-nights/);
  await expect(page.getByTestId("track-row").first()).toBeVisible(); // track listing, playable
  await expectNoBrokenImages(page);
});

test("I7 no exact artist match → an honest empty state, no invented releases", async ({ page }) => {
  test.skip(!APPLE_DISCOGRAPHY_ON, "Apple discography is off by default (NEXT_PUBLIC_AURA_APPLE_DISCOGRAPHY=on to test it)");
  await page.goto("/artists/giveon");
  const disc = page.getByTestId("discography");
  await expect(disc.getByTestId("discography-notice")).toContainText("AURA doesn't guess");
  await expect(disc.getByTestId("release")).toHaveCount(0);
});

test("I8 Audius artist profile: picture, tracks, albums & EPs; artists without a picture get the placeholder", async ({ page }) => {
  test.skip(!AUDIUS_ON, "Audius is off by default (NEXT_PUBLIC_AURA_AUDIUS=on to test it)");
  await mockAudius(page);
  await page.goto("/audius/artist/U1nova");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Nova Lo-Fi");
  await expect(page.locator("header [data-image-state]").first()).toHaveAttribute("data-image-state", "real");
  const disc = page.getByTestId("audius-discography");
  await expect(disc).toContainText("Dusk Tapes");
  await expect(disc).toContainText("Night Walk");
  await page.goto("/audius/artist/U2kai");
  const pic = page.locator("header [data-image-state]").first();
  await expect(pic).toHaveAttribute("data-image-state", "placeholder");
  await expect(pic.locator("[data-placeholder='artist']")).toBeAttached();
  await expect(page.getByTestId("audius-discography")).toContainText("hasn't released any albums or EPs");
  await page.goto("/search?q=lofi");
  await expect(page.getByTestId("remote-artist").filter({ hasText: "Kai Waves" }).locator("[data-placeholder='artist']")).toBeAttached({ timeout: 15_000 });
  await expectNoBrokenImages(page);
});

test("I9 artwork keeps a fixed square box (no layout shift) at every viewport", async ({ page }) => {
  await serveImageHosts(page);
  await stubPortrait(page, "sza", true);
  await page.goto("/artists/sza");
  const box = page.locator("header [data-artist-photo='sza']").first();
  // Layout size (offsetWidth/Height) — what layout shift is about; entrance animations use transforms.
  const size = () => box.evaluate((e) => [(e as HTMLElement).offsetWidth, (e as HTMLElement).offsetHeight]);
  const before = await size();
  await expect(box.locator("[data-art-state]").first()).toHaveAttribute("data-art-state", "real");
  const after = await size();
  expect(after).toEqual(before);
  expect(Math.abs(after[0] - after[1])).toBeLessThan(2);
  await page.goto("/albums");
  const sizes = await page.$$eval("[data-album-art] [data-art-state]", (els) => els.slice(0, 12).map((e) => [e.getBoundingClientRect().width, e.getBoundingClientRect().height]));
  for (const [w, h] of sizes) expect(Math.abs(w - h)).toBeLessThan(2);
  const fit = await page.$$eval("[data-album-art] img", (imgs) => imgs.slice(0, 6).map((i) => getComputedStyle(i).objectFit));
  for (const f of fit) expect(f).toBe("cover");
});

test("I10 production image hosts: CSP allows Apple, Wikimedia and same-origin art only", async ({ page }) => {
  const res = await page.goto("/");
  const csp = res!.headers()["content-security-policy"];
  const img = csp.split(";").find((d) => d.trim().startsWith("img-src"))!;
  expect(img).toContain("https://*.mzstatic.com");
  expect(img).toContain("https://upload.wikimedia.org");
  expect(img).not.toMatch(/\shttps:(\s|$)/); // not weakened to any https host
  const blocked = await page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        document.addEventListener("securitypolicyviolation", (e) => resolve(e.violatedDirective.startsWith("img-src")), { once: true });
        const i = new Image();
        i.src = "https://example.com/not-allowed.jpg";
        setTimeout(() => resolve(false), 3000);
      }),
  );
  expect(blocked).toBe(true);
});
