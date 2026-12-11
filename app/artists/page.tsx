import type { Metadata } from "next";
import { ArtistsIndex } from "@/components/library/LibraryViews";

export const metadata: Metadata = { title: "Artists" };

export default function ArtistsPage() {
  return <ArtistsIndex />;
}
