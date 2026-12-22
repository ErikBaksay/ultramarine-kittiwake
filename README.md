# Ultramarine Kittiwake

A top-down winter driving game for the browser. Take a long coastal road, turn inland through the spruce forest, or spend an evening learning to drift along the fjord. Driving is the point. Racing and progression are optional ideas.

## Nordvik

Open [index.html](index.html) directly in a modern browser. Keep the JavaScript files and assets folder beside the page. No installation or server is required.

- Drive with **WASD** or the **arrow keys**. Down brakes and then reverses.
- Hold **Space** while steering at speed to slide. Release to recover. Ease off the throttle on loose snow and brake before tight turns.
- On a phone, drag across **Steer** for fine control. Hold **Gas** and slide your thumb up to **Slide** to drift under power. Move back down to regain grip. Hold **Brake** to stop and reverse.
- Press **M** or tap **Map** to pause and see your heading. Pick a road to travel there and return to free driving. **R** or **Reset** returns to the south shore.
- Press **T** or choose **Map → Coast sprint** for a timed run. The clock starts on pedal input. Follow the turquoise line through 14 gates. **Reset** retries the run. **T** or **Map → End sprint** resumes free driving.
- Your best splits are saved in this browser when local storage is available. Runs up to two minutes also save a ghost to race against.
- Tap the speaker to enable engine and tyre sounds.
- Press **B** or tap **Bounds** to toggle red driving boundaries in both views.
- Follow the coast east to the harbour, climb the northeastern switchbacks or cross the western suspension bridge.

This finite region uses Canvas 2D with a fixed 60 Hz simulation. Snowy shoulders progressively reduce grip, while bridges have firmer edges. Traffic is visual and can pass through the player.

### Artwork

The Nordic coast was generated for this project using the approved winter artwork as a style reference. Overlapping detail passes were aligned and blended offline into 64 × 40 tiles. Each contains 192 × 192 pixels and a two-pixel border on every side. Nearby WebP tiles load over a lower-resolution overview. The orange coupe uses Erik's approved overhead sprite. Both are packaged as WebP files.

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
