// 桑海古城 (《秦时明月》风格大型古代城池) — x=-26..6, z=-62..-30, base terrace y=2
// 含：青石夯土城墙 + 双层角楼 + 宏伟南城门「桑海古城」 + 中央主街与十字坊市 +
// 「有间客栈」「墨家工坊」「百草堂」「桑海城主府(三层飞檐高阁)」+ 黑漆描金 3D 楷书大牌匾！

self.followHuman(false);
self.clearBuildQueue();

const jobs = [];
const put = (x, y, z, t) => jobs.push([x, y, z, t]);
const Y = 2;
const X1 = -26, X2 = 6, Z1 = -62, Z2 = -30;

// 1. Level wide city plateau + stone skirt down to terrain + clear trees above
for (let x = X1; x <= X2; x++) {
  for (let z = Z1; z <= Z2; z++) {
    for (let fy = 0; fy < Y; fy++) {
      if (x === X1 || x === X2 || z === Z1 || z === Z2 || fy === Y - 1) put(x, fy, z, 'stone');
    }
    const isMainNS = (x >= -12 && x <= -8);
    const isMainEW = (z >= -48 && z <= -44);
    put(x, Y, z, (isMainNS || isMainEW) ? 'cobble' : 'path');
    for (let cy = Y + 1; cy <= Y + 18; cy++) put(x, cy, z, null);
  }
}

// Connect main road south to our starter village & villa (z=-29..-12)
for (let z = -29; z <= -12; z++) {
  for (let x = -12; x <= -8; x++) put(x, Y, z, x === -10 ? 'cobble' : 'path');
  if (z % 6 === 0) { put(-13, Y + 1, z, 'lantern'); put(-7, Y + 1, z, 'lantern'); }
}

// 2. Outer Fortress City Walls (stone lower + cobble parapet + battlements)
for (let x = X1; x <= X2; x++) {
  const isGate = (x >= -13 && x <= -7);
  for (let y = Y + 1; y <= Y + 6; y++) {
    if (!isGate) put(x, y, Z2, y <= Y + 2 ? 'cobble' : 'stone');
    put(x, y, Z1, y <= Y + 2 ? 'cobble' : 'stone');
  }
  if (!isGate) { put(x, Y + 7, Z2, (Math.abs(x) % 2 === 0) ? 'cobble' : null); }
  put(x, Y + 7, Z1, (Math.abs(x) % 2 === 0) ? 'cobble' : null);
}
for (let z = Z1; z <= Z2; z++) {
  for (let y = Y + 1; y <= Y + 6; y++) {
    put(X1, y, z, y <= Y + 2 ? 'cobble' : 'stone');
    put(X2, y, z, y <= Y + 2 ? 'cobble' : 'stone');
  }
  put(X1, Y + 7, z, (Math.abs(z) % 2 === 0) ? 'cobble' : null);
  put(X2, Y + 7, z, (Math.abs(z) % 2 === 0) ? 'cobble' : null);
}

// 3. Corner Watchtowers (四角飞檐角楼)
const buildCornerTower = (cx, cz) => {
  for (let x = cx - 2; x <= cx + 2; x++) for (let z = cz - 2; z <= cz + 2; z++) {
    for (let y = Y + 1; y <= Y + 8; y++) {
      const edge = (x === cx - 2 || x === cx + 2 || z === cz - 2 || z === cz + 2);
      if (edge) put(x, y, z, (y >= Y + 7 && (x === cx || z === cz)) ? 'glass' : ((x === cx - 2 || x === cx + 2) && (z === cz - 2 || z === cz + 2) ? 'log' : 'snow'));
    }
    put(x, Y + 9, z, 'roof');
  }
  for (let x = cx - 3; x <= cx + 3; x++) for (let z = cz - 3; z <= cz + 3; z++) {
    if (x === cx - 3 || x === cx + 3 || z === cz - 3 || z === cz + 3) put(x, Y + 9, z, 'roof');
  }
  for (let x = cx - 1; x <= cx + 1; x++) for (let z = cz - 1; z <= cz + 1; z++) put(x, Y + 10, z, 'roof');
  put(cx, Y + 11, cz, 'lantern');
};
buildCornerTower(X1, Z2); buildCornerTower(X2, Z2);
buildCornerTower(X1, Z1); buildCornerTower(X2, Z1);

