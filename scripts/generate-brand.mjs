// AURA brand geometry → lib/brand.json (used by React components) + public/brand/*.svg.
// The letterforms are hand-built paths (no font dependency) after the AURA lo-fi brand concept:
// an open, crossbar-less "A" holding a four-point star, a sweeping orbit ring, and a sparkle.
// Usage: node scripts/generate-brand.mjs
import { mkdirSync, writeFileSync } from "node:fs";

const f = (n) => Math.round(n * 100) / 100;

/** Four-point "sparkle" star with concave sides. */
function sparkle(cx, cy, R, waist = 0.18) {
  const w = R * waist;
  return `M${f(cx)},${f(cy - R)} C${f(cx + w)},${f(cy - w)} ${f(cx + w)},${f(cy - w)} ${f(cx + R)},${f(cy)} C${f(cx + w)},${f(cy + w)} ${f(cx + w)},${f(cy + w)} ${f(cx)},${f(cy + R)} C${f(cx - w)},${f(cy + w)} ${f(cx - w)},${f(cy + w)} ${f(cx - R)},${f(cy)} C${f(cx - w)},${f(cy - w)} ${f(cx - w)},${f(cy - w)} ${f(cx)},${f(cy - R)} Z`;
}

/** Points along a rotated ellipse between two parameter angles (degrees). */
function arc(cx, cy, rx, ry, rotDeg, fromDeg, toDeg, steps = 64) {
  const rot = (rotDeg * Math.PI) / 180;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = ((fromDeg + ((toDeg - fromDeg) * i) / steps) * Math.PI) / 180;
    const x = rx * Math.cos(t);
    const y = ry * Math.sin(t);
    pts.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]);
  }
  return "M" + pts.map(([x, y]) => `${f(x)},${f(y)}`).join(" L");
}

// ── Wordmark (cap height 100, baseline y = 100) ─────────────────────────────
// Brand "A": thin, slightly concave left stroke; heavy right leg; rounded apex; no crossbar.
// Thin left hairline (~7u), heavy right leg (~17u): high-contrast like the concept lettering.
const brandA = "M0,100 C13,66 25,36 37,8 Q41,-1 46,6 L84,100 L66,100 L42.5,40 C33,63 20,84 8,100 Z";
const brandStar = sparkle(41, 76, 11.5);
const U = "M98,0 H108 V60 Q108,89 136,89 Q163,89 163,60 V0 H179 V60 Q179,102 136,102 Q98,102 98,60 Z";
const R = "M194,0 H232 Q264,0 264,30 Q264,53 243,58.5 L272,100 H254 L227,61 H207 V100 H194 Z M207,12 V49 H230 Q251,49 251,30.5 Q251,12 230,12 Z";
const A2 = "M276,100 L311,8 Q315,-1 320,8 L357,100 H340 L315,32 L285,100 Z";
const wordmark = { brandA, brandStar, U, R, A2 };
// Orbit: rotated ellipse around the word; the lower-left sweep passes in front of the letters.
const orbit = { cx: 184, cy: 74, rx: 218, ry: 34, rot: -9 };
const orbitBack = arc(orbit.cx, orbit.cy, orbit.rx, orbit.ry, orbit.rot, 188, 462, 96); // passes behind the letters
const orbitFront = arc(orbit.cx, orbit.cy, orbit.rx, orbit.ry, orbit.rot, 100, 190); // sweeps in front at lower left
const sideSparkle = sparkle(398, 30, 11);
const wordmarkViewBox = "-44 -26 456 166";

// ── Mark / insignia (the brand A with its own orbit), centred in a 120×120 box ──
const markScale = 0.78;
const markOffset = { x: 60 - 42 * markScale, y: 60 - 54 * markScale };
const markOrbit = { cx: 60, cy: 74, rx: 50, ry: 12, rot: -16 };
const mark = {
  transform: `translate(${f(markOffset.x)} ${f(markOffset.y)}) scale(${markScale})`,
  a: brandA,
  star: brandStar,
  orbitBack: arc(markOrbit.cx, markOrbit.cy, markOrbit.rx, markOrbit.ry, markOrbit.rot, 190, 350),
  orbitFront: arc(markOrbit.cx, markOrbit.cy, markOrbit.rx, markOrbit.ry, markOrbit.rot, 12, 170),
  sparkles: [sparkle(96, 26, 5.5), sparkle(22, 34, 3.5), sparkle(88, 98, 3)],
};

const brand = { wordmark, orbitBack, orbitFront, sideSparkle, wordmarkViewBox, mark, tagline: "Where music meets atmosphere" };
writeFileSync("lib/brand.json", JSON.stringify(brand, null, 2));

