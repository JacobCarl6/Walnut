# -*- coding: utf-8 -*-
"""剪贴板历史

- 每 600ms 轮询系统剪贴板（ctypes 直读 CF_UNICODETEXT，不依赖 Tk 剪贴板所有权）
- 自动去重、上限裁剪、本地持久化
- 双击条目写回剪贴板；支持搜索、导出、暂停监控
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import ctypes
from ctypes import wintypes
import tkinter as tk
from datetime import datetime
from tkinter import ttk, messagebox, filedialog

from core import config
from core.widgets import BaseToolWindow, standalone

CF_UNICODETEXT = 13
GMEM_MOVEABLE = 0x0002
DATA_FILE = "clipboard_history.json"
MAX_KEEP = 300

_user32_dll = None
_kernel32_dll = None

def _user32():
    """缓存并声明原型，避免 64 位下句柄被截断成 32 位 int。"""
    global _user32_dll
    if _user32_dll is None:
        u32 = ctypes.WinDLL("user32", use_last_error=True)
        u32.OpenClipboard.argtypes = [wintypes.HWND]
        u32.OpenClipboard.restype = wintypes.BOOL
        u32.CloseClipboard.argtypes = []
        u32.CloseClipboard.restype = wintypes.BOOL
        u32.EmptyClipboard.argtypes = []
        u32.EmptyClipboard.restype = wintypes.BOOL
        u32.GetClipboardData.argtypes = [wintypes.UINT]
        u32.GetClipboardData.restype = wintypes.HANDLE
        u32.SetClipboardData.argtypes = [wintypes.UINT, wintypes.HANDLE]
        u32.SetClipboardData.restype = wintypes.HANDLE
        _user32_dll = u32
    return _user32_dll

def _kernel32():
    global _kernel32_dll
    if _kernel32_dll is None:
        k32 = ctypes.WinDLL("kernel32", use_last_error=True)
        k32.GlobalAlloc.argtypes = [wintypes.UINT, ctypes.c_size_t]
        k32.GlobalAlloc.restype = wintypes.HGLOBAL
        k32.GlobalLock.argtypes = [wintypes.HGLOBAL]
        k32.GlobalLock.restype = wintypes.LPVOID
        k32.GlobalUnlock.argtypes = [wintypes.HGLOBAL]
        k32.GlobalUnlock.restype = wintypes.BOOL
        k32.GlobalFree.argtypes = [wintypes.HGLOBAL]
        k32.GlobalFree.restype = wintypes.HGLOBAL
        _kernel32_dll = k32
    return _kernel32_dll

def get_clipboard_text():
    """读取系统剪贴板纯文本；非文本或失败返回 None"""
    try:
        u32, k32 = _user32(), _kernel32()
        if not u32.OpenClipboard(None):
            return None
        try:
            handle = u32.GetClipboardData(CF_UNICODETEXT)
            if not handle:
                return None
            ptr = k32.GlobalLock(handle)
            if not ptr:
                return None
            try:
                return ctypes.wstring_at(ptr)
            finally:
                k32.GlobalUnlock(handle)
        finally:
            u32.CloseClipboard()
    except Exception:
        return None

def set_clipboard_text(text):
    """写入系统剪贴板纯文本"""
    try:
        u32, k32 = _user32(), _kernel32()
        if not u32.OpenClipboard(None):
            return False
        try:
            u32.EmptyClipboard()
            raw = text.encode("utf-16-le") + b"\x00\x00"
            handle = k32.GlobalAlloc(GMEM_MOVEABLE, len(raw))
            if not handle:
                return False
            ptr = k32.GlobalLock(handle)
            if not ptr:
                k32.GlobalFree(handle)
                return False
            ctypes.memmove(ptr, raw, len(raw))
            k32.GlobalUnlock(handle)
            ok = bool(u32.SetClipboardData(CF_UNICODETEXT, handle))
            if not ok:
                k32.GlobalFree(handle)
            return ok
        finally:
            u32.CloseClipboard()
    except Exception:
        return False

def preview(text, limit=70):
    t = " ".join((text or "").split())
    return t if len(t) <= limit else t[:limit] + "…"

class ClipboardHistoryWindow(BaseToolWindow):
    TOOL_ID = "clipboard"
    TITLE = "剪贴板历史"
    SUBTITLE = "自动记录复制内容，随时检索与复用"
    GEOMETRY = "920x620"
    MINSIZE = (760, 480)

    def build(self):
        self.items = config.load_json(DATA_FILE, [])
        self.monitoring = True
        self.last_text = get_clipboard_text()
        self.filter_var = tk.StringVar()

        bar = ttk.Frame(self.body)
        bar.pack(fill="x", pady=(0, 8))
        ttk.Label(bar, text="搜索：").pack(side="left")
        ent = ttk.Entry(bar, textvariable=self.filter_var, width=26)
        ent.pack(side="left", padx=(0, 10))
        ent.bind("<KeyRelease>", lambda e: self.refresh_list())
        ttk.Label(bar, text="保留条数：", style="Muted.TLabel").pack(side="left")
        self.limit_var = tk.IntVar(value=200)
        ttk.Spinbox(bar, from_=20, to=MAX_KEEP, increment=20, width=6,
                    textvariable=self.limit_var,
                    command=self.trim).pack(side="left", padx=(0, 10))
        ttk.Button(bar, text="导出…", command=self.export).pack(side="left", padx=2)
        ttk.Button(bar, text="清空", command=self.clear_all).pack(side="left", padx=2)
        self.monitor_btn = ttk.Button(bar, text="⏸ 暂停监控",
                                      command=self.toggle_monitor)
        self.monitor_btn.pack(side="left", padx=2)

        pane = ttk.PanedWindow(self.body, orient="horizontal")
        pane.pack(fill="both", expand=True)

        left = ttk.Frame(pane, padding=(0, 0, 8, 0))
        pane.add(left, weight=1)
        self.listbox = tk.Listbox(left, activestyle="none", borderwidth=0)
        vsb = ttk.Scrollbar(left, orient="vertical", command=self.listbox.yview)
        self.listbox.configure(yscrollcommand=vsb.set)
        vsb.pack(side="right", fill="y")
        self.listbox.pack(side="left", fill="both", expand=True)
        self.theme.register(self.listbox, "listbox")
        self.listbox.bind("<<ListboxSelect>>", self.on_select)
        self.listbox.bind("<Double-Button-1>", lambda e: self.copy_selected())

        right = ttk.Frame(pane, padding=(8, 0, 0, 0))
        pane.add(right, weight=1)
        ttk.Label(right, text="预览", style="Header.TLabel").pack(anchor="w")
        self.preview_text = tk.Text(right, wrap="word", relief="flat", height=10)
        pt_vsb = ttk.Scrollbar(right, orient="vertical", command=self.preview_text.yview)
        self.preview_text.configure(yscrollcommand=pt_vsb.set)
        pt_vsb.pack(side="right", fill="y")
        self.preview_text.pack(fill="both", expand=True, pady=(4, 0))
        self.theme.register(self.preview_text, "text")

        actions = ttk.Frame(right)
        actions.pack(fill="x", pady=(8, 0))
        ttk.Button(actions, text="📋 复制选中", style="Accent.TButton",
                   command=self.copy_selected).pack(side="left", padx=(0, 6))
        ttk.Button(actions, text="🗑 删除选中", command=self.delete_selected).pack(side="left")

        self.refresh_list()
        self.poll()

    def trim(self):
        limit = max(1, int(self.limit_var.get() or 200))
        if len(self.items) > limit:
            self.items = self.items[:limit]
            self.save()
            self.refresh_list()

    def save(self):
        config.save_json(DATA_FILE, self.items)

    def add_item(self, text):
        if not text or not text.strip():
            return
        if self.items and self.items[0].get("text") == text:
            return
        self.items.insert(0, {
            "text": text,
            "time": datetime.now().strftime("%m-%d %H:%M:%S"),
        })
        self.trim()
        self.save()
        self.refresh_list()

    def poll(self):
        if self.monitoring:
            try:
                text = get_clipboard_text()
                if text and text != self.last_text:
                    self.add_item(text)
                self.last_text = text
            except Exception:
                pass
        self.root.after(600, self.poll)

    def toggle_monitor(self):
        self.monitoring = not self.monitoring
        self.monitor_btn.configure(text="▶️ 继续监控" if not self.monitoring else "⏸ 暂停监控")
        self.set_status("监控已暂停" if not self.monitoring else "监控中")

    def visible_items(self):
        kw = self.filter_var.get().strip().lower()
        if not kw:
            return list(self.items)
        return [it for it in self.items if kw in it.get("text", "").lower()]

    def refresh_list(self):
        if not hasattr(self, "listbox"):
            return
        sel_text = self.current_text()
        self.listbox.delete(0, "end")
        for it in self.visible_items():
            self.listbox.insert("end", "[%s] %s" % (it.get("time", ""), preview(it.get("text", ""))))
        if sel_text is not None:
            for i, it in enumerate(self.visible_items()):
                if it.get("text") == sel_text:
                    self.listbox.selection_set(i)
                    break
        self.set_status("共 %d 条记录" % len(self.items))

    def index_of_selection(self):
        sel = self.listbox.curselection()
        return sel[0] if sel else None

    def current_item(self):
        idx = self.index_of_selection()
        if idx is None:
            return None
        items = self.visible_items()
        return items[idx] if idx < len(items) else None

    def current_text(self):
        it = self.current_item()
        return it.get("text") if it else None

    def on_select(self, _e=None):
        it = self.current_item()
        self.preview_text.configure(state="normal")
        self.preview_text.delete("1.0", "end")
        if it:
            self.preview_text.insert("1.0", it.get("text", ""))
        self.preview_text.configure(state="disabled")

    def copy_selected(self):
        it = self.current_item()
        if not it:
            return
        if set_clipboard_text(it.get("text", "")):
            self.last_text = it.get("text", "")
            self.set_status("已写回剪贴板", "ok")
        else:
            messagebox.showerror("错误", "写入剪贴板失败")

    def delete_selected(self):
        it = self.current_item()
        if not it:
            return
        self.items = [x for x in self.items if x is not it]
        self.save()
        self.refresh_list()

    def clear_all(self):
        if not self.items:
            return
        if messagebox.askyesno("确认", "确定清空全部 %d 条剪贴板记录？" % len(self.items)):
            self.items = []
            self.save()
            self.refresh_list()
            self.preview_text.configure(state="normal")
            self.preview_text.delete("1.0", "end")
            self.preview_text.configure(state="disabled")

    def export(self):
        path = filedialog.asksaveasfilename(
            title="导出剪贴板历史",
            defaultextension=".txt",
            filetypes=[("文本文件", "*.txt"), ("JSON", "*.json")],
            initialfile="剪贴板历史.txt")
        if not path:
            return
        try:
            if path.lower().endswith(".json"):
                config.save_json(os.path.basename(path), self.items)
                import shutil
                shutil.copy(os.path.join(config.data_dir(), os.path.basename(path)), path)
            else:
                with open(path, "w", encoding="utf-8") as f:
                    for it in self.items:
                        f.write("[%s]\n%s\n%s\n" % (it.get("time", ""),
                                                    it.get("text", ""), "-" * 40))
            self.set_status("已导出到 %s" % path, "ok")
        except Exception as exc:
            messagebox.showerror("错误", "导出失败：%s" % exc)

def main():
    standalone(ClipboardHistoryWindow)

if __name__ == "__main__":
    main()
