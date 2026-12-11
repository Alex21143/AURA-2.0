import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken } from "@/lib/server/auth";
import { BLOB_CHUNK } from "@/lib/server/mediaStore";
import { GET, HEAD } from "../../app/media/[...path]/route";
import { POST as LOGIN } from "../../app/api/auth/login/route";
import { POST as LOGOUT } from "../../app/api/auth/logout/route";
import { GET as SESSION } from "../../app/api/auth/session/route";

/**
 * /media end to end at the route-handler level:
 *  - local mode: real files in a temporary music folder;
 *  - private Blob mode: the REAL @vercel/blob SDK talking HTTP to a fake private store on 127.0.0.1
 *    (via the SDK's own VERCEL_BLOB_API_URL emulator override). The fake store requires the bearer
 *    token, streams in 64 KB chunks and honours Range like a CDN, or (one mode) ignores it.
 * Real Vercel Blob is NOT contacted by these tests.
 */

const KEYS = ["AURA_ACCESS_PASSWORD", "AURA_SESSION_SECRET", "AURA_MEDIA_STORE", "VERCEL", "BLOB_READ_WRITE_TOKEN", "VERCEL_BLOB_API_URL", "VERCEL_OIDC_TOKEN", "BLOB_STORE_ID"];
const saved: Record<string, string | undefined> = {};
const PASSWORD = "a long private passphrase";
const SECRET = "k".repeat(48);
const TOKEN = "vercel_blob_rw_teststore123_secretpart";

const SONG = "Artist Name/Song – Café #1.mp3";
const big = Buffer.from(Uint8Array.from({ length: 3 * 1024 * 1024 + 123 }, (_, i) => (i * 7) % 256));
const cover = Buffer.from("fake jpeg bytes");
const LONG = "Artist Name/A Very Long Song.mp3";
const huge = Buffer.from(Uint8Array.from({ length: 9 * 1024 * 1024 + 7 }, (_, i) => (i * 13) % 256));

/** A temporary app folder: <tmp>/music is what /media serves in local mode. */
let appDir: string;
let dir: string;
let store: http.Server;
let storeUrl: string;
let ignoreRange = false;
/** Send like a real network (64 KB every 5 ms) so cancellation can be observed. */
let slow = false;
/**
 * Every request the fake store receives, tagged with the test that made it. Assertions only look at
 * the current test's own requests: a download cancelled at the end of one test can report its close
 * a moment later, and must never be counted against the next test.
 */
interface StoreRequest {
  test: number;
  auth: string;
  range: string;
  /** Body bytes written (set when the connection closes). */
  sent?: number;
  /** Closed before the whole body had been written. */
  cutShort?: boolean;
  closed: boolean;
}
const requests: StoreRequest[] = [];
let testNo = 0;
const mine = () => requests.filter((r) => r.test === testNo);
const seenAuth = () => mine().map((r) => r.auth);
/** Waits until all of this test's store connections have closed, then returns them. */
async function settled(timeoutMs = 3000): Promise<StoreRequest[]> {
  const until = Date.now() + timeoutMs;
  while (mine().some((r) => !r.closed)) {
    if (Date.now() > until) throw new Error(`store requests still open: ${JSON.stringify(mine().filter((r) => !r.closed))}`);
    await new Promise((r) => setTimeout(r, 10));
  }
  return mine();
}

