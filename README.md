# BRU: Open Roads
**Early access 0.7.0 | Bandar, Gadong and airport routes**

An original browser driving and transportation-business simulation inspired by everyday life in Brunei. Pilot build, not a replica of any existing game or real ride-hailing operator. Guest driving requires no paid service, external API or real-money purchase.

## Run
Requires Node 24+ and a WebGL2-capable browser.
```sh
npm ci
npm run dev
# production bundle
npm run build
npm run preview
# typecheck / simulation tests
npx tsc --noEmit
npm test
```

Drive with **WASD or arrow keys**, Space to brake, E to collect/deliver, P to open phone, C to toggle camera, M to open the map and G to toggle GPS assist with a job or destination. Touchscreen pedals and steering appear on mobile. Accept a job on the phone, follow the GPS route, slow/stop within the green marker, then collect and deliver. GPS assistance follows the road graph as an accessibility aid. Phone controls manage earnings, vehicle upgrades, fuel, repair, company name, weather/time and audio. Choose Continue Driving after refreshing to return to the last checkpoint.

## Geographic scope
The game uses a 27 December 2026 OpenStreetMap extract around central Bandar Seri Begawan with selected roads and buildings extending to Gadong and Brunei International Airport added on 28 December. The road geometry and building footprints are projected at 70% geographic distance; rendering includes 3,829 road segments, a navigable graph with 3,494 nodes and 3,781 edges, and 1,015 building footprints. Roads maintain their relative placement and names where present; fictional service locations are snapped to mutually routable nodes. Two complete river multipolygons provide further authentic shorelines. Separate Copernicus DEM samples add scenic relief, while road/river/building corridors remain flattened for arcade play. Landmark models include a detailed mosque exterior, lagoon reflection, Royal Regalia dome, and sculptural turquoise clock. Building heights, road widths, materials, foliage and landmark models are original stylisations. It is not a navigation product. OSM attribution and source database license are in [public/data/LICENSE.md](public/data/LICENSE.md).

## Architecture
* src/world.ts — data, spatial indexing, road matching, graph routing and building footprint tests.
* src/simulation.ts — serializable economy, vehicle state and arcade dynamics, missions, NPC schedule, dialogue and weather.
* src/navigation.ts and src/traffic.ts — turn guidance, assisted lane paths and traffic movement and contact.
* src/render.ts — Three.js world, vehicle and camera presentation; original tiled merged geometry, instancing, adaptive resolution and local traffic visuals.
* src/main.ts / style.css — HUD, minimap, input actions, phone, accessibility settings and feedback.
* src/save.ts — localStorage primary with IndexedDB fallback/backup.
* scripts/import-osm.py — deterministic XML→JSON data transform. Data is vendored; no live map queries during play.

## Known limitations
The two corridors beyond downtown include selected roads and nearby buildings. They omit side streets, some waterways, detailed elevations, grade separation and full district coverage. Water taxis are unavailable. GPS assist is graph following rather than physical self-driving. Simplified arcade vehicle movement, building and boundary collisions, not road-certified physics; player impacts use rectangular car footprints with simplified damage. Traffic lacks NPC-to-NPC collisions and signal simulation. NPC lives are lightweight time/location templates and text conversations, not a full individual agent simulation. No school/payer private data, no calendar-event simulation. No GLB import pipeline or licensed real business logos; geometry is original runtime-generated. Language settings cover essential UI phrases, not complete translations; NPC dialogue stays Bahasa Brunei. Night lighting/rain are stylised; no real-time flood simulation. Desktop/mobile browser performance varies and device-specific testing is needed.

## GitHub Pages
Intended repo: https://github.com/ridhwanahad/bru-open-roads
Intended site: https://ridhwanahad.github.io/bru-open-roads/
Do not claim these URLs are live until verified.

The Pages Actions workflow runs on pushes to main, including merges. It installs dependencies, checks types, tests and builds before publishing dist.

See [ROADMAP.md](ROADMAP.md), [CREDITS.md](CREDITS.md) and [LICENSE](LICENSE).

## Offline play and tests
A no-install single-file HTML can be prepared with `python scripts/make-offline.py` after building. Open it directly in a desktop WebGL2 browser. The single-file export embeds the derived OSM data and bundled game code; the included attribution link applies. For reproducible browser integration start `npm run preview -- --host 127.0.0.1 --port 4174`, then `node tests/playtest.cjs` (Linux headless Chromium; optional CHROMIUM_PATH and TEST_URL). See TEST_RESULTS.md for measured limitations.

### Mobile controls (v0.2.1)
Touch and drag the left joystick horizontally for proportional steering. Drag the right joystick up to move forward and down to reverse. Both self-center and can be held simultaneously. Release the throttle to slow; tap or hold the centre brake to stop. Desktop WASD and arrow keys remain available.

### Handling patch (v0.2.2)
Correct screen-relative steering for both keyboard and touch, camera aligned behind the car from the moment driving begins, filtered steering with reduced high-speed sensitivity, smooth throttle/brake/reverse transitions, corrected left-hand traffic offset and outgoing-road recovery. The introductory landmark view is a separate title-only camera.

