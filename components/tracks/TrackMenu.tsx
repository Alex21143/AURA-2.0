"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Disc3, Heart, ListEnd, ListPlus, ListStart, MoreHorizontal, Mic2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { IconButton } from "@/components/ui/primitives";
import { getTrack } from "@/lib/catalog";
import { artistHref } from "@/lib/links";
import { usePlayer } from "@/store/player";
import { toast, useUI } from "@/store/ui";
import { useLibrary } from "@/store/library";

interface MenuItem {
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  danger?: boolean;
}

export function TrackMenu({ trackId, playlistId, playlistIndex }: { trackId: string; playlistId?: string; playlistIndex?: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const track = getTrack(trackId);
  const fav = usePlayer((s) => s.favorites.includes(trackId));

  const close = useCallback((focus = true) => {
    setOpen(false);
    if (focus) btn.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    const up = r.bottom + 300 > window.innerHeight;
    setPos({ top: up ? r.top - 8 : r.bottom + 8, left: Math.max(8, Math.min(r.right - 232, window.innerWidth - 240)), up });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => menu.current?.querySelector<HTMLElement>("[role='menuitem']")?.focus(), 20);
    const onDown = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) close(false);
    };
    // Small scrolls (mobile browser chrome, momentum) shouldn't dismiss the menu; real scrolling does.
    const startY = window.scrollY;
    const onScroll = () => {
      if (Math.abs(window.scrollY - startY) > 48) close(false);
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    // Re-anchor is unnecessary: the menu is position:fixed and closes on meaningful scroll.
    return () => {
      clearTimeout(t);
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [open, close]);

  if (!track) return null;

  const items: MenuItem[] = [
    {
      label: "Play next",
      icon: <ListStart size={16} />,
      onSelect: () => {
        usePlayer.getState().playNext([trackId]);
        toast(`“${track.title}” will play next`);
      },
    },
    {
      label: "Add to queue",
      icon: <ListEnd size={16} />,
      onSelect: () => {
        usePlayer.getState().addToQueue([trackId]);
        toast(`Added “${track.title}” to queue`);
      },
    },
    { label: "Add to playlist…", icon: <ListPlus size={16} />, onSelect: () => useUI.getState().openPlaylistPicker([trackId]) },
    {
      label: fav ? "Remove from Favorites" : "Add to Favorites",
      icon: <Heart size={16} className={fav ? "fill-lavender-300 text-lavender-300" : ""} />,
      onSelect: () => {
        usePlayer.getState().toggleFavorite(trackId);
        toast(fav ? "Removed from Favorites" : "Added to Favorites");
      },
    },
    ...(playlistId && playlistIndex !== undefined
      ? [
          {
            label: "Remove from this playlist",
            icon: <Trash2 size={16} />,
            danger: true,
            onSelect: () => {
              useLibrary.getState().removeFromPlaylist(playlistId, playlistIndex);
              toast(`Removed “${track.title}”`);
            },
          },
        ]
      : []),
    track.remote
      ? { label: "Open on Audius", icon: <Disc3 size={16} />, onSelect: () => window.open(track.remote!.permalink, "_blank", "noopener,noreferrer") }
      : { label: "Go to album", icon: <Disc3 size={16} />, onSelect: () => router.push(`/albums/${track.albumId}`) },
    { label: "Go to artist", icon: <Mic2 size={16} />, onSelect: () => router.push(artistHref(track.artistIds[0])) },
  ];

  const onKeyDown = (e: React.KeyboardEvent) => {
    const els = [...(menu.current?.querySelectorAll<HTMLElement>("[role='menuitem']") ?? [])];
    const i = els.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      els[(i + 1) % els.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      els[(i - 1 + els.length) % els.length]?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === "Tab") {
      close(false);
    }
  };

  return (
    <>
      <IconButton
        ref={btn}
        label={`More options for ${track.title}`}
        size="sm"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        data-testid="track-menu"
      >
        <MoreHorizontal size={17} />
      </IconButton>
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && pos && (
              <motion.div
                ref={menu}
                role="menu"
                aria-label={`Options for ${track.title}`}
                onKeyDown={onKeyDown}
                initial={{ opacity: 0, scale: 0.96, y: pos.up ? 6 : -6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.14 }}
                className="glass-strong fixed z-[85] w-[232px] rounded-2xl p-1.5"
                style={{ top: pos.up ? undefined : pos.top, bottom: pos.up ? window.innerHeight - pos.top : undefined, left: pos.left }}
              >
                {items.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      close(false);
                      item.onSelect();
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm outline-none transition-colors hover:bg-white/[0.07] focus-visible:bg-white/[0.08] ${item.danger ? "text-rose-200" : "text-mist"}`}
                  >
                    <span className="text-silver-400">{item.icon}</span>
                    {item.label}
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