beforeAll(async () => {
  appDir = fs.mkdtempSync(path.join(os.tmpdir(), "aura-app-"));
  dir = path.join(appDir, "music");
  fs.mkdirSync(dir);
  fs.mkdirSync(path.join(dir, "Artist Name"), { recursive: true });
  fs.mkdirSync(path.join(dir, ".covers"), { recursive: true });
  fs.writeFileSync(path.join(dir, SONG), big);
  fs.writeFileSync(path.join(dir, ".covers", "a.jpg"), cover);
  fs.writeFileSync(path.join(dir, ".secret.mp3"), "hidden");
  fs.writeFileSync(path.join(appDir, "outside-aura.mp3"), "outside");

  const files = new Map<string, Buffer>([[`/music/${SONG}`, big], [`/music/${LONG}`, huge], ["/music/.covers/a.jpg", cover]]);
  store = http.createServer((req, res) => {
    const record: StoreRequest = { test: testNo, auth: req.headers.authorization ?? "", range: req.headers.range ?? "", closed: false };
    requests.push(record);
    res.on("close", () => (record.closed = true));
    if (req.headers.authorization !== `Bearer ${TOKEN}`) return res.writeHead(403).end("forbidden");
    const body = files.get(decodeURIComponent((req.url ?? "").split("?")[0]));
    if (!body) return res.writeHead(404).end("not found");
    let start = 0;
    let end = body.length - 1;
    let status = 200;
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
    if (m && !ignoreRange) {
      if (m[1]) {
        start = Number(m[1]);
        if (m[2]) end = Math.min(Number(m[2]), body.length - 1);
      } else start = Math.max(0, body.length - Number(m[2]));
      if (start >= body.length) return res.writeHead(416, { "Content-Range": `bytes */${body.length}` }).end();
      status = 206;
    }
    res.writeHead(status, {
      "Content-Type": "audio/mpeg",
      "Content-Length": String(end - start + 1),
      ETag: '"etag-1"',
      "Accept-Ranges": "bytes",
      ...(status === 206 ? { "Content-Range": `bytes ${start}-${end}/${body.length}` } : {}),
    });
    let pos = start;
    let count = 0;
    let finished = false;
    const pump = () => {
      while (pos <= end) {
        if (res.destroyed) return;
        const chunk = body.subarray(pos, Math.min(pos + 65536, end + 1));
        pos += chunk.length;
        count += chunk.length;
        const ok = res.write(chunk);
        if (slow) return void setTimeout(pump, 5);
        if (!ok) return void res.once("drain", pump);
      }
      finished = true;
      res.end();
    };
    res.on("close", () => {
      record.sent = count;
      record.cutShort = !finished;
    });
    pump();
  });
  await new Promise<void>((r) => store.listen(0, "127.0.0.1", r));
  storeUrl = `http://127.0.0.1:${(store.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise((r) => store.close(r));
  fs.rmSync(appDir, { recursive: true, force: true });
});

beforeEach(() => {
  KEYS.forEach((k) => ((saved[k] = process.env[k]), delete process.env[k]));
  ignoreRange = false;
  slow = false;
  testNo++;
});
afterEach(async () => {
  // Let this test's cancelled downloads finish closing before the next test starts.
  await settled();
  KEYS.forEach((k) => (saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k])));
  vi.restoreAllMocks();
});

const seg = (rel: string) => rel.split("/").map(encodeURIComponent);
async function call(rel: string | string[], init: { method?: string; range?: string; cookie?: string } = {}) {
  const segments = Array.isArray(rel) ? rel : seg(rel);
  const req = new Request(`https://aura.example/media/${segments.join("/")}`, {
    method: init.method ?? "GET",
    headers: { ...(init.range ? { range: init.range } : {}), ...(init.cookie ? { cookie: init.cookie } : {}) },
  });
  const handler = req.method === "HEAD" ? HEAD : GET;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return handler(req as any, { params: Promise.resolve({ path: segments }) });
}
const bytes = async (res: Response) => Buffer.from(await res.arrayBuffer());

function localMode() {
  process.env.AURA_MEDIA_STORE = "local";
  vi.spyOn(process, "cwd").mockReturnValue(appDir);
}
function blobMode() {
  process.env.AURA_MEDIA_STORE = "blob";
  process.env.BLOB_READ_WRITE_TOKEN = TOKEN;
  process.env.VERCEL_BLOB_API_URL = storeUrl;
  process.env.AURA_ACCESS_PASSWORD = PASSWORD;
  process.env.AURA_SESSION_SECRET = SECRET;
}
const session = () => `aura_session=${createSessionToken()}`;

