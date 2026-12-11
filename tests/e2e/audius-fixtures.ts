import type { Page, Route } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";
import { normalizeTrack, normalizeUser, normalizePlaylist } from "../../lib/audius/normalize";
import type { AudiusTrack, AudiusUser, AudiusPlaylist } from "../../lib/audius/types";

/**
 * Mock Audius catalog for automated tests. Raw fixtures use Audius' documented field names and go
 * through AURA's real normaliser, so the browser sees exactly what /api/audius would return.
 * Streams are quiet test tones generated in memory at the lengths the tests check (62–70 s, i.e.
 * longer than any 30 s preview, and one 25 s clip) — no audio files are bundled for tests.
 */
const user = (id: string, handle: string, name: string, extra: Partial<AudiusUser> = {}): AudiusUser => ({
  id,
  handle,
  name,
  is_verified: true,
  follower_count: 1200,
  track_count: 3,
  profile_picture: null,
  ...extra,
});
const NOVA = user("U1nova", "novalofi", "Nova Lo-Fi", { profile_picture: { "480x480": "https://node.example/content/nova/480x480.jpg" } });
const KAI = user("U2kai", "kaiwaves", "Kai Waves", { is_verified: false });

const track = (id: string, title: string, u: AudiusUser, duration: number, extra: Partial<AudiusTrack> = {}): AudiusTrack => ({
  id,
  title,
  user: u,
  duration,
  genre: "Lo-Fi",
  mood: "Peaceful",
  release_date: "2025-03-01",
  permalink: `/${u.handle}/${id.toLowerCase()}`,
  play_count: 4200,
  is_streamable: true,
  is_delete: false,
  is_available: true,
  is_stream_gated: false,
  access: { stream: true, download: false },
  artwork: null,
  ...extra,
});

export const RAW_TRACKS: AudiusTrack[] = [
  track("T1rain", "Rain on Neon", NOVA, 64, { artwork: { "480x480": "https://node.example/content/rain/480x480.jpg", "1000x1000": "https://node.example/content/rain/1000x1000.jpg" } }), // 64 s stream
  track("T2tide", "Tidal Hours", KAI, 70, { genre: "Ambient", artwork: { "480x480": "https://node.example/content/tide/480x480.jpg" } }), // artwork request fails → fallback
  track("T3drift", "Drift Home", NOVA, 62), // 62 s stream
  track("T4gate", "Members Only", KAI, 180, { is_stream_gated: true, stream_conditions: { tip_user_id: 1 }, access: { stream: false } }),
  track("T5prev", "Only A Teaser", KAI, 200), // stream is a 25 s clip → must be rejected as preview-only
  track("T6later", "Locked Later", NOVA, 68), // lists as playable, but the stream is refused (403)
];
export const TRACKS = RAW_TRACKS.map((t) => normalizeTrack(t)!);
export const USERS = [NOVA, KAI].map((u) => normalizeUser(u)!);
const RAW_PLAYLIST: AudiusPlaylist = { id: "P1night", playlist_name: "Night Walk", user: NOVA, is_album: false, track_count: 3, permalink: "/novalofi/playlist/night-walk", artwork: null };
export const PLAYLIST = normalizePlaylist(RAW_PLAYLIST)!;

/** Length in seconds of each mocked stream. */
const AUDIO: Record<string, number> = {
  T1rain: 64.03,
  T2tide: 70.03,
  T3drift: 62.04,
  T5prev: 25.03, // a preview-length clip
};

/** A quiet 220 Hz tone as an 8 kHz, 8-bit mono WAV of the given length (about 8 KB per second). */
function toneWav(seconds: number): Buffer {
  const rate = 8000;
  const n = Math.round(seconds * rate);
  const buf = Buffer.alloc(44 + n);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + n, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate, 28); // bytes per second
  buf.writeUInt16LE(1, 32); // block align
  buf.writeUInt16LE(8, 34); // bits per sample
  buf.write("data", 36);
  buf.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) buf[44 + i] = 128 + Math.round(12 * Math.sin((2 * Math.PI * 220 * i) / rate));
  return buf;
}

const audioBody = new Map<string, Buffer>();
const bytes = (file: string) => {
  if (!audioBody.has(file)) audioBody.set(file, fs.readFileSync(path.join(process.cwd(), file)));
  return audioBody.get(file)!;
};
const toneBody = new Map<number, Buffer>();
const tone = (seconds: number) => {
  if (!toneBody.has(seconds)) toneBody.set(seconds, toneWav(seconds));
  return toneBody.get(seconds)!;
};

/** Serve audio with HTTP Range support (like a real CDN), so seeking works as in production. */
async function serveAudio(route: Route, seconds: number) {
  const body = tone(seconds);
  const range = route.request().headers()["range"];
  const m = range?.match(/bytes=(\d+)-(\d*)/);
  if (m) {
    const start = Number(m[1]);
    const end = m[2] ? Math.min(Number(m[2]), body.length - 1) : body.length - 1;
    return route.fulfill({ status: 206, body: body.subarray(start, end + 1), headers: { "Content-Type": "audio/wav", "Accept-Ranges": "bytes", "Content-Range": `bytes ${start}-${end}/${body.length}`, "Content-Length": String(end - start + 1) } });
  }
  return route.fulfill({ status: 200, body, headers: { "Content-Type": "audio/wav", "Accept-Ranges": "bytes", "Content-Length": String(body.length) } });
}

