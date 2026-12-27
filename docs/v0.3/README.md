# v0.3.0 gameplay captures

Chromium with SwiftShader running the production bundle. Mobile uses a 390 × 844 touch viewport. Regenerate from the repository root with the preview running on port 4174.

```sh
npm ci
npx tsc --noEmit
npm test
npm run build
npx vite preview --host 127.0.0.1 --port 4174
# In a second terminal
node tests/playtest.cjs
node tests/tutorial.cjs
TEST_URL=http://127.0.0.1:4174/ node tests/mobile-stick.cjs
```

![Welcome prompts](desktop-drive.png)
![Simultaneous steering and throttle](mobile-dual-stick.png)
![Ride to Waterfront with GPS enabled](desktop-job.png)
![BND 14 payout and 175 XP](desktop-delivered.png)
![Career and first badge](career.png)

## Limitations

- Software rendering is slow and variable. No physical Android or iOS benchmarks, Safari checks or comparative frame-rate claims. Adaptive resolution sacrifices sharpness and reflection detail. Vite warns about the 661 kB JavaScript chunk.
- Corner probes supplement manual building collisions. Traffic remains decorative. GPS follows graph edges and bypasses manual collision checks. Camera avoidance checks the chase endpoint and can still clip. Signs use OSM names with approximate placement. Clock detail and shopfronts are stylised. No field survey or new map coverage.
- The guide is bilingual and skippable. Accepting a job advances to contextual guidance. Replay during an active job retains mission state. In-progress trips and individual tutorial steps do not persist through reload.
- Existing jobs receive base XP. Streaks, service bonuses, records and five-star counts begin on upgrade. Local data can be edited by players. No authenticated or competitive online mode.

## Results

Passed npm ci, typecheck, production build and 12 Node tests (also enumerated with --test-isolation=none). Tests include 70 simulated jobs through Elite using direct stop placement, all four services, duplicate payout prevention, legacy migration, badge thresholds, corner impact, routing, water boundaries, manual movement, steering and economy.

All three browser scripts passed. Desktop Ride went from BND 100 to 114 via pickup, GPS and delivery. Career showed Bronze with 175 XP. Replay and Skip worked. After invalid JSON replaced the primary save, reload recovered one job and BND 114 from IndexedDB. Separate keyboard checks exercised all five prompts, acceptance and Skip persistence. Mobile checks covered four offers, held pointer driving and real Chromium touch events for simultaneous left/forward and right/forward, release and reverse. Software-rendered touch samples during right, reverse and left were approximately 1.9, 2.5 and 19.7 FPS respectively. These are isolated observations under variable host load.
