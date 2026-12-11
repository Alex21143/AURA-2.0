/**
 * Curated playlists. Tracks are referenced as "artistId/Exact Title" and resolved
 * (and validated) in lib/catalog.ts, so playlists stay readable and easy to edit.
 */
export interface PlaylistDefinition {
  id: string;
  title: string;
  tagline: string;
  description: string;
  palette: [string, string, string];
  tracks: string[];
}

export const PLAYLIST_DEFINITIONS: PlaylistDefinition[] = [
  {
    id: "start-here",
    title: "Start Here",
    tagline: "AURA's opening set",
    description: "Where AURA begins: Alice by GDee, then three more from your library.",
    palette: ["#1e1b4b", "#7c3aed", "#e9d5ff"],
    tracks: ["gdee/Alice", "gdee/Wag Na", "arthur-nery/Plorera", "sam-smith/Like I Can"],
  },
  {
    id: "midnight-thoughts",
    title: "Midnight Thoughts",
    tagline: "Late-night R&B",
    description: "Low lights, slow tempos, the hour when everything feels a little more honest.",
    palette: ["#1e1b4b", "#6d28d9", "#c4b5fd"],
    tracks: [
      "frank-ocean/Thinkin Bout You", "daniel-caesar/Get You", "giveon/Heartbreak Anniversary", "brent-faiyaz/Dead Man Walking",
      "sza/The Weekend", "jhene-aiko/The Worst", "the-weeknd/Call Out My Name", "frank-ocean/Self Control",
      "her/Focus", "daniel-caesar/Best Part", "giveon/For Tonight", "sza/Snooze", "arthur-nery/Pagsamo",
      "lany/Malibu Nights", "the-1975/Somebody Else", "frank-ocean/Pink + White",
    ],
  },
  {
    id: "the-nostalgia-room",
    title: "The Nostalgia Room",
    tagline: "2000s & nostalgic favorites",
    description: "Burned CDs, flip phones and the songs that were on every one of them.",
    palette: ["#0f172a", "#334155", "#e2e8f0"],
    tracks: [
      "mariah-carey/We Belong Together", "usher/U Got It Bad", "alicia-keys/If I Ain't Got You", "ne-yo/So Sick",
      "train/Drops of Jupiter", "maroon-5/She Will Be Loved", "backstreet-boys/I Want It That Way", "westlife/My Love",
      "goo-goo-dolls/Iris", "matchbox-twenty/If You're Gone", "lifehouse/You and Me", "onerepublic/Apologize",
      "brian-mcknight/Back at One", "usher/Burn", "alicia-keys/Fallin'", "ne-yo/Because of You",
      "the-script/The Man Who Can't Be Moved", "taylor-swift/Love Story", "coldplay/Yellow",
    ],
  },
  {
    id: "heartbreak-season",
    title: "Heartbreak Season",
    tagline: "Emotional ballads",
    description: "For the long nights after. Big voices, bigger feelings, no skipping.",
    palette: ["#1f0a1e", "#831843", "#fbcfe8"],
    tracks: [
      "adele/Someone Like You", "the-script/Breakeven", "lewis-capaldi/Someone You Loved", "bruno-mars/When I Was Your Man",
      "toni-braxton/Un-Break My Heart", "mariah-carey/Without You", "coldplay/The Scientist", "olivia-rodrigo/drivers license",
      "adele/Easy on Me", "sam-smith/Stay with Me", "lewis-capaldi/Before You Go", "lany/Thru These Tears",
      "december-avenue/Kung 'Di Rin Lang Ikaw", "moira-dela-torre/Tagpuan", "the-script/Nothing", "boyz-ii-men/End of the Road",
      "lany/I Don't Wanna Love You Anymore", "coldplay/Fix You",
    ],
  },
  {
    id: "soft-hours",
    title: "Soft Hours",
    tagline: "Relaxing & mellow",
    description: "Warm guitars and quiet voices for slow mornings and soft landings.",
    palette: ["#0c1a1f", "#155e75", "#cffafe"],
    tracks: [
      "john-mayer/Gravity", "ed-sheeran/Photograph", "lauv/Paris in the Rain", "jeremy-zucker/comethru",
      "ben-and-ben/Kathang Isip", "ben-and-ben/Maybe the Night", "ben-and-ben/Leaves", "daniel-caesar/Best Part",
      "juan-karlos/Buwan", "arthur-nery/Life Puzzle", "arthur-nery/I'd Still Kiss You", "lany/a beautiful blur",
      "john-mayer/Slow Dancing in a Burning Room", "james-arthur/Say You Won't Let Go", "aura-studio/Glass Horizon",
    ],
  },
  {
    id: "rnb-therapy",
    title: "R&B Therapy",
    tagline: "Contemporary R&B",
    description: "Modern R&B for working through it — smooth, honest and a little bruised.",
    palette: ["#111827", "#7c3aed", "#f5d0fe"],
    tracks: [
      "daniel-caesar/Get You", "her/Focus", "giveon/Heartbreak Anniversary", "giveon/For Tonight", "sza/Snooze",
      "sza/Good Days", "brent-faiyaz/Dead Man Walking", "silk-sonic/Leave the Door Open", "sza/The Weekend",
      "the-weeknd/Call Out My Name", "arthur-nery/Isa Lang", "arthur-nery/Take All the Love", "arthur-nery/Happy w u",
      "frank-ocean/Self Control", "alicia-keys/No One",
    ],
  },
  {
    id: "the-script-collection",
    title: "The Script Collection",
    tagline: "The Script favorites",
    description: "Dublin's finest, from the first heartbreak to the hall of fame.",
    palette: ["#0b1324", "#1d4ed8", "#bfdbfe"],
    tracks: [
      "the-script/The Man Who Can't Be Moved", "the-script/Breakeven", "the-script/For the First Time", "the-script/Nothing",
      "the-script/Hall of Fame", "the-script/Superheroes", "the-script/If You Could See Me Now", "the-script/Science & Faith",
      "the-script/Before the Worst", "the-script/Rain",
    ],
  },
  {
    id: "lany-after-dark",
    title: "LANY After Dark",
    tagline: "LANY favorites",
    description: "Pink neon, empty freeways and every song you've sent at 2 a.m.",
    palette: ["#1a0b16", "#be185d", "#fda4af"],
    tracks: [
      "lany/ILYSB", "lany/Super Far", "lany/Malibu Nights", "lany/Thru These Tears", "lany/I Don't Wanna Love You Anymore",
      "lany/13", "lany/Let Me Know", "lany/you!", "lany/Dancing in the Kitchen", "lany/Cowboy in LA", "lany/XXL",
      "lany/a beautiful blur",
    ],
  },
  {
    id: "mariahs-classics",
    title: "Mariah's Classics",
    tagline: "Mariah Carey favorites",
    description: "The voice, the range, the whistle notes. Thirty years of the Songbird Supreme.",
    palette: ["#1c1022", "#a21caf", "#fde68a"],
    tracks: [
      "mariah-carey/Vision of Love", "mariah-carey/Hero", "mariah-carey/Fantasy", "mariah-carey/Always Be My Baby",
      "mariah-carey/One Sweet Day", "mariah-carey/We Belong Together", "mariah-carey/Without You", "mariah-carey/My All",
      "mariah-carey/Emotions", "mariah-carey/Honey", "mariah-carey/Shake It Off", "mariah-carey/Touch My Body",
    ],
  },
  {
    id: "opm-after-hours",
    title: "OPM After Hours",
    tagline: "Arthur Nery & modern OPM",
    description: "Manila midnights — Filipino R&B, folk-pop and the ballads everyone knows by heart.",
    palette: ["#0a1a14", "#047857", "#d9f99d"],
    tracks: [
      "arthur-nery/Pagsamo", "arthur-nery/Isa Lang", "december-avenue/Kung 'Di Rin Lang Ikaw", "arthur-nery/Take All the Love",
      "ben-and-ben/Kathang Isip", "moira-dela-torre/Tagpuan", "zack-tabudlo/Binibini", "arthur-nery/Happy w u",
      "juan-karlos/Buwan", "arthur-nery/Binhi", "ben-and-ben/Pagtingin", "moira-dela-torre/Paubaya",
      "iv-of-spades/Mundo", "arthur-nery/Life Puzzle", "ben-and-ben/Leaves", "arthur-nery/I'd Still Kiss You",
      "ben-and-ben/Maybe the Night",
    ],
  },
  {
    id: "main-character-energy",
    title: "Main Character Energy",
    tagline: "Feel-good favorites",
    description: "Windows down, chin up. The soundtrack to walking like it's the opening credits.",
    palette: ["#1c1405", "#d97706", "#fef3c7"],
    tracks: [
      "harry-styles/As It Was", "dua-lipa/Levitating", "onerepublic/Counting Stars", "the-script/Hall of Fame",
      "mariah-carey/Fantasy", "bruno-mars/Just the Way You Are", "silk-sonic/Leave the Door Open", "lauv/I Like Me Better",
      "harry-styles/Adore You", "lany/Dancing in the Kitchen", "the-script/Superheroes", "mariah-carey/Always Be My Baby",
      "taylor-swift/Love Story", "iv-of-spades/Mundo", "zack-tabudlo/Binibini", "lany/you!", "ben-and-ben/Pagtingin",
      "mariah-carey/Touch My Body", "the-1975/About You",
    ],
  },
  {
    id: "aura-originals",
    title: "AURA Originals",
    tagline: "Ambient · royalty-free · full length",
    description: "Original ambient pieces composed for AURA. Full-length tracks bundled with the app — no preview service needed.",
    palette: ["#05050a", "#3730a3", "#a5b4fc"],
    tracks: ["aura-studio/Lumen", "aura-studio/Glass Horizon", "aura-studio/Afterglow Drift", "aura-studio/Velvet Static"],
  },
];
