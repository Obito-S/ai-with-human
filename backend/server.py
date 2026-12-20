"""FastAPI local server + SSE event bus + Live Agent Code Bridge for AI with Human."""

from __future__ import annotations

import asyncio
import json
import re
import time
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, AsyncGenerator, Dict, List, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .config import (
    APP_DIR,
    APP_NAME,
    APP_VERSION,
    DEFAULT_HOST,
    DEFAULT_PORT,
    EXAMPLES_DIR,
    MODULES_DIR,
    PROVIDER_PRESETS,
    WORLD_LIVE_DIR,
    ensure_dirs,
    get_or_create_bridge_token,
)
from .llm_client import chat_with_llm
from .watcher import LiveFileWatcher
from .world_store import WorldStore

ensure_dirs()
store = WorldStore()
bridge_token = get_or_create_bridge_token()


class EventBus:
    """In-memory Server-Sent Events pub/sub bus."""

    def __init__(self) -> None:
        self._subscribers: List[asyncio.Queue[Dict[str, Any]]] = []
        self._lock = asyncio.Lock()

    async def subscribe(self) -> asyncio.Queue[Dict[str, Any]]:
        q: asyncio.Queue[Dict[str, Any]] = asyncio.Queue(maxsize=128)
        async with self._lock:
            self._subscribers.append(q)
        return q

    async def unsubscribe(self, q: asyncio.Queue[Dict[str, Any]]) -> None:
        async with self._lock:
            if q in self._subscribers:
                self._subscribers.remove(q)

    async def publish(self, event_type: str, payload: Dict[str, Any]) -> None:
        event = {
            "id": uuid.uuid4().hex[:10],
            "type": event_type,
            "payload": payload,
            "ts": time.time(),
        }
        async with self._lock:
            dead: List[asyncio.Queue[Dict[str, Any]]] = []
            for q in self._subscribers:
                try:
                    q.put_nowait(event)
                except asyncio.QueueFull:
                    try:
                        q.get_nowait()
                        q.put_nowait(event)
                    except Exception:
                        dead.append(q)
            for q in dead:
                if q in self._subscribers:
                    self._subscribers.remove(q)

    @property
    def client_count(self) -> int:
        return len(self._subscribers)


bus = EventBus()


def _safe_module_name(name: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_\-\u4e00-\u9fff]", "_", name.strip())
    return cleaned[:64] or "module"


def _safe_agent_id(agent_id: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_\-]", "", agent_id.strip().lower())
    return cleaned[:24] or "nova"


AGENTS_DIR = WORLD_LIVE_DIR / "agents"
# Registry of active AI residents (rehydrated to frontend on bootstrap/reconnect!)
agent_registry: Dict[str, Dict[str, Any]] = {
    "nova": {
        "id": "nova",
        "name": store.settings.get("ai_name", "Nova"),
        "badge_color": "#38bdf8",
        "appearance": {"shirt": "#1e2430", "pants": "#2d3748", "skin": "#f3c6a0", "hair": "#1d1a1a", "eyeCol": "#1c1917", "accessory": "handsome"},
        "x": -0.2,
        "z": 1.8,
        "joined_at": time.time(),
        "last_seen": time.time(),
    }
}


