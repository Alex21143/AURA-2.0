/**
 * Upload your music library to a PRIVATE Vercel Blob store. The deployed AURA streams it through its
 * own signed-in /media route; no song ever gets a public URL. Full steps: docs/DEPLOY.md.
 *
 *   1. Vercel → your project → Storage → Create → Blob, choose PRIVATE access, connect it to the project.
 *   2. Copy the store's read-write token into .env.local:  BLOB_READ_WRITE_TOKEN=vercel_blob_rw_…
 *   3. npm run music:import       (builds data/library.json from music/)
 *   4. npm run music:upload -- --dry-run   (lists what would be uploaded; no token needed)
 *   5. npm run music:upload       (this script)
 *
 * Files keep their library paths under music/ (no random suffix), so data/library.json and the store
 * always agree. A file already in the store with the same size is skipped, so re-running after adding
 * songs only uploads the new ones; a file whose size changed is overwritten. Large files go up in
 * parts (multipart). The token stays on your machine: never NEXT_PUBLIC_, never committed.
 */
import fs from "node:fs";
import path from "node:path";
import { BlobNotFoundError, head, put } from "@vercel/blob";

const ROOT = path.resolve(__dirname, "..");
const dirArg = process.argv.find((a) => a.startsWith("--dir="))?.slice(6);
const MUSIC = path.resolve(ROOT, dirArg ?? "music");
const dryRun = process.argv.includes("--dry-run");
const TOKEN = process.env.BLOB_READ_WRITE_TOKEN;
/** Always private. There is deliberately no option for public uploads. */
const ACCESS = "private" as const;
const CONCURRENCY = 4;
const MULTIPART_FROM = 8 * 1024 * 1024;

const TYPES: Record<string, string> = { ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".mp4": "audio/mp4", ".aac": "audio/aac", ".flac": "audio/flac", ".wav": "audio/wav", ".ogg": "audio/ogg", ".oga": "audio/ogg", ".opus": "audio/ogg", ".webm": "audio/webm", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

const mb = (n: number) => `${(n / 1e6).toFixed(1)} MB`;

async function main() {
  const lib = JSON.parse(fs.readFileSync(path.join(ROOT, "data/library.json"), "utf8")) as { tracks: Array<{ file: string; cover?: string }>; artistImages: Record<string, string> };
  const files = [...new Set([...lib.tracks.flatMap((t) => [t.file, ...(t.cover ? [t.cover] : [])]), ...Object.values(lib.artistImages)])];
  const missing = files.filter((f) => !fs.existsSync(path.join(MUSIC, f)));
  if (missing.length) {
    console.error(`[upload] ${missing.length} files listed in data/library.json are not in ${MUSIC}:\n  ${missing.slice(0, 10).join("\n  ")}\nRun npm run music:import first.`);
    process.exit(1);
  }
  const sizes = new Map(files.map((f) => [f, fs.statSync(path.join(MUSIC, f)).size]));
  const totalBytes = [...sizes.values()].reduce((a, b) => a + b, 0);
  const audio = files.filter((f) => TYPES[path.extname(f).toLowerCase()]?.startsWith("audio/")).length;
  console.log(`[upload] ${files.length} files (${audio} songs, ${files.length - audio} pictures), ${mb(totalBytes)} → private Blob store, under music/`);
  if (dryRun) {
    for (const f of files.slice(0, 5)) console.log(`  music/${f}  (${mb(sizes.get(f)!)}, ${TYPES[path.extname(f).toLowerCase()]})`);
    if (files.length > 5) console.log(`  … and ${files.length - 5} more`);
    console.log("[upload] dry run: nothing was uploaded.");
    return;
  }
  if (!TOKEN) {
    console.error("[upload] BLOB_READ_WRITE_TOKEN is not set. Create a PRIVATE Blob store in Vercel (Storage → Blob), copy its read-write token into .env.local, and run again.");
    process.exit(1);
  }

  let uploaded = 0;
  let skipped = 0;
  let done = 0;
  let sentBytes = 0;
  const started = Date.now();
  const queue = [...files];
  const worker = async () => {
    for (let f = queue.shift(); f; f = queue.shift()) {
      const abs = path.join(MUSIC, f);
      const size = sizes.get(f)!;
      const pathname = `music/${f}`;
      try {
        const existing = await head(pathname, { token: TOKEN });
        if (existing.size === size) {
          skipped++;
          done++;
          continue;
        }
      } catch (e) {
        if (!(e instanceof BlobNotFoundError)) throw e;
      }
      await put(pathname, fs.createReadStream(abs), {
        access: ACCESS,
        token: TOKEN,
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: TYPES[path.extname(f).toLowerCase()] ?? "application/octet-stream",
        cacheControlMaxAge: 60 * 60 * 24 * 365,
        multipart: size > MULTIPART_FROM,
      });
      uploaded++;
      done++;
      sentBytes += size;
      const secs = (Date.now() - started) / 1000;
      console.log(`[upload] ${done}/${files.length}  ${f}  (${mb(size)}; ${mb(sentBytes)} sent, ${(sentBytes / 1e6 / Math.max(secs, 1)).toFixed(1)} MB/s)`);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  console.log(`[upload] done: ${uploaded} uploaded, ${skipped} already there (same size), ${files.length} in the library.`);
  console.log(
    "\nNext (docs/DEPLOY.md): in Vercel → Settings → Environment Variables make sure AURA_ACCESS_PASSWORD and\n" +
      "AURA_SESSION_SECRET are set (and BLOB_READ_WRITE_TOKEN, which connecting the store adds), then redeploy.\n" +
      "Do NOT set NEXT_PUBLIC_AURA_MEDIA_BASE: the songs are private and are only streamed through /media.\n",
  );
}

main().catch((e) => {
  const msg = (e as Error).message ?? String(e);
  console.error("[upload] failed:", msg);
  if (/access|public|private/i.test(msg)) console.error("[upload] Is the Blob store set to PRIVATE access? This script only uploads privately.");
  process.exit(1);
});
