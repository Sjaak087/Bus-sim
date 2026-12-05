import { MountainWorld } from './world.js';
import { ROUTES } from './routes.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const STORAGE_KEY = 'mountainBusCareer_v3';
const LEGACY_STORAGE_KEY = 'mountainBusCareer_v2';

const state = {
  mode: 'menu', currentRoute: null,
  distance: 0, lateral: 0, speed: 0, steering: 0,
  brakeTemp: 68, engineTemp: 78, brakeFailed: false, engineRunning: true,
  routeTime: 0, peakBrake: 68, credits: 0, completed: [],
  keys: new Set(), touch: { left: false, right: false, throttle: false, brake: false, handbrake: false },
  soundOn: true, lastAlert: '', alertTimer: 0, toastTimer: 0,
  cameraMode: 0, lastTime: 0, resultEarned: 0, hornCooldown: 0,
  gearMode: 'D', passengersWaiting: 0, passengersOnboard: 0,
  pickupDistance: 34, destinationDistance: 0, pickupComplete: false,
  destinationReached: false, interaction: null, stopWarningCooldown: 0, offroadTimer: 0
};

function loadSave() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY) || '{}');
    if (Array.isArray(saved.completed)) state.completed = saved.completed.filter(id => Number.isInteger(id) && id >= 1 && id <= 25);
    if (Number.isFinite(saved.credits)) state.credits = Math.max(0, Math.floor(saved.credits));
  } catch (error) { console.info('Career save unavailable; starting a new career.', error); }
}
function saveProgress() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ completed: state.completed, credits: state.credits })); }
  catch (error) { console.warn('Career progress could not be saved in this browser.', error); }
}
loadSave();
const world = new MountainWorld($('scene-root'));
world.buildRoute(ROUTES[0]);

function showScreen(name) {
  for (const screen of document.querySelectorAll('.screen')) screen.classList.remove('active');
  if (name) $(name + '-screen').classList.add('active');
}
function showCareer() {
  state.mode = 'career'; $('game-hud').classList.add('hidden'); showScreen('career'); updateCareerUI(); $('top-career-label').textContent = 'CAREER MODE';
}
function showHome() {
  state.mode = 'menu'; $('game-hud').classList.add('hidden'); showScreen('home'); $('top-career-label').textContent = 'CAREER MODE';
}
function toast(message) {
  const el = $('toast'); el.textContent = message; el.classList.add('show');
  clearTimeout(state.toastTimer); state.toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}
function updateCareerUI() {
  const completeCount = state.completed.length;
  $('career-complete').textContent = completeCount;
  $('career-progress-bar').style.width = `${completeCount / ROUTES.length * 100}%`;
  $('career-credits').textContent = state.credits.toLocaleString('en-US');
  const list = $('route-list'); list.innerHTML = '';
  ROUTES.forEach(route => {
    const done = state.completed.includes(route.id);
    const unlocked = route.id === 1 || state.completed.includes(route.id - 1);
    const card = document.createElement('article');
    card.className = `route-card ${unlocked ? 'available' : 'locked'}`;
    card.innerHTML = `
      <div class="route-thumb"><span class="route-number">${String(route.id).padStart(2, '0')}</span><i class="thumb-road"></i></div>
      <div class="route-copy"><div class="route-kicker">${done ? '✓ ROUTE COMPLETED' : `LEVEL ${String(route.id).padStart(2, '0')} / 25 · ${route.difficulty}`}</div>
      <h3>${route.name}</h3><p>${route.subtitle}</p>
      <div class="route-meta"><span>↗ ${route.distance} M</span><span>♙ ${route.passengers} PASSENGERS</span><span>◆ ${route.reward} CREDITS</span><span>▰ ${route.shortTag}</span></div></div>
      <div class="route-action"><button ${unlocked ? '' : 'disabled'}>${done ? 'DRIVE AGAIN' : unlocked ? 'SELECT ROUTE' : 'LOCKED'}</button><span class="route-state">${done ? 'BEST RUN SAVED' : unlocked ? 'AVAILABLE' : `COMPLETE ROUTE ${route.id - 1}`}</span></div>`;
    const button = card.querySelector('button');
    if (unlocked) button.addEventListener('click', () => startRoute(route.id));
    list.appendChild(card);
  });
}

