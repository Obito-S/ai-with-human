"""Native Windows desktop host for AI with Human (FastAPI + pywebview Edge WebView2)."""

from __future__ import annotations

import argparse
import ctypes
import socket
import sys
import threading
import time
import traceback
import urllib.request
import webbrowser
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.config import APP_NAME, DEFAULT_HOST, DEFAULT_PORT, LOGS_DIR, ensure_dirs


def _ensure_streams() -> None:
    """When launched via pythonw.exe, sys.stdout/sys.stderr are None, which crashes uvicorn logging."""
    ensure_dirs()
    log_path = LOGS_DIR / "launcher.log"
    if sys.stdout is None:
        sys.stdout = open(log_path, "a", encoding="utf-8", buffering=1)
    if sys.stderr is None:
        sys.stderr = open(log_path, "a", encoding="utf-8", buffering=1)


def _show_error(message: str) -> None:
    if sys.platform == "win32":
        try:
            ctypes.windll.user32.MessageBoxW(0, message, f"{APP_NAME} 启动失败", 0x10)
            return
        except Exception:
            pass
    print(message, file=sys.stderr)


def is_port_in_use(host: str, port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.3)
        return s.connect_ex((host, port)) == 0


def wait_for_server(url: str, timeout: float = 15.0) -> bool:
    start = time.time()
    while time.time() - start < timeout:
        try:
            with urllib.request.urlopen(f"{url}/api/health", timeout=1.0) as resp:
                if resp.status == 200:
                    return True
        except Exception:
            time.sleep(0.15)
    return False


def start_uvicorn(host: str, port: int):
    import uvicorn
    from backend.server import app

    config = uvicorn.Config(
        app,
        host=host,
        port=port,
        log_level="warning",
        access_log=False,
        log_config=None,
    )
    server = uvicorn.Server(config)
    t = threading.Thread(target=server.run, daemon=True)
    t.start()
    return server, t


def _bring_window_front(window_title: str) -> bool:
    if sys.platform != "win32":
        return False
    try:
        user32 = ctypes.windll.user32
        hwnd = user32.FindWindowW(None, window_title)
        if hwnd:
            user32.ShowWindow(hwnd, 9)  # SW_RESTORE
            user32.ShowWindow(hwnd, 5)  # SW_SHOW
            user32.SetForegroundWindow(hwnd)
            return True
    except Exception:
        pass
    return False


def apply_dark_titlebar(window_title: str) -> None:
    """Force visible foreground + Windows 11/10 dark immersive title bar when running via pywebview."""
    if sys.platform != "win32":
        return
    try:
        user32 = ctypes.windll.user32
        dwmapi = ctypes.windll.dwmapi
        for _ in range(40):
            hwnd = user32.FindWindowW(None, window_title)
            if hwnd:
                val = ctypes.c_int(1)
                # DWMWA_USE_IMMERSIVE_DARK_MODE = 20
                dwmapi.DwmSetWindowAttribute(hwnd, 20, ctypes.byref(val), ctypes.sizeof(val))
                user32.ShowWindow(hwnd, 5)  # SW_SHOW (protects against inherited SW_HIDE from VBS!)
                user32.SetForegroundWindow(hwnd)
                break
            time.sleep(0.12)
    except Exception:
        pass


def main() -> int:
    _ensure_streams()
    parser = argparse.ArgumentParser(description=f"{APP_NAME} launcher")
    parser.add_argument("--host", default=DEFAULT_HOST)
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    parser.add_argument("--server-only", action="store_true", help="Run local server without desktop window")
    parser.add_argument("--browser", action="store_true", help="Open in default browser instead of pywebview")
    args = parser.parse_args()

    url = f"http://{args.host}:{args.port}"
    server = None

    if not args.server_only and not args.browser and is_port_in_use(args.host, args.port):
        if _bring_window_front(APP_NAME):
            return 0

    if not is_port_in_use(args.host, args.port):
        server, _ = start_uvicorn(args.host, args.port)
        if not wait_for_server(url):
            msg = f"本地服务启动失败：{url}\n详情见 {LOGS_DIR / 'launcher.log'}"
            (LOGS_DIR / "launcher.log").write_text(msg + "\n", encoding="utf-8")
            _show_error(msg)
            return 1

    if args.server_only:
        print(f"{APP_NAME} server running at {url}")
        try:
            while True:
                time.sleep(1.0)
        except KeyboardInterrupt:
            if server:
                server.should_exit = True
        return 0

    if args.browser:
        webbrowser.open(url)
        print(f"Opened {url} in browser. Press Ctrl+C to stop.")
        try:
            while True:
                time.sleep(1.0)
        except KeyboardInterrupt:
            if server:
                server.should_exit = True
        return 0

    try:
        import webview

        icon_path = ROOT_DIR / "assets" / "ai_with_human.ico"
        webview.create_window(
            APP_NAME,
            url,
            width=1360,
            height=840,
            min_size=(960, 620),
            background_color="#12233e",
        )
        threading.Thread(target=apply_dark_titlebar, args=(APP_NAME,), daemon=True).start()
        try:
            webview.start(
                gui="edgechromium",
                private_mode=False,
                icon=str(icon_path) if icon_path.exists() else None,
            )
        except TypeError:
            webview.start(gui="edgechromium", private_mode=False)
    except Exception as exc:
        err = traceback.format_exc()
        with open(LOGS_DIR / "launcher.log", "a", encoding="utf-8") as f:
            f.write(f"\n[{time.strftime('%Y-%m-%d %H:%M:%S')}] WebView fallback:\n{err}\n")
        webbrowser.open(url)
        if server:
            try:
                while True:
                    time.sleep(1.0)
            except KeyboardInterrupt:
                pass
    finally:
        if server:
            server.should_exit = True
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except SystemExit:
        raise
    except Exception:
        tb = traceback.format_exc()
        try:
            ensure_dirs()
            with open(LOGS_DIR / "launcher.log", "a", encoding="utf-8") as f:
                f.write(f"\n[{time.strftime('%Y-%m-%d %H:%M:%S')}] FATAL:\n{tb}\n")
        except Exception:
            pass
        _show_error(f"启动出错：\n{tb[:600]}")
        raise SystemExit(1)
