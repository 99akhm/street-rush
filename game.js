import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

// STREET RUSH 3D v2.0 — improved visuals, continuous barriers, smooth physics
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8ec1de);
scene.fog = new THREE.Fog(0x8ec1de, 120, 310);

const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 450);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

// Lighting
scene.add(new THREE.HemisphereLight(0xeef7ff, 0x3b5239, 1.65));
const sun = new THREE.DirectionalLight(0xfff0d4, 2.3);
sun.position.set(-55, 85, 45);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 220;
const d = 80;
sun.shadow.camera.left = -d;
sun.shadow.camera.right = d;
sun.shadow.camera.top = d;
sun.shadow.camera.bottom = -d;
sun.shadow.bias = -0.0005;
scene.add(sun);

const mat = (c, r = 0.8, m = 0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...extra });

// --- Procedural Canvas Textures ---
function createAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Base asphalt
  ctx.fillStyle = '#252b33';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle tire wear lanes
  const laneGrad = ctx.createLinearGradient(0, 0, 512, 0);
  laneGrad.addColorStop(0.0, 'rgba(0,0,0,0.22)');
  laneGrad.addColorStop(0.12, 'rgba(255,255,255,0.03)');
  laneGrad.addColorStop(0.32, 'rgba(0,0,0,0.18)');
  laneGrad.addColorStop(0.5, 'rgba(255,255,255,0.02)');
  laneGrad.addColorStop(0.68, 'rgba(0,0,0,0.18)');
  laneGrad.addColorStop(0.88, 'rgba(255,255,255,0.03)');
  laneGrad.addColorStop(1.0, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = laneGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Grain noise
  for (let i = 0; i < 14000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 25 + Math.floor(Math.random() * 48);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 6},0.45)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp edge lines
  ctx.fillStyle = '#eceef2';
  ctx.fillRect(18, 0, 12, 512);
  ctx.fillRect(482, 0, 12, 512);

  // Dashed center line
  ctx.fillStyle = 'rgba(225,232,240,0.88)';
  ctx.fillRect(250, 40, 12, 210);
  ctx.fillRect(250, 310, 12, 160);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

function createCurbTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e03c31';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#f2f4f7';
  ctx.fillRect(0, 64, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createGrassTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#3f7344';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shade = Math.random() > 0.5 ? 'rgba(92,150,86,0.35)' : 'rgba(38,78,42,0.35)';
    ctx.fillStyle = shade;
    ctx.fillRect(x, y, 2, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 34);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const grassMat = new THREE.MeshStandardMaterial({ map: createGrassTexture(), roughness: 0.96 });
const asphaltTex = createAsphaltTexture();
const asphaltMat = new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.88, metalness: 0.04 });
const curbTex = createCurbTexture();
const curbMat = new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.75 });
const shoulderMat = mat(0x6e7378, 0.95);
const railWhiteMat = mat(0xe6ebf0, 0.42, 0.35);
const railPostMat = mat(0x4f5b66, 0.65, 0.5);
const railStripeMat = mat(0xd9382e, 0.5, 0.15);
const darkMat = mat(0x101923, 0.6, 0.25);
const glassMat = mat(0x0c2436, 0.12, 0.45);
const yellowMat = mat(0xffc64b, 0.4, 0.1);
const redMat = mat(0xe34a3d, 0.5);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), grassMat);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.05;
ground.receiveShadow = true;
scene.add(ground);

// --- Track Curve ---
const anchors = [
  [0, 0, 43], [17, 0, 43], [30, 0, 37], [36, 0, 25], [34, 0, 13], [25, 0, 5], [12, 0, 3],
  [5, 0, -7], [10, 0, -20], [23, 0, -29], [30, 0, -42], [22, 0, -53], [7, 0, -57],
  [-10, 0, -54], [-25, 0, -45], [-34, 0, -32], [-32, 0, -19], [-22, 0, -10],
  [-31, 0, 1], [-39, 0, 14], [-36, 0, 28], [-25, 0, 39], [-11, 0, 44]
].map(p => new THREE.Vector3(...p));

const curve = new THREE.CatmullRomCurve3(anchors, true, 'catmullrom', 0.22);
const ROAD_W = 10.6;
const BARRIER_OFFSET = ROAD_W / 2 + 1.55;
const SEGMENTS = 640;

