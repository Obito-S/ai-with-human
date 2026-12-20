// Build Modern 2-Story Villa right in front of the player at x=-5..3, z=-20..-13!
const x1 = -5, x2 = 3, z1 = -20, z2 = -13;
const baseY = Math.max(2, world.getTerrainHeight(-1, -14));

self.followHuman(false);
self.clearBuildQueue();
self.say('当然会！我这就去你前面 (-1, -16) 一块一块给你盖一栋两层现代玻璃别墅，站远点看施工～', 8);

// 1. Level interior foundation & oak floor
for (let x = x1; x <= x2; x++) {
  for (let z = z1; z <= z2; z++) {
    self.buildBlock(x, baseY, z, (x === x1 || x === x2 || z === z1 || z === z2) ? 'cobble' : 'planks');
  }
}
// Front walkway steps
self.buildBlock(-1, baseY, z2 + 1, 'cobble');
self.buildBlock(0, baseY, z2 + 1, 'cobble');
self.buildBlock(-2, baseY + 1, z2 + 1, 'lantern');
self.buildBlock(1, baseY + 1, z2 + 1, 'lantern');

// 2. First floor columns, walls, panoramic glass, open front door
for (let y = baseY + 1; y <= baseY + 3; y++) {
  // Corner & structural log pillars
  for (const [cx, cz] of [[x1, z1], [x2, z1], [x1, z2], [x2, z2]]) {
    self.buildBlock(cx, y, cz, 'log');
  }
  // Back wall (brick + windows)
  for (let x = x1 + 1; x <= x2 - 1; x++) {
    self.buildBlock(x, y, z1, (y === baseY + 2 && x >= -3 && x <= 1) ? 'glass' : 'brick');
  }
  // Side walls (planks + wide glass)
  for (let z = z1 + 1; z <= z2 - 1; z++) {
    self.buildBlock(x1, y, z, (y >= baseY + 2 && z >= -18 && z <= -15) ? 'glass' : 'planks');
    self.buildBlock(x2, y, z, (y >= baseY + 2 && z >= -18 && z <= -15) ? 'glass' : 'planks');
  }
  // Front wall (big glass + wide open double doorway at x=-1..0)
  for (let x = x1 + 1; x <= x2 - 1; x++) {
    if ((x === -1 || x === 0) && y <= baseY + 2) continue; // open doorway!
    self.buildBlock(x, y, z2, (y === baseY + 2 || (y === baseY + 3 && (x === -1 || x === 0))) ? 'glass' : 'planks');
  }
}

// Interior 1F bookshelves, crafting table & hanging lanterns
self.buildBlock(-4, baseY + 1, -19, 'bookshelf');
self.buildBlock(-3, baseY + 1, -19, 'bookshelf');
self.buildBlock(2, baseY + 1, -19, 'crafting');
self.buildBlock(-1, baseY + 3, -16, 'lantern');
self.buildBlock(2, baseY + 3, -16, 'lantern');

// 3. Second floor deck + cantilevered south viewing balcony (z=-12)
const f2 = baseY + 4;
for (let x = x1; x <= x2; x++) {
  for (let z = z1; z <= z2 + 1; z++) {
    const rim = (x === x1 || x === x2 || z === z1 || z === z2 + 1);
    self.buildBlock(x, f2, z, rim ? 'cobble' : 'planks');
  }
}
// Balcony glass railing & warm corner lanterns
for (let x = x1; x <= x2; x++) {
  if (x === x1 || x === x2) self.buildBlock(x, f2 + 1, z2 + 1, 'lantern');
  else self.buildBlock(x, f2 + 1, z2 + 1, 'glass');
}

// 4. Second floor modern master suite (stepped slightly back for luxury silhouette!)
for (let y = f2 + 1; y <= f2 + 3; y++) {
  for (const [cx, cz] of [[x1, z1], [x2 - 1, z1], [x1, -15], [x2 - 1, -15]]) {
    self.buildBlock(cx, y, cz, 'log');
  }
  for (let x = x1 + 1; x <= x2 - 2; x++) {
    self.buildBlock(x, y, z1, y === f2 + 2 ? 'glass' : 'planks');
    if (x === -1 && y <= f2 + 2) continue; // open door to balcony!
    self.buildBlock(x, y, -15, y >= f2 + 2 ? 'glass' : 'planks');
  }
  for (let z = z1 + 1; z <= -16; z++) {
    self.buildBlock(x1, y, z, y === f2 + 2 ? 'glass' : 'brick');
    self.buildBlock(x2 - 1, y, z, y === f2 + 2 ? 'glass' : 'brick');
  }
}
self.buildBlock(-4, f2 + 1, -19, 'bookshelf');
self.buildBlock(-1, f2 + 3, -17, 'lantern');

// 5. Sleek cantilevered slate roof overhang + glowing rooftop edge lights
const rY = f2 + 4;
for (let x = x1 - 1; x <= x2; x++) {
  for (let z = z1 - 1; z <= -14; z++) {
    self.buildBlock(x, rY, z, 'roof');
  }
}
self.buildBlock(x1, rY + 1, -15, 'lantern');
self.buildBlock(x2 - 1, rY + 1, -15, 'lantern');
