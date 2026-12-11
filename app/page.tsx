import { Dashboard } from "@/components/home/Dashboard";
import { ImmersiveHero } from "@/components/hero/ImmersiveHero";
import { Journey } from "@/components/home/Journey";

/**
 * Home is a walk through AURA's world: the hero opens in the city, the journey carries the camera
 * across the bridge, down to the ocean, up to the rooftop and into the music garden, and your own
 * library (and AURA's catalog) waits at the end.
 */
export default function HomePage() {
  return (
    <>
      <ImmersiveHero />
      <Journey />
      <div data-u-from={12} data-u-to={12} data-dim={0.55}>
        <Dashboard />
      </div>
    </>
  );
}
