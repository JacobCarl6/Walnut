# -*- coding: utf-8 -*-
"""统一内存治理工具（纯标准库 / ctypes）

Windows 上窗口程序空闲时，把本进程工作集里不活跃的页面交还给系统
（EmptyWorkingSet）。这些页面会进入系统备用列表：其它程序需要内存时可直接复用，
本程序重新使用时再按需调回，因此不会改变功能，只减少常驻物理内存。

策略：
- 只在「启动完成空闲后」和「窗口最小化时」各回收一次，避免频繁缺页影响操作手感；
- 不触碰正在持续渲染的进程（例如浏览器渲染子进程），只回收主进程；
- 非 Windows 平台为空操作。
"""

import ctypes
import os

_trim_fn = None
_tree_fn = None


def _load_trim():
    """加载并缓存 Win32 API，失败时返回 None。"""
    global _trim_fn
    if _trim_fn is not None:
        return _trim_fn or None
    if os.name != "nt":
        _trim_fn = False
        return None
    try:
        from ctypes import wintypes

        k32 = ctypes.WinDLL("kernel32", use_last_error=True)
        psapi = ctypes.WinDLL("psapi", use_last_error=True)
        k32.GetCurrentProcess.restype = ctypes.c_void_p
        k32.OpenProcess.restype = ctypes.c_void_p
        k32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
        k32.CloseHandle.argtypes = [ctypes.c_void_p]
        psapi.EmptyWorkingSet.argtypes = [ctypes.c_void_p]
        psapi.EmptyWorkingSet.restype = ctypes.c_int

        PROCESS_QUERY_INFORMATION = 0x0400
        PROCESS_SET_QUOTA = 0x0100

        def _trim(pid=None):
            handle = None
            try:
                if pid is None or int(pid) == os.getpid():
                    target = k32.GetCurrentProcess()
                else:
                    handle = k32.OpenProcess(
                        PROCESS_QUERY_INFORMATION | PROCESS_SET_QUOTA, False, int(pid))
                    if not handle:
                        return False
                    target = handle
                return bool(psapi.EmptyWorkingSet(target))
            except Exception:
                return False
            finally:
                if handle:
                    try:
                        k32.CloseHandle(handle)
                    except Exception:
                        pass

        _trim_fn = _trim
        return _trim
    except Exception:
        _trim_fn = False
        return None


def trim_working_set(pid=None):
    """回收本进程（或指定进程）的工作集中不活跃的页面，失败静默返回 False。"""
    fn = _load_trim()
    if fn is None:
        return False
    return fn(pid)


def attach_tk(root, delay_ms=1500, on_minimize=True):
    """为 tkinter 窗口安装空闲回收：启动后一次 + 最小化时一次。"""
    try:
        root.after(delay_ms, trim_working_set)
    except Exception:
        pass
    if on_minimize:
        bind_minimize_trim(root)
    return root


def bind_minimize_trim(root, delay_ms=120):
    """窗口最小化（<Unmap>）后延迟回收工作集。"""
    def _on_unmap(event):
        try:
            if event.widget is root:
                root.after(delay_ms, trim_working_set)
        except Exception:
            pass

    try:
        root.bind("<Unmap>", _on_unmap, add="+")
    except Exception:
        pass


