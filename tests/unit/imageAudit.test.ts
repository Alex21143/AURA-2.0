import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { allowedByCsp, imageSize, sameRelease, summarize, UNSTABLE_SOURCE, type AuditRow } from "@/lib/imageAudit";
import { albumRows, artistRows, readBlock, replaceBlock, STATUS } from "@/lib/imageSourcesDoc";

const bytes = (p: string) => new Uint8Array(fs.readFileSync(path.resolve(__dirname, "../..", p)));

describe("imageSize", () => {
  it("reads JPEG dimensions", () => {
    expect(imageSize(bytes("tests/fixtures/portrait.jpg"))).toEqual({ width: 500, height: 500, type: "jpeg" });
    expect(imageSize(bytes("tests/fixtures/cover.jpg"))).toEqual({ width: 600, height: 600, type: "jpeg" });
  });
  it("reads PNG and WebP dimensions", () => {
    expect(imageSize(bytes("public/icons/icon-192.png"))).toEqual({ width: 192, height: 192, type: "png" });
    expect(imageSize(bytes("public/artwork/lofi/moonlight-0.webp"))).toMatchObject({ width: 640, height: 640, type: "webp" });
  });
  it("rejects non-images", () => {
    expect(imageSize(new TextEncoder().encode("<html>403 Forbidden</html>"))).toBeNull();
    expect(imageSize(new Uint8Array([0xff, 0xd8, 0x00]))).toBeNull();
  });
});

describe("allowedByCsp", () => {
  it("allows same-origin, Apple CDN and Wikimedia uploads only", () => {
    expect(allowedByCsp("/images/artists/sza.jpg")).toBe(true);
    expect(allowedByCsp("https://is1-ssl.mzstatic.com/image/thumb/a/600x600bb.jpg")).toBe(true);
    expect(allowedByCsp("https://upload.wikimedia.org/wikipedia/commons/a/ab/x.jpg")).toBe(true);
    expect(allowedByCsp("https://encrypted-tbn0.gstatic.com/images?q=x")).toBe(false);
    expect(allowedByCsp("https://evil.com/mzstatic.com/x.jpg")).toBe(false);
  });
});

describe("sameRelease", () => {
  const album = { artist: "LANY", title: "Malibu Nights" };
  it("pins only the exact release, not an edition", () => {
    expect(sameRelease({ artistName: "LANY", collectionName: "Malibu Nights" }, album)).toBe(true);
    expect(sameRelease({ artistName: "LANY", collectionName: "Malibu Nights (Deluxe)" }, album)).toBe(false);
  });
  it("rejects other artists and other albums", () => {
    expect(sameRelease({ artistName: "Lana Del Rey", collectionName: "Malibu Nights" }, album)).toBe(false);
    expect(sameRelease({ artistName: "LANY", collectionName: "gg bb xx" }, album)).toBe(false);
    expect(sameRelease({}, album)).toBe(false);
  });
});

describe("summarize", () => {
  it("keeps references apart from verified images", () => {
    const rows: AuditRow[] = [
      { kind: "artist", id: "a", name: "A", status: "runtime-lookup", ref: "/api", detail: "", ok: true },
      { kind: "artist", id: "b", name: "B", status: "integrated", ref: "/images/artists/b.jpg", detail: "", ok: true },
      { kind: "album", id: "c", name: "C", status: "broken", ref: "https://x", detail: "HTTP 404", ok: false },
    ];
    const s = summarize(rows, false);
    expect(s.artists).toMatchObject({ total: 2, integrated: 1, runtime: 1 });
    expect(s.albums).toMatchObject({ total: 1, broken: 1 });
    expect(s.failures.map((r) => r.id)).toEqual(["c"]);
  });
});

describe("IMAGE-SOURCES rendering", () => {
  it("never marks an uninspected artist as verified", () => {
    const [row] = artistRows([{ id: "sza", name: "SZA", wikipediaTitle: "SZA" }], {}, [], "not sourced");
    expect(row).toContain(STATUS.fallback);
    expect(row).not.toContain(STATUS.verified);
  });
  it("flags licence problems for review", () => {
    const [row] = artistRows([{ id: "x", name: "X" }], {}, [{ id: "x", reason: "licence “All rights reserved” is not free" }], "");
    expect(row).toContain(STATUS.review);
  });
  it("marks bundled photos verified and requiring attribution", () => {
    const [row] = artistRows(
      [{ id: "sza", name: "SZA" }],
      { sza: { file: "/images/artists/sza.jpg", width: 500, height: 600, attribution: "Photo: Jane · CC BY 2.0", sourceUrl: "https://commons.wikimedia.org/wiki/File:SZA.jpg", license: "CC BY 2.0", author: "Jane", attributionRequired: true } },
      [],
      "",
    );
    expect(row).toContain(`${STATUS.verified} · ${STATUS.attribution}`);
    expect(row).toContain("Local");
  });
  it("marks pinned covers provider-hosted and verified", () => {
    const album = { id: "lany-mn", title: "Malibu Nights", artist: "LANY", artistId: "lany", year: 2018 };
    const pinned = { url: "https://is1-ssl.mzstatic.com/a/600x600bb.jpg", width: 600, height: 600, collectionId: 1, collectionName: "Malibu Nights", artistName: "LANY", storeUrl: "https://music.apple.com/us/album/1", verifiedAt: "2026-12-08T00:00:00Z" };
    expect(albumRows([album], { "lany-mn": pinned }, [], "")[0]).toContain(STATUS.provider);
    expect(albumRows([album], {}, [], "not pinned")[0]).toContain(STATUS.fallback);
  });
  it("holds manual covers for licensing review until cleared", () => {
    const album = { id: "taylor-swift-fearless", title: "Fearless", artist: "Taylor Swift", artistId: "taylor-swift", year: 2008 };
    const manual = { origin: "manual" as const, url: "/images/albums/taylor-swift-fearless.jpg", width: 1000, height: 1000, collectionId: 0, collectionName: "Fearless", artistName: "Taylor Swift", storeUrl: "", sourceUrl: "https://example.org/release/fearless", creator: "Label", license: "unknown", verifiedAt: "2026-12-08T00:00:00Z" };
    expect(albumRows([album], { [album.id]: manual }, [], "")[0]).toContain(STATUS.review);
    expect(albumRows([album], { [album.id]: { ...manual, licenseCleared: true } }, [], "")[0]).toContain(STATUS.verified);
  });
  it("recognises image-search URLs as unstable sources", () => {
    expect(UNSTABLE_SOURCE.test("https://www.google.com/imgres?imgurl=x")).toBe(true);
    expect(UNSTABLE_SOURCE.test("https://encrypted-tbn0.gstatic.com/images?q=x")).toBe(true);
    expect(UNSTABLE_SOURCE.test("https://www.edsheeran.com/music")).toBe(false);
  });
  it("replaces and reads marked blocks", () => {
    const doc = "a\n<!-- t:start -->\nold\n<!-- t:end -->\nb";
    const out = replaceBlock(doc, "t", "new");
    expect(readBlock(out, "t")).toBe("new");
    expect(out.startsWith("a\n") && out.endsWith("\nb")).toBe(true);
    expect(() => replaceBlock("x", "t", "y")).toThrow();
  });
});
