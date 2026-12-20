// Living Human Society: Farmers, Scientists, Masons, Teacher, Kids going to school,
// daily village rhythm (school / play / market / home), births, and graduation into adult jobs!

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
    const body = makeBox(0.72, 0.56, 0.96, 0xf1f5f9, 0.95); body.position.y = 0.58; body.castShadow = true;
    head = makeBox(0.42, 0.4, 0.44, 0xded3c1); head.position.set(0, 0.72, 0.56); head.castShadow = true;
    const woolCap = makeBox(0.46, 0.14, 0.38, 0xf8fafc); woolCap.position.set(0, 0.22, -0.02); head.add(woolCap);
    for (const [lx, lz] of [[-0.22, -0.32], [0.22, -0.32], [-0.22, 0.32], [0.22, 0.32]]) {
      const leg = makeBox(0.18, 0.36, 0.18, 0x475569); leg.position.set(lx, 0.18, lz); leg.castShadow = true;
      g.add(leg); legs.push(leg);
    }
    g.add(body, head);
  } else if (kind === 'dog') {
    const body = makeBox(0.46, 0.38, 0.76, 0xd99b43); body.position.y = 0.46; body.castShadow = true;
    head = makeBox(0.42, 0.38, 0.42, 0xe5ab54); head.position.set(0, 0.66, 0.46); head.castShadow = true;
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
    const body = makeBox(0.68, 0.52, 0.92, 0xf5a3b0); body.position.y = 0.52; body.castShadow = true;
    head = makeBox(0.48, 0.44, 0.44, 0xf7b2be); head.position.set(0, 0.62, 0.56); head.castShadow = true;
    const snout = makeBox(0.26, 0.18, 0.1, 0xe88a9a); snout.position.set(0, -0.06, 0.25); head.add(snout);
    for (const [lx, lz] of [[-0.2, -0.3], [0.2, -0.3], [-0.2, 0.3], [0.2, 0.3]]) {
      const leg = makeBox(0.18, 0.28, 0.18, 0xee96a4); leg.position.set(lx, 0.14, lz); leg.castShadow = true;
      g.add(leg); legs.push(leg);
    }
    g.add(body, head);
  } else if (kind === 'cow') {
    const body = makeBox(0.8, 0.68, 1.15, 0x5c3e2b); body.position.y = 0.68; body.castShadow = true;
    const patch = makeBox(0.82, 0.28, 0.42, 0xf1f5f9); patch.position.set(0, 0.08, 0.08); body.add(patch);
    head = makeBox(0.48, 0.46, 0.42, 0x5c3e2b); head.position.set(0, 0.9, 0.68); head.castShadow = true;
    const muzzle = makeBox(0.36, 0.22, 0.14, 0xe2c7b8); muzzle.position.set(0, -0.1, 0.22); head.add(muzzle);
    for (const [lx, lz] of [[-0.24, -0.38], [0.24, -0.38], [-0.24, 0.38], [0.24, 0.38]]) {
      const leg = makeBox(0.2, 0.42, 0.2, 0x473021); leg.position.set(lx, 0.21, lz); leg.castShadow = true;
      g.add(leg); legs.push(leg);
    }
    g.add(body, head);
  } else {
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

function attachJobProp(g, armR, job, isGuard) {
  const extras = [];
  if (isGuard) {
    const spear = makeBox(0.06, 1.9, 0.06, 0x5c3e2b); spear.position.set(0.46, 1.15, 0.12);
    const tip = makeBox(0.12, 0.28, 0.06, 0xcbd5e1); tip.position.set(0.46, 2.2, 0.12);
    g.add(spear, tip); extras.push([g, spear], [g, tip]);
  } else if (job === 'farmer') {
    const handle = makeBox(0.06, 1.15, 0.06, 0x7c5333); handle.position.set(0, -0.35, 0.26); handle.rotation.x = 0.6;
    const blade = makeBox(0.28, 0.08, 0.08, 0x94a3b8); blade.position.set(0, -0.78, 0.52);
    armR.add(handle, blade); extras.push([armR, handle], [armR, blade]);
  } else if (job === 'scientist') {
    const glassMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const rim = makeBox(0.44, 0.04, 0.04, 0x1e293b); rim.position.set(0, 1.54, 0.25);
    const tablet = makeBox(0.26, 0.04, 0.34, 0x0ea5e9); tablet.position.set(0, -0.25, 0.22);
    const gl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.18), glassMat); gl.position.set(0, 0.025, 0); tablet.add(gl);
    g.add(rim); armR.add(tablet); extras.push([g, rim], [armR, tablet]);
  } else if (job === 'mason') {
    const shaft = makeBox(0.07, 0.85, 0.07, 0x6b4423); shaft.position.set(0, -0.32, 0.2); shaft.rotation.x = 0.5;
    const headTool = makeBox(0.38, 0.14, 0.14, 0x64748b); headTool.position.set(0, -0.62, 0.38);
    armR.add(shaft, headTool); extras.push([armR, shaft], [armR, headTool]);
  } else if (job === 'teacher') {
    const rim = makeBox(0.44, 0.04, 0.04, 0x451a03); rim.position.set(0, 1.54, 0.25);
    const scroll = makeBox(0.22, 0.08, 0.36, 0xfef3c7); scroll.position.set(0, -0.26, 0.22);
    const rod = makeBox(0.05, 0.85, 0.05, 0x92400e); rod.position.set(0, -0.38, 0.28); rod.rotation.x = 0.7;
    g.add(rim); armR.add(scroll, rod); extras.push([g, rim], [armR, scroll], [armR, rod]);
  }
  return extras;
}

