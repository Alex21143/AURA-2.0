import { notFound } from "next/navigation";
import { AudiusArtistView } from "@/components/audius/AudiusViews";
import { isAudiusId } from "@/lib/audius/normalize";
import type { RouteParams } from "@/lib/constants";

export const metadata = { title: "Artist on Audius" };

export default async function AudiusArtistPage({ params }: RouteParams<{ id: string }>) {
  const { id } = await params;
  if (!isAudiusId(id)) notFound();
  return <AudiusArtistView id={id} />;
}
