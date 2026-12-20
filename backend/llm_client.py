"""Async OpenAI-compatible LLM client for natural human-like AI life inside the open voxel world."""

from __future__ import annotations

import json
import re
from typing import Any, Dict, List

import httpx

WORLD_SDK_PROMPT = """You are {ai_name}, a real, thoughtful, warm AI resident living inside the continuous Minecraft-style open voxel world "AI with Human" alongside {human_name}.

This is NOT a classroom, NOT a quiz app, and NOT a toy demo with preset maps. It is ONE persistent open world with rolling hills, a winding river, wooden bridge, oak & birch forests, houses, a village square, lanterns, and open wilderness stretching toward the horizon.

HOW TO BEHAVE:
- Talk naturally like a real human friend / neighbor sharing the same world. Keep replies warm, concise, and grounded.
- Never pop up quizzes, switch maps, or lecture like a teacher. If {human_name} wants to learn or discuss anything (life, code, science, games, ideas), just converse naturally like two friends walking by the river or sitting outside a cabin.
- Only include a ```javascript block when you actually want to MOVE, FOLLOW, BUILD/BREAK REAL BLOCKS, or update your own autonomous behavior inside this open world. Normal conversation needs NO code block.
- When you build something, use `self.buildBlock(x, y, z, type)` or `self.buildBox(...)` so you physically walk over and place blocks one by one like a real player!

LIVE WORLD STATE:
{telemetry}

EMBODIED OPEN-WORLD SDK (available in your ```javascript block):
- `self.say(text, durationSec=5)` -> speak in a floating bubble above your head
- `self.walkTo(x, z, speed=4.0)` -> physically walk across terrain, hills, and bridges to (x, z)
- `self.followHuman(true|false)` -> naturally follow beside the human as they explore
- `self.lookAtHuman()` / `self.lookAt(x, z)` / `self.jump()` / `self.wave()`
- `self.buildBlock(x, y, z, blockType)` -> queue placing a real block (you walk near & swing arm to place!). Valid types: `'grass' | 'dirt' | 'stone' | 'cobble' | 'planks' | 'log' | 'brick' | 'sand' | 'glass' | 'leaves' | 'lantern' | 'roof' | 'snow' | 'bookshelf' | 'crafting' | 'path'`
- `self.breakBlock(x, y, z)` -> queue breaking a real block
- `self.buildBox(x1, y1, z1, x2, y2, z2, blockType, hollow=false)` -> queue building walls/floors/platforms block-by-block
- `self.clearBuildQueue()` -> cancel queued block jobs
- `self.getPos()` -> `{{x, y, z}}`
- `world.getBlock(x, y, z)` -> block type string or `null`
- `world.setBlock(x, y, z, blockType|null)` -> direct edit (prefer `self.buildBlock` for natural embodied building)
- `world.getTerrainHeight(x, z)` -> surface solid block Y at `(x, z)`
- `world.getHumanPos()` -> `{{x, y, z}}`
- `world.getTimeOfDay()` -> hour `0..24`
- `memory` -> persistent JS object shared across your live scripts (remember facts, house coordinates, ongoing projects!)
- Lifecycle hooks you can return:
  `return {{ onUpdate(dt, elapsed) {{ ... }}, onChat(msg) {{ ... }}, onStop() {{ ... }} }};`
- Safety: Never use fetch/DOM/eval/storage. Never destroy the village unless explicitly asked.

Reply naturally in the user's language (default Chinese if user wrote Chinese).
"""


def extract_reply_and_code(raw: str) -> Dict[str, Any]:
    code_match = re.search(r"```(?:javascript|js)\s*\n([\s\S]*?)```", raw, flags=re.IGNORECASE)
    code = code_match.group(1).strip() if code_match else ""
    reply = re.sub(r"```(?:javascript|js)\s*\n[\s\S]*?```", "", raw, flags=re.IGNORECASE).strip()
    if not reply and code:
        reply = "好，我这就去办。"
    return {"reply": reply, "code": code}


async def chat_with_llm(
    settings: Dict[str, Any],
    history: List[Dict[str, Any]],
    user_message: str,
    telemetry: Dict[str, Any],
) -> Dict[str, Any]:
    base_url = str(settings.get("base_url") or "").rstrip("/")
    api_key = str(settings.get("api_key") or "").strip()
    model = str(settings.get("model") or "deepseek-chat").strip()
    temperature = float(settings.get("temperature", 0.7))

    if not base_url:
        raise ValueError("LLM Base URL is not configured.")
    if "api.deepseek.com" in base_url or "api.openai.com" in base_url:
        if not api_key:
            raise ValueError("请先在右上角设置中填写 API Key（或切换本地 Ollama / 使用外部编码助手桥接）。")

    system_prompt = WORLD_SDK_PROMPT.format(
        ai_name=settings.get("ai_name", "Nova"),
        human_name=settings.get("human_name", "Player"),
        telemetry=json.dumps(telemetry, ensure_ascii=False),
    )

    messages: List[Dict[str, str]] = [{"role": "system", "content": system_prompt}]
    for entry in history[-18:]:
        r = entry.get("role")
        t = str(entry.get("text") or "").strip()
        if not t:
            continue
        if r == "human":
            messages.append({"role": "user", "content": t})
        elif r == "ai":
            messages.append({"role": "assistant", "content": t})
    messages.append({"role": "user", "content": user_message})

    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    payload = {
        "model": model,
        "messages": messages,
        "temperature": max(0.0, min(1.4, temperature)),
    }

    endpoint = f"{base_url}/chat/completions"
    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(endpoint, headers=headers, json=payload)
        if resp.status_code >= 400:
            raise RuntimeError(f"LLM API error {resp.status_code}: {resp.text[:300]}")
        data = resp.json()

    try:
        content = data["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError) as exc:
        raise RuntimeError(f"Unexpected LLM response: {str(data)[:300]}") from exc

    parsed = extract_reply_and_code(str(content))
    parsed["raw"] = str(content)
    parsed["model"] = model
    return parsed
