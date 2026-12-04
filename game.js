import { MountainWorld } from './world.js';
import { ROUTES } from './routes.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const STORAGE_KEY = 'mountainBusCareer_v1';

const state = {
  mode: 'menu',
  currentRoute: null,
  distance: 0,
  lateral: 0,
  speed: 0,
  brakeTemp: 68,
  engineTemp: 78,
  brakeFailed: false,
  engineRunning: true,
  routeTime: 0,
  peakBrake: 68,
  credits: 0,
  completed: [],
  keys: new Set(),
  touch: { left: false, right: false, throttle: false, brake: false },
  soundOn: true,
  lastAlert: '',
  alertTimer: 0,
  toastTimer: 0,
  cameraMode: 0,
  lastTime: 0,
  gameStarted: false,
  resultEarned: 0,
  hornCooldown: 0,
  lastCheckpoint: ''
};

function loadSave() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (Array.isArray(saved.completed)) state.completed = saved.completed.filter(id => Number.isInteger(id) && id >= 1 && id <= 5);
    if (Number.isFinite(saved.credits)) state.credits = Math.max(0, Math.floor(saved.credits));
  } catch (error) {
    console.info('Career save was not available; starting a new career.', error);
  }
}
function saveProgress() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ completed: state.completed, credits: state.credits })); }
  catch (error) { console.warn('Could not save career progress in this browser.', error); }
}

loadSave();
const world = new MountainWorld($('scene-root'));
world.buildRoute(ROUTES[0]);

function showScreen(name) {
  for (const screen of document.querySelectorAll('.screen')) screen.classList.remove('active');
  if (name) $(name + '-screen').classList.add('active');
}
function showCareer() {
  state.mode = 'career';
  $('game-hud').classList.add('hidden');
  showScreen('career');
  updateCareerUI();
  $('top-career-label').textContent = 'CAREER MODE';
}
function showHome() {
  state.mode = 'menu';
  $('game-hud').classList.add('hidden');
  showScreen('home');
  $('top-career-label').textContent = 'CAREER MODE';
}
function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function updateCareerUI() {
  const completeCount = state.completed.length;
  $('career-complete').textContent = completeCount;
  $('career-progress-bar').style.width = `${completeCount / ROUTES.length * 100}%`;
  $('career-credits').textContent = state.credits.toLocaleString('en-US');
  const list = $('route-list');
  list.innerHTML = '';
  ROUTES.forEach(route => {
    const done = state.completed.includes(route.id);
    const unlocked = route.id === 1 || state.completed.includes(route.id - 1);
    const card = document.createElement('article');
    card.className = `route-card ${unlocked ? 'available' : 'locked'}`;
    card.innerHTML = `
      <div class="route-thumb"><span class="route-number">${String(route.id).padStart(2, '0')}</span><i class="thumb-road"></i></div>
      <div class="route-copy">
        <div class="route-kicker">${done ? '✓ ROUTE COMPLETED' : `ROUTE ${String(route.id).padStart(2, '0')} · ${route.difficulty}`}</div>
        <h3>${route.name}</h3>
        <p>${route.subtitle}</p>
        <div class="route-meta"><span>↗ ${route.distance} M</span><span>◷ ${route.time}</span><span>◆ ${route.reward} CREDITS</span></div>
      </div>
      <div class="route-action"><button ${unlocked ? '' : 'disabled'}>${done ? 'DRIVE AGAIN' : unlocked ? 'SELECT ROUTE' : 'LOCKED'}</button><span class="route-state">${done ? 'BEST RUN SAVED' : unlocked ? 'AVAILABLE' : `COMPLETE ROUTE ${route.id - 1}`}</span></div>`;
    const button = card.querySelector('button');
    if (unlocked) button.addEventListener('click', () => startRoute(route.id));
    list.appendChild(card);
  });
}

