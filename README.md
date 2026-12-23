# Ultramarine Kittiwake

A top-down winter driving game for the browser. Take a long coastal road, turn inland through the spruce forest, or spend an evening learning to drift along the fjord. Driving is the point. Everything else is there when you want it.

## Play Nordvik

Open [index.html](index.html) directly in a modern browser. Keep the script, style and assets files beside the page. No installation is required.

Flatpak and Snap browsers usually cannot read the neighbouring files when a page is opened directly. For those, run `python3 -m http.server 8090 --bind 127.0.0.1` in this folder and open [localhost:8090](http://localhost:8090/).

- **Free drive.** Explore over seventy connected roads while the evening passes from golden hour to a night of northern lights and back.
- **Deliver parcels.** Follow the gold arrows and stop in the ring. Arrive on time with the parcel intact to build a streak.
- **Timed runs.** Five routes with gates, splits, a best-run ghost and three medals each. The clock starts when you set off.
- **Slides and close passes.** Chain them for a growing multiplier. A hard knock loses the chain.
- **Lanterns.** Thirty wait beside the smaller roads. Light them all for the Aurora paint.
- **Garage.** Spend kroner on three more cars, paint and roof options. Tap anything to see it on the car, and take any look for a 30 second test drive before buying. Each car drives a little differently. Progress is saved in this browser when local storage is available.

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Drive, brake and reverse | WASD or arrows | Triggers and left stick |
| Slide | Hold Space and steer | A or right bumper |
| Back on the road, or retry a timed run | R | Y |
| Take or hand back a parcel | P | X |
| Map and quick travel | M | View |
| Menu | Esc | Menu |
| Timed runs, garage | T, G | |
| Photo mode | C | |
| Move, zoom and leave photo mode | WASD, Q and E, Esc | Left stick, triggers, B |
| Light, horn, driving limits | N, H, B | Tap the clock for light |

On a phone, hold one thumb anywhere to drive and let go to stop. The car follows the road, slows for bends, slides and passes other cars by itself. Drag towards a side road to take it, or pull back to turn round. Parcels and timed runs follow their own route.

**Driving help** gives keyboards and gamepads the same road following while you are not steering. Choose Full control in Settings to drive everything yourself.

The first start asks for light, driving and graphics, with sensible choices already made. A few short tips then point out the rest while you drive. Everything can be changed later under Menu, Settings.

The finite region uses Canvas 2D with a fixed 60 Hz simulation. Snowy shoulders progressively reduce grip, while bridges have firmer edges. All sound and music is synthesised in the browser.

### Artwork

The Nordic coast was generated for this project using the approved winter artwork as a style reference. Overlapping detail passes were aligned and blended offline into 64 × 40 tiles. Each contains 192 × 192 pixels and a two-pixel border on every side. Nearby WebP tiles load over a lower-resolution overview. The orange coupe uses Erik's approved overhead sprite. Both are packaged as WebP files.

The Fjord, Volt and Aura are original designs generated for this project. [tools/cut-cars.py](tools/cut-cars.py) cuts them and their paint masks out of the [car sheet](docs/references/cars.webp).

Window light, the water mask and the coupe's paint mask are derived from that artwork by [tools/bake-atmosphere.py](tools/bake-atmosphere.py). Run it again after changing terrain tiles or roads, then update the tile list in `atmosphere.js` if it reports a different set.

The browser and home screen icons in `assets/` are plain reductions of Erik's [kittiwake icon](docs/references/icon.webp), which is stored losslessly at full size.

### Checks

`node tests/drive.js` drives every road and timed run, delivers parcels with and without traffic, repeats them with a single resting thumb, and confirms that all addresses and lanterns can be reached.

| Document | What to find there |
| --- | --- |
| [Game and art direction](docs/design.md) | Driving feel, world, visual proposals and asset production |
| [Engineering](docs/engineering.md) | Browser stack, world streaming, performance budgets and delivery |
| [Roadmap and decisions](docs/roadmap.md) | Open choices, milestones and evidence needed to move forward |
| [Working agreement](AGENTS.md) | Session defaults and repository conventions |
| [Team and model playbook](docs/workflow.md) | Specialist assignments, model selection, handoffs and cost checks |

## Priorities

- Give the player freedom to cruise or slide through a varied, connected Nordic landscape.
- Put detail into pre-rendered artwork so modest hardware has little work to do each frame.
- Make adding a car or neighbourhood a repeatable content task.
- Ship an original portfolio game as a static site on GitHub Pages through GitHub Actions, with no paid runtime services.

## GitHub Pages

Select **GitHub Actions** as the source in [Pages settings](https://github.com/ErikBaksay/ultramarine-kittiwake/settings/pages). Updates to `main` trigger the [deployment workflow](https://github.com/ErikBaksay/ultramarine-kittiwake/actions/workflows/pages.yml). After the first successful run, [play Nordvik](https://erikbaksay.github.io/ultramarine-kittiwake/).
