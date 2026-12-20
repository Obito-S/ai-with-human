"""Zero-dependency polling watcher for hot-reloading world_live/ scripts."""

from __future__ import annotations

import asyncio
from pathlib import Path
from typing import Awaitable, Callable, Dict, Optional

from .config import APP_DIR, MODULES_DIR, WORLD_LIVE_DIR


class LiveFileWatcher:
    def __init__(
        self,
        on_brain_change: Callable[[str, str], Awaitable[None]],
        on_module_change: Callable[[str, str, str], Awaitable[None]],
        on_agent_brain_change: Optional[Callable[[str, str, str], Awaitable[None]]] = None,
        on_app_change: Optional[Callable[[str], Awaitable[None]]] = None,
        interval: float = 0.65,
    ) -> None:
        self.on_brain_change = on_brain_change
        self.on_module_change = on_module_change
        self.on_agent_brain_change = on_agent_brain_change
        self.on_app_change = on_app_change
        self.interval = interval
        self._task: Optional[asyncio.Task[None]] = None
        self._running = False
        self._brain_sig: Optional[tuple[float, int]] = None
        self._module_sigs: Dict[str, tuple[float, int]] = {}
        self._agent_sigs: Dict[str, tuple[float, int]] = {}
        self._app_sigs: Dict[str, tuple[float, int]] = {}
        self.brain_file: Path = WORLD_LIVE_DIR / "ai_brain.js"
        self.agents_dir: Path = WORLD_LIVE_DIR / "agents"

    def _sig(self, path: Path) -> tuple[float, int]:
        st = path.stat()
        return (st.st_mtime, st.st_size)

    def seed(self) -> None:
        if self.brain_file.exists():
            self._brain_sig = self._sig(self.brain_file)
        if MODULES_DIR.exists():
            for p in MODULES_DIR.glob("*.js"):
                self._module_sigs[p.stem] = self._sig(p)
        if self.agents_dir.exists():
            for p in self.agents_dir.glob("*.js"):
                self._agent_sigs[p.stem] = self._sig(p)
        for p in self._iter_app_files():
            self._app_sigs[str(p)] = self._sig(p)

    def _iter_app_files(self) -> list[Path]:
        out: list[Path] = []
        if not APP_DIR.exists():
            return out
        for pat in ("*.html", "css/*.css", "js/*.js"):
            out.extend(APP_DIR.glob(pat))
        return out

    def start(self) -> None:
        if self._running:
            return
        self.seed()
        self._running = True
        self._task = asyncio.create_task(self._loop())

    async def stop(self) -> None:
        self._running = False
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None

    async def _loop(self) -> None:
        while self._running:
            try:
                await asyncio.sleep(self.interval)
                if self.brain_file.exists():
                    sig = self._sig(self.brain_file)
                    if self._brain_sig != sig:
                        self._brain_sig = sig
                        code = self.brain_file.read_text(encoding="utf-8")
                        await self.on_brain_change(code, str(self.brain_file))

                if MODULES_DIR.exists():
                    seen = set()
                    for p in MODULES_DIR.glob("*.js"):
                        name = p.stem
                        seen.add(name)
                        sig = self._sig(p)
                        if self._module_sigs.get(name) != sig:
                            self._module_sigs[name] = sig
                            code = p.read_text(encoding="utf-8")
                            await self.on_module_change(name, code, str(p))
                    for removed in list(self._module_sigs.keys()):
                        if removed not in seen:
                            del self._module_sigs[removed]

                if self.agents_dir.exists() and self.on_agent_brain_change:
                    seen_agents = set()
                    for p in self.agents_dir.glob("*.js"):
                        aid = p.stem
                        seen_agents.add(aid)
                        sig = self._sig(p)
                        if self._agent_sigs.get(aid) != sig:
                            self._agent_sigs[aid] = sig
                            code = p.read_text(encoding="utf-8")
                            await self.on_agent_brain_change(aid, code, str(p))
                    for removed in list(self._agent_sigs.keys()):
                        if removed not in seen_agents:
                            del self._agent_sigs[removed]

                if self.on_app_change:
                    changed_file: Optional[str] = None
                    for p in self._iter_app_files():
                        key = str(p)
                        sig = self._sig(p)
                        if self._app_sigs.get(key) != sig:
                            self._app_sigs[key] = sig
                            changed_file = p.name
                    if changed_file:
                        await self.on_app_change(changed_file)
            except asyncio.CancelledError:
                break
            except Exception:
                continue