function startRoute(id) {
  const route = ROUTES.find(item => item.id === id);
  if (!route) return;
  if (id > 1 && !state.completed.includes(id - 1)) {
    toast(`COMPLETE ROUTE ${id - 1} TO UNLOCK THIS CLIMB`);
    return;
  }
  state.currentRoute = route;
  state.distance = 0;
  state.lateral = 0;
  state.speed = 0;
  state.brakeTemp = 68;
  state.engineTemp = 78;
  state.brakeFailed = false;
  state.engineRunning = true;
  state.routeTime = 0;
  state.peakBrake = state.brakeTemp;
  state.lastAlert = '';
  state.alertTimer = 0;
  state.cameraMode = 0;
  state.lastCheckpoint = '';
  state.mode = 'driving';
  state.gameStarted = true;
  state.keys.clear();
  Object.keys(state.touch).forEach(key => state.touch[key] = false);
  world.buildRoute(route);
  world.setCameraMode(0);
  world.updateBusPosition(0, 0, 0, true);
  $('hud-route-number').textContent = String(route.id).padStart(2, '0');
  $('hud-route-name').textContent = route.name;
  $('hud-destination').textContent = `DESTINATION · ${route.destination}`;
  $('hud-checkpoint').textContent = route.checkpoint;
  $('hud-distance').textContent = route.distance;
  $('brake-warning').textContent = 'BRAKE TEMPERATURE HIGH';
  $('engine-warning').textContent = 'ENGINE TEMPERATURE HIGH';
  $('brake-card').className = 'temp-card brake-card';
  $('engine-card').className = 'temp-card engine-card';
  $('alert-banner').classList.add('hidden');
  $('engine-stall-overlay').classList.add('hidden');
  $('game-hud').classList.remove('hidden');
  showScreen(null);
  $('top-career-label').textContent = `ROUTE ${String(route.id).padStart(2, '0')}`;
  if (audio.context && audio.context.state === 'suspended') audio.context.resume().catch(() => {});
  toast('ROUTE STARTED — KEEP AN EYE ON YOUR TEMPERATURES');
  updateHud(0, 0, 0);
}

function currentInputs() {
  const key = (...names) => names.some(name => state.keys.has(name));
  return {
    throttle: (key('KeyW', 'ArrowUp') || state.touch.throttle) ? 1 : 0,
    brake: (key('KeyS', 'ArrowDown') || state.touch.brake) ? 1 : 0,
    left: (key('KeyA', 'ArrowLeft') || state.touch.left) ? 1 : 0,
    right: (key('KeyD', 'ArrowRight') || state.touch.right) ? 1 : 0,
    handbrake: key('Space') ? 1 : 0
  };
}

function setAlert(message, seconds = 2.2) {
  if (state.lastAlert === message && state.alertTimer > 0) return;
  state.lastAlert = message;
  state.alertTimer = seconds;
  $('alert-text').textContent = message;
  $('alert-banner').classList.remove('hidden');
}

