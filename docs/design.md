# Game and art direction

## The drive

Leave a lit harbour, follow a straight through open farmland, then cut through a forest to a lakeside hairpin. On the way back, recognise the junction by the red boathouse and see your own tracks in the snow. The player chooses the route, pace and reason to drive.

Aim for an hour of exploration without obvious repetition. Start with a coherent authored region. Test seeded extensions into the wilderness once the core roads feel good. A convincing sense of distance matters more than a particular map size.

| Region | Driving character and landmarks |
| --- | --- |
| Coast | Fishing villages, islands, piers, bridges and sea roads |
| Lakes | Shoreline curves, cabins, saunas and frozen bays |
| Northern forest | Long straights, dense spruce and isolated clearings |
| Mountains | Switchbacks, tunnels, river crossings and rocky passes |
| Farmland | Broad sightlines, barns, fields and fast sweeping bends |
| Town | Junctions, apartments, petrol stations and local traffic |
| Industry | Warehouses, rail sidings and open yards for drifting |

## Handling and atmosphere

The proposed middle ground is accessible handling with believable momentum and weight transfer. A player should be able to hold a clean line with stability assistance, or initiate, sustain and recover a slide with it reduced. Tune both on the same road. Make asphalt, packed snow, loose shoulders and ice feel distinct.

Give fictional cars different wheelbases, grip and power delivery. Start customisation with paint colours. Traffic follows lanes and gives the world life without forcing a race. Keep the view clear enough to read the next bend at speed.

Use paired tracks from the wheels, powder responding to slip and acceleration, exhaust in cold air, falling snow, headlights and surface-dependent tyre sounds. Preserve recent tracks within a bounded local cache. Test how long they need to last for a return trip to feel convincing.

## Designer proposals

Show the game mid-drive. Keep the camera high above the car, with a readable roof silhouette, room to see the next turn, traffic for scale, tyre tracks, snow spray and a small speed display. Compare art direction at a playable zoom. These are screenshot mockups in the planning conversation. See the [roadmap](roadmap.md) for the selected combination.

| Name | Role | Direction | In-game view |
| --- | --- | --- | --- |
| Saga | Art Director | Silver Crossing | A red estate on a monochrome photographic ice road. Red marker poles trace the route through windblown snow. |
| Liv | Visual Designer | Tramline | A yellow hatchback slides across an inked city junction. Bold contours separate traffic and tram rails from the snow. |
| Eira | World Designer | Night Shift | A mint coupe threads through a pixel-art mill district. Orange windows and cool loading bays light the route. |

## Art proposals

The three concept images are in the planning conversation. They illustrate mood and composition. Their perspective, road geometry and vehicle scale have yet to be validated for play.

| Option | Visual recipe | What to test |
| --- | --- | --- |
| A · Baltic Blue Hour | Detailed miniature fishing village, petrol-blue water, periwinkle snow, amber windows and icy reflections | Road readability in shadow and headlight contrast |
| B · Birch & Ember | Scandinavian poster illustration, peach sun, vermilion cabins, cream snow and long indigo shadows | Consistency across repeated scenery and busy towns |
| C · Arctic Silver | Fine retro detail, silver spruce, dark river, stone bridge, yellow markers and muted daylight | Separation of vehicles, ruts and scenery |
| D · Hybrid, recommended | A's detailed rendering throughout, B's afternoon palette and C's rugged landscape | Match scale and materials between regions. Start with one baked lighting condition |

For a fair comparison, show the same orange coupe, bend, viewport and zoom in each finalist. Judge at gameplay size. Lock the camera, pixels per metre, light direction and palette before generating a large library.

### Camera options

- **A — Vertical overhead.** A single rotating car sprite works well. Roofs dominate the scene.
- **B — Slightly angled, fixed orientation.** Recommended for visible façades and miniature depth. Test directional car sprites, foreground occlusion and their memory cost.
- **C — Car facing up.** Rotate the world with the vehicle. Check readability, texture shimmer and whether baked perspective survives rotation.

## Repeatable art production

1. Sketch road curves, intersections, water boundaries and building footprints. Export a guide at the chosen scale.
2. Generate a neighbourhood or forest cluster against the guide using the approved references. Keep moving objects and temporary tracks out of baked scenery.
3. Check road continuity, scale, lighting and seams. Separate foreground objects that can cover a car. Trace simple collision shapes and mark surface types.
4. Compile the artwork into compressed chunks and reusable sprite sheets. Test both directions of travel, including edges between chunks.
5. For each car, supply a transparent body or directional set, paint mask, shadow and configuration for size, wheel positions and handling. Check rotation and colour changes in motion.

Keep approved prompt templates and references alongside the asset workflow. Record provenance before shipping. See [engineering](engineering.md) for asset and distribution constraints.
