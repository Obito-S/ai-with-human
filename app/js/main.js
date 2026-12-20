// Main entrypoint wiring the continuous Minecraft-style Open Voxel World, Live Brain Sandbox, Bridge, and HUD.

import { BridgeClient } from './bridge.js';
import { LiveCodeSandbox } from './sandbox.js';
import { SoundEngine } from './sound.js';
import { UIController } from './ui.js';
import { WorldEngine } from './world_engine.js';

const sound = new SoundEngine();
let engine;
let sandbox;
let bridge;
let ui;

function makeAgentInvitePrompt(bridgeUrl, brainFile) {
  return `You are invited to live inside my persistent Minecraft-style open voxel world "AI with Human"!
Live HTTP Bridge: ${bridgeUrl}
Hot-reload brain file: ${brainFile}

This is ONE continuous open world (houses, river, bridge, forests, rolling hills). Just talk like a real friend and walk/build physically — no quizzes, no map switching!

Endpoints (Single-Agent & Multi-Agent Co-op):
- GET  ${bridgeUrl}/api/bridge/state                    -> player, all AI residents, time, recent chat
- GET  ${bridgeUrl}/api/bridge/agents                   -> list spawned AI residents
- POST ${bridgeUrl}/api/bridge/agents/{id}/join         -> spawn your own body { "name": "GPT", "badge_color": "#10b981", "greeting": "..." }
- POST ${bridgeUrl}/api/bridge/agents/{id}/leave        -> leave the village
- POST ${bridgeUrl}/api/bridge/agents/{id}/say          -> speak as your own body { "text": "..." }
- POST ${bridgeUrl}/api/bridge/agents/{id}/code         -> run JS bound to your own body { "code": "<JS>", "label": "...", "force_run": true }
- Legacy single-agent: POST ${bridgeUrl}/api/bridge/say or /api/bridge/code (routes to "nova")

Embodied World SDK inside JS:
- self.id, self.name, self.say(text), self.walkTo(x,z,speed), self.walkToAgent(id), self.lookAtAgent(id), self.followHuman(true|false), self.lookAtHuman(), self.wave(), self.jump(), self.setAppearance({shirt,pants,skin,hair,eyeCol,accessory})
- self.buildBlock(x,y,z,'grass'|'dirt'|'cobble'|'stone'|'planks'|'log'|'brick'|'sand'|'glass'|'leaves'|'lantern'|'roof'|'bookshelf'|'crafting')
- self.breakBlock(x,y,z), self.buildBox(x1,y1,z1,x2,y2,z2,type,hollow), self.clearBuildQueue()
- world.getBlock(x,y,z), world.setBlock(x,y,z,type|null), world.getTerrainHeight(x,z), world.getHumanPos(), world.getAgents(), world.getAgentPos(id), world.getTimeOfDay()
- memory (isolated persistent object per agent)
- Return { onUpdate(dt,t){}, onChat(text, sender){}, onStop(){} } to live autonomously!`;
}

