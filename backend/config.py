"""Configuration, paths, and provider presets for AI with Human."""

from __future__ import annotations

import os
import secrets
from pathlib import Path
from typing import Any, Dict

APP_NAME = "AI with Human"
APP_VERSION = "1.0.0"

ROOT_DIR = Path(__file__).resolve().parent.parent
APP_DIR = ROOT_DIR / "app"
WORLD_LIVE_DIR = ROOT_DIR / "world_live"
MODULES_DIR = WORLD_LIVE_DIR / "modules"
EXAMPLES_DIR = ROOT_DIR / "examples"
DATA_DIR = ROOT_DIR / "data"
SAVES_DIR = DATA_DIR / "saves"
SNAPSHOTS_DIR = DATA_DIR / "snapshots"
LOGS_DIR = ROOT_DIR / "logs"

CONFIG_FILE = DATA_DIR / "config.json"
TOKEN_FILE = DATA_DIR / "bridge_token.txt"
WORLD_STATE_FILE = SAVES_DIR / "current_world.json"
CHAT_HISTORY_FILE = DATA_DIR / "chat_history.json"
MODULES_STATE_FILE = DATA_DIR / "modules_state.json"

DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = int(os.environ.get("AIWH_PORT", "43210"))

PROVIDER_PRESETS: Dict[str, Dict[str, Any]] = {
    "deepseek": {
        "label": "DeepSeek API",
        "base_url": "https://api.deepseek.com/v1",
        "model": "deepseek-chat",
        "needs_key": True,
    },
    "openai": {
        "label": "OpenAI / Compatible",
        "base_url": "https://api.openai.com/v1",
        "model": "gpt-4o-mini",
        "needs_key": True,
    },
    "ollama": {
        "label": "Ollama (Local)",
        "base_url": "http://127.0.0.1:11434/v1",
        "model": "qwen2.5-coder:7b",
        "needs_key": False,
    },
    "ykai": {
        "label": "Local llama.cpp / ykai",
        "base_url": "http://127.0.0.1:8080/v1",
        "model": "local-model",
        "needs_key": False,
    },
    "custom": {
        "label": "Custom OpenAI-Compatible",
        "base_url": "http://127.0.0.1:1234/v1",
        "model": "local-model",
        "needs_key": False,
    },
}

DEFAULT_SETTINGS: Dict[str, Any] = {
    "provider": "deepseek",
    "base_url": "https://api.deepseek.com/v1",
    "api_key": "",
    "model": "deepseek-chat",
    "temperature": 0.65,
    "auto_run_code": True,
    "bridge_require_token": False,
    "language": "zh",
    "ai_name": "Nova",
    "human_name": "Player",
    "mode": "free",  # natural continuous world
    "time_of_day": 10.5,  # crisp morning sunlight
    "auto_cycle_time": True,
    "sound_enabled": True,
}


def ensure_dirs() -> None:
    for d in (
        APP_DIR,
        WORLD_LIVE_DIR,
        MODULES_DIR,
        EXAMPLES_DIR,
        DATA_DIR,
        SAVES_DIR,
        SNAPSHOTS_DIR,
        LOGS_DIR,
    ):
        d.mkdir(parents=True, exist_ok=True)


def get_or_create_bridge_token() -> str:
    ensure_dirs()
    env_tok = os.environ.get("AIWH_BRIDGE_TOKEN", "").strip()
    if env_tok:
        return env_tok
    if TOKEN_FILE.exists():
        tok = TOKEN_FILE.read_text(encoding="utf-8").strip()
        if len(tok) >= 16:
            return tok
    tok = secrets.token_urlsafe(24)
    TOKEN_FILE.write_text(tok, encoding="utf-8")
    return tok