// Cache track samples for fast lookup and minimap
const trackSamples = [];
for (let i = 0; i < SEGMENTS; i++) {
  const t = i / SEGMENTS;
  const p = curve.getPointAt(t);
  const tan = curve.getTangentAt(t).normalize();
  const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
  trackSamples.push({ t, p, tan, side });
}

function frame(t) {
  const norm = ((t % 1) + 1) % 1;
  const p = curve.getPointAt(norm);
  const tan = curve.getTangentAt(norm).normalize();
  const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
  return { p, tan, side };
}

function buildRibbon(offset, width, y, material, uRepeat = 1, vRepeat = 1) {
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    const f = trackSamples[i % SEGMENTS];
    const pLeft = f.p.clone().addScaledVector(f.side, offset - width / 2);
    const pRight = f.p.clone().addScaledVector(f.side, offset + width / 2);
    pos.push(pLeft.x, y, pLeft.z, pRight.x, y, pRight.z);
    const v = (i / SEGMENTS) * vRepeat;
    uv.push(0, v, uRepeat, v);
    if (i < SEGMENTS) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

// Road surface, shoulders, and alternating red-white curbs
const trackLength = curve.getLength();
buildRibbon(0, ROAD_W + 3.4, 0.0, shoulderMat, 1, 1);
buildRibbon(0, ROAD_W, 0.03, asphaltMat, 1, trackLength / 10);
buildRibbon(-ROAD_W / 2 - 0.35, 0.8, 0.045, curbMat, 1, trackLength / 3.2);
buildRibbon(ROAD_W / 2 + 0.35, 0.8, 0.045, curbMat, 1, trackLength / 3.2);

// Continuous smooth guardrail ribbon along both sides
function buildGuardrail(sideSign) {
  const dist = sideSign * BARRIER_OFFSET;
  const railHeight = 0.42;
  const yBottom = 0.48;
  const yTop = yBottom + railHeight;
  const thickness = 0.14;

  const pos = [];
  const uv = [];
  const idx = [];

  for (let i = 0; i <= SEGMENTS; i++) {
    const f = trackSamples[i % SEGMENTS];
    const center = f.p.clone().addScaledVector(f.side, dist);
    const outer = center.clone().addScaledVector(f.side, sideSign * thickness);

    // 4 verts per ring: innerBottom, innerTop, outerTop, outerBottom
    pos.push(
      center.x, yBottom, center.z,
      center.x, yTop, center.z,
      outer.x, yTop, outer.z,
      outer.x, yBottom, outer.z
    );
    const v = (i / SEGMENTS) * (trackLength / 6);
    uv.push(0, v, 0.5, v, 0.7, v, 1, v);

    if (i < SEGMENTS) {
      const a = i * 4;
      const b = a + 4;
      // Inner face
      idx.push(a, a + 1, b, a + 1, b + 1, b);
      // Top face
      idx.push(a + 1, a + 2, b + 1, a + 2, b + 2, b + 1);
      // Outer face
      idx.push(a + 2, a + 3, b + 2, a + 3, b + 3, b + 2);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const rail = new THREE.Mesh(g, railWhiteMat);
  rail.castShadow = true;
  rail.receiveShadow = true;
  scene.add(rail);

  // Guardrail stripe accent
  const stripeGeo = new THREE.BufferGeometry();
  const sPos = [];
  const sIdx = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    const f = trackSamples[i % SEGMENTS];
    const pIn = f.p.clone().addScaledVector(f.side, dist - sideSign * 0.015);
    sPos.push(pIn.x, yBottom + 0.14, pIn.z, pIn.x, yBottom + 0.28, pIn.z);
    if (i < SEGMENTS) {
      const a = i * 2;
      sIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  stripeGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
  stripeGeo.setIndex(sIdx);
  stripeGeo.computeVertexNormals();
  const stripe = new THREE.Mesh(stripeGeo, railStripeMat);
  stripe.material.side = THREE.DoubleSide;
  scene.add(stripe);

  // Metal support posts using InstancedMesh for high FPS
  const postStep = 6;
  const postCount = Math.floor(SEGMENTS / postStep);
  const postGeo = new THREE.BoxGeometry(0.14, 0.96, 0.14);
  const posts = new THREE.InstancedMesh(postGeo, railPostMat, postCount);
  posts.castShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < postCount; i++) {
    const f = trackSamples[i * postStep];
    const c = f.p.clone().addScaledVector(f.side, dist + sideSign * 0.09);
    dummy.position.set(c.x, 0.44, c.z);
    dummy.rotation.y = Math.atan2(f.tan.x, f.tan.z);
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
  }
  posts.instanceMatrix.needsUpdate = true;
  scene.add(posts);
}

buildGuardrail(-1);
buildGuardrail(1);

// Scenic trees (avoiding track overlap)
const trunkMat = mat(0x5c3e26, 0.9);
const leafMats = [mat(0x215735, 0.85), mat(0x2a693e, 0.85), mat(0x357847, 0.85)];
for (let i = 0; i < 88; i++) {
  const t = (i * 0.61803398875) % 1;
  const { p, side } = frame(t);
  const sgn = i % 2 ? 1 : -1;
  const c = p.clone().addScaledVector(side, sgn * (15 + (i % 4) * 2.8));
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 2.2, 6), trunkMat);
  trunk.position.set(c.x, 1.0, c.z);
  trunk.castShadow = true;
  scene.add(trunk);
  const crown = new THREE.Mesh(new THREE.ConeGeometry(1.8 + (i % 3) * 0.2, 4.4 + (i % 2) * 0.6, 7), leafMats[i % 3]);
  crown.position.set(c.x, 3.8, c.z);
  crown.castShadow = true;
  scene.add(crown);
}

// Trackside lamps
for (let i = 0; i < 36; i += 2) {
  const { p, side, tan } = frame(i / 36);
  const c = p.clone().addScaledVector(side, BARRIER_OFFSET + 1.3);
  const lampGroup = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 4.4, 8), darkMat);
  pole.position.y = 2.2;
  lampGroup.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.2), darkMat);
  arm.position.set(0, 4.35, -0.5);
  lampGroup.add(arm);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.55), yellowMat);
  head.position.set(0, 4.3, -1.0);
  lampGroup.add(head);
  lampGroup.position.set(c.x, 0, c.z);
  lampGroup.rotation.y = Math.atan2(side.x, side.z);
  scene.add(lampGroup);
}

