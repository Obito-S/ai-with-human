// Procedural 16x16 Minecraft-inspired pixel-art textures (100% offline, zero external assets).

import * as THREE from 'three';

function hash2(x, y, seed = 1) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function makeCanvas(painter) {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  painter(ctx);
  return c;
}

function toTex(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function fillNoise(ctx, base, palette, seed = 1) {
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const r = hash2(x, y, seed);
      const col = r < 0.25 ? palette[0] : r < 0.55 ? base : r < 0.82 ? palette[1] : palette[2];
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

export const BLOCK_DEFS = {
  grass: { label: '草地', icon: '#6da94f', solid: true, hotbar: true },
  dirt: { label: '泥土', icon: '#8f623d', solid: true, hotbar: true },
  cobble: { label: '圆石', icon: '#84898c', solid: true, hotbar: true },
  planks: { label: '木板', icon: '#b88953', solid: true, hotbar: true },
  log: { label: '原木', icon: '#6c4d2e', solid: true, hotbar: true },
  brick: { label: '红砖', icon: '#a6513c', solid: true, hotbar: true },
  glass: { label: '玻璃', icon: '#bfe9fa', solid: true, transparent: true, hotbar: true },
  lantern: { label: '暖灯', icon: '#ffca57', solid: true, emissive: 0xffb347, hotbar: true },
  leaves: { label: '树叶', icon: '#4f8f3f', solid: true, transparent: true, hotbar: true },
  stone: { label: '石头', icon: '#7d8287', solid: true, hotbar: false },
  sand: { label: '沙子', icon: '#dfd19e', solid: true, hotbar: false },
  path: { label: '土路', icon: '#b39562', solid: true, hotbar: false },
  roof: { label: '瓦顶', icon: '#4d5563', solid: true, hotbar: false },
  bookshelf: { label: '书架', icon: '#8d6239', solid: true, hotbar: false },
  crafting: { label: '工作台', icon: '#9c6e42', solid: true, hotbar: false },
  snow: { label: '雪块', icon: '#eef4fa', solid: true, hotbar: false },
  water: { label: '河水', icon: '#3f95d6', solid: false, transparent: true, hotbar: false },
  flower_red: { label: '红花', icon: '#e04f4f', solid: false, deco: true, hotbar: false },
  flower_yellow: { label: '黄花', icon: '#f4c842', solid: false, deco: true, hotbar: false },
};

export const HOTBAR_BLOCKS = Object.entries(BLOCK_DEFS)
  .filter(([, d]) => d.hotbar)
  .map(([id, d]) => ({ id, ...d }));

export function createBlockMaterials() {
  const dirtCanvas = makeCanvas((ctx) => fillNoise(ctx, '#8b5e38', ['#784e2e', '#986942', '#6a462a'], 11));
  const grassTopCanvas = makeCanvas((ctx) => fillNoise(ctx, '#6ba84e', ['#5d9643', '#78b559', '#52873a'], 22));
  const grassSideCanvas = makeCanvas((ctx) => {
    ctx.drawImage(dirtCanvas, 0, 0);
    for (let x = 0; x < 16; x++) {
      const drip = 2 + Math.floor(hash2(x, 3, 29) * 3);
      for (let y = 0; y < drip; y++) {
        const r = hash2(x, y, 31);
        ctx.fillStyle = r < 0.35 ? '#5d9643' : r < 0.72 ? '#6ba84e' : '#7cb85d';
        ctx.fillRect(x, y, 1, 1);
      }
      ctx.fillStyle = '#533920';
      ctx.fillRect(x, drip, 1, 1);
    }
  });
  const stoneCanvas = makeCanvas((ctx) => fillNoise(ctx, '#83878c', ['#73777c', '#91959a', '#696d72'], 41));
  const cobbleCanvas = makeCanvas((ctx) => {
    ctx.fillStyle = '#62666a';
    ctx.fillRect(0, 0, 16, 16);
    const stones = [
      [1, 1, 6, 4, '#8d9196'], [8, 1, 7, 4, '#7d8186'],
      [1, 6, 4, 4, '#7f8388'], [6, 6, 5, 4, '#95999e'], [12, 6, 3, 4, '#787c81'],
      [1, 11, 7, 4, '#91959a'], [9, 11, 6, 4, '#808489'],
    ];
    for (const [sx, sy, w, h, col] of stones) {
      ctx.fillStyle = col;
      ctx.fillRect(sx, sy, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(sx, sy, w, 1);
    }
  });
  const planksCanvas = makeCanvas((ctx) => {
    fillNoise(ctx, '#b98b55', ['#aa7d49', '#c49862', '#9d7242'], 55);
    for (let y = 0; y < 16; y += 4) {
      ctx.fillStyle = '#7e5932';
      ctx.fillRect(0, y, 16, 1);
    }
    ctx.fillStyle = '#7e5932';
    ctx.fillRect(5, 0, 1, 4);
    ctx.fillRect(11, 4, 1, 4);
    ctx.fillRect(3, 8, 1, 4);
    ctx.fillRect(13, 12, 1, 4);
  });
  const logSideCanvas = makeCanvas((ctx) => {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const stripe = x % 3 === 0 ? 0.2 : 0;
        const r = hash2(x, y, 66) - stripe;
        ctx.fillStyle = r < 0.25 ? '#523820' : r < 0.55 ? '#6a4a2d' : '#7b5837';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });
  const logTopCanvas = makeCanvas((ctx) => {
    ctx.fillStyle = '#5a3d22';
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = '#b98b55';
    ctx.fillRect(2, 2, 12, 12);
    ctx.fillStyle = '#9c7141';
    ctx.fillRect(4, 4, 8, 8);
    ctx.fillStyle = '#c49862';
    ctx.fillRect(6, 6, 4, 4);
  });
  const brickCanvas = makeCanvas((ctx) => {
    ctx.fillStyle = '#c8bfb5';
    ctx.fillRect(0, 0, 16, 16);
    for (let row = 0; row < 4; row++) {
      const y = row * 4;
      const offset = row % 2 === 0 ? 0 : 4;
      for (let bx = -4; bx < 16; bx += 8) {
        ctx.fillStyle = hash2(bx + 10, row, 71) > 0.5 ? '#a9513c' : '#964431';
        ctx.fillRect(bx + offset, y, 7, 3);
      }
    }
  });
  const sandCanvas = makeCanvas((ctx) => fillNoise(ctx, '#e2d4a1', ['#d5c690', '#ece0b2', '#cbb982'], 81));
  const pathCanvas = makeCanvas((ctx) => {
    fillNoise(ctx, '#b2935e', ['#9f804e', '#c1a26c', '#917445'], 91);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = '#988875';
      ctx.fillRect(Math.floor(hash2(i, 1, 93) * 14), Math.floor(hash2(i, 2, 93) * 14), 2, 1);
    }
  });
  const roofCanvas = makeCanvas((ctx) => {
    ctx.fillStyle = '#3c424f';
    ctx.fillRect(0, 0, 16, 16);
    for (let row = 0; row < 4; row++) {
      const y = row * 4;
      const off = row % 2 === 0 ? 0 : 2;
      for (let x = -2; x < 16; x += 4) {
        ctx.fillStyle = hash2(x + 5, row, 99) > 0.45 ? '#555d6d' : '#4a5160';
        ctx.fillRect(x + off, y, 3, 3);
      }
    }
  });
  const glassCanvas = makeCanvas((ctx) => {
    ctx.clearRect(0, 0, 16, 16);
    ctx.fillStyle = 'rgba(186, 230, 253, 0.34)';
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(0, 0, 16, 1); ctx.fillRect(0, 15, 16, 1);
    ctx.fillRect(0, 0, 1, 16); ctx.fillRect(15, 0, 1, 16);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillRect(3, 3, 2, 1); ctx.fillRect(4, 2, 2, 1);
    ctx.fillRect(10, 11, 2, 1);
  });
  const leavesCanvas = makeCanvas((ctx) => {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const r = hash2(x, y, 108);
        if (r < 0.14) continue; // airy Minecraft leaf holes!
        ctx.fillStyle = r < 0.42 ? '#3e7a31' : r < 0.72 ? '#4f913f' : '#65ad4e';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });
  const lanternCanvas = makeCanvas((ctx) => {
    ctx.fillStyle = '#333842';
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = '#ff9f2e';
    ctx.fillRect(2, 2, 12, 12);
    ctx.fillStyle = '#ffe58f';
    ctx.fillRect(4, 4, 8, 8);
    ctx.fillStyle = '#fff9db';
    ctx.fillRect(6, 6, 4, 4);
    ctx.fillStyle = '#333842';
    ctx.fillRect(7, 0, 2, 16);
    ctx.fillRect(0, 7, 16, 2);
  });
  const bookshelfCanvas = makeCanvas((ctx) => {
    ctx.drawImage(planksCanvas, 0, 0);
    ctx.fillStyle = '#3b2919';
    ctx.fillRect(1, 2, 14, 5);
    ctx.fillRect(1, 9, 14, 5);
    const cols = ['#c0392b', '#2980b9', '#27ae60', '#d4ac0d', '#8e44ad', '#e67e22'];
    for (let row of [2, 9]) {
      for (let x = 1; x < 15; x += 2) {
        ctx.fillStyle = cols[Math.floor(hash2(x, row, 121) * cols.length)];
        const h = hash2(x, row + 1, 122) > 0.3 ? 5 : 4;
        ctx.fillRect(x, row + (5 - h), 2, h);
      }
    }
  });
  const craftingTopCanvas = makeCanvas((ctx) => {
    ctx.fillStyle = '#8b5e34';
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = '#b98b55';
    ctx.fillRect(1, 1, 14, 14);
    ctx.fillStyle = '#5c3c1e';
    for (const i of [5, 10]) {
      ctx.fillRect(i, 1, 1, 14);
      ctx.fillRect(1, i, 14, 1);
    }
  });
  const snowCanvas = makeCanvas((ctx) => fillNoise(ctx, '#f1f5f9', ['#e2e8f0', '#f8fafc', '#ffffff'], 133));
  const waterCanvas = makeCanvas((ctx) => fillNoise(ctx, '#3e92d4', ['#3585c4', '#4aa1e3', '#5ab0ee'], 144));

  const std = (tex, extra = {}) => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0.0, ...extra });

  const grassSide = toTex(grassSideCanvas);
  const grassTop = toTex(grassTopCanvas);
  const dirt = toTex(dirtCanvas);
  const logSide = toTex(logSideCanvas);
  const logTop = toTex(logTopCanvas);
  const planks = toTex(planksCanvas);

  return {
    // BoxGeometry face order: +x, -x, +y, -y, +z, -z
    grass: [std(grassSide), std(grassSide), std(grassTop), std(dirt), std(grassSide), std(grassSide)],
    dirt: std(dirt),
    stone: std(toTex(stoneCanvas)),
    cobble: std(toTex(cobbleCanvas)),
    planks: std(planks),
    log: [std(logSide), std(logSide), std(logTop), std(logTop), std(logSide), std(logSide)],
    brick: std(toTex(brickCanvas)),
    sand: std(toTex(sandCanvas)),
    path: std(toTex(pathCanvas)),
    roof: std(toTex(roofCanvas)),
    glass: std(toTex(glassCanvas), { transparent: true, opacity: 0.85, roughness: 0.12 }),
    leaves: std(toTex(leavesCanvas), { alphaTest: 0.45, transparent: true }),
    lantern: std(toTex(lanternCanvas), { emissive: 0xffae42, emissiveIntensity: 0.85, roughness: 0.5 }),
    bookshelf: [std(toTex(bookshelfCanvas)), std(toTex(bookshelfCanvas)), std(planks), std(planks), std(toTex(bookshelfCanvas)), std(toTex(bookshelfCanvas))],
    crafting: [std(planks), std(planks), std(toTex(craftingTopCanvas)), std(planks), std(planks), std(planks)],
    snow: std(toTex(snowCanvas)),
    water: new THREE.MeshStandardMaterial({
      map: toTex(waterCanvas),
      transparent: true,
      opacity: 0.72,
      roughness: 0.18,
      metalness: 0.08,
    }),
  };
}