### v0.3.0 · driver career
On first drive follow the objective prompts or select Skip. Open Telefon → Career for personal records, badges and Replay Tutorial. Accept any job to go straight to mission guidance. GPS assistance is optional. Stop by the green marker and press E or tap the action button at each end. Delivery pays BND and XP. Guests have access to all gameplay.

Rookie starts at 0 XP, Bronze 150, Silver 500, Gold 1200, Platinum 2500, Diamond 5000 and Elite 10000. Previous jobs count for 100 XP each. New records and bonus tracking begin with this version. Existing drivers with completed jobs can replay the tutorial from Career.

See [online setup and limitations](ONLINE.md). Accounts, cloud saves and ranked rides require a separate configured Supabase project.

[Gameplay screenshots, test results and limitations](docs/v0.3/README.md)

### Navigation
Tap the minimap or press M to pause and view the district. Escape or ✕ closes the map. Both views are north-up. Gold marks your car, mint marks the job route and destination, and an edge dot points toward a destination outside the minimap. The distance follows the current graph route, including the connection to its first node. River centerlines use the same approximate widths as the driving scene.

[Driving view](docs/v0.3/navigation.png) · [Mobile overview](docs/v0.3/atlas.png)

Run `node tests/map.cjs` against the production preview on port 4174 to exercise keyboard and touch map controls during a Waterfront delivery.

### First drive and customers
First-time guests see [Welcome to Bandar](docs/v0.3/welcome.png) before driving. Choose Start guided drive or Skip tutorial. Returning players can use Welcome guide on the title screen or Telefon → Career → Replay Tutorial in game.

[Job offers](docs/v0.3/customers.png) show each resident’s personality and request. Patient customers allow more time. Fussy, careful and nervous customers lower their rating after a collision. All services keep their quoted BND fare. Ratings affect five-star XP and records.

For a standalone guest copy, build and run `python3 scripts/make-offline.py /tmp/BRU.html`. Open the HTML in a WebGL2 browser. Local file saves are browser-dependent and separate from the hosted game. Test with `TEST_URL=file:///tmp/BRU.html node tests/welcome.cjs`.

### v0.4.0 · Meet the drivers

- Open **Telefon → Garaj** for a rotating view of your car. Choose a free paint finish or turn on the optional roof duck. Switch between purchased cars at any time. Upgrading from a pre-fleet save restores the active car and earlier tiers. Paint, duck, fuel and condition are shared across the garage.
- The City Hatch is nimble. The Sedan Touring favours smooth turns. The Cargo Utility carries strapped boxes. The new Cili GT costs BND 390 and launches fastest. Each has its own steering response, acceleration, horn and engine pitch.
- Look for the waving customer at pickup. Stop within the pickup zone before pressing **Hon** or **H**. Match the on-screen count before pressing Ambil to add BND 3 to the final payout. Extra beeps do not stack. Skip this challenge for the regular fare. Five successful greetings unlock Beep legend.
- Customers have portraits, greetings and trip banter. The updated scene adds building shade, twilight colours, palm fronds, tinted vehicle glass and brake lights. Navigation stays on the map.

[Gameplay captures and QA notes](docs/v0.4/README.md)

### v0.5.0 · Continue Driving

[Mobile screenshot of an interrupted delivery](docs/v0.5/continue.jpg)

- Local saves keep the wallet, XP, garage, vehicle position, direction, time, weather, sound and language together. The phone, job transitions, page hiding and a four-second timer trigger checkpoints. Only use one active tab per career.
- Continue restores the tutorial step, customer, fare, job timer, tips, impact status and GPS destination. Speed and assisted driving start off for safety. Tap GPS bantuan to resume assisted driving. Leave job abandons the unfinished fare after confirmation.
- Finish three jobs per UTC day to collect BND 10 once. The local challenge uses the device clock. It never contributes to ranked points.
- Older saves keep career progress. Before the first new checkpoint there is no previous location to recover. If the saved location or route references are invalid, the wallet and career can still load at the starting point.
- Use **Telefon → Career** to create a free driver account, save the private recovery code and enable automatic backups. Sign in with that code on another device to restore your career. Join ranked rides separately. [Read the recovery and privacy guide](ONLINE.md). The Pages build offers an optional session count, off until selected on each visit. Local builds are offline by default.

### v0.5.1 · Night driving

Lights fade on between 17:15 and 18:00 and fade out between 06:00 and 06:45. Use **Telefon → Tetapan → Waktu** to switch between Siang and Malam. The switch saves the new time. Rain turns on the headlights even during the day.

Your vehicle projects two moving headlight beams in both chase and cockpit view. Traffic uses illuminated lenses. A shared light map lights roads and verges without a separate light or shadow pass per lamp. Building windows use varied colours and occupancy. The original downtown lamp positions are decorative estimates checked against mapped road widths, building footprints and water.

