#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
自动运行机 AutoRunner · 核心引擎（无界面）
- 全局键鼠录制（Win32 低级钩子，游戏内可直接录制）
- 高精度回放（SendInput + 扫描码）
- 每日定时自动执行
- 记录（宏）与设置的本地存储
"""
from __future__ import annotations

import ctypes
import json
import math
import os
import queue
import sys
import threading
import time
import traceback
from ctypes import wintypes
from datetime import datetime
from pathlib import Path

APP_VERSION = "3.0.0"
APP_TITLE = "自动运行机"
MUTEX_NAME = "Local\\AutoRunner_SingleInstance_v3"

# --------------------------------------------------------------------------
# 数据目录：优先程序目录的 AutoRunner_data，不可写则退回 %LOCALAPPDATA%
# --------------------------------------------------------------------------
def _pick_data_dir() -> Path:
    env = os.environ.get("AUTORUNNER_HOME")
    if env:
        p = Path(env)
        p.mkdir(parents=True, exist_ok=True)
        return p
    if getattr(sys, "frozen", False):
        base = Path(sys.executable).resolve().parent
    else:
        # src/apps/autorunner_core.py -> 项目根（与其它应用一致，数据放在项目根/AutoRunner_data）
        base = Path(__file__).resolve().parents[2]
    cand = base / "AutoRunner_data"
    try:
        cand.mkdir(parents=True, exist_ok=True)
        probe = cand / ".write_test"
        probe.write_text("ok", encoding="utf-8")
        probe.unlink(missing_ok=True)
        return cand
    except Exception:
        fallback = Path(os.environ.get("LOCALAPPDATA") or Path.home()) / "AutoRunner"
        fallback.mkdir(parents=True, exist_ok=True)
        return fallback


DATA_DIR = _pick_data_dir()
MACRO_DIR = DATA_DIR / "macros"
SETTINGS_PATH = DATA_DIR / "settings.json"

# --------------------------------------------------------------------------
# Win32 常量与类型
# --------------------------------------------------------------------------
user32 = ctypes.WinDLL("user32", use_last_error=True)
kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
winmm = ctypes.WinDLL("winmm")

LRESULT = ctypes.c_ssize_t
ULONG_PTR = ctypes.c_size_t
HOOKPROC = ctypes.WINFUNCTYPE(LRESULT, ctypes.c_int, wintypes.WPARAM, wintypes.LPARAM)

WH_KEYBOARD_LL = 13
WH_MOUSE_LL = 14
HC_ACTION = 0
WM_QUIT = 0x0012

WM_KEYDOWN = 0x0100
WM_KEYUP = 0x0101
WM_SYSKEYDOWN = 0x0104
WM_SYSKEYUP = 0x0105

WM_MOUSEMOVE = 0x0200
WM_LBUTTONDOWN = 0x0201
WM_LBUTTONUP = 0x0202
WM_RBUTTONDOWN = 0x0204
WM_RBUTTONUP = 0x0205
WM_MBUTTONDOWN = 0x0207
WM_MBUTTONUP = 0x0208
WM_MOUSEWHEEL = 0x020A
WM_XBUTTONDOWN = 0x020B
WM_XBUTTONUP = 0x020C
WM_MOUSEHWHEEL = 0x020E

VK_F6 = 0x75
VK_F8 = 0x77
VK_F9 = 0x78
VK_F10 = 0x79
HOTKEYS = (VK_F6, VK_F8, VK_F9, VK_F10)

INPUT_MOUSE = 0
INPUT_KEYBOARD = 1

KEYEVENTF_EXTENDEDKEY = 0x0001
KEYEVENTF_KEYUP = 0x0002
KEYEVENTF_SCANCODE = 0x0008

MOUSEEVENTF_MOVE = 0x0001
MOUSEEVENTF_WHEEL = 0x0800
MOUSEEVENTF_HWHEEL = 0x1000

BTN_UP = {"l": 0x0004, "r": 0x0010, "m": 0x0040, "x1": 0x0100, "x2": 0x0100}
BTN_DOWN = {"l": 0x0002, "r": 0x0008, "m": 0x0020, "x1": 0x0080, "x2": 0x0080}
BTN_DATA = {"x1": 0x00010000, "x2": 0x00020000}

MOUSE_BTN_EVENTS = {
    WM_LBUTTONDOWN: ("l", 1),
    WM_LBUTTONUP: ("l", 0),
    WM_RBUTTONDOWN: ("r", 1),
    WM_RBUTTONUP: ("r", 0),
    WM_MBUTTONDOWN: ("m", 1),
    WM_MBUTTONUP: ("m", 0),
}


class KBDLLHOOKSTRUCT(ctypes.Structure):
    _fields_ = [
        ("vkCode", wintypes.DWORD),
        ("scanCode", wintypes.DWORD),
        ("flags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ULONG_PTR),
    ]


class MSLLHOOKSTRUCT(ctypes.Structure):
    _fields_ = [
        ("pt", wintypes.POINT),
        ("mouseData", wintypes.DWORD),
        ("flags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ULONG_PTR),
    ]


class KEYBDINPUT(ctypes.Structure):
    _fields_ = [
        ("wVk", wintypes.WORD),
        ("wScan", wintypes.WORD),
        ("dwFlags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ULONG_PTR),
    ]


class MOUSEINPUT(ctypes.Structure):
    _fields_ = [
        ("dx", wintypes.LONG),
        ("dy", wintypes.LONG),
        ("mouseData", wintypes.DWORD),
        ("dwFlags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ULONG_PTR),
    ]


class HARDWAREINPUT(ctypes.Structure):
    _fields_ = [
        ("uMsg", wintypes.DWORD),
        ("wParamL", wintypes.WORD),
        ("wParamH", wintypes.WORD),
    ]


class _INPUTUNION(ctypes.Union):
    _fields_ = [("ki", KEYBDINPUT), ("mi", MOUSEINPUT), ("hi", HARDWAREINPUT)]


class INPUT(ctypes.Structure):
    _fields_ = [("type", wintypes.DWORD), ("u", _INPUTUNION)]


user32.SetWindowsHookExW.argtypes = [ctypes.c_int, HOOKPROC, wintypes.HINSTANCE, wintypes.DWORD]
user32.SetWindowsHookExW.restype = wintypes.HHOOK
user32.CallNextHookEx.argtypes = [wintypes.HHOOK, ctypes.c_int, wintypes.WPARAM, wintypes.LPARAM]
user32.CallNextHookEx.restype = LRESULT
user32.UnhookWindowsHookEx.argtypes = [wintypes.HHOOK]
user32.UnhookWindowsHookEx.restype = wintypes.BOOL
user32.GetMessageW.argtypes = [ctypes.POINTER(wintypes.MSG), wintypes.HWND, wintypes.UINT, wintypes.UINT]
user32.GetMessageW.restype = ctypes.c_int
user32.PostThreadMessageW.argtypes = [wintypes.DWORD, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
user32.PostThreadMessageW.restype = wintypes.BOOL
user32.SendInput.argtypes = [wintypes.UINT, ctypes.POINTER(INPUT), ctypes.c_int]
user32.SendInput.restype = wintypes.UINT
user32.GetCursorPos.argtypes = [ctypes.POINTER(wintypes.POINT)]
user32.GetCursorPos.restype = wintypes.BOOL
user32.EnumWindows.argtypes = [ctypes.c_void_p, wintypes.LPARAM]
user32.EnumWindows.restype = wintypes.BOOL
user32.IsWindowVisible.argtypes = [wintypes.HWND]
user32.IsWindowVisible.restype = wintypes.BOOL
user32.GetWindowTextLengthW.argtypes = [wintypes.HWND]
user32.GetWindowTextLengthW.restype = ctypes.c_int
user32.GetWindowTextW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
user32.GetWindowTextW.restype = ctypes.c_int
user32.ShowWindow.argtypes = [wintypes.HWND, ctypes.c_int]
user32.ShowWindow.restype = wintypes.BOOL
user32.SetForegroundWindow.argtypes = [wintypes.HWND]
user32.SetForegroundWindow.restype = wintypes.BOOL
user32.BringWindowToTop.argtypes = [wintypes.HWND]
user32.BringWindowToTop.restype = wintypes.BOOL
user32.GetForegroundWindow.restype = wintypes.HWND
user32.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
user32.GetWindowThreadProcessId.restype = wintypes.DWORD
user32.AttachThreadInput.argtypes = [wintypes.DWORD, wintypes.DWORD, wintypes.BOOL]
user32.AttachThreadInput.restype = wintypes.BOOL
kernel32.GetModuleHandleW.argtypes = [wintypes.LPCWSTR]
kernel32.GetModuleHandleW.restype = wintypes.HMODULE
kernel32.GetCurrentThreadId.restype = wintypes.DWORD


def send_key(vk: int, sc: int, ext: bool, up: bool) -> bool:
    inp = INPUT()
    inp.type = INPUT_KEYBOARD
    flags = KEYEVENTF_KEYUP if up else 0
    if ext:
        flags |= KEYEVENTF_EXTENDEDKEY
    if sc:
        flags |= KEYEVENTF_SCANCODE
        inp.u.ki = KEYBDINPUT(0, sc, flags, 0, 0)
    else:
        inp.u.ki = KEYBDINPUT(vk, 0, flags, 0, 0)
    return user32.SendInput(1, ctypes.byref(inp), ctypes.sizeof(INPUT)) == 1


def send_mouse(dx: int = 0, dy: int = 0, flags: int = 0, data: int = 0) -> bool:
    inp = INPUT()
    inp.type = INPUT_MOUSE
    inp.u.mi = MOUSEINPUT(dx, dy, data & 0xFFFFFFFF, flags, 0, 0)
    return user32.SendInput(1, ctypes.byref(inp), ctypes.sizeof(INPUT)) == 1


def get_cursor_pos():
    pt = wintypes.POINT()
    if user32.GetCursorPos(ctypes.byref(pt)):
        return pt.x, pt.y
    return 0, 0


def activate_window(title: str) -> bool:
    """激活标题包含 title 的第一个可见窗口。"""
    title_l = title.lower()
    found = []

    @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    def _cb(hwnd, lparam):
        try:
            if not user32.IsWindowVisible(hwnd):
                return True
            n = user32.GetWindowTextLengthW(hwnd)
            if n <= 0:
                return True
            buf = ctypes.create_unicode_buffer(n + 1)
            user32.GetWindowTextW(hwnd, buf, n + 1)
            if title_l in buf.value.lower():
                found.append(hwnd)
                return False
        except Exception:
            pass
        return True

    try:
        user32.EnumWindows(ctypes.cast(_cb, ctypes.c_void_p), 0)
    except Exception:
        return False
    if not found:
        return False
    hwnd = found[0]
    try:
        user32.ShowWindow(hwnd, 9)  # SW_RESTORE
        fg = user32.GetForegroundWindow()
        tid_fg = user32.GetWindowThreadProcessId(fg, None) if fg else 0
        tid_cur = kernel32.GetCurrentThreadId()
        attached = False
        if tid_fg and tid_fg != tid_cur:
            attached = bool(user32.AttachThreadInput(tid_cur, tid_fg, True))
        user32.BringWindowToTop(hwnd)
        ok = bool(user32.SetForegroundWindow(hwnd))
        if attached:
            user32.AttachThreadInput(tid_cur, tid_fg, False)
        return ok
    except Exception:
        return False


def fmt_duration(sec: float) -> str:
    if sec < 60:
        return f"{sec:.1f} 秒"
    m, s = divmod(int(sec), 60)
    if m < 60:
        return f"{m} 分 {s} 秒"
    h, m = divmod(m, 60)
    return f"{h} 小时 {m} 分"


DEFAULT_SETTINGS = {
    "speed": 1.0,
    "loops": 1,
    "countdown": 3,
    "target_window": "",
    "schedule": {},
}


class _Aborted(Exception):
    pass


class Engine:
    def __init__(self):
        self.lock = threading.RLock()
        self.cmd_q: "queue.Queue[tuple]" = queue.Queue()
        self.state = "idle"
        self.selected_id = None
        self.macros = {}

        # recording
        self.events = []
        self.rec_start = 0.0
        self.rec_last_move_emit = 0.0
        self.rec_move_dx = 0
        self.rec_move_dy = 0
        self.live_keys = 0
        self.live_clicks = 0
        self.mouse_pos = list(get_cursor_pos())
        self.capture_injected = False  # 仅自检使用
        self.pending_name = None
        self.rec_name = None

        # playback
        self.abort = threading.Event()
        self.play_info = {}
        self.countdown_value = 0

        # logs
        self.logs = []
        self.log_seq = 0

        # hooks
        self.hook_tid = 0
        self.hook_kb = None
        self.hook_ms = None
        self.hook_ok = False
        self.hooks_installed = threading.Event()
        self._kb_cb = HOOKPROC(self._kb_proc)
        self._ms_cb = HOOKPROC(self._ms_proc)
        self._quit = False
        self._sched_attempts = set()
        self._last_fail_warn = 0.0
        self.notify = None  # 界面回调：状态或日志变化时唤醒窗口（线程安全由回调负责）

        self.settings = self._load_settings()
        self._load_macros()

        self._worker_thread = threading.Thread(target=self._worker, daemon=True, name="engine-worker")
        self._worker_thread.start()
        self._hook_thread = threading.Thread(target=self._hook_loop, daemon=True, name="win-hooks")
        self._hook_thread.start()

    # ------------------------------------------------------------------ 存储
    def _load_settings(self):
        s = dict(DEFAULT_SETTINGS)
        s["schedule"] = {}
        try:
            if SETTINGS_PATH.exists():
                raw = json.loads(SETTINGS_PATH.read_text(encoding="utf-8"))
                if isinstance(raw, dict):
                    for k in ("speed", "loops", "countdown", "target_window"):
                        if k in raw:
                            s[k] = raw[k]
                    if isinstance(raw.get("schedule"), dict):
                        s["schedule"] = raw["schedule"]
        except Exception as e:
            print("读取设置失败:", e)
        try:
            s["speed"] = round(min(5.0, max(0.1, float(s.get("speed", 1.0) or 1.0))), 2)
            s["loops"] = int(min(999, max(0, int(s.get("loops", 1) or 0))))
            s["countdown"] = int(min(30, max(0, int(s.get("countdown", 3) or 0))))
        except (TypeError, ValueError):
            s["speed"], s["loops"], s["countdown"] = 1.0, 1, 3
        s["target_window"] = str(s.get("target_window") or "")[:100]
        return s

    def _save_settings_locked(self):
        try:
            DATA_DIR.mkdir(parents=True, exist_ok=True)
            tmp = SETTINGS_PATH.with_suffix(".json.tmp")
            tmp.write_text(json.dumps(self.settings, ensure_ascii=False, indent=2), encoding="utf-8")
            os.replace(tmp, SETTINGS_PATH)
        except Exception as e:
            self.log(f"保存设置失败：{e}", "err")

    def _load_macros(self):
        MACRO_DIR.mkdir(parents=True, exist_ok=True)
        for fp in sorted(MACRO_DIR.glob("*.json")):
            try:
                m = json.loads(fp.read_text(encoding="utf-8"))
                if not isinstance(m, dict) or not isinstance(m.get("events"), list):
                    continue
                m.setdefault("id", fp.stem)
                m.setdefault("name", "未命名记录")
                m.setdefault("created", datetime.now().strftime("%Y-%m-%d %H:%M:%S"))
                self._decorate_macro(m)
                self.macros[m["id"]] = m
            except Exception as e:
                print(f"加载记录失败 {fp.name}: {e}")
        with self.lock:
            sched = self.settings.get("schedule", {})
            stale = [k for k in sched if k not in self.macros]
            if stale:
                for k in stale:
                    sched.pop(k, None)
                self._save_settings_locked()
        if self.macros:
            self.selected_id = max(self.macros.values(), key=lambda m: m.get("created", ""))["id"]

    def _macro_path(self, mid: str) -> Path:
        return MACRO_DIR / f"{mid}.json"

    def _save_macro_file(self, macro):
        MACRO_DIR.mkdir(parents=True, exist_ok=True)
        fp = self._macro_path(macro["id"])
        tmp = fp.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(macro, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        os.replace(tmp, fp)

    @staticmethod
    def _decorate_macro(macro):
        evs = macro["events"]
        dur = float(macro.get("duration") or 0)
        if evs:
            dur = max(dur, float(evs[-1].get("t", 0)))
        dur = max(dur, 0.01)
        macro["duration"] = round(dur, 3)
        keys = clicks = 0
        for e in evs:
            k = e.get("k")
            if k == "kd":
                keys += 1
            elif k == "mb" and e.get("d") == 1:
                clicks += 1
        macro["counts"] = {"keys": keys, "clicks": clicks}

    def _unique_name_locked(self, name: str, exclude_id=None) -> str:
        existing = {m["name"] for mid, m in self.macros.items() if mid != exclude_id}
        if name not in existing:
            return name
        i = 2
        while f"{name} ({i})" in existing:
            i += 1
        return f"{name} ({i})"

    # ------------------------------------------------------------------ 日志
    def _notify(self):
        cb = self.notify
        if cb is not None:
            try:
                cb()
            except Exception:
                pass

    def log(self, text: str, level: str = "info"):
        with self.lock:
            self.log_seq += 1
            self.logs.append({
                "seq": self.log_seq,
                "t": datetime.now().strftime("%H:%M:%S"),
                "level": level,
                "text": text,
            })
            if len(self.logs) > 80:
                del self.logs[:40]
        self._notify()

    def last_log(self):
        with self.lock:
            return dict(self.logs[-1]) if self.logs else None

    # ------------------------------------------------------------------ 钩子
    def _hook_loop(self):
        self.hook_tid = kernel32.GetCurrentThreadId()
        hinst = kernel32.GetModuleHandleW(None)
        try:
            self.hook_kb = user32.SetWindowsHookExW(WH_KEYBOARD_LL, self._kb_cb, hinst, 0)
            err1 = ctypes.get_last_error()
            self.hook_ms = user32.SetWindowsHookExW(WH_MOUSE_LL, self._ms_cb, hinst, 0)
            err2 = ctypes.get_last_error()
        except Exception:
            self.hook_kb = self.hook_ms = None
            err1 = err2 = -1
        self.hook_ok = bool(self.hook_kb) and bool(self.hook_ms)
        self.hooks_installed.set()
        if self.hook_ok:
            self.log("已就绪：在任意窗口都可用 F8 录制 / F9 停止 / F6 执行 / F10 紧急停止", "ok")
        else:
            self.log(f"全局热键监听失败（键盘 {err1} / 鼠标 {err2}），请尝试以管理员身份运行", "err")
        msg = wintypes.MSG()
        while True:
            try:
                ret = user32.GetMessageW(ctypes.byref(msg), None, 0, 0)
            except Exception:
                break
            if ret <= 0:
                break
        try:
            if self.hook_kb:
                user32.UnhookWindowsHookEx(self.hook_kb)
            if self.hook_ms:
                user32.UnhookWindowsHookEx(self.hook_ms)
        except Exception:
            pass
        self.hook_ok = False

    def _kb_proc(self, nCode, wParam, lParam):
        try:
            if nCode == HC_ACTION:
                kb = ctypes.cast(lParam, ctypes.POINTER(KBDLLHOOKSTRUCT)).contents
                down = wParam in (WM_KEYDOWN, WM_SYSKEYDOWN)
                injected = bool(kb.flags & 0x10)
                if injected:
                    if self.capture_injected:
                        with self.lock:
                            if self.state == "recording":
                                self._append_key_locked(kb.vkCode, kb.scanCode, bool(kb.flags & 0x01), down)
                else:
                    if self._on_key(kb.vkCode, kb.scanCode, bool(kb.flags & 0x01), down):
                        return 1
        except Exception:
            pass
        return user32.CallNextHookEx(None, nCode, wParam, lParam)

    def _on_key(self, vk, sc, ext, down) -> bool:
        if vk in HOTKEYS:
            if down:
                if vk == VK_F8:
                    self.cmd_q.put(("record_start", True, None))
                elif vk == VK_F9:
                    self.cmd_q.put(("record_stop", "hotkey"))
                elif vk == VK_F6:
                    self.cmd_q.put(("play", None))
                elif vk == VK_F10:
                    self.cmd_q.put(("stop_all", "hotkey"))
            return True
        with self.lock:
            if self.state == "recording":
                self._append_key_locked(vk, sc, ext, down)
        return False

    def _ms_proc(self, nCode, wParam, lParam):
        try:
            if nCode == HC_ACTION:
                ms = ctypes.cast(lParam, ctypes.POINTER(MSLLHOOKSTRUCT)).contents
                x, y = ms.pt.x, ms.pt.y
                injected = bool(ms.flags & 0x01)
                with self.lock:
                    px, py = self.mouse_pos
                    self.mouse_pos = [x, y]
                    if self.state != "recording":
                        return user32.CallNextHookEx(None, nCode, wParam, lParam)
                    if injected and not self.capture_injected:
                        return user32.CallNextHookEx(None, nCode, wParam, lParam)
                    now = time.perf_counter()
                    if wParam == WM_MOUSEMOVE:
                        self.rec_move_dx += x - px
                        self.rec_move_dy += y - py
                        if (self.rec_move_dx or self.rec_move_dy) and now - self.rec_last_move_emit >= 0.010:
                            self._flush_move_locked(now)
                    elif wParam in MOUSE_BTN_EVENTS:
                        btn, down = MOUSE_BTN_EVENTS[wParam]
                        self._flush_move_locked(now)
                        self._append_mouse_btn_locked(btn, bool(down), now)
                    elif wParam in (WM_XBUTTONDOWN, WM_XBUTTONUP):
                        hi = (ms.mouseData >> 16) & 0xFFFF
                        btn = "x1" if hi == 1 else "x2"
                        self._flush_move_locked(now)
                        self._append_mouse_btn_locked(btn, wParam == WM_XBUTTONDOWN, now)
                    elif wParam == WM_MOUSEWHEEL:
                        delta = ctypes.c_short((ms.mouseData >> 16) & 0xFFFF).value
                        self._flush_move_locked(now)
                        self.events.append({"t": round(max(0.0, now - self.rec_start), 4), "k": "mw", "d": int(delta)})
                    elif wParam == WM_MOUSEHWHEEL:
                        delta = ctypes.c_short((ms.mouseData >> 16) & 0xFFFF).value
                        self._flush_move_locked(now)
                        self.events.append({"t": round(max(0.0, now - self.rec_start), 4), "k": "mwh", "d": int(delta)})
        except Exception:
            pass
        return user32.CallNextHookEx(None, nCode, wParam, lParam)

    # ------------------------------------------------------------------ 录制写入（持锁调用）
    def _append_key_locked(self, vk, sc, ext, down):
        now = time.perf_counter()
        self._flush_move_locked(now)
        t = round(max(0.0, now - self.rec_start), 4)
        self.events.append({
            "t": t,
            "k": "kd" if down else "ku",
            "vk": int(vk),
            "sc": int(sc),
            "e": 1 if ext else 0,
        })
        if down:
            self.live_keys += 1

    def _append_mouse_btn_locked(self, btn, down, now):
        self.events.append({
            "t": round(max(0.0, now - self.rec_start), 4),
            "k": "mb",
            "b": btn,
            "d": 1 if down else 0,
        })
        if down:
            self.live_clicks += 1

    def _flush_move_locked(self, now):
        if self.rec_move_dx or self.rec_move_dy:
            self.events.append({
                "t": round(max(0.0, now - self.rec_start), 4),
                "k": "mm",
                "dx": int(self.rec_move_dx),
                "dy": int(self.rec_move_dy),
            })
            self.rec_move_dx = 0
            self.rec_move_dy = 0
            self.rec_last_move_emit = now

    # ------------------------------------------------------------------ 工作线程
    def _worker(self):
        while not self._quit:
            try:
                cmd = self.cmd_q.get(timeout=0.2)
            except queue.Empty:
                try:
                    self._schedule_tick()
                except Exception:
                    pass
                continue
            try:
                name = cmd[0]
                if name == "record_start":
                    nm = cmd[2] if len(cmd) > 2 else None
                    self._cmd_record_start(bool(cmd[1]), nm)
                elif name == "record_stop":
                    self._finish_recording(cmd[1] if len(cmd) > 1 else "ui")
                elif name == "play":
                    self._cmd_play(cmd[1] if len(cmd) > 1 else None)
                elif name == "stop_all":
                    self._cmd_stop_all(cmd[1] if len(cmd) > 1 else "ui")
            except Exception as e:
                self.log(f"内部错误：{e}", "err")
                traceback.print_exc()
                with self.lock:
                    if self.state in ("countdown_record", "countdown_play"):
                        self.state = "idle"
                    self.countdown_value = 0
            try:
                self._schedule_tick()
            except Exception:
                pass

    # ------------------------------------------------------------------ 录制控制
    def _cmd_record_start(self, immediate: bool, name=None):
        with self.lock:
            if self.state != "idle":
                self.log("现在正忙，等当前任务结束再开始新的录制", "warn")
                return
            self.pending_name = str(name).strip()[:40] if name else None
            if immediate:
                self._begin_recording_locked()
                return
            cd = int(self.settings.get("countdown", 3) or 0)
            if cd <= 0:
                self._begin_recording_locked()
                return
            self.abort = threading.Event()
            self.state = "countdown_record"
            self.countdown_value = cd
            threading.Thread(
                target=self._record_countdown_run, args=(self.abort, cd), daemon=True, name="rec-cd"
            ).start()
            self._notify()

    def _record_countdown_run(self, abort: threading.Event, cd: int):
        start = time.perf_counter()
        while True:
            if abort.is_set():
                with self.lock:
                    if self.state == "countdown_record":
                        self.state = "idle"
                        self.countdown_value = 0
                    self.pending_name = None
                    self.rec_name = None
                self.log("已取消录制", "warn")
                return
            rem = cd - (time.perf_counter() - start)
            if rem <= 0:
                break
            with self.lock:
                self.countdown_value = max(1, int(math.ceil(rem)))
            time.sleep(0.03)
        with self.lock:
            if self.state != "countdown_record" or abort.is_set():
                if self.state == "countdown_record":
                    self.state = "idle"
                self.countdown_value = 0
                self.pending_name = None
                return
            self._begin_recording_locked()

    def _begin_recording_locked(self):
        self.events = []
        self.rec_move_dx = 0
        self.rec_move_dy = 0
        self.live_keys = 0
        self.live_clicks = 0
        self.rec_start = time.perf_counter()
        self.rec_last_move_emit = self.rec_start
        self.mouse_pos = list(get_cursor_pos())
        self.rec_name = self.pending_name
        self.countdown_value = 0
        self.state = "recording"
        if self.rec_name:
            self.log(f"开始录制「{self.rec_name}」… 在游戏里正常操作，完成后按 F9 保存", "rec")
        else:
            self.log("开始录制… 在游戏里正常操作，完成后按 F9 保存", "rec")

    def _finish_recording(self, source: str):
        name_hint = None
        with self.lock:
            if self.state == "countdown_record":
                self.abort.set()
                return
            if self.state != "recording":
                return
            now = time.perf_counter()
            self._flush_move_locked(now)
            dur = max(0.01, now - self.rec_start)
            events = self.events
            self.state = "idle"
            self.countdown_value = 0
            self.events = []
            name_hint = self.rec_name or self.pending_name
            self.pending_name = None
            self.rec_name = None

        # 从界面点击"停止"时，末尾会录到点击按钮本身的鼠标事件，自动裁掉
        if source == "ui" and events:
            cutoff = dur - 0.45
            while events and events[-1].get("t", 0) > cutoff and events[-1].get("k") in ("mm", "mb", "mw", "mwh"):
                events.pop()

        if not events:
            self.log("这次没有录到任何操作，已丢弃", "warn")
            return

        dur = max(dur, float(events[-1].get("t", 0)))
        now_dt = datetime.now()
        with self.lock:
            base_name = name_hint or f"记录 {now_dt:%m-%d %H:%M:%S}"
            final_name = self._unique_name_locked(base_name)
            macro = {
                "id": os.urandom(6).hex(),
                "name": final_name,
                "created": now_dt.strftime("%Y-%m-%d %H:%M:%S"),
                "duration": dur,
                "events": events,
            }
            self._decorate_macro(macro)
            try:
                self._save_macro_file(macro)
            except Exception as e:
                self.log(f"保存记录失败：{e}", "err")
                return
            self.macros[macro["id"]] = macro
            self.selected_id = macro["id"]
        c = macro["counts"]
        self.log(
            f"已保存「{macro['name']}」· 按键 {c['keys']} 次 · 点击 {c['clicks']} 次 · 时长 {fmt_duration(dur)}",
            "ok",
        )

    # ------------------------------------------------------------------ 回放
    def _cmd_play(self, macro_id):
        with self.lock:
            if self.state != "idle":
                self.log("现在正忙，等当前任务结束再开始新的执行", "warn")
                return
            mid = macro_id or self.selected_id
            macro = self.macros.get(mid) if mid else None
            if not macro or not macro.get("events"):
                self.log("请先选择一条记录，再点执行", "warn")
                return
            speed = max(0.1, float(self.settings.get("speed", 1.0)))
            loops = int(self.settings.get("loops", 1))
            cd = int(self.settings.get("countdown", 3) or 0)
            self.abort = threading.Event()
            self.countdown_value = cd
            self.play_info = {
                "id": mid,
                "events": macro["events"],
                "speed": speed,
                "loop": 0,
                "loops": loops,
                "index": 0,
                "total": len(macro["events"]),
                "duration": macro["duration"],
                "name": macro["name"],
            }
            self.state = "countdown_play" if cd > 0 else "playing"
            if cd > 0:
                self.log(f"「{macro['name']}」将在 {cd} 秒后开始执行，请切换到游戏窗口…", "info")
            self.play_info["started"] = time.perf_counter()
            threading.Thread(
                target=self._play_run, args=(macro, self.abort, speed, loops, cd), daemon=True, name="play"
            ).start()
            self._notify()

    def _cmd_stop_all(self, source="ui"):
        with self.lock:
            st = self.state
            if st == "recording":
                pass
            elif st == "idle":
                return
            else:
                self.abort.set()
        if st == "recording":
            self._finish_recording(source)

    def _input_fail_warn(self):
        now = time.perf_counter()
        if now - self._last_fail_warn > 5:
            self._last_fail_warn = now
            self.log("输入被系统拦截：如果游戏是以管理员身份运行的，请关闭本程序后右键“以管理员身份运行”", "err")

    @staticmethod
    def _dispatch(ev, keys_down, btns_down) -> bool:
        k = ev.get("k")
        if k == "kd" or k == "ku":
            down = k == "kd"
            vk = int(ev.get("vk", 0))
            sc = int(ev.get("sc", 0))
            ext = bool(ev.get("e", 0))
            key = (sc, ext, vk)
            if down:
                keys_down.add(key)
            else:
                keys_down.discard(key)
            return send_key(vk, sc, ext, not down)
        if k == "mm":
            return send_mouse(int(ev.get("dx", 0)), int(ev.get("dy", 0)), MOUSEEVENTF_MOVE)
        if k == "mb":
            b = ev.get("b")
            down = bool(ev.get("d", 0))
            flag = BTN_DOWN.get(b, 0) if down else BTN_UP.get(b, 0)
            if not flag:
                return True
            if down:
                btns_down.add(b)
            else:
                btns_down.discard(b)
            return send_mouse(0, 0, flag, BTN_DATA.get(b, 0))
        if k == "mw":
            return send_mouse(0, 0, MOUSEEVENTF_WHEEL, int(ev.get("d", 0)))
        if k == "mwh":
            return send_mouse(0, 0, MOUSEEVENTF_HWHEEL, int(ev.get("d", 0)))
        return True

    def _release_all(self, keys_down, btns_down):
        for sc, ext, vk in list(keys_down):
            send_key(vk, sc, ext, True)
        keys_down.clear()
        for b in list(btns_down):
            send_mouse(0, 0, BTN_UP.get(b, 0), BTN_DATA.get(b, 0))
        btns_down.clear()

    def _wait_until(self, deadline: float, abort: threading.Event) -> bool:
        while True:
            if abort.is_set():
                return False
            rem = deadline - time.perf_counter()
            if rem <= 0:
                return True
            if rem > 0.0025:
                time.sleep(min(rem - 0.0015, 0.05))
            else:
                time.sleep(0)

    def _play_run(self, macro, abort, speed, loops, cd):
        evs = macro["events"]
        name = macro["name"]
        target = (self.settings.get("target_window") or "").strip()
        keys_down = set()
        btns_down = set()
        aborted = False
        done = 0
        timer_started = False
        try:
            if cd > 0:
                start = time.perf_counter()
                while True:
                    if abort.is_set():
                        raise _Aborted()
                    rem = cd - (time.perf_counter() - start)
                    if rem <= 0:
                        break
                    with self.lock:
                        self.countdown_value = max(1, int(math.ceil(rem)))
                    time.sleep(0.03)
                with self.lock:
                    self.countdown_value = 0
                    if self.state == "countdown_play":
                        self.state = "playing"
                self._notify()
            if abort.is_set():
                raise _Aborted()
            if target:
                if activate_window(target):
                    time.sleep(0.25)
                    self.log(f"已切换到窗口：{target}", "info")
                else:
                    self.log(f"没找到标题包含「{target}」的窗口，直接在当前位置执行", "warn")
            winmm.timeBeginPeriod(1)
            timer_started = True
            gap = 0.25
            while True:
                if abort.is_set():
                    raise _Aborted()
                if loops and done >= loops:
                    break
                done += 1
                with self.lock:
                    if self.state in ("countdown_play", "playing"):
                        self.state = "playing"
                    self.play_info["loop"] = done
                    self.play_info["index"] = 0
                t0 = time.perf_counter()
                for i, ev in enumerate(evs):
                    if not self._wait_until(t0 + float(ev.get("t", 0)) / speed, abort):
                        raise _Aborted()
                    self.play_info["index"] = i + 1
                    ok = self._dispatch(ev, keys_down, btns_down)
                    if not ok:
                        self._input_fail_warn()
                self._release_all(keys_down, btns_down)
                if loops and done >= loops:
                    break
                if not self._wait_until(time.perf_counter() + gap, abort):
                    raise _Aborted()
        except _Aborted:
            aborted = True
        except Exception as e:
            self.log(f"执行出错：{e}", "err")
            traceback.print_exc()
        finally:
            try:
                self._release_all(keys_down, btns_down)
            except Exception:
                pass
            if timer_started:
                try:
                    winmm.timeEndPeriod(1)
                except Exception:
                    pass
            with self.lock:
                if self.state in ("playing", "countdown_play"):
                    self.state = "idle"
                self.countdown_value = 0
                self.play_info = {}
            if aborted:
                tip = f"（中断于第 {done} 轮）" if done else ""
                self.log(f"已停止执行：{name}{tip}", "warn")
            elif done > 0:
                self.log(f"执行完成：{name} × {done} 轮", "ok")

    # ------------------------------------------------------------------ 定时任务
    def _schedule_tick(self):
        now = datetime.now()
        hm = now.strftime("%H:%M")
        day = now.strftime("%Y-%m-%d")
        with self.lock:
            sched = self.settings.get("schedule", {})
            due = []
            for mid, ent in list(sched.items()):
                if not isinstance(ent, dict) or not ent.get("enabled"):
                    continue
                if ent.get("time") != hm or ent.get("last_run") == day:
                    continue
                key = (mid, day, hm)
                if key in self._sched_attempts:
                    continue
                m = self.macros.get(mid)
                if not m or not m.get("events"):
                    continue
                self._sched_attempts.add(key)
                due.append((mid, m["name"]))
            if len(self._sched_attempts) > 80:
                self._sched_attempts.clear()
            if not due:
                return
            if self.state != "idle":
                self.log("每日任务到点时正忙，本次跳过：" + "、".join(n for _, n in due), "warn")
                return
            mid, name = due[0]
            sched[mid]["last_run"] = day
            self._save_settings_locked()
            self.log(f"每日任务时间到，自动执行「{name}」", "ok")
            self._cmd_play(mid)

    # ------------------------------------------------------------------ 界面调用接口
    def request_record(self, name=None, delayed=True):
        self.cmd_q.put(("record_start", not delayed, name))

    def request_record_stop(self):
        self.cmd_q.put(("record_stop", "ui"))

    def request_play(self, macro_id=None):
        self.cmd_q.put(("play", macro_id))

    def request_stop(self):
        self.cmd_q.put(("stop_all", "ui"))

    def select_macro(self, mid):
        with self.lock:
            if mid is None or mid in self.macros:
                self.selected_id = mid

    def get_macro(self, mid):
        with self.lock:
            m = self.macros.get(mid)
            return json.loads(json.dumps(m)) if m else None

    def rename_macro(self, mid, name):
        name = str(name or "").strip()[:40]
        if not name:
            return False, "名称不能为空"
        with self.lock:
            m = self.macros.get(mid)
            if not m:
                return False, "记录不存在"
            new_name = self._unique_name_locked(name, exclude_id=mid)
            old = m["name"]
            m["name"] = new_name
            try:
                self._save_macro_file(m)
            except Exception as e:
                m["name"] = old
                return False, f"保存失败：{e}"
        if new_name != old:
            self.log(f"已重命名为「{new_name}」", "info")
        return True, ""

    def delete_macro(self, mid):
        with self.lock:
            m = self.macros.pop(mid, None)
            if not m:
                return False, "记录不存在"
            self.settings.get("schedule", {}).pop(mid, None)
            self._save_settings_locked()
            if self.selected_id == mid:
                self.selected_id = (
                    max(self.macros.values(), key=lambda x: x.get("created", ""))["id"] if self.macros else None
                )
        try:
            self._macro_path(mid).unlink(missing_ok=True)
        except Exception:
            pass
        self.log(f"已删除「{m['name']}」", "warn")
        return True, ""

    def update_settings(self, patch: dict):
        with self.lock:
            try:
                if "speed" in patch:
                    self.settings["speed"] = round(min(5.0, max(0.1, float(patch["speed"]))), 2)
                if "loops" in patch:
                    self.settings["loops"] = int(min(999, max(0, int(patch["loops"]))))
                if "countdown" in patch:
                    self.settings["countdown"] = int(min(30, max(0, int(patch["countdown"]))))
                if "target_window" in patch:
                    self.settings["target_window"] = str(patch["target_window"] or "").strip()[:100]
            except (TypeError, ValueError):
                return False, "设置数值不合法"
            self._save_settings_locked()
        return True, ""

    def set_schedule(self, mid, time_str, enabled):
        t = str(time_str or "").strip()
        if t:
            try:
                hh, mm = t.split(":")
                hh, mm = int(hh), int(mm)
                if not (0 <= hh < 24 and 0 <= mm < 60):
                    raise ValueError
                t = f"{hh:02d}:{mm:02d}"
            except Exception:
                return False, "时间格式不正确"
        with self.lock:
            m = self.macros.get(mid)
            if not m:
                return False, "记录不存在"
            sched = self.settings["schedule"]
            old = sched.get(mid)
            if not t and not enabled:
                new = None
                sched.pop(mid, None)
            else:
                new = {
                    "time": t or (old or {}).get("time") or "08:00",
                    "enabled": bool(enabled),
                    "last_run": (old or {}).get("last_run"),
                }
                sched[mid] = new
            old_cmp = None if not old else (old.get("time"), bool(old.get("enabled")))
            new_cmp = None if not new else (new.get("time"), bool(new.get("enabled")))
            if old_cmp != new_cmp:
                self._save_settings_locked()
                if new and new["enabled"]:
                    self.log(f"已开启每日任务：「{m['name']}」每天 {new['time']} 自动执行", "ok")
                else:
                    self.log(f"已关闭「{m['name']}」的每日任务", "info")
        return True, ""

    def snapshot(self):
        with self.lock:
            macro_list = []
            sched = self.settings.get("schedule", {})
            for mid, m in self.macros.items():
                macro_list.append({
                    "id": mid,
                    "name": m["name"],
                    "created": m.get("created", ""),
                    "duration": round(float(m.get("duration", 0)), 2),
                    "events": len(m.get("events", [])),
                    "counts": m.get("counts", {}),
                    "schedule": sched.get(mid),
                })
            macro_list.sort(key=lambda x: x["created"], reverse=True)
            return {
                "state": self.state,
                "selected_id": self.selected_id,
                "macros": macro_list,
                "settings": dict(self.settings),
                "hook_ok": self.hook_ok,
            }

    def live_state(self):
        """轻量状态：供界面定时刷新倒计时/录制计数/执行进度使用。"""
        with self.lock:
            st = self.state
            now = time.perf_counter()
            out = {
                "state": st,
                "countdown": self.countdown_value,
                "rec_events": len(self.events),
                "rec_dur": round(max(0.0, now - self.rec_start), 1) if st == "recording" else 0.0,
                "rec_name": self.rec_name or self.pending_name or "",
                "play": None,
            }
            if st in ("playing", "countdown_play") and self.play_info:
                pi = self.play_info
                evs = pi.get("events") or []
                idx = int(pi.get("index", 0))
                speed = float(pi.get("speed", 1.0)) or 1.0
                t_cur = float(evs[min(max(idx - 1, 0), len(evs) - 1)].get("t", 0)) / speed if evs else 0.0
                out["play"] = {
                    "name": pi.get("name", ""),
                    "index": idx,
                    "total": int(pi.get("total", len(evs))) or 1,
                    "loop": int(pi.get("loop", 0)),
                    "loops": int(pi.get("loops", 1)),
                    "t": round(t_cur, 2),
                    "duration": round(float(pi.get("duration", 0)), 2),
                }
            return out

    def shutdown(self):
        self._quit = True
        try:
            self.abort.set()
        except Exception:
            pass
        try:
            if self.hook_tid:
                user32.PostThreadMessageW(self.hook_tid, WM_QUIT, 0, 0)
        except Exception:
            pass
        time.sleep(0.12)
        os._exit(0)


# --------------------------------------------------------------------------
# 自检（python core.py --selftest）
# --------------------------------------------------------------------------
def selftest() -> int:
    import tempfile

    ok = True

    def check(cond, msg):
        nonlocal ok
        print(("  [PASS] " if cond else "  [FAIL] ") + msg)
        if not cond:
            ok = False

    print("== AutoRunner core selftest ==")
    tmp = tempfile.mkdtemp(prefix="autorunner_test_")
    os.environ["AUTORUNNER_HOME"] = tmp
    global DATA_DIR, MACRO_DIR, SETTINGS_PATH
    DATA_DIR = Path(tmp)
    MACRO_DIR = DATA_DIR / "macros"
    SETTINGS_PATH = DATA_DIR / "settings.json"

    check(ctypes.sizeof(INPUT) == (40 if ctypes.sizeof(ctypes.c_void_p) == 8 else 28),
          f"INPUT 结构大小 = {ctypes.sizeof(INPUT)}")

    eng = Engine()
    eng.capture_injected = True
    got = eng.hooks_installed.wait(3.0)
    check(got and eng.hook_ok, f"全局键鼠钩子安装成功（kb={bool(eng.hook_kb)}, ms={bool(eng.hook_ms)}）")

    # 命名录制：真实钩子路径 + SendInput
    eng.request_record("每日委托", delayed=True)
    deadline = time.time() + 6
    while time.time() < deadline and eng.state != "recording":
        time.sleep(0.05)
    check(eng.state == "recording", f"倒计时后进入录制（当前 {eng.state}）")
    r1 = send_key(0x87, 0x76, False, False)
    time.sleep(0.06)
    r2 = send_key(0x87, 0x76, False, True)
    time.sleep(0.15)
    check(r1 and r2, "SendInput 键盘注入成功")
    eng.request_record_stop()
    deadline = time.time() + 3
    while time.time() < deadline and not eng.macros:
        time.sleep(0.05)
    check(eng.state == "idle" and len(eng.macros) == 1, "停止后回到空闲并保存记录")
    mid = next(iter(eng.macros))
    m = eng.macros[mid]
    check(m["name"] == "每日委托", f"自定义命名生效（{m['name']}）")
    check([e["k"] for e in m["events"][:2]] == ["kd", "ku"], "录到按键事件")
    check(m["counts"]["keys"] > 0, "动作统计已生成")
    check((MACRO_DIR / f"{mid}.json").exists(), "记录文件已写入磁盘")

    # 重名自动去重
    eng.request_record("每日委托", delayed=False)
    time.sleep(0.25)
    send_key(0x87, 0x76, False, False)
    time.sleep(0.05)
    send_key(0x87, 0x76, False, True)
    time.sleep(0.12)
    eng.request_record_stop()
    time.sleep(0.35)
    names = sorted(x["name"] for x in eng.macros.values())
    check(names == ["每日委托", "每日委托 (2)"], f"重名自动加后缀（{names}）")

    # 回放
    eng.update_settings({"speed": 8, "loops": 1, "countdown": 0, "target_window": ""})
    eng.request_play(mid)
    deadline = time.time() + 5
    while time.time() < deadline:
        if any("执行完成" in l["text"] for l in eng.logs) and eng.state == "idle":
            break
        time.sleep(0.05)
    check(eng.state == "idle", f"回放结束并回到空闲（{eng.state}）")
    check(any("执行完成" in l["text"] for l in eng.logs), "回放完成日志已记录")

    # 重命名 / 调度 / 改名去重 / 导入 / 删除
    okr, err = eng.rename_macro(mid, "每日委托")
    check(okr and eng.macros[mid]["name"] == "每日委托", f"改名保持唯一（{eng.macros[mid]['name']}）")
    okr, _ = eng.set_schedule(mid, "07:30", True)
    check(okr and eng.settings["schedule"][mid]["time"] == "07:30" and eng.settings["schedule"][mid]["enabled"],
          "每日任务设置成功")
    n_before = len(eng.macros)
    only_other = [k for k in eng.macros if k != mid][0]
    okr, _ = eng.delete_macro(only_other)
    check(okr and len(eng.macros) == n_before - 1 and not (MACRO_DIR / f"{only_other}.json").exists(),
          "删除功能正常且文件已移除")
    check(only_other not in eng.settings["schedule"], "删除记录同时清掉它的每日任务")
    snap = eng.snapshot()
    check(snap["selected_id"] in eng.macros and isinstance(snap["macros"], list), "snapshot 数据完整")
    live = eng.live_state()
    check(live["state"] == "idle" and live["play"] is None, "live_state 正常")
    check("timeline" not in snap["macros"][0] and "logs" not in snap, "snapshot 不携带冗余数据")

    eng._quit = True
    try:
        user32.PostThreadMessageW(eng.hook_tid, WM_QUIT, 0, 0)
    except Exception:
        pass
    time.sleep(0.2)
    print("== " + ("ALL PASS" if ok else "FAILED") + " ==")
    return 0 if ok else 1


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        sys.exit(selftest())
    print("这是核心引擎模块，请运行 main.py（或 --app autorunner）")