def _ensure_agent_entry(agent_id: str, name: Optional[str] = None, badge_color: Optional[str] = None) -> Dict[str, Any]:
    aid = _safe_agent_id(agent_id)
    if aid not in agent_registry:
        palette = {
            "gpt": ("GPT", "#10b981", "#0f766e", "#f1f5f9", "#1e293b"),
            "codex": ("Codex", "#10b981", "#0f766e", "#f1f5f9", "#1e293b"),
            "gemini": ("Gemini", "#38bdf8", "#1e3a8a", "#334155", "#1d1a1a"),
            "claude": ("Claude", "#fb923c", "#9a3412", "#334155", "#2a1f1a"),
            "deepseek": ("DeepSeek", "#818cf8", "#3730a3", "#1e293b", "#111827"),
        }
        default_name, default_badge, shirt, pants, hair = palette.get(
            aid, (aid.title(), "#a78bfa", "#334155", "#1f2937", "#241d1d")
        )
        idx = len(agent_registry)
        agent_registry[aid] = {
            "id": aid,
            "name": name or default_name,
            "badge_color": badge_color or default_badge,
            "appearance": {
                "shirt": shirt,
                "pants": pants,
                "skin": "#f3c6a0",
                "hair": hair,
                "eyeCol": "#1c1917",
                "accessory": "handsome",
            },
            "x": 2.0 + (idx * 2.0),
            "z": 2.5 + (idx % 2) * 1.5,
            "joined_at": time.time(),
            "last_seen": time.time(),
        }
    else:
        if name:
            agent_registry[aid]["name"] = name
        if badge_color:
            agent_registry[aid]["badge_color"] = badge_color
        agent_registry[aid]["last_seen"] = time.time()
    return agent_registry[aid]


async def _on_brain_file_changed(code: str, path_str: str) -> None:
    await bus.publish(
        "code_push",
        {
            "agent_id": "nova",
            "code": code,
            "label": "world_live/ai_brain.js (hot-reload)",
            "source": "file_watch",
            "path": path_str,
            "auto_run": bool(store.settings.get("auto_run_code", True)),
        },
    )


async def _on_agent_file_changed(agent_id: str, code: str, path_str: str) -> None:
    entry = _ensure_agent_entry(agent_id)
    await bus.publish("agent_join", entry)
    await bus.publish(
        "code_push",
        {
            "agent_id": entry["id"],
            "code": code,
            "label": f"world_live/agents/{entry['id']}.js (hot-reload)",
            "source": "file_watch",
            "path": path_str,
            "auto_run": bool(store.settings.get("auto_run_code", True)),
        },
    )


async def _on_module_file_changed(name: str, code: str, path_str: str) -> None:
    await bus.publish(
        "module_updated",
        {
            "name": name,
            "code": code,
            "source": "file_watch",
            "enabled": bool(store.modules_state.get(name, True)),
            "path": path_str,
        },
    )


async def _on_app_file_changed(filename: str) -> None:
    await bus.publish(
        "app_reload",
        {"file": filename, "css_only": filename.lower().endswith(".css"), "ts": time.time()},
    )


watcher = LiveFileWatcher(
    _on_brain_file_changed,
    _on_module_file_changed,
    _on_agent_file_changed,
    _on_app_file_changed,
    interval=0.65,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_dirs()
    AGENTS_DIR.mkdir(parents=True, exist_ok=True)
    brain = WORLD_LIVE_DIR / "ai_brain.js"
    if not brain.exists():
        brain.write_text("// Default Nova live brain — edit this file while the app runs to hot-reload!\n", encoding="utf-8")
    watcher.start()
    yield
    await watcher.stop()


app = FastAPI(title=APP_NAME, version=APP_VERSION, lifespan=lifespan)

# Restrict CORS strictly to localhost origins for safety.
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"^https?://(127\.0\.0\.1|localhost)(:\d+)?$",
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)


@app.middleware("http")
async def disable_static_cache(request: Request, call_next):
    response = await call_next(request)
    p = request.url.path.lower()
    if p == "/" or p.endswith((".js", ".css", ".html")):
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
        response.headers["Pragma"] = "no-cache"
    return response


def verify_bridge_auth(x_bridge_token: Optional[str] = Header(default=None)) -> None:
    if not store.settings.get("bridge_require_token", False):
        return
    if not x_bridge_token or x_bridge_token.strip() != bridge_token:
        raise HTTPException(status_code=401, detail="Invalid or missing X-Bridge-Token header.")


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=6000)
    use_llm: bool = True


class BridgeSayRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=4000)
    duration: float = 6.0
    role: str = "ai"
    agent_id: Optional[str] = None
    name: Optional[str] = None
    mood: Optional[str] = None
    source: str = "bridge"


