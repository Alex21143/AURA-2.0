import type { Metadata } from "next";
import { AlbumsIndex } from "@/components/library/LibraryViews";

export const metadata: Metadata = { title: "Albums" };

export default function AlbumsPage() {
  return <AlbumsIndex />;
}
