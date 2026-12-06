import { MountainWorld } from './world.js?v=20261206-real-controls-v3';
import { ROUTES } from './routes.js?v=20261206-real-controls-v3';

const $ = (id) => document.getElementById(id);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const STORAGE_KEY = 'mountainBusCareer_v3';
const LEGACY_STORAGE_KEY = 'mountainBusCareer_v2';
const MAX_SPEED_KMH = 120;
const MAX_SPEED_MPS = MAX_SPEED_KMH / 3.6;
const GEAR_SPEED_LIMITS_KMH = [20, 38, 57, 78, 100, 120];
const GEAR_ENGINE_FORCE = [10.5, 8.6, 7.5, 7.0, 6.8, 6.7];

const state = {
  mode: 'menu', currentRoute: null,
  distance: 0, lateral: 0, speed: 0, steering: 0, headingAngle: 0,
  brakeTemp: 68, engineTemp: 78, brakeFailed: false, engineRunning: true, parkingBrake: true, manualGear: 1,
  routeTime: 0, peakBrake: 68, credits: 0, completed: [],
  keys: new Set(), touch: { left: false, right: false, throttle: false, brake: false, handbrake: false },
  soundOn: true, lastAlert: '', alertTimer: 0, toastTimer: 0,
  cameraMode: 0, lastTime: 0, resultEarned: 0, hornCooldown: 0,
  gearMode: 'D', shiftTimer: 0, passengersWaiting: 0, passengersOnboard: 0,
  pickupDistance: 110, destinationDistance: 0, pickupParkingLateral: 0, destinationParkingLateral: 0,
  pickupComplete: false, destinationReached: false, interaction: null, stopWarningCooldown: 0, offroadTimer: 0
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
  state.distance = 0; state.lateral = 0; state.speed = 0; state.steering = 0; state.headingAngle = 0;
  state.brakeTemp = 68; state.engineTemp = 78; state.brakeFailed = false; state.engineRunning = true;
  state.routeTime = 0; state.peakBrake = state.brakeTemp; state.lastAlert = ''; state.alertTimer = 0;
  state.cameraMode = 0; state.gearMode = 'D'; state.manualGear = 1; state.shiftTimer = 0; state.parkingBrake = true; state.passengersWaiting = route.passengers;
  state.passengersOnboard = 0; state.pickupDistance = 110; state.destinationDistance = 0;
  state.pickupParkingLateral = 0; state.destinationParkingLateral = 0;
  state.pickupComplete = false; state.destinationReached = false; state.interaction = null; state.stopWarningCooldown = 0; state.offroadTimer = 0;
  state.mode = 'driving'; clearInputs();
  // Build the selected route first: each route has a different Catmull-Rom curve length.
  // Calculate the terminal stop only after world.length belongs to this route.
  world.buildRoute(route);
  state.pickupDistance = world.pickupDistance;
  state.destinationDistance = Math.max(0, world.length - 24);
  state.pickupParkingLateral = world.stopParking.pickup;
  state.destinationParkingLateral = world.stopParking.destination;
  world.setCameraMode(0); world.setBusPassengers(0); world.setPickupPassengersVisible(true); world.setTerminalPassengersVisible(false); world.setDoorOpen(false); world.setGearMode('D', state.manualGear); world.setParkingBrake(true);
  world.setStopHighlight('pickup', true); world.setStopHighlight('destination', false);
  world.updateBusPosition(0, 0, 0, 0, true);
  $('hud-route-number').textContent = String(route.id).padStart(2, '0');
  $('hud-route-name').textContent = `${route.name} · ${route.surfaceLabel}`; $('hud-destination').textContent = `DESTINATION · ${route.destination}`;
  $('hud-checkpoint').textContent = 'PASSENGER PICKUP'; $('hud-distance').textContent = String(route.distance);
  $('brake-warning').textContent = 'BRAKE TEMPERATURE HIGH'; $('engine-warning').textContent = 'ENGINE TEMPERATURE HIGH';
  $('brake-card').className = 'temp-card brake-card'; $('engine-card').className = 'temp-card engine-card';
  $('alert-banner').classList.add('hidden'); $('engine-stall-overlay').classList.add('hidden');
  hideStopCutscene();
  $('game-hud').classList.remove('hidden'); showScreen(null);
  $('top-career-label').textContent = `ROUTE ${String(route.id).padStart(2, '0')}`;
  if (audio.context && audio.context.state === 'suspended') audio.context.resume().catch(() => {});
  toast('PARKING BRAKE IS SET · PRESS B TO RELEASE, THEN DRIVE TO PICKUP');
  updateHud();
}