for (const mode of ["local", "blob"] as const) {
  describe(`/media streaming — ${mode === "local" ? "local ./music" : "private Blob (fake store, real SDK)"}`, () => {
    const setup = () => {
      if (mode === "local") {
        localMode();
        process.env.AURA_ACCESS_PASSWORD = PASSWORD; // exercise auth in local mode too
        process.env.AURA_SESSION_SECRET = SECRET;
      } else blobMode();
      return session();
    };

    it("refuses requests without a valid session (401), and with a forged one", async () => {
      setup();
      const res = await call(SONG);
      expect(res.status).toBe(401);
      expect(res.headers.get("cache-control")).toContain("no-store");
      expect((await call(SONG, { cookie: "aura_session=v1.9999999999.forged" })).status).toBe(401);
      if (mode === "blob") expect(seenAuth()).toEqual([]); // the store was never even asked
    });

    it("streams the whole file (200) with length, type and private caching headers", async () => {
      const cookie = setup();
      const res = await call(SONG, { cookie });
      expect(res.status).toBe(200);
      expect(res.headers.get("content-length")).toBe(String(big.length));
      expect(res.headers.get("content-type")).toBe("audio/mpeg");
      expect(res.headers.get("accept-ranges")).toBe("bytes");
      expect(res.headers.get("cache-control")).toBe("private, no-store, max-age=0");
      expect(res.headers.get("vary")).toBe("Cookie");
      expect((await bytes(res)).equals(big)).toBe(true);
    });

    it("serves partial ranges (206) anywhere in the file, including open and suffix ranges", async () => {
      const cookie = setup();
      const mid = await call(SONG, { cookie, range: "bytes=2000000-2000999" });
      expect(mid.status).toBe(206);
      expect(mid.headers.get("content-range")).toBe(`bytes 2000000-2000999/${big.length}`);
      expect(mid.headers.get("content-length")).toBe("1000");
      expect((await bytes(mid)).equals(big.subarray(2000000, 2001000))).toBe(true);

      const open = await call(SONG, { cookie, range: "bytes=3145000-" });
      expect(open.status).toBe(206);
      expect(open.headers.get("content-range")).toBe(`bytes 3145000-${big.length - 1}/${big.length}`);
      expect((await bytes(open)).equals(big.subarray(3145000))).toBe(true);

      const suffix = await call(SONG, { cookie, range: "bytes=-500" });
      expect(suffix.status).toBe(206);
      expect((await bytes(suffix)).equals(big.subarray(big.length - 500))).toBe(true);
    });

    it("answers a range beyond the end with 416 and the real size", async () => {
      const cookie = setup();
      const res = await call(SONG, { cookie, range: `bytes=${big.length}-` });
      expect(res.status).toBe(416);
      expect(res.headers.get("content-range")).toBe(`bytes */${big.length}`);
    });

    it("ignores a malformed Range header and serves the whole file", async () => {
      const cookie = setup();
      const res = await call(SONG, { cookie, range: "bytes=0-10,20-30" });
      expect(res.status).toBe(200);
      expect(res.headers.get("content-length")).toBe(String(big.length));
      await res.body?.cancel();
    });

    it("HEAD reports size and type without a body, for whole files and ranges", async () => {
      const cookie = setup();
      const res = await call(SONG, { cookie, method: "HEAD" });
      expect(res.status).toBe(200);
      expect(res.headers.get("content-length")).toBe(String(big.length));
      expect(res.headers.get("accept-ranges")).toBe("bytes");
      expect(res.body).toBeNull();
      const part = await call(SONG, { cookie, method: "HEAD", range: "bytes=10-19" });
      expect(part.status).toBe(206);
      expect(part.headers.get("content-range")).toBe(`bytes 10-19/${big.length}`);
      expect(part.body).toBeNull();
      if (mode === "blob") {
        // HEAD never downloads the file: exactly one 1-byte read and one 10-byte read.
        const reqs = await settled();
        expect(reqs.map((r) => r.range)).toEqual(["bytes=0-0", "bytes=10-19"]);
        expect(reqs.map((r) => r.sent)).toEqual([1, 10]);
      }
    });

    it("missing files are 404", async () => {
      const cookie = setup();
      expect((await call("Artist Name/Nope.mp3", { cookie })).status).toBe(404);
      expect((await call("Artist Name/Nope.mp3", { cookie, method: "HEAD" })).status).toBe(404);
    });

    it("blocks path traversal, hidden files and other file types (404, storage not asked)", async () => {
      const cookie = setup();
      for (const segments of [["..", "outside-aura.mp3"], ["%2e%2e", "outside-aura.mp3"], ["Artist%20Name", "..", "..", "outside-aura.mp3"], ["..%2Foutside-aura.mp3"], ["a%5C..%5Coutside-aura.mp3"], [".secret.mp3"], ["x%00.mp3"], ["notes.txt"], []]) {
        expect((await call(segments, { cookie })).status, segments.join("/")).toBe(404);
      }
      expect((await call(".covers/a.jpg", { cookie })).status).toBe(200); // the importer's cover folder is allowed
      if (mode === "blob") expect(seenAuth().length).toBe(1);
    });
  });
}

