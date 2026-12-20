// Rival Stronghold: 「玄铁寨」 (Hostile Frontier Village west of 桑海古城)

self.followHuman(false);
self.clearBuildQueue();
const jobs = [];
const put = (x, y, z, t) => jobs.push([x, y, z, t]);

const RY = 2;
// Clear trees inside stronghold footprint (x=-56..-37, z=-52..-34)
for (let x = -56; x <= -37; x++) {
  for (let z = -52; z <= -34; z++) {
    for (let y = 3; y <= 10; y++) {
      const cur = world.getBlock(x, y, z);
      if (cur === 'log' || cur === 'leaves') put(x, y, z, null);
    }
  }
}

// Dark rugged plateau floor
for (let x = -56; x <= -38; x++) {
  for (let z = -52; z <= -34; z++) {
    const low = Math.max(1, world.getTerrainHeight(x, z));
    for (let y = low; y < RY; y++) {
      if (x === -56 || x === -38 || z === -52 || z === -34 || y === RY - 1) put(x, y, z, 'cobble');
    }
    const edge = x === -56 || x === -38 || z === -52 || z === -34;
    put(x, RY, z, edge ? 'cobble' : ((x + z) % 3 === 0 ? 'dirt' : 'cobble'));
  }
}

// Fortified palisade walls (east gate open at x=-38, z=-44..-42 facing 桑海古城!)
for (let x = -56; x <= -38; x++) {
  for (const z of [-52, -34]) {
    for (let y = RY + 1; y <= RY + 4; y++) {
      put(x, y, z, (x % 2 === 0 && y === RY + 4) ? 'log' : 'cobble');
    }
  }
}
for (let z = -52; z <= -34; z++) {
  for (const x of [-56, -38]) {
    if (x === -38 && z >= -44 && z <= -42) continue; // East war gate
    for (let y = RY + 1; y <= RY + 4; y++) {
      put(x, y, z, (z % 2 === 0 && y === RY + 4) ? 'log' : 'cobble');
    }
  }
}
// Gatehouse frame & parapet beam over east gate
for (let y = RY + 1; y <= RY + 6; y++) { put(-38, y, -45, 'log'); put(-38, y, -41, 'log'); }
for (let z = -45; z <= -41; z++) { put(-38, RY + 5, z, 'log'); put(-38, RY + 6, z, 'cobble'); }
put(-38, RY + 7, -45, 'lantern'); put(-38, RY + 7, -41, 'lantern');

// Four ominous corner watchtowers
const buildTower = (tx, tz) => {
  for (let x = tx; x <= tx + 2; x++) {
    for (let z = tz; z <= tz + 2; z++) {
      for (let y = RY + 1; y <= RY + 7; y++) {
        const outer = x === tx || x === tx + 2 || z === tz || z === tz + 2;
        if (!outer) continue;
        if (y === RY + 5 && (x === tx + 1 || z === tz + 1)) continue; // archery slit
        put(x, y, z, (x === tx || x === tx + 2) && (z === tz || z === tz + 2) ? 'log' : 'cobble');
      }
      put(x, RY + 8, z, 'roof');
    }
  }
  put(tx + 1, RY + 9, tz + 1, 'lantern');
};
buildTower(-56, -52);
buildTower(-56, -36);
buildTower(-40, -52);
buildTower(-40, -36);

// Warlord Hall 「议事营」 (x=-53..-45, z=-47..-39)
for (let y = RY + 1; y <= RY + 4; y++) {
  for (let x = -53; x <= -45; x++) {
    for (let z = -47; z <= -39; z++) {
      const ex = x === -53 || x === -45; const ez = z === -47 || z === -39;
      if (!ex && !ez) continue;
      if (x === -45 && z >= -44 && z <= -42 && y <= RY + 2) continue; // wide east war-hall door
      if (ex && ez) put(x, y, z, 'log');
      else put(x, y, z, y === RY + 1 ? 'cobble' : 'planks');
    }
  }
}
for (let x = -54; x <= -44; x++) for (let z = -48; z <= -38; z++) put(x, RY + 5, z, 'roof');
for (let x = -53; x <= -45; x++) for (let z = -47; z <= -39; z++) put(x, RY + 6, z, 'roof');
put(-49, RY + 7, -43, 'lantern');
put(-51, RY + 1, -43, 'crafting');
put(-50, RY + 1, -46, 'bookshelf');

// Blacksmith forge pit & training yard inside walls
put(-48, RY + 1, -37, 'cobble'); put(-47, RY + 1, -37, 'lantern');
put(-42, RY + 1, -47, 'log'); put(-42, RY + 2, -47, 'planks'); // training dummy 1
put(-42, RY + 1, -39, 'log'); put(-42, RY + 2, -39, 'planks'); // training dummy 2
put(-44, RY + 1, -37, 'crafting'); put(-44, RY + 1, -49, 'planks');

// Border warning post along western road (-32, -43)
for (let x = -37; x <= -27; x++) {
  put(x, RY, -43, 'dirt');
  put(x, RY, -42, 'dirt');
}
for (let y = RY + 1; y <= RY + 3; y++) put(-32, y, -44, 'log');
put(-32, RY + 4, -44, 'lantern');

// Crimson & Gold Lacquered Plaques (East-facing yaw = Math.PI / 2 toward Sanghai Ancient City!)
world.placeSign('rival_sign', {
  text: '玄铁寨', subtitle: '敌 境 · 慎 入',
  x: -37.38, y: 6.4, z: -43, width: 3.8, height: 1.3, yaw: Math.PI / 2,
  bg: '#2b0d12', border: '#ef4444', color: '#fecaca',
});
world.placeSign('rival_border_sign', {
  text: '前方敌境', subtitle: '越 界 者 止 步',
  x: -31.72, y: 4.9, z: -44, width: 2.8, height: 1.0, yaw: Math.PI / 2,
  bg: '#3f0e0e', border: '#f97316', color: '#ffedd5',
});

let idx = 0;
self.say('西边远方（桑海古城再往西）正在筑起敌对山寨「玄铁寨」！黑石城墙、四角烽火哨塔、议事营和红底警告界碑全部安排，寨主铁虎带 4 个红名敌军已经在那儿盯梢啦～', 12);

return {
  onUpdate() {
    for (let k = 0; k < 24 && idx < jobs.length; k++, idx++) {
      const [x, y, z, t] = jobs[idx];
      world.setBlock(x, y, z, t);
    }
    if (idx === jobs.length) {
      idx++;
      self.say('「玄铁寨」落成！穿过桑海古城往西就能看到红灯笼烽火台和红名敌对寨兵（目前对峙喊话阶段，不会偷袭家里娃娃，想加攻防系统随时喊我）～', 11);
    }
  }
};
