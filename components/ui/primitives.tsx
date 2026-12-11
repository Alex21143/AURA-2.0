"use client";

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/format";

export const IconButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean; size?: "sm" | "md" | "lg" }
>(function IconButton({ label, active, size = "md", className, children, ...rest }, ref) {
  const sizes = { sm: "h-8 w-8", md: "h-10 w-10", lg: "h-12 w-12" };
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-full text-silver-300 transition-[color,background-color,transform] duration-200 hover:bg-white/[0.07] hover:text-mist active:scale-95 disabled:pointer-events-none disabled:opacity-35",
        active && "text-lavender-300",
        sizes[size],
        className,
      )}
      {...rest}
    >
      {children}
      {active && <span aria-hidden className="absolute bottom-0.5 h-1 w-1 rounded-full bg-lavender-300" />}
    </button>
  );
});

export function Button({
  variant = "glass",
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "glass" | "ghost" | "danger" }) {
  const styles = {
    primary: "bg-mist text-ink-950 hover:bg-white shadow-[0_8px_30px_-8px_rgba(228,222,254,0.55)]",
    glass: "glass-subtle text-mist hover:bg-white/[0.08]",
    ghost: "text-silver-300 hover:text-mist hover:bg-white/[0.05]",
    danger: "text-rose-200 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-300/15",
  };
  return (
    <button
      type="button"
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-medium tracking-tight transition-[background-color,color,transform,box-shadow] duration-200 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40",
        styles[variant],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Equalizer({ playing, className }: { playing: boolean; className?: string }) {
  return (
    <span aria-hidden className={cn("inline-flex h-3.5 items-end gap-[2px]", className)}>
      {[0, 0.25, 0.5].map((d) => (
        <span
          key={d}
          className={cn("w-[3px] origin-bottom rounded-full bg-lavender-300", playing ? "animate-eq" : "scale-y-[0.35]")}
          style={{ height: "100%", animationDelay: `${-d}s` }}
        />
      ))}
    </span>
  );
}

export function SectionHeader({ eyebrow, title, action, id }: { eyebrow?: string; title: string; action?: ReactNode; id?: string }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4 md:mb-7">
      <div>
        {eyebrow && <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.28em] text-silver-500">{eyebrow}</p>}
        <h2 id={id} className="text-2xl font-semibold tracking-[-0.03em] text-mist md:text-[2rem]">
          {title}
        </h2>
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="glass-subtle flex flex-col items-center rounded-[var(--radius-glass)] px-6 py-14 text-center">
      {icon && <div className="mb-5 grid h-14 w-14 place-items-center rounded-full bg-white/[0.05] text-lavender-300">{icon}</div>}
      <h3 className="text-lg font-semibold tracking-tight">{title}</h3>
      {body && <p className="mt-2 max-w-sm text-sm leading-relaxed text-silver-400">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function PageHeader({ eyebrow, title, description, children }: { eyebrow?: string; title: string; description?: string; children?: ReactNode }) {
  return (
    <header className="mb-10 pt-2 md:mb-14">
      {eyebrow && <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.3em] text-lavender-300/80">{eyebrow}</p>}
      <h1 className="text-[2.6rem] font-semibold leading-[0.95] tracking-[-0.045em] md:text-7xl">{title}</h1>
      {description && <p className="mt-4 max-w-xl text-base leading-relaxed text-silver-400">{description}</p>}
      {children && <div className="mt-7 flex flex-wrap items-center gap-3">{children}</div>}
    </header>
  );
}
