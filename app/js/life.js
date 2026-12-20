// Living Villagers & Cute Voxel Animals for "AI with Human" (runs smoothly alongside Infinite Chunks!).

import * as THREE from 'three';

function makeBox(w, h, d, color, roughness = 0.88) {
  return new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness })
  );
}

function createAnimalMesh(kind) {
  const g = new THREE.Group();
  const legs = [];
  let head = null;
  let tail = null;

  if (kind === 'sheep') {
    const body = makeBox(0.72, 0.56, 0.96, 0xf1f5f9, 0.95);
    body.position.y = 0.58; body.castShadow = true;
    head = makeBox(0.42, 0.4, 0.44, 0xded3c1);
    head.position.set(0, 0.72, 0.56); head.castShadow = true;
    const woolCap = makeBox(0.46, 0.14, 0.38, 0xf8fafc); woolCap.position.set(0, 0.22, -0.02); head.add(woolCap);
    for (const [lx, lz] of [[-0.22, -0.32], [0.22, -0.32], [-0.22, 0.32], [0.22, 0.32]]) {
      const leg = makeBox(0.18, 0.36, 0.18, 0x475569); leg.position.set(lx, 0.18, lz); leg.castShadow = true;
      g.add(leg); legs.push(leg);
    }
    g.add(body, head);
  } else if (kind === 'dog') {
    const body = makeBox(0.46, 0.38, 0.76, 0xd99b43);
    body.position.y = 0.46; body.castShadow = true;
    head = makeBox(0.42, 0.38, 0.42, 0xe5ab54);
    head.position.set(0, 0.66, 0.46); head.castShadow = true;
    const snout = makeBox(0.22, 0.18, 0.22, 0xfef3c7); snout.position.set(0, -0.06, 0.24);
    const nose = makeBox(0.08, 0.06, 0.04, 0x1e293b); nose.position.set(0, 0.04, 0.12); snout.add(nose);
    const earL = makeBox(0.12, 0.16, 0.1, 0xb47328); earL.position.set(-0.15, 0.24, -0.04);
    const earR = makeBox(0.12, 0.16, 0.1, 0xb47328); earR.position.set(0.15, 0.24, -0.04);
    head.add(snout, earL, earR);
    tail = makeBox(0.1, 0.1, 0.36, 0xd99b43); tail.position.set(0, 0.56, -0.5); tail.rotation.x = 0.5;
    for (const [lx, lz] of [[-0.14, -0.26], [0.14, -0.26], [-0.14, 0.26], [0.14, 0.26]]) {
      const leg = makeBox(0.13, 0.3, 0.13, 0xc78936); leg.position.set(lx, 0.15, lz); leg.castShadow = true;
      g.add(leg); legs.push(leg);
    }
    g.add(body, head, tail);
  } else if (kind === 'pig') {
    const body = makeBox(0.68, 0.52, 0.92, 0xf5a3b0);
    body.position.y = 0.52; body.castShadow = true;
    head = makeBox(0.48, 0.44, 0.44, 0xf7b2be); head.position.set(0, 0.62, 0.56); head.castShadow = true;
    const snout = makeBox(0.26, 0.18, 0.1, 0xe88a9a); snout.position.set(0, -0.06, 0.25); head.add(snout);
    for (const [lx, lz] of [[-0.2, -0.3], [0.2, -0.3], [-0.2, 0.3], [0.2, 0.3]]) {
      const leg = makeBox(0.18, 0.28, 0.18, 0xee96a4); leg.position.set(lx, 0.14, lz); leg.castShadow = true;
      g.add(leg); legs.push(leg);
    }
    g.add(body, head);
  } else if (kind === 'cow') {
    const body = makeBox(0.8, 0.68, 1.15, 0x5c3e2b);
    body.position.y = 0.68; body.castShadow = true;
    const patch = makeBox(0.82, 0.28, 0.42, 0xf1f5f9); patch.position.set(0, 0.08, 0.08); body.add(patch);
    head = makeBox(0.48, 0.46, 0.42, 0x5c3e2b); head.position.set(0, 0.9, 0.68); head.castShadow = true;
    const muzzle = makeBox(0.36, 0.22, 0.14, 0xe2c7b8); muzzle.position.set(0, -0.1, 0.22); head.add(muzzle);
    for (const [lx, lz] of [[-0.24, -0.38], [0.24, -0.38], [-0.24, 0.38], [0.24, 0.38]]) {
      const leg = makeBox(0.2, 0.42, 0.2, 0x473021); leg.position.set(lx, 0.21, lz); leg.castShadow = true;
      g.add(leg); legs.push(leg);
    }
    g.add(body, head);
  } else {
    // Tiny cute hopping white rabbit!
    const body = makeBox(0.34, 0.28, 0.42, 0xf8fafc); body.position.y = 0.22; body.castShadow = true;
    head = makeBox(0.28, 0.26, 0.28, 0xffffff); head.position.set(0, 0.38, 0.22); head.castShadow = true;
    const eL = makeBox(0.08, 0.24, 0.08, 0xfce7f3); eL.position.set(-0.08, 0.22, -0.02);
    const eR = makeBox(0.08, 0.24, 0.08, 0xfce7f3); eR.position.set(0.08, 0.22, -0.02);
    head.add(eL, eR);
    tail = makeBox(0.12, 0.12, 0.12, 0xffffff); tail.position.set(0, 0.22, -0.24);
    g.add(body, head, tail);
  }

  return { group: g, legs, head, tail };
}

