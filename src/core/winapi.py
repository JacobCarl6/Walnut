# -*- coding: utf-8 -*-
"""Win32 API 封装（纯 ctypes）

提供：删除到回收站、系统电源/内存状态、CPU 占用率采样等。
"""

import ctypes
import os
from ctypes import wintypes

FO_DELETE = 3
FOF_SILENT = 0x0004
FOF_NOCONFIRMATION = 0x0010
FOF_ALLOWUNDO = 0x0040
FOF_NOERRORUI = 0x0400

class _SHFILEOPSTRUCTW(ctypes.Structure):
    _fields_ = [
        ("hwnd", wintypes.HWND),
        ("wFunc", wintypes.UINT),
        ("pFrom", wintypes.LPCWSTR),
        ("pTo", wintypes.LPCWSTR),
        ("fFlags", ctypes.c_uint16),
        ("fAnyOperationsAborted", wintypes.BOOL),
        ("hNameMappings", ctypes.c_void_p),
        ("lpszProgressTitle", wintypes.LPCWSTR),
    ]

_shfileoperation = ctypes.windll.shell32.SHFileOperationW
_shfileoperation.argtypes = [ctypes.POINTER(_SHFILEOPSTRUCTW)]
_shfileoperation.restype = ctypes.c_int

def delete_to_recycle(paths):
    """把文件或目录删除到回收站；成功返回 True"""
    if isinstance(paths, (str, bytes)):
        paths = [paths]
    paths = [os.path.abspath(p) for p in paths if p]
    if not paths:
        return True
    buf = "\0".join(paths) + "\0\0"
    op = _SHFILEOPSTRUCTW()
    op.hwnd = None
    op.wFunc = FO_DELETE
    op.pFrom = buf
    op.pTo = None
    op.fFlags = FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_SILENT | FOF_NOERRORUI
    try:
        rc = _shfileoperation(ctypes.byref(op))
    except Exception:
        return False
    return rc == 0 and not op.fAnyOperationsAborted

class _MEMORYSTATUSEX(ctypes.Structure):
    _fields_ = [
        ("dwLength", wintypes.DWORD),
        ("dwMemoryLoad", wintypes.DWORD),
        ("ullTotalPhys", ctypes.c_ulonglong),
        ("ullAvailPhys", ctypes.c_ulonglong),
        ("ullTotalPageFile", ctypes.c_ulonglong),
        ("ullAvailPageFile", ctypes.c_ulonglong),
        ("ullTotalVirtual", ctypes.c_ulonglong),
        ("ullAvailVirtual", ctypes.c_ulonglong),
        ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
    ]

def memory_status():
    """返回 (总物理内存, 可用物理内存, 使用率%)"""
    try:
        st = _MEMORYSTATUSEX()
        st.dwLength = ctypes.sizeof(_MEMORYSTATUSEX)
        if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(st)):
            return st.ullTotalPhys, st.ullAvailPhys, st.dwMemoryLoad
    except Exception:
        pass
    return 0, 0, 0

class _SYSTEM_POWER_STATUS(ctypes.Structure):
    _fields_ = [
        ("ACLineStatus", wintypes.BYTE),
        ("BatteryFlag", wintypes.BYTE),
        ("BatteryLifePercent", wintypes.BYTE),
        ("Reserved1", wintypes.BYTE),
        ("BatteryLifeTime", wintypes.DWORD),
        ("BatteryFullLifeTime", wintypes.DWORD),
    ]

def power_status():
    """返回 dict: ac(是否接电), percent(电量 0-100, 255=未知), life(剩余秒)"""
    try:
        st = _SYSTEM_POWER_STATUS()
        if ctypes.windll.kernel32.GetSystemPowerStatus(ctypes.byref(st)):
            return {"ac": st.ACLineStatus == 1,
                    "percent": st.BatteryLifePercent,
                    "life": st.BatteryLifeTime}
    except Exception:
        pass
    return {"ac": True, "percent": 255, "life": 0}

class _FILETIME(ctypes.Structure):
    _fields_ = [("dwLowDateTime", wintypes.DWORD), ("dwHighDateTime", wintypes.DWORD)]

def _filetime_to_int(ft):
    return (ft.dwHighDateTime << 32) | ft.dwLowDateTime

def cpu_times():
    """返回 (idle, kernel, user) 的原始累计时间"""
    try:
        idle = _FILETIME()
        kernel = _FILETIME()
        user = _FILETIME()
        ok = ctypes.windll.kernel32.GetSystemTimes(
            ctypes.byref(idle), ctypes.byref(kernel), ctypes.byref(user))
        if ok:
            return (_filetime_to_int(idle), _filetime_to_int(kernel),
                    _filetime_to_int(user))
    except Exception:
        pass
    return None

def cpu_percent(sample_gap=0.4):
    """采样一次 CPU 总占用率（0-100）"""
    import time
    t1 = cpu_times()
    if not t1:
        return None
    time.sleep(sample_gap)
    t2 = cpu_times()
    if not t2:
        return None
    idle1, kern1, user1 = t1
    idle2, kern2, user2 = t2
    total = (kern2 - kern1) + (user2 - user1)
    idle = idle2 - idle1
    if total <= 0:
        return 0.0
    return round((1.0 - idle / float(total)) * 100.0, 1)
