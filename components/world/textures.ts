import * as THREE from "three";
import { albumPalette } from "@/lib/artwork";
import { ALBUM_MAP } from "@/lib/catalog";

/** Small deterministic PRNG so the city is identical on every load. */
export function rng(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
}

function tex(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * Facade atlas: 8×8 window cells. `map` holds walls/frames (tinted by the facade colour),
 * `emissive` holds lit windows (tinted by the environment's window colour).
 */
export function facadeTextures(seed = 3) {
  const S = 512;
  const cell = S / 8;
  const [mc, m] = canvas(S, S);
  const [ec, e] = canvas(S, S);
  const r = rng(seed);
  m.fillStyle = "#9a98c8";
  m.fillRect(0, 0, S, S);
  e.fillStyle = "#000";
  e.fillRect(0, 0, S, S);
  for (let y = 0; y < 8; y++) {
    // floor slab line
    m.fillStyle = "#7d7bb0";
    m.fillRect(0, y * cell + cell - 5, S, 5);
    for (let x = 0; x < 8; x++) {
      const px = x * cell;
      const py = y * cell;
      const kind = r();
      const ww = cell * (kind < 0.5 ? 0.58 : 0.72);
      const wh = cell * (kind < 0.5 ? 0.56 : 0.48);
      const wx = px + (cell - ww) / 2;
      const wy = py + cell * 0.18;
      m.fillStyle = "#5a5890"; // frame
      m.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
      m.fillStyle = "#2b2a55"; // dark glass
      m.fillRect(wx, wy, ww, wh);
      m.fillStyle = "#4a4880"; // mullion
      m.fillRect(wx + ww / 2 - 1, wy, 2, wh);
      const lit = r() < 0.45;
      if (lit) {
        const g = e.createLinearGradient(wx, wy, wx, wy + wh);
        const b = 0.75 + r() * 0.25;
        g.addColorStop(0, `rgba(255,255,255,${b})`);
        g.addColorStop(1, `rgba(255,255,255,${b * 0.7})`);
        e.fillStyle = g;
        e.fillRect(wx, wy, ww, wh);
        // curtains / silhouettes for variety
        if (r() < 0.4) {
          e.fillStyle = "rgba(0,0,0,0.55)";
          e.fillRect(wx, wy, ww * (0.2 + r() * 0.3), wh);
        }
        e.fillStyle = "rgba(0,0,0,0.6)";
        e.fillRect(wx + ww / 2 - 1, wy, 2, wh);
      }
      // AC units / small balcony rails painted on some cells
      if (r() < 0.12) {
        m.fillStyle = "#6f6da6";
        m.fillRect(wx + ww - 14, wy + wh + 6, 14, 9);
      }
    }
  }
  const map = tex(mc);
  const emissive = tex(ec);
  for (const t of [map, emissive]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
  }
  return { map, emissive };
}

/** Cloud mask: R = body, G = moonlit rim on the lower edge (anime-style highlight). */
export function cloudTexture(seed: number) {
  const W = 512;
  const H = 220;
  const r = rng(seed);
  const blobs: Array<[number, number, number]> = [];
  const n = 9 + Math.floor(r() * 6);
  for (let i = 0; i < n; i++) {
    const x = 60 + (i / (n - 1)) * (W - 120) + (r() - 0.5) * 40;
    const rad = 26 + r() * 46 * Math.sin((i / (n - 1)) * Math.PI + 0.3);
    blobs.push([x, H * 0.62 - rad * 0.55 + (r() - 0.5) * 16, Math.max(18, rad)]);
  }
  const draw = (ctx: CanvasRenderingContext2D, dx: number, dy: number) => {
    ctx.beginPath();
    for (const [x, y, rad] of blobs) {
      ctx.moveTo(x + dx + rad, y + dy);
      ctx.arc(x + dx, y + dy, rad, 0, Math.PI * 2);
    }
    ctx.fill();
  };
  const [, b] = canvas(W, H);
  b.fillStyle = "#fff";
  draw(b, 0, -6);
  const [, rimCtx] = canvas(W, H);
  rimCtx.fillStyle = "#fff";
  draw(rimCtx, 0, 0);
  rimCtx.globalCompositeOperation = "destination-out";
  draw(rimCtx, 10, -16);
  const [oc, o] = canvas(W, H);
  const body = b.getImageData(0, 0, W, H).data;
  const rim = rimCtx.getImageData(0, 0, W, H).data;
  const out = o.createImageData(W, H);
  for (let i = 0; i < body.length; i += 4) {
    out.data[i] = body[i + 3];
    out.data[i + 1] = rim[i + 3];
    out.data[i + 2] = 0;
    out.data[i + 3] = Math.max(body[i + 3], rim[i + 3]);
  }
  o.putImageData(out, 0, 0);
  return tex(oc, false);
}

/** Distant skyline: R = silhouette, G = tiny lit windows. */
export function skylineTexture(seed: number, density = 1) {
  const W = 1024;
  const H = 256;
  const r = rng(seed);
  const [, ctx] = canvas(W, H);
  const [, w] = canvas(W, H);
  ctx.fillStyle = "#fff";
  let x = 0;
  while (x < W) {
    const bw = 18 + r() * 46;
    const bh = (0.18 + r() * 0.62 * density) * H;
    ctx.fillRect(x, H - bh, bw, bh);
    if (r() < 0.2) ctx.fillRect(x + bw * 0.45, H - bh - 18 - r() * 30, 2, 40); // antenna
    if (r() < 0.25) ctx.fillRect(x + bw * 0.2, H - bh - 8, bw * 0.5, 8); // roof box
    for (let wy = H - bh + 8; wy < H - 6; wy += 9) {
      for (let wx = x + 4; wx < x + bw - 5; wx += 7) {
        if (r() < 0.16) {
          w.fillStyle = `rgba(255,255,255,${0.5 + r() * 0.5})`;
          w.fillRect(wx, wy, 3, 4);
        }
      }
    }
    x += bw + (r() < 0.3 ? r() * 10 : 0);
  }
  const sil = ctx.getImageData(0, 0, W, H).data;
  const win = w.getImageData(0, 0, W, H).data;
  const [oc, o] = canvas(W, H);
  const out = o.createImageData(W, H);
  for (let i = 0; i < sil.length; i += 4) {
    out.data[i] = sil[i + 3];
    out.data[i + 1] = Math.min(sil[i + 3], win[i + 3]);
    out.data[i + 3] = sil[i + 3];
  }
  o.putImageData(out, 0, 0);
  const t = tex(oc, false);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

export function moonTexture() {
  const S = 256;
  const [c, ctx] = canvas(S, S);
  const g = ctx.createRadialGradient(S * 0.42, S * 0.4, S * 0.05, S / 2, S / 2, S * 0.48);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.75, "#e9ecff");
  g.addColorStop(1, "#c4c9f2");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.47, 0, Math.PI * 2);
  ctx.fill();
  const r = rng(11);
  ctx.globalCompositeOperation = "source-atop";
  for (let i = 0; i < 26; i++) {
    const x = S * (0.2 + r() * 0.6);
    const y = S * (0.2 + r() * 0.6);
    const rad = 4 + r() * 22;
    ctx.fillStyle = `rgba(120,130,200,${0.08 + r() * 0.16})`;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  return tex(c);
}

export function glowTexture() {
  const S = 128;
  const [c, ctx] = canvas(S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.3, "rgba(255,255,255,0.45)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return tex(c);
}

/** Generated album artwork as a texture (used until — or instead of — the official cover). */
export function fallbackCoverTexture(albumId: string) {
  const S = 256;
  const [c, ctx] = canvas(S, S);
  const p = albumPalette(albumId);
  ctx.fillStyle = p[0];
  ctx.fillRect(0, 0, S, S);
  const blob = (x: number, y: number, rad: number, color: string, a: number) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, color);
    g.addColorStop(1, "transparent");
    ctx.globalAlpha = a;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
  };
  blob(S * 0.7, S * 0.7, S * 0.8, p[1], 1);
  blob(S * 0.3, S * 0.3, S * 0.45, p[2], 0.85);
  ctx.globalAlpha = 1;
  const album = ALBUM_MAP.get(albumId);
  if (album) {
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.font = "600 20px ui-sans-serif, system-ui, sans-serif";
    ctx.fillText(album.title.slice(0, 22), 18, S - 40);
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.font = "500 13px ui-sans-serif, system-ui, sans-serif";
    ctx.fillText(album.artist.slice(0, 30), 18, S - 20);
  }
  return tex(c);
}

/** Average colour of an image (tiny canvas sample). Returns null when the image is CORS-tainted. */
export function dominantColor(img: CanvasImageSource): string | null {
  try {
    const [, ctx] = canvas(8, 8);
    ctx.drawImage(img, 0, 0, 8, 8);
    const d = ctx.getImageData(0, 0, 8, 8).data;
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      const max = Math.max(d[i], d[i + 1], d[i + 2]);
      const min = Math.min(d[i], d[i + 1], d[i + 2]);
      const w = 0.2 + (max - min) / 255; // favour saturated pixels
      r += d[i] * w;
      g += d[i + 1] * w;
      b += d[i + 2] * w;
      n += w;
    }
    const c = new THREE.Color(r / n / 255, g / n / 255, b / n / 255);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    c.setHSL(hsl.h, Math.min(0.7, hsl.s + 0.15), THREE.MathUtils.clamp(hsl.l, 0.45, 0.68));
    return `#${c.getHexString()}`;
  } catch {
    return null;
  }
}
