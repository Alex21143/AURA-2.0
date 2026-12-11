import { beforeEach, describe, expect, it } from "vitest";
import { usePlayer } from "@/store/player";
import { ALBUMS, LIBRARY_ORDER, getTrack } from "@/lib/catalog";
import { buildContinuation, spreadArtists, type TrackInfo } from "@/lib/queue";

const p = () => usePlayer.getState();
const LIB = LIBRARY_ORDER;
const current = () => p().queue[p().index];
const upcoming = () => p().queue.slice(p().index + 1);
const album = ALBUMS.find((a) => a.trackIds.filter((id) => LIB.includes(id)).length >= 3)!;
const albumIds = album.trackIds.filter((id) => LIB.includes(id));
const search = { type: "search" as const, label: "Search: “x”" };

beforeEach(() => {
  usePlayer.setState({
    queue: [], originalQueue: [], index: 0, manualCount: 0, playing: false, shuffle: false, repeat: "off",
    favorites: [], recent: [], position: 0, duration: 0, loadToken: 0, context: null, autoplay: true, unavailable: {},
  });
});

describe("continuous playback (Spotify-style)", () => {
  it("a song played from search is current, with the rest of the library lined up after it", () => {
    const song = LIB[7];
    p().playTracks([song], 0, search);
    expect(current()).toBe(song);
    expect(p().playing).toBe(true);
    expect(new Set(upcoming()).size).toBe(upcoming().length); // no duplicates
    expect([...upcoming()].sort()).toEqual(LIB.filter((id) => id !== song).sort());
    expect(p().context?.type).toBe("search");
  });

  it("Next after a search result moves straight to another song and keeps playing", () => {
    p().playTracks([LIB[3]], 0, search);
    const token = p().loadToken;
    p().next();
    expect(current()).not.toBe(LIB[3]);
    expect(p().playing).toBe(true);
    expect(p().loadToken).toBe(token + 1);
  });

  it("an album plays in order, then continues with the library without repeating the album", () => {
    p().playTracks(albumIds, 0, { type: "album", id: album.id, label: album.title });
    for (let i = 1; i < albumIds.length; i++) {
      p().next();
      expect(current()).toBe(albumIds[i]);
    }
    p().handleEnded(); // the last album song finishes naturally
    expect(p().playing).toBe(true);
    expect(albumIds).not.toContain(current());
    expect(p().context?.id).toBe("library");
    expect(upcoming().some((id) => albumIds.includes(id))).toBe(false);
  });

  it("a song that ends on its own starts the next one", () => {
    p().playTracks(albumIds, 0);
    p().handleEnded();
    expect(current()).toBe(albumIds[1]);
    expect(p().playing).toBe(true);
  });

  it("with shuffle on, skipping plays every library song once before anything repeats", () => {
    p().playTracks([LIB[0]], 0, search, { shuffle: true });
    const heard = [current()];
    for (let i = 1; i < LIB.length; i++) {
      p().next();
      heard.push(current());
    }
    expect(new Set(heard).size).toBe(LIB.length);
    // The next pass doesn't open with something just heard.
    p().next();
    expect(p().playing).toBe(true);
    expect(heard.slice(-20)).not.toContain(current());
  });

  it("toggling shuffle never interrupts the current song and never re-queues played songs", () => {
    p().playTracks(albumIds, 0);
    p().next();
    const playing = current();
    const token = p().loadToken;
    p().toggleShuffle();
    expect(current()).toBe(playing);
    expect(p().loadToken).toBe(token);
    expect(upcoming()).not.toContain(albumIds[0]);
    p().toggleShuffle();
    expect(current()).toBe(playing);
    expect(upcoming()).toEqual(albumIds.slice(2));
    expect(p().loadToken).toBe(token);
  });

  it("shuffle leaves hand-queued songs where they are", () => {
    p().playTracks(albumIds, 0);
    p().addToQueue([LIB[50]]);
    p().toggleShuffle();
    expect(upcoming()[0]).toBe(LIB[50]);
  });

  it("hand-queued songs survive starting a new context", () => {
    p().playTracks(albumIds, 0);
    p().addToQueue([LIB[60]]);
    p().playTracks([LIB[61]], 0, search);
    expect(current()).toBe(LIB[61]);
    expect(upcoming()[0]).toBe(LIB[60]);
    expect(p().manualCount).toBe(1);
  });

  it("Next skips songs that failed to load", () => {
    p().playTracks(albumIds, 0);
    p().markUnavailable(albumIds[1]);
    p().next();
    expect(current()).toBe(albumIds[2]);
    expect(p().playing).toBe(true);
  });

  it("with autoplay off, the end of a context stops instead of continuing", () => {
    p().setAutoplay(false);
    p().playTracks([LIB[5]], 0, search);
    expect(upcoming()).toEqual([]);
    p().next();
    expect(current()).toBe(LIB[5]);
    expect(p().playing).toBe(false);
  });

  it("repeat all loops the context rather than continuing into the library", () => {
    p().setRepeat("all");
    p().playTracks(albumIds, albumIds.length - 1);
    p().next();
    expect(current()).toBe(albumIds[0]);
  });

  it("Previous walks back through history after skips", () => {
    p().playTracks([LIB[9]], 0, search);
    p().next();
    p().next();
    const second = p().queue[1];
    p().previous();
    expect(current()).toBe(second);
    p().previous();
    expect(current()).toBe(LIB[9]);
  });

  it("removing and moving queued songs keeps the hand-queued block right", () => {
    p().playTracks(albumIds, 0);
    p().addToQueue([LIB[70], LIB[71]]);
    p().removeFromQueue(1);
    expect(p().manualCount).toBe(1);
    expect(upcoming()[0]).toBe(LIB[71]);
    p().moveInQueue(1, 3); // drag the queued song down into the album
    expect(p().manualCount).toBe(0);
  });
});

describe("buildContinuation", () => {
  const info = (id: string): TrackInfo | undefined => {
    const t = getTrack(id);
    return t ? { artists: t.artistIds, genres: t.genres } : undefined;
  };

  it("never adds songs that are already waiting or failed, and prefers unplayed songs", () => {
    const out = buildContinuation({ library: LIB, played: LIB.slice(0, 10), upcoming: LIB.slice(10, 20), seeds: [LIB[0]], unavailable: new Set([LIB[20]]), info });
    expect(out.some((id) => LIB.slice(0, 21).includes(id))).toBe(false);
    expect(out.length).toBe(LIB.length - 21);
  });

  it("puts songs by the same artist or genre first", () => {
    const seed = LIB[0];
    const t = getTrack(seed)!;
    const out = buildContinuation({ library: LIB, played: [seed], upcoming: [], seeds: [seed], unavailable: new Set(), info });
    const isRelated = (id: string) => {
      const x = getTrack(id)!;
      return x.artistIds.some((a) => t.artistIds.includes(a)) || x.genres.some((g) => t.genres.includes(g));
    };
    const firstUnrelated = out.findIndex((id) => !isRelated(id));
    if (firstUnrelated >= 0) expect(out.slice(firstUnrelated).some(isRelated)).toBe(false);
  });

  it("avoids the same artist twice in a row where it can", () => {
    const data: Record<string, TrackInfo> = { a1: { artists: ["A"], genres: [] }, a2: { artists: ["A"], genres: [] }, b1: { artists: ["B"], genres: [] }, b2: { artists: ["B"], genres: [] } };
    const out = spreadArtists(["a1", "a2", "b1", "b2"], (id) => data[id]);
    for (let i = 1; i < out.length; i++) expect(data[out[i]].artists[0]).not.toBe(data[out[i - 1]].artists[0]);
  });
});
