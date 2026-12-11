"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PageContainer } from "@/components/shell/AppShell";
import { Button, EmptyState, PageHeader } from "@/components/ui/primitives";
import type { RemoteTrackDTO } from "@/lib/audius/types";
import { registerRemote } from "@/lib/remoteTracks";
import { finishSpotifyLogin, forgetSpotify, myPlaylists, playlistSongs, spotifyConfigured, spotifyToken, startSpotifyLogin, type SpotifyPlaylist, type SpotifySong } from "@/lib/spotify";
import { useLibrary } from "@/store/library";

type Row = SpotifySong & { status: "waiting" | "matching" | "matched" | "missing" | "error"; match?: RemoteTrackDTO; matchedBy?: string; reason?: string };

/**
 * Import a Spotify playlist into AURA: read its song metadata (title, artist, album, ISRC) from
 * Spotify, find each song's official full-length upload on Audius (ISRC first, then the artist's
 * own verified account — /api/audius/match), and save the matches as an AURA playlist.
 * Songs without an official Audius upload are listed as not available; nothing is substituted.
 */
export function SpotifyImport() {
  const params = useSearchParams();
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lists, setLists] = useState<SpotifyPlaylist[] | null>(null);
  const [picked, setPicked] = useState<SpotifyPlaylist | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [savedId, setSavedId] = useState<string | null>(null);
  const cancel = useRef(false);
  const createPlaylist = useLibrary((s) => s.createPlaylist);

  useEffect(() => {
    const code = params.get("code");
    if (code) {
      finishSpotifyLogin(code)
        .then(setToken)
        .catch((e: Error) => setError(e.message))
        .finally(() => router.replace("/import/spotify"));
    } else void Promise.resolve().then(() => setToken(spotifyToken()));
  }, [params, router]);

  useEffect(() => {
    if (!token) return;
    myPlaylists(token)
      .then(setLists)
      .catch((e: Error) => setError(e.message));
  }, [token]);

  const run = async (pl: SpotifyPlaylist) => {
    if (!token) return;
    cancel.current = false;
    setPicked(pl);
    setSavedId(null);
    setError(null);
    let songs: SpotifySong[];
    try {
      songs = await playlistSongs(token, pl.id);
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    const work: Row[] = songs.map((s) => ({ ...s, status: "waiting" }));
    setRows(work.slice());
    for (let i = 0; i < work.length && !cancel.current; i++) {
      const s = work[i];
      setRows((r) => r.map((x, k) => (k === i ? { ...x, status: "matching" } : x)));
      try {
        const q = new URLSearchParams({ title: s.title, artist: s.artist, duration: String(s.durationSec), ...(s.isrc ? { isrc: s.isrc } : {}) });
        const res = await fetch(`/api/audius/match?${q}`);
        if (!res.ok) throw new Error(res.status === 429 ? "Audius is busy" : `error ${res.status}`);
        const j = (await res.json()) as { match: RemoteTrackDTO | null; matchedBy?: string; reason?: string };
        work[i] = j.match ? { ...s, status: "matched", match: j.match, matchedBy: j.matchedBy } : { ...s, status: "missing", reason: j.reason };
      } catch (e) {
        work[i] = { ...s, status: "error", reason: (e as Error).message };
      }
      setRows(work.slice());
    }
  };

  const deniedError = params.get("error") ? "Spotify sign-in was cancelled." : null;
  const shownError = error ?? deniedError;
  const matched = rows.filter((r) => r.status === "matched");
  const done = rows.length > 0 && rows.every((r) => !["waiting", "matching"].includes(r.status));

  const save = () => {
    if (!picked || !matched.length) return;
    const ids = registerRemote(matched.map((r) => r.match!)).map((t) => t.id);
    const pl = createPlaylist(picked.name, `Imported from Spotify: ${matched.length} of ${rows.length} songs have an official full-length upload on Audius.`, ids);
    setSavedId(pl.id);
  };

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Import"
        title="From Spotify"
        description="Bring a playlist over. AURA reads the song list from Spotify (never its audio) and plays each song from the artist's own full-length upload on Audius. Songs that aren't on Audius are listed, not replaced."
      />
      {!spotifyConfigured() ? (
        <EmptyState
          title="Spotify import isn't set up on this AURA"
          body="Add NEXT_PUBLIC_SPOTIFY_CLIENT_ID to .env.local and register <your AURA address>/import/spotify as a redirect URI in your Spotify developer app (see docs/SETUP.md)."
        />
      ) : !token ? (
        <div className="glass-subtle max-w-xl rounded-3xl p-6">
          {shownError && <p className="mb-4 text-sm text-rose-300" role="alert">{shownError}</p>}
          <Button variant="primary" onClick={() => void startSpotifyLogin()}>
            Connect Spotify
          </Button>
          <p className="mt-4 text-xs text-silver-500">Read-only access to your playlists. You can disconnect at any time; the sign-in lasts only for this tab.</p>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,320px)_1fr]">
          <section aria-label="Your Spotify playlists">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-silver-200">Your playlists</h2>
              <button
                className="text-xs text-silver-500 hover:text-silver-200"
                onClick={() => {
                  forgetSpotify();
                  setToken(null);
                  setLists(null);
                }}
              >
                Disconnect
              </button>
            </div>
            {error && <p className="mb-3 text-sm text-rose-300" role="alert">{error}</p>}
            {!lists ? (
              <p className="text-sm text-silver-500">Loading…</p>
            ) : (
              <ul className="space-y-1">
                {lists.map((p) => (
                  <li key={p.id}>
                    <button
                      onClick={() => void run(p)}
                      className={`w-full rounded-2xl px-4 py-3 text-left transition-colors hover:bg-white/[0.06] ${picked?.id === p.id ? "bg-white/[0.08]" : ""}`}
                    >
                      <span className="block truncate text-sm text-silver-100">{p.name}</span>
                      <span className="text-xs text-silver-500">
                        {p.tracks} songs{p.owner ? ` · ${p.owner}` : ""}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section aria-label="Import results">
            {!picked ? (
              <p className="text-sm text-silver-500">Pick a playlist to see which songs AURA can play in full.</p>
            ) : (
              <>
                <div className="mb-4 flex flex-wrap items-center gap-3">
                  <h2 className="text-lg font-semibold text-silver-100">{picked.name}</h2>
                  <span data-testid="import-summary" className="text-sm text-silver-400">
                    {matched.length} of {rows.length} playable in full{done ? "" : " · checking…"}
                  </span>
                  {done && matched.length > 0 && !savedId && (
                    <Button variant="primary" onClick={save}>
                      Save {matched.length} as an AURA playlist
                    </Button>
                  )}
                  {savedId && (
                    <Link href={`/playlists/${savedId}`} className="text-sm text-silver-100 underline">
                      Open the playlist
                    </Link>
                  )}
                </div>
                <ul className="divide-y divide-white/5">
                  {rows.map((r, i) => (
                    <li key={i} className="flex items-center gap-3 py-2 text-sm">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-silver-100">{r.title}</span>
                        <span className="block truncate text-xs text-silver-500">{r.artist}</span>
                      </span>
                      <span
                        className={`shrink-0 text-xs ${r.status === "matched" ? "text-emerald-300" : "text-silver-500"}`}
                        title={r.reason ?? (r.matchedBy === "isrc" ? "Matched by ISRC" : r.matchedBy ? "The artist's own verified Audius upload" : undefined)}
                      >
                        {r.status === "matched" ? "Full track on Audius" : r.status === "missing" ? "Not on Audius" : r.status === "error" ? "Couldn't check" : r.status === "matching" ? "Checking…" : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>
      )}
    </PageContainer>
  );
}