// 4. Grand South Gatehouse 「桑海古城」 (x=-14..-6, z=-32..-28)
for (let x = -14; x <= -6; x++) {
  for (let y = Y + 1; y <= Y + 7; y++) {
    if (x >= -12 && x <= -8 && y <= Y + 4) continue; // grand arched city gate!
    put(x, y, Z2, (x === -14 || x === -6 || x === -13 || x === -7) ? 'log' : 'stone');
  }
}
for (let x = -15; x <= -5; x++) {
  for (let z = Z2 - 2; z <= Z2 + 2; z++) put(x, Y + 8, z, 'roof');
}
for (let x = -14; x <= -6; x++) {
  for (let z = Z2 - 1; z <= Z2 + 1; z++) {
    const edge = (x === -14 || x === -6 || z === Z2 - 1 || z === Z2 + 1);
    if (edge) put(x, Y + 9, z, 'snow');
    if (edge) put(x, Y + 10, z, (x === -10 || z === Z2) ? 'glass' : 'snow');
  }
}
for (let x = -15; x <= -5; x++) for (let z = Z2 - 2; z <= Z2 + 2; z++) put(x, Y + 11, z, 'roof');
for (let x = -13; x <= -7; x++) put(x, Y + 12, Z2, 'roof');
put(-10, Y + 13, Z2, 'lantern');
put(-13, Y + 3, Z2 + 1, 'lantern'); put(-7, Y + 3, Z2 + 1, 'lantern');

// Streetlamps along avenues
for (const z of [-36, -42, -50]) {
  put(-13, Y + 1, z, 'cobble'); put(-13, Y + 2, z, 'log'); put(-13, Y + 3, z, 'lantern');
  put(-7, Y + 1, z, 'cobble'); put(-7, Y + 2, z, 'log'); put(-7, Y + 3, z, 'lantern');
}

// 5. Central Lotus Pool Plaza (x=-13..-7, z=-49..-43)
for (let x = -12; x <= -8; x++) for (let z = -48; z <= -44; z++) {
  if (Math.abs(x + 10) <= 1 && Math.abs(z + 46) <= 1) put(x, Y, z, 'water');
  else put(x, Y, z, 'cobble');
}
put(-10, Y + 1, -46, 'cobble'); put(-10, Y + 2, -46, 'lantern');

// Reusable Qin-style House Builder
const buildQinHouse = ({ x1, x2, z1, z2, wall, floors, doorDir }) => {
  for (let x = x1; x <= x2; x++) for (let z = z1; z <= z2; z++) put(x, Y, z, 'cobble');
  let curY = Y;
  for (let f = 0; f < floors; f++) {
    const wx1 = x1 + (f > 0 ? 1 : 0); const wx2 = x2 - (f > 0 ? 1 : 0);
    const wz1 = z1 + (f > 0 ? 1 : 0); const wz2 = z2 - (f > 0 ? 1 : 0);
    for (let y = curY + 1; y <= curY + 3; y++) {
      for (let x = wx1; x <= wx2; x++) for (let z = wz1; z <= wz2; z++) {
        const edgeX = (x === wx1 || x === wx2); const edgeZ = (z === wz1 || z === wz2);
        if (!edgeX && !edgeZ) continue;
        const midX = Math.floor((wx1 + wx2) / 2); const midZ = Math.floor((wz1 + wz2) / 2);
        if (f === 0 && y <= curY + 2) {
          if (doorDir === 'east' && x === wx2 && z === midZ) continue;
          if (doorDir === 'west' && x === wx1 && z === midZ) continue;
          if (doorDir === 'south' && z === wz2 && Math.abs(x - midX) <= 1) continue;
        }
        if (edgeX && edgeZ) put(x, y, z, 'log');
        else if (y === curY + 2 && (Math.abs(x - midX) <= 1 || Math.abs(z - midZ) <= 1)) put(x, y, z, 'glass');
        else put(x, y, z, wall);
      }
    }
    // Sweeping eaves roof!
    for (let x = wx1 - 1; x <= wx2 + 1; x++) for (let z = wz1 - 1; z <= wz2 + 1; z++) put(x, curY + 4, z, 'roof');
    curY += 4;
  }
  const midX = Math.floor((x1 + x2) / 2); const midZ = Math.floor((z1 + z2) / 2);
  put(midX, Y + 1, midZ, 'crafting');
  put(midX - 1, Y + 1, z1 + 1, 'bookshelf'); put(midX + 1, Y + 1, z1 + 1, 'bookshelf');
  put(midX, curY + 1, midZ, 'lantern');
};

