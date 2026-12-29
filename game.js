import * as THREE from './vendor/three.module.js';
import { loadGLB } from './vendor/glb-loader.js';

// STREET RUSH 3D v2.0 — improved visuals, continuous barriers, smooth physics
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8ec1de);
scene.fog = new THREE.Fog(0x8ec1de, 900, 3300);
const GROUND_Y = 0.05;

const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 5000);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

const sceneTarget = new THREE.WebGLRenderTarget(1, 1, {
  minFilter: THREE.LinearFilter,
  magFilter: THREE.LinearFilter,
  format: THREE.RGBAFormat,
  type: THREE.UnsignedByteType,
  depthBuffer: true
});
sceneTarget.texture.colorSpace = THREE.LinearSRGBColorSpace;
sceneTarget.texture.generateMipmaps = false;

const bloomTarget = new THREE.WebGLRenderTarget(1, 1, {
  minFilter: THREE.LinearFilter,
  magFilter: THREE.LinearFilter,
  format: THREE.RGBAFormat,
  type: THREE.UnsignedByteType,
  depthBuffer: false
});
bloomTarget.texture.colorSpace = THREE.LinearSRGBColorSpace;
bloomTarget.texture.generateMipmaps = false;
const bloomBlurTarget = bloomTarget.clone();
bloomBlurTarget.texture.colorSpace = THREE.LinearSRGBColorSpace;
bloomBlurTarget.texture.generateMipmaps = false;

const postScene = new THREE.Scene();
const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
postQuad.frustumCulled = false;
postScene.add(postQuad);

const postVertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;
const brightPassMaterial = new THREE.ShaderMaterial({
  uniforms: {
    tInput: { value: sceneTarget.texture },
    uThreshold: { value: 0.64 }
  },
  vertexShader: postVertexShader,
  fragmentShader: `
    uniform sampler2D tInput;
    uniform float uThreshold;
    varying vec2 vUv;
    void main() {
      vec3 color = texture2D(tInput, vUv).rgb;
      float brightness = max(max(color.r, color.g), color.b);
      float contribution = smoothstep(uThreshold, uThreshold + 0.28, brightness);
      gl_FragColor = vec4(color * contribution, 1.0);
    }
  `,
  depthTest: false,
  depthWrite: false,
  toneMapped: false
});

const blurMaterial = new THREE.ShaderMaterial({
  uniforms: {
    tInput: { value: bloomTarget.texture },
    uDirection: { value: new THREE.Vector2(1, 0) },
    uTexelSize: { value: new THREE.Vector2(1, 1) }
  },
  vertexShader: postVertexShader,
  fragmentShader: `
    uniform sampler2D tInput;
    uniform vec2 uDirection;
    uniform vec2 uTexelSize;
    varying vec2 vUv;
    void main() {
      vec2 stepUv = uDirection * uTexelSize;
      vec3 color = texture2D(tInput, vUv).rgb * 0.227027;
      color += texture2D(tInput, vUv + stepUv * 1.384615).rgb * 0.316216;
      color += texture2D(tInput, vUv - stepUv * 1.384615).rgb * 0.316216;
      color += texture2D(tInput, vUv + stepUv * 3.230769).rgb * 0.070270;
      color += texture2D(tInput, vUv - stepUv * 3.230769).rgb * 0.070270;
      gl_FragColor = vec4(color, 1.0);
    }
  `,
  depthTest: false,
  depthWrite: false,
  toneMapped: false
});

const godRayMaterial = new THREE.ShaderMaterial({
  uniforms: {
    tInput: { value: sceneTarget.texture },
    uSunUv: { value: new THREE.Vector2(0.75, 0.75) },
    uIntensity: { value: 0 }
  },
  vertexShader: postVertexShader,
  fragmentShader: `
    uniform sampler2D tInput;
    uniform vec2 uSunUv;
    uniform float uIntensity;
    varying vec2 vUv;
    void main() {
      vec2 rayStep = (vUv - uSunUv) * (0.92 / 24.0);
      vec2 sampleUv = vUv;
      float transmittance = 1.0;
      float scattering = 0.0;

      for (int i = 0; i < 24; i++) {
        sampleUv -= rayStep;
        vec3 sampleColor = texture2D(tInput, sampleUv).rgb;
        float luminance = dot(sampleColor, vec3(0.2126, 0.7152, 0.0722));
        float occlusion = 1.0 - smoothstep(0.08, 0.52, luminance);
        transmittance *= 1.0 - occlusion * 0.11;
        scattering += transmittance;
      }

      float sunFalloff = 1.0 - smoothstep(0.08, 1.35, distance(vUv, uSunUv));
      float rayMask = scattering / 24.0;
      vec3 warmLight = vec3(1.0, 0.79, 0.54);
      vec3 rays = warmLight * rayMask * sunFalloff * uIntensity;
      gl_FragColor = vec4(rays, 1.0);
    }
  `,
  depthTest: false,
  depthWrite: false,
  toneMapped: false
});

const compositeMaterial = new THREE.ShaderMaterial({
  uniforms: {
    tScene: { value: sceneTarget.texture },
    tBloom: { value: bloomTarget.texture },
    tGodRays: { value: bloomBlurTarget.texture },
    uStrength: { value: 0.72 },
    uExposure: { value: 1.025 },
    uContrast: { value: 1.08 },
    uSaturation: { value: 1.06 },
    uAspect: { value: innerWidth / innerHeight },
    uTime: { value: 0 },
    uSpeed: { value: 0 },
    uNitro: { value: 0 }
  },
  vertexShader: postVertexShader,
  fragmentShader: `
    uniform sampler2D tScene;
    uniform sampler2D tBloom;
    uniform sampler2D tGodRays;
    uniform float uStrength;
    uniform float uExposure;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uAspect;
    uniform float uTime;
    uniform float uSpeed;
    uniform float uNitro;
    varying vec2 vUv;
    void main() {
      vec2 radialDirection = (vUv - vec2(0.5)) * 0.011;
      float motionAmount = smoothstep(0.12, 1.0, uSpeed / 58.0) * (0.24 + uNitro * 0.76);
      vec3 sceneColor = texture2D(tScene, vUv).rgb;
      sceneColor *= 0.31;
      sceneColor += texture2D(tScene, vUv - radialDirection * motionAmount).rgb * 0.23;
      sceneColor += texture2D(tScene, vUv - radialDirection * motionAmount * 0.5).rgb * 0.18;
      sceneColor += texture2D(tScene, vUv + radialDirection * motionAmount * 0.5).rgb * 0.16;
      sceneColor += texture2D(tScene, vUv + radialDirection * motionAmount).rgb * 0.12;
      vec3 bloomColor = texture2D(tBloom, vUv).rgb;
      vec3 godRays = texture2D(tGodRays, vUv).rgb;
      vec3 color = (sceneColor + bloomColor * uStrength + godRays) * uExposure;
      color = (color - vec3(0.18)) * uContrast + vec3(0.18);

      float luminance = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(vec3(luminance), color, uSaturation);
      float shadows = 1.0 - smoothstep(0.035, 0.42, luminance);
      float highlights = smoothstep(0.48, 0.94, luminance);
      color += vec3(-0.008, 0.002, 0.016) * shadows;
      color += vec3(0.018, 0.007, -0.012) * highlights;

      vec2 centeredUv = (vUv - 0.5) * vec2(uAspect, 1.0);
      float edgeFade = smoothstep(0.52, 1.16, length(centeredUv) * 1.55);
      color *= 1.0 - edgeFade * 0.18;

      float filmNoise = fract(sin(dot(vUv * (uTime * 43.0 + 17.0), vec2(12.9898, 78.233))) * 43758.5453);
      color += (filmNoise - 0.5) * 0.018;

      float letterbox = smoothstep(0.445, 0.455, abs(vUv.y - 0.5));
      color *= 1.0 - letterbox * 0.96;

      gl_FragColor = vec4(max(color, vec3(0.0)), 1.0);
      #include <colorspace_fragment>
    }
  `,
  depthTest: false,
  depthWrite: false,
  toneMapped: false
});

function resizeBloomTargets() {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const width = Math.max(1, Math.floor(size.x));
  const height = Math.max(1, Math.floor(size.y));
  const bloomWidth = Math.max(1, Math.floor(width / 4));
  const bloomHeight = Math.max(1, Math.floor(height / 4));
  sceneTarget.setSize(width, height);
  bloomTarget.setSize(bloomWidth, bloomHeight);
  bloomBlurTarget.setSize(bloomWidth, bloomHeight);
  compositeMaterial.uniforms.uAspect.value = width / height;
  blurMaterial.uniforms.uTexelSize.value.set(1 / bloomWidth, 1 / bloomHeight);
}

function renderWithBloom() {
  camera.updateMatrixWorld();
  compositeMaterial.uniforms.uTime.value = time;
  compositeMaterial.uniforms.uSpeed.value = Math.abs(speed);
  compositeMaterial.uniforms.uNitro.value = controls.nitro && nitro > 2 ? 1 : 0;
  const sunScreenPosition = sun.position.clone().normalize().multiplyScalar(180).add(camera.position).project(camera);
  const sunOnScreen =
    sunScreenPosition.z > -1 &&
    sunScreenPosition.z < 1 &&
    Math.abs(sunScreenPosition.x) < 1.15 &&
    Math.abs(sunScreenPosition.y) < 1.15;
  godRayMaterial.uniforms.uSunUv.value.set(
    sunScreenPosition.x * 0.5 + 0.5,
    sunScreenPosition.y * 0.5 + 0.5
  );
  godRayMaterial.uniforms.uIntensity.value = sunOnScreen ? 0.16 : 0;

  renderer.setRenderTarget(sceneTarget);
  renderer.clear();
  renderer.render(scene, camera);

  renderer.setRenderTarget(bloomTarget);
  postQuad.material = brightPassMaterial;
  renderer.render(postScene, postCamera);

  renderer.setRenderTarget(bloomBlurTarget);
  blurMaterial.uniforms.tInput.value = bloomTarget.texture;
  blurMaterial.uniforms.uDirection.value.set(1, 0);
  postQuad.material = blurMaterial;
  renderer.render(postScene, postCamera);

  renderer.setRenderTarget(bloomTarget);
  blurMaterial.uniforms.tInput.value = bloomBlurTarget.texture;
  blurMaterial.uniforms.uDirection.value.set(0, 1);
  renderer.render(postScene, postCamera);

  renderer.setRenderTarget(bloomBlurTarget);
  godRayMaterial.uniforms.tInput.value = sceneTarget.texture;
  postQuad.material = godRayMaterial;
  renderer.render(postScene, postCamera);

  renderer.setRenderTarget(null);
  renderer.clear();
  compositeMaterial.uniforms.tBloom.value = bloomTarget.texture;
  compositeMaterial.uniforms.tGodRays.value = bloomBlurTarget.texture;
  postQuad.material = compositeMaterial;
  renderer.render(postScene, postCamera);
}

resizeBloomTargets();

