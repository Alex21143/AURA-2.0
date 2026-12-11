import { ALBUM_MAP, ARTIST_MAP, PLAYLIST_MAP, hashString } from "@/lib/catalog";

export type Palette = [string, string, string];

export function paletteFromHue(hue: number, seed = 0): Palette {
  const h = ((hue % 360) + 360) % 360;
  const shift = (seed % 30) - 15;
  return [
    `hsl(${h} 45% 8%)`,
    `hsl(${(h + 22 + shift + 360) % 360} 52% 36%)`,
    `hsl(${(h - 18 + 360) % 360} 70% 82%)`,
  ];
}

export function albumPalette(albumId: string): Palette {
  const album = ALBUM_MAP.get(albumId);
  return paletteFromHue(album?.hue ?? hashString(albumId) % 360, hashString(albumId));
}

export function artistPalette(artistId: string): Palette {
  const artist = ARTIST_MAP.get(artistId);
  return paletteFromHue(artist?.hue ?? hashString(artistId) % 360, hashString(artistId));
}

export function playlistPalette(id: string): Palette {
  const curated = PLAYLIST_MAP.get(id);
  if (curated) return curated.palette;
  return paletteFromHue(hashString(id) % 360, hashString(id));
}

/** Deterministic blob layout for generated artwork, derived from a seed string. */
export function artworkLayout(seed: string) {
  const h = hashString(seed);
  const r = (n: number) => ((h >> n) & 0xff) / 255;
  return {
    a: { x: 18 + r(0) * 40, y: 15 + r(4) * 40, s: 55 + r(8) * 25 },
    b: { x: 45 + r(12) * 45, y: 45 + r(16) * 45, s: 45 + r(20) * 30 },
    angle: Math.round(r(24) * 360),
  };
}

export function artworkBackground(seed: string, palette: Palette): string {
  const { a, b, angle } = artworkLayout(seed);
  return [
    `radial-gradient(circle at ${a.x}% ${a.y}%, ${palette[2]} 0%, transparent ${a.s * 0.55}%)`,
    `radial-gradient(circle at ${b.x}% ${b.y}%, ${palette[1]} 0%, transparent ${b.s}%)`,
    `conic-gradient(from ${angle}deg at 50% 60%, ${palette[0]}, ${palette[1]} 35%, ${palette[0]} 70%, ${palette[0]})`,
  ].join(", ");
}

const dataUrlCache = new Map<string, string>();

/** Canvas-rendered version of the generated artwork (used for Media Session artwork). */
export function generatedArtworkDataUrl(albumId: string, size = 512): string | null {
  if (typeof document === "undefined") return null;
  const key = `${albumId}:${size}`;
  const cached = dataUrlCache.get(key);
  if (cached) return cached;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const palette = albumPalette(albumId);
    const { a, b } = artworkLayout(albumId);
    ctx.fillStyle = palette[0];
    ctx.fillRect(0, 0, size, size);
    const blob = (x: number, y: number, radius: number, color: string, alpha: number) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
      g.addColorStop(0, color);
      g.addColorStop(1, "transparent");
      ctx.globalAlpha = alpha;
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    };
    blob((b.x / 100) * size, (b.y / 100) * size, (b.s / 100) * size, palette[1], 1);
    blob((a.x / 100) * size, (a.y / 100) * size, (a.s / 180) * size, palette[2], 0.9);
    ctx.globalAlpha = 1;
    const url = canvas.toDataURL("image/png");
    dataUrlCache.set(key, url);
    return url;
  } catch {
    return null;
  }
}