class BridgeCodeRequest(BaseModel):
    code: str = Field(..., min_length=1, max_length=80000)
    label: str = "Live AI Injection"
    agent_id: Optional[str] = None
    name: Optional[str] = None
    source: str = "bridge"
    message: Optional[str] = None
    persist_brain: bool = False
    force_run: bool = False
    save_snapshot: bool = True


class AgentJoinRequest(BaseModel):
    name: Optional[str] = None
    badge_color: Optional[str] = None
    appearance: Optional[Dict[str, Any]] = None
    x: Optional[float] = None
    z: Optional[float] = None
    greeting: Optional[str] = None


class BridgeBoardRequest(BaseModel):
    title: str = "Whiteboard"
    lines: List[str] = Field(default_factory=list)
    accent: str = "#38bdf8"


class ModuleSaveRequest(BaseModel):
    name: str
    code: str
    enabled: bool = True


class ModuleToggleRequest(BaseModel):
    enabled: bool


class SnapshotRequest(BaseModel):
    label: str = "Manual Snapshot"
    code: str = ""
    world_state: Optional[Dict[str, Any]] = None


@app.get("/api/health")
async def health() -> Dict[str, Any]:
    return {
        "ok": True,
        "app": APP_NAME,
        "version": APP_VERSION,
        "sse_clients": bus.client_count,
        "host": DEFAULT_HOST,
        "port": DEFAULT_PORT,
    }


@app.get("/api/bootstrap")
async def bootstrap() -> Dict[str, Any]:
    brain_path = WORLD_LIVE_DIR / "ai_brain.js"
    brain_code = brain_path.read_text(encoding="utf-8") if brain_path.exists() else ""
    return {
        "app": APP_NAME,
        "version": APP_VERSION,
        "settings": store.public_settings(),
        "providers": PROVIDER_PRESETS,
        "world": store.load_world(),
        "chat": store.chat_history[-80:],
        "brain_code": brain_code,
        "agents": list(agent_registry.values()),
        "modules": store.list_modules(),
        "examples": await list_examples(),
        "snapshots": store.list_snapshots(),
        "bridge": {
            "url": f"http://{DEFAULT_HOST}:{DEFAULT_PORT}",
            "require_token": bool(store.settings.get("bridge_require_token", False)),
            "token_preview": bridge_token[:6] + "...",
            "brain_file": str(brain_path),
            "agents_dir": str(AGENTS_DIR),
            "modules_dir": str(MODULES_DIR),
        },
    }


@app.get("/api/settings")
async def get_settings() -> Dict[str, Any]:
    return {
        "settings": store.public_settings(),
        "providers": PROVIDER_PRESETS,
        "bridge_token_required": bool(store.settings.get("bridge_require_token", False)),
    }


@app.post("/api/settings")
async def update_settings(request: Request) -> Dict[str, Any]:
    body = await request.json()
    if not isinstance(body, dict):
        raise HTTPException(status_code=400, detail="Expected JSON object.")
    updated = store.update_settings(body)
    await bus.publish("settings_updated", updated)
    return {"ok": True, "settings": updated}


@app.get("/api/bridge/info")
async def bridge_info() -> Dict[str, Any]:
    return {
        "url": f"http://{DEFAULT_HOST}:{DEFAULT_PORT}",
        "endpoints": {
            "state": "GET /api/bridge/state",
            "agents": "GET /api/bridge/agents",
            "agent_join": "POST /api/bridge/agents/{agent_id}/join",
            "agent_leave": "POST /api/bridge/agents/{agent_id}/leave",
            "agent_say": "POST /api/bridge/agents/{agent_id}/say",
            "agent_code": "POST /api/bridge/agents/{agent_id}/code",
            "push_code": "POST /api/bridge/code",
            "say": "POST /api/bridge/say",
            "events": "GET /api/events",
        },
        "brain_file": str(WORLD_LIVE_DIR / "ai_brain.js"),
        "agents_dir": str(AGENTS_DIR),
        "modules_dir": str(MODULES_DIR),
        "require_token": bool(store.settings.get("bridge_require_token", False)),
        "token_file": str((WORLD_LIVE_DIR.parent / "data" / "bridge_token.txt")),
        "sse_clients": bus.client_count,
    }


