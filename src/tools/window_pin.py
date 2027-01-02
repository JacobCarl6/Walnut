# -*- coding: utf-8 -*-
"""窗口置顶与透明度

枚举系统顶层窗口，一键置顶 / 取消置顶 / 设置透明度 / 闪烁定位。
基于 ctypes 直接调用 Win32 API，无需第三方依赖。
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import ctypes
import tkinter as tk
from ctypes import wintypes
from tkinter import ttk, messagebox

from core.widgets import BaseToolWindow, make_tree, standalone

u32 = ctypes.WinDLL("user32", use_last_error=True)
WNDENUMPROC = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)

u32.EnumWindows.argtypes = [WNDENUMPROC, wintypes.LPARAM]
u32.EnumWindows.restype = wintypes.BOOL
u32.GetWindowTextW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
u32.GetWindowTextLengthW.argtypes = [wintypes.HWND]
u32.IsWindowVisible.argtypes = [wintypes.HWND]
u32.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
u32.SetWindowPos.argtypes = [wintypes.HWND, wintypes.HWND, ctypes.c_int, ctypes.c_int,
                             ctypes.c_int, ctypes.c_int, wintypes.UINT]
u32.SetLayeredWindowAttributes.argtypes = [wintypes.HWND, wintypes.COLORREF,
                                           wintypes.BYTE, wintypes.DWORD]
u32.SetLayeredWindowAttributes.restype = wintypes.BOOL
u32.GetLayeredWindowAttributes.argtypes = [
    wintypes.HWND, ctypes.POINTER(ctypes.c_uint32),
    ctypes.POINTER(ctypes.c_ubyte), ctypes.POINTER(ctypes.c_uint32)]
u32.GetLayeredWindowAttributes.restype = wintypes.BOOL
u32.SetForegroundWindow.argtypes = [wintypes.HWND]
u32.FlashWindow.argtypes = [wintypes.HWND, wintypes.BOOL]
u32.IsIconic.argtypes = [wintypes.HWND]
u32.OpenIcon.argtypes = [wintypes.HWND]

try:
    _GetWindowLong = u32.GetWindowLongPtrW
except AttributeError:
    _GetWindowLong = u32.GetWindowLongW
_GetWindowLong.argtypes = [wintypes.HWND, ctypes.c_int]
_GetWindowLong.restype = ctypes.c_ssize_t
try:
    _SetWindowLong = u32.SetWindowLongPtrW
except AttributeError:
    _SetWindowLong = u32.SetWindowLongW
_SetWindowLong.argtypes = [wintypes.HWND, ctypes.c_int, ctypes.c_ssize_t]
_SetWindowLong.restype = ctypes.c_ssize_t

GWL_EXSTYLE = -20
WS_EX_TOPMOST = 0x00000008
WS_EX_LAYERED = 0x00080000
LWA_ALPHA = 0x00000002
HWND_TOPMOST = -1
HWND_NOTOPMOST = -2
SWP_NOMOVE = 0x0002
SWP_NOSIZE = 0x0001
SWP_NOACTIVATE = 0x0010
SWP_SHOWWINDOW = 0x0040

def list_windows(skip_hwnd=None):
    found = []

    @WNDENUMPROC
    def _cb(hwnd, _lparam):
        if skip_hwnd and hwnd == skip_hwnd:
            return True
        if not u32.IsWindowVisible(hwnd):
            return True
        length = u32.GetWindowTextLengthW(hwnd)
        if length <= 0:
            return True
        buf = ctypes.create_unicode_buffer(length + 1)
        u32.GetWindowTextW(hwnd, buf, length + 1)
        title = buf.value.strip()
        if not title:
            return True
        pid = wintypes.DWORD()
        u32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
        found.append({"hwnd": int(hwnd), "title": title, "pid": int(pid.value)})
        return True

    u32.EnumWindows(_cb, 0)
    return found

def is_topmost(hwnd):
    return bool(_GetWindowLong(hwnd, GWL_EXSTYLE) & WS_EX_TOPMOST)

def set_topmost(hwnd, on):
    flag = HWND_TOPMOST if on else HWND_NOTOPMOST
    u32.SetWindowPos(hwnd, flag, 0, 0, 0, 0,
                     SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW)

def get_alpha(hwnd):
    ex = _GetWindowLong(hwnd, GWL_EXSTYLE)
    if not (ex & WS_EX_LAYERED):
        return 100
    color = ctypes.c_uint32(0)
    alpha = ctypes.c_ubyte(255)
    flags = ctypes.c_uint32(0)
    if u32.GetLayeredWindowAttributes(hwnd, ctypes.byref(color),
                                      ctypes.byref(alpha), ctypes.byref(flags)):
        # 仅当设置了 LWA_ALPHA 时 alpha 才有效
        if flags.value & LWA_ALPHA:
            return max(10, min(100, int(round(alpha.value * 100 / 255.0))))
    return 100

def set_alpha(hwnd, percent):
    percent = max(10, min(100, int(percent)))
    ex = _GetWindowLong(hwnd, GWL_EXSTYLE)
    if percent >= 100:
        if ex & WS_EX_LAYERED:
            _SetWindowLong(hwnd, GWL_EXSTYLE, ex & ~WS_EX_LAYERED)
        u32.SetWindowPos(hwnd, 0, 0, 0, 0, 0,
                         SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW)
        return True
    if not (ex & WS_EX_LAYERED):
        _SetWindowLong(hwnd, GWL_EXSTYLE, ex | WS_EX_LAYERED)
    alpha = int(255 * percent / 100)
    u32.SetLayeredWindowAttributes(hwnd, 0, alpha, LWA_ALPHA)
    return True

def activate(hwnd):
    if u32.IsIconic(hwnd):
        u32.OpenIcon(hwnd)
    u32.SetForegroundWindow(hwnd)

class WindowPinWindow(BaseToolWindow):
    TOOL_ID = "window_pin"
    TITLE = "窗口置顶与透明度"
    SUBTITLE = "把任意窗口钉在最前，或调成半透明"
    GEOMETRY = "920x580"
    MINSIZE = (720, 440)

    def build(self):
        bar = ttk.Frame(self.body)
        bar.pack(fill="x", pady=(0, 8))
        ttk.Button(bar, text="🔄 刷新", command=self.refresh).pack(side="left", padx=2)
        ttk.Button(bar, text="📌 置顶/取消", style="Accent.TButton",
                   command=self.toggle_pin).pack(side="left", padx=2)
        ttk.Button(bar, text="取消全部置顶", command=self.unpin_all).pack(side="left", padx=2)
        ttk.Button(bar, text="👁 闪烁定位", command=self.flash).pack(side="left", padx=2)
        ttk.Button(bar, text="前台激活", command=self.activate_sel).pack(side="left", padx=2)

        cols = ("title", "pid", "hwnd", "state")
        heads = ("窗口标题", "PID", "句柄", "状态")
        widths = (430, 90, 110, 160)
        frame, self.tree = make_tree(self.body, cols, heads, widths)
        frame.pack(fill="both", expand=True)
        self.tree.bind("<Double-1>", lambda e: self.toggle_pin())
        self.tree.bind("<<TreeviewSelect>>", self.on_select)

        bottom = ttk.Frame(self.body)
        bottom.pack(fill="x", pady=(10, 0))
        ttk.Label(bottom, text="不透明度：").pack(side="left")
        self.alpha_var = tk.IntVar(value=100)
        self.alpha_scale = ttk.Scale(bottom, from_=30, to=100, orient="horizontal",
                                     variable=self.alpha_var, length=220,
                                     command=self.on_scale)
        self.alpha_scale.pack(side="left")
        self.alpha_label = ttk.Label(bottom, text="100%", width=6)
        self.alpha_label.pack(side="left", padx=(6, 12))
        ttk.Button(bottom, text="应用到选中窗口", command=self.apply_alpha).pack(side="left")

        self.refresh()

    def refresh(self):
        self.tree.delete(*self.tree.get_children())
        try:
            self.root.update_idletasks()
            skip = int(self.root.winfo_id())
            parent = ctypes.windll.user32.GetParent(skip)
            hwnd_self = parent or skip
            wins = list_windows(skip_hwnd=hwnd_self)
        except Exception:
            wins = []
        for w in wins:
            state = "置顶" if is_topmost(w["hwnd"]) else ""
            self.tree.insert("", "end", iid=str(w["hwnd"]), values=(
                w["title"][:110], w["pid"], hex(w["hwnd"]), state))
        self.set_status("共 %d 个可见窗口" % len(wins))

    def selected_hwnd(self):
        sel = self.tree.selection()
        if not sel:
            return None
        try:
            return int(sel[0])
        except ValueError:
            return None

    def on_select(self, _e=None):
        hwnd = self.selected_hwnd()
        if hwnd:
            self.set_status("已选择句柄 %s" % hex(hwnd))

    def toggle_pin(self):
        hwnd = self.selected_hwnd()
        if not hwnd:
            messagebox.showinfo("提示", "请先选中一个窗口")
            return
        set_topmost(hwnd, not is_topmost(hwnd))
        self.refresh()
        self.set_status("已切换置顶状态", "ok")

    def unpin_all(self):
        for iid in self.tree.get_children():
            try:
                set_topmost(int(iid), False)
            except Exception:
                pass
        self.refresh()
        self.set_status("已取消全部置顶", "ok")

    def flash(self):
        hwnd = self.selected_hwnd()
        if not hwnd:
            return
        for _ in range(6):
            u32.FlashWindow(hwnd, True)
        self.set_status("已闪烁定位窗口")

    def activate_sel(self):
        hwnd = self.selected_hwnd()
        if hwnd:
            activate(hwnd)

    def on_scale(self, _v=None):
        self.alpha_label.configure(text="%d%%" % int(self.alpha_var.get()))

    def apply_alpha(self):
        hwnd = self.selected_hwnd()
        if not hwnd:
            messagebox.showinfo("提示", "请先选中一个窗口")
            return
        set_alpha(hwnd, self.alpha_var.get())
        self.set_status("已设置不透明度 %d%%" % int(self.alpha_var.get()), "ok")

def main():
    standalone(WindowPinWindow)

if __name__ == "__main__":
    main()