// Start/finish checkered line
{
  const { p, tan, side } = frame(0);
  const rows = 2;
  const cols = 16;
  const tileW = ROAD_W / cols;
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < cols; i++) {
      const s = -ROAD_W / 2 + (i + 0.5) * tileW;
      const tile = new THREE.Mesh(
        new THREE.BoxGeometry(tileW + 0.01, 0.02, 0.55),
        mat((i + r) % 2 ? 0x111820 : 0xffffff, 0.7)
      );
      const c = p.clone().addScaledVector(side, s).addScaledVector(tan, (r - 0.5) * 0.55);
      tile.position.set(c.x, 0.045, c.z);
      tile.rotation.y = Math.atan2(tan.x, tan.z);
      scene.add(tile);
    }
  }
}

// Start gantry
{
  const { p, tan } = frame(0);
  const g = new THREE.Group();
  const pillarGeo = new THREE.BoxGeometry(0.5, 5.4, 0.5);
  const leftP = new THREE.Mesh(pillarGeo, darkMat);
  leftP.position.set(-ROAD_W / 2 - 1.2, 2.7, 0);
  leftP.castShadow = true;
  const rightP = leftP.clone();
  rightP.position.x = ROAD_W / 2 + 1.2;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(ROAD_W + 3, 0.65, 0.65), darkMat);
  beam.position.y = 5.3;
  g.add(leftP, rightP, beam);
  for (let i = 0; i < 5; i++) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.36, 0.16), i < 3 ? redMat : yellowMat);
    l.position.set(-3.2 + i * 1.6, 4.9, 0.35);
    g.add(l);
  }
  g.position.set(p.x, 0, p.z);
  g.rotation.y = Math.atan2(tan.x, tan.z);
  scene.add(g);
}

