"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { getTrack } from "@/lib/catalog";
import { logAudio } from "@/lib/diagnostics";
import { peekResolved, resolveSource, ResolveError } from "@/lib/preview";
import { markRemoteUnavailable } from "@/lib/remoteTracks";
import type { Track } from "@/lib/types";
import { usePlayer, type EngineStatus } from "@/store/player";
import { useUI } from "@/store/ui";
import { playbackFor } from "@/lib/playback";

/**
 * The one and only audio element in AURA.
 *
 * Created once per page lifetime (module singleton that survives React re-mounts, Strict Mode
 * and client-side route changes) and driven entirely by the Zustand player store. Components
 * never touch the element; they change store state and this engine reconciles the element.
 * It is independent of the 3D world: playback works with the scene off, paused or unsupported.
 *
 * Truthfulness rules:
 *  - `status` only becomes "playing" from the element's own `playing` event.
 *  - A rejected play() is always surfaced ("blocked" or "error"), never reported as playing.
 *  - Muted / zero-volume playback triggers a visible warning instead of silent playback.
 */

declare global {
  interface Window {
    __auraAudio?: HTMLAudioElement;
    __auraResetting?: boolean;
    /** Playback diagnostics ring buffer (lib/diagnostics.ts). */
    __auraDiagnostics?: unknown;
    /** World camera journey state, for diagnostics and tests (components/world/LofiWorld.tsx). */
    __auraJourney?: { u: number; target: number; place: string; camera: number[]; moving: boolean };
    __auraWorldFrames?: number;
  }
}

// 0.1s of silence, used to "unlock" the element on iOS during the first user gesture.
const SILENT_WAV = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

export function getAudioElement(): HTMLAudioElement {
  if (!window.__auraAudio) {
    const audio = new Audio();
    audio.preload = "metadata";
    audio.setAttribute("playsinline", "");
    audio.setAttribute("data-aura-audio", "");
    audio.style.display = "none";
    document.body.appendChild(audio);
    window.__auraAudio = audio;
  }
  return window.__auraAudio;
}

/** iOS Safari ignores element.volume (always 1); detect so the UI can point to hardware buttons. */
function detectVolumeSupport(): boolean {
  try {
    const probe = new Audio();
    probe.volume = 0.5;
    return Math.abs(probe.volume - 0.5) < 0.01;
  } catch {
    return true;
  }
}

const host = (url: string) => {
  if (url.startsWith("/")) return "aura (bundled)";
  try {
    return new URL(url).host;
  } catch {
    return "unknown";
  }
};