function clearInputs() {
  state.keys.clear();
  Object.keys(state.touch).forEach(key => { state.touch[key] = false; });
}
function startRoute(id) {
  const route = ROUTES.find(item => item.id === id);
  if (!route) return;
  if (id > 1 && !state.completed.includes(id - 1)) { toast(`COMPLETE ROUTE ${id - 1} TO UNLOCK THIS CLIMB`); return; }
  state.currentRoute = route;
  state.distance = 0; state.lateral = 0; state.speed = 0; state.steering = 0;
  state.brakeTemp = 68; state.engineTemp = 78; state.brakeFailed = false; state.engineRunning = true;
  state.routeTime = 0; state.peakBrake = state.brakeTemp; state.lastAlert = ''; state.alertTimer = 0;
  state.cameraMode = 0; state.gearMode = 'D'; state.passengersWaiting = route.passengers;
  state.passengersOnboard = 0; state.pickupDistance = 34; state.destinationDistance = 0;
  state.pickupComplete = false; state.destinationReached = false; state.interaction = null; state.stopWarningCooldown = 0; state.offroadTimer = 0;
  state.mode = 'driving'; clearInputs();
  // Build the selected route first: each route has a different Catmull-Rom curve length.
  // Calculate the terminal stop only after world.length belongs to this route.
  world.buildRoute(route);
  state.destinationDistance = Math.max(0, world.length - 18);
  world.setCameraMode(0); world.setBusPassengers(0); world.setPickupPassengersVisible(true); world.setTerminalPassengersVisible(false); world.setDoorOpen(false); world.setGearMode('D');
  world.updateBusPosition(0, 0, 0, 0, true);
  $('hud-route-number').textContent = String(route.id).padStart(2, '0');
  $('hud-route-name').textContent = `${route.name} · ${route.surfaceLabel}`; $('hud-destination').textContent = `DESTINATION · ${route.destination}`;
  $('hud-checkpoint').textContent = 'PASSENGER PICKUP'; $('hud-distance').textContent = String(route.distance);
  $('brake-warning').textContent = 'BRAKE TEMPERATURE HIGH'; $('engine-warning').textContent = 'ENGINE TEMPERATURE HIGH';
  $('brake-card').className = 'temp-card brake-card'; $('engine-card').className = 'temp-card engine-card';
  $('alert-banner').classList.add('hidden'); $('engine-stall-overlay').classList.add('hidden');
  $('game-hud').classList.remove('hidden'); showScreen(null);
  $('top-career-label').textContent = `ROUTE ${String(route.id).padStart(2, '0')}`;
  if (audio.context && audio.context.state === 'suspended') audio.context.resume().catch(() => {});
  toast('SHIFT INTO GEAR, COLLECT YOUR PASSENGERS AND DELIVER THEM SAFELY');
  updateHud();
}

function currentInputs() {
  const key = (...names) => names.some(name => state.keys.has(name));
  return {
    throttle: (key('KeyW', 'ArrowUp') || state.touch.throttle) ? 1 : 0,
    brake: (key('KeyS', 'ArrowDown') || state.touch.brake) ? 1 : 0,
    left: (key('KeyA', 'ArrowLeft') || state.touch.left) ? 1 : 0,
    right: (key('KeyD', 'ArrowRight') || state.touch.right) ? 1 : 0,
    handbrake: (key('Space') || state.touch.handbrake) ? 1 : 0
  };
}
function setAlert(message, seconds = 2.6) {
  if (state.lastAlert === message && state.alertTimer > 0) return;
  state.lastAlert = message; state.alertTimer = seconds;
  $('alert-text').textContent = message; $('alert-banner').classList.remove('hidden');
}

function toggleReverse() {
  if (state.mode !== 'driving' || state.interaction) return;
  if (Math.abs(state.speed) > 0.8) { toast('STOP THE BUS COMPLETELY BEFORE CHANGING DIRECTION'); return; }
  state.gearMode = state.gearMode === 'D' ? 'R' : 'D';
  world.setGearMode(state.gearMode);
  toast(state.gearMode === 'R' ? 'REVERSE GEAR SELECTED — CHECK BEHIND YOU' : 'DRIVE GEAR SELECTED');
  updateHud();
}