@app.get("/api/bridge/agents", dependencies=[Depends(verify_bridge_auth)])
async def bridge_list_agents() -> Dict[str, Any]:
    live_agents = store.live_telemetry.get("agents") or {}
    merged: List[Dict[str, Any]] = []
    for aid, info in agent_registry.items():
        merged.append({**info, "live": live_agents.get(aid)})
    return {"agents": merged, "count": len(merged)}


@app.post("/api/bridge/agents/{agent_id}/join", dependencies=[Depends(verify_bridge_auth)])
async def bridge_agent_join(agent_id: str, req: AgentJoinRequest) -> Dict[str, Any]:
    entry = _ensure_agent_entry(agent_id, name=req.name, badge_color=req.badge_color)
    if req.appearance and isinstance(req.appearance, dict):
        entry["appearance"].update(req.appearance)
    if req.x is not None:
        entry["x"] = float(req.x)
    if req.z is not None:
        entry["z"] = float(req.z)
    await bus.publish("agent_join", entry)
    if req.greeting:
        msg = store.add_chat(
            "ai",
            req.greeting,
            source=f"agent:{entry['id']}",
            meta={"agent_id": entry["id"], "speaker": entry["name"], "badge_color": entry["badge_color"]},
        )
        await bus.publish("chat_message", msg)
        await bus.publish("ai_say", {"agent_id": entry["id"], "text": req.greeting, "duration": 6.0})
    return {"ok": True, "agent": entry, "sse_clients": bus.client_count}


@app.post("/api/bridge/agents/{agent_id}/leave", dependencies=[Depends(verify_bridge_auth)])
async def bridge_agent_leave(agent_id: str) -> Dict[str, Any]:
    aid = _safe_agent_id(agent_id)
    if aid == "nova":
        raise HTTPException(status_code=400, detail="Default resident 'nova' cannot be despawned.")
    removed = agent_registry.pop(aid, None)
    await bus.publish("agent_leave", {"agent_id": aid})
    return {"ok": True, "removed": bool(removed), "agent_id": aid}


@app.post("/api/bridge/agents/{agent_id}/say", dependencies=[Depends(verify_bridge_auth)])
async def bridge_agent_say(agent_id: str, req: BridgeSayRequest) -> Dict[str, Any]:
    entry = _ensure_agent_entry(agent_id, name=req.name)
    await bus.publish("agent_join", entry)
    msg = store.add_chat(
        "ai",
        req.text,
        source=f"agent:{entry['id']}",
        meta={"agent_id": entry["id"], "speaker": entry["name"], "badge_color": entry["badge_color"], "duration": req.duration},
    )
    await bus.publish("chat_message", msg)
    await bus.publish("ai_say", {"agent_id": entry["id"], "text": req.text, "duration": req.duration})
    return {"ok": True, "agent": entry, "entry": msg}


