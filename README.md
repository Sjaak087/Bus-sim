# Mountain Bus Career

An original browser-based 3D uphill bus driving career game for GitHub Pages.

## Features

- 3D mountain roads, a procedural bus, roadside scenery, lighting and chase/cockpit cameras.
- Five career routes that unlock as you complete earlier climbs.
- Live brake and engine temperatures.
- Brake fade and temporary brake failure after sustained overheating; brakes cool when released.
- Engine protection shutdown when the engine overheats; it can restart after cooling.
- Speed, RPM, gears, route progress, checkpoints and career credits.
- Keyboard and mobile touch controls.
- Career progress saved in the player's browser using `localStorage`.
- No Firebase, accounts, server or build step.

## Publish on GitHub Pages

1. Extract this ZIP.
2. Upload **the contents** directly into the root of your GitHub repository. `index.html`, `styles.css`, `game.js`, `world.js` and `routes.js` must be next to each other in the repository root. Do not upload an extra enclosing folder.
3. In the repository, open **Settings → Pages**.
4. Select **Deploy from a branch**, choose your main branch and `/ (root)`, then save.
5. Open the published Pages URL and hard-refresh once (`Ctrl + Shift + R`).

The game uses the Three.js module from jsDelivr (`three@0.170.0`), so the browser needs an internet connection to load the 3D engine. Firebase is not used. Save data stays in that browser and does not sync between devices.

## Controls

| Key | Action |
|---|---|
| W / ↑ | Accelerate |
| S / ↓ | Brake |
| A / ← and D / → | Steer |
| Space | Handbrake |
| C | Switch chase/cockpit camera |
| Esc | Pause |
| H | Horn |

## Temperature systems

Repeated braking raises brake temperature. Heat causes brake fade and can cause a temporary brake failure. Releasing the brake allows the brakes to cool. Uphill engine load raises engine temperature; at the protection threshold the engine shuts down and restarts after it cools.

## Project layout

- `index.html` — page and UI
- `styles.css` — styling
- `game.js` — game logic (main entry point)
- `world.js` — Three.js world and bus model
- `routes.js` — career route definitions
- `js/` — matching copies for older links that use the `js/` paths
