# -*- coding: utf-8 -*-
"""快捷启动器

统一管理常用应用 / 文件夹 / 网址 / 命令，双击一键启动。
数据保存在项目根目录 .data\\data\\quick_launch.json
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import subprocess
import tkinter as tk
import webbrowser
from tkinter import ttk, messagebox, filedialog

from core import config
from core.widgets import BaseToolWindow, make_tree, standalone

DATA_FILE = "quick_launch.json"
TYPES = ["自动识别", "应用", "文件", "文件夹", "网址", "命令"]

def detect_type(target):
    t = (target or "").strip()
    low = t.lower()
    if low.startswith(("http://", "https://", "ftp://", "www.")):
        return "网址"
    if low.startswith("shell:"):
        return "文件夹"
    if os.path.isdir(t):
        return "文件夹"
    if os.path.isfile(t):
        return "应用" if low.endswith((".exe", ".lnk", ".bat", ".cmd", ".msc")) else "文件"
    return "命令"

def launch(item):
    target = (item.get("target") or "").strip()
    if not target:
        return False, "目标为空"
    typ = item.get("type", "自动识别")
    if typ == "自动识别":
        typ = detect_type(target)
    args = (item.get("args") or "").strip()
    try:
        if typ == "网址":
            webbrowser.open(target if "://" in target else "http://" + target)
        elif typ == "文件夹":
            os.startfile(target)
        elif typ in ("应用", "文件"):
            if args:
                subprocess.Popen([target] + args.split(), shell=False)
            else:
                os.startfile(target)
        else:
            subprocess.Popen(target, shell=True)
        return True, ""
    except Exception as exc:
        return False, str(exc)

class QuickLaunchWindow(BaseToolWindow):
    TOOL_ID = "quick_launch"
    TITLE = "快捷启动器"
    SUBTITLE = "应用 / 文件夹 / 网址 / 命令，一个入口全部搞定"
    GEOMETRY = "980x620"
    MINSIZE = (780, 480)

    def build(self):
        self.items = config.load_json(DATA_FILE, self._defaults())
        self.filter_var = tk.StringVar()

        bar = ttk.Frame(self.body)
        bar.pack(fill="x", pady=(0, 8))
        ttk.Label(bar, text="搜索：").pack(side="left")
        ent = ttk.Entry(bar, textvariable=self.filter_var, width=24)
        ent.pack(side="left", padx=(0, 10))
        ent.bind("<KeyRelease>", lambda e: self.refresh())
        for text, cmd, style in [
            ("➕ 添加", self.add_item, "Accent.TButton"),
            ("✏️ 编辑", self.edit_item, "TButton"),
            ("🗑 删除", self.delete_item, "TButton"),
            ("↑ 上移", lambda: self.move(-1), "TButton"),
            ("↓ 下移", lambda: self.move(1), "TButton"),
        ]:
            ttk.Button(bar, text=text, style=style, command=cmd).pack(side="left", padx=2)

        cols = ("name", "group", "type", "target", "note")
        heads = ("名称", "分组", "类型", "目标", "备注")
        widths = (140, 90, 80, 320, 140)
        frame, self.tree = make_tree(self.body, cols, heads, widths)
        frame.pack(fill="both", expand=True)
        self.tree.bind("<Double-1>", lambda e: self.run_selected())
        self.tree.bind("<Return>", lambda e: self.run_selected())

        bottom = ttk.Frame(self.body)
        bottom.pack(fill="x", pady=(8, 0))
        ttk.Button(bottom, text="▶ 启动选中", style="Accent.TButton",
                   command=self.run_selected).pack(side="right", padx=(6, 0))
        ttk.Button(bottom, text="📂 打开所在位置",
                   command=self.open_location).pack(side="right")
        ttk.Label(bottom, text="提示：双击条目直接启动",
                  style="Muted.TLabel").pack(side="left")

        self.refresh()
        self.set_status("共 %d 个启动项" % len(self.items))

    @staticmethod
    def _defaults():
        return [
            {"name": "此电脑", "group": "系统", "type": "文件夹",
             "target": "shell:MyComputerFolder", "args": "", "note": ""},
            {"name": "控制面板", "group": "系统", "type": "命令",
             "target": "control.exe", "args": "", "note": ""},
            {"name": "任务管理器", "group": "系统", "type": "应用",
             "target": "taskmgr.exe", "args": "", "note": ""},
        ]

    def save(self):
        config.save_json(DATA_FILE, self.items)

    def selected(self):
        sel = self.tree.selection()
        if not sel:
            return None
        idx = self.tree.index(sel[0])
        visible = self.visible()
        return visible[idx] if idx < len(visible) else None

    def visible(self):
        kw = self.filter_var.get().strip().lower()
        if not kw:
            return self.items
        return [it for it in self.items
                if kw in (it.get("name", "") + it.get("target", "") +
                          it.get("group", "") + it.get("note", "")).lower()]

    def refresh(self):
        self.tree.delete(*self.tree.get_children())
        for it in self.visible():
            self.tree.insert("", "end", values=(
                it.get("name", ""), it.get("group", ""), it.get("type", ""),
                it.get("target", ""), it.get("note", "")))

    def add_item(self):
        self._dialog(None)

    def edit_item(self):
        it = self.selected()
        if not it:
            messagebox.showinfo("提示", "请先选中一个条目")
            return
        self._dialog(it)

    def delete_item(self):
        it = self.selected()
        if not it:
            return
        if messagebox.askyesno("确认", "删除「%s」？" % it.get("name", "")):
            self.items.remove(it)
            self.save()
            self.refresh()

    def move(self, delta):
        it = self.selected()
        if not it:
            return
        i = self.items.index(it)
        j = i + delta
        if j < 0 or j >= len(self.items):
            return
        self.items[i], self.items[j] = self.items[j], self.items[i]
        self.save()
        self.refresh()
        self._select_index(j)

    def _select_index(self, idx):
        children = self.tree.get_children()
        if 0 <= idx < len(children):
            self.tree.selection_set(children[idx])
            self.tree.focus(children[idx])

    def run_selected(self):
        it = self.selected()
        if not it:
            return
        ok, err = launch(it)
        if ok:
            self.set_status("已启动：%s" % it.get("name", ""), "ok")
        else:
            messagebox.showerror("启动失败", "%s\n%s" % (it.get("target", ""), err))

    def open_location(self):
        it = self.selected()
        if not it:
            return
        from core.launcher import open_in_explorer
        target = it.get("target", "")
        if os.path.exists(target):
            open_in_explorer(target)
        else:
            messagebox.showinfo("提示", "该目标不是本地路径")

    def _dialog(self, item):
        is_new = item is None
        item = dict(item) if item else {"name": "", "group": "常用", "type": "自动识别",
                                        "target": "", "args": "", "note": ""}
        dlg = tk.Toplevel(self.root)
        dlg.title("新增启动项" if is_new else "编辑启动项")
        dlg.geometry("520x400")
        dlg.transient(self.root)
        dlg.grab_set()
        dlg.configure(bg=self.theme.colors["bg"])

        f = ttk.Frame(dlg, padding=18)
        f.pack(fill="both", expand=True)

        name_v = tk.StringVar(value=item["name"])
        target_v = tk.StringVar(value=item["target"])
        args_v = tk.StringVar(value=item.get("args", ""))
        group_v = tk.StringVar(value=item.get("group", "常用"))
        type_v = tk.StringVar(value=item.get("type", "自动识别"))
        note_v = tk.StringVar(value=item.get("note", ""))

        rows = [("名称 *", name_v), ("目标 *", target_v), ("参数", args_v),
                ("分组", group_v), ("备注", note_v)]
        for label, var in rows:
            row = ttk.Frame(f)
            row.pack(fill="x", pady=4)
            ttk.Label(row, text=label, width=8).pack(side="left")
            ttk.Entry(row, textvariable=var).pack(side="left", fill="x", expand=True)
        tbtn_row = ttk.Frame(f)
        tbtn_row.pack(fill="x", pady=4)
        ttk.Label(tbtn_row, text="", width=8).pack(side="left")
        ttk.Button(tbtn_row, text="浏览文件…",
                   command=lambda: self._pick(target_v, "file")).pack(side="left", padx=(0, 6))
        ttk.Button(tbtn_row, text="浏览文件夹…",
                   command=lambda: self._pick(target_v, "dir")).pack(side="left")

        row = ttk.Frame(f)
        row.pack(fill="x", pady=4)
        ttk.Label(row, text="类型", width=8).pack(side="left")
        cb = ttk.Combobox(row, textvariable=type_v, values=TYPES, state="readonly", width=12)
        cb.pack(side="left")
        ttk.Label(row, text="  默认自动识别即可", style="Muted.TLabel").pack(side="left")

        result = {}

        def ok():
            name = name_v.get().strip()
            target = target_v.get().strip()
            if not name or not target:
                messagebox.showwarning("提示", "名称和目标不能为空")
                return
            result["item"] = {"name": name, "target": target,
                              "args": args_v.get().strip(),
                              "group": group_v.get().strip() or "常用",
                              "type": type_v.get(), "note": note_v.get().strip()}
            dlg.destroy()

        btns = ttk.Frame(f)
        btns.pack(fill="x", pady=(14, 0))
        ttk.Button(btns, text="取消", command=dlg.destroy).pack(side="right", padx=(6, 0))
        ttk.Button(btns, text="保存", style="Accent.TButton", command=ok).pack(side="right")

        self.root.wait_window(dlg)
        if "item" in result:
            if is_new:
                self.items.append(result["item"])
            else:
                old = self.selected()
                if old in self.items:
                    self.items[self.items.index(old)] = result["item"]
                else:
                    self.items.append(result["item"])
            self.save()
            self.refresh()
            self.set_status("已保存", "ok")

    @staticmethod
    def _pick(var, mode):
        p = filedialog.askdirectory() if mode == "dir" else filedialog.askopenfilename()
        if p:
            var.set(p)

def main():
    standalone(QuickLaunchWindow)

if __name__ == "__main__":
    main()