describe("/media — private Blob specifics", () => {
  it("sends the server-side token to the store and range-reads only the requested bytes", async () => {
    blobMode();
    const res = await call(SONG, { cookie: session(), range: "bytes=1000000-1065535" });
    expect((await bytes(res)).length).toBe(65536);
    expect(seenAuth()).toEqual([`Bearer ${TOKEN}`]);
    expect((await settled()).map((r) => r.sent)).toEqual([65536]);
    expect(res.headers.get("etag")).toBe('"etag-1"');
  });

  it("still serves correct ranges if the store ignores Range, slicing the stream without buffering it", async () => {
    blobMode();
    ignoreRange = true;
    slow = true;
    const res = await call(SONG, { cookie: session(), range: "bytes=100-299" });
    expect(res.status).toBe(206);
    expect(res.headers.get("content-range")).toBe(`bytes 100-299/${big.length}`);
    expect((await bytes(res)).equals(big.subarray(100, 300))).toBe(true);
    await new Promise((r) => setTimeout(r, 200));
    const [ranged] = await settled();
    expect(ranged.cutShort).toBe(true); // the upstream download was cancelled once the range was sent
    expect(ranged.sent!).toBeLessThan(big.length / 4);
    const beyond = await call(SONG, { cookie: session(), range: `bytes=${big.length + 5}-` });
    expect(beyond.status).toBe(416);
  });

  it("answers open-ended ranges in pieces of at most 4 MB that join up exactly", async () => {
    blobMode();
    const cookie = session();
    const pieces: Buffer[] = [];
    let next = 0;
    for (let i = 0; i < 5 && next < huge.length; i++) {
      const res = await call(LONG, { cookie, range: `bytes=${next}-` });
      expect(res.status).toBe(206);
      const m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(res.headers.get("content-range")!)!;
      expect(Number(m[1])).toBe(next);
      expect(Number(m[3])).toBe(huge.length);
      const body = await bytes(res);
      expect(body.length).toBeLessThanOrEqual(BLOB_CHUNK);
      expect(body.length).toBe(Number(m[2]) - Number(m[1]) + 1);
      pieces.push(body);
      next = Number(m[2]) + 1;
    }
    expect(pieces.length).toBe(3);
    expect(Buffer.concat(pieces).equals(huge)).toBe(true);
    // An explicit end is honoured as asked, even past 4 MB.
    const explicit = await call(LONG, { cookie, range: `bytes=0-${5 * 1024 * 1024}` });
    expect((await bytes(explicit)).length).toBe(5 * 1024 * 1024 + 1);
  });

  it("a client that disconnects mid-song cancels the upstream download", async () => {
    blobMode();
    slow = true;
    const res = await call(SONG, { cookie: session() });
    const reader = res.body!.getReader();
    await reader.read();
    await reader.cancel();
    const reqs = await settled();
    expect(reqs).toHaveLength(1);
    expect(reqs[0].cutShort).toBe(true);
    expect(reqs[0].sent!).toBeLessThan(big.length / 4);
  });

  it("HEAD stays cheap even if the store ignores Range: right headers, upstream cut short", async () => {
    blobMode();
    ignoreRange = true;
    slow = true;
    const cookie = session();
    const whole = await call(SONG, { cookie, method: "HEAD" });
    expect(whole.status).toBe(200);
    expect(whole.headers.get("content-length")).toBe(String(big.length));
    expect(whole.headers.get("content-type")).toBe("audio/mpeg");
    expect(whole.body).toBeNull();
    const part = await call(SONG, { cookie, method: "HEAD", range: "bytes=10-19" });
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe(`bytes 10-19/${big.length}`);
    expect(part.headers.get("content-length")).toBe("10");
    expect(part.body).toBeNull();
    const reqs = await settled();
    expect(reqs).toHaveLength(2);
    for (const r of reqs) {
      expect(r.cutShort).toBe(true);
      expect(r.sent!).toBeLessThan(big.length / 4);
    }
  });

  it("a wrong store token is a 502, never a public fallback", async () => {
    blobMode();
    process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_teststore123_wrong";
    const res = await call(SONG, { cookie: session() });
    expect(res.status).toBe(502);
  });

  it("fails closed (503) when private storage is on but sign-in isn't configured", async () => {
    blobMode();
    delete process.env.AURA_SESSION_SECRET;
    expect((await call(SONG)).status).toBe(503);
    expect(seenAuth()).toEqual([]);
  });

  it("is never served without sign-in on Vercel, even with no settings at all", async () => {
    process.env.VERCEL = "1";
    expect((await call(SONG)).status).toBe(503);
  });
});