[Mobile gameplay](docs/v0.5.1/mobile-night.png) · [Chase camera](docs/v0.5.1/night.jpg) · [Cockpit](docs/v0.5.1/cockpit.jpg) · [Shops](docs/v0.5.1/shops.jpg) · [Lagoon](docs/v0.5.1/lagoon.jpg)

### v0.6.0 · Roadside rescue and GPS

- Open the map and pick any of the five stops in free roam. Turn directions and distances appear on the HUD. GPS assistance follows the left side of the road where possible, slows into bends and stops at the destination. Manual controls cancel assistance. Accepting a job replaces the free-roam destination.
- Steer back promptly if the grass warning appears. You get 1.6 seconds just beyond the shoulder. Driving deep into the grass gets you stuck immediately. Tap **Call tow truck** to return to a safe road for BND 5.
- Entering open water sinks the car and removes 35 condition points. **TENGGELAM!** means “Sunk!” Water recovery costs BND 15. Mapped road crossings stay passable.
- A traffic impact costs 4–35 condition points depending on closing speed. At 20% or below you must repair before driving again. Full repair costs BND 0.40 per missing point, rounded up to a whole BND. Tow fees stop at your available balance. If you break down and cannot afford a full repair, a free emergency patch restores 35% condition.
- Refreshing keeps the incident. A tow preserves the job and recalculates GPS. Damage or a tow forfeits clean-driving credit. A roadside emergency ends the current ranked attempt.

Dispatch uses a short timed screen. There is no animated tow vehicle. Off-road detection estimates the shoulder from mapped road widths. Some river edges use approximate channel widths. GPS assistance can still hesitate in traffic or at complex junctions.

[GPS](docs/v0.6/navigation-turn.png) · [Grass tow](docs/v0.6/grass.png) · [Water recovery](docs/v0.6/sunk.png) · [Repair](docs/v0.6/breakdown.png)

Run `node tests/roadside.cjs` against the production preview on port 4174 for the mobile Chromium scenario. This uses a disposable guest save with known starting positions, keyboard acceleration and touch interactions. The simulation suite covers all 20 ordered stop pairs, collision damage, bridge crossings and low-balance recovery.

### v0.7.0 · Incoming bookings

After completing or skipping the guide, drive freely for eight seconds to get the first booking. Ride, food, express document and parcel requests rotate. Tap **Terima** (Y) for a pickup route or **Tolak** (N) to decline. GPS assistance stays optional. The 15-second timer pauses in the phone, on the map and while the page is hidden. A declined or missed offer costs no cash, rating or XP. Requests wait 30 seconds after an offer closes or a job ends. No interruptions during jobs, recovery or the tutorial.

**Telefon → Job → Tempahan masuk** switches requests on or off. Offline drivers can still select phone jobs. The choice and accepted jobs survive a reload. Unanswered popups expire on reload. These are simulated in-game requests and use no external notification service. The two short tones and optional 45 ms vibration respect mute. Browser support for vibration varies.

Customer stars are fictional profile details. Distance follows the pickup-to-drop-off route, with an estimate at 30 km/h excluding travel to pickup. Regular jobs pay a 20% premium from 07:00 to 09:00 and 17:00 to 19:00 in game time, plus 15% in rain. Premiums add together before rounding to whole BND. The offer holds its price through acceptance and delivery. Ranked runs keep their original fare.

Run `node tests/bookings.cjs` with the preview on port 4174. The test uses touch-enabled Chromium to check card placement, declining, offline persistence, manual jobs, accepting, GPS and pickup. Repeat with `BOOKING_LANDSCAPE=1` to check timeout, a rainy food request, short landscape screens and keyboard acceptance.

[Ride request](docs/v0.7/booking-ride.png) · [Rainy food booking](docs/v0.7/booking-food.png) · [Small screen](docs/v0.7/booking-small.png) · [Offline mode](docs/v0.7/booking-offline.png)

### Brunei International Airport and Pasar Gadong

Open **Telefon → Job** and tap **Airport** or **Pasar Gadong** to scroll directly to the relevant passenger offer. Tap **Terima**, follow the green line to the waving customer, stop and tap **Ambil**. Then take them to their downtown destination and tap **Hantar**. A driver can also choose either stop on the free-roam map. The expanded map switches between a close view and the entire road network. The new corridors have longer travel times, fares and customer patience allowances.

The game uses the public terminal approach and a road beside the market. Kerbside pickup locations are simulated. The terminal and market facades are original interpretations on mapped footprints. They do not show real pickup rules. This update adds no airport security areas or runway gameplay.

Tests cover all 42 ordered stop pairs. The two passenger simulations drive both legs, reload at pickup and verify one payout. Run `node tests/pickups.cjs` against the preview to check the touchscreen flow with parked positions supplied in a disposable save.

[Airport passenger](docs/v0.7/airport.png) · [Pasar Gadong passenger](docs/v0.7/pasar.png) · [Regional GPS](docs/v0.7/regional-map.png)