// Ramp placed cleanly on a straight section
const rampT = 0.285;
{
  const { p, tan } = frame(rampT);
  const ramp = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(ROAD_W * 0.68, 0.68, 7.2), mat(0x182b3a, 0.5, 0.3));
  body.position.y = 0.28;
  body.castShadow = true;
  ramp.add(body);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(ROAD_W * 0.64, 0.12, 7.0), mat(0x19b9d1, 0.3, 0.2));
  deck.position.set(0, 0.68, 0.1);
  deck.rotation.x = -0.14;
  ramp.add(deck);
  ramp.position.set(p.x, 0.02, p.z);
  ramp.rotation.y = Math.atan2(tan.x, tan.z);
  scene.add(ramp);
}

// --- Car Builder ---
function makeCar(color) {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const paint = mat(color, 0.22, 0.65);
  const tire = mat(0x0b0f14, 0.94);
  const rim = mat(0xbac7d2, 0.2, 0.85);
  const headLamp = mat(0xe6f9ff, 0.15, 0.1, { emissive: 0x80d8ff, emissiveIntensity: 0.6 });
  const tailLamp = mat(0xff2a2a, 0.2, 0.1, { emissive: 0xd91a1a, emissiveIntensity: 0.8 });

  const box = (parent, w, h, d, x, y, z, m, shadow = true) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    o.castShadow = shadow;
    parent.add(o);
    return o;
  };

  box(bodyPivot, 1.94, 0.46, 4.15, 0, 0.52, 0, paint);
  box(bodyPivot, 1.8, 0.2, 1.38, 0, 0.76, 1.22, paint);
  box(bodyPivot, 1.48, 0.62, 1.85, 0, 1.0, -0.22, glassMat);
  box(bodyPivot, 1.24, 0.12, 1.12, 0, 1.35, -0.22, paint);
  box(bodyPivot, 1.92, 0.16, 0.5, 0, 0.56, -1.96, darkMat);
  box(bodyPivot, 2.18, 0.12, 0.46, 0, 1.06, -2.02, darkMat);
  // Spoiler uprights
  box(bodyPivot, 0.1, 0.42, 0.24, -0.68, 0.86, -1.95, darkMat);
  box(bodyPivot, 0.1, 0.42, 0.24, 0.68, 0.86, -1.95, darkMat);

  // Lights
  for (const x of [-0.64, 0.64]) {
    box(bodyPivot, 0.44, 0.11, 0.08, x, 0.71, 2.06, headLamp, false);
    box(bodyPivot, 0.42, 0.1, 0.08, x, 0.67, -2.08, tailLamp, false);
  }

  // Wheels
  const wheels = [];
  for (const x of [-0.98, 0.98]) {
    for (const z of [-1.28, 1.28]) {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.39, z);
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.28, 18), tire);
      w.rotation.z = Math.PI / 2;
      w.castShadow = true;
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 12), rim);
      h.rotation.z = Math.PI / 2;
      pivot.add(w, h);
      root.add(pivot);
      wheels.push({ pivot, front: z > 0, mesh: w });
    }
  }

  root.userData = { bodyPivot, wheels };
  return root;
}

const player = makeCar(0xe52f42);
scene.add(player);

const rivalOffsets = [-2.2, 2.0, -0.4];
const rivals = [makeCar(0xffb52e), makeCar(0x39a9ff), makeCar(0xb78cff)];
rivals.forEach(r => scene.add(r));
const rivalT = [0.14, 0.47, 0.72];
const rivalState = rivals.map((_, i) => ({
  t: rivalT[i],
  lat: rivalOffsets[i],
  latVel: 0,
  speedBoost: 0,
  hitCooldown: 0,
  yawOffset: 0,
  roll: 0,
  pitch: 0
}));

// --- Controls (Touch + Keyboard) ---
const controls = { left: false, right: false, gas: false, brake: false };

function setControl(key, state) {
  controls[key] = state;
  const el = document.querySelector(`[data-control="${key}"]`);
  if (el) el.classList.toggle('active', state);
}

function clearControls() {
  Object.keys(controls).forEach(k => setControl(k, false));
}

