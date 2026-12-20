"""Zero-dependency CLI bridge for external AI agents to join AI with Human in real time."""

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
    parser = argparse.ArgumentParser(description="Control AI with Human live world via local HTTP bridge.")
    parser.add_argument("--url", default=DEFAULT_URL, help="Bridge base URL (default: http://127.0.0.1:43210)")
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("state", help="Inspect human/AI coordinates, time, whiteboard, and chat")

    p_say = sub.add_parser("say", help="Make Nova speak inside the 3D world")
    p_say.add_argument("text")
    p_say.add_argument("--mood", default="happy")
    p_say.add_argument("--duration", type=float, default=6.0)

    p_code = sub.add_parser("code", help="Inject live World SDK JavaScript directly into the running world")
    p_code.add_argument("--file", help="Path to .js file")
    p_code.add_argument("--eval", dest="inline_code", help="Inline JavaScript string")
    p_code.add_argument("--label", default="External Agent Code")
    p_code.add_argument("--message", default=None)
    p_code.add_argument("--persist", action="store_true", help="Also write into world_live/ai_brain.js")
    p_code.add_argument("--force", action="store_true", help="Run immediately regardless of auto_run toggle")

    p_board = sub.add_parser("board", help="Update the 3D Whiteboard text")
    p_board.add_argument("--title", required=True)
    p_board.add_argument("--line", action="append", default=[])
    p_board.add_argument("--accent", default="#38bdf8")

    args = parser.parse_args()
    base = args.url.rstrip("/")

    if args.cmd == "state":
        print(json.dumps(_req("GET", f"{base}/api/bridge/state"), ensure_ascii=False, indent=2))
    elif args.cmd == "say":
        out = _req("POST", f"{base}/api/bridge/say", {"text": args.text, "mood": args.mood, "duration": args.duration})
        print(json.dumps(out, ensure_ascii=False, indent=2))
    elif args.cmd == "code":
        if args.file:
            code = Path(args.file).read_text(encoding="utf-8")
        elif args.inline_code:
            code = args.inline_code
        else:
            code = sys.stdin.read()
        out = _req(
            "POST",
            f"{base}/api/bridge/code",
            {
                "code": code,
                "label": args.label,
                "message": args.message,
                "persist_brain": args.persist,
                "force_run": args.force,
            },
        )
        print(json.dumps(out, ensure_ascii=False, indent=2))
    elif args.cmd == "board":
        out = _req(
            "POST",
            f"{base}/api/bridge/board",
            {"title": args.title, "lines": args.line, "accent": args.accent},
        )
        print(json.dumps(out, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
