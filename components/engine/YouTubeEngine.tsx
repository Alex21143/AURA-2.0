"use client";

import { useEffect, useRef, useState } from "react";
import { getTrack } from "@/lib/catalog";
import { logAudio } from "@/lib/diagnostics";
import { markYouTubeFailed, playbackFor, type YouTubeSource } from "@/lib/playback";
import { usePlayer, type PlayerState } from "@/store/player";
import { useUI } from "@/store/ui";

/**
 * Full-length playback through YouTube's official IFrame Player API, for catalog songs that have a
 * verified official upload (data/playback-sources.json).
 *
 * Rules this adapter keeps:
 *  - The player is always visible while it holds a song (YouTube requires a visible player of at
 *    least 200×200 px; its own controls, branding and any ads are left untouched).
 *  - Only one source plays: AudioEngine clears its <audio> element for these tracks, and this
 *    player is stopped as soon as the current track is not a YouTube track.
 *  - Status, position and duration come from the player itself, never from catalog metadata.
 *  - If YouTube refuses the embed (errors 2/5/100/101/150), the song falls back to Apple's preview
 *    and is labelled Preview; it is never presented as a full track that silently stops.
 */

type YTPlayer = {
  loadVideoById(o: { videoId: string; startSeconds?: number }): void;
  cueVideoById(o: { videoId: string; startSeconds?: number }): void;
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(s: number, allowSeekAhead: boolean): void;
  setVolume(v: number): void;
  mute(): void;
  unMute(): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
};

declare global {
  interface Window {
    YT?: { Player: new (el: HTMLElement | string, opts: unknown) => YTPlayer; PlayerState?: Record<string, number> };
    onYouTubeIframeAPIReady?: () => void;
    /** Exposed for diagnostics and tests. */
    __auraYouTube?: { videoId?: string; state?: number };
  }
}

const API_SRC = "https://www.youtube.com/iframe_api";
const S = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 } as const;

let apiPromise: Promise<void> | null = null;
function loadApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (apiPromise) return apiPromise;
  apiPromise = new Promise<void>((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
    const s = document.createElement("script");
    s.src = API_SRC;
    s.async = true;
    s.onerror = () => {
      apiPromise = null;
      reject(new Error("YouTube player could not load"));
    };
    document.head.appendChild(s);
  });
  return apiPromise;
}

function currentYouTube(s: PlayerState): { id: string; yt: YouTubeSource } | undefined {
  const id = s.queue[s.index];
  const track = id ? getTrack(id) : undefined;
  if (!track) return undefined;
  const pb = playbackFor(track);
  return pb.kind === "full" && pb.provider === "youtube" ? { id: track.id, yt: pb.youtube } : undefined;
}

