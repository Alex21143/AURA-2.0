/**
 * Which *runtime* artwork lookups the app may make. Approved, bundled and overridden images
 * never depend on this: they always display.
 *
 *   NEXT_PUBLIC_AURA_ARTWORK_RUNTIME="apple,wikimedia"   (default: today's behaviour)
 *   NEXT_PUBLIC_AURA_ARTWORK_RUNTIME="wikimedia"         no Apple artwork lookups at all
 *   NEXT_PUBLIC_AURA_ARTWORK_RUNTIME="none"              only approved/bundled images + fallback
 *
 * Apple preview *playback* is unaffected by this setting.
 */
export type RuntimeProvider = "apple" | "wikimedia";

export function parseRuntimeProviders(value: string | undefined): Set<RuntimeProvider> {
  if (value === undefined || value.trim() === "") return new Set(["apple", "wikimedia"]);
  const out = new Set<RuntimeProvider>();
  for (const part of value.split(",").map((s) => s.trim().toLowerCase())) {
    if (part === "apple" || part === "wikimedia") out.add(part);
  }
  return out;
}

const configured = parseRuntimeProviders(process.env.NEXT_PUBLIC_AURA_ARTWORK_RUNTIME);
export const runtimeArtworkEnabled = (p: RuntimeProvider) => configured.has(p);
