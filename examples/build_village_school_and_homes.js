// Living Village Expansion: 明德学堂 (村小学 + 操场) & 暖居小院 (两座新民居) & 烟火集市

self.followHuman(false);
self.clearBuildQueue();
const jobs = [];
const put = (x, y, z, t) => jobs.push([x, y, z, t]);

const flattenTerrace = (x1, x2, z1, z2, fy, floorFn) => {
  for (let x = x1; x <= x2; x++) {
    for (let z = z1; z <= z2; z++) {
      const low = Math.max(1, world.getTerrainHeight(x, z));
      for (let y = low; y < fy; y++) {
        if (x === x1 || x === x2 || z === z1 || z === z2 || y === fy - 1) put(x, y, z, 'dirt');
      }
      put(x, fy, z, floorFn(x, z));
    }
  }
};

// Clear headroom cleanly so old trees never poke through classroom or cottages
for (let x = 8; x <= 30; x++) {
  for (let z = -52; z <= -30; z++) {
    for (let y = 3; y <= 10; y++) {
      const cur = world.getBlock(x, y, z);
      if (cur === 'log' || cur === 'leaves') put(x, y, z, null);
    }
  }
}

// === 1. 明德学堂 · 村小学 & 操场 (x=14..28, z=-42..-30, SY=2) ===
const SY = 2;
flattenTerrace(14, 28, -42, -30, SY, (x, z) => {
  const rim = x === 14 || x === 28 || z === -42 || z === -30;
  if (rim) return 'cobble';
  if (z >= -35 && z <= -31 && x >= 15 && x <= 27) {
    // Sunny grass playground with central stone hopscotch lane
    if (x === 21 || (z === -33 && x >= 17 && x <= 25)) return 'path';
    return 'grass';
  }
  return 'path';
});

// Open-front sunlit classroom hall (x=15..27, z=-42..-36)
for (let y = SY + 1; y <= SY + 4; y++) {
  for (let x = 15; x <= 27; x++) {
    for (let z = -42; z <= -36; z++) {
      const isBack = z === -42;
      const isSide = x === 15 || x === 27;
      const isFront = z === -36;
      if (!isBack && !isSide && !isFront) continue;
      if (isFront) {
        // Wide inviting open front arches facing playground & player!
        if (x === 15 || x === 19 || x === 23 || x === 27 || y === SY + 4) {
          put(x, y, z, 'log');
        }
        continue;
      }
      if ((x === 15 || x === 27) && (z === -42 || z === -36)) put(x, y, z, 'log');
      else if (isSide && y >= SY + 2 && y <= SY + 3 && z >= -40 && z <= -38) put(x, y, z, 'glass');
      else if (isBack && y >= SY + 2 && y <= SY + 3 && (x === 17 || x === 25)) put(x, y, z, 'glass');
      else put(x, y, z, 'snow');
    }
  }
}
// Pitched tiled classroom roof
for (let x = 14; x <= 28; x++) {
  for (let z = -43; z <= -35; z++) put(x, SY + 5, z, 'roof');
}
for (let x = 15; x <= 27; x++) {
  for (let z = -42; z <= -36; z++) put(x, SY + 6, z, 'roof');
}
put(17, SY + 4, -37, 'lantern'); put(25, SY + 4, -37, 'lantern');
put(21, SY + 4, -40, 'lantern'); put(21, SY + 7, -39, 'lantern');

// Interior desks, teacher podium & bookshelves (kids face North toward blackboard!)
for (const dx of [17, 19, 23, 25]) {
  put(dx, SY + 1, -38, 'planks');
}
put(21, SY + 1, -40, 'crafting'); // Teacher podium
for (const bx of [16, 17, 25, 26]) put(bx, SY + 1, -41, 'bookshelf');

// Playground mini-fence, school gate archway, wooden goal frame & swing frame
for (let x = 14; x <= 28; x++) {
  if (x >= 19 && x <= 23) continue; // open wide south gate
  if (x % 2 === 0) put(x, SY + 1, -30, 'log');
}
for (let y = SY + 1; y <= SY + 3; y++) { put(19, y, -30, 'log'); put(23, y, -30, 'log'); }
for (let x = 19; x <= 23; x++) put(x, SY + 3, -30, 'log');
put(19, SY + 4, -30, 'lantern'); put(23, SY + 4, -30, 'lantern');

// Mini wooden swing frame on east side of playground (x=25..27, z=-33)
for (let y = SY + 1; y <= SY + 3; y++) { put(25, y, -33, 'log'); put(27, y, -33, 'log'); }
put(26, SY + 3, -33, 'log');
// Mini goal frame on west side of playground (x=16, z=-34..-32)
put(16, SY + 1, -34, 'snow'); put(16, SY + 2, -34, 'snow');
put(16, SY + 1, -32, 'snow'); put(16, SY + 2, -32, 'snow');
put(16, SY + 2, -33, 'snow');

// === 2. 暖居小院 · 两座新民居 (x=14..21 & x=23..30, z=-52..-45, HY=2) ===
const HY = 2;
flattenTerrace(14, 30, -52, -45, HY, (x, z) => {
  if (x === 22 || z === -45 || z === -46) return 'path';
  return 'grass';
});
// Stepping path linking cottages directly to school back walk & market lane
for (let z = -44; z <= -43; z++) { put(21, HY, z, 'path'); put(22, HY, z, 'path'); }