describe("/media — local development without a passphrase", () => {
  it("stays open, as before, when no password is set and it isn't running on Vercel", async () => {
    localMode();
    const res = await call(SONG, { range: "bytes=0-9" });
    expect(res.status).toBe(206);
    expect((await bytes(res)).equals(big.subarray(0, 10))).toBe(true);
  });
});

describe("sign-in routes", () => {
  const post = (body: unknown, origin?: string) =>
    new Request("https://aura.example/api/auth/login", { method: "POST", headers: { "content-type": "application/json", ...(origin ? { origin } : {}) }, body: JSON.stringify(body) });

  it("signs in with the passphrase and the cookie then opens /media", async () => {
    blobMode();
    const res = await LOGIN(post({ password: PASSWORD }, "https://aura.example"));
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toMatch(/^aura_session=v1\.\d+\.[\w-]+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=2592000; Secure$/);
    const media = await call(SONG, { cookie: cookie.split(";")[0], range: "bytes=0-0" });
    expect(media.status).toBe(206);
  });

  it("rejects a wrong passphrase (after a delay) and cross-site posts, without a cookie", async () => {
    blobMode();
    const t = Date.now();
    const wrong = await LOGIN(post({ password: "nope" }));
    expect(wrong.status).toBe(401);
    expect(Date.now() - t).toBeGreaterThanOrEqual(500);
    expect(wrong.headers.get("set-cookie")).toBeNull();
    const cross = await LOGIN(post({ password: PASSWORD }, "https://evil.example"));
    expect(cross.status).toBe(403);
    expect(cross.headers.get("set-cookie")).toBeNull();
  });

  it("can't be used when sign-in isn't configured", async () => {
    process.env.AURA_MEDIA_STORE = "blob";
    expect((await LOGIN(post({ password: "" }))).status).toBe(503);
  });

  it("reports the session state and signs out", async () => {
    blobMode();
    expect(await (await SESSION(new Request("https://aura.example/api/auth/session"))).json()).toEqual({ required: true, configured: true, signedIn: false });
    const signed = await SESSION(new Request("https://aura.example/api/auth/session", { headers: { cookie: session() } }));
    expect((await signed.json()).signedIn).toBe(true);
    expect(signed.headers.get("cache-control")).toContain("no-store");
    const out = await LOGOUT(new Request("https://aura.example/api/auth/logout", { method: "POST" }));
    expect(out.headers.get("set-cookie")).toContain("Max-Age=0");
  });
});
