import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function seeded(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function mat(color, roughness = 0.9, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, ...extra });
}

export class MountainWorld {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9eb8bb);
    this.scene.fog = new THREE.Fog(0x9eb8bb, 95, 430);
    this.camera = new THREE.PerspectiveCamera(64, 1, 0.1, 720);
    this.renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: true });
    this.setRenderResolution();
    // Chunked scenery is lit with hemisphere + directional light. Disabling shadow maps
    // avoids a large extra GPU pass for hundreds of roadside objects.
    this.renderer.shadowMap.enabled = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    container.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.HemisphereLight(0xdcebed, 0x4c5c50, 2.0));
    const sun = new THREE.DirectionalLight(0xffe6c6, 2.8);
    sun.position.set(-100, 160, 90);
    sun.castShadow = false;
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0xa6cde0, 0.7);
    fill.position.set(65, 65, -160);
    this.scene.add(fill);

    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200), mat(0x667d68));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = -230;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

    this.routeGroup = new THREE.Group();
    this.scene.add(this.routeGroup);
    this.bus = this.createBus();
    this.scene.add(this.bus.root);
    this.current = null;
    this.cameraMode = 0;
    this.cameraTarget = new THREE.Vector3();
    this.cameraPosition = new THREE.Vector3();
    this._lastBusInfo = null;
    this.stopGroups = { pickup: null, destination: null };
    this.stopSequence = null;
    this.stopMarkerTime = 0;
    this.stopParking = { pickup: 0, destination: 0 };
    this.pickupDistance = 110;
    this.stopSide = -1;
    this.chunkLength = 160;
    this.streamBehind = 145;
    this.streamAhead = 430;
    this.chunkMap = new Map();
    this.chunkQueue = [];
    this.chunkCenter = -1;
    this.landmarkGroup = null;
    this.featureEntries = [];
    this.buildTarget = null;
    this.installResize();
  }

  setRenderResolution() {
    const w = Math.max(1, this.container.clientWidth || innerWidth);
    const h = Math.max(1, this.container.clientHeight || innerHeight);
    // Cap internal rendering to roughly 1080p worth of pixels on very large displays.
    const pixelBudgetScale = Math.sqrt((1920 * 1080) / (w * h));
    const ratio = Math.min(window.devicePixelRatio || 1, 1.0, pixelBudgetScale);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
  }

  installResize() {
    const resize = () => {
      const w = this.container.clientWidth || innerWidth;
      const h = this.container.clientHeight || innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.setRenderResolution();
    };
    window.addEventListener('resize', resize);
    this.resizeHandler = resize;
  }

  addBox(parent, material, size, pos, cast = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.position.set(...pos);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  createBus() {
    const root = new THREE.Group();
    const yellow = mat(0xd5a249, 0.52, { metalness: 0.18 });
    const yellowLight = mat(0xe8bd68, 0.52, { metalness: 0.16 });
    const dark = mat(0x1b262a, 0.82);
    const rubber = mat(0x111618, 0.98);
    const metal = mat(0x9aa6a5, 0.42, { metalness: 0.7 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x64858a, roughness: 0.12, metalness: 0.18, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
    const lamp = new THREE.MeshStandardMaterial({ color: 0xffe5a5, emissive: 0xffb94d, emissiveIntensity: 1.7, roughness: 0.24 });
    const redLamp = new THREE.MeshStandardMaterial({ color: 0xf13e30, emissive: 0xa62214, emissiveIntensity: 0.4 });

    // Coach body is built as an open-window shell rather than one opaque block.
    this.addBox(root, yellow, [2.82, 1.42, 7.85], [0, 1.25, 0]);
    this.addBox(root, dark, [2.9, 0.34, 8.0], [0, 0.58, 0]);
    this.addBox(root, yellowLight, [2.86, 0.12, 7.88], [0, 1.98, 0]);
    this.addBox(root, yellow, [2.82, 0.24, 7.86], [0, 3.66, 0]);
    this.addBox(root, dark, [2.45, 0.18, 7.45], [0, 0.39, 0]);
    this.addBox(root, yellowLight, [2.82, 0.17, 0.2], [0, 3.49, -3.86]);

    // Front and rear caps, windscreen and panoramic passenger windows.
    this.addBox(root, yellow, [2.72, 0.82, 0.18], [0, 1.97, -3.9]);
    this.addBox(root, yellow, [2.72, 1.72, 0.18], [0, 2.43, 3.9]);
    this.addBox(root, glass, [2.32, 1.12, 0.075], [0, 2.96, -4.005], false);
    this.addBox(root, dark, [2.45, 0.16, 0.1], [0, 3.55, -3.97]);
    this.addBox(root, dark, [2.5, 0.19, 0.1], [0, 2.34, -3.99]);
    this.addBox(root, dark, [2.7, 0.2, 0.15], [0, 1.62, -4.02]);
    this.addBox(root, metal, [0.8, 0.055, 0.035], [0, 1.91, -4.1], false);

    for (const side of [-1, 1]) {
      // Side window frames and separate glass panes leave the cabin visible.
      for (let i = 0; i < 5; i++) {
        const z = -2.78 + i * 1.15;
        this.addBox(root, glass, [0.055, 1.08, 0.94], [side * 1.414, 2.82, z], false);
        this.addBox(root, dark, [0.07, 0.065, 1.0], [side * 1.43, 3.39, z], false);
        this.addBox(root, dark, [0.07, 0.075, 1.0], [side * 1.43, 2.26, z], false);
      }
      for (const z of [-3.35, -2.2, -1.05, 0.1, 1.25, 2.4, 3.45]) {
        this.addBox(root, yellow, [0.12, 1.18, 0.13], [side * 1.39, 2.82, z]);
      }
      this.addBox(root, yellowLight, [0.055, 0.14, 7.35], [side * 1.43, 1.78, 0], false);
      this.addBox(root, dark, [0.07, 0.09, 0.82], [side * 1.46, 1.46, 1.9]);
      this.addBox(root, metal, [0.075, 0.1, 0.38], [side * 1.49, 1.54, 1.72], false);
      // Luggage doors and riveted lower panels.
      for (let z = -2.7; z <= 2.2; z += 1.65) {
        this.addBox(root, yellowLight, [0.035, 0.32, 1.25], [side * 1.43, 1.29, z], false);
        this.addBox(root, metal, [0.025, 0.035, 0.13], [side * 1.46, 1.31, z + 0.44], false);
      }
    }

    // Front lighting, bumpers, grille and mirror arms.
    this.addBox(root, dark, [1.32, 0.34, 0.16], [0, 1.72, -4.02]);
    for (const x of [-1.02, 1.02]) {
      const headlight = this.addBox(root, lamp, [0.42, 0.25, 0.09], [x, 1.72, -4.12], false);
      headlight.material = lamp;
      this.addBox(root, dark, [0.22, 0.1, 0.08], [x, 1.36, -4.11]);
      const rear = this.addBox(root, redLamp, [0.22, 0.44, 0.08], [x, 1.95, 4.02], false);
      this.busRearLampMaterial = redLamp;
      rear.material = redLamp;
    }
    this.addBox(root, metal, [2.82, 0.22, 0.18], [0, 0.82, -4.06]);
    this.addBox(root, metal, [2.82, 0.22, 0.18], [0, 0.82, 4.06]);

    // Refined exterior coach livery, reflective belt line and side marker lamps.
    const reflective = mat(0xd8d7c8, 0.34, { metalness: 0.62, emissive: 0x141817, emissiveIntensity: 0.18 });
    const accent = mat(0x26373a, 0.58, { metalness: 0.32 });
    const sideMarker = new THREE.MeshStandardMaterial({ color: 0xffc56e, emissive: 0xe68c2b, emissiveIntensity: 1.1, roughness: 0.25 });
    for (const side of [-1, 1]) {
      this.addBox(root, reflective, [0.035, 0.065, 7.18], [side * 1.455, 1.72, 0], false);
      this.addBox(root, accent, [0.04, 0.045, 7.28], [side * 1.46, 1.57, 0], false);
      for (const z of [-2.7, -0.95, 0.85, 2.65]) {
        const marker = this.addBox(root, sideMarker, [0.055, 0.085, 0.16], [side * 1.475, 1.1, z], false);
        marker.material = sideMarker;
      }
    }
    // Front grille slats and an illuminated route/destination display.
    const grilleMetal = mat(0x758384, 0.38, { metalness: 0.72 });
    for (let i = 0; i < 6; i++) this.addBox(root, grilleMetal, [1.03, 0.022, 0.025], [0, 1.56 + i * 0.055, -4.125], false);
    this.addBox(root, dark, [1.08, 0.19, 0.055], [0, 3.56, -4.04], false);
    this.addBox(root, mat(0x4c8f89, 0.28, { emissive: 0x174d45, emissiveIntensity: 0.9 }), [0.92, 0.115, 0.018], [0, 3.56, -4.076], false);
    this.addBox(root, metal, [0.42, 0.08, 0.045], [0, 0.69, -4.13], false);
    this.addBox(root, dark, [0.32, 0.055, 0.018], [0, 0.69, -4.16], false);

    // Roof-mounted air conditioning and roof marker lights.
    this.addBox(root, dark, [1.45, 0.28, 1.38], [0, 3.9, 0.65]);
    this.addBox(root, metal, [1.5, 0.06, 0.75], [0, 4.08, 0.65], false);
    for (const x of [-1.05, -0.35, 0.35, 1.05]) this.addBox(root, lamp, [0.18, 0.055, 0.08], [x, 3.82, -3.88], false);

    // Four suspension-mounted wheels; front pair have a real steering pivot.
    const wheels = [];
    for (const z of [-2.58, 2.58]) {
      for (const side of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(side * 1.48, 0.78, z);
        root.add(pivot);
        const wheelGroup = new THREE.Group();
        pivot.add(wheelGroup);
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.59, 0.59, 0.38, 28), rubber);
        tire.rotation.z = Math.PI / 2;
        tire.castShadow = true; wheelGroup.add(tire);
        const sidewall = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.392, 24), dark);
        sidewall.rotation.z = Math.PI / 2; sidewall.position.x = side * 0.008; wheelGroup.add(sidewall);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.405, 20), metal);
        hub.rotation.z = Math.PI / 2; wheelGroup.add(hub);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.42, 16), dark);
        cap.rotation.z = Math.PI / 2; wheelGroup.add(cap);
        for (let i = 0; i < 8; i++) {
          const bolt = new THREE.Mesh(new THREE.SphereGeometry(0.035, 7, 6), mat(0xd9ded8, 0.4, { metalness: 0.7 }));
          const a = i / 8 * Math.PI * 2;
          bolt.position.set(side * 0.22, Math.cos(a) * 0.18, Math.sin(a) * 0.18);
          wheelGroup.add(bolt);
        }
        wheels.push({ pivot, group: wheelGroup, front: z < 0, side, z });
      }
    }

    // Detailed coach cockpit: layered padded dash, real steering wheel, displays,
    // ventilation, switches, stalks, a centre console and windshield hardware.
    const dashboard = new THREE.Group();
    root.add(dashboard);
    const dashVinyl = mat(0x3b4b4e, 0.9);
    const dashSoft = mat(0x647477, 0.86);
    const trim = mat(0x82908e, 0.34, { metalness: 0.72 });
    const blackGlass = mat(0x071318, 0.24, { metalness: 0.18 });
    const buttonAmber = new THREE.MeshStandardMaterial({ color: 0xffb84f, emissive: 0xa34d0e, emissiveIntensity: 0.55, roughness: 0.38 });
    const buttonGreen = new THREE.MeshStandardMaterial({ color: 0x8ce0b0, emissive: 0x145f35, emissiveIntensity: 0.5, roughness: 0.38 });
    this.addBox(dashboard, dashVinyl, [2.48, 0.22, 0.58], [0, 1.94, -3.28]);
    this.addBox(dashboard, dashSoft, [2.42, 0.055, 0.54], [0, 2.078, -3.28]);
    this.addBox(dashboard, trim, [2.32, 0.026, 0.035], [0, 2.025, -3.585], false);
    // Driver instrument binnacle with a readable, live digital coach display.
    this.addBox(dashboard, dark, [0.88, 0.42, 0.105], [-0.59, 2.53, -3.57]);
    this.addBox(dashboard, trim, [0.81, 0.35, 0.022], [-0.59, 2.53, -3.632], false);
    const instrumentCanvas = document.createElement('canvas');
    instrumentCanvas.width = 512; instrumentCanvas.height = 256;
    const instrumentCtx = instrumentCanvas.getContext('2d');
    const instrumentTexture = new THREE.CanvasTexture(instrumentCanvas);
    instrumentTexture.colorSpace = THREE.SRGBColorSpace;
    const instrumentScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.30), new THREE.MeshBasicMaterial({ map: instrumentTexture, toneMapped: false }));
    instrumentScreen.position.set(-0.59, 2.53, -3.648); dashboard.add(instrumentScreen);
    // Three recessed analogue air/pressure dials remain visible beside the LCD.
    const dialMaterial = mat(0x101a1e, 0.36, { metalness: 0.2 });
    const dialNeedles = [];
    for (let i = 0; i < 3; i++) {
      const x = 0.12 + i * 0.25;
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.048, 28), trim);
      bezel.rotation.x = Math.PI / 2; bezel.position.set(x, 2.31, -3.43); dashboard.add(bezel);
      const face = new THREE.Mesh(new THREE.CylinderGeometry(0.087, 0.087, 0.052, 28), dialMaterial);
      face.rotation.x = Math.PI / 2; face.position.set(x, 2.31, -3.46); dashboard.add(face);
      const needle = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.074, 0.014), mat(0xffc36d, 0.35, { emissive: 0x8b4212, emissiveIntensity: 0.7 }));
      needle.position.set(x, 2.345, -3.493); dashboard.add(needle); dialNeedles.push(needle);
      for (let tick = 0; tick < 8; tick++) {
        const angle = -Math.PI * 0.82 + tick / 7 * Math.PI * 1.64;
        const mark = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.018, 0.009), trim);
        mark.position.set(x + Math.sin(angle) * 0.067, 2.31 + Math.cos(angle) * 0.067, -3.493);
        mark.rotation.z = -angle; dashboard.add(mark);
      }
    }
    // Driver's steering assembly, leather rim and three metal spokes.
    const steeringPivot = new THREE.Group();
    steeringPivot.position.set(-0.69, 2.23, -3.13);
    dashboard.add(steeringPivot);
    const steeringRing = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.042, 12, 40), dark);
    steeringPivot.add(steeringRing);
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.009, 7, 36), mat(0x596568, 0.5, { metalness: 0.35 }));
    steeringPivot.add(innerRing);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.09, 20), trim);
    hub.rotation.x = Math.PI / 2; steeringPivot.add(hub);
    const hubBadge = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.094, 20), dark);
    hubBadge.rotation.x = Math.PI / 2; steeringPivot.add(hubBadge);
    for (let i = 0; i < 3; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.045, i === 0 ? 0.48 : 0.34, 0.04), trim);
      spoke.position.y = i === 0 ? 0 : (i === 1 ? 0.11 : -0.11);
      spoke.rotation.z = i === 0 ? 0 : (i === 1 ? -0.88 : 0.88);
      steeringPivot.add(spoke);
    }
    // Centre console, radio, climate controls and tactile switches.
    this.addBox(dashboard, dashVinyl, [0.86, 0.56, 0.58], [0.78, 1.72, -3.18]);
    this.addBox(dashboard, trim, [0.72, 0.34, 0.035], [0.78, 1.88, -3.49], false);
    this.addBox(dashboard, blackGlass, [0.61, 0.15, 0.025], [0.78, 1.91, -3.525], false);
    this.addBox(dashboard, mat(0x477f83, 0.32, { emissive: 0x143638, emissiveIntensity: 0.65 }), [0.48, 0.065, 0.012], [0.78, 1.91, -3.543], false);
    for (let i = 0; i < 3; i++) {
      this.addBox(dashboard, dark, [0.14, 0.065, 0.025], [0.5 + i * 0.26, 2.08, -3.58], false);
      for (let l = 0; l < 4; l++) this.addBox(dashboard, trim, [0.012, 0.05, 0.014], [0.445 + i * 0.26 + l * 0.032, 2.08, -3.598], false);
    }
    for (let i = 0; i < 6; i++) {
      const x = 0.49 + (i % 3) * 0.21;
      const y = 1.72 - Math.floor(i / 3) * 0.13;
      const btn = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.075, 0.045), i === 1 ? buttonAmber : (i === 4 ? buttonGreen : dark));
      btn.position.set(x, y, -3.52); dashboard.add(btn);
    }
    // Rotary HVAC knobs and the transmission selector have metallic collars.
    for (let i = 0; i < 3; i++) {
      const knobRing = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.045, 20), trim);
      knobRing.rotation.x = Math.PI / 2; knobRing.position.set(0.52 + i * 0.22, 1.52, -3.46); dashboard.add(knobRing);
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.052, 18), dark);
      knob.rotation.x = Math.PI / 2; knob.position.set(0.52 + i * 0.22, 1.52, -3.495); dashboard.add(knob);
    }
    const gearStick = new THREE.Group(); gearStick.position.set(1.02, 1.91, -2.75); dashboard.add(gearStick);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.038, 0.4, 12), trim); stick.position.y = 0.18; gearStick.add(stick);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 12), dark); knob.position.y = 0.4; gearStick.add(knob);
    const parkLever = new THREE.Group(); parkLever.position.set(0.22, 1.12, -2.72); dashboard.add(parkLever);
    const parkLeverStem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.48, 10), trim); parkLeverStem.position.y = 0.24; parkLever.add(parkLeverStem);
    const parkLeverGrip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.1), dark); parkLeverGrip.position.set(0, 0.49, 0); parkLever.add(parkLeverGrip);
    // Driver seat, rubber floor and separate brake/throttle pedals for a convincing cab silhouette.
    this.addBox(dashboard, mat(0x182326, 0.98), [2.25, 0.12, 3.45], [0, 0.72, -0.15]);
    const driverSeat = new THREE.Group(); driverSeat.position.set(-0.67, 1.02, -0.72); dashboard.add(driverSeat);
    const seatFabric = mat(0x26363a, 0.96);
    this.addBox(driverSeat, seatFabric, [0.66, 0.2, 0.72], [0, 0.28, 0.12]);
    this.addBox(driverSeat, seatFabric, [0.66, 0.95, 0.2], [0, 0.78, 0.38]);
    this.addBox(driverSeat, dark, [0.72, 0.12, 0.72], [0, 0.12, 0.12]);
    this.addBox(driverSeat, trim, [0.04, 0.62, 0.06], [-0.31, 0.72, 0.38], false);
    this.addBox(driverSeat, trim, [0.04, 0.62, 0.06], [0.31, 0.72, 0.38], false);
    for (let i = 0; i < 2; i++) {
      const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.07), mat(0x596568, 0.82, { metalness: 0.24 }));
      pedal.position.set(-0.86 + i * 0.25, 0.91, -2.5); pedal.rotation.x = -0.2; dashboard.add(pedal);
      for (let rib = 0; rib < 3; rib++) this.addBox(dashboard, dark, [0.12, 0.012, 0.012], [-0.86 + i * 0.25, 0.84 + rib * 0.055, -2.54], false);
    }
    // Steering column stalks, A-pillars, sun visor, rear-view mirror and wipers.
    for (const side of [-1, 1]) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.34, 9), dark);
      stalk.position.set(-0.69 + side * 0.31, 2.34, -3.02); stalk.rotation.z = side * 0.72; dashboard.add(stalk);
      this.addBox(root, dark, [0.13, 1.32, 0.16], [side * 1.18, 2.88, -3.93]);
    }
    this.addBox(root, dark, [0.7, 0.12, 0.18], [-0.6, 3.51, -3.76]);
    this.addBox(root, dark, [0.27, 0.13, 0.12], [0, 3.35, -3.72]);
    this.addBox(root, blackGlass, [0.36, 0.13, 0.055], [0, 3.27, -3.68]);
    const addWiper = (x, y, z, angle) => {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.025, 1.0, 8), dark);
      arm.position.set(x, y, z); arm.rotation.z = angle; root.add(arm);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.026, 0.035), rubber);
      blade.position.set(x, y - 0.47, z - 0.008); blade.rotation.z = angle; root.add(blade);
    };
    addWiper(-0.52, 2.45, -3.89, -0.56); addWiper(0.42, 2.45, -3.89, 0.5);

    // Seats and seated passengers, initially hidden until the pickup stop.
    const passengerGroups = [];
    const seatMat = mat(0x303b3f, 0.88);
    const clothing = [0x36566a, 0x7d4b37, 0x4a6950, 0x6a587b, 0x9a7845].map(c => mat(c, 0.88));
    for (let row = 0; row < 4; row++) {
      for (const side of [-1, 1]) {
        const seat = new THREE.Group();
        seat.position.set(side * 0.72, 1.52, -1.8 + row * 1.1);
        dashboard.add(seat);
        this.addBox(seat, seatMat, [0.52, 0.12, 0.48], [0, 0.28, 0]);
        this.addBox(seat, seatMat, [0.52, 0.62, 0.12], [0, 0.61, 0.18]);
        const person = new THREE.Group();
        person.position.set(0, 0.28, -0.08);
        const shirt = clothing[(row + (side > 0 ? 2 : 0)) % clothing.length];
        const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.52, 10), shirt); torso.position.y = 0.52; person.add(torso);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), mat(0xc58f6e, 0.95)); head.position.y = 0.9; person.add(head);
        for (const dx of [-0.1, 0.1]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.38, 8), dark); leg.position.set(dx, 0.16, 0.09); leg.rotation.x = Math.PI / 2.6; person.add(leg);
        }
        seat.add(person);
        passengerGroups.push(seat);
      }
    }
    passengerGroups.forEach(group => { group.visible = false; });

    // Right-side folding entrance door with a visible hinge animation.
    const doorPivots = [];
    for (const doorSide of [-1, 1]) {
      const doorPivot = new THREE.Group();
      doorPivot.position.set(doorSide * 1.425, 0.96, 1.86);
      root.add(doorPivot);
      this.addBox(doorPivot, yellow, [0.075, 1.8, 0.82], [0, 0.96, 0]);
      this.addBox(doorPivot, glass, [0.09, 0.7, 0.7], [doorSide * 0.01, 1.35, 0], false);
      this.addBox(doorPivot, dark, [0.1, 0.12, 0.82], [0, 0.15, 0]);
      doorPivots.push(doorPivot);
    }

    const mirrorPivots = [];
    for (const side of [-1, 1]) {
      const stem = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.65), dark);
      stem.position.set(side * 1.53, 2.98, -3.45); stem.rotation.x = -0.22; root.add(stem);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.38, 0.46), dark);
      mirror.position.set(side * 1.61, 3.02, -3.76); root.add(mirror);
      const mirrorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.29, 0.36), mat(0x82a4a8, 0.16, { metalness: 0.72 }));
      mirrorGlass.position.set(side * 1.70, 3.02, -3.76); root.add(mirrorGlass);
      mirrorPivots.push(mirror);
    }
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 14), lamp);
    beacon.position.set(0, 4.03, -0.4); root.add(beacon);

    return { root, wheels, steeringPivot, doorPivots, gearStick, parkLever, passengerGroups, dashboard, instrumentCanvas, instrumentCtx, instrumentTexture, dialNeedles, beacon, rearLampMaterial: redLamp, headLampMaterial: lamp, mirrorPivots, passengerCount: 0, doorTarget: 0, doorCurrent: 0 };
  }

  disposeGroup(group) {
    if (!group) return;
    group.traverse(object => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          for (const key of ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'alphaMap']) {
            if (material[key]) material[key].dispose();
          }
          material.dispose();
        }
      }
    });
    if (group.parent) group.parent.remove(group);
  }

  clearRoute() {
    this.endStopSequence();
    for (const chunk of this.chunkMap.values()) this.disposeGroup(chunk);
    this.chunkMap.clear();
    this.chunkQueue = [];
    while (this.routeGroup.children.length) this.disposeGroup(this.routeGroup.children[0]);
    this.stopGroups = { pickup: null, destination: null };
    this.stopSequence = null;
    this.landmarkGroup = null;
    this.featureEntries = [];
    this.buildTarget = null;
    this.chunkCenter = -1;
  }

  buildRoute(route) {
    this.clearRoute();
    const points = route.points.map(p => new THREE.Vector3(p[0], p[1], p[2]));
    this.curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.26);
    this.length = this.curve.getLength();
    this.current = route;
    const atmosphere = route.scenery === 'snow' ? 0xb9cbd0 : route.scenery === 'desert' ? 0xe0b985 : route.scenery === 'canyon' ? 0xb99a83 : 0x9eb8bb;
    this.scene.fog.color.set(atmosphere);
    this.scene.background.set(atmosphere);
    this.ground.material.color.set(route.scenery === 'snow' ? 0x829694 : route.scenery === 'desert' ? 0xb89a68 : route.scenery === 'canyon' ? 0x796953 : route.scenery === 'meadow' ? 0x718a5c : 0x526c58);
    this.landmarkGroup = new THREE.Group();
    this.landmarkGroup.name = 'route-landmarks';
    this.routeGroup.add(this.landmarkGroup);
    this.featureEntries = [];
    this.stopSide = -(route.cliffSide || 1);
    this.pickupDistance = clamp(this.length * 0.105, 98, 138);
    const terminalDistance = Math.max(0, this.length - 24);
    this.stopParking.pickup = this.stopSide * ((route.roadHalfWidth || 4.95) + 2.7);
    this.stopParking.destination = this.stopSide * ((route.roadHalfWidth || 4.95) + 2.7);
    this.createBusStop(this.pickupDistance, 'pickup', route, route.passengers || 12);
    this.createBusStop(terminalDistance, 'destination', route, route.passengers || 12);
    this.createTunnelOrBridge(route);
    this.setStopHighlight('pickup', true);
    this.setStopHighlight('destination', false);
    this.setBusPassengers(0);
    this.setDoorOpen(false);

    this.chunkMap = new Map();
    this.chunkQueue = [];
    this.chunkCenter = -1;
    // Build the first two nearby pieces immediately so the camera never opens on an empty scene.
    this.updateStreaming(0, true);
    this.updateBusPosition(0, 0, 0, 0, true);
    this.updateLandmarkVisibility(0);
  }

  createRouteChunk(index) {
    const start = index * this.chunkLength;
    const end = Math.min(this.length, start + this.chunkLength);
    if (start >= this.length || this.chunkMap.has(index)) return;
    const group = new THREE.Group();
    group.name = `route-chunk-${index}`;
    group.userData.startDistance = start;
    group.userData.endDistance = end;
    this.routeGroup.add(group);
    this.buildTarget = group;
    try {
      const route = this.current;
      this.createTerrain(route, start, end);
      this.createRoad(start, end);
      this.createSurfaceDetails(route, start, end, index);
      this.createGuardrails(route, start, end);
      this.createRoadMarks(start, end);
      this.createScenery(route, start, end, index);
      this.createCliffDetails(route, start, end, index);
    } catch (error) {
      this.disposeGroup(group);
      throw error;
    } finally {
      this.buildTarget = null;
    }
    this.chunkMap.set(index, group);
  }

  updateStreaming(distance, force = false) {
    if (!this.current || !this.length) return;
    const maxIndex = Math.max(0, Math.ceil(this.length / this.chunkLength) - 1);
    const center = clamp(Math.floor(Math.max(0, distance) / this.chunkLength), 0, maxIndex);
    const first = clamp(Math.floor(Math.max(0, distance - this.streamBehind) / this.chunkLength), 0, maxIndex);
    const last = clamp(Math.floor(Math.min(this.length - 0.01, distance + this.streamAhead) / this.chunkLength), 0, maxIndex);
    const wanted = new Set();
    for (let i = first; i <= last; i++) wanted.add(i);

    // Dispose scenery that is well outside the moving view window.
    for (const [index, group] of [...this.chunkMap.entries()]) {
      if (!wanted.has(index)) {
        this.disposeGroup(group);
        this.chunkMap.delete(index);
      }
    }

    const missing = [...wanted].filter(index => !this.chunkMap.has(index));
    missing.sort((a, b) => Math.abs(a - center) - Math.abs(b - center));
    this.chunkQueue = missing;
    this.chunkCenter = center;
    if (force) {
      // Startup needs current road and the next segment; further chunks stream in during play.
      for (let i = 0; i < Math.min(2, this.chunkQueue.length); i++) {
        const index = this.chunkQueue.shift();
        this.createRouteChunk(index);
      }
    } else if (this.chunkQueue.length) {
      // Add at most one 160 m chunk per rendered frame to avoid large frame spikes.
      this.createRouteChunk(this.chunkQueue.shift());
    }
  }

  updateLandmarkVisibility(distance) {
    if (this.stopSequence) return;
    for (const stop of Object.values(this.stopGroups)) {
      if (stop) stop.visible = Math.abs((stop.userData.distance || 0) - distance) < 760;
    }
    for (const entry of this.featureEntries) {
      entry.group.visible = Math.abs(entry.distance - distance) < entry.range;
    }
  }

  basisAt(t) {
    const clampedT = clamp(t, 0, 1);
    const point = this.curve.getPointAt(clampedT);
    const tangent = this.curve.getTangentAt(clampedT).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, UP).normalize();
    if (right.lengthSq() < 0.01) right.set(1, 0, 0);
    return { point, tangent, right };
  }

  createTerrain(route, startDistance, endDistance) {
    const along = Math.max(12, Math.ceil((endDistance - startDistance) / 5.2));
    const across = 28;
    const halfWidth = 165;
    const positions = [];
    const indices = [];
    const cliffSide = route.cliffSide || 1;
    for (let i = 0; i <= along; i++) {
      const distanceAlong = startDistance + (endDistance - startDistance) * (i / along);
      const t = distanceAlong / this.length;
      const { point, right } = this.basisAt(t);
      for (let j = 0; j <= across; j++) {
        const offset = -halfWidth + (j / across) * halfWidth * 2;
        const distance = Math.max(0, Math.abs(offset) - 6.1);
        const isCliff = Math.sign(offset || 1) === cliffSide;
        const slopeDrop = isCliff ? 9 + distance * 1.18 : 8 + distance * 0.2 + Math.max(0, distance - 55) * 0.09;
        const undulation = Math.sin(t * 34 + offset * 0.047) * (isCliff ? 1.1 : 0.52) + Math.cos(t * 19 - offset * 0.075) * 0.33;
        const p = point.clone().addScaledVector(right, offset);
        positions.push(p.x, point.y - 0.2 - slopeDrop + undulation, p.z);
        if (i < along && j < across) {
          const a = i * (across + 1) + j;
          const b = a + across + 1;
          indices.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices); geo.computeVertexNormals();
    const terrainColor = route.scenery === 'desert' ? 0xb69a69 : route.scenery === 'canyon' ? 0x806e5b : route.scenery === 'meadow' ? 0x78905b : route.scenery === 'snow' ? 0x819996 : 0x526d59;
    const terrain = new THREE.Mesh(geo, mat(terrainColor, 1, { side: THREE.DoubleSide }));
    terrain.receiveShadow = false;
    this.buildTarget.add(terrain);
  }

  createRoad(startDistance, endDistance) {
    const count = Math.max(12, Math.ceil((endDistance - startDistance) / 3.2));
    const halfWidth = this.current?.roadHalfWidth ?? 4.95;
    const surface = this.current?.surface ?? 'asphalt';
    const roadColors = { asphalt: 0x303a3e, gravel: 0x817b69, sand: 0xb89a65, dirt: 0x8c6748, rock: 0x69665e, snow: 0xc8d3d0, mixed: 0x82765f };
    const shoulderColors = { asphalt: 0x777b70, gravel: 0x9a8d70, sand: 0xc9a96f, dirt: 0x9c7654, rock: 0x77736a, snow: 0xaabbb8, mixed: 0xa48a63 };
    const positions = [], uvs = [], indices = [];
    for (let i = 0; i <= count; i++) {
      const d = startDistance + (endDistance - startDistance) * i / count;
      const { point, right } = this.basisAt(d / this.length);
      const left = point.clone().addScaledVector(right, -halfWidth);
      const edge = point.clone().addScaledVector(right, halfWidth);
      positions.push(left.x, left.y + 0.06, left.z, edge.x, edge.y + 0.06, edge.z);
      uvs.push(0, d * 0.2, 1, d * 0.2);
      if (i < count) { const a = i * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices); geo.computeVertexNormals();
    const road = new THREE.Mesh(geo, mat(roadColors[surface] || roadColors.asphalt, 0.98, { side: THREE.DoubleSide }));
    road.receiveShadow = false; this.buildTarget.add(road);

    const shoulderWidth = surface === 'sand' ? 1.5 : 2.15;
    for (const side of [-1, 1]) {
      const shoulderPositions = [], shoulderIndices = [];
      for (let i = 0; i <= count; i++) {
        const d = startDistance + (endDistance - startDistance) * i / count;
        const { point, right } = this.basisAt(d / this.length);
        const a = point.clone().addScaledVector(right, side * halfWidth);
        const b = point.clone().addScaledVector(right, side * (halfWidth + shoulderWidth));
        shoulderPositions.push(a.x, a.y + 0.015, a.z, b.x, b.y - 0.08, b.z);
        if (i < count) { const j = i * 2; shoulderIndices.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(shoulderPositions, 3));
      g.setIndex(shoulderIndices); g.computeVertexNormals();
      this.buildTarget.add(new THREE.Mesh(g, mat(shoulderColors[surface] || shoulderColors.asphalt, 1, { side: THREE.DoubleSide })));
    }

    if (surface === 'asphalt' || surface === 'snow') {
      const reflectorGeo = new THREE.BoxGeometry(0.12, 0.035, 1.9);
      const reflectorMat = mat(surface === 'asphalt' ? 0xe0d7bd : 0xf1f3eb, 0.82);
      const start = Math.ceil((startDistance + 3) / 44) * 44;
      const countReflectors = Math.max(0, Math.floor((endDistance - start) / 44) + 1) * 2;
      if (countReflectors) {
        const marks = new THREE.InstancedMesh(reflectorGeo, reflectorMat, countReflectors);
        const dummy = new THREE.Object3D(); let n = 0;
        for (let d = start; d <= endDistance; d += 44) {
          const { point, tangent, right } = this.basisAt(d / this.length);
          const yaw = Math.atan2(-tangent.x, -tangent.z);
          for (const side of [-1, 1]) {
            dummy.position.copy(point).addScaledVector(right, side * (halfWidth - 0.18)); dummy.position.y += 0.11;
            dummy.rotation.set(0, yaw, 0); dummy.updateMatrix(); marks.setMatrixAt(n++, dummy.matrix);
          }
        }
        marks.count = n; marks.instanceMatrix.needsUpdate = true; marks.computeBoundingSphere(); this.buildTarget.add(marks);
      }
    }
  }

  createSurfaceDetails(route, startDistance, endDistance, chunkIndex) {
    const surface = route.surface || 'asphalt';
    if (surface === 'asphalt' || surface === 'snow') return;
    const rutMaterial = mat(surface === 'sand' ? 0x8e7047 : surface === 'dirt' ? 0x624b37 : 0x5d594d, 1);
    const rutRadius = surface === 'sand' ? 0.095 : 0.065;
    const sampleCount = Math.max(10, Math.ceil((endDistance - startDistance) / 7));
    for (const offset of [-0.95, 0.95]) {
      const points = [];
      for (let i = 0; i <= sampleCount; i++) {
        const d = startDistance + (endDistance - startDistance) * (i / sampleCount);
        const { point, right } = this.basisAt(d / this.length);
        points.push(point.clone().addScaledVector(right, offset).add(new THREE.Vector3(0, 0.105, 0)));
      }
      const curve = new THREE.CatmullRomCurve3(points);
      this.buildTarget.add(new THREE.Mesh(new THREE.TubeGeometry(curve, sampleCount * 2, rutRadius, 5, false), rutMaterial));
    }
    const random = seeded(route.id * 1531 + chunkIndex * 947 + 41);
    const stoneMat = mat(surface === 'sand' ? 0x806e50 : 0x69675d, 1);
    const stoneGeometry = new THREE.DodecahedronGeometry(0.24, 0);
    const stones = new THREE.InstancedMesh(stoneGeometry, stoneMat, 22);
    const transform = new THREE.Object3D();
    for (let i = 0; i < 22; i++) {
      const d = startDistance + random() * (endDistance - startDistance);
      const { point, right } = this.basisAt(d / this.length);
      const side = random() > 0.5 ? 1 : -1;
      const offset = side * (route.roadHalfWidth * 0.72 + random() * 12);
      transform.position.copy(point).addScaledVector(right, offset);
      transform.position.y -= 2 + random() * Math.min(18, Math.abs(offset) * 0.22);
      const size = 0.32 + random() * (surface === 'sand' ? 0.4 : 0.58);
      transform.scale.set(size * 1.4, size * (0.55 + random() * 0.6), size * 0.9);
      transform.rotation.set(random() * 2, random() * 3, random() * 2);
      transform.updateMatrix(); stones.setMatrixAt(i, transform.matrix);
    }
    stones.instanceMatrix.needsUpdate = true; stones.computeBoundingSphere(); this.buildTarget.add(stones);
  }

  createGuardrails(route, startDistance, endDistance) {
    const mode = route.guardrails || 'both';
    if (mode === 'none') return;
    const halfWidth = route.roadHalfWidth ?? 4.95;
    const cliffSide = route.cliffSide || 1;
    for (const side of [-1, 1]) {
      if ((mode === 'cliff' || mode === 'sparse') && side !== cliffSide) continue;
      const interval = mode === 'sparse' ? 20 : 11;
      const samples = Math.max(10, Math.ceil((endDistance - startDistance) / 3.5));
      const railPoints = [];
      for (let i = 0; i <= samples; i++) {
        const d = startDistance + (endDistance - startDistance) * i / samples;
        const { point, right } = this.basisAt(d / this.length);
        railPoints.push(point.clone().addScaledVector(right, side * (halfWidth + 0.18)).add(new THREE.Vector3(0, 0.94, 0)));
      }
      const curve = new THREE.CatmullRomCurve3(railPoints);
      const railMaterial = mat(side === cliffSide ? 0xc3c9c4 : 0x8e9b99, 0.48, { metalness: 0.48 });
      const rail = new THREE.Mesh(new THREE.TubeGeometry(curve, samples * 2, side === cliffSide ? 0.105 : 0.075, 7, false), railMaterial);
      rail.castShadow = false; this.buildTarget.add(rail);

      const postGeo = new THREE.BoxGeometry(0.13, 0.92, 0.14);
      const postMat = mat(0x626e70, 0.62, { metalness: 0.36 });
      const firstPost = Math.ceil((startDistance + 1) / interval) * interval;
      const postCount = Math.max(1, Math.floor((endDistance - firstPost) / interval) + 1);
      const posts = new THREE.InstancedMesh(postGeo, postMat, postCount);
      const dummy = new THREE.Object3D(); let n = 0;
      for (let d = firstPost; d <= endDistance; d += interval) {
        const { point, right } = this.basisAt(d / this.length);
        dummy.position.copy(point).addScaledVector(right, side * (halfWidth + 0.18)); dummy.position.y += 0.46;
        dummy.rotation.set(0, Math.atan2(-this.basisAt(d / this.length).tangent.x, -this.basisAt(d / this.length).tangent.z), 0);
        dummy.updateMatrix(); posts.setMatrixAt(n++, dummy.matrix);
      }
      posts.count = n; posts.instanceMatrix.needsUpdate = true; posts.computeBoundingSphere(); this.buildTarget.add(posts);
    }
  }

  createRoadMarks(startDistance, endDistance) {
    if (this.current?.surface !== 'asphalt' && this.current?.surface !== 'snow') return;
    const halfWidth = this.current?.roadHalfWidth ?? 4.95;
    const first = Math.ceil((startDistance + 2) / 16) * 16;
    const count = Math.max(0, Math.floor((endDistance - first) / 16) + 1);
    if (!count) return;
    const markMat = mat(0xe0d9c5, 0.82);
    const yellow = mat(0xd2a64e, 0.74);
    const markMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 0.026, 5.2), markMat, count);
    const edgeMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.027, 1.1), yellow, count * 2);
    const dummy = new THREE.Object3D(); let edgeIndex = 0; let markIndex = 0;
    for (let d = first; d <= endDistance; d += 16) {
      const { point, tangent, right } = this.basisAt(d / this.length);
      const angle = Math.atan2(-tangent.x, -tangent.z);
      dummy.position.copy(point); dummy.position.y += 0.1; dummy.rotation.set(0, angle, 0); dummy.updateMatrix(); markMesh.setMatrixAt(markIndex++, dummy.matrix);
      for (const side of [-1, 1]) {
        dummy.position.copy(point).addScaledVector(right, side * (halfWidth - 0.2)); dummy.position.y += 0.1;
        dummy.rotation.set(0, angle, 0); dummy.updateMatrix(); edgeMesh.setMatrixAt(edgeIndex++, dummy.matrix);
      }
    }
    markMesh.count = markIndex; edgeMesh.count = edgeIndex;
    markMesh.instanceMatrix.needsUpdate = true; edgeMesh.instanceMatrix.needsUpdate = true;
    markMesh.computeBoundingSphere(); edgeMesh.computeBoundingSphere();
    this.buildTarget.add(markMesh); this.buildTarget.add(edgeMesh);
  }

  createTree(x, y, z, scale, random, snow = false) {
    const group = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13 * scale, 0.25 * scale, 2 * scale, 6), mat(0x554536));
    trunk.position.y = scale; group.add(trunk);
    const leaves = mat(snow ? (random() > .5 ? 0x587270 : 0x718a87) : (random() > .5 ? 0x24483a : 0x315747), 0.96);
    for (let i = 0; i < 3; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry((1.22 - i * .24) * scale, 2.2 * scale, 6), leaves);
      cone.position.y = (2.0 + i * 0.72) * scale; group.add(cone);
    }
    group.position.set(x, y, z); group.rotation.y = random() * Math.PI; this.buildTarget.add(group);
  }

  createRock(x, y, z, scale, random, snow = false) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(scale, 0), mat(snow ? 0x8f9e9c : 0x68776e, 1));
    rock.position.set(x, y + scale * 0.42, z);
    rock.rotation.set(random() * 2, random() * 2, random() * 2);
    rock.scale.set(1.2, 0.7 + random() * 0.6, 0.85);
    rock.castShadow = false; this.buildTarget.add(rock);
  }

  createDryShrub(x, y, z, scale, random) {
    const group = new THREE.Group();
    const dry = mat(random() > 0.5 ? 0x77784b : 0x9a8151, 1);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * scale, 0.11 * scale, 0.55 * scale, 5), mat(0x67513a, 1));
    trunk.position.y = 0.28 * scale; group.add(trunk);
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.18 * scale, (0.8 + random() * 0.7) * scale, 4), dry);
      blade.position.set((random() - 0.5) * 0.5 * scale, (0.48 + random() * 0.28) * scale, (random() - 0.5) * 0.5 * scale);
      blade.rotation.z = (random() - 0.5) * 0.9; group.add(blade);
    }
    group.position.set(x, y, z); group.rotation.y = random() * Math.PI; this.buildTarget.add(group);
  }

  createScenery(route, startDistance, endDistance, chunkIndex) {
    const random = seeded(route.id * 341 + chunkIndex * 1187);
    const snow = route.scenery === 'snow';
    const desert = route.scenery === 'desert';
    const halfWidth = route.roadHalfWidth ?? 4.95;
    // 10-13 carefully spaced props per 160 m piece, never the whole 4 km route at once.
    const propCount = 10 + (route.id % 4);
    for (let i = 0; i < propCount; i++) {
      const d = startDistance + (0.06 + random() * 0.88) * (endDistance - startDistance);
      // Keep a clear sightline and a vegetation-free apron around both passenger stops.
      // Stops are fixed landmarks outside the streamed chunks, so props must never spawn
      // on top of their shelter, sign, approach lane or illuminated parking bay.
      const pickupClearance = Math.abs(d - this.pickupDistance) < 68;
      const terminalDistance = this.length - 24;
      const terminalClearance = Math.abs(d - terminalDistance) < 82;
      if (pickupClearance || terminalClearance) continue;
      const { point, right } = this.basisAt(d / this.length);
      const side = random() > .5 ? 1 : -1;
      const distance = halfWidth + 5 + random() * (side === (route.cliffSide || 1) ? 52 : 34);
      const p = point.clone().addScaledVector(right, side * distance);
      const isDrop = side === (route.cliffSide || 1);
      const surfaceY = point.y - (isDrop ? 12 + distance * 1.05 : 8 + distance * 0.18);
      if (desert) {
        if (random() > 0.62) this.createRock(p.x, surfaceY, p.z, 0.8 + random() * 3.8, random, false);
        else this.createDryShrub(p.x, surfaceY, p.z, 0.7 + random() * 1.5, random);
      } else if (route.scenery === 'canyon' || route.scenery === 'rock') {
        if (random() > 0.22) this.createRock(p.x, surfaceY, p.z, 1.1 + random() * 4.1, random, snow);
        else this.createTree(p.x, surfaceY, p.z, 0.55 + random() * 0.95, random, snow);
      } else if (random() > (snow ? 0.67 : 0.37)) this.createRock(p.x, surfaceY, p.z, 1.1 + random() * 3.6, random, snow);
      else this.createTree(p.x, surfaceY, p.z, 0.65 + random() * 1.1, random, snow);
    }
    const signStart = Math.ceil((startDistance + 4) / 95) * 95;
    for (let d = signStart; d < endDistance - 4; d += 95) {
      const { point, right, tangent } = this.basisAt(d / this.length);
      const side = -((route.cliffSide || 1));
      const p = point.clone().addScaledVector(right, side * (halfWidth + 3.2));
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1.65, 6), mat(0x515e5c));
      post.position.copy(p); post.position.y += 0.62; this.buildTarget.add(post);
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.12), mat(0xe6e1d1, 0.75));
      board.position.copy(p); board.position.y += 1.55; board.rotation.y = Math.atan2(-tangent.x, -tangent.z); this.buildTarget.add(board);
      const warning = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.1, 0.14), mat(0xc94b36, 0.7));
      warning.position.copy(board.position); warning.position.y += 0.08; warning.rotation.y = board.rotation.y; this.buildTarget.add(warning);
    }
  }

  createCliffDetails(route, startDistance, endDistance, chunkIndex) {
    const random = seeded(route.id * 911 + chunkIndex * 1879 + 87);
    const cliffSide = route.cliffSide || 1;
    const rockColors = route.scenery === 'snow' ? [0x839593, 0x9bacaa, 0x6f8584] : route.scenery === 'desert' ? [0x9b7852, 0xb18a5c, 0x735b42] : route.scenery === 'canyon' ? [0x795b48, 0x9a7259, 0x5e4d43] : [0x626f66, 0x7b8778, 0x4d5e57];
    for (let d = Math.ceil((startDistance + 8) / 34) * 34; d < endDistance - 8; d += 34) {
      const { point, right } = this.basisAt(d / this.length);
      const dropOffset = 18 + random() * 35;
      const p = point.clone().addScaledVector(right, cliffSide * dropOffset);
      const fall = 48 + random() * 100;
      const size = 6 + random() * 12;
      const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(size, 0), mat(rockColors[Math.floor(random() * rockColors.length)], 1));
      boulder.position.set(p.x, point.y - fall, p.z);
      boulder.scale.set(1.25, 0.75 + random() * 0.55, 1.1);
      boulder.rotation.set(random() * 2, random() * 2, random() * 2); this.buildTarget.add(boulder);
    }
    // The inside rock wall is segmented into each streaming tile.
    const wallSide = -cliffSide;
    for (let d = startDistance + 14; d < endDistance - 8; d += 38) {
      const { point, right, tangent } = this.basisAt(d / this.length);
      const p = point.clone().addScaledVector(right, wallSide * (8.3 + random() * 2.4));
      const size = 3.2 + random() * 4.2;
      const face = new THREE.Mesh(new THREE.DodecahedronGeometry(size, 0), mat(rockColors[Math.floor(random() * rockColors.length)], 1));
      face.position.set(p.x, point.y + size * 0.1, p.z); face.scale.set(0.75, 1.3 + random() * 0.6, 1.9);
      face.rotation.y = Math.atan2(-tangent.x, -tangent.z); this.buildTarget.add(face);
    }
  }

  createTunnelOrBridge(route) {
    if (Number.isFinite(route.tunnelAt)) {
      const t = route.tunnelAt;
      const { point, right, tangent } = this.basisAt(t);
      const tunnelHalf = (route.roadHalfWidth || 4.95) + 0.8;
      const yaw = Math.atan2(-tangent.x, -tangent.z);
      const tunnel = new THREE.Group();
      tunnel.position.copy(point); tunnel.position.y += 0.1; tunnel.rotation.y = yaw;
      const stone = mat(0x5b6868, 1);
      this.addBox(tunnel, stone, [0.7, 5.1, 1.25], [-tunnelHalf, 2.55, 0], false);
      this.addBox(tunnel, stone, [0.7, 5.1, 1.25], [tunnelHalf, 2.55, 0], false);
      const archPoints = [];
      for (let i = 0; i <= 16; i++) {
        const a = Math.PI - (i / 16) * Math.PI;
        archPoints.push(new THREE.Vector3(Math.cos(a) * (tunnelHalf + 0.2), 4.4 + Math.sin(a) * 1.6, 0));
      }
      const archCurve = new THREE.CatmullRomCurve3(archPoints);
      tunnel.add(new THREE.Mesh(new THREE.TubeGeometry(archCurve, 20, 0.78, 7, false), stone));
      for (const side of [-1, 1]) {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.45), mat(0xffd18a, 0.35, { emissive: 0xffb45c, emissiveIntensity: 1.2 }));
        lamp.position.set(side * tunnelHalf, 4.1, 0); tunnel.add(lamp);
      }
      this.landmarkGroup.add(tunnel);
      this.featureEntries.push({ group: tunnel, distance: t * this.length, range: 390 });
    }
    if (Number.isFinite(route.bridgeAt)) {
      const t = route.bridgeAt;
      const { point, tangent } = this.basisAt(t);
      const bridgeHalf = (route.roadHalfWidth || 4.95) + 0.9;
      const bridge = new THREE.Group(); bridge.position.copy(point); bridge.rotation.y = Math.atan2(-tangent.x, -tangent.z);
      const steel = mat(0x515d61, 0.55, { metalness: 0.62 });
      const bridgeWidth = bridgeHalf * 2;
      this.addBox(bridge, mat(0x394347, 0.97), [bridgeWidth, 0.22, 74], [0, -0.16, 0], false);
      for (const side of [-1, 1]) {
        this.addBox(bridge, steel, [0.18, 1.4, 74], [side * bridgeHalf, 0.72, 0], false);
        for (let z = -32; z <= 32; z += 8) {
          this.addBox(bridge, steel, [0.18, 1.25, 0.18], [side * bridgeHalf, 0.68, z], false);
          const diagonal = this.addBox(bridge, steel, [0.12, 1.35, 0.12], [side * bridgeHalf, 0.7, z + 4], false); diagonal.rotation.x = side * 0.6;
        }
      }
      this.landmarkGroup.add(bridge);
      this.featureEntries.push({ group: bridge, distance: t * this.length, range: 410 });
    }
  }

  createHuman(parent, x, y, z, color = 0x3c6171, scale = 1) {
    const person = new THREE.Group();
    person.position.set(x, y, z); person.scale.setScalar(scale);
    const shirt = mat(color, 0.9);
    const skin = mat(0xc58f70, 0.95);
    const pants = mat(0x273b4a, 0.96);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.23, 0.68, 9), shirt); torso.position.y = 1.02; person.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), skin); head.position.y = 1.49; person.add(head);
    const legs = [];
    const arms = [];
    for (const dx of [-0.105, 0.105]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.62, 8), pants);
      leg.position.set(dx, 0.32, 0); person.add(leg); legs.push(leg);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.07, 0.54, 8), shirt);
      arm.position.set(dx * 2.2, 1.02, 0.02); arm.rotation.z = dx < 0 ? -0.18 : 0.18;
      person.add(arm); arms.push(arm);
    }
    person.userData.walkParts = { legs, arms };
    parent.add(person);
    return person;
  }

  makeStopSignTexture(title, subtitle) {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#102b3a'; ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#e9b65b'; ctx.lineWidth = 12; ctx.strokeRect(8, 8, 496, 240);
    ctx.fillStyle = '#f6f1df'; ctx.textAlign = 'center'; ctx.font = '900 64px Arial';
    ctx.fillText(title, 256, 116);
    ctx.fillStyle = '#e8b65b'; ctx.font = '700 27px Arial'; ctx.fillText(subtitle, 256, 174);
    ctx.fillStyle = '#f6f1df'; ctx.font = '700 19px Arial'; ctx.fillText('MOUNTAIN BUS CAREER', 256, 216);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  createBusStop(distance, type, route, passengerCount = 12) {
    const t = clamp(distance / this.length, 0, 1);
    const { point, right, tangent } = this.basisAt(t);
    const insideSide = this.stopSide;
    const halfWidth = route.roadHalfWidth || 4.95;
    const group = new THREE.Group();
    // The shelter is set back from the coach's parking lane. The bus can pull
    // completely off the main road and stop with its passenger door beside the curb.
    group.position.copy(point).addScaledVector(right, insideSide * (halfWidth + 5.35));
    group.rotation.y = Math.atan2(-tangent.x, -tangent.z);

    const asphalt = mat(0x454c4b, 0.96);
    const curb = mat(0xb9b8a8, 0.9);
    const yellow = mat(0xe4b34f, 0.62, { emissive: 0x5a3710, emissiveIntensity: 0.18 });
    const steel = mat(0x41535a, 0.48, { metalness: 0.48 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x80a7ac, roughness: 0.2, metalness: 0.12, transparent: true, opacity: 0.36, side: THREE.DoubleSide });
    const roof = mat(type === 'destination' ? 0x344c50 : 0x3e5b61, 0.46, { metalness: 0.38 });
    const shelterX = -insideSide * 3.65;

    // Large, connected pull-in bay: dark asphalt, curb, painted bay outline and zebra access.
    this.addBox(group, asphalt, [13.0, 0.20, 22.0], [0, -0.01, 0], false);
    this.addBox(group, curb, [13.1, 0.22, 0.30], [0, 0.02, -10.8], false);
    this.addBox(group, curb, [13.1, 0.22, 0.30], [0, 0.02, 10.8], false);
    for (const x of [-6.25, 6.25]) this.addBox(group, yellow, [0.12, 0.035, 20.8], [x, 0.12, 0], false);
    // Bus stopping box is aligned with the route-side doors.
    const bayX = -insideSide * 2.7;
    this.addBox(group, yellow, [3.2, 0.035, 12.6], [bayX, 0.13, 0], false);
    // Large chevrons make the actual pull-in direction unmistakable from the road.
    for (let i = 0; i < 3; i++) {
      const arrowZ = -7.0 + i * 3.1;
      const chevron = this.addBox(group, yellow, [0.20, 0.04, 1.75], [bayX, 0.15, arrowZ], false);
      chevron.rotation.y = Math.PI / 4;
      const chevron2 = this.addBox(group, yellow, [0.20, 0.04, 1.75], [bayX + 0.9, 0.15, arrowZ + 0.9], false);
      chevron2.rotation.y = -Math.PI / 4;
    }
    for (let i = 0; i < 7; i++) {
      this.addBox(group, mat(0xe8e5d8, 0.92), [0.18, 0.035, 1.05], [insideSide * (-0.1) + (i - 3) * 0.39, 0.14, 8.15], false);
    }
    this.addBox(group, curb, [6.8, 0.20, 0.24], [shelterX, 0.11, -1.1], false);

    // Detailed passenger shelter with glass walls, roof, bench and route board.
    for (const x of [shelterX - 2.0, shelterX + 2.0]) {
      for (const z of [-3.6, 2.8]) this.addBox(group, steel, [0.16, 3.15, 0.16], [x, 1.58, z]);
    }
    this.addBox(group, roof, [5.35, 0.30, 7.25], [shelterX, 3.20, -0.35]);
    this.addBox(group, glass, [0.08, 2.45, 5.85], [shelterX - 1.94, 1.65, -0.35], false);
    this.addBox(group, glass, [0.08, 2.45, 5.85], [shelterX + 1.94, 1.65, -0.35], false);
    this.addBox(group, steel, [4.1, 0.19, 0.65], [shelterX, 0.78, 1.45]);
    this.addBox(group, steel, [4.05, 0.14, 0.18], [shelterX, 1.42, 1.65]);
    for (let i = 0; i < 5; i++) this.addBox(group, mat(0x9ca9a6, 0.72, { metalness: 0.45 }), [0.06, 0.06, 0.10], [shelterX - 1.72 + i * 0.86, 0.91, 1.45], false);

    // A tall, readable roadside sign and illuminated beacon make the stop visible from far away.
    const signX = -insideSide * 5.15;
    this.addBox(group, steel, [0.16, 3.75, 0.16], [signX, 1.88, -7.0]);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.55, 1.78), new THREE.MeshStandardMaterial({ map: this.makeStopSignTexture(type === 'pickup' ? 'BUS STOP' : 'TERMINAL', type === 'pickup' ? 'PASSENGER PICKUP' : 'DROP-OFF POINT'), roughness: 0.58, side: THREE.DoubleSide, emissive: 0x263e48, emissiveIntensity: 0.22 }));
    sign.position.set(signX, 3.05, -7.0); sign.rotation.y = insideSide * -0.16; group.add(sign);
    const signLamp = new THREE.PointLight(0xffd18a, 14, 22, 2);
    signLamp.position.set(signX, 4.15, -7); group.add(signLamp);

    // Floating route beacon, illuminated ring and down-pointing arrow are the gameplay highlight.
    const marker = new THREE.Group();
    marker.position.set(bayX, 0.25, -9.0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.10, 10, 42), new THREE.MeshStandardMaterial({ color: 0xffc15b, emissive: 0xc07b22, emissiveIntensity: 1.15, metalness: 0.22, roughness: 0.3 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.08; marker.add(ring);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.35, 7.4, 18, 1, true), new THREE.MeshBasicMaterial({ color: 0xffca69, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }));
    beam.position.y = 4.0; marker.add(beam);
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.68, 1.45, 4), new THREE.MeshStandardMaterial({ color: 0xffd27b, emissive: 0x9a5516, emissiveIntensity: 1.1, roughness: 0.32 }));
    arrow.rotation.x = Math.PI; arrow.position.y = 8.25; marker.add(arrow);
    const halo = new THREE.PointLight(0xffbf5d, 15, 18, 2); halo.position.y = 3.8; marker.add(halo);
    marker.userData = { ring, beam, arrow, halo, baseY: marker.position.y, phase: type === 'pickup' ? 0 : 1.7 };
    group.add(marker);

    if (type === 'destination') {
      const building = mat(0x7d8d85, 0.82);
      this.addBox(group, building, [7.6, 3.2, 4.2], [shelterX, 1.6, 6.6]);
      this.addBox(group, mat(0x293d43, 0.45), [3.8, 1.75, 0.09], [shelterX, 1.62, 4.48]);
      this.addBox(group, yellow, [2.4, 0.15, 0.10], [shelterX, 2.45, 4.40]);
      this.addBox(group, steel, [2.7, 0.18, 0.15], [shelterX, 0.85, 4.38]);
    }

    const people = new THREE.Group(); group.add(people);
    const colors = [0x36566c, 0x8a583e, 0x4e7258, 0x6c5a80, 0x9b7a3d, 0x52636c];
    if (type === 'pickup') {
      const visible = Math.min(7, Math.max(4, Math.ceil(passengerCount / 4)));
      for (let i = 0; i < visible; i++) this.createHuman(people, shelterX - 1.8 + (i % 3) * 1.7, 0.12, -1.5 + Math.floor(i / 3) * 2.05, colors[i % colors.length], 0.86);
    } else {
      for (let i = 0; i < 6; i++) this.createHuman(people, shelterX - 2.0 + (i % 3) * 2.0, 0.12, -1.6 + Math.floor(i / 3) * 2.0, colors[(i + 2) % colors.length], 0.86);
      people.visible = false;
    }
    group.userData.people = people;
    group.userData.insideSide = insideSide;
    group.userData.marker = marker;
    group.userData.parkingLateral = this.stopParking[type];
    group.userData.type = type;
    group.userData.distance = distance;
    this.landmarkGroup.add(group);
    this.stopGroups[type] = group;
  }

  createDistantMountains(route) {
    // Distant scenery is intentionally omitted: the streamed local terrain and fog provide
    // the mountain horizon without keeping hundreds of off-screen triangles resident.
  }

  startStopSequence(type, duration = 5.8, passengerCount = 8) {
    this.endStopSequence();
    const stop = this.stopGroups[type === 'boarding' ? 'pickup' : 'destination'];
    if (!stop) return;
    this.scene.updateMatrixWorld(true);
    const insideSide = stop.userData.insideSide || this.stopSide;
    // The parking bay is beside the bus's near-side passenger door. The local
    // vehicle-side sign is opposite the road-offset sign used by the stop group.
    const doorSide = -insideSide;
    const sequence = { type, duration, elapsed: 0, actors: [], side: doorSide, insideSide, previousCameraMode: this.cameraMode };
    const doorStart = this.bus.root.localToWorld(new THREE.Vector3(doorSide * 1.58, 0.10, 1.95));
    const palette = [0x36566c, 0x8a583e, 0x4e7258, 0x6c5a80, 0x9b7a3d, 0x52636c, 0x9b5b4a, 0x527b83];

    if (type === 'boarding') {
      const people = stop.userData.people;
      people.visible = true;
      const candidates = [...people.children].slice(0, Math.min(people.children.length, Math.max(4, Math.min(8, passengerCount))));
      candidates.forEach((actor, index) => {
        this.scene.attach(actor); // preserve world position as the passenger leaves the shelter
        const start = actor.position.clone();
        const target = doorStart.clone().add(new THREE.Vector3((index % 2) * 0.22, 0, (index % 3 - 1) * 0.45));
        sequence.actors.push({ actor, start, target, delay: index * 0.42, travel: Math.max(1.7, duration - index * 0.42 - 0.15), removeAtEnd: true });
      });
    } else {
      const people = stop.userData.people;
      people.visible = false;
      const count = Math.max(4, Math.min(8, passengerCount));
      for (let i = 0; i < count; i++) {
        const actor = this.createHuman(this.scene, doorStart.x, doorStart.y, doorStart.z, palette[i % palette.length], 0.86);
        const shelterX = -insideSide * 3.65;
        const targetLocal = new THREE.Vector3(shelterX + (i % 3 - 1) * 1.25, 0.12, -1.6 + Math.floor(i / 3) * 2.0);
        const target = stop.localToWorld(targetLocal);
        sequence.actors.push({ actor, start: doorStart.clone().add(new THREE.Vector3(0, 0, (i % 3 - 1) * 0.18)), target, delay: i * 0.30, travel: Math.max(1.6, duration - i * 0.30 - 0.15), removeAtEnd: true });
      }
    }
    this.stopSequence = sequence;
    this.cameraMode = 2;
  }

  updateStopSequence(delta) {
    const sequence = this.stopSequence;
    if (!sequence) return 0;
    sequence.elapsed = Math.min(sequence.duration, sequence.elapsed + delta);
    const progress = sequence.elapsed / sequence.duration;
    for (const item of sequence.actors) {
      const t = clamp((sequence.elapsed - item.delay) / item.travel, 0, 1);
      const eased = t * t * (3 - 2 * t);
      item.actor.position.lerpVectors(item.start, item.target, eased);
      const walking = t > 0.02 && t < 1;
      item.actor.position.y += walking ? Math.abs(Math.sin(sequence.elapsed * 8.5 + item.delay)) * 0.10 : 0;
      if (walking) {
        item.actor.rotation.y = Math.atan2(item.target.x - item.start.x, item.target.z - item.start.z);
        const gait = Math.sin(sequence.elapsed * 8.5 + item.delay) * 0.48;
        const limbs = item.actor.userData.walkParts;
        if (limbs) {
          limbs.legs[0].rotation.x = gait; limbs.legs[1].rotation.x = -gait;
          limbs.arms[0].rotation.x = -gait * 0.72; limbs.arms[1].rotation.x = gait * 0.72;
        }
      } else {
        const limbs = item.actor.userData.walkParts;
        if (limbs) {
          limbs.legs.forEach(part => { part.rotation.x = 0; });
          limbs.arms.forEach(part => { part.rotation.x = 0; });
        }
      }
      if (t >= 1) item.actor.visible = false;
    }
    return progress;
  }

  endStopSequence() {
    if (!this.stopSequence) return;
    const sequence = this.stopSequence;
    for (const item of sequence.actors) {
      if (item.actor.parent) item.actor.parent.remove(item.actor);
      item.actor.visible = false;
      item.actor.traverse(object => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) {
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) material.dispose();
        }
      });
    }
    this.cameraMode = sequence.previousCameraMode ?? 0;
    this.stopSequence = null;
  }

  setBusPassengers(count) {
    this.bus.passengerCount = Math.max(0, count | 0);
    this.bus.passengerGroups.forEach((group, index) => { group.visible = index < Math.min(8, this.bus.passengerCount); });
  }

  setPickupPassengersVisible(visible) {
    if (this.stopGroups.pickup?.userData.people) this.stopGroups.pickup.userData.people.visible = Boolean(visible);
  }

  setTerminalPassengersVisible(visible) {
    if (this.stopGroups.destination?.userData.people) this.stopGroups.destination.userData.people.visible = Boolean(visible);
  }

  setStopHighlight(type, active) {
    const stop = this.stopGroups[type];
    if (stop?.userData.marker) stop.userData.marker.visible = Boolean(active);
  }

  setDoorOpen(open) {
    this.bus.doorTarget = open ? 1 : 0;
  }

  setGearMode(mode, gear = 1) {
    if (!this.bus.gearStick) return;
    this.bus.gearStick.rotation.z = mode === 'R' ? 0.48 : (gear - 3.5) * 0.045;
    this.bus.gearStick.rotation.x = mode === 'R' ? -0.16 : (gear - 1) * 0.025;
  }

  setParkingBrake(active) {
    if (!this.bus.parkLever) return;
    this.bus.parkLever.rotation.z = active ? -0.58 : 0.04;
    this.bus.parkLever.rotation.x = active ? 0.12 : -0.03;
  }

  setBrakeLights(active) {
    this.bus.rearLampMaterial.emissiveIntensity = active ? 2.2 : 0.4;
    this.bus.rearLampMaterial.color.set(active ? 0xff4031 : 0xf13e30);
  }

  updateBusPosition(distance, lateral = 0, speed = 0, steering = 0, snapCamera = false, headingOffset = 0) {
    if (!this.curve) return null;
    const t = clamp(distance / this.length, 0, 1);
    const { point, tangent, right } = this.basisAt(t);
    const busPos = point.clone().addScaledVector(right, lateral);
    busPos.y += 0.12 + Math.sin(Math.abs(distance) * 0.35) * Math.min(Math.abs(speed) * 0.0015, 0.035);
    const yaw = Math.atan2(-tangent.x, -tangent.z);
    const pitch = Math.asin(clamp(tangent.y, -0.8, 0.8));
    this.bus.root.position.copy(busPos);
    // Positive steering is LEFT, matching A / ArrowLeft. The bus body yaws
    // into the turn while the front wheels and multi-turn steering wheel animate.
    this.bus.root.rotation.set(pitch, yaw + headingOffset, clamp(headingOffset * 0.18, -0.12, 0.12), 'YXZ');
    for (const wheel of this.bus.wheels) {
      wheel.group.rotation.x = distance / 0.59;
      if (wheel.front) wheel.pivot.rotation.y = steering;
    }
    this.bus.steeringPivot.rotation.z = steering * 15.5;
    this.bus.doorCurrent += (this.bus.doorTarget - this.bus.doorCurrent) * 0.12;
    this.bus.doorPivots.forEach((door, index) => { door.rotation.y = this.bus.doorCurrent * (index === 0 ? 0.95 : -0.95); });
    this._lastBusInfo = { point, tangent, right, busPos, t };
    if (snapCamera) {
      this.camera.position.copy(busPos).addScaledVector(tangent, -15).add(new THREE.Vector3(0, 9, 0));
      this.camera.lookAt(busPos.clone().add(new THREE.Vector3(0, 2, 0)));
      this.cameraTarget.copy(busPos); this.cameraPosition.copy(this.camera.position);
    }
    return { height: point.y, slope: tangent.y, t, tangent };
  }

  setDashboardTelemetry(data = {}) {
    this.dashboardData = { ...(this.dashboardData || {}), ...data };
  }

  updateDashboardDisplay(delta = 0) {
    this.dashboardRefresh = (this.dashboardRefresh || 0) + delta;
    if (this.dashboardRefresh < 0.12 || !this.bus.instrumentCtx) return;
    this.dashboardRefresh = 0;
    const ctx = this.bus.instrumentCtx;
    const d = this.dashboardData || {};
    const speed = Math.round(d.speed || 0);
    const rpm = Math.round(d.rpm || 700);
    const brake = Math.round(d.brakeTemp || 68);
    const engine = Math.round(d.engineTemp || 78);
    const w = 512, h = 256;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#071116'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#14252a'; ctx.fillRect(8, 8, 496, 240);
    ctx.strokeStyle = '#587176'; ctx.lineWidth = 2; ctx.strokeRect(10, 10, 492, 236);
    ctx.fillStyle = '#a4c5c1'; ctx.font = 'bold 19px Arial'; ctx.fillText(`COACH  |  SPEED LIMIT ${d.speedLimit || 120} KM/H`, 24, 35);
    ctx.strokeStyle = '#35545a'; ctx.beginPath(); ctx.moveTo(24, 48); ctx.lineTo(488, 48); ctx.stroke();
    ctx.fillStyle = '#f2f4e8'; ctx.font = 'bold 76px Arial'; ctx.fillText(String(speed).padStart(3, '0'), 25, 143);
    ctx.fillStyle = '#9fb6b5'; ctx.font = 'bold 20px Arial'; ctx.fillText('KM/H', 196, 140);
    ctx.fillStyle = '#f1b56c'; ctx.font = 'bold 25px Arial'; ctx.fillText(`GEAR ${d.gear || 'D1'}`, 25, 185);
    ctx.fillStyle = '#b7c8c5'; ctx.font = 'bold 18px Arial'; ctx.fillText(`ENGINE  ${rpm.toLocaleString('en-US')} RPM`, 25, 220);
    const bar = (x, y, label, value, max, color) => {
      ctx.fillStyle = '#9db1af'; ctx.font = 'bold 14px Arial'; ctx.fillText(label, x, y - 8);
      ctx.fillStyle = '#263d41'; ctx.fillRect(x, y, 190, 13);
      ctx.fillStyle = color; ctx.fillRect(x, y, 190 * clamp(value / max, 0, 1), 13);
      ctx.fillStyle = '#e6eee8'; ctx.font = 'bold 16px Arial'; ctx.fillText(`${value}°C`, x, y + 39);
    };
    bar(278, 88, 'BRAKE TEMPERATURE', brake, 260, brake >= 155 ? '#ee7359' : '#e5ad60');
    bar(278, 167, 'ENGINE TEMPERATURE', engine, 140, engine >= 105 ? '#ee7359' : '#70b7c3');
    ctx.fillStyle = d.parkingBrake ? '#ffbd65' : '#83d7a1';
    ctx.font = 'bold 15px Arial'; ctx.fillText(d.parkingBrake ? 'PARKING BRAKE SET  ·  SAFE TO BOARD' : (d.brakeFailed ? 'BRAKE SYSTEM FAILURE' : (d.engineRunning === false ? 'ENGINE PROTECTION ACTIVE' : `SHIFT COACH  ·  ${d.shiftAdvice || 'GEAR OK'}`)), 278, 235);
    this.bus.dialNeedles.forEach((needle, index) => {
      const value = index === 0 ? clamp(speed / 120, 0, 1) : index === 1 ? clamp(rpm / 3200, 0, 1) : clamp(brake / 260, 0, 1);
      needle.rotation.z = -0.85 + value * 1.7;
    });
    this.bus.instrumentTexture.needsUpdate = true;
  }

  setCameraMode(mode) {
    this.cameraMode = mode % 2;
    const shell = document.getElementById('game-shell');
    shell?.classList.toggle('cockpit-view', this.cameraMode === 1);
    this.camera.fov = this.cameraMode === 1 ? 78 : 64;
    this.camera.updateProjectionMatrix();
  }

  updateCamera(delta, speed = 0) {
    if (!this._lastBusInfo) return;
    const { busPos, tangent, right } = this._lastBusInfo;
    const dt = Math.min(delta, 0.05);
    if (this.stopSequence) {
      const side = right.clone().multiplyScalar(this.stopSequence.side);
      const desired = busPos.clone()
        .addScaledVector(side, 10.8)
        .addScaledVector(tangent, -5.8)
        .add(new THREE.Vector3(0, 5.8, 0));
      const look = busPos.clone()
        .addScaledVector(side, 1.5)
        .addScaledVector(tangent, 1.2)
        .add(new THREE.Vector3(0, 1.85, 0));
      this.camera.position.lerp(desired, 1 - Math.exp(-dt * 3.4));
      this.camera.lookAt(look);
      return;
    }
    if (this.cameraMode === 1) {
      // True driver's eye point inside the coach cab. Camera and view direction
      // inherit the bus transform, so the dashboard stays in the foreground and
      // the road, mirrors and road edges remain visible through the windshield.
      this.bus.root.updateMatrixWorld(true);
      const bob = Math.sin((this.cockpitClock = (this.cockpitClock || 0) + dt) * 8.5) * Math.min(Math.abs(speed) * 0.0007, 0.018);
      const desired = this.bus.root.localToWorld(new THREE.Vector3(-0.56, 3.10 + bob, -1.58));
      const look = this.bus.root.localToWorld(new THREE.Vector3(-0.23, 3.04, -85));
      const localUp = new THREE.Vector3(0, 1, 0).transformDirection(this.bus.root.matrixWorld);
      this.camera.up.copy(localUp);
      this.camera.position.lerp(desired, 1 - Math.exp(-dt * 14));
      this.camera.lookAt(look);
    } else {
      const behind = 14 + Math.min(Math.abs(speed) * 0.12, 5.2);
      const direction = speed < -0.3 ? 1 : -1;
      const desired = busPos.clone().addScaledVector(tangent, direction * behind).add(new THREE.Vector3(0, 6.4 + Math.min(Math.abs(speed) * 0.03, 1.2), 0));
      const look = busPos.clone().addScaledVector(tangent, speed < -0.3 ? -7 : 9).add(new THREE.Vector3(0, 2.1, 0));
      this.camera.position.lerp(desired, 1 - Math.exp(-dt * 3.6));
      this.camera.lookAt(look);
    }
  }

  updateStopMarkers(delta) {
    this.stopMarkerTime += delta;
    for (const stop of Object.values(this.stopGroups)) {
      const marker = stop?.userData.marker;
      if (!marker || !marker.visible) continue;
      const data = marker.userData;
      const pulse = 0.5 + 0.5 * Math.sin(this.stopMarkerTime * 2.7 + data.phase);
      marker.position.y = data.baseY + 0.32 + pulse * 0.58;
      data.ring.rotation.z += delta * 0.38;
      data.arrow.rotation.y = Math.sin(this.stopMarkerTime * 1.7 + data.phase) * 0.22;
      data.halo.intensity = 9 + pulse * 8;
      data.beam.material.opacity = 0.09 + pulse * 0.07;
    }
  }

  render(delta, distance, lateral, speed, steering = 0, headingOffset = 0) {
    this.updateStreaming(distance);
    this.updateLandmarkVisibility(distance);
    this.updateBusPosition(distance, lateral, speed, steering, false, headingOffset);
    this.updateStopMarkers(delta);
    this.updateCamera(delta, speed);
    this.updateDashboardDisplay(delta);
    this.renderer.render(this.scene, this.camera);
  }

  renderMenu(time) {
    if (this.curve) {
      this.updateStreaming(0);
      this.updateLandmarkVisibility(0);
      this.updateBusPosition(Math.min(22 + Math.sin(time * 0.00025) * 2, this.length * 0.06), 0, 0, Math.sin(time * 0.0007) * 0.12, false);
      const info = this._lastBusInfo;
      const desired = info.busPos.clone().add(new THREE.Vector3(29, 13, 34));
      this.camera.position.lerp(desired, 0.012);
      this.camera.lookAt(info.busPos.clone().add(new THREE.Vector3(0, 2, 0)));
    }
    this.renderer.render(this.scene, this.camera);
  }
}
