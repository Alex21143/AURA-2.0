"use client";

import { AlbumArt } from "@/components/ui/RealArt";

import { Heart, ListPlus, ListEnd, Pencil, Plus, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CollectionHeader } from "@/components/collection/CollectionHeader";
import { DeletePlaylistDialog, RenamePlaylistDialog } from "@/components/library/PlaylistDialogs";
import { PageContainer } from "@/components/shell/AppShell";
import { TrackList } from "@/components/tracks/TrackList";
import { Button, EmptyState, IconButton } from "@/components/ui/primitives";
import { playlistPalette } from "@/lib/artwork";
import { PLAYLIST_MAP, getTrack, playlistArtists, totalDuration } from "@/lib/catalog";
import { formatTotal, pluralize } from "@/lib/format";
import { useHydrated, useTrackHighlight } from "@/lib/hooks";
import { search } from "@/lib/search";
import type { PlayContext, UserPlaylist } from "@/lib/types";
import { useLibrary } from "@/store/library";
import { usePlayer } from "@/store/player";
import { toast, useUI } from "@/store/ui";

function FavoritePlaylistButton({ id, title }: { id: string; title: string }) {
  const fav = useLibrary((s) => s.favoritePlaylists.includes(id));
  const toggle = useLibrary((s) => s.toggleFavoritePlaylist);
  return (
    <IconButton
      label={fav ? `Remove ${title} from your library` : `Save ${title} to your library`}
      aria-pressed={fav}
      size="lg"
      className="glass-subtle"
      onClick={() => {
        toggle(id);
        toast(fav ? "Removed from your library" : "Saved to your library");
      }}
    >
      <Heart size={19} className={fav ? "fill-lavender-300 text-lavender-300" : ""} />
    </IconButton>
  );
}

function QueueAllButton({ trackIds }: { trackIds: string[] }) {
  return (
    <IconButton
      label="Add all to queue"
      size="lg"
      className="glass-subtle"
      disabled={!trackIds.length}
      onClick={() => {
        usePlayer.getState().addToQueue(trackIds);
        toast(`Added ${pluralize(trackIds.length, "song")} to queue`);
      }}
    >
      <ListEnd size={19} />
    </IconButton>
  );
}

function SaveCopyButton({ trackIds, title }: { trackIds: string[]; title: string }) {
  return (
    <IconButton label="Add all to a playlist" size="lg" className="glass-subtle" onClick={() => useUI.getState().openPlaylistPicker(trackIds)} disabled={!trackIds.length}>
      <ListPlus size={19} aria-label={`Add ${title} to playlist`} />
    </IconButton>
  );
}

export function CuratedPlaylistView({ id }: { id: string }) {
  const highlight = useTrackHighlight();
  const playlist = PLAYLIST_MAP.get(id)!;
  const context: PlayContext = { type: "playlist", id, label: playlist.title, href: `/playlists/${id}` };
  return (
    <PageContainer>
      <CollectionHeader
        eyebrow={`Playlist · ${playlist.tagline}`}
        title={playlist.title}
        description={playlist.description}
        meta={
          <>
            <span className="text-silver-300">{playlistArtists(playlist.trackIds, 4).join(", ")}</span>
            <span className="text-silver-600"> · </span>
            {pluralize(playlist.trackIds.length, "song")}, {formatTotal(totalDuration(playlist.trackIds))}
          </>
        }
        seed={id}
        palette={playlist.palette}
        artLabel={playlist.title}
        artSublabel="AURA"
        trackIds={playlist.trackIds}
        context={context}
        actions={
          <>
            <FavoritePlaylistButton id={id} title={playlist.title} />
            <QueueAllButton trackIds={playlist.trackIds} />
            <SaveCopyButton trackIds={playlist.trackIds} title={playlist.title} />
          </>
        }
      />
      <TrackList trackIds={playlist.trackIds} context={context} highlightId={highlight} />
    </PageContainer>
  );
}

