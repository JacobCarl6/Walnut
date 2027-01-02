# -*- coding: utf-8 -*-
"""设置窗口

目前包含三块内容：
· 外观       —— 深 / 浅色主题
· 历史记录与数据 —— 逐项或一键清空历史使用记录
· 数据目录   —— 打开存放配置与数据的文件夹

作为主界面的附属对话框使用：SettingsDialog(app)。
"""

import tkinter as tk
from tkinter import ttk, messagebox

from core import config
from core import history
from core.launcher import open_in_explorer
from core.theme import BASE_FONT, BOLD_FONT
from core.widgets import center_window, fade_in


class SettingsDialog:
    """主界面的设置对话框"""

    def __init__(self, app):
        self.app = app
        self.root = app.root
        self.theme = app.theme
        self.cfg = app.cfg

        self.top = tk.Toplevel(self.root)
        self.top.title("设置")
        self.top.transient(self.root)
        self.top.geometry("640x620")
        self.top.minsize(580, 480)
        self.top.configure(bg=self.theme.colors["bg"])
        self.top.protocol("WM_DELETE_WINDOW", self.close)

        self.theme_var = tk.StringVar(value=self.theme.name)
        self.note_var = tk.StringVar(value="")
        self.rows = {}

        self._build_header()
        self._build_body()
        self._build_footer()

        center_window(self.top)
        fade_in(self.top)
        self.top.grab_set()
        self.top.focus_set()

    # ---------- 构建界面 ----------

    def _build_header(self):
        head = ttk.Frame(self.top, padding=(18, 14, 18, 10))
        head.pack(fill="x")
        ttk.Label(head, text="⚙  设置", style="Title.TLabel").pack(anchor="w")
        ttk.Label(head, text="外观、历史记录清理与数据目录",
                  style="Muted.TLabel").pack(anchor="w", pady=(2, 0))
        ttk.Separator(self.top, orient="horizontal").pack(fill="x")

    def _build_body(self):
        body = ttk.Frame(self.top, padding=(16, 12))
        body.pack(fill="both", expand=True)

        self._build_appearance(body)
        self._build_history(body)
        self._build_data_dir(body)

    def _build_appearance(self, parent):
        box = ttk.LabelFrame(parent, text="外观", padding=12)
        box.pack(fill="x", pady=(0, 12))
        inner = ttk.Frame(box, style="Panel.TFrame")
        inner.pack(fill="x")
        ttk.Label(inner, text="主题：", style="Panel.TLabel").pack(side="left")
        for name, label in (("dark", "🌙 深色"), ("light", "☀️ 浅色")):
            ttk.Radiobutton(inner, text=label, value=name, variable=self.theme_var,
                            style="Panel.TRadiobutton",
                            command=self._apply_theme).pack(side="left", padx=(8, 0))
        ttk.Label(box, text="切换后立即生效，并记住你的选择。",
                  style="Panel.Muted.TLabel").pack(anchor="w", pady=(6, 0))

    def _build_history(self, parent):
        box = ttk.LabelFrame(parent, text="历史记录与数据", padding=12)
        box.pack(fill="both", expand=True)

        head = ttk.Frame(box, style="Panel.TFrame")
        head.pack(fill="x")
        ttk.Label(head, text="清空历史使用记录", style="Panel.TLabel",
                  font=BOLD_FONT).pack(side="left")
        self.clear_all_btn = ttk.Button(head, text="🗑  全部清空", style="Danger.TButton",
                                        command=self.clear_all)
        self.clear_all_btn.pack(side="right")

        ttk.Label(box, text="各项数据都保存在本机数据目录，清空后不可恢复。",
                  style="Panel.Muted.TLabel").pack(anchor="w", pady=(2, 8))

        for item in history.HISTORY_ITEMS:
            self._build_row(box, item)

        ttk.Label(box, textvariable=self.note_var, style="Panel.Muted.TLabel",
                  wraplength=560, justify="left").pack(anchor="w", pady=(10, 0))
        self._refresh_rows()

    def _build_row(self, parent, item):
        row = ttk.Frame(parent, style="Panel.TFrame")
        row.pack(fill="x", pady=3)
        row.columnconfigure(1, weight=1)

        ttk.Label(row, text=item["icon"], font=(BASE_FONT[0], 16),
                  style="Panel.TLabel").grid(row=0, column=0, rowspan=2, padx=(0, 10))

        ttk.Label(row, text=item["name"], style="Panel.TLabel",
                  font=BOLD_FONT).grid(row=0, column=1, sticky="w")
        ttk.Label(row, text=item["desc"], style="Panel.Muted.TLabel",
                  wraplength=380, justify="left").grid(row=1, column=1, sticky="w")

        count = ttk.Label(row, text="", style="Panel.Muted.TLabel", width=16, anchor="e")
        count.grid(row=0, column=2, rowspan=2, padx=(8, 10))
        btn = ttk.Button(row, text="清空", width=8,
                         command=lambda it=item: self.clear_one(it))
        btn.grid(row=0, column=3, rowspan=2)
        self.rows[item["key"]] = (count, btn)

    def _build_data_dir(self, parent):
        box = ttk.LabelFrame(parent, text="数据目录", padding=12)
        box.pack(fill="x", pady=(12, 0))
        inner = ttk.Frame(box, style="Panel.TFrame")
        inner.pack(fill="x")
        ttk.Label(inner, text=config.app_dir(), style="Panel.Muted.TLabel",
                  wraplength=440, justify="left").pack(side="left", fill="x", expand=True)
        ttk.Button(inner, text="📁 打开", command=lambda: open_in_explorer(
            config.app_dir())).pack(side="right")

    def _build_footer(self):
        bar = ttk.Frame(self.top, padding=(16, 10))
        bar.pack(fill="x", side="bottom")
        ttk.Separator(bar, orient="horizontal").pack(fill="x", pady=(0, 8))
        ttk.Button(bar, text="关闭", style="Accent.TButton",
                   command=self.close).pack(side="right")

    # ---------- 行为 ----------

    def _apply_theme(self):
        name = self.theme_var.get()
        if name == self.theme.name:
            return
        self.app.toggle_theme()
        self.top.configure(bg=self.theme.colors["bg"])
        self.theme_var.set(self.theme.name)

    def _refresh_rows(self):
        for item in history.HISTORY_ITEMS:
            pair = self.rows.get(item["key"])
            if not pair:
                continue
            count_label, btn = pair
            empty = history.is_empty(item, self.cfg)
            count_label.configure(text=history.describe(item, self.cfg),
                                  style="Panel.Muted.TLabel")
            btn.configure(state="disabled" if empty else "normal")
        has = bool(history.keys_with_data(self.cfg))
        self.clear_all_btn.configure(state="normal" if has else "disabled")

    def _running_conflict(self, items):
        """被清空项对应的工具是否正在运行（需要重启工具才生效）"""
        names = []
        try:
            from core import app_session
        except Exception:
            return names
        for item in items:
            tid = item.get("tool")
            if not tid:
                continue
            try:
                if app_session.is_running(app_session.tool_sid(tid)):
                    names.append(item["name"])
            except Exception:
                continue
        return names

    def clear_one(self, item):
        if history.is_empty(item, self.cfg):
            messagebox.showinfo("提示", "「%s」当前没有数据。" % item["name"],
                                parent=self.top)
            return
        ok = messagebox.askyesno(
            "确认清空",
            "确定清空「%s」吗？\n\n当前：%s\n\n该操作不可撤销。"
            % (item["name"], history.describe(item, self.cfg)),
            parent=self.top)
        if not ok:
            return
        self._do_clear([item])

    def clear_all(self):
        keys = history.keys_with_data(self.cfg)
        if not keys:
            messagebox.showinfo("提示", "当前没有可清空的历史记录。", parent=self.top)
            return
        items = [i for i in history.HISTORY_ITEMS if i["key"] in keys]
        listing = "\n".join("· %s（%s）" % (i["name"], history.describe(i, self.cfg))
                            for i in items)
        ok = messagebox.askyesno(
            "确认清空全部历史记录",
            "将清空以下 %d 项：\n\n%s\n\n该操作不可撤销，确定继续吗？"
            % (len(items), listing), parent=self.top)
        if not ok:
            return
        self._do_clear(items)

    def _do_clear(self, items):
        keys = [i["key"] for i in items]
        results = history.clear(keys, self.cfg)
        failed = [r for r in results if not r[1]]

        refresh = getattr(self.app, "refresh_history", None)
        if callable(refresh):
            try:
                refresh()
            except Exception:
                pass
        self._refresh_rows()

        if failed:
            self.note_var.set("部分项目未能清空：" +
                              "、".join("%s（%s）" % (r[0], r[2]) for r in failed))
            return

        conflict = self._running_conflict(items)
        text = "已清空 %d 项历史记录。" % len(items)
        if conflict:
            text += "「%s」正在运行，请关闭后重新打开才会生效。" % "、".join(conflict)
        self.note_var.set(text)

    def close(self):
        try:
            self.top.grab_release()
        except Exception:
            pass
        self.top.destroy()
