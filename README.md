# Mountain Bus Career — GPU Streaming Update

A standalone 3D mountain-coach career game for GitHub Pages. It does not use Firebase or a backend. Career progress is saved in the player's browser with `localStorage`.

## Install on GitHub Pages

1. Extract the ZIP.
2. Upload **the contents** of the extracted folder to the repository root (the same level as `index.html`).
3. In GitHub, open **Settings → Pages** and publish from the `main` branch and `/ (root)`.
4. Open the published site and hard-refresh with `Ctrl + Shift + R`.

`index.html` loads `./game.js`, which imports `./world.js` and `./routes.js`. Matching copies are also included in `js/` for compatibility with older links. Do not upload only the `js/` folder.

## GPU and world streaming

- The 25 routes are divided into 160-metre terrain and scenery chunks.
- Only chunks within approximately 145 m behind and 430 m ahead of the bus are kept loaded. Chunks outside that moving window are removed and their geometries/materials disposed.
- New chunks are generated one at a time during rendering, prioritising the chunk closest to the bus, to avoid a large one-frame loading spike.
- Road, shoulders, terrain, guardrails, markings, roadside props and cliff objects are built per chunk, so Three.js can frustum-cull each section rather than treating the entire route as one enormous mesh.
- Distant stop buildings, tunnels and bridges are hidden until the bus is close enough to see them.
- Shadow maps are disabled to remove the extra shadow-rendering pass. Scene lighting and material shading remain active.
- Canvas pixel ratio is capped at native CSS resolution and reduced on very large displays to target about 1080p internal render pixels.
- WebGL drawing is capped at 60 FPS; physics continues updating between rendered frames. Rendering stops while the page is hidden.

## Features

- 25 sequential career levels with distinct mountain road profiles and surfaces.
- 3D coach with animated front steering wheels, steering wheel, doors, wheels and passenger seats.
- A dedicated bus-stop pull-in bay beside a detailed shelter, platform, bench, route sign, yellow painted parking box, directional chevrons and floating beacon.
- Passenger boarding and unloading cutscenes with external camera, letterbox, walking passenger models, progress bar and skip button.
- Speedometer, RPM, gears, brake temperature, engine temperature and reverse gear.
- Brake fade/failure and engine overheat protection.
- Local career unlocks and credits.

## Controls

| Key | Action |
|---|---|
| W / ↑ | Accelerate |
| S / ↓ | Service brake |
| A / ← | Steer left |
| D / → | Steer right |
| B | Toggle parking brake (required to board / unload; starts set) |
| 1–6 | Select manual forward gear |
| Space | Momentary handbrake |
| R | Toggle drive / reverse while stopped |
| E | Board or unload when stopped in the highlighted bay with parking brake set |
| C | Switch chase / cockpit camera |
| H | Horn |
| Esc | Pause |

The transmission has six manually selected forward gears, an RPM-based shift assistant and a 120 km/h speed limiter. Higher RPM and heavy uphill load increase engine temperature faster. Applying the parking brake prevents movement and is mandatory before the passenger doors can be used.

## Runtime requirements

The game is a browser-based ES module project. Three.js is loaded from the jsDelivr CDN (`three@0.170.0`), so the player needs internet access while opening the game. Google Fonts are optional; system fonts are used as fallbacks. No Firebase credentials or server setup are required.


## Realistic cockpit update (2026-12-06)

- The C camera toggle now uses a proper driver's eye position inside the cab.
- The steering wheel, dash and windshield remain visible in the foreground while the road is framed through a clearer windshield.
- A live instrument display shows speed, gear, RPM, brake temperature and engine temperature.
- The cockpit now includes a layered padded dashboard, metallic trim, vents, control switches, climate knobs, gear selector, steering-column stalks, A-pillars, sun visors, rear-view mirror and windshield wipers.
- Windshield tint has been reduced and the dark menu vignette is softened in cockpit view so the road is easier to see.
- Fixed an invalid destructuring expression in `routes.js` that prevented the route module from loading.
- Updated module query versions to avoid stale GitHub Pages browser caches after replacement.

The game still uses chunk streaming and capped 1080p-equivalent rendering; the cockpit detail is kept low-poly to avoid adding a large shadow or post-processing cost.


## Updated driving controls
- W / Up: throttle
- S / Down: service brake
- A / D: steering
- B: toggle parking brake (must be set before E passenger boarding or unloading)
- 1–6: select manual forward gears
- R: toggle reverse/drive when stopped
- C: switch chase/cockpit camera
- E: passenger boarding/unloading at a stop
- Speed limiter: 120 km/h
- Shift assistant recommends an upshift at high RPM and a downshift when the engine is lugging.

## Cockpit and transmission update
- Driver camera moved back and raised; the dash top was narrowed and lowered so it no longer fills the windshield view.
- The instrument screen shows speed, RPM, selected gear, both temperatures, parking-brake state and the 120 km/h limit.
- The gear selector moves to match reverse or gears 1–6; gear changes include a short torque interruption.
- The separate parking-brake lever physically changes position when B is toggled.
- RPM now derives from selected gear and speed; higher RPM, throttle load and uphill load heat the engine faster.
- Passenger boarding and unloading are blocked until the bus is stopped and the parking brake is set.