// Landmark 1: 有间客栈 (West South Block)
buildQinHouse({ x1: -23, x2: -15, z1: -42, z2: -34, wall: 'planks', floors: 2, doorDir: 'east' });
// Landmark 2: 墨家工坊 (East South Block)
buildQinHouse({ x1: -5, x2: 3, z1: -42, z2: -34, wall: 'brick', floors: 2, doorDir: 'west' });
// Landmark 3: 百草堂 (West North Block)
buildQinHouse({ x1: -23, x2: -15, z1: -58, z2: -50, wall: 'snow', floors: 1, doorDir: 'east' });
// Landmark 4: 桑海城主府 (Grand 3-Story Imperial Palace!)
buildQinHouse({ x1: -15, x2: -5, z1: -60, z2: -51, wall: 'snow', floors: 3, doorDir: 'south' });

// Courtyard pine/bamboo touches inside the city
for (const [tx, tz] of [[-24, -47], [4, -47], [-3, -55], [-19, -46], [1, -55]]) {
  for (let y = Y + 1; y <= Y + 5; y++) put(tx, y, tz, y >= Y + 4 ? 'leaves' : 'log');
  put(tx + 1, Y + 4, tz, 'leaves'); put(tx - 1, Y + 4, tz, 'leaves');
  put(tx, Y + 4, tz + 1, 'leaves'); put(tx, Y + 4, tz - 1, 'leaves');
}

// Mount grand glowing gold-on-black lacquer calligraphy plaques!
world.placeSign('sanghai_gate', {
  text: '桑海古城', subtitle: '秦 时 明 月',
  x: -10, y: 12.1, z: -27.7, width: 5.4, height: 1.9, yaw: 0,
  bg: '#16110e', border: '#eab308', color: '#fde047',
});
world.placeSign('youjian_inn', {
  text: '有间客栈',
  x: -14.7, y: 6.1, z: -38, width: 3.4, height: 1.15, yaw: Math.PI / 2,
  bg: '#2b1610', border: '#f59e0b', color: '#fef08a',
});
world.placeSign('mojia_workshop', {
  text: '墨家工坊',
  x: -5.3, y: 6.1, z: -38, width: 3.4, height: 1.15, yaw: -Math.PI / 2,
  bg: '#14171f', border: '#38bdf8', color: '#e0f2fe',
});
world.placeSign('baicaotang', {
  text: '百草堂',
  x: -14.7, y: 5.7, z: -54, width: 2.8, height: 1.0, yaw: Math.PI / 2,
  bg: '#11221b', border: '#34d399', color: '#d1fae5',
});
world.placeSign('sanghai_palace', {
  text: '桑海城主府',
  x: -10, y: 14.5, z: -49.7, width: 4.5, height: 1.5, yaw: 0,
  bg: '#17110e', border: '#eab308', color: '#fde047',
});

let idx = 0;
self.walkTo(-10, -24, 5.2);
self.say('大工程开工！「桑海古城」在北边拔地而起了——青石城墙、四角飞檐角楼、南城门、有间客栈、墨家工坊、百草堂和三层桑海城主府！', 12);

return {
  onUpdate() {
    for (let k = 0; k < 22 && idx < jobs.length; k++, idx++) {
      const [x, y, z, t] = jobs[idx];
      world.setBlock(x, y, z, t);
    }
    if (idx === jobs.length) {
      idx++;
      self.lookAt(-10, -35);
      self.wave();
      self.say('「桑海古城」落成！！快顺着御道去看看城门、有间客栈、墨家工坊和城主府！', 11);
    }
  }
};
