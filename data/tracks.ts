import type { Genre } from "@/lib/types";

/**
 * AURA catalog — real song metadata (title, credited artists, album, release year).
 * Durations are the album versions, rounded to the second, and are approximate.
 *
 * Audio: commercial tracks play the official 30-second preview resolved at runtime
 * through the iTunes Search API (see app/api/preview). No copyrighted audio is bundled.
 * The AURA Studio tracks are original, royalty-free compositions shipped in /public/audio.
 *
 * To add a song: append a row. Format:
 *   [title, artistId | artistIds[], album, year, "m:ss", genres, optionalFileUrl]
 * Artist ids must exist in data/artists.ts. Album pages are derived automatically.
 */
export type TrackRow = [string, string | string[], string, number, string, Genre[], string?];

export const TRACK_ROWS: TrackRow[] = [
  // ── Mariah Carey ─────────────────────────────────────────────
  ["Vision of Love", "mariah-carey", "Mariah Carey", 1990, "3:29", ["R&B", "Ballad"]],
  ["Emotions", "mariah-carey", "Emotions", 1991, "4:09", ["Pop", "R&B"]],
  ["Hero", "mariah-carey", "Music Box", 1993, "4:19", ["Ballad", "Pop"]],
  ["Without You", "mariah-carey", "Music Box", 1993, "3:34", ["Ballad", "Pop"]],
  ["Fantasy", "mariah-carey", "Daydream", 1995, "4:04", ["Pop", "R&B"]],
  ["Always Be My Baby", "mariah-carey", "Daydream", 1995, "4:18", ["Pop", "R&B"]],
  ["One Sweet Day", ["mariah-carey", "boyz-ii-men"], "Daydream", 1995, "4:42", ["Ballad", "R&B"]],
  ["My All", "mariah-carey", "Butterfly", 1997, "3:51", ["Ballad", "R&B"]],
  ["Honey", "mariah-carey", "Butterfly", 1997, "5:00", ["R&B", "Pop"]],
  ["We Belong Together", "mariah-carey", "The Emancipation of Mimi", 2005, "3:21", ["R&B", "Ballad"]],
  ["Shake It Off", "mariah-carey", "The Emancipation of Mimi", 2005, "3:52", ["R&B"]],
  ["Touch My Body", "mariah-carey", "E=MC²", 2008, "3:25", ["R&B", "Pop"]],

  // ── The Script ───────────────────────────────────────────────
  ["The Man Who Can't Be Moved", "the-script", "The Script", 2008, "4:01", ["Pop Rock", "Ballad"]],
  ["Breakeven", "the-script", "The Script", 2008, "4:21", ["Pop Rock", "Ballad"]],
  ["Before the Worst", "the-script", "The Script", 2008, "3:22", ["Pop Rock"]],
  ["For the First Time", "the-script", "Science & Faith", 2010, "4:12", ["Pop Rock"]],
  ["Nothing", "the-script", "Science & Faith", 2010, "4:32", ["Pop Rock", "Ballad"]],
  ["Science & Faith", "the-script", "Science & Faith", 2010, "3:51", ["Pop Rock"]],
  ["If You Could See Me Now", "the-script", "#3", 2012, "4:04", ["Pop Rock"]],
  ["Hall of Fame", ["the-script", "will-i-am"], "#3", 2012, "3:22", ["Pop Rock", "Pop"]],
  ["Superheroes", "the-script", "No Sound Without Silence", 2014, "4:05", ["Pop Rock"]],
  ["Rain", "the-script", "Freedom Child", 2017, "3:09", ["Pop Rock", "Pop"]],

  // ── LANY ─────────────────────────────────────────────────────
  ["ILYSB", "lany", "LANY", 2017, "3:33", ["Pop"]],
  ["Super Far", "lany", "LANY", 2017, "3:39", ["Pop"]],
  ["13", "lany", "LANY", 2017, "3:29", ["Pop"]],
  ["Thru These Tears", "lany", "Malibu Nights", 2018, "3:07", ["Pop", "Ballad"]],
  ["I Don't Wanna Love You Anymore", "lany", "Malibu Nights", 2018, "3:39", ["Pop", "Ballad"]],
  ["Let Me Know", "lany", "Malibu Nights", 2018, "3:13", ["Pop"]],
  ["Malibu Nights", "lany", "Malibu Nights", 2018, "4:46", ["Pop", "Ballad"]],
  ["you!", "lany", "Mama's Boy", 2020, "3:36", ["Pop"]],
  ["Dancing in the Kitchen", "lany", "Mama's Boy", 2020, "3:11", ["Pop"]],
  ["Cowboy in LA", "lany", "Mama's Boy", 2020, "3:24", ["Pop"]],
  ["XXL", "lany", "gg bb xx", 2021, "3:36", ["Pop"]],
  ["a beautiful blur", "lany", "a beautiful blur", 2023, "3:02", ["Pop"]],

  // ── Arthur Nery & OPM ────────────────────────────────────────
  ["Pagsamo", "arthur-nery", "Pagsamo - Single", 2021, "4:18", ["OPM", "Alternative R&B"]],
  ["Isa Lang", "arthur-nery", "Isa lang - Single", 2021, "4:29", ["OPM", "Alternative R&B"]],
  ["Take All the Love", "arthur-nery", "TAKE ALL THE LOVE - Single", 2021, "3:43", ["OPM", "Contemporary R&B"]],
  ["Happy w u", ["arthur-nery", "jason-dhakal"], "Happy w u - Single", 2020, "3:35", ["OPM", "Contemporary R&B"]],
  ["Binhi", "arthur-nery", "Letters Never Sent", 2019, "4:05", ["OPM", "Alternative R&B"]],
  ["Life Puzzle", "arthur-nery", "Letters Never Sent", 2019, "3:47", ["OPM", "Alternative R&B"]],
  ["I'd Still Kiss You", "arthur-nery", "Letters Never Sent", 2019, "3:56", ["OPM", "Alternative R&B"]],
  ["Kathang Isip", "ben-and-ben", "Ben&Ben", 2017, "4:42", ["OPM", "Acoustic", "Ballad"]],
  ["Maybe the Night", "ben-and-ben", "Ben&Ben", 2017, "4:43", ["OPM", "Acoustic"]],
  ["Pagtingin", "ben-and-ben", "Limasawa Street", 2019, "4:06", ["OPM", "Acoustic"]],
  ["Leaves", "ben-and-ben", "Limasawa Street", 2019, "4:21", ["OPM", "Acoustic"]],
  ["Tagpuan", "moira-dela-torre", "Malaya", 2018, "4:20", ["OPM", "Ballad"]],
  ["Paubaya", "moira-dela-torre", "Patawad", 2020, "4:19", ["OPM", "Ballad"]],
  ["Kung 'Di Rin Lang Ikaw", ["december-avenue", "moira-dela-torre"], "Kung 'Di Rin Lang Ikaw - Single", 2018, "4:24", ["OPM", "Ballad"]],
  ["Binibini", "zack-tabudlo", "Episode", 2021, "3:55", ["OPM", "Pop"]],
  ["Buwan", "juan-karlos", "juan karlos", 2018, "4:21", ["OPM", "Soft Rock"]],
  ["Mundo", "iv-of-spades", "CLAPCLAPCLAP!", 2019, "5:31", ["OPM", "Pop Rock"]],

  // ── R&B ──────────────────────────────────────────────────────
  ["Get You", ["daniel-caesar", "kali-uchis"], "Freudian", 2017, "4:38", ["Alternative R&B", "Soul"]],
  ["Best Part", ["daniel-caesar", "her"], "Freudian", 2017, "3:29", ["Alternative R&B", "Soul"]],
  ["Focus", "her", "H.E.R.", 2017, "3:16", ["Contemporary R&B"]],
  ["Heartbreak Anniversary", "giveon", "TAKE TIME", 2020, "3:18", ["Contemporary R&B", "Ballad"]],
  ["For Tonight", "giveon", "Give or Take", 2022, "3:31", ["Contemporary R&B"]],
  ["The Weekend", "sza", "Ctrl", 2017, "4:32", ["Contemporary R&B"]],
  ["Snooze", "sza", "SOS", 2022, "3:21", ["Contemporary R&B"]],
  ["Good Days", "sza", "SOS", 2022, "4:39", ["Alternative R&B"]],
  ["Thinkin Bout You", "frank-ocean", "channel ORANGE", 2012, "3:20", ["Alternative R&B"]],
  ["Pink + White", "frank-ocean", "Blonde", 2016, "3:04", ["Alternative R&B"]],
  ["Self Control", "frank-ocean", "Blonde", 2016, "4:09", ["Alternative R&B"]],
  ["Dead Man Walking", "brent-faiyaz", "Wasteland", 2022, "3:36", ["Contemporary R&B"]],
  ["U Got It Bad", "usher", "8701", 2001, "4:07", ["R&B", "Ballad"]],
  ["Burn", "usher", "Confessions", 2004, "3:51", ["R&B"]],
  ["If I Ain't Got You", "alicia-keys", "The Diary of Alicia Keys", 2003, "3:48", ["R&B", "Soul", "Ballad"]],
  ["No One", "alicia-keys", "As I Am", 2007, "4:13", ["R&B", "Soul"]],
  ["Fallin'", "alicia-keys", "Songs in A Minor", 2001, "3:30", ["R&B", "Soul"]],
  ["End of the Road", "boyz-ii-men", "Boomerang (Original Soundtrack)", 1992, "5:50", ["R&B", "Ballad"]],
  ["I'll Make Love to You", "boyz-ii-men", "II", 1994, "4:07", ["R&B", "Ballad"]],
  ["Back at One", "brian-mcknight", "Back at One", 1999, "4:23", ["R&B", "Ballad"]],
  ["Un-Break My Heart", "toni-braxton", "Secrets", 1996, "4:30", ["R&B", "Ballad"]],
  ["So Sick", "ne-yo", "In My Own Words", 2006, "3:27", ["R&B"]],
  ["Because of You", "ne-yo", "Because of You", 2007, "3:46", ["R&B", "Pop"]],
  ["When I Was Your Man", "bruno-mars", "Unorthodox Jukebox", 2012, "3:33", ["Pop", "Ballad"]],
  ["Just the Way You Are", "bruno-mars", "Doo-Wops & Hooligans", 2010, "3:40", ["Pop"]],
  ["Leave the Door Open", "silk-sonic", "An Evening with Silk Sonic", 2021, "4:02", ["R&B", "Soul"]],
  ["Call Out My Name", "the-weeknd", "My Dear Melancholy,", 2018, "3:48", ["Alternative R&B"]],
  ["The Worst", "jhene-aiko", "Sail Out", 2013, "4:43", ["Alternative R&B"]],

  // ── Pop, ballads & soft rock ─────────────────────────────────
  ["Perfect", "ed-sheeran", "÷ (Divide)", 2017, "4:23", ["Pop", "Acoustic", "Ballad"]],
  ["Thinking Out Loud", "ed-sheeran", "x (Multiply)", 2014, "4:41", ["Pop", "Acoustic", "Ballad"]],
  ["Photograph", "ed-sheeran", "x (Multiply)", 2014, "4:18", ["Pop", "Acoustic"]],
  ["Someone You Loved", "lewis-capaldi", "Divinely Uninspired to a Hellish Extent", 2019, "3:02", ["Pop", "Ballad"]],
  ["Before You Go", "lewis-capaldi", "Divinely Uninspired to a Hellish Extent", 2019, "3:35", ["Pop", "Ballad"]],
  ["Someone Like You", "adele", "21", 2011, "4:45", ["Pop", "Ballad", "Soul"]],
  ["Easy on Me", "adele", "30", 2021, "3:44", ["Pop", "Ballad"]],
  ["Stay with Me", "sam-smith", "In the Lonely Hour", 2014, "2:52", ["Pop", "Soul", "Ballad"]],
  ["Gravity", "john-mayer", "Continuum", 2006, "4:05", ["Soft Rock"]],
  ["Slow Dancing in a Burning Room", "john-mayer", "Continuum", 2006, "4:01", ["Soft Rock"]],
  ["Fix You", "coldplay", "X&Y", 2005, "4:55", ["Pop Rock", "Ballad"]],
  ["The Scientist", "coldplay", "A Rush of Blood to the Head", 2002, "5:09", ["Pop Rock", "Ballad"]],
  ["Yellow", "coldplay", "Parachutes", 2000, "4:29", ["Pop Rock", "Soft Rock"]],
  ["Apologize", "onerepublic", "Dreaming Out Loud", 2007, "3:28", ["Pop Rock", "Ballad"]],
  ["Counting Stars", "onerepublic", "Native", 2013, "4:17", ["Pop Rock", "Pop"]],
  ["Somebody Else", "the-1975", "I like it when you sleep, for you are so beautiful yet so unaware of it", 2016, "5:47", ["Pop", "Alternative R&B"]],
  ["About You", "the-1975", "Being Funny in a Foreign Language", 2022, "5:26", ["Pop Rock", "Soft Rock"]],
  ["Iris", "goo-goo-dolls", "Dizzy Up the Girl", 1998, "4:49", ["Soft Rock", "Ballad"]],
  ["Drops of Jupiter", "train", "Drops of Jupiter", 2001, "4:20", ["Pop Rock", "Soft Rock"]],
  ["You and Me", "lifehouse", "Lifehouse", 2005, "3:15", ["Soft Rock", "Ballad"]],
  ["She Will Be Loved", "maroon-5", "Songs About Jane", 2002, "4:17", ["Pop Rock", "Soft Rock"]],
  ["I Want It That Way", "backstreet-boys", "Millennium", 1999, "3:33", ["Pop"]],
  ["My Love", "westlife", "Coast to Coast", 2000, "3:52", ["Pop", "Ballad"]],
  ["You Are the Reason", "calum-scott", "Only Human", 2018, "3:24", ["Pop", "Ballad"]],
  ["Say You Won't Let Go", "james-arthur", "Back from the Edge", 2016, "3:31", ["Pop", "Acoustic"]],
  ["I Like Me Better", "lauv", "I met you when I was 18. (the playlist)", 2018, "3:17", ["Pop"]],
  ["Paris in the Rain", "lauv", "I met you when I was 18. (the playlist)", 2018, "3:24", ["Pop"]],
  ["comethru", "jeremy-zucker", "summer,", 2018, "3:01", ["Pop", "Acoustic"]],
  ["As It Was", "harry-styles", "Harry's House", 2022, "2:47", ["Pop"]],
  ["Adore You", "harry-styles", "Fine Line", 2019, "3:27", ["Pop"]],
  ["Levitating", "dua-lipa", "Future Nostalgia", 2020, "3:23", ["Pop"]],
  ["drivers license", "olivia-rodrigo", "SOUR", 2021, "4:02", ["Pop", "Ballad"]],
  ["Love Story", "taylor-swift", "Fearless", 2008, "3:55", ["Pop"]],
  ["If You're Gone", "matchbox-twenty", "Mad Season", 2000, "4:35", ["Soft Rock", "Ballad"]],

  // ── AURA Studio originals (royalty-free, bundled, full length) ──
  ["Lumen", "aura-studio", "AURA Originals", 2026, "1:04", ["Ambient"], "/audio/aura-lumen.mp3"],
  ["Glass Horizon", "aura-studio", "AURA Originals", 2026, "1:10", ["Ambient"], "/audio/aura-glass-horizon.mp3"],
  ["Afterglow Drift", "aura-studio", "AURA Originals", 2026, "1:02", ["Ambient"], "/audio/aura-afterglow-drift.mp3"],
  ["Velvet Static", "aura-studio", "AURA Originals", 2026, "1:08", ["Ambient"], "/audio/aura-velvet-static.mp3"],
];
