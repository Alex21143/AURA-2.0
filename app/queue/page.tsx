import type { Metadata } from "next";
import { QueueList } from "@/components/player/QueuePanel";
import { PageContainer } from "@/components/shell/AppShell";
import { PageHeader } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Queue" };

export default function QueuePage() {
  return (
    <PageContainer className="max-w-[1100px]">
      <PageHeader eyebrow="Playback" title="Queue" description="Drag to reorder, or use the arrows. Changes apply instantly." />
      <QueueList />
    </PageContainer>
  );
}
