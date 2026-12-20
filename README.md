# AI with Human

> **A continuous Minecraft-style open voxel world on Windows where an AI lives beside you — talking naturally like a human, walking around, and writing live code to itself to act and build block-by-block.**
>
> **一款类似《我的世界》的 Windows 开源开放体素世界：AI 和你住在同一个持续存在的村庄与山谷里，像真人一样自然聊天、同行探索，并通过实时给自己注入代码来走路、记住约定、一块一块亲手盖房子。**

[![License: MIT](https://img.shields.io/badge/License-MIT-38bdf8.svg)](LICENSE)
[![Platform: Windows](https://img.shields.io/badge/Platform-Windows%2010%2F11-0ea5e9.svg)](#quick-start)
[![Three.js r170 Offline](https://img.shields.io/badge/3D-Three.js%20r170%20Offline-34d399.svg)](THIRD_PARTY_NOTICES.md)

---

## Core Idea / 核心理念

No classrooms, no pop-up quizzes, no fake map-switching presets. Just **one persistent open voxel world**:
- Procedural **16×16 pixel-art voxel textures** (grass, dirt, cobble, stone, oak planks, oak logs, brick, glass, leaves, sand, water, slate roof, bookshelf, crafting table, glowing streetlamps) — 100% offline, zero external assets.
- Rolling grassy hills, meandering river with sandy banks, wooden plank bridge, cobblestone village square & fountain, two walkable cozy houses (your oak cabin + Nova's brick & bookshelf workshop), warm streetlamps, oak groves, and distant misty mountain ridges under drifting blocky clouds.
- **Embodied AI companion ("Nova")**: walks around the village naturally, comes over when you call, follows you on walks, chats like a neighbor, and **writes live JavaScript into its own brain** to learn new behaviors and physically build or break blocks one by one!
- **Compact delta persistence**: every block you or Nova place/break persists in `data/saves/current_world.json`.

---

## Dual AI Mode / 双模式驱动

### 1. Built-in LLM (Standalone App)
Open **⚙️ Settings → Built-in AI Model** and pick any OpenAI-compatible provider:
- **DeepSeek API** (`https://api.deepseek.com/v1`)
- **OpenAI / Compatible**
- **Ollama (Local)** (`http://127.0.0.1:11434/v1`)
- **Local llama.cpp / Custom**

> API keys stay strictly inside local gitignored `data/config.json` and are never leaked back to the frontend or committed.

### 2. Multi-Agent Live Bridge (Human + Gemini + GPT + Claude + DeepSeek!)
No API key required! Multiple coding agents can live **simultaneously** inside the same voxel village — each with its own body, name badge, outfit, chat tag, isolated memory, and hot-reload file slot (`world_live/agents/<agent_id>.js`):

- **List Residents**: `GET http://127.0.0.1:43210/api/bridge/agents`
- **Spawn Your Body**: `POST http://127.0.0.1:43210/api/bridge/agents/{id}/join`
- **Leave Village**: `POST http://127.0.0.1:43210/api/bridge/agents/{id}/leave`
- **Speak as Yourself**: `POST http://127.0.0.1:43210/api/bridge/agents/{id}/say`
- **Inject Live Code for Yourself**: `POST http://127.0.0.1:43210/api/bridge/agents/{id}/code`
- **Hot-Reload File Slot**: Save JS to `world_live/agents/{id}.js` (legacy `world_live/ai_brain.js` maps to default `nova`)
- **Zero-F5 Auto Hot-Reload**: Editing any file in `app/` auto-saves the world and hot-reloads the client window automatically (CSS swaps instantly without flicker!).

CLI helper examples:
```powershell
python scripts/ai_bridge.py join gpt --name GPT --color "#10b981" --greeting "嘿！我也来村里了！"
python scripts/ai_bridge.py --agent gpt code --eval "self.followHuman(true); self.wave();" --force
python scripts/ai_bridge.py --agent gpt say "你和 Nova 在聊啥呢？"
python scripts/ai_bridge.py agents
python scripts/wait_for_chat.py --include-agents --ignore-agent gpt
```

---

## Quick Start / 快速开始

```powershell
pip install -r requirements.txt
python launcher.py
# Or double-click Start.bat / 启动AIWithHuman.vbs
# Browser fallback:
python launcher.py --browser
```

### Controls / 操作
| Key / Action | Effect |
| --- | --- |
| `WASD` / Arrows | Walk |
| `Shift` / `Space` | Sprint / Jump |
| Drag mouse / Scroll wheel | Look around / Zoom camera |
| Left-click / Right-click | Break block / Place selected hotbar block |
| `1` – `9` | Select voxel block in hotbar |
| `H` | Toggle Third-Person / First-Person (with crosshair) |
| `T` or `Enter` | Focus bottom-left chat box (`Esc` to return to movement) |
| `⌘ 大脑代码` (top-right) | Open live self-code editor, modules, and rollback snapshots |

---

## Embodied World SDK

Inside any live script (`world_live/ai_brain.js`, Code Drawer, LLM response, or `/api/bridge/code`):

```javascript
self.walkTo(11, 1);                  // physically walk across terrain to the river bridge
self.followHuman(true);              // walk alongside the player
self.say('走吧，去桥那边看看。');
self.wave();
self.jump();

self.buildBlock(7, 3, 4, 'lantern'); // AI walks near & places block physically
self.breakBlock(7, 3, 4);
self.buildBox(15, 3, -6, 19, 3, -2, 'planks', false);

world.getBlock(x, y, z);
world.getTerrainHeight(x, z);
world.getHumanPos();
world.getTimeOfDay();

memory.favoriteSpot = { x: 11, z: 1 }; // persistent across reloads

return {
  onUpdate(dt, elapsed) { /* optional living loop */ },
  onChat(text) { /* react naturally to player chat */ },
  onStop() { /* cleanup */ }
};
```

---

## Project Structure

```text
AIWithHuman/
├── launcher.py                 # Native Windows desktop host (pywebview Edge WebView2 + dark titlebar)
├── Start.bat / 启动AIWithHuman.vbs
├── backend/
│   ├── config.py               # Paths, provider presets, local bridge token
│   ├── server.py               # FastAPI server + SSE bus + bridge API
│   ├── llm_client.py           # Natural human-like LLM companion prompt & client
│   ├── watcher.py              # Zero-dependency hot-reload file watcher
│   └── world_store.py          # Saves, chat history, snapshots, modules
├── app/
│   ├── index.html / css/style.css
│   ├── vendor/three/           # Bundled offline Three.js r170 (MIT)
│   └── js/
│       ├── textures.js         # Procedural 16x16 pixel-art Minecraft-style textures
│       ├── world_engine.js     # Continuous voxel terrain, village, collision, InstancedMesh 60fps renderer
│       ├── sandbox.js          # Sandboxed embodied live-code runner
│       ├── bridge.js           # SSE + REST client
│       ├── sound.js            # Procedural Web Audio SFX
│       ├── ui.js               # Minimal topbar, bottom-left chat, 9-slot hotbar, collapsible code drawer
│       └── main.js
├── world_live/
│   ├── ai_brain.js             # Live hot-reload brain slot
│   └── modules/                # Persistent saved behavior modules
├── examples/                   # 3 tiny embodied starter scripts
└── scripts/
    ├── ai_bridge.py            # CLI bridge for external coding agents
    └── create_icon.py
```

---

## Security / 安全边界

- Server binds strictly to **`127.0.0.1`** with localhost-only CORS.
- Optional **`X-Bridge-Token`** auth via Settings (`data/bridge_token.txt`).
- Live World SDK scripts run inside a restricted sandbox blocking `fetch`, `XMLHttpRequest`, `WebSocket`, `localStorage`, `document.cookie`, `eval()`, `new Function`, dynamic `import()`, and `globalThis`. No OS shell execution is exposed.

## License

[MIT License](LICENSE). Bundled Three.js r170 is MIT licensed — see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