function interactAtStop() {
  if (state.mode !== 'driving' || state.interaction) return;
  if (Math.abs(state.speed) > 0.75) { setAlert('STOP THE BUS BEFORE OPENING THE DOORS'); return; }
  if (!state.pickupComplete && Math.abs(state.distance - state.pickupDistance) <= 11 && Math.abs(state.lateral) <= 5.2) {
    state.interaction = { type: 'boarding', timer: 3.6 };
    world.setDoorOpen(true); world.setBrakeLights(true);
    setAlert('PASSENGERS ARE BOARDING — PLEASE WAIT', 3.8);
    toast('DOORS OPEN · PASSENGERS BOARDING');
    return;
  }
  if (state.pickupComplete && state.destinationReached && Math.abs(state.distance - state.destinationDistance) <= 5 && state.passengersOnboard > 0) {
    state.interaction = { type: 'unloading', timer: 4.4 };
    world.setDoorOpen(true); world.setBrakeLights(true);
    setAlert('DESTINATION REACHED — PASSENGERS GETTING OFF', 4.4);
    toast('DOORS OPEN · UNLOADING PASSENGERS');
    return;
  }
  if (!state.pickupComplete) {
    const delta = state.pickupDistance - state.distance;
    if (Math.abs(delta) > 11) toast(delta > 0 ? `PASSENGER STOP IS ${Math.ceil(delta)} METRES AHEAD` : 'YOU MISSED THE STOP — SELECT REVERSE AND BACK UP');
    else toast('STOP THE BUS CLOSER TO THE PASSENGER PLATFORM');
  } else if (!state.destinationReached) {
    toast(`CONTINUE TO ${state.currentRoute.destination}`);
  } else {
    toast('NO PASSENGERS ON BOARD — RETURN TO THE PICKUP STOP');
  }
}

function updateTemperatures(dt, input, movingSpeed) {
  const throttle = state.engineRunning ? input.throttle : 0;
  const slope = world.basisAt(clamp(state.distance / world.length, 0, 1)).tangent.y;
  const engineLoad = throttle * (0.85 + Math.max(0, slope) * 7.8 + Math.max(0, 7 - Math.abs(movingSpeed)) * 0.045);
  const engineCooling = state.engineRunning ? (throttle > 0 ? 0.62 : 1.75 + Math.abs(movingSpeed) * 0.028) : 3.8;
  state.engineTemp = clamp(state.engineTemp + (engineLoad - engineCooling) * dt, 35, 155);

  // Brake friction only creates heat while the bus is actually moving. Holding a pedal at a standstill cannot cook the brakes.
  const brakePressure = Math.max(input.brake, input.handbrake * 0.92);
  const frictionSpeed = Math.max(0, Math.abs(movingSpeed) - 0.35);
  const brakeHeat = brakePressure * frictionSpeed * (0.45 + frictionSpeed * 0.028);
  const brakeCooling = Math.abs(movingSpeed) > 0.5 ? 1.7 + Math.abs(movingSpeed) * 0.13 : 4.4;
  state.brakeTemp = clamp(state.brakeTemp + (brakeHeat - brakeCooling) * dt, 30, 290);
  state.peakBrake = Math.max(state.peakBrake, state.brakeTemp);

  if (state.engineRunning && state.engineTemp >= 122) {
    state.engineRunning = false; setAlert('ENGINE OVERHEATED — ENGINE SHUT DOWN', 4.2); toast('ENGINE PROTECTION SHUTDOWN — LET IT COOL');
  } else if (!state.engineRunning && state.engineTemp <= 86) {
    state.engineRunning = true; setAlert('ENGINE COOLED — POWER RESTORED', 3); toast('ENGINE RESTARTED — TAKE IT EASY');
  }
  if (!state.brakeFailed && state.brakeTemp >= 226) {
    state.brakeFailed = true; setAlert('BRAKE FAILURE — SYSTEM TOO HOT', 4.5); toast('BRAKES HAVE FAILED — RELEASE THE BRAKE TO COOL THEM');
  } else if (state.brakeFailed && state.brakeTemp <= 108) {
    state.brakeFailed = false; setAlert('BRAKES COOLED — BRAKING RESTORED', 3); toast('BRAKE SYSTEM RECOVERED');
  } else if (!state.brakeFailed && state.brakeTemp >= 155 && Math.random() < dt * 0.32) {
    setAlert('BRAKE FADE — BRAKING POWER REDUCED', 2.4);
  }
}

