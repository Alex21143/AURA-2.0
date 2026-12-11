"use client";

import Link, { type LinkProps } from "next/link";
import { useRouter } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";
import type { Palette } from "@/lib/artwork";
import { useReducedMotion } from "@/lib/hooks";
import { useUI } from "@/store/ui";
import { useWorld } from "@/store/world";

interface CinematicLinkProps extends LinkProps {
  seed: string;
  palette: Palette;
  imageUrl?: string;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
}

/**
 * A Next.js Link that, on a plain click, expands the clicked artwork to fill the
 * screen (a "camera move" into the destination) while the route loads. Modified
 * clicks, keyboard-less fallbacks and reduced-motion users get a normal navigation.
 */
export function CinematicLink({ seed, palette, imageUrl, className, children, href, ...rest }: CinematicLinkProps) {
  const router = useRouter();
  const reduced = useReducedMotion();
  const start = useUI((s) => s.startTransition);

  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (reduced || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const source = (e.currentTarget.querySelector("[data-cinematic-source]") as HTMLElement | null) ?? e.currentTarget;
    const r = source.getBoundingClientRect();
    e.preventDefault();
    const url = typeof href === "string" ? href : String(href.pathname ?? "/");
    useWorld.getState().focus();
    start({ seed, rect: { x: r.left, y: r.top, width: r.width, height: r.height }, colors: palette, imageUrl, href: url });
    router.push(url);
  };

  return (
    <Link href={href} className={className} onClick={onClick} {...rest}>
      {children}
    </Link>
  );
}
