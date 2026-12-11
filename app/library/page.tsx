import type { Metadata } from "next";
import { LibraryOverview } from "@/components/library/LibraryViews";

export const metadata: Metadata = { title: "Library" };

export default function LibraryPage() {
  return <LibraryOverview />;
}
