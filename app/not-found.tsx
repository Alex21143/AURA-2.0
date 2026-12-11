import Link from "next/link";
import { PageContainer } from "@/components/shell/AppShell";

export default function NotFound() {
  return (
    <PageContainer>
      <div className="mx-auto max-w-lg py-24 text-center">
        <p className="mb-4 font-mono text-sm text-lavender-300/80">404</p>
        <h1 className="text-5xl font-semibold tracking-[-0.04em] md:text-6xl">Lost in the static.</h1>
        <p className="mt-5 leading-relaxed text-silver-400">This page drifted out of the AURA universe. Your music keeps playing.</p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href="/" className="inline-flex h-11 items-center rounded-full bg-mist px-6 text-sm font-medium text-ink-950">
            Go home
          </Link>
          <Link href="/search" className="glass-subtle inline-flex h-11 items-center rounded-full px-6 text-sm">
            Search
          </Link>
        </div>
      </div>
    </PageContainer>
  );
}