function updatePhysics(dt) {
  const route = state.currentRoute;
  if (!route || state.mode !== 'driving') return;
  const input = currentInputs();
  const info = world.updateBusPosition(state.distance, state.lateral, state.speed, false) || { slope: 0, height: 0 };
  const slope = info.slope || 0;
  const throttle = state.engineRunning ? input.throttle : 0;
  const brakeInput = Math.max(input.brake, input.handbrake * 0.55);
  const brakeHeatInput = Math.max(input.brake, input.handbrake * 0.85);

  // Engine temperature: sustained throttle and steep gradients create heat; lift off to cool.
  const load = throttle * (1.45 + Math.max(0, slope) * 5.2 + Math.max(0, 9 - state.speed) * 0.055);
  const engineCooling = state.engineRunning ? (throttle > 0 ? 0.38 : 1.45) : 3.1;
  state.engineTemp += (load - engineCooling) * dt;
  state.engineTemp = clamp(state.engineTemp, 35, 155);

  if (state.engineRunning && state.engineTemp >= 121) {
    state.engineRunning = false;
    setAlert('ENGINE OVERHEATED — ENGINE SHUT DOWN', 3.8);
    toast('ENGINE PROTECTION SHUTDOWN — LET IT COOL');
  } else if (!state.engineRunning && state.engineTemp <= 87) {
    state.engineRunning = true;
    setAlert('ENGINE COOLED — POWER RESTORED', 2.5);
    toast('ENGINE RESTARTED — TAKE IT EASY');
  }

  // Brake temperature rises quickly under braking and cools when the pedal is released.
  const brakeHeat = brakeHeatInput * (20 + state.speed * 0.85) * (input.handbrake ? 1.25 : 1);
  const brakeCooling = brakeHeatInput > 0 ? 0.55 : (2.8 + Math.max(0, state.speed) * 0.12);
  state.brakeTemp += (brakeHeat - brakeCooling) * dt;
  state.brakeTemp = clamp(state.brakeTemp, 30, 290);
  state.peakBrake = Math.max(state.peakBrake, state.brakeTemp);

  if (!state.brakeFailed && state.brakeTemp >= 215) {
    state.brakeFailed = true;
    setAlert('BRAKE FAILURE — SYSTEM TOO HOT', 4.5);
    toast('BRAKES HAVE FAILED — RELEASE THE BRAKE TO COOL THEM');
  } else if (state.brakeFailed && state.brakeTemp <= 105) {
    state.brakeFailed = false;
    setAlert('BRAKES COOLED — BRAKING RESTORED', 2.8);
    toast('BRAKE SYSTEM RECOVERED');
  } else if (!state.brakeFailed && state.brakeTemp >= 155 && state.brakeTemp - (state.brakeTemp - brakeHeat * dt) > 0) {
    if (Math.random() < dt * 0.45) setAlert('BRAKE FADE — BRAKING POWER REDUCED', 2.4);
  }

  // Engine power, gradient load, rolling resistance and braking.
  let engineForce = throttle * 4.1;
  if (state.engineTemp > 105) engineForce *= clamp(1 - (state.engineTemp - 105) / 45, 0.35, 1);
  const gravityLoad = slope * 9.81;
  const rollingResistance = 0.28 + state.speed * 0.028;
  const airDrag = state.speed * state.speed * 0.0031;
  let brakePower = 8.7;
  if (state.brakeTemp > 125) brakePower *= clamp(1 - (state.brakeTemp - 125) / 110, 0.08, 1);
  if (state.brakeFailed) brakePower = 0.12;
  if (input.handbrake && !state.brakeFailed) brakePower *= 1.28;

  let acceleration = engineForce - gravityLoad - rollingResistance - airDrag;
  if (brakeInput > 0) acceleration -= brakePower * brakeInput;
  state.speed = clamp(state.speed + acceleration * dt, 0, 25.5);
  if (!state.engineRunning && state.speed < 0.25) state.speed = 0;

  // The lateral offset is measured against the curving road centre line.
  const steering = input.right - input.left;
  const steerRate = 2.2 + state.speed * 0.23;
  state.lateral += steering * steerRate * dt;
  state.lateral = clamp(state.lateral, -7.3, 7.3);
  if (Math.abs(state.lateral) > 4.8) {
    state.speed = Math.max(0, state.speed - (Math.abs(state.lateral) > 6.3 ? 5.2 : 1.8) * dt);
    if (Math.random() < dt * 0.25) setAlert('OFF THE ASPHALT — STEER BACK TO THE ROAD', 1.9);
  }

  state.distance += state.speed * dt;
  state.routeTime += dt;
  state.hornCooldown = Math.max(0, state.hornCooldown - dt);

  if (state.alertTimer > 0) {
    state.alertTimer -= dt;
    if (state.alertTimer <= 0) $('alert-banner').classList.add('hidden');
  }
  if (state.distance >= world.length - 1) finishRoute();
}