// --- Web Audio API Sound Engine ---
const sound = {
  ctx: null,
  engineOsc: null,
  engineGain: null,
  enabled: true,
  init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0001;
    this.engineOsc.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();
  },
  resume() {
    if (!this.enabled) return;
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  },
  updateEngine(spd, boosting, active) {
    if (!this.ctx || !this.engineGain || !this.engineOsc) return;
    const now = this.ctx.currentTime;
    if (!this.enabled || !active) {
      this.engineGain.gain.setTargetAtTime(0.0001, now, 0.08);
      return;
    }
    const norm = Math.min(1, Math.abs(spd) / 48);
    const freq = 52 + norm * 145 + (boosting ? 45 : 0);
    this.engineOsc.frequency.setTargetAtTime(freq, now, 0.06);
    this.engineGain.gain.setTargetAtTime(0.025 + norm * 0.045 + (boosting ? 0.02 : 0), now, 0.08);
  },
  playImpact(intensity = 0.6) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.14);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 260 + intensity * 400;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(Math.min(0.28, 0.08 + intensity * 0.2), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  },
  playLand() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.16);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }
};


// Lighting
scene.add(new THREE.HemisphereLight(0xeef7ff, 0x3b5239, 1.65));
const sun = new THREE.DirectionalLight(0xfff0d4, 2.3);
sun.position.set(-55, 85, 45);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 220;
const d = 80;
sun.shadow.camera.left = -d;
sun.shadow.camera.right = d;
sun.shadow.camera.top = d;
sun.shadow.camera.bottom = -d;
sun.shadow.bias = -0.0005;
scene.add(sun);
scene.add(sun.target);

// --- Atmospheric scattering sky ---
const atmosphereUniforms = {
  uSunDirection: { value: sun.position.clone().normalize() },
  uSunColor: { value: new THREE.Color(0xfff1cf) },
  uHazeColor: { value: new THREE.Color(0x91bdd4) },
  uRayleighStrength: { value: 1.08 }
};
const atmosphereMaterial = new THREE.ShaderMaterial({
  uniforms: atmosphereUniforms,
  vertexShader: `
    varying vec3 vAtmosphereDirection;
    void main() {
      vAtmosphereDirection = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform vec3 uSunDirection;
    uniform vec3 uSunColor;
    uniform vec3 uHazeColor;
    uniform float uRayleighStrength;
    varying vec3 vAtmosphereDirection;

    void main() {
      vec3 direction = normalize(vAtmosphereDirection);
      float zenith = clamp(direction.y * 0.5 + 0.5, 0.0, 1.0);
      vec3 zenithColor = mix(uHazeColor, vec3(0.20, 0.49, 0.82), pow(zenith, 0.58));

      float horizon = pow(1.0 - abs(direction.y), 7.0);
      vec3 horizonColor = mix(uHazeColor, vec3(0.86, 0.91, 0.88), 0.52);
      vec3 color = mix(horizonColor, zenithColor, smoothstep(0.0, 0.78, zenith));

      float sunCos = dot(direction, uSunDirection);
      float sunDisk = pow(max(sunCos, 0.0), 420.0) * 4.0;
      float mie = pow(max(sunCos, 0.0), 38.0) * 0.58;
      float rayleigh = pow(max(sunCos, 0.0), 3.0) * uRayleighStrength;
      color += uSunColor * (sunDisk + mie + rayleigh * 0.12);

      float opticalDepth = pow(1.0 - zenith, 3.2);
      color = mix(color, uHazeColor, opticalDepth * 0.22);
      gl_FragColor = vec4(color, 1.0);
    }
  `,
  side: THREE.BackSide,
  depthWrite: false,
  fog: false
});
const atmosphere = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), atmosphereMaterial);
atmosphere.renderOrder = -10;
scene.add(atmosphere);

const mat = (c, r = 0.8, m = 0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...extra });

function createCarEnvironment() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  const sky = context.createLinearGradient(0, 0, 0, canvas.height);
  sky.addColorStop(0, '#172332');
  sky.addColorStop(0.44, '#9eb6c3');
  sky.addColorStop(0.52, '#d8e0df');
  sky.addColorStop(0.68, '#56616a');
  sky.addColorStop(1, '#111923');
  context.fillStyle = sky;
  context.fillRect(0, 0, canvas.width, canvas.height);

  for (const [x, width, opacity] of [[52, 38, 0.8], [205, 64, 0.56], [390, 42, 0.7]]) {
    const highlight = context.createLinearGradient(x, 0, x + width, 0);
    highlight.addColorStop(0, 'rgba(255,255,255,0)');
    highlight.addColorStop(0.5, `rgba(237,247,255,${opacity})`);
    highlight.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = highlight;
    context.fillRect(x, 36, width, 140);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const carEnvironment = createCarEnvironment();

// --- Procedural Canvas Textures ---
function createAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Base asphalt
  ctx.fillStyle = '#252b33';
  ctx.fillRect(0, 0, 512, 512);

  // Clean asphalt: fine aggregate and natural tonal variation only.
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 38 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},${0.18 + Math.random() * 0.18})`;
    const size = 1 + Math.floor(Math.random() * 2);
    ctx.fillRect(x, y, size, size);
  }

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

function createRockTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#777764';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shade = 95 + Math.floor(Math.random() * 70);
    ctx.fillStyle = `rgba(${shade},${shade - 4},${shade - 14},0.42)`;
    ctx.fillRect(x, y, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDetailMaps(size, seed, roughnessBase, roughnessVariation, normalStrength) {
  const heights = new Float32Array(size * size);
  const roughnessData = new Uint8ClampedArray(size * size * 4);
  const normalData = new Uint8ClampedArray(size * size * 4);
  const phases = [0, 1, 2, 3].map(i => (seed * (i + 3) * 17.17) % (Math.PI * 2));

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const index = y * size + x;
      heights[index] =
        0.50 +
        Math.sin(2 * Math.PI * (3 * u + 5 * v) + phases[0]) * 0.17 +
        Math.sin(2 * Math.PI * (11 * u - 7 * v) + phases[1]) * 0.12 +
        Math.sin(2 * Math.PI * (29 * u + 31 * v) + phases[2]) * 0.07 +
        Math.sin(2 * Math.PI * (83 * u - 47 * v) + phases[3]) * 0.035;
      const roughness = THREE.MathUtils.clamp(
        roughnessBase + (heights[index] - 0.5) * roughnessVariation * 2,
        0,
        1
      );
      const value = Math.round(roughness * 255);
      roughnessData.set([value, value, value, 255], index * 4);
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = y * size + x;
      const left = y * size + (x + size - 1) % size;
      const right = y * size + (x + 1) % size;
      const up = ((y + size - 1) % size) * size + x;
      const down = ((y + 1) % size) * size + x;
      const nx = -(heights[right] - heights[left]) * normalStrength;
      const ny = -(heights[down] - heights[up]) * normalStrength;
      const length = Math.hypot(nx, ny, 1);
      normalData.set([
        Math.round((nx / length * 0.5 + 0.5) * 255),
        Math.round((ny / length * 0.5 + 0.5) * 255),
        Math.round((1 / length * 0.5 + 0.5) * 255),
        255
      ], index * 4);
    }
  }

  const makeTexture = data => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    const image = context.createImageData(size, size);
    image.data.set(data);
    context.putImageData(image, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return texture;
  };

  return {
    normalMap: makeTexture(normalData),
    roughnessMap: makeTexture(roughnessData)
  };
}

const grassDetailMaps = createDetailMaps(256, 2, 0.88, 0.12, 12);
const grassMat = new THREE.MeshStandardMaterial({
  map: createGrassTexture(),
  normalMap: grassDetailMaps.normalMap,
  normalScale: new THREE.Vector2(0.22, 0.22),
  roughnessMap: grassDetailMaps.roughnessMap,
  roughness: 1
});
const asphaltTex = createAsphaltTexture();
const asphaltDetailMaps = createDetailMaps(256, 7, 0.76, 0.22, 18);
const asphaltMat = new THREE.MeshStandardMaterial({
  map: asphaltTex,
  normalMap: asphaltDetailMaps.normalMap,
  normalScale: new THREE.Vector2(0.42, 0.42),
  roughnessMap: asphaltDetailMaps.roughnessMap,
  roughness: 1,
  metalness: 0.025
});
const curbTex = createCurbTexture();
const curbDetailMaps = createDetailMaps(128, 13, 0.68, 0.16, 8);
const curbMat = new THREE.MeshStandardMaterial({
  map: curbTex,
  normalMap: curbDetailMaps.normalMap,
  normalScale: new THREE.Vector2(0.18, 0.18),
  roughnessMap: curbDetailMaps.roughnessMap,
  roughness: 1
});
const paintDetailMaps = createDetailMaps(128, 19, 0.42, 0.18, 5);
const shoulderMat = mat(0x6e7378, 0.95);
const railWhiteMat = mat(0xe6ebf0, 0.42, 0.35);
const railPostMat = mat(0x4f5b66, 0.65, 0.5);
const railStripeMat = mat(0xd9382e, 0.5, 0.15);
const darkMat = mat(0x101923, 0.6, 0.25);
const glassMat = mat(0x0c2436, 0.12, 0.45);
const yellowMat = mat(0xffc64b, 0.4, 0.1, { emissive: 0xffa32b, emissiveIntensity: 1.2 });
const redMat = mat(0xe34a3d, 0.5);

// --- Track Curve ---
const TARGET_LAP_METERS = 7000;
const OVAL_MAJOR_RADIUS = 1580;
const OVAL_MINOR_RADIUS = 500;
const rawOvalAnchors = [];
for (let i = 0; i < 64; i++) {
  const angle = (i / 64) * Math.PI * 2;
  rawOvalAnchors.push(new THREE.Vector3(
    Math.cos(angle) * OVAL_MAJOR_RADIUS,
    0,
    Math.sin(angle) * OVAL_MINOR_RADIUS
  ));
}
const rawOvalCurve = new THREE.CatmullRomCurve3(rawOvalAnchors, true, 'catmullrom', 0.22);
const OVAL_LENGTH_SCALE = TARGET_LAP_METERS / rawOvalCurve.getLength();
const anchors = rawOvalAnchors.map(point => point.clone().multiplyScalar(OVAL_LENGTH_SCALE));
const curve = new THREE.CatmullRomCurve3(anchors, true, 'catmullrom', 0.22);
const ROAD_W = 10.6;
const BARRIER_OFFSET = ROAD_W / 2 + 1.55;
const CLEAR_TRACK_HALF_WIDTH = BARRIER_OFFSET - 0.15;
const SEGMENTS = 640;

// Cache track samples for fast lookup and minimap
const trackSamples = [];
const trackAngles = [];
for (let i = 0; i < SEGMENTS; i++) {
  const t = i / SEGMENTS;
  const p = curve.getPointAt(t);
  const tan = curve.getTangentAt(t).normalize();
  const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
  trackSamples.push({ t, p, tan, side });
  const angle = Math.atan2(p.z, p.x);
  trackAngles.push(angle < 0 ? angle + Math.PI * 2 : angle);
}
const TRACK_LENGTH = curve.getLength();

function frame(t) {
  const norm = ((t % 1) + 1) % 1;
  const p = curve.getPointAt(norm);
  const tan = curve.getTangentAt(norm).normalize();
  const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
  return { p, tan, side };
}

// --- Procedural relief ---
function smoothStep(a, b, value) {
  const t = THREE.MathUtils.clamp((value - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function hash2(x, z) {
  const value = Math.sin(x * 127.1 + z * 311.7 + 53.7) * 43758.5453123;
  return value - Math.floor(value);
}

function valueNoise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return THREE.MathUtils.lerp(
    THREE.MathUtils.lerp(a, b, ux),
    THREE.MathUtils.lerp(c, d, ux),
    uz
  );
}

function fbm(x, z) {
  let height = 0;
  let amplitude = 1;
  let frequency = 1;
  let normalizer = 0;
  for (let octave = 0; octave < 5; octave++) {
    height += valueNoise(x * frequency, z * frequency) * amplitude;
    normalizer += amplitude;
    amplitude *= 0.48;
    frequency *= 2.05;
  }
  return height / normalizer;
}

function distanceToTrack(x, z) {
  const radial = Math.hypot(x / (OVAL_MAJOR_RADIUS * OVAL_LENGTH_SCALE), z / (OVAL_MINOR_RADIUS * OVAL_LENGTH_SCALE));
  if (radial < 0.82 || radial > 1.18) return 100;

  let angle = Math.atan2(z, x);
  if (angle < 0) angle += Math.PI * 2;
  let low = 0;
  let high = trackAngles.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (trackAngles[mid] < angle) low = mid + 1;
    else high = mid;
  }
  let nearestIndex = low % SEGMENTS;
  const previousIndex = (nearestIndex - 1 + SEGMENTS) % SEGMENTS;
  const currentAngle = trackAngles[nearestIndex];
  const previousAngle = trackAngles[previousIndex];
  const currentDelta = Math.abs(Math.atan2(Math.sin(currentAngle - angle), Math.cos(currentAngle - angle)));
  const previousDelta = Math.abs(Math.atan2(Math.sin(previousAngle - angle), Math.cos(previousAngle - angle)));
  if (previousDelta < currentDelta) nearestIndex = previousIndex;

  let nearest = Infinity;
  for (let offset = -8; offset <= 8; offset++) {
    const i = (nearestIndex + offset + SEGMENTS) % SEGMENTS;
    const p = trackSamples[i].p;
    const dx = x - p.x;
    const dz = z - p.z;
    const distanceSquared = dx * dx + dz * dz;
    if (distanceSquared < nearest) nearest = distanceSquared;
  }
  return Math.sqrt(nearest);
}

function terrainHeight(x, z) {
  const broad = fbm(x * 0.018 + 19.3, z * 0.018 - 7.1);
  const detail = fbm(x * 0.065 - 4.0, z * 0.065 + 11.0);
  const ridgeNoise = valueNoise(x * 0.009 + 31, z * 0.009 - 17);
  const ridges = Math.pow(Math.max(0, ridgeNoise * 1.25 - 0.42), 1.45);
  let height = (broad - 0.5) * 8.2 + (detail - 0.5) * 2.2 + ridges * 7.5;
  height *= smoothStep(11, 34, distanceToTrack(x, z));
  return Math.max(-1.2, height);
}

function isOutsideCleanTrack(x, z, margin = 1.25) {
  return distanceToTrack(x, z) > CLEAR_TRACK_HALF_WIDTH + margin;
}

function buildProceduralTerrain() {
  const size = 4000;
  const divisions = 160;
  const positions = [];
  const uv = [];
  const colors = [];
  const indices = [];
  const step = size / divisions;
  const low = new THREE.Color(0x4a7848);
  const high = new THREE.Color(0x777c65);
  const rock = new THREE.Color(0x8d8978);
  const color = new THREE.Color();

  for (let iz = 0; iz <= divisions; iz++) {
    for (let ix = 0; ix <= divisions; ix++) {
      const x = -size / 2 + ix * step;
      const z = -size / 2 + iz * step;
      const y = terrainHeight(x, z);
      positions.push(x, y - 0.05, z);
      uv.push(ix / divisions * 42, iz / divisions * 42);

      const elevation = THREE.MathUtils.clamp((y + 1.2) / 11, 0, 1);
      if (elevation > 0.62) {
        color.copy(low).lerp(rock, smoothStep(0.62, 1, elevation));
      } else {
        color.copy(low).lerp(high, elevation * 0.55);
      }
      colors.push(color.r, color.g, color.b);
    }
  }

  for (let iz = 0; iz < divisions; iz++) {
    for (let ix = 0; ix < divisions; ix++) {
      const a = iz * (divisions + 1) + ix;
      const b = a + 1;
      const c = a + divisions + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const terrainMaterial = grassMat.clone();
  terrainMaterial.map = createGrassTexture();
  terrainMaterial.map.repeat.set(42, 42);
  terrainMaterial.vertexColors = true;
  const rockTexture = createRockTexture();
  terrainMaterial.onBeforeCompile = shader => {
    shader.uniforms.uTriplanarRock = { value: rockTexture };

    shader.vertexShader = `
      varying vec3 vTriplanarWorldPosition;
      varying vec3 vTriplanarWorldNormal;
      ${shader.vertexShader}
    `.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vTriplanarWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vTriplanarWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
    );

    shader.fragmentShader = `
      varying vec3 vTriplanarWorldPosition;
      varying vec3 vTriplanarWorldNormal;
      uniform sampler2D uTriplanarRock;
      ${shader.fragmentShader}
    `.replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        vec3 triplanarWeights = abs(normalize(vTriplanarWorldNormal));
        triplanarWeights = pow(triplanarWeights, vec3(4.0));
        triplanarWeights /= max(triplanarWeights.x + triplanarWeights.y + triplanarWeights.z, 0.0001);

        vec2 triplanarUvX = vTriplanarWorldPosition.zy * 0.105;
        vec2 triplanarUvY = vTriplanarWorldPosition.xz * 0.105;
        vec2 triplanarUvZ = vTriplanarWorldPosition.xy * 0.105;

        vec4 grassX = texture2D(map, triplanarUvX);
        vec4 grassY = texture2D(map, triplanarUvY);
        vec4 grassZ = texture2D(map, triplanarUvZ);
        vec4 grass = grassX * triplanarWeights.x
                   + grassY * triplanarWeights.y
                   + grassZ * triplanarWeights.z;

        vec4 rockX = texture2D(uTriplanarRock, triplanarUvX);
        vec4 rockY = texture2D(uTriplanarRock, triplanarUvY);
        vec4 rockZ = texture2D(uTriplanarRock, triplanarUvZ);
        vec4 rock = rockX * triplanarWeights.x
                  + rockY * triplanarWeights.y
                  + rockZ * triplanarWeights.z;

        float slopeMix = smoothstep(0.42, 0.78, 1.0 - vTriplanarWorldNormal.y);
        float heightMix = smoothstep(4.0, 8.5, vTriplanarWorldPosition.y);
        vec4 surface = mix(grass, rock, max(slopeMix, heightMix * 0.85));
        diffuseColor *= surface;
      #endif`
    );
  };
  terrainMaterial.customProgramCacheKey = () => 'triplanar-terrain-v1';
  const terrain = new THREE.Mesh(geometry, terrainMaterial);
  terrain.receiveShadow = true;
  terrain.castShadow = true;
  scene.add(terrain);
  return terrain;
}

