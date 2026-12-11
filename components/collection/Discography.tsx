"use client";

import { AlertCircle, ExternalLink, RotateCw } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ShelfSkeleton } from "@/components/discover/AudiusShelf";
import { RemotePlaylistCard } from "@/components/discover/RemoteCards";
import { Artwork } from "@/components/ui/Artwork";
import { SectionHeader } from "@/components/ui/primitives";
import { fetchArtistCollections, fetchDiscography, useRemote, type AppleRelease } from "@/lib/audius/client";
import { albumPalette } from "@/lib/artwork";
import { cn } from "@/lib/format";
import { useSettings } from "@/store/settings";
import { runtimeArtworkEnabled } from "@/lib/artwork/config";

const TYPE_LABEL: Record<AppleRelease["type"], string> = { album: "Album", ep: "EP", single: "Single", compilation: "Compilation" };
const FILTERS = [
  { id: "all", label: "All" },
  { id: "album", label: "Albums" },
  { id: "singles", label: "Singles & EPs" },
  { id: "compilation", label: "Compilations" },
] as const;
type Filter = (typeof FILTERS)[number]["id"];

function Notice({ children, onRetry }: { children: React.ReactNode; onRetry?: () => void }) {
  return (
    <div role="status" className="glass-subtle flex items-center gap-3 rounded-2xl px-4 py-4 text-sm text-silver-300" data-testid="discography-notice">
      <AlertCircle size={16} className="shrink-0 text-lavender-200" />
      <span className="flex-1">{children}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/12 px-3 text-xs text-mist hover:bg-white/[0.06]">
          <RotateCw size={13} /> Retry
        </button>
      )}
    </div>
  );
}

function ReleaseCard({ r }: { r: AppleRelease }) {
  const allowed = useSettings((s) => s.officialArtwork);
  const inner = (
    <>
      <Artwork
        seed={`apple-${r.id}`}
        palette={albumPalette(r.id)}
        src={allowed ? r.artworkUrl : undefined}
        alt=""
        className="aspect-square w-full"
        rounded="rounded-2xl"
        px={200}
        placeholder={{ kind: "album", title: r.title }}
      />
      <p className="mt-2.5 truncate text-sm font-medium text-mist" title={r.title}>
        {r.title}
      </p>
      <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-silver-400">
        {TYPE_LABEL[r.type]}
        {r.year ? ` · ${r.year}` : ""}
        {r.catalogAlbumId ? (
          <span className="rounded-full border border-lavender-300/25 px-1.5 text-[10px] text-lavender-300">In AURA</span>
        ) : (
          <ExternalLink size={11} className="shrink-0" aria-label="Opens Apple Music" />
        )}
      </p>
    </>
  );
  return (
    <li data-testid="release" data-release-type={r.type} data-in-aura={!!r.catalogAlbumId}>
      {r.catalogAlbumId ? (
        <Link href={`/albums/${r.catalogAlbumId}`} className="group block" aria-label={`${r.title}, ${TYPE_LABEL[r.type]}${r.year ? `, ${r.year}` : ""} — play in AURA`}>
          {inner}
        </Link>
      ) : r.appleUrl ? (
        <a href={r.appleUrl} target="_blank" rel="noopener noreferrer" className="group block" aria-label={`${r.title}, ${TYPE_LABEL[r.type]}${r.year ? `, ${r.year}` : ""} — open in Apple Music`}>
          {inner}
        </a>
      ) : (
        <div>{inner}</div>
      )}
    </li>
  );
}

/**
 * A catalog artist's real discography from Apple Music (exact artist match only). Releases also in
 * AURA's catalog link to their playable album page with full track listing; others open Apple Music.
 */
/**
 * The artist's Apple Music discography (release list with Apple-hosted covers). Hidden when Apple
 * artwork lookups are disabled (NEXT_PUBLIC_AURA_ARTWORK_RUNTIME), so nothing Apple-hosted loads.
 */
export function AppleDiscography(props: { artistId: string; artistName: string }) {
  if (!runtimeArtworkEnabled("apple")) return null;
  return <AppleDiscographyList {...props} />;
}

function AppleDiscographyList({ artistId, artistName }: { artistId: string; artistName: string }) {
  const res = useRemote(`disc:${artistId}`, () => fetchDiscography(artistId));
  const [filter, setFilter] = useState<Filter>("all");
  const releases = useMemo(() => (res.status === "ready" ? res.data.releases : []), [res]);
  const shown = releases.filter((r) => filter === "all" || (filter === "singles" ? r.type === "single" || r.type === "ep" : r.type === filter));
  const available = new Set(releases.map((r) => (r.type === "single" || r.type === "ep" ? "singles" : r.type)));
  return (
    <section aria-labelledby="discography" className="mb-16" data-testid="discography" data-state={res.status}>
      <SectionHeader id="discography" eyebrow="Discography · Apple Music" title="Albums, EPs & singles" />
      {res.status === "loading" || res.status === "idle" ? (
        <ShelfSkeleton count={5} />
      ) : res.status === "error" ? (
        <Notice onRetry={res.retry}>Couldn&apos;t load {artistName}&apos;s releases from Apple Music right now.</Notice>
      ) : !res.data.matched ? (
        <Notice>Apple Music has no artist named exactly “{artistName}”, so no releases are listed (AURA doesn&apos;t guess).</Notice>
      ) : releases.length === 0 ? (
        <Notice>Apple Music lists no releases for {artistName} in this storefront.</Notice>
      ) : (
        <>
          <div role="group" aria-label="Filter releases" className="mb-5 flex flex-wrap gap-2">
            {FILTERS.filter((f) => f.id === "all" || available.has(f.id)).map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={cn("min-h-9 rounded-full border px-3.5 text-sm transition-colors", filter === f.id ? "border-transparent bg-mist text-ink-950" : "border-white/12 text-silver-200 hover:bg-white/[0.06]")}
              >
                {f.label}
              </button>
            ))}
          </div>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-5">
            {shown.map((r) => (
              <ReleaseCard key={r.id} r={r} />
            ))}
          </ul>
          <p className="mt-4 text-[11px] text-silver-500">Release data and artwork from Apple Music. Releases marked “In AURA” are playable here.</p>
        </>
      )}
    </section>
  );
}

/** An Audius artist's albums & EPs (their own collections, never reposts). */
export function AudiusDiscography({ id, name }: { id: string; name: string }) {
  const res = useRemote(`collections:${id}`, () => fetchArtistCollections(id));
  return (
    <section aria-labelledby="audius-discography" className="mb-16 mt-12" data-testid="audius-discography" data-state={res.status}>
      <SectionHeader id="audius-discography" eyebrow="Discography · Audius" title="Albums & EPs" />
      {res.status === "loading" || res.status === "idle" ? (
        <ShelfSkeleton count={4} />
      ) : res.status === "error" ? (
        <Notice onRetry={res.retry}>Couldn&apos;t load {name}&apos;s albums from Audius right now.</Notice>
      ) : res.data.albums.length === 0 ? (
        <Notice>{name} hasn&apos;t released any albums or EPs on Audius. Their tracks are listed above.</Notice>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
          {res.data.albums.map((p) => (
            <RemotePlaylistCard key={p.id} playlist={p} />
          ))}
        </div>
      )}
      {res.status === "ready" && res.data.playlists.length > 0 && (
        <>
          <h3 className="mb-4 mt-10 text-lg font-semibold text-mist">Playlists by {name}</h3>
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
            {res.data.playlists.slice(0, 10).map((p) => (
              <RemotePlaylistCard key={p.id} playlist={p} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
