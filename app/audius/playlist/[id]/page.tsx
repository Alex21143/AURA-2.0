import { notFound } from "next/navigation";
import { AudiusPlaylistView } from "@/components/audius/AudiusViews";
import { isAudiusId } from "@/lib/audius/normalize";
import type { RouteParams } from "@/lib/constants";

export const metadata = { title: "Playlist on Audius" };

export default async function AudiusPlaylistPage({ params }: RouteParams<{ id: string }>) {
  const { id } = await params;
  if (!isAudiusId(id)) notFound();
  return <AudiusPlaylistView id={id} />;
}