buildProceduralTerrain();

// --- Gerstner river ---
function buildGerstnerRiver() {
  const riverOffset = 21;
  const riverWidth = 7.5;
  const positions = [];
  const uvs = [];
  const indices = [];
  const riverSegments = SEGMENTS;

  for (let i = 0; i <= riverSegments; i++) {
    const f = trackSamples[i % SEGMENTS];
    const left = f.p.clone().addScaledVector(f.side, riverOffset - riverWidth / 2);
    const right = f.p.clone().addScaledVector(f.side, riverOffset + riverWidth / 2);
    positions.push(left.x, -0.48, left.z, right.x, -0.48, right.z);
    uvs.push(0, i / riverSegments * 18, 1, i / riverSegments * 18);
    if (i < riverSegments) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const riverMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x277d9c,
    roughness: 0.14,
    metalness: 0.08,
    transmission: 0.12,
    thickness: 0.8,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  riverMaterial.onBeforeCompile = shader => {
    shader.uniforms.uGerstnerTime = { value: 0 };
    riverUniform = shader.uniforms.uGerstnerTime;
    shader.vertexShader = `
      uniform float uGerstnerTime;
      varying vec3 vGerstnerWorldPosition;
      ${shader.vertexShader}
    `.replace(
      '#include <project_vertex>',
      `vec2 worldXZ = (modelMatrix * vec4(position, 1.0)).xz;
      vec3 gerstnerOffset = vec3(0.0);

      vec2 d1 = normalize(vec2(0.82, 0.58));
      float k1 = 6.28318530718 / 5.8;
      float f1 = k1 * (dot(worldXZ, d1) - sqrt(9.81 / k1) * uGerstnerTime);
      float a1 = 0.30 / k1;
      gerstnerOffset.xz += d1 * a1 * cos(f1);
      gerstnerOffset.y += a1 * sin(f1);

      vec2 d2 = normalize(vec2(-0.45, 0.89));
      float k2 = 6.28318530718 / 3.4;
      float f2 = k2 * (dot(worldXZ, d2) - sqrt(9.81 / k2) * uGerstnerTime);
      float a2 = 0.18 / k2;
      gerstnerOffset.xz += d2 * a2 * cos(f2);
      gerstnerOffset.y += a2 * sin(f2);

      vec2 d3 = normalize(vec2(0.96, -0.28));
      float k3 = 6.28318530718 / 1.9;
      float f3 = k3 * (dot(worldXZ, d3) - sqrt(9.81 / k3) * uGerstnerTime);
      float a3 = 0.07 / k3;
      gerstnerOffset.xz += d3 * a3 * cos(f3);
      gerstnerOffset.y += a3 * sin(f3);

      transformed += gerstnerOffset;
      vGerstnerWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;
      #include <project_vertex>`
    );
  };
  riverMaterial.customProgramCacheKey = () => 'gerstner-river-v1';
  const river = new THREE.Mesh(geometry, riverMaterial);
  river.receiveShadow = true;
  river.renderOrder = 2;
  scene.add(river);
  return river;
}

let riverUniform = null;
buildGerstnerRiver();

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
      // Bottom face and near-end closing face prevent shadow or
      // backface gaps when the rail crosses camera-tight corners.
      idx.push(a + 3, a, b + 3, a, b, b + 3);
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

// Procedural instancing keeps the trackside forest and ground cover to a few draw calls.
const trunkMat = mat(0x5c3e26, 0.9);
const leafMat = mat(0xffffff, 0.88);
const TREE_COUNT = 132;
const treeTrunks = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.18, 0.28, 2.2, 7),
  trunkMat,
  TREE_COUNT
);
const treeLowerCrown = new THREE.InstancedMesh(
  new THREE.ConeGeometry(2.0, 3.4, 8),
  leafMat,
  TREE_COUNT
);
const treeUpperCrown = new THREE.InstancedMesh(
  new THREE.ConeGeometry(1.45, 3.2, 8),
  leafMat,
  TREE_COUNT
);
treeTrunks.castShadow = treeLowerCrown.castShadow = treeUpperCrown.castShadow = true;
treeTrunks.receiveShadow = treeLowerCrown.receiveShadow = treeUpperCrown.receiveShadow = true;

