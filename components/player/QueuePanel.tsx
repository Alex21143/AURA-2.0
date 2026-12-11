"use client";

import { AlbumArt } from "@/components/ui/RealArt";

import { AnimatePresence, motion, Reorder, useDragControls } from "framer-motion";
import { ArrowDown, ArrowUp, GripVertical, ListX, X } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { Artwork } from "@/components/ui/Artwork";
import { Button, EmptyState, Equalizer, IconButton } from "@/components/ui/primitives";
import { albumPalette } from "@/lib/artwork";
import { lofiArtFor } from "@/lib/lofiArt";
import { getTrack } from "@/lib/catalog";
import { useHydrated, useOfficialArtwork } from "@/lib/hooks";
import { formatTime, pluralize } from "@/lib/format";
import { usePlayer } from "@/store/player";
import { useUI } from "@/store/ui";
import { playableDuration } from "@/lib/playback";
import { useSettings } from "@/store/settings";

interface Item {
  key: string;
  id: string;
}

function QueueRow({ item, position, total, queued, onRemove, onPlay, onMove }: {
  item: Item;
  position: number;
  total: number;
  /** Added by hand ("Add to queue" / "Play next") rather than coming from the context. */
  queued: boolean;
  onRemove: () => void;
  onPlay: () => void;
  onMove: (dir: -1 | 1) => void;
}) {
  const t = getTrack(item.id);
  const controls = useDragControls();
  useSettings((s) => s.previews); // re-render when the previews setting changes or loads
  if (!t) return null;
  return (
    <Reorder.Item
      value={item}
      dragListener={false}
      dragControls={controls}
      className="group relative flex items-center gap-2 rounded-2xl px-1 py-1.5 hover:bg-white/[0.04]"
      data-testid="queue-item"
      data-queued={queued || undefined}
    >
      <button
        type="button"
        aria-label={`Drag to reorder ${t.title}`}
        onPointerDown={(e) => controls.start(e)}
        className="grid h-9 w-6 shrink-0 cursor-grab touch-none place-items-center text-silver-600 hover:text-silver-300 active:cursor-grabbing"
      >
        <GripVertical size={15} />
      </button>
      <button type="button" onClick={onPlay} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`Play ${t.title} by ${t.artist}`}>
        <AlbumArt albumId={t.albumId} trackId={t.id} alt="" className="h-10 w-10 shrink-0" rounded="rounded-xl" px={80} />
        <span className="min-w-0">
          <span className="block truncate text-sm">{t.title}</span>
          <span className="block truncate text-xs text-silver-500">
            {queued && <span className="mr-1.5 rounded-full bg-lavender-300/15 px-1.5 py-px text-[10px] text-lavender-200">Queued</span>}
            {t.artist}
          </span>
        </span>
      </button>
      <span className="hidden w-10 text-right font-mono text-[11px] text-silver-600 sm:block">{playableDuration(t) ? formatTime(playableDuration(t)) : "—"}</span>
      <div className="flex opacity-100 transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
        <IconButton label="Move up" size="sm" disabled={position === 0} onClick={() => onMove(-1)}>
          <ArrowUp size={14} />
        </IconButton>
        <IconButton label="Move down" size="sm" disabled={position === total - 1} onClick={() => onMove(1)}>
          <ArrowDown size={14} />
        </IconButton>
        <IconButton label={`Remove ${t.title} from queue`} size="sm" onClick={onRemove}>
          <X size={15} />
        </IconButton>
      </div>
    </Reorder.Item>
  );
}

function CurrentRow() {
  const id = usePlayer((s) => s.queue[s.index]);
  const playing = usePlayer((s) => s.playing);
  const t = id ? getTrack(id) : undefined;
  const art = useOfficialArtwork(t);
  if (!t) return null;
  return (
    <div className="glass-subtle flex items-center gap-3 rounded-2xl p-2.5">
      <Artwork seed={t.albumId} palette={albumPalette(t.albumId)} src={art} lofi={lofiArtFor({ kind: "track", id: t.id })} markLofi alt="" className="h-12 w-12 shrink-0" rounded="rounded-xl" px={96} placeholder={{ kind: "album", title: t.album }} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-lavender-200">{t.title}</p>
        <p className="truncate text-xs text-silver-400">{t.artist}</p>
      </div>
      <Equalizer playing={playing} className="mr-2" />
    </div>
  );
}

