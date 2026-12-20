// Build Riverside Lantern Post — 走去河边亲手立一盏路灯
const baseY = world.getTerrainHeight(7, 4);
self.followHuman(false);
self.say('我去河边帮咱们多点一盏灯。', 4.5);
self.buildBlock(7, baseY + 1, 4, 'cobble');
self.buildBlock(7, baseY + 2, 4, 'log');
self.buildBlock(7, baseY + 3, 4, 'log');
self.buildBlock(7, baseY + 4, 4, 'lantern');