function updatePhysics(dt) {
  if (!state.currentRoute || state.mode !== 'driving') return;
  const input = currentInputs();
  if (state.interaction) {
    state.speed = 0;
    updateTemperatures(dt, { throttle: 0, brake: 0, handbrake: 0 }, 0);
    state.interaction.timer -= dt;
    if (state.interaction.timer <= 0) {
      if (state.interaction.type === 'boarding') {
        state.pickupComplete = true;
        state.passengersOnboard = state.passengersWaiting;
        state.passengersWaiting = 0;
        world.setBusPassengers(state.passengersOnboard);
        world.setPickupPassengersVisible(false);
        toast(`${state.passengersOnboard} PASSENGERS ON BOARD — DRIVE CAREFULLY`);
        setAlert('PASSENGERS ON BOARD — DELIVER THEM TO THE TERMINAL', 3.2);
      } else if (state.interaction.type === 'unloading') {
        state.passengersOnboard = 0;
        world.setBusPassengers(0);
        world.setTerminalPassengersVisible(true);
        world.setDoorOpen(false);
        state.interaction = null;
        finishRoute();
        return;
      }
      state.interaction = null;
      world.setDoorOpen(false);
      world.setBrakeLights(false);
    }
    state.routeTime += dt;
    return;
  }

  const gearSign = state.gearMode === 'R' ? -1 : 1;
  const throttle = state.engineRunning ? input.throttle : 0;
  const brakePressure = Math.max(input.brake, input.handbrake * 0.9);
  const slope = world.basisAt(clamp(state.distance / world.length, 0, 1)).tangent.y;
  updateTemperatures(dt, input, state.speed);

  const speedAbs = Math.abs(state.speed);
  let engineForce = throttle * (state.gearMode === 'R' ? 3.0 : 4.95);
  if (state.engineTemp > 105) engineForce *= clamp(1 - (state.engineTemp - 105) / 42, 0.22, 1);
  if (!state.engineRunning) engineForce = 0;
  const rolling = speedAbs > 0.12 ? Math.sign(state.speed) * (0.32 + speedAbs * 0.018) : 0;
  const airDrag = state.speed * speedAbs * 0.0033;
  let acceleration = gearSign * engineForce - slope * 9.81 - rolling - airDrag;

  let brakePower = 9.8;
  if (state.brakeTemp > 125) brakePower *= clamp(1 - (state.brakeTemp - 125) / 145, 0.06, 1);
  if (state.brakeFailed) brakePower = 0.08;
  if (input.handbrake && !state.brakeFailed) brakePower *= 1.35;
  if (brakePressure > 0) {
    const direction = Math.abs(state.speed) > 0.18 ? Math.sign(state.speed) : gearSign;
    acceleration -= direction * brakePower * brakePressure;
  }
  if (brakePressure > 0 && Math.abs(state.speed) < 0.3) acceleration = 0;
  const previousSpeed = state.speed;
  state.speed = clamp(state.speed + acceleration * dt, -6.5, 19.5);
  if (previousSpeed !== 0 && Math.sign(previousSpeed) !== Math.sign(state.speed) && brakePressure > 0) state.speed = 0;
  if (Math.abs(state.speed) < 0.045 && throttle === 0) state.speed = 0;
  if (state.gearMode === 'D' && state.speed < -6.5) state.speed = -6.5;
  if (state.gearMode === 'R' && state.speed > 0.2 && throttle > 0) state.speed = 0;

  // A spring-loaded steering column moves back toward centre; front wheels and steering wheel follow it.
  const steerInput = input.right - input.left;
  const targetSteer = steerInput * 0.52;
  state.steering += (targetSteer - state.steering) * Math.min(1, dt * (steerInput ? 4.4 : 2.2));
  const lateralVelocity = state.speed * Math.sin(state.steering) * 0.31;
  const roadHalfWidth = state.currentRoute.roadHalfWidth || 4.95;
  const shoulderLimit = roadHalfWidth + 1.9;
  state.lateral = clamp(state.lateral + lateralVelocity * dt, -shoulderLimit - 1.2, shoulderLimit + 1.2);
  if (Math.abs(state.lateral) > roadHalfWidth - 0.15) {
    state.speed *= Math.max(0, 1 - dt * (Math.abs(state.lateral) > shoulderLimit ? 1.55 : 0.55));
    if (Math.random() < dt * 0.42) setAlert('DANGER — BUS IS LEAVING THE ROAD', 2.1);
  }
  if (Math.abs(state.lateral) > shoulderLimit && Math.abs(state.speed) > 4.5) state.offroadTimer += dt;
  else state.offroadTimer = Math.max(0, state.offroadTimer - dt * 1.6);
  if (state.offroadTimer > 1.35) { failRoute(); return; }

  state.distance += state.speed * dt;
  if (state.distance <= 0 && state.speed < 0) { state.distance = 0; state.speed = 0; }
  else state.distance = clamp(state.distance, 0, world.length);
  // The terminal is a proper stop zone. You must unload passengers before the route pays out.
  if (state.speed > 0 && state.distance >= state.destinationDistance) {
    state.distance = state.destinationDistance;
    state.speed = 0;
    state.destinationReached = true;
    world.setBrakeLights(true);
    setAlert(state.pickupComplete ? 'TERMINAL ARRIVAL — PRESS E TO UNLOAD PASSENGERS' : 'NO PASSENGERS ON BOARD — REVERSE TO THE PICKUP STOP', 4);
    toast(state.pickupComplete ? 'ARRIVED AT TERMINAL · PRESS E TO OPEN DOORS' : 'YOU MISSED THE PICKUP · SELECT R TO REVERSE');
  }
  if (state.destinationReached && state.distance < state.destinationDistance - 2) {
    state.destinationReached = false; world.setBrakeLights(false);
  }

  state.routeTime += dt;
  state.hornCooldown = Math.max(0, state.hornCooldown - dt);
  state.stopWarningCooldown = Math.max(0, state.stopWarningCooldown - dt);
  if (state.alertTimer > 0) { state.alertTimer -= dt; if (state.alertTimer <= 0) $('alert-banner').classList.add('hidden'); }
  world.setBrakeLights(brakePressure > 0 || state.destinationReached || state.brakeFailed);
}