export function QueueList({ onNavigate }: { onNavigate?: () => void }) {
  const hydrated = useHydrated();
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const context = usePlayer((s) => s.context);
  const manualCount = usePlayer((s) => s.manualCount);
  const autoplay = usePlayer((s) => s.autoplay);
  // A single song played from search (or a track link) continues with the library.
  const source = context && (context.type === "search" || context.type === "track") ? "your library" : context?.label;
  const { jumpTo, removeFromQueue, clearQueue, reorderUpcoming, moveInQueue } = usePlayer.getState();

  const items = useMemo<Item[]>(() => {
    const seen = new Map<string, number>();
    return queue.slice(index + 1).map((id) => {
      const n = (seen.get(id) ?? 0) + 1;
      seen.set(id, n);
      return { key: `${id}#${n}`, id };
    });
  }, [queue, index]);

  if (!hydrated) return <div className="skeleton h-40 rounded-3xl" />;
  if (!queue.length) {
    return (
      <EmptyState
        icon={<ListX />}
        title="Your queue is empty"
        body="Play something, or use “Add to queue” on any song."
        action={
          <Link href="/playlists" onClick={onNavigate}>
            <Button variant="primary">Find something to play</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <section>
        <p className="mb-2 text-[11px] uppercase tracking-[0.24em] text-silver-500">Now playing</p>
        <CurrentRow />
      </section>
      <section>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[11px] uppercase tracking-[0.24em] text-silver-500">
            Next up{source ? ` · from ${source}` : ""} <span className="normal-case tracking-normal">({pluralize(items.length, "song")})</span>
          </p>
          {items.length > 0 && (
            <button type="button" onClick={clearQueue} className="text-xs text-silver-400 hover:text-mist" data-testid="queue-clear">
              Clear queue
            </button>
          )}
        </div>
        {items.length === 0 ? (
          <p className="rounded-2xl px-2 py-4 text-sm text-silver-500">
            Nothing queued after this song.
            {autoplay && " When it ends, AURA keeps going with songs from your library."}
          </p>
        ) : (
          <Reorder.Group axis="y" values={items} onReorder={(next: Item[]) => reorderUpcoming(next.map((i) => i.id))} className="space-y-0.5">
            {items.map((item, i) => (
              <QueueRow
                key={item.key}
                item={item}
                position={i}
                total={items.length}
                queued={i < manualCount}
                onPlay={() => jumpTo(index + 1 + i)}
                onRemove={() => removeFromQueue(index + 1 + i)}
                onMove={(dir) => moveInQueue(index + 1 + i, index + 1 + i + dir)}
              />
            ))}
          </Reorder.Group>
        )}
      </section>
    </div>
  );
}

export function QueuePanel() {
  const open = useUI((s) => s.queueOpen);
  const setOpen = useUI((s) => s.setQueueOpen);
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-[55] bg-black/40 md:bg-transparent"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
            aria-hidden
          />
          <motion.aside
            role="dialog"
            aria-label="Queue"
            className="glass-strong glass-rim fixed bottom-[calc(64px+var(--safe-bottom)+8px)] right-2 top-2 z-[56] flex w-[min(420px,calc(100vw-16px))] flex-col rounded-[var(--radius-glass)] md:bottom-[112px] md:right-4 md:top-4"
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 34 }}
          >
            <div className="flex items-center justify-between px-5 pb-3 pt-5">
              <h2 className="text-lg font-semibold tracking-tight">Queue</h2>
              <div className="flex items-center gap-1">
                <Link href="/queue" onClick={() => setOpen(false)} className="rounded-full px-3 py-1.5 text-xs text-silver-400 hover:bg-white/5 hover:text-mist">
                  Full view
                </Link>
                <IconButton label="Close queue" size="sm" onClick={() => setOpen(false)}>
                  <X size={17} />
                </IconButton>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-5">
              <QueueList onNavigate={() => setOpen(false)} />
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
