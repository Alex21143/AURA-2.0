"use client";

import { motion } from "framer-motion";
import {
  Clock3, Compass, Disc3, Heart, Home, Library, ListMusic, ListOrdered, Mic2, Plus, Search, Settings,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { CreatePlaylistDialog } from "@/components/library/PlaylistDialogs";
import { cn } from "@/lib/format";
import { AuraMark, AuraWordmark } from "@/components/brand/Brand";
import { useHydrated } from "@/lib/hooks";
import { useLibrary } from "@/store/library";
import { useUI } from "@/store/ui";

const PRIMARY = [
  { href: "/", label: "Home", icon: Home },
  { href: "/search", label: "Search", icon: Search },
  { href: "/explore", label: "Explore", icon: Compass },
  { href: "/library", label: "Library", icon: Library },
];

const LIBRARY = [
  { href: "/playlists", label: "Playlists", icon: ListMusic },
  { href: "/albums", label: "Albums", icon: Disc3 },
  { href: "/artists", label: "Artists", icon: Mic2 },
  { href: "/favorites", label: "Favorites", icon: Heart },
  { href: "/recent", label: "Recently Played", icon: Clock3 },
  { href: "/queue", label: "Queue", icon: ListOrdered },
];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function NavItem({ href, label, icon: Icon, pathname }: { href: string; label: string; icon: typeof Home; pathname: string }) {
  const active = isActive(pathname, href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      title={label}
      className={cn(
        "group relative flex h-10 items-center gap-3 rounded-2xl px-3 text-sm transition-colors md:justify-center lg:justify-start",
        active ? "text-mist" : "text-silver-400 hover:text-mist",
      )}
    >
      {active && (
        <motion.span
          layoutId="nav-active"
          className="absolute inset-0 rounded-2xl bg-white/[0.07] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
          transition={{ type: "spring", stiffness: 420, damping: 36 }}
        />
      )}
      <Icon size={18} className="relative shrink-0" strokeWidth={active ? 2.2 : 1.8} />
      <span className="relative md:hidden lg:inline">{label}</span>
    </Link>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="group flex items-center gap-2 px-1.5" aria-label="AURA home">
      <AuraMark className="h-9 w-9 shrink-0 drop-shadow-[0_0_12px_rgba(185,165,255,0.45)] transition-transform duration-500 group-hover:rotate-[-6deg]" />
      {!compact && <AuraWordmark className="h-[22px] w-auto md:hidden lg:block" title="AURA" />}
    </Link>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const playlists = useLibrary((s) => s.playlists);
  const hydrated = useHydrated();
  const immersive = useUI((s) => s.immersive);
  const [creating, setCreating] = useState(false);

  return (
    <motion.aside
      aria-label="Primary"
      initial={false}
      animate={immersive ? { opacity: 0, x: -24 } : { opacity: 1, x: 0 }}
      transition={{ duration: 0.5 }}
      className={cn(
        "glass glass-rim fixed bottom-[112px] left-4 top-4 z-40 hidden w-[76px] flex-col rounded-[var(--radius-glass)] py-5 md:flex lg:w-[248px] lg:px-3",
        immersive && "pointer-events-none",
      )}
    >
      <div className="mb-6 flex justify-center lg:justify-start">
        <Logo />
      </div>
      <nav className="flex flex-col gap-0.5 px-2 lg:px-0">
        {PRIMARY.map((item) => (
          <NavItem key={item.href} {...item} pathname={pathname} />
        ))}
      </nav>
      <div className="mx-4 my-4 h-px bg-white/[0.06] lg:mx-2" />
      <p className="mb-2 hidden px-3 text-[10px] font-medium uppercase tracking-[0.28em] text-silver-600 lg:block">Your library</p>
      <nav className="flex flex-col gap-0.5 px-2 lg:px-0" aria-label="Library">
        {LIBRARY.map((item) => (
          <NavItem key={item.href} {...item} pathname={pathname} />
        ))}
      </nav>
      <div className="mx-4 my-4 h-px bg-white/[0.06] lg:mx-2" />
      <div className="hidden min-h-0 flex-1 flex-col lg:flex">
        <div className="mb-1 flex items-center justify-between px-3">
          <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-silver-600">Playlists</p>
          <button
            type="button"
            onClick={() => setCreating(true)}
            aria-label="Create playlist"
            className="grid h-7 w-7 place-items-center rounded-full text-silver-400 hover:bg-white/10 hover:text-mist"
          >
            <Plus size={15} />
          </button>
        </div>
        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto">
          {hydrated && playlists.length === 0 && (
            <button type="button" onClick={() => setCreating(true)} className="px-3 py-2 text-left text-xs leading-relaxed text-silver-500 hover:text-silver-300">
              Create your first playlist →
            </button>
          )}
          {playlists.map((p) => (
            <Link
              key={p.id}
              href={`/playlists/${p.id}`}
              className={cn(
                "block truncate rounded-xl px-3 py-1.5 text-[13px] transition-colors",
                pathname === `/playlists/${p.id}` ? "bg-white/[0.06] text-mist" : "text-silver-400 hover:text-mist",
              )}
            >
              {p.title}
            </Link>
          ))}
        </div>
      </div>
      <div className="mt-auto px-2 pt-3 lg:px-0">
        <NavItem href="/settings" label="Settings" icon={Settings} pathname={pathname} />
      </div>
      <CreatePlaylistDialog open={creating} onClose={() => setCreating(false)} />
    </motion.aside>
  );
}

export function MobileNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Primary"
      className="glass-strong fixed inset-x-0 bottom-0 z-40 border-x-0 border-b-0 pb-[var(--safe-bottom)] md:hidden"
      style={{ borderRadius: 0 }}
    >
      <ul className="grid h-16 grid-cols-4">
        {PRIMARY.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href) || (href === "/library" && ["/playlists", "/albums", "/artists", "/favorites", "/recent", "/queue", "/settings"].some((p) => pathname.startsWith(p)));
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn("flex h-full flex-col items-center justify-center gap-1 text-[10px] tracking-wide transition-colors", active ? "text-mist" : "text-silver-500")}
              >
                <Icon size={21} strokeWidth={active ? 2.2 : 1.7} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
