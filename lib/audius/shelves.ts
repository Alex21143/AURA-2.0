/**
 * Discovery shelves. Each maps to one real Audius query; labels say what the query is so nothing
 * is presented as editorial curation or invented popularity.
 */
export interface Shelf {
  id: string;
  title: string;
  /** Plain description of the underlying Audius query (shown in the UI). */
  source: string;
  query:
    | { kind: "trending"; genre?: string; time?: "week" | "month" | "year" | "allTime" }
    | { kind: "underground" }
    | { kind: "search"; q: string; sort: "popular" | "recent" | "relevant"; genre?: string };
  /** World location this shelf belongs to (see lib/journey.ts). */
  place: "city" | "bridge" | "ocean" | "rooftop" | "garden";
}

export const SHELVES: Shelf[] = [
  { id: "trending", title: "Trending", source: "Audius trending · this week", query: { kind: "trending", time: "week" }, place: "city" },
  { id: "new-popular", title: "New & popular", source: "Audius trending · this month", query: { kind: "trending", time: "month" }, place: "city" },
  { id: "lofi", title: "Lo-fi", source: "Audius trending · Lo-Fi", query: { kind: "trending", genre: "Lo-Fi", time: "month" }, place: "city" },
  { id: "chill", title: "Chill", source: "Audius trending · Downtempo", query: { kind: "trending", genre: "Downtempo", time: "month" }, place: "bridge" },
  { id: "acoustic", title: "Acoustic", source: "Audius trending · Acoustic", query: { kind: "trending", genre: "Acoustic", time: "month" }, place: "bridge" },
  { id: "ambient", title: "Ambient", source: "Audius trending · Ambient", query: { kind: "trending", genre: "Ambient", time: "month" }, place: "ocean" },
  { id: "sleep", title: "Relaxation & sleep", source: "Audius search “sleep” · most popular", query: { kind: "search", q: "sleep", sort: "popular" }, place: "ocean" },
  { id: "electronic", title: "Electronic", source: "Audius trending · Electronic", query: { kind: "trending", genre: "Electronic", time: "month" }, place: "rooftop" },
  { id: "instrumental", title: "Instrumental", source: "Audius search “instrumental” · most popular", query: { kind: "search", q: "instrumental", sort: "popular" }, place: "rooftop" },
  { id: "indie", title: "Indie", source: "Audius trending · Alternative", query: { kind: "trending", genre: "Alternative", time: "month" }, place: "rooftop" },
  { id: "focus", title: "Focus & study", source: "Audius search “study” · most popular", query: { kind: "search", q: "study", sort: "popular" }, place: "garden" },
  { id: "underground", title: "Underground", source: "Audius underground trending", query: { kind: "underground" }, place: "garden" },
];

export const SHELF_MAP = new Map(SHELVES.map((s) => [s.id, s]));
