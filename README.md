# Mountain Bus Career

An original, browser-based 3D uphill bus driving career game. It is designed to be hosted as a static site on GitHub Pages.

## Features

- Fully 3D mountain roads, a procedural bus model, roadside scenery, lighting and a chase/cockpit camera.
- Five career routes that unlock as you complete earlier climbs.
- Live brake and engine temperatures.
- Brake fade and brake failure after sustained overheating; brakes cool when you release them.
- Engine protection shutdown when the engine overheats; it can restart after cooling.
- Automatic gears, speed and RPM display, route progress, checkpoints and career credits.
- Keyboard, mouse UI and mobile touch controls.
- Career progress saved locally in the player's browser using `localStorage`.
- No Firebase, accounts, server or build step.

## Run locally

Because the game uses JavaScript modules, serve this folder over HTTP instead of opening `index.html` directly. For example:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000`.

## Publish on GitHub Pages

1. Open the ZIP and upload **the files and folders inside it** directly to the root of your GitHub repository. `index.html`, `styles.css`, `game.js`, `world.js` and `routes.js` must all sit directly in the repository root. The `js/` folder is also included as a compatibility copy. Do not upload an extra enclosing project folder.
2. Open **Settings → Pages** in the repository.
3. Set the source to **Deploy from a branch**, select your main branch and `/ (root)`, then save.
4. Open the published Pages URL.

The 3D engine is loaded from the Three.js CDN, so players need an internet connection when the game starts. No Firebase SDK or Firebase configuration is used. Player progress is stored only in their own browser and does not sync between devices.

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

The temperature model is a gameplay system tuned for playability, not a real vehicle maintenance guide. Repeated braking raises brake temperature. Heat causes brake fade and eventually a temporary brake failure. Releasing the brake allows the system to cool. Uphill engine load also raises engine temperature; at the protection threshold the engine shuts down and restarts after it cools.
