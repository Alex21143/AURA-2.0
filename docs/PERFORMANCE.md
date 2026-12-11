# Performance (2026-12-11)

## What was making AURA feel like 30 FPS
The 3D world renders on demand, and its scheduler deliberately capped it:

- 60 FPS only while the camera was travelling,
- **30 FPS while music played**,
- **12 FPS when idle**,
- 4 FPS when a page fully covered it.

The quality monitor (drei `PerformanceMonitor`) then saw those capped frame rates as "slow", so it kept lowering the canvas resolution (DPR) to its minimum. The world was both choppy and softer than it needed to be.

## What changed (`components/world/LofiWorld.tsx` → `Ticker`)
| Situation | Before | After |
|---|---|---|
| Home page, music playing | 30 FPS | **display refresh rate** (60 / 90 / 120 / 144 Hz) |
| Home page, idle | 12 FPS | display refresh rate (30 after a full minute with no input and nothing playing) |
| Camera travelling | 60 FPS | display refresh rate |
| Content page over a dimmed world (Settings, Library, Search…) | 12 / 30 FPS | 30 FPS (keeps the main thread free for the page) |
| World fully covered / background tab | 4 / 0 FPS | 4 / 0 FPS |

- **Adaptive quality.** On weaker hardware, resolution drops first (DPR 1.5 → 0.75 in steps). Only if frames still miss their deadline at the lowest DPR for 3 seconds does a cap apply: display rate → 60 → 30. It lifts again after 6 seconds of headroom, so 90 FPS is never forced on hardware that can't sustain it.
- **Settings → Smoothness:** Auto (default), 60 FPS, or 30 FPS (battery saver).
- **Live numbers:** open the browser console on any page and type `__auraFrames` to see frames actually rendered in the last second, frame-time p50/p95, the detected refresh rate, the current cap and DPR.

Other changes: the browser copy of the music library is half the size (73 KB → 46 KB). Audio is streamed, never bundled, and the service worker never touches it, so range requests and seeking work.

## Measurements: what they can and can't tell you
Measured in this build environment: a 2-core container with **no GPU**, where headless Chromium draws WebGL in software (SwiftShader). The same script (`perf/measure.mjs`) ran against the previous build (`610f48f`) and this one, counting frames in which the page actually issued WebGL draw calls.

**800×500 (desktop layout):**
| Scenario | Before: FPS (p50 frame interval) | After: FPS (p50) |
|---|---:|---:|
| Home, nothing playing, mouse moving | 12.5 (83 ms) | 21 (50 ms) |
| Home, music playing | 19.9 (50 ms) | 19.6 (50 ms) |
| Scrolling the journey | 21 (50 ms) | 21.5 (50 ms) |

**1440×900:** both builds are limited by the software renderer, at about 8–12 FPS in every scenario with one CPU core saturated, so there is no meaningful difference.

- **Idle:** the measured 12.5 → 21 FPS is the 12 FPS idle cap being removed. In this sandbox 21 FPS is the renderer's own limit, not a cap.
- **Music playing:** the old 30 FPS cap can't be observed here, because software rendering can't even reach 30. On a real GPU, the before build stops at exactly 30 while music plays, and the new one follows your display.
- **Not measured:** your desktop's actual FPS on a 60/90/120 Hz display, GPU usage, and tablet or phone hardware. These need a real device. Open AURA and check `__auraFrames` in the console, or use Chrome DevTools → Performance → "Frames".
- **Other numbers here:** load to first canvas was 1.3–2.0 s, first contentful paint about 300 ms. JS heap was 22–31 MB idle and up to 54 MB while playing (the library shelves and audio analysis). The P3 test checks that repeated journeys don't make memory grow without bound.