function updateStopHud() {
  let stopText = '';
  let checkpoint = '';
  let remaining = 0;
  if (!state.pickupComplete) {
    const delta = state.pickupDistance - state.distance;
    remaining = Math.max(0, Math.ceil(Math.abs(delta)));
    if (Math.abs(delta) <= 11) { stopText = Math.abs(state.speed) < 0.75 ? 'PRESS E · BOARD' : 'STOP BUS · BOARDING'; checkpoint = 'PASSENGER PICKUP'; }
    else if (delta > 0) { stopText = 'PICKUP STOP AHEAD'; checkpoint = 'PASSENGER PICKUP'; }
    else { stopText = 'MISSED STOP · REVERSE'; checkpoint = 'REVERSE TO PICKUP'; }
  } else if (!state.destinationReached) {
    remaining = Math.max(0, Math.ceil(state.destinationDistance - state.distance));
    stopText = remaining < 75 ? 'TERMINAL AHEAD · SLOW DOWN' : `${state.passengersOnboard} PASSENGERS ON BOARD`;
    checkpoint = remaining < 75 ? 'DESTINATION TERMINAL' : state.currentRoute.checkpoint;
  } else {
    remaining = 0; stopText = state.passengersOnboard ? 'PRESS E · UNLOAD' : 'PASSENGERS DELIVERED'; checkpoint = state.currentRoute.destination;
  }
  $('passenger-count').textContent = state.passengersOnboard;
  $('waiting-count').textContent = state.pickupComplete ? '0' : state.passengersWaiting;
  $('passenger-bar-fill').style.width = `${state.currentRoute.passengers ? state.passengersOnboard / state.currentRoute.passengers * 100 : 0}%`;
  $('stop-instruction').textContent = stopText;
  $('hud-checkpoint').textContent = checkpoint;
  $('hud-distance').textContent = remaining.toString();
}

