"use client";

import { MapPin } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/lib/hooks";
import { scrollToPlace } from "@/lib/journeyScroll";
import { PLACES, placeAt, type PlaceId } from "@/lib/journey";
import { cn } from "@/lib/format";
import { useWorld } from "@/store/world";

/**
 * Where am I in the world? A quiet location rail (desktop) / pill (mobile). On the home page,
 * choosing a place scrolls to it (normal scrolling, so the camera walks there); elsewhere it sends
 * the camera travelling to that place without leaving the page. Never forced on anyone.
 */
export function JourneyNav() {
  const reduced = useReducedMotion();
  const onHome = useWorld((s) => s.onHome);
  const rigPlace = useWorld((s) => s.place);
  const targetPlace = useWorld((s) => placeAt(s.journeyTarget).id);
  const current: PlaceId = reduced ? targetPlace : rigPlace;
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !menuRef.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => (document.removeEventListener("pointerdown", close), document.removeEventListener("keydown", esc));
  }, [open]);

  const go = (id: PlaceId) => {
    setOpen(false);
    if (!(onHome && scrollToPlace(id, reduced ? "auto" : "smooth"))) useWorld.getState().travelTo(id, true);
  };
  const name = PLACES.find((p) => p.id === current)?.name ?? "";

  return (
    <>
      <nav aria-label="World locations" className="fixed right-2 top-1/2 z-30 hidden w-7 -translate-y-1/2 lg:block" data-testid="journey-nav">
        <ol className="flex flex-col items-center gap-1">
          {PLACES.map((p) => {
            const here = p.id === current;
            return (
              <li key={p.id} className="relative">
                <button
                  type="button"
                  onClick={() => go(p.id)}
                  aria-current={here ? "location" : undefined}
                  aria-label={p.name}
                  className="group grid h-7 w-7 place-items-center rounded-full focus-visible:outline-offset-2"
                >
                  {/* The name floats outside the layout so the rail only occupies the dots column. */}
                  <span
                    aria-hidden
                    className={cn(
                      "pointer-events-none absolute right-full mr-1.5 whitespace-nowrap text-[11px] tracking-wide transition-opacity [text-shadow:0_1px_10px_rgba(8,6,30,0.95)]",
                      here ? "text-mist opacity-100" : "text-silver-300 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
                    )}
                  >
                    {p.name}
                  </span>
                  <span className={cn("block rounded-full transition-all", here ? "h-2.5 w-2.5 bg-lavender-200 shadow-[0_0_12px_rgba(200,180,255,0.9)]" : "h-1.5 w-1.5 bg-white/45 group-hover:bg-white/80")} />
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div ref={menuRef} className="fixed right-3 top-[calc(var(--safe-top,0px)+68px)] z-30 lg:hidden">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-haspopup="true"
          aria-label={`Location: ${name}. Change location`}
          className="glass-subtle inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs text-mist"
          data-testid="journey-pill"
        >
          <MapPin size={13} className="text-lavender-200" /> {name}
        </button>
        {open && (
          <ul className="glass-strong absolute right-0 mt-2 w-52 rounded-2xl p-1.5" aria-label="World locations">
            {PLACES.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => go(p.id)} aria-current={p.id === current ? "location" : undefined} className={cn("flex min-h-10 w-full flex-col items-start rounded-xl px-3 py-1.5 text-left hover:bg-white/[0.06]", p.id === current && "bg-white/[0.06]")}>
                  <span className="text-sm text-mist">{p.name}</span>
                  <span className="text-[11px] text-silver-400">{p.blurb}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
