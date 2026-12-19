# Ultramarine Kittiwake

A top-down winter driving game for the browser. Take a long coastal road, turn inland through the spruce forest, or spend an evening learning to drift around a frozen lake. Driving is the point. Racing and progression are optional ideas.

## Lake Run

Open [index.html](index.html) directly in a modern browser. No installation or server is required. Keep the assets folder and game.js beside the page.

Use **WASD** or **arrow keys** to drive. Down brakes and then reverses. Start in **Drift**. Accelerate to about 30 km/h and steer into a bend. Ease off the steering to straighten up. Hold **Space** for a bigger slide. Press **M** for Grip, where sliding is available on demand with **Space**. Press **R** to restart. Touch controls appear on small screens and touch devices.

The first handling prototype uses plain JavaScript and Canvas 2D with a fixed 60 Hz simulation. Try both modes on the same bend. The road is bounded by snowbanks. Traffic, open lake driving, audio and deployment are future work.

### Artwork

The lake background combines four overlapping detail tiles generated from the original lake artwork, baked into one 2234 × 2234 texture. The orange coupe uses Erik's approved overhead sprite. Both are packaged as WebP files.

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
