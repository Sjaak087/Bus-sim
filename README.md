# Mountain Bus Career — Stop & Steering Update

A standalone 3D mountain-coach career game for GitHub Pages. It does not use Firebase or a backend. Career progress is saved in the player's browser with `localStorage`.

## Install on GitHub Pages

1. Extract the ZIP.
2. Upload **the contents** of the extracted folder to the repository root (the same level as `index.html`).
3. In GitHub, open **Settings → Pages** and publish from the `main` branch and `/ (root)`.
4. Open the published site and hard-refresh with `Ctrl + Shift + R`.

`index.html` loads `./game.js`, which imports `./world.js` and `./routes.js`. Matching copies are also included in `js/` for compatibility with older links. Do not upload only the `js/` folder.

## Features

- 25 sequential career levels with distinct mountain road profiles and surfaces.
- 3D coach with animated front steering wheels, steering wheel, doors, wheels and passenger seats.
- Left/right steering follows normal game controls: **A / ← = left**, **D / → = right**. Progressive speed-sensitive front-wheel steering uses a bicycle vehicle model and route-curvature compensation; the steering wheel rotates visibly through a large lock range.
- A dedicated bus-stop pull-in bay beside a detailed shelter, platform, bench, route sign, yellow painted parking box, directional chevrons and floating beacon. Passenger camera and door positions are aligned with the actual parking-bay side.
- A second highlighted terminal bay for passenger drop-off.
- HUD instructions tell the driver which way to steer into the stop bay.
- Passenger boarding and unloading cutscenes with an external camera aimed at the passenger door, letterbox, walking passenger models with animated arms and legs, a progress bar and skip button.
- Speedometer, RPM, gears, brake temperature, engine temperature and reverse gear.
- Brake fade/failure and engine overheat protection.
- Local career unlocks and credits.

## Controls

| Key | Action |
|---|---|
| W / ↑ | Accelerate |
| S / ↓ | Brake |
| A / ← | Steer left |
| D / → | Steer right |
| Space | Handbrake |
| R | Toggle drive / reverse while stopped |
| E | Board or unload when stopped in the highlighted bay |
| C | Switch chase / cockpit camera |
| H | Horn |
| Esc | Pause |

## Runtime requirements

The game is a browser-based ES module project. Three.js is loaded from the jsDelivr CDN (`three@0.170.0`), so the player needs internet access while opening the game. Google Fonts are optional; system fonts are used as fallbacks. No Firebase credentials or server setup are required.
