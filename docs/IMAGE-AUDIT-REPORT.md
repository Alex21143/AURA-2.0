# AURA image audit

Generated 2026-12-08T14:13:26.734Z by `npm run images:audit`.

A reference is where AURA will look for an image; only approved, bundled and pinned images have been inspected, and an HTTP 200 alone never counts as verified. Checks marked "not run" were not executed and are not passes.

| Check | Result | Detail |
|---|---|---|
| artists: every catalog artist has an image reference | ✅ pass | 53 artists (52 real + AURA Studio) |
| albums: every catalog album has an image reference | ✅ pass | 86 albums (85 real + AURA Originals) |
| local files exist with the recorded size, ≥300 px, correctly named and licensed | ✅ pass | no bundled photos yet (nothing to check) |
| manifest entries belong to catalog items | ✅ pass | all keys match catalog ids |
| no unrecorded image files in public/images (nothing bundled without a source record) | ✅ pass | none |
| every artist and album resolves to an existing AURA fallback image | ✅ pass | 139/139 fallbacks present |
| designed placeholders exist (ArtistPlaceholder, AlbumPlaceholder) | ✅ pass | components/ui/Placeholders.tsx; runtime fallback on load errors is exercised by tests/e2e/images.spec.ts I1–I10 |
| CSP img-src allows self, Apple CDN and Wikimedia (and nothing broader) | ✅ pass | next.config.ts |
| no pinned cover belongs to a different release (strict artist + title + edition match) | ✅ pass | 79 pinned covers checked |
| every remote image URL is on a CSP-allowed host | ✅ pass | 79 remote URLs |
| docs/IMAGE-SOURCES.md matches the manifests | ✅ pass | 52 artist rows, 86 album rows |
| remote image URLs return usable images | ⏸ not run | pass --network to fetch them |
| the build serves every local image and fallback | ⏸ not run | pass --base-url=http://localhost:3100 with `next start` running |

## Counts

Runtime lookups enabled: apple, wikimedia (NEXT_PUBLIC_AURA_ARTWORK_RUNTIME).

