"""Zero-dependency polling watcher for hot-reloading world_live/ scripts."""

from __future__ import annotations

import asyncio
from pathlib import Path
from typing import Awaitable, Callable, Dict, Optional

from .config import MODULES_DIR, WORLD_LIVE_DIR


class LiveFileWatcher:
    def __init__(
        self,
        on_brain_change: Callable[[str, str], Awaitable[None]],
        on_module_change: Callable[[str, str, str], Awaitable[None]],
        interval: float = 0.75,
    ) -> None:
        self.on_brain_change = on_brain_change
        self.on_module_change = on_module_change
        self.interval = interval
        self._task: Optional[asyncio.Task[None]] = None
        self._running = False
        self._brain_sig: Optional[tuple[float, int]] = None
        self._module_sigs: Dict[str, tuple[float, int]] = {}
        self.brain_file: Path = WORLD_LIVE_DIR / "ai_brain.js"

    def _sig(self, path: Path) -> tuple[float, int]:
        st = path.stat()
        return (st.st_mtime, st.st_size)

    def seed(self) -> None:
        if self.brain_file.exists():
            self._brain_sig = self._sig(self.brain_file)
        if MODULES_DIR.exists():
            for p in MODULES_DIR.glob("*.js"):
                self._module_sigs[p.stem] = self._sig(p)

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
            except asyncio.CancelledError:
                break
            except Exception:
                continue
