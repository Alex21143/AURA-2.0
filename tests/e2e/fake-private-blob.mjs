// Test-only stand-in for a PRIVATE Vercel Blob store, for tests/e2e/private.spec.ts.
// Serves ./music (or --dir) at /music/<path>, only with `Authorization: Bearer <token>`, streaming
// from disk with single-range support, like the real store. Never used by the app itself.
//   node tests/e2e/fake-private-blob.mjs --port=4600 --token=vercel_blob_rw_fake_x [--dir=music]
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split("=").slice(1).join("=") ?? d;
const port = Number(arg("port", "4600"));
const token = arg("token", "");
const root = path.resolve(arg("dir", "music"));
let requests = 0;

http
  .createServer((req, res) => {
    requests++;
    if (req.url === "/__stats") return res.end(JSON.stringify({ requests }));
    if (!token || req.headers.authorization !== `Bearer ${token}`) return res.writeHead(403).end("forbidden");
    const url = new URL(req.url, "http://x");
    const rel = decodeURIComponent(url.pathname).replace(/^\/music\//, "");
    const abs = path.resolve(root, rel);
    if (!abs.startsWith(root + path.sep) || !fs.existsSync(abs) || !fs.statSync(abs).isFile()) return res.writeHead(404).end("not found");
    const size = fs.statSync(abs).size;
    const type = /\.mp3$/i.test(abs) ? "audio/mpeg" : /\.png$/i.test(abs) ? "image/png" : "image/jpeg";
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
    if (!m) {
      res.writeHead(200, { "Content-Type": type, "Content-Length": size, "Accept-Ranges": "bytes", ETag: `"${size}"` });
      return fs.createReadStream(abs).pipe(res);
    }
    let start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    let end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start >= size) return res.writeHead(416, { "Content-Range": `bytes */${size}` }).end();
    res.writeHead(206, { "Content-Type": type, "Content-Length": end - start + 1, "Content-Range": `bytes ${start}-${end}/${size}`, "Accept-Ranges": "bytes", ETag: `"${size}"` });
    fs.createReadStream(abs, { start, end }).pipe(res);
  })
  .listen(port, "127.0.0.1", () => console.log(`fake private blob store on :${port} serving ${root}`));