function createVillagerMesh({ robe, sash, hair, hatColor, isGuard = false }) {
  const g = new THREE.Group();
  const skirt = makeBox(0.56, 0.64, 0.34, robe); skirt.position.y = 0.32; skirt.castShadow = true;
  const torso = makeBox(0.54, 0.64, 0.3, robe); torso.position.y = 0.94; torso.castShadow = true;
  const belt = makeBox(0.57, 0.12, 0.33, sash); belt.position.y = 0.68;
  const armL = makeBox(0.2, 0.58, 0.2, robe); armL.position.set(-0.37, 0.96, 0); armL.castShadow = true;
  const armR = makeBox(0.2, 0.58, 0.2, robe); armR.position.set(0.37, 0.96, 0); armR.castShadow = true;
  const head = makeBox(0.46, 0.46, 0.46, 0xf2c59d); head.position.y = 1.54; head.castShadow = true;
  const topHair = makeBox(0.5, 0.18, 0.5, hair); topHair.position.y = 1.74;
  const bun = makeBox(0.2, 0.16, 0.2, hair); bun.position.y = 1.88;
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
  const eL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.02), eyeMat); eL.position.set(-0.1, 1.52, 0.235);
  const eR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.02), eyeMat); eR.position.set(0.1, 1.52, 0.235);
  g.add(skirt, torso, belt, armL, armR, head, topHair, bun, eL, eR);

  if (hatColor) {
    const brim = makeBox(0.76, 0.08, 0.76, hatColor); brim.position.y = 1.82;
    g.add(brim);
  }
  if (isGuard) {
    const spear = makeBox(0.06, 1.9, 0.06, 0x5c3e2b); spear.position.set(0.46, 1.15, 0.12);
    const tip = makeBox(0.12, 0.28, 0.06, 0xcbd5e1); tip.position.set(0.46, 2.2, 0.12);
    g.add(spear, tip);
  }
  return { group: g, armL, armR, skirt };
}

export class LivingWorld {
  constructor(engine) {
    this.engine = engine;
    this.group = new THREE.Group();
    engine.scene.add(this.group);
    this.animals = [];
    this.villagers = [];
    this._spawnDefaults();
  }