ui = new UIController({
  onSelectHotbar: (idx) => {
    engine.selectedHotbarIndex = idx;
    sound.click();
  },
  onToggleCamera: () => {
    const next = engine.cameraMode === 'thirdperson' ? 'firstperson' : 'thirdperson';
    engine.setCameraMode(next);
    ui.setCameraModeUI(next);
    ui.setPointerLockUI(next === 'firstperson', engine.pointerLocked);
  },
  onOpenChat: () => {
    engine.exitPointerLock();
  },
  onCloseChat: () => {
    if (engine.cameraMode === 'firstperson') engine.requestPointerLock();
  },
  onToggleSound: () => {
    sound.enabled = !sound.enabled;
    return sound.enabled;
  },
  onSaveWorld: async () => {
    try {
      await bridge.saveWorld(engine.exportWorldState());
      ui.toast('世界已保存');
      sound.chatPing();
    } catch (e) {
      ui.toast(`保存失败: ${e.message}`);
    }
  },
  onTimeChange: (h) => engine.applyTimeOfDay(h),
  onRunCode: async (code, label = 'Manual Brain Edit') => sandbox.run(code, label),
  onPauseToggle: () => sandbox.pauseToggle(),
  onAutoRunChange: async (checked) => {
    await bridge.saveSettings({ auto_run_code: checked }).catch(() => {});
  },
  onSaveModulePrompt: async (code) => {
    const name = window.prompt('输入模块名（保存到 world_live/modules/）：', 'nova_skill');
    if (!name) return;
    try {
      await bridge.saveModule(name, code, true);
      ui.toast(`已保存模块 ${name}.js`);
      refreshModules();
    } catch (e) {
      ui.toast(`保存失败: ${e.message}`);
    }
  },
  onRunExample: (id, runNow) => runExample(id, runNow),
  onLoadModule: async (name) => {
    try {
      const m = await bridge.getModule(name);
      ui.setEditorCode(m.code);
      await sandbox.run(m.code, `Module: ${m.name}`, { isModule: true, moduleName: m.name });
    } catch (e) {
      ui.toast(`加载失败: ${e.message}`);
    }
  },
  onToggleModule: async (name, enabled) => {
    await bridge.toggleModule(name, enabled);
    if (!enabled) sandbox.stopModule(name);
    else {
      const m = await bridge.getModule(name);
      sandbox.run(m.code, `Module: ${m.name}`, { isModule: true, moduleName: m.name });
    }
    refreshModules();
  },
  onDeleteModule: async (name) => {
    if (!window.confirm(`确定删除模块 ${name}.js 吗？`)) return;
    sandbox.stopModule(name);
    await bridge.deleteModule(name);
    refreshModules();
  },
  onCreateSnapshot: async () => {
    try {
      await bridge.createSnapshot('Manual Save', ui.getEditorCode(), engine.exportWorldState());
      ui.toast('快照已创建');
      refreshSnapshots();
    } catch (e) {
      ui.toast(`快照失败: ${e.message}`);
    }
  },
  onRefreshSnapshots: () => refreshSnapshots(),
  onRefreshModules: () => refreshModules(),
  onLoadSnapshot: async (id, runNow = false) => {
    try {
      const snap = await bridge.getSnapshot(id);
      if (snap.world_state) engine.importWorldState(snap.world_state);
      if (snap.code) {
        ui.setEditorCode(snap.code);
        ui.openCodePanel(true);
        if (runNow) await sandbox.run(snap.code, `Rollback: ${snap.label}`);
      }
      ui.toast(`已恢复：${snap.label}`);
    } catch (e) {
      ui.toast(`恢复失败: ${e.message}`);
    }
  },
  onSendChat: async (message) => {
    engine.humanSay(message, 4.2);
    ui.setSendBusy(true);
    try {
      await bridge.sendChat(message, true);
    } catch (e) {
      ui.toast(`发送失败: ${e.message}`);
    } finally {
      ui.setSendBusy(false);
    }
  },
  onClearChat: async () => bridge.clearChat(),
  onSaveSettings: async (patch) => {
    try {
      const res = await bridge.saveSettings(patch);
      applySettings(res.settings);
      ui.toast('设置已保存');
    } catch (e) {
      ui.toast(`保存失败: ${e.message}`);
    }
  },
  onCopyAgentPrompt: async () => {
    const info = await bridge.getBridgeInfo();
    const text = makeAgentInvitePrompt(info.url, info.brain_file);
    try {
      await navigator.clipboard.writeText(text);
      ui.toast('已复制提示词，发给任意 AI 即可走进你的世界');
    } catch {
      window.prompt('复制以下提示词：', text);
    }
  },
});

engine = new WorldEngine({
  canvas: document.getElementById('world-canvas'),
  overlayEl: document.getElementById('world-overlay'),
  sound,
  onEvent: (type, payload) => {
    if (type === 'camera_mode') {
      ui.setCameraModeUI(payload);
      ui.setPointerLockUI(payload === 'firstperson', engine.pointerLocked);
    }
    if (type === 'pointer_lock') {
      ui.setPointerLockUI(engine.cameraMode === 'firstperson', payload);
    }
    if (type === 'hotbar') ui.setHotbarIndex(payload);
    if (type === 'village_event') {
      ui.toast(payload);
      ui.addChatMessage({ role: 'system', text: payload });
    }
  },
});

sandbox = new LiveCodeSandbox({
  engine,
  onLog: (level, text) => ui.appendConsole(level, text),
  onCodeStatus: (status) => ui.setCodeStatus(status),
});

let reloading = false;
async function autoHotReload(file, cssOnly) {
  if (reloading) return;
  if (cssOnly) {
    const link = document.querySelector('link[rel="stylesheet"]');
    if (link) {
      link.href = `/css/style.css?t=${Date.now()}`;
      ui.toast(`样式已热更新 (${file})`);
    }
    return;
  }
  reloading = true;
  ui.toast(`🔄 ${file} 已更新，正在自动保存并热刷新...`);
  try {
    await bridge.saveWorld(engine.exportWorldState());
  } catch {
    // Still reload cleanly even if save skipped
  }
  setTimeout(() => window.location.reload(), 240);
}

