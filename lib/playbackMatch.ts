/**
 * Strict matching of a YouTube upload to a catalog recording. Used by scripts/resolve-playback.ts;
 * never by the running app (the app only plays sources already verified and recorded).
 */
import { titleKey } from "@/lib/albumMatch";

export interface YtCandidate {
  videoId: string;
  title: string;
  channel: string;
  durationSec: number;
  embeddable: boolean;
}

export type UploadMatch = "topic" | "official-audio" | "official-video";

const WRONG_VERSION = /\b(live|cover|remix|mix|karaoke|instrumental|acapella|a cappella|sped up|slowed|reverb|8d|nightcore|reaction|tutorial|piano version|acoustic|demo|taylors version|re recorded|edit|extended|loop|1 hour|10 hours|tiktok)\b/;

const squash = (s: string) => titleKey(s).replace(/\s+/g, "");

/** Neutral packaging that doesn't change the recording: "(Official Video)", "[Official Audio]", "HD"… */
const PACKAGING = /^(official( music)? (video|audio)|official lyric video|lyric video|lyrics?|audio|video|visualizer|official visualizer|hd|hq|4k|remastered( \d{4})?|\d{4} remaster(ed)?|explicit|clean|from .*)$/;

/** "Coldplay - Yellow (Official Video)" → "yellow": the song title with artist and packaging removed. */
export function songTitleOf(raw: string, artist: string): string {
  let s = raw.replace(/[([]([^)\]]*)[)\]]/g, (m, q: string) => (PACKAGING.test(titleKey(q)) ? " " : m));
  const parts = s.split(/\s+[-–—|]\s+/);
  if (parts.length > 1) {
    const a = squash(artist);
    const rest = parts.filter((p) => !squash(p).startsWith(a) || squash(p) === "");
    s = rest.join(" - ");
  }
  return titleKey(s.replace(/\b(official( music)? (video|audio)|lyric video)\b/i, ""));
}

/** "Mariah Carey - Topic", "Mariah Carey", "MariahCareyVEVO" are official for "Mariah Carey". */
export function officialChannel(channel: string, artist: string): "topic" | "artist" | null {
  const c = channel.trim();
  const a = squash(artist);
  if (!a) return null;
  if (/ - Topic$/i.test(c) && squash(c.replace(/ - Topic$/i, "")) === a) return "topic";
  const cs = squash(c.replace(/vevo$/i, "").replace(/official$/i, ""));
  return cs === a ? "artist" : null;
}

export function pickOfficialUpload(
  candidates: YtCandidate[],
  song: { title: string; artist: string; duration: number },
): { ok: true; candidate: YtCandidate; match: UploadMatch } | { ok: false; reason: string } {
  const want = titleKey(song.title);
  const allowedMarkers = new Set((titleKey(song.title).match(WRONG_VERSION) ?? []).map((m) => m));
  const tolerance = Math.max(8, song.duration * 0.04);
  const scored: Array<{ c: YtCandidate; match: UploadMatch; rank: number }> = [];
  const reasons: string[] = [];
  for (const c of candidates) {
    const who = officialChannel(c.channel, song.artist);
    if (!who) {
      reasons.push(`${c.channel}: not an official channel`);
      continue;
    }
    if (!c.embeddable) {
      reasons.push(`${c.videoId}: not embeddable`);
      continue;
    }
    const t = titleKey(c.title);
    if (songTitleOf(c.title, song.artist) !== want) {
      reasons.push(`${c.title}: different title`);
      continue;
    }
    const marker = t.match(WRONG_VERSION)?.[0];
    if (marker && !allowedMarkers.has(marker)) {
      reasons.push(`${c.title}: ${marker} version`);
      continue;
    }
    if (Math.abs(c.durationSec - song.duration) > tolerance) {
      reasons.push(`${c.title}: ${c.durationSec}s vs album ${song.duration}s`);
      continue;
    }
    const match: UploadMatch = who === "topic" ? "topic" : /official audio|\baudio\b/i.test(c.title) ? "official-audio" : "official-video";
    scored.push({ c, match, rank: match === "topic" ? 0 : match === "official-audio" ? 1 : 2 });
  }
  scored.sort((a, b) => a.rank - b.rank || Math.abs(a.c.durationSec - song.duration) - Math.abs(b.c.durationSec - song.duration));
  const best = scored[0];
  return best ? { ok: true, candidate: best.c, match: best.match } : { ok: false, reason: reasons.slice(0, 3).join("; ") || "no candidates" };
}