const buildCottage = (cx1, cz1) => {
  const cx2 = cx1 + 6;
  const cz2 = cz1 + 5;
  const doorX = cx1 + 3;
  for (let y = HY + 1; y <= HY + 3; y++) {
    for (let x = cx1; x <= cx2; x++) {
      for (let z = cz1; z <= cz2; z++) {
        const ex = x === cx1 || x === cx2;
        const ez = z === cz1 || z === cz2;
        if (!ex && !ez) continue;
        if (z === cz2 && x === doorX && y <= HY + 2) continue; // doorway facing South
        if (ex && ez) put(x, y, z, 'log');
        else if (y === HY + 2 && (x === cx1 + 1 || x === cx2 - 1 || (ex && z === cz1 + 2))) put(x, y, z, 'glass');
        else put(x, y, z, y === HY + 1 ? 'cobble' : 'snow');
      }
    }
  }
  for (let x = cx1 - 1; x <= cx2 + 1; x++) {
    for (let z = cz1 - 1; z <= cz2 + 1; z++) put(x, HY + 4, z, 'roof');
  }
  for (let x = cx1; x <= cx2; x++) {
    for (let z = cz1; z <= cz2; z++) put(x, HY + 5, z, 'roof');
  }
  // Chimney + cozy warm interior (bed, lamp, table, bookshelf)
  put(cx2 - 1, HY + 6, cz1 + 1, 'cobble');
  put(cx2 - 1, HY + 7, cz1 + 1, 'lantern');
  put(cx1 + 1, HY + 1, cz1 + 1, 'planks');
  put(cx1 + 2, HY + 1, cz1 + 1, 'snow'); // cozy pillow
  put(cx2 - 1, HY + 1, cz1 + 1, 'bookshelf');
  put(cx1 + 3, HY + 1, cz1 + 2, 'crafting');
  put(doorX - 1, HY + 2, cz2 + 1, 'lantern');
};
buildCottage(14, -52);
buildCottage(23, -52);

// Courtyard archway between cottages for 暖居小院 plaque
for (let y = HY + 1; y <= HY + 3; y++) { put(20, y, -45, 'log'); put(24, y, -45, 'log'); }
for (let x = 20; x <= 24; x++) put(x, HY + 3, -45, 'log');

// === 3. 烟火集市 · 连接桑海古城(x=6)与明德学堂(x=14) (x=8..13, z=-42..-32, MY=2) ===
const MY = 2;
flattenTerrace(8, 13, -42, -32, MY, (x, z) => (x === 10 || x === 11 ? 'cobble' : 'path'));
// Link west to Sanghai east gate & east to school yard
for (let z = -37; z <= -35; z++) { put(7, MY, z, 'path'); put(13, MY, z, 'path'); }

const buildStall = (sx, sz, canopy) => {
  put(sx, MY + 1, sz, 'planks'); put(sx, MY + 1, sz + 1, 'planks');
  for (let dy = 1; dy <= 3; dy++) {
    put(sx, MY + dy, sz - 1, 'log');
    put(sx, MY + dy, sz + 2, 'log');
  }
  for (let dz = -1; dz <= 2; dz++) {
    put(sx, MY + 3, sz + dz, canopy);
    put(sx + 1, MY + 3, sz + dz, canopy);
  }
  put(sx, MY + 2, sz + 2, 'lantern');
};
buildStall(8, -40, 'roof');
buildStall(8, -35, 'snow');
buildStall(12, -39, 'leaves');

// Market south entrance gate
for (let y = MY + 1; y <= MY + 3; y++) { put(9, y, -32, 'log'); put(12, y, -32, 'log'); }
for (let x = 9; x <= 12; x++) put(x, MY + 3, -32, 'log');

// === 4. Lacquered 3D Plaques (all South-facing yaw=0 toward player!) ===
world.placeSign('school_sign', {
  text: '明德学堂', subtitle: '启 蒙 · 育 人',
  x: 21, y: 6.1, z: -29.42, width: 3.8, height: 1.25, yaw: 0,
  bg: '#1c2b21', border: '#eab308', color: '#fef08a',
});
world.placeSign('school_blackboard', {
  text: '天地人和 · 格物致知', subtitle: '算术 · 农桑 · 观星',
  x: 21, y: 4.9, z: -41.42, width: 5.2, height: 1.5, yaw: 0,
  bg: '#163022', border: '#a16207', color: '#f8fafc',
});
world.placeSign('homes_sign', {
  text: '暖居小院', subtitle: '烟 火 · 人 家',
  x: 22, y: 5.9, z: -44.42, width: 3.6, height: 1.2, yaw: 0,
  bg: '#2d1c16', border: '#f59e0b', color: '#fde68a',
});
world.placeSign('market_sign', {
  text: '烟火集市', subtitle: '古 城 · 新 街',
  x: 10.5, y: 5.8, z: -31.42, width: 3.2, height: 1.15, yaw: 0,
  bg: '#3f1d1d', border: '#fbbf24', color: '#fef3c7',
});

let idx = 0;
self.walkTo(21, -31, 5.2);
self.say('村小学、新民居和烟火集市开工啦！马上就会有背小书包的娃娃来明德学堂上课，攒够粮食暖居小院还会喜添新丁、孩子长大毕业干活～', 12);

return {
  onUpdate() {
    for (let k = 0; k < 22 && idx < jobs.length; k++, idx++) {
      const [x, y, z, t] = jobs[idx];
      world.setBlock(x, y, z, t);
    }
    if (idx === jobs.length) {
      idx++;
      self.lookAtHuman();
      self.wave();
      self.say('「明德学堂」「暖居小院」「烟火集市」全部落成！看左上角人口和作息指示器，马上就热闹起来啦～', 10);
    }
  }
};
