import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArtistView } from "@/components/collection/AlbumArtistViews";
import { ALL_ARTISTS, ARTIST_MAP } from "@/lib/catalog";
import type { RouteParams } from "@/lib/constants";

export function generateStaticParams() {
  return ALL_ARTISTS.map((a) => ({ id: a.id }));
}

export async function generateMetadata({ params }: RouteParams<{ id: string }>): Promise<Metadata> {
  const { id } = await params;
  const artist = ARTIST_MAP.get(id);
  return artist ? { title: artist.name, description: artist.blurb } : {};
}

export default async function ArtistPage({ params }: RouteParams<{ id: string }>) {
  const { id } = await params;
  if (!ARTIST_MAP.has(id)) notFound();
  return <ArtistView id={id} />;
}
