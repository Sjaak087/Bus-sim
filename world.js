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

function makeMaterial(color, roughness = 0.9, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, ...extra });
}

export class MountainWorld {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9eb8bb);
    this.scene.fog = new THREE.Fog(0x9eb8bb, 125, 720);

    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1600);
    this.camera.position.set(0, 8, 17);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.HemisphereLight(0xd9edee, 0x58685a, 2.1));
    const sun = new THREE.DirectionalLight(0xffe6bd, 2.5);
    sun.position.set(-80, 140, 50);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -100; sun.shadow.camera.right = 100;
    sun.shadow.camera.top = 120; sun.shadow.camera.bottom = -100;
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0x9fc8dc, 0.55);
    fill.position.set(60, 55, -130);
    this.scene.add(fill);

    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), makeMaterial(0x667d68));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = -120;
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
    this.installResize();
  }

  installResize() {
    const resize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
    };
    window.addEventListener('resize', resize);
    this.resizeHandler = resize;
  }

  createBus() {
    const root = new THREE.Group();
    const yellow = makeMaterial(0xd3a04d, 0.55, { metalness: 0.15 });
    const yellowLight = makeMaterial(0xe4b965, 0.52, { metalness: 0.12 });
    const dark = makeMaterial(0x1b2529, 0.8);
    const glass = new THREE.MeshStandardMaterial({ color: 0x263e48, roughness: 0.18, metalness: 0.25, transparent: true, opacity: 0.88 });
    const rubber = makeMaterial(0x15191a, 0.95);
    const metal = makeMaterial(0x899496, 0.45, { metalness: 0.65 });
    const lamp = new THREE.MeshStandardMaterial({ color: 0xffe4a0, emissive: 0xffc15d, emissiveIntensity: 1.4, roughness: 0.25 });

    const addBox = (parent, material, size, pos, cast = true) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
      mesh.position.set(...pos);
      mesh.castShadow = cast; mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    // Main coach shell and lower chassis.
    addBox(root, yellow, [2.78, 2.8, 7.8], [0, 2.05, 0]);
    addBox(root, yellowLight, [2.82, 0.28, 7.85], [0, 3.48, 0]);
    addBox(root, dark, [2.88, 0.42, 7.95], [0, 0.78, 0]);
    addBox(root, yellowLight, [2.84, 0.12, 7.82], [0, 1.05, 0]);
    addBox(root, dark, [2.45, 0.18, 7.3], [0, 0.47, 0]);

    // Windscreen and destination display at the nose (the bus points along -Z).
    addBox(root, glass, [2.25, 1.12, 0.08], [0, 2.84, -3.94], false);
    addBox(root, dark, [2.3, 0.2, 0.11], [0, 3.46, -3.91]);
    addBox(root, dark, [2.42, 0.18, 0.12], [0, 2.18, -3.96]);
    addBox(root, dark, [2.55, 0.24, 0.13], [0, 1.52, -3.99]);
    addBox(root, metal, [0.85, 0.055, 0.04], [0, 1.83, -4.06], false);
    addBox(root, lamp, [0.36, 0.22, 0.1], [-1.0, 1.7, -4.03], false);
    addBox(root, lamp, [0.36, 0.22, 0.1], [1.0, 1.7, -4.03], false);
    addBox(root, dark, [0.35, 0.09, 0.12], [-0.95, 1.32, -4.04]);
    addBox(root, dark, [0.35, 0.09, 0.12], [0.95, 1.32, -4.04]);

    // Side passenger windows and trim.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const z = -2.72 + i * 1.12;
        addBox(root, glass, [0.045, 1.02, 0.88], [side * 1.405, 2.88, z], false);
        addBox(root, dark, [0.05, 0.055, 0.94], [side * 1.435, 3.42, z], false);
      }
      addBox(root, yellowLight, [0.05, 0.12, 7.2], [side * 1.42, 1.72, 0], false);
      addBox(root, dark, [0.05, 0.1, 0.9], [side * 1.44, 1.45, 1.8]);
      addBox(root, metal, [0.06, 0.08, 0.45], [side * 1.47, 1.55, 1.65], false);
    }

    // Rear lights and roof hardware.
    addBox(root, dark, [0.72, 0.25, 0.22], [-0.78, 1.72, 3.98]);
    addBox(root, dark, [0.72, 0.25, 0.22], [0.78, 1.72, 3.98]);
    addBox(root, lamp, [0.24, 0.16, 0.04], [-1.02, 1.78, 4.1], false);
    addBox(root, lamp, [0.24, 0.16, 0.04], [1.02, 1.78, 4.1], false);
    addBox(root, dark, [1.4, 0.28, 1.25], [0, 3.73, 0.9]);
    addBox(root, metal, [1.5, 0.05, 0.7], [0, 3.91, 0.9], false);

    // Wheels with hubs; front pair steers visually.
    const wheels = [];
    for (const z of [-2.55, 2.55]) {
      for (const side of [-1, 1]) {
        const wheelGroup = new THREE.Group();
        wheelGroup.position.set(side * 1.47, 0.78, z);
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.57, 0.57, 0.34, 24), rubber);
        tire.rotation.z = Math.PI / 2;
        tire.castShadow = true; wheelGroup.add(tire);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.365, 16), metal);
        hub.rotation.z = Math.PI / 2;
        wheelGroup.add(hub);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.38, 12), dark);
        cap.rotation.z = Math.PI / 2;
        wheelGroup.add(cap);
        root.add(wheelGroup); wheels.push({ group: wheelGroup, front: z < 0, side });
      }
    }

    // Mirrors, aerials and a roof beacon.
    for (const side of [-1, 1]) {
      const mirrorStem = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.58), dark);
      mirrorStem.position.set(side * 1.52, 2.9, -3.45); mirrorStem.rotation.x = -0.22; root.add(mirrorStem);
      addBox(root, dark, [0.15, 0.36, 0.42], [side * 1.6, 2.96, -3.72]);
    }
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.13, 12), lamp);
    beacon.position.set(0, 3.99, -0.4); root.add(beacon);

    // Cockpit details visible in the close camera.
    addBox(root, dark, [2.1, 0.18, 0.55], [0, 2.0, -3.05]);
    addBox(root, metal, [0.65, 0.12, 0.22], [0, 2.12, -3.2], false);
    const steering = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.035, 8, 18), dark);
    steering.position.set(-0.65, 2.28, -3.25); steering.rotation.y = 0.1; root.add(steering);

    return { root, wheels, steering, beacon };
  }

  clearRoute() {
    while (this.routeGroup.children.length) {
      const child = this.routeGroup.children.pop();
      child.parent = null;
      child.traverse?.(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material && !Array.isArray(obj.material)) obj.material.dispose();
      });
    }
  }

  buildRoute(route) {
    this.clearRoute();
    const points = route.points.map(p => new THREE.Vector3(p[0], p[1], p[2]));
    this.curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.32);
    this.length = this.curve.getLength();
    this.current = route;
    this.scene.fog.color.set(route.scenery === 'snow' ? 0xb4c7c7 : 0x9eb8bb);
    this.scene.background.set(route.scenery === 'snow' ? 0xb4c7c7 : 0x9eb8bb);
    this.ground.material.color.set(route.scenery === 'snow' ? 0x94a8a4 : 0x667d68);

    this.createTerrain(route);
    this.createRoad();
    this.createGuardrails();
    this.createRoadMarks();
    this.createScenery(route);
    this.createDistantMountains(route);
    this.updateBusPosition(0, 0, 0, true);
  }

  basisAt(t) {
    const clampedT = clamp(t, 0, 1);
    const point = this.curve.getPointAt(clampedT);
    const tangent = this.curve.getTangentAt(clampedT).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, UP).normalize();
    if (right.lengthSq() < 0.01) right.set(1, 0, 0);
    return { point, tangent, right };
  }

  createTerrain(route) {
    // A wide, sloping mountain surface follows the route so the road and trees
    // sit in the landscape instead of appearing to float above a flat plane.
    const along = 300;
    const across = 32;
    const halfWidth = 92;
    const positions = [];
    const indices = [];
    const snow = route.scenery === 'snow';
    for (let i = 0; i <= along; i++) {
      const t = i / along;
      const { point, right } = this.basisAt(t);
      for (let j = 0; j <= across; j++) {
        const offset = -halfWidth + (j / across) * halfWidth * 2;
        const distance = Math.max(0, Math.abs(offset) - 5.8);
        const slopeDrop = distance * 0.235 + Math.max(0, distance - 60) * 0.08;
        const undulation = Math.sin(t * 34 + offset * 0.047) * 0.42 + Math.cos(t * 19 - offset * 0.075) * 0.28;
        const y = point.y - 0.18 - slopeDrop + undulation;
        const p = point.clone().addScaledVector(right, offset);
        positions.push(p.x, y, p.z);
        if (i < along && j < across) {
          const a = i * (across + 1) + j;
          const b = a + across + 1;
          indices.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const terrainMat = makeMaterial(snow ? 0x849b98 : 0x526c58, 1, { side: THREE.DoubleSide });
    const terrain = new THREE.Mesh(geo, terrainMat);
    terrain.receiveShadow = true;
    this.routeGroup.add(terrain);
  }

  createRoad() {
    const count = 500;
    const halfWidth = 5.7;
    const positions = [], uvs = [], indices = [];
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const { point, right } = this.basisAt(t);
      const left = point.clone().addScaledVector(right, -halfWidth);
      const rightEdge = point.clone().addScaledVector(right, halfWidth);
      positions.push(left.x, left.y + 0.06, left.z, rightEdge.x, rightEdge.y + 0.06, rightEdge.z);
      uvs.push(0, t * 80, 1, t * 80);
      if (i < count) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices); geo.computeVertexNormals();
    const asphalt = new THREE.Mesh(geo, makeMaterial(0x3d4548, 0.96, { side: THREE.DoubleSide }));
    asphalt.receiveShadow = true; this.routeGroup.add(asphalt);

    // Soft gravel shoulders.
    for (const side of [-1, 1]) {
      const shoulderPositions = [];
      const shoulderIndices = [];
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const { point, right } = this.basisAt(t);
        const a = point.clone().addScaledVector(right, side * halfWidth);
        const b = point.clone().addScaledVector(right, side * (halfWidth + 2.2));
        shoulderPositions.push(a.x, a.y + 0.01, a.z, b.x, b.y - 0.04, b.z);
        if (i < count) { const j = i * 2; shoulderIndices.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(shoulderPositions, 3));
      g.setIndex(shoulderIndices); g.computeVertexNormals();
      const shoulder = new THREE.Mesh(g, makeMaterial(0x777b6b, 1, { side: THREE.DoubleSide }));
      shoulder.receiveShadow = true; this.routeGroup.add(shoulder);
    }
  }

  createGuardrails() {
    const samples = 200;
    for (const side of [-1, 1]) {
      const railPoints = [];
      for (let i = 0; i <= samples; i++) {
        const { point, right } = this.basisAt(i / samples);
        railPoints.push(point.clone().addScaledVector(right, side * 5.68).add(new THREE.Vector3(0, 0.95, 0)));
      }
      const curve = new THREE.CatmullRomCurve3(railPoints);
      const rail = new THREE.Mesh(new THREE.TubeGeometry(curve, samples, 0.095, 7, false), makeMaterial(0x9aaba9, 0.43, { metalness: 0.55 }));
      rail.castShadow = true; this.routeGroup.add(rail);
      // Guardrail posts.
      for (let i = 4; i < samples; i += 9) {
        const p = railPoints[i];
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, 0.12), makeMaterial(0x637273, 0.7));
        post.position.copy(p); post.position.y -= 0.45; post.castShadow = true; this.routeGroup.add(post);
      }
    }
  }

  createRoadMarks() {
    const markMat = makeMaterial(0xd9d3ba, 0.8);
    const edgeMat = makeMaterial(0xd8d1b4, 0.85);
    const markGeo = new THREE.BoxGeometry(0.12, 0.025, 5.3);
    const edgeGeo = new THREE.BoxGeometry(0.12, 0.025, 1.3);
    for (let d = 10; d < this.length - 7; d += 17) {
      const t = d / this.length;
      const { point, tangent, right } = this.basisAt(t);
      const angle = Math.atan2(-tangent.x, -tangent.z);
      const mark = new THREE.Mesh(markGeo, markMat);
      mark.position.copy(point).add(new THREE.Vector3(0, 0.09, 0));
      mark.rotation.y = angle; this.routeGroup.add(mark);
      for (const side of [-1, 1]) {
        const edge = new THREE.Mesh(edgeGeo, edgeMat);
        edge.position.copy(point).addScaledVector(right, side * 5.26).add(new THREE.Vector3(0, 0.095, 0));
        edge.rotation.y = angle; this.routeGroup.add(edge);
      }
    }
  }

  createTree(x, y, z, scale, random, snow = false) {
    const group = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * scale, 0.28 * scale, 2.0 * scale, 7), makeMaterial(0x554536));
    trunk.position.y = scale; trunk.castShadow = true; group.add(trunk);
    const leafColor = snow ? (random() > .5 ? 0x536e70 : 0x6a8583) : (random() > .5 ? 0x24483a : 0x315747);
    const leavesMat = makeMaterial(leafColor, 0.95);
    for (let i = 0; i < 3; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry((1.28 - i * .23) * scale, 2.7 * scale, 8), leavesMat);
      cone.position.y = (2.1 + i * 1.12) * scale;
      cone.castShadow = true; group.add(cone);
    }
    group.position.set(x, y, z); group.rotation.y = random() * Math.PI; this.routeGroup.add(group);
  }

  createRock(x, y, z, scale, random, snow = false) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(scale, 0), makeMaterial(snow ? 0x8d9c9b : 0x727c72, 1));
    rock.position.set(x, y + scale * 0.48, z);
    rock.rotation.set(random(), random(), random());
    rock.scale.set(1.2, 0.7 + random() * .5, 0.85);
    rock.castShadow = true; this.routeGroup.add(rock);
  }

  createScenery(route) {
    const random = seeded(route.id * 341);
    const snow = route.scenery === 'snow';
    for (let i = 0; i < 130; i++) {
      const t = 0.015 + random() * 0.97;
      const { point, right } = this.basisAt(t);
      const side = random() > .5 ? 1 : -1;
      const distance = 10 + random() * 30;
      const p = point.clone().addScaledVector(right, side * distance);
      const surfaceY = point.y - 0.18 - Math.max(0, distance - 5.8) * 0.235 - Math.max(0, distance - 65) * 0.08;
      if (random() > (snow ? 0.74 : 0.2)) {
        this.createRock(p.x, surfaceY, p.z, 1 + random() * 3.5, random, snow);
      } else {
        const scale = 0.65 + random() * 1.25;
        this.createTree(p.x, surfaceY, p.z, scale, random, snow);
      }
    }

    // Small route markers on the shoulder.
    const signMat = makeMaterial(0xe3dfcd, 0.65);
    const postMat = makeMaterial(0x4f5c5b);
    for (let d = 70; d < this.length - 40; d += 155) {
      const { point, right } = this.basisAt(d / this.length);
      const side = d % 2 ? 1 : -1;
      const signPos = point.clone().addScaledVector(right, side * 7.8);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.8, 8), postMat);
      post.position.copy(signPos); post.position.y += 0.6; this.routeGroup.add(post);
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.12), signMat);
      board.position.copy(signPos); board.position.y += 1.55; board.rotation.y = Math.atan2(-right.x * side, -right.z * side); this.routeGroup.add(board);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.055, 0.135), makeMaterial(0x3a5b59));
      stripe.position.copy(board.position); stripe.position.y += 0.12; stripe.rotation.y = board.rotation.y; this.routeGroup.add(stripe);
    }
  }

  createDistantMountains(route) {
    const random = seeded(route.id * 725 + 12);
    const snow = route.scenery === 'snow';
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const radius = 350 + random() * 100;
      const h = 70 + random() * 115;
      const geo = new THREE.ConeGeometry(60 + random() * 40, h, 5 + Math.floor(random() * 3));
      const mountain = new THREE.Mesh(geo, makeMaterial(snow ? 0x9caead : 0x657d78, 1));
      mountain.position.set(Math.cos(angle) * radius, h * 0.32 - 4, -280 + Math.sin(angle) * radius);
      mountain.rotation.y = random() * Math.PI; this.routeGroup.add(mountain);
      if (snow) {
        const cap = new THREE.Mesh(new THREE.ConeGeometry(25 + random() * 22, h * .38, 5), makeMaterial(0xdce5df, 0.98));
        cap.position.set(mountain.position.x, mountain.position.y + h * .31, mountain.position.z);
        cap.rotation.y = mountain.rotation.y; this.routeGroup.add(cap);
      }
    }
  }

  updateBusPosition(distance, lateral = 0, speed = 0, snapCamera = false) {
    if (!this.curve) return null;
    const t = clamp(distance / this.length, 0, 1);
    const { point, tangent, right } = this.basisAt(t);
    const busPos = point.clone().addScaledVector(right, lateral);
    busPos.y += 0.08;
    const yaw = Math.atan2(-tangent.x, -tangent.z);
    const pitch = Math.asin(clamp(tangent.y, -0.8, 0.8));
    this.bus.root.position.copy(busPos);
    this.bus.root.rotation.set(pitch, yaw, 0, 'YXZ');
    this.bus.root.rotation.z += clamp(-lateral * 0.012, -0.08, 0.08);
    for (const wheel of this.bus.wheels) {
      wheel.group.rotation.x += speed * 0.035;
      if (wheel.front) wheel.group.rotation.y = clamp(lateral * -0.03, -0.28, 0.28);
    }
    if (this.bus.steering) this.bus.steering.rotation.z = -clamp(lateral * .08, -.4, .4);
    this._lastBusInfo = { point, tangent, right, busPos, t };
    if (snapCamera) {
      this.camera.position.copy(busPos).addScaledVector(tangent, -15).add(new THREE.Vector3(0, 9, 0));
      this.camera.lookAt(busPos.clone().add(new THREE.Vector3(0, 2, 0)));
      this.cameraTarget.copy(busPos);
      this.cameraPosition.copy(this.camera.position);
    }
    return { height: point.y, slope: tangent.y, t, tangent };
  }

  setCameraMode(mode) {
    this.cameraMode = mode % 2;
  }

  updateCamera(delta, speed = 0) {
    if (!this._lastBusInfo) return;
    const { busPos, tangent, right } = this._lastBusInfo;
    const dt = Math.min(delta, 0.05);
    if (this.cameraMode === 1) {
      const desired = busPos.clone().addScaledVector(tangent, 0.12).add(new THREE.Vector3(0, 3.0, 0)).addScaledVector(right, -0.1);
      const look = busPos.clone().addScaledVector(tangent, 35).add(new THREE.Vector3(0, 1.2, 0));
      this.camera.position.lerp(desired, 1 - Math.exp(-dt * 8));
      this.camera.lookAt(look);
    } else {
      const behind = 12.5 + Math.min(speed * 0.11, 4.2);
      const height = 6.0 + Math.min(speed * 0.03, 1.0);
      const desired = busPos.clone().addScaledVector(tangent, -behind).add(new THREE.Vector3(0, height, 0));
      const look = busPos.clone().addScaledVector(tangent, 8).add(new THREE.Vector3(0, 2.2, 0));
      this.camera.position.lerp(desired, 1 - Math.exp(-dt * 3.4));
      this.camera.lookAt(look);
    }
  }

  render(delta, distance, lateral, speed) {
    this.updateBusPosition(distance, lateral, speed, false);
    this.updateCamera(delta, speed);
    this.renderer.render(this.scene, this.camera);
  }

  renderMenu(time) {
    if (this.curve) {
      this.updateBusPosition(Math.min(22 + Math.sin(time * .00025) * 2, this.length * .06), 0, 0, false);
      const info = this._lastBusInfo;
      const desired = info.busPos.clone().add(new THREE.Vector3(27, 11, 29));
      this.camera.position.lerp(desired, 0.012);
      this.camera.lookAt(info.busPos.clone().add(new THREE.Vector3(0, 2, 0)));
    }
    this.renderer.render(this.scene, this.camera);
  }
}