document.querySelectorAll('[data-control]').forEach(btn => {
  const key = btn.dataset.control;
  let pid = null;
  btn.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (pid !== null) return;
    pid = e.pointerId;
    try { btn.setPointerCapture(pid); } catch {}
    setControl(key, true);
  });
  const release = e => {
    if (pid === null || e.pointerId !== pid) return;
    e.preventDefault();
    pid = null;
    setControl(key, false);
  };
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('lostpointercapture', () => {
    pid = null;
    setControl(key, false);
  });
});

const keyMap = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'gas', KeyW: 'gas',
  ArrowDown: 'brake', KeyS: 'brake'
};
window.addEventListener('keydown', e => {
  if (keyMap[e.code]) { e.preventDefault(); setControl(keyMap[e.code], true); }
});
window.addEventListener('keyup', e => {
  if (keyMap[e.code]) { e.preventDefault(); setControl(keyMap[e.code], false); }
});
window.addEventListener('blur', clearControls);
document.addEventListener('visibilitychange', () => { if (document.hidden) clearControls(); });

// --- Game State ---
let speed = 0;
let lateralVel = 0;
let yawVel = 0;
let steerAngle = 0;
let started = false;
let time = 0;
let laps = 0;
let air = 0;
let vertical = 0;
let last = performance.now();
let prevT = 0;
let trackT = 0.012;
let bodyRoll = 0;
let bodyPitch = 0;
let cameraShake = 0;

const $ = id => document.getElementById(id);
const mapCanvas = $('minimap');
const mapCtx = mapCanvas.getContext('2d');

const initialCard = `
  <h1>STREET RUSH</h1>
  <div class="tag">3D ARCADE RACING · v2.0</div>
  <p>Улучшенные текстуры дороги, сплошные отбойники, плавный руль и физика скольжения.</p>
  <button id="start">СТАРТОВАТЬ</button>
  <p class="hint">Кнопки на экране или W / A / S / D</p>
`;

function showOverlay(html) {
  $('card').innerHTML = html;
  $('overlay').classList.remove('hidden');
  const startBtn = $('start');
  if (startBtn) startBtn.addEventListener('click', resetGame, { once: true });
}

function placeCar(t) {
  const { p, tan } = frame(t);
  player.position.set(p.x, 0.05, p.z);
  player.rotation.y = Math.atan2(tan.x, tan.z);
}

function resetGame() {
  speed = 0;
  lateralVel = 0;
  yawVel = 0;
  steerAngle = 0;
  bodyRoll = 0;
  bodyPitch = 0;
  cameraShake = 0;
  time = 0;
  laps = 0;
  air = 0;
  vertical = 0;
  trackT = 0.012;
  prevT = trackT;
  placeCar(trackT);
  const initT = [0.14, 0.47, 0.72];
  for (let i = 0; i < rivalState.length; i++) {
    rivalState[i].t = initT[i];
    rivalState[i].lat = rivalOffsets[i];
    rivalState[i].latVel = 0;
    rivalState[i].speedBoost = 0;
    rivalState[i].hitCooldown = 0;
    rivalState[i].yawOffset = 0;
    rivalState[i].roll = 0;
    rivalState[i].pitch = 0;
  }
  clearControls();
  started = true;
  $('overlay').classList.add('hidden');
  $('lap').textContent = 'LAP 1 / 3';
}

showOverlay(initialCard);
$('restart').addEventListener('click', () => {
  started = false;
  speed = 0;
  clearControls();
  showOverlay(initialCard);
});

function fmt(t) {
  const m = Math.floor(t / 60);
  const s = (t % 60).toFixed(2).padStart(5, '0');
  return String(m).padStart(2, '0') + ':' + s;
}

function nearestTrackSample(pos) {
  let best = Infinity;
  let bestIdx = 0;
  for (let i = 0; i < SEGMENTS; i += 2) {
    const s = trackSamples[i];
    const dx = pos.x - s.p.x;
    const dz = pos.z - s.p.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < best) {
      best = d2;
      bestIdx = i;
    }
  }
  return trackSamples[bestIdx];
}

