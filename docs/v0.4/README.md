# BRU 0.4 · Gameplay and QA

![First drive](welcome.png)
![Customer portraits](friends.png)
![Pickup challenge](hon.png)
![Garage](garage.png)
![Cargo Utility](pickup.png)
![Cili GT with optional duck](sport.png)
![Cili GT on the road](drive-gt.png)
![Delivery and customer feedback](desktop-delivered.png)

The garage test seeds an isolated browser profile with BND 1,000 to exercise purchases. New guests still begin with BND 100. Images are Chromium gameplay captures.

## Reproduce

Use Node 24, install with `npm ci`, then run `npx tsc --noEmit`, `npm test`, and `npm run build`. Serve dist on port 3000, then run the scripts below from the repository root.

```sh
export TEST_URL=http://127.0.0.1:3000/
node tests/fleet.cjs
node tests/playtest.cjs
node tests/mobile-stick.cjs
node tests/welcome.cjs
```

## Scope

The art is procedural and stylised. Glass highlights approximate sky reflections. Building shadows use a fixed light direction with time-dependent opacity. Traffic remains decorative. Clothing, portraits and dialogue are fictional. The driver can change vehicles while paused, and fuel and condition carry over. NPCs wave at stops but do not physically board the car. The map extent and attribution are unchanged. This release adds no online account, global scoreboard or backend. Automated mobile checks use emulated viewports and software WebGL. Physical-phone performance and Safari still require device testing.

## Results

TypeScript, production build and 18 Node tests passed. Chromium completed a BND 14 Waterfront trip, reached Bronze at 175 XP, recovered the saved balance after reload, and completed the fleet selection, paint and roof duck persistence checks. The mobile welcome and guest flow also passed using the single-file offline build.

The first fixed-delay dual-stick test missed the expected turn under concurrent software rendering. The rerun waited for motion before checking steering signs. Right changed heading from 2.284 to 2.119 radians, left from 2.284 to 2.410. Both inputs centred after release and reverse reached negative speed. This checks direction, not response latency. Software-rendered samples were under 6 FPS and do not establish hardware performance. Vite warns that the main JS bundle exceeds 500 kB.
