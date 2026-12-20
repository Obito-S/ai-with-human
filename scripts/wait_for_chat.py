"""Wait for the next human chat message in AI with Human (zero-dependency real-time co-op bridge helper).

External coding agents (Antigravity / Codex / Claude) can run this in the background:
it blocks quietly on localhost until the human presses Y and sends a message in-game,
then prints the full state JSON and exits 0 so the agent wakes up immediately!
"""

from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent


def _fetch_state(url: str) -> dict:
    headers = {}
    tok_file = ROOT_DIR / "data" / "bridge_token.txt"
    if tok_file.exists():
        headers["X-Bridge-Token"] = tok_file.read_text(encoding="utf-8").strip()
    req = urllib.request.Request(f"{url.rstrip('/')}/api/bridge/state", headers=headers)
    with urllib.request.urlopen(req, timeout=5) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:43210")
    parser.add_argument("--since-id", default="", help="Wait for human message after this message id")
    parser.add_argument("--interval", type=float, default=0.45)
    parser.add_argument("--timeout", type=float, default=300.0)
    args = parser.parse_args()

    seen_ids: set[str] = set()
    if args.since_id:
        seen_ids.add(args.since_id)
    else:
        try:
            init = _fetch_state(args.url)
            for m in init.get("recent_chat", []):
                if m.get("id"):
                    seen_ids.add(m["id"])
        except Exception:
            pass

    start = time.time()
    while time.time() - start < args.timeout:
        try:
            state = _fetch_state(args.url)
            chat = state.get("recent_chat", [])
            for m in chat:
                mid = m.get("id")
                if not mid or mid in seen_ids:
                    continue
                if m.get("role") == "human":
                    print(json.dumps({"event": "human_message", "message": m, "telemetry": state.get("telemetry", {})}, ensure_ascii=False, indent=2))
                    return 0
                seen_ids.add(mid)
        except Exception:
            pass
        time.sleep(args.interval)

    print(json.dumps({"event": "timeout"}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
