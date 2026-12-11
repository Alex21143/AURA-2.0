import { beforeEach, describe, expect, it } from "vitest";
import { usePlayer } from "@/store/player";
import { PLAYLISTS } from "@/lib/catalog";

const ids = PLAYLISTS.find((pl) => pl.trackIds.length >= 5)!.trackIds.slice(0, 5);
const p = () => usePlayer.getState();

beforeEach(() => {
  usePlayer.setState({
    queue: [], originalQueue: [], index: 0, manualCount: 0, playing: false, shuffle: false, repeat: "off",
    favorites: [], recent: [], position: 0, duration: 0, loadToken: 0, context: null, autoplay: true, unavailable: {},
  });
});

describe("player store", () => {
  it("plays a list from a given index", () => {
    p().playTracks(ids, 2);
    expect(p().queue).toEqual(ids);
    expect(p().index).toBe(2);
    expect(p().playing).toBe(true);
  });

  it("ignores unknown track ids", () => {
    p().playTracks(["nope", ids[0]]);
    expect(p().queue[0]).toBe(ids[0]);
    expect(p().queue).not.toContain("nope");
  });

  it("with autoplay off, advances and stops at the end without repeat", () => {
    p().setAutoplay(false);
    p().playTracks(ids, 3);
    p().next();
    expect(p().index).toBe(4);
    p().next();
    expect(p().index).toBe(4);
    expect(p().playing).toBe(false);
  });

  it("wraps with repeat all and replays with repeat one", () => {
    p().playTracks(ids, 4);
    p().setRepeat("all");
    p().handleEnded();
    expect(p().index).toBe(0);
    p().setRepeat("one");
    const token = p().loadToken;
    p().handleEnded();
    expect(p().index).toBe(0);
    expect(p().loadToken).toBe(token + 1);
  });

  it("previous restarts after 3 seconds, otherwise goes back", () => {
    p().playTracks(ids, 2);
    usePlayer.setState({ position: 10 });
    p().previous();
    expect(p().index).toBe(2);
    expect(p().seekRequest?.time).toBe(0);
    usePlayer.setState({ position: 1 });
    p().previous();
    expect(p().index).toBe(1);
  });

  it("shuffle keeps the current track and history, reorders only what's next, and restores order when disabled", () => {
    p().playTracks(ids, 2);
    const token = p().loadToken;
    p().toggleShuffle();
    expect(p().index).toBe(2);
    expect(p().queue.slice(0, 3)).toEqual(ids.slice(0, 3));
    expect([...p().queue.slice(3)].sort()).toEqual([...ids.slice(3)].sort());
    expect(p().loadToken).toBe(token); // the current song is not reloaded
    p().toggleShuffle();
    expect(p().queue).toEqual(ids);
    expect(p().index).toBe(2);
  });

  it("shuffle play starts with a random track and contains every track", () => {
    p().playTracks(ids, 0, null, { shuffle: true });
    expect(p().shuffle).toBe(true);
    expect([...p().queue].sort()).toEqual([...ids].sort());
  });

  it("add to queue goes ahead of the context, after earlier queued songs; play next goes first", () => {
    p().playTracks(ids.slice(0, 3), 0);
    p().addToQueue([ids[4]]);
    expect(p().queue).toEqual([ids[0], ids[4], ids[1], ids[2]]);
    p().addToQueue([ids[3]]);
    expect(p().queue).toEqual([ids[0], ids[4], ids[3], ids[1], ids[2]]);
    p().playNext([ids[2]]);
    expect(p().queue.slice(0, 4)).toEqual([ids[0], ids[2], ids[4], ids[3]]);
    expect(p().manualCount).toBe(3);
    p().next();
    expect(p().queue[p().index]).toBe(ids[2]);
    expect(p().manualCount).toBe(2);
  });

  it("adding to an empty queue starts playback", () => {
    p().addToQueue([ids[1]]);
    expect(p().queue[0]).toBe(ids[1]);
    expect(p().playing).toBe(true);
  });

  it("removes from queue and keeps the current index stable", () => {
    p().playTracks(ids, 2);
    p().removeFromQueue(0);
    expect(p().index).toBe(1);
    expect(p().queue[p().index]).toBe(ids[2]);
    p().removeFromQueue(3);
    expect(p().queue).toEqual([ids[1], ids[2], ids[3]]);
  });

  it("clear queue keeps only the current track", () => {
    p().playTracks(ids, 3);
    p().clearQueue();
    expect(p().queue).toEqual([ids[3]]);
    expect(p().index).toBe(0);
  });

  it("moves items in the queue and tracks the current index", () => {
    p().playTracks(ids, 1);
    p().moveInQueue(1, 3);
    expect(p().queue[p().index]).toBe(ids[1]);
    expect(p().index).toBe(3);
  });

  it("toggles favorites and records recently played without duplicates", () => {
    p().toggleFavorite(ids[0]);
    expect(p().favorites).toEqual([ids[0]]);
    p().toggleFavorite(ids[0]);
    expect(p().favorites).toEqual([]);
    p().markPlayed(ids[0]);
    p().markPlayed(ids[1]);
    p().markPlayed(ids[0]);
    expect(p().recent.map((r) => r.id)).toEqual([ids[0], ids[1]]);
  });

  it("volume and mute behave", () => {
    p().setVolume(0.3);
    expect(p().volume).toBe(0.3);
    p().toggleMute();
    expect(p().muted).toBe(true);
    p().toggleMute();
    expect(p().muted).toBe(false);
    p().setVolume(4);
    expect(p().volume).toBe(1);
  });

  it("clicking the current track toggles pause instead of restarting", () => {
    p().playTracks(ids, 0);
    const token = p().loadToken;
    p().playTrack(ids[0]);
    expect(p().playing).toBe(false);
    expect(p().loadToken).toBe(token);
  });
});

describe("audio state validation", () => {
  it("initialises at 80% volume, unmuted, idle", async () => {
    const { DEFAULT_VOLUME } = await import("@/store/player");
    expect(DEFAULT_VOLUME).toBe(0.8);
    const fresh = usePlayer.getInitialState();
    expect(fresh.volume).toBe(0.8);
    expect(fresh.muted).toBe(false);
    expect(fresh.status).toBe("idle");
    expect(fresh.playing).toBe(false);
  });

  it("clamps volume to 0–100% and ignores invalid values", () => {
    p().setVolume(1.7);
    expect(p().volume).toBe(1);
    p().setVolume(-3);
    expect(p().volume).toBe(0);
    expect(p().muted).toBe(true);
    p().setVolume(Number.NaN);
    expect(p().volume).toBe(0);
  });

  it("raising the volume restores sound; mute/unmute round-trips", () => {
    p().setVolume(0.6);
    p().toggleMute();
    expect(p().muted).toBe(true);
    p().setVolume(0.4);
    expect(p().muted).toBe(false);
    p().toggleMute();
    p().toggleMute();
    expect(p().muted).toBe(false);
    expect(p().volume).toBe(0.4);
  });

  it("unmuting from zero volume restores an audible level", () => {
    p().setVolume(0);
    expect(p().muted).toBe(true);
    p().toggleMute();
    expect(p().muted).toBe(false);
    expect(p().volume).toBeGreaterThan(0.3);
  });

  it("sanitises a corrupted persisted volume on rehydrate", async () => {
    const persist = usePlayer.persist.getOptions();
    const merged = persist.merge!({ volume: "loud", muted: "yes" } as never, usePlayer.getInitialState()) as ReturnType<typeof usePlayer.getState>;
    expect(merged.volume).toBe(0.8);
    expect(merged.muted).toBe(false);
  });
});
