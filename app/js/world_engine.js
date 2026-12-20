// Continuous Minecraft-style Open Voxel World Engine for "AI with Human".
// Uses procedural 16x16 pixel textures + neighbor-culled THREE.InstancedMesh chunks for crisp 60fps.

import * as THREE from 'three';
import { BLOCK_DEFS, HOTBAR_BLOCKS, createBlockMaterials } from './textures.js';

export { BLOCK_DEFS, HOTBAR_BLOCKS };

const WORLD_MIN = -38;
const WORLD_MAX = 37;
const MAX_HEIGHT = 24;
const WATER_LEVEL = 1;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpColor(hexA, hexB, t, target = new THREE.Color()) {
  const c1 = new THREE.Color(hexA);
  const c2 = new THREE.Color(hexB);
  return target.copy(c1).lerp(c2, clamp(t, 0, 1));
}

function hash2(x, z, seed = 42) {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function key3(x, y, z) {
  return `${x},${y},${z}`;
}

export class WorldEngine {
  constructor({ canvas, overlayEl, sound, onEvent }) {
    this.canvas = canvas;
    this.overlayEl = overlayEl;
    this.sound = sound;
    this.onEvent = onEvent || (() => {});

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xbfe0fa, 42, 128);

    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.05, 280);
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

    // Core world storage
    this.voxels = new Map();       // "x,y,z" -> blockType
    this.edits = new Map();        // "x,y,z" -> blockType | null (delta saved to disk!)
    this.instancedMeshes = new Map(); // type -> THREE.InstancedMesh
    this.dirtyMeshes = false;
    this.lanternLights = [];

    // Deco flowers & sculpted multi-part lanterns
    this.decoGroup = new THREE.Group();
    this.scene.add(this.decoGroup);
    this.lanternGroup = new THREE.Group();
    this.scene.add(this.lanternGroup);
    this.voxelGroup = new THREE.Group();
    this.scene.add(this.voxelGroup);

    this.lanternIronMat = new THREE.MeshStandardMaterial({ color: 0x262b36, roughness: 0.55, metalness: 0.65 });
    this.lanternCoreMat = new THREE.MeshStandardMaterial({ color: 0xffdf80, emissive: 0xff9f2e, emissiveIntensity: 1.45, roughness: 0.2 });

    // State
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.timeOfDay = 10.4; // crisp warm morning daylight
    this.autoCycleTime = true;
    this.cameraMode = 'thirdperson'; // thirdperson | firstperson
    this.camYaw = 0.52;
    this.camPitch = 0.34;
    this.camDist = 9.5;
    this.selectedHotbarIndex = 3; // oak planks default

    // Input
    this.keys = new Set();
    this.dragging = false;
    this.dragMoved = 0;
    this.lastMouse = { x: 0, y: 0 };
    this.pointer = new THREE.Vector2(0, 0);
    this.pointerLocked = false;
    this.raycaster = new THREE.Raycaster();
    this.hoverHit = null; // { block:{x,y,z}, place:{x,y,z} }

    // Particles (block break debris)
    this.particles = [];
    this.clouds = [];

    // Human player
    this.humanName = 'Player';
    this.human = {
      pos: new THREE.Vector3(3.5, 3, 4.5), // feet position (top of y=2 surface is y=3.0)
      velY: 0,
      yaw: -2.15,
      onGround: true,
      walkPhase: 0,
      swingTimer: 0,
      group: null,
      parts: {},
      bubbleTimer: 0,
      bubbleEl: null,
    };

    // Multi-Agent AI residents map (default resident: 'nova')
    this.aiName = 'Nova';
    this.agents = new Map();
    this._defaultNovaState = this._makeAgentObj({
      id: 'nova',
      name: 'Nova',
      badge_color: '#38bdf8',
      appearance: { shirt: 0x1e2430, pants: 0x2d3748, skin: 0xf3c6a0, hair: 0x1d1a1a, eyeCol: 0x1c1917, accessory: 'handsome' },
      x: -0.2,
      z: 1.8,
    });
    this.agents.set('nova', this._defaultNovaState);
    // Backward-compatibility alias `this.ai` always points to default 'nova'
    Object.defineProperty(this, 'ai', { get: () => this.agents.get('nova') });

    this._buildSkyAndLights();
    this._buildHorizonSkirt();
    this._buildClouds();
    this._generateOpenWorld();
    this._rebuildVoxelMeshes();
    this._buildAvatars();
    this._buildTargetWireframe();
    this._buildOverlays();
    this.applyTimeOfDay(this.timeOfDay);
    this._bindEvents();
  }

  // --- Sky, Sun, Clouds, Horizon ---
  _buildSkyAndLights() {
    const skyGeo = new THREE.SphereGeometry(220, 28, 16);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x4c96e6) },
        midColor: { value: new THREE.Color(0x8ec5f7) },
        bottomColor: { value: new THREE.Color(0xdbeefe) },
      },
      vertexShader: `
        varying vec3 vWP;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWP = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 bottomColor;
        varying vec3 vWP;
        void main() {
          float h = normalize(vWP).y;
          vec3 c = mix(bottomColor, midColor, smoothstep(-0.1, 0.25, h));
          c = mix(c, topColor, smoothstep(0.22, 0.85, h));
          gl_FragColor = vec4(c, 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(skyGeo, this.skyMat));

    // Blocky Minecraft sun & moon
    this.sunMesh = new THREE.Mesh(
      new THREE.BoxGeometry(11, 11, 1.2),
      new THREE.MeshBasicMaterial({ color: 0xfff5b8 })
    );
    this.scene.add(this.sunMesh);

    this.moonMesh = new THREE.Mesh(
      new THREE.BoxGeometry(8, 8, 1.2),
      new THREE.MeshBasicMaterial({ color: 0xe6eeff })
    );
    this.scene.add(this.moonMesh);

    // Stars
    const starCount = 360;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 165 + Math.random() * 25;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(0.08 + Math.random() * 0.92);
      starPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      starPos[i * 3 + 1] = r * Math.cos(ph);
      starPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.4, transparent: true, opacity: 0 });
    this.scene.add(new THREE.Points(starGeo, this.starMat));

    // Lights
    this.hemiLight = new THREE.HemisphereLight(0xcbe6ff, 0x648350, 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4dd, 1.9);
    this.sunLight.position.set(28, 42, 22);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 135;
    const d = 42;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.035;
    this.scene.add(this.sunLight);
  }

  _buildHorizonSkirt() {
    // 4 clean exterior skirt planes around [-38.5..37.5] (NEVER slicing through the playable river or dug pits!)
    const skirtMat = new THREE.MeshStandardMaterial({ color: 0x6ea15b, roughness: 0.98 });
    const addWing = (w, d, x, z, y = 1.9) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), skirtMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.scene.add(m);
    };
    const size = 380;
    // West, East, North, South outer horizon wings flush with playable boundary
    addWing(190, size, WORLD_MIN - 0.5 - 95, -0.5, 2.2);
    addWing(190, size, WORLD_MAX + 0.5 + 95, -0.5, 2.2);
    addWing(76, 190, -0.5, WORLD_MIN - 0.5 - 95, 2.2);
    addWing(76, 190, -0.5, WORLD_MAX + 0.5 + 95, 2.2);

    // Solid bedrock sub-floor under playable area so zero bright sky cracks ever appear between blocks or dug pits
    const bedrock = new THREE.Mesh(
      new THREE.PlaneGeometry(78, 78),
      new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 1.0 })
    );
    bedrock.rotation.x = -Math.PI / 2;
    bedrock.position.set(-0.5, -0.51, -0.5);
    this.scene.add(bedrock);

    // Seamless outer river extensions aligned to exact river exit points
    const riverMat = new THREE.MeshBasicMaterial({ color: 0x5aa0d8, transparent: true, opacity: 0.78 });
    const northX = this._riverCenterX(WORLD_MIN);
    const southX = this._riverCenterX(WORLD_MAX);
    const farNorth = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 160), riverMat);
    farNorth.rotation.x = -Math.PI / 2;
    farNorth.position.set(northX, 2.24, WORLD_MIN - 0.5 - 80);
    const farSouth = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 160), riverMat);
    farSouth.rotation.x = -Math.PI / 2;
    farSouth.position.set(southX, 2.24, WORLD_MAX + 0.5 + 80);
    this.scene.add(farNorth, farSouth);

    const ridgeMat1 = new THREE.MeshStandardMaterial({ color: 0x6c9665, roughness: 0.98 });
    const ridgeMat2 = new THREE.MeshStandardMaterial({ color: 0x7ea186, roughness: 0.98 });
    const peakMat = new THREE.MeshStandardMaterial({ color: 0x9ab0a8, roughness: 0.98 });
    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2 + (hash2(i, 7, 19) - 0.5) * 0.16;
      const dist = 62 + hash2(i, 3, 23) * 46;
      const baseW = 24 + hash2(i, 5, 31) * 20;
      const baseH = 5 + hash2(i, 11, 29) * 8;
      const mound = new THREE.Group();
      const t1 = new THREE.Mesh(new THREE.BoxGeometry(baseW, baseH, baseW * 0.9), ridgeMat1);
      t1.position.y = baseH * 0.5;
      const t2 = new THREE.Mesh(new THREE.BoxGeometry(baseW * 0.68, baseH * 0.78, baseW * 0.64), ridgeMat2);
      t2.position.y = baseH + baseH * 0.36;
      mound.add(t1, t2);
      if (baseH > 9.5) {
        const t3 = new THREE.Mesh(new THREE.BoxGeometry(baseW * 0.38, baseH * 0.52, baseW * 0.36), peakMat);
        t3.position.y = baseH * 1.72 + baseH * 0.22;
        mound.add(t3);
      }
      mound.position.set(Math.cos(ang) * dist, 1.0, Math.sin(ang) * dist);
      mound.rotation.y = hash2(i, 2, 17) * Math.PI * 0.5;
      this.scene.add(mound);
    }
  }

  _buildClouds() {
    // Authentic flat blocky drifting Minecraft clouds!
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 });
    for (let i = 0; i < 18; i++) {
      const c = new THREE.Group();
      const blocks = 2 + (i % 3);
      for (let j = 0; j < blocks; j++) {
        const w = 10 + Math.floor(hash2(i, j, 51) * 14);
        const d = 8 + Math.floor(hash2(j, i, 53) * 10);
        const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 1.8, d), cloudMat);
        slab.position.set((j - 1) * 7, 0, (hash2(i, j, 59) - 0.5) * 6);
        c.add(slab);
      }
      c.position.set((hash2(i, 1, 61) - 0.5) * 240, 28 + (i % 3) * 2.5, (hash2(i, 2, 67) - 0.5) * 240);
      c.userData.speed = 1.2 + hash2(i, 3, 71) * 1.1;
      this.scene.add(c);
      this.clouds.push(c);
    }
  }

  // --- Deterministic Open-World Terrain & Cozy Village ---
  _riverCenterX(z) {
    return 11.5 + Math.sin(z * 0.12) * 3.8;
  }

  _baseHeight(x, z) {
    // Flat cozy valley around village center (-12..10, -10..12)
    const distFromCenter = Math.hypot(x + 1, z - 1);
    const valleyBlend = clamp((distFromCenter - 13) / 16, 0, 1);
    const hills =
      Math.sin(x * 0.085 + 0.5) * 2.4 +
      Math.cos(z * 0.095 - 0.3) * 2.2 +
      Math.sin((x + z) * 0.06) * 1.8 +
      2.6;
    let h = Math.round(lerp(2, clamp(hills + 2.2, 2, 8), valleyBlend * valleyBlend));

    // Carve peaceful winding river valley
    const rDist = Math.abs(x - this._riverCenterX(z));
    if (rDist < 2.3) return 0;
    if (rDist < 3.5) return Math.min(h, 2);
    return h;
  }

  _setRaw(x, y, z, type) {
    if (x < WORLD_MIN || x > WORLD_MAX || z < WORLD_MIN || z > WORLD_MAX || y < 0 || y > MAX_HEIGHT) return;
    if (type === null || type === undefined) this.voxels.delete(key3(x, y, z));
    else this.voxels.set(key3(x, y, z), type);
  }

  _buildTree(tx, tz, groundY, tall = 4) {
    for (let i = 1; i <= tall; i++) this._setRaw(tx, groundY + i, tz, 'log');
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        for (let dy = 0; dy <= 1; dy++) {
          if (Math.abs(dx) === 2 && Math.abs(dz) === 2 && dy === 1) continue;
          const x = tx + dx; const z = tz + dz; const y = groundY + tall - 1 + dy;
          if (!this.voxels.has(key3(x, y, z))) this._setRaw(x, y, z, 'leaves');
        }
      }
    }
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (Math.abs(dx) === 1 && Math.abs(dz) === 1) continue;
        this._setRaw(tx + dx, groundY + tall + 1, tz + dz, 'leaves');
      }
    }
    this._setRaw(tx, groundY + tall + 2, tz, 'leaves');
  }

  _buildHouse({ x1, z1, x2, z2, baseY, wallType, roofType, doorSide, hasBooks }) {
    // Clear interior & build floor
    for (let x = x1; x <= x2; x++) {
      for (let z = z1; z <= z2; z++) {
        this._setRaw(x, baseY, z, 'cobble');
        for (let y = baseY + 1; y <= baseY + 6; y++) this._setRaw(x, y, z, null);
      }
    }
    // Walls & log corners
    for (let y = baseY + 1; y <= baseY + 3; y++) {
      for (let x = x1; x <= x2; x++) {
        for (let z = z1; z <= z2; z++) {
          const onX = x === x1 || x === x2;
          const onZ = z === z1 || z === z2;
          if (!onX && !onZ) continue;
          if (onX && onZ) {
            this._setRaw(x, y, z, 'log');
          } else {
            this._setRaw(x, y, z, wallType);
          }
        }
      }
    }
    // Real walkable open doorway + glass windows
    const midX = Math.floor((x1 + x2) / 2);
    const midZ = Math.floor((z1 + z2) / 2);
    if (doorSide === 'south') {
      this._setRaw(midX, baseY + 1, z2, null);
      this._setRaw(midX, baseY + 2, z2, null);
      this._setRaw(midX - 2, baseY + 2, z2, 'glass');
      this._setRaw(midX + 2, baseY + 2, z2, 'glass');
      this._setRaw(midX + 1, baseY + 2, z2 + 1, 'lantern');
      this._setRaw(midX, baseY, z2 + 1, 'path');
    } else if (doorSide === 'north') {
      this._setRaw(midX, baseY + 1, z1, null);
      this._setRaw(midX, baseY + 2, z1, null);
      this._setRaw(midX - 2, baseY + 2, z1, 'glass');
      this._setRaw(midX + 2, baseY + 2, z1, 'glass');
      this._setRaw(midX - 1, baseY + 2, z1 - 1, 'lantern');
      this._setRaw(midX, baseY, z1 - 1, 'path');
    }
    // Side windows
    this._setRaw(x1, baseY + 2, midZ, 'glass');
    this._setRaw(x2, baseY + 2, midZ, 'glass');

    // Interior furnishings
    this._setRaw(x1 + 1, baseY + 1, z1 + 1, 'crafting');
    this._setRaw(x2 - 1, baseY + 3, z1 + 1, 'lantern');
    if (hasBooks) {
      this._setRaw(x1 + 1, baseY + 1, z2 - 1, 'bookshelf');
      this._setRaw(x1 + 1, baseY + 2, z2 - 1, 'bookshelf');
      this._setRaw(x1 + 2, baseY + 1, z2 - 1, 'bookshelf');
    }

    // Pitched cozy gabled roof with slight overhang
    const depth = Math.ceil((z2 - z1) / 2) + 1;
    for (let layer = 0; layer <= depth; layer++) {
      const rz1 = z1 - 1 + layer;
      const rz2 = z2 + 1 - layer;
      if (rz1 > rz2) break;
      for (let x = x1 - 1; x <= x2 + 1; x++) {
        this._setRaw(x, baseY + 4 + layer, rz1, roofType);
        this._setRaw(x, baseY + 4 + layer, rz2, roofType);
      }
      // Fill gable end planks inside roof
      if (rz1 + 1 <= rz2 - 1) {
        for (let z = rz1 + 1; z <= rz2 - 1; z++) {
          this._setRaw(x1, baseY + 4 + layer, z, wallType);
          this._setRaw(x2, baseY + 4 + layer, z, wallType);
        }
      }
    }
  }

  _buildLampPost(x, z, baseY) {
    this._setRaw(x, baseY + 1, z, 'cobble');
    this._setRaw(x, baseY + 2, z, 'log');
    this._setRaw(x, baseY + 3, z, 'log');
    this._setRaw(x, baseY + 4, z, 'lantern');
  }

  _generateOpenWorld() {
    this.voxels.clear();
    // 1. Base procedural rolling hills & meandering river
    for (let x = WORLD_MIN; x <= WORLD_MAX; x++) {
      for (let z = WORLD_MIN; z <= WORLD_MAX; z++) {
        const h = this._baseHeight(x, z);
        const rDist = Math.abs(x - this._riverCenterX(z));
        for (let y = 0; y <= h; y++) {
          if (y === h) {
            if (rDist < 2.3) this._setRaw(x, y, z, 'sand');
            else if (rDist < 3.4) this._setRaw(x, y, z, 'sand');
            else if (h >= 7) this._setRaw(x, y, z, 'stone');
            else this._setRaw(x, y, z, 'grass');
          } else if (y >= h - 2) {
            this._setRaw(x, y, z, rDist < 3.0 ? 'sand' : 'dirt');
          } else {
            this._setRaw(x, y, z, 'stone');
          }
        }
        // River water level
        if (rDist < 2.3) {
          this._setRaw(x, WATER_LEVEL, z, 'water');
        }
      }
    }

    // 2. Village lanes (packed dirt/cobble road) + wooden arch bridge across river!
    for (let x = -12; x <= 18; x++) {
      const bz = 1;
      for (let dz = -1; dz <= 1; dz++) {
        const z = bz + dz;
        const rDist = Math.abs(x - this._riverCenterX(z));
        if (rDist < 2.8) {
          // Wooden bridge arching slightly over water
          this._setRaw(x, 2, z, 'planks');
          if (dz === -1 || dz === 1) {
            this._setRaw(x, 3, z, 'log');
          }
        } else {
          const gy = this._baseHeight(x, z);
          if (gy <= 3) this._setRaw(x, gy, z, dz === 0 ? 'cobble' : 'path');
        }
      }
    }
    // North-south path connecting player home & Nova workshop
    for (let z = -9; z <= 10; z++) {
      this._setRaw(-1, 2, z, 'path');
      this._setRaw(0, 2, z, 'cobble');
    }

    // 3. Central Village Square & tiny stone water fountain
    for (let x = 1; x <= 5; x++) {
      for (let z = 3; z <= 7; z++) {
        this._setRaw(x, 2, z, 'cobble');
      }
    }
    this._setRaw(3, 3, 5, 'water');
    this._setRaw(2, 3, 5, 'cobble');
    this._setRaw(4, 3, 5, 'cobble');
    this._setRaw(3, 3, 4, 'cobble');
    this._setRaw(3, 3, 6, 'cobble');

    // 4. Player's Cozy Oak Cabin (north of lane)
    this._buildHouse({
      x1: -9, z1: -7, x2: -3, z2: -2,
      baseY: 2, wallType: 'planks', roofType: 'roof',
      doorSide: 'south', hasBooks: false,
    });

    // 5. Nova's Brick & Bookshelf Workshop (south of lane)
    this._buildHouse({
      x1: -9, z1: 4, x2: -3, z2: 9,
      baseY: 2, wallType: 'brick', roofType: 'roof',
      doorSide: 'north', hasBooks: true,
    });

    // 6. Village Streetlamps (with gentle warm PointLights)
    const lampSpots = [[0, -1], [5, 2], [-2, 3], [6, 7]];
    for (const [lx, lz] of lampSpots) {
      this._buildLampPost(lx, lz, 2);
      const pt = new THREE.PointLight(0xffb85c, 0.85, 11, 1.8);
      pt.position.set(lx, 6.4, lz);
      this.scene.add(pt);
      this.lanternLights.push(pt);
    }

    // 7. Organic Oak Forest groves around the village & eastern hills
    for (let i = 0; i < 42; i++) {
      const tx = Math.floor(hash2(i, 1, 201) * 66) - 33;
      const tz = Math.floor(hash2(i, 2, 207) * 66) - 33;
      // Keep village center, houses & river clear
      if (tx >= -12 && tx <= 8 && tz >= -10 && tz <= 12) continue;
      if (Math.abs(tx - this._riverCenterX(tz)) < 4.2) continue;
      if (Math.abs(tz - 1) < 4) continue;
      const gy = this._baseHeight(tx, tz);
      if (gy < 2 || gy > 6) continue;
      const tall = 3 + (i % 3);
      this._buildTree(tx, tz, gy, tall);
    }

    // 8. Scattered Minecraft pixel wildflowers
    while (this.decoGroup.children.length) this.decoGroup.remove(this.decoGroup.children[0]);
    const redMat = new THREE.MeshStandardMaterial({ color: 0xe04f4f, roughness: 0.9 });
    const yelMat = new THREE.MeshStandardMaterial({ color: 0xf4c842, roughness: 0.9 });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x4f8a36, roughness: 0.9 });
    for (let i = 0; i < 65; i++) {
      const fx = Math.floor(hash2(i, 4, 301) * 58) - 29;
      const fz = Math.floor(hash2(i, 5, 307) * 58) - 29;
      if (Math.abs(fx - this._riverCenterX(fz)) < 3.5) continue;
      const gy = this.getTerrainHeight(fx, fz);
      if (this.getBlock(fx, gy, fz) !== 'grass') continue;
      const f = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.1), stemMat);
      stem.position.y = 0.17;
      const bud = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.24), i % 2 === 0 ? redMat : yelMat);
      bud.position.y = 0.38;
      f.add(stem, bud);
      f.position.set(fx, gy + 0.5, fz);
      this.decoGroup.add(f);
    }
  }

  // --- Neighbor-Culled Instanced Rendering ---
  _isOpaque(type) {
    if (!type) return false;
    const def = BLOCK_DEFS[type];
    return Boolean(def && def.solid && !def.transparent);
  }

  _isExposed(x, y, z, type) {
    if (type === 'water' || type === 'leaves' || type === 'glass') return true;
    const dirs = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
    for (const [dx, dy, dz] of dirs) {
      const nb = this.voxels.get(key3(x + dx, y + dy, z + dz));
      if (!this._isOpaque(nb)) return true;
    }
    return false;
  }

  _rebuildVoxelMeshes() {
    for (const m of this.instancedMeshes.values()) {
      this.voxelGroup.remove(m);
      m.dispose();
    }
    this.instancedMeshes.clear();

    const buckets = new Map();
    for (const [k, type] of this.voxels.entries()) {
      if (!this.materials[type]) continue;
      const [xs, ys, zs] = k.split(',');
      const x = Number(xs); const y = Number(ys); const z = Number(zs);
      if (!this._isExposed(x, y, z, type)) continue;
      if (!buckets.has(type)) buckets.set(type, []);
      buckets.get(type).push([x, y, z]);
    }

    const dummy = new THREE.Object3D();
    for (const [type, list] of buckets.entries()) {
      if (type === 'lantern') {
        // Keep invisible raycast hitbox for breaking/targeting, render sculpted iron-cage lanterns separately!
        const hitMat = new THREE.MeshBasicMaterial({ visible: false });
        const hitMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.54, 0.72, 0.54), hitMat, list.length);
        hitMesh.userData.blockType = type;
        hitMesh.userData.coords = list;
        list.forEach(([x, y, z], i) => {
          dummy.position.set(x, y - 0.14, z);
          dummy.updateMatrix();
          hitMesh.setMatrixAt(i, dummy.matrix);
        });
        hitMesh.instanceMatrix.needsUpdate = true;
        this.voxelGroup.add(hitMesh);
        this.instancedMeshes.set(type, hitMesh);
        this._rebuildLanternModels(list);
        continue;
      }
      const geo = type === 'water' ? this.waterGeo : this.blockGeo;
      const mat = this.materials[type];
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      mesh.castShadow = type !== 'water' && type !== 'glass';
      mesh.receiveShadow = type !== 'water';
      mesh.userData.blockType = type;
      mesh.userData.coords = list;

      list.forEach(([x, y, z], i) => {
        dummy.position.set(x, type === 'water' ? y - 0.08 : y, z);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      this.voxelGroup.add(mesh);
      this.instancedMeshes.set(type, mesh);
    }
    if (!buckets.has('lantern')) this._rebuildLanternModels([]);
    this.dirtyMeshes = false;
  }

  _rebuildLanternModels(list) {
    while (this.lanternGroup.children.length) this.lanternGroup.remove(this.lanternGroup.children[0]);
    const baseGeo = new THREE.BoxGeometry(0.46, 0.09, 0.46);
    const coreGeo = new THREE.BoxGeometry(0.32, 0.42, 0.32);
    const capGeo = new THREE.BoxGeometry(0.44, 0.08, 0.44);
    const topGeo = new THREE.BoxGeometry(0.24, 0.09, 0.24);
    const ringGeo = new THREE.TorusGeometry(0.08, 0.02, 6, 12);
    const strutGeo = new THREE.BoxGeometry(0.045, 0.44, 0.045);

    for (const [x, y, z] of list) {
      const l = new THREE.Group();
      l.position.set(x, y - 0.5, z); // rest cleanly on block top beneath!

      const base = new THREE.Mesh(baseGeo, this.lanternIronMat);
      base.position.y = 0.045;
      const core = new THREE.Mesh(coreGeo, this.lanternCoreMat);
      core.position.y = 0.3;
      const cap = new THREE.Mesh(capGeo, this.lanternIronMat);
      cap.position.y = 0.54;
      const top = new THREE.Mesh(topGeo, this.lanternIronMat);
      top.position.y = 0.62;
      const ring = new THREE.Mesh(ringGeo, this.lanternIronMat);
      ring.position.y = 0.72;
      l.add(base, core, cap, top, ring);

      for (const sx of [-0.17, 0.17]) {
        for (const sz of [-0.17, 0.17]) {
          const strut = new THREE.Mesh(strutGeo, this.lanternIronMat);
          strut.position.set(sx, 0.3, sz);
          l.add(strut);
        }
      }
      this.lanternGroup.add(l);
    }
  }

  // --- Voxel API ---
  getBlock(x, y, z) {
    return this.voxels.get(key3(Math.round(x), Math.round(y), Math.round(z))) || null;
  }

  isSolidAt(x, y, z) {
    const t = this.getBlock(x, y, z);
    return Boolean(t && BLOCK_DEFS[t]?.solid);
  }

  getTerrainHeight(x, z) {
    const rx = Math.round(x);
    const rz = Math.round(z);
    for (let y = MAX_HEIGHT; y >= 0; y--) {
      if (this.isSolidAt(rx, y, rz)) return y;
    }
    return 0;
  }

  getWalkableY(x, z, currentFootY = 20) {
    // Returns top surface Y (blockY + 0.5) of the highest solid block at or just above feet.
    const rx = Math.round(x);
    const rz = Math.round(z);
    for (let y = Math.min(MAX_HEIGHT, Math.floor(currentFootY + 1.05)); y >= 0; y--) {
      if (this.isSolidAt(rx, y, rz)) return y + 0.5;
    }
    return 0.5;
  }

  setBlock(x, y, z, type, { record = true, fx = true } = {}) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rz = Math.round(z);
    if (rx < WORLD_MIN || rx > WORLD_MAX || rz < WORLD_MIN || rz > WORLD_MAX || ry < 0 || ry > MAX_HEIGHT) {
      return false;
    }
    const k = key3(rx, ry, rz);
    const prev = this.voxels.get(k) || null;
    if (type === null || type === undefined) {
      if (!prev) return false;
      this.voxels.delete(k);
      if (fx) this._spawnDebris(rx, ry, rz, BLOCK_DEFS[prev]?.icon || '#94a3b8', 10);
    } else {
      if (!this.materials[type]) type = 'cobble';
      this.voxels.set(k, type);
      if (fx) this._spawnDebris(rx, ry, rz, BLOCK_DEFS[type]?.icon || '#cbd5e1', 5);
    }
    if (record) this.edits.set(k, type === undefined ? null : type);
    this.dirtyMeshes = true;
    return true;
  }

  _spawnDebris(x, y, z, color, count = 8) {
    const geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x + (Math.random() - 0.5) * 0.5, y + (Math.random() - 0.5) * 0.5, z + (Math.random() - 0.5) * 0.5);
      const vel = new THREE.Vector3((Math.random() - 0.5) * 4.5, 2.0 + Math.random() * 3.5, (Math.random() - 0.5) * 4.5);
      this.scene.add(m);
      this.particles.push({ mesh: m, vel, life: 0.45 + Math.random() * 0.35 });
    }
  }

  // --- Articulated Blocky Avatars (Human & Nova) ---
  _createVoxelPerson({ shirt, pants, skin, hair, eyeCol, accessory }) {
    const g = new THREE.Group();
    const legGeo = new THREE.BoxGeometry(0.24, 0.62, 0.24);
    const armGeo = new THREE.BoxGeometry(0.2, 0.62, 0.2);

    const legMat = new THREE.MeshStandardMaterial({ color: pants, roughness: 0.88 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.85 });
    const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.78 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hair, roughness: 0.9 });

    const leftLeg = new THREE.Mesh(legGeo, legMat);
    leftLeg.position.set(-0.13, 0.31, 0);
    leftLeg.castShadow = true;
    const rightLeg = new THREE.Mesh(legGeo, legMat);
    rightLeg.position.set(0.13, 0.31, 0);
    rightLeg.castShadow = true;

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.66, 0.28), shirtMat);
    torso.position.y = 0.95;
    torso.castShadow = true;

    const leftArm = new THREE.Mesh(armGeo, shirtMat);
    leftArm.position.set(-0.37, 0.96, 0);
    leftArm.castShadow = true;
    const rightArm = new THREE.Mesh(armGeo, shirtMat);
    rightArm.position.set(0.37, 0.96, 0);
    rightArm.castShadow = true;

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), skinMat);
    head.position.y = 1.54;
    head.castShadow = true;

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.18, 0.52), hairMat);
    cap.position.y = 1.74;
    cap.castShadow = true;

    const eyeMat = new THREE.MeshBasicMaterial({ color: eyeCol });
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.02), eyeMat);
    eyeL.position.set(-0.11, 1.53, 0.245);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.02), eyeMat);
    eyeR.position.set(0.11, 1.53, 0.245);

    g.add(leftLeg, rightLeg, torso, leftArm, rightArm, head, cap, eyeL, eyeR);

    if (accessory === 'scarf') {
      const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.33), new THREE.MeshStandardMaterial({ color: 0xf4b942 }));
      scarf.position.y = 1.25;
      g.add(scarf);
    } else if (accessory === 'handsome') {
      // Stylish layered streetwear handsome guy: inner white tee, open jacket lapels, layered fringe hair, white sneakers!
      const tee = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.64, 0.3), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 }));
      tee.position.set(0, 0.95, 0.01);
      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.1, 0.34), new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.8 }));
      collar.position.set(0, 1.24, 0);
      const chain = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.03), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 }));
      chain.position.set(0, 1.15, 0.165);
      // Layered hair fringe & back volume
      const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.38, 0.16), hairMat);
      hairBack.position.set(0, 1.56, -0.22);
      const bangL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.12), hairMat);
      bangL.position.set(-0.14, 1.66, 0.23);
      bangL.rotation.z = -0.18;
      const bangR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.12), hairMat);
      bangR.position.set(0.16, 1.68, 0.23);
      bangR.rotation.z = 0.22;
      const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.42), hairMat);
      hairTop.position.set(-0.02, 1.84, 0.02);
      // Crisp eye catchlights
      const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const gL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.022), glintMat);
      gL.position.set(-0.13, 1.555, 0.248);
      const gR = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.022), glintMat);
      gR.position.set(0.09, 1.555, 0.248);
      // Clean white sneakers
      const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65 });
      const soleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
      for (const sx of [-0.13, 0.13]) {
        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.255, 0.12, 0.3), shoeMat);
        shoe.position.set(sx, 0.08, 0.03);
        const sole = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.31), soleMat);
        sole.position.set(sx, 0.02, 0.03);
        g.add(shoe, sole);
      }
      g.add(tee, collar, chain, hairBack, bangL, bangR, hairTop, gL, gR);
    } else if (accessory === 'nova_badge') {
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.16), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
      pack.position.set(0, 0.98, -0.2);
      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.04), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      badge.position.set(0, 1.0, 0.15);
      g.add(pack, badge);
    }
    return { group: g, parts: { leftLeg, rightLeg, leftArm, rightArm, head, eyeL, eyeR } };
  }

  _makeAgentObj({ id, name, badge_color = '#38bdf8', appearance = {}, x = 0, z = 2 }) {
    return {
      id,
      name: name || id,
      badgeColor: badge_color,
      appearance: {
        shirt: appearance.shirt ?? 0x1e2430,
        pants: appearance.pants ?? 0x2d3748,
        skin: appearance.skin ?? 0xf3c6a0,
        hair: appearance.hair ?? 0x1d1a1a,
        eyeCol: appearance.eyeCol ?? 0x1c1917,
        accessory: appearance.accessory ?? 'handsome',
      },
      pos: new THREE.Vector3(x, 2.5, z),
      velY: 0,
      yaw: 0.7,
      onGround: true,
      walkPhase: 0,
      swingTimer: 0,
      target: null,
      speed: 3.8,
      following: false,
      activity: 'strolling',
      wanderCooldown: 2.5 + Math.random() * 4.0,
      buildQueue: [],
      buildCooldown: 0,
      stuckTimer: 0,
      lastCheckPos: null,
      waveTimer: 0,
      group: null,
      parts: {},
      bubbleTimer: 0,
      bubbleEl: null,
      tagEl: null,
    };
  }

  _buildAgentVisuals(agent) {
    if (agent.group) this.scene.remove(agent.group);
    const np = this._createVoxelPerson(agent.appearance);
    agent.group = np.group;
    agent.parts = np.parts;
    agent.pos.y = this.getWalkableY(agent.pos.x, agent.pos.z, 20);
    agent.group.position.copy(agent.pos);
    agent.group.rotation.y = agent.yaw;
    this.scene.add(agent.group);

    if (!agent.tagEl) {
      agent.tagEl = document.createElement('div');
      agent.tagEl.className = 'avatar-tag';
      this.overlayEl.appendChild(agent.tagEl);
    }
    agent.tagEl.textContent = agent.name;
    agent.tagEl.style.borderColor = agent.badgeColor;
    agent.tagEl.style.boxShadow = `0 0 8px ${agent.badgeColor}44`;

    if (!agent.bubbleEl) {
      agent.bubbleEl = document.createElement('div');
      agent.bubbleEl.className = 'speech-bubble ai-bubble hidden';
      agent.bubbleEl.style.borderBottom = `2px solid ${agent.badgeColor}`;
      this.overlayEl.appendChild(agent.bubbleEl);
    }
  }

  addOrUpdateAgent(info = {}) {
    const id = String(info.id || 'nova').toLowerCase();
    let agent = this.agents.get(id);
    if (!agent) {
      agent = this._makeAgentObj({
        id,
        name: info.name || id,
        badge_color: info.badge_color || '#10b981',
        appearance: info.appearance || {},
        x: info.x ?? (this.human.pos.x + 2.2),
        z: info.z ?? (this.human.pos.z + 1.2),
      });
      this.agents.set(id, agent);
      this._buildAgentVisuals(agent);
    } else {
      if (info.name) {
        agent.name = info.name;
        if (agent.tagEl) agent.tagEl.textContent = info.name;
      }
      if (info.badge_color) {
        agent.badgeColor = info.badge_color;
        if (agent.tagEl) agent.tagEl.style.borderColor = info.badge_color;
        if (agent.bubbleEl) agent.bubbleEl.style.borderBottom = `2px solid ${info.badge_color}`;
      }
      if (info.appearance && typeof info.appearance === 'object') {
        Object.assign(agent.appearance, info.appearance);
        this._buildAgentVisuals(agent);
      }
    }
    return agent;
  }

  removeAgent(id) {
    if (id === 'nova') return false;
    const agent = this.agents.get(id);
    if (!agent) return false;
    if (agent.group) this.scene.remove(agent.group);
    if (agent.tagEl) agent.tagEl.remove();
    if (agent.bubbleEl) agent.bubbleEl.remove();
    this.agents.delete(id);
    return true;
  }

  getAgent(id = 'nova') {
    return this.agents.get(id) || this.agents.get('nova');
  }

  getAgentList() {
    return Array.from(this.agents.values()).map((a) => ({
      id: a.id,
      name: a.name,
      badge_color: a.badgeColor,
      x: Number(a.pos.x.toFixed(1)),
      y: Number(a.pos.y.toFixed(1)),
      z: Number(a.pos.z.toFixed(1)),
      activity: a.activity,
      following: a.following,
      build_queue: a.buildQueue.length,
    }));
  }

  _buildAvatars() {
    const hp = this._createVoxelPerson({
      shirt: 0xd96643, pants: 0x334155, skin: 0xf2c29b, hair: 0x2f2520, eyeCol: 0x1e293b, accessory: 'scarf',
    });
    this.human.group = hp.group;
    this.human.parts = hp.parts;
    this.human.pos.set(3.2, 2.5, 4.2);
    this.human.group.position.copy(this.human.pos);
    this.scene.add(this.human.group);

    for (const agent of this.agents.values()) {
      this._buildAgentVisuals(agent);
    }
  }

  aiSetAppearance(opts = {}, agentId = 'nova') {
    const agent = this.getAgent(agentId);
    if (!agent) return;
    Object.assign(agent.appearance, opts);
    this._buildAgentVisuals(agent);
  }

  _buildTargetWireframe() {
    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02));
    this.targetBox = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x111827, transparent: true, opacity: 0.78 }));
    this.targetBox.visible = false;
    this.scene.add(this.targetBox);
  }

  _buildOverlays() {
    this.human.bubbleEl = document.createElement('div');
    this.human.bubbleEl.className = 'speech-bubble human-bubble hidden';
    this.overlayEl.appendChild(this.human.bubbleEl);
  }

  setNames({ aiName, humanName }) {
    if (aiName) {
      this.aiName = aiName;
      const nova = this.agents.get('nova');
      if (nova) {
        nova.name = aiName;
        if (nova.tagEl) nova.tagEl.textContent = aiName;
      }
    }
    if (humanName) this.humanName = humanName;
  }

  // --- Events ---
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
        this.setCameraMode(next);
        this.onEvent('camera_mode', next);
      } else if (k === ' ' && this.human.onGround) {
        this.human.velY = 8.4;
        this.human.onGround = false;
        this.sound?.jump();
      } else if (k >= '1' && k <= '9' && !e.repeat) {
        this.selectedHotbarIndex = Number(k) - 1;
        this.onEvent('hotbar', this.selectedHotbarIndex);
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('wheel', (e) => {
      if (this.cameraMode === 'thirdperson' && !e.ctrlKey) {
        this.camDist = clamp(this.camDist + Math.sign(e.deltaY) * 1.1, 4.0, 22.0);
      }
    }, { passive: true });

    this.canvas.addEventListener('pointerdown', (e) => {
      // In first-person mode, clicking canvas locks the mouse immediately for true FPS look (if not typing).
      if (this.cameraMode === 'firstperson' && !this.pointerLocked && !this._isTyping()) {
        this.requestPointerLock();
        return;
      }
      this.dragging = true;
      this.dragMoved = 0;
      this.lastMouse = { x: e.clientX, y: e.clientY };
    });
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      this.onEvent('pointer_lock', this.pointerLocked);
    });
    window.addEventListener('pointermove', (e) => {
      if (this.cameraMode === 'firstperson') {
        this.pointer.set(0, 0);
        if (this.pointerLocked && !this._isTyping()) {
          const sens = 0.0024;
          this.camYaw -= (e.movementX || 0) * sens;
          this.camPitch = clamp(this.camPitch + (e.movementY || 0) * sens, -1.35, 1.35);
          this.human.yaw = this.camYaw + Math.PI;
          return;
        }
      } else {
        const rect = this.canvas.getBoundingClientRect();
        this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      }
      if (!this.dragging) return;
      const dx = e.clientX - this.lastMouse.x;
      const dy = e.clientY - this.lastMouse.y;
      this.lastMouse = { x: e.clientX, y: e.clientY };
      this.dragMoved += Math.hypot(dx, dy);
      if (this.dragMoved > 3) {
        this.camYaw -= dx * 0.0065;
        this.camPitch = clamp(this.camPitch + dy * 0.0055, this.cameraMode === 'firstperson' ? -1.35 : 0.05, 1.35);
        if (this.cameraMode === 'firstperson') this.human.yaw = this.camYaw + Math.PI;
      }
    });
    window.addEventListener('pointerup', (e) => {
      if (this.cameraMode === 'firstperson' && this.pointerLocked && e.target === this.canvas) {
        this._handleWorldClick(e.button);
        return;
      }
      if (!this.dragging) return;
      this.dragging = false;
      if (this.dragMoved < 6 && e.target === this.canvas) {
        this._handleWorldClick(e.button);
      }
    });
  }

  _handleWorldClick(button) {
    if (!this.hoverHit) return;
    if (button === 0) {
      // Break block
      const { x, y, z } = this.hoverHit.block;
      if (y <= 0) return; // bedrock floor
      this.setBlock(x, y, z, null);
      this.human.swingTimer = 0.28;
      this.sound?.popRemove();
    } else if (button === 2) {
      // Place selected hotbar block
      const { x, y, z } = this.hoverHit.place;
      // Don't trap player inside block
      if (Math.abs(x - this.human.pos.x) < 0.72 && Math.abs(z - this.human.pos.z) < 0.72 && y >= Math.floor(this.human.pos.y) && y <= Math.floor(this.human.pos.y + 1.6)) {
        return;
      }
      const chosen = HOTBAR_BLOCKS[this.selectedHotbarIndex]?.id || 'planks';
      this.setBlock(x, y, z, chosen);
      this.human.swingTimer = 0.28;
      this.sound?.popPlace();
    }
  }

  _updateRaycast() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const meshes = Array.from(this.instancedMeshes.values()).filter((m) => m.userData.blockType !== 'water');
    const hits = this.raycaster.intersectObjects(meshes, false);
    const maxReach = this.cameraMode === 'firstperson' ? 8.5 : 26;
    const hit = hits.find((h) => h.distance <= maxReach && h.instanceId !== undefined);
    if (!hit) {
      this.hoverHit = null;
      this.targetBox.visible = false;
      return;
    }
    const coords = hit.object.userData.coords[hit.instanceId];
    if (!coords) {
      this.hoverHit = null;
      this.targetBox.visible = false;
      return;
    }
    const [bx, by, bz] = coords;
    const n = hit.face ? hit.face.normal : new THREE.Vector3(0, 1, 0);
    this.hoverHit = {
      block: { x: bx, y: by, z: bz },
      place: { x: bx + Math.round(n.x), y: by + Math.round(n.y), z: bz + Math.round(n.z) },
    };
    this.targetBox.visible = true;
    this.targetBox.position.set(bx, by, bz);
  }

  requestPointerLock() {
    try {
      if (this.canvas.requestPointerLock) {
        const res = this.canvas.requestPointerLock();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch {
      // Fallback drag look remains active if host disallows pointer lock.
    }
  }

  exitPointerLock() {
    try {
      if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    } catch {
      // Ignore
    }
  }

  setCameraMode(mode) {
    this.cameraMode = mode;
    if (mode === 'firstperson') {
      this.camPitch = clamp(this.camPitch, -1.25, 1.25);
      this.pointer.set(0, 0);
      this.requestPointerLock();
    } else {
      this.exitPointerLock();
      this.camPitch = clamp(this.camPitch, 0.08, 1.15);
    }
  }

  // --- Day / Night ---
  applyTimeOfDay(hour) {
    this.timeOfDay = ((hour % 24) + 24) % 24;
    const h = this.timeOfDay;
    const sunAngle = ((h - 6) / 12) * Math.PI;
    const elev = Math.sin(sunAngle);
    this.sunMesh.position.set(Math.cos(sunAngle) * 145, elev * 120, -60);
    this.sunMesh.lookAt(0, 0, 0);
    this.moonMesh.position.set(-Math.cos(sunAngle) * 145, -elev * 120, 60);
    this.moonMesh.lookAt(0, 0, 0);
    this.sunLight.position.set(Math.cos(sunAngle) * 55, Math.max(8, elev * 68), 24);

    let top, mid, bot, fog, sCol, sInt, hInt, starOp, lamp;
    if (h >= 7.2 && h < 16.5) {
      top = 0x4592e4; mid = 0x8dc6f8; bot = 0xdcedfe; fog = 0xc9e4fb;
      sCol = 0xfff5db; sInt = 1.9; hInt = 0.96; starOp = 0; lamp = 0.15;
    } else if ((h >= 5.2 && h < 7.2) || (h >= 16.5 && h < 19.3)) {
      const t = h >= 16.5 ? (h - 16.5) / 2.8 : 1 - (h - 5.2) / 2.0;
      top = lerpColor(0x4c7bc4, 0x262958, t);
      mid = lerpColor(0xe9a37e, 0x995870, t);
      bot = lerpColor(0xffd7a3, 0xed8f6c, t);
      fog = lerpColor(0xefd1b7, 0x79546a, t);
      sCol = 0xffb36c; sInt = lerp(1.75, 0.55, t); hInt = lerp(0.85, 0.42, t);
      starOp = clamp((t - 0.55) * 1.6, 0, 0.7); lamp = clamp(0.4 + t * 1.1, 0.4, 1.5);
    } else {
      top = 0x0a1328; mid = 0x152548; bot = 0x243a68; fog = 0x192a50;
      sCol = 0x93c5fd; sInt = 0.52; hInt = 0.36; starOp = 0.95; lamp = 1.85;
    }

    this.skyMat.uniforms.topColor.value.set(top);
    this.skyMat.uniforms.midColor.value.set(mid);
    this.skyMat.uniforms.bottomColor.value.set(bot);
    this.scene.fog.color.set(fog);
    this.sunLight.color.set(sCol);
    this.sunLight.intensity = sInt;
    this.hemiLight.intensity = hInt;
    this.starMat.opacity = starOp;
    this.sunMesh.visible = elev > -0.15;
    this.moonMesh.visible = elev < 0.1;
    for (const pt of this.lanternLights) pt.intensity = lamp;
    if (this.lanternCoreMat) this.lanternCoreMat.emissiveIntensity = 0.8 + lamp * 0.9;
  }

  // --- Embodied Multi-Agent AI Actions ---
  aiSay(text, duration = 5.5, agentId = 'nova') {
    const a = this.getAgent(agentId);
    if (!a || !a.bubbleEl) return;
    a.bubbleEl.textContent = String(text);
    a.bubbleEl.classList.remove('hidden');
    a.bubbleTimer = duration;
  }

  humanSay(text, duration = 4.5) {
    this.human.bubbleEl.textContent = String(text);
    this.human.bubbleEl.classList.remove('hidden');
    this.human.bubbleTimer = duration;
  }

  aiWalkTo(x, z, speed = 3.8, agentId = 'nova') {
    const a = this.getAgent(agentId);
    if (!a) return;
    a.target = { x: clamp(x, WORLD_MIN + 2, WORLD_MAX - 2), z: clamp(z, WORLD_MIN + 2, WORLD_MAX - 2) };
    a.speed = clamp(speed, 1.0, 8.0);
    a.activity = 'walking';
  }

  aiLookAt(x, z, agentId = 'nova') {
    const a = this.getAgent(agentId);
    if (a) a.yaw = Math.atan2(x - a.pos.x, z - a.pos.z);
  }

  aiLookAtHuman(agentId = 'nova') {
    this.aiLookAt(this.human.pos.x, this.human.pos.z, agentId);
  }

  aiJump(agentId = 'nova') {
    const a = this.getAgent(agentId);
    if (a && a.onGround) {
      a.velY = 8.4;
      a.onGround = false;
    }
  }

  aiWave(agentId = 'nova') {
    const a = this.getAgent(agentId);
    if (a) a.waveTimer = 2.0;
  }

  aiFollowHuman(flag, agentId = 'nova') {
    const a = this.getAgent(agentId);
    if (a) a.following = Boolean(flag);
  }

  aiQueueBlock(op, x, y, z, type = 'planks', agentId = 'nova') {
    const a = this.getAgent(agentId);
    if (a) a.buildQueue.push({ op, x: Math.round(x), y: Math.round(y), z: Math.round(z), type });
  }

  aiQueueBox(x1, y1, z1, x2, y2, z2, type = 'planks', hollow = false, agentId = 'nova') {
    const ax = Math.min(x1, x2); const bx = Math.max(x1, x2);
    const ay = Math.min(y1, y2); const by = Math.max(y1, y2);
    const az = Math.min(z1, z2); const bz = Math.max(z1, z2);
    for (let y = ay; y <= by; y++) {
      for (let x = ax; x <= bx; x++) {
        for (let z = az; z <= bz; z++) {
          if (hollow && x > ax && x < bx && y > ay && y < by && z > az && z < bz) continue;
          this.aiQueueBlock('place', x, y, z, type, agentId);
        }
      }
    }
  }

  aiClearBuildQueue(agentId = 'nova') {
    const a = this.getAgent(agentId);
    if (a) {
      a.buildQueue = [];
      a.stuckTimer = 0;
    }
  }

  _execBuildJob(agent, job) {
    agent.buildQueue.shift();
    agent.swingTimer = 0.22;
    this.aiLookAt(job.x, job.z, agent.id);
    if (job.op === 'break') {
      this.setBlock(job.x, job.y, job.z, null);
      this.sound?.popRemove();
    } else {
      this.setBlock(job.x, job.y, job.z, job.type);
      this.sound?.popPlace();
    }
    agent.buildCooldown = 0.1;
  }

  // --- Save / Load Compact World Deltas ---
  exportWorldState() {
    const edits = [];
    for (const [k, type] of this.edits.entries()) {
      const [xs, ys, zs] = k.split(',');
      edits.push([Number(xs), Number(ys), Number(zs), type]);
    }
    const agentsPos = {};
    for (const [id, a] of this.agents.entries()) agentsPos[id] = { x: a.pos.x, y: a.pos.y, z: a.pos.z };
    return {
      timeOfDay: this.timeOfDay,
      edits,
      human: { x: this.human.pos.x, y: this.human.pos.y, z: this.human.pos.z, yaw: this.human.yaw },
      ai: agentsPos.nova || { x: -0.2, y: 2.5, z: 1.8 },
      agents: agentsPos,
    };
  }

  importWorldState(state) {
    if (!state || typeof state !== 'object') return;
    if (typeof state.timeOfDay === 'number') this.applyTimeOfDay(state.timeOfDay);
    if (Array.isArray(state.edits)) {
      state.edits.forEach(([x, y, z, type]) => this.setBlock(x, y, z, type, { record: true, fx: false }));
      this._rebuildVoxelMeshes();
    }
    if (state.human) {
      const hx = clamp(state.human.x ?? 3.2, WORLD_MIN + 2, WORLD_MAX - 2);
      const hz = clamp(state.human.z ?? 4.2, WORLD_MIN + 2, WORLD_MAX - 2);
      this.human.pos.set(hx, this.getWalkableY(hx, hz, 20), hz);
      if (typeof state.human.yaw === 'number') this.human.yaw = state.human.yaw;
    }
    if (state.ai && this.agents.has('nova')) {
      const ax = clamp(state.ai.x ?? -0.2, WORLD_MIN + 2, WORLD_MAX - 2);
      const az = clamp(state.ai.z ?? 1.8, WORLD_MIN + 2, WORLD_MAX - 2);
      this.agents.get('nova').pos.set(ax, this.getWalkableY(ax, az, 20), az);
    }
    if (state.agents && typeof state.agents === 'object') {
      for (const [id, p] of Object.entries(state.agents)) {
        const a = this.agents.get(id);
        if (a && p) {
          const ax = clamp(p.x ?? 0, WORLD_MIN + 2, WORLD_MAX - 2);
          const az = clamp(p.z ?? 2, WORLD_MIN + 2, WORLD_MAX - 2);
          a.pos.set(ax, this.getWalkableY(ax, az, 20), az);
        }
      }
    }
  }

  getTelemetry() {
    const agentsMap = {};
    for (const a of this.getAgentList()) agentsMap[a.id] = a;
    const nova = agentsMap.nova || { x: 0, y: 2.5, z: 0, activity: 'idle', following: false, build_queue: 0 };
    return {
      human: {
        x: Number(this.human.pos.x.toFixed(1)),
        y: Number(this.human.pos.y.toFixed(1)),
        z: Number(this.human.pos.z.toFixed(1)),
      },
      ai: nova,
      agents: agentsMap,
      agent_count: this.agents.size,
      edits_count: this.edits.size,
      time_of_day: Number(this.timeOfDay.toFixed(2)),
      places: {
        player_cabin: [-6, -4],
        nova_workshop: [-6, 6],
        village_square: [3, 5],
        river_bridge: [11, 1],
      },
    };
  }

  // --- Frame Tick ---
  step(onTickHook) {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    if (this.autoCycleTime) {
      // Gentle real-world day/night (~16 min full day)
      this.applyTimeOfDay(this.timeOfDay + dt * 0.025);
    }

    this._updateHuman(dt);
    this._updateAI(dt);
    this._updateClouds(dt);
    this._updateParticles(dt);

    if (this.dirtyMeshes) this._rebuildVoxelMeshes();
    if (onTickHook) onTickHook(dt, this.elapsed);

    this._updateCamera(dt);
    this._updateRaycast();
    this.renderer.render(this.scene, this.camera);
    this._projectOverlays();
  }

  _canWalkTo(x, z, footY) {
    if (x < WORLD_MIN + 1 || x > WORLD_MAX - 1 || z < WORLD_MIN + 1 || z > WORLD_MAX - 1) return false;
    // Check 4-corner player AABB radius so camera/eyes stay >= 0.30 blocks away from solid walls (zero hollow clipping!).
    const r = 0.30;
    const chestY = Math.round(footY + 1.0);
    const headY = Math.round(footY + 1.6);
    const footBlockY = Math.round(footY + 0.25);
    const stepHeadY = Math.round(footY + 1.25);
    const corners = [
      [x - r, z - r],
      [x + r, z - r],
      [x - r, z + r],
      [x + r, z + r],
    ];
    for (const [cx, cz] of corners) {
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
        const fx = -Math.sin(this.camYaw);
        const fz = -Math.cos(this.camYaw);
        const rx = Math.cos(this.camYaw);
        const rz = -Math.sin(this.camYaw);
        mx = fx * (fwd - bwd) + rx * (rgt - lft);
        mz = fz * (fwd - bwd) + rz * (rgt - lft);
      }
    }
    const speed = this.keys.has('shift') ? 6.8 : 4.5;
    let moving = false;
    if (Math.hypot(mx, mz) > 0.01) {
      const len = Math.hypot(mx, mz);
      mx /= len; mz /= len;
      const nx = this.human.pos.x + mx * speed * dt;
      const nz = this.human.pos.z + mz * speed * dt;
      if (this._canWalkTo(nx, this.human.pos.z, this.human.pos.y)) this.human.pos.x = nx;
      if (this._canWalkTo(this.human.pos.x, nz, this.human.pos.y)) this.human.pos.z = nz;
      if (this.cameraMode === 'thirdperson') this.human.yaw = Math.atan2(mx, mz);
      moving = true;
    }

    // Gravity & ground surface snapping
    const groundY = this.getWalkableY(this.human.pos.x, this.human.pos.z, this.human.pos.y);
    if (!this.human.onGround || this.human.pos.y > groundY + 0.08) {
      this.human.velY -= 22.0 * dt;
      this.human.pos.y += this.human.velY * dt;
      if (this.human.pos.y <= groundY) {
        this.human.pos.y = groundY;
        this.human.velY = 0;
        this.human.onGround = true;
      }
    } else {
      this.human.pos.y = lerp(this.human.pos.y, groundY, Math.min(1, dt * 16));
      this.human.onGround = true;
    }

    // Animations
    const p = this.human.parts;
    if (moving) {
      this.human.walkPhase += dt * 11;
      const sw = Math.sin(this.human.walkPhase) * 0.58;
      p.leftLeg.rotation.x = -sw; p.rightLeg.rotation.x = sw;
      p.leftArm.rotation.x = sw;
      if (this.human.swingTimer <= 0) p.rightArm.rotation.x = -sw;
    } else {
      p.leftLeg.rotation.x *= 0.82; p.rightLeg.rotation.x *= 0.82;
      p.leftArm.rotation.x *= 0.82;
      if (this.human.swingTimer <= 0) p.rightArm.rotation.x *= 0.82;
    }
    if (this.human.swingTimer > 0) {
      this.human.swingTimer -= dt;
      p.rightArm.rotation.x = -1.1 - Math.sin(this.human.swingTimer * 24) * 0.7;
    }
    this.human.group.position.copy(this.human.pos);
    this.human.group.rotation.y = this.human.yaw;
    this.human.group.visible = this.cameraMode !== 'firstperson';

    if (this.human.bubbleTimer > 0) {
      this.human.bubbleTimer -= dt;
      if (this.human.bubbleTimer <= 0) this.human.bubbleEl.classList.add('hidden');
    }
  }

  _updateAI(dt) {
    for (const a of this.agents.values()) {
      this._updateSingleAgent(a, dt);
    }
  }

  _updateSingleAgent(a, dt) {
    // 1. Process embodied build queue (walk near, look at block, swing arm, place/break!)
    if (a.buildQueue.length > 0) {
      const job = a.buildQueue[0];
      const dist = Math.hypot(job.x - a.pos.x, job.z - a.pos.z);
      if (dist > 6.5) {
        a.target = { x: job.x + (a.pos.x > job.x ? 2.5 : -2.5), z: job.z + (a.pos.z > job.z ? 2.5 : -2.5) };
        a.activity = 'walking_to_build';
        a.stuckTimer = (a.stuckTimer || 0) + dt;
        if (a.stuckTimer > 1.2) {
          a.target = null;
          a.stuckTimer = 0;
          this._execBuildJob(a, job);
        }
      } else {
        a.target = null;
        a.stuckTimer = 0;
        a.activity = 'building';
        this.aiLookAt(job.x, job.z, a.id);
        a.buildCooldown -= dt;
        if (a.buildCooldown <= 0) this._execBuildJob(a, job);
      }
    } else if (a.following) {
      const dist = Math.hypot(this.human.pos.x - a.pos.x, this.human.pos.z - a.pos.z);
      if (dist > 3.2) {
        a.target = { x: this.human.pos.x, z: this.human.pos.z };
        a.activity = 'following';
      } else {
        a.target = null;
        this.aiLookAtHuman(a.id);
        a.activity = 'beside_you';
      }
    } else if (!a.target) {
      a.wanderCooldown -= dt;
      if (a.wanderCooldown <= 0) {
        a.wanderCooldown = 4.5 + Math.random() * 5.0;
        if (Math.random() < 0.7) {
          const spots = [
            { x: 2.5, z: 3.5 }, { x: 0.2, z: 1.0 }, { x: 6.5, z: 1.0 },
            { x: -1.5, z: 5.5 }, { x: -2.0, z: -1.0 },
          ];
          const pick = spots[Math.floor(Math.random() * spots.length)];
          a.target = { x: pick.x + (Math.random() - 0.5) * 2.4, z: pick.z + (Math.random() - 0.5) * 2.4 };
          a.activity = 'strolling';
        } else {
          a.activity = 'idle';
        }
      }
    }

    let moving = false;
    if (a.target) {
      const dx = a.target.x - a.pos.x;
      const dz = a.target.z - a.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.35) {
        const baseAngle = Math.atan2(dx, dz);
        const step = a.speed * dt;
        const offsets = [0, 0.65, -0.65, 1.3, -1.3, 1.95, -1.95];
        let moved = false;
        const inPit = a.pos.y < 1.9;
        const urgentMove = a.following || a.activity === 'walking' || a.activity === 'walking_to_build';
        const onRoof = a.pos.y > 4.5 && a.activity !== 'strolling';
        for (const off of offsets) {
          const ang = baseAngle + off;
          const nx = a.pos.x + Math.sin(ang) * step;
          const nz = a.pos.z + Math.cos(ang) * step;
          const lookX = a.pos.x + Math.sin(ang) * 0.72;
          const lookZ = a.pos.z + Math.cos(ang) * 0.72;
          if (!this._canWalkTo(nx, nz, a.pos.y)) continue;
          const aheadY = this.getWalkableY(lookX, lookZ, a.pos.y + 0.9);
          const aheadIsWater = this.getBlock(lookX, 1, lookZ) === 'water';
          // Only avoid water/drops during casual strolling — never freeze an AI on top of a roof or across a river!
          if (!inPit && !urgentMove && (aheadIsWater || aheadY < a.pos.y - 1.5)) continue;
          if (!inPit && !onRoof && a.activity === 'strolling' && aheadIsWater) continue;
          a.pos.x = nx;
          a.pos.z = nz;
          a.yaw = ang;
          if (a.onGround && aheadY > a.pos.y + 0.35 && aheadY <= a.pos.y + 1.35) {
            a.velY = 8.4;
            a.onGround = false;
          }
          moved = true;
          moving = true;
          break;
        }
        // If even fan steering is blocked (e.g. narrow ledge/roof lip), step straight toward target & drop/jump cleanly
        if (!moved && urgentMove) {
          const fx = a.pos.x + Math.sin(baseAngle) * step;
          const fz = a.pos.z + Math.cos(baseAngle) * step;
          if (this._canWalkTo(fx, fz, a.pos.y)) {
            a.pos.x = fx;
            a.pos.z = fz;
            a.yaw = baseAngle;
            moving = true;
          }
        }
        if (!a.lastCheckPos) a.lastCheckPos = { x: a.pos.x, z: a.pos.z, t: 0 };
        a.lastCheckPos.t += dt;
        if (a.lastCheckPos.t > 0.7) {
          const disp = Math.hypot(a.pos.x - a.lastCheckPos.x, a.pos.z - a.lastCheckPos.z);
          a.lastCheckPos = { x: a.pos.x, z: a.pos.z, t: 0 };
          if ((disp < 0.3 || !moved) && a.onGround) {
            a.velY = 8.6;
            a.onGround = false;
            const sideAng = baseAngle + (Math.random() > 0.5 ? 1.57 : -1.57);
            const sx = a.pos.x + Math.sin(sideAng) * 0.45;
            const sz = a.pos.z + Math.cos(sideAng) * 0.45;
            if (this._canWalkTo(sx, sz, a.pos.y)) { a.pos.x = sx; a.pos.z = sz; }
          }
        }
        if (inPit && a.onGround) { a.velY = 8.4; a.onGround = false; }
      } else {
        a.target = null;
        if (a.buildQueue.length === 0) a.activity = 'idle';
      }
    }

    // Gentle agent-to-agent personal space separation so two AIs never clip into each other
    for (const other of this.agents.values()) {
      if (other.id === a.id) continue;
      const sx = a.pos.x - other.pos.x;
      const sz = a.pos.z - other.pos.z;
      const sd = Math.hypot(sx, sz);
      if (sd > 0.001 && sd < 1.15) {
        const push = (1.15 - sd) * 2.2 * dt;
        const px = a.pos.x + (sx / sd) * push;
        const pz = a.pos.z + (sz / sd) * push;
        if (this._canWalkTo(px, pz, a.pos.y)) { a.pos.x = px; a.pos.z = pz; }
      }
    }

    const groundY = this.getWalkableY(a.pos.x, a.pos.z, a.pos.y);
    if (!a.onGround || a.pos.y > groundY + 0.08) {
      a.velY -= 22.0 * dt;
      a.pos.y += a.velY * dt;
      if (a.pos.y <= groundY) { a.pos.y = groundY; a.velY = 0; a.onGround = true; }
    } else {
      a.pos.y = lerp(a.pos.y, groundY, Math.min(1, dt * 14));
      a.onGround = true;
    }

    const p = a.parts;
    if (moving) {
      a.walkPhase += dt * 9.5;
      const sw = Math.sin(a.walkPhase) * 0.52;
      p.leftLeg.rotation.x = -sw; p.rightLeg.rotation.x = sw;
      p.leftArm.rotation.x = sw;
      if (a.swingTimer <= 0 && a.waveTimer <= 0) p.rightArm.rotation.x = -sw;
    } else {
      p.leftLeg.rotation.x *= 0.84; p.rightLeg.rotation.x *= 0.84;
      p.leftArm.rotation.x *= 0.84;
      if (a.swingTimer <= 0 && a.waveTimer <= 0) p.rightArm.rotation.x *= 0.84;
    }

    if (a.swingTimer > 0) {
      a.swingTimer -= dt;
      p.rightArm.rotation.x = -1.05 - Math.sin(a.swingTimer * 24) * 0.65;
    } else if (a.waveTimer > 0) {
      a.waveTimer -= dt;
      p.rightArm.rotation.x = -2.4;
      p.rightArm.rotation.z = Math.sin(this.elapsed * 14) * 0.3;
    } else {
      p.rightArm.rotation.z *= 0.8;
    }

    a.group.position.copy(a.pos);
    a.group.rotation.y = a.yaw;

    if (a.bubbleTimer > 0) {
      a.bubbleTimer -= dt;
      if (a.bubbleTimer <= 0) a.bubbleEl.classList.add('hidden');
    }
  }

  _updateCamera() {
    if (this.cameraMode === 'firstperson') {
      const eye = new THREE.Vector3(this.human.pos.x, this.human.pos.y + 1.56, this.human.pos.z);
      this.camera.position.copy(eye);
      const look = new THREE.Vector3(
        eye.x - Math.sin(this.camYaw) * Math.cos(this.camPitch),
        eye.y - Math.sin(this.camPitch),
        eye.z - Math.cos(this.camYaw) * Math.cos(this.camPitch)
      );
      this.camera.lookAt(look);
      this.human.yaw = this.camYaw + Math.PI;
    } else {
      const pivot = new THREE.Vector3(this.human.pos.x, this.human.pos.y + 1.85, this.human.pos.z);
      const dirX = Math.sin(this.camYaw) * Math.cos(this.camPitch);
      const dirY = Math.sin(this.camPitch);
      const dirZ = Math.cos(this.camYaw) * Math.cos(this.camPitch);
      // March ray from player to camera; pull in before any solid block to prevent 3rd-person wall clipping!
      let dist = this.camDist;
      for (let d = 0.6; d <= this.camDist; d += 0.28) {
        const tx = pivot.x + dirX * d;
        const ty = pivot.y + dirY * d;
        const tz = pivot.z + dirZ * d;
        if (this.isSolidAt(tx, Math.round(ty), tz)) {
          dist = Math.max(0.85, d - 0.38);
          break;
        }
      }
      this.camera.position.set(
        pivot.x + dirX * dist,
        Math.max(1.8, pivot.y + dirY * dist),
        pivot.z + dirZ * dist
      );
      this.camera.lookAt(pivot);
    }
  }

  _updateClouds(dt) {
    for (const c of this.clouds) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 130) c.position.x = -130;
    }
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= 16 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 6;
      p.mesh.rotation.y += dt * 5;
    }
  }

  _project(v3) {
    const v = v3.clone().project(this.camera);
    if (v.z > 1) return null;
    return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight };
  }

  _projectOverlays() {
    for (const a of this.agents.values()) {
      if (a.tagEl) {
        const tp = this._project(new THREE.Vector3(a.pos.x, a.pos.y + 2.15, a.pos.z));
        if (tp) {
          a.tagEl.style.display = 'block';
          a.tagEl.style.transform = `translate(${tp.x}px, ${tp.y}px) translate(-50%, -100%)`;
        } else {
          a.tagEl.style.display = 'none';
        }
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
  }
}
