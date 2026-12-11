import type { Metadata } from "next";
import { Suspense } from "react";
import { ExploreView } from "@/components/explore/ExploreView";
import { PageSkeleton } from "@/components/ui/PageSkeleton";

export const metadata: Metadata = { title: "Explore" };

export default function ExplorePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ExploreView />
    </Suspense>
  );
}
