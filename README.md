# Mountain Bus Career — 3D Coach Simulator

A complete browser-based 3D mountain bus career game for GitHub Pages. It uses Three.js from a public CDN and stores career progress in the browser's local storage. There is no Firebase, login system, backend or build step.

## What's included

- 25 unlockable career levels, from wide paved mountain roads to long gravel routes and very narrow sand trails.
- Routes with distinct 3D path profiles, hairpin turns, steep climbs, downhill sections and changing elevation.
- Seven road surfaces: asphalt, gravel, sand, dirt, rock, snow and mixed terrain. Loose surfaces have visible wheel ruts and scattered stones.
- Changing mountain environments: forest, meadow, rocky peaks, canyon, glacier and desert.
- Variable road widths, guardrail layouts, cliff edges, rock tunnels and bridges.
- Passenger pickup at the start stop and passenger drop-off at the destination terminal.
- Steering, reverse gear, speedometer, RPM, brake temperature and engine temperature.
- Brake fade/failure and engine protection shutdown/cooling.
- Local career unlocks and credits; existing version 2 career progress is read and migrated.

## Exact GitHub Pages file layout

Upload the **contents** of this ZIP directly into the repository's published root (not a nested folder). The repository should look like this:

```text
/
├── index.html
├── game.js
├── world.js
├── routes.js
├── styles.css
├── favicon.svg
├── .nojekyll
└── js/
    ├── game.js
    ├── world.js
    └── routes.js
```

`index.html` loads `./game.js` from the repository root. The root `game.js` imports `./world.js` and `./routes.js`, which are also in the root. The `js/` directory contains full copies of all three modules for compatibility; those are not one-line redirect files.

The `./` paths are relative, so they also work when GitHub Pages publishes a project site under `https://username.github.io/repository/`.

## Publish

1. Extract the ZIP.
2. Upload every file and folder inside it directly to the repository root. Do not upload the containing ZIP folder as an extra nested level.
3. In **Settings → Pages**, choose **Deploy from a branch**, select your branch and `/(root)`.
4. Open the published site and hard-refresh with `Ctrl + Shift + R`.

## 404 self-check

After GitHub Pages finishes publishing, these URLs should open successfully on your site:

- `./game.js?v=20261205-25levels`
- `./world.js`
- `./routes.js`
- `./styles.css`

For example, if the game is published at `https://username.github.io/my-bus-game/`, the first file should be available at `https://username.github.io/my-bus-game/game.js?v=20261205-25levels`. If `game.js` itself shows a GitHub 404 page, the files were not uploaded to the published root or Pages is publishing a different branch/folder.

## Controls

| Key | Action |
| --- | --- |
| W / ↑ | Accelerate |
| S / ↓ | Brake |
| A / ← | Steer left |
| D / → | Steer right |
| Space | Handbrake |
| R | Toggle drive/reverse while stopped |
| E | Open doors / board or unload passengers at the stops |
| C | Change between chase and cockpit camera |
| H | Horn |
| Esc | Pause / resume |

The 3D engine loads from `cdn.jsdelivr.net`, so an internet connection is required when the game starts. Google Fonts are optional; the game has fallback fonts.
