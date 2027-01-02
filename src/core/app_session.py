# -*- coding: utf-8 -*-
"""统一应用会话协议：单实例 / 唤回 / 关闭

所有应用（启动中心、浏览器、工具箱、关机助手、自动运行机、万能启动器、文本工坊）
以及工具箱里的每个工具，都用唯一 session_id 标识：

  Local\\Walnut_Session_<id>_v1     命名互斥体：进程存活即存在（用于判活）
  STATIC 消息窗口 WalnutHost:<id>   主实例的隐藏消息宿主窗口（父窗口 HWND_MESSAGE）
  WalnutShow:<id>                   跨进程「显示/唤回」消息
  WalnutClose:<id>                  跨进程「请求关闭」消息
  WM_COPYDATA                       带参数唤回（浏览器打开指定页面/网址）

这样：
  - 判断是否运行不依赖父子进程 Popen，启动中心重启后仍能准确显示/唤回应用
  - 唤回按 session id 精确找到窗口，不靠窗口标题猜
  - 重复启动（卡片 / 启动器 / 再次运行入口）自动变成唤回已有窗口
  - 「关闭」统一为请求主实例走它自己的关闭流程（等同点击窗口 X）

本模块只用标准库与 ctypes，不导入 tkinter / PyQt5。
"""

import ctypes
import os
import queue
import threading
import time
from ctypes import wintypes

IS_NT = os.name == "nt"

WM_COPYDATA = 0x004A
HWND_MESSAGE = -3
HOST_CLASS = "STATIC"
SMTO_ABORTIFHUNG = 0x0002
ASFW_ANY = 0xFFFFFFFF

# 与独立应用共享 session id 的工具（关机助手 / 文本工坊既是工具也是应用）
_SHARED_TOOL_IDS = {"shutdown": "shutdown", "textkit": "textkit"}

# 所有合法的独立应用 id
APP_IDS = ("hub", "browser", "wintools", "shutdown", "autorunner", "launcher", "textkit")


def tool_sid(tool_id):
    """工具注册表 id -> session id（关机助手 / 文本工坊复用应用自身的 session）"""
    return _SHARED_TOOL_IDS.get(tool_id, "tool:" + str(tool_id))


def mutex_name(sid):
    return "Local\\Walnut_Session_%s_v1" % sid


def host_title(sid):
    return "WalnutHost:%s" % sid


def show_msg_name(sid):
    return "WalnutShow:%s" % sid


def close_msg_name(sid):
    return "WalnutClose:%s" % sid


# --------------------------------------------------------------------------
# Win32 原型（懒加载，只初始化一次）
# --------------------------------------------------------------------------
class _COPYDATASTRUCT(ctypes.Structure):
    _fields_ = [
        ("dwData", ctypes.c_size_t),
        ("cbData", ctypes.c_uint),
        ("lpData", ctypes.c_void_p),
    ]


class _MSG(ctypes.Structure):
    _fields_ = [
        ("hwnd", ctypes.c_void_p), ("message", ctypes.c_uint),
        ("wParam", ctypes.c_size_t), ("lParam", ctypes.c_ssize_t),
        ("time", ctypes.c_ulong), ("pt_x", ctypes.c_long), ("pt_y", ctypes.c_long),
    ]


_U = None
_K = None


