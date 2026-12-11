"use client";

import { Check, ListPlus, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { Artwork } from "@/components/ui/Artwork";
import { Button } from "@/components/ui/primitives";
import { playlistPalette } from "@/lib/artwork";
import { pluralize } from "@/lib/format";
import { lofiArtFor } from "@/lib/lofiArt";
import { useLibrary } from "@/store/library";
import { toast, useUI } from "@/store/ui";
import type { UserPlaylist } from "@/lib/types";

const inputClass =
  "h-12 w-full rounded-2xl border border-white/10 bg-white/[0.04] px-4 text-sm text-mist placeholder:text-silver-500 focus:border-lavender-300/50 focus:outline-none focus:ring-2 focus:ring-lavender-300/20";

export function CreatePlaylistDialog({
  open,
  onClose,
  trackIds,
  navigate = true,
}: {
  open: boolean;
  onClose: () => void;
  trackIds?: string[];
  navigate?: boolean;
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const pl = useLibrary.getState().createPlaylist(title, description, trackIds);
    toast(trackIds?.length ? `Created “${pl.title}” with ${pluralize(pl.trackIds.length, "song")}` : `Created “${pl.title}”`);
    setTitle("");
    setDescription("");
    onClose();
    if (navigate) router.push(`/playlists/${pl.id}`);
  };

  return (
    <Dialog open={open} onClose={onClose} title="New playlist" description="Give it a name — you can add songs from anywhere in AURA.">
      <form onSubmit={submit} className="space-y-3">
        <label className="block">
          <span className="sr-only">Playlist name</span>
          <input data-autofocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Playlist name" maxLength={80} className={inputClass} required />
        </label>
        <label className="block">
          <span className="sr-only">Description</span>
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (optional)" maxLength={300} className={inputClass} />
        </label>
        <div className="flex justify-end gap-2 pt-3">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={!title.trim()}>
            Create
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function RenamePlaylistDialog({ playlist, open, onClose }: { playlist: UserPlaylist; open: boolean; onClose: () => void }) {
  const [title, setTitle] = useState(playlist.title);
  const [description, setDescription] = useState(playlist.description);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    useLibrary.getState().renamePlaylist(playlist.id, title, description);
    toast("Playlist updated");
    onClose();
  };
  return (
    <Dialog open={open} onClose={onClose} title="Edit details">
      <form onSubmit={submit} className="space-y-3">
        <label className="block">
          <span className="mb-1.5 block text-xs text-silver-400">Name</span>
          <input data-autofocus value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} className={inputClass} required />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs text-silver-400">Description</span>
          <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} className={inputClass} />
        </label>
        <div className="flex justify-end gap-2 pt-3">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={!title.trim()}>
            Save
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function DeletePlaylistDialog({ playlist, open, onClose }: { playlist: UserPlaylist; open: boolean; onClose: () => void }) {
  const router = useRouter();
  return (
    <Dialog open={open} onClose={onClose} title="Delete playlist?" description={`“${playlist.title}” will be removed from your library. This can't be undone.`}>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onClose} data-autofocus>
          Cancel
        </Button>
        <Button
          variant="danger"
          onClick={() => {
            useLibrary.getState().deletePlaylist(playlist.id);
            toast(`Deleted “${playlist.title}”`);
            onClose();
            router.push("/playlists");
          }}
        >
          Delete
        </Button>
      </div>
    </Dialog>
  );
}

/** Global "Add to playlist" picker, opened from any track menu. */
export function PlaylistPicker() {
  const picker = useUI((s) => s.playlistPicker);
  const close = useUI((s) => s.closePlaylistPicker);
  const playlists = useLibrary((s) => s.playlists);
  const [creating, setCreating] = useState(false);
  const ids = picker?.trackIds ?? [];

  const add = (pl: UserPlaylist) => {
    const added = useLibrary.getState().addToPlaylist(pl.id, ids);
    toast(added ? `Added ${ids.length > 1 ? pluralize(added, "song") : ""} to “${pl.title}”`.replace("  ", " ") : `Already in “${pl.title}”`, {
      action: { label: "View", href: `/playlists/${pl.id}` },
    });
    close();
  };

  return (
    <>
      <Dialog open={!!picker && !creating} onClose={close} title="Add to playlist" description={ids.length > 1 ? pluralize(ids.length, "song") : undefined}>
        <ul className="-mx-2 max-h-[50vh] space-y-1 overflow-y-auto">
          <li>
            <button type="button" data-autofocus onClick={() => setCreating(true)} className="flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left hover:bg-white/[0.06]">
              <span className="grid h-12 w-12 place-items-center rounded-xl bg-white/[0.06] text-lavender-300">
                <Plus size={20} />
              </span>
              <span className="text-sm font-medium">New playlist</span>
            </button>
          </li>
          {playlists.map((pl) => {
            const contains = ids.length === 1 && pl.trackIds.includes(ids[0]);
            return (
              <li key={pl.id}>
                <button type="button" onClick={() => add(pl)} className="flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left hover:bg-white/[0.06]">
                  <Artwork seed={pl.id} palette={playlistPalette(pl.id)} lofi={lofiArtFor({ kind: "playlist", id: pl.id })} alt="" className="h-12 w-12" rounded="rounded-xl" px={96} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{pl.title}</span>
                    <span className="block text-xs text-silver-500">{pluralize(pl.trackIds.length, "song")}</span>
                  </span>
                  {contains ? <Check size={16} className="text-lavender-300" aria-label="Already added" /> : <ListPlus size={16} className="text-silver-500" />}
                </button>
              </li>
            );
          })}
        </ul>
        {playlists.length === 0 && <p className="mt-3 text-sm text-silver-400">You don&apos;t have any playlists yet.</p>}
      </Dialog>
      <CreatePlaylistDialog
        open={creating}
        trackIds={ids}
        navigate={false}
        onClose={() => {
          setCreating(false);
          close();
        }}
      />
    </>
  );
}