function currentInputs() {
  const key = (...names) => names.some(name => state.keys.has(name));
  return {
    throttle: (key('KeyW', 'ArrowUp') || state.touch.throttle) ? 1 : 0,
    brake: (key('KeyS', 'ArrowDown') || state.touch.brake) ? 1 : 0,
    left: (key('KeyA', 'ArrowLeft') || state.touch.left) ? 1 : 0,
    right: (key('KeyD', 'ArrowRight') || state.touch.right) ? 1 : 0,
    handbrake: (key('Space') || state.touch.handbrake) ? 1 : 0,
    parkingBrake: state.parkingBrake ? 1 : 0
  };
}
function getEngineRPM(input = currentInputs()) {
  if (!state.engineRunning) return 0;
  if (state.gearMode === 'R') return Math.round(760 + Math.abs(state.speed) * 245 + input.throttle * 720);
  const gearIndex = clamp(state.manualGear - 1, 0, 5);
  const gearLimit = GEAR_SPEED_LIMITS_KMH[gearIndex];
  const speedKmh = Math.abs(state.speed) * 3.6;
  const ratio = clamp(speedKmh / gearLimit, 0, 1.12);
  const slope = world.curve ? Math.max(0, world.basisAt(clamp(state.distance / world.length, 0, 1)).tangent.y) : 0;
  return Math.round(clamp(720 + ratio * 3400 + input.throttle * 520 + slope * 260, 650, 4600));
}

function toggleParkingBrake() {
  if (state.mode !== 'driving' || state.interaction) return;
  if (Math.abs(state.speed) > 0.9) {
    setAlert('SLOW TO A COMPLETE STOP BEFORE APPLYING THE PARKING BRAKE', 3);
    toast('PARKING BRAKE CAN ONLY BE SET WHEN ALMOST STOPPED');
    return;
  }
  state.speed = 0;
  state.parkingBrake = !state.parkingBrake;
  world.setParkingBrake(state.parkingBrake);
  if (state.parkingBrake) {
    world.setBrakeLights(true);
    toast('PARKING BRAKE SET — BUS SECURED');
  } else {
    world.setBrakeLights(false);
    toast('PARKING BRAKE RELEASED — READY TO DRIVE');
  }
  updateHud();
}

function selectManualGear(gear) {
  if (state.mode !== 'driving' || state.interaction) return;
  if (!Number.isInteger(gear) || gear < 1 || gear > 6) return;
  if (state.gearMode === 'R') state.gearMode = 'D';
  if (state.manualGear !== gear) state.shiftTimer = 0.28;
  state.manualGear = gear;
  world.setGearMode(state.gearMode, state.manualGear);
  const rpm = getEngineRPM();
  toast(`MANUAL GEAR ${gear} SELECTED · ${rpm.toLocaleString('en-US')} RPM`);
  updateHud();
}

