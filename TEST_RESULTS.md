# Release candidate QA — v0.1.0 (27 December 2026)

## Automated checks
- Production build completed successfully; TypeScript typechecking completed with no errors.
- Five Node simulation tests passed: all service endpoints mutually routable using directed graph; all four services accept/collect/deliver/reward once; manual movement and fuel use; economy affordability/service; assisted complete pickup/drop.
- Actual Chromium software-WebGL integration: load production bundle; enter desktop game; accept BRU Ride; collect; travel via GPS; drop off at Waterfront; BND 100 → 113 and one completed job; reload and recover progress; manual keyboard movement; mobile viewport 390×844, on-screen accelerator held and vehicle position changes; phone opens with four jobs. No captured JavaScript errors. Desktop and mobile screenshots are actual captured frames. A subsequent presentation-only fix keeps pedestrian proxies out of roadways and makes GPS geometry depth-tested.

## Performance
Bundle ~1.1 MB uncompressed, including ~380 KB geographic database; JS ~632 KB (~163 KB gzip) plus CSS. No map assets streamed from external servers during gameplay. Tile culling/instancing reduced initial visible triangles from ~491,400 pre-optimisation to about 66k–96k in integration tests (roughly 80–86% reduction depending on view); at Waterfront ~40k. Software SwiftShader test environment was very slow at initialization and during the mission (~1.5–3.4 FPS samples), later 18.2 FPS desktop keyboard and 13.1 FPS mobile viewport samples. These are software-rendered samples, not physical GPU or device performance guarantees. Automatic resolution reduction helps; further optimization and actual iPhone/Safari testing are recommended before broader promotion.

## Known limitations
See README and ROADMAP. The browser workflow was tested on headless Chromium with a mobile-sized/touch-enabled viewport, not physical iPhone. GPS assisted movement is an arcade accessibility feature. Physical vehicle-to-vehicle collisions, full NPC travel, district streaming, public deployment and production URL verification are not yet complete. Actual in-road pedestrian geometry was corrected after the mission test; no change to mission/economy/navigation rules.

Raw integration results: tests/playtest-results.json.

## Final offline smoke
Final rendered presentation after the pedestrian/GPS fixes was opened directly from the bundled standalone HTML in Chromium; title and driving scene loaded, game started, 2,986 roads and 726 footprints were recognized, no captured JS errors. Sample: 9.9 FPS software renderer; screenshot final-offline-drive.png.