const treeDummy = new THREE.Object3D();
const instanceColor = new THREE.Color();
for (let i = 0; i < TREE_COUNT; i++) {
  const sampleIndex = Math.floor(((i + hash2(i, 8)) / TREE_COUNT) * SEGMENTS) % SEGMENTS;
  const sample = trackSamples[sampleIndex];
  const sideSign = i % 2 === 0 ? -1 : 1;
  let offset = 20 + hash2(i, 2) * 27;
  if (sideSign > 0 && offset > 16 && offset < 27) offset += 11;
  let x = sample.p.x + sample.side.x * sideSign * offset;
  let z = sample.p.z + sample.side.z * sideSign * offset;
  if (!isOutsideCleanTrack(x, z, 3.5)) {
    offset += 8.5;
  }
  x = sample.p.x + sample.side.x * sideSign * offset;
  z = sample.p.z + sample.side.z * sideSign * offset;
  if (!isOutsideCleanTrack(x, z, 3.5)) {
    treeDummy.position.set(x, -100, z);
    treeDummy.scale.set(0, 0, 0);
    treeDummy.updateMatrix();
    treeTrunks.setMatrixAt(i, treeDummy.matrix);
    treeLowerCrown.setMatrixAt(i, treeDummy.matrix);
    treeUpperCrown.setMatrixAt(i, treeDummy.matrix);
    continue;
  }
  const groundY = terrainHeight(x, z);
  const scale = 0.78 + hash2(i, 4) * 0.72;
  const yaw = hash2(i, 5) * Math.PI * 2;

  treeDummy.position.set(x, groundY + scale, z);
  treeDummy.rotation.set(0, yaw, 0);
  treeDummy.scale.set(scale, scale, scale);
  treeDummy.updateMatrix();
  treeTrunks.setMatrixAt(i, treeDummy.matrix);

  treeDummy.position.set(x, groundY + scale * 2.45, z);
  treeDummy.scale.set(scale, scale * (0.85 + hash2(i, 6) * 0.3), scale);
  treeDummy.updateMatrix();
  treeLowerCrown.setMatrixAt(i, treeDummy.matrix);
  instanceColor.setHSL(0.27 + hash2(i, 7) * 0.06, 0.42 + hash2(i, 9) * 0.2, 0.22 + hash2(i, 10) * 0.14);
  treeLowerCrown.setColorAt(i, instanceColor);

  treeDummy.position.set(x, groundY + scale * 4.25, z);
  treeDummy.scale.set(scale * 0.76, scale * (0.82 + hash2(i, 11) * 0.28), scale * 0.76);
  treeDummy.updateMatrix();
  treeUpperCrown.setMatrixAt(i, treeDummy.matrix);
  instanceColor.offsetHSL(0.015, 0, 0.06);
  treeUpperCrown.setColorAt(i, instanceColor);
}
treeTrunks.instanceMatrix.needsUpdate = true;
treeLowerCrown.instanceMatrix.needsUpdate = true;
treeUpperCrown.instanceMatrix.needsUpdate = true;
scene.add(treeTrunks, treeLowerCrown, treeUpperCrown);

const rockCount = 220;
const rocks = new THREE.InstancedMesh(
  new THREE.IcosahedronGeometry(1, 1),
  new THREE.MeshStandardMaterial({ color: 0x8c8b7c, roughness: 0.95, flatShading: true }),
  rockCount
);
rocks.castShadow = true;
rocks.receiveShadow = true;
const rockDummy = new THREE.Object3D();
for (let i = 0; i < rockCount; i++) {
  const sample = trackSamples[Math.floor(hash2(i, 21) * SEGMENTS) % SEGMENTS];
  const sideSign = hash2(i, 22) > 0.5 ? 1 : -1;
  let offset = 13 + hash2(i, 23) * 34;
  if (sideSign > 0 && offset > 16 && offset < 27) offset = 29 + hash2(i, 24) * 18;
  let x = sample.p.x + sample.side.x * sideSign * offset;
  let z = sample.p.z + sample.side.z * sideSign * offset;
  if (!isOutsideCleanTrack(x, z, 2.5)) {
    offset += 7.5;
    x = sample.p.x + sample.side.x * sideSign * offset;
    z = sample.p.z + sample.side.z * sideSign * offset;
  }
  const size = 0.28 + hash2(i, 25) * 1.15;
  if (!isOutsideCleanTrack(x, z, size + 1.4)) {
    rockDummy.position.set(x, -100, z);
    rockDummy.scale.set(0, 0, 0);
    rockDummy.updateMatrix();
    rocks.setMatrixAt(i, rockDummy.matrix);
    continue;
  }
  rockDummy.position.set(x, terrainHeight(x, z) + size * 0.42, z);
  rockDummy.rotation.set(hash2(i, 26) * 0.3, hash2(i, 27) * Math.PI * 2, hash2(i, 28) * 0.3);
  rockDummy.scale.set(size * (0.8 + hash2(i, 29) * 0.7), size * (0.55 + hash2(i, 30) * 0.55), size);
  rockDummy.updateMatrix();
  rocks.setMatrixAt(i, rockDummy.matrix);
  instanceColor.setHSL(0.14, 0.08 + hash2(i, 31) * 0.12, 0.36 + hash2(i, 32) * 0.2);
  rocks.setColorAt(i, instanceColor);
}
rocks.instanceMatrix.needsUpdate = true;
scene.add(rocks);

function createGrassTuftGeometry() {
  const geometry = new THREE.BufferGeometry();
  const positions = [];
  const indices = [];
  const bladeCount = 5;
  for (let i = 0; i < bladeCount; i++) {
    const angle = (i / bladeCount) * Math.PI;
    const dx = Math.cos(angle) * 0.16;
    const dz = Math.sin(angle) * 0.16;
    const base = positions.length / 3;
    positions.push(-dx, 0, -dz, dx, 0, dz, dx * 0.18, 1, dz * 0.18);
    indices.push(base, base + 1, base + 2);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const grassCount = 1800;
const grassTufts = new THREE.InstancedMesh(
  createGrassTuftGeometry(),
  new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, side: THREE.DoubleSide }),
  grassCount
);
grassTufts.receiveShadow = true;
const grassDummy = new THREE.Object3D();
for (let i = 0; i < grassCount; i++) {
  const sample = trackSamples[Math.floor(hash2(i, 41) * SEGMENTS) % SEGMENTS];
  const sideSign = hash2(i, 42) > 0.5 ? 1 : -1;
  let offset = 12.2 + hash2(i, 43) * 36;
  if (sideSign > 0 && offset > 16 && offset < 27) offset = 28 + hash2(i, 44) * 20;
  let x = sample.p.x + sample.side.x * sideSign * offset;
  let z = sample.p.z + sample.side.z * sideSign * offset;
  if (!isOutsideCleanTrack(x, z, 1.25)) {
    offset += 6;
    x = sample.p.x + sample.side.x * sideSign * offset;
    z = sample.p.z + sample.side.z * sideSign * offset;
  }
  if (!isOutsideCleanTrack(x, z, 1.25)) {
    grassDummy.position.set(x, -100, z);
    grassDummy.scale.set(0, 0, 0);
    grassDummy.updateMatrix();
    grassTufts.setMatrixAt(i, grassDummy.matrix);
    continue;
  }
  const height = 0.22 + hash2(i, 45) * 0.55;
  grassDummy.position.set(x, terrainHeight(x, z) - 0.035, z);
  grassDummy.rotation.set(0, hash2(i, 46) * Math.PI * 2, 0);
  grassDummy.scale.set(height * 0.55, height, height * 0.55);
  grassDummy.updateMatrix();
  grassTufts.setMatrixAt(i, grassDummy.matrix);
  instanceColor.setHSL(0.25 + hash2(i, 47) * 0.08, 0.48 + hash2(i, 48) * 0.28, 0.28 + hash2(i, 49) * 0.2);
  grassTufts.setColorAt(i, instanceColor);
}
grassTufts.instanceMatrix.needsUpdate = true;
scene.add(grassTufts);

// Trackside lamps
for (let i = 0; i < 36; i += 2) {
  const { p, side, tan } = frame(i / 36);
  const c = p.clone().addScaledVector(side, BARRIER_OFFSET + 1.3);
  const lampGroup = new THREE.Group();
  const groundHeight = terrainHeight(c.x, c.z);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 4.4, 8), darkMat);
  pole.position.y = 2.2;
  lampGroup.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.2), darkMat);
  arm.position.set(0, 4.35, -0.5);
  lampGroup.add(arm);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.55), yellowMat);
  head.position.set(0, 4.3, -1.0);
  lampGroup.add(head);
  lampGroup.position.set(c.x, groundHeight, c.z);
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

// --- Impact Sparks & Tire/Impact Marks ---
const SPARK_COUNT = 36;
const sparkGeo = new THREE.BoxGeometry(0.12, 0.12, 0.35);
const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffc857 });
const sparks = [];
for (let i = 0; i < SPARK_COUNT; i++) {
  const m = new THREE.Mesh(sparkGeo, sparkMat);
  m.visible = false;
  scene.add(m);
  sparks.push({ mesh: m, vel: new THREE.Vector3(), life: 0 });
}
let sparkCursor = 0;
function spawnSparks(pos, dir, count = 8) {
  for (let i = 0; i < count; i++) {
    const s = sparks[sparkCursor % SPARK_COUNT];
    sparkCursor++;
    s.mesh.position.copy(pos);
    s.mesh.position.y = Math.max(0.25, pos.y + 0.45);
    s.vel.set(
      dir.x * (4 + Math.random() * 8) + (Math.random() - 0.5) * 7,
      2 + Math.random() * 5,
      dir.z * (4 + Math.random() * 8) + (Math.random() - 0.5) * 7
    );
    s.life = 0.28 + Math.random() * 0.22;
    s.mesh.visible = true;
  }
}

// --- GPU-driven race particles ---
const GPU_PARTICLE_COUNT = 900;
const gpuParticlePositions = new Float32Array(GPU_PARTICLE_COUNT * 3);
const gpuParticleSeeds = new Float32Array(GPU_PARTICLE_COUNT * 3);
const gpuParticleSizes = new Float32Array(GPU_PARTICLE_COUNT);
for (let i = 0; i < GPU_PARTICLE_COUNT; i++) {
  gpuParticlePositions[i * 3] = 0;
  gpuParticlePositions[i * 3 + 1] = 0;
  gpuParticlePositions[i * 3 + 2] = 0;
  gpuParticleSeeds[i * 3] = Math.random();
  gpuParticleSeeds[i * 3 + 1] = Math.random();
  gpuParticleSeeds[i * 3 + 2] = Math.random();
  gpuParticleSizes[i] = 0.055 + Math.random() * 0.16;
}

const gpuParticleGeometry = new THREE.BufferGeometry();
gpuParticleGeometry.setAttribute('position', new THREE.BufferAttribute(gpuParticlePositions, 3));
gpuParticleGeometry.setAttribute('aSeed', new THREE.BufferAttribute(gpuParticleSeeds, 3));
gpuParticleGeometry.setAttribute('aSize', new THREE.BufferAttribute(gpuParticleSizes, 1));