function getShiftAdvice(rpm = getEngineRPM(), input = currentInputs()) {
  if (state.gearMode === 'R') return 'REVERSE · CHECK MIRRORS';
  if (state.parkingBrake) return 'RELEASE PARKING BRAKE · B';
  if (rpm >= 3300 && state.manualGear < 6) return `SHIFT UP · PRESS ${state.manualGear + 1}`;
  if (rpm >= 4050 && state.manualGear === 6) return 'TOP GEAR · LIMIT 120 KM/H';
  if (rpm <= 1250 && state.manualGear > 1 && (input.throttle || Math.abs(state.speed) > 1.5)) return `SHIFT DOWN · PRESS ${state.manualGear - 1}`;
  if (rpm >= 4050) return 'HIGH RPM · SHIFT UP NOW';
  return 'GEAR OK · HOLD CURRENT';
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
  world.setGearMode(state.gearMode, state.manualGear);
  toast(state.gearMode === 'R' ? 'REVERSE GEAR SELECTED — CHECK BEHIND YOU' : 'DRIVE GEAR SELECTED');
  updateHud();
}

function showStopCutscene(type, duration) {
  const overlay = $('cutscene-overlay');
  overlay.classList.remove('hidden');
  overlay.classList.add('show');
  $('cutscene-progress-fill').style.width = '0%';
  if (type === 'boarding') {
    $('cutscene-kicker').textContent = 'PASSENGER PICKUP · STOP 01';
    $('cutscene-title').textContent = 'BOARDING';
    $('cutscene-subtitle').textContent = 'The doors are opening. Passengers are stepping aboard — please wait before pulling away.';
  } else {
    $('cutscene-kicker').textContent = 'DESTINATION TERMINAL';
    $('cutscene-title').textContent = 'PASSENGERS EXITING';
    $('cutscene-subtitle').textContent = 'The coach is parked. Passengers are leaving the bus and walking into the terminal.';
  }
}
function hideStopCutscene() {
  $('cutscene-overlay').classList.remove('show');
  $('cutscene-overlay').classList.add('hidden');
}

function interactAtStop() {
  if (state.mode !== 'driving' || state.interaction) return;
  if (Math.abs(state.speed) > 0.75) { setAlert('STOP THE BUS COMPLETELY BEFORE OPENING THE DOORS'); return; }
  if (!state.parkingBrake) { setAlert('SET THE PARKING BRAKE WITH B BEFORE BOARDING OR UNLOADING', 3.5); toast('PARKING BRAKE REQUIRED FOR PASSENGER SAFETY'); return; }
  const atPickupDistance = Math.abs(state.distance - state.pickupDistance) <= 11;
  const atDestinationDistance = Math.abs(state.distance - state.destinationDistance) <= 7;
  const pickupParked = Math.abs(state.lateral - state.pickupParkingLateral) <= 2.2;
  const destinationParked = Math.abs(state.lateral - state.destinationParkingLateral) <= 2.2;

  if (!state.pickupComplete && atPickupDistance && pickupParked) {
    const duration = 6.0;
    state.interaction = { type: 'boarding', timer: duration, duration };
    world.setDoorOpen(true); world.setBrakeLights(true);
    world.startStopSequence('boarding', duration, state.passengersWaiting);
    showStopCutscene('boarding', duration);
    setAlert('PASSENGERS ARE BOARDING — PLEASE WAIT', duration);
    toast('BUS STOP · DOORS OPEN · PASSENGERS BOARDING');
    return;
  }
  if (state.pickupComplete && state.destinationReached && atDestinationDistance && destinationParked && state.passengersOnboard > 0) {
    const duration = 5.6;
    state.interaction = { type: 'unloading', timer: duration, duration };
    world.setDoorOpen(true); world.setBrakeLights(true);
    world.startStopSequence('unloading', duration, state.passengersOnboard);
    showStopCutscene('unloading', duration);
    setAlert('DESTINATION REACHED — PASSENGERS GETTING OFF', duration);
    toast('TERMINAL · DOORS OPEN · PASSENGERS UNLOADING');
    return;
  }
  if (!state.pickupComplete) {
    const delta = state.pickupDistance - state.distance;
    if (Math.abs(delta) > 11) toast(delta > 0 ? `BUS STOP IS ${Math.ceil(delta)} METRES AHEAD` : 'YOU MISSED THE STOP — SELECT REVERSE AND BACK UP');
    else if (!pickupParked) { setAlert('PULL INTO THE HIGHLIGHTED BUS BAY BESIDE THE SHELTER', 3); toast('STEER INTO THE YELLOW PARKING BOX'); }
    else toast('BUS STOP READY — PRESS E TO BOARD');
  } else if (!state.destinationReached) {
    toast(`CONTINUE TO THE ${state.currentRoute.destination} TERMINAL`);
  } else if (!destinationParked) {
    setAlert('PULL INTO THE TERMINAL BAY BESIDE THE PLATFORM', 3);
    toast('STEER INTO THE HIGHLIGHTED YELLOW PARKING BOX');
  } else {
    toast('NO PASSENGERS ON BOARD — RETURN TO THE PICKUP STOP');
  }
}

