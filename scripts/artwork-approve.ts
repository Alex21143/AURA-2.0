/**
 * Records a review decision for one artist or album in data/artwork-approvals.json.
 *
 *   # from the review page (candidate #2 of that item):
 *   npm run artwork:approve -- album:taylor-swift-fearless --candidate=2 --status=approved --confirmed --permission="Written permission from …, 2026-12-08"
 *   # an image you found yourself (e.g. via Google Images), checked at its original page:
 *   npm run artwork:approve -- artist:mariah-carey --image-url=https://… --source-page=https://… --license="CC BY-SA 4.0" --rights-holder="Jane Doe" --confirmed --status=approved
 *   # keep for later / reject:
 *   npm run artwork:approve -- album:ben-and-ben-ben-and-ben --candidate=0 --status=pending-review
 *   npm run artwork:approve -- album:ben-and-ben-ben-and-ben --status=rejected --notes="wrong single"
 *
 * Rules:
 *   - "approved" needs --license or --permission, and --confirmed (you looked at it) unless the
 *     album candidate is an exact structured match. Approving never happens automatically.
 *   - Only approved images are downloaded, into public/images/{artists,albums}/<id>.<ext>,
 *     after checking the bytes really are an image of at least 300 px. An existing file is
 *     replaced only after the new one passes those checks.
 *   - --storage=remote is allowed only for hosts the CSP already permits (Wikimedia, Apple).
 */
import fs from "node:fs";
import path from "node:path";
import { ALBUMS, ALL_ARTISTS } from "@/lib/catalog";
import { approvalKey, type ApprovalStatus, type ApprovalsFile, type ArtworkApproval, type ArtworkKind, type Candidate } from "@/lib/artwork/types";
import { MIN_SIDE, validateApproval } from "@/lib/artwork/approvals";
import { imageSize, UNSTABLE_SOURCE } from "@/lib/imageAudit";
import { renderImageSources } from "./write-image-sources";

const ROOT = path.resolve(__dirname, "..");
const FILE = path.join(ROOT, "data/artwork-approvals.json");
const CANDIDATES = path.join(ROOT, "artwork-review/candidates.json");
const DOC = path.join(ROOT, "docs/IMAGE-SOURCES.md");

const argv = process.argv.slice(2);
const key = argv.find((a) => !a.startsWith("--"));
const args = new Map(argv.filter((a) => a.startsWith("--")).map((a) => {
  const i = a.indexOf("=");
  return i < 0 ? [a.slice(2), "true"] : [a.slice(2, i), a.slice(i + 1).replace(/^"|"$/g, "")];
}) as Array<[string, string]>);

const fail = (msg: string): never => {
  console.error(`[approve] ${msg}`);
  process.exit(1);
};