const gpuParticleUniforms = {
  uTime: { value: 0 },
  uEmitter: { value: new THREE.Vector3() },
  uForward: { value: new THREE.Vector3(0, 0, 1) },
  uRight: { value: new THREE.Vector3(1, 0, 0) },
  uSpeed: { value: 0 },
  uNitro: { value: 0 },
  uPixelRatio: { value: Math.min(devicePixelRatio || 1, 1.75) }
};
const gpuParticleMaterial = new THREE.ShaderMaterial({
  uniforms: gpuParticleUniforms,
  transparent: true,
  depthWrite: false,
  blending: THREE.NormalBlending,
  vertexShader: `
    attribute vec3 aSeed;
    attribute float aSize;
    uniform float uTime;
    uniform vec3 uEmitter;
    uniform vec3 uForward;
    uniform vec3 uRight;
    uniform float uSpeed;
    uniform float uNitro;
    uniform float uPixelRatio;
    varying float vLife;
    varying float vNitro;
    varying float vSpeed;

    void main() {
      float cycle = fract(aSeed.x * 5.0 + uTime * (0.24 + uSpeed * 0.008));
      vec3 side = uRight * (aSeed.y - 0.5) * (1.15 + uSpeed * 0.035);
      vec3 backward = -uForward * (cycle * (5.8 + uSpeed * 0.14));
      vec3 wind = vec3(sin(uTime * 1.7 + aSeed.z * 19.0), 0.0, cos(uTime * 1.1 + aSeed.y * 13.0));
      vec3 local = side + backward + wind * (0.10 + cycle * 0.24);
      local.y += 0.12 + cycle * (0.24 + aSeed.z * 0.80);
      vec3 world = uEmitter + local;

      vec4 mvPosition = modelViewMatrix * vec4(world, 1.0);
      float speedScale = 0.65 + clamp(uSpeed / 40.0, 0.0, 1.0);
      gl_PointSize = aSize * uPixelRatio * speedScale * (54.0 / max(1.0, -mvPosition.z));
      gl_Position = projectionMatrix * mvPosition;
      vLife = 1.0 - cycle;
      vNitro = uNitro;
      vSpeed = uSpeed;
    }
  `,
  fragmentShader: `
    varying float vLife;
    varying float vNitro;
    varying float vSpeed;
    void main() {
      vec2 point = gl_PointCoord - 0.5;
      float radius = dot(point, point);
      if (radius > 0.25) discard;
      float edge = smoothstep(0.25, 0.04, radius);
      vec3 dust = vec3(0.64, 0.48, 0.29);
      vec3 nitro = vec3(0.18, 0.82, 1.0);
      vec3 color = mix(dust, nitro, vNitro);
      float activity = clamp((vSpeed - 3.0) / 16.0, 0.0, 1.0);
      gl_FragColor = vec4(color, edge * vLife * (0.38 + vNitro * 0.48) * max(activity, vNitro));
    }
  `
});
const gpuParticles = new THREE.Points(gpuParticleGeometry, gpuParticleMaterial);
gpuParticles.frustumCulled = false;
gpuParticles.renderOrder = 3;
scene.add(gpuParticles);

const MARK_COUNT = 180;
const markGeo = new THREE.PlaneGeometry(0.42, 1.15);
markGeo.rotateX(-Math.PI / 2);
const markMat = new THREE.MeshBasicMaterial({ color: 0x0b0e12, transparent: true, opacity: 0.52, depthWrite: false });
const marks = new THREE.InstancedMesh(markGeo, markMat, MARK_COUNT);
marks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
scene.add(marks);
let markCursor = 0;
const markDummy = new THREE.Object3D();
function clearTrackTireMarks() {
  markDummy.position.set(0, -100, 0);
  markDummy.rotation.set(0, 0, 0);
  markDummy.scale.set(0, 0, 0);
  markDummy.updateMatrix();
  for (let i = 0; i < MARK_COUNT; i++) marks.setMatrixAt(i, markDummy.matrix);
  marks.instanceMatrix.needsUpdate = true;
  markCursor = 0;
}
function spawnTireMark(pos, yaw, offsetSide = 0) {
  const idx = markCursor % MARK_COUNT;
  markCursor++;
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  markDummy.position.set(pos.x + cos * offsetSide, 0.055, pos.z - sin * offsetSide);
  markDummy.rotation.set(0, yaw, 0);
  markDummy.scale.set(1, 1, 1);
  markDummy.updateMatrix();
  marks.setMatrixAt(idx, markDummy.matrix);
  marks.instanceMatrix.needsUpdate = true;
}

// Turn chevrons on sharp corners
const chevronMat = new THREE.MeshBasicMaterial({ color: 0xffc64b, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
for (let i = 24; i < SEGMENTS; i += 48) {
  const fPrev = trackSamples[(i - 20 + SEGMENTS) % SEGMENTS];
  const fCurr = trackSamples[i];
  const curvature = fPrev.tan.clone().cross(fCurr.tan).y;
  if (Math.abs(curvature) > 0.22) {
    const sign = Math.sign(curvature);
    const ch = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.55), chevronMat);
    const pos = fCurr.p.clone().addScaledVector(fCurr.side, sign * (ROAD_W * 0.5 + 0.55));
    ch.position.set(pos.x, 0.08, pos.z);
    ch.rotation.x = -Math.PI / 2;
    ch.rotation.z = -Math.atan2(fCurr.tan.x, fCurr.tan.z) + (sign > 0 ? 0.45 : -0.45);
    scene.add(ch);
  }
}

// --- Track Selection ---
const trackPresets = [
  { id: 'city', name: 'Ночная городская', sky: 0x8ec1de, fog: 0x8ec1de, road: 0x252b33, curbs: 0xe03c31, preview: '' },
  { id: 'neon', name: 'Неоновая кольцевая', sky: 0x18213a, fog: 0x18213a, road: 0x20243a, curbs: 0x31d5cc, preview: 'neon' },
  { id: 'desert', name: 'Закатная канатка', sky: 0xd59661, fog: 0xb9794c, road: 0x5a4a3d, curbs: 0xf2c66d, preview: 'desert' }
];

const carPresets = [
  {
    id: 'nissan-teana-j32',
    name: 'Nissan Teana J32',
    description: '2012 · серебристый седан',
    color: 0x73787d,
    modelUrl: './assets/nissan-teana-j32.glb.gz?v=nissan-teana-v2'
  },
  {
    id: 'bmw-m850i-convertible',
    name: 'BMW M850i Кабриолет',
    description: '2019 · белый кузов',
    color: 0xf0f1f2,
    modelUrl: './assets/bmw-m850i-convertible.glb.gz?v=bmw-m850i-v1'
  },
  {
    id: 'volkswagen-caddy-2017',
    name: 'Volkswagen Caddy',
    description: '2017 · синий фургон',
    color: 0x1765b5,
    modelUrl: './assets/volkswagen-caddy-2017.glb.gz?v=vw-caddy-v2'
  }
];
const botConfigs = [
  { carId: 'nissan-teana-j32', lane: -2.4, startOffset: 0.024, cruiseSpeed: 25.5, phase: 0.5, aggression: 0.62, markerColor: '#42d7ed' },
  { carId: 'bmw-m850i-convertible', lane: 2.4, startOffset: 0.048, cruiseSpeed: 29, phase: 2.1, aggression: 0.86, markerColor: '#ffb52e' },
  { carId: 'volkswagen-caddy-2017', lane: 0, startOffset: 0.072, cruiseSpeed: 23.5, phase: 4.0, aggression: 0.48, markerColor: '#ae87ff' }
];
const carModelPromises = new Map();
let selectedCar = Number(localStorage.getItem('sr3d_selected_car') || 0);
selectedCar = Number.isInteger(selectedCar)
  ? Math.max(0, Math.min(carPresets.length - 1, selectedCar))
  : 0;

let selectedTrack = Number(localStorage.getItem('sr3d_selected_track') || 0);
selectedTrack = Math.max(0, Math.min(trackPresets.length - 1, selectedTrack));