function updateHud() {
  const route = state.currentRoute;
  if (!route) return;
  const progress = clamp(state.distance / world.length, 0, 1);
  const speedKmh = Math.round(Math.abs(state.speed) * 3.6);
  const input = currentInputs();
  const rpmValue = Math.round(state.engineRunning ? 690 + Math.abs(state.speed) * 98 + input.throttle * 1120 + Math.max(0, world.basisAt(progress).tangent.y) * 520 : 0);
  const gearText = state.gearMode === 'R' ? 'R' : (speedKmh < 3 ? 'D1' : `D${clamp(Math.floor(speedKmh / 17) + 1, 1, 6)}`);
  $('speed-value').textContent = speedKmh;
  $('gear-value').textContent = gearText;
  $('rpm-value').textContent = rpmValue.toLocaleString('en-US');
  $('rpm-bar').style.width = `${clamp((rpmValue - 650) / 3300 * 100, 0, 100)}%`;
  $('speed-needle').style.transform = `rotate(${-135 + clamp(speedKmh / 100, 0, 1) * 270}deg)`;
  $('transmission-mode').textContent = state.gearMode === 'R' ? 'REVERSE' : 'DRIVE';
  $('steering-indicator').style.transform = `translateX(${state.steering / 0.52 * 18}px)`;
  $('hud-progress-label').textContent = `${Math.round(progress * 100)}%`;
  $('hud-progress').style.width = `${progress * 100}%`;
  const altitude = Math.round(420 + world.basisAt(progress).point.y * 7.4);
  $('hud-altitude').textContent = `ALT ${altitude} M`;

  const bTemp = Math.round(state.brakeTemp);
  $('brake-temp').textContent = bTemp; $('brake-bar').style.width = `${clamp(bTemp / 245 * 100, 0, 100)}%`;
  $('brake-card').className = `temp-card brake-card ${bTemp >= 155 || state.brakeFailed ? 'danger' : bTemp >= 112 ? 'warning' : ''}`;
  $('brake-status').textContent = state.brakeFailed ? 'FAILED' : bTemp >= 180 ? 'CRITICAL' : bTemp >= 125 ? 'HOT' : bTemp >= 100 ? 'WARM' : 'COOL';
  $('brake-status').style.color = state.brakeFailed || bTemp >= 180 ? 'var(--red)' : bTemp >= 125 ? 'var(--orange)' : '#a5d1a9';
  $('brake-warning').textContent = state.brakeFailed ? 'BRAKES FAILED — COOLING' : bTemp >= 180 ? 'BRAKE FAILURE IMMINENT' : 'BRAKE TEMPERATURE HIGH';

  const eTemp = Math.round(state.engineTemp);
  $('engine-temp').textContent = eTemp; $('engine-bar').style.width = `${clamp(eTemp / 140 * 100, 0, 100)}%`;
  $('engine-card').className = `temp-card engine-card ${eTemp >= 108 || !state.engineRunning ? 'danger' : eTemp >= 96 ? 'warning' : ''}`;
  $('engine-status').textContent = !state.engineRunning ? 'STOPPED' : eTemp >= 112 ? 'CRITICAL' : eTemp >= 96 ? 'HOT' : 'NORMAL';
  $('engine-status').style.color = !state.engineRunning || eTemp >= 112 ? 'var(--red)' : eTemp >= 96 ? 'var(--orange)' : '#a5d1a9';
  $('engine-warning').textContent = !state.engineRunning ? 'ENGINE STOPPED — COOLING' : 'ENGINE TEMPERATURE HIGH';
  $('engine-stall-overlay').classList.toggle('hidden', state.engineRunning);
  $('stall-temp').textContent = eTemp;

  const driveMessage = state.interaction ? (state.interaction.type === 'boarding' ? 'PASSENGERS BOARDING' : 'PASSENGERS UNLOADING') : !state.engineRunning ? 'ENGINE COOLING DOWN' : state.brakeFailed ? 'BRAKE FAILURE — BE CAREFUL' : bTemp >= 155 ? 'BRAKES NEED A REST' : eTemp >= 105 ? 'ENGINE RUNNING HOT' : Math.abs(state.lateral) > (route.roadHalfWidth || 4.95) - 0.15 ? 'GET BACK ON THE ROAD' : state.destinationReached ? 'TERMINAL · OPEN DOORS' : Math.abs(state.speed) < 1 ? 'READY TO CLIMB' : state.gearMode === 'R' ? 'REVERSING — CHECK MIRRORS' : Math.abs(state.speed) < 7 ? 'PULLING UPHILL' : 'KEEP CLIMBING';
  $('drive-message').textContent = driveMessage;
  const lights = document.querySelectorAll('.drive-lights i');
  const load = Math.abs(state.speed) / 19.5;
  lights.forEach((light, i) => light.classList.toggle('active', load >= (i + 1) / 3 || (!state.engineRunning && i === 0)));
  updateStopHud();
}

