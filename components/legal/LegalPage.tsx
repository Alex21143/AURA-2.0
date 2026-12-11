import type { ReactNode } from "react";
import Link from "next/link";
import { PageContainer } from "@/components/shell/AppShell";

export const LAST_UPDATED = "7 December 2026";

/** Contact address published by whoever operates this deployment (optional). */
export function contactEmail(): string | null {
  const v = (process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "").trim();
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v) ? v : null;
}

export function Contact() {
  const email = contactEmail();
  return email ? (
    <a href={`mailto:${email}`} className="text-lavender-200 underline underline-offset-4 hover:text-mist">
      {email}
    </a>
  ) : (
    <span>the operator of this deployment (no contact address has been published yet)</span>
  );
}

export function LegalPage({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return (
    <PageContainer>
      <article className="glass mx-auto my-6 max-w-3xl rounded-[28px] px-6 py-10 md:px-12 md:py-14">
        <p className="mb-3 text-[11px] uppercase tracking-[0.32em] text-lavender-300/85">{eyebrow}</p>
        <h1 className="text-4xl font-semibold tracking-[-0.035em] md:text-5xl">{title}</h1>
        <p className="mt-3 text-sm text-silver-400">Last updated {LAST_UPDATED}</p>
        <div className="legal mt-10 space-y-8 text-[15px] leading-relaxed text-silver-300">{children}</div>
        <nav aria-label="Legal" className="mt-12 flex flex-wrap gap-x-6 gap-y-2 border-t border-white/10 pt-6 text-sm text-silver-400">
          <Link className="tap hover:text-mist" href="/about">About &amp; credits</Link>
          <Link className="tap hover:text-mist" href="/privacy">Privacy</Link>
          <Link className="tap hover:text-mist" href="/terms">Terms</Link>
        </nav>
      </article>
    </PageContainer>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold tracking-tight text-mist">{title}</h2>
      {children}
    </section>
  );
}
