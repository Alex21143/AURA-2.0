#!/usr/bin/env node
/**
 * Real-provider smoke test against a running AURA (local or deployed). Needs network access to Audius.
 *   node scripts/audius-smoke.mjs https://<preview-url>
 * Prints what actually happened; exits non-zero on failure. Nothing is mocked.
 */
const base = (process.argv[2] || "http://localhost:3000").replace(/\/$/, "");
const out = [];
const check = async (name, fn) => {
  try {
    const detail = await fn();
    out.push(["PASS", name, detail ?? ""]);
  } catch (e) {
    out.push(["FAIL", name, e.message]);
  }
};
const get = async (p, opts) => {
  const r = await fetch(base + p, { redirect: "manual", ...opts });
  return r;
};
await check("trending shelf", async () => {
  const r = await get("/api/audius/shelf/trending?limit=5");
  if (r.status !== 200) throw new Error(`HTTP ${r.status}: ${await r.text()}`);
  const b = await r.json();
  if (!b.items.length) throw new Error("no items");
  return `${b.items.length} tracks, e.g. “${b.items[0].title}” by ${b.items[0].artist} (${b.items[0].duration}s)`;
});
await check("search", async () => {
  const r = await get("/api/audius/search?type=tracks&q=lofi&limit=3");
  if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
  return `${(await r.json()).items.length} results`;
});
await check("full-length stream redirect + bytes", async () => {
  const b = await (await get("/api/audius/shelf/trending?limit=20")).json();
  const t = b.items.find((x) => x.playable && x.duration > 90);
  if (!t) throw new Error("no playable track > 90s");
  const r = await get(`/api/audius/stream/${t.providerId}`);
  if (r.status !== 302) throw new Error(`expected 302, got ${r.status}`);
  const loc = r.headers.get("location");
  const audio = await fetch(loc, { headers: { Range: "bytes=0-65535" } });
  if (![200, 206].includes(audio.status)) throw new Error(`stream HTTP ${audio.status}`);
  return `${t.title}: ${audio.status} ${audio.headers.get("content-type")} (${audio.headers.get("content-range") || audio.headers.get("content-length")})`;
});
for (const [s, n, d] of out) console.log(`${s}  ${n}  ${d}`);
process.exit(out.some(([s]) => s === "FAIL") ? 1 : 0);
