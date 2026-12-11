"use client";

import { RemoteError, ShelfSkeleton } from "@/components/discover/AudiusShelf";
import { RemoteArtistCard, RemotePlaylistCard } from "@/components/discover/RemoteCards";
import { TrackList } from "@/components/tracks/TrackList";
import { SectionHeader } from "@/components/ui/primitives";
import { searchArtists, searchPlaylists, searchTracks, useRemote } from "@/lib/audius/client";

/** Full-length results from Audius for a query: songs, artists, playlists/albums (each with its own states). */
export function AudiusResults({ query, tab }: { query: string; tab: "all" | "track" | "artist" | "album" | "playlist" }) {
  const q = query.trim();
  const ok = q.length >= 2;
  const tracks = useRemote(ok && (tab === "all" || tab === "track") ? `search-tracks:${q}` : null, () => searchTracks(q, 0, tab === "track" ? 40 : 10));
  const artists = useRemote(ok && (tab === "all" || tab === "artist") ? `search-users:${q}` : null, () => searchArtists(q, 12));
  const lists = useRemote(ok && (tab === "all" || tab === "playlist" || tab === "album") ? `search-playlists:${q}` : null, () => searchPlaylists(q, 10));
  if (!ok) return null;
  const ctx = { type: "search" as const, label: `Audius: “${q}”`, href: `/search?q=${encodeURIComponent(q)}` };
  return (
    <div className="mb-14 space-y-10" data-testid="audius-results">
      <p className="text-[11px] font-medium uppercase tracking-[0.3em] text-lavender-300">Full-length · Audius</p>
      {tracks.status !== "idle" && (
        <section aria-labelledby="audius-songs">
          <SectionHeader id="audius-songs" title="Songs" />
          {tracks.status === "loading" && <ShelfSkeleton count={4} />}
          {tracks.status === "error" && <RemoteError kind={tracks.error} onRetry={tracks.retry} />}
          {tracks.status === "ready" &&
            (tracks.data.trackIds.length ? <TrackList trackIds={tracks.data.trackIds} context={ctx} /> : <p className="text-sm text-silver-400">No songs on Audius match “{q}”.</p>)}
        </section>
      )}
      {artists.status !== "idle" && (
        <section aria-labelledby="audius-artists">
          <SectionHeader id="audius-artists" title="Artists on Audius" />
          {artists.status === "loading" && <ShelfSkeleton count={4} />}
          {artists.status === "error" && <RemoteError kind={artists.error} onRetry={artists.retry} />}
          {artists.status === "ready" &&
            (artists.data.items.length ? (
              <div className="grid grid-cols-3 gap-x-4 gap-y-8 sm:grid-cols-4 lg:grid-cols-6">
                {artists.data.items.slice(0, tab === "artist" ? 24 : 6).map((a) => (
                  <RemoteArtistCard key={a.id} artist={a} />
                ))}
              </div>
            ) : (
              <p className="text-sm text-silver-400">No artists on Audius match “{q}”.</p>
            ))}
        </section>
      )}
      {lists.status !== "idle" && (
        <section aria-labelledby="audius-playlists">
          <SectionHeader id="audius-playlists" title="Playlists & albums on Audius" />
          {lists.status === "loading" && <ShelfSkeleton count={4} />}
          {lists.status === "error" && <RemoteError kind={lists.error} onRetry={lists.retry} />}
          {lists.status === "ready" &&
            (lists.data.items.length ? (
              <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
                {lists.data.items
                  .filter((p) => (tab === "album" ? p.isAlbum : tab === "playlist" ? !p.isAlbum : true))
                  .slice(0, tab === "all" ? 5 : 20)
                  .map((p) => (
                    <RemotePlaylistCard key={p.id} playlist={p} />
                  ))}
              </div>
            ) : (
              <p className="text-sm text-silver-400">No playlists on Audius match “{q}”.</p>
            ))}
        </section>
      )}
      <p className="text-[11px] font-medium uppercase tracking-[0.3em] text-silver-500">In AURA · originals and Apple Music previews</p>
    </div>
  );
}
