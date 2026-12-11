import type { Metadata } from "next";
import { Suspense } from "react";
import { SpotifyImport } from "@/components/import/SpotifyImport";

export const metadata: Metadata = { title: "Import from Spotify" };

export default function SpotifyImportPage() {
  return (
    <Suspense>
      <SpotifyImport />
    </Suspense>
  );
}
