"use client";

import { useEffect, type ReactNode } from "react";
import { AudiusShelf } from "@/components/discover/AudiusShelf";
import { LibraryShelves } from "@/components/home/LibraryShelves";
import { AUDIUS_ENABLED } from "@/lib/features";
import { Reveal } from "@/components/ui/Reveal";
import { SHELVES } from "@/lib/audius/shelves";
import { PLACE_MAP, uFromLayout, type PlaceId } from "@/lib/journey";
import { useWorld } from "@/store/world";

/**
 * Home-page scroll drives the world camera. Every journey block declares the stretch of the camera
 * path it covers (data-u-from / data-u-to) and how much the world is dimmed behind it (data-dim).
 * Normal browser scrolling is untouched — this only reads the scroll position.
 */
export function JourneyScroll() {
  useEffect(() => {
    let raf = 0;
    const measure = () => {
      raf = 0;
      const els = [...document.querySelectorAll<HTMLElement>("[data-u-from]")];
      const sy = window.scrollY;
      const blocks = els.map((el) => {
        const r = el.getBoundingClientRect();
        return { top: r.top + sy, height: r.height, from: Number(el.dataset.uFrom), to: Number(el.dataset.uTo), dim: Number(el.dataset.dim ?? 0.25) };
      });
      const focus = sy + window.innerHeight * 0.5;
      const w = useWorld.getState();
      w.setJourney(uFromLayout(blocks, focus), "scroll");
      const current = blocks.find((b) => focus >= b.top && focus <= b.top + b.height);
      if (current) w.setDim(current.dim);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    // Content above can grow (shelves loading): re-measure when layout changes.
    const ro = new ResizeObserver(onScroll);
    ro.observe(document.body);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      ro.disconnect();
    };
  }, []);
  return null;
}

/** Same horizontal frame as PageContainer (clears the sidebar and the location rail). */
const FRAME = "mx-auto w-full max-w-[1500px] px-4 md:pl-[116px] md:pr-8 lg:pl-[296px] lg:pr-16";

/** An open stretch of the walk: the world is in full view, with just the place's name. */
function PlaceIntro({ place, from, to, kicker }: { place: PlaceId; from: number; to: number; kicker: string }) {
  const p = PLACE_MAP.get(place)!;
  return (
    <div id={`place-${place}`} data-u-from={from} data-u-to={to} data-dim={0} data-place-section={place} className="relative flex min-h-[85vh] scroll-mt-0 items-end pb-[12vh]">
      <div className={FRAME}>
        <p className="text-[11px] font-medium uppercase tracking-[0.42em] text-lavender-200/85 [text-shadow:0_2px_16px_rgba(10,6,40,0.9)]">{kicker}</p>
        <h2 className="mt-3 text-[clamp(2.4rem,7vw,5.5rem)] font-semibold leading-[0.95] tracking-[-0.045em] text-mist [text-shadow:0_4px_40px_rgba(10,6,40,0.85)]">{p.name}</h2>
        <p className="mt-3 max-w-md text-base text-lavender-100/90 [text-shadow:0_2px_20px_rgba(10,6,40,0.9)]">{p.blurb}</p>
      </div>
    </div>
  );
}

/** Music for a place, on a glass panel so it stays readable over the world. */
function PlaceMusic({ place, from, to, children }: { place: PlaceId; from: number; to: number; children: ReactNode }) {
  return (
    <div data-u-from={from} data-u-to={to} data-dim={0.3} data-place-music={place} className="relative">
      <div className={FRAME}>
        <Reveal className="glass-subtle rounded-[32px] px-5 pb-2 pt-7 md:px-8 md:pt-9">{children}</Reveal>
      </div>
    </div>
  );
}

const shelvesFor = (place: PlaceId) =>
  AUDIUS_ENABLED ? SHELVES.filter((s) => s.place === place).map((s) => <AudiusShelf key={s.id} id={s.id} title={s.title} source={s.source} />) : <LibraryShelves place={place as "city" | "bridge" | "ocean" | "rooftop" | "garden"} />;

/**
 * The walk, in order: city → bridge → ocean → rooftop → garden. Each place has an open stretch
 * (travel) and a music stretch (arrive and browse). The camera path parameters line up with
 * lib/journey.ts so arriving at a place's music is arriving at the place in the world.
 */
export function Journey() {
  return (
    <div aria-label="Full-length music, by place" role="region">
      <JourneyScroll />
      <PlaceMusic place="city" from={1} to={2.5}>
        <header className="mb-8">
          <p className="text-[11px] font-medium uppercase tracking-[0.32em] text-lavender-300">{AUDIUS_ENABLED ? "Full-length · streamed from Audius" : "Full-length · your music"}</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-[-0.035em] text-mist md:text-[2.4rem]">Lo-fi City</h2>
          <p className="mt-2 max-w-xl text-sm text-silver-300">{AUDIUS_ENABLED ? "Independent artists, whole songs. Every list below is a live Audius query, named for exactly what it is." : "Every song here is one of your own files, played in full."}</p>
        </header>
        {shelvesFor("city")}
      </PlaceMusic>
      <PlaceIntro place="bridge" from={2.5} to={3.9} kicker="Under the viaduct, toward the water" />
      <PlaceMusic place="bridge" from={3.9} to={4.6}>
        {shelvesFor("bridge")}
      </PlaceMusic>
      <PlaceIntro place="ocean" from={4.6} to={6.8} kicker="Down to the shore" />
      <PlaceMusic place="ocean" from={6.8} to={7.4}>
        {shelvesFor("ocean")}
      </PlaceMusic>
      <PlaceIntro place="rooftop" from={7.4} to={8.9} kicker="Up above the city" />
      <PlaceMusic place="rooftop" from={8.9} to={9.4}>
        {shelvesFor("rooftop")}
      </PlaceMusic>
      <PlaceIntro place="garden" from={9.4} to={11.3} kicker="Follow the stepping stones" />
      <PlaceMusic place="garden" from={11.3} to={12}>
        {shelvesFor("garden")}
      </PlaceMusic>
    </div>
  );
}
