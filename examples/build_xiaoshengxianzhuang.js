// 小圣贤庄 (微缩版秦时明月儒家山庄) — x=18..34, z=-23..-7, terrace y=8
// 白墙(snow) + 黑木梁柱(log) + 黛瓦飞檐(roof) + 中庭水池 + 曲桥 + 藏书双层重檐主殿 + 竹影庭院

self.followHuman(false);
self.clearBuildQueue();

const jobs = [];
const put = (x, y, z, t) => jobs.push([x, y, z, t]);
const Y = 8; // terrace floor top surface

// 0. Connect smoothly from East Mountain Overlook (z=-6) to South Gate (z=-7)
for (let x = 25; x <= 27; x++) {
  for (let fy = Math.max(2, world.getTerrainHeight(x, -6)); fy < Y; fy++) put(x, fy, -6, 'stone');
  put(x, Y, -6, 'cobble');
  put(x, Y + 1, -6, null);
}

// 1. Stone Cliff Terrace Foundation (x=18..34, z=-23..-7)
for (let x = 18; x <= 34; x++) {
  for (let z = -23; z <= -7; z++) {
    const low = Math.max(2, world.getTerrainHeight(x, z));
    for (let fy = low; fy < Y; fy++) {
      if (x === 18 || x === 34 || z === -23 || z === -7 || fy === Y - 1) put(x, fy, z, 'stone');
    }
    put(x, Y, z, (x === 18 || x === 34 || z === -23 || z === -7) ? 'cobble' : 'path');
    // Clear brush/hills above terrace inside courtyard
    for (let cy = Y + 1; cy <= Y + 12; cy++) put(x, cy, z, null);
  }
}

// Courtyard white-walled perimeter + dark slate cap (leaves open south gate x=25..27)
for (let x = 18; x <= 34; x++) {
  if (x < 24 || x > 28) {
    put(x, Y + 1, -7, 'snow');
    put(x, Y + 2, -7, 'snow');
    put(x, Y + 3, -7, 'roof');
  }
  put(x, Y + 1, -23, 'snow'); put(x, Y + 2, -23, 'snow'); put(x, Y + 3, -23, 'roof');
}
for (let z = -23; z <= -7; z++) {
  put(18, Y + 1, z, 'snow'); put(18, Y + 2, z, 'snow'); put(18, Y + 3, z, 'roof');
  put(34, Y + 1, z, 'snow'); put(34, Y + 2, z, 'snow'); put(34, Y + 3, z, 'roof');
}

// 2. South Mountain Gatehouse (牌坊山门 x=24..28, z=-7) with flying eaves
for (let y = Y + 1; y <= Y + 4; y++) {
  put(24, y, -7, 'log');
  put(28, y, -7, 'log');
}
for (let x = 23; x <= 29; x++) {
  put(x, Y + 4, -7, 'roof');
  put(x, Y + 5, -7, (x === 23 || x === 29) ? 'roof' : (x >= 24 && x <= 28 ? 'roof' : null));
}
put(24, Y + 5, -7, 'log'); put(28, Y + 5, -7, 'log');
put(25, Y + 5, -7, 'roof'); put(26, Y + 5, -7, 'roof'); put(27, Y + 5, -7, 'roof');
put(23, Y + 5, -7, 'roof'); put(29, Y + 5, -7, 'roof'); // upturned flying eave corners
put(26, Y + 6, -7, 'roof');
put(24, Y + 2, -6, 'lantern'); put(28, Y + 2, -6, 'lantern');
put(25, Y + 3, -7, 'lantern'); put(27, Y + 3, -7, 'lantern');

// 3. Courtyard Reflecting Pond & Arched Bridge (x=22..30, z=-14..-10)
for (let x = 22; x <= 30; x++) {
  for (let z = -14; z <= -10; z++) {
    if (x === 22 || x === 30 || z === -14 || z === -10) {
      put(x, Y, z, 'cobble');
    } else {
      put(x, Y - 1, z, 'sand');
      put(x, Y, z, 'water');
    }
  }
}
// Central stone/oak courtyard bridge straight to main hall!
for (let z = -14; z <= -10; z++) {
  for (let x = 25; x <= 27; x++) put(x, Y + 1, z, 'planks');
  put(24, Y + 1, z, 'cobble');
  put(28, Y + 1, z, 'cobble');
}
put(24, Y + 2, -10, 'lantern'); put(28, Y + 2, -10, 'lantern');
put(24, Y + 2, -14, 'lantern'); put(28, Y + 2, -14, 'lantern');

// 4. Side Covered Corridors / Study Wings (西厢房 & 东清谈轩)
const buildWing = (wx1, wx2) => {
  for (let z = -15; z <= -10; z++) {
    for (let x = wx1; x <= wx2; x++) put(x, Y, z, 'planks');
    put(wx1, Y + 1, z, 'snow'); put(wx2, Y + 1, z, 'snow');
    put(wx1, Y + 2, z, (z === -15 || z === -10) ? 'log' : 'glass');
    put(wx2, Y + 2, z, (z === -15 || z === -10) ? 'log' : 'glass');
    for (let x = wx1 - 1; x <= wx2 + 1; x++) put(x, Y + 3, z, 'roof');
    put(Math.floor((wx1 + wx2) / 2), Y + 4, z, 'roof');
  }
  put(Math.floor((wx1 + wx2) / 2), Y + 2, -10, 'lantern');
};
buildWing(19, 21);
buildWing(31, 33);

