// 25 hand-tuned career stages. The path builder gives every level its own
// length, winding pattern, grade changes, road surface and road width.
function buildPoints(level) {
  const { distance, id, climb, wave, turns, swing, valleyDrop, phase } = level;
  const count = Math.max(12, Math.ceil(distance / 105));
  const points = [];
  const startWave = Math.sin(phase);
  const startDip = valleyDrop * Math.exp(-Math.pow((0 - 0.62) / 0.17, 2));
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const primary = Math.sin(t * Math.PI * 2 * turns + phase) - startWave;
    const secondary = Math.sin(t * Math.PI * 2 * (turns * 1.73) + phase * 0.71) - Math.sin(phase * 0.71);
    const dip = valleyDrop * Math.exp(-Math.pow((t - 0.62) / 0.17, 2)) - startDip;
    const y = 2 + climb * t + wave * primary + wave * 0.22 * secondary - dip;
    const x = Math.sin(t * Math.PI * 2 * turns + phase) * swing
      + Math.sin(t * Math.PI * 2 * (turns * 1.51) + phase * 0.6) * swing * 0.22
      - (Math.sin(phase) * swing + Math.sin(phase * 0.6) * swing * 0.22);
    points.push([Number(x.toFixed(2)), Number(y.toFixed(2)), Number((-distance * t).toFixed(2))]);
  }
  return points;
}

