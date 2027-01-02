# -*- coding: utf-8 -*-
"""进程管理

列出系统进程（tasklist /v），支持按列排序、搜索过滤、结束进程/进程树、
定位程序所在目录、新建任务。
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import ctypes
import csv
import io
import subprocess
import tkinter as tk
from ctypes import wintypes
from tkinter import ttk, messagebox, filedialog

from core.widgets import BaseToolWindow, make_tree, standalone
from core.launcher import open_in_explorer

COLUMNS = ("name", "pid", "mem", "session", "user", "status", "title")
HEADINGS = ("进程名", "PID", "内存", "会话", "用户", "状态", "窗口标题")
WIDTHS = (170, 70, 90, 70, 150, 90, 260)

PROCESS_QUERY_LIMITED_INFORMATION = 0x1000

def _decode(raw):
    for enc in ("utf-8", "gbk", "cp936", "latin-1"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="ignore")

def _mem_to_kb(text):
    t = (text or "").replace(",", "").replace(" ", "").strip()
    t = t.replace("K", "").replace("B", "").strip()
    try:
        return int(float(t))
    except ValueError:
        return 0

def list_processes():
    """返回进程列表 [(name, pid, mem_kb, session, user, status, title)]"""
    try:
        out = subprocess.run(["tasklist", "/v", "/fo", "csv", "/nh"],
                             capture_output=True, timeout=20).stdout
    except Exception:
        return []
    text = _decode(out)
    rows = []
    try:
        reader = csv.reader(io.StringIO(text))
        for row in reader:
            if len(row) < 8:
                continue
            rows.append((row[0].strip(), row[1].strip(), _mem_to_kb(row[4]),
                         row[2].strip(), row[6].strip(), row[5].strip(),
                         row[8].strip() if len(row) > 8 else ""))
    except Exception:
        pass
    return rows

def process_path(pid):
    """通过 Win32 API 取进程完整路径"""
    try:
        k32 = ctypes.windll.kernel32
        k32.OpenProcess.restype = wintypes.HANDLE
        h = k32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, int(pid))
        if not h:
            return None
        try:
            buf = ctypes.create_unicode_buffer(4096)
            size = wintypes.DWORD(4096)
            if k32.QueryFullProcessImageNameW(h, 0, buf, ctypes.byref(size)):
                return buf.value
        finally:
            ctypes.windll.kernel32.CloseHandle(h)
    except Exception:
        pass
    return None

class ProcessManagerWindow(BaseToolWindow):
    TOOL_ID = "process_manager"
    TITLE = "进程管理"
    SUBTITLE = "查看进程占用、结束卡死程序、定位程序位置"
    GEOMETRY = "1080x660"
    MINSIZE = (860, 520)

    def build(self):
        self.procs = []
        self.filter_var = tk.StringVar()
        self.auto_var = tk.BooleanVar(value=False)

        bar = ttk.Frame(self.body)
        bar.pack(fill="x", pady=(0, 8))
        ttk.Button(bar, text="🔄 刷新", command=self.refresh).pack(side="left", padx=2)
        ttk.Button(bar, text="✖ 结束进程", style="Accent.TButton",
                   command=self.kill).pack(side="left", padx=2)
        ttk.Button(bar, text="结束进程树", command=lambda: self.kill(tree=True)).pack(side="left", padx=2)
        ttk.Button(bar, text="📂 打开所在位置", command=self.locate).pack(side="left", padx=2)
        ttk.Button(bar, text="▶ 新建任务…", command=self.new_task).pack(side="left", padx=2)
        ttk.Checkbutton(bar, text="5 秒自动刷新", variable=self.auto_var,
                        command=self.toggle_auto).pack(side="left", padx=(12, 0))

        ttk.Label(bar, text="搜索：", style="Muted.TLabel").pack(side="left", padx=(16, 4))
        ent = ttk.Entry(bar, textvariable=self.filter_var, width=20)
        ent.pack(side="left")
        ent.bind("<KeyRelease>", lambda e: self.refresh())

        cols = COLUMNS
        frame, self.tree = make_tree(self.body, cols, HEADINGS, WIDTHS)
        frame.pack(fill="both", expand=True)
        for col in cols:
            self.tree.heading(col, text=dict(zip(cols, HEADINGS))[col],
                               command=lambda c=col: self.sort_by(c, False))

        self.refresh()

    def refresh(self):
        self.procs = list_processes()
        kw = self.filter_var.get().strip().lower()
        self.tree.delete(*self.tree.get_children())
        total_mem = 0
        for p in self.procs:
            if kw and kw not in (p[0] + " " + p[6] + " " + p[4]).lower():
                continue
            total_mem += p[2]
            self.tree.insert("", "end", values=(
                p[0], p[1], "%s KB" % format(p[2], ","), p[3], p[4], p[5], p[6][:80]))
        self.set_status("进程 %d 个，内存合计约 %.1f GB"
                        % (len(self.tree.get_children()), total_mem / 1024 / 1024))

    def sort_by(self, col, reverse):
        rows = [(self.tree.set(iid, col), iid) for iid in self.tree.get_children("")]

        def key(item):
            s = item[0].replace(",", "").replace(" KB", "").strip()
            try:
                return (0, float(s), "")
            except ValueError:
                return (1, 0.0, item[0].lower())

        rows.sort(key=key, reverse=reverse)
        for idx, (_v, iid) in enumerate(rows):
            self.tree.move(iid, "", idx)
        self.tree.heading(col, command=lambda: self.sort_by(col, not reverse))

    def toggle_auto(self):
        if self.auto_var.get():
            self._auto_tick()

    def _auto_tick(self):
        if not self.auto_var.get():
            return
        self.refresh()
        self.root.after(5000, self._auto_tick)

    def _selected(self):
        sel = self.tree.selection()
        if not sel:
            return []
        out = []
        for iid in sel:
            vals = self.tree.item(iid, "values")
            out.append({"name": vals[0], "pid": vals[1]})
        return out

    def kill(self, tree=False):
        items = self._selected()
        if not items:
            messagebox.showinfo("提示", "请先选中进程")
            return
        names = "、".join("%s(PID %s)" % (i["name"], i["pid"]) for i in items[:6])
        if not messagebox.askyesno("确认结束", "结束以下进程？\n%s" % names):
            return
        ok, fail = 0, []
        for it in items:
            cmd = ["taskkill", "/pid", it["pid"], "/f"]
            if tree:
                cmd.append("/t")
            try:
                r = subprocess.run(cmd, capture_output=True, timeout=10)
                if r.returncode == 0:
                    ok += 1
                else:
                    fail.append(it["name"])
            except Exception:
                fail.append(it["name"])
        self.refresh()
        if fail:
            messagebox.showwarning("结果", "已结束 %d 个，失败：%s" % (ok, "、".join(fail[:5])))
        else:
            self.set_status("已结束 %d 个进程" % ok, "ok")

    def locate(self):
        items = self._selected()
        if not items:
            messagebox.showinfo("提示", "请先选中进程")
            return
        for it in items[:3]:
            path = process_path(it["pid"])
            if path and os.path.exists(path):
                open_in_explorer(path)
            else:
                messagebox.showinfo("提示", "无法获取 %s 的路径（可能需要管理员权限）"
                                    % it["name"])

    def new_task(self):
        path = filedialog.askopenfilename(title="选择要运行的程序")
        if not path:
            return
        try:
            os.startfile(path)
            self.set_status("已启动 %s" % os.path.basename(path), "ok")
        except Exception as exc:
            messagebox.showerror("错误", "启动失败：%s" % exc)

def main():
    standalone(ProcessManagerWindow)

if __name__ == "__main__":
    main()