function updateHud(delta, rpm, gear) {
  const route = state.currentRoute;
  if (!route) return;
  const progress = clamp(state.distance / world.length, 0, 1);
  const speedKmh = Math.round(state.speed * 3.6);
  const rpmValue = Math.round(rpm ?? (700 + state.speed * 120));
  $('speed-value').textContent = speedKmh;
  $('gear-value').textContent = gear ?? (speedKmh < 2 ? 'N' : String(clamp(Math.floor(speedKmh / 17) + 1, 1, 6)));
  $('rpm-value').textContent = rpmValue.toLocaleString('en-US');
  $('rpm-bar').style.width = `${clamp((rpmValue - 700) / 3100 * 100, 4, 100)}%`;
  $('hud-progress-label').textContent = `${Math.round(progress * 100)}%`;
  $('hud-progress').style.width = `${progress * 100}%`;
  $('hud-distance').textContent = Math.max(0, Math.ceil(world.length - state.distance)).toString();
  const altitude = Math.round(420 + world.basisAt(progress).point.y * 7.4);
  $('hud-altitude').textContent = `ALT ${altitude} M`;

  const bTemp = Math.round(state.brakeTemp);
  $('brake-temp').textContent = bTemp;
  $('brake-bar').style.width = `${clamp(bTemp / 245 * 100, 0, 100)}%`;
  $('brake-card').className = `temp-card brake-card ${bTemp >= 155 || state.brakeFailed ? 'danger' : bTemp >= 112 ? 'warning' : ''}`;
  $('brake-status').textContent = state.brakeFailed ? 'FAILED' : bTemp >= 180 ? 'CRITICAL' : bTemp >= 125 ? 'HOT' : bTemp >= 100 ? 'WARM' : 'COOL';
  $('brake-status').style.color = state.brakeFailed || bTemp >= 180 ? 'var(--red)' : bTemp >= 125 ? 'var(--orange)' : '#a5d1a9';
  $('brake-warning').textContent = state.brakeFailed ? 'BRAKES FAILED — COOLING' : bTemp >= 180 ? 'BRAKE FAILURE IMMINENT' : 'BRAKE TEMPERATURE HIGH';

  const eTemp = Math.round(state.engineTemp);
  $('engine-temp').textContent = eTemp;
  $('engine-bar').style.width = `${clamp(eTemp / 140 * 100, 0, 100)}%`;
  $('engine-card').className = `temp-card engine-card ${eTemp >= 108 || !state.engineRunning ? 'danger' : eTemp >= 96 ? 'warning' : ''}`;
  $('engine-status').textContent = !state.engineRunning ? 'STOPPED' : eTemp >= 112 ? 'CRITICAL' : eTemp >= 96 ? 'HOT' : 'NORMAL';
  $('engine-status').style.color = !state.engineRunning || eTemp >= 112 ? 'var(--red)' : eTemp >= 96 ? 'var(--orange)' : '#a5d1a9';
  $('engine-warning').textContent = !state.engineRunning ? 'ENGINE STOPPED — COOLING' : 'ENGINE TEMPERATURE HIGH';
  $('engine-stall-overlay').classList.toggle('hidden', state.engineRunning);
  $('stall-temp').textContent = eTemp;

  const driveMessage = !state.engineRunning ? 'ENGINE COOLING DOWN' : state.brakeFailed ? 'BRAKE FAILURE — BE CAREFUL' : bTemp >= 155 ? 'BRAKES NEED A REST' : eTemp >= 105 ? 'ENGINE RUNNING HOT' : Math.abs(state.lateral) > 4.8 ? 'GET BACK ON THE ROAD' : state.speed < 1 ? 'READY TO CLIMB' : state.speed < 7 ? 'PULLING UPHILL' : 'KEEP CLIMBING';
  $('drive-message').textContent = driveMessage;
  const lights = document.querySelectorAll('.drive-lights i');
  const load = state.speed / 25.5;
  lights.forEach((light, i) => light.classList.toggle('active', load >= (i + 1) / 3 || (!state.engineRunning && i === 0)));
  const throttle = currentInputs().throttle;
  const rpm = 700 + state.speed * 110 + throttle * 650 + Math.max(0, world.basisAt(progress).tangent.y) * 450;
  const gears = speedKmh < 3 ? 'N' : String(clamp(Math.floor(speedKmh / 15) + 1, 1, 6));
  if (rpm !== undefined) {
    $('rpm-value').textContent = Math.round(rpm).toLocaleString('en-US');
    $('rpm-bar').style.width = `${clamp((rpm - 700) / 3100 * 100, 4, 100)}%`;
    $('gear-value').textContent = gears;
  }
  // Checkpoint label changes as the coach climbs.
  const checkpoint = progress < .33 ? 'LOWER PASS' : progress < .72 ? route.checkpoint : route.destination;
  $('hud-checkpoint').textContent = checkpoint;
}