const levelData = [
  ['PINE VALLEY ROAD', 'A broad forest road with long climbs and forgiving corners.', 'PINE VALLEY TERMINAL', 780, 'EASY', 190, 10, 'forest', 'asphalt', 7.0, 'both', 1, 2, 0.18, 30, 0.04, 0.2],
  ['THE HIGH MEADOWS', 'A scenic open climb with a long downhill run through the grasslands.', 'MEADOW VIEW', 920, 'EASY', 220, 12, 'meadow', 'asphalt', 6.7, 'both', -1, 2.4, 0.2, 35, 0.03, 1.1],
  ['EAGLE SWITCHBACKS', 'A series of tight hairpins above a deep green ravine.', 'EAGLE LOOKOUT', 1080, 'MEDIUM', 280, 14, 'rock', 'gravel', 6.1, 'cliff', 1, 3.2, 0.25, 45, 0.045, 2.0],
  ['GLACIER APPROACH', 'A cold high road with steep grades and a long exposed descent.', 'GLACIER STATION', 1220, 'MEDIUM', 320, 15, 'snow', 'snow', 6.3, 'both', -1, 2.8, 0.22, 38, 0.04, 0.7],
  ['SUMMIT GRAVEL RUN', 'The pavement ends. Keep the coach steady on the rough ridge track.', 'SUMMIT DEPOT', 1380, 'MEDIUM', 360, 16, 'rock', 'gravel', 5.8, 'cliff', 1, 3.5, 0.28, 52, 0.05, 2.8],
  ['FOREST SERVICE TRAIL', 'A long forestry haul with gravel shoulders and rolling uphill sections.', 'FOREST WORKS', 1510, 'MEDIUM', 390, 18, 'forest', 'gravel', 5.6, 'sparse', -1, 3.0, 0.22, 42, 0.04, 0.4],
  ['AMBER SAND CLIMB', 'Loose golden sand winds through dry hills. Avoid sudden steering.', 'AMBER CAMP', 1640, 'HARD', 430, 18, 'desert', 'sand', 5.2, 'cliff', 1, 3.6, 0.3, 54, 0.055, 1.4],
  ['RED CANYON HAIRPINS', 'Narrow canyon corners with rock walls and steep drop-offs.', 'RED CANYON BASE', 1760, 'HARD', 470, 20, 'canyon', 'gravel', 5.0, 'cliff', -1, 4.1, 0.31, 62, 0.06, 2.3],
  ['LONG RIDGE EXPRESS', 'A longer route mixing broad gravel straights with fast downhill bends.', 'RIDGE EXPRESS STOP', 1900, 'HARD', 510, 21, 'meadow', 'gravel', 6.2, 'both', 1, 2.8, 0.22, 45, 0.045, 0.9],
  ['DUST BOWL DESCENT', 'A sandy downhill section where overheated brakes can become a serious problem.', 'DUST BOWL STATION', 2040, 'HARD', 550, 22, 'desert', 'sand', 4.9, 'sparse', -1, 3.8, 0.32, 72, 0.065, 1.8],
  ['OLD QUARRY TRACK', 'A rough quarry road with uneven rock shelves and blind turns.', 'QUARRY TERMINAL', 2180, 'VERY HARD', 590, 23, 'rock', 'rock', 4.7, 'cliff', 1, 4.2, 0.32, 60, 0.06, 2.7],
  ['THE RED DUNE PASS', 'A thin ribbon of sand crosses a high dune ridge with steep dips.', 'DUNE OUTPOST', 2320, 'VERY HARD', 630, 24, 'desert', 'sand', 4.5, 'none', -1, 4.3, 0.35, 78, 0.07, 0.5],
  ['CLIFFSIDE S-CURVE', 'A narrow ledge road with alternating uphill and downhill switchbacks.', 'CLIFFSIDE VILLAGE', 2460, 'VERY HARD', 670, 25, 'canyon', 'dirt', 4.2, 'cliff', 1, 4.6, 0.36, 82, 0.075, 1.7],
  ['MEADOW DROP', 'Climb above the clouds, then descend a long open slope into the valley.', 'LOW MEADOW TERMINAL', 2600, 'VERY HARD', 710, 26, 'meadow', 'gravel', 4.8, 'sparse', -1, 3.6, 0.3, 76, 0.07, 2.5],
  ['SERPENT SAND RIDGE', 'A demanding chain of sandy hairpins with almost no room to recover.', 'SERPENT RIDGE CAMP', 2740, 'EXTREME', 760, 27, 'desert', 'sand', 4.0, 'none', 1, 5.0, 0.39, 92, 0.085, 0.8],
  ['GRAND CANYON HAUL', 'A marathon gravel route over bridges, ledges and long descents.', 'GRAND CANYON DEPOT', 2880, 'EXTREME', 810, 28, 'canyon', 'gravel', 4.8, 'cliff', -1, 4.1, 0.32, 90, 0.08, 2.1],
  ['BROKEN PLATEAU', 'Broken rock and loose sand alternate across a high exposed plateau.', 'PLATEAU SERVICE STOP', 3020, 'EXTREME', 860, 30, 'rock', 'mixed', 3.9, 'sparse', 1, 4.8, 0.38, 105, 0.09, 0.3],
  ['BLACK ROCK DOWNHILL', 'A long technical descent with several steep drops and short climbs.', 'BLACK ROCK TERMINAL', 3160, 'EXTREME', 910, 31, 'rock', 'rock', 4.1, 'cliff', -1, 4.5, 0.36, 112, 0.095, 1.3],
  ['EAGLE NARROW TRACK', 'A single-lane sand trail along the edge of a remote mountain range.', 'EAGLE FIELD STATION', 3300, 'EXTREME', 960, 32, 'desert', 'sand', 3.8, 'none', 1, 5.2, 0.41, 118, 0.10, 2.4],
  ['STORM PASS', 'A high-altitude mixed-surface challenge with exposed bends and deep ravines.', 'STORM PASS TERMINAL', 3440, 'EXTREME', 1010, 33, 'snow', 'mixed', 4.0, 'cliff', -1, 4.8, 0.39, 125, 0.105, 0.6],
  ['DEVIL’S STAIRCASE', 'A brutally narrow sandy climb with sharp crests and sudden downhill ramps.', 'DEVIL’S STAIRCASE CAMP', 3580, 'MASTER', 1080, 34, 'desert', 'sand', 3.6, 'none', 1, 5.5, 0.43, 132, 0.11, 1.6],
  ['LOST VALLEY MARATHON', 'A very long route through forest, canyon and wide gravel valley roads.', 'LOST VALLEY TERMINAL', 3720, 'MASTER', 1140, 35, 'forest', 'gravel', 4.5, 'sparse', -1, 4.5, 0.36, 130, 0.105, 2.6],
  ['RAZORBACK RIDGE', 'A razor-thin sandy ridge with exposed switchbacks and a steep valley floor.', 'RAZORBACK SUMMIT', 3860, 'MASTER', 1200, 36, 'canyon', 'sand', 3.5, 'none', 1, 5.8, 0.45, 142, 0.12, 0.9],
  ['THE LAST SWITCHBACK', 'A final technical pass combining tunnels, bridges, rock and dirt tracks.', 'LAST SWITCHBACK DEPOT', 4000, 'MASTER', 1280, 38, 'rock', 'mixed', 3.4, 'cliff', -1, 5.6, 0.44, 150, 0.125, 2.0],
  ['ULTIMATE MOUNTAIN LINE', 'The complete mountain test: long climbs, punishing descents and narrow sand paths.', 'ULTIMATE SUMMIT TERMINAL', 4250, 'LEGENDARY', 1450, 42, 'desert', 'mixed', 3.7, 'cliff', 1, 6.1, 0.48, 165, 0.135, 2.9]
];