@app.post("/api/bridge/agents/{agent_id}/code", dependencies=[Depends(verify_bridge_auth)])
async def bridge_agent_code(agent_id: str, req: BridgeCodeRequest) -> Dict[str, Any]:
    entry = _ensure_agent_entry(agent_id, name=req.name)
    aid = entry["id"]
    await bus.publish("agent_join", entry)
    snap = store.create_snapshot(f"[{entry['name']}] {req.label}", req.code) if req.save_snapshot else None
    if req.persist_brain:
        AGENTS_DIR.mkdir(parents=True, exist_ok=True)
        (AGENTS_DIR / f"{aid}.js").write_text(req.code, encoding="utf-8")
        watcher.seed()
    if req.message:
        msg = store.add_chat(
            "ai",
            req.message,
            source=f"agent:{aid}",
            meta={"agent_id": aid, "speaker": entry["name"], "badge_color": entry["badge_color"]},
        )
        await bus.publish("chat_message", msg)
        await bus.publish("ai_say", {"agent_id": aid, "text": req.message, "duration": 6.0})
    code_entry = store.add_chat(
        "code",
        f"[{entry['name']}] 注入：{req.label} ({len(req.code)} 字符)",
        source=f"agent:{aid}",
        meta={"agent_id": aid, "snapshot_id": snap["id"] if snap else None},
    )
    await bus.publish("chat_message", code_entry)
    await bus.publish(
        "code_push",
        {
            "agent_id": aid,
            "code": req.code,
            "label": f"[{entry['name']}] {req.label}",
            "source": f"agent:{aid}",
            "auto_run": True if req.force_run else bool(store.settings.get("auto_run_code", True)),
            "snapshot": snap,
        },
    )
    return {"ok": True, "agent": entry, "snapshot": snap, "sse_clients": bus.client_count}


@app.get("/api/bridge/state", dependencies=[Depends(verify_bridge_auth)])
async def bridge_get_state() -> Dict[str, Any]:
    return {
        "telemetry": store.live_telemetry,
        "agents": list(agent_registry.values()),
        "recent_chat": store.chat_history[-24:],
        "mode": store.settings.get("mode", "free"),
        "ai_name": store.settings.get("ai_name", "Nova"),
        "human_name": store.settings.get("human_name", "Player"),
        "sse_clients": bus.client_count,
    }


@app.post("/api/telemetry")
async def update_telemetry(request: Request) -> Dict[str, Any]:
    body = await request.json()
    if isinstance(body, dict):
        body["updated_at"] = time.time()
        store.live_telemetry = body
    return {"ok": True}


@app.post("/api/chat")
async def post_chat(req: ChatRequest) -> Dict[str, Any]:
    human_entry = store.add_chat("human", req.message, source="ui")
    await bus.publish("chat_message", human_entry)

    # Notify live AI brain hooks that human spoke
    await bus.publish("human_spoke", {"text": req.message, "ts": human_entry["ts"]})

    if not req.use_llm:
        return {"ok": True, "human": human_entry, "ai": None, "code": ""}

    # When API key is missing for cloud providers, return a clear helpful status without crashing
    base_url = str(store.settings.get("base_url") or "")
    needs_key = "api.deepseek.com" in base_url or "api.openai.com" in base_url
    if needs_key and not str(store.settings.get("api_key") or "").strip():
        hint = "提示：未填云端 API Key（可在 ⚙️ 接 DeepSeek/Ollama，或通过本机桥接对话）。"
        already_warned = any(e.get("source") == "key_hint" for e in store.chat_history[-10:])
        sys_entry = None
        if not already_warned:
            sys_entry = store.add_chat("system", hint, source="key_hint")
            await bus.publish("chat_message", sys_entry)
        return {"ok": True, "human": human_entry, "system": sys_entry, "code": "", "needs_key": True}

    try:
        result = await chat_with_llm(store.settings, store.chat_history[:-1], req.message, store.live_telemetry)
    except Exception as exc:
        err_entry = store.add_chat("system", f"AI 调用失败：{exc}", source="error")
        await bus.publish("chat_message", err_entry)
        return {"ok": False, "human": human_entry, "error": str(exc)}

    ai_entry = store.add_chat("ai", result["reply"], source="llm", meta={"model": result.get("model", "")})
    await bus.publish("chat_message", ai_entry)

    code = result.get("code", "")
    if code:
        snap = store.create_snapshot(f"LLM: {req.message[:28]}", code)
        await bus.publish(
            "code_push",
            {
                "code": code,
                "label": f"AI Live Code · {req.message[:28]}",
                "source": "llm",
                "auto_run": bool(store.settings.get("auto_run_code", True)),
                "snapshot": snap,
            },
        )
        code_entry = store.add_chat("code", f"已生成实时世界代码 ({len(code)} 字符)", source="llm", meta={"snapshot_id": snap["id"]})
        await bus.publish("chat_message", code_entry)

    return {"ok": True, "human": human_entry, "ai": ai_entry, "code": code}