def _load_tree_trim():
    """加载枚举子进程并逐个回收工作集的函数（用于浏览器这类多进程应用最小化时）。"""
    global _tree_fn
    if _tree_fn is not None:
        return _tree_fn or None
    if os.name != "nt":
        _tree_fn = False
        return None
    try:
        from ctypes import wintypes

        class PROCESSENTRY32W(ctypes.Structure):
            _fields_ = [
                ("dwSize", wintypes.DWORD), ("cntUsage", wintypes.DWORD),
                ("th32ProcessID", wintypes.DWORD), ("th32DefaultHeapID", ctypes.c_void_p),
                ("th32ModuleID", wintypes.DWORD), ("cntThreads", wintypes.DWORD),
                ("th32ParentProcessID", wintypes.DWORD), ("pcPriClassBase", ctypes.c_long),
                ("dwFlags", wintypes.DWORD), ("szExeFile", wintypes.WCHAR * 260),
            ]

        k32 = ctypes.WinDLL("kernel32", use_last_error=True)
        k32.CreateToolhelp32Snapshot.restype = ctypes.c_void_p
        k32.CreateToolhelp32Snapshot.argtypes = [wintypes.DWORD, wintypes.DWORD]
        k32.Process32FirstW.argtypes = [ctypes.c_void_p, ctypes.POINTER(PROCESSENTRY32W)]
        k32.Process32NextW.argtypes = [ctypes.c_void_p, ctypes.POINTER(PROCESSENTRY32W)]
        k32.CloseHandle.argtypes = [ctypes.c_void_p]

        def _tree(root_pid=None):
            root = os.getpid() if root_pid is None else int(root_pid)
            snap = k32.CreateToolhelp32Snapshot(0x2, 0)
            if not snap or snap == ctypes.c_void_p(-1).value:
                return 0
            children = {}
            try:
                entry = PROCESSENTRY32W()
                entry.dwSize = ctypes.sizeof(entry)
                ok = k32.Process32FirstW(snap, ctypes.byref(entry))
                while ok:
                    children.setdefault(entry.th32ParentProcessID, []).append(entry.th32ProcessID)
                    ok = k32.Process32NextW(snap, ctypes.byref(entry))
            finally:
                k32.CloseHandle(snap)
            # 收集整棵子树（不含 root 自身，root 由 trim_working_set 处理）
            targets = []
            stack = list(children.get(root, []))
            seen = set()
            while stack:
                pid = stack.pop()
                if pid in seen:
                    continue
                seen.add(pid)
                targets.append(pid)
                stack.extend(children.get(pid, []))
            ok_count = 0
            for pid in targets:
                if trim_working_set(pid):
                    ok_count += 1
            return ok_count

        _tree_fn = _tree
        return _tree
    except Exception:
        _tree_fn = False
        return None


def trim_process_tree(pid=None):
    """回收指定进程及其全部子进程的工作集（仅用于最小化等安全时机）。"""
    fn = _load_tree_trim()
    if fn is None:
        return 0
    return fn(pid)


def working_set_mb(pid=None):
    """查询进程当前工作集（MB），失败返回 0.0。"""
    if os.name != "nt":
        return 0.0
    try:
        from ctypes import wintypes

        class PMC(ctypes.Structure):
            _fields_ = [
                ("cb", wintypes.DWORD), ("PageFaultCount", wintypes.DWORD),
                ("PeakWorkingSetSize", ctypes.c_size_t), ("WorkingSetSize", ctypes.c_size_t),
                ("QuotaPeakPagedPoolUsage", ctypes.c_size_t), ("QuotaPagedPoolUsage", ctypes.c_size_t),
                ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t), ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
                ("PagefileUsage", ctypes.c_size_t), ("PeakPagefileUsage", ctypes.c_size_t),
            ]

        k32 = ctypes.WinDLL("kernel32", use_last_error=True)
        psapi = ctypes.WinDLL("psapi", use_last_error=True)
        k32.GetCurrentProcess.restype = ctypes.c_void_p
        k32.OpenProcess.restype = ctypes.c_void_p
        k32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
        k32.CloseHandle.argtypes = [ctypes.c_void_p]
        psapi.GetProcessMemoryInfo.argtypes = [
            ctypes.c_void_p, ctypes.POINTER(PMC), wintypes.DWORD]
        psapi.GetProcessMemoryInfo.restype = ctypes.c_long

        handle = None
        if pid is None or int(pid) == os.getpid():
            target = k32.GetCurrentProcess()
        else:
            handle = k32.OpenProcess(0x0400, False, int(pid))
            if not handle:
                return 0.0
            target = handle
        try:
            counters = PMC()
            counters.cb = ctypes.sizeof(counters)
            if not psapi.GetProcessMemoryInfo(target, ctypes.byref(counters), counters.cb):
                return 0.0
            return counters.WorkingSetSize / (1024.0 * 1024.0)
        finally:
            if handle:
                k32.CloseHandle(handle)
    except Exception:
        return 0.0