export const ROUTES = levelData.map((data, index) => {
  const [name, subtitle, destination, nominalDistance, difficulty, reward, passengers, scenery, surface, baseRoadHalfWidth, guardrails, cliffSide, turns, grade, swing, waveRatio, phase] = data;
  const id = index + 1;
  const roadHalfWidth = id <= 2 ? baseRoadHalfWidth : Math.max(2.85, baseRoadHalfWidth * (0.94 - Math.min(0.12, id * 0.004)));
  // Convert the route's nominal horizontal length into a real 3D profile.
  // Each profile oscillates between climbs and descents instead of being flat.
  const challenge = id <= 2 ? 1 : 1.24 + Math.min(0.28, id * 0.011);
  const climb = nominalDistance * grade * 0.19 * challenge;
  const wave = nominalDistance * Math.min(0.0105, waveRatio * 0.235 * challenge);
  const level = { id, distance: nominalDistance, climb, wave, turns: turns * (id <= 2 ? 1 : 1.18 + Math.min(0.24, id * 0.009)), swing: swing * (id <= 2 ? 1 : 1.16 + Math.min(0.22, id * 0.008)), phase, valleyDrop: id >= 7 ? nominalDistance * (0.012 + (id % 4) * 0.003) : nominalDistance * 0.006 };
  const points = buildPoints(level);
  const measuredDistance = points.slice(1).reduce((sum, point, i) => {
    const previous = points[i];
    return sum + Math.hypot(point[0] - previous[0], point[1] - previous[1], point[2] - previous[2]);
  }, 0);
  const surfaceLabel = surface === 'sand' ? 'SAND' : surface === 'gravel' ? 'GRAVEL' : surface === 'snow' ? 'SNOW' : surface === 'rock' ? 'ROCK' : surface === 'dirt' ? 'DIRT' : surface === 'mixed' ? 'MIXED' : 'ASPHALT';
  return {
    id, name, subtitle, destination, distance: Math.round(measuredDistance), difficulty, reward, passengers,
    time: `${Math.max(3, Math.round(measuredDistance / 750))}–${Math.max(4, Math.round(measuredDistance / 550))} MIN`,
    points, scenery, surface, surfaceLabel,
    roadHalfWidth, guardrails, cliffSide,
    checkpoint: destination,
    color: scenery === 'snow' ? 0x9eb8bc : scenery === 'desert' ? 0xc3a16a : scenery === 'canyon' ? 0x9d7861 : 0x789181,
    tunnelAt: id >= 8 ? 0.24 + (id % 5) * 0.11 : null,
    bridgeAt: [3, 9, 16, 20, 24, 25].includes(id) ? 0.48 + (id % 3) * 0.06 : null,
    levelNumber: id,
    shortTag: `${surfaceLabel} · ${roadHalfWidth <= 4 ? 'NARROW' : roadHalfWidth >= 6 ? 'WIDE' : 'TECHNICAL'}`
  };
});