async function download(url: string) {
  const res = await fetch(url, { headers: { "User-Agent": "AURA/2.0 artwork-approve" }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) fail(`download failed: HTTP ${res.status} for ${url}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const size = imageSize(bytes);
  if (!size) fail("the URL did not return a JPEG, PNG or WebP image (is it a page or a search preview?)");
  if (Math.min(size!.width, size!.height) < MIN_SIDE) fail(`image is ${size!.width}×${size!.height}; the shortest side must be at least ${MIN_SIDE}px. Find a larger original (don't upscale).`);
  return { bytes, ...size! };
}

async function main() {
  if (!key || !/^(artist|album):[a-z0-9-]+$/.test(key)) fail("first argument must be artist:<id> or album:<id>");
  const [kind, id] = key!.split(":") as [ArtworkKind, string];
  const artist = kind === "artist" ? ALL_ARTISTS.find((a) => a.id === id) : undefined;
  const album = kind === "album" ? ALBUMS.find((a) => a.id === id) : undefined;
  if (!artist && !album) fail(`${key} is not in the catalog`);
  const status = (args.get("status") ?? "pending-review") as ApprovalStatus;
  if (!["approved", "pending-review", "rejected"].includes(status)) fail("--status must be approved, pending-review or rejected");

  const file = JSON.parse(fs.readFileSync(FILE, "utf8")) as ApprovalsFile;
  const existing = file.records[approvalKey(kind, id)];
  const dir = kind === "artist" ? "artists" : "albums";

  if (status === "rejected") {
    file.records[approvalKey(kind, id)] = { ...(existing ?? { kind, id, storage: "local", imageUrl: "", sourcePage: "", provider: "manual", width: 0, height: 0, retrievedAt: new Date().toISOString(), match: { kind: kind === "artist" ? "artist" : "exact", visuallyConfirmed: false } }), status: "rejected", reviewedAt: new Date().toISOString(), notes: args.get("notes") ?? existing?.notes };
    // A rejected image must not stay bundled.
    for (const f of fs.existsSync(path.join(ROOT, "public/images", dir)) ? fs.readdirSync(path.join(ROOT, "public/images", dir)) : []) if (f.startsWith(`${id}.`)) fs.unlinkSync(path.join(ROOT, "public/images", dir, f));
    fs.writeFileSync(FILE, JSON.stringify(file, null, 2) + "\n");
    fs.writeFileSync(DOC, renderImageSources(fs.readFileSync(DOC, "utf8")));
    console.log(`[approve] ${key} rejected; the AURA fallback is shown.`);
    return;
  }

  // Where the image comes from: a reviewed candidate, or a URL found by hand.
  let c: Candidate | undefined;
  if (args.has("candidate")) {
    if (!fs.existsSync(CANDIDATES)) fail("no artwork-review/candidates.json: run `npm run artwork:discover` first");
    const items = (JSON.parse(fs.readFileSync(CANDIDATES, "utf8")) as { items: Array<{ key: string; candidates: Candidate[] }> }).items;
    c = items.find((i) => i.key === key)?.candidates[Number(args.get("candidate"))];
    if (!c) fail(`candidate #${args.get("candidate")} not found for ${key}`);
    if (c!.verdict === "rejected") fail(`candidate #${args.get("candidate")} was rejected by discovery: ${c!.reasons.join("; ")}`);
  }
  const imageUrl = args.get("image-url") ?? c?.imageUrl;
  const sourcePage = args.get("source-page") ?? c?.sourcePage;
  if (!imageUrl || !/^https:\/\//.test(imageUrl)) fail("an https image URL is required (--candidate or --image-url)");
  if (!sourcePage || !/^https?:\/\//.test(sourcePage)) fail("the original source page is required (--source-page)");
  if (UNSTABLE_SOURCE.test(imageUrl!) || UNSTABLE_SOURCE.test(sourcePage!)) fail("that is an image-search URL. Open the result's original page and use the image and page from there.");

  const license = args.get("license") ?? c?.license;
  const permission = args.get("permission");
  const confirmed = args.get("confirmed") === "true";
  const matchKind = c?.matchKind ?? (kind === "artist" ? "artist" : "exact");
  const storage = (args.get("storage") ?? "local") as "local" | "remote";

  let width = c?.width ?? Number(args.get("width") ?? 0);
  let height = c?.height ?? Number(args.get("height") ?? 0);
  let localUrl: string | undefined;
  let bytes: Uint8Array | undefined;
  let ext = "jpg";
  if (status === "approved") {
    if (!license && !permission) fail("approving needs --license=\"…\" (as stated on the source page) or --permission=\"…\" (who granted it, and when)");
    if (!confirmed && !(kind === "album" && matchKind === "exact" && c?.verdict === "likely")) fail("approving needs --confirmed: open the image and its source page and confirm it shows this artist / this exact release");
    const d = await download(imageUrl!);
    width = d.width;
    height = d.height;
    bytes = d.bytes;
    ext = d.type === "jpeg" ? "jpg" : d.type;
    if (storage === "local") localUrl = `/images/${dir}/${id}.${ext}`;
  }

  const record: ArtworkApproval = {
    kind,
    id,
    status,
    storage,
    imageUrl: localUrl ?? imageUrl!,
    originalImageUrl: imageUrl!,
    sourcePage: sourcePage!,
    provider: c?.provider ?? "manual",
    ...(args.get("rights-holder") ?? c?.creator ? { creator: args.get("rights-holder") ?? c?.creator } : {}),
    ...(license ? { license } : {}),
    ...(args.get("license-url") ?? c?.licenseUrl ? { licenseUrl: args.get("license-url") ?? c?.licenseUrl } : {}),
    ...(permission ? { permission } : {}),
    width,
    height,
    retrievedAt: new Date().toISOString(),
    reviewedAt: new Date().toISOString(),
    match: { kind: matchKind, providerTitle: c?.title, visuallyConfirmed: confirmed },
    ...(args.get("notes") ? { notes: args.get("notes") } : {}),
  };
  const problems = validateApproval(record, { artistIds: new Set(ALL_ARTISTS.map((a) => a.id)), albumIds: new Set(ALBUMS.map((a) => a.id)) });
  // A pending record may lack dimensions; everything else must be valid.
  const blocking = problems.filter((p) => !(status === "pending-review" && /dimensions not recorded|local file must be/.test(p)));
  if (blocking.length) fail(`record not saved:\n  - ${blocking.join("\n  - ")}`);

  if (bytes && localUrl) {
    const target = path.join(ROOT, "public", localUrl);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    // Replace any earlier file for this id only now that the new one has passed every check.
    for (const f of fs.readdirSync(path.dirname(target))) if (f.startsWith(`${id}.`) && f !== path.basename(target)) fs.unlinkSync(path.join(path.dirname(target), f));
    fs.writeFileSync(target, bytes);
  }
  file.records[approvalKey(kind, id)] = record;
  fs.writeFileSync(FILE, JSON.stringify(file, null, 2) + "\n");
  fs.writeFileSync(DOC, renderImageSources(fs.readFileSync(DOC, "utf8")));
  console.log(`[approve] ${key}: ${status}${localUrl ? ` → public${localUrl} (${width}×${height})` : ""}. Run \`npm run images:audit\` to check.`);
}

main().catch((e) => fail(String(e)));
