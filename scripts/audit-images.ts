/**
 * Automated image audit for every catalog artist and album.
 *
 *   npm run images:audit                                # offline checks
 *   npm run images:audit -- --network                   # also fetch every remote image URL
 *   npm run images:audit -- --base-url=http://localhost:3100   # also check a running build serves them
 *   npm run images:audit -- --write                     # also write docs/IMAGE-AUDIT-REPORT.md
 *
 * A *reference* (a manifest entry, a runtime lookup path) is not proof that an image loads; the
 * report keeps them apart. Checks that need a host this machine cannot reach are reported as
 * "not run", never as passed. Exit code 1 when any check fails.
 */
import fs from "node:fs";
import path from "node:path";
import { ALBUMS, ALL_ARTISTS, slugify } from "@/lib/catalog";
import { ARTISTS } from "@/data/artists";
import { WIKIPEDIA_TITLES } from "@/data/artwork";
import { lofiArtFor } from "@/lib/lofiArt";
import { allowedByCsp, imageSize, sameRelease, summarize, UNSTABLE_SOURCE, type AuditRow } from "@/lib/imageAudit";
import type { LocalArtistImage, PinnedAlbumArtwork } from "@/lib/localImages";
import { isFreeLicense } from "@/lib/wikimedia";
import { readBlock } from "@/lib/imageSourcesDoc";
import { renderImageSources } from "./write-image-sources";
import { validateApproval } from "@/lib/artwork/approvals";
import { parseRuntimeProviders } from "@/lib/artwork/config";
import type { ApprovalsFile, ArtworkKind } from "@/lib/artwork/types";
import { TRACK_ROWS } from "@/data/tracks";