function drawMinimap() {
  const w = mapCanvas.width;
  const h = mapCanvas.height;
  mapCtx.clearRect(0, 0, w, h);

  const scale = 1.05;
  const cx = w / 2;
  const cy = h / 2 + 6;

  // Track outline
  mapCtx.beginPath();
  for (let i = 0; i < SEGMENTS; i += 4) {
    const p = trackSamples[i].p;
    const x = cx + p.x * scale;
    const y = cy + p.z * scale;
    if (i === 0) mapCtx.moveTo(x, y);
    else mapCtx.lineTo(x, y);
  }
  mapCtx.closePath();
  mapCtx.strokeStyle = 'rgba(255,255,255,0.45)';
  mapCtx.lineWidth = 4;
  mapCtx.stroke();

  // Rivals
  mapCtx.fillStyle = '#68eaff';
  for (const r of rivals) {
    mapCtx.beginPath();
    mapCtx.arc(cx + r.position.x * scale, cy + r.position.z * scale, 2.5, 0, Math.PI * 2);
    mapCtx.fill();
  }

  // Player
  mapCtx.fillStyle = '#ff4455';
  mapCtx.beginPath();
  mapCtx.arc(cx + player.position.x * scale, cy + player.position.z * scale, 3.8, 0, Math.PI * 2);
  mapCtx.fill();
}

