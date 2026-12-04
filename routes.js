export const ROUTES = [
  {
    id: 1, name: 'THE ALPINE ROUTE', subtitle: 'A gentle introduction to mountain driving.', destination: 'SUMMIT STATION', distance: 620, difficulty: 'EASY', time: '5–7 MIN', reward: 180,
    points: [[0,2,0],[4,4,-78],[18,8,-165],[12,14,-250],[-13,21,-333],[-28,29,-420],[-8,36,-510],[18,43,-620]],
    scenery: 'pine', color: 0x7d9c8b, checkpoint: 'PINE RIDGE'
  },
  {
    id: 2, name: 'PINE RIDGE PASS', subtitle: 'Sharper turns and a longer climb.', destination: 'RIDGE LOOKOUT', distance: 760, difficulty: 'MEDIUM', time: '6–8 MIN', reward: 260,
    points: [[0,3,0],[-13,7,-90],[-26,14,-180],[-5,20,-260],[24,27,-350],[35,33,-450],[12,42,-550],[-22,50,-650],[-15,56,-760]],
    scenery: 'pine', color: 0x6d8e82, checkpoint: 'RIDGE LOOKOUT'
  },
  {
    id: 3, name: 'EAGLE'S SWITCHBACK', subtitle: 'Tight hairpins. Watch your brake temperature.', destination: 'EAGLE'S NEST', distance: 890, difficulty: 'HARD', time: '7–9 MIN', reward: 360,
    points: [[0,2,0],[28,8,-85],[40,14,-170],[4,20,-255],[-34,28,-340],[-43,36,-430],[-2,45,-515],[39,53,-610],[17,63,-700],[-20,71,-800],[-3,78,-890]],
    scenery: 'rock', color: 0x7b8d85, checkpoint: "EAGLE'S NEST"
  },
  {
    id: 4, name: 'GLACIER HIGHWAY', subtitle: 'Thin air, steep gradients and cold mountain wind.', destination: 'GLACIER TERMINAL', distance: 1020, difficulty: 'VERY HARD', time: '8–10 MIN', reward: 480,
    points: [[0,4,0],[-22,10,-95],[-42,20,-195],[-10,29,-290],[35,39,-390],[46,48,-490],[11,58,-590],[-34,69,-690],[-40,81,-800],[8,92,-910],[28,103,-1020]],
    scenery: 'snow', color: 0x8caaa9, checkpoint: 'GLACIER TERMINAL'
  },
  {
    id: 5, name: 'SUMMIT CHALLENGE', subtitle: 'The toughest route in the mountain network.', destination: 'THE SUMMIT', distance: 1180, difficulty: 'EXTREME', time: '9–12 MIN', reward: 700,
    points: [[0,4,0],[35,13,-100],[50,22,-195],[9,32,-295],[-42,44,-390],[-49,55,-495],[-4,65,-590],[46,78,-690],[43,90,-790],[-12,101,-890],[-42,114,-990],[5,126,-1080],[18,138,-1180]],
    scenery: 'snow', color: 0x849e9d, checkpoint: 'THE SUMMIT'
  }
];