// --- Car Builder ---
function makeCar(color, style = 'sport', model = null, modelId = 'nissan-teana-j32') {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  if (model) {
    const modelRoot = model.clone(true);
    let tireTemplate;
    let rimTemplate;
    let caddyWheelGroups;
    if (modelId === 'nissan-teana-j32') {
      const wheelParts = {
        tire: modelRoot.getObjectByName('gsrteanaj32_tire2_8'),
        rim: modelRoot.getObjectByName('gsrteanaj32_wheel_kranze_9'),
        unusedTire: modelRoot.getObjectByName('gsrteanaj32_tire_32'),
        unusedRim: modelRoot.getObjectByName('gsrteanaj32_wheel_67')
      };
      if (Object.values(wheelParts).some(part => !part)) {
        throw new Error('Nissan Teana model is missing a wheel component');
      }
      tireTemplate = wheelParts.tire.clone(true);
      rimTemplate = wheelParts.rim.clone(true);
      for (const part of Object.values(wheelParts)) part.parent.remove(part);
    } else if (modelId === 'bmw-m850i-convertible') {
      modelRoot.rotation.y = -Math.PI / 2;
    } else if (modelId === 'volkswagen-caddy-2017') {
      caddyWheelGroups = [
        'ZenvoTyre.008_2',
        'ZenvoTyre.007_3',
        'ZenvoTyre.006_4',
        'ZenvoTyre.005_5'
      ].map(name => modelRoot.getObjectByName(name));
      if (caddyWheelGroups.some(group => !group)) {
        throw new Error('Volkswagen Caddy model is missing a wheel component');
      }
    }

    modelRoot.updateMatrixWorld(true);
    const bounds = new THREE.Box3();
    modelRoot.traverse(part => {
      if (!part.isMesh) return;
      if (!part.geometry.boundingBox) part.geometry.computeBoundingBox();
      bounds.union(part.geometry.boundingBox.clone().applyMatrix4(part.matrixWorld));
    });
    const dimensions = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const maxHeight = modelId === 'volkswagen-caddy-2017' ? 1.75 : 1.55;
    const fitScale = Math.min(4.6 / dimensions.z, 2.05 / dimensions.x, maxHeight / dimensions.y);
    modelRoot.scale.setScalar(fitScale);
    const floorOffset = modelId === 'nissan-teana-j32' ? 0 : -bounds.min.y * fitScale;
    modelRoot.position.set(-center.x * fitScale, floorOffset, -center.z * fitScale);
    modelRoot.updateMatrixWorld(true);
    modelRoot.traverse(part => {
      if (!part.isMesh) return;
      const materials = Array.isArray(part.material) ? part.material : [part.material];
      for (const material of materials) {
        if (!material.isMeshStandardMaterial) continue;
        material.envMap = carEnvironment;
        material.envMapIntensity = material.name === 'gsrteanaj32'
          || material.name === 'carpaint'
          || material.name === 'chassis.002'
          ? 0.9
          : material.name === 'chrome' ? 0.65 : 0.28;
        material.needsUpdate = true;
      }
    });
    const wheels = [];
    if (modelId === 'nissan-teana-j32') {
      for (const z of [-1.34, 1.34]) {
        for (const side of [-1, 1]) {
          const pivot = new THREE.Group();
          pivot.position.set(side * 0.76, 0.32, z);
          const spin = new THREE.Group();
          spin.rotation.y = side < 0 ? Math.PI : 0;
          spin.add(tireTemplate.clone(true), rimTemplate.clone(true));
          pivot.add(spin);
          modelRoot.add(pivot);
          wheels.push({ pivot, front: z > 0, mesh: spin });
        }
      }
    } else if (modelId === 'volkswagen-caddy-2017') {
      for (const wheelGroup of caddyWheelGroups) {
        const worldCenter = wheelGroup.getWorldPosition(new THREE.Vector3());
        const localCenter = modelRoot.worldToLocal(worldCenter);
        const pivot = new THREE.Group();
        pivot.position.copy(localCenter);
        modelRoot.add(pivot);
        const spin = new THREE.Group();
        pivot.add(spin);
        spin.attach(wheelGroup);
        wheels.push({ pivot, front: localCenter.z > 0, mesh: spin });
      }
    }
    bodyPivot.add(modelRoot);
    root.userData = { bodyPivot, wheels };
    return root;
  }

  const paint = new THREE.MeshPhysicalMaterial({
    color,
    normalMap: paintDetailMaps.normalMap,
    normalScale: new THREE.Vector2(0.035, 0.035),
    roughnessMap: paintDetailMaps.roughnessMap,
    roughness: 0.66,
    metalness: 0.58,
    clearcoat: 0.9,
    clearcoatRoughness: 0.16
  });
  const tire = mat(0x0b0f14, 0.94);
  const rim = mat(0xbac7d2, 0.2, 0.85);
  const headLamp = mat(0xe6f9ff, 0.15, 0.1, { emissive: 0x80d8ff, emissiveIntensity: 2.2 });
  const tailLamp = mat(0xff2a2a, 0.2, 0.1, { emissive: 0xd91a1a, emissiveIntensity: 1.7 });
  const trim = mat(0x10151a, 0.34, 0.3);
  const chrome = mat(0xbac7d2, 0.24, 0.82);
  const brake = mat(0x7b2520, 0.45, 0.25);

  const box = (parent, w, h, d, x, y, z, m, shadow = true) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    o.castShadow = shadow;
    parent.add(o);
    return o;
  };

  const makePanel = (vertices, material) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flatMap(v => v.toArray()), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.material.side = THREE.DoubleSide;
    mesh.castShadow = true;
    bodyPivot.add(mesh);
    return mesh;
  };

  const addBeam = (start, end, radius, material) => {
    const direction = end.clone().sub(start);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.82, radius, direction.length(), 8), material);
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    mesh.castShadow = true;
    bodyPivot.add(mesh);
  };

  const widthScale = style === 'wide' ? 1.08 : style === 'race' ? 1.02 : 1;
  const lengthScale = style === 'race' ? 1.025 : 1;
  const stations = [
    [2.14, 0.28, 0.53, 0.14], [2.00, 0.58, 0.56, 0.23],
    [1.68, 0.82, 0.58, 0.30], [1.22, 0.93, 0.59, 0.34],
    [0.55, 0.96, 0.59, 0.34], [-0.45, 0.95, 0.58, 0.32],
    [-1.22, 0.91, 0.57, 0.30], [-1.75, 0.79, 0.55, 0.26],
    [-2.03, 0.53, 0.53, 0.19], [-2.13, 0.20, 0.52, 0.11]
  ];
  const ringSegments = 16;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let stationIndex = 0; stationIndex < stations.length; stationIndex++) {
    const [z, halfWidth, centerY, halfHeight] = stations[stationIndex];
    for (let i = 0; i < ringSegments; i++) {
      const angle = (i / ringSegments) * Math.PI * 2;
      const x = Math.cos(angle);
      const y = Math.sin(angle);
      positions.push(
        x * halfWidth * widthScale,
        centerY + Math.sign(y) * Math.pow(Math.abs(y), 0.72) * halfHeight,
        z * lengthScale
      );
      uvs.push(i / ringSegments, stationIndex / (stations.length - 1));
    }
  }
  for (let station = 0; station < stations.length - 1; station++) {
    for (let i = 0; i < ringSegments; i++) {
      const a = station * ringSegments + i;
      const b = station * ringSegments + (i + 1) % ringSegments;
      const c = (station + 1) * ringSegments + i;
      const d = (station + 1) * ringSegments + (i + 1) % ringSegments;
      indices.push(a, b, c, b, d, c);
    }
  }
  const bodyGeometry = new THREE.BufferGeometry();
  bodyGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  bodyGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  bodyGeometry.setIndex(indices);
  bodyGeometry.computeVertexNormals();
  const body = new THREE.Mesh(bodyGeometry, paint);
  body.castShadow = true;
  body.receiveShadow = true;
  bodyPivot.add(body);

  const windshield = new THREE.MeshPhysicalMaterial({
    color: 0x172b3a,
    roughness: 0.12,
    metalness: 0.26,
    clearcoat: 1,
    clearcoatRoughness: 0.08
  });
  const roofFront = 0.24;
  const roofRear = -0.66;
  const roofY = 1.47;
  const roofHalfWidth = 0.65 * widthScale;
  const sideX = 0.79 * widthScale;
  const sillY = 0.88;

  makePanel([
    new THREE.Vector3(-sideX, sillY, 0.88),
    new THREE.Vector3(sideX, sillY, 0.88),
    new THREE.Vector3(roofHalfWidth, roofY, roofFront),
    new THREE.Vector3(-roofHalfWidth, roofY, roofFront)
  ], windshield);
  makePanel([
    new THREE.Vector3(sideX, sillY, -1.08),
    new THREE.Vector3(-sideX, sillY, -1.08),
    new THREE.Vector3(-roofHalfWidth, roofY, roofRear),
    new THREE.Vector3(roofHalfWidth, roofY, roofRear)
  ], windshield);

  const cabinSide = 0.755 * widthScale;
  for (const side of [-1, 1]) {
    const x = side * cabinSide;
    makePanel([
      new THREE.Vector3(x, 0.91, 0.68),
      new THREE.Vector3(x, 0.91, -0.06),
      new THREE.Vector3(side * roofHalfWidth, 1.405, -0.16),
      new THREE.Vector3(side * roofHalfWidth, 1.405, 0.18)
    ], windshield);
    makePanel([
      new THREE.Vector3(x, 0.91, -0.18),
      new THREE.Vector3(x, 0.91, -0.98),
      new THREE.Vector3(side * roofHalfWidth, 1.405, -0.72),
      new THREE.Vector3(side * roofHalfWidth, 1.405, -0.43)
    ], windshield);

    addBeam(
      new THREE.Vector3(side * sideX, sillY, 0.89),
      new THREE.Vector3(side * roofHalfWidth, roofY, roofFront),
      0.055,
      paint
    );
    addBeam(
      new THREE.Vector3(side * roofHalfWidth, roofY, roofRear),
      new THREE.Vector3(side * sideX, sillY, -1.08),
      0.065,
      paint
    );
    addBeam(
      new THREE.Vector3(side * sideX, sillY, -0.2),
      new THREE.Vector3(side * roofHalfWidth, roofY, -0.2),
      0.045,
      paint
    );
  }
  makePanel([
    new THREE.Vector3(-roofHalfWidth, roofY + 0.025, roofFront),
    new THREE.Vector3(roofHalfWidth, roofY + 0.025, roofFront),
    new THREE.Vector3(roofHalfWidth, roofY + 0.025, roofRear),
    new THREE.Vector3(-roofHalfWidth, roofY + 0.025, roofRear)
  ], paint);

  // Refined front fascia, split grille, and narrow LED headlamps.
  box(bodyPivot, 0.60, 0.24, 0.035, -0.34, 0.53, 2.025, trim, false);
  box(bodyPivot, 0.60, 0.24, 0.035, 0.34, 0.53, 2.025, trim, false);
  for (const x of [-0.34, 0.34]) {
    for (let i = 0; i < 4; i++) box(bodyPivot, 0.018, 0.19, 0.018, x + (i - 1.5) * 0.105, 0.53, 2.05, chrome, false);
    box(bodyPivot, 0.48, 0.105, 0.045, x * 1.72, 0.78, 1.94, trim, false);
    box(bodyPivot, 0.39, 0.035, 0.052, x * 1.72, 0.79, 1.97, headLamp, false);
    box(bodyPivot, 0.48, 0.10, 0.045, x * 1.72, 0.76, -2.005, tailLamp, false);
    box(bodyPivot, 0.36, 0.024, 0.05, x * 1.72, 0.76, -2.035, headLamp, false);
  }
  box(bodyPivot, 1.75, 0.12, 0.18, 0, 0.32, 2.025, trim);
  box(bodyPivot, 1.8, 0.11, 0.16, 0, 0.30, -1.99, trim);

  // Door cuts, handles, rocker trim, mirrors, and a restrained rear lip.
  const doorLineMaterial = new THREE.LineBasicMaterial({ color: 0x15191d, transparent: true, opacity: 0.8 });
  for (const side of [-1, 1]) {
    const x = side * (0.94 * widthScale);
    const seam = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x, 0.79, 0.55),
      new THREE.Vector3(x, 0.43, 0.50),
      new THREE.Vector3(x, 0.34, -0.28),
      new THREE.Vector3(x * 0.94, 0.37, -0.92)
    ]);
    bodyPivot.add(new THREE.Line(seam, doorLineMaterial));
    box(bodyPivot, 0.16, 0.035, 0.025, side * 0.94 * widthScale, 0.78, 0.12, chrome, false);
    box(bodyPivot, 0.12, 0.16, 0.48, side * 0.89 * widthScale, 0.34, -0.18, trim);

    const mirror = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), paint);
    mirror.scale.set(1.25, 0.72, 1);
    mirror.position.set(side * 0.94 * widthScale, 1.01, 0.58);
    mirror.castShadow = true;
    bodyPivot.add(mirror);
    box(bodyPivot, 0.08, 0.07, 0.19, side * 0.91 * widthScale, 0.94, 0.62, trim, false);
  }
  box(bodyPivot, 1.22, 0.09, 0.15, 0, 0.77, -2.025, paint, false);

  // Wheels
  const wheels = [];
  for (const x of [-0.98 * widthScale, 0.98 * widthScale]) {
    for (const z of [-1.28 * lengthScale, 1.28 * lengthScale]) {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.39, z);
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.32, 32), tire);
      w.rotation.z = Math.PI / 2;
      w.castShadow = true;
      pivot.add(w);
      for (const face of [-1, 1]) {
        const faceX = face * 0.17;
        const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.265, 0.025, 32), chrome);
        rotor.rotation.z = Math.PI / 2;
        rotor.position.x = faceX * 0.72;
        pivot.add(rotor);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.035, 8, 32), rim);
        ring.rotation.y = Math.PI / 2;
        ring.position.x = faceX;
        pivot.add(ring);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.055, 16), chrome);
        hub.rotation.z = Math.PI / 2;
        hub.position.x = faceX * 1.08;
        pivot.add(hub);
        for (let spokeIndex = 0; spokeIndex < 10; spokeIndex++) {
          const angle = spokeIndex * Math.PI / 5;
          const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.245, 0.045), rim);
          spoke.position.set(faceX, Math.sin(angle) * 0.135, Math.cos(angle) * 0.135);
          spoke.rotation.x = angle;
          pivot.add(spoke);
        }
        const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.11), brake);
        caliper.position.set(faceX * 0.8, 0.18, 0.12);
        pivot.add(caliper);
      }
      root.add(pivot);
      wheels.push({ pivot, front: z > 0, mesh: w });
    }
  }

  root.userData = { bodyPivot, wheels };
  return root;
}