function failRoute() {
  if (state.mode !== 'driving') return;
  state.mode = 'failed'; state.speed = 0; clearInputs(); world.setBrakeLights(false); world.setDoorOpen(false);
  $('game-hud').classList.add('hidden'); showScreen('failed'); $('top-career-label').textContent = 'ROUTE INCIDENT';
}

function finishRoute() {
  if (state.mode !== 'driving' || !state.destinationReached || state.passengersOnboard > 0) return;
  state.mode = 'result'; state.speed = 0; state.distance = state.destinationDistance;
  if (!state.completed.includes(state.currentRoute.id)) state.completed.push(state.currentRoute.id);
  state.completed.sort((a, b) => a - b);
  state.resultEarned = state.currentRoute.reward; state.credits += state.resultEarned; saveProgress();
  $('result-route-name').textContent = state.currentRoute.name;
  $('result-time').textContent = `${Math.floor(state.routeTime / 60).toString().padStart(2, '0')}:${Math.floor(state.routeTime % 60).toString().padStart(2, '0')}`;
  $('result-credits').textContent = `+${state.resultEarned}`;
  $('result-brakes').textContent = `${Math.round(state.peakBrake)}°`;
  $('result-passengers').textContent = state.currentRoute.passengers;
  $('next-route-btn').querySelector('span').textContent = state.currentRoute.id === ROUTES.length ? 'CAREER COMPLETE' : 'CONTINUE CAREER';
  $('game-hud').classList.add('hidden'); showScreen('result'); updateCareerUI(); $('top-career-label').textContent = 'ROUTE COMPLETE';
  toast('ALL PASSENGERS DELIVERED — ROUTE COMPLETE');
}
function pauseGame() {
  if (state.mode !== 'driving') return;
  state.mode = 'paused'; clearInputs(); showScreen('pause');
}
function resumeGame() { if (state.mode !== 'paused') return; state.mode = 'driving'; showScreen(null); state.lastTime = performance.now(); }
function restartRoute() { if (state.currentRoute) startRoute(state.currentRoute.id); }

