import type { Metadata } from "next";
import { RecentView } from "@/components/library/LibraryViews";

export const metadata: Metadata = { title: "Recently Played" };

export default function RecentPage() {
  return <RecentView />;
}
