// Multi-agent sandboxed live JavaScript hot-reload runner for AI with Human.
// Each AI resident (`nova`, `gpt`, `gemini`, `claude`, `deepseek`, etc.) gets its own
// isolated `self` API, lifecycle hooks, and persistent `memory` — zero cross-agent conflicts!

const BLOCKED_PATTERNS = [
  { re: /\bfetch\s*\(/, reason: 'Direct fetch() is blocked inside world scripts.' },
  { re: /\bXMLHttpRequest\b/, reason: 'XMLHttpRequest is blocked inside world scripts.' },
  { re: /\bWebSocket\b/, reason: 'WebSocket is blocked inside world scripts.' },
  { re: /\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/, reason: 'Browser storage access is blocked.' },
  { re: /\bdocument\.(?:cookie|write|createElement)/, reason: 'Direct DOM manipulation is blocked.' },
  { re: /\bimport\s*\(/, reason: 'Dynamic import() is blocked inside world scripts.' },
  { re: /\beval\s*\(/, reason: 'eval() is blocked inside world scripts.' },
  { re: /\bnew\s+Function\b/, reason: 'Function constructor is blocked inside world scripts.' },
  { re: /\bglobalThis\b/, reason: 'globalThis access is blocked inside world scripts.' },
];

export class LiveCodeSandbox {
  constructor({ engine, onLog, onCodeStatus }) {
    this.engine = engine;
    this.onLog = onLog || (() => {});
    this.onCodeStatus = onCodeStatus || (() => {});

    this.agentStates = new Map(); // agentId -> { hooks, label, elapsed, tickErrors }
    this.agentMemories = new Map(); // agentId -> {}
    this.moduleHooks = new Map();
    this.paused = false;
    this.runCount = 0;
  }

  _getMemory(agentId) {
    if (!this.agentMemories.has(agentId)) this.agentMemories.set(agentId, {});
    return this.agentMemories.get(agentId);
  }

  _makeSDK(agentId = 'nova') {
    const engine = this.engine;
    const onLog = this.onLog;
    const mem = this._getMemory(agentId);

    const selfAPI = {
      id: agentId,
      get name() { return engine.getAgent(agentId)?.name || agentId; },
      say: (text, duration = 5.5) => {
        engine.aiSay(text, duration, agentId);
        onLog('ai', `[${engine.getAgent(agentId)?.name || agentId}] ${text}`);
      },
      walkTo: (x, z, speed = 3.8) => engine.aiWalkTo(Number(x) || 0, Number(z) || 0, Number(speed) || 3.8, agentId),
      moveTo: (x, z, speed = 3.8) => engine.aiWalkTo(Number(x) || 0, Number(z) || 0, Number(speed) || 3.8, agentId),
      walkToAgent: (targetId, speed = 3.8) => {
        const other = engine.agents.get(String(targetId).toLowerCase());
        if (other) engine.aiWalkTo(other.pos.x - 1.5, other.pos.z - 1.0, Number(speed) || 3.8, agentId);
      },
      lookAtAgent: (targetId) => {
        const other = engine.agents.get(String(targetId).toLowerCase());
        if (other) engine.aiLookAt(other.pos.x, other.pos.z, agentId);
      },
      followHuman: (flag = true) => engine.aiFollowHuman(flag, agentId),
      lookAt: (x, z) => engine.aiLookAt(Number(x) || 0, Number(z) || 0, agentId),
      lookAtHuman: () => engine.aiLookAtHuman(agentId),
      jump: () => engine.aiJump(agentId),
      wave: () => engine.aiWave(agentId),
      setAppearance: (opts) => engine.aiSetAppearance(opts || {}, agentId),
      buildBlock: (x, y, z, blockType = 'planks') => engine.aiQueueBlock('place', x, y, z, blockType, agentId),
      breakBlock: (x, y, z) => engine.aiQueueBlock('break', x, y, z, 'planks', agentId),
      buildBox: (x1, y1, z1, x2, y2, z2, blockType = 'planks', hollow = false) =>
        engine.aiQueueBox(x1, y1, z1, x2, y2, z2, blockType, hollow, agentId),
      clearBuildQueue: () => engine.aiClearBuildQueue(agentId),
      getPos: () => {
        const a = engine.getAgent(agentId);
        return a ? { x: Number(a.pos.x.toFixed(1)), y: Number(a.pos.y.toFixed(1)), z: Number(a.pos.z.toFixed(1)) } : { x: 0, y: 0, z: 0 };
      },
    };

    const worldAPI = {
      getBlock: (x, y, z) => engine.getBlock(x, y, z),
      setBlock: (x, y, z, type) => engine.setBlock(x, y, z, type),
      getTerrainHeight: (x, z) => engine.getTerrainHeight(x, z),
      placeSign: (id, opts) => engine.placeSign(id, opts || {}),
      removeSign: (id) => engine.removeSign(id),
      getHumanPos: () => ({
        x: Number(engine.human.pos.x.toFixed(1)),
        y: Number(engine.human.pos.y.toFixed(1)),
        z: Number(engine.human.pos.z.toFixed(1)),
      }),
      getAIPos: (id = agentId) => {
        const a = engine.agents.get(String(id).toLowerCase());
        return a ? { x: Number(a.pos.x.toFixed(1)), y: Number(a.pos.y.toFixed(1)), z: Number(a.pos.z.toFixed(1)) } : null;
      },
      getAgentPos: (id) => worldAPI.getAIPos(id),
      getAgents: () => engine.getAgentList(),
      getTimeOfDay: () => engine.timeOfDay,
      places: {
        player_cabin: { x: -6, z: -4 },
        nova_workshop: { x: -6, z: 6 },
        village_square: { x: 3, z: 5 },
        river_bridge: { x: 11, z: 1 },
      },
    };

    const log = (...args) => {
      const msg = args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ');
      onLog('info', `[${agentId}] ${msg}`);
    };

    return { world: worldAPI, self: selfAPI, log, memory: mem };
  }

  _compile(code) {
    for (const rule of BLOCKED_PATTERNS) {
      if (rule.re.test(code)) throw new Error(`Sandbox blocked: ${rule.reason}`);
    }
    const wrapper = `
      "use strict";
      const window = undefined, document = undefined, fetch = undefined,
            XMLHttpRequest = undefined, WebSocket = undefined, localStorage = undefined,
            sessionStorage = undefined, indexedDB = undefined, Function = undefined;
      return (async () => {
        ${code}
      })();
    `;
    // eslint-disable-next-line no-new-func
    return new globalThis.Function('world', 'self', 'log', 'memory', 'Math', 'console', wrapper);
  }

  async run(code, label = 'Brain Update', { isModule = false, moduleName = '', agentId = 'nova' } = {}) {
    const trimmed = String(code || '').trim();
    const aid = String(agentId || 'nova').toLowerCase();
    if (!trimmed) return { ok: false, error: 'Empty script.' };
    try {
      const fn = this._compile(trimmed);
      const sdk = this._makeSDK(aid);
      const safeConsole = {
        log: sdk.log,
        warn: (...a) => this.onLog('warn', `[${aid}] ` + a.join(' ')),
        error: (...a) => this.onLog('error', `[${aid}] ` + a.join(' ')),
      };

      if (!isModule) {
        this.stopAgent(aid);
        this.paused = false;
      } else if (moduleName && this.moduleHooks.has(moduleName)) {
        this.stopModule(moduleName);
      }

      const result = await fn(sdk.world, sdk.self, sdk.log, sdk.memory, Math, safeConsole);
      this.runCount++;
      this.engine.sound?.codeInject();

      if (result && typeof result === 'object') {
        if (isModule && moduleName) {
          this.moduleHooks.set(moduleName, result);
        } else {
          this.agentStates.set(aid, { hooks: result, label, elapsed: 0, tickErrors: 0 });
        }
      }
      this.onLog('ok', `[${aid}] Reloaded "${label}" (#${this.runCount})`);
      this.onCodeStatus({ state: 'running', label, runCount: this.runCount });
      return { ok: true };
    } catch (err) {
      const msg = err?.message || String(err);
      this.onLog('error', `[${aid}:${label}] ${msg}`);
      this.engine.sound?.error();
      this.onCodeStatus({ state: 'error', label, error: msg });
      return { ok: false, error: msg };
    }
  }

  stopAgent(agentId) {
    const st = this.agentStates.get(agentId);
    if (st?.hooks && typeof st.hooks.onStop === 'function') {
      try { st.hooks.onStop(); } catch (err) { this.onLog('warn', String(err)); }
    }
    this.agentStates.delete(agentId);
  }

  stopModule(name) {
    const h = this.moduleHooks.get(name);
    if (h && typeof h.onStop === 'function') {
      try { h.onStop(); } catch (err) { this.onLog('warn', String(err)); }
    }
    this.moduleHooks.delete(name);
  }

  pauseToggle() {
    this.paused = !this.paused;
    this.onCodeStatus({ state: this.paused ? 'paused' : 'running', label: 'Multi-Agent' });
    return this.paused;
  }

  notifyChat(text, sender = 'human') {
    if (this.paused) return;
    for (const [aid, st] of this.agentStates.entries()) {
      if (aid === sender) continue;
      if (st?.hooks && typeof st.hooks.onChat === 'function') {
        try { st.hooks.onChat(text, sender); } catch (err) { this.onLog('error', `[${aid}] ${err?.message || err}`); }
      }
    }
    for (const [name, h] of this.moduleHooks.entries()) {
      if (h && typeof h.onChat === 'function') {
        try { h.onChat(text, sender); } catch (err) { this.onLog('error', `[Module ${name}] ${err?.message || err}`); }
      }
    }
  }

  tick(dt) {
    if (this.paused) return;
    for (const [aid, st] of this.agentStates.entries()) {
      st.elapsed += dt;
      if (st.hooks && typeof st.hooks.onUpdate === 'function') {
        try {
          st.hooks.onUpdate(dt, st.elapsed);
        } catch (err) {
          st.tickErrors++;
          if (st.tickErrors === 1) this.onLog('error', `[${aid} onUpdate] ${err?.message || err}`);
          if (st.tickErrors >= 5) this.stopAgent(aid);
        }
      }
    }
    for (const [name, h] of this.moduleHooks.entries()) {
      if (h && typeof h.onUpdate === 'function') {
        try {
          h.onUpdate(dt, 0);
        } catch (err) {
          this.onLog('error', `[Module ${name}] ${err?.message || err}`);
          this.stopModule(name);
        }
      }
    }
  }
}
