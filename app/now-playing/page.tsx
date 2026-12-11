import type { Metadata } from "next";
import { NowPlayingView } from "@/components/player/NowPlaying";
import { PageContainer } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Now Playing" };

export default function NowPlayingPage() {
  return (
    <PageContainer>
      <h1 className="sr-only">Now Playing</h1>
      <NowPlayingView variant="page" />
    </PageContainer>
  );
}
