// Build Small Wood Shelter — 在草地上亲手一块一块搭个小凉亭
const sx = 15;
const sz = -6;
const y = world.getTerrainHeight(sx, sz);
self.followHuman(false);
self.say('我过桥去东边草地搭个歇脚的小亭子。', 5);
self.buildBox(sx, y + 1, sz, sx + 4, y + 1, sz + 4, 'planks', false);
for (const [cx, cz] of [[sx, sz], [sx + 4, sz], [sx, sz + 4], [sx + 4, sz + 4]]) {
  self.buildBlock(cx, y + 2, cz, 'log');
  self.buildBlock(cx, y + 3, cz, 'log');
}
self.buildBox(sx, y + 4, sz, sx + 4, y + 4, sz + 4, 'roof', false);
self.buildBlock(sx + 2, y + 3, sz + 2, 'lantern');
