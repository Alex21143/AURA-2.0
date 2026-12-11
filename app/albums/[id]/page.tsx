import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AlbumView } from "@/components/collection/AlbumArtistViews";
import { ALBUMS, ALBUM_MAP } from "@/lib/catalog";
import type { RouteParams } from "@/lib/constants";

export function generateStaticParams() {
  return ALBUMS.map((a) => ({ id: a.id }));
}

export async function generateMetadata({ params }: RouteParams<{ id: string }>): Promise<Metadata> {
  const { id } = await params;
  const album = ALBUM_MAP.get(id);
  return album ? { title: `${album.title} — ${album.artist}` } : {};
}

export default async function AlbumPage({ params }: RouteParams<{ id: string }>) {
  const { id } = await params;
  if (!ALBUM_MAP.has(id)) notFound();
  return <AlbumView id={id} />;
}
