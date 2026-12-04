export const ROUTES = [
  {
    id: 1,
    name: 'THE ALPINE ROUTE',
    subtitle: 'A narrow valley road with steep drops and a tight summit terminal.',
    destination: 'SUMMIT STATION',
    distance: 620,
    difficulty: 'EASY',
    time: '5–7 MIN',
    reward: 180,
    passengers: 12,
    points: [[0,2,0],[12,4,-68],[23,9,-132],[9,15,-198],[-15,20,-260],[-28,28,-324],[-10,35,-392],[17,43,-462],[24,50,-536],[3,58,-620]],
    scenery: 'pine', color: 0x7d9c8b, checkpoint: 'PINE RIDGE', cliffSide: 1
  },
  {
    id: 2,
    name: 'PINE RIDGE PASS',
    subtitle: 'Blind corners, exposed ledges and a long downhill section.',
    destination: 'RIDGE LOOKOUT',
    distance: 760,
    difficulty: 'MEDIUM',
    time: '6–8 MIN',
    reward: 260,
    passengers: 18,
    points: [[0,3,0],[-18,7,-78],[-33,14,-150],[-10,21,-218],[28,28,-286],[43,35,-360],[17,43,-438],[-28,51,-512],[-41,60,-588],[-8,68,-668],[23,78,-760]],
    scenery: 'pine', color: 0x6d8e82, checkpoint: 'RIDGE LOOKOUT', cliffSide: -1
  },
  {
    id: 3,
    name: "EAGLE'S SWITCHBACK",
    subtitle: 'Stacked hairpins on a cliff road. There is barely room for error.',
    destination: "EAGLE'S NEST",
    distance: 890,
    difficulty: 'HARD',
    time: '7–9 MIN',
    reward: 360,
    passengers: 24,
    points: [[0,2,0],[30,8,-70],[43,15,-135],[12,22,-196],[-30,29,-260],[-48,36,-325],[-21,44,-390],[27,52,-455],[48,61,-520],[18,69,-585],[-31,78,-650],[-48,87,-720],[-10,96,-790],[22,106,-890]],
    scenery: 'rock', color: 0x7b8d85, checkpoint: "EAGLE'S NEST", cliffSide: 1
  },
  {
    id: 4,
    name: 'GLACIER HIGHWAY',
    subtitle: 'Icy mountain ledges, avalanche galleries and steep braking zones.',
    destination: 'GLACIER TERMINAL',
    distance: 1020,
    difficulty: 'VERY HARD',
    time: '8–10 MIN',
    reward: 480,
    passengers: 29,
    points: [[0,4,0],[-24,10,-84],[-46,18,-164],[-18,27,-240],[30,36,-316],[51,46,-398],[22,56,-480],[-32,67,-560],[-51,78,-642],[-16,88,-726],[32,99,-810],[42,110,-895],[5,121,-956],[-16,132,-1020]],
    scenery: 'snow', color: 0x8caaa9, checkpoint: 'GLACIER TERMINAL', cliffSide: -1
  },
  {
    id: 5,
    name: 'SUMMIT CHALLENGE',
    subtitle: 'The ultimate pass: narrow bridges, rock tunnels and brutal gradients.',
    destination: 'THE SUMMIT',
    distance: 1180,
    difficulty: 'EXTREME',
    time: '9–12 MIN',
    reward: 700,
    passengers: 36,
    points: [[0,4,0],[39,13,-82],[55,22,-162],[21,32,-244],[-34,42,-324],[-57,53,-406],[-24,64,-490],[36,75,-572],[59,87,-655],[29,99,-738],[-29,111,-820],[-58,123,-902],[-28,135,-984],[29,147,-1060],[16,158,-1124],[-8,168,-1180]],
    scenery: 'snow', color: 0x849e9d, checkpoint: 'THE SUMMIT', cliffSide: 1
  }
];