def _user32():
    global _U
    if _U is None:
        u = ctypes.WinDLL("user32", use_last_error=True)
        u.CreateWindowExW.restype = ctypes.c_void_p
        u.CreateWindowExW.argtypes = [
            ctypes.c_uint, ctypes.c_wchar_p, ctypes.c_wchar_p, ctypes.c_uint,
            ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int,
            ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p]
        u.DefWindowProcW.restype = ctypes.c_ssize_t
        u.DefWindowProcW.argtypes = [
            ctypes.c_void_p, ctypes.c_uint, ctypes.c_size_t, ctypes.c_ssize_t]
        u.SetWindowLongPtrW.restype = ctypes.c_void_p
        u.SetWindowLongPtrW.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_void_p]
        u.FindWindowExW.restype = ctypes.c_void_p
        u.FindWindowExW.argtypes = [
            ctypes.c_void_p, ctypes.c_void_p, ctypes.c_wchar_p, ctypes.c_wchar_p]
        u.RegisterWindowMessageW.restype = ctypes.c_uint
        u.RegisterWindowMessageW.argtypes = [ctypes.c_wchar_p]
        u.PostMessageW.argtypes = [ctypes.c_void_p, ctypes.c_uint,
                                   ctypes.c_size_t, ctypes.c_ssize_t]
        u.GetMessageW.argtypes = [
            ctypes.POINTER(_MSG), ctypes.c_void_p, ctypes.c_uint, ctypes.c_uint]
        u.GetMessageW.restype = ctypes.c_int
        u.TranslateMessage.argtypes = [ctypes.POINTER(_MSG)]
        u.DispatchMessageW.argtypes = [ctypes.POINTER(_MSG)]
        u.DispatchMessageW.restype = ctypes.c_ssize_t
        u.SendMessageTimeoutW.argtypes = [
            ctypes.c_void_p, ctypes.c_uint, ctypes.c_size_t, ctypes.c_ssize_t,
            ctypes.c_uint, ctypes.c_uint, ctypes.POINTER(ctypes.c_size_t)]
        u.SendMessageTimeoutW.restype = ctypes.c_ssize_t
        u.PostThreadMessageW.argtypes = [
            wintypes.DWORD, ctypes.c_uint, ctypes.c_size_t, ctypes.c_ssize_t]
        u.AllowSetForegroundWindow.argtypes = [wintypes.DWORD]
        u.AllowSetForegroundWindow.restype = wintypes.BOOL
        u.ShowWindow.argtypes = [ctypes.c_void_p, ctypes.c_int]
        u.ShowWindow.restype = wintypes.BOOL
        u.IsIconic.argtypes = [ctypes.c_void_p]
        u.IsIconic.restype = wintypes.BOOL
        u.SetForegroundWindow.argtypes = [ctypes.c_void_p]
        u.SetForegroundWindow.restype = wintypes.BOOL
        u.BringWindowToTop.argtypes = [ctypes.c_void_p]
        u.BringWindowToTop.restype = wintypes.BOOL
        u.GetForegroundWindow.restype = ctypes.c_void_p
        u.GetWindowThreadProcessId.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
        u.GetWindowThreadProcessId.restype = wintypes.DWORD
        u.AttachThreadInput.argtypes = [wintypes.DWORD, wintypes.DWORD, wintypes.BOOL]
        u.AttachThreadInput.restype = wintypes.BOOL
        _U = u
    return _U


def _kernel32():
    global _K
    if _K is None:
        k = ctypes.WinDLL("kernel32", use_last_error=True)
        k.CreateMutexW.argtypes = [ctypes.c_void_p, wintypes.BOOL, wintypes.LPCWSTR]
        k.CreateMutexW.restype = ctypes.c_void_p
        k.OpenMutexW.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.LPCWSTR]
        k.OpenMutexW.restype = ctypes.c_void_p
        k.CloseHandle.argtypes = [ctypes.c_void_p]
        k.CloseHandle.restype = wintypes.BOOL
        k.GetModuleHandleW.argtypes = [wintypes.LPCWSTR]
        k.GetModuleHandleW.restype = ctypes.c_void_p
        k.GetCurrentThreadId.restype = wintypes.DWORD
        _K = k
    return _K


# --------------------------------------------------------------------------
# 探测 / 跨进程消息
# --------------------------------------------------------------------------
def is_running(sid):
    """session 对应的应用是否正在运行（命名互斥体是否存在）。"""
    if not IS_NT:
        return False
    try:
        k = _kernel32()
        h = k.OpenMutexW(0x00100000, False, mutex_name(sid))  # SYNCHRONIZE
        if h:
            k.CloseHandle(h)
            return True
    except Exception:
        pass
    return False


def _find_host(sid):
    if not IS_NT:
        return None
    try:
        u = _user32()
        return u.FindWindowExW(ctypes.c_void_p(HWND_MESSAGE), None,
                               HOST_CLASS, host_title(sid))
    except Exception:
        return None


def _send_payload(hwnd, text):
    """通过 WM_COPYDATA 把字符串交给目标进程的宿主窗口（同步但带超时）。"""
    try:
        u = _user32()
        data = str(text).encode("utf-16-le")
        if not data:
            return True
        buf = ctypes.create_string_buffer(data, len(data))
        cds = _COPYDATASTRUCT(0, len(data), ctypes.cast(buf, ctypes.c_void_p))
        res = ctypes.c_size_t(0)
        ok = u.SendMessageTimeoutW(hwnd, WM_COPYDATA, 0, ctypes.addressof(cds),
                                   SMTO_ABORTIFHUNG, 1500, ctypes.byref(res))
        return bool(ok)
    except Exception:
        return False


