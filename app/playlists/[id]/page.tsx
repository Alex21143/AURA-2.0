import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CuratedPlaylistView, UserPlaylistView } from "@/components/collection/PlaylistView";
import { PLAYLISTS, PLAYLIST_MAP } from "@/lib/catalog";
import { USER_PLAYLIST_PREFIX, type RouteParams } from "@/lib/constants";

export function generateStaticParams() {
  return PLAYLISTS.map((p) => ({ id: p.id }));
}

export async function generateMetadata({ params }: RouteParams<{ id: string }>): Promise<Metadata> {
  const { id } = await params;
  const p = PLAYLIST_MAP.get(id);
  return p ? { title: p.title, description: p.description } : { title: "Your playlist" };
}

export default async function PlaylistPage({ params }: RouteParams<{ id: string }>) {
  const { id } = await params;
  if (PLAYLIST_MAP.has(id)) return <CuratedPlaylistView id={id} />;
  // User playlists live in the browser (localStorage), so they are resolved client-side.
  if (id.startsWith(USER_PLAYLIST_PREFIX) && /^[a-z0-9-]{4,40}$/.test(id)) return <UserPlaylistView id={id} />;
  notFound();
}