  _spawnDefaults() {
    // 1. Cute Animals around Village, River Meadows, East Mountain & 小圣贤庄!
    const animalSpecs = [
      ['sheep', -2, 6, 6], ['sheep', -14, -4, 7], ['sheep', 2, -10, 6], ['sheep', 16, 6, 8],
      ['dog', 4, 4, 8], ['dog', -10, -25, 7],
      ['cow', -18, 2, 7], ['cow', 19, 10, 8],
      ['pig', -14, 10, 6], ['pig', 14, -6, 6],
      ['rabbit', 23, -12, 5], ['rabbit', 29, -12, 5], ['rabbit', 24, -18, 4],
    ];
    for (const [kind, hx, hz, radius] of animalSpecs) {
      const m = createAnimalMesh(kind);
      const y = this.engine.getWalkableY(hx, hz, 30);
      m.group.position.set(hx, y, hz);
      this.group.add(m.group);
      this.animals.push({
        kind, ...m,
        homeX: hx, homeZ: hz, radius,
        x: hx, y, z: hz, yaw: Math.random() * Math.PI * 2,
        target: null, wait: 1 + Math.random() * 4,
        phase: Math.random() * 6, speed: kind === 'dog' ? 2.8 : kind === 'rabbit' ? 2.4 : 1.35,
      });
    }

    // 2. Named Qin's Moon / Village Villagers (ambient speech bubbles!)
    const npcSpecs = [
      {
        name: '有间掌柜', x: -13, z: -38, r: 4, robe: 0x7c3f2c, sash: 0xf59e0b, hair: 0x261f1d,
        lines: ['客官里面请～', '今日桑海海风甚好。', '刚沏了热茶，进来坐坐？'],
      },
      {
        name: '墨家匠人', x: -7, z: -38, r: 4, robe: 0x334155, sash: 0x38bdf8, hair: 0x1e293b,
        lines: ['这机关榫卯刚校平。', '城墙青石结实得很！', '兼爱非攻，造福百姓。'],
      },
      {
        name: '百草郎中', x: -13, z: -54, r: 4, robe: 0xd1fae5, sash: 0x059669, hair: 0x475569,
        lines: ['清晨采的露草最清香。', '夜深记得添衣莫着凉。'],
      },
      {
        name: '儒家学子·明', x: 23, z: -13, r: 4, robe: 0xe2e8f0, sash: 0x3b82f6, hair: 0x1e293b,
        lines: ['君子和而不同。', '今日微风拂竹，宜读书。', '藏书正殿刚点上暖灯。'],
      },
      {
        name: '儒家学子·清', x: 28, z: -13, r: 4, robe: 0xf8fafc, sash: 0x0ea5e9, hair: 0x261f1d,
        lines: ['小圣贤庄夜色真静啊。', '顺着曲桥往北便是正殿。'],
      },
      {
        name: '城门守卫', x: -13, z: -29, r: 0.8, robe: 0x1e2430, sash: 0xb91c1c, hair: 0x111827, isGuard: true,
        lines: ['桑海古城欢迎贵客。', '城内灯火通明，安心逛吧。'],
      },
      {
        name: '城门守卫', x: -7, z: -29, r: 0.8, robe: 0x1e2430, sash: 0xb91c1c, hair: 0x111827, isGuard: true,
        lines: ['值守中，一切平安。', '往北便是城主府高阁。'],
      },
      {
        name: '老渔翁', x: 6, z: 3, r: 4.5, robe: 0x57534e, sash: 0xd97706, hair: 0xe2e8f0, hatColor: 0xc8a96e,
        lines: ['河水清得很咧～', '这新修的同行亭真气派！'],
      },
      {
        name: '村里阿婶', x: 0, z: 4, r: 5, robe: 0x6b8e6b, sash: 0xfbbf24, hair: 0x292524,
        lines: ['村口晚上越来越热闹啦！', '北边那座古城真是好看。'],
      },
    ];

    for (const s of npcSpecs) {
      const m = createVillagerMesh(s);
      const y = this.engine.getWalkableY(s.x, s.z, 30);
      m.group.position.set(s.x, y, s.z);
      this.group.add(m.group);

      const tagEl = document.createElement('div');
      tagEl.className = 'npc-tag';
      tagEl.textContent = s.name;
      this.engine.overlayEl.appendChild(tagEl);

      const bubbleEl = document.createElement('div');
      bubbleEl.className = 'speech-bubble npc-bubble hidden';
      this.engine.overlayEl.appendChild(bubbleEl);

      this.villagers.push({
        ...s, ...m, tagEl, bubbleEl,
        homeX: s.x, homeZ: s.z, x: s.x, y, z: s.z,
        yaw: Math.random() * Math.PI * 2,
        target: null, wait: 2 + Math.random() * 5,
        chatCooldown: 6 + Math.random() * 14,
        bubbleTimer: 0, phase: Math.random() * 6,
      });
    }
  }