function updateTemperatures(dt, input, movingSpeed) {
  const throttle = state.engineRunning ? input.throttle : 0;
  const slope = world.basisAt(clamp(state.distance / world.length, 0, 1)).tangent.y;
  const rpm = getEngineRPM(input);
  const rpmLoad = Math.pow(clamp(rpm / 4200, 0, 1.1), 2);
  const gearLimit = GEAR_SPEED_LIMITS_KMH[clamp(state.manualGear - 1, 0, 5)];
  const speedKmh = Math.abs(movingSpeed) * 3.6;
  const luggingLoad = state.gearMode === 'D' && state.manualGear >= 3 && speedKmh < gearLimit * 0.24 && throttle > 0 ? 1.35 : 0;
  // RPM is the main heat source: high revs, heavy throttle and uphill load heat the engine faster.
  const engineLoad = throttle * (0.18 + rpmLoad * 2.8 + Math.max(0, slope) * 5.2 + luggingLoad);
  const engineCooling = state.engineRunning ? (throttle > 0 ? 0.58 : 1.65 + Math.abs(movingSpeed) * 0.035) : 3.8;
  state.engineTemp = clamp(state.engineTemp + (engineLoad - engineCooling) * dt, 35, 155);

  // Service-brake friction creates heat only while the bus is moving; the parking brake holds at standstill.
  const brakePressure = Math.max(input.brake, input.handbrake * 0.92);
  const frictionSpeed = Math.max(0, Math.abs(movingSpeed) - 0.35);
  const brakeHeat = brakePressure * frictionSpeed * (0.45 + frictionSpeed * 0.028) * 5.0;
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
    world.updateStopSequence(dt);
    state.interaction.timer -= dt;
    const progress = clamp(1 - state.interaction.timer / state.interaction.duration, 0, 1);
    $('cutscene-progress-fill').style.width = `${progress * 100}%`;
    if (state.interaction.timer <= 0) {
      const interactionType = state.interaction.type;
      world.endStopSequence();
      hideStopCutscene();
      if (interactionType === 'boarding') {
        state.pickupComplete = true;
        state.passengersOnboard = state.passengersWaiting;
        state.passengersWaiting = 0;
        world.setBusPassengers(state.passengersOnboard);
        world.setPickupPassengersVisible(false);
        world.setStopHighlight('pickup', false);
        world.setStopHighlight('destination', true);
        toast(`${state.passengersOnboard} PASSENGERS ON BOARD — DRIVE CAREFULLY`);
        setAlert('PASSENGERS ON BOARD — DELIVER THEM TO THE TERMINAL', 3.2);
      } else if (interactionType === 'unloading') {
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

  state.shiftTimer = Math.max(0, state.shiftTimer - dt);
  const speedAbs = Math.abs(state.speed);
  const selectedGear = clamp(state.manualGear - 1, 0, 5);
  const selectedGearLimit = GEAR_SPEED_LIMITS_KMH[selectedGear];
  let engineForce = throttle * (state.gearMode === 'R' ? 3.0 : GEAR_ENGINE_FORCE[selectedGear]);
  if (state.gearMode === 'D' && Math.abs(state.speed) * 3.6 > selectedGearLimit - 1) engineForce *= clamp((selectedGearLimit + 1 - Math.abs(state.speed) * 3.6) / 2, 0, 1);
  if (state.shiftTimer > 0) engineForce *= 0.22; // brief torque cut during a manual gear change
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
  state.speed = state.parkingBrake ? 0 : clamp(state.speed + acceleration * dt, -6.5, MAX_SPEED_MPS);
  if (previousSpeed !== 0 && Math.sign(previousSpeed) !== Math.sign(state.speed) && brakePressure > 0) state.speed = 0;
  if (Math.abs(state.speed) < 0.045 && throttle === 0) state.speed = 0;
  if (state.gearMode === 'D' && state.speed < -6.5) state.speed = -6.5;
  if (state.gearMode === 'D' && state.speed > MAX_SPEED_MPS) state.speed = MAX_SPEED_MPS;
  if (state.gearMode === 'R' && state.speed > 0.2 && throttle > 0) state.speed = 0;

  // Progressive steering: A / LEFT always turns left, D / RIGHT turns right.
  // The maximum road-wheel angle gets smaller as speed rises, just like a heavy coach.
  // Positive steering is a left turn in this world coordinate system.
  const steerInput = input.left - input.right;
  const speedForSteering = Math.abs(state.speed);
  const maxRoadWheelAngle = 0.53 / (1 + speedForSteering * 0.105);
  const targetSteer = steerInput * maxRoadWheelAngle;
  const steeringResponse = steerInput ? 7.2 : 2.25;
  state.steering += (targetSteer - state.steering) * Math.min(1, dt * steeringResponse);

  // Bicycle-model yaw rate. The route itself bends, so subtract the road's own
  // heading change for this frame; this keeps the coach on curved roads unless
  // the player deliberately steers away from the centre line.
  const wheelBase = 6.35;
  const yawRate = state.speed * Math.tan(state.steering) / wheelBase;
  const distanceAhead = clamp(state.distance + state.speed * dt, 0, world.length);
  const tangentNow = world.basisAt(clamp(state.distance / world.length, 0, 1)).tangent;
  const tangentNext = world.basisAt(clamp(distanceAhead / world.length, 0, 1)).tangent;
  const roadYawNow = Math.atan2(-tangentNow.x, -tangentNow.z);
  const roadYawNext = Math.atan2(-tangentNext.x, -tangentNext.z);
  const roadYawDelta = Math.atan2(Math.sin(roadYawNext - roadYawNow), Math.cos(roadYawNext - roadYawNow));
  state.headingAngle = clamp(state.headingAngle + yawRate * dt - roadYawDelta, -0.78, 0.78);
  // Translate along the coach's actual heading: no artificial sideways steering snap.
  const lateralVelocity = -state.speed * Math.sin(state.headingAngle);
  const roadHalfWidth = state.currentRoute.roadHalfWidth || 4.95;
  const nextStopDistance = state.pickupComplete ? state.destinationDistance : state.pickupDistance;
  const approachingStop = Math.abs(state.distance - nextStopDistance) < 92;
  const targetParking = state.pickupComplete ? state.destinationParkingLateral : state.pickupParkingLateral;
  const insideStopBay = approachingStop && Math.abs(state.lateral - targetParking) < 4.1;
  const shoulderLimit = roadHalfWidth + (approachingStop ? 5.0 : 1.9);
  state.lateral = clamp(state.lateral + lateralVelocity * dt, -shoulderLimit - 0.8, shoulderLimit + 0.8);
  if (Math.abs(state.lateral) > roadHalfWidth - 0.15 && !insideStopBay) {
    state.speed *= Math.max(0, 1 - dt * (Math.abs(state.lateral) > roadHalfWidth + 1.7 ? 1.55 : 0.55));
    if (Math.random() < dt * 0.42) setAlert('DANGER — BUS IS LEAVING THE ROAD', 2.1);
  }
  if (Math.abs(state.lateral) > shoulderLimit && Math.abs(state.speed) > 4.5) state.offroadTimer += dt;
  else state.offroadTimer = Math.max(0, state.offroadTimer - dt * 1.6);
  if (state.offroadTimer > 1.35) { failRoute(); return; }

  state.distance += state.speed * dt;
  if (state.distance <= 0 && state.speed < 0) { state.distance = 0; state.speed = 0; }
  else state.distance = clamp(state.distance, 0, world.length);
  // The terminal is a proper stop zone. You must unload passengers before the route pays out.
  if (!state.destinationReached && state.speed > 0 && state.distance >= state.destinationDistance) {
    // Reaching the terminal marks the destination, but the driver must still
    // maneuver into its side bay. Do not freeze the coach in the main carriageway.
    state.destinationReached = true;
    world.setBrakeLights(true);
    setAlert('TERMINAL ARRIVAL — SLOW DOWN AND PULL INTO THE HIGHLIGHTED BAY', 4);
    toast('TERMINAL AHEAD · STEER INTO THE YELLOW PARKING BOX');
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
  const nearTarget = (distance, target) => Math.abs(distance - target) <= 11;
  if (!state.pickupComplete) {
    const delta = state.pickupDistance - state.distance;
    remaining = Math.max(0, Math.ceil(Math.abs(delta)));
    checkpoint = 'BUS STOP · PASSENGER PICKUP';
    if (nearTarget(state.distance, state.pickupDistance)) {
      const parked = Math.abs(state.lateral - state.pickupParkingLateral) <= 2.2;
      const turnCue = state.pickupParkingLateral < state.lateral ? 'TURN LEFT INTO BAY' : 'TURN RIGHT INTO BAY';
      stopText = parked ? (Math.abs(state.speed) < 0.75 ? (state.parkingBrake ? 'PRESS E · BOARD PASSENGERS' : 'SET PARKING BRAKE · B') : 'STOP IN THE YELLOW BAY') : turnCue;
    } else if (delta > 0) {
      const cue = state.pickupParkingLateral < state.lateral ? 'TURN LEFT' : 'TURN RIGHT';
      stopText = delta < 92 ? `${cue} · BUS BAY AHEAD` : 'BUS STOP AHEAD · FOLLOW THE BEACON';
    } else stopText = 'MISSED STOP · REVERSE';
  } else if (!state.destinationReached) {
    remaining = Math.max(0, Math.ceil(state.destinationDistance - state.distance));
    if (remaining < 115) {
      const cue = state.destinationParkingLateral < state.lateral ? 'TURN LEFT' : 'TURN RIGHT';
      stopText = `${cue} · TERMINAL BAY AHEAD`;
    } else stopText = `${state.passengersOnboard} PASSENGERS ON BOARD`;
    checkpoint = remaining < 115 ? 'TERMINAL · PASSENGER DROP-OFF' : state.currentRoute.checkpoint;
  } else {
    const delta = state.destinationDistance - state.distance;
    remaining = Math.max(0, Math.ceil(Math.abs(delta)));
    const parked = Math.abs(state.lateral - state.destinationParkingLateral) <= 2.2;
    const turnCue = state.destinationParkingLateral < state.lateral ? 'TURN LEFT INTO TERMINAL BAY' : 'TURN RIGHT INTO TERMINAL BAY';
    if (Math.abs(delta) > 7) stopText = delta < 0 ? 'MISSED TERMINAL · REVERSE TO BAY' : 'TERMINAL BAY AHEAD';
    else stopText = parked ? (Math.abs(state.speed) < 0.75 ? (state.parkingBrake ? 'PRESS E · UNLOAD PASSENGERS' : 'SET PARKING BRAKE · B') : 'STOP IN THE TERMINAL BAY') : turnCue;
    checkpoint = 'DESTINATION TERMINAL';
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
  const rpmValue = getEngineRPM(input);
  const gearText = state.gearMode === 'R' ? 'R' : `D${state.manualGear}`;
  const shiftAdvice = getShiftAdvice(rpmValue, input);
  $('speed-value').textContent = speedKmh;
  $('gear-value').textContent = gearText;
  $('rpm-value').textContent = rpmValue.toLocaleString('en-US');
  $('rpm-bar').style.width = `${clamp((rpmValue - 650) / 3300 * 100, 0, 100)}%`;
  $('speed-needle').style.transform = `rotate(${-135 + clamp(speedKmh / MAX_SPEED_KMH, 0, 1) * 270}deg)`;
  $('transmission-mode').textContent = state.gearMode === 'R' ? 'REVERSE' : 'DRIVE';
  $('steering-indicator').style.transform = `translateX(${state.steering / 0.53 * 21}px)`;
  $('shift-advice').textContent = shiftAdvice;
  $('shift-advisor').className = `shift-advisor ${shiftAdvice.startsWith('SHIFT') || shiftAdvice.startsWith('HIGH RPM') ? 'shift-needed' : ''}`;
  $('parking-brake-indicator').textContent = state.parkingBrake ? 'PARK BRAKE ON · B' : 'PARK BRAKE OFF · B';
  $('parking-brake-indicator').className = `parking-brake-indicator ${state.parkingBrake ? 'is-set' : ''}`;
  world.setParkingBrake(state.parkingBrake);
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
  world.setDashboardTelemetry({ speed: speedKmh, speedLimit: MAX_SPEED_KMH, rpm: rpmValue, gear: gearText, manualGear: state.manualGear, brakeTemp: bTemp, engineTemp: eTemp, engineRunning: state.engineRunning, brakeFailed: state.brakeFailed, parkingBrake: state.parkingBrake, shiftAdvice });
  $('engine-temp').textContent = eTemp; $('engine-bar').style.width = `${clamp(eTemp / 140 * 100, 0, 100)}%`;
  $('engine-card').className = `temp-card engine-card ${eTemp >= 108 || !state.engineRunning ? 'danger' : eTemp >= 96 ? 'warning' : ''}`;
  $('engine-status').textContent = !state.engineRunning ? 'STOPPED' : eTemp >= 112 ? 'CRITICAL' : eTemp >= 96 ? 'HOT' : 'NORMAL';
  $('engine-status').style.color = !state.engineRunning || eTemp >= 112 ? 'var(--red)' : eTemp >= 96 ? 'var(--orange)' : '#a5d1a9';
  $('engine-warning').textContent = !state.engineRunning ? 'ENGINE STOPPED — COOLING' : 'ENGINE TEMPERATURE HIGH';
  $('engine-stall-overlay').classList.toggle('hidden', state.engineRunning);
  $('stall-temp').textContent = eTemp;

  let driveMessage = 'KEEP CLIMBING';
  if (state.interaction) driveMessage = state.interaction.type === 'boarding' ? 'PASSENGERS BOARDING' : 'PASSENGERS UNLOADING';
  else if (!state.engineRunning) driveMessage = 'ENGINE COOLING DOWN';
  else if (state.brakeFailed) driveMessage = 'BRAKE FAILURE — BE CAREFUL';
  else if (bTemp >= 155) driveMessage = 'BRAKES NEED A REST';
  else if (eTemp >= 105) driveMessage = 'ENGINE RUNNING HOT';
  else if (state.destinationReached) driveMessage = 'TERMINAL · PARK IN THE BAY';
  else if (Math.abs(state.lateral) > (route.roadHalfWidth || 4.95) - 0.15 && Math.abs(state.lateral - (state.pickupComplete ? state.destinationParkingLateral : state.pickupParkingLateral)) > 4.1) driveMessage = 'GET BACK ON THE ROAD';
  else if (!state.pickupComplete) driveMessage = 'FOLLOW THE BUS STOP BEACON';
  else if (state.gearMode === 'R') driveMessage = 'REVERSING — CHECK MIRRORS';
  else if (Math.abs(state.speed) < 1) driveMessage = 'READY TO CLIMB';
  else if (Math.abs(state.speed) < 7) driveMessage = 'PULLING UPHILL';
  $('drive-message').textContent = driveMessage;
  const lights = document.querySelectorAll('.drive-lights i');
  const load = Math.abs(state.speed) / MAX_SPEED_MPS;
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
  if (state.interaction) { toast('PLEASE WAIT UNTIL THE PASSENGER SCENE IS FINISHED'); return; }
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
  const rpm = getEngineRPM();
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
$('parkbrake-btn').addEventListener('click', toggleParkingBrake);
$('interact-btn').addEventListener('click', interactAtStop);
$('horn-btn').addEventListener('click', honk);
$('cutscene-skip').addEventListener('click', () => {
  if (!state.interaction) return;
  state.interaction.timer = 0.01;
  toast('CUTSCENE SKIPPED');
});

const handled = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','Escape','KeyC','KeyH','KeyR','KeyE','KeyB','Digit1','Digit2','Digit3','Digit4','Digit5','Digit6']);
window.addEventListener('keydown', (event) => {
  if (handled.has(event.code)) event.preventDefault();
  if (event.repeat && ['Escape','KeyC','KeyH','KeyR','KeyE','KeyB','Digit1','Digit2','Digit3','Digit4','Digit5','Digit6'].includes(event.code)) return;
  state.keys.add(event.code);
  if (event.code === 'Escape') { if (state.mode === 'driving') pauseGame(); else if (state.mode === 'paused') resumeGame(); }
  if (event.code === 'KeyC' && state.mode === 'driving') { state.cameraMode = (state.cameraMode + 1) % 2; world.setCameraMode(state.cameraMode); toast(state.cameraMode === 0 ? 'CHASE CAMERA' : 'COCKPIT CAMERA'); }
  if (event.code === 'KeyH') honk();
  if (event.code === 'KeyR') toggleReverse();
  if (event.code === 'KeyE') interactAtStop();
  if (event.code === 'KeyB') toggleParkingBrake();
  if (event.code.startsWith('Digit') && event.code.length === 6) selectManualGear(Number(event.code.slice(5)));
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

let lastDrawAt = 0;
const TARGET_FRAME_MS = 1000 / 60;

function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) { state.lastTime = now; return; }
  const dt = state.lastTime ? Math.min((now - state.lastTime) / 1000, 0.05) : 0.016;
  state.lastTime = now;

  // Keep the physics clock smooth, but cap actual WebGL draws to 60 FPS. This prevents
  // unlimited refresh-rate rendering from pegging even a very fast GPU unnecessarily.
  if (state.mode === 'driving') updatePhysics(dt);
  if (now - lastDrawAt < TARGET_FRAME_MS) return;
  lastDrawAt = now;

  if (state.mode === 'driving') {
    if (state.mode === 'driving') { world.render(dt, state.distance, state.lateral, state.speed, state.steering, state.headingAngle); updateHud(); }
  } else if (state.mode === 'paused') {
    world.render(0, state.distance, state.lateral, 0, state.steering, state.headingAngle);
  } else if (state.mode === 'result' || state.mode === 'failed') {
    world.render(0, state.distance, state.lateral, 0, state.steering, state.headingAngle);
  } else if (['menu', 'career', 'how'].includes(state.mode)) world.renderMenu(now);
  updateAudio();
}
requestAnimationFrame(frame);
showHome(); updateCareerUI();
