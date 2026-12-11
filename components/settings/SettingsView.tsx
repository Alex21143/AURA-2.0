"use client";

import { Download, Keyboard, RotateCcw } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageContainer } from "@/components/shell/AppShell";
import { Dialog } from "@/components/ui/Dialog";
import { Button, PageHeader } from "@/components/ui/primitives";
import { cn } from "@/lib/format";
import { useHydrated } from "@/lib/hooks";
import { useLibrary } from "@/store/library";
import { usePlayer } from "@/store/player";
import { AUDIUS_ENABLED } from "@/lib/features";
import { useSettings, type MotionPreference, type VisualQuality } from "@/store/settings";
import { toast, useUI } from "@/store/ui";
import { PlaybackDiagnostics } from "@/components/settings/PlaybackDiagnostics";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function Row({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 border-b border-white/[0.06] py-5 last:border-0 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
      <div className="max-w-md">
        <p className="font-medium">{title}</p>
        {description && <p className="mt-1 text-sm leading-relaxed text-silver-500">{description}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="glass-subtle inline-flex rounded-full p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn("h-8 rounded-full px-3.5 text-sm transition-colors", value === o.value ? "bg-mist text-ink-950" : "text-silver-300 hover:text-mist")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("relative h-7 w-12 rounded-full transition-colors", checked ? "bg-lavender-300" : "bg-white/15")}
    >
      <span className={cn("absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform", checked ? "translate-x-6" : "translate-x-1")} />
    </button>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="glass glass-rim mb-6 rounded-[var(--radius-glass)] px-6 py-2 md:px-8">
      <h2 className="pb-1 pt-5 text-[11px] font-medium uppercase tracking-[0.28em] text-silver-500">{title}</h2>
      {children}
    </section>
  );
}

export function SettingsView() {
  const hydrated = useHydrated();
  const s = useSettings();
  const volume = usePlayer((p) => p.volume);
  const setVolume = usePlayer((p) => p.setVolume);
  const autoplay = usePlayer((p) => p.autoplay);
  const setAutoplay = usePlayer((p) => p.setAutoplay);
  const [name, setName] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [standalone, setStandalone] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync the editable field once persisted settings load
    if (hydrated) setName(useSettings.getState().displayName);
  }, [hydrated]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- display mode is only known in the browser
    setStandalone(window.matchMedia("(display-mode: standalone)").matches);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  const resetAll = () => {
    window.__auraResetting = true;
    window.__auraAudio?.pause();
    try {
      // Every AURA key: stores, preview cache, artwork-lookup cache, UI flags.
      Object.keys(localStorage)
        .filter((k) => k.startsWith("aura"))
        .forEach((k) => localStorage.removeItem(k));
    } catch {
      /* ignore */
    }
    // Full reload so every store starts from defaults.
    window.location.replace(window.location.origin);
  };

  return (
    <PageContainer className="max-w-[1100px]">
      <PageHeader eyebrow="Preferences" title="Settings" description="Everything here is saved on this device." />

      <Card title="Profile">
        <Row title="Display name" description="Used in your greeting on the home screen.">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              s.setDisplayName(name.trim());
              toast("Name saved");
            }}
            className="flex gap-2"
          >
            <label className="sr-only" htmlFor="display-name">
              Display name
            </label>
            <input id="display-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Your name" className="h-10 w-44 rounded-full border border-white/10 bg-white/[0.04] px-4 text-sm focus:border-lavender-300/50 focus:outline-none" />
            <Button type="submit" variant="glass" className="h-10">
              Save
            </Button>
          </form>
        </Row>
      </Card>

      <Card title="Experience">
        <Row title="Motion" description="“System” follows your device's reduce-motion setting. “Reduced” removes scroll-driven camera moves and parallax.">
          <Segmented<MotionPreference>
            label="Motion"
            value={s.motion}
            onChange={s.setMotion}
            options={[
              { value: "system", label: "System" },
              { value: "reduced", label: "Reduced" },
              { value: "full", label: "Full" },
            ]}
          />
        </Row>
        <Row title="3D city" description="“Auto” scales the lo-fi city to your device. “Off” uses a lightweight illustrated version.">
          <Segmented<VisualQuality>
            label="3D quality"
            value={s.quality}
            onChange={s.setQuality}
            options={[
              { value: "auto", label: "Auto" },
              { value: "high", label: "High" },
              { value: "low", label: "Low" },
              { value: "off", label: "Off" },
            ]}
          />
        </Row>
        <Row title="Custom cursor" description="Magnetic cursor with a soft follow ring (mouse and trackpad only).">
          <Toggle label="Custom cursor" checked={s.customCursor} onChange={s.setCustomCursor} />
        </Row>
        <Row title="Real artwork & photos" description="Official album covers from Apple Music, artwork from your music files, and freely licensed artist photos from Wikimedia Commons. Off keeps AURA's generated artwork everywhere.">
          <Toggle label="Real artwork and photos" checked={s.officialArtwork} onChange={s.setOfficialArtwork} />
        </Row>
        {AUDIUS_ENABLED && (
        <Row
          title="30-second previews"
          description="For songs AURA can't play in full, play Apple Music's 30-second preview instead, always labelled Preview. Off: those songs are marked Unavailable and skipped."
        >
          <Toggle
            label="30-second previews"
            checked={s.previews}
            onChange={(v) => {
              s.setPreviews(v);
              // Songs refused while previews were off become playable again (and vice versa).
              usePlayer.setState((p) => ({ unavailable: Object.fromEntries(Object.entries(p.unavailable).filter(([id]) => id.startsWith("audius:"))) }));
            }}
          />
        </Row>
        )}
        <Row
          title="Music-reactive world"
          description="Lets lights, water and the garden respond gently to the real audio. Works in Chrome and Edge for AURA originals and sources that allow it; elsewhere the world stays calm rather than faking it."
        >
          <Toggle label="Music-reactive world" checked={s.reactiveWorld} onChange={s.setReactiveWorld} />
        </Row>
        <Row
          title="Smoothness"
          description="Auto renders the 3D world at your display's refresh rate (60, 90, 120 Hz…) and lowers resolution, then frame rate, only if your device can't keep up. 60 fps or 30 fps save battery."
        >
          <Segmented<"auto" | "balanced" | "saver">
            label="Smoothness"
            value={s.smoothness}
            onChange={s.setSmoothness}
            options={[
              { value: "auto", label: "Auto" },
              { value: "balanced", label: "60 fps" },
              { value: "saver", label: "30 fps" },
            ]}
          />
        </Row>
      </Card>

      <Card title="Playback">
        <Row title="Default volume" description="Remembered between visits.">
          <input
            type="range"
            className="aura-range w-48"
            min={0}
            max={1}
            step={0.01}
            value={volume}
            aria-label="Default volume"
            style={{ "--pct": `${volume * 100}%` } as React.CSSProperties}
            onChange={(e) => setVolume(Number(e.target.value))}
          />
        </Row>
        <Row
          title="Autoplay"
          description="When a song, album, artist or playlist runs out, keep playing similar songs from your library instead of stopping."
        >
          <Toggle label="Autoplay" checked={autoplay} onChange={setAutoplay} />
        </Row>
        <Row title="Keyboard shortcuts" description="Space, arrows, M, S, R, L, Q, N and / — press ? anywhere.">
          <Button variant="glass" onClick={() => useUI.getState().setShortcutsOpen(true)}>
            <Keyboard size={16} /> View shortcuts
          </Button>
        </Row>
        <MusicAccessRow />
        <Row title="Audio sources" description="Every song is one of your own music files, played in full from AURA's music storage (your computer in development, your private Vercel Blob store in production, streamed only to signed-in devices). A file that is missing or can't be decoded is marked “Playback unavailable” and skipped.">
          <span className="text-sm text-silver-400">Your music files</span>
        </Row>
      </Card>

      <Card title="Playback diagnostics">
        <PlaybackDiagnostics />
      </Card>

      <Card title="App">
        <Row
          title="Install AURA"
          description={
            standalone
              ? "You're using the installed app."
              : "Add AURA to your home screen or dock. On iPhone: Share → Add to Home Screen. Background playback still depends on your browser and OS."
          }
        >
          {installEvent ? (
            <Button
              variant="primary"
              onClick={async () => {
                await installEvent.prompt();
                setInstallEvent(null);
              }}
            >
              <Download size={16} /> Install
            </Button>
          ) : (
            <span className="text-sm text-silver-500">{standalone ? "Installed" : "Use your browser menu"}</span>
          )}
        </Row>
      </Card>

      <Card title="Data">
        <Row title="Listening history" description="Clears Recently Played on this device.">
          <Button
            variant="glass"
            onClick={() => {
              usePlayer.getState().clearRecent();
              toast("History cleared");
            }}
          >
            Clear history
          </Button>
        </Row>
        <Row title="Recent searches">
          <Button
            variant="glass"
            onClick={() => {
              useLibrary.getState().clearRecentSearches();
              toast("Recent searches cleared");
            }}
          >
            Clear searches
          </Button>
        </Row>
        <Row title="Reset AURA" description="Removes favorites, playlists, history, queue, settings and cached artwork lookups from this browser.">
          <Button variant="danger" onClick={() => setConfirmReset(true)}>
            <RotateCcw size={15} /> Reset everything
          </Button>
        </Row>
      </Card>

      <nav aria-label="About and legal" className="mt-8 flex flex-wrap gap-x-6 gap-y-2 px-1 text-sm text-silver-400">
        <Link className="tap hover:text-mist" href="/about">About &amp; credits</Link>
        <Link className="tap hover:text-mist" href="/privacy">Privacy</Link>
        <Link className="tap hover:text-mist" href="/terms">Terms</Link>
      </nav>

      <Dialog open={confirmReset} onClose={() => setConfirmReset(false)} title="Reset AURA?" description="All playlists, favorites, history and preferences on this device will be deleted.">
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmReset(false)} data-autofocus>
            Cancel
          </Button>
          <Button variant="danger" onClick={resetAll}>
            Reset
          </Button>
        </div>
      </Dialog>
    </PageContainer>
  );
}

/** Shown only when this server keeps the music private behind sign-in. */
function MusicAccessRow() {
  const router = useRouter();
  const [session, setSession] = useState<{ required: boolean; signedIn: boolean } | null>(null);
  useEffect(() => {
    fetch("/api/auth/session", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => setSession(s))
      .catch(() => {});
  }, []);
  if (!session?.required) return null;
  return (
    <Row title="Music access" description={session.signedIn ? "This device is signed in to your private library." : "This device isn't signed in."}>
      {session.signedIn ? (
        <Button
          onClick={async () => {
            await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
            setSession({ required: true, signedIn: false });
            router.push("/signin");
          }}
        >
          Sign out
        </Button>
      ) : (
        <Link href="/signin" className="text-sm text-lavender-200 underline-offset-4 hover:underline">
          Sign in
        </Link>
      )}
    </Row>
  );
}