function AddSongs({ playlist }: { playlist: UserPlaylist }) {
  const [q, setQ] = useState("");
  const results = useMemo(() => search(q, [], 8).tracks, [q]);
  const add = useLibrary((s) => s.addToPlaylist);
  return (
    <section className="mt-14" aria-labelledby="add-songs-heading">
      <h2 id="add-songs-heading" className="mb-1 text-xl font-semibold tracking-tight">
        Add songs
      </h2>
      <p className="mb-4 text-sm text-silver-500">Search the catalog and add tracks to “{playlist.title}”.</p>
      <label className="glass flex h-12 max-w-lg items-center gap-3 rounded-full px-4">
        <Search size={16} className="text-silver-400" />
        <span className="sr-only">Search songs to add</span>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search songs or artists"
          className="h-full w-full bg-transparent text-sm placeholder:text-silver-500 focus:outline-none"
          data-testid="add-songs-input"
        />
      </label>
      {q.trim() && (
        <ul className="mt-4 max-w-2xl space-y-1">
          {results.length === 0 && <li className="px-2 py-3 text-sm text-silver-500">No songs match “{q}”.</li>}
          {results.map((r) => {
            const t = getTrack(r.id)!;
            const inList = playlist.trackIds.includes(r.id);
            return (
              <li key={r.id} className="flex items-center gap-3 rounded-2xl px-2 py-1.5 hover:bg-white/[0.04]">
                <AlbumArt albumId={t.albumId} trackId={t.id} alt="" className="h-10 w-10 shrink-0" rounded="rounded-xl" px={80} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{t.title}</p>
                  <p className="truncate text-xs text-silver-500">{t.artist}</p>
                </div>
                <Button
                  variant={inList ? "ghost" : "glass"}
                  className="h-9 px-4 text-xs"
                  disabled={inList}
                  onClick={() => {
                    add(playlist.id, [r.id]);
                    toast(`Added “${t.title}”`);
                  }}
                  aria-label={inList ? `${t.title} is already in this playlist` : `Add ${t.title} to ${playlist.title}`}
                >
                  {inList ? "Added" : <><Plus size={14} /> Add</>}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function UserPlaylistView({ id }: { id: string }) {
  const hydrated = useHydrated();
  const playlist = useLibrary((s) => s.playlists.find((p) => p.id === id));
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!hydrated) {
    return (
      <PageContainer>
        <div className="flex flex-col gap-8 md:flex-row md:items-end">
          <div className="skeleton aspect-square w-[300px] rounded-[30px]" />
          <div className="flex-1 space-y-4">
            <div className="skeleton h-4 w-32 rounded-full" />
            <div className="skeleton h-16 w-2/3 rounded-2xl" />
          </div>
        </div>
      </PageContainer>
    );
  }

  if (!playlist) {
    return (
      <PageContainer>
        <EmptyState
          title="Playlist not found"
          body="It may have been deleted, or it was created in another browser. Playlists you make are saved on this device."
          action={
            <Link href="/playlists">
              <Button variant="primary">Back to playlists</Button>
            </Link>
          }
        />
      </PageContainer>
    );
  }

  const context: PlayContext = { type: "playlist", id, label: playlist.title, href: `/playlists/${id}` };
  return (
    <PageContainer>
      <CollectionHeader
        eyebrow="Your playlist"
        title={playlist.title}
        description={playlist.description || undefined}
        meta={
          playlist.trackIds.length ? (
            <>
              <span className="text-silver-300">{playlistArtists(playlist.trackIds, 4).join(", ")}</span>
              <span className="text-silver-600"> · </span>
              {pluralize(playlist.trackIds.length, "song")}, {formatTotal(totalDuration(playlist.trackIds))}
            </>
          ) : (
            "No songs yet"
          )
        }
        seed={id}
        palette={playlistPalette(id)}
        artLabel={playlist.title}
        artSublabel="Your playlist"
        trackIds={playlist.trackIds}
        context={context}
        actions={
          <>
            <IconButton label="Edit details" size="lg" className="glass-subtle" onClick={() => setRenaming(true)} data-testid="rename-playlist">
              <Pencil size={18} />
            </IconButton>
            <IconButton label="Delete playlist" size="lg" className="glass-subtle" onClick={() => setDeleting(true)}>
              <Trash2 size={18} />
            </IconButton>
          </>
        }
      />
      {playlist.trackIds.length ? (
        <TrackList trackIds={playlist.trackIds} context={context} editablePlaylistId={id} />
      ) : (
        <EmptyState title="This playlist is empty" body="Use the search below, or “Add to playlist” from any song's menu." />
      )}
      <AddSongs playlist={playlist} />
      {renaming && <RenamePlaylistDialog playlist={playlist} open={renaming} onClose={() => setRenaming(false)} />}
      <DeletePlaylistDialog playlist={playlist} open={deleting} onClose={() => setDeleting(false)} />
    </PageContainer>
  );
}