export interface AudiusMockOptions {
  /** Shelf ids that should fail with this status (e.g. 502), until `recover()` is called. */
  failShelves?: { ids: string[]; status: number };
  emptyShelves?: string[];
}

export async function mockAudius(page: Page, opts: AudiusMockOptions = {}) {
  let failing = !!opts.failShelves;
  const calls: string[] = [];
  await page.route("**/api/audius/**", async (route) => {
    const url = new URL(route.request().url());
    const p = url.pathname.replace("/api/audius", "");
    calls.push(p + url.search);
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    let m: RegExpMatchArray | null;
    if ((m = p.match(/^\/shelf\/([\w-]+)$/))) {
      if (failing && opts.failShelves!.ids.includes(m[1])) return json({ error: "Audius is unavailable" }, opts.failShelves!.status);
      const offset = Number(url.searchParams.get("offset") ?? 0);
      const items = opts.emptyShelves?.includes(m[1]) ? [] : offset === 0 ? TRACKS : [];
      return json({ shelf: { id: m[1], title: m[1], source: "test" }, items, offset, limit: 18, hasMore: offset === 0 && items.length > 0 });
    }
    if (p === "/search") {
      const type = url.searchParams.get("type");
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      const items = type === "users" ? USERS.filter((u) => u.name.toLowerCase().includes(q) || q === "lofi") : type === "playlists" ? [PLAYLIST] : TRACKS.filter((t) => `${t.title} ${t.artist}`.toLowerCase().includes(q) || q === "lofi");
      return json({ type, query: q, items, offset: 0, limit: 20, hasMore: false });
    }
    if ((m = p.match(/^\/tracks\/(\w+)$/))) {
      const t = TRACKS.find((x) => x.providerId === m![1]);
      if (!t) return json({ error: "Not found on Audius" }, 404);
      // T6later became gated after it was listed.
      return json({ track: t.providerId === "T6later" ? { ...t, playable: false, unavailableReason: "gated" } : t });
    }
    if ((m = p.match(/^\/stream\/(\w+)$/))) {
      const t = TRACKS.find((x) => x.providerId === m![1]);
      if (!t || !t.playable || t.providerId === "T6later") return json({ error: "This track can't be streamed", reason: "gated" }, 403);
      return serveAudio(route, AUDIO[t.providerId]);
    }
    if ((m = p.match(/^\/users\/(\w+)\/collections$/))) {
      return json(m[1] === "U1nova" ? { albums: [{ ...PLAYLIST, id: "audius-playlist:A1dusk", providerId: "A1dusk", title: "Dusk Tapes", isAlbum: true }], playlists: [PLAYLIST] } : { albums: [], playlists: [] });
    }
    if ((m = p.match(/^\/art\/(track|user|playlist)\/(\w+)\/\d+$/))) {
      // Real image bytes for items that have artwork; a broken upstream for T2tide; 404 otherwise.
      if (m[2] === "T1rain") return route.fulfill({ status: 200, body: bytes("tests/fixtures/cover.jpg"), headers: { "Content-Type": "image/jpeg" } });
      if (m[2] === "U1nova") return route.fulfill({ status: 200, body: bytes("tests/fixtures/portrait.jpg"), headers: { "Content-Type": "image/jpeg" } });
      if (m[2] === "T2tide") return route.fulfill({ status: 502, json: { error: "No artwork" } });
      return route.fulfill({ status: 404, json: { error: "No artwork" } });
    }
    if ((m = p.match(/^\/users\/(\w+)$/))) {
      const u = USERS.find((x) => x.providerId === m![1]);
      if (!u) return json({ error: "Not found on Audius" }, 404);
      return json({ artist: u, tracks: { items: TRACKS.filter((t) => t.artistId === u.id), offset: 0, limit: 30, hasMore: false } });
    }
    if ((m = p.match(/^\/playlists\/(\w+)$/))) return json({ playlist: PLAYLIST, tracks: TRACKS.slice(0, 3) });
    return json({ error: "Not found" }, 404);
  });
  return {
    calls,
    recover: () => {
      failing = false;
    },
  };
}

/** Default for tests that don't care about Audius: every list is empty (no network, no errors). */
export async function stubAudiusEmpty(page: Page) {
  await page.route("**/api/audius/**", (route) =>
    route.fulfill({ json: route.request().url().includes("/shelf/") || route.request().url().includes("/search") ? { items: [], offset: 0, limit: 18, hasMore: false, shelf: { title: "", source: "" } } : { error: "Not found" }, status: route.request().url().includes("/shelf/") || route.request().url().includes("/search") ? 200 : 404 }),
  );
}