function finishRoute() {
  if (state.mode !== 'driving') return;
  state.mode = 'result';
  state.speed = 0;
  state.distance = world.length;
  if (!state.completed.includes(state.currentRoute.id)) state.completed.push(state.currentRoute.id);
  state.completed.sort((a, b) => a - b);
  state.resultEarned = state.currentRoute.reward;
  state.credits += state.resultEarned;
  saveProgress();
  $('result-route-name').textContent = state.currentRoute.name;
  const mins = Math.floor(state.routeTime / 60).toString().padStart(2, '0');
  const secs = Math.floor(state.routeTime % 60).toString().padStart(2, '0');
  $('result-time').textContent = `${mins}:${secs}`;
  $('result-credits').textContent = `+${state.resultEarned}`;
  $('result-brakes').textContent = `${Math.round(state.peakBrake)}°`;
  $('next-route-btn').querySelector('span').textContent = state.currentRoute.id === ROUTES.length ? 'CAREER COMPLETE' : 'CONTINUE CAREER';
  $('game-hud').classList.add('hidden');
  showScreen('result');
  updateCareerUI();
  $('top-career-label').textContent = 'ROUTE COMPLETE';
}

function pauseGame() {
  if (state.mode !== 'driving') return;
  state.mode = 'paused';
  state.keys.clear();
  Object.keys(state.touch).forEach(key => state.touch[key] = false);
  showScreen('pause');
}
function resumeGame() {
  if (state.mode !== 'paused') return;
  state.mode = 'driving';
  showScreen(null);
  state.lastTime = performance.now();
}
function restartRoute() {
  if (!state.currentRoute) return;
  startRoute(state.currentRoute.id);
}

// A very small optional synthesized sound bed; no external audio files are required.
const audio = { context: null, oscillator: null, gain: null, horn: null };
function initAudio() {
  if (audio.context) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  try {
    audio.context = new AudioContext();
    audio.oscillator = audio.context.createOscillator();
    audio.gain = audio.context.createGain();
    audio.oscillator.type = 'sawtooth';
    audio.oscillator.frequency.value = 42;
    audio.gain.gain.value = 0;
    audio.oscillator.connect(audio.gain).connect(audio.context.destination);
    audio.oscillator.start();
  } catch (error) { console.warn('Audio unavailable in this browser.', error); }
}
function updateAudio() {
  if (!audio.context || !audio.oscillator) return;
  const now = audio.context.currentTime;
  const active = state.mode === 'driving' && state.soundOn && state.engineRunning;
  audio.gain.gain.setTargetAtTime(active ? 0.018 : 0, now, 0.15);
  audio.oscillator.frequency.setTargetAtTime(36 + state.speed * 2.2, now, 0.12);
}
function honk() {
  if (state.mode !== 'driving' || state.hornCooldown > 0) return;
  state.hornCooldown = 1.1;
  if (!state.soundOn) { toast('HONK'); return; }
  initAudio();
  if (!audio.context) return;
  const osc = audio.context.createOscillator();
  const gain = audio.context.createGain();
  osc.type = 'square'; osc.frequency.value = 330;
  gain.gain.setValueAtTime(0.06, audio.context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.context.currentTime + 0.22);
  osc.connect(gain).connect(audio.context.destination);
  osc.start(); osc.stop(audio.context.currentTime + 0.23);
}