def request_show(sid, payload=None, wait_ready=True):
    """请已有实例显示/唤回窗口（可附带一段字符串参数）。成功返回 True。"""
    if not IS_NT:
        return False
    try:
        _user32().AllowSetForegroundWindow(ASFW_ANY)
    except Exception:
        pass
    # 宿主窗口是应用启动后立刻创建的，正常都已就绪；这里留一点重试窗口覆盖启动竞态
    attempts = 8 if wait_ready else 1
    hwnd = None
    for i in range(attempts):
        hwnd = _find_host(sid)
        if hwnd:
            break
        if i + 1 < attempts:
            time.sleep(0.06)
    if not hwnd:
        return False
    try:
        u = _user32()
        msg = u.RegisterWindowMessageW(show_msg_name(sid))
        u.PostMessageW(hwnd, msg, 0, 0)
        if payload:
            _send_payload(hwnd, payload)
        return True
    except Exception:
        return False


def request_close(sid, wait_ready=False):
    """请已有实例走它自己的关闭流程（等同点击窗口 X）。成功投递返回 True。"""
    if not IS_NT:
        return False
    hwnd = _find_host(sid)
    if not hwnd and wait_ready:
        for _ in range(4):
            time.sleep(0.06)
            hwnd = _find_host(sid)
            if hwnd:
                break
    if not hwnd:
        return False
    try:
        u = _user32()
        msg = u.RegisterWindowMessageW(close_msg_name(sid))
        u.PostMessageW(hwnd, msg, 0, 0)
        return True
    except Exception:
        return False


# --------------------------------------------------------------------------
# 窗口置前
# --------------------------------------------------------------------------
def force_foreground(hwnd):
    """把任意顶层窗口恢复并提到最前（含跨线程输入附加，降低 SetForegroundWindow 被拒概率）。"""
    if not IS_NT or not hwnd:
        return
    try:
        u, k = _user32(), _kernel32()
        hwnd = int(hwnd)
        if u.IsIconic(hwnd):
            u.ShowWindow(hwnd, 9)    # SW_RESTORE
        else:
            u.ShowWindow(hwnd, 5)    # SW_SHOW
        fg = u.GetForegroundWindow()
        cur = k.GetCurrentThreadId()
        fg_tid = u.GetWindowThreadProcessId(fg, None) if fg else 0
        attached = False
        if fg_tid and fg_tid != cur:
            attached = bool(u.AttachThreadInput(cur, fg_tid, True))
        u.BringWindowToTop(hwnd)
        u.SetForegroundWindow(hwnd)
        if attached:
            u.AttachThreadInput(cur, fg_tid, False)
    except Exception:
        pass


def bring_tk_window(root, keep_topmost=None):
    """把 tkinter 顶层窗口（Tk / Toplevel）恢复、显示并置前。"""
    try:
        root.deiconify()
    except Exception:
        pass
    try:
        if root.state() == "iconic":
            root.state("normal")
    except Exception:
        pass
    try:
        root.update_idletasks()
    except Exception:
        pass
    try:
        if keep_topmost is not None:
            root.attributes("-topmost", bool(keep_topmost))
    except Exception:
        pass
    try:
        root.lift()
    except Exception:
        pass
    try:
        force_foreground(int(root.wm_frame(), 16))
    except Exception:
        pass
    try:
        root.focus_force()
    except Exception:
        pass