export function AudioEngine() {
  const router = useRouter();
  const routerRef = useRef(router);
  useEffect(() => {
    routerRef.current = router;
  }, [router]);
  useEffect(() => {
    const audio = getAudioElement();
    const store = usePlayer;
    const ui = useUI.getState;
    const setStatus = (status: EngineStatus, error: string | null = null) => store.getState().setStatus(status, error);

    let loadedId: string | undefined;
    let loadedToken = -1;
    let loadSeq = 0;
    let loading = false;
    let playedMarkedFor = -1;
    let consecutiveErrors = 0;
    let lastResumeWrite = 0;
    let unlocked = false;
    let lastSrcChange = 0;
    let skipTimer: ReturnType<typeof setTimeout> | undefined;
    let mismatchSince = 0;
    let lastSilentWarn = 0;
    let validatedFor = -2;
    /** True while the current track plays in YouTube's embedded player instead of this element. */
    let external = false;

    store.setState({ volumeSupported: detectVolumeSupport() });

    const setSrc = (url: string) => {
      lastSrcChange = Date.now();
      audio.src = url;
    };
    const isSilent = () => audio.src === SILENT_WAV;

    const applyVolume = () => {
      const s = store.getState();
      audio.volume = Math.min(1, Math.max(0, s.volume));
      audio.muted = s.muted;
    };

    /** Warn instead of playing silently. */
    const guardSilence = () => {
      const s = store.getState();
      if (!(s.muted || s.volume < 0.01) || Date.now() - lastSilentWarn < 8000) return;
      lastSilentWarn = Date.now();
      logAudio("silent-guard", `muted=${s.muted} volume=${s.volume.toFixed(2)}`);
      ui().toast("Sound is muted", {
        action: {
          label: "Unmute",
          onClick: () => {
            const p = store.getState();
            if (p.volume < 0.05) p.setVolume(0.8);
            else store.setState({ muted: false });
          },
        },
      });
    };

    const safePlay = () => {
      guardSilence();
      logAudio("play-request", host(audio.src));
      const p = audio.play();
      p?.catch((err: DOMException) => {
        if (err?.name === "AbortError") return; // superseded by a newer load
        if (err?.name === "NotAllowedError") {
          logAudio("autoplay-blocked", err.message);
          store.setState({ playing: false });
          setStatus("blocked", "Your browser blocked playback until you tap play");
          ui().toast("Your browser blocked playback — tap play to start.", { tone: "error" });
          return;
        }
        logAudio("play-rejected", `${err?.name}: ${err?.message}`);
        // The source itself failed (missing file, unreachable storage, undecodable): the element's
        // "error" event explains why and decides whether to skip — don't pre-empt it here.
        if (err?.name === "NotSupportedError" || audio.error) return;
        store.setState({ playing: false });
        setStatus("error", "This audio couldn't be played");
        ui().toast("This audio couldn't be played.", { tone: "error" });
      });
    };

    const handleFailure = (id: string, reason: "unavailable" | "network" | "rate-limited" | "media" | "preview-only", detail?: string, wantedPlaying?: boolean) => {
      const s = store.getState();
      // Whether the listener wanted music at the moment the failure happened (async checks may finish later).
      const intent = wantedPlaying ?? s.playing;
      const track = getTrack(id);
      const name = track ? `“${track.title}”` : "This track";
      const full = track ? playbackFor(track).kind === "full" || track.source.kind === "audius" : false;
      if (reason === "preview-only") reason = "unavailable";
      if (reason === "unavailable" || reason === "media") {
        s.markUnavailable(id);
        consecutiveErrors += 1;
        logAudio(reason === "media" ? "media-error" : "unavailable", track?.title);
        // Skip whenever something can follow: a later playable song, repeat-all, or library continuation.
        // Five failures in a row stop it (e.g. the music storage isn't reachable at all).
        const hasNext = s.autoplay || s.repeat === "all" || s.queue.some((q, i) => i > s.index && !s.unavailable[q] && q !== id);
        const canSkip = intent && consecutiveErrors < 5 && hasNext;
        setStatus("unavailable", detail ?? (full ? "This song couldn't be played" : "No playable audio for this song"));
        ui().toast(`${name} ${detail ? `— ${detail.charAt(0).toLowerCase()}${detail.slice(1)}` : full ? "couldn't be played" : "has no playable audio"}${canSkip ? " — skipping" : ""}.`, { tone: "error" });
        if (canSkip) {
          clearTimeout(skipTimer);
          skipTimer = setTimeout(() => store.getState().next(), 1200);
        } else {
          store.setState({ playing: false });
        }
        return;
      }
      logAudio("network-error", reason);
      setStatus("network-error", reason === "rate-limited" ? "The music service is busy" : "Couldn't reach the music file");
      store.setState({ playing: false });
      ui().toast(
        reason === "rate-limited" ? "The music service is busy. Try again in a moment." : "Couldn't load the song. Check your connection.",
        { tone: "error" },
      );
    };

    const load = async (id: string | undefined, token: number, autoplay: boolean, resumeAt: number) => {
      clearTimeout(skipTimer);
      const seq = ++loadSeq;
      loadedId = id;
      loadedToken = token;
      external = false;
      document.documentElement.dataset.auraTrack = id ?? ""; // diagnostics/tests: the track the engine holds
      if (!id) {
        audio.removeAttribute("src");
        audio.load();
        setStatus("idle");
        return;
      }
      const track = getTrack(id);
      if (!track) return;
      loading = true;
      audio.pause();
      const pb = playbackFor(track);
      logAudio("load", `${track.title} (${pb.kind === "full" ? pb.provider : pb.kind})`);
      if (pb.kind === "unavailable") {
        loading = false;
        audio.removeAttribute("src");
        audio.load();
        handleFailure(id, "unavailable", pb.reason);
        return;
      }
      const cached = peekResolved(track);
      setStatus(autoplay ? "loading" : "idle");
      try {
        const source = cached ?? (await resolveSource(track));
        if (seq !== loadSeq) return; // a newer load started while resolving
        store.getState().setIsPreview(source.isPreview);
        if (source.youtubeId) {
          // YouTubeEngine plays this one; make sure this element is silent and idle (never two sources at once).
          external = true;
          loading = false;
          audio.pause();
          audio.removeAttribute("src");
          audio.load();
          logAudio("source", "youtube (official embedded player)");
          return;
        }
        setSrc(source.url);
        logAudio("source", host(source.url));
        if (resumeAt > 0) {
          const restore = () => {
            if (seq === loadSeq && resumeAt < (audio.duration || Infinity) - 1) audio.currentTime = resumeAt;
          };
          audio.addEventListener("loadedmetadata", restore, { once: true });
        }
        loading = false;
        if (autoplay && store.getState().playing) safePlay();
        else setStatus("ready");
      } catch (err) {
        if (seq !== loadSeq) return;
        loading = false;
        handleFailure(id, err instanceof ResolveError ? err.reason : "network");
      }
    };

    const reconcile = (s = store.getState()) => {
      const id = s.queue[s.index];
      if (s.loadToken !== loadedToken || id !== loadedId) {
        // The very first load after a page load restores the saved position; later loads start from 0.
        const fresh = loadedToken !== -1 && s.loadToken !== loadedToken;
        void load(id, s.loadToken, s.playing, fresh ? 0 : s.resumeAt);
        return;
      }
      if (loading || external) return;
      if (s.playing && audio.paused) {
        if (!audio.src || isSilent() || ["unavailable", "network-error", "error"].includes(s.status)) void load(id, s.loadToken, true, s.position);
        else safePlay();
      } else if (!s.playing && !audio.paused) {
        audio.pause();
      }
    };

    // ── element events ───────────────────────────────────────────
    const onTime = () => {
      if (isSilent()) return;
      const s = store.getState();
      s.setProgress(audio.currentTime, Number.isFinite(audio.duration) ? audio.duration : undefined);
      const now = Date.now();
      if (now - lastResumeWrite > 5000 && !window.__auraResetting) {
        lastResumeWrite = now;
        s.setResumeAt(audio.currentTime);
      }
    };
    const onMeta = () => {
      if (isSilent()) return;
      if (Number.isFinite(audio.duration)) {
        const s = store.getState();
        // Progress always uses the element's real duration — never a fixed 30-second preview length.
        s.setProgress(audio.currentTime, audio.duration);
        logAudio("metadata", `duration ${audio.duration.toFixed(1)}s`);
        const id = s.queue[s.index];
        const track = id ? getTrack(id) : undefined;
        if (track) validateDuration(id!, track, audio.duration);
      }
    };
    /** A full-length track must not turn out to be a ~30s preview; never pass a preview off as the song. */
    const validateDuration = (id: string, track: Track, actual: number) => {
      if (track.source.kind !== "audius" || validatedFor === loadedToken) return;
      validatedFor = loadedToken;
      const expected = track.duration;
      if (expected >= 60 && actual <= 35) {
        logAudio("duration-mismatch", `expected ${expected}s, stream is ${actual.toFixed(1)}s — preview only`);
        audio.pause();
        handleFailure(id, "preview-only", "Audius served only a preview of this track");
        return;
      }
      if (expected > 0 && Math.abs(actual - expected) > Math.max(10, expected * 0.1)) logAudio("duration-mismatch", `expected ${expected}s, stream is ${actual.toFixed(1)}s`);
      else logAudio("duration-ok", `${actual.toFixed(1)}s (full length)`);
    };
    const onPlaying = () => {
      if (isSilent()) return;
      const s = store.getState();
      setStatus("playing");
      consecutiveErrors = 0;
      logAudio("playing", `t=${audio.currentTime.toFixed(1)} vol=${audio.volume.toFixed(2)} muted=${audio.muted}`);
      // The element must reflect the store's volume — fix any drift (e.g. restored state).
      if (Math.abs(audio.volume - s.volume) > 0.01 && s.volumeSupported) audio.volume = s.volume;
      if (audio.muted !== s.muted) audio.muted = s.muted;
      const id = s.queue[s.index];
      if (id && playedMarkedFor !== s.loadToken) {
        playedMarkedFor = s.loadToken;
        s.markPlayed(id);
        // warm the next track so skipping feels instant
        const nextId = s.queue[s.index + 1] ?? (s.repeat === "all" ? s.queue[0] : undefined);
        const next = nextId ? getTrack(nextId) : undefined;
        if (next) resolveSource(next).catch(() => undefined);
      }
    };
    const onWaiting = () => {
      if (isSilent() || !store.getState().playing) return;
      setStatus("buffering");
      logAudio("buffering");
    };
    const onStalled = () => {
      if (!isSilent() && store.getState().playing) logAudio("stalled", `networkState=${audio.networkState}`);
    };
    const onPause = () => {
      if (!audio.paused || isSilent()) return;
      if (audio.error) return; // a failed source, not a pause: onError decides what happens next
      const s = store.getState();
      // Swapping src makes the browser fire "pause"; ignore that only while the user still wants
      // playback. A pause the user asked for (store.playing === false) is always applied, even
      // within the window — otherwise status could stay "playing" over a paused element.
      if (Date.now() - lastSrcChange < 600 && s.playing) return;
      if (["playing", "buffering"].includes(s.status)) setStatus("ready");
      logAudio("pause", `t=${audio.currentTime.toFixed(1)}`);
      // Paused by the OS / browser (headphones unplugged, interruption): reflect it in the UI.
      if (!loading && !audio.ended && s.playing && audio.src) store.setState({ playing: false });
    };
    const onPlay = () => {
      // Ignore stale "play" events queued before a pause we already applied.
      if (audio.paused) return;
      if (!loading && !store.getState().playing && !isSilent()) store.setState({ playing: true });
    };
    const onEnded = () => {
      logAudio("ended");
      store.getState().handleEnded();
    };
    const onError = () => {
      if (!audio.src || isSilent() || loading) return;
      const code = audio.error?.code;
      const id = store.getState().queue[store.getState().index];
      if (!id) return;
      // 2 = network, 4 = source not supported / not found, 3 = decode
      const track = getTrack(id);
      if (track?.source.kind === "audius" && code !== 3) {
        // Find out *why* (gated, deleted, Audius down) instead of guessing from the media error.
        const seq = loadSeq;
        void fetch(`/api/audius/tracks/${encodeURIComponent(track.source.id)}`)
          .then(async (res) => {
            if (seq !== loadSeq) return;
            if (res.status === 404) {
              markRemoteUnavailable(id, "deleted");
              return handleFailure(id, "unavailable", "This track was removed from Audius");
            }
            if (res.status === 429) return handleFailure(id, "rate-limited");
            if (!res.ok) return handleFailure(id, "network");
            const { track: fresh } = (await res.json()) as { track?: { playable: boolean; unavailableReason?: "gated" } };
            if (fresh && !fresh.playable) {
              markRemoteUnavailable(id, fresh.unavailableReason);
              return handleFailure(id, "unavailable", fresh.unavailableReason === "gated" ? "This track is gated by the artist" : "This track can't be streamed");
            }
            handleFailure(id, code === 2 ? "network" : "media");
          })
          .catch(() => seq === loadSeq && handleFailure(id, "network"));
        return;
      }
      if (track?.source.kind === "file" && code !== 3) {
        // Your own file: say whether it is missing from the music storage or just unreachable.
        const seq = loadSeq;
        const src = audio.currentSrc || audio.src;
        const wanted = store.getState().playing;
        void fetch(src, { method: "HEAD", cache: "no-store" })
          .then((res) => {
            if (seq !== loadSeq) return;
            // Private music: not signed in (or the session expired). Every song would fail the same
            // way, so don't skip through the queue: stop and take the listener to the sign-in page.
            if (res.status === 401) {
              handleFailure(id, "media", "Sign in to play your music", false);
              const here = `${window.location.pathname}${window.location.search}`;
              if (!window.location.pathname.startsWith("/signin")) routerRef.current.push(`/signin?next=${encodeURIComponent(here)}`);
              return;
            }
            if (res.status === 503) return handleFailure(id, "media", "Music storage isn't set up on this server yet", false);
            if (res.status === 404 || res.status === 403) return handleFailure(id, "media", "The music file wasn't found in AURA's music storage", wanted);
            if (res.ok) return handleFailure(id, "media", "This file couldn't be decoded by your browser", wanted);
            handleFailure(id, "network");
          })
          .catch(() => seq === loadSeq && handleFailure(id, "network"));
        return;
      }
      handleFailure(id, code === 2 ? "network" : code === 3 ? "media" : "media", code === 3 ? "This file couldn't be decoded by your browser" : undefined);
    };
    const onVolume = () => logAudio("volume", `${Math.round(audio.volume * 100)}%${audio.muted ? " (muted)" : ""}`);

    const handlers: Array<[keyof HTMLMediaElementEventMap, () => void]> = [
      ["timeupdate", onTime],
      ["loadedmetadata", onMeta],
      ["durationchange", onMeta],
      ["playing", onPlaying],
      ["waiting", onWaiting],
      ["stalled", onStalled],
      ["pause", onPause],
      ["play", onPlay],
      ["ended", onEnded],
      ["error", onError],
      ["volumechange", onVolume],
    ];
    // While YouTube plays the current track, this element's events (emptied/pause after clearing src)
    // must not touch the shared player state.
    const guarded = handlers.map(([e, h]) => [e, () => { if (!external) h(); }] as const);
    guarded.forEach(([e, h]) => audio.addEventListener(e, h));

    // ── iOS / Safari unlock on first gesture ─────────────────────
    const unlock = () => {
      if (unlocked) return;
      unlocked = true;
      if (!audio.src) {
        setSrc(SILENT_WAV);
        audio
          .play()
          ?.then(() => {
            if (audio.src === SILENT_WAV) audio.pause();
          })
          .catch(() => undefined);
      }
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
    };
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("keydown", unlock, true);

    const onPageHide = () => {
      if (!window.__auraResetting && !external) store.getState().setResumeAt(audio.currentTime);
    };
    window.addEventListener("pagehide", onPageHide);

    // ── safety net: intent and element must agree ────────────────
    const watchdog = setInterval(() => {
      const s = store.getState();
      if (loading || external || isSilent()) return (mismatchSince = 0);
      const wantsPlay = s.playing;
      const isPlaying = !audio.paused && !audio.ended;
      // Status must never claim "playing" over a paused element (truthful state), whatever the cause.
      if (!isPlaying && !wantsPlay && s.status === "playing" && !audio.ended) {
        logAudio("state-fix", "status=playing but element paused");
        setStatus("ready");
      }
      if (wantsPlay === isPlaying || (wantsPlay && ["loading", "buffering"].includes(s.status))) return (mismatchSince = 0);
      mismatchSince ||= Date.now();
      if (Date.now() - mismatchSince < 3000) return;
      mismatchSince = 0;
      logAudio("state-fix", `store.playing=${wantsPlay} element.paused=${audio.paused}`);
      if (isPlaying) audio.pause();
      else {
        store.setState({ playing: false });
        if (s.status === "playing" || s.status === "buffering") setStatus("ready");
      }
    }, 1000);

    // ── store subscription ───────────────────────────────────────
    applyVolume();
    const unsub = store.subscribe((s, prev) => {
      if (s.volume !== prev.volume || s.muted !== prev.muted) applyVolume();
      if (s.seekRequest && s.seekRequest !== prev.seekRequest && !external && audio.src && !isSilent()) {
        try {
          audio.currentTime = s.seekRequest.time;
        } catch {
          /* not seekable yet */
        }
      }
      if (s.loadToken !== prev.loadToken || s.queue[s.index] !== prev.queue[prev.index] || s.playing !== prev.playing) reconcile(s);
    });

    // A saved "muted"/zero-volume preference can be restored *after* the user already pressed play
    // (fast tap during hydration). Apply it and warn, rather than going silent without explanation.
    const unsubHydrate = usePlayer.persist.onFinishHydration(() => {
      applyVolume();
      if (!audio.paused && !isSilent()) guardSilence();
    });

    // Pick up a state restored from storage before this effect ran.
    const initial = store.getState();
    if (initial.queue.length && loadedId === undefined) reconcile({ ...initial, playing: false });

    return () => {
      unsub();
      unsubHydrate();
      clearTimeout(skipTimer);
      clearInterval(watchdog);
      guarded.forEach(([e, h]) => audio.removeEventListener(e, h));
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, []);

  return null;
}