function createVillagerMesh({ robe, sash, hair, hatColor, isGuard = false, job = '', stage = 'adult' }) {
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
  const eyeSz = stage === 'child' ? 0.09 : 0.07;
  const eL = new THREE.Mesh(new THREE.BoxGeometry(eyeSz, eyeSz, 0.02), eyeMat); eL.position.set(-0.1, 1.52, 0.235);
  const eR = new THREE.Mesh(new THREE.BoxGeometry(eyeSz, eyeSz, 0.02), eyeMat); eR.position.set(0.1, 1.52, 0.235);
  g.add(skirt, torso, belt, armL, armR, head, topHair, bun, eL, eR);

  if (hatColor) {
    const brim = makeBox(0.76, 0.08, 0.76, hatColor); brim.position.y = 1.82; g.add(brim);
  }
  let backpack = null;
  if (stage === 'child') {
    backpack = makeBox(0.4, 0.42, 0.2, sash);
    backpack.position.set(0, 0.96, -0.24);
    g.add(backpack);
    g.scale.setScalar(0.64);
  }
  const propExtras = attachJobProp(g, armR, job, isGuard);
  return { group: g, armL, armR, skirt, backpack, propExtras };
}

const CHILD_NAMES = [
  '陈小禾', '赵小满', '李小星', '吴小雨', '孙小安', '郑小舟', '钱小暖', '冯小云',
  '许小果', '沈小灯', '何小桥', '宋小风', '韩小糖', '曹小苗', '徐小溪', '朱小乐',
];
const CHILD_PALETTE = [
  [0xf59e0b, 0xb45309], [0x38bdf8, 0x0369a1], [0x34d399, 0x047857],
  [0xfb7185, 0xbe123c], [0xa78bfa, 0x6d28d9], [0xfbbf24, 0x92400e],
];
const SCHOOL_SEATS = [
  [17, -37.2], [19, -37.2], [23, -37.2], [25, -37.2],
  [17, -39.0], [19, -39.0], [23, -39.0], [25, -39.0],
];
const PHASE_META = {
  school: { label: '上课', icon: '📚' },
  play: { label: '课间', icon: '⚽' },
  market: { label: '集市', icon: '🏮' },
  home: { label: '归家', icon: '🏡' },
};
const JOB_META = {
  farmer: { label: '农夫', icon: '🌾', homeX: 22, homeZ: 20, r: 4, res: '粮食', place: '丰收农场',
    lines: ['小麦长势真好！+1 粮食', '翻完这块地再去浇水～', '大风车转起来喽！'] },
  scientist: { label: '科学家', icon: '💡', homeX: -20, homeZ: 17, r: 4.5, res: '科技', place: '格物科学院',
    lines: ['风车齿轮效率提升了！+1 科技', '正在测绘桑海城水利图。', '学堂教的知识真管用！'] },
  mason: { label: '工匠', icon: '🪵', homeX: -8, homeZ: -38, r: 4, res: '建材', place: '桑海工坊',
    lines: ['打磨完一块青石料！+1 建材', '榫卯结构最结实啦！', '需要扩建新民居随时喊我。'] },
};

export class LivingWorld {
  constructor(engine) {
    this.engine = engine;
    this.group = new THREE.Group();
    engine.scene.add(this.group);
    this.animals = [];
    this.villagers = [];
    this.resources = { food: 12, materials: 20, science: 5 };
    this.housingCap = 24;
    this.births = 0;
    this.graduates = 0;
    this.lifeClock = 0; // 0..100s village life rhythm independent of locked sun
    this.phase = 'school';
    this.birthTimer = 26;
    this.nameCursor = 0;
    this.windmillBlades = null;
    this._spawnWindmillBlades();
    this._spawnDefaults();
  }