// Navigation and buttons.
$('play-btn').addEventListener('click', () => { initAudio(); showCareer(); });
$('brand-home').addEventListener('click', () => { if (state.mode === 'driving') pauseGame(); else showHome(); });
$('career-back').addEventListener('click', showHome);
$('how-btn').addEventListener('click', () => showScreen('how'));
$('how-back').addEventListener('click', showHome);
$('how-play').addEventListener('click', () => { initAudio(); showCareer(); });
$('resume-btn').addEventListener('click', resumeGame);
$('pause-btn').addEventListener('click', pauseGame);
$('restart-btn').addEventListener('click', restartRoute);
$('quit-btn').addEventListener('click', showCareer);
$('next-route-btn').addEventListener('click', showCareer);
$('result-home-btn').addEventListener('click', showCareer);
$('sound-btn').addEventListener('click', () => {
  state.soundOn = !state.soundOn;
  $('sound-icon').textContent = state.soundOn ? '♪' : '♫̸';
  $('sound-btn').style.color = state.soundOn ? 'var(--ink)' : 'var(--orange)';
  if (state.soundOn) initAudio();
  updateAudio();
  toast(state.soundOn ? 'SOUND ON' : 'SOUND OFF');
});

// Keyboard input.
const handled = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','Escape','KeyC','KeyH']);
window.addEventListener('keydown', (event) => {
  if (handled.has(event.code)) event.preventDefault();
  if (event.repeat && ['Escape','KeyC','KeyH'].includes(event.code)) return;
  state.keys.add(event.code);
  if (event.code === 'Escape') {
    if (state.mode === 'driving') pauseGame();
    else if (state.mode === 'paused') resumeGame();
  }
  if (event.code === 'KeyC' && state.mode === 'driving') {
    state.cameraMode = (state.cameraMode + 1) % 2;
    world.setCameraMode(state.cameraMode);
    toast(state.cameraMode === 0 ? 'CHASE CAMERA' : 'COCKPIT CAMERA');
  }
  if (event.code === 'KeyH') honk();
});
window.addEventListener('keyup', (event) => state.keys.delete(event.code));
window.addEventListener('blur', () => {
  state.keys.clear();
  Object.keys(state.touch).forEach(key => state.touch[key] = false);
  if (state.mode === 'driving') pauseGame();
});

// Mobile touch controls.
document.querySelectorAll('[data-control]').forEach(button => {
  const name = button.dataset.control;
  const down = (event) => { event.preventDefault(); state.touch[name] = true; button.setPointerCapture?.(event.pointerId); };
  const up = (event) => { event.preventDefault(); state.touch[name] = false; };
  button.addEventListener('pointerdown', down);
  button.addEventListener('pointerup', up);
  button.addEventListener('pointercancel', up);
  button.addEventListener('lostpointercapture', up);
});

function frame(now) {
  requestAnimationFrame(frame);
  const dt = state.lastTime ? Math.min((now - state.lastTime) / 1000, 0.05) : 0.016;
  state.lastTime = now;
  if (state.mode === 'driving') {
    updatePhysics(dt);
    if (state.mode === 'driving') {
      world.render(dt, state.distance, state.lateral, state.speed);
      updateHud(dt);
    }
  } else if (state.mode === 'paused') {
    // Freeze the bus in place while the pause overlay is open.
    world.render(0, state.distance, state.lateral, 0);
  } else if (state.mode === 'menu' || state.mode === 'career' || state.mode === 'how' || state.mode === 'result') {
    world.renderMenu(now);
  }
  updateAudio();
}
requestAnimationFrame(frame);

// Keep initial menu controls accessible if the browser blocks storage or audio.
showHome();
updateCareerUI();