function getCarModel(car) {
  let modelPromise = carModelPromises.get(car.id);
  if (!modelPromise) {
    modelPromise = loadGLB(car.modelUrl).catch(error => {
      carModelPromises.delete(car.id);
      throw error;
    });
    carModelPromises.set(car.id, modelPromise);
  }
  return modelPromise;
}

let botRacers = [];
let player = makeCar(0x73787d, 'sport');
scene.add(player);

// --- Controls (Touch + Keyboard) ---
const controls = { left: false, right: false, gas: false, brake: false, nitro: false };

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
  ArrowDown: 'brake', KeyS: 'brake',
  ShiftLeft: 'nitro', ShiftRight: 'nitro', Space: 'nitro'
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
let nitro = 100;
let lapStartTime = 0;
let bestLap = Number(localStorage.getItem('sr3d_best_lap') || 0) || null;
let highQuality = true;

const $ = id => document.getElementById(id);
const mapCanvas = $('minimap');
const mapCtx = mapCanvas.getContext('2d');

function renderMenu() {
  return `
      <h1>ХАБИБ ГОНКИ</h1>
      <div class="tag">КИНОШНЫЕ 3D-ГОНКИ</div>
      <div class="menu-grid">
        <div class="select-group">
          <span class="select-title">Выбор автомобиля</span>
          <div class="option-list">
            ${carPresets.map((car, i) => `
              <button class="option-card ${i === selectedCar ? 'selected' : ''}" data-car="${i}">
                <div class="track-preview ${i === 1 ? 'bmw-preview' : i === 2 ? 'caddy-preview' : ''}"></div>
                <strong>${car.name}</strong>
                <span>${car.description}</span>
              </button>`).join('')}
          </div>
        </div>
        <div class="select-group">
          <span class="select-title">Выбор трассы</span>
          <div class="option-list">
            ${trackPresets.map((track, i) => `
              <button class="option-card ${i === selectedTrack ? 'selected' : ''}" data-track="${i}">
                <div class="track-preview ${track.preview}"></div>
                <strong>${track.name}</strong>
                <span>${i === 0 ? 'Классический асфальт · 7 км круг' : i === 1 ? 'Тёмное небо и Неон · 7 км круг' : 'Песочный закат · 7 км круг'}</span>
              </button>`).join('')}
          </div>
        </div>
      </div>
      <p class="hint">${carPresets[selectedCar].name} · ${carPresets[selectedCar].description}</p>
      <button id="start">НАЧАТЬ ЗАЕЗД</button>
      <p id="load-error" class="hint" role="alert"></p>
      <p class="hint">Кнопки на экране или W / A / S / D</p>`;
}

function applyTrackTheme() {
  const track = trackPresets[selectedTrack];
  scene.background.setHex(track.sky);
  scene.fog.color.setHex(track.fog);
  asphaltMat.color.setHex(track.road);
  curbMat.color.setHex(track.curbs);
  localStorage.setItem('sr3d_selected_track', String(selectedTrack));
}

function showOverlay(html) {
  $('card').innerHTML = html;
  $('card').classList.toggle('menu-card', html.includes('menu-grid'));
  $('overlay').classList.remove('hidden');
  const startBtn = $('start');
  if (startBtn) startBtn.addEventListener('click', async () => {
    startBtn.disabled = true;
    startBtn.textContent = 'ЗАГРУЗКА АВТОМОБИЛЕЙ...';
    const loadError = $('load-error');
    if (loadError) loadError.textContent = '';
    try {
      await resetGame();
    } catch (error) {
      console.error('Не удалось начать заезд:', error);
      if (loadError) loadError.textContent = 'Не удалось начать заезд. Попробуйте ещё раз.';
      startBtn.disabled = false;
      startBtn.textContent = 'НАЧАТЬ ЗАЕЗД';
    }
  });
  document.querySelectorAll('[data-track]').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedTrack = Number(btn.dataset.track);
      applyTrackTheme();
      showOverlay(renderMenu());
    });
  });
  document.querySelectorAll('[data-car]').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedCar = Number(btn.dataset.car);
      localStorage.setItem('sr3d_selected_car', String(selectedCar));
      showOverlay(renderMenu());
    });
  });
}

function placeCar(t) {
  const { p, tan } = frame(t);
  player.position.set(p.x, 0.05, p.z);
  player.rotation.y = Math.atan2(tan.x, tan.z);
  player.userData.bodyPivot.rotation.set(0, 0, 0);
}

async function resetGame() {
  applyTrackTheme();
  clearTrackTireMarks();
  const car = carPresets[selectedCar];
  const requiredCars = new Map([[car.id, car]]);
  for (const config of botConfigs) {
    const botCar = carPresets.find(preset => preset.id === config.carId);
    if (!botCar) throw new Error(`Missing bot car preset: ${config.carId}`);
    requiredCars.set(botCar.id, botCar);
  }
  const models = new Map(await Promise.all(
    [...requiredCars].map(async ([id, preset]) => [id, await getCarModel(preset)])
  ));
  const startProgress = 0.012;
  const nextPlayer = makeCar(car.color, 'sport', models.get(car.id), car.id);
  const nextBots = botConfigs.map(config => {
    const botCar = requiredCars.get(config.carId);
    const root = makeCar(botCar.color, 'sport', models.get(botCar.id), botCar.id);
    root.traverse(part => {
      if (!part.isMesh) return;
      part.castShadow = true;
      part.receiveShadow = true;
    });
    return {
      root,
      progress: (startProgress + config.startOffset) % 1,
      laps: 0,
      lane: config.lane,
      targetLane: config.lane,
      baseLane: config.lane,
      speed: config.cruiseSpeed,
      cruiseSpeed: config.cruiseSpeed,
      phase: config.phase,
      aggression: config.aggression,
      collisionCooldown: 0,
      markerColor: config.markerColor
    };
  });
  scene.remove(player);
  for (const bot of botRacers) scene.remove(bot.root);
  player = nextPlayer;
  scene.add(player);
  botRacers = nextBots;
  for (const bot of botRacers) scene.add(bot.root);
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
  trackT = startProgress;
  prevT = trackT;
  placeCar(trackT);
  updateBotRacers(0);
  clearControls();
  nitro = 100;
  lapStartTime = 0;
  sound.resume();
  started = true;
  $('overlay').classList.add('hidden');
  $('lap').textContent = 'LAP 1 / 3';
}