| | Artists | Albums |
|---|---|---|
| Total (real + AURA's own) | 53 | 86 |
| Correctly matched images (approved or verified, all checks pass) | 0 | 79 |
| Approved local assets | 0 | 0 |
| Approved remote assets | 0 | 0 |
| Legacy verified (Commons bundle / pinned Apple / manual) | 0 | 79 |
| Licensing reviews pending (fallback shown) | 0 | 0 |
| Unverified matches (runtime lookup only) | 52 | 6 |
| Missing images (AURA fallback only) | 0 | 0 |
| Broken image URLs / missing files | 0 | 0 |
| Below required dimensions | 0 | 0 |
| Wrong release matched | 0 | 0 |
| AURA's own artwork | 1 | 1 |

## Items

| Kind | Item | Status | Reference | Detail |
|---|---|---|---|---|
| artist | Mariah Carey | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Mariah Carey)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/midnight-city-0.webp |
| artist | The Script | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: The Script)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/sunset-dreams-6.webp |
| artist | LANY | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: LANY)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/shooting-stars-5.webp |
| artist | Arthur Nery | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Arthur Nery)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/midnight-city-2.webp |
| artist | Boyz II Men | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Boyz II Men)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/moonlight-7.webp |
| artist | Daniel Caesar | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Daniel Caesar)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/sunset-dreams-2.webp |
| artist | Kali Uchis | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Kali Uchis)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/moonlight-7.webp |
| artist | H.E.R. | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: H.E.R.)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/midnight-city-2.webp |
| artist | Giveon | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Giveon)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/moonlight-5.webp |
| artist | SZA | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: SZA)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/shooting-stars-1.webp |
| artist | Frank Ocean | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Frank Ocean)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/midnight-city-4.webp |
| artist | Brent Faiyaz | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Brent Faiyaz)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/moonlight-7.webp |
| artist | Usher | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Usher (musician))` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/midnight-city-2.webp |
| artist | Alicia Keys | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Alicia Keys)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/moonlight-9.webp |
| artist | Brian McKnight | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Brian McKnight)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/moonlight-1.webp |
| artist | Toni Braxton | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Toni Braxton)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/midnight-city-6.webp |
| artist | Ne-Yo | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Ne-Yo)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/moonlight-5.webp |
| artist | Bruno Mars | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Bruno Mars)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/moonlight-3.webp |
| artist | Silk Sonic | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Silk Sonic)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/moonlight-1.webp |
| artist | The Weeknd | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: The Weeknd)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/shooting-stars-7.webp |
| artist | Jhené Aiko | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Jhené Aiko)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/midnight-city-2.webp |
| artist | Ed Sheeran | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Ed Sheeran)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/shooting-stars-3.webp |
| artist | Lewis Capaldi | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Lewis Capaldi)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/midnight-city-6.webp |
| artist | Adele | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Adele)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/midnight-city-2.webp |
| artist | Sam Smith | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Sam Smith)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/sunset-dreams-0.webp |
| artist | John Mayer | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: John Mayer)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/shooting-stars-1.webp |
| artist | Coldplay | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Coldplay)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/shooting-stars-7.webp |
| artist | OneRepublic | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: OneRepublic)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/moonlight-9.webp |
| artist | The 1975 | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: The 1975)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/moonlight-9.webp |
| artist | Goo Goo Dolls | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Goo Goo Dolls)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/moonlight-3.webp |
| artist | Train | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Train (band))` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/moonlight-3.webp |
| artist | Lifehouse | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Lifehouse (band))` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/moonlight-9.webp |
| artist | Maroon 5 | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Maroon 5)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/shooting-stars-9.webp |
| artist | Backstreet Boys | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Backstreet Boys)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/moonlight-5.webp |
| artist | Westlife | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Westlife)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/sunset-dreams-2.webp |
| artist | Calum Scott | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Calum Scott)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/moonlight-9.webp |
| artist | James Arthur | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: James Arthur)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/midnight-city-8.webp |
| artist | Lauv | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Lauv)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/moonlight-9.webp |
| artist | Jeremy Zucker | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Jeremy Zucker)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/sunset-dreams-4.webp |
| artist | Harry Styles | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Harry Styles)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/midnight-city-2.webp |
| artist | Dua Lipa | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Dua Lipa)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/sunset-dreams-4.webp |
| artist | Olivia Rodrigo | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Olivia Rodrigo)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/sunset-dreams-2.webp |
| artist | Taylor Swift | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Taylor Swift)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/sunset-dreams-0.webp |
| artist | Matchbox Twenty | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Matchbox Twenty)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/moonlight-1.webp |
| artist | Ben&Ben | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Ben&Ben)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/sunset-dreams-6.webp |
| artist | Moira Dela Torre | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Moira Dela Torre)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/shooting-stars-7.webp |
| artist | December Avenue | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: December Avenue (band))` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/moonlight-7.webp |
| artist | Zack Tabudlo | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Zack Tabudlo)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/sunset-dreams-2.webp |
| artist | Juan Karlos | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Juan Karlos Labajo)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/sunset-dreams-0.webp |
| artist | IV of Spades | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: IV of Spades)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/moonlight-3.webp |
| artist | Jason Dhakal | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: Jason Dhakal)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/midnight-city-8.webp |
| artist | will.i.am | runtime-lookup | `/api/artwork/artist?name=… (Wikipedia: will.i.am)` | no approved photo; runtime Commons lookup, then placeholder over /artwork/lofi/midnight-city-4.webp |
| artist | AURA Studio | aura-artwork | `/artwork/lofi/moonlight-5.webp` | AURA's own project |
| album | AURA Studio — AURA Originals | aura-artwork | `/artwork/lofi/shooting-stars-8.webp` | AURA's own release |
| album | LANY — a beautiful blur | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/22/fc/fe/22fcfeb5-3bff-ad43-40d2-a4d6ca283a69/dj.numlumei.jpg/600x600bb.jpg` | Apple collection 1690573503 |
| album | The 1975 — Being Funny in a Foreign Language | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/1f/c7/98/1fc7988e-0a39-5724-1390-e45246250e24/198704825934_Cover.jpg/600x600bb.jpg` | Apple collection 1850018862 |
| album | Giveon — Give or Take | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/9a/15/77/9a157761-5d28-9737-1772-56dc04127f15/886449310944.jpg/600x600bb.jpg` | Apple collection 1627365840 |
| album | Harry Styles — Harry's House | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/2a/19/fb/2a19fb85-2f70-9e44-f2a9-82abe679b88e/886449990061.jpg/600x600bb.jpg` | Apple collection 1615584999 |
| album | SZA — SOS | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/bd/3b/a9/bd3ba9fb-9609-144f-bcfe-ead67b5f6ab3/196589564931.jpg/600x600bb.jpg` | Apple collection 1657869377 |
| album | Brent Faiyaz — Wasteland | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/23/e5/8b/23e58bc2-e1b3-e83d-d0b2-b0685a88fbd9/dj.cnxxokoa.jpg/600x600bb.jpg` | Apple collection 1629943089 |
| album | Adele — 30 | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/73/6d/7c/736d7cfb-c79d-c9a9-4170-5e71d008dea1/886449666430.jpg/600x600bb.jpg` | Apple collection 1590035691 |
| album | Silk Sonic — An Evening with Silk Sonic | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/4e/b2/25/4eb22575-99e3-8c06-7446-51a99add8b0f/075679754585.jpg/600x600bb.jpg` | Apple collection 1611637679 |
| album | Zack Tabudlo — Episode | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/f8/fe/aa/f8feaae7-f0ec-ab22-c06f-1ca45232ea14/21UM1IM13834.rgb.jpg/600x600bb.jpg` | Apple collection 1588000232 |
| album | LANY — gg bb xx | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/d4/ed/a0/d4eda068-4307-781e-1415-933c686f5553/21UMGIM61686.rgb.jpg/600x600bb.jpg` | Apple collection 1575772342 |
| album | Arthur Nery — Isa lang - Single | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/bf/63/0c/bf630c2e-4a33-629f-7bb8-ca43737bc08c/cover.jpg/600x600bb.jpg` | Apple collection 1600414615 |
| album | Arthur Nery — Pagsamo - Single | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/23/b7/24/23b72461-4b92-230a-a1c1-041fb75acbaf/cover.jpg/600x600bb.jpg` | Apple collection 1588030248 |
| album | Olivia Rodrigo — SOUR | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/33/fd/32/33fd32b1-0e43-9b4a-8ed6-19643f23544e/21UMGIM26092.rgb.jpg/600x600bb.jpg` | Apple collection 1560735414 |
| album | Arthur Nery — TAKE ALL THE LOVE - Single | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/76/6e/ae/766eae3d-f3af-4e83-d76d-48c36b50a68a/cover.jpg/600x600bb.jpg` | Apple collection 1562679501 |
| album | Dua Lipa — Future Nostalgia | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/6c/11/d6/6c11d681-aa3a-d59e-4c2e-f77e181026ab/190295092665.jpg/600x600bb.jpg` | Apple collection 1538003494 |
| album | Arthur Nery — Happy w u - Single | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/22/1b/1f/221b1f08-fc82-65c4-b012-2192b16b2699/cover.jpg/600x600bb.jpg` | Apple collection 1545298925 (checked by eye: Apple lists the same single with its featured-artist credit (feat. Jason Dhakal).) |
| album | LANY — Mama's Boy | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/96/d2/ff/96d2ff2e-7e8d-384e-1ee2-14c06f6835e9/20UMGIM33837.rgb.jpg/600x600bb.jpg` | Apple collection 1525736397 |
| album | Moira Dela Torre — Patawad | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/64/33/30/64333008-9520-0fcb-b596-38b4b8dede41/3616404485618.jpg/600x600bb.jpg` | Apple collection 1690975954 |
| album | Giveon — TAKE TIME | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/01/3e/e3/013ee381-76a1-a255-ebb7-4618221767ae/886448342465.jpg/600x600bb.jpg` | Apple collection 1503721742 |
| album | IV of Spades — CLAPCLAPCLAP! | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/a4/e0/8d/a4e08db1-0d81-e8c4-6fc5-877761b22063/190295484996.jpg/600x600bb.jpg` | Apple collection 1825378953 |
| album | Lewis Capaldi — Divinely Uninspired to a Hellish Extent | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/92/d7/8f/92d78fb1-df3d-049e-c81d-7022808b151f/19UMGIM02973.rgb.jpg/600x600bb.jpg` | Apple collection 1452618876 |
| album | Harry Styles — Fine Line | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/2b/c4/c9/2bc4c9d4-3bc6-ab13-3f71-df0b89b173de/886448022213.jpg/600x600bb.jpg` | Apple collection 1485802965 |
| album | Arthur Nery — Letters Never Sent | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/98/cc/8c/98cc8c6f-7dd5-18ab-2af8-981cd9c13b7f/cover.jpg/600x600bb.jpg` | Apple collection 1486562303 |
| album | Ben&Ben — Limasawa Street | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music113/v4/2d/24/fc/2d24fc43-6d66-cb59-2019-a419ddc2e778/886447712573.jpg/600x600bb.jpg` | Apple collection 1462420099 |
| album | Lauv — I met you when I was 18. (the playlist) | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/5c/3d/e5/5c3de510-1123-0da6-9531-318d9597159c/5056167107347_Cover.jpg/600x600bb.jpg` | Apple collection 1771701881 |
| album | Juan Karlos — juan karlos | runtime-lookup | `/api/artwork/albums (Apple, exact artist)` | no approved cover; runtime Apple lookup, then placeholder over /artwork/lofi/cloud-nine-6.webp |
| album | December Avenue — Kung 'Di Rin Lang Ikaw - Single | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/e1/7b/1e/e17b1e16-c364-d610-948f-b9224e13d165/840091303648_Cover.jpg/600x600bb.jpg` | Apple collection 1649551049 (checked by eye: Apple lists the same single with its featured-artist credit (feat. Moira Dela Torre).) |
| album | Moira Dela Torre — Malaya | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/f3/96/76/f39676e2-9ff2-a832-b902-e549ee3fc21d/1221142220012.jpg/600x600bb.jpg` | Apple collection 1690599278 |
| album | LANY — Malibu Nights | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/b4/35/dc/b435dcd6-1feb-b96f-46ce-9517b06c9e52/00602577021664.rgb.jpg/600x600bb.jpg` | Apple collection 1435482172 |
| album | The Weeknd — My Dear Melancholy, | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/2a/aa/b4/2aaab42a-a4cb-a600-4a25-d78961495960/18UMGIM17204.rgb.jpg/600x600bb.jpg` | Apple collection 1363309866 |
| album | Calum Scott — Only Human | runtime-lookup | `/api/artwork/albums (Apple, exact artist)` | no approved cover; runtime Apple lookup, then placeholder over /artwork/lofi/shooting-stars-2.webp |
| album | Jeremy Zucker — summer, | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music114/v4/1e/9c/12/1e9c129d-5c5a-b6e7-8ea2-be2ecf3ee3f9/18UMGIM61523.rgb.jpg/600x600bb.jpg` | Apple collection 1436934821 |
| album | Ed Sheeran — ÷ (Divide) | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music111/v4/2d/1c/4f/2d1c4fd7-018c-0529-693b-c67fea53b698/190295851286.jpg/600x600bb.jpg` | Apple collection 1193700601 |
| album | Ben&Ben — Ben&Ben | runtime-lookup | `/api/artwork/albums (Apple, exact artist)` | no approved cover; runtime Apple lookup, then placeholder over /artwork/lofi/cloud-nine-4.webp |
| album | SZA — Ctrl | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/20/28/8f/20288f6f-fbf2-fb0f-6732-e7d334e1ff50/886446548432.jpg/600x600bb.jpg` | Apple collection 1239976329 |
| album | The Script — Freedom Child | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/07/82/8f/07828fa5-4746-e7a7-3953-539a65b4d484/886446232294.jpg/600x600bb.jpg` | Apple collection 1256581074 |
| album | Daniel Caesar — Freudian | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/b6/cd/1a/b6cd1a5b-83af-a1e2-0ad7-ea530fcf2522/859722261219.jpg/600x600bb.jpg` | Apple collection 1799080774 |
| album | H.E.R. — H.E.R. | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/27/40/34/274034b3-42d9-ba59-b22c-dc4f57672ee0/886446799513.jpg/600x600bb.jpg` | Apple collection 1294890052 |
| album | LANY — LANY | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music128/v4/9e/1e/b2/9e1eb210-d6d6-efd6-658e-1b59bb78eccf/00602557466126.rgb.jpg/600x600bb.jpg` | Apple collection 1440893646 |
| album | James Arthur — Back from the Edge | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/d9/9c/97/d99c97db-1aec-9463-52e8-e11db08789e8/886446181547.jpg/600x600bb.jpg` | Apple collection 1165460147 |
| album | Frank Ocean — Blonde | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/bb/45/68/bb4568f3-68cd-619d-fbcb-4e179916545d/BlondCover-Final.jpg/600x600bb.jpg` | Apple collection 1146195596 |
| album | The 1975 — I like it when you sleep, for you are so beautiful yet so unaware of it | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/8c/7f/98/8c7f9860-fea6-e34b-3b4b-ccf3f9408d60/15UMGIM75912.rgb.jpg/600x600bb.jpg` | Apple collection 1440832181 |
| album | Sam Smith — In the Lonely Hour | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/80/74/b6/8074b6bc-387f-6cc9-5ede-92b76396ad5f/13UAEIM58958.rgb.jpg/600x600bb.jpg` | Apple collection 1440814069 |
| album | The Script — No Sound Without Silence | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/d3/3e/f2/d33ef26f-a350-aa1f-ee21-218f095c9014/886444765046.jpg/600x600bb.jpg` | Apple collection 903055934 |
| album | Ed Sheeran — x (Multiply) | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music2/v4/b0/75/ec/b075ec42-a102-cde1-132b-9cddbc0d3496/825646285891.jpg/600x600bb.jpg` | Apple collection 858518077 |
| album | OneRepublic — Native | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/93/c1/37/93c137c8-90d8-687a-4f8a-f117ca99c0a1/14UMGIM12027.rgb.jpg/600x600bb.jpg` | Apple collection 1440854614 |
| album | Jhené Aiko — Sail Out | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/a0/d4/14/a0d414f8-6cf5-bf24-f722-4a4f32770d22/13UAAIM83456.rgb.jpg/600x600bb.jpg` | Apple collection 1440819527 |
| album | The Script — #3 | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music/v4/2e/ce/f5/2ecef54a-557b-44c8-ef06-2ae4bb176ac1/886443468153.jpg/600x600bb.jpg` | Apple collection 550297998 |
| album | Frank Ocean — channel ORANGE | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/04/f8/63/04f863fc-2852-604f-c910-a97ac069506b/12UMGIM40339.rgb.jpg/600x600bb.jpg` | Apple collection 1440765580 |
| album | Bruno Mars — Unorthodox Jukebox | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/e0/a4/7c/e0a47c6f-005a-9f9f-ce29-8e858e2bcfcb/075679957283.jpg/600x600bb.jpg` | Apple collection 573962245 |
| album | Adele — 21 | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/eb/ca/25/ebca2596-cd1e-b295-91a3-771c868d0a79/191404113868.png/600x600bb.jpg` | Apple collection 1544491232 |
| album | Bruno Mars — Doo-Wops & Hooligans | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music114/v4/52/b1/45/52b1452b-229e-78db-231b-7b43fa0077cc/075679956491.jpg/600x600bb.jpg` | Apple collection 576654788 |
| album | The Script — Science & Faith | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/e6/61/17/e661179c-839a-6d13-a0f3-f97803b281ab/mzi.ccgtsdlp.jpg/600x600bb.jpg` | Apple collection 413449587 (checked by eye: Only the Bonus Track Version is on Apple; its cover was compared with the original release group's cover on MusicBrainz/Cover Art Archive and is the same artwork.) |
| album | Mariah Carey — E=MC² | runtime-lookup | `/api/artwork/albums (Apple, exact artist)` | no approved cover; runtime Apple lookup, then placeholder over /artwork/lofi/sunset-dreams-7.webp |
| album | Taylor Swift — Fearless | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/cb/6e/a7/cb6ea70a-6cb8-89a0-4da7-91e2d04a7bba/08PNDIM05386.rgb.jpg/600x600bb.jpg` | Apple collection 1440924803 |
| album | The Script — The Script | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/17/06/81/1706814a-d412-9c54-008f-36475e4785b5/mzm.zwddzkpt.jpg/600x600bb.jpg` | Apple collection 1055488624 |
| album | Alicia Keys — As I Am | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music114/v4/c7/88/df/c788dffe-d06f-8923-ad61-a6194daf6616/888880809919.jpg/600x600bb.jpg` | Apple collection 294461785 (checked by eye: Only the Expanded Edition is on Apple; its cover was compared with the original release group's cover on MusicBrainz/Cover Art Archive and is the same artwork.) |
| album | Ne-Yo — Because of You | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/ef/35/2f/ef352f9a-84c5-4719-8ed9-cc6709fe45ce/07UMGIM05040.rgb.jpg/600x600bb.jpg` | Apple collection 1440757452 |
| album | OneRepublic — Dreaming Out Loud | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/bc/5b/2c/bc5b2c34-a392-3cd2-4077-12d6b8451ba3/07UMGIM16721.rgb.jpg/600x600bb.jpg` | Apple collection 1440889649 |
| album | John Mayer — Continuum | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/7a/a0/f4/7aa0f487-f983-390e-73ef-005115eea1e0/dj.oqpplyfm.jpg/600x600bb.jpg` | Apple collection 184335550 |
| album | Ne-Yo — In My Own Words | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/f1/37/c5/f137c5cc-c6c0-cdf3-909f-6800c3e4e31c/06UMGIM17731.rgb.jpg/600x600bb.jpg` | Apple collection 1440783129 |
| album | Lifehouse — Lifehouse | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/ee/e3/4c/eee34c4e-93ec-af8e-5d58-b435a519a6aa/00602557705249.rgb.jpg/600x600bb.jpg` | Apple collection 1443833959 |
| album | Mariah Carey — The Emancipation of Mimi | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/34/66/31/346631f0-dc0e-500f-7cb8-537e7523e022/15UMGIM78299.rgb.jpg/600x600bb.jpg` | Apple collection 1476731879 |
| album | Coldplay — X&Y | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/0c/82/48/0c8248a8-4a5b-d30d-8056-f32d650d2fc9/190295978068.jpg/600x600bb.jpg` | Apple collection 1123076757 |
| album | Usher — Confessions | runtime-lookup | `/api/artwork/albums (Apple, exact artist)` | no approved cover; runtime Apple lookup, then placeholder over /artwork/lofi/sunset-dreams-9.webp |
| album | Alicia Keys — The Diary of Alicia Keys | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/c2/07/c6/c207c6ee-e3f1-cad2-1259-69a3ebd08b5c/828765571227.jpg/600x600bb.jpg` | Apple collection 255342344 |
| album | Coldplay — A Rush of Blood to the Head | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/b9/b4/2a/b9b42ad1-1e25-5096-da43-497a247e69a3/190295978051.jpg/600x600bb.jpg` | Apple collection 1122775993 |
| album | Maroon 5 — Songs About Jane | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/d0/3e/25/d03e255d-e205-0e66-20f6-01e251896c25/14UMGIM27076.rgb.jpg/600x600bb.jpg` | Apple collection 1440851650 |
| album | Usher — 8701 | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/e7/1f/06/e71f062b-71c8-3b06-49d3-a0842a759684/078221471527.jpg/600x600bb.jpg` | Apple collection 268532446 |
| album | Train — Drops of Jupiter | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/1c/22/ae/1c22ae8d-a7e7-cfc5-c2c8-ef5b38c9fa03/5099706988823.jpg/600x600bb.jpg` | Apple collection 311629490 |
| album | Alicia Keys — Songs in A Minor | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/bb/4d/55/bb4d552c-04d8-29ba-1b41-6ff8bcd199a5/808132000222.jpg/600x600bb.jpg` | Apple collection 256936779 |
| album | Westlife — Coast to Coast | runtime-lookup | `/api/artwork/albums (Apple, exact artist)` | no approved cover; runtime Apple lookup, then placeholder over /artwork/lofi/nostalgia-8.webp |
| album | Matchbox Twenty — Mad Season | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music/v4/c6/c2/16/c6c21671-acbd-f954-9f69-416b8c39f50b/075679957542.jpg/600x600bb.jpg` | Apple collection 580023802 |
| album | Coldplay — Parachutes | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/f5/93/8c/f5938c49-964c-31d1-4b33-78b634f71fb7/190295978075.jpg/600x600bb.jpg` | Apple collection 1122782080 |
| album | Brian McKnight — Back at One | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/da/d3/e5/dad3e5f1-91ec-13bd-c905-e0862880aaee/06UMGIM32674.rgb.jpg/600x600bb.jpg` | Apple collection 1440635644 |
| album | Backstreet Boys — Millennium | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/5f/6b/e9/5f6be919-1b9e-30ef-45b7-cc27fc428fd5/012414167224.jpg/600x600bb.jpg` | Apple collection 283567119 |
| album | Goo Goo Dolls — Dizzy Up the Girl | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/2c/13/18/2c131801-00af-58b1-3cc2-13abf4ad5416/093624919162.jpg/600x600bb.jpg` | Apple collection 1109658139 (checked by eye: Apple credits the band as "The Goo Goo Dolls"; same 1998 album.) |
| album | Mariah Carey — Butterfly | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music114/v4/b8/fb/9b/b8fb9b86-32ab-5f6a-0e50-35b0e991ee44/mzi.stdlgspm.jpg/600x600bb.jpg` | Apple collection 192812283 |
| album | Toni Braxton — Secrets | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/fd/61/1f/fd611f8f-1edc-8c6a-ce32-2882441f5f82/886443468986.jpg/600x600bb.jpg` | Apple collection 526521410 |
| album | Mariah Carey — Daydream | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/01/c7/07/01c70785-7c45-a82b-7d9a-49f521e4d373/074646670026.jpg/600x600bb.jpg` | Apple collection 169962059 |
| album | Boyz II Men — II | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/e4/82/d0/e482d0d0-7d1e-9615-ffba-60f973f25527/06UMGIM04523.rgb.jpg/600x600bb.jpg` | Apple collection 1440925670 |
| album | Mariah Carey — Music Box | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/1a/c7/08/1ac708ec-f080-71f5-0580-ff81bc48b0e6/196871356909.jpg/600x600bb.jpg` | Apple collection 1706160663 |
| album | Boyz II Men — Boomerang (Original Soundtrack) | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Features124/v4/04/a9/73/04a973d9-0479-f68e-2a1d-cfcfc12c41b5/dj.qkymbdbw.jpg/600x600bb.jpg` | Apple collection 258605994 (checked by eye: The 1992 soundtrack, credited on Apple to Various Artists (Boyz II Men's "End of the Road" is on it).) |
| album | Mariah Carey — Emotions | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Features124/v4/b9/66/82/b96682c2-4c2a-d01c-b849-68cb44511209/dj.soxgewfo.jpg/600x600bb.jpg` | Apple collection 193524777 |
| album | Mariah Carey — Mariah Carey | provider-hosted | `https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/58/5c/bc/585cbcc5-efca-dd51-c8dc-69e44f01b27f/mzi.xgrszxsu.jpg/600x600bb.jpg` | Apple collection 169605890 |
