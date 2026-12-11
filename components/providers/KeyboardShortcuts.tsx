"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { usePlayer } from "@/store/player";
import { useUI, toast } from "@/store/ui";

export const SHORTCUTS: Array<{ keys: string[]; label: string }> = [
  { keys: ["Space"], label: "Play / pause" },
  { keys: ["Shift", "→"], label: "Next track" },
  { keys: ["Shift", "←"], label: "Previous track" },
  { keys: ["→"], label: "Forward 5 seconds" },
  { keys: ["←"], label: "Back 5 seconds" },
  { keys: ["Shift", "↑"], label: "Volume up" },
  { keys: ["Shift", "↓"], label: "Volume down" },
  { keys: ["M"], label: "Mute / unmute" },
  { keys: ["S"], label: "Toggle shuffle" },
  { keys: ["R"], label: "Cycle repeat" },
  { keys: ["L"], label: "Like current track" },
  { keys: ["Q"], label: "Toggle queue" },
  { keys: ["N"], label: "Now Playing" },
  { keys: ["/"], label: "Search" },
  { keys: ["?"], label: "Show shortcuts" },
  { keys: ["Esc"], label: "Close panels" },
];

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable) return true;
  if (tag === "INPUT") {
    const type = (el as HTMLInputElement).type;
    return type !== "checkbox" && type !== "radio" && type !== "button";
  }
  return false;
}

export function KeyboardShortcuts() {
  const router = useRouter();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
          e.preventDefault();
          focusSearch(router);
        }
        return;
      }
      const ui = useUI.getState();
      if (e.key === "Escape") {
        if (ui.shortcutsOpen) ui.setShortcutsOpen(false);
        else if (ui.playlistPicker) ui.closePlaylistPicker();
        else if (ui.queueOpen) ui.setQueueOpen(false);
        else if (ui.nowPlayingOpen) ui.setNowPlayingOpen(false);
        return;
      }
      if (isTypingTarget(e.target)) return;
      const target = e.target as HTMLElement | null;
      const onControl = target?.closest("button, a, [role='slider'], input[type='range'], [role='menuitem'], [role='option']");
      const p = usePlayer.getState();

      switch (e.key) {
        case " ":
        case "k":
        case "K":
          if (onControl && e.key === " ") return; // let Space activate the focused control
          e.preventDefault();
          p.togglePlay();
          break;
        case "ArrowRight":
          if (onControl && target?.matches("input[type='range']")) return;
          e.preventDefault();
          if (e.shiftKey) p.next();
          else p.seekBy(5);
          break;
        case "ArrowLeft":
          if (onControl && target?.matches("input[type='range']")) return;
          e.preventDefault();
          if (e.shiftKey) p.previous();
          else p.seekBy(-5);
          break;
        case "ArrowUp":
          if (!e.shiftKey) return;
          e.preventDefault();
          p.setVolume(Math.min(1, (p.muted ? 0 : p.volume) + 0.05));
          break;
        case "ArrowDown":
          if (!e.shiftKey) return;
          e.preventDefault();
          p.setVolume(Math.max(0, p.volume - 0.05));
          break;
        case "m":
        case "M":
          p.toggleMute();
          break;
        case "s":
        case "S":
          p.toggleShuffle();
          toast(usePlayer.getState().shuffle ? "Shuffle on" : "Shuffle off");
          break;
        case "r":
        case "R": {
          p.cycleRepeat();
          const mode = usePlayer.getState().repeat;
          toast(mode === "off" ? "Repeat off" : mode === "all" ? "Repeat all" : "Repeat one");
          break;
        }
        case "l":
        case "L": {
          const id = p.queue[p.index];
          if (!id) return;
          p.toggleFavorite(id);
          toast(usePlayer.getState().favorites.includes(id) ? "Added to Favorites" : "Removed from Favorites");
          break;
        }
        case "q":
        case "Q":
          ui.setQueueOpen(!ui.queueOpen);
          break;
        case "n":
        case "N":
          ui.setNowPlayingOpen(!ui.nowPlayingOpen);
          break;
        case "/":
          e.preventDefault();
          focusSearch(router);
          break;
        case "?":
          ui.setShortcutsOpen(!ui.shortcutsOpen);
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  return null;
}

function focusSearch(router: ReturnType<typeof useRouter>) {
  const input = document.querySelector<HTMLInputElement>("[data-global-search]:not([hidden])");
  if (input && input.offsetParent !== null) {
    input.focus();
    input.select();
  } else {
    router.push("/search");
  }
}