// ── Static SVG files ──────────────────────────────────────────────────────────
const gradient = (id) => `<linearGradient id="${id}" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.45" stop-color="#e6dcff"/><stop offset="1" stop-color="#a996f2"/></linearGradient>`;
const orbitGrad = (id) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d9ccff" stop-opacity="0"/><stop offset="0.2" stop-color="#e9e2ff" stop-opacity="0.95"/><stop offset="0.8" stop-color="#f3ecff" stop-opacity="0.95"/><stop offset="1" stop-color="#d9ccff" stop-opacity="0"/></linearGradient>`;
const letters = (fill) =>
  `<path d="${brandA}" fill="${fill}"/><path d="${U}" fill="${fill}"/><path d="${R}" fill="${fill}" fill-rule="evenodd"/><path d="${A2}" fill="${fill}"/>`;

const wordmarkSvg = (mono) => {
  const fill = mono ? "currentColor" : "url(#g)";
  const ofill = mono ? "currentColor" : "url(#o)";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${wordmarkViewBox}" role="img" aria-label="AURA">
<defs>${gradient("g")}${orbitGrad("o")}</defs>
<path d="${orbitBack}" fill="none" stroke="${ofill}" stroke-width="2.6" stroke-linecap="round" opacity="0.85"/>
${letters(fill)}
<path d="${brandStar}" fill="${mono ? "currentColor" : "#ffffff"}"/>
<path d="${orbitFront}" fill="none" stroke="${ofill}" stroke-width="3" stroke-linecap="round"/>
<path d="${sideSparkle}" fill="${mono ? "currentColor" : "#f3ecff"}"/>
</svg>`;
};

const markPaths = (fill, ofill, starFill) =>
  `<path d="${mark.orbitBack}" fill="none" stroke="${ofill}" stroke-width="2.4" stroke-linecap="round" opacity="0.8"/>
<g transform="${mark.transform}"><path d="${brandA}" fill="${fill}"/><path d="${brandStar}" fill="${starFill}"/></g>
<path d="${mark.orbitFront}" fill="none" stroke="${ofill}" stroke-width="2.8" stroke-linecap="round"/>
${mark.sparkles.map((d) => `<path d="${d}" fill="${starFill === "none" ? fill : "#f6f0ff"}"/>`).join("")}`;

// Monochrome insignia: ring + mark (uses currentColor so it can be tinted anywhere).
const insigniaSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" role="img" aria-label="AURA insignia">
<circle cx="60" cy="60" r="56" fill="none" stroke="currentColor" stroke-width="3"/>
<g transform="translate(60 60) scale(0.78) translate(-60 -60)">
<path d="${mark.orbitBack}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" opacity="0.8"/>
<g transform="${mark.transform}"><path d="${brandA}" fill="currentColor"/><path d="${brandStar}" fill="currentColor"/></g>
<path d="${mark.orbitFront}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
${mark.sparkles.map((d) => `<path d="${d}" fill="currentColor"/>`).join("")}
</g>
</svg>`;

// Colour mark on transparent background (icon foreground).
const markSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" role="img" aria-label="AURA">
<defs>${gradient("g")}<linearGradient id="o" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#efe8ff" stop-opacity="0.2"/><stop offset="0.5" stop-color="#ffffff"/><stop offset="1" stop-color="#efe8ff" stop-opacity="0.35"/></linearGradient></defs>
${markPaths("url(#g)", "url(#o)", "#fbf8ff")}
</svg>`;

// Favicon: mark on a deep night tile (legible at 16–32px).
const faviconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
<defs>${gradient("g")}<radialGradient id="bg" cx="0.3" cy="0.2" r="1"><stop offset="0" stop-color="#4a3aa8"/><stop offset="0.6" stop-color="#1c1650"/><stop offset="1" stop-color="#0b0a26"/></radialGradient></defs>
<rect width="120" height="120" rx="28" fill="url(#bg)"/>
<g transform="translate(60 62) scale(0.92) translate(-60 -60)">${markPaths("url(#g)", "#e9e2ff", "#fbf8ff")}</g>
</svg>`;

mkdirSync("public/brand", { recursive: true });
writeFileSync("public/brand/aura-wordmark.svg", wordmarkSvg(false));
writeFileSync("public/brand/aura-wordmark-mono.svg", wordmarkSvg(true));
writeFileSync("public/brand/aura-insignia.svg", insigniaSvg);
writeFileSync("public/brand/aura-mark.svg", markSvg);
writeFileSync("public/brand/aura-favicon.svg", faviconSvg);
writeFileSync("app/icon.svg", faviconSvg);
console.log("brand assets written");
