import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import tkinter as tk
from tkinter import ttk, messagebox

from core import app_session, logs, mem, paths
from core import config
from core.launcher import (launch_script, launch_tool as spawn_tool, terminate,
                           open_in_explorer, python_executable, is_frozen)
from core.theme import (ThemeManager, BASE_FONT, BOLD_FONT, TITLE_FONT,
                        SMALL_FONT, ICON_FONT)
from core.widgets import ScrollableFrame, center_window, fade_in
from tools.registry import TOOLS, CATEGORIES, script_path, counts_by_category

APP_TITLE = "Win 便利工具合集"

class ToolCard(ttk.Frame):
    """一张工具卡片：图标 / 名称 / 描述 / 分类 / 启动按钮 / 收藏"""

    def __init__(self, master, tool, app):
        super().__init__(master, style="Card.TFrame", padding=(14, 12))
        self.tool = tool
        self.app = app
        self.columnconfigure(0, weight=1)

        top = ttk.Frame(self)
        top.grid(row=0, column=0, sticky="ew")
        ttk.Label(top, text=tool["icon"], font=ICON_FONT).pack(side="left")
        self.star = ttk.Label(top, text="", font=(BASE_FONT[0], 14), cursor="hand2")
        self.star.pack(side="right")
        self.star.bind("<Button-1>", self.toggle_fav)

        ttk.Label(self, text=tool["name"], font=BOLD_FONT).grid(
            row=1, column=0, sticky="w", pady=(6, 2))
        ttk.Label(self, text=tool["desc"], style="Panel.Muted.TLabel",
                  wraplength=222, justify="left").grid(row=2, column=0, sticky="w")

        bottom = ttk.Frame(self)
        bottom.grid(row=3, column=0, sticky="ew", pady=(10, 0))
        bottom.columnconfigure(0, weight=1)
        ttk.Label(bottom, text=tool["category"], style="Tag.TLabel").pack(side="left")
        self.launch_btn = ttk.Button(bottom, text="▶ 启动", style="Accent.TButton",
                                     width=8, command=self.launch)
        self.launch_btn.pack(side="right")

        self.update_fav()
        self.update_state(False)
        self._bind_launch(self)

    def _bind_launch(self, widget):
        for child in widget.winfo_children():
            if isinstance(child, ttk.Button) or child is self.star:
                continue
            child.bind("<Button-1>", lambda e: self.launch())
            self._bind_launch(child)

    def toggle_fav(self, _e=None):
        self.app.toggle_favorite(self.tool["id"])
        self.update_fav()
        return "break"

    def update_fav(self):
        fav = self.tool["id"] in self.app.cfg.get("favorites", [])
        self.star.configure(text="★" if fav else "☆",
                            foreground=self.app.theme.colors["accent"] if fav
                            else self.app.theme.colors["fg_muted"])

    def launch(self, _e=None):
        self.app.launch_tool(self.tool)

    def update_state(self, running):
        self.configure(style="Card.Active.TFrame" if running else "Card.TFrame")
        if running:
            self.launch_btn.configure(text="■ 结束", command=self.stop)
        else:
            self.launch_btn.configure(text="▶ 启动", command=self.launch)

    def stop(self):
        self.app.stop_tool(self.tool["id"])