# --------------------------------------------------------------------------
# 宿主线程：创建隐藏消息窗口，接收 SHOW / CLOSE / WM_COPYDATA
# --------------------------------------------------------------------------
class _Host(threading.Thread):
    def __init__(self, session):
        super().__init__(daemon=True, name="walnut-session-%s" % session.sid)
        self.session = session
        self.ready = threading.Event()
        self._hwnd = None
        self._tid = None
        self._proc = None

    def run(self):
        if not IS_NT:
            self.ready.set()
            return
        try:
            u, k = _user32(), _kernel32()
            LRESULT = ctypes.c_ssize_t
            WPARAM = ctypes.c_size_t
            LPARAM = ctypes.c_ssize_t
            WNDPROC = ctypes.WINFUNCTYPE(LRESULT, ctypes.c_void_p, ctypes.c_uint,
                                         WPARAM, LPARAM)
            sid = self.session.sid
            show_msg = u.RegisterWindowMessageW(show_msg_name(sid))
            close_msg = u.RegisterWindowMessageW(close_msg_name(sid))

            hwnd = u.CreateWindowExW(
                0, HOST_CLASS, host_title(sid), 0, 0, 0, 0, 0,
                ctypes.c_void_p(HWND_MESSAGE), None, k.GetModuleHandleW(None), None)
            if not hwnd:
                self.ready.set()
                return

            def wndproc(h, msg, wp, lp):
                try:
                    if msg == show_msg:
                        self.session._on_host_event("show", None)
                        return 0
                    if msg == close_msg:
                        self.session._on_host_event("close", None)
                        return 0
                    if msg == WM_COPYDATA and lp:
                        cds = ctypes.cast(ctypes.c_void_p(lp),
                                          ctypes.POINTER(_COPYDATASTRUCT)).contents
                        if cds.cbData and cds.lpData:
                            text = ctypes.wstring_at(cds.lpData, int(cds.cbData) // 2)
                            self.session._on_host_event("payload", text)
                        return 1
                except Exception:
                    pass
                return u.DefWindowProcW(h, msg, wp, lp)

            proc = WNDPROC(wndproc)
            self._proc = proc             # 持有引用，避免被回收
            u.SetWindowLongPtrW(hwnd, -4, ctypes.cast(proc, ctypes.c_void_p))
            self._hwnd = hwnd
            self._tid = k.GetCurrentThreadId()
            self.ready.set()

            msg = _MSG()
            while u.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
                u.TranslateMessage(ctypes.byref(msg))
                u.DispatchMessageW(ctypes.byref(msg))
        except Exception:
            self.ready.set()

    def stop(self):
        if not IS_NT:
            return
        try:
            if self._tid:
                _user32().PostThreadMessageW(self._tid, 0x0012, 0, 0)  # WM_QUIT
        except Exception:
            pass


# --------------------------------------------------------------------------
# 主实例会话对象
# --------------------------------------------------------------------------
class AppSession:
    """应用主实例的会话：占用互斥体、启动宿主线程、把事件交回主线程。

    参数：
        sid            session id（APP_IDS 之一或 tool_sid(...)）
        on_event       回调 (kind, data)；kind 为 "show" / "close" / "payload"
        call_in_host   True 时回调直接在宿主线程执行（仅限只调用线程安全 Win32 API 的应用，
                       例如自动运行机）；默认 False，由主线程轮询 poll()
    """

    def __init__(self, sid, on_event=None, call_in_host=False):
        self.sid = sid
        self._callback = on_event
        self._call_in_host = bool(call_in_host)
        self._events = queue.Queue()
        self._handle = None
        self._host = None
        self._started = False
        self._primary = False

    # ---- 单实例 ----
    def acquire(self, payload=None):
        """尝试成为主实例；已有实例时自动发送唤回（附 payload）并返回 False。"""
        if not IS_NT:
            self._primary = True
            return True
        try:
            k = _kernel32()
            h = k.CreateMutexW(None, False, mutex_name(self.sid))
            err = ctypes.get_last_error()
        except Exception:
            self._primary = True
            return True
        if err == 183:  # ERROR_ALREADY_EXISTS
            if h:
                try:
                    k.CloseHandle(h)
                except Exception:
                    pass
            request_show(self.sid, payload)
            self._primary = False
            return False
        self._handle = h
        self._primary = True
        return True

    # ---- 宿主线程 ----
    def start(self):
        if self._started or not self._primary or not IS_NT:
            return
        self._host = _Host(self)
        self._host.start()
        self._host.ready.wait(3.0)
        self._started = True

    def stop(self):
        try:
            if self._host is not None:
                self._host.stop()
                self._host = None
        except Exception:
            pass
        self._started = False
        try:
            if self._handle:
                _kernel32().CloseHandle(self._handle)
                self._handle = None
        except Exception:
            pass

    # ---- 事件 ----
    def set_callback(self, fn):
        self._callback = fn
        if self._call_in_host:
            self._drain_now()

    def _invoke(self, kind, data):
        cb = self._callback
        if cb is not None:
            try:
                cb(kind, data)
            except Exception:
                pass

    def _drain_now(self):
        while True:
            try:
                kind, data = self._events.get_nowait()
            except queue.Empty:
                break
            self._invoke(kind, data)

    def _on_host_event(self, kind, data):
        if self._call_in_host and self._callback is not None:
            self._invoke(kind, data)
        else:
            self._events.put((kind, data))

    def poll(self):
        """在主线程周期调用：派发宿主线程收到的事件。"""
        if self._call_in_host:
            return
        self._drain_now()

    # ---- 便捷封装 ----
    def attach_tk(self, root, interval=120):
        """在 tkinter 主循环里周期性派发事件。"""
        def _tick():
            try:
                self.poll()
            finally:
                try:
                    root.after(interval, _tick)
                except Exception:
                    pass
        try:
            root.after(interval, _tick)
        except Exception:
            pass

    def tkit(self, root, on_show=None, on_close=None, on_payload=None):
        """给 tkinter 窗口绑定标准回调（显示=恢复置前，关闭=调用窗口自己的关闭方法）。"""
        def _cb(kind, data):
            if kind == "show":
                if on_show is not None:
                    on_show()
                else:
                    bring_tk_window(root)
            elif kind == "close":
                if on_close is not None:
                    on_close()
            elif kind == "payload":
                if on_payload is not None:
                    on_payload(data)
        self.set_callback(_cb)
        self.attach_tk(root)