const ROOT = path.resolve(__dirname, "..");
const PUBLIC = path.join(ROOT, "public");
const args = new Map(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=") as [string, string]));
const NETWORK = args.has("network");
const BASE = args.get("base-url")?.replace(/\/$/, "");
const ONLY = args.get("only"); // "artists" | "albums" | undefined (both)

const artistManifest = JSON.parse(fs.readFileSync(path.join(ROOT, "data/artist-images.json"), "utf8")) as { artists: Record<string, LocalArtistImage & { author?: string }> };
const albumManifest = JSON.parse(fs.readFileSync(path.join(ROOT, "data/album-artwork.json"), "utf8")) as { albums: Record<string, PinnedAlbumArtwork> };

const approvals = (JSON.parse(fs.readFileSync(path.join(ROOT, "data/artwork-approvals.json"), "utf8")) as ApprovalsFile).records;
const runtime = parseRuntimeProviders(process.env.NEXT_PUBLIC_AURA_ARTWORK_RUNTIME);

/** Audit row for a reviewed approval record, or null if there is none (or it was rejected). */
function approvalRow(kind: ArtworkKind, id: string, name: string): AuditRow | null {
  const r = approvals[`${kind}:${id}`];
  if (!r || r.status === "rejected") return null;
  if (r.status === "pending-review") return { kind, id, name, status: "licensing-review", ref: r.imageUrl || undefined, detail: `pending review: ${r.license ?? r.permission ?? "licence not established"}; AURA fallback shown`, ok: true, source: "approved" };
  const problems = validateApproval(r, { artistIds: new Set(ALL_ARTISTS.map((a) => a.id)), albumIds: new Set(ALBUMS.map((a) => a.id)) });
  let defect: AuditRow["defect"] = problems.some((p) => /too small/.test(p)) ? "small" : problems.length ? "invalid" : undefined;
  if (r.storage === "local") {
    const img = localImage(r.imageUrl);
    if (!img.ok) {
      problems.push(img.detail);
      defect = "missing-file";
    } else {
      if (img.width !== r.width || img.height !== r.height) problems.push(`record says ${r.width}×${r.height}, file is ${img.detail}`);
      if (Math.min(img.width!, img.height!) < 300) {
        problems.push(`file too small (${img.detail})`);
        defect = "small";
      }
    }
  }
  return { kind, id, name, status: problems.length ? "broken" : r.storage === "local" ? "integrated" : "provider-hosted", ref: r.imageUrl, detail: problems.join("; ") || `approved ${r.match.kind} match (${r.width}×${r.height}, ${r.license ?? "permission recorded"})`, ok: problems.length === 0, source: "approved", defect };
}

type Check = { name: string; result: "pass" | "fail" | "not run"; detail: string };
const checks: Check[] = [];
const rows: AuditRow[] = [];
const check = (name: string, ok: boolean | null, detail: string) => checks.push({ name, result: ok === null ? "not run" : ok ? "pass" : "fail", detail });

const fileOf = (webPath: string) => path.join(PUBLIC, webPath.replace(/^\//, ""));

function localImage(webPath: string): { ok: boolean; detail: string; width?: number; height?: number } {
  const f = fileOf(webPath);
  if (!fs.existsSync(f)) return { ok: false, detail: `missing file ${webPath}` };
  const size = imageSize(new Uint8Array(fs.readFileSync(f)));
  if (!size) return { ok: false, detail: `${webPath} is not a readable JPEG/PNG/WebP` };
  return { ok: true, detail: `${size.width}×${size.height} ${size.type}`, width: size.width, height: size.height };
}

async function remoteImage(url: string): Promise<{ ok: boolean | null; detail: string; width?: number; height?: number }> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (res.status === 403 && /proxy|connect_rejected/i.test(res.headers.get("x-deny-reason") ?? (await res.clone().text()).slice(0, 300))) return { ok: null, detail: "blocked by this network" };
    if (!res.ok) return { ok: false, detail: `HTTP ${res.status}` };
    const type = res.headers.get("content-type") ?? "";
    if (!type.startsWith("image/")) return { ok: false, detail: `content-type ${type || "none"}` };
    const size = imageSize(new Uint8Array(await res.arrayBuffer()));
    if (!size) return { ok: false, detail: "unreadable image bytes" };
    return { ok: true, detail: `${size.width}×${size.height}`, width: size.width, height: size.height };
  } catch (e) {
    return { ok: null, detail: `unreachable (${(e as Error).cause ? String((e as Error & { cause: { code?: string } }).cause.code ?? "") || (e as Error).message : (e as Error).message})` };
  }
}

async function main() {
  const realArtists = ALL_ARTISTS.filter((a) => a.id !== "aura-studio");
  const realAlbums = ALBUMS.filter((a) => a.artistId !== "aura-studio");

  // ── 1. Every artist has an image reference ──────────────────────────────────────────────
  for (const a of ONLY === "albums" ? [] : ALL_ARTISTS) {
    const fallback = lofiArtFor({ kind: "artist", id: a.id });
    const fb = localImage(fallback.src);
    if (a.id === "aura-studio") {
      rows.push({ kind: "artist", id: a.id, name: a.name, status: "aura-artwork", ref: fallback.src, detail: "AURA's own project", ok: fb.ok, source: "aura" });
      continue;
    }
    const ar = approvalRow("artist", a.id, a.name);
    if (ar) {
      rows.push(ar);
      continue;
    }
    const l = artistManifest.artists[a.id];
    if (l) {
      const img = localImage(l.file);
      const problems: string[] = [];
      if (!img.ok) problems.push(img.detail);
      if (img.ok && (img.width !== l.width || img.height !== l.height)) problems.push(`manifest says ${l.width}×${l.height}, file is ${img.detail}`);
      if (img.ok && Math.min(img.width!, img.height!) < 300) problems.push(`too small for the 300 px profile hero; needs a higher-resolution photo, not upscaling (${img.detail})`);
      if (path.basename(l.file).split(".")[0] !== a.id) problems.push(`file name ${path.basename(l.file)} does not match artist id`);
      if (!/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(l.sourceUrl)) problems.push("source is not a Commons file page");
      if (!isFreeLicense(l.license)) problems.push(`licence "${l.license}" is not CC/PD`);
      if (!l.attribution) problems.push("no attribution");
      rows.push({ kind: "artist", id: a.id, name: a.name, status: problems.length ? "broken" : "integrated", ref: l.file, detail: problems.join("; ") || img.detail, ok: problems.length === 0, source: "legacy", defect: problems.some((p) => /too small/.test(p)) ? "small" : problems.length ? "invalid" : undefined });
    } else {
      const title = WIKIPEDIA_TITLES[a.id];
      rows.push({
        kind: "artist",
        id: a.id,
        name: a.name,
        status: title && runtime.has("wikimedia") ? "runtime-lookup" : "missing",
        ref: title && runtime.has("wikimedia") ? `/api/artwork/artist?name=… (Wikipedia: ${title})` : fallback.src,
        detail: `no approved photo; ${runtime.has("wikimedia") ? "runtime Commons lookup, then " : ""}placeholder over ${fallback.src}${fb.ok ? "" : " (MISSING)"}`,
        ok: fb.ok,
        source: title && runtime.has("wikimedia") ? "runtime" : "fallback",
      });
    }
  }
  if (ONLY !== "albums") check("artists: every catalog artist has an image reference", rows.filter((r) => r.kind === "artist").every((r) => r.ref), `${ALL_ARTISTS.length} artists (${realArtists.length} real + AURA Studio)`);

  // ── 2. Every album has an image reference ───────────────────────────────────────────────
  for (const al of ONLY === "artists" ? [] : ALBUMS) {
    const fallback = lofiArtFor({ kind: "album", id: al.id });
    const fb = localImage(fallback.src);
    if (al.artistId === "aura-studio") {
      rows.push({ kind: "album", id: al.id, name: `${al.artist} — ${al.title}`, status: "aura-artwork", ref: fallback.src, detail: "AURA's own release", ok: fb.ok, source: "aura" });
      continue;
    }
    const ar = approvalRow("album", al.id, `${al.artist} — ${al.title}`);
    if (ar) {
      rows.push(ar);
      continue;
    }
    const p = albumManifest.albums[al.id];
    if (p?.origin === "manual") {
      const problems: string[] = [];
      const img = p.url.startsWith("/images/albums/") ? localImage(p.url) : { ok: false, detail: `manual cover must be a local file in /images/albums/, got ${p.url}` };
      if (!img.ok) problems.push(img.detail);
      if (img.ok && (img.width !== p.width || img.height !== p.height)) problems.push(`manifest says ${p.width}×${p.height}, file is ${img.detail}`);
      if (img.ok && Math.min(img.width!, img.height!) < 300) problems.push(`too small (${img.detail})`);
      if (path.basename(p.url).split(".")[0] !== al.id) problems.push(`file name ${path.basename(p.url)} does not match album id`);
      if (!p.sourceUrl) problems.push("no original source page recorded");
      else if (UNSTABLE_SOURCE.test(p.sourceUrl)) problems.push("source is an image-search URL, not the original page");
      const cleared = p.licenseCleared === true;
      rows.push({ kind: "album", id: al.id, name: `${al.artist} — ${al.title}`, source: "legacy", status: problems.length ? "broken" : cleared ? "integrated" : "licensing-review", ref: p.url, detail: problems.join("; ") || (cleared ? `manual cover, ${img.detail}` : `manual cover held back: licence "${p.license ?? "not established"}" not cleared`), ok: problems.length === 0 });
      continue;
    }
    if (p) {
      const problems: string[] = [];
      if (!allowedByCsp(p.url)) problems.push(`host not allowed by CSP: ${p.url}`);
      if (!p.visualMatch && !sameRelease({ artistName: p.artistName, collectionName: p.collectionName }, al)) problems.push(`pinned "${p.artistName} — ${p.collectionName}" does not match the catalog album`);
      if (Math.min(p.width, p.height) < 300) problems.push(`too small (${p.width}×${p.height})`);
      if (!/^https:\/\/(music|itunes)\.apple\.com\//.test(p.storeUrl)) problems.push("store link is not an Apple Music page");
      rows.push({ kind: "album", id: al.id, name: `${al.artist} — ${al.title}`, status: problems.length ? "broken" : "provider-hosted", ref: p.url, detail: problems.join("; ") || `Apple collection ${p.collectionId}${p.visualMatch ? ` (checked by eye: ${p.visualMatch.note})` : ""}`, ok: problems.length === 0, source: "legacy", defect: problems.some((x) => /does not match/.test(x)) ? "mismatch" : problems.some((x) => /too small/.test(x)) ? "small" : problems.length ? "invalid" : undefined });
    } else {
      const apple = runtime.has("apple");
      rows.push({ kind: "album", id: al.id, name: `${al.artist} — ${al.title}`, status: apple ? "runtime-lookup" : "missing", ref: apple ? "/api/artwork/albums (Apple, exact artist)" : fallback.src, detail: `no approved cover; ${apple ? "runtime Apple lookup, then " : ""}placeholder over ${fallback.src}${fb.ok ? "" : " (MISSING)"}`, ok: fb.ok, source: apple ? "runtime" : "fallback" });
    }
  }
  if (ONLY !== "artists") check("albums: every catalog album has an image reference", rows.filter((r) => r.kind === "album").every((r) => r.ref), `${ALBUMS.length} albums (${realAlbums.length} real + AURA Originals)`);

  // ── 3. Local files exist, dimensions, associations ──────────────────────────────────────
  const local = rows.filter((r) => r.ref?.startsWith("/images/") && (r.status === "integrated" || r.status === "licensing-review" || r.status === "broken"));
  check("local files exist with the recorded size, ≥300 px, correctly named and licensed", local.every((r) => r.ok), local.length ? `${local.filter((r) => r.ok).length}/${local.length} bundled images OK` : "no bundled photos yet (nothing to check)");
  const unknownArtistKeys = Object.keys(artistManifest.artists).filter((id) => !ARTISTS.some((a) => a.id === id));
  // Albums AURA knows: the current library plus its reference catalog (data/tracks.ts). Covers for
  // reference albums that aren't in the library are kept (they reappear if you add those songs).
  const referenceAlbumIds = new Set(TRACK_ROWS.map(([, ref, album]) => slugify(`${Array.isArray(ref) ? ref[0] : ref} ${album}`)));
  const unknownAlbumKeys = Object.keys(albumManifest.albums).filter((id) => !ALBUMS.some((a) => a.id === id) && !referenceAlbumIds.has(id));
  check("manifest entries belong to catalog items", unknownArtistKeys.length + unknownAlbumKeys.length === 0, [...unknownArtistKeys, ...unknownAlbumKeys].join(", ") || "all keys match catalog ids");
  const orphans = ["images/artists", "images/albums"].flatMap((dir) =>
    fs.existsSync(path.join(PUBLIC, dir))
      ? fs.readdirSync(path.join(PUBLIC, dir)).filter((f) => !f.startsWith(".")).map((f) => `/${dir}/${f}`).filter((f) => !Object.values(artistManifest.artists).some((l) => l.file === f))
      : [],
  )
    .filter((f) => !Object.values(albumManifest.albums).some((p) => p.url === f))
    .filter((f) => !Object.values(approvals).some((r) => r.status === "approved" && r.imageUrl === f));
  check("no unrecorded image files in public/images (nothing bundled without a source record)", orphans.length === 0, orphans.join(", ") || "none");

  // ── 4. Fallbacks ────────────────────────────────────────────────────────────────────────
  const missingFallback = rows.filter((r) => /MISSING/.test(r.detail) || (r.status === "aura-artwork" && !r.ok));
  check("every artist and album resolves to an existing AURA fallback image", missingFallback.length === 0, missingFallback.map((r) => r.id).join(", ") || `${rows.length}/${rows.length} fallbacks present`);
  const placeholders = fs.readFileSync(path.join(ROOT, "components/ui/Placeholders.tsx"), "utf8");
  check("designed placeholders exist (ArtistPlaceholder, AlbumPlaceholder)", /export function ArtistPlaceholder/.test(placeholders) && /export function AlbumPlaceholder/.test(placeholders), "components/ui/Placeholders.tsx; runtime fallback on load errors is exercised by tests/e2e/images.spec.ts I1–I10");

  // ── 5. Production compatibility (CSP) ───────────────────────────────────────────────────
  const nextConfig = fs.readFileSync(path.join(ROOT, "next.config.ts"), "utf8");
  const cspOk = /img-src 'self' data: blob: https:\/\/\*\.mzstatic\.com https:\/\/upload\.wikimedia\.org/.test(nextConfig);
  check("CSP img-src allows self, Apple CDN and Wikimedia (and nothing broader)", cspOk && !/img-src[^`]*\shttps:\s/.test(nextConfig), "next.config.ts");
  const wrongPins = rows.filter((r) => r.kind === "album" && /does not match the catalog album/.test(r.detail));
  check("no pinned cover belongs to a different release (strict artist + title + edition match)", wrongPins.length === 0, wrongPins.map((r) => `${r.name}: ${r.detail}`).join("; ") || `${Object.keys(albumManifest.albums).length} pinned covers checked`);
  // Only images the app actually displays: pending candidates are never shown.
  const remoteRefs = rows.filter((r) => r.ref?.startsWith("http") && r.status !== "licensing-review");
  check("every remote image URL is on a CSP-allowed host", remoteRefs.every((r) => allowedByCsp(r.ref!)), remoteRefs.length ? `${remoteRefs.length} remote URLs` : "no pinned remote URLs yet (nothing to check)");

  // ── 6. Docs in step with manifests ──────────────────────────────────────────────────────
  const docPath = path.join(ROOT, "docs/IMAGE-SOURCES.md");
  const doc = fs.readFileSync(docPath, "utf8");
  const expected = renderImageSources(doc);
  const inStep = readBlock(doc, "artists") === readBlock(expected, "artists") && readBlock(doc, "albums") === readBlock(expected, "albums");
  check("docs/IMAGE-SOURCES.md matches the manifests", inStep, inStep ? `${realArtists.length} artist rows, ${realAlbums.length + 1} album rows` : "run `npm run images:docs`");

  // ── 7. Remote URLs load (network) ───────────────────────────────────────────────────────
  if (NETWORK) {
    if (!remoteRefs.length) {
      const probe = await remoteImage("https://is1-ssl.mzstatic.com/image/thumb/Music/v4/00/00/00/00000000-0000-0000-0000-000000000000/source/100x100bb.jpg");
      check("remote image URLs return usable images", null, `no pinned URLs to fetch; Apple CDN probe: ${probe.ok === null ? probe.detail : "reachable"}`);
    } else {
      let notRun = 0;
      for (const r of remoteRefs) {
        const res = await remoteImage(r.ref!);
        if (res.ok === null) notRun++;
        else if (!res.ok) Object.assign(r, { ok: false, status: "broken", defect: "broken-url", detail: `${r.detail}; ${res.detail}` });
        else if (Math.min(res.width!, res.height!) < 300) Object.assign(r, { ok: false, status: "broken", defect: "small", detail: `${r.detail}; too small (${res.detail})` });
      }
      check("remote image URLs return usable images", notRun === remoteRefs.length ? null : remoteRefs.every((r) => r.ok), notRun ? `${notRun}/${remoteRefs.length} not run (unreachable from here)` : `${remoteRefs.length} fetched`);
    }
  } else {
    check("remote image URLs return usable images", null, "pass --network to fetch them");
  }

  // ── 8. A running build serves them ──────────────────────────────────────────────────────
  if (BASE) {
    let res: Response | null = null;
    try {
      res = await fetch(`${BASE}/`, { signal: AbortSignal.timeout(15000) });
    } catch {
      /* reported below */
    }
    if (!res) check(`server at ${BASE} reachable`, false, "no response");
    else {
      const csp = res.headers.get("content-security-policy") ?? "";
      check("served CSP allows the image hosts", /img-src[^;]*'self'/.test(csp) && /img-src[^;]*mzstatic\.com/.test(csp) && /img-src[^;]*upload\.wikimedia\.org/.test(csp), csp ? csp.match(/img-src[^;]*/)?.[0] ?? "no img-src" : "no CSP header");
      const paths = [...new Set([...rows.filter((r) => r.ref?.startsWith("/images/")).map((r) => r.ref!), ...rows.map((r) => (r.kind === "album" ? lofiArtFor({ kind: "album", id: r.id }) : lofiArtFor({ kind: "artist", id: r.id })).src)])];
      const bad: string[] = [];
      for (const p of paths) {
        const r = await fetch(`${BASE}${p}`, { signal: AbortSignal.timeout(15000) }).catch(() => null);
        if (!r || !r.ok || !(r.headers.get("content-type") ?? "").startsWith("image/")) bad.push(`${p} (${r ? r.status : "no response"})`);
      }
      check("the build serves every local image and fallback", bad.length === 0, bad.join(", ") || `${paths.length} files served as images`);
    }
  } else {
    check("the build serves every local image and fallback", null, "pass --base-url=http://localhost:3100 with `next start` running");
  }

  // ── Report ──────────────────────────────────────────────────────────────────────────────
  const s = summarize(rows, NETWORK);
  const count = (k: AuditRow["kind"], f: (r: AuditRow) => boolean = () => true) => rows.filter((r) => r.kind === k && f(r)).length;
  const lines = [
    `# AURA image audit`,
    ``,
    `Generated ${new Date().toISOString()} by \`npm run images:audit\`${NETWORK ? " --network" : ""}${BASE ? ` --base-url=${BASE}` : ""}.`,
    ``,
    `A reference is where AURA will look for an image; only approved, bundled and pinned images have been inspected, and an HTTP 200 alone never counts as verified. Checks marked "not run" were not executed and are not passes.`,
    ``,
    `| Check | Result | Detail |`,
    `|---|---|---|`,
    ...checks.map((c) => `| ${c.name} | ${c.result === "pass" ? "✅ pass" : c.result === "fail" ? "❌ fail" : "⏸ not run"} | ${c.detail.replace(/\|/g, "\\|")} |`),
    ``,
    `## Counts`,
    ``,
    `Runtime lookups enabled: ${[...runtime].join(", ") || "none"} (NEXT_PUBLIC_AURA_ARTWORK_RUNTIME).`,
    ``,
    `| | Artists | Albums |`,
    `|---|---|---|`,
    `| Total (real + AURA's own) | ${count("artist")} | ${count("album")} |`,
    `| Correctly matched images (approved or verified, all checks pass) | ${count("artist", (r) => (r.status === "integrated" || r.status === "provider-hosted") && r.ok)} | ${count("album", (r) => (r.status === "integrated" || r.status === "provider-hosted") && r.ok)} |`,
    `| Approved local assets | ${count("artist", (r) => r.source === "approved" && r.status === "integrated")} | ${count("album", (r) => r.source === "approved" && r.status === "integrated")} |`,
    `| Approved remote assets | ${count("artist", (r) => r.source === "approved" && r.status === "provider-hosted")} | ${count("album", (r) => r.source === "approved" && r.status === "provider-hosted")} |`,
    `| Legacy verified (Commons bundle / pinned Apple / manual) | ${count("artist", (r) => r.source === "legacy" && r.ok)} | ${count("album", (r) => r.source === "legacy" && r.ok)} |`,
    `| Licensing reviews pending (fallback shown) | ${count("artist", (r) => r.status === "licensing-review")} | ${count("album", (r) => r.status === "licensing-review")} |`,
    `| Unverified matches (runtime lookup only) | ${count("artist", (r) => r.source === "runtime")} | ${count("album", (r) => r.source === "runtime")} |`,
    `| Missing images (AURA fallback only) | ${count("artist", (r) => r.source === "fallback")} | ${count("album", (r) => r.source === "fallback")} |`,
    `| Broken image URLs / missing files | ${count("artist", (r) => r.defect === "broken-url" || r.defect === "missing-file")} | ${count("album", (r) => r.defect === "broken-url" || r.defect === "missing-file")} |`,
    `| Below required dimensions | ${count("artist", (r) => r.defect === "small")} | ${count("album", (r) => r.defect === "small")} |`,
    `| Wrong release matched | ${count("artist", (r) => r.defect === "mismatch")} | ${count("album", (r) => r.defect === "mismatch")} |`,
    `| AURA's own artwork | ${count("artist", (r) => r.source === "aura")} | ${count("album", (r) => r.source === "aura")} |`,
    ``,
    `## Items`,
    ``,
    `| Kind | Item | Status | Reference | Detail |`,
    `|---|---|---|---|---|`,
    ...rows.map((r) => `| ${r.kind} | ${r.name.replace(/\|/g, "\\|")} | ${r.status} | ${r.ref ? `\`${r.ref}\`` : "—"} | ${r.detail.replace(/\|/g, "\\|")} |`),
  ];
  if (args.has("write") && !ONLY) fs.writeFileSync(path.join(ROOT, "docs/IMAGE-AUDIT-REPORT.md"), lines.join("\n") + "\n");

  for (const c of checks) console.log(`${c.result === "pass" ? "✓" : c.result === "fail" ? "✗" : "·"} ${c.name} — ${c.detail}`);
  console.log(`\nArtists ${s.artists.total}: bundled ${s.artists.integrated}, runtime-only ${s.artists.runtime}, AURA ${s.artists.aura}, broken ${s.artists.broken}`);
  console.log(`Albums ${s.albums.total}: pinned ${s.albums.provider}, runtime-only ${s.albums.runtime}, AURA ${s.albums.aura}, broken ${s.albums.broken}`);
  const failed = checks.filter((c) => c.result === "fail").length + s.failures.length;
  console.log(failed ? `\n${failed} problem(s).` : `\nNo failures. ${checks.filter((c) => c.result === "not run").length} check(s) not run.`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error("[audit] crashed:", e);
  process.exit(2);
});