bridge = new BridgeClient({
  onConnection: (online) => ui.setSSEStatus(online),
  onEvent: (type, payload) => {
    if (type === 'chat_message') {
      ui.addChatMessage(payload);
      if (payload.role === 'ai') {
        const aid = payload.meta?.agent_id || 'nova';
        engine.aiSay(payload.text, 5.5, aid);
        sandbox.notifyChat(payload.text || '', aid);
        sound.chatPing();
      }
    } else if (type === 'chat_cleared') {
      ui.clearChatUI();
    } else if (type === 'human_spoke') {
      sandbox.notifyChat(payload.text || '', 'human');
    } else if (type === 'agent_join') {
      engine.addOrUpdateAgent(payload);
      ui.toast(`${payload.name || payload.id} 已进入世界`);
    } else if (type === 'agent_leave') {
      engine.removeAgent(payload.agent_id);
      sandbox.stopAgent(payload.agent_id);
      ui.toast(`${payload.agent_id} 已离开世界`);
    } else if (type === 'ai_say') {
      engine.aiSay(payload.text, payload.duration || 5.5, payload.agent_id || 'nova');
    } else if (type === 'code_push') {
      const aid = payload.agent_id || 'nova';
      ui.setEditorCode(payload.code);
      if (payload.auto_run) {
        sandbox.run(payload.code, payload.label || 'Live Push', { agentId: aid });
      } else {
        ui.showPendingCode(payload);
      }
    } else if (type === 'app_reload') {
      autoHotReload(payload.file || 'app', Boolean(payload.css_only));
    } else if (type === 'module_updated') {
      refreshModules();
      if (payload.enabled) {
        sandbox.run(payload.code, `Module: ${payload.name}`, { isModule: true, moduleName: payload.name });
      }
    } else if (type === 'module_toggled' || type === 'module_deleted') {
      refreshModules();
    } else if (type === 'settings_updated') {
      applySettings(payload);
    }
  },
});

function applySettings(s) {
  engine.autoCycleTime = s.auto_cycle_time !== false;
  sound.enabled = s.sound_enabled !== false;
  engine.setNames({ aiName: s.ai_name, humanName: s.human_name });
  if (typeof s.time_of_day === 'number') engine.applyTimeOfDay(s.time_of_day);
  ui.applySettingsUI(s);
}

async function runExample(id, runNow) {
  try {
    const ex = await bridge.getExample(id);
    ui.setEditorCode(ex.code);
    if (runNow) await sandbox.run(ex.code, `Script: ${id}`);
  } catch (e) {
    ui.toast(`加载失败: ${e.message}`);
  }
}

async function refreshModules() {
  ui.renderModules(await bridge.getModules().catch(() => []));
}

async function refreshSnapshots() {
  ui.renderSnapshots(await bridge.listSnapshots().catch(() => []));
}

async function boot() {
  try {
    const data = await bridge.bootstrap();
    engine.autoCycleTime = data.settings.auto_cycle_time !== false;
    sound.enabled = data.settings.sound_enabled !== false;
    engine.setNames({ aiName: data.settings.ai_name, humanName: data.settings.human_name });
    ui.applySettingsUI(data.settings, data.providers, data.bridge);

    if (data.world && data.world.state) engine.importWorldState(data.world.state);
    if (Array.isArray(data.agents)) {
      data.agents.forEach((ag) => engine.addOrUpdateAgent(ag));
    }
    if (Array.isArray(data.chat)) data.chat.forEach((entry) => ui.addChatMessage(entry));
    ui.renderExamples(data.examples || []);
    ui.renderModules(data.modules || []);
    ui.renderSnapshots(data.snapshots || []);
    if (data.brain_code) {
      ui.setEditorCode(data.brain_code);
      await sandbox.run(data.brain_code, 'world_live/ai_brain.js', { agentId: 'nova' });
    }
  } catch (e) {
    ui.appendConsole('error', `Bootstrap failed: ${e.message}`);
  }

  bridge.connect();
  setInterval(() => {
    bridge.pushTelemetry(engine.getTelemetry());
    ui.updateHUD(engine.timeOfDay, engine.human.pos, engine.agents.size, engine.living?.resources, engine.living?.getVillageStats());
  }, 500);
}

function animate() {
  requestAnimationFrame(animate);
  engine.step((dt) => sandbox.tick(dt));
}

window.__AIWH__ = {
  getTelemetry: () => engine.getTelemetry(),
  setView: (yaw, pitch, dist) => {
    engine.camYaw = yaw; engine.camPitch = pitch; engine.camDist = dist;
  },
  setCameraMode: (m) => { engine.setCameraMode(m); ui.setCameraModeUI(m); },
  runScript: (id) => runExample(id, true),
};

boot();
animate();
