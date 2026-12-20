// Infinite 16x16 Chunk-Streaming Minecraft-style Open Voxel World Engine for "AI with Human".
// Preserves the exact starter village/river/bridge/villa/同行亭/小圣贤庄 at origin while streaming
// endless procedural plains, hills, rivers, and forests infinitely in every direction.

import * as THREE from 'three';
import { BLOCK_DEFS, HOTBAR_BLOCKS, createBlockMaterials } from './textures.js';
import { LivingWorld } from './life.js';

export { BLOCK_DEFS, HOTBAR_BLOCKS };

const CHUNK_SIZE = 16;
const RENDER_RADIUS = 3; // 7x7 = 49 active chunks (~112x112 blocks visibly loaded around player)
const MAX_HEIGHT = 48;     // Plenty of vertical room for future skyscrapers & pagodas!
const WATER_LEVEL = 1;
const CORE_MIN = -38;
const CORE_MAX = 37;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function lerpColor(hexA, hexB, t, target = new THREE.Color()) {
  return target.copy(new THREE.Color(hexA)).lerp(new THREE.Color(hexB), clamp(t, 0, 1));
}
function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
function hash2(x, z, seed = 42) {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function key3(x, y, z) { return `${x},${y},${z}`; }
function chunkKey(cx, cz) { return `${cx},${cz}`; }
function chunkOf(v) { return Math.floor(v / CHUNK_SIZE); }

export class WorldEngine {
  constructor({ canvas, overlayEl, sound, onEvent }) {
    this.canvas = canvas;
    this.overlayEl = overlayEl;
    this.sound = sound;
    this.onEvent = onEvent || (() => {});

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xc6e2fb, 34, 58);

    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.05, 260);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;

    this.materials = createBlockMaterials();
    this.blockGeo = new THREE.BoxGeometry(1, 1, 1);
    this.waterGeo = new THREE.BoxGeometry(1, 0.84, 1);
    this.lanternIronMat = new THREE.MeshStandardMaterial({ color: 0x262b36, roughness: 0.55, metalness: 0.65 });
    this.lanternCoreMat = new THREE.MeshStandardMaterial({ color: 0xffdf80, emissive: 0xff9f2e, emissiveIntensity: 1.45, roughness: 0.2 });
    this.lanternGeos = {
      base: new THREE.BoxGeometry(0.46, 0.09, 0.46),
      core: new THREE.BoxGeometry(0.32, 0.42, 0.32),
      cap: new THREE.BoxGeometry(0.44, 0.08, 0.44),
      top: new THREE.BoxGeometry(0.24, 0.09, 0.24),
      ring: new THREE.TorusGeometry(0.08, 0.02, 6, 12),
      strut: new THREE.BoxGeometry(0.045, 0.44, 0.045),
      hit: new THREE.BoxGeometry(0.54, 0.72, 0.54),
    };
    this.flowerGeos = {
      stem: new THREE.BoxGeometry(0.1, 0.34, 0.1),
      bud: new THREE.BoxGeometry(0.24, 0.2, 0.24),
    };
    this.flowerMats = {
      stem: new THREE.MeshStandardMaterial({ color: 0x4f8a36, roughness: 0.9 }),
      red: new THREE.MeshStandardMaterial({ color: 0xe04f4f, roughness: 0.9 }),
      yellow: new THREE.MeshStandardMaterial({ color: 0xf4c842, roughness: 0.9 }),
    };

    // Infinite voxel world storage
    this.voxels = new Map();        // Active loaded chunk voxels: "x,y,z" -> type
    this.starterVoxels = new Map(); // Hand-crafted origin village/houses/bridge overlay (computed once!)
    this.edits = new Map();         // Permanent infinite player/AI edits delta: "x,y,z" -> type | null
    this.editsByChunk = new Map();  // "cx,cz" -> Set<key3> for O(1) chunk overlay on stream-in!
    this.chunks = new Map();        // "cx,cz" -> { cx, cz, group, meshes: Map<type,InstancedMesh>, lanterns, flowers, keys: string[], dirty }
    this.signs = new Map();         // id -> { group, meta }
    this.signGroup = new THREE.Group();
    this.scene.add(this.signGroup);
    this.lanternLights = [];
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    // State
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.timeOfDay = 10.4;
    this.autoCycleTime = true;
    this.cameraMode = 'thirdperson';
    this.camYaw = 0.52;
    this.camPitch = 0.34;
    this.camDist = 9.5;
    this.selectedHotbarIndex = 3;

    // Input
    this.keys = new Set();
    this.dragging = false;
    this.dragMoved = 0;
    this.lastMouse = { x: 0, y: 0 };
    this.pointer = new THREE.Vector2(0, 0);
    this.pointerLocked = false;
    this.raycaster = new THREE.Raycaster();
    this.hoverHit = null;

    this.particles = [];
    this.clouds = [];

    // Human player
    this.humanName = 'Player';
    this.human = {
      pos: new THREE.Vector3(3.2, 2.5, 4.2),
      velY: 0, yaw: -2.15, onGround: true, walkPhase: 0, swingTimer: 0,
      group: null, parts: {}, bubbleTimer: 0, bubbleEl: null,
    };

    // Multi-Agent AI residents map (default: 'nova')
    this.aiName = 'Nova';
    this.agents = new Map();
    this.agents.set('nova', this._makeAgentObj({
      id: 'nova', name: 'Nova', badge_color: '#38bdf8',
      appearance: { shirt: 0x1e2430, pants: 0x2d3748, skin: 0xf3c6a0, hair: 0x1d1a1a, eyeCol: 0x1c1917, accessory: 'handsome' },
      x: -0.2, z: 1.8,
    }));
    Object.defineProperty(this, 'ai', { get: () => this.agents.get('nova') });

    this._buildSkyAndLights();
    this._buildEndlessBackdrop();
    this._buildClouds();
    this._buildStarterVillageOverlay();
    this._updateChunks(true); // Load initial 7x7 chunks around spawn immediately!
    this._buildAvatars();
    this._buildTargetWireframe();
    this._buildOverlays();
    this.living = new LivingWorld(this);
    this.applyTimeOfDay(this.timeOfDay);
    this._bindEvents();
  }

  // --- Sky, Dynamic Sun Following Player, Clouds, Endless Bedrock Backdrop ---
  _buildSkyAndLights() {
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x4c96e6) },
        midColor: { value: new THREE.Color(0x8ec5f7) },
        bottomColor: { value: new THREE.Color(0xdbeefe) },
      },
      vertexShader: `varying vec3 vWP; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vWP = wp.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `uniform vec3 topColor; uniform vec3 midColor; uniform vec3 bottomColor; varying vec3 vWP; void main(){ float h = normalize(vWP).y; vec3 c = mix(bottomColor, midColor, smoothstep(-0.1,0.25,h)); c = mix(c, topColor, smoothstep(0.22,0.85,h)); gl_FragColor = vec4(c,1.0); }`,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(200, 24, 14), this.skyMat);
    this.scene.add(this.skyDome);

    this.sunMesh = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 1.2), new THREE.MeshBasicMaterial({ color: 0xfff5b8 }));
    this.moonMesh = new THREE.Mesh(new THREE.BoxGeometry(7.5, 7.5, 1.2), new THREE.MeshBasicMaterial({ color: 0xe6eeff }));
    this.scene.add(this.sunMesh, this.moonMesh);

    const starPos = new Float32Array(320 * 3);
    for (let i = 0; i < 320; i++) {
      const r = 155 + Math.random() * 25;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(0.08 + Math.random() * 0.92);
      starPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      starPos[i * 3 + 1] = r * Math.cos(ph);
      starPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.4, transparent: true, opacity: 0 });
    this.stars = new THREE.Points(sg, this.starMat);
    this.scene.add(this.stars);

    this.hemiLight = new THREE.HemisphereLight(0xcbe6ff, 0x648350, 0.94);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4dd, 1.9);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 150;
    const d = 48;
    this.sunLight.shadow.camera.left = -d; this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d; this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.035;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
  }

  _buildEndlessBackdrop() {
    // Player-following bedrock floor beneath y=0 so zero void cracks can ever peek through!
    this.bedrockPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 1.0 })
    );
    this.bedrockPlane.rotation.x = -Math.PI / 2;
    this.bedrockPlane.position.y = -0.51;
    this.scene.add(this.bedrockPlane);
  }

  _buildClouds() {
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 });
    this.cloudGroup = new THREE.Group();
    this.scene.add(this.cloudGroup);
    for (let i = 0; i < 18; i++) {
      const c = new THREE.Group();
      for (let j = 0; j < 2 + (i % 3); j++) {
        const w = 10 + Math.floor(hash2(i, j, 51) * 14);
        const d = 8 + Math.floor(hash2(j, i, 53) * 10);
        const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 1.8, d), cloudMat);
        slab.position.set((j - 1) * 7, 0, (hash2(i, j, 59) - 0.5) * 6);
        c.add(slab);
      }
      c.userData = { ox: (hash2(i, 1, 61) - 0.5) * 190, oz: (hash2(i, 2, 67) - 0.5) * 190, y: 30 + (i % 3) * 2.5, speed: 1.1 + hash2(i, 3, 71) * 1.0 };
      c.position.set(c.userData.ox, c.userData.y, c.userData.oz);
      this.cloudGroup.add(c);
      this.clouds.push(c);
    }
  }

  // --- Seamless Infinite Procedural Terrain Function ---
  _riverCenterX(z) {
    return 11.5 + Math.sin(z * 0.12) * 3.8 + Math.sin(z * 0.028) * 10.0 * smoothstep(26, 70, Math.abs(z));
  }

  _baseHeight(x, z) {
    // 1. Inside/near original core [-38..37] keep EXACT legacy formula so all 2,270+ saved edits align to the millimeter!
    const distFromCenter = Math.hypot(x + 1, z - 1);
    const valleyBlend = clamp((distFromCenter - 13) / 16, 0, 1);
    const coreHills =
      Math.sin(x * 0.085 + 0.5) * 2.4 +
      Math.cos(z * 0.095 - 0.3) * 2.2 +
      Math.sin((x + z) * 0.06) * 1.8 +
      2.6;
    const coreH = Math.round(lerp(2, clamp(coreHills + 2.2, 2, 8), valleyBlend * valleyBlend));

    // 2. Smoothly blend outward into vast endless city-building meadow plains & rolling distant ridges!
    const outerDist = Math.max(Math.abs(x + 0.5) - 34, Math.abs(z + 0.5) - 34, 0);
    const outerT = smoothstep(0, 28, outerDist);
    let h = coreH;
    if (outerT > 0.001) {
      const broadPlains =
        Math.sin(x * 0.025 + 1.1) * 3.2 +
        Math.cos(z * 0.022 - 0.7) * 3.0 +
        Math.sin((x * 0.055 - z * 0.048)) * 2.0 +
        3.2;
      const mountainRidge = Math.max(0, Math.sin(x * 0.015 + z * 0.013) - 0.55) * 14.0;
      const farH = clamp(broadPlains + mountainRidge, 2, 16);
      h = Math.round(lerp(coreH, farH, outerT));
    }

    // Winding endless river (natural shallow valley)
    const rDist = Math.abs(x - this._riverCenterX(z));
    if (rDist < 2.3) return 0;
    if (rDist < 3.5) return Math.min(h, 2);
    return h;
  }

  _setStarter(x, y, z, type) {
    if (type === null || type === undefined) this.starterVoxels.set(key3(x, y, z), null);
    else this.starterVoxels.set(key3(x, y, z), type);
  }

  _starterTree(tx, tz, groundY, tall = 4) {
    for (let i = 1; i <= tall; i++) this._setStarter(tx, groundY + i, tz, 'log');
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        for (let dy = 0; dy <= 1; dy++) {
          if (Math.abs(dx) === 2 && Math.abs(dz) === 2 && dy === 1) continue;
          const k = key3(tx + dx, groundY + tall - 1 + dy, tz + dz);
          if (!this.starterVoxels.has(k)) this._setStarter(tx + dx, groundY + tall - 1 + dy, tz + dz, 'leaves');
        }
      }
    }
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (Math.abs(dx) === 1 && Math.abs(dz) === 1) continue;
        this._setStarter(tx + dx, groundY + tall + 1, tz + dz, 'leaves');
      }
    }
    this._setStarter(tx, groundY + tall + 2, tz, 'leaves');
  }

  _starterHouse({ x1, z1, x2, z2, baseY, wallType, roofType, doorSide, hasBooks }) {
    for (let x = x1; x <= x2; x++) {
      for (let z = z1; z <= z2; z++) {
        this._setStarter(x, baseY, z, 'cobble');
        for (let y = baseY + 1; y <= baseY + 6; y++) this._setStarter(x, y, z, null);
      }
    }
    for (let y = baseY + 1; y <= baseY + 3; y++) {
      for (let x = x1; x <= x2; x++) {
        for (let z = z1; z <= z2; z++) {
          const onX = x === x1 || x === x2; const onZ = z === z1 || z === z2;
          if (!onX && !onZ) continue;
          this._setStarter(x, y, z, (onX && onZ) ? 'log' : wallType);
        }
      }
    }
    const midX = Math.floor((x1 + x2) / 2); const midZ = Math.floor((z1 + z2) / 2);
    if (doorSide === 'south') {
      this._setStarter(midX, baseY + 1, z2, null); this._setStarter(midX, baseY + 2, z2, null);
      this._setStarter(midX - 2, baseY + 2, z2, 'glass'); this._setStarter(midX + 2, baseY + 2, z2, 'glass');
      this._setStarter(midX + 1, baseY + 2, z2 + 1, 'lantern'); this._setStarter(midX, baseY, z2 + 1, 'path');
    } else if (doorSide === 'north') {
      this._setStarter(midX, baseY + 1, z1, null); this._setStarter(midX, baseY + 2, z1, null);
      this._setStarter(midX - 2, baseY + 2, z1, 'glass'); this._setStarter(midX + 2, baseY + 2, z1, 'glass');
      this._setStarter(midX - 1, baseY + 2, z1 - 1, 'lantern'); this._setStarter(midX, baseY, z1 - 1, 'path');
    }
    this._setStarter(x1, baseY + 2, midZ, 'glass'); this._setStarter(x2, baseY + 2, midZ, 'glass');
    this._setStarter(x1 + 1, baseY + 1, z1 + 1, 'crafting'); this._setStarter(x2 - 1, baseY + 3, z1 + 1, 'lantern');
    if (hasBooks) {
      this._setStarter(x1 + 1, baseY + 1, z2 - 1, 'bookshelf');
      this._setStarter(x1 + 1, baseY + 2, z2 - 1, 'bookshelf');
      this._setStarter(x1 + 2, baseY + 1, z2 - 1, 'bookshelf');
    }
    const depth = Math.ceil((z2 - z1) / 2) + 1;
    for (let layer = 0; layer <= depth; layer++) {
      const rz1 = z1 - 1 + layer; const rz2 = z2 + 1 - layer;
      if (rz1 > rz2) break;
      for (let x = x1 - 1; x <= x2 + 1; x++) {
        this._setStarter(x, baseY + 4 + layer, rz1, roofType);
        this._setStarter(x, baseY + 4 + layer, rz2, roofType);
      }
      if (rz1 + 1 <= rz2 - 1) {
        for (let z = rz1 + 1; z <= rz2 - 1; z++) {
          this._setStarter(x1, baseY + 4 + layer, z, wallType);
          this._setStarter(x2, baseY + 4 + layer, z, wallType);
        }
      }
    }
  }

  _buildStarterVillageOverlay() {
    // Exact original village roads, bridge, square, fountain, houses, streetlamps & groves
    for (let x = -12; x <= 18; x++) {
      for (let dz = -1; dz <= 1; dz++) {
        const z = 1 + dz;
        const rDist = Math.abs(x - this._riverCenterX(z));
        if (rDist < 2.8) {
          this._setStarter(x, 2, z, 'planks');
          if (dz === -1 || dz === 1) this._setStarter(x, 3, z, 'log');
        } else {
          const gy = this._baseHeight(x, z);
          if (gy <= 3) this._setStarter(x, gy, z, dz === 0 ? 'cobble' : 'path');
        }
      }
    }
    for (let z = -9; z <= 10; z++) { this._setStarter(-1, 2, z, 'path'); this._setStarter(0, 2, z, 'cobble'); }
    for (let x = 1; x <= 5; x++) for (let z = 3; z <= 7; z++) this._setStarter(x, 2, z, 'cobble');
    this._setStarter(3, 3, 5, 'water');
    this._setStarter(2, 3, 5, 'cobble'); this._setStarter(4, 3, 5, 'cobble');
    this._setStarter(3, 3, 4, 'cobble'); this._setStarter(3, 3, 6, 'cobble');

    this._starterHouse({ x1: -9, z1: -7, x2: -3, z2: -2, baseY: 2, wallType: 'planks', roofType: 'roof', doorSide: 'south', hasBooks: false });
    this._starterHouse({ x1: -9, z1: 4, x2: -3, z2: 9, baseY: 2, wallType: 'brick', roofType: 'roof', doorSide: 'north', hasBooks: true });

    for (const [lx, lz] of [[0, -1], [5, 2], [-2, 3], [6, 7]]) {
      this._setStarter(lx, 3, lz, 'cobble'); this._setStarter(lx, 4, lz, 'log');
      this._setStarter(lx, 5, lz, 'log'); this._setStarter(lx, 6, lz, 'lantern');
      const pt = new THREE.PointLight(0xffb85c, 0.85, 11, 1.8);
      pt.position.set(lx, 6.4, lz);
      this.scene.add(pt);
      this.lanternLights.push(pt);
    }

    for (let i = 0; i < 42; i++) {
      const tx = Math.floor(hash2(i, 1, 201) * 66) - 33;
      const tz = Math.floor(hash2(i, 2, 207) * 66) - 33;
      if (tx >= -12 && tx <= 8 && tz >= -10 && tz <= 12) continue;
      if (Math.abs(tx - this._riverCenterX(tz)) < 4.2 || Math.abs(tz - 1) < 4) continue;
      const gy = this._baseHeight(tx, tz);
      if (gy < 2 || gy > 6) continue;
      this._starterTree(tx, tz, gy, 3 + (i % 3));
    }

    // Group starter voxels by chunk for O(1) lookup when streaming chunks!
    this.starterByChunk = new Map();
    for (const [k, type] of this.starterVoxels.entries()) {
      const [xs, , zs] = k.split(',');
      const ck = chunkKey(chunkOf(Number(xs)), chunkOf(Number(zs)));
      if (!this.starterByChunk.has(ck)) this.starterByChunk.set(ck, []);
      this.starterByChunk.get(ck).push([k, type]);
    }
  }

  // --- Chunk Streaming Engine ---
  _loadChunk(cx, cz) {
    const ck = chunkKey(cx, cz);
    if (this.chunks.has(ck)) return;
    const x0 = cx * CHUNK_SIZE;
    const z0 = cz * CHUNK_SIZE;
    const group = new THREE.Group();
    this.worldGroup.add(group);
    const keys = [];
    const flowers = [];

    // 1. Base procedural terrain inside [x0..x0+15, z0..z0+15]
    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        const x = x0 + lx; const z = z0 + lz;
        const h = this._baseHeight(x, z);
        const rDist = Math.abs(x - this._riverCenterX(z));
        for (let y = 0; y <= h; y++) {
          let t;
          if (y === h) {
            if (rDist < 3.4) t = 'sand';
            else if (h >= 12) t = 'snow';
            else if (h >= 7) t = 'stone';
            else t = 'grass';
          } else if (y >= h - 2) {
            t = rDist < 3.0 ? 'sand' : 'dirt';
          } else {
            t = 'stone';
          }
          const k = key3(x, y, z);
          this.voxels.set(k, t);
          keys.push(k);
        }
        if (rDist < 2.3) {
          const k = key3(x, WATER_LEVEL, z);
          this.voxels.set(k, 'water');
          keys.push(k);
        }
        // Subtle procedural wildflowers outside village center
        if (h >= 2 && h <= 6 && rDist >= 3.6 && hash2(x, z, 313) > 0.985) {
          flowers.push([x, h, z, hash2(x, z, 317) > 0.5 ? 'red' : 'yellow']);
        }
      }
    }

    // 2. Infinite outer procedural trees (kept cleanly inside chunk margin [2..13] so canopies never clip!)
    const isCoreChunk = (x0 >= CORE_MIN - 15 && x0 <= CORE_MAX && z0 >= CORE_MIN - 15 && z0 <= CORE_MAX);
    if (!isCoreChunk || Math.abs(cx) >= 2 || Math.abs(cz) >= 2) {
      const treesInChunk = hash2(cx, cz, 401) > 0.35 ? 1 + (hash2(cx, cz, 403) > 0.72 ? 1 : 0) : 0;
      for (let t = 0; t < treesInChunk; t++) {
        const tx = x0 + 3 + Math.floor(hash2(cx * 7 + t, cz, 409) * 10);
        const tz = z0 + 3 + Math.floor(hash2(cx, cz * 7 + t, 419) * 10);
        if (tx >= CORE_MIN && tx <= CORE_MAX && tz >= CORE_MIN && tz <= CORE_MAX) continue;
        if (Math.abs(tx - this._riverCenterX(tz)) < 4.5) continue;
        const gy = this._baseHeight(tx, tz);
        if (gy < 2 || gy > 6) continue;
        const tall = 3 + (Math.abs(tx + tz) % 3);
        const setT = (vx, vy, vz, vt) => {
          const k = key3(vx, vy, vz);
          if (!this.voxels.has(k)) keys.push(k);
          this.voxels.set(k, vt);
        };
        for (let i = 1; i <= tall; i++) setT(tx, gy + i, tz, 'log');
        for (let dx = -2; dx <= 2; dx++) {
          for (let dz = -2; dz <= 2; dz++) {
            for (let dy = 0; dy <= 1; dy++) {
              if (Math.abs(dx) === 2 && Math.abs(dz) === 2 && dy === 1) continue;
              const k = key3(tx + dx, gy + tall - 1 + dy, tz + dz);
              if (!this.voxels.has(k)) setT(tx + dx, gy + tall - 1 + dy, tz + dz, 'leaves');
            }
          }
        }
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            if (Math.abs(dx) === 1 && Math.abs(dz) === 1) continue;
            setT(tx + dx, gy + tall + 1, tz + dz, 'leaves');
          }
        }
        setT(tx, gy + tall + 2, tz, 'leaves');
      }
    }

    // 3. Apply starter village overlay for origin chunks
    const sList = this.starterByChunk.get(ck);
    if (sList) {
      for (const [k, type] of sList) {
        if (type === null) this.voxels.delete(k);
        else { if (!this.voxels.has(k)) keys.push(k); this.voxels.set(k, type); }
      }
    }

    // 4. Apply persistent player/AI edits for this chunk!
    const eSet = this.editsByChunk.get(ck);
    if (eSet) {
      for (const k of eSet) {
        const type = this.edits.get(k);
        if (type === null || type === undefined) this.voxels.delete(k);
        else { if (!this.voxels.has(k)) keys.push(k); this.voxels.set(k, type); }
      }
    }

    const lanternGroup = new THREE.Group();
    const flowerGroup = new THREE.Group();
    group.add(lanternGroup, flowerGroup);

    const chunk = { cx, cz, group, meshes: new Map(), lanternGroup, flowerGroup, flowers, keys: Array.from(new Set(keys)), dirty: true };
    this.chunks.set(ck, chunk);
    this._markChunkAndNeighborsDirty(cx, cz);
  }

  _unloadChunk(ck) {
    const chunk = this.chunks.get(ck);
    if (!chunk) return;
    for (const m of chunk.meshes.values()) m.dispose();
    chunk.meshes.clear();
    this.worldGroup.remove(chunk.group);
    for (const k of chunk.keys) this.voxels.delete(k);
    this.chunks.delete(ck);
  }

  _markChunkAndNeighborsDirty(cx, cz) {
    for (const [dx, dz] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]) {
      const ch = this.chunks.get(chunkKey(cx + dx, cz + dz));
      if (ch) ch.dirty = true;
    }
  }

  _isOpaque(type) {
    if (!type) return false;
    const def = BLOCK_DEFS[type];
    return Boolean(def && def.solid && !def.transparent);
  }

  _isExposed(x, y, z, type) {
    if (type === 'water' || type === 'leaves' || type === 'glass' || type === 'lantern') return true;
    for (const [dx, dy, dz] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]) {
      if (!this._isOpaque(this.voxels.get(key3(x + dx, y + dy, z + dz)))) return true;
    }
    return false;
  }

  _rebuildChunkMesh(chunk) {
    for (const m of chunk.meshes.values()) { chunk.group.remove(m); m.dispose(); }
    chunk.meshes.clear();
    while (chunk.lanternGroup.children.length) chunk.lanternGroup.remove(chunk.lanternGroup.children[0]);
    while (chunk.flowerGroup.children.length) chunk.flowerGroup.remove(chunk.flowerGroup.children[0]);

    const buckets = new Map();
    for (const k of chunk.keys) {
      const type = this.voxels.get(k);
      if (!type || !this.materials[type]) continue;
      const [xs, ys, zs] = k.split(',');
      const x = Number(xs); const y = Number(ys); const z = Number(zs);
      if (!this._isExposed(x, y, z, type)) continue;
      if (!buckets.has(type)) buckets.set(type, []);
      buckets.get(type).push([x, y, z]);
    }

    const dummy = new THREE.Object3D();
    for (const [type, list] of buckets.entries()) {
      if (type === 'lantern') {
        const hitMesh = new THREE.InstancedMesh(this.lanternGeos.hit, new THREE.MeshBasicMaterial({ visible: false }), list.length);
        hitMesh.userData.blockType = type; hitMesh.userData.coords = list;
        list.forEach(([x, y, z], i) => {
          dummy.position.set(x, y - 0.14, z); dummy.updateMatrix(); hitMesh.setMatrixAt(i, dummy.matrix);
          const l = new THREE.Group(); l.position.set(x, y - 0.5, z);
          const base = new THREE.Mesh(this.lanternGeos.base, this.lanternIronMat); base.position.y = 0.045;
          const core = new THREE.Mesh(this.lanternGeos.core, this.lanternCoreMat); core.position.y = 0.3;
          const cap = new THREE.Mesh(this.lanternGeos.cap, this.lanternIronMat); cap.position.y = 0.54;
          const top = new THREE.Mesh(this.lanternGeos.top, this.lanternIronMat); top.position.y = 0.62;
          const ring = new THREE.Mesh(this.lanternGeos.ring, this.lanternIronMat); ring.position.y = 0.72;
          l.add(base, core, cap, top, ring);
          for (const sx of [-0.17, 0.17]) for (const sz of [-0.17, 0.17]) {
            const st = new THREE.Mesh(this.lanternGeos.strut, this.lanternIronMat); st.position.set(sx, 0.3, sz); l.add(st);
          }
          chunk.lanternGroup.add(l);
        });
        hitMesh.instanceMatrix.needsUpdate = true;
        chunk.group.add(hitMesh); chunk.meshes.set(type, hitMesh);
        continue;
      }
      const mesh = new THREE.InstancedMesh(type === 'water' ? this.waterGeo : this.blockGeo, this.materials[type], list.length);
      mesh.castShadow = type !== 'water' && type !== 'glass';
      mesh.receiveShadow = type !== 'water';
      mesh.userData.blockType = type; mesh.userData.coords = list;
      list.forEach(([x, y, z], i) => {
        dummy.position.set(x, type === 'water' ? y - 0.08 : y, z); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      chunk.group.add(mesh); chunk.meshes.set(type, mesh);
    }

    for (const [fx, fy, fz, col] of chunk.flowers) {
      if (this.voxels.get(key3(fx, fy, fz)) !== 'grass' || this.voxels.has(key3(fx, fy + 1, fz))) continue;
      const f = new THREE.Group();
      const s = new THREE.Mesh(this.flowerGeos.stem, this.flowerMats.stem); s.position.y = 0.17;
      const b = new THREE.Mesh(this.flowerGeos.bud, this.flowerMats[col]); b.position.y = 0.38;
      f.add(s, b); f.position.set(fx, fy + 0.5, fz);
      chunk.flowerGroup.add(f);
    }
    chunk.dirty = false;
  }

  _updateChunks(loadAllNow = false) {
    const pcx = chunkOf(Math.floor(this.human.pos.x));
    const pcz = chunkOf(Math.floor(this.human.pos.z));
    // Unload far chunks first (keeps GPU memory bounded forever!)
    for (const [ck, ch] of Array.from(this.chunks.entries())) {
      if (Math.max(Math.abs(ch.cx - pcx), Math.abs(ch.cz - pcz)) > RENDER_RADIUS + 1) this._unloadChunk(ck);
    }
    // Load missing chunks within render radius (budget 2/frame for zero hitching!)
    let loaded = 0;
    const needed = [];
    for (let dx = -RENDER_RADIUS; dx <= RENDER_RADIUS; dx++) {
      for (let dz = -RENDER_RADIUS; dz <= RENDER_RADIUS; dz++) {
        const cx = pcx + dx; const cz = pcz + dz;
        if (!this.chunks.has(chunkKey(cx, cz))) needed.push([cx, cz, dx * dx + dz * dz]);
      }
    }
    needed.sort((a, b) => a[2] - b[2]);
    for (const [cx, cz] of needed) {
      this._loadChunk(cx, cz);
      loaded++;
      if (!loadAllNow && loaded >= 2) break;
    }
    // Rebuild dirty chunk meshes (budget 3/frame during streaming, all on initial boot)
    let rebuilt = 0;
    for (const ch of this.chunks.values()) {
      if (!ch.dirty) continue;
      this._rebuildChunkMesh(ch);
      rebuilt++;
      if (!loadAllNow && rebuilt >= 4) break;
    }
  }

  // --- Voxel API (Infinite coordinates!) ---
  getBlock(x, y, z) {
    const rx = Math.round(x); const ry = Math.round(y); const rz = Math.round(z);
    const k = key3(rx, ry, rz);
    if (this.chunks.has(chunkKey(chunkOf(rx), chunkOf(rz)))) return this.voxels.get(k) || null;
    if (this.edits.has(k)) return this.edits.get(k);
    if (this.starterVoxels.has(k)) return this.starterVoxels.get(k);
    const h = this._baseHeight(rx, rz);
    if (ry <= h) return ry === h ? (Math.abs(rx - this._riverCenterX(rz)) < 3.4 ? 'sand' : 'grass') : 'stone';
    return null;
  }

  isSolidAt(x, y, z) {
    const t = this.getBlock(x, y, z);
    return Boolean(t && BLOCK_DEFS[t]?.solid);
  }

  getTerrainHeight(x, z) {
    const rx = Math.round(x); const rz = Math.round(z);
    if (this.chunks.has(chunkKey(chunkOf(rx), chunkOf(rz)))) {
      for (let y = MAX_HEIGHT; y >= 0; y--) if (this.isSolidAt(rx, y, rz)) return y;
      return 0;
    }
    return this._baseHeight(rx, rz);
  }

  getWalkableY(x, z, currentFootY = MAX_HEIGHT) {
    const rx = Math.round(x); const rz = Math.round(z);
    for (let y = Math.min(MAX_HEIGHT, Math.floor(currentFootY + 1.05)); y >= 0; y--) {
      if (this.isSolidAt(rx, y, rz)) return y + 0.5;
    }
    return 0.5;
  }

  setBlock(x, y, z, type, { record = true, fx = true } = {}) {
    const rx = Math.round(x); const ry = Math.round(y); const rz = Math.round(z);
    if (ry < 0 || ry > MAX_HEIGHT) return false;
    const k = key3(rx, ry, rz);
    const cx = chunkOf(rx); const cz = chunkOf(rz);
    const ck = chunkKey(cx, cz);
    const prev = this.getBlock(rx, ry, rz);
    const finalType = (type === null || type === undefined) ? null : (this.materials[type] ? type : 'cobble');
    // Skip redundant null-over-air writes to keep saves ultra-compact!
    if (finalType === prev) return false;

    if (record) {
      this.edits.set(k, finalType);
      if (!this.editsByChunk.has(ck)) this.editsByChunk.set(ck, new Set());
      this.editsByChunk.get(ck).add(k);
    }

    const ch = this.chunks.get(ck);
    if (ch) {
      if (finalType === null) {
        this.voxels.delete(k);
        if (fx && prev) this._spawnDebris(rx, ry, rz, BLOCK_DEFS[prev]?.icon || '#94a3b8', 9);
      } else {
        if (!this.voxels.has(k)) ch.keys.push(k);
        this.voxels.set(k, finalType);
        if (fx) this._spawnDebris(rx, ry, rz, BLOCK_DEFS[finalType]?.icon || '#cbd5e1', 5);
      }
      ch.dirty = true;
      const lx = ((rx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
      const lz = ((rz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
      if (lx === 0 && this.chunks.has(chunkKey(cx - 1, cz))) this.chunks.get(chunkKey(cx - 1, cz)).dirty = true;
      if (lx === 15 && this.chunks.has(chunkKey(cx + 1, cz))) this.chunks.get(chunkKey(cx + 1, cz)).dirty = true;
      if (lz === 0 && this.chunks.has(chunkKey(cx, cz - 1))) this.chunks.get(chunkKey(cx, cz - 1)).dirty = true;
      if (lz === 15 && this.chunks.has(chunkKey(cx, cz + 1))) this.chunks.get(chunkKey(cx, cz + 1)).dirty = true;
    }
    return true;
  }

  _spawnDebris(x, y, z, color, count = 8) {
    const geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x + (Math.random() - 0.5) * 0.5, y + (Math.random() - 0.5) * 0.5, z + (Math.random() - 0.5) * 0.5);
      this.scene.add(m);
      this.particles.push({ mesh: m, vel: new THREE.Vector3((Math.random() - 0.5) * 4.5, 2 + Math.random() * 3.5, (Math.random() - 0.5) * 4.5), life: 0.45 + Math.random() * 0.3 });
    }
  }

  // --- Articulated Voxel Characters & Multi-Agent Management ---
  _createVoxelPerson({ shirt, pants, skin, hair, eyeCol, accessory }) {
    const g = new THREE.Group();
    const legGeo = new THREE.BoxGeometry(0.24, 0.62, 0.24);
    const armGeo = new THREE.BoxGeometry(0.2, 0.62, 0.2);
    const legMat = new THREE.MeshStandardMaterial({ color: pants, roughness: 0.88 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.85 });
    const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.78 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hair, roughness: 0.9 });

    const leftLeg = new THREE.Mesh(legGeo, legMat); leftLeg.position.set(-0.13, 0.31, 0); leftLeg.castShadow = true;
    const rightLeg = new THREE.Mesh(legGeo, legMat); rightLeg.position.set(0.13, 0.31, 0); rightLeg.castShadow = true;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.66, 0.28), shirtMat); torso.position.y = 0.95; torso.castShadow = true;
    const leftArm = new THREE.Mesh(armGeo, shirtMat); leftArm.position.set(-0.37, 0.96, 0); leftArm.castShadow = true;
    const rightArm = new THREE.Mesh(armGeo, shirtMat); rightArm.position.set(0.37, 0.96, 0); rightArm.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), skinMat); head.position.y = 1.54; head.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.18, 0.52), hairMat); cap.position.y = 1.74; cap.castShadow = true;
    const eyeMat = new THREE.MeshBasicMaterial({ color: eyeCol });
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.02), eyeMat); eyeL.position.set(-0.11, 1.53, 0.245);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.02), eyeMat); eyeR.position.set(0.11, 1.53, 0.245);
    g.add(leftLeg, rightLeg, torso, leftArm, rightArm, head, cap, eyeL, eyeR);

    if (accessory === 'scarf') {
      const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.33), new THREE.MeshStandardMaterial({ color: 0xf4b942 }));
      scarf.position.y = 1.25; g.add(scarf);
    } else if (accessory === 'handsome') {
      const tee = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.64, 0.3), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 })); tee.position.set(0, 0.95, 0.01);
      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.1, 0.34), new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.8 })); collar.position.set(0, 1.24, 0);
      const chain = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.03), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 })); chain.position.set(0, 1.15, 0.165);
      const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.38, 0.16), hairMat); hairBack.position.set(0, 1.56, -0.22);
      const bangL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.12), hairMat); bangL.position.set(-0.14, 1.66, 0.23); bangL.rotation.z = -0.18;
      const bangR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.12), hairMat); bangR.position.set(0.16, 1.68, 0.23); bangR.rotation.z = 0.22;
      const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.42), hairMat); hairTop.position.set(-0.02, 1.84, 0.02);
      const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const gL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.022), glintMat); gL.position.set(-0.13, 1.555, 0.248);
      const gR = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.022), glintMat); gR.position.set(0.09, 1.555, 0.248);
      const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65 });
      const soleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
      for (const sx of [-0.13, 0.13]) {
        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.255, 0.12, 0.3), shoeMat); shoe.position.set(sx, 0.08, 0.03);
        const sole = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.31), soleMat); sole.position.set(sx, 0.02, 0.03);
        g.add(shoe, sole);
      }
      g.add(tee, collar, chain, hairBack, bangL, bangR, hairTop, gL, gR);
    }
    return { group: g, parts: { leftLeg, rightLeg, leftArm, rightArm, head, eyeL, eyeR } };
  }

  _makeAgentObj({ id, name, badge_color = '#38bdf8', appearance = {}, x = 0, z = 2 }) {
    return {
      id, name: name || id, badgeColor: badge_color,
      appearance: {
        shirt: appearance.shirt ?? 0x1e2430, pants: appearance.pants ?? 0x2d3748,
        skin: appearance.skin ?? 0xf3c6a0, hair: appearance.hair ?? 0x1d1a1a,
        eyeCol: appearance.eyeCol ?? 0x1c1917, accessory: appearance.accessory ?? 'handsome',
      },
      pos: new THREE.Vector3(x, 2.5, z), velY: 0, yaw: 0.7, onGround: true,
      walkPhase: 0, swingTimer: 0, target: null, speed: 3.8, following: false,
      activity: 'strolling', wanderCooldown: 2.5 + Math.random() * 4,
      buildQueue: [], buildCooldown: 0, stuckTimer: 0, lastCheckPos: null, waveTimer: 0,
      group: null, parts: {}, bubbleTimer: 0, bubbleEl: null, tagEl: null,
    };
  }

  _buildAgentVisuals(agent) {
    if (agent.group) this.scene.remove(agent.group);
    const np = this._createVoxelPerson(agent.appearance);
    agent.group = np.group; agent.parts = np.parts;
    agent.pos.y = this.getWalkableY(agent.pos.x, agent.pos.z, MAX_HEIGHT);
    agent.group.position.copy(agent.pos); agent.group.rotation.y = agent.yaw;
    this.scene.add(agent.group);
    if (!agent.tagEl) {
      agent.tagEl = document.createElement('div'); agent.tagEl.className = 'avatar-tag';
      this.overlayEl.appendChild(agent.tagEl);
    }
    agent.tagEl.textContent = agent.name;
    agent.tagEl.style.borderColor = agent.badgeColor;
    agent.tagEl.style.boxShadow = `0 0 8px ${agent.badgeColor}44`;
    if (!agent.bubbleEl) {
      agent.bubbleEl = document.createElement('div'); agent.bubbleEl.className = 'speech-bubble ai-bubble hidden';
      agent.bubbleEl.style.borderBottom = `2px solid ${agent.badgeColor}`;
      this.overlayEl.appendChild(agent.bubbleEl);
    }
  }

  addOrUpdateAgent(info = {}) {
    const id = String(info.id || 'nova').toLowerCase();
    let agent = this.agents.get(id);
    if (!agent) {
      agent = this._makeAgentObj({ id, name: info.name || id, badge_color: info.badge_color || '#10b981', appearance: info.appearance || {}, x: info.x ?? (this.human.pos.x + 2.2), z: info.z ?? (this.human.pos.z + 1.2) });
      this.agents.set(id, agent); this._buildAgentVisuals(agent);
    } else {
      if (info.name) { agent.name = info.name; if (agent.tagEl) agent.tagEl.textContent = info.name; }
      if (info.badge_color) { agent.badgeColor = info.badge_color; if (agent.tagEl) agent.tagEl.style.borderColor = info.badge_color; if (agent.bubbleEl) agent.bubbleEl.style.borderBottom = `2px solid ${info.badge_color}`; }
      if (info.appearance && typeof info.appearance === 'object') { Object.assign(agent.appearance, info.appearance); this._buildAgentVisuals(agent); }
    }
    return agent;
  }

  removeAgent(id) {
    if (id === 'nova') return false;
    const a = this.agents.get(id); if (!a) return false;
    if (a.group) this.scene.remove(a.group); if (a.tagEl) a.tagEl.remove(); if (a.bubbleEl) a.bubbleEl.remove();
    this.agents.delete(id); return true;
  }
  getAgent(id = 'nova') { return this.agents.get(id) || this.agents.get('nova'); }
  getAgentList() {
    return Array.from(this.agents.values()).map((a) => ({
      id: a.id, name: a.name, badge_color: a.badgeColor,
      x: Number(a.pos.x.toFixed(1)), y: Number(a.pos.y.toFixed(1)), z: Number(a.pos.z.toFixed(1)),
      activity: a.activity, following: a.following, build_queue: a.buildQueue.length,
    }));
  }

  _buildAvatars() {
    const hp = this._createVoxelPerson({ shirt: 0xd96643, pants: 0x334155, skin: 0xf2c29b, hair: 0x2f2520, eyeCol: 0x1e293b, accessory: 'scarf' });
    this.human.group = hp.group; this.human.parts = hp.parts;
    this.human.pos.set(3.2, this.getWalkableY(3.2, 4.2, MAX_HEIGHT), 4.2);
    this.human.group.position.copy(this.human.pos);
    this.scene.add(this.human.group);
    for (const a of this.agents.values()) this._buildAgentVisuals(a);
  }
  aiSetAppearance(opts = {}, agentId = 'nova') {
    const a = this.getAgent(agentId); if (!a) return;
    Object.assign(a.appearance, opts); this._buildAgentVisuals(a);
  }

  _buildTargetWireframe() {
    this.targetBox = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02)),
      new THREE.LineBasicMaterial({ color: 0x111827, transparent: true, opacity: 0.78 })
    );
    this.targetBox.visible = false; this.scene.add(this.targetBox);
  }
  _buildOverlays() {
    this.human.bubbleEl = document.createElement('div');
    this.human.bubbleEl.className = 'speech-bubble human-bubble hidden';
    this.overlayEl.appendChild(this.human.bubbleEl);
  }
  setNames({ aiName, humanName }) {
    if (aiName) { this.aiName = aiName; const n = this.agents.get('nova'); if (n) { n.name = aiName; if (n.tagEl) n.tagEl.textContent = aiName; } }
    if (humanName) this.humanName = humanName;
  }

  // --- Input & Controls (H toggle + Pointer Lock FPS + Left Break / Right Place) ---
  _isTyping() {
    const el = document.activeElement;
    return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
  }
  _bindEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
    window.addEventListener('keydown', (e) => {
      if (this._isTyping()) return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (k === 'h' && !e.repeat) {
        const next = this.cameraMode === 'thirdperson' ? 'firstperson' : 'thirdperson';
        this.setCameraMode(next); this.onEvent('camera_mode', next);
      } else if (k === ' ' && this.human.onGround) {
        this.human.velY = 8.4; this.human.onGround = false; this.sound?.jump();
      } else if (k >= '1' && k <= '9' && !e.repeat) {
        this.selectedHotbarIndex = Number(k) - 1; this.onEvent('hotbar', this.selectedHotbarIndex);
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('wheel', (e) => {
      if (this.cameraMode === 'thirdperson' && !e.ctrlKey) this.camDist = clamp(this.camDist + Math.sign(e.deltaY) * 1.1, 3.8, 22);
    }, { passive: true });
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.cameraMode === 'firstperson' && !this.pointerLocked && !this._isTyping()) { this.requestPointerLock(); return; }
      this.dragging = true; this.dragMoved = 0; this.lastMouse = { x: e.clientX, y: e.clientY };
    });
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      this.onEvent('pointer_lock', this.pointerLocked);
    });
    window.addEventListener('pointermove', (e) => {
      if (this.cameraMode === 'firstperson') {
        this.pointer.set(0, 0);
        if (this.pointerLocked && !this._isTyping()) {
          this.camYaw -= (e.movementX || 0) * 0.0024;
          this.camPitch = clamp(this.camPitch + (e.movementY || 0) * 0.0024, -1.35, 1.35);
          this.human.yaw = this.camYaw + Math.PI; return;
        }
      } else {
        const rect = this.canvas.getBoundingClientRect();
        this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      }
      if (!this.dragging) return;
      const dx = e.clientX - this.lastMouse.x; const dy = e.clientY - this.lastMouse.y;
      this.lastMouse = { x: e.clientX, y: e.clientY }; this.dragMoved += Math.hypot(dx, dy);
      if (this.dragMoved > 3) {
        this.camYaw -= dx * 0.0065;
        this.camPitch = clamp(this.camPitch + dy * 0.0055, this.cameraMode === 'firstperson' ? -1.35 : 0.05, 1.35);
        if (this.cameraMode === 'firstperson') this.human.yaw = this.camYaw + Math.PI;
      }
    });
    window.addEventListener('pointerup', (e) => {
      if (this.cameraMode === 'firstperson' && this.pointerLocked && e.target === this.canvas) { this._handleWorldClick(e.button); return; }
      if (!this.dragging) return; this.dragging = false;
      if (this.dragMoved < 6 && e.target === this.canvas) this._handleWorldClick(e.button);
    });
  }

  _handleWorldClick(button) {
    if (!this.hoverHit) return;
    if (button === 0) {
      const { x, y, z } = this.hoverHit.block; if (y <= 0) return;
      this.setBlock(x, y, z, null); this.human.swingTimer = 0.28; this.sound?.popRemove();
    } else if (button === 2) {
      const { x, y, z } = this.hoverHit.place;
      if (Math.abs(x - this.human.pos.x) < 0.72 && Math.abs(z - this.human.pos.z) < 0.72 && y >= Math.floor(this.human.pos.y) && y <= Math.floor(this.human.pos.y + 1.6)) return;
      this.setBlock(x, y, z, HOTBAR_BLOCKS[this.selectedHotbarIndex]?.id || 'planks');
      this.human.swingTimer = 0.28; this.sound?.popPlace();
    }
  }

  _updateRaycast() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const meshes = [];
    for (const ch of this.chunks.values()) {
      for (const m of ch.meshes.values()) if (m.userData.blockType !== 'water') meshes.push(m);
    }
    const maxReach = this.cameraMode === 'firstperson' ? 8.5 : 26;
    const hit = this.raycaster.intersectObjects(meshes, false).find((h) => h.distance <= maxReach && h.instanceId !== undefined);
    if (!hit) { this.hoverHit = null; this.targetBox.visible = false; return; }
    const coords = hit.object.userData.coords[hit.instanceId];
    if (!coords) { this.hoverHit = null; this.targetBox.visible = false; return; }
    const [bx, by, bz] = coords;
    const n = hit.face ? hit.face.normal : new THREE.Vector3(0, 1, 0);
    this.hoverHit = { block: { x: bx, y: by, z: bz }, place: { x: bx + Math.round(n.x), y: by + Math.round(n.y), z: bz + Math.round(n.z) } };
    this.targetBox.visible = true; this.targetBox.position.set(bx, by, bz);
  }

  requestPointerLock() {
    try { if (this.canvas.requestPointerLock) { const r = this.canvas.requestPointerLock(); if (r?.catch) r.catch(() => {}); } } catch {}
  }
  exitPointerLock() { try { if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock(); } catch {} }
  setCameraMode(mode) {
    this.cameraMode = mode;
    if (mode === 'firstperson') { this.camPitch = clamp(this.camPitch, -1.25, 1.25); this.pointer.set(0, 0); this.requestPointerLock(); }
    else { this.exitPointerLock(); this.camPitch = clamp(this.camPitch, 0.08, 1.15); }
  }

  // --- Day / Night ---
  applyTimeOfDay(hour) {
    this.timeOfDay = ((hour % 24) + 24) % 24;
    const h = this.timeOfDay;
    const sunAngle = ((h - 6) / 12) * Math.PI;
    const elev = Math.sin(sunAngle);
    this._sunDir = new THREE.Vector3(Math.cos(sunAngle) * 55, Math.max(8, elev * 68), 24);
    this._sunOrbOff = new THREE.Vector3(Math.cos(sunAngle) * 145, elev * 120, -60);
    this._moonOrbOff = new THREE.Vector3(-Math.cos(sunAngle) * 145, -elev * 120, 60);

    let top, mid, bot, fog, sCol, sInt, hInt, starOp, lamp;
    if (h >= 7.2 && h < 16.5) {
      top = 0x4592e4; mid = 0x8dc6f8; bot = 0xdcedfe; fog = 0xc6e2fb; sCol = 0xfff5db; sInt = 1.9; hInt = 0.96; starOp = 0; lamp = 0.15;
    } else if ((h >= 5.2 && h < 7.2) || (h >= 16.5 && h < 19.3)) {
      const t = h >= 16.5 ? (h - 16.5) / 2.8 : 1 - (h - 5.2) / 2.0;
      top = lerpColor(0x4c7bc4, 0x262958, t); mid = lerpColor(0xe9a37e, 0x995870, t); bot = lerpColor(0xffd7a3, 0xed8f6c, t);
      fog = lerpColor(0xefd1b7, 0x79546a, t); sCol = 0xffb36c; sInt = lerp(1.75, 0.55, t); hInt = lerp(0.85, 0.42, t);
      starOp = clamp((t - 0.55) * 1.6, 0, 0.7); lamp = clamp(0.4 + t * 1.1, 0.4, 1.5);
    } else {
      top = 0x0a1328; mid = 0x152548; bot = 0x243a68; fog = 0x192a50; sCol = 0x93c5fd; sInt = 0.52; hInt = 0.36; starOp = 0.95; lamp = 1.85;
    }
    this.skyMat.uniforms.topColor.value.set(top);
    this.skyMat.uniforms.midColor.value.set(mid);
    this.skyMat.uniforms.bottomColor.value.set(bot);
    this.scene.fog.color.set(fog);
    this.sunLight.color.set(sCol); this.sunLight.intensity = sInt; this.hemiLight.intensity = hInt;
    this.starMat.opacity = starOp;
    this.sunMesh.visible = elev > -0.15; this.moonMesh.visible = elev < 0.1;
    for (const pt of this.lanternLights) pt.intensity = lamp;
    if (this.lanternCoreMat) this.lanternCoreMat.emissiveIntensity = 0.8 + lamp * 0.9;
  }

  // --- Multi-Agent Embodied Actions ---
  aiSay(text, duration = 5.5, agentId = 'nova') {
    const a = this.getAgent(agentId); if (!a?.bubbleEl) return;
    a.bubbleEl.textContent = String(text); a.bubbleEl.classList.remove('hidden'); a.bubbleTimer = duration;
  }
  humanSay(text, duration = 4.5) { this.human.bubbleEl.textContent = String(text); this.human.bubbleEl.classList.remove('hidden'); this.human.bubbleTimer = duration; }
  aiWalkTo(x, z, speed = 3.8, agentId = 'nova') { const a = this.getAgent(agentId); if (!a) return; a.target = { x, z }; a.speed = clamp(speed, 1, 8.5); a.activity = 'walking'; }
  aiLookAt(x, z, agentId = 'nova') { const a = this.getAgent(agentId); if (a) a.yaw = Math.atan2(x - a.pos.x, z - a.pos.z); }
  aiLookAtHuman(agentId = 'nova') { this.aiLookAt(this.human.pos.x, this.human.pos.z, agentId); }
  aiJump(agentId = 'nova') { const a = this.getAgent(agentId); if (a && a.onGround) { a.velY = 8.4; a.onGround = false; } }
  aiWave(agentId = 'nova') { const a = this.getAgent(agentId); if (a) a.waveTimer = 2.0; }
  aiFollowHuman(flag, agentId = 'nova') { const a = this.getAgent(agentId); if (a) a.following = Boolean(flag); }
  aiQueueBlock(op, x, y, z, type = 'planks', agentId = 'nova') { const a = this.getAgent(agentId); if (a) a.buildQueue.push({ op, x: Math.round(x), y: Math.round(y), z: Math.round(z), type }); }
  aiQueueBox(x1, y1, z1, x2, y2, z2, type = 'planks', hollow = false, agentId = 'nova') {
    const ax = Math.min(x1, x2); const bx = Math.max(x1, x2); const ay = Math.min(y1, y2); const by = Math.max(y1, y2); const az = Math.min(z1, z2); const bz = Math.max(z1, z2);
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) for (let z = az; z <= bz; z++) {
      if (hollow && x > ax && x < bx && y > ay && y < by && z > az && z < bz) continue;
      this.aiQueueBlock('place', x, y, z, type, agentId);
    }
  }
  aiClearBuildQueue(agentId = 'nova') { const a = this.getAgent(agentId); if (a) { a.buildQueue = []; a.stuckTimer = 0; } }
  _execBuildJob(agent, job) {
    agent.buildQueue.shift(); agent.swingTimer = 0.22; this.aiLookAt(job.x, job.z, agent.id);
    if (job.op === 'break') { this.setBlock(job.x, job.y, job.z, null); this.sound?.popRemove(); }
    else { this.setBlock(job.x, job.y, job.z, job.type); this.sound?.popPlace(); }
    agent.buildCooldown = 0.1;
  }

  // --- 3D Lacquered Calligraphy Plaques / Signs ---
  placeSign(id, opts = {}) {
    const sid = String(id);
    this.removeSign(sid);
    const {
      text = '牌匾', subtitle = '', x = 0, y = 5, z = 0,
      width = 3.8, height = 1.35, yaw = 0,
      bg = '#171310', border = '#eab308', color = '#fde047',
    } = opts;

    const cw = 1024;
    const ch = Math.max(256, Math.round(cw * (height / width)));
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');

    // Deep lacquered wood background
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);
    // Double gilded frame border
    ctx.strokeStyle = border;
    ctx.lineWidth = 22;
    ctx.strokeRect(18, 18, cw - 36, ch - 36);
    ctx.lineWidth = 5;
    ctx.strokeRect(44, 44, cw - 88, ch - 88);
    // Corner ornaments
    for (const [ox, oy] of [[44, 44], [cw - 64, 44], [44, ch - 64], [cw - 64, ch - 64]]) {
      ctx.fillStyle = border;
      ctx.fillRect(ox, oy, 20, 20);
    }
    // Bold classical calligraphy text
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const mainSize = Math.round(ch * (subtitle ? 0.48 : 0.62));
    ctx.font = `bold ${mainSize}px "KaiTi", "STKaiti", "Songti SC", "SimSun", "Microsoft YaHei", serif`;
    ctx.shadowColor = 'rgba(250, 204, 21, 0.55)';
    ctx.shadowBlur = 18;
    ctx.fillText(String(text), cw / 2, subtitle ? ch * 0.44 : ch * 0.52);
    if (subtitle) {
      ctx.shadowBlur = 6;
      ctx.font = `600 ${Math.round(ch * 0.16)}px "Microsoft YaHei", sans-serif`;
      ctx.fillStyle = '#fef3c7';
      ctx.fillText(String(subtitle), cw / 2, ch * 0.78);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const faceMat = new THREE.MeshBasicMaterial({ map: tex });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.75, metalness: 0.15 });

    const group = new THREE.Group();
    const back = new THREE.Mesh(new THREE.BoxGeometry(width + 0.18, height + 0.18, 0.22), frameMat);
    const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(width, height), faceMat);
    frontFace.position.z = 0.115;
    const rearFace = new THREE.Mesh(new THREE.PlaneGeometry(width, height), faceMat);
    rearFace.position.z = -0.115;
    rearFace.rotation.y = Math.PI;
    group.add(back, frontFace, rearFace);
    group.position.set(x, y, z);
    group.rotation.y = yaw;
    this.signGroup.add(group);
    this.signs.set(sid, { group, meta: { id: sid, text, subtitle, x, y, z, width, height, yaw, bg, border, color } });
    return true;
  }

  removeSign(id) {
    const entry = this.signs.get(String(id));
    if (!entry) return false;
    this.signGroup.remove(entry.group);
    this.signs.delete(String(id));
    return true;
  }

  // --- Save / Load Compact Infinite World Deltas ---
  exportWorldState() {
    const edits = [];
    for (const [k, type] of this.edits.entries()) {
      const [xs, ys, zs] = k.split(','); edits.push([Number(xs), Number(ys), Number(zs), type]);
    }
    const agentsPos = {};
    for (const [id, a] of this.agents.entries()) agentsPos[id] = { x: a.pos.x, y: a.pos.y, z: a.pos.z };
    const signs = Array.from(this.signs.values()).map((s) => s.meta);
    return {
      timeOfDay: this.timeOfDay, edits, signs,
      village: this.living?.exportState() || null,
      human: { x: this.human.pos.x, y: this.human.pos.y, z: this.human.pos.z, yaw: this.human.yaw },
      ai: agentsPos.nova || { x: -0.2, y: 2.5, z: 1.8 },
      agents: agentsPos,
    };
  }

  importWorldState(state) {
    if (!state || typeof state !== 'object') return;
    if (typeof state.timeOfDay === 'number') this.applyTimeOfDay(state.timeOfDay);
    if (Array.isArray(state.edits)) {
      for (const [x, y, z, type] of state.edits) this.setBlock(x, y, z, type, { record: true, fx: false });
    }
    if (Array.isArray(state.signs)) {
      for (const s of state.signs) if (s && s.id) this.placeSign(s.id, s);
    }
    if (state.village && this.living) this.living.importState(state.village);
    if (state.human) {
      this.human.pos.set(state.human.x ?? 3.2, MAX_HEIGHT, state.human.z ?? 4.2);
      if (typeof state.human.yaw === 'number') this.human.yaw = state.human.yaw;
    }
    this._updateChunks(true); // Stream & render all chunks around saved player location immediately!
    if (state.human) this.human.pos.y = this.getWalkableY(this.human.pos.x, this.human.pos.z, MAX_HEIGHT);
    if (state.ai && this.agents.has('nova')) {
      const n = this.agents.get('nova');
      n.pos.set(state.ai.x ?? -0.2, this.getWalkableY(state.ai.x ?? -0.2, state.ai.z ?? 1.8, MAX_HEIGHT), state.ai.z ?? 1.8);
    }
    if (state.agents && typeof state.agents === 'object') {
      for (const [id, p] of Object.entries(state.agents)) {
        const a = this.agents.get(id);
        if (a && p) a.pos.set(p.x ?? 0, this.getWalkableY(p.x ?? 0, p.z ?? 2, MAX_HEIGHT), p.z ?? 2);
      }
    }
  }

  getTelemetry() {
    const agentsMap = {}; for (const a of this.getAgentList()) agentsMap[a.id] = a;
    return {
      human: { x: Number(this.human.pos.x.toFixed(1)), y: Number(this.human.pos.y.toFixed(1)), z: Number(this.human.pos.z.toFixed(1)) },
      ai: agentsMap.nova || { x: 0, y: 2.5, z: 0, activity: 'idle', following: false, build_queue: 0 },
      agents: agentsMap, agent_count: this.agents.size,
      loaded_chunks: this.chunks.size,
      edits_count: this.edits.size,
      resources: this.living?.resources || { food: 0, materials: 0, science: 0 },
      village: this.living?.getVillageStats() || null,
      time_of_day: Number(this.timeOfDay.toFixed(2)),
      places: { player_cabin: [-6, -4], nova_workshop: [-6, 6], village_square: [3, 5], river_bridge: [11, 1], xiaoshengxianzhuang: [26, -15] },
    };
  }

  // --- Frame Tick ---
  step(onTickHook) {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;
    if (this.autoCycleTime) this.applyTimeOfDay(this.timeOfDay + dt * 0.025);

    this._updateHuman(dt);
    this._updateAI(dt);
    if (this.living) this.living.update(dt, this.elapsed);
    this._updateChunks(false); // Seamless infinite chunk streaming around player!
    this._updateClouds(dt);
    this._updateParticles(dt);

    // Keep sky, sun shadows, bedrock floor & clouds centered on the player everywhere in the infinite world!
    const px = this.human.pos.x; const pz = this.human.pos.z;
    this.skyDome.position.set(px, 0, pz);
    this.stars.position.set(px, 0, pz);
    this.bedrockPlane.position.set(px, -0.51, pz);
    this.sunLight.target.position.set(px, 2, pz);
    if (this._sunDir) this.sunLight.position.set(px + this._sunDir.x, this._sunDir.y, pz + this._sunDir.z);
    if (this._sunOrbOff) this.sunMesh.position.set(px + this._sunOrbOff.x, this._sunOrbOff.y, pz + this._sunOrbOff.z);
    if (this._moonOrbOff) this.moonMesh.position.set(px + this._moonOrbOff.x, this._moonOrbOff.y, pz + this._moonOrbOff.z);
    this.sunMesh.lookAt(px, 2, pz); this.moonMesh.lookAt(px, 2, pz);

    if (onTickHook) onTickHook(dt, this.elapsed);
    this._updateCamera();
    this._updateRaycast();
    this.renderer.render(this.scene, this.camera);
    this._projectOverlays();
  }

  _canWalkTo(x, z, footY) {
    const r = 0.28;
    const chestY = Math.round(footY + 1.25); // y=4 when standing on y=2 (footY=2.5)
    const headY = Math.round(footY + 1.7);
    const footBlockY = Math.round(footY + 0.35);
    const stepHeadY = Math.round(footY + 1.35);
    for (const [cx, cz] of [[x - r, z - r], [x + r, z - r], [x - r, z + r], [x + r, z + r]]) {
      if (this.isSolidAt(cx, chestY, cz) || this.isSolidAt(cx, headY, cz)) return false;
      if (this.isSolidAt(cx, footBlockY, cz) && this.isSolidAt(cx, stepHeadY, cz)) return false;
    }
    return true;
  }

  _updateHuman(dt) {
    let mx = 0; let mz = 0;
    if (!this._isTyping()) {
      const fwd = (this.keys.has('w') || this.keys.has('arrowup')) ? 1 : 0;
      const bwd = (this.keys.has('s') || this.keys.has('arrowdown')) ? 1 : 0;
      const lft = (this.keys.has('a') || this.keys.has('arrowleft')) ? 1 : 0;
      const rgt = (this.keys.has('d') || this.keys.has('arrowright')) ? 1 : 0;
      if (fwd || bwd || lft || rgt) {
        mx = -Math.sin(this.camYaw) * (fwd - bwd) + Math.cos(this.camYaw) * (rgt - lft);
        mz = -Math.cos(this.camYaw) * (fwd - bwd) - Math.sin(this.camYaw) * (rgt - lft);
      }
    }
    const speed = this.keys.has('shift') ? 7.2 : 4.6;
    let moving = false;
    if (Math.hypot(mx, mz) > 0.01) {
      const len = Math.hypot(mx, mz); mx /= len; mz /= len;
      const curBlocked = !this._canWalkTo(this.human.pos.x, this.human.pos.z, this.human.pos.y);
      const nx = this.human.pos.x + mx * speed * dt; const nz = this.human.pos.z + mz * speed * dt;
      // If currently overlapping a block edge/railing corner, allow free movement to escape immediately!
      if (curBlocked || this._canWalkTo(nx, this.human.pos.z, this.human.pos.y)) this.human.pos.x = nx;
      if (curBlocked || this._canWalkTo(this.human.pos.x, nz, this.human.pos.y)) this.human.pos.z = nz;
      if (this.cameraMode === 'thirdperson') this.human.yaw = Math.atan2(mx, mz);
      moving = true;
    }
    const groundY = this.getWalkableY(this.human.pos.x, this.human.pos.z, this.human.pos.y);
    if (!this.human.onGround || this.human.pos.y > groundY + 0.08) {
      this.human.velY -= 22 * dt; this.human.pos.y += this.human.velY * dt;
      if (this.human.pos.y <= groundY) { this.human.pos.y = groundY; this.human.velY = 0; this.human.onGround = true; }
    } else {
      this.human.pos.y = lerp(this.human.pos.y, groundY, Math.min(1, dt * 16)); this.human.onGround = true;
    }
    const p = this.human.parts;
    if (moving) {
      this.human.walkPhase += dt * 11; const sw = Math.sin(this.human.walkPhase) * 0.58;
      p.leftLeg.rotation.x = -sw; p.rightLeg.rotation.x = sw; p.leftArm.rotation.x = sw;
      if (this.human.swingTimer <= 0) p.rightArm.rotation.x = -sw;
    } else {
      p.leftLeg.rotation.x *= 0.82; p.rightLeg.rotation.x *= 0.82; p.leftArm.rotation.x *= 0.82;
      if (this.human.swingTimer <= 0) p.rightArm.rotation.x *= 0.82;
    }
    if (this.human.swingTimer > 0) { this.human.swingTimer -= dt; p.rightArm.rotation.x = -1.1 - Math.sin(this.human.swingTimer * 24) * 0.7; }
    this.human.group.position.copy(this.human.pos); this.human.group.rotation.y = this.human.yaw;
    this.human.group.visible = this.cameraMode !== 'firstperson';
    if (this.human.bubbleTimer > 0) { this.human.bubbleTimer -= dt; if (this.human.bubbleTimer <= 0) this.human.bubbleEl.classList.add('hidden'); }
  }

  _updateAI(dt) { for (const a of this.agents.values()) this._updateSingleAgent(a, dt); }

  _updateSingleAgent(a, dt) {
    if (a.buildQueue.length > 0) {
      const job = a.buildQueue[0];
      if (Math.hypot(job.x - a.pos.x, job.z - a.pos.z) > 6.5) {
        a.target = { x: job.x + (a.pos.x > job.x ? 2.5 : -2.5), z: job.z + (a.pos.z > job.z ? 2.5 : -2.5) };
        a.activity = 'walking_to_build'; a.stuckTimer = (a.stuckTimer || 0) + dt;
        if (a.stuckTimer > 1.2) { a.target = null; a.stuckTimer = 0; this._execBuildJob(a, job); }
      } else {
        a.target = null; a.stuckTimer = 0; a.activity = 'building'; this.aiLookAt(job.x, job.z, a.id);
        a.buildCooldown -= dt; if (a.buildCooldown <= 0) this._execBuildJob(a, job);
      }
    } else if (a.following) {
      if (Math.hypot(this.human.pos.x - a.pos.x, this.human.pos.z - a.pos.z) > 3.2) {
        a.target = { x: this.human.pos.x, z: this.human.pos.z }; a.activity = 'following';
      } else { a.target = null; this.aiLookAtHuman(a.id); a.activity = 'beside_you'; }
    } else if (!a.target) {
      a.wanderCooldown -= dt;
      if (a.wanderCooldown <= 0) {
        a.wanderCooldown = 4.5 + Math.random() * 5.0;
        if (Math.random() < 0.65) {
          a.target = { x: a.pos.x + (Math.random() - 0.5) * 8, z: a.pos.z + (Math.random() - 0.5) * 8 };
          a.activity = 'strolling';
        } else a.activity = 'idle';
      }
    }

    let moving = false;
    if (a.target) {
      const dx = a.target.x - a.pos.x; const dz = a.target.z - a.pos.z;
      if (Math.hypot(dx, dz) > 0.35) {
        const baseAngle = Math.atan2(dx, dz); const step = a.speed * dt;
        const inPit = a.pos.y < 1.9;
        const urgentMove = a.following || a.activity === 'walking' || a.activity === 'walking_to_build';
        let moved = false;
        for (const off of [0, 0.65, -0.65, 1.3, -1.3, 1.95, -1.95]) {
          const ang = baseAngle + off;
          const nx = a.pos.x + Math.sin(ang) * step; const nz = a.pos.z + Math.cos(ang) * step;
          if (!this._canWalkTo(nx, nz, a.pos.y)) continue;
          const lookX = a.pos.x + Math.sin(ang) * 0.72; const lookZ = a.pos.z + Math.cos(ang) * 0.72;
          const aheadY = this.getWalkableY(lookX, lookZ, a.pos.y + 0.9);
          const aheadIsWater = this.getBlock(lookX, 1, lookZ) === 'water';
          if (!inPit && !urgentMove && (aheadIsWater || aheadY < a.pos.y - 1.5)) continue;
          a.pos.x = nx; a.pos.z = nz; a.yaw = ang;
          if (a.onGround && aheadY > a.pos.y + 0.35 && aheadY <= a.pos.y + 1.35) { a.velY = 8.4; a.onGround = false; }
          moved = true; moving = true; break;
        }
        if (!moved && urgentMove) {
          const fx = a.pos.x + Math.sin(baseAngle) * step; const fz = a.pos.z + Math.cos(baseAngle) * step;
          if (this._canWalkTo(fx, fz, a.pos.y)) { a.pos.x = fx; a.pos.z = fz; a.yaw = baseAngle; moving = true; }
        }
        if (!a.lastCheckPos) a.lastCheckPos = { x: a.pos.x, z: a.pos.z, t: 0 };
        a.lastCheckPos.t += dt;
        if (a.lastCheckPos.t > 0.7) {
          const disp = Math.hypot(a.pos.x - a.lastCheckPos.x, a.pos.z - a.lastCheckPos.z);
          a.lastCheckPos = { x: a.pos.x, z: a.pos.z, t: 0 };
          if ((disp < 0.3 || !moved) && a.onGround) {
            a.velY = 8.6; a.onGround = false;
            const sideAng = baseAngle + (Math.random() > 0.5 ? 1.57 : -1.57);
            const sx = a.pos.x + Math.sin(sideAng) * 0.45; const sz = a.pos.z + Math.cos(sideAng) * 0.45;
            if (this._canWalkTo(sx, sz, a.pos.y)) { a.pos.x = sx; a.pos.z = sz; }
          }
        }
        if (inPit && a.onGround) { a.velY = 8.4; a.onGround = false; }
      } else { a.target = null; if (a.buildQueue.length === 0) a.activity = 'idle'; }
    }

    for (const other of this.agents.values()) {
      if (other.id === a.id) continue;
      const sx = a.pos.x - other.pos.x; const sz = a.pos.z - other.pos.z; const sd = Math.hypot(sx, sz);
      if (sd > 0.001 && sd < 1.15) {
        const push = (1.15 - sd) * 2.2 * dt;
        const px = a.pos.x + (sx / sd) * push; const pz = a.pos.z + (sz / sd) * push;
        if (this._canWalkTo(px, pz, a.pos.y)) { a.pos.x = px; a.pos.z = pz; }
      }
    }

    const groundY = this.getWalkableY(a.pos.x, a.pos.z, a.pos.y);
    if (!a.onGround || a.pos.y > groundY + 0.08) {
      a.velY -= 22 * dt; a.pos.y += a.velY * dt;
      if (a.pos.y <= groundY) { a.pos.y = groundY; a.velY = 0; a.onGround = true; }
    } else { a.pos.y = lerp(a.pos.y, groundY, Math.min(1, dt * 14)); a.onGround = true; }

    const p = a.parts;
    if (moving) {
      a.walkPhase += dt * 9.5; const sw = Math.sin(a.walkPhase) * 0.52;
      p.leftLeg.rotation.x = -sw; p.rightLeg.rotation.x = sw; p.leftArm.rotation.x = sw;
      if (a.swingTimer <= 0 && a.waveTimer <= 0) p.rightArm.rotation.x = -sw;
    } else {
      p.leftLeg.rotation.x *= 0.84; p.rightLeg.rotation.x *= 0.84; p.leftArm.rotation.x *= 0.84;
      if (a.swingTimer <= 0 && a.waveTimer <= 0) p.rightArm.rotation.x *= 0.84;
    }
    if (a.swingTimer > 0) { a.swingTimer -= dt; p.rightArm.rotation.x = -1.05 - Math.sin(a.swingTimer * 24) * 0.65; }
    else if (a.waveTimer > 0) { a.waveTimer -= dt; p.rightArm.rotation.x = -2.4; p.rightArm.rotation.z = Math.sin(this.elapsed * 14) * 0.3; }
    else p.rightArm.rotation.z *= 0.8;

    a.group.position.copy(a.pos); a.group.rotation.y = a.yaw;
    if (a.bubbleTimer > 0) { a.bubbleTimer -= dt; if (a.bubbleTimer <= 0) a.bubbleEl.classList.add('hidden'); }
  }

  _updateCamera() {
    if (this.cameraMode === 'firstperson') {
      const eye = new THREE.Vector3(this.human.pos.x, this.human.pos.y + 1.56, this.human.pos.z);
      this.camera.position.copy(eye);
      this.camera.lookAt(eye.x - Math.sin(this.camYaw) * Math.cos(this.camPitch), eye.y - Math.sin(this.camPitch), eye.z - Math.cos(this.camYaw) * Math.cos(this.camPitch));
      this.human.yaw = this.camYaw + Math.PI;
    } else {
      const pivot = new THREE.Vector3(this.human.pos.x, this.human.pos.y + 1.85, this.human.pos.z);
      const dx = Math.sin(this.camYaw) * Math.cos(this.camPitch);
      const dy = Math.sin(this.camPitch);
      const dz = Math.cos(this.camYaw) * Math.cos(this.camPitch);
      let dist = this.camDist;
      for (let d = 0.6; d <= this.camDist; d += 0.28) {
        if (this.isSolidAt(pivot.x + dx * d, Math.round(pivot.y + dy * d), pivot.z + dz * d)) { dist = Math.max(0.85, d - 0.38); break; }
      }
      this.camera.position.set(pivot.x + dx * dist, Math.max(1.8, pivot.y + dy * dist), pivot.z + dz * dist);
      this.camera.lookAt(pivot);
    }
  }

  _updateClouds(dt) {
    const px = this.human.pos.x; const pz = this.human.pos.z;
    for (const c of this.clouds) {
      c.userData.ox += c.userData.speed * dt;
      if (c.userData.ox > 95) c.userData.ox = -95;
      // Wrap clouds smoothly around player so sky is always lush wherever you travel!
      c.position.set(px + c.userData.ox, c.userData.y, pz + c.userData.oz);
    }
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]; p.life -= dt;
      if (p.life <= 0) { this.scene.remove(p.mesh); this.particles.splice(i, 1); continue; }
      p.vel.y -= 16 * dt; p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 6; p.mesh.rotation.y += dt * 5;
    }
  }

  _project(v3) {
    const v = v3.clone().project(this.camera); if (v.z > 1) return null;
    return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight };
  }

  _projectOverlays() {
    for (const a of this.agents.values()) {
      if (a.tagEl) {
        const tp = this._project(new THREE.Vector3(a.pos.x, a.pos.y + 2.15, a.pos.z));
        if (tp) { a.tagEl.style.display = 'block'; a.tagEl.style.transform = `translate(${tp.x}px, ${tp.y}px) translate(-50%, -100%)`; }
        else a.tagEl.style.display = 'none';
      }
      if (a.bubbleEl && a.bubbleTimer > 0) {
        const bp = this._project(new THREE.Vector3(a.pos.x, a.pos.y + 2.6, a.pos.z));
        if (bp) a.bubbleEl.style.transform = `translate(${bp.x}px, ${bp.y}px) translate(-50%, -100%)`;
      }
    }
    if (this.human.bubbleTimer > 0 && this.cameraMode !== 'firstperson') {
      const hp = this._project(new THREE.Vector3(this.human.pos.x, this.human.pos.y + 2.35, this.human.pos.z));
      if (hp) this.human.bubbleEl.style.transform = `translate(${hp.x}px, ${hp.y}px) translate(-50%, -100%)`;
    }
    if (this.living) this.living.projectOverlays();
  }
}