  _spawnWindmillBlades() {
    const hub = new THREE.Group();
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x5c3e2b, roughness: 0.9 });
    const sailMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.88, side: THREE.DoubleSide });
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 1.5), beamMat);
    cap.position.z = 0.65;
    hub.add(cap);
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (i * Math.PI) / 2;
      const spar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.2, 0.18), beamMat);
      spar.position.y = 2.1;
      const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.92, 3.0, 0.06), sailMat);
      cloth.position.set(0.55, 2.45, 0.04);
      arm.add(spar, cloth);
      hub.add(arm);
    }
    hub.position.set(29, 10.6, 12.25);
    this.group.add(hub);
    this.windmillBlades = hub;
  }

  _tagText(v) {
    if (v.faction === 'rival') return `⚔️ ${v.name}`;
    if (v.stage === 'child') return `🎒 ${v.name}(${v.age}岁)`;
    if (v.job === 'farmer') return `🌾 ${v.name}`;
    if (v.job === 'scientist') return `💡 ${v.name}`;
    if (v.job === 'mason') return `🪵 ${v.name}`;
    if (v.job === 'teacher') return `📚 ${v.name}`;
    return v.name;
  }

  _addVillager(spec) {
    const stage = spec.stage || 'adult';
    const m = createVillagerMesh({ ...spec, stage });
    const y = this.engine.getWalkableY(spec.x, spec.z, 30);
    m.group.position.set(spec.x, y, spec.z);
    this.group.add(m.group);

    const v = {
      ...spec, ...m, stage,
      age: spec.age ?? (stage === 'child' ? 7 : 26),
      studyTicks: spec.studyTicks ?? 0,
      dynamic: Boolean(spec.dynamic),
      homeX: spec.x, homeZ: spec.z, x: spec.x, y, z: spec.z, yaw: Math.random() * Math.PI * 2,
      target: null, wait: 1 + Math.random() * 3, stuckTimer: 0,
      workTimer: 0, workCooldown: 7 + Math.random() * 6,
      chatCooldown: 5 + Math.random() * 14, bubbleTimer: 0, phase: Math.random() * 6,
    };

    const tagEl = document.createElement('div');
    tagEl.className = spec.faction === 'rival' ? 'npc-tag rival' : 'npc-tag';
    tagEl.textContent = this._tagText(v);
    this.engine.overlayEl.appendChild(tagEl);

    const bubbleEl = document.createElement('div');
    bubbleEl.className = spec.faction === 'rival' ? 'speech-bubble npc-bubble rival hidden' : 'speech-bubble npc-bubble hidden';
    this.engine.overlayEl.appendChild(bubbleEl);

    v.tagEl = tagEl;
    v.bubbleEl = bubbleEl;
    this.villagers.push(v);
    return v;
  }

  _spawnDefaults() {
    const animalSpecs = [
      ['sheep', -2, 6, 6], ['sheep', -14, -4, 7], ['sheep', 2, -10, 6], ['sheep', 20, 22, 6],
      ['dog', 4, 4, 8], ['dog', 21, -33, 5],
      ['cow', -18, 2, 7], ['cow', 22, 24, 6],
      ['pig', -14, 10, 6], ['pig', 18, 17, 6],
      ['rabbit', 23, -12, 5], ['rabbit', 29, -12, 5], ['rabbit', 20, -34, 4],
    ];
    for (const [kind, hx, hz, radius] of animalSpecs) {
      const m = createAnimalMesh(kind);
      const y = this.engine.getWalkableY(hx, hz, 30);
      m.group.position.set(hx, y, hz);
      this.group.add(m.group);
      this.animals.push({
        kind, ...m, homeX: hx, homeZ: hz, radius, x: hx, y, z: hz,
        yaw: Math.random() * Math.PI * 2, target: null, wait: 1 + Math.random() * 4,
        phase: Math.random() * 6, speed: kind === 'dog' ? 2.8 : kind === 'rabbit' ? 2.4 : 1.35,
      });
    }

    const npcSpecs = [
      // Working Farmers (丰收农场)
      { name: '老农·张', job: 'farmer', x: 21, z: 19, r: 4, robe: 0x8d6e4c, sash: 0xd97706, hair: 0x3f3f46, hatColor: 0xe6c373, lines: JOB_META.farmer.lines },
      { name: '农妇·秀', job: 'farmer', x: 24, z: 21, r: 4, robe: 0x5c8b5e, sash: 0xf59e0b, hair: 0x261f1d, hatColor: 0xd8b467,
        lines: ['刚收了一筐金麦子！', '全村人以后不愁吃啦～', '希望小豆在学堂认真听课。'] },
      // Working Scientists (格物科学院)
      { name: '林博士', job: 'scientist', x: -19, z: 15, r: 4.5, robe: 0xf8fafc, sash: 0x0ea5e9, hair: 0x1e293b, lines: JOB_META.scientist.lines },
      { name: '周研究员', job: 'scientist', x: -22, z: 18, r: 4, robe: 0xe0f2fe, sash: 0x6366f1, hair: 0x334155,
        lines: ['光学玻璃折射率刚算出来。', '等孩子们毕业来帮咱们算星图！', '格物致知，慢慢发展～'] },
      // Working Mason / Artisan
      { name: '墨家匠人', job: 'mason', x: -7, z: -38, r: 4, robe: 0x334155, sash: 0x38bdf8, hair: 0x1e293b, lines: JOB_META.mason.lines },
      { name: '石匠·王', job: 'mason', x: -13, z: 13, r: 4, robe: 0x64748b, sash: 0xfbbf24, hair: 0x1e293b,
        lines: ['暖居小院的梁柱真结实。', '敲敲打打，城越建越大！'] },
      // School & Community Heart
      { name: '苏先生', job: 'teacher', x: 21, z: -39.5, r: 1.0, robe: 0x1e3a5f, sash: 0xf59e0b, hair: 0x334155,
        lines: ['同学们坐好，今日学算术与观星！', '天地人和，格物致知～', '谁来说说风车为什么会转？', '下课啦，去操场撒欢吧！'] },
      { name: '林婶', job: 'caregiver', x: 22, z: -46, r: 3.5, robe: 0x9f1239, sash: 0xfde68a, hair: 0x261f1d,
        lines: ['暖居小院可真热闹！', '粮食充足，又有新娃娃要来啦～', '娃娃们放学早点回家吃饭！'] },
      { name: '王阿伯', job: 'vendor', x: 10.5, z: -36, r: 2.5, robe: 0x78350f, sash: 0xfbbf24, hair: 0x94a3b8, hatColor: 0xe7d2a4,
        lines: ['刚出笼的热包子喽！', '小集市连着桑海古城和学堂呢～', '买糖葫芦哄娃娃咯！'] },
      // Ancient City & Manor Residents
      { name: '有间掌柜', x: -13, z: -38, r: 4, robe: 0x7c3f2c, sash: 0xf59e0b, hair: 0x261f1d,
        lines: ['客官里面请～', '今日桑海海风甚好。', '刚沏了热茶，进来坐坐？'] },
      { name: '百草郎中', x: -13, z: -54, r: 4, robe: 0xd1fae5, sash: 0x059669, hair: 0x475569,
        lines: ['清晨采的露草最清香。', '娃娃们健康成长最要紧。'] },
      { name: '儒家学子·明', x: 23, z: -13, r: 4, robe: 0xe2e8f0, sash: 0x3b82f6, hair: 0x1e293b,
        lines: ['君子和而不同。', '北边明德学堂读书声真朗朗！'] },
      { name: '儒家学子·清', x: 28, z: -13, r: 4, robe: 0xf8fafc, sash: 0x0ea5e9, hair: 0x261f1d,
        lines: ['小圣贤庄与农场隔山相望呢。', '顺着曲桥往北便是正殿。'] },
      { name: '城门守卫', x: -13, z: -29, r: 0.8, robe: 0x1e2430, sash: 0xb91c1c, hair: 0x111827, isGuard: true,
        lines: ['桑海古城欢迎贵客。', '城内一切平安！'] },
      { name: '城门守卫', x: -7, z: -29, r: 0.8, robe: 0x1e2430, sash: 0xb91c1c, hair: 0x111827, isGuard: true,
        lines: ['值守中，东边就是烟火集市。'] },
      { name: '老渔翁', x: 6, z: 3, r: 4.5, robe: 0x57534e, sash: 0xd97706, hair: 0xe2e8f0, hatColor: 0xc8a96e,
        lines: ['河水清得很咧～', '村里添了学堂，孩子笑声真好听！'] },
      // Rival Stronghold 「玄铁寨」 NPCs (west frontier x=-56..-38, z=-52..-34)
      { name: '寨主·铁虎', faction: 'rival', x: -43, z: -43, r: 2.5, robe: 0x450a0a, sash: 0xef4444, hair: 0x0f172a, isGuard: true,
        lines: ['哼，那边明德学堂越来越嚣张了！', '盯紧桑海古城的一举一动！', '玄铁寨的地盘，谁敢乱闯？'] },
      { name: '哨兵·黑风', faction: 'rival', x: -37, z: -41, r: 0.8, robe: 0x3b0f13, sash: 0xf97316, hair: 0x111827, isGuard: true,
        lines: ['前方敌境，止步！', '再往前走可别怪长矛不认人。'] },
      { name: '铁匠·疤脸', faction: 'rival', job: 'mason', x: -48, z: -37, r: 3.0, robe: 0x27272a, sash: 0xdc2626, hair: 0x18181b,
        lines: ['叮当！再打十副玄铁盾！', '等寨主一声令下就去探探桑海城。'] },
      { name: '斥候·影', faction: 'rival', x: -34, z: -45, r: 3.5, robe: 0x1e1b2e, sash: 0xe11d48, hair: 0x09090b, isGuard: true,
        lines: ['那边农田又丰收了，回去报给寨主……', '别回头，有人在看咱们！'] },
    ];
    npcSpecs.forEach((s) => this._addVillager(s));

    // Starter school children!
    const kids = [
      { name: '张小豆', age: 7, robe: 0xf59e0b, sash: 0xb45309, seatIdx: 0 },
      { name: '林星星', age: 9, robe: 0x38bdf8, sash: 0x0369a1, seatIdx: 1 },
      { name: '周小墨', age: 8, robe: 0x34d399, sash: 0x047857, seatIdx: 2 },
      { name: '王团子', age: 6, robe: 0xfb7185, sash: 0xbe123c, seatIdx: 3 },
    ];
    for (const k of kids) {
      const [sx, sz] = SCHOOL_SEATS[k.seatIdx % SCHOOL_SEATS.length];
      this._addVillager({
        name: k.name, stage: 'child', age: k.age, seatIdx: k.seatIdx,
        x: sx, z: sz, r: 4, robe: k.robe, sash: k.sash, hair: 0x1f1d1d,
        lines: ['之乎者也～', '一加一等于二！', '长大我想当科学家造飞船！', '先生，风车为什么会转？', '下课一起去操场抓蝴蝶！'],
      });
    }
  }

  _pickNeededJob() {
    const counts = { farmer: 0, scientist: 0, mason: 0 };
    for (const v of this.villagers) if (counts[v.job] !== undefined) counts[v.job]++;
    return Object.entries(counts).sort((a, b) => a[1] - b[1])[0][0];
  }

  _emitEvent(text) {
    if (this.engine?.onEvent) this.engine.onEvent('village_event', text);
  }

  _popBubble(v, text, duration = 5.0) {
    v.bubbleEl.textContent = text;
    v.bubbleEl.classList.remove('hidden');
    v.bubbleTimer = duration;
  }

  _friendlyCount() {
    return this.villagers.filter((v) => v.faction !== 'rival').length;
  }

  spawnNewChild(customName = null, silent = false) {
    if (this._friendlyCount() >= this.housingCap && !customName) return null;
    const base = customName || CHILD_NAMES[this.nameCursor % CHILD_NAMES.length];
    const suffix = !customName && this.nameCursor >= CHILD_NAMES.length ? `${Math.floor(this.nameCursor / CHILD_NAMES.length) + 1}` : '';
    const name = `${base}${suffix}`;
    const [robe, sash] = CHILD_PALETTE[this.nameCursor % CHILD_PALETTE.length];
    this.nameCursor++;
    const seatIdx = this.villagers.filter((v) => v.stage === 'child').length;
    const child = this._addVillager({
      name, stage: 'child', age: 6, seatIdx, dynamic: true,
      x: 20 + Math.random() * 4, z: -46.2, r: 4, robe, sash, hair: 0x1f1d1d,
      lines: ['我来明德学堂上学啦！', '这里好多新朋友～', '我要努力长大帮村里干活！'],
    });
    this.births++;
    this.engine?._spawnDebris(child.x, child.y + 1.2, child.z, 0xfde047, 14);
    this._popBubble(child, '大家好！我叫' + name + '～', 6);
    if (!silent) {
      this._emitEvent(`🎉 喜添新丁！「${name}」入住暖居小院，全村人口增至 ${this._friendlyCount()}/${this.housingCap}！`);
    }
    return child;
  }

  _graduateChild(v, forcedJob = null, silent = false) {
    if (v.stage !== 'child') return;
    const job = forcedJob || this._pickNeededJob();
    const meta = JOB_META[job];
    v.stage = 'adult';
    v.job = job;
    v.age = 18;
    v.homeX = meta.homeX + (Math.random() - 0.5) * 3;
    v.homeZ = meta.homeZ + (Math.random() - 0.5) * 3;
    v.r = meta.r;
    v.lines = meta.lines;
    v.workCooldown = 8;
    v.group.scale.setScalar(1.0);
    if (v.backpack) { v.group.remove(v.backpack); v.backpack = null; }
    v.propExtras = attachJobProp(v.group, v.armR, job, false);
    v.tagEl.textContent = this._tagText(v);
    v.target = { x: v.homeX, z: v.homeZ };
    this.graduates++;
    this.engine?._spawnDebris(v.x, v.y + 1.6, v.z, 0x38bdf8, 16);
    this._popBubble(v, `毕业啦！我去${meta.place}报到～`, 6);
    if (!silent) {
      this._emitEvent(`🎓「${v.name}」从明德学堂毕业啦！成为新一名${meta.label}，前往${meta.place}产出${meta.res}！`);
    }
  }

  setPhase(p) {
    if (!PHASE_META[p]) return;
    const ranges = { school: 0.5, play: 39, market: 63, home: 83 };
    this.lifeClock = ranges[p];
    this._applyPhase(p);
  }

  _applyPhase(nextPhase) {
    const prev = this.phase;
    this.phase = nextPhase;
    if (prev !== nextPhase) {
      if (prev === 'school') {
        // Kids finish a lesson! Age up and graduate when ready!
        const kids = this.villagers.filter((v) => v.stage === 'child');
        for (const k of kids) {
          k.studyTicks++;
          k.age = Math.min(17, k.age + 1);
          k.tagEl.textContent = this._tagText(k);
          if (k.studyTicks >= 3) this._graduateChild(k);
        }
      }
      // Route kids immediately toward their next daily activity
      let idx = 0;
      for (const v of this.villagers) {
        if (v.stage !== 'child') continue;
        if (nextPhase === 'school') {
          const [sx, sz] = SCHOOL_SEATS[idx % SCHOOL_SEATS.length];
          v.target = { x: sx, z: sz };
          if (Math.random() < 0.7) this._popBubble(v, '上课铃响啦，快回学堂！', 4.5);
        } else if (nextPhase === 'play') {
          v.target = { x: 17 + Math.random() * 8, z: -34.5 + Math.random() * 2.5 };
          if (Math.random() < 0.7) this._popBubble(v, '下课咯！去操场玩～', 4.5);
        } else if (nextPhase === 'market') {
          v.target = { x: 9.5 + Math.random() * 2.5, z: -39 + Math.random() * 5.5 };
          if (Math.random() < 0.7) this._popBubble(v, '去烟火集市买热包子～', 4.5);
        } else if (nextPhase === 'home') {
          v.target = { x: 16 + Math.random() * 12, z: -46.2 + Math.random() * 1.4 };
          if (Math.random() < 0.7) this._popBubble(v, '放学回暖居小院吃饭咯！', 4.5);
        }
        idx++;
      }
    }
  }

  getVillageStats() {
    const friendly = this.villagers.filter((v) => v.faction !== 'rival');
    const rivals = this.villagers.length - friendly.length;
    const kids = friendly.filter((v) => v.stage === 'child').length;
    const pm = PHASE_META[this.phase] || PHASE_META.school;
    return {
      population: friendly.length,
      housing_cap: this.housingCap,
      kids,
      adults: friendly.length - kids,
      rivals,
      births: this.births,
      graduates: this.graduates,
      phase: this.phase,
      phase_label: pm.label,
      phase_icon: pm.icon,
    };
  }

  exportState() {
    return {
      resources: { ...this.resources },
      housingCap: this.housingCap,
      births: this.births,
      graduates: this.graduates,
      lifeClock: this.lifeClock,
      nameCursor: this.nameCursor,
      villagers: this.villagers.map((v) => ({
        name: v.name, stage: v.stage, job: v.job || '', age: v.age,
        studyTicks: v.studyTicks, dynamic: v.dynamic, robe: v.robe, sash: v.sash,
        x: Number(v.x.toFixed(2)), z: Number(v.z.toFixed(2)),
      })),
    };
  }

  importState(data) {
    if (!data || typeof data !== 'object') return;
    if (data.resources) this.resources = { ...this.resources, ...data.resources };
    if (typeof data.housingCap === 'number') this.housingCap = Math.max(this.housingCap, data.housingCap);
    if (typeof data.births === 'number') this.births = data.births;
    if (typeof data.graduates === 'number') this.graduates = data.graduates;
    if (typeof data.lifeClock === 'number') this.lifeClock = data.lifeClock % 100;
    if (typeof data.nameCursor === 'number') this.nameCursor = data.nameCursor;
    if (Array.isArray(data.villagers)) {
      const byName = new Map(this.villagers.map((v) => [v.name, v]));
      for (const s of data.villagers) {
        if (!s?.name) continue;
        let v = byName.get(s.name);
        if (!v && s.dynamic) {
          v = this.spawnNewChild(s.name, true);
          if (v && typeof s.robe === 'number') byName.set(v.name, v);
        }
        if (v) {
          v.age = s.age ?? v.age;
          v.studyTicks = s.studyTicks ?? v.studyTicks;
          if (s.stage === 'adult' && v.stage === 'child') this._graduateChild(v, s.job || null, true);
          v.tagEl.textContent = this._tagText(v);
        }
      }
    }
  }

  update(dt, elapsed) {
    if (this.windmillBlades) this.windmillBlades.rotation.z -= dt * 0.72;

    // 100s daily rhythm: school (0..38), play (38..62), market (62..82), home (82..100)
    this.lifeClock = (this.lifeClock + dt) % 100;
    const nextPhase = this.lifeClock < 38 ? 'school' : this.lifeClock < 62 ? 'play' : this.lifeClock < 82 ? 'market' : 'home';
    if (nextPhase !== this.phase) this._applyPhase(nextPhase);

    // Automatic organic population growth when food is plentiful and cottages have room!
    if (this.resources.food >= 18 && this._friendlyCount() < this.housingCap) {
      this.birthTimer -= dt;
      if (this.birthTimer <= 0) {
        this.birthTimer = 34;
        this.resources.food -= 10;
        this.spawnNewChild();
      }
    }

    for (const a of this.animals) {
      if (!a.target) {
        a.wait -= dt;
        if (a.wait <= 0) {
          a.wait = 2.5 + Math.random() * 4.5;
          a.target = { x: a.homeX + (Math.random() - 0.5) * a.radius * 2, z: a.homeZ + (Math.random() - 0.5) * a.radius * 2 };
        }
      } else {
        const dx = a.target.x - a.x; const dz = a.target.z - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.3) {
          const step = a.speed * dt;
          const nx = a.x + (dx / dist) * step; const nz = a.z + (dz / dist) * step;
          if (this.engine.getBlock(nx, 1, nz) !== 'water' && !this.engine.isSolidAt(nx, Math.round(a.y + 0.9), nz)) {
            a.x = nx; a.z = nz; a.yaw = Math.atan2(dx, dz);
            a.phase += dt * (a.kind === 'rabbit' ? 14 : 9);
            const sw = Math.sin(a.phase) * 0.5;
            if (a.legs.length === 4) { a.legs[0].rotation.x = sw; a.legs[3].rotation.x = sw; a.legs[1].rotation.x = -sw; a.legs[2].rotation.x = -sw; }
          } else a.target = null;
        } else { a.target = null; a.legs.forEach((l) => (l.rotation.x *= 0.8)); }
      }
      a.y = this.engine.getWalkableY(a.x, a.z, a.y + 1.2);
      a.group.position.set(a.x, a.y + ((a.kind === 'rabbit' && a.target) ? Math.abs(Math.sin(a.phase)) * 0.32 : 0), a.z);
      a.group.rotation.y = a.yaw;
      if (a.tail) a.tail.rotation.y = Math.sin(elapsed * (a.kind === 'dog' ? 10 : 4) + a.homeX) * 0.45;
      if (a.head && !a.target) a.head.rotation.x = Math.sin(elapsed * 1.4 + a.homeZ) * 0.14;
    }

    for (const v of this.villagers) {
      const isChild = v.stage === 'child';
      if (isChild) {
        if (v.target) {
          const dx = v.target.x - v.x; const dz = v.target.z - v.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.45) {
            const spd = this.phase === 'play' ? 2.8 : 2.15;
            const nx = v.x + (dx / dist) * spd * dt;
            const nz = v.z + (dz / dist) * spd * dt;
            if (!this.engine.isSolidAt(nx, Math.round(v.y + 0.8), nz)) {
              v.x = nx; v.z = nz; v.yaw = Math.atan2(dx, dz); v.stuckTimer = 0;
              v.phase += dt * 11;
              v.armL.rotation.x = Math.sin(v.phase) * 0.55;
              v.armR.rotation.x = -Math.sin(v.phase) * 0.55;
            } else {
              v.stuckTimer += dt;
              if (v.stuckTimer > 1.2) { v.x = v.target.x; v.z = v.target.z; v.stuckTimer = 0; }
            }
          } else {
            v.target = null;
            v.armL.rotation.x *= 0.8; v.armR.rotation.x *= 0.8;
            if (this.phase === 'school') v.yaw = Math.PI; // Face North blackboard!
          }
        } else if (this.phase === 'school') {
          v.yaw = Math.PI;
          // Occasionally raise hand enthusiastically in class!
          v.armR.rotation.x = Math.sin(elapsed * 2.2 + v.age * 1.7) > 0.55 ? -2.4 : 0;
          v.armL.rotation.x *= 0.85;
        } else {
          v.wait -= dt;
          if (v.wait <= 0) {
            v.wait = 1.6 + Math.random() * 2.8;
            if (this.phase === 'play') v.target = { x: 16.5 + Math.random() * 9, z: -34.5 + Math.random() * 3 };
            else if (this.phase === 'market') v.target = { x: 9.5 + Math.random() * 2.5, z: -39.5 + Math.random() * 6 };
            else v.target = { x: 16 + Math.random() * 12, z: -46.2 + Math.random() * 1.4 };
          }
        }
      } else if (v.job === 'teacher') {
        v.yaw = 0; // Face South toward students!
        if (this.phase === 'school') {
          v.armR.rotation.x = -1.1 + Math.sin(elapsed * 3.8) * 0.35;
        } else v.armR.rotation.x *= 0.88;
      } else if (v.r > 1.2) {
        if (v.workTimer > 0) {
          v.workTimer -= dt;
          v.armR.rotation.x = -1.0 - Math.sin(elapsed * 12 + v.homeX) * 0.65;
          v.armL.rotation.x *= 0.85;
        } else if (!v.target) {
          v.wait -= dt;
          if (v.wait <= 0) {
            if ((v.job === 'farmer' || v.job === 'scientist' || v.job === 'mason') && Math.random() < 0.65) {
              v.workTimer = 2.6 + Math.random() * 2.0; v.wait = 1.5;
            } else {
              v.wait = 2.5 + Math.random() * 4.5;
              v.target = { x: v.homeX + (Math.random() - 0.5) * v.r * 2, z: v.homeZ + (Math.random() - 0.5) * v.r * 2 };
            }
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
      } else { v.yaw = 0; }

      // Real civilization resource ticks from friendly adult workers only!
      if (v.faction !== 'rival' && v.stage === 'adult' && (v.job === 'farmer' || v.job === 'scientist' || v.job === 'mason')) {
        v.workCooldown -= dt;
        if (v.workCooldown <= 0) {
          v.workCooldown = 10 + Math.random() * 6;
          if (v.job === 'farmer') this.resources.food++;
          else if (v.job === 'scientist') this.resources.science++;
          else if (v.job === 'mason') this.resources.materials++;
        }
      }

      v.y = this.engine.getWalkableY(v.x, v.z, v.y + 1.2);
      const bounce = isChild && v.target && this.phase === 'play' ? Math.abs(Math.sin(v.phase)) * 0.14 : 0;
      v.group.position.set(v.x, v.y + bounce, v.z);
      v.group.rotation.y = v.yaw;

      const playerDist = Math.hypot(this.engine.human.pos.x - v.x, this.engine.human.pos.z - v.z);
      v.chatCooldown -= dt;
      if (v.chatCooldown <= 0 && playerDist < 17 && v.lines?.length) {
        v.chatCooldown = 13 + Math.random() * 14;
        this._popBubble(v, v.lines[Math.floor(Math.random() * v.lines.length)], 4.6);
      }
      if (v.bubbleTimer > 0) { v.bubbleTimer -= dt; if (v.bubbleTimer <= 0) v.bubbleEl.classList.add('hidden'); }
    }
  }

  projectOverlays() {
    for (const v of this.villagers) {
      const dist = Math.hypot(this.engine.human.pos.x - v.x, this.engine.human.pos.z - v.z);
      if (dist > 36) { v.tagEl.style.display = 'none'; continue; }
      const th = v.stage === 'child' ? 1.55 : 2.2;
      const bh = v.stage === 'child' ? 2.0 : 2.65;
      const tp = this.engine._project(new THREE.Vector3(v.x, v.y + th, v.z));
      if (tp) { v.tagEl.style.display = 'block'; v.tagEl.style.transform = `translate(${tp.x}px, ${tp.y}px) translate(-50%, -100%)`; }
      else v.tagEl.style.display = 'none';
      if (v.bubbleTimer > 0) {
        const bp = this.engine._project(new THREE.Vector3(v.x, v.y + bh, v.z));
        if (bp) v.bubbleEl.style.transform = `translate(${bp.x}px, ${bp.y}px) translate(-50%, -100%)`;
      }
    }
  }
}
