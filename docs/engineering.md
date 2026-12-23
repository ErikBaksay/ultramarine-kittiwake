# Engineering

## Version 1 as built

Plain scripts share one page and load in the order listed in `index.html`. Canvas 2D is used because it can draw artwork opened straight from disk, where WebGL cannot read textures.

| File | Responsibility |
| --- | --- |
| `game.js` | Loop, modes, input, terrain streaming, drawing order and readouts |
| `atmosphere.js` | Time of day, light map, window glow, water, aurora, snow and birds |
| `region.js`, `roads.js`, `navigator.js` | [Road data](#road-data), driving limits and shortest routes |
| `handling.js`, `helper.js`, `controls.js` | Car catalogue and physics, driving help and touch input |
| `traffic.js`, `activities.js`, `trials.js` | Other drivers, parcels, slides, lanterns and timed runs |
| `garage.js`, `interface.js`, `audio.js`, `profile.js` | Paint, menus, synthesised sound and saved progress |

Each night frame draws terrain and cars, multiplies a 30% scale light map over them, then adds glow. Resolution and flake count step down if frames run long, and step back if that gained nothing. On an AMD Radeon RX Vega in headless Chromium at 1600 × 900, the town at night held 61 fps with a 95th percentile frame of 17.3 ms. Low-end hardware is unmeasured.

### Road data

Each `region.js` point holds the painted centre, half the painted width, and the distance from the centre to the driving limit on the left and right, seen in the direction the road is listed. An optional last value marks bare bridge and quay surfaces. Units are pixels of the 1586 × 992 overview, scaled by 3.6.

The file produces two sets. `paths` follow the painted centre and serve routes, traffic, timed runs, lamps and the map. `corridors` are centred between the two limits and serve collision, snow and the outline shown with B. To move a limit, edit its left or right value and keep it outside the painted edge. `node tests/drive.js roads` checks that every road is connected, clear along its centre and drivable both ways.

# Original proposal

## Browser runtime

Start with TypeScript, esbuild, a small WebGL2 sprite renderer, custom 2D vehicle physics, Web Audio and browser-local saves. Aim for zero shipped runtime dependencies and no backend. Validate WebGL2 availability on the chosen baseline devices before committing to the renderer.

Keep source modules under `src/` by responsibility (engine, vehicles, world, traffic, effects, audio, UI). Keep authored inputs under `assets/`, build utilities under `tools/` and checks under `tests/`. Create directories as needed.

## World and rendering

- Define a connected road graph with curves, widths and lanes. Derive road guides, traffic paths and surface boundaries from the same data. Keep simple collision geometry independent of painted detail.
- Bake terrain, static lighting, shadows and most decoration offline. Batch textured roads, scenery, cars and foreground overlays. Use light sprites for headlights.
- Stream nearby chunks, prefetch along the direction of travel and evict distant textures under a fixed budget. Count decoded texture size including mipmaps, even when downloads are tiny. Share atlases across chunks.
- Seed wilderness placement by location. Preserve connectivity across borders. Simulate nearby traffic in detail and avoid updating the whole map.
- Run physics at a fixed timestep with interpolated rendering. Cap catch-up work after stalls. Pool spray particles and cache wheel tracks by chunk. Reduce effects and render resolution first on slower devices.

## Initial budgets

All figures are proposed targets. Establish measurements on a named browser and device before making timing thresholds release gates.

| Measure | Target |
| --- | ---: |
| Cold transfer to playable, including code | ≤ 3 MB |
| Compressed game code | ≤ 150 KB |
| Active decoded textures | ≤ 64 MB |
| Incremental memory above idle browser baseline | ≤ 192 MB |
| Typical draw calls per frame | ≤ 50 |
| Physics | 60 Hz |
| Normal hardware | 60 FPS |
| Low-end hardware | Stable 30 FPS |
| Cold start on 10 Mbps | ≤ 5 s |
| Published game, internal budget | ≤ 250 MB |

## Enforcing performance

1. **Build checks.** Fail over-budget builds for compressed code, initial assets and distribution size. Validate texture dimensions and estimate residency from the active asset list.
2. **Constrained browser.** Exercise CPU throttling, slow downloads, low resolution and software rendering. Use [Docker limits](https://docs.docker.com/engine/containers/resource_constraints/) for repeatable CPU and memory stress. They cannot reproduce a weak integrated GPU.
3. **Repeatable drive.** Replay fixed inputs with a known seed, car, weather and traffic. Include a town, sustained drift and high-speed chunk crossings. Record median, 95th and 99th percentile frame times, stalls, physics cost, draw calls, texture residency and memory growth over repeated laps. Separate cold and warm runs.
4. **Real hardware.** Nominate an older integrated-graphics laptop with 4 GB RAM as a candidate baseline. Record the exact device, browser, viewport and power mode. Compare repeated runs on the same hardware. Use shared CI timings as warnings until noise and regression thresholds are understood.

## Content tools to build as repetition warrants

- **Asset compiler** checks dimensions, transparency, seams, compression, atlas packing, chunk output and budgets.
- **World editor** draws curves, places scenery, edits collisions, paints grip surfaces and previews traffic with immediate test drives.
- **Vehicle editor** aligns wheels and paint masks, changes handling values and launches a test drive.

## Rights and deployment

Use fictional places, brands and vehicle designs. Prefer original artwork and recorded or synthesised audio. Avoid copied game assets, branded vehicles, unverified downloads and paid runtime services. Track each asset's author or generator, source inputs, usage terms, edits and any attribution in an asset manifest. Review third-party tools and shipped content separately. Generated output can be similar to other output and exclusive copyright is not guaranteed. Check [applicable generation terms](https://openai.com/policies/eu-terms-of-use/) at release.

Plan a [GitHub Actions Pages workflow](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) to check, build and deploy the static output after the owner pushes to the chosen branch. Test project-relative asset paths. Exclude source art and development tools from deployment. At planning time [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) include a 1 GB published site and a soft 100 GB monthly bandwidth limit. Recheck before release.
