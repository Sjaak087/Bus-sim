# Mountain Bus Career — Coach Simulator 2.0

An original 3D mountain-coach career driving game designed for GitHub Pages. It uses Three.js from a public CDN and saves career progress locally in the browser. No Firebase, account system, server, or backend is used.

## Publish on GitHub Pages

1. Extract the ZIP.
2. Upload **all files and folders inside the extracted folder** directly into the root of your GitHub repository. `index.html` must sit at the repository root next to `game.js`, `world.js`, `routes.js`, and `styles.css`.
3. In GitHub, open **Settings → Pages**.
4. Select **Deploy from a branch**, choose `main` and `/ (root)`, then save.
5. Open the published site and hard-refresh with `Ctrl + Shift + R`.

The 3D engine is loaded from `cdn.jsdelivr.net`, so an internet connection is required when the game is opened. No build step is required.

## Keyboard controls

| Key | Action |
| --- | --- |
| W / ↑ | Throttle |
| S / ↓ | Service brake |
| A / ← | Steer left |
| D / → | Steer right |
| Space | Handbrake |
| R | Toggle Drive / Reverse (only while stopped) |
| E | Board passengers at the pickup stop / unload at the terminal |
| C | Toggle chase / cockpit camera |
| H | Horn |
| Esc | Pause / resume |

Touch controls are available on small screens.

## Career gameplay

- Five routes with progressively harder switchbacks, exposed cliff edges, rock faces, a ravine bridge and a snow-pass gallery.
- Stop at the first passenger platform and press **E** to board the route's passengers.
- Drive to the destination terminal, bring the bus to a stop and press **E** to unload everyone. The route is only completed after unloading.
- The 3D steering wheel and front tyres follow the steering input. The bus can reverse after selecting R while stationary.
- Speedometer, gear indicator, RPM, passenger manifest, brake temperature and engine temperature are shown in the HUD.
- Brake friction creates heat while the bus is moving and the brake pedal is applied. Brakes cool when released; they do not heat while holding the bus stationary.
- Repeated heavy uphill throttle heats the engine. Overheating shuts it down until it cools.
- Driving off the road edge at speed causes a route incident and no career reward.
- Career progress and credits are stored in `localStorage` on the player's device.
