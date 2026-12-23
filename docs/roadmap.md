# Roadmap and decisions

**2026-12-23 · New menus and Erik's logo.** Erik's kittiwake icon replaces the drawn bird on the title and also heads the menu and the first-start card. It is always shown whole as a rounded tile. Every menu now shares one style, `.sheet` in `style.css`: a frosted, see-through light sheet with thin outlines and light gray controls. Erik asked for gray instead of blue, outlined shapes and some transparency. Color belongs to the scene, the cars, paint and medals. On a phone the menu rises from the bottom edge, and keyboard hints are hidden.

**2026-12-23 · Three cars and deeper slides.** Erik dropped the original coupe, so the Fjord estate is the free starter and Volt and Aura cost 600 and 800 kr. Saves with the coupe move to the estate, and anyone who had bought the estate gets 300 kr back. Medal times are kept. A held slide now settles at about 57 to 63 degrees, up from about 24 in the estate, and stops short of a spin. On touch a hard pull at speed holds the slide until the car travels the way of the pull. This replaces the coupe in the entries below.

**2026-12-23 · No driving help.** Erik found the steering help weird, so road following is gone, with its setting, tip and first-start choice. Keyboards and gamepads control the car directly. On touch, holding drives and the car turns towards the pull, `follow` in `handling.js`. It eases off for sharp turns, swings the tail when pulled hard at speed and turns round on the spot when pulled back. It never steers by itself. Harbour loop bronze is now 37 s so that one thumb can earn it. This replaces the road following in the entries below.

**2026-12-23 · More cars.** Erik generated a fastback, an estate and a saloon as original designs loosely inspired by favourite cars. They share the coupe's easy handling with small factors for pull, drag, grip and slide in `handling.js`. The estate halves parcel damage. Volt and Aura are electric, with a hum and no gears. Prices are 300, 600 and 800 kr. Medal times stay set for the coupe, so later cars make gold a little easier. Traffic uses all four bodies.

**2026-12-23 · One-thumb driving.** Erik found the phone pedals unusable and asked for driving a child could manage. Touch now needs one thumb: hold to go, let go to stop, drag to choose a road. `helper.js` steers along the road graph, limits speed before bends, shares the road with traffic and turns round on the spot. It works through the same physics as before, except for that turn. Touch cruises at up to 68 km/h outside timed runs. Keyboards and gamepads get the help by default and can switch it off. Parcel limits are about a quarter longer. Phones show a slightly wider view.

**2026-12-23 · Car scale and test drives.** Cars are drawn at 60% of their former size, so an estate is about 60% as long as a cabin and takes up about half a lane. The camera sits 40% closer to keep them easy to see. Collisions, lights, snow and tyre marks follow the new size, while speeds, handling, road limits and medal times are unchanged. This replaces the car scale and zoom in the Nordvik entry below. In the garage a tap only previews, and buying has its own button. Any look can be driven for 30 seconds. Nothing is earned or lost, and a parcel in progress waits.

**2026-12-23 · Options a new player can find.** The first start shows one short card with light, driving and graphics, defaults already chosen. Each setting says what its current choice does. While driving, seven tips appear one at a time, each once, each with a button that does the thing, and only if the player has not found it already. The clock is a button that changes the light. Graphics can be Automatic, Sharpest or Smoothest; only Automatic adjusts itself. Touch players are not offered Full control because touch always drives the easy way.

**2026-12-23 · Missing lanes and polish.** Ten painted lanes joined the road data, including the second summit carriageway, the headland loop and the lanes south of the harbour. They are appended because timed runs refer to roads by position. Limits stop at house fronts but never cut into the painted road. Parcels gain 2.5 seconds for each hairpin on the route. Gamepads can move, zoom and leave photo mode. Phones in portrait render at the same sharpness as in landscape.

**2026-12-22 · Road limits.** Driving limits now follow the painted roads, with a separate distance for each side. Snow and the soft bank begin at the painted edge. Limits leave a narrow snowy verge, open up at junctions and tighten beside houses, trees, rocks and water. The sea road under the North Shore cliffs and the harbour breakwater can be driven to their ends. Routes prefer wider roads. Parcels gained three seconds because lanes no longer have wide verges. Timed runs keep their gate counts, medals and saved times.

**2026-12-22 · Version 1.** Free driving stays the default and every goal is optional. The painted golden-hour art is the brightest state. Dusk, night and dawn multiply it down, then add baked window light, headlights, aurora and weather. The Coast sprint became one of five timed runs and keeps its saved times. Reset now returns the car to the nearest road. Traffic is solid, keeps to two-lane roads and yields after a stand-off. Handling values are unchanged. Medal times, parcel limits and prices come from a scripted driver and await Erik's judgement, as do the sound mix and phone controls on real hardware.

**2026-12-22 · Nordvik driving pass.** Free driving remains the default. The optional Coast sprint uses the South Shore for repeated handling runs, with local splits and a best-run ghost. The fixed north-up camera now eases ahead at speed. Check steering, recovery and two-thumb controls on a physical phone before tuning further.

**2026-12-20 · Nordvik.** Keep the [approved fjord overview](references/nordvik.png) as the layout reference. Stream 64 × 40 gameplay tiles, half the width and height of the 32 × 20 proposal, at unchanged camera zoom and car scale. The 192-pixel tile interior spans about 191 canvas pixels at 1600 × 900. The painted roads set the layout. Driving corridors are traced against the gameplay tiles. Their widths include flat snowy verges where the artwork leaves room, with tighter limits on bridge decks, by buildings and at cliff edges.

**2026-12-19 · First connected region.** River Valley replaces the test loop. Grip is the sole handling model, with a slide assist on Space. The new region brings forward parts of stages 3–5. Validate junctions, drift recovery and tile performance before further expansion.

**2026-12-19 · Art direction.** Combine Silver Crossing's lake texture and readable car silhouette with Birch & Ember's warm afternoon light and Arctic Silver's detailed snowy roads. Use the approved orange coupe as the overhead vehicle reference. The first prototype uses a fixed north-up camera, one rotating sprite and an illustrated lakeside road.

## Open decisions

| Choice | Options | Proposed starting point |
| --- | --- | --- |
| [Camera](design.md#camera-options) | A vertical, B slightly angled, C rotating | Test the fixed overhead car against the slightly angled scenery first |

Also open are the baseline devices, browser and input support, benchmark thresholds and practical extent of procedural terrain. The [technology and budgets](engineering.md) are starting hypotheses.

## Milestones

| Stage | Outcome | Ready to move on when |
| --- | --- | --- |
| 0 · Foundation | Working brief, team roles, art direction and budgets | Creative choices and first test conditions are agreed |
| 1 · Driving | One car on a short test road with camera and controls | Erik can cruise, initiate a slide and recover predictably |
| 2 · Visual benchmark | One kilometre of finished scenery | The route matches the approved look, reads at speed and meets baseline performance |
| 3 · Winter | Surface grip, tracks, powder, lights, exhaust and sound | Transitions feel distinct and repeated laps keep memory bounded |
| 4 · World tools | Streaming, procedural connections and reusable content tools | New chunks join cleanly and load at speed within budget |
| 5 · Exploration | Coast, town, forest, lake, open roads and traffic | A connected trip offers real route choices and reliable traffic |
| 6 · Garage | Multiple fictional cars, paint and handling options | Cars feel different and preferences survive a reload |
| 7 · Release | Menus, persistence, performance checks and Pages deployment | A clean browser can load and play the published build after rights review |

Prioritise the first enjoyable kilometre before expanding the map. Add tools once the manual workflow is understood.
