import type { Metadata } from "next";
import { FavoritesView } from "@/components/library/LibraryViews";

export const metadata: Metadata = { title: "Favorites" };

export default function FavoritesPage() {
  return <FavoritesView />;
}
