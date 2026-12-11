import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
// Vercel preview deployments inject the Vercel Toolbar (vercel.live); allow it there only.
/** Spotify import (metadata only): only when a client id is configured. */
const spotify = /^[a-f0-9]{32}$/i.test((process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID ?? "").trim());
const youtube = process.env.NEXT_PUBLIC_AURA_YOUTUBE === "on";
const isVercelPreview = process.env.VERCEL_ENV === "preview";
const audius = process.env.NEXT_PUBLIC_AURA_AUDIUS === "on";
// Music is private: the browser only ever loads it from AURA's own /media route. A public storage
// URL would bypass sign-in, so the old public setting is refused outright instead of ignored.
if ((process.env.NEXT_PUBLIC_AURA_MEDIA_BASE ?? "").trim()) {
  throw new Error(
    "NEXT_PUBLIC_AURA_MEDIA_BASE is set, but AURA now streams music privately through /media. Remove it " +
      "(Vercel → Settings → Environment Variables) and follow docs/DEPLOY.md for private Blob storage.",
  );
}
for (const secret of ["NEXT_PUBLIC_AURA_ACCESS_PASSWORD", "NEXT_PUBLIC_AURA_SESSION_SECRET", "NEXT_PUBLIC_BLOB_READ_WRITE_TOKEN"]) {
  if (process.env[secret]) throw new Error(`${secret} would send a secret to every browser. Rename it without NEXT_PUBLIC_ (docs/DEPLOY.md).`);
}
const vercelLive = isVercelPreview ? " https://vercel.live https://*.pusher.com wss://*.pusher.com" : "";

/**
 * Only the origins AURA actually uses:
 *  - images: Apple Music artwork (*.mzstatic.com) and Wikimedia Commons (upload.wikimedia.org) only.
 *            Audius artwork is served same-origin through /api/audius/art; bundled photos are 'self'.
 *  - media:  'self' only (/media streams your music from private storage); any https host only when
 *            the optional Audius source is switched on
 *  - script/frame: www.youtube.com only when NEXT_PUBLIC_AURA_YOUTUBE=on, for YouTube's official IFrame Player (full-length songs with a
 *            verified official upload, components/engine/YouTubeEngine.tsx)
 *  - connect: same-origin only (all upstream calls go through /api route handlers)
 * 'unsafe-inline' scripts are required by Next.js' inline bootstrap without a nonce middleware.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}${youtube ? " https://www.youtube.com" : ""}${isVercelPreview ? " https://vercel.live" : ""}`,
  `style-src 'self' 'unsafe-inline'${isVercelPreview ? " https://vercel.live" : ""}`,
  `img-src 'self' data: blob: https://*.mzstatic.com https://upload.wikimedia.org${isVercelPreview ? " https://vercel.live https://vercel.com" : ""}`,
  // Your music only, through AURA's own /media route. Optional external sources (Audius) need any
  // https host because they redirect to content nodes.
  `media-src 'self' blob:${audius ? " https:" : ""}`,
  `connect-src 'self'${isDev ? " ws: wss:" : ""}${spotify ? " https://accounts.spotify.com https://api.spotify.com" : ""}${vercelLive}`,
  `font-src 'self' data:${isVercelPreview ? " https://vercel.live https://assets.vercel.com" : ""}`,
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  `frame-src ${[youtube && "https://www.youtube.com", isVercelPreview && "https://vercel.live"].filter(Boolean).join(" ") || "'none'"}`,
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
  ...(process.env.VERCEL ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Never bundle the music collection into serverless functions or the deployment.
  outputFileTracingExcludes: { "*": ["music/**", "./music/**"] },
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        // The service worker must always be revalidated so updates roll out promptly.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
      {
        source: "/audio/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/artwork/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/icons/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800" }],
      },
    ];
  },
};

export default nextConfig;
