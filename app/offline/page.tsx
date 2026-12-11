import type { Metadata } from "next";
import Link from "next/link";
import { PageContainer } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <PageContainer>
      <div className="mx-auto max-w-lg py-20 text-center">
        <p className="mb-4 text-[11px] uppercase tracking-[0.32em] text-lavender-300/80">No connection</p>
        <h1 className="text-5xl font-semibold tracking-[-0.04em]">You&apos;re offline.</h1>
        <p className="mt-5 leading-relaxed text-silver-400">
          Pages you have opened before may still load from cache. Song previews, artwork and new pages need a connection.
        </p>
        <Link href="/" className="mt-8 inline-flex h-11 items-center rounded-full bg-mist px-6 text-sm font-medium text-ink-950">
          Try again
        </Link>
      </div>
    </PageContainer>
  );
}
