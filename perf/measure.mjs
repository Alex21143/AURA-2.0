// Measures the 3D world's real rendering on a running AURA build.
// usage: node measure.mjs <baseUrl> <label> <playlistPath>
import { chromium } from "playwright";

const [base, label, playlist] = process.argv.slice(2);
const exe = process.env.CHROME_PATH; // optional: a specific Chrome/Chromium binary
const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ["--autoplay-policy=no-user-gesture-required", ...(process.env.SOFTWARE_GL ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : [])] });
const ctx = await browser.newContext({ viewport: { width: Number(process.env.VW || 1440), height: Number(process.env.VH || 900) }, deviceScaleFactor: 1 });
const page = await ctx.newPage();

// Count frames in which the page actually issued WebGL draw calls (= frames the world rendered).
await page.addInitScript(() => {
  const w = window;
  w.__drawFrames = [];
  let drew = false;
  for (const C of [WebGLRenderingContext, WebGL2RenderingContext]) {
    for (const fn of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
      const orig = C.prototype[fn];
      if (!orig) continue;
      C.prototype[fn] = function (...a) {
        drew = true;
        return orig.apply(this, a);
      };
    }
  }
  const tick = (t) => {
    if (drew) w.__drawFrames.push(t);
    drew = false;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});

const cdp = await ctx.newCDPSession(page);
await cdp.send("Performance.enable");
const metrics = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));

const t0 = Date.now();
await page.goto(base + "/", { waitUntil: "load" });
await page.waitForSelector("[data-world] canvas", { timeout: 60_000 });
const loadMs = Date.now() - t0;
const fcp = await page.evaluate(() => performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null);

async function sample(name, seconds, keepActive) {
  await page.evaluate(() => (window.__drawFrames = []));
  const m0 = await metrics();
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    if (keepActive) await page.mouse.move(700 + Math.random() * 40, 400 + Math.random() * 40);
    await page.waitForTimeout(250);
  }
  const m1 = await metrics();
  const frames = await page.evaluate(() => window.__drawFrames.slice());
  const gaps = frames.slice(1).map((t, i) => t - frames[i]).sort((a, b) => a - b);
  const q = (p) => (gaps.length ? +gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * p))].toFixed(1) : null);
  const wall = seconds;
  return {
    scenario: name,
    renderedFps: +(frames.length / wall).toFixed(1),
    frameIntervalMs: { p50: q(0.5), p95: q(0.95), max: gaps.length ? +gaps[gaps.length - 1].toFixed(1) : null },
    cpuPercentOfOneCore: +((100 * (m1.TaskDuration - m0.TaskDuration)) / wall).toFixed(0),
    scriptMsPerSecond: +((1000 * (m1.ScriptDuration - m0.ScriptDuration)) / wall).toFixed(0),
    jsHeapMB: +(m1.JSHeapUsedSize / 1e6).toFixed(1),
    auraFrames: await page.evaluate(() => window.__auraFrames ?? null),
  };
}

await page.waitForTimeout(4000); // settle (progressive mount, shaders)
const idle = await sample("home, nothing playing, mouse moving", 8, true);
// Start music the way a listener does, then come back home and watch the world while it plays.
await page.goto(base + playlist);
await page.getByTestId("play-all").click();
await page.waitForFunction(() => window.__auraAudio && !window.__auraAudio.paused, null, { timeout: 30_000 });
// Back home with the app's own navigation (a reload would stop the music).
await page.evaluate(() => window.next.router.push("/"));
await page.waitForURL(base + "/");
await page.waitForFunction(() => window.__auraAudio && !window.__auraAudio.paused, null, { timeout: 10_000 });
await page.waitForTimeout(3000);
const playing = await sample("home, music playing, mouse moving", 8, true);
const travel = await (async () => {
  await page.evaluate(() => (window.__drawFrames = []));
  const m0 = await metrics();
  for (let i = 0; i < 24; i++) {
    await page.mouse.wheel(0, 260);
    await page.waitForTimeout(250);
  }
  const m1 = await metrics();
  const frames = await page.evaluate(() => window.__drawFrames.slice());
  const gaps = frames.slice(1).map((t, i) => t - frames[i]).sort((a, b) => a - b);
  return { scenario: "scrolling through the journey (travel)", renderedFps: +(frames.length / 6).toFixed(1), frameIntervalMs: { p50: +gaps[Math.floor(gaps.length / 2)]?.toFixed(1), p95: +gaps[Math.floor(gaps.length * 0.95)]?.toFixed(1) }, cpuPercentOfOneCore: +((100 * (m1.TaskDuration - m0.TaskDuration)) / 6).toFixed(0), jsHeapMB: +(m1.JSHeapUsedSize / 1e6).toFixed(1) };
})();

console.log(JSON.stringify({ label, loadMs, firstContentfulPaintMs: fcp && Math.round(fcp), samples: [idle, playing, travel] }, null, 1));
await browser.close();
