"use client";

import { Copy } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/primitives";
import { getTrack } from "@/lib/catalog";
import { diagnosticsVersion, getAudioEvents, subscribeDiagnostics } from "@/lib/diagnostics";
import { usePlayer } from "@/store/player";
import { toast } from "@/store/ui";

interface ElementState {
  paused: boolean;
  readyState: number;
  networkState: number;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  src: string;
}

const READY = ["nothing", "metadata", "current data", "future data", "enough data"];
const NETWORK = ["empty", "idle", "loading", "no source"];

/** Live view of the audio engine: what the user asked for vs. what the element is doing. */
export function PlaybackDiagnostics() {
  useSyncExternalStore(subscribeDiagnostics, diagnosticsVersion, () => 0);
  const status = usePlayer((s) => s.status);
  const error = usePlayer((s) => s.error);
  const playing = usePlayer((s) => s.playing);
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const supported = usePlayer((s) => s.volumeSupported);
  const currentId = usePlayer((s) => s.queue[s.index]);
  const [el, setEl] = useState<ElementState | null>(null);

  useEffect(() => {
    const read = () => {
      const a = window.__auraAudio;
      if (!a) return setEl(null);
      setEl({ paused: a.paused, readyState: a.readyState, networkState: a.networkState, currentTime: a.currentTime, duration: a.duration, volume: a.volume, muted: a.muted, src: a.src });
    };
    read();
    const t = setInterval(read, 1000);
    return () => clearInterval(t);
  }, []);

  const events = [...getAudioEvents()].slice(-12).reverse();
  const track = currentId ? getTrack(currentId) : undefined;
  const rows: Array<[string, string]> = [
    ["Track", track ? `${track.title} — ${track.source.kind === "file" ? "AURA original (bundled MP3)" : "Apple preview"}` : "None"],
    ["Engine status", `${status}${error ? ` (${error})` : ""}`],
    ["Intent", playing ? "play" : "pause"],
    ["Audio element", el ? `${el.paused ? "paused" : "playing"} · ${READY[el.readyState]} · network ${NETWORK[el.networkState]}` : "not created yet"],
    ["Position", el && Number.isFinite(el.duration) ? `${el.currentTime.toFixed(1)}s / ${el.duration.toFixed(1)}s` : "—"],
    ["Volume (app)", `${Math.round(volume * 100)}%${muted ? " · muted" : ""}`],
    ["Volume (element)", el ? `${Math.round(el.volume * 100)}%${el.muted ? " · muted" : ""}` : "—"],
    ["Volume control", supported ? "Scriptable" : "System buttons only (iOS)"],
    ["Source host", el?.src ? (el.src.startsWith(location.origin) ? "this site" : new URL(el.src).host) : "—"],
  ];

  const copy = async () => {
    const report = [...rows.map(([k, v]) => `${k}: ${v}`), "", ...events.map((e) => `${new Date(e.t).toISOString()} ${e.type}${e.detail ? ` — ${e.detail}` : ""}`)].join("\n");
    try {
      await navigator.clipboard.writeText(report);
      toast("Diagnostics copied");
    } catch {
      toast("Couldn't access the clipboard", { tone: "error" });
    }
  };

  return (
    <div className="py-5" data-testid="playback-diagnostics">
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[160px_1fr]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-silver-500">{k}</dt>
            <dd className="break-words text-silver-200" data-diag={k}>
              {v}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 flex items-center justify-between">
        <p className="text-[11px] uppercase tracking-[0.24em] text-silver-500">Recent events</p>
        <Button variant="glass" className="h-9 px-4 text-xs" onClick={copy}>
          <Copy size={14} /> Copy report
        </Button>
      </div>
      <ol className="mt-3 max-h-56 space-y-1 overflow-y-auto font-mono text-[11px] text-silver-400">
        {events.length === 0 && <li>No playback events yet.</li>}
        {events.map((e, i) => (
          <li key={`${e.t}-${i}`}>
            <span className="text-silver-600">{new Date(e.t).toLocaleTimeString()}</span> <span className="text-lavender-300">{e.type}</span>
            {e.detail ? ` — ${e.detail}` : ""}
          </li>
        ))}
      </ol>
    </div>
  );
}