export function YouTubeEngine() {
  const host = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const store = usePlayer;
    const ui = useUI.getState;
    let player: YTPlayer | null = null;
    let creating: Promise<YTPlayer> | null = null;
    let loadedToken = -1;
    let loadedVideo: string | undefined;
    let loadedTrack: string | undefined;
    let playedFor = -1;
    let poll: ReturnType<typeof setInterval> | undefined;
    let blockTimer: ReturnType<typeof setTimeout> | undefined;
    let lastResumeWrite = 0;
    let disposed = false;

    const setStatus = (st: Parameters<PlayerState["setStatus"]>[0], err: string | null = null) => store.getState().setStatus(st, err);

    const applyVolume = () => {
      if (!player) return;
      const s = store.getState();
      player.setVolume(Math.round(Math.min(1, Math.max(0, s.volume)) * 100));
      if (s.muted) player.mute();
      else player.unMute();
    };

    const fail = (code: number) => {
      const trackId = loadedTrack;
      if (!trackId) return;
      const track = getTrack(trackId);
      logAudio("unavailable", `youtube error ${code} for ${track?.title}`);
      markYouTubeFailed(trackId);
      player?.stopVideo();
      loadedVideo = undefined;
      ui().toast(`“${track?.title ?? "This song"}” can't play in full here — playing the 30-second preview instead.`, { tone: "error" });
      // Reload the same queue position: AudioEngine now resolves Apple's preview (labelled Preview).
      store.setState((s) => ({ loadToken: s.loadToken + 1 }));
    };

    const onState = (state: number) => {
      window.__auraYouTube = { videoId: loadedVideo, state };
      const s = store.getState();
      const cur = currentYouTube(s);
      if (!cur || cur.yt.videoId !== loadedVideo) return; // stale event from a previous video
      clearTimeout(blockTimer);
      if (state === S.PLAYING) {
        setStatus("playing");
        if (!s.playing) store.setState({ playing: true }); // started from YouTube's own controls
        if (playedFor !== s.loadToken) {
          playedFor = s.loadToken;
          s.markPlayed(cur.id);
        }
        logAudio("playing", `youtube ${loadedVideo}`);
      } else if (state === S.PAUSED) {
        if (s.playing) store.setState({ playing: false }); // paused from YouTube's own controls
        setStatus("ready");
      } else if (state === S.BUFFERING) {
        if (s.playing) setStatus("buffering");
      } else if (state === S.ENDED) {
        logAudio("ended", `youtube ${loadedVideo}`);
        s.setProgress(player?.getDuration() ?? s.duration, player?.getDuration() || undefined);
        s.handleEnded();
      } else if (state === S.CUED) {
        if (!s.playing) setStatus("ready");
      }
    };

    const ensurePlayer = (): Promise<YTPlayer> => {
      if (player) return Promise.resolve(player);
      if (creating) return creating;
      creating = loadApi().then(
        () =>
          new Promise<YTPlayer>((resolve) => {
            const el = document.createElement("div");
            host.current?.appendChild(el);
            const p = new window.YT!.Player(el, {
              width: "100%",
              height: "100%",
              playerVars: { playsinline: 1, rel: 0, modestbranding: 1, origin: window.location.origin },
              events: {
                onReady: () => {
                  player = p;
                  applyVolume();
                  resolve(p);
                },
                onStateChange: (e: { data: number }) => onState(e.data),
                onError: (e: { data: number }) => fail(e.data),
              },
            });
          }),
      );
      return creating;
    };

    const startPoll = () => {
      if (poll) return;
      poll = setInterval(() => {
        if (!player || !loadedVideo) return;
        const s = store.getState();
        const d = player.getDuration();
        const t = player.getCurrentTime();
        // Progress always comes from the player itself: the real length of the playing upload.
        s.setProgress(t, d > 0 ? d : undefined);
        if (Date.now() - lastResumeWrite > 5000) {
          lastResumeWrite = Date.now();
          s.setResumeAt(t);
        }
      }, 500);
    };
    const stopPoll = () => {
      clearInterval(poll);
      poll = undefined;
    };

    const deactivate = () => {
      clearTimeout(blockTimer);
      if (loadedVideo) player?.stopVideo();
      loadedVideo = undefined;
      loadedTrack = undefined;
      loadedToken = -1;
      stopPoll();
      setActive(false);
    };

    const reconcile = async (s = store.getState()) => {
      const cur = currentYouTube(s);
      if (!cur) return deactivate();
      setActive(true);
      if (s.loadToken !== loadedToken || cur.yt.videoId !== loadedVideo) {
        const fresh = loadedToken !== -1;
        loadedToken = s.loadToken;
        loadedVideo = cur.yt.videoId;
        loadedTrack = cur.id;
        if (s.playing) setStatus("loading");
        s.setProgress(0, cur.yt.durationSec);
        let p: YTPlayer;
        try {
          p = await ensurePlayer();
        } catch {
          if (disposed) return;
          setStatus("network-error", "Couldn't load YouTube's player");
          store.setState({ playing: false });
          ui().toast("Couldn't load YouTube's player. Check your connection.", { tone: "error" });
          loadedToken = -1;
          return;
        }
        if (disposed || loadedVideo !== cur.yt.videoId) return;
        const start = fresh ? 0 : Math.max(0, Math.floor(s.resumeAt || 0));
        const now = store.getState();
        if (now.playing) {
          p.loadVideoById({ videoId: cur.yt.videoId, startSeconds: start });
          armBlockCheck();
        } else p.cueVideoById({ videoId: cur.yt.videoId, startSeconds: start });
        applyVolume();
        startPoll();
        return;
      }
      if (!player) return;
      const st = player.getPlayerState();
      if (s.playing && st !== S.PLAYING && st !== S.BUFFERING) {
        player.playVideo();
        armBlockCheck();
      } else if (!s.playing && (st === S.PLAYING || st === S.BUFFERING)) player.pauseVideo();
    };

    /** Some browsers (iOS) refuse to start an embedded player from script: say so instead of spinning. */
    const armBlockCheck = () => {
      clearTimeout(blockTimer);
      blockTimer = setTimeout(() => {
        const st = player?.getPlayerState();
        if (store.getState().playing && st !== S.PLAYING && st !== S.BUFFERING) {
          store.setState({ playing: false });
          setStatus("blocked", "Tap play in the YouTube player to start");
          ui().toast("Your browser wants you to start this one in the YouTube player — tap its play button.", { tone: "error" });
        }
      }, 8000);
    };

    const unsub = store.subscribe((s, prev) => {
      if (s.volume !== prev.volume || s.muted !== prev.muted) applyVolume();
      if (s.seekRequest && s.seekRequest !== prev.seekRequest && player && loadedVideo && currentYouTube(s)) {
        player.seekTo(s.seekRequest.time, true);
        s.setProgress(s.seekRequest.time);
      }
      if (s.loadToken !== prev.loadToken || s.queue[s.index] !== prev.queue[prev.index] || s.playing !== prev.playing) void reconcile(s);
    });

    const initial = store.getState();
    if (currentYouTube(initial)) void reconcile({ ...initial, playing: false });

    return () => {
      disposed = true;
      unsub();
      stopPoll();
      clearTimeout(blockTimer);
    };
  }, []);

  // The official player stays visible while it holds a song (never hidden or shrunk below 200 px).
  return (
    <div
      data-testid="youtube-player"
      data-active={active ? "true" : "false"}
      role={active ? "region" : undefined}
      aria-label={active ? "YouTube player" : undefined}
      aria-hidden={active ? undefined : true}
      className={
        active
          ? "glass-strong fixed bottom-[calc(64px+var(--safe-bottom)+88px)] right-2 z-[60] w-[min(356px,calc(100vw-16px))] overflow-hidden rounded-2xl shadow-2xl md:bottom-[116px] md:right-4"
          : "pointer-events-none fixed -left-[9999px] top-0 h-px w-px overflow-hidden opacity-0"
      }
    >
      <div ref={host} className={active ? "h-[200px] w-full [&>iframe]:h-full [&>iframe]:w-full md:h-[200px]" : "h-px w-px"} />
    </div>
  );
}
