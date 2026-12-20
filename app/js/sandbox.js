// Sandboxed live JavaScript hot-reload runner for AI embodied behavior in the open voxel world.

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

    this.activeCode = '';
    this.activeLabel = 'idle';
    this.activeHooks = null;
    this.paused = false;
    this.runCount = 0;
    this.moduleHooks = new Map();
    this.memory = {};
    this.tickErrors = 0;
    this.localElapsed = 0;
  }

  _makeSDK() {
    const engine = this.engine;
    const onLog = this.onLog;
    const selfRef = this;

    const selfAPI = {
      say: (text, duration = 5.5) => {
        engine.aiSay(text, duration);
        onLog('ai', String(text));
      },
      walkTo: (x, z, speed = 3.7) => engine.aiWalkTo(Number(x) || 0, Number(z) || 0, Number(speed) || 3.7),
      moveTo: (x, z, speed = 3.7) => engine.aiWalkTo(Number(x) || 0, Number(z) || 0, Number(speed) || 3.7),
      followHuman: (flag = true) => engine.aiFollowHuman(flag),
      lookAt: (x, z) => engine.aiLookAt(Number(x) || 0, Number(z) || 0),
      lookAtHuman: () => engine.aiLookAtHuman(),
      jump: () => engine.aiJump(),
      wave: () => engine.aiWave(),
      setAppearance: (opts) => engine.aiSetAppearance(opts || {}),
      buildBlock: (x, y, z, blockType = 'planks') => engine.aiQueueBlock('place', x, y, z, blockType),
      breakBlock: (x, y, z) => engine.aiQueueBlock('break', x, y, z),
      buildBox: (x1, y1, z1, x2, y2, z2, blockType = 'planks', hollow = false) =>
        engine.aiQueueBox(x1, y1, z1, x2, y2, z2, blockType, hollow),
      clearBuildQueue: () => engine.aiClearBuildQueue(),
      getPos: () => ({
        x: Number(engine.ai.pos.x.toFixed(1)),
        y: Number(engine.ai.pos.y.toFixed(1)),
        z: Number(engine.ai.pos.z.toFixed(1)),
      }),
    };

    const worldAPI = {
      getBlock: (x, y, z) => engine.getBlock(x, y, z),
      setBlock: (x, y, z, type) => engine.setBlock(x, y, z, type),
      getTerrainHeight: (x, z) => engine.getTerrainHeight(x, z),
      getHumanPos: () => ({
        x: Number(engine.human.pos.x.toFixed(1)),
        y: Number(engine.human.pos.y.toFixed(1)),
        z: Number(engine.human.pos.z.toFixed(1)),
      }),
      getAIPos: () => selfAPI.getPos(),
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
      onLog('info', msg);
    };

    return { world: worldAPI, self: selfAPI, log, memory: selfRef.memory };
  }

  _compile(code) {
    for (const rule of BLOCKED_PATTERNS) {
      if (rule.re.test(code)) throw new Error(`Sandbox blocked: ${rule.reason}`);
    }
    // `eval` is blocked statically above because strict mode forbids binding `eval`.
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

  async run(code, label = 'Brain Update', { isModule = false, moduleName = '' } = {}) {
    const trimmed = String(code || '').trim();
    if (!trimmed) return { ok: false, error: 'Empty script.' };
    try {
      const fn = this._compile(trimmed);
      const sdk = this._makeSDK();
      const safeConsole = {
        log: sdk.log,
        warn: (...a) => this.onLog('warn', a.join(' ')),
        error: (...a) => this.onLog('error', a.join(' ')),
      };

      if (!isModule) {
        this.stopMain();
        this.activeCode = trimmed;
        this.activeLabel = label;
        this.localElapsed = 0;
        this.tickErrors = 0;
        this.paused = false;
      } else if (moduleName && this.moduleHooks.has(moduleName)) {
        this.stopModule(moduleName);
      }

      const result = await fn(sdk.world, sdk.self, sdk.log, sdk.memory, Math, safeConsole);
      this.runCount++;
      this.engine.sound?.codeInject();

      if (result && typeof result === 'object') {
        if (isModule && moduleName) this.moduleHooks.set(moduleName, result);
        else this.activeHooks = result;
      }
      this.onLog('ok', `Reloaded "${label}" (#${this.runCount})`);
      this.onCodeStatus({ state: 'running', label, runCount: this.runCount });
      return { ok: true };
    } catch (err) {
      const msg = err?.message || String(err);
      this.onLog('error', `[${label}] ${msg}`);
      this.engine.sound?.error();
      this.onCodeStatus({ state: 'error', label, error: msg });
      return { ok: false, error: msg };
    }
  }

  stopMain() {
    if (this.activeHooks && typeof this.activeHooks.onStop === 'function') {
      try { this.activeHooks.onStop(); } catch (err) { this.onLog('warn', String(err)); }
    }
    this.activeHooks = null;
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
    this.onCodeStatus({ state: this.paused ? 'paused' : (this.activeHooks ? 'running' : 'idle'), label: this.activeLabel });
    return this.paused;
  }

  notifyChat(text) {
    if (this.paused) return;
    const call = (h, src) => {
      if (h && typeof h.onChat === 'function') {
        try { h.onChat(text); } catch (err) { this.onLog('error', `[${src}] ${err?.message || err}`); }
      }
    };
    call(this.activeHooks, this.activeLabel);
    for (const [name, h] of this.moduleHooks.entries()) call(h, name);
  }

  tick(dt) {
    if (this.paused) return;
    this.localElapsed += dt;
    if (this.activeHooks && typeof this.activeHooks.onUpdate === 'function') {
      try {
        this.activeHooks.onUpdate(dt, this.localElapsed);
      } catch (err) {
        this.tickErrors++;
        if (this.tickErrors === 1) this.onLog('error', `[onUpdate] ${err?.message || err}`);
        if (this.tickErrors >= 5) {
          this.stopMain();
          this.onCodeStatus({ state: 'error', label: this.activeLabel, error: String(err?.message || err) });
        }
      }
    }
    for (const [name, h] of this.moduleHooks.entries()) {
      if (h && typeof h.onUpdate === 'function') {
        try { h.onUpdate(dt, this.localElapsed); } catch (err) {
          this.onLog('error', `[Module ${name}] ${err?.message || err}`);
          this.stopModule(name);
        }
      }
    }
  }
}