const audio = { context: null, oscillator: null, gain: null };
function initAudio() {
  if (audio.context) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  try {
    audio.context = new AudioContext(); audio.oscillator = audio.context.createOscillator(); audio.gain = audio.context.createGain();
    audio.oscillator.type = 'sawtooth'; audio.oscillator.frequency.value = 42; audio.gain.gain.value = 0;
    audio.oscillator.connect(audio.gain).connect(audio.context.destination); audio.oscillator.start();
  } catch (error) { console.warn('Audio unavailable.', error); }
}
function updateAudio() {
  if (!audio.context || !audio.oscillator) return;
  const now = audio.context.currentTime; const active = state.mode === 'driving' && state.soundOn && state.engineRunning;
  const rpm = 700 + Math.abs(state.speed) * 100 + (currentInputs().throttle ? 900 : 0);
  audio.gain.gain.setTargetAtTime(active ? 0.017 : 0, now, 0.15);
  audio.oscillator.frequency.setTargetAtTime(active ? 34 + rpm / 65 : 28, now, 0.12);
}
function honk() {
  if (state.mode !== 'driving' || state.hornCooldown > 0) return;
  state.hornCooldown = 1.1;
  if (!state.soundOn) { toast('HORN'); return; }
  initAudio(); if (!audio.context) return;
  const osc = audio.context.createOscillator(); const gain = audio.context.createGain();
  osc.type = 'square'; osc.frequency.value = 330; gain.gain.setValueAtTime(0.055, audio.context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.context.currentTime + 0.28);
  osc.connect(gain).connect(audio.context.destination); osc.start(); osc.stop(audio.context.currentTime + 0.29);
}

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
$('failed-retry-btn').addEventListener('click', () => { if (state.currentRoute) startRoute(state.currentRoute.id); });
$('failed-career-btn').addEventListener('click', showCareer);
$('sound-btn').addEventListener('click', () => {
  state.soundOn = !state.soundOn; $('sound-icon').textContent = state.soundOn ? '♪' : '♫̸';
  $('sound-btn').style.color = state.soundOn ? 'var(--ink)' : 'var(--orange)';
  if (state.soundOn) initAudio(); updateAudio(); toast(state.soundOn ? 'SOUND ON' : 'SOUND OFF');
});
$('reverse-btn').addEventListener('click', toggleReverse);
$('interact-btn').addEventListener('click', interactAtStop);
$('horn-btn').addEventListener('click', honk);

const handled = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','Escape','KeyC','KeyH','KeyR','KeyE']);
window.addEventListener('keydown', (event) => {
  if (handled.has(event.code)) event.preventDefault();
  if (event.repeat && ['Escape','KeyC','KeyH','KeyR','KeyE'].includes(event.code)) return;
  state.keys.add(event.code);
  if (event.code === 'Escape') { if (state.mode === 'driving') pauseGame(); else if (state.mode === 'paused') resumeGame(); }
  if (event.code === 'KeyC' && state.mode === 'driving') { state.cameraMode = (state.cameraMode + 1) % 2; world.setCameraMode(state.cameraMode); toast(state.cameraMode === 0 ? 'CHASE CAMERA' : 'COCKPIT CAMERA'); }
  if (event.code === 'KeyH') honk();
  if (event.code === 'KeyR') toggleReverse();
  if (event.code === 'KeyE') interactAtStop();
});
window.addEventListener('keyup', (event) => state.keys.delete(event.code));
window.addEventListener('blur', () => { clearInputs(); if (state.mode === 'driving') pauseGame(); });

document.querySelectorAll('[data-control]').forEach(button => {
  const name = button.dataset.control;
  const down = (event) => { event.preventDefault(); state.touch[name] = true; button.setPointerCapture?.(event.pointerId); };
  const up = (event) => { event.preventDefault(); state.touch[name] = false; };
  button.addEventListener('pointerdown', down); button.addEventListener('pointerup', up);
  button.addEventListener('pointercancel', up); button.addEventListener('lostpointercapture', up);
});

function frame(now) {
  requestAnimationFrame(frame);
  const dt = state.lastTime ? Math.min((now - state.lastTime) / 1000, 0.05) : 0.016;
  state.lastTime = now;
  if (state.mode === 'driving') {
    updatePhysics(dt);
    if (state.mode === 'driving') { world.render(dt, state.distance, state.lateral, state.speed, state.steering); updateHud(); }
  } else if (state.mode === 'paused') {
    world.render(0, state.distance, state.lateral, 0, state.steering);
  } else if (state.mode === 'result' || state.mode === 'failed') {
    world.render(0, state.distance, state.lateral, 0, state.steering);
  } else if (['menu', 'career', 'how'].includes(state.mode)) world.renderMenu(now);
  updateAudio();
}
requestAnimationFrame(frame);
showHome(); updateCareerUI();
