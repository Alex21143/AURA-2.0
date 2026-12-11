import { beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeTrack } from "@/lib/audius/normalize";
import { clearRemote, getRemoteTrack, hasRemoteTrack, markRemoteUnavailable, registerRemote } from "@/lib/remoteTracks";
import { getTrack, hasTrack } from "@/lib/catalog";
import { resolveSource } from "@/lib/preview";

const dto = (id: string, duration = 200) =>
  normalizeTrack({ id, title: `Song ${id}`, duration, user: { id: "U1", handle: "nova", name: "Nova" }, is_streamable: true, access: { stream: true } })!;

// Minimal browser storage for the registry (unit tests run in Node).
const store = new Map<string, string>();
const localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
};
vi.stubGlobal("window", { localStorage });

describe("remote track registry + unified lookup", () => {
  beforeEach(() => {
    localStorage.clear();
    clearRemote();
    vi.useFakeTimers();
  });
  it("makes Audius tracks resolvable everywhere AURA looks tracks up", () => {
    const [t] = registerRemote([dto("A1")]);
    expect(t.id).toBe("audius:A1");
    expect(getTrack("audius:A1")?.title).toBe("Song A1");
    expect(hasTrack("audius:A1")).toBe(true);
    expect(hasTrack("audius:ZZ")).toBe(false);
  });
  it("persists metadata so favorites/playlists/queue ids survive a reload", () => {
    registerRemote([dto("A1"), dto("A2")]);
    vi.advanceTimersByTime(500);
    clearRemote(); // simulate a fresh page: memory empty, storage kept
    expect(hasRemoteTrack("audius:A2")).toBe(true);
    expect(getRemoteTrack("audius:A2")?.duration).toBe(200);
  });
  it("resolves a full-length same-origin stream, and refuses unavailable tracks", async () => {
    registerRemote([dto("A1")]);
    const s = await resolveSource(getTrack("audius:A1")!);
    expect(s).toMatchObject({ url: "/api/audius/stream/A1", isPreview: false });
    markRemoteUnavailable("audius:A1", "gated");
    await expect(resolveSource(getTrack("audius:A1")!)).rejects.toThrow("unavailable");
  });
  it("leaves the library untouched (your files stay your files)", () => {
    const own = getTrack("mariah-carey--hero")!;
    expect(own.source.kind).toBe("file");
    expect(own.remote).toBeUndefined();
  });
});
