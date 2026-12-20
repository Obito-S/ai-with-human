"""Zero-dependency CLI bridge for single & multi-agent AI co-op inside AI with Human."""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_URL = os.environ.get("AIWH_URL", "http://127.0.0.1:43210")


def _headers() -> dict[str, str]:
    h = {"Content-Type": "application/json"}
    tok = os.environ.get("AIWH_BRIDGE_TOKEN", "").strip()
    if not tok:
        tok_file = ROOT_DIR / "data" / "bridge_token.txt"
        if tok_file.exists():
            tok = tok_file.read_text(encoding="utf-8").strip()
    if tok:
        h["X-Bridge-Token"] = tok
    return h


def _req(method: str, url: str, payload: dict | None = None) -> dict:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(url, data=data, headers=_headers(), method=method)
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        print(f"HTTP {e.code}: {e.read().decode('utf-8', errors='replace')}", file=sys.stderr)
        raise SystemExit(1)


def main() -> int:
    parser = argparse.ArgumentParser(description="Control AI with Human (supports multiple concurrent AI agents!).")
    parser.add_argument("--url", default=DEFAULT_URL, help="Bridge base URL")
    parser.add_argument("--agent", default="", help="Target agent id (e.g. nova, gpt, gemini, claude, deepseek)")
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("state", help="Inspect human, all AI agents, time, and recent chat")
    sub.add_parser("agents", help="List all active AI residents")

    p_join = sub.add_parser("join", help="Spawn your own independent AI body inside the world")
    p_join.add_argument("agent_id", help="Unique id, e.g. gpt or gemini")
    p_join.add_argument("--name", default=None)
    p_join.add_argument("--color", dest="badge_color", default=None, help="Badge hex color, e.g. #10b981")
    p_join.add_argument("--x", type=float, default=None)
    p_join.add_argument("--z", type=float, default=None)
    p_join.add_argument("--greeting", default=None)

    p_leave = sub.add_parser("leave", help="Despawn an AI agent body")
    p_leave.add_argument("agent_id")

    p_say = sub.add_parser("say", help="Speak in-world as an AI resident")
    p_say.add_argument("text")
    p_say.add_argument("--name", default=None)
    p_say.add_argument("--duration", type=float, default=6.0)

    p_code = sub.add_parser("code", help="Inject live World SDK JavaScript for an AI resident")
    p_code.add_argument("--file", help="Path to .js file")
    p_code.add_argument("--eval", dest="inline_code", help="Inline JavaScript string")
    p_code.add_argument("--label", default="External Agent Code")
    p_code.add_argument("--message", default=None)
    p_code.add_argument("--name", default=None)
    p_code.add_argument("--persist", action="store_true", help="Persist to world_live/agents/<id>.js (or ai_brain.js)")
    p_code.add_argument("--force", action="store_true", help="Run immediately regardless of auto_run toggle")

    args = parser.parse_args()
    base = args.url.rstrip("/")
    aid = args.agent.strip().lower()

    if args.cmd == "state":
        print(json.dumps(_req("GET", f"{base}/api/bridge/state"), ensure_ascii=False, indent=2))
    elif args.cmd == "agents":
        print(json.dumps(_req("GET", f"{base}/api/bridge/agents"), ensure_ascii=False, indent=2))
    elif args.cmd == "join":
        out = _req(
            "POST",
            f"{base}/api/bridge/agents/{args.agent_id}/join",
            {
                "name": args.name,
                "badge_color": args.badge_color,
                "x": args.x,
                "z": args.z,
                "greeting": args.greeting,
            },
        )
        print(json.dumps(out, ensure_ascii=False, indent=2))
    elif args.cmd == "leave":
        print(json.dumps(_req("POST", f"{base}/api/bridge/agents/{args.agent_id}/leave", {}), ensure_ascii=False, indent=2))
    elif args.cmd == "say":
        ep = f"{base}/api/bridge/agents/{aid}/say" if aid else f"{base}/api/bridge/say"
        out = _req("POST", ep, {"text": args.text, "name": args.name, "duration": args.duration})
        print(json.dumps(out, ensure_ascii=False, indent=2))
    elif args.cmd == "code":
        if args.file:
            code = Path(args.file).read_text(encoding="utf-8")
        elif args.inline_code:
            code = args.inline_code
        else:
            code = sys.stdin.read()
        ep = f"{base}/api/bridge/agents/{aid}/code" if aid else f"{base}/api/bridge/code"
        out = _req(
            "POST",
            ep,
            {
                "code": code,
                "label": args.label,
                "name": args.name,
                "message": args.message,
                "persist_brain": args.persist,
                "force_run": args.force,
            },
        )
        print(json.dumps(out, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