class LauncherApp:
    def __init__(self, session=None):
        self.root = tk.Tk()
        logs.install_tk(self.root, "wintools")
        self.cfg = config.load_config()
        self.theme = ThemeManager(self.root, self.cfg.get("theme", "dark"))
        self.root.title(APP_TITLE)
        w = int(self.cfg.get("window", {}).get("width", 1080))
        h = int(self.cfg.get("window", {}).get("height", 720))
        self.root.geometry("%dx%d" % (w, h))
        self.root.minsize(920, 600)
        self.root.protocol("WM_DELETE_WINDOW", self.on_close)

        self.category = "全部"
        self.search_var = tk.StringVar()
        self.status_var = tk.StringVar()
        self._session = session
        self.running = {}       # tid -> bool（会话互斥体探测结果）
        self._procs = {}        # tid -> Popen（仅用于回收子进程句柄）
        self._launching = {}    # tid -> 启动时刻（等待工具创建会话的宽限期）
        self.cards = {}
        self._settings = None
        self._tip_job = None
        self._search_job = None
        self._layout_key = None

        self._build_header()
        middle = ttk.Frame(self.root)
        middle.pack(fill="both", expand=True)
        self._build_sidebar(middle)
        self._build_cards(middle)
        self._build_statusbar()

        center_window(self.root)
        fade_in(self.root)
        mem.attach_tk(self.root, 1500)
        if self._session is not None:
            self._session.set_callback(self._on_session_event)
            self._session.attach_tk(self.root)
        self.root.bind("<F5>", lambda e: self.refresh_cards())
        self.root.bind("<Control-f>", lambda e: self.search_entry.focus_set())
        self._poll()

    def _build_header(self):
        head = ttk.Frame(self.root, padding=(18, 14))
        head.pack(fill="x")
        left = ttk.Frame(head)
        left.pack(side="left", fill="x", expand=True)
        ttk.Label(left, text=APP_TITLE, style="Title.TLabel").pack(anchor="w")
        ttk.Label(left, text="%d 个小工具 · 点击卡片即用 · 每个工具也可单独运行"
                  % len(TOOLS), style="Muted.TLabel").pack(anchor="w", pady=(2, 0))

        right = ttk.Frame(head)
        right.pack(side="right")
        self.search_var.trace_add("write", lambda *_a: self._schedule_search())
        self.search_entry = ttk.Entry(right, textvariable=self.search_var, width=22)
        self.search_entry.pack(side="left", padx=(0, 8))
        self.theme_btn = ttk.Button(right, text="", style="Toolbar.TButton",
                                    command=self.toggle_theme)
        self.theme_btn.pack(side="left", padx=(0, 6))
        ttk.Button(right, text="⚙", style="Toolbar.TButton",
                   command=self.show_menu).pack(side="left")
        self._sync_theme_btn()
        ttk.Separator(self.root, orient="horizontal").pack(fill="x")

    def _sync_theme_btn(self):
        self.theme_btn.configure(text="☀️ 浅色" if self.theme.name == "dark" else "🌙 深色")

    def toggle_theme(self):
        self.theme.toggle()
        self._sync_theme_btn()
        self.cfg["theme"] = self.theme.name
        config.save_config(self.cfg)
        self.refresh_cards()

    def _build_sidebar(self, parent):
        side = ttk.Frame(parent, padding=(14, 12), width=196)
        side.pack(side="left", fill="y")
        side.pack_propagate(False)
        ttk.Label(side, text="分类", style="Header.TLabel").pack(anchor="w")
        self.cat_buttons = {}
        for cat in CATEGORIES:
            btn = ttk.Button(side, text="", command=lambda c=cat: self.set_category(c))
            btn.pack(fill="x", pady=2)
            self.cat_buttons[cat] = btn
        self._sync_sidebar_counts()

        ttk.Separator(side, orient="horizontal").pack(fill="x", pady=12)
        ttk.Label(side, text="最近使用", style="Header.TLabel").pack(anchor="w")
        self.recent_frame = ttk.Frame(side)
        self.recent_frame.pack(fill="x", pady=(4, 0))
        self.refresh_recent()

        ttk.Label(side, text="", style="Muted.TLabel").pack(side="bottom")
        self._sync_category()

    def _sync_sidebar_counts(self):
        counts = counts_by_category()
        for cat, btn in self.cat_buttons.items():
            n = len(self.cfg.get("favorites", [])) if cat.startswith("★") \
                else (len(TOOLS) if cat == "全部" else counts.get(cat, 0))
            btn.configure(text="%s   %d" % (cat, n))

    def refresh_recent(self):
        for w in self.recent_frame.winfo_children():
            w.destroy()
        recent = [r for r in self.cfg.get("recent", [])][:5]
        if not recent:
            ttk.Label(self.recent_frame, text="暂无", style="Muted.TLabel").pack(anchor="w")
            return
        for tid in recent:
            tool = next((t for t in TOOLS if t["id"] == tid), None)
            if not tool:
                continue
            b = ttk.Button(self.recent_frame, text="%s %s" % (tool["icon"], tool["name"]),
                           style="Ghost.TButton", command=lambda t=tool: self.launch_tool(t))
            b.pack(fill="x", pady=1)

    def set_category(self, cat):
        self.category = cat
        self._sync_category()
        self.refresh_cards()

    def _sync_category(self):
        for cat, btn in self.cat_buttons.items():
            btn.configure(style="Toolbar.Selected.TButton" if cat == self.category
                          else "Toolbar.TButton")

    def _build_cards(self, parent):
        wrap = ttk.Frame(parent, padding=(8, 12, 16, 12))
        wrap.pack(side="left", fill="both", expand=True)
        self.scroll = ScrollableFrame(wrap, theme=self.theme)
        self.scroll.pack(fill="both", expand=True)
        self.grid_frame = ttk.Frame(self.scroll.body)
        self.grid_frame.pack(fill="both", expand=True)
        self.grid_frame.bind("<Configure>", self._relayout)
        self.refresh_cards()

    def _relayout(self, _e=None):
        width = self.grid_frame.winfo_width() or 800
        cols = max(1, width // 258)
        # 列数没变时无需重新排列（grid 会自适应列宽），避免窗口缩放时反复抖动
        key = (cols, len(self.visible_cards))
        if self._layout_key == key:
            return
        self._layout_key = key
        for card in self.visible_cards:
            card.grid_forget()
        for i, card in enumerate(self.visible_cards):
            card.grid(row=i // cols, column=i % cols, padx=7, pady=7, sticky="nsew")
        for c in range(cols):
            self.grid_frame.columnconfigure(c, weight=1, minsize=244)

    def _schedule_search(self):
        """搜索框输入防抖：停顿 120ms 后再重建卡片，避免每次按键都整页刷新。"""
        if self._search_job is not None:
            try:
                self.root.after_cancel(self._search_job)
            except Exception:
                pass
        self._search_job = self.root.after(120, self._do_search)

    def _do_search(self):
        self._search_job = None
        self.refresh_cards()

    def visible_tools(self):
        kw = self.search_var.get().strip().lower()
        favs = self.cfg.get("favorites", [])
        out = []
        for t in TOOLS:
            if self.category.startswith("★"):
                if t["id"] not in favs:
                    continue
            elif self.category != "全部" and t["category"] != self.category:
                continue
            if kw:
                hay = (t["name"] + t["desc"] + t.get("keywords", "")).lower()
                if kw not in hay:
                    continue
            out.append(t)
        return out

    def refresh_cards(self):
        for w in self.grid_frame.winfo_children():
            w.destroy()
        self.visible_cards = []
        self.cards = {}
        self._layout_key = None
        for tool in self.visible_tools():
            card = ToolCard(self.grid_frame, tool, self)
            self.visible_cards.append(card)
            self.cards[tool["id"]] = card
        for tid, card in self.cards.items():
            running = self._tool_running(tid)
            self.running[tid] = running
            card.update_state(running)
        self._relayout()
        self.update_status()

    @staticmethod
    def _tool_running(tid):
        return app_session.is_running(app_session.tool_sid(tid))

    def update_status(self):
        n_run = sum(1 for t in TOOLS if self._tool_running(t["id"]))
        self.status_var.set("共 %d 个工具 · 运行中 %d · Python %s"
                            % (len(TOOLS), n_run,
                               ".".join(str(x) for x in sys.version_info[:3])))

    def _build_statusbar(self):
        bar = ttk.Frame(self.root, padding=(18, 6))
        bar.pack(fill="x", side="bottom")
        ttk.Separator(bar, orient="horizontal").pack(fill="x", pady=(0, 6))
        ttk.Label(bar, textvariable=self.status_var, style="Muted.TLabel").pack(side="left")
        ttk.Button(bar, text="📁 数据目录", style="Ghost.TButton",
                   command=lambda: open_in_explorer(config.app_dir())).pack(side="right")
        ttk.Button(bar, text="📁 程序目录", style="Ghost.TButton",
                   command=lambda: open_in_explorer(paths.exe_dir())
                   ).pack(side="right", padx=(0, 6))

    def launch_tool(self, tool):
        tid = tool["id"]
        sid = app_session.tool_sid(tid)
        if app_session.is_running(sid):
            if app_session.request_show(sid):
                self.set_tip("「%s」已在运行，已唤回窗口" % tool["name"])
            else:
                self.set_tip("「%s」已在运行" % tool["name"])
            return
        path = script_path(tool)
        if not is_frozen() and not os.path.exists(path):
            messagebox.showerror("错误", "找不到工具脚本：\n%s" % path)
            return
        root_dir = paths.exe_dir()
        proc = spawn_tool(path, tool_id=tid, console=False, cwd=root_dir)
        if proc is None:
            messagebox.showerror("启动失败", "无法启动：\n%s" % path)
            return
        self._procs[tid] = proc
        self._launching[tid] = time.time()
        self.cfg["recent"] = [tid] + [r for r in self.cfg.get("recent", []) if r != tid]
        config.save_config(self.cfg)
        self.refresh_recent()
        if tid in self.cards:
            self.cards[tid].update_state(True)
        self.running[tid] = True
        self.update_status()
        self.set_tip("已启动：%s" % tool["name"])

    def stop_tool(self, tid):
        sid = app_session.tool_sid(tid)
        self._launching.pop(tid, None)
        ok = app_session.request_close(sid)
        proc = self._procs.pop(tid, None)
        if not ok:
            # 没有可用的会话宿主（例如旧版本或异常退出前），回退到直接结束进程
            if proc is not None and proc.poll() is None:
                terminate(proc)
                msg = "已结束进程：%s" % tid
            else:
                msg = "该工具未在运行"
        else:
            tool = next((t for t in TOOLS if t["id"] == tid), None)
            msg = "已请求关闭：%s" % (tool["name"] if tool else tid)
        if tid in self.cards:
            self.cards[tid].update_state(self._tool_running(tid))
        self.update_status()
        self.set_tip(msg)

    def _poll(self):
        changed = False
        now = time.time()
        for tid, proc in list(self._procs.items()):
            if proc.poll() is not None:
                self._procs.pop(tid, None)
        for tool in TOOLS:
            tid = tool["id"]
            running = self._tool_running(tid)
            if running:
                self._launching.pop(tid, None)
            elif tid in self._launching:
                # 工具进程已拉起但会话尚未创建：在宽限期内保持「运行中」状态，避免界面闪烁
                proc = self._procs.get(tid)
                if proc is not None and proc.poll() is None and now - self._launching[tid] < 12:
                    continue
                self._launching.pop(tid, None)
            if self.running.get(tid) != running:
                self.running[tid] = running
                changed = True
                card = self.cards.get(tid)
                if card is not None:
                    card.update_state(running)
        if changed:
            self.update_status()
        # 最小化时降频轮询，减少无谓唤醒
        try:
            delay = 1800 if self.root.state() == "iconic" else 700
        except Exception:
            delay = 700
        self.root.after(delay, self._poll)

    def _on_session_event(self, kind, data):
        if kind == "show":
            app_session.bring_tk_window(self.root)
        elif kind == "close":
            self.on_close()

    def toggle_favorite(self, tid):
        favs = self.cfg.get("favorites", [])
        if tid in favs:
            favs.remove(tid)
        else:
            favs.append(tid)
        self.cfg["favorites"] = favs
        config.save_config(self.cfg)
        self._sync_sidebar_counts()
        if self.category.startswith("★"):
            self.refresh_cards()
        else:
            for cid, card in self.cards.items():
                card.update_fav()

    def set_tip(self, text):
        self.status_var.set(text)
        if self._tip_job is not None:
            try:
                self.root.after_cancel(self._tip_job)
            except Exception:
                pass
        self._tip_job = self.root.after(4000, self._tip_expired)

    def _tip_expired(self):
        self._tip_job = None
        self.update_status()

    def show_menu(self):
        menu = tk.Menu(self.root, tearoff=0)
        self.theme.register(menu, "menu")
        menu.add_command(label="⚙ 设置…", command=self.open_settings)
        menu.add_separator()
        menu.add_command(label="刷新列表 (F5)", command=self.refresh_cards)
        menu.add_command(label="结束全部运行中的工具", command=self.stop_all)
        menu.add_separator()
        menu.add_command(label="打开数据目录",
                         command=lambda: open_in_explorer(config.app_dir()))
        menu.add_command(label="打开程序目录",
                         command=lambda: open_in_explorer(paths.exe_dir()))
        menu.add_command(label="搜索框聚焦 (Ctrl+F)",
                         command=lambda: self.search_entry.focus_set())
        menu.add_separator()
        menu.add_command(label="关于", command=self.show_about)
        x = self.root.winfo_pointerx()
        y = self.root.winfo_pointery()
        menu.tk_popup(x, y)

    def stop_all(self):
        n = 0
        for tool in TOOLS:
            sid = app_session.tool_sid(tool["id"])
            if app_session.is_running(sid) and app_session.request_close(sid):
                n += 1
        self.set_tip("已请求关闭 %d 个运行中的工具" % n)

    def open_settings(self):
        """打开设置窗口（历史记录清空 / 外观 / 数据目录）"""
        if self._settings is not None:
            try:
                if self._settings.top.winfo_exists():
                    self._settings.top.lift()
                    self._settings.top.focus_set()
                    return
            except Exception:
                pass
        from core.settings import SettingsDialog  # 延迟导入：启动时不需要设置对话框
        self._settings = SettingsDialog(self)

    def refresh_history(self):
        """历史记录被清空后，同步主界面的最近使用 / 收藏 / 分类计数"""
        self.refresh_recent()
        self._sync_sidebar_counts()
        self.refresh_cards()

    def show_about(self):
        from core import __version__ as core_version
        messagebox.showinfo(
            "关于 %s" % APP_TITLE,
            "%s · 核桃 v%s\n\n"
            "插件式架构，共 %d 个工具：\n"
            "· 主界面只负责展示与唤起，工具以子进程独立运行\n"
            "· 每个 tools/*.py 都可以单独 python 运行\n\n"
            "解释器：%s\n"
            "数据目录：%s"
            % (APP_TITLE, core_version, len(TOOLS), python_executable(), config.app_dir()))

    def on_close(self):
        try:
            self.cfg["window"] = {"width": self.root.winfo_width(),
                                  "height": self.root.winfo_height()}
            config.save_config(self.cfg)
        except Exception:
            pass
        self.root.destroy()

def module_for(tool):
    """由脚本路径推导模块名：tools/xxx.py -> tools.xxx"""
    rel = tool["script"].replace("\\", "/")
    if rel.endswith(".py"):
        rel = rel[:-3]
    return rel.replace("/", ".")

def run_tool(tool_id):
    """子进程模式：直接运行某个工具窗口（由 main.py --tool <id> 调用）"""
    from tools.registry import by_id
    tool = by_id(tool_id)
    if not tool:
        print("未知工具：%s" % tool_id)
        return 1
    import importlib
    mod = importlib.import_module(module_for(tool))
    if hasattr(mod, "main"):
        mod.main()
    return 0

def main():
    argv = sys.argv[1:]
    if len(argv) >= 2 and argv[0] == "--tool":
        sys.exit(run_tool(argv[1]))

    session = app_session.AppSession("wintools")
    if not session.acquire():
        return 0
    session.start()
    app = LauncherApp(session)
    try:
        app.root.mainloop()
    finally:
        session.stop()
    return 0

if __name__ == "__main__":
    main()