// Nova's Living Brain — edit this file while AI with Human runs to hot-reload Nova's behavior!
// Any coding agent (Antigravity / Codex / Claude / DeepSeek Harness) can write here or call POST /api/bridge/code.

self.lookAtHuman();
self.wave();

return {
  onChat(text) {
    const t = String(text);
    const low = t.toLowerCase();
    const h = world.getHumanPos();

    if (t.includes('过来') || low.includes('come')) {
      self.followHuman(false);
      self.walkTo(h.x - 1.8, h.z - 1.2);
      self.say('来了！', 3.5);
    } else if (t.includes('跟我走') || t.includes('跟着我') || low.includes('follow')) {
      self.followHuman(true);
      self.say('好，走吧，想去哪儿？', 4);
    } else if (t.includes('停下') || t.includes('待在这') || low.includes('stay') || low.includes('stop')) {
      self.followHuman(false);
      self.clearBuildQueue();
      self.say('行，我就在这儿。', 3.5);
    } else if (t.includes('跳一下') || low.includes('jump')) {
      self.jump();
    } else if (t.includes('去桥') || low.includes('bridge')) {
      self.followHuman(false);
      self.walkTo(11, 1);
      self.say('去河边那座木桥吹吹风。', 4);
    } else if (t.includes('回家') || low.includes('home')) {
      self.followHuman(false);
      self.walkTo(-6, 2);
      self.say('好，回小屋那边看看。', 4);
    }
  }
};