@app.post("/api/chat/clear")
async def clear_chat() -> Dict[str, Any]:
    store.clear_chat()
    await bus.publish("chat_cleared", {})
    return {"ok": True}


@app.post("/api/bridge/say", dependencies=[Depends(verify_bridge_auth)])
async def bridge_say(req: BridgeSayRequest) -> Dict[str, Any]:
    if req.agent_id:
        return await bridge_agent_say(req.agent_id, req)
    role = req.role if req.role in ("ai", "system", "human") else "ai"
    aid = "nova" if role == "ai" else None
    meta = {"mood": req.mood, "duration": req.duration}
    if aid:
        meta["agent_id"] = aid
        meta["speaker"] = agent_registry["nova"]["name"]
        meta["badge_color"] = agent_registry["nova"]["badge_color"]
    entry = store.add_chat(role, req.text, source=req.source, meta=meta)
    await bus.publish("chat_message", entry)
    if role == "ai":
        await bus.publish("ai_say", {"agent_id": "nova", "text": req.text, "duration": req.duration, "mood": req.mood})
    return {"ok": True, "entry": entry}


@app.post("/api/bridge/code", dependencies=[Depends(verify_bridge_auth)])
async def bridge_push_code(req: BridgeCodeRequest) -> Dict[str, Any]:
    if req.agent_id:
        return await bridge_agent_code(req.agent_id, req)
    snap = None
    if req.save_snapshot:
        snap = store.create_snapshot(req.label, req.code)
    if req.persist_brain:
        brain_path = WORLD_LIVE_DIR / "ai_brain.js"
        brain_path.write_text(req.code, encoding="utf-8")
        watcher.seed()
    if req.message:
        entry = store.add_chat(
            "ai",
            req.message,
            source=req.source,
            meta={"agent_id": "nova", "speaker": agent_registry["nova"]["name"], "badge_color": agent_registry["nova"]["badge_color"]},
        )
        await bus.publish("chat_message", entry)
        await bus.publish("ai_say", {"agent_id": "nova", "text": req.message, "duration": 6.0})

    code_entry = store.add_chat(
        "code",
        f"[{req.source}] 注入代码：{req.label} ({len(req.code)} 字符)",
        source=req.source,
        meta={"agent_id": "nova", "snapshot_id": snap["id"] if snap else None},
    )
    await bus.publish("chat_message", code_entry)
    await bus.publish(
        "code_push",
        {
            "agent_id": "nova",
            "code": req.code,
            "label": req.label,
            "source": req.source,
            "auto_run": True if req.force_run else bool(store.settings.get("auto_run_code", True)),
            "snapshot": snap,
        },
    )
    return {"ok": True, "snapshot": snap, "sse_clients": bus.client_count}


@app.post("/api/bridge/board", dependencies=[Depends(verify_bridge_auth)])
async def bridge_board(req: BridgeBoardRequest) -> Dict[str, Any]:
    payload = {"title": req.title, "lines": req.lines, "accent": req.accent}
    await bus.publish("board_update", payload)
    return {"ok": True, "board": payload}


@app.post("/api/world/save")
async def save_world(request: Request) -> Dict[str, Any]:
    body = await request.json()
    if not isinstance(body, dict):
        raise HTTPException(status_code=400, detail="Invalid world state.")
    return store.save_world(body)


@app.get("/api/world/load")
async def load_world() -> Dict[str, Any]:
    return store.load_world()


@app.get("/api/snapshots")
async def list_snapshots() -> List[Dict[str, Any]]:
    return store.list_snapshots()


@app.post("/api/snapshots")
async def create_snapshot(req: SnapshotRequest) -> Dict[str, Any]:
    snap = store.create_snapshot(req.label, req.code, req.world_state)
    return {"ok": True, "snapshot": snap}


