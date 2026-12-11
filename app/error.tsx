"use client";

import Link from "next/link";
import { useEffect } from "react";
import { PageContainer } from "@/components/shell/AppShell";

export default function ErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <PageContainer>
      <div className="mx-auto max-w-lg py-24 text-center">
        <p className="mb-4 text-[11px] uppercase tracking-[0.32em] text-rose-200/80">Something went wrong</p>
        <h1 className="text-4xl font-semibold tracking-[-0.04em]">This view hit a snag.</h1>
        <p className="mt-4 text-silver-400">Playback isn&apos;t affected. You can retry this page or head home.</p>
        <div className="mt-8 flex justify-center gap-3">
          <button type="button" onClick={reset} className="inline-flex h-11 items-center rounded-full bg-mist px-6 text-sm font-medium text-ink-950">
            Try again
          </button>
          <Link href="/" className="glass-subtle inline-flex h-11 items-center rounded-full px-6 text-sm">
            Home
          </Link>
        </div>
      </div>
    </PageContainer>
  );
}
