import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { AppProviders } from "@/components/providers/AppProviders";
import { AppShell } from "@/components/shell/AppShell";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined) ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "AURA — Where music meets atmosphere", template: "%s · AURA" },
  description: "A lo-fi music city for R&B, ballads, soft rock and OPM — where music meets atmosphere.",
  applicationName: "AURA",
  appleWebApp: { capable: true, title: "AURA", statusBarStyle: "black-translucent" },
  // app/icon.svg + app/favicon.ico + app/opengraph-image.jpg are picked up by Next's file conventions.
  icons: {
    icon: [{ url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" }, { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  openGraph: {
    title: "AURA — Where music meets atmosphere",
    description: "Step into a lo-fi city of moonlit streets, rain and music.",
    type: "website",
    siteName: "AURA",
  },
  twitter: { card: "summary_large_image", title: "AURA — Where music meets atmosphere", description: "A lo-fi music city." },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#120f33",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`} data-motion="system" suppressHydrationWarning>
      <body className="font-sans">
        <AppProviders>
          <AppShell>{children}</AppShell>
        </AppProviders>
      </body>
    </html>
  );
}