function updateBestHud() {
  $('best').textContent = 'BEST LAP: ' + (bestLap ? fmt(bestLap) : '--:--.--');
}
applyTrackTheme();
updateBestHud();
$('soundBtn').addEventListener('click', () => {
  sound.enabled = !sound.enabled;
  $('soundBtn').textContent = sound.enabled ? '🔊' : '🔇';
  $('soundBtn').classList.toggle('off', !sound.enabled);
  if (sound.enabled) sound.resume();
});
$('qualityBtn').addEventListener('click', () => {
  highQuality = !highQuality;
  $('qualityBtn').textContent = highQuality ? 'HQ' : 'LQ';
  renderer.shadowMap.enabled = highQuality;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, highQuality ? 1.75 : 1.0));
  renderer.setSize(innerWidth, innerHeight);
  resizeBloomTargets();
  gpuParticleUniforms.uPixelRatio.value = Math.min(devicePixelRatio || 1, highQuality ? 1.75 : 1.0);
});
let installPrompt = null;
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  $('installBtn').classList.remove('hidden');
});
$('installBtn').addEventListener('click', async () => {
  if (!installPrompt) return;
  const prompt = installPrompt;
  installPrompt = null;
  $('installBtn').disabled = true;
  try {
    await prompt.prompt();
    const choice = await prompt.userChoice;
    if (choice.outcome === 'accepted' || choice.outcome === 'dismissed') {
      $('installBtn').classList.add('hidden');
    }
  } catch (error) {
    console.error('Не удалось установить игру:', error);
  } finally {
    $('installBtn').disabled = false;
  }
});
window.addEventListener('appinstalled', () => {
  installPrompt = null;
  $('installBtn').classList.add('hidden');
});
showOverlay(renderMenu());
$('restart').addEventListener('click', () => {
  started = false;
  speed = 0;
  clearControls();
  showOverlay(renderMenu());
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

function botRaceProgress(bot) {
  return (bot.laps || 0) + ((bot.progress % 1) + 1) % 1;
}

function playerRacePosition(progress = laps + trackT) {
  return 1 + botRacers.filter(bot => botRaceProgress(bot) > progress).length;
}

function drawMinimap() {
  const w = mapCanvas.width;
  const h = mapCanvas.height;
  mapCtx.clearRect(0, 0, w, h);

  let maxX = 0;
  let maxZ = 0;
  for (const sample of trackSamples) {
    maxX = Math.max(maxX, Math.abs(sample.p.x));
    maxZ = Math.max(maxZ, Math.abs(sample.p.z));
  }
  const scale = Math.min((w - 12) / (maxX * 2), (h - 16) / (maxZ * 2));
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

  // Road half-width and start marker for map readability.
  mapCtx.beginPath();
  const start = trackSamples[0].p;
  mapCtx.moveTo(cx + start.x * scale - 5, cy + start.z * scale);
  mapCtx.lineTo(cx + start.x * scale + 5, cy + start.z * scale);
  mapCtx.strokeStyle = '#ffffff';
  mapCtx.lineWidth = 2;
  mapCtx.stroke();

  for (const bot of botRacers) {
    mapCtx.fillStyle = bot.markerColor;
    mapCtx.beginPath();
    mapCtx.arc(cx + bot.root.position.x * scale, cy + bot.root.position.z * scale, 3, 0, Math.PI * 2);
    mapCtx.fill();
  }

  // Player
  mapCtx.fillStyle = '#ff4455';
  mapCtx.beginPath();
  mapCtx.arc(cx + player.position.x * scale, cy + player.position.z * scale, 3.8, 0, Math.PI * 2);
  mapCtx.fill();
}

function resolveVehicleContacts(dt) {
  // Player-to-bot physical contacts.
  for (const bot of botRacers) {
    const delta = bot.root.position.clone().sub(player.position);
    delta.y = 0;
    const distance = delta.length();
    if (distance > 0.001 && distance < 2.55) {
      const normal = delta.normalize();
      const overlap = 2.55 - distance;
      player.position.addScaledVector(normal, -overlap * 0.42);
      bot.root.position.addScaledVector(normal, overlap * 0.58);
      const relativeSpeed = speed - bot.speed;
      speed *= 0.82;
      bot.speed *= 0.9;
      bot.targetLane = THREE.MathUtils.clamp(bot.targetLane - Math.sign(normal.dot(player.position.clone().sub(bot.root.position))) * 0.9, -3.2, 3.2);
      if (Math.abs(relativeSpeed) > 3 && bot.collisionCooldown <= 0) {
        cameraShake = Math.max(cameraShake, 0.18);
        spawnSparks(player.position.clone().lerp(bot.root.position, 0.5), normal, 6);
        sound.playImpact(0.38);
        bot.collisionCooldown = 0.45;
        bot.speed *= 0.72;
        speed *= 0.72;
      }
    }
  }

  // Bot-to-bot contacts keep them from passing through each other.
  for (let i = 0; i < botRacers.length; i++) {
    for (let j = i + 1; j < botRacers.length; j++) {
      const a = botRacers[i];
      const b = botRacers[j];
      const delta = b.root.position.clone().sub(a.root.position);
      delta.y = 0;
      const distance = delta.length();
      if (distance > 0.001 && distance < 2.25) {
        const normal = delta.normalize();
        const overlap = 2.25 - distance;
        a.root.position.addScaledVector(normal, -overlap * 0.5);
        b.root.position.addScaledVector(normal, overlap * 0.5);
        a.targetLane = THREE.MathUtils.clamp(a.targetLane - 0.38, -3.2, 3.2);
        b.targetLane = THREE.MathUtils.clamp(b.targetLane + 0.38, -3.2, 3.2);
        a.speed *= 0.94;
        b.speed *= 0.94;
      }
    }
  }
}

function updateBotRacers(dt) {
  for (const bot of botRacers) {
    bot.collisionCooldown = Math.max(0, bot.collisionCooldown - dt);

    let targetLane = bot.baseLane;
    const lookAhead = bot.progress + 0.008;
    const ahead = frame(lookAhead);
    const here = frame(bot.progress);
    const headingNow = Math.atan2(here.tan.x, here.tan.z);
    const headingAhead = Math.atan2(ahead.tan.x, ahead.tan.z);
    const turn = Math.abs(Math.atan2(Math.sin(headingAhead - headingNow), Math.cos(headingAhead - headingNow)));
    let targetSpeed = bot.cruiseSpeed + Math.sin(time * 0.28 + bot.phase) * 1.4 - turn * 520;

    // Avoid nearby rivals and overtake only when the adjacent lane is clear.
    for (const rival of botRacers) {
      if (rival === bot) continue;
      const distanceAhead = Math.atan2(
        Math.sin((rival.progress - bot.progress) * Math.PI * 2),
        Math.cos((rival.progress - bot.progress) * Math.PI * 2)
      ) / (Math.PI * 2);
      if (distanceAhead >= 0 && distanceAhead < 0.012) {
        const sameLane = Math.abs(rival.lane - bot.lane) < 1.7;
        if (sameLane) {
          targetSpeed *= 0.72;
          const options = [-2.4, 0, 2.4];
          targetLane = options
            .filter(lane => Math.abs(lane - bot.lane) > 0.1)
            .sort((a, b) => {
              const clearA = botRacers.every(other => other === bot || Math.hypot(other.lane - a, other.lane - bot.lane) > 1.8);
              const clearB = botRacers.every(other => other === bot || Math.hypot(other.lane - b, other.lane - bot.lane) > 1.8);
              return clearB - clearA;
            })[0] ?? bot.baseLane;
        }
      }
    }

    // React to the player's position and let slower bots yield.
    const playerAhead = Math.atan2(
      Math.sin((trackT - bot.progress) * Math.PI * 2),
      Math.cos((trackT - bot.progress) * Math.PI * 2)
    ) / (Math.PI * 2);
    if (playerAhead >= -0.008 && playerAhead < 0.018) {
      const playerNear = nearestTrackSample(player.position);
      const playerLateral = new THREE.Vector3(player.position.x - playerNear.p.x, 0, player.position.z - playerNear.p.z).dot(playerNear.side);
      if (Math.abs(playerLateral - bot.lane) < 1.8) {
        targetSpeed *= speed > 0 ? 0.82 : 0.62;
        if (bot.aggression > 0.7 && Math.abs(playerLateral - bot.baseLane) < 1.8) {
          targetLane = playerLateral > 0 ? -2.4 : 2.4;
        }
      }
    }

    targetLane = THREE.MathUtils.clamp(targetLane, -3.2, 3.2);
    bot.targetLane += (targetLane - bot.targetLane) * Math.min(1, dt * (0.9 + bot.aggression));
    bot.lane += (bot.targetLane - bot.lane) * Math.min(1, dt * 1.8);
    bot.speed += (targetSpeed - bot.speed) * Math.min(1, dt * 0.8);
    bot.progress += bot.speed * dt / TRACK_LENGTH;
    if (bot.progress >= 1) {
      bot.progress -= 1;
      bot.laps++;
    }

    const { p, tan, side } = frame(bot.progress);
    bot.root.position.copy(p).addScaledVector(side, bot.lane);
    bot.root.position.y = 0.05;
    bot.root.rotation.y = Math.atan2(tan.x, tan.z);

    const nextTangent = frame(bot.progress + 0.002).tan;
    const heading = Math.atan2(tan.x, tan.z);
    const nextHeading = Math.atan2(nextTangent.x, nextTangent.z);
    const headingDelta = Math.atan2(Math.sin(nextHeading - heading), Math.cos(nextHeading - heading));
    for (const wheel of bot.root.userData.wheels) {
      if (wheel.front) wheel.pivot.rotation.y = THREE.MathUtils.clamp(headingDelta * 12, -0.42, 0.42);
      wheel.mesh.rotation.x += bot.speed * dt * 2.2;
    }
    bot.root.userData.bodyPivot.rotation.z = THREE.MathUtils.clamp(-headingDelta * 1.8, -0.035, 0.035);
  }

  resolveVehicleContacts(dt);
}

function update(dt) {
  if (started) {
    time += dt;

    // Nitro boost
    const boosting = controls.nitro && nitro > 2 && speed > 4;
    if (boosting) {
      nitro = Math.max(0, nitro - 34 * dt);
    } else {
      nitro = Math.min(100, nitro + 12 * dt);
    }
    $('nitro-bar').style.width = nitro.toFixed(1) + '%';

    // Acceleration / Braking
    let accel = 0;
    if (controls.gas && !controls.brake) {
      const topSpeed = boosting ? 58 : 46;
      accel = (boosting ? 38 : 26) * (1 - Math.abs(speed) / 76);
      speed = Math.min(topSpeed, speed + accel * dt);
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

    if (Math.abs(speed) > 16 && (Math.abs(steerAngle) > 0.65 || controls.brake || Math.abs(lateralVel) > 3.2)) {
      spawnTireMark(player.position, player.rotation.y, -0.85);
      spawnTireMark(player.position, player.rotation.y, 0.85);
    }
    // Forward & lateral slip movement
    const forward = new THREE.Vector3(Math.sin(player.rotation.y), 0, Math.cos(player.rotation.y));
    const right = new THREE.Vector3(Math.cos(player.rotation.y), 0, -Math.sin(player.rotation.y));
    player.position.addScaledVector(forward, speed * dt);
    player.position.addScaledVector(right, lateralVel * dt);
    lateralVel *= Math.max(0, 1 - 5.2 * dt);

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
      if (Math.abs(speed) > 8) {
        cameraShake = Math.max(cameraShake, 0.22);
        spawnSparks(player.position, near.side.clone().multiplyScalar(-sign), 7);
        spawnTireMark(player.position, player.rotation.y, sign * 0.9);
        sound.playImpact(0.45);
      }
      speed *= Math.max(0, 1 - 2.2 * dt);
      lateralVel *= -0.25;
    }

    // Lap detection
    const nowT = near.t;
    if (prevT > 0.88 && nowT < 0.12 && speed > 2) {
      const lapDuration = time - lapStartTime;
      if (lapStartTime > 0 && lapDuration > 4 && (!bestLap || lapDuration < bestLap)) {
        bestLap = lapDuration;
        localStorage.setItem('sr3d_best_lap', String(bestLap));
        updateBestHud();
      }
      lapStartTime = time;
      laps++;
      if (laps >= 3) {
        started = false;
        speed = 0;
        clearControls();
        const finishPosition = playerRacePosition(laps + nowT);
        showOverlay(`
          <h1>FINISH!</h1>
          <div class="tag">RACE COMPLETE</div>
          <p>Место: <strong>${finishPosition} / ${botRacers.length + 1}</strong></p>
          <p>Твоё время: <strong>${fmt(time)}</strong></p>
          <button id="start">ЕЩЁ ЗАЕЗД</button>
        `);
      }
    }
    prevT = nowT;
    trackT = nowT;

    if (air > 0 || player.position.y > GROUND_Y) {
      vertical -= 24 * dt;
      player.position.y += vertical * dt;
      const targetAirPitch = Math.max(-0.28, Math.min(0.28, vertical * 0.025));
      player.userData.bodyPivot.rotation.x += (targetAirPitch - player.userData.bodyPivot.rotation.x) * Math.min(1, 8 * dt);
      if (player.position.y <= GROUND_Y) {
        player.position.y = GROUND_Y;
        air = 0;
        vertical = 0;
        cameraShake = Math.max(cameraShake, 0.25);
        sound.playLand();
      }
    }
  }

  if (started) updateBotRacers(dt);

  // Sparks update
  for (const s of sparks) {
    if (s.life <= 0) continue;
    s.life -= dt;
    s.vel.y -= 18 * dt;
    s.mesh.position.addScaledVector(s.vel, dt);
    if (s.life <= 0) s.mesh.visible = false;
  }

  $('pos').textContent = `POS ${playerRacePosition()}/${botRacers.length + 1}`;
  sound.updateEngine(speed, controls.nitro && nitro > 2, started);

  // HUD
  $('speed').innerHTML = String(Math.round(Math.abs(speed) * 4.8)).padStart(3, '0') + ' <small>KM/H</small>';
  $('lap').textContent = 'LAP ' + Math.min(laps + 1, 3) + ' / 3';
  $('timer').textContent = fmt(time);

  // Dynamic chase camera with subtle FOV boost and impact shake
  const boosting = controls.nitro && nitro > 2 && speed > 4;
  const targetFov = 58 + Math.min(14, Math.abs(speed) * 0.24) + (boosting ? 4 : 0);
  camera.fov += (targetFov - camera.fov) * 0.08;
  camera.updateProjectionMatrix();

  const carPos = new THREE.Vector3(player.position.x, player.position.y, player.position.z);
  sun.position.set(carPos.x - 55, carPos.y + 85, carPos.z + 45);
  sun.target.position.copy(carPos);
  sun.target.updateWorldMatrix(true, false);
  const chaseDistance = boosting ? 15.1 : 13.8;
  const chaseHeight = boosting ? 7.1 : 7.6;
  const camOffset = new THREE.Vector3(0, chaseHeight, -chaseDistance).applyAxisAngle(new THREE.Vector3(0, 1, 0), player.rotation.y);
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
  atmosphere.position.copy(camera.position);
  atmosphereUniforms.uSunDirection.value.copy(sun.position).normalize();
  atmosphereUniforms.uHazeColor.value.setHex(trackPresets[selectedTrack].fog);

  const yaw = player.rotation.y;
  gpuParticleUniforms.uForward.value.set(Math.sin(yaw), 0, Math.cos(yaw));
  gpuParticleUniforms.uRight.value.set(Math.cos(yaw), 0, -Math.sin(yaw));
  gpuParticleUniforms.uEmitter.value.copy(player.position).addScaledVector(gpuParticleUniforms.uForward.value, -2.1);
  gpuParticleUniforms.uEmitter.value.y = Math.max(0.35, player.position.y + 0.45);
  gpuParticleUniforms.uSpeed.value = Math.abs(speed);
  gpuParticleUniforms.uNitro.value = controls.nitro && nitro > 2 ? 1 : 0;
  gpuParticleUniforms.uTime.value = time;
  if (riverUniform) riverUniform.value = time;
  update(dt);
  renderWithBloom();
}
requestAnimationFrame(animate);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.setSize(innerWidth, innerHeight);
  resizeBloomTargets();
});
