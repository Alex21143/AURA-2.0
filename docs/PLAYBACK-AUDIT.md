# AURA playback audit

Generated 2026-12-11T09:24:31.586Z by `npm run playback:audit`.

"Full-length" means the audio source itself plays the whole recording and was verified (see `data/playback-sources.json`). Catalog durations are album metadata and are never taken as proof.

| | Songs |
|---|---:|
| Full-length (verified) | 140 |
| Preview-only (Apple, 30 s, labelled "Preview") | 0 |
| Unavailable | 0 |
| **Catalog total** | **140** |

Audius tracks are not part of the fixed catalog: they come from Audius at runtime, are streamed in full through `/api/audius/stream`, and each stream's real length is checked on load (a stream of 35 s or less for a song of a minute or more is refused as a preview).

| Song | Artist | Metadata | Plays through | Source | Verified | Playable length | Status | Notes |
|---|---|---|---|---|---|---:|---|---|
| Chasing Pavements | Adele | AURA | AURA (bundled file) | `/media/Adele/Adele%20-%20Chasing%20Pavements.mp3` | measured file | not measured | full-length |  |
| Easy on Me | Adele | AURA | AURA (bundled file) | `/media/Adele/Adele%20-%20Easy%20On%20Me.mp3` | measured file | not measured | full-length |  |
| Hello | Adele | AURA | AURA (bundled file) | `/media/Adele/Adele%20-%20Hello.mp3` | measured file | not measured | full-length |  |
| Make You Feel My Love | Adele | AURA | AURA (bundled file) | `/media/Adele/Adele%20-%20Make%20You%20Feel%20My%20Love.mp3` | measured file | not measured | full-length |  |
| When We Were Young | Adele | AURA | AURA (bundled file) | `/media/Adele/Adele%20-%20When%20We%20Were%20Young.mp3` | measured file | not measured | full-length |  |
| All I Ask | Adele | AURA | AURA (bundled file) | `/media/Adele/All%20I%20Ask%20-%20Adele.mp3` | measured file | not measured | full-length |  |
| Love In The Dark | Adele | AURA | AURA (bundled file) | `/media/Adele/Love%20In%20The%20Dark%20-%20Adele.mp3` | measured file | not measured | full-length |  |
| Rolling In The Deep | Adele | AURA | AURA (bundled file) | `/media/Adele/Rolling%20In%20The%20Deep%20-%20Adele.mp3` | measured file | not measured | full-length |  |
| Set Fire To The Rain | Adele | AURA | AURA (bundled file) | `/media/Adele/Set%20Fire%20To%20The%20Rain%20-%20Adele.mp3` | measured file | not measured | full-length |  |
| Someone Like You | Adele | AURA | AURA (bundled file) | `/media/Adele/Someone%20Like%20You%20-%20Adele.mp3` | measured file | not measured | full-length |  |
| Binhi | Arthur Nery | AURA | AURA (bundled file) | `/media/Arthur%20Nery/Arthur%20Nery%20-%20Binhi.mp3` | measured file | not measured | full-length |  |
| Hung Up | Arthur Nery | AURA | AURA (bundled file) | `/media/Arthur%20Nery/Arthur%20Nery%20-%20Hung%20Up.mp3` | measured file | not measured | full-length |  |
| What Did I Do | Arthur Nery | AURA | AURA (bundled file) | `/media/Arthur%20Nery/Arthur%20Nery-%20What%20Did%20I%20Do.mp3` | measured file | not measured | full-length |  |
| Far Away | Arthur Nery | AURA | AURA (bundled file) | `/media/Arthur%20Nery/Far%20Away%20-%20Arthur%20Nery.mp3` | measured file | not measured | full-length |  |
| Isa Lang | Arthur Nery | AURA | AURA (bundled file) | `/media/Arthur%20Nery/Isa%20lang%20-%20Arthur%20Nery.mp3` | measured file | not measured | full-length |  |
| Pagsamo | Arthur Nery | AURA | AURA (bundled file) | `/media/Arthur%20Nery/Pagsamo%20-%20Arthur%20Nery.mp3` | measured file | not measured | full-length |  |
| Plorera | Arthur Nery | AURA | AURA (bundled file) | `/media/Arthur%20Nery/Plorera%20-%20Arthur%20Nery.mp3` | measured file | not measured | full-length |  |
| Take All the Love | Arthur Nery | AURA | AURA (bundled file) | `/media/Arthur%20Nery/Take%20All%20the%20Love%20-%20Arthur%20Nery.mp3` | measured file | not measured | full-length |  |
| Castle On The Hill | Ed Sheeran | AURA | AURA (bundled file) | `/media/Ed%20Sheeran/Castle%20On%20The%20Hill%20-%20Ed%20Sheeran.mp3` | measured file | not measured | full-length |  |
| Bad Habits | Ed Sheeran | AURA | AURA (bundled file) | `/media/Ed%20Sheeran/Ed%20Sheeran%20-%20Bad%20Habits.mp3` | measured file | not measured | full-length |  |
| Galway Girl | Ed Sheeran | AURA | AURA (bundled file) | `/media/Ed%20Sheeran/Ed%20Sheeran%20-%20Galway%20Girl.mp3` | measured file | not measured | full-length |  |
| I See Fire | Ed Sheeran | AURA | AURA (bundled file) | `/media/Ed%20Sheeran/Ed%20Sheeran%20-%20I%20See%20Fire.mp3` | measured file | not measured | full-length |  |
| Lego House | Ed Sheeran | AURA | AURA (bundled file) | `/media/Ed%20Sheeran/Ed%20Sheeran%20-%20Lego%20House.mp3` | measured file | not measured | full-length |  |
| Perfect | Ed Sheeran | AURA | AURA (bundled file) | `/media/Ed%20Sheeran/Ed%20Sheeran%20-%20Perfect.mp3` | measured file | not measured | full-length |  |
| Photograph | Ed Sheeran | AURA | AURA (bundled file) | `/media/Ed%20Sheeran/Ed%20Sheeran%20-%20Photograph.mp3` | measured file | not measured | full-length |  |
| Shape of You | Ed Sheeran | AURA | AURA (bundled file) | `/media/Ed%20Sheeran/Ed%20Sheeran%20-%20Shape%20of%20You.mp3` | measured file | not measured | full-length |  |
| Shivers | Ed Sheeran | AURA | AURA (bundled file) | `/media/Ed%20Sheeran/Ed%20Sheeran%20-%20Shivers.mp3` | measured file | not measured | full-length |  |
| Thinking Out Loud | Ed Sheeran | AURA | AURA (bundled file) | `/media/Ed%20Sheeran/Ed%20Sheeran%20-%20Thinking%20out%20Loud.mp3` | measured file | not measured | full-length |  |
| Supermarket Flowers | Ed Sheeran | AURA | AURA (bundled file) | `/media/Ed%20Sheeran/Supermarket%20Flowers%20Lyrics%20-%20Ed%20Sheeran.mp3` | measured file | not measured | full-length |  |
| Alice | GDee | AURA | AURA (bundled file) | `/media/Gdee/GDEE%20-%20Alice.mp3` | measured file | not measured | full-length |  |
| Wag Na | GDee | AURA | AURA (bundled file) | `/media/Gdee/GDEE%20-%20Wag%20Na.mp3` | measured file | not measured | full-length |  |
| For Tonight | Giveon | AURA | AURA (bundled file) | `/media/Giveon/Giveon%20-%20For%20Tonight.mp3` | measured file | not measured | full-length |  |
| Heartbreak Anniversary | Giveon | AURA | AURA (bundled file) | `/media/Giveon/GIVEON%20-%20Heartbreak%20Anniversary.mp3` | measured file | not measured | full-length |  |
| Lost Me | Giveon | AURA | AURA (bundled file) | `/media/Giveon/Giveon%20-%20Lost%20Me.mp3` | measured file | not measured | full-length |  |
| Iris | Goo Goo Dolls | AURA | AURA (bundled file) | `/media/Goo%20goo%20dolls/Goo%20Goo%20Dolls%20-%20Iris.mp3` | measured file | not measured | full-length |  |
| Name | Goo Goo Dolls | AURA | AURA (bundled file) | `/media/Goo%20goo%20dolls/Goo%20Goo%20Dolls%20-%20Name.mp3` | measured file | not measured | full-length |  |
| Slide | Goo Goo Dolls | AURA | AURA (bundled file) | `/media/Goo%20goo%20dolls/The%20Goo%20Goo%20Dolls%20-%20Slide.mp3` | measured file | not measured | full-length |  |
| A Year Ago | James Arthur | AURA | AURA (bundled file) | `/media/Jame%20Arthur/James%20Arthur%20-%20A%20Year%20Ago.mp3` | measured file | not measured | full-length |  |
| Can I Be Him | James Arthur | AURA | AURA (bundled file) | `/media/Jame%20Arthur/James%20Arthur%20-%20Can%20I%20Be%20Him.mp3` | measured file | not measured | full-length |  |
| Car's Outside | James Arthur | AURA | AURA (bundled file) | `/media/Jame%20Arthur/James%20Arthur%20-%20Car's%20Outside.mp3` | measured file | not measured | full-length |  |
| Empty Space | James Arthur | AURA | AURA (bundled file) | `/media/Jame%20Arthur/James%20Arthur%20-%20Empty%20Space.mp3` | measured file | not measured | full-length |  |
| Impossible | James Arthur | AURA | AURA (bundled file) | `/media/Jame%20Arthur/James%20Arthur%20-%20Impossible.mp3` | measured file | not measured | full-length |  |
| Naked | James Arthur | AURA | AURA (bundled file) | `/media/Jame%20Arthur/James%20Arthur%20-%20Naked.mp3` | measured file | not measured | full-length |  |
| Train Wreck | James Arthur | AURA | AURA (bundled file) | `/media/Jame%20Arthur/James%20Arthur%20-%20Train%20Wreck.mp3` | measured file | not measured | full-length |  |
| 13 | LANY | AURA | AURA (bundled file) | `/media/Lany/LANY%20-%2013.mp3` | measured file | not measured | full-length |  |
| Cause You Have To | LANY | AURA | AURA (bundled file) | `/media/Lany/LANY%20-%20Cause%20You%20Have%20To.mp3` | measured file | not measured | full-length |  |
| Cowboy in LA | LANY | AURA | AURA (bundled file) | `/media/Lany/LANY%20-%20cowboy%20in%20LA.mp3` | measured file | not measured | full-length |  |
| Dancing in the Kitchen | LANY | AURA | AURA (bundled file) | `/media/Lany/LANY%20-%20dancing%20in%20the%20kitchen.mp3` | measured file | not measured | full-length |  |
| Good Girls | LANY | AURA | AURA (bundled file) | `/media/Lany/LANY%20-%20Good%20Girls.mp3` | measured file | not measured | full-length |  |
| I Don't Wanna Love You Anymore | LANY | AURA | AURA (bundled file) | `/media/Lany/LANY%20-%20I%20Don't%20Wanna%20Love%20You%20Anymore.mp3` | measured file | not measured | full-length |  |
| ILYSB | LANY | AURA | AURA (bundled file) | `/media/Lany/LANY%20-%20ILYSB.mp3` | measured file | not measured | full-length |  |
| Let Me Know | LANY | AURA | AURA (bundled file) | `/media/Lany/LANY%20-%20Let%20Me%20Know.mp3` | measured file | not measured | full-length |  |
| Malibu Nights | LANY | AURA | AURA (bundled file) | `/media/Lany/LANY%20-%20Malibu%20Nights.mp3` | measured file | not measured | full-length |  |
| Super Far | LANY | AURA | AURA (bundled file) | `/media/Lany/LANY%20-%20Super%20Far.mp3` | measured file | not measured | full-length |  |
| Thru These Tears | LANY | AURA | AURA (bundled file) | `/media/Lany/LANY%20-%20Thru%20These%20Tears.mp3` | measured file | not measured | full-length |  |
| XXL | LANY | AURA | AURA (bundled file) | `/media/Lany/LANY%20-%20XXL.mp3` | measured file | not measured | full-length |  |
| you! | LANY | AURA | AURA (bundled file) | `/media/Lany/LANY%20-%20you!.mp3` | measured file | not measured | full-length |  |
| Always Be My Baby | Mariah Carey | AURA | AURA (bundled file) | `/media/Mariah%20Carey/Mariah%20Carey%20-%20Always%20Be%20My%20Baby.mp3` | measured file | not measured | full-length |  |
| Emotions | Mariah Carey | AURA | AURA (bundled file) | `/media/Mariah%20Carey/Mariah%20Carey%20-%20Emotions.mp3` | measured file | not measured | full-length |  |
| Fantasy | Mariah Carey | AURA | AURA (bundled file) | `/media/Mariah%20Carey/Mariah%20Carey%20-%20Fantasy.mp3` | measured file | not measured | full-length |  |
| Hero | Mariah Carey | AURA | AURA (bundled file) | `/media/Mariah%20Carey/Mariah%20Carey%20-%20Hero.mp3` | measured file | not measured | full-length |  |
| Honey | Mariah Carey | AURA | AURA (bundled file) | `/media/Mariah%20Carey/Mariah%20Carey%20-%20Honey.mp3` | measured file | not measured | full-length |  |
| My All | Mariah Carey | AURA | AURA (bundled file) | `/media/Mariah%20Carey/Mariah%20Carey%20-%20My%20All.mp3` | measured file | not measured | full-length |  |
| Touch My Body | Mariah Carey | AURA | AURA (bundled file) | `/media/Mariah%20Carey/Mariah%20Carey%20-%20Touch%20My%20Body.mp3` | measured file | not measured | full-length |  |
| Vision of Love | Mariah Carey | AURA | AURA (bundled file) | `/media/Mariah%20Carey/Mariah%20Carey%20-%20Vision%20Of%20Love.mp3` | measured file | not measured | full-length |  |
| We Belong Together | Mariah Carey | AURA | AURA (bundled file) | `/media/Mariah%20Carey/Mariah%20Carey%20-%20We%20Belong%20Together.mp3` | measured file | not measured | full-length |  |
| Without You | Mariah Carey | AURA | AURA (bundled file) | `/media/Mariah%20Carey/Mariah%20Carey%20-%20Without%20You.mp3` | measured file | not measured | full-length |  |
| One Sweet Day | Mariah Carey & Boyz II Men | AURA | AURA (bundled file) | `/media/Mariah%20Carey/Mariah%20Carey%2C%20Boyz%20II%20Men%20-%20One%20Sweet%20Day.mp3` | measured file | not measured | full-length |  |
| Maps | Maroon 5 | AURA | AURA (bundled file) | `/media/Maroon%205/Maroon%205%20-%20Maps.mp3` | measured file | not measured | full-length |  |
| Sugar | Maroon 5 | AURA | AURA (bundled file) | `/media/Maroon%205/Maroon%205%20-%20Sugar.mp3` | measured file | not measured | full-length |  |
| Sunday Morning | Maroon 5 | AURA | AURA (bundled file) | `/media/Maroon%205/Maroon%205%20-%20Sunday%20Morning.mp3` | measured file | not measured | full-length |  |
| Won't Go Home Without You | Maroon 5 | AURA | AURA (bundled file) | `/media/Maroon%205/Maroon%205%20-%20Won't%20Go%20Home%20Without%20You.mp3` | measured file | not measured | full-length |  |
| Payphone | Maroon 5 & Wiz Khalifa | AURA | AURA (bundled file) | `/media/Maroon%205/Maroon%205%20Ft.%20Wiz%20Khalifa%20-%20Payphone.mp3` | measured file | not measured | full-length |  |
| She Will Be Loved | Maroon 5 | AURA | AURA (bundled file) | `/media/Maroon%205/She%20Will%20Be%20Loved%20-%20Maroon%205.mp3` | measured file | not measured | full-length |  |
| This Love | Maroon 5 | AURA | AURA (bundled file) | `/media/Maroon%205/This%20Love%20-%20Maroon%205.mp3` | measured file | not measured | full-length |  |
| Folded (90s R&B Version) | Mindwave | AURA | AURA (bundled file) | `/media/Mindwave/Folded%20(90s%20R%26B%20Version).mp3` | measured file | not measured | full-length |  |
| I Have Nothing (1988's R&B Version) | Mindwave | AURA | AURA (bundled file) | `/media/Mindwave/I%20Have%20Nothing%20(1988's%20R%26B%20Version).mp3` | measured file | not measured | full-length |  |
| Made for Me (1988's R&B Version) | Mindwave | AURA | AURA (bundled file) | `/media/Mindwave/Made%20for%20Me%20(1988's%20R%26B%20Version).mp3` | measured file | not measured | full-length |  |
| Snooze (1988's R&B Version) | Mindwave | AURA | AURA (bundled file) | `/media/Mindwave/Snooze%20(1988's%20R%26B%20Version).mp3` | measured file | not measured | full-length |  |
| So Into You (1988's R&B Version) | Mindwave | AURA | AURA (bundled file) | `/media/Mindwave/So%20Into%20You%20(1988's%20R%26B%20Version).mp3` | measured file | not measured | full-length |  |
| Too Little Too Late (1988's R&B Version) | Mindwave | AURA | AURA (bundled file) | `/media/Mindwave/Too%20Little%20Too%20Late%20(1988's%20R%26B%20Version).mp3` | measured file | not measured | full-length |  |
| We Belong Together (1988's R&B Version) | Mindwave | AURA | AURA (bundled file) | `/media/Mindwave/We%20Belong%20Together%20(1988's%20R%26B%20Version).mp3` | measured file | not measured | full-length |  |
| Because of You | Ne-Yo | AURA | AURA (bundled file) | `/media/Ne-yo/Because%20of%20You%20-%20Ne-Yo.mp3` | measured file | not measured | full-length |  |
| Mad | Ne-Yo | AURA | AURA (bundled file) | `/media/Ne-yo/Ne-Yo%20-%20Mad.mp3` | measured file | not measured | full-length |  |
| Miss Independent | Ne-Yo | AURA | AURA (bundled file) | `/media/Ne-yo/Ne-Yo%20-%20Miss%20Independent.mp3` | measured file | not measured | full-length |  |
| One in A Million | Ne-Yo | AURA | AURA (bundled file) | `/media/Ne-yo/One%20in%20A%20Million%20-%20Neyo.mp3` | measured file | not measured | full-length |  |
| So Sick | Ne-Yo | AURA | AURA (bundled file) | `/media/Ne-yo/So%20Sick%20-%20Ne-Yo.mp3` | measured file | not measured | full-length |  |
| Corazón Sin Cara | Prince Royce | AURA | AURA (bundled file) | `/media/Prince%20Royce/Prince%20Royce%20-%20Coraz%C3%B3n%20Sin%20Cara.mp3` | measured file | not measured | full-length |  |
| Rechazame | Prince Royce | AURA | AURA (bundled file) | `/media/Prince%20Royce/Prince%20Royce%20-%20Rechazame.mp3` | measured file | not measured | full-length |  |
| Fire On Fire | Sam Smith | AURA | AURA (bundled file) | `/media/Sam%20Smith/Fire%20On%20Fire%20-%20Sam%20Smith.mp3` | measured file | not measured | full-length |  |
| La la la | Naughty Boy & Sam Smith | AURA | AURA (bundled file) | `/media/Sam%20Smith/Naughty%20Boy%20-%20La%20la%20la%20ft.%20Sam%20Smith.mp3` | measured file | not measured | full-length |  |
| How Do You Sleep | Sam Smith | AURA | AURA (bundled file) | `/media/Sam%20Smith/Sam%20Smith%20-%20How%20Do%20You%20Sleep.mp3` | measured file | not measured | full-length |  |
| I'm Not The Only One | Sam Smith | AURA | AURA (bundled file) | `/media/Sam%20Smith/Sam%20Smith%20-%20I'm%20Not%20The%20Only%20One.mp3` | measured file | not measured | full-length |  |
| Lay Me Down | Sam Smith | AURA | AURA (bundled file) | `/media/Sam%20Smith/Sam%20Smith%20-%20Lay%20Me%20Down.mp3` | measured file | not measured | full-length |  |
| Like I Can | Sam Smith | AURA | AURA (bundled file) | `/media/Sam%20Smith/Sam%20Smith%20-%20Like%20I%20Can.mp3` | measured file | not measured | full-length |  |
| Stay with Me | Sam Smith | AURA | AURA (bundled file) | `/media/Sam%20Smith/Sam%20Smith%20-%20Stay%20With%20Me.mp3` | measured file | not measured | full-length |  |
| Too Good At Goodbyes | Sam Smith | AURA | AURA (bundled file) | `/media/Sam%20Smith/Sam%20Smith%20-%20Too%20Good%20At%20Goodbyes.mp3` | measured file | not measured | full-length |  |
| Writing on The Wall | Sam Smith | AURA | AURA (bundled file) | `/media/Sam%20Smith/Sam%20Smith%20-%20Writing%20on%20The%20Wall.mp3` | measured file | not measured | full-length |  |
| Dancing With A Stranger | Sam Smith & Normani | AURA | AURA (bundled file) | `/media/Sam%20Smith/Sam%20Smith%2C%20Normani%20-%20Dancing%20With%20A%20Stranger.mp3` | measured file | not measured | full-length |  |
| MYSB | Skusta Clee | AURA | AURA (bundled file) | `/media/Skusta%20clee/MYSB%20-%20Skusta%20Clee.mp3` | measured file | not measured | full-length |  |
| Kalimutan Ka | Skusta Clee | AURA | AURA (bundled file) | `/media/Skusta%20clee/Skusta%20Clee%20-%20Kalimutan%20Ka.mp3` | measured file | not measured | full-length |  |
| SA SUSUNOD NALANG | Skusta Clee | AURA | AURA (bundled file) | `/media/Skusta%20clee/Skusta%20Clee%20-%20SA%20SUSUNOD%20NALANG.mp3` | measured file | not measured | full-length |  |
| Since Day One | Skusta Clee & Flow G | AURA | AURA (bundled file) | `/media/Skusta%20clee/Skusta%20Clee%20-%20Since%20Day%20One%20ft.%20Flow%20G.mp3` | measured file | not measured | full-length |  |
| Dyosa Saucy Island | Skusta Clee & Bullet D | AURA | AURA (bundled file) | `/media/Skusta%20clee/Skusta%20Clee%20%26%20Bullet%20D%20-%20Dyosa%20Saucy%20Island.mp3` | measured file | not measured | full-length |  |
| Ikaw Lamang Saucy Island | Skusta Clee & Bullet D | AURA | AURA (bundled file) | `/media/Skusta%20clee/Skusta%20Clee%20%26%20Bullet%20D%20-%20Ikaw%20Lamang%20Saucy%20Island.mp3` | measured file | not measured | full-length |  |
| Nobody Gets Me | SZA | AURA | AURA (bundled file) | `/media/SZA/SZA%20-%20Nobody%20Gets%20Me.mp3` | measured file | not measured | full-length |  |
| Open Arms | SZA & Travis Scott | AURA | AURA (bundled file) | `/media/SZA/SZA%20-%20Open%20Arms%20ft.%20Travis%20Scott.mp3` | measured file | not measured | full-length |  |
| Snooze | SZA | AURA | AURA (bundled file) | `/media/SZA/SZA%20-%20Snooze.mp3` | measured file | not measured | full-length |  |
| The Weekend | SZA | AURA | AURA (bundled file) | `/media/SZA/SZA%20-%20The%20Weekend.mp3` | measured file | not measured | full-length |  |
| Officially Missing You | Tamia | AURA | AURA (bundled file) | `/media/Tamia/Tamia%20-%20Officially%20Missing%20You.mp3` | measured file | not measured | full-length |  |
| So Into You | Tamia | AURA | AURA (bundled file) | `/media/Tamia/Tamia%20-%20So%20Into%20You%20(1998).mp3` | measured file | not measured | full-length |  |
| All Too Well (10 Minute Version) (Taylor's Version) (From The Vault) | Taylor Swift | AURA | AURA (bundled file) | `/media/Taylor%20Swift/All%20Too%20Well%20(10%20Minute%20Version)%20(Taylor's%20Version)%20(From%20The%20Vault).mp3` | measured file | not measured | full-length |  |
| Call It What You Want | Taylor Swift | AURA | AURA (bundled file) | `/media/Taylor%20Swift/Taylor%20Swift%20-%20Call%20It%20What%20You%20Want.mp3` | measured file | not measured | full-length |  |
| Cruel Summer | Taylor Swift | AURA | AURA (bundled file) | `/media/Taylor%20Swift/Taylor%20Swift%20-%20Cruel%20Summer.mp3` | measured file | not measured | full-length |  |
| Daylight | Taylor Swift | AURA | AURA (bundled file) | `/media/Taylor%20Swift/Taylor%20Swift%20-%20Daylight.mp3` | measured file | not measured | full-length |  |
| Dress | Taylor Swift | AURA | AURA (bundled file) | `/media/Taylor%20Swift/Taylor%20Swift%20-%20Dress.mp3` | measured file | not measured | full-length |  |
| Guilty as Sin | Taylor Swift | AURA | AURA (bundled file) | `/media/Taylor%20Swift/Taylor%20Swift%20-%20Guilty%20as%20Sin.mp3` | measured file | not measured | full-length |  |
| I Knew You Were Trouble | Taylor Swift | AURA | AURA (bundled file) | `/media/Taylor%20Swift/Taylor%20Swift%20-%20I%20Knew%20You%20Were%20Trouble.mp3` | measured file | not measured | full-length |  |
| Love Story | Taylor Swift | AURA | AURA (bundled file) | `/media/Taylor%20Swift/Taylor%20Swift%20-%20Love%20Story.mp3` | measured file | not measured | full-length |  |
| The Fate of Ophelia | Taylor Swift | AURA | AURA (bundled file) | `/media/Taylor%20Swift/Taylor%20Swift%20-%20The%20Fate%20of%20Ophelia.mp3` | measured file | not measured | full-length |  |
| Wildest Dreams | Taylor Swift | AURA | AURA (bundled file) | `/media/Taylor%20Swift/Taylor%20Swift%20-%20Wildest%20Dreams.mp3` | measured file | not measured | full-length |  |
| You Belong With Me | Taylor Swift | AURA | AURA (bundled file) | `/media/Taylor%20Swift/Taylor%20Swift%20-%20You%20Belong%20With%20Me.mp3` | measured file | not measured | full-length |  |
| About You | The 1975 | AURA | AURA (bundled file) | `/media/The%201975/The%201975%20-%20About%20You.mp3` | measured file | not measured | full-length |  |
| Robbers | The 1975 | AURA | AURA (bundled file) | `/media/The%201975/The%201975%20-%20Robbers.mp3` | measured file | not measured | full-length |  |
| Somebody Else | The 1975 | AURA | AURA (bundled file) | `/media/The%201975/the%201975%20-%20somebody%20else.mp3` | measured file | not measured | full-length |  |
| It's Not Living (If It's Not With You) | The 1975 | AURA | AURA (bundled file) | `/media/The%201975/The%201975%20~%20It's%20Not%20Living%20(If%20It's%20Not%20With%20You).mp3` | measured file | not measured | full-length |  |
| Before the Worst | The Script | AURA | AURA (bundled file) | `/media/The%20Script/Before%20The%20Worst%20-%20The%20Script.mp3` | measured file | not measured | full-length |  |
| Rain | The Script | AURA | AURA (bundled file) | `/media/The%20Script/Rain%20-%20The%20Script.mp3` | measured file | not measured | full-length |  |
| Breakeven | The Script | AURA | AURA (bundled file) | `/media/The%20Script/The%20Script%20-%20Breakeven.mp3` | measured file | not measured | full-length |  |
| For the First Time | The Script | AURA | AURA (bundled file) | `/media/The%20Script/The%20Script%20-%20For%20the%20First%20Time.mp3` | measured file | not measured | full-length |  |
| Hall of Fame | The Script & will.i.am | AURA | AURA (bundled file) | `/media/The%20Script/The%20Script%20-%20Hall%20Of%20Fame.mp3` | measured file | not measured | full-length |  |
| If You Could See Me Now | The Script | AURA | AURA (bundled file) | `/media/The%20Script/The%20Script%20-%20If%20You%20Could%20See%20Me%20Now.mp3` | measured file | not measured | full-length |  |
| Nothing | The Script | AURA | AURA (bundled file) | `/media/The%20Script/The%20Script%20-%20Nothing.mp3` | measured file | not measured | full-length |  |
| Science & Faith | The Script | AURA | AURA (bundled file) | `/media/The%20Script/The%20Script%20-%20Science%20%26%20Faith.mp3` | measured file | not measured | full-length |  |
| Superheroes | The Script | AURA | AURA (bundled file) | `/media/The%20Script/The%20Script%20-%20Superheroes.mp3` | measured file | not measured | full-length |  |
| The Man Who Can't Be Moved | The Script | AURA | AURA (bundled file) | `/media/The%20Script/The%20Script%20-%20The%20Man%20Who%20Cant%20Be%20Moved.mp3` | measured file | not measured | full-length |  |
| After Hours | The Weeknd | AURA | AURA (bundled file) | `/media/The%20Weeknd/The%20Weeknd%20-%20After%20Hours.mp3` | measured file | not measured | full-length |  |
| Call Out My Name | The Weeknd | AURA | AURA (bundled file) | `/media/The%20Weeknd/The%20Weeknd%20-%20Call%20Out%20My%20Name.mp3` | measured file | not measured | full-length |  |
| DIE FOR YOU | The Weeknd | AURA | AURA (bundled file) | `/media/The%20Weeknd/The%20Weeknd%20-%20DIE%20FOR%20YOU.mp3` | measured file | not measured | full-length |  |
| Is There Someone Else | The Weeknd | AURA | AURA (bundled file) | `/media/The%20Weeknd/The%20Weeknd%20-%20Is%20There%20Someone%20Else.mp3` | measured file | not measured | full-length |  |