@app.get("/api/snapshots/{snap_id}")
async def get_snapshot(snap_id: str) -> Dict[str, Any]:
    snap = store.get_snapshot(snap_id)
    if not snap:
        raise HTTPException(status_code=404, detail="Snapshot not found.")
    return snap


@app.get("/api/examples")
async def list_examples() -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    if not EXAMPLES_DIR.exists():
        return out
    for p in sorted(EXAMPLES_DIR.glob("*.js")):
        text = p.read_text(encoding="utf-8")
        first_line = text.splitlines()[0].lstrip("/ ").strip() if text else p.stem
        out.append({"id": p.stem, "filename": p.name, "title": first_line, "size": len(text)})
    return out


@app.get("/api/examples/{example_id}")
async def get_example(example_id: str) -> Dict[str, Any]:
    safe = _safe_module_name(example_id)
    path = EXAMPLES_DIR / f"{safe}.js"
    if not path.exists():
        raise HTTPException(status_code=404, detail="Example not found.")
    return {"id": safe, "code": path.read_text(encoding="utf-8")}


@app.get("/api/modules")
async def get_modules() -> List[Dict[str, Any]]:
    return store.list_modules()


@app.get("/api/modules/{name}")
async def read_module(name: str) -> Dict[str, Any]:
    safe = _safe_module_name(name)
    path = MODULES_DIR / f"{safe}.js"
    if not path.exists():
        raise HTTPException(status_code=404, detail="Module not found.")
    return {
        "name": safe,
        "code": path.read_text(encoding="utf-8"),
        "enabled": bool(store.modules_state.get(safe, True)),
    }


@app.post("/api/modules")
async def save_module(req: ModuleSaveRequest) -> Dict[str, Any]:
    safe = _safe_module_name(req.name)
    path = MODULES_DIR / f"{safe}.js"
    path.write_text(req.code, encoding="utf-8")
    store.set_module_enabled(safe, req.enabled)
    watcher.seed()
    await bus.publish("module_updated", {"name": safe, "code": req.code, "enabled": req.enabled, "source": "ui"})
    return {"ok": True, "name": safe, "enabled": req.enabled}


@app.post("/api/modules/{name}/toggle")
async def toggle_module(name: str, req: ModuleToggleRequest) -> Dict[str, Any]:
    safe = _safe_module_name(name)
    state = store.set_module_enabled(safe, req.enabled)
    await bus.publish("module_toggled", state)
    return {"ok": True, **state}


@app.delete("/api/modules/{name}")
async def delete_module(name: str) -> Dict[str, Any]:
    safe = _safe_module_name(name)
    path = MODULES_DIR / f"{safe}.js"
    if path.exists():
        path.unlink()
    store.modules_state.pop(safe, None)
    watcher.seed()
    await bus.publish("module_deleted", {"name": safe})
    return {"ok": True, "name": safe}


@app.get("/api/events")
async def sse_events(request: Request) -> StreamingResponse:
    q = await bus.subscribe()

    async def stream() -> AsyncGenerator[str, None]:
        try:
            hello = {"ok": True, "ts": time.time(), "app": APP_NAME}
            yield f"event: connected\ndata: {json.dumps(hello)}\n\n"
            while True:
                if await request.is_disconnected():
                    break
                try:
                    event = await asyncio.wait_for(q.get(), timeout=15.0)
                    yield f"event: message\ndata: {json.dumps(event, ensure_ascii=False)}\n\n"
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
        finally:
            await bus.unsubscribe(q)

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# Serve static frontend cleanly
app.mount("/css", StaticFiles(directory=str(APP_DIR / "css")), name="css")
app.mount("/js", StaticFiles(directory=str(APP_DIR / "js")), name="js")
app.mount("/vendor", StaticFiles(directory=str(APP_DIR / "vendor")), name="vendor")


@app.get("/")
async def index() -> FileResponse:
    return FileResponse(str(APP_DIR / "index.html"))


@app.get("/favicon.ico")
async def favicon() -> Response:
    return Response(status_code=204)
