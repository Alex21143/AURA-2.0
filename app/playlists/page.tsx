import type { Metadata } from "next";
import { PlaylistsIndex } from "@/components/library/LibraryViews";

export const metadata: Metadata = { title: "Playlists" };

export default function PlaylistsPage() {
  return <PlaylistsIndex />;
}
