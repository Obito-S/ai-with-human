"""JSON persistence for settings, world state, chat history, snapshots, and modules."""

from __future__ import annotations

import json
import time
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

from .config import (
    CHAT_HISTORY_FILE,
    CONFIG_FILE,
    DEFAULT_SETTINGS,
    MODULES_DIR,
    MODULES_STATE_FILE,
    SNAPSHOTS_DIR,
    WORLD_STATE_FILE,
    ensure_dirs,
)


def _read_json(path: Path, default: Any) -> Any:
    if not path.exists():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return default


def _write_json(path: Path, data: Any) -> None:
    ensure_dirs()
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)


class WorldStore:
    def __init__(self) -> None:
        ensure_dirs()
        self.settings: Dict[str, Any] = self._load_settings()
        self.world_state: Dict[str, Any] = _read_json(WORLD_STATE_FILE, {})
        self.chat_history: List[Dict[str, Any]] = _read_json(CHAT_HISTORY_FILE, [])
        self.modules_state: Dict[str, bool] = _read_json(MODULES_STATE_FILE, {})
        # Live snapshot cache pushed by the frontend for external agents to inspect.
        self.live_telemetry: Dict[str, Any] = {
            "human": {"x": 2, "y": 4, "z": 6, "yaw": 0},
            "ai": {"x": -2, "y": 4, "z": 4, "activity": "wandering", "following": False, "build_queue": 0},
            "edits_count": 0,
            "time_of_day": self.settings.get("time_of_day", 10.5),
            "updated_at": time.time(),
        }

    def _load_settings(self) -> Dict[str, Any]:
        loaded = _read_json(CONFIG_FILE, {})
        merged = dict(DEFAULT_SETTINGS)
        if isinstance(loaded, dict):
            merged.update(loaded)
        return merged

    def public_settings(self) -> Dict[str, Any]:
        out = dict(self.settings)
        key = str(out.get("api_key") or "")
        out["has_api_key"] = bool(key.strip())
        out["api_key_masked"] = (key[:4] + "..." + key[-4:]) if len(key) > 10 else ("***" if key else "")
        out["api_key"] = ""  # Never leak raw key back to browser DOM/API
        return out

    def update_settings(self, patch: Dict[str, Any]) -> Dict[str, Any]:
        allowed = set(DEFAULT_SETTINGS.keys())
        for k, v in patch.items():
            if k not in allowed:
                continue
            # Keep existing api_key when UI sends empty string unless explicit clear flag
            if k == "api_key" and v == "" and not patch.get("clear_api_key"):
                continue
            self.settings[k] = v
        if patch.get("clear_api_key"):
            self.settings["api_key"] = ""
        _write_json(CONFIG_FILE, self.settings)
        return self.public_settings()

    def save_world(self, state: Dict[str, Any]) -> Dict[str, Any]:
        payload = {
            "saved_at": time.time(),
            "state": state,
        }
        self.world_state = payload
        _write_json(WORLD_STATE_FILE, payload)
        return {"ok": True, "saved_at": payload["saved_at"]}

    def load_world(self) -> Dict[str, Any]:
        return self.world_state or {}

    def add_chat(self, role: str, text: str, source: str = "ui", meta: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        entry = {
            "id": uuid.uuid4().hex[:10],
            "role": role,  # human | ai | system | code
            "text": text,
            "source": source,
            "meta": meta or {},
            "ts": time.time(),
        }
        self.chat_history.append(entry)
        if len(self.chat_history) > 200:
            self.chat_history = self.chat_history[-200:]
        _write_json(CHAT_HISTORY_FILE, self.chat_history)
        return entry

    def clear_chat(self) -> None:
        self.chat_history = []
        _write_json(CHAT_HISTORY_FILE, self.chat_history)

    def create_snapshot(self, label: str, code: str, world_state: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        snap_id = f"{int(time.time() * 1000)}_{uuid.uuid4().hex[:6]}"
        snap = {
            "id": snap_id,
            "label": label or "Snapshot",
            "code": code,
            "world_state": world_state,
            "created_at": time.time(),
        }
        _write_json(SNAPSHOTS_DIR / f"{snap_id}.json", snap)
        # Keep latest 40 snapshots
        snaps = sorted(SNAPSHOTS_DIR.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True)
        for old in snaps[40:]:
            try:
                old.unlink()
            except OSError:
                pass
        return {
            "id": snap["id"],
            "label": snap["label"],
            "created_at": snap["created_at"],
            "code_preview": code[:200],
        }

    def list_snapshots(self) -> List[Dict[str, Any]]:
        out: List[Dict[str, Any]] = []
        for p in sorted(SNAPSHOTS_DIR.glob("*.json"), key=lambda x: x.stat().st_mtime, reverse=True)[:40]:
            data = _read_json(p, None)
            if not isinstance(data, dict):
                continue
            out.append(
                {
                    "id": data.get("id", p.stem),
                    "label": data.get("label", "Snapshot"),
                    "created_at": data.get("created_at", p.stat().st_mtime),
                    "code_preview": str(data.get("code") or "")[:180],
                    "has_world": data.get("world_state") is not None,
                }
            )
        return out

    def get_snapshot(self, snap_id: str) -> Optional[Dict[str, Any]]:
        safe = "".join(ch for ch in snap_id if ch.isalnum() or ch in ("_", "-"))
        path = SNAPSHOTS_DIR / f"{safe}.json"
        data = _read_json(path, None)
        return data if isinstance(data, dict) else None

    def list_modules(self) -> List[Dict[str, Any]]:
        ensure_dirs()
        items: List[Dict[str, Any]] = []
        for p in sorted(MODULES_DIR.glob("*.js")):
            name = p.stem
            items.append(
                {
                    "name": name,
                    "filename": p.name,
                    "enabled": bool(self.modules_state.get(name, True)),
                    "size": p.stat().st_size,
                    "mtime": p.stat().st_mtime,
                }
            )
        return items

    def set_module_enabled(self, name: str, enabled: bool) -> Dict[str, Any]:
        self.modules_state[name] = bool(enabled)
        _write_json(MODULES_STATE_FILE, self.modules_state)
        return {"name": name, "enabled": bool(enabled)}