  update(dt, elapsed) {
    // Animals
    for (const a of this.animals) {
      if (!a.target) {
        a.wait -= dt;
        if (a.wait <= 0) {
          a.wait = 2.5 + Math.random() * 4.5;
          a.target = {
            x: a.homeX + (Math.random() - 0.5) * a.radius * 2,
            z: a.homeZ + (Math.random() - 0.5) * a.radius * 2,
          };
        }
      } else {
        const dx = a.target.x - a.x; const dz = a.target.z - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.3) {
          const step = a.speed * dt;
          const nx = a.x + (dx / dist) * step; const nz = a.z + (dz / dist) * step;
          if (this.engine.getBlock(nx, 1, nz) !== 'water' && !this.engine.isSolidAt(nx, Math.round(a.y + 0.9), nz)) {
            a.x = nx; a.z = nz;
            a.yaw = Math.atan2(dx, dz);
            a.phase += dt * (a.kind === 'rabbit' ? 14 : 9);
            const sw = Math.sin(a.phase) * 0.5;
            if (a.legs.length === 4) {
              a.legs[0].rotation.x = sw; a.legs[3].rotation.x = sw;
              a.legs[1].rotation.x = -sw; a.legs[2].rotation.x = -sw;
            }
          } else {
            a.target = null;
          }
        } else {
          a.target = null;
          a.legs.forEach((l) => (l.rotation.x *= 0.8));
        }
      }
      const gy = this.engine.getWalkableY(a.x, a.z, a.y + 1.2);
      const hop = (a.kind === 'rabbit' && a.target) ? Math.abs(Math.sin(a.phase)) * 0.32 : 0;
      a.y = gy;
      a.group.position.set(a.x, a.y + hop, a.z);
      a.group.rotation.y = a.yaw;
      if (a.tail) a.tail.rotation.y = Math.sin(elapsed * (a.kind === 'dog' ? 10 : 4) + a.homeX) * 0.45;
      if (a.head && !a.target) a.head.rotation.x = Math.sin(elapsed * 1.4 + a.homeZ) * 0.14;
    }

    // Villagers
    for (const v of this.villagers) {
      if (v.r > 1.2) {
        if (!v.target) {
          v.wait -= dt;
          if (v.wait <= 0) {
            v.wait = 3.5 + Math.random() * 5.0;
            v.target = {
              x: v.homeX + (Math.random() - 0.5) * v.r * 2,
              z: v.homeZ + (Math.random() - 0.5) * v.r * 2,
            };
          }
        } else {
          const dx = v.target.x - v.x; const dz = v.target.z - v.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.35) {
            const step = 1.65 * dt;
            const nx = v.x + (dx / dist) * step; const nz = v.z + (dz / dist) * step;
            if (this.engine.getBlock(nx, 1, nz) !== 'water' && !this.engine.isSolidAt(nx, Math.round(v.y + 1.1), nz)) {
              v.x = nx; v.z = nz; v.yaw = Math.atan2(dx, dz);
              v.phase += dt * 7;
              v.armL.rotation.x = Math.sin(v.phase) * 0.35;
              v.armR.rotation.x = -Math.sin(v.phase) * 0.35;
            } else v.target = null;
          } else { v.target = null; v.armL.rotation.x *= 0.8; v.armR.rotation.x *= 0.8; }
        }
      } else {
        // Guards face south toward incoming visitors
        v.yaw = 0;
      }
      v.y = this.engine.getWalkableY(v.x, v.z, v.y + 1.2);
      v.group.position.set(v.x, v.y, v.z);
      v.group.rotation.y = v.yaw;

      // Ambient cozy speech bubble only when player is nearby!
      const playerDist = Math.hypot(this.engine.human.pos.x - v.x, this.engine.human.pos.z - v.z);
      v.chatCooldown -= dt;
      if (v.chatCooldown <= 0 && playerDist < 12 && v.lines?.length) {
        v.chatCooldown = 14 + Math.random() * 14;
        v.bubbleEl.textContent = v.lines[Math.floor(Math.random() * v.lines.length)];
        v.bubbleEl.classList.remove('hidden');
        v.bubbleTimer = 4.6;
      }
      if (v.bubbleTimer > 0) {
        v.bubbleTimer -= dt;
        if (v.bubbleTimer <= 0) v.bubbleEl.classList.add('hidden');
      }
    }
  }

  projectOverlays() {
    for (const v of this.villagers) {
      const dist = Math.hypot(this.engine.human.pos.x - v.x, this.engine.human.pos.z - v.z);
      if (dist > 28) { v.tagEl.style.display = 'none'; continue; }
      const tp = this.engine._project(new THREE.Vector3(v.x, v.y + 2.2, v.z));
      if (tp) {
        v.tagEl.style.display = 'block';
        v.tagEl.style.transform = `translate(${tp.x}px, ${tp.y}px) translate(-50%, -100%)`;
      } else v.tagEl.style.display = 'none';
      if (v.bubbleTimer > 0) {
        const bp = this.engine._project(new THREE.Vector3(v.x, v.y + 2.65, v.z));
        if (bp) v.bubbleEl.style.transform = `translate(${bp.x}px, ${bp.y}px) translate(-50%, -100%)`;
      }
    }
  }
}
