// Civilization Expansion: 丰收农场 + 旋转大风车粮仓 (SE) & 格物科学院 + 玻璃天文穹顶 (SW)

self.followHuman(false);
self.clearBuildQueue();
const jobs = [];
const put = (x, y, z, t) => jobs.push([x, y, z, t]);

// === 1. 丰收农场 & 大风车粮仓 (x=17..32, z=14..26, terrace y=3) ===
const FY = 3;
for (let x = 17; x <= 32; x++) {
  for (let z = 14; z <= 26; z++) {
    const low = Math.max(2, world.getTerrainHeight(x, z));
    for (let y = low; y < FY; y++) {
      if (x === 17 || x === 32 || z === 14 || z === 26 || y === FY - 1) put(x, y, z, 'dirt');
    }
    const isField = (x >= 18 && x <= 26 && z >= 16 && z <= 24);
    if (isField) {
      if (z === 18 || z === 22) put(x, FY, z, 'water'); // irrigation canals!
      else put(x, FY, z, 'dirt');
    } else {
      put(x, FY, z, 'path');
    }
  }
}
// Growing golden wheat / green sprout rows inside the farm plots!
for (let x = 18; x <= 26; x++) {
  for (const z of [17, 19, 21, 23]) {
    if (x % 2 === 0) put(x, FY + 1, z, 'leaves');
  }
}
// Perimeter fence posts + wooden farm gate + iron lanterns
for (let x = 17; x <= 32; x += 3) {
  put(x, FY + 1, 14, 'log'); put(x, FY + 1, 26, 'log');
}
for (let y = FY + 1; y <= FY + 3; y++) { put(20, y, 14, 'log'); put(24, y, 14, 'log'); }
for (let x = 20; x <= 24; x++) put(x, FY + 3, 14, 'log');
put(17, FY + 2, 14, 'lantern'); put(26, FY + 2, 26, 'lantern'); put(32, FY + 2, 14, 'lantern');

// Windmill Granary Barn (x=27..31, z=14..18) matching spinning blades at (29, 10.6, 12.25)!
for (let y = FY + 1; y <= FY + 7; y++) {
  for (let x = 27; x <= 31; x++) {
    for (let z = 14; z <= 18; z++) {
      const edgeX = (x === 27 || x === 31); const edgeZ = (z === 14 || z === 18);
      if (!edgeX && !edgeZ) continue;
      if (x === 29 && z === 18 && y <= FY + 2) continue; // open door!
      if (edgeX && edgeZ) put(x, y, z, 'log');
      else if (y === FY + 2 && z === 14) put(x, y, z, 'glass');
      else put(x, y, z, y <= FY + 2 ? 'cobble' : 'planks');
    }
  }
}
for (let x = 26; x <= 32; x++) for (let z = 13; z <= 19; z++) put(x, FY + 8, z, 'roof');
for (let x = 27; x <= 31; x++) for (let z = 14; z <= 18; z++) put(x, FY + 9, z, 'roof');
put(29, FY + 10, 16, 'lantern');
put(29, FY + 1, 16, 'crafting');
put(28, FY + 1, 15, 'bookshelf');

// === 2. 格物科学院 & 玻璃天文台 (x=-26..-14, z=12..22, terrace y=2) ===
const SY = 2;
for (let x = -26; x <= -14; x++) {
  for (let z = 12; z <= 22; z++) {
    const rim = (x === -26 || x === -14 || z === 12 || z === 22);
    put(x, SY, z, rim ? 'cobble' : 'path');
  }
}
// 2-story sleek white plaster + panoramic glass research hall (x=-25..-15, z=14..21)
for (let y = SY + 1; y <= SY + 3; y++) {
  for (let x = -25; x <= -15; x++) {
    for (let z = 14; z <= 21; z++) {
      const ex = (x === -25 || x === -15); const ez = (z === 14 || z === 21);
      if (!ex && !ez) continue;
      if (z === 14 && x >= -21 && x <= -19 && y <= SY + 2) continue; // grand north entrance!
      if (ex && ez) put(x, y, z, 'log');
      else if (y === SY + 2) put(x, y, z, 'glass');
      else put(x, y, z, 'snow');
    }
  }
}
for (let x = -25; x <= -15; x++) for (let z = 14; z <= 21; z++) put(x, SY + 4, z, 'cobble');
for (let x = -24; x <= -16; x++) {
  put(x, SY + 1, 20, 'bookshelf');
  put(x, SY + 2, 20, 'bookshelf');
}
put(-20, SY + 1, 17, 'crafting'); put(-18, SY + 1, 17, 'crafting');
put(-22, SY + 3, 16, 'lantern'); put(-18, SY + 3, 16, 'lantern');

// Rooftop Glass Observatory Dome (x=-23..-17, z=15..20)
for (let x = -23; x <= -17; x++) for (let z = 15; z <= 20; z++) {
  const ex = (x === -23 || x === -17); const ez = (z === 15 || z === 20);
  if (ex || ez) {
    put(x, SY + 5, z, 'snow');
    put(x, SY + 6, z, 'glass');
  }
}
for (let x = -22; x <= -18; x++) for (let z = 16; z <= 19; z++) put(x, SY + 7, z, 'glass');
put(-20, SY + 8, 17, 'lantern');

// Grand Lacquered 3D Plaques!
world.placeSign('farm_sign', {
  text: '丰收农场', subtitle: '粮 仓 · 风 车',
  x: 22, y: 6.1, z: 13.42, width: 3.6, height: 1.25, yaw: Math.PI,
  bg: '#2b1e12', border: '#f59e0b', color: '#fef08a',
});
world.placeSign('academy_sign', {
  text: '格物科学院', subtitle: '观 星 · 研 习',
  x: -20, y: 6.15, z: 13.42, width: 4.2, height: 1.35, yaw: Math.PI,
  bg: '#0f172a', border: '#38bdf8', color: '#e0f2fe',
});

let idx = 0;
self.walkTo(24, 15, 5.0);
self.say('大扩建开始！东边起「丰收农场 + 旋转大风车」，西边建「格物科学院 + 玻璃天文台」，农夫、科学家和工匠已经开始干活产资源啦！', 11);

return {
  onUpdate() {
    for (let k = 0; k < 18 && idx < jobs.length; k++, idx++) {
      const [x, y, z, t] = jobs[idx];
      world.setBlock(x, y, z, t);
    }
    if (idx === jobs.length) {
      idx++;
      self.lookAtHuman();
      self.wave();
      self.say('两大功能区落成！看左上角 🌾粮食 · 🪵建材 · 💡科技 正在自己涨呢，咱们文明慢慢发展起来啦！', 10);
    }
  }
};
