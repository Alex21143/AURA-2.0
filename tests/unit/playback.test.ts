import { describe, expect, it, vi } from "vitest";
import audiusMatches from "@/data/audius-matches.json";
import sources from "@/data/playback-sources.json";
import { TRACKS, getTrack, totalDuration } from "@/lib/catalog";
import type { Track } from "@/lib/types";
import { playableDuration, playbackFor, setPreviewsAllowed } from "@/lib/playback";
import { pickAudius, type AudiusCandidate } from "@/lib/audiusMatch";
import { officialChannel, pickOfficialUpload } from "@/lib/playbackMatch";

/** A song that is NOT one of the user's files (e.g. an old catalog entry), to test the optional sources. */
const external = (id: string, duration = 269): Track => ({ id, title: id, artistIds: ["x"], artist: "X", album: "A", albumId: "x-a", year: 2000, duration, genres: [], source: { kind: "preview" } });

describe("playbackFor: decided by the audio source, never by catalog duration", () => {
  it("every library song is a full-length file, with the file's own length", () => {
    for (const t of TRACKS) expect(playbackFor(t)).toEqual({ kind: "full", provider: "aura", duration: t.duration });
    // e.g. Without You: the file is 41 s longer than the album version, and AURA shows the file's length.
    expect(playableDuration(getTrack("mariah-carey--without-you")!)).toBe(255);
  });

  it("totals count what can actually be heard (the files' lengths)", () => {
    const ids = ["mariah-carey--hero", "mariah-carey--my-all"];
    expect(totalDuration(ids)).toBe(ids.reduce((n, id) => n + getTrack(id)!.duration, 0));
  });

  it("anything that is not a file is never full-length unless an optional source is switched on", () => {
    expect(playbackFor(external("coldplay--yellow")).kind).toBe("preview"); // labelled preview, previews allowed
    setPreviewsAllowed(false);
    try {
      expect(playbackFor(external("coldplay--yellow"))).toMatchObject({ kind: "unavailable", duration: 0 });
    } finally {
      setPreviewsAllowed(true);
    }
  });

  it("with the optional YouTube player switched on, verified uploads are full-length with the upload's real length", async () => {
    vi.stubEnv("NEXT_PUBLIC_AURA_YOUTUBE", "on");
    vi.resetModules();
    const pb = await import("@/lib/playback");
    expect(pb.playbackFor(external("coldplay--yellow"))).toMatchObject({ kind: "full", provider: "youtube", duration: 272 });
    const t = external("mariah-carey--vision-of-love", 209);
    expect(pb.playbackFor(t).kind).toBe("full");
    pb.markYouTubeFailed(t.id);
    expect(pb.playbackFor(t).kind).toBe("preview");
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("recorded YouTube sources are official uploads within the album length tolerance", () => {
    for (const [id, s] of Object.entries((sources as { tracks: Record<string, { videoId: string; channel: string; durationSec: number }> }).tracks)) {
      expect(s.videoId, id).toMatch(/^[\w-]{11}$/);
      expect(officialChannel(s.channel, id.startsWith("coldplay") ? "Coldplay" : "Mariah Carey"), `${id}: ${s.channel}`).not.toBeNull();
    }
  });

  it("the Audius check of the old catalog is on record (0 matches), and a recorded match would play in full", () => {
    const m = audiusMatches as { matches: Record<string, unknown>; notOnAudius: Record<string, string>; summary: { matched: number } };
    expect(m.summary.matched).toBe(0);
    expect(Object.keys(m.notOnAudius).length).toBe(113);
  });
});

describe("pickOfficialUpload: exact recording from an official channel only", () => {
  const song = { title: "Yellow", artist: "Coldplay", duration: 269 };
  const c = (over: Partial<{ videoId: string; title: string; channel: string; durationSec: number; embeddable: boolean }>) => ({ videoId: "abcdefghijk", title: "Yellow", channel: "Coldplay - Topic", durationSec: 269, embeddable: true, ...over });

  it("prefers the label's Topic art track over the official video", () => {
    const r = pickOfficialUpload([c({ videoId: "video000000", title: "Coldplay - Yellow (Official Video)", channel: "Coldplay", durationSec: 272 }), c({ videoId: "topic000000" })], song);
    expect(r).toMatchObject({ ok: true, match: "topic", candidate: { videoId: "topic000000" } });
  });

  it("rejects re-uploads, live, covers, remixes, wrong lengths and non-embeddable videos", () => {
    const bad = [
      c({ channel: "Somber Sounds", title: "Coldplay - Yellow" }),
      c({ channel: "Coldplay", title: "Coldplay - Yellow (Live in Buenos Aires)" }),
      c({ channel: "Coldplay", title: "Yellow (Remix)" }),
      c({ channel: "Coldplay", title: "Yellow", durationSec: 360 }),
      c({ embeddable: false }),
      c({ title: "Yellow Submarine" }),
    ];
    expect(pickOfficialUpload(bad, song).ok).toBe(false);
  });

  it("never picks Taylor's Version for the original recording", () => {
    const r = pickOfficialUpload([c({ channel: "Taylor Swift - Topic", title: "Love Story (Taylor's Version)", durationSec: 235 })], { title: "Love Story", artist: "Taylor Swift", duration: 235 });
    expect(r.ok).toBe(false);
  });

  it("accepts VEVO channels as official", () => {
    expect(officialChannel("MariahCareyVEVO", "Mariah Carey")).toBe("artist");
    expect(officialChannel("Mariah Carey - Topic", "Mariah Carey")).toBe("topic");
    expect(officialChannel("AllThingsMariah", "Mariah Carey")).toBeNull();
  });
});

describe("songTitleOf", () => {
  it("strips the artist and packaging, keeps anything that changes the recording", async () => {
    const { songTitleOf } = await import("@/lib/playbackMatch");
    expect(songTitleOf("Mariah Carey - Vision Of Love", "Mariah Carey")).toBe("vision of love");
    expect(songTitleOf("Coldplay - Yellow (Official Video)", "Coldplay")).toBe("yellow");
    expect(songTitleOf("Yellow [Official Audio]", "Coldplay")).toBe("yellow");
    expect(songTitleOf("Coldplay - Yellow (Live in Buenos Aires)", "Coldplay")).not.toBe("yellow");
    expect(songTitleOf("Yellow Submarine", "Coldplay")).not.toBe("yellow");
  });
});

describe("pickAudius: only the artist's own upload of the same recording", () => {
  const song = { title: "Yellow", artist: "Coldplay", duration: 269 };
  const c = (over: Partial<AudiusCandidate>): AudiusCandidate => ({ id: "abc", title: "Yellow", duration: 269, is_streamable: true, user: { name: "Coldplay", handle: "coldplay", is_verified: true }, ...over });

  it("accepts the verified artist's upload", () => {
    expect(pickAudius([], [c({})], song)).toMatchObject({ ok: true, matchedBy: "verified-artist" });
  });

  it("rejects what Audius search actually returned for the catalog: edits, covers and re-uploads", () => {
    const real = [
      c({ title: "Cold Play - Yellow (Oliverio Luján Edit)", user: { name: "Oliveriolujan", is_verified: true } }),
      c({ title: "Yellow Coldplay (Deep House Cover) - Melissa Danielle", user: { name: "Melissa Danielle", is_verified: false } }),
      c({ user: { name: "Coldplay", handle: "coldplayfan", is_verified: false } }),
      c({ is_stream_gated: true }),
      c({ duration: 30 }),
    ];
    expect(pickAudius([], real, song).ok).toBe(false);
  });

  it("an exact ISRC hit is accepted even from a label account, but still needs the same title and length", () => {
    const isrc = "GBAYE0000351";
    expect(pickAudius([c({ isrc, user: { name: "Parlophone", is_verified: true } })], [], { ...song, isrc })).toMatchObject({ ok: true, matchedBy: "isrc" });
    expect(pickAudius([c({ isrc, title: "Yellow (Live)", user: { name: "Parlophone" } })], [], { ...song, isrc }).ok).toBe(false);
  });
});
