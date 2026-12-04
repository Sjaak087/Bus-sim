# Mountain Bus Career — 3D Coach Simulator

Een zelfstandige 3D-bergbusgame voor GitHub Pages. De game gebruikt Three.js via een publieke CDN en bewaart carrièrevoortgang lokaal in de browser. Er is geen Firebase, account of backend nodig.

## Installeren op GitHub Pages

1. Pak de ZIP uit.
2. Upload **alle bestanden en mappen uit deze ZIP rechtstreeks naar de hoofdmap** van je GitHub-repository.
3. Laat `index.html`, `styles.css`, `game.js`, `world.js` en `routes.js` in de hoofdmap staan. Laat ook de volledige map `js/` staan.
4. Open GitHub **Settings → Pages**.
5. Kies **Deploy from a branch**, selecteer `main` en `/ (root)` en sla op.
6. Open de gepubliceerde site en ververs met `Ctrl + Shift + R`.

`index.html` laadt de volledige gamecode uit `js/game.js`. Dit bestand bevat de volledige implementatie (476 regels), geen doorverwijzing van één regel. De map `js/` bevat ook de bijbehorende volledige `world.js`- en `routes.js`-modules. De bestanden `game.js`, `world.js` en `routes.js` in de hoofdmap zijn eveneens volledige kopieën voor compatibiliteit.

De 3D-engine wordt geladen vanaf `cdn.jsdelivr.net`. Daarom is een internetverbinding nodig wanneer je de game speelt. Er is geen build-stap nodig.

## Besturing

| Toets | Actie |
| --- | --- |
| W / ↑ | Gas |
| S / ↓ | Rem |
| A / ← | Sturen naar links |
| D / → | Sturen naar rechts |
| Spatie | Handrem |
| R | Vooruit / achteruit schakelen (alleen wanneer je stilstaat) |
| E | Passagiers laten instappen / uitstappen |
| C | Wisselen tussen chase- en cockpitcamera |
| H | Claxon |
| Esc | Pauzeren / hervatten |

Op kleinere schermen zijn er touchbedieningen.