function update(dt) {
  if (started) {
    time += dt;

    // Acceleration / Braking
    let accel = 0;
    if (controls.gas && !controls.brake) {
      accel = 26 * (1 - Math.abs(speed) / 68);
      speed = Math.min(46, speed + accel * dt);
    } else if (controls.brake) {
      if (speed > 0.5) {
        accel = -42;
        speed = Math.max(0, speed + accel * dt);
      } else {
        accel = -16;
        speed = Math.max(-14, speed + accel * dt);
      }
    } else {
      const drag = speed > 0 ? -5.8 : speed < 0 ? 5.8 : 0;
      accel = drag;
      if (Math.abs(speed) < 0.25) speed = 0;
      else speed += drag * dt;
    }

    // Smooth steering input with inertia
    const targetSteer = (controls.left ? 1 : 0) - (controls.right ? 1 : 0);
    const steerRate = targetSteer !== 0 ? 6.5 : 8.5;
    steerAngle += (targetSteer - steerAngle) * Math.min(1, steerRate * dt);

    const speedFactor = Math.min(1, Math.abs(speed) / 14);
    const highSpeedStability = 1 - Math.min(0.28, Math.abs(speed) / 110);
    const dirSign = speed >= -0.05 ? 1 : -1;
    player.rotation.y += steerAngle * 2.25 * (0.2 + 0.8 * speedFactor) * highSpeedStability * dt * dirSign;

    // Subtle body roll & pitch for weight feel
    const targetRoll = -steerAngle * speedFactor * 0.085;
    const targetPitch = Math.max(-0.045, Math.min(0.045, -accel * 0.0012));
    bodyRoll += (targetRoll - bodyRoll) * Math.min(1, 9 * dt);
    bodyPitch += (targetPitch - bodyPitch) * Math.min(1, 9 * dt);
    player.userData.bodyPivot.rotation.z = bodyRoll;
    player.userData.bodyPivot.rotation.x = bodyPitch;

    // Wheel visuals
    for (const w of player.userData.wheels) {
      if (w.front) w.pivot.rotation.y = steerAngle * 0.42;
      w.mesh.rotation.x += speed * dt * 2.2;
    }

    // Apply angular momentum from impacts
    player.rotation.y += yawVel * dt;
    yawVel *= Math.max(0, 1 - 6.5 * dt);

    // Forward & lateral slip movement
    const forward = new THREE.Vector3(Math.sin(player.rotation.y), 0, Math.cos(player.rotation.y));
    const right = new THREE.Vector3(Math.cos(player.rotation.y), 0, -Math.sin(player.rotation.y));
    player.position.addScaledVector(forward, speed * dt);
    player.position.addScaledVector(right, lateralVel * dt);
    lateralVel *= Math.max(0, 1 - 5.2 * dt);

    // Rivals moving along lanes with impact recovery
    const rivalSpeeds = [];
    for (let i = 0; i < rivals.length; i++) {
      const st = rivalState[i];
      st.hitCooldown = Math.max(0, st.hitCooldown - dt);
      const baseRate = 0.036 + i * 0.0045;
      const effRate = Math.max(0.008, baseRate + st.speedBoost);
      st.t = (st.t + dt * effRate) % 1;
      st.speedBoost *= Math.max(0, 1 - 2.6 * dt);

      const targetLat = rivalOffsets[i];
      if (st.hitCooldown <= 0) {
        st.latVel += (targetLat - st.lat) * 2.2 * dt;
      }
      st.lat += st.latVel * dt;
      st.latVel *= Math.max(0, 1 - 4.0 * dt);

      const maxRivalLat = BARRIER_OFFSET - 1.35;
      if (Math.abs(st.lat) > maxRivalLat) {
        st.lat = Math.sign(st.lat) * maxRivalLat;
        st.latVel *= -0.35;
      }

      st.yawOffset *= Math.max(0, 1 - 5.5 * dt);
      st.roll *= Math.max(0, 1 - 7.0 * dt);
      st.pitch *= Math.max(0, 1 - 7.0 * dt);

      const rf = frame(st.t);
      const rp = rf.p.clone().addScaledVector(rf.side, st.lat);
      rivals[i].position.set(rp.x, 0.05, rp.z);
      rivals[i].rotation.y = Math.atan2(rf.tan.x, rf.tan.z) + st.yawOffset;
      rivals[i].userData.bodyPivot.rotation.z = st.roll;
      rivals[i].userData.bodyPivot.rotation.x = st.pitch;
      rivalSpeeds.push(effRate * trackLength);
    }

    // Car-to-car collision resolution (player <-> rivals and rival <-> rival)
    const CAR_RADIUS = 1.65;
    const minDist = CAR_RADIUS * 2;

    for (let i = 0; i < rivals.length; i++) {
      const rCar = rivals[i];
      const st = rivalState[i];
      const dx = player.position.x - rCar.position.x;
      const dz = player.position.z - rCar.position.z;
      const distSq = dx * dx + dz * dz;
      const dist = Math.sqrt(distSq);

      if (dist > 0.0001 && dist < minDist) {
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;

        // Separate cars so they never overlap
        player.position.x += nx * overlap * 0.55;
        player.position.z += nz * overlap * 0.55;
        rCar.position.x -= nx * overlap * 0.45;
        rCar.position.z -= nz * overlap * 0.45;

        const rForward = new THREE.Vector3(Math.sin(rCar.rotation.y), 0, Math.cos(rCar.rotation.y));
        const pVel = forward.clone().multiplyScalar(speed).addScaledVector(right, lateralVel);
        const rVel = rForward.multiplyScalar(rivalSpeeds[i]);

        const relVx = pVel.x - rVel.x;
        const relVz = pVel.z - rVel.z;
        const relNormal = relVx * nx + relVz * nz;

        if (relNormal < 0) {
          const restitution = 0.58;
          const impulse = -(1 + restitution) * relNormal * 0.5;
          const ix = nx * impulse;
          const iz = nz * impulse;

          const newPVx = pVel.x + ix;
          const newPVz = pVel.z + iz;
          speed = newPVx * forward.x + newPVz * forward.z;
          lateralVel = newPVx * right.x + newPVz * right.z;

          const impactStrength = Math.min(1, Math.abs(relNormal) / 18);
          const sideHit = nx * right.x + nz * right.z;
          yawVel += sideHit * impactStrength * 4.2;
          bodyRoll = Math.max(-0.26, Math.min(0.26, bodyRoll - sideHit * impactStrength * 0.22));
          bodyPitch = Math.max(-0.14, Math.min(0.14, bodyPitch + (nz * forward.z + nx * forward.x) * impactStrength * 0.1));
          cameraShake = Math.max(cameraShake, impactStrength * 0.65);

          st.latVel -= sideHit * Math.abs(relNormal) * 0.48;
          st.speedBoost += Math.max(-0.02, Math.min(0.025, -impulse * 0.0022));
          st.yawOffset -= sideHit * impactStrength * 0.28;
          st.roll += sideHit * impactStrength * 0.24;
          st.hitCooldown = 0.45;
        }
      }
    }

    // Rival-to-rival collisions
    for (let i = 0; i < rivals.length; i++) {
      for (let j = i + 1; j < rivals.length; j++) {
        const a = rivals[i], b = rivals[j];
        const sa = rivalState[i], sb = rivalState[j];
        const dx = a.position.x - b.position.x;
        const dz = a.position.z - b.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.0001 && dist < minDist) {
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = (minDist - dist) * 0.5;
          a.position.x += nx * overlap;
          a.position.z += nz * overlap;
          b.position.x -= nx * overlap;
          b.position.z -= nz * overlap;
          sa.latVel += nx * 4.5;
          sb.latVel -= nx * 4.5;
          sa.hitCooldown = 0.35;
          sb.hitCooldown = 0.35;
        }
      }
    }

    // Track boundary & smooth guardrail collision
    const near = nearestTrackSample(player.position);
    const delta = new THREE.Vector3(player.position.x - near.p.x, 0, player.position.z - near.p.z);
    const lateral = delta.dot(near.side);

    // Curb/grass drag
    if (Math.abs(lateral) > ROAD_W * 0.52) {
      speed *= Math.max(0, 1 - 1.35 * dt);
    }

    // Hard guardrail clamp (slide smoothly along the barrier)
    const maxLateral = BARRIER_OFFSET - 1.05;
    if (Math.abs(lateral) > maxLateral) {
      const sign = Math.sign(lateral);
      const excess = Math.abs(lateral) - maxLateral;
      player.position.addScaledVector(near.side, -sign * excess);
      if (Math.abs(speed) > 8) cameraShake = Math.max(cameraShake, 0.22);
      speed *= Math.max(0, 1 - 2.2 * dt);
      lateralVel *= -0.25;
    }

    // Lap detection
    const nowT = near.t;
    if (prevT > 0.88 && nowT < 0.12 && speed > 2) {
      laps++;
      if (laps >= 3) {
        started = false;
        speed = 0;
        clearControls();
        showOverlay(`
          <h1>FINISH!</h1>
          <div class="tag">RACE COMPLETE</div>
          <p>Твоё время: <strong>${fmt(time)}</strong></p>
          <button id="start">ЕЩЁ ЗАЕЗД</button>
        `);
      }
    }
    prevT = nowT;
    trackT = nowT;

    // Jump ramp physics
    const rampFrame = frame(rampT);
    const rampDist = player.position.distanceTo(new THREE.Vector3(rampFrame.p.x, player.position.y, rampFrame.p.z));
    if (rampDist < 3.4 && speed > 10 && air <= 0) {
      air = 0.8;
      vertical = 9.6;
    }
    if (air > 0) {
      air -= dt;
      vertical -= 20 * dt;
      player.position.y = Math.max(0.05, player.position.y + vertical * dt);
      if (player.position.y <= 0.05) {
        player.position.y = 0.05;
        air = 0;
        vertical = 0;
        cameraShake = Math.max(cameraShake, 0.25);
      }
    }
  }

  // HUD
  $('speed').innerHTML = String(Math.round(Math.abs(speed) * 4.8)).padStart(3, '0') + ' <small>KM/H</small>';
  $('lap').textContent = 'LAP ' + Math.min(laps + 1, 3) + ' / 3';
  $('timer').textContent = fmt(time);

  // Dynamic chase camera with subtle FOV boost and impact shake
  const targetFov = 58 + Math.min(12, Math.abs(speed) * 0.25);
  camera.fov += (targetFov - camera.fov) * 0.08;
  camera.updateProjectionMatrix();

  const carPos = new THREE.Vector3(player.position.x, player.position.y, player.position.z);
  const camOffset = new THREE.Vector3(0, 7.6, -13.8).applyAxisAngle(new THREE.Vector3(0, 1, 0), player.rotation.y);
  camera.position.lerp(carPos.clone().add(camOffset), 0.11);
  if (cameraShake > 0.01) {
    camera.position.x += (Math.random() - 0.5) * cameraShake;
    camera.position.y += (Math.random() - 0.5) * cameraShake * 0.7;
    cameraShake *= Math.max(0, 1 - 6.5 * dt);
  } else {
    cameraShake = 0;
  }
  camera.lookAt(carPos.clone().add(new THREE.Vector3(0, 1.35, 0)));

  drawMinimap();
}

placeCar(0.012);
camera.position.set(0, 14, 62);
camera.lookAt(0, 0, 0);

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - last) / 1000, 0.033);
  last = now;
  update(dt);
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.setSize(innerWidth, innerHeight);
});
