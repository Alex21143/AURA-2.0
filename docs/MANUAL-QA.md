# AURA v1.0: manual QA checklist (real browsers and devices)

**None of these checks has been performed yet.** The automated suite runs in headless Chrome at desktop, tablet and Pixel-7 viewports, which is not a substitute for real devices. Run this checklist against the **Vercel preview URL**, so that live Apple and Wikimedia lookups are exercised, and record the results in the table at the end.

## A. Every browser / device

1. **First load:**
   - The hero shows the AURA wordmark, the tagline and the 3D city (or the illustrated backdrop if reduced motion is on or WebGL is unavailable).
   - There are no console errors other than expected third-party misses.
2. **Branding:**
   - The tab favicon shows the A-mark.
   - The sidebar or header shows the mark (and the wordmark on large screens).
   - The tagline reads "Where music meets atmosphere".
3. **Play a catalog song**, for example Midnight Thoughts → *Play*:
   - The Apple 30-second preview plays.
   - Now Playing shows "Preview courtesy of Apple Music ↗", and the link opens Apple Music.
4. **Official covers:**
   - Album pages show real Apple covers.
   - No AURA insignia appears on an official cover.
5. **AURA artwork:**
   - Albums without an official cover show a lo-fi illustration **with** the small AURA insignia (bottom-left).
6. **Artist photo** (for example Mariah Carey):
   - A Wikimedia photo appears with its author and licence credit, and both links work.
7. **AURA Originals:**
   - These are full-length tracks.
   - Test seek, next, previous, shuffle, repeat and queue.
8. **No preview:**
   - A song with no preview in the storefront shows "Playback unavailable" and is skipped cleanly.
9. **Search:**
   - Type, use the arrow keys and Enter.
   - Escape closes the box without clearing the text.
10. **Library:**
    - Like a song, create a playlist, add to it, rename it and delete it.
    - Reload and confirm the changes persist.
11. **Settings:**
    - Reduce motion switches to the 2D backdrop.
    - Run "Reset AURA", which clears everything.
12. **Legal pages:**
    - /about, /privacy and /terms load.
    - The contact address shows, if one is set.
13. **Offline:**
    - Load the app, go offline and reload.
    - The cached shell or `/offline` page appears, and no stale audio plays.
14. **Keyboard only:**
    - Tab through the navigation, the player and a track list. Focus is always visible.
    - Space plays and pauses (outside text inputs), and `?` opens the shortcuts.
15. **Screen reader** (VoiceOver or NVDA/TalkBack):
    - "Now playing …", "Paused" and "No preview available …" are announced.
    - Album and playlist cards read their names.

## B. Per platform

| # | Check | Chrome (desktop) | Firefox (desktop) | Safari (macOS) | Android Chrome | iPhone Safari | iPad / tablet |
|---|---|---|---|---|---|---|---|
| 1 | A1–A15 above | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |
| 2 | 3D city frame rate is smooth while scrolling the hero | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |
| 3 | Volume slider changes loudness | ☐ | ☐ | ☐ | ☐ | n/a: the iOS note should appear instead | ☐ |
| 4 | Hardware or lock-screen media controls (Media Session) show the title and artwork and work | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |
| 5 | Playback continues in the background or with the screen locked (where the OS allows) | — | — | — | ☐ | ☐ | ☐ |
| 6 | Install as PWA: the icon is the painted A-mark tile; it launches standalone with the correct name | ☐ | n/a | ☐ (Add to Dock) | ☐ (maskable icon not clipped) | ☐ (Add to Home Screen uses apple-touch-icon) | ☐ |
| 7 | Mini player, bottom nav and safe areas: nothing hidden by the notch or home indicator | — | — | — | ☐ | ☐ | ☐ |
| 8 | Rotate the device: the layout reflows and audio keeps playing | — | — | — | ☐ | ☐ | ☐ |
| 9 | Share the link (Messages, Slack): the OG image shows the wordmark and tagline | ☐ | | | | | |
| 10 | 200% zoom or a large text setting: no clipped controls | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |

Firefox notes: check the `backdrop-filter` glass and the WebGL city. Safari notes: check the first tap unlocking audio, `webkitbackdrop`, and the CSP for media from `*.apple.com`.

## Results log

| Date | Tester | Device / OS / browser | Result | Issues |
|---|---|---|---|---|
| | | | | |