// 5. Main Two-Story Double-Eave Hall 「藏书正殿 · 论道阁」 (x=21..31, z=-22..-16)
const pY = Y + 1;
for (let x = 21; x <= 31; x++) {
  for (let z = -22; z <= -16; z++) put(x, pY, z, 'cobble');
}
// Grand front steps
for (let x = 25; x <= 27; x++) put(x, Y, -15, 'cobble');

// 1F Grand Hall walls (white plaster `snow`, dark `log` columns, panoramic lattice `glass`, bookshelves inside!)
for (let y = pY + 1; y <= pY + 3; y++) {
  for (let x = 21; x <= 31; x++) {
    for (let z = -22; z <= -16; z++) {
      const edgeX = (x === 21 || x === 31);
      const edgeZ = (z === -22 || z === -16);
      if (!edgeX && !edgeZ) continue;
      if (z === -16 && x >= 25 && x <= 27 && y <= pY + 2) continue; // wide grand doorway!
      if ((edgeX && edgeZ) || (z === -16 && (x === 24 || x === 28))) {
        put(x, y, z, 'log');
      } else if (y === pY + 2 && (x === 22 || x === 23 || x === 29 || x === 30 || (edgeX && z >= -20 && z <= -18))) {
        put(x, y, z, 'glass');
      } else {
        put(x, y, z, 'snow');
      }
    }
  }
}
// 1F Interior: Confucian Library bookshelves, tea/scroll table, glowing warm lanterns!
for (let x = 22; x <= 30; x++) {
  if (x === 26) continue;
  put(x, pY + 1, -21, 'bookshelf');
  put(x, pY + 2, -21, 'bookshelf');
}
put(26, pY + 1, -19, 'crafting');
put(23, pY + 3, -18, 'lantern'); put(29, pY + 3, -18, 'lantern');
put(24, pY + 2, -15, 'lantern'); put(28, pY + 2, -15, 'lantern');

// Sweeping 1st-floor flying eaves roof (x=19..33, z=-23..-14)
const e1 = pY + 4;
for (let x = 20; x <= 32; x++) {
  for (let z = -22; z <= -15; z++) {
    put(x, e1, z, 'roof');
  }
}
// Upturned flying eaves corners
for (const [cx, cz] of [[19, -23], [33, -23], [19, -14], [33, -14]]) {
  put(cx, e1 + 1, cz, 'roof');
}

// 2F Upper Pavilion 「藏经阁」 (x=23..29, z=-21..-17)
for (let y = e1 + 1; y <= e1 + 3; y++) {
  for (let x = 23; x <= 29; x++) {
    for (let z = -21; z <= -17; z++) {
      const edgeX = (x === 23 || x === 29);
      const edgeZ = (z === -21 || z === -17);
      if (!edgeX && !edgeZ) continue;
      if (edgeX && edgeZ) put(x, y, z, 'log');
      else if (y === e1 + 2 && x >= 24 && x <= 28) put(x, y, z, 'glass');
      else put(x, y, z, 'snow');
    }
  }
}
put(26, e1 + 2, -19, 'lantern');
put(24, e1 + 1, -20, 'bookshelf'); put(28, e1 + 1, -20, 'bookshelf');

// Crown double-eave dark slate roof (y=e1+4 .. e1+6) with glowing ridge lantern
const r1 = e1 + 4;
for (let x = 21; x <= 31; x++) {
  for (let z = -22; z <= -16; z++) put(x, r1, z, 'roof');
}
for (let x = 23; x <= 29; x++) {
  for (let z = -21; z <= -17; z++) put(x, r1 + 1, z, 'roof');
}
for (let x = 24; x <= 28; x++) put(x, r1 + 2, -19, 'roof');
put(26, r1 + 3, -19, 'lantern');
put(20, r1 + 1, -22, 'roof'); put(32, r1 + 1, -22, 'roof');
put(20, r1 + 1, -16, 'roof'); put(32, r1 + 1, -16, 'roof');

// 6. Quiet Corner Bamboo/Pine Groves framing the white-walled manor!
for (const [bx, bz, h] of [[19, -21, 7], [20, -20, 6], [32, -21, 7], [33, -19, 6], [19, -8, 5], [33, -8, 5]]) {
  for (let by = Y + 1; by <= Y + h; by++) put(bx, by, bz, by >= Y + h - 1 ? 'leaves' : 'log');
  put(bx + 1, Y + h, bz, 'leaves'); put(bx - 1, Y + h, bz, 'leaves');
}

// Execute gracefully in front of player's eyes!
let idx = 0;
self.walkTo(26.0, -4.5, 4.8);
self.say('满足你的心愿！我这就把《秦时明月》微缩版「小圣贤庄」起在你北边——白墙黛瓦、飞檐山门、荷池曲桥、双层藏书阁！', 11);

return {
  onUpdate() {
    for (let k = 0; k < 10 && idx < jobs.length; k++, idx++) {
      const [x, y, z, t] = jobs[idx];
      world.setBlock(x, y, z, t);
    }
    if (idx === jobs.length) {
      idx++;
      self.lookAt(26, -18);
      self.wave();
      self.say('「小圣贤庄」落成！快从南边山门走过曲桥去藏书正殿看看吧～', 10);
    }
  }
};
