"use client";

import { motion } from "framer-motion";
import { Keyboard, Settings } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { PlaylistPicker } from "@/components/library/PlaylistDialogs";
import { MiniPlayer } from "@/components/player/MiniPlayer";
import { NowPlayingSheet } from "@/components/player/NowPlaying";
import { PlayerBar } from "@/components/player/PlayerBar";
import { QueuePanel } from "@/components/player/QueuePanel";
import { SearchBox } from "@/components/search/SearchBox";
import { World, WorldLabel } from "@/components/world/World";
import { CinematicOverlay } from "@/components/shell/CinematicOverlay";
import { Logo, MobileNav, Sidebar } from "@/components/shell/Navigation";
import { CursorLayer, ShortcutsDialog, Toaster } from "@/components/shell/Overlays";
import { PlaybackAnnouncer } from "@/components/shell/PlaybackAnnouncer";
import { SessionGuard } from "@/components/auth/SessionGuard";
import { JourneyNav } from "@/components/shell/JourneyNav";
import { IconButton } from "@/components/ui/primitives";
import { cn } from "@/lib/format";
import { useUI } from "@/store/ui";

function TopBar() {
  const immersive = useUI((s) => s.immersive);
  const setShortcutsOpen = useUI((s) => s.setShortcutsOpen);
  return (
    <motion.header
      initial={false}
      animate={immersive ? { opacity: 0, y: -16 } : { opacity: 1, y: 0 }}
      transition={{ duration: 0.45 }}
      className={cn(
        "fixed left-0 right-0 top-0 z-30 flex items-center gap-3 bg-gradient-to-b from-void via-void/80 to-transparent px-4 pb-4 pt-[max(env(safe-area-inset-top),12px)] md:left-[108px] md:bg-none md:px-6 md:pb-0 md:pt-4 lg:left-[280px]",
        immersive && "pointer-events-none",
      )}
    >
      <div className="md:hidden">
        <Logo />
      </div>
      <SearchBox className="ml-auto hidden w-full max-w-md md:block" />
      <div className="ml-auto flex items-center gap-1 md:ml-0">
        <div className="hidden md:block">
          <IconButton label="Keyboard shortcuts" onClick={() => setShortcutsOpen(true)} className="glass">
            <Keyboard size={17} />
          </IconButton>
        </div>
        <Link href="/settings" aria-label="Settings" className="glass grid h-10 w-10 place-items-center rounded-full text-silver-300 hover:text-mist md:hidden">
          <Settings size={17} />
        </Link>
      </div>
    </motion.header>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-mist focus:px-4 focus:py-2 focus:text-ink-950">
        Skip to content
      </a>
      <World />
      <Sidebar />
      <TopBar />
      <main id="main" className="relative min-h-dvh overflow-x-clip">
        {children}
      </main>
      <PlayerBar />
      <MiniPlayer />
      <MobileNav />
      <QueuePanel />
      <NowPlayingSheet />
      <PlaylistPicker />
      <ShortcutsDialog />
      <Toaster />
      <PlaybackAnnouncer />
      <SessionGuard />
      <JourneyNav />
      <WorldLabel />
      <CinematicOverlay />
      <CursorLayer />
    </>
  );
}

/** Standard content frame: clears the sidebar, top bar, player and mobile nav. */
export function PageContainer({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "mx-auto w-full max-w-[1500px] px-5 pb-[calc(64px+var(--safe-bottom)+96px)] pt-[calc(max(env(safe-area-inset-top),12px)+64px)] md:pb-[136px] md:pl-[116px] md:pr-8 md:pt-24 lg:pl-[296px] lg:pr-10",
        className,
      )}
    >
      {children}
    </div>
  );
}
