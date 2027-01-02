# -*- coding: utf-8 -*-
"""核桃 · 启动中心（Hub）

- 只负责展示与拉起子应用，不导入 PyQt5 等重依赖
- 六个应用各自以子进程运行（统一入口的 --app 模式），互不拖累：
  · 只用启动中心时内存开销很小
  · 关闭启动中心不影响已打开的应用
  · 浏览器崩溃 / 自动运行机的全局钩子都不会影响启动中心
- 数字键 1~6 快速打开对应卡片；运行中的应用可直接在卡片上关闭
"""

import os
import subprocess
import sys
import time

import tkinter as tk
from tkinter import messagebox, ttk

from core import app_session, logs, mem, paths
from core import config as wt_config
from core.launcher import is_frozen
from core.theme import ThemeManager, FONT_FAMILY

APP_TITLE = "核桃"
CREATE_NO_WINDOW = 0x08000000
DEFAULT_TIP = "提示：关闭启动中心不会关闭已打开的应用；重新打开可查看并唤回正在运行的应用"

# 每个应用：id 与 main.py --app 对应；title 与子进程窗口标题对应（用于切换到已有窗口）
APPS = [
    {
        "id": "browser",
        "name": "核桃浏览器",
        "icon": "🌐",
        "title": "核桃浏览器",
        "desc": "多标签浏览器，内置游戏中心、工具、阅读、智能诊断、\n健康生活与外部网站导航",
    },
    {
        "id": "wintools",
        "name": "Win 便利工具合集",
        "icon": "🧰",
        "title": "Win 便利工具合集",
        "desc": "13 个系统小工具：剪贴板历史、批量重命名、重复文件、\n大文件扫描、进程管理、磁盘清理、启动项管理等",
    },
    {
        "id": "shutdown",
        "name": "关机助手",
        "icon": "⏻",
        "title": "关机助手",
        "desc": "倒计时 / 指定时间关机重启，附保持唤醒、立即关闭屏幕\n与系统电源选项",
    },
    {
        "id": "autorunner",
        "name": "自动运行机",
        "icon": "⌨",
        "title": "自动运行机",
        "desc": "全局键鼠录制与高精度回放，支持每日定时自动执行；\n纯 Win32 自绘界面，常驻内存极低",
    },
    {
        "id": "launcher",
        "name": "万能启动器",
        "icon": "⚡",
        "title": "万能启动器",
        "desc": "Alt+Q 随时呼出：模糊搜索应用、13 个内置工具与网页、\n开始菜单程序，还能直接算数与执行命令",
    },
    {
        "id": "textkit",
        "name": "文本工坊",
        "icon": "🧪",
        "title": "文本工坊",
        "desc": "大小写 / 清洗 / Base64 / URL / JSON / 哈希 / 时间戳\n/ 正则测试 / 词频统计，一键从剪贴板进出",
    },
]


def _self_memory_mb():
    """当前进程工作集（MB），失败返回 0。"""
    return mem.working_set_mb()


def _center_window(win):
    """把窗口居中显示（仅依赖 tkinter 本身，避免启动中心加载额外模块）。"""
    win.update_idletasks()
    w, h = win.winfo_width(), win.winfo_height()
    x = (win.winfo_screenwidth() - w) // 2
    y = (win.winfo_screenheight() - h) // 3
    win.geometry("+%d+%d" % (max(x, 0), max(y, 0)))


def _fade_in(root, step=0.08, delay=16):
    try:
        root.attributes("-alpha", 0.0)
    except Exception:
        return

    def _tick(alpha=0.0):
        alpha += step
        if alpha >= 1.0:
            root.attributes("-alpha", 1.0)
            return
        root.attributes("-alpha", alpha)
        root.after(delay, lambda: _tick(alpha))

    root.after(40, _tick)


class HubApp:
    def __init__(self, session=None):
        self.cfg = wt_config.load_config()
        self.root = tk.Tk()
        logs.install_tk(self.root, "hub")
        self.root.title(APP_TITLE)
        w, h = self._saved_size()
        self.root.geometry("%dx%d" % (w, h))
        self.root.minsize(1120, 660)
        self.root.protocol("WM_DELETE_WINDOW", self.on_close)

        self.theme = ThemeManager(self.root, self.cfg.get("theme", "dark"))
        self.session = session
        self.procs = {}       # app_id -> Popen（仅用于回收子进程句柄，不用于判断是否运行）
        self.launching = {}   # app_id -> 启动时刻
        self.cards = {}       # app_id -> {"frame":..., "status":..., "btn":..., "hover": bool}
        self._tick = 0
        self._tip_job = None

        self._build_ui()
        if self.session is not None:
            self.session.set_callback(self._on_session_event)
            self.session.attach_tk(self.root)

        _center_window(self.root)
        _fade_in(self.root)
        mem.attach_tk(self.root, 1500)
        self._bind_shortcuts()
        self.root.after(400, self._poll)

    # ------------------------------------------------------------ 窗口数据
    def _saved_size(self):
        """读取上次关闭时的窗口尺寸（默认 1240x720）。"""
        try:
            win = self.cfg.get("hub_window") or {}
            w = int(win.get("width", 1240))
            h = int(win.get("height", 720))
        except Exception:
            w, h = 1240, 720
        return max(w, 1120), max(h, 660)

    def _bind_shortcuts(self):
        for i, app in enumerate(APPS):
            self.root.bind("<KeyPress-%d>" % (i + 1),
                           lambda _e, a=app: self.launch(a))
        self.root.bind("<F5>", lambda _e: self.refresh_status())

    def refresh_status(self):
        for app in APPS:
            self._refresh_card(app["id"])

    # ------------------------------------------------------------------ UI
    def _build_ui(self):
        self.cards = {}
        self._build_header()
        self._build_cards()
        self._build_footer()
        for app in APPS:
            self._refresh_card(app["id"])

    def _build_header(self):
        c = self.theme.colors
        head = tk.Frame(self.root, bg=c["bg"], padx=30, pady=22)
        head.pack(fill="x")
        left = tk.Frame(head, bg=c["bg"])
        left.pack(side="left", fill="x", expand=True)
        tk.Label(left, text=APP_TITLE, font=(FONT_FAMILY, 22, "bold"),
                 bg=c["bg"], fg=c["fg"]).pack(anchor="w")
        self.theme_btn = ttk.Button(head, text="", style="Toolbar.TButton",
                                    command=self.toggle_theme)
        self.theme_btn.pack(side="right")
        self._sync_theme_btn()

    def _sync_theme_btn(self):
        self.theme_btn.configure(
            text="☀️ 浅色" if self.theme.name == "dark" else "🌙 深色")

    def _build_cards(self):
        c = self.theme.colors
        self.grid = tk.Frame(self.root, bg=c["bg"], padx=22, pady=6)
        self.grid.pack(fill="both", expand=True)
        for r in range(2):
            self.grid.rowconfigure(r, weight=1)
        for col in range(3):
            self.grid.columnconfigure(col, weight=1)
        for i, app in enumerate(APPS):
            r, col = divmod(i, 3)
            self._build_card(app, r, col)

    def _build_card(self, app, row, col):
        c = self.theme.colors
        card = tk.Frame(self.grid, bg=c["card"], highlightthickness=1,
                        highlightbackground=c["border"], highlightcolor=c["border"],
                        padx=18, pady=14, cursor="hand2")
        card.grid(row=row, column=col, sticky="nsew", padx=10, pady=10)

        top = tk.Frame(card, bg=c["card"])
        top.pack(fill="x")
        icon = tk.Label(top, text=app["icon"], font=("Segoe UI Emoji", 28),
                        bg=c["card"], fg=c["accent"])
        icon.pack(side="left")
        status = tk.Label(top, text="○ 未运行", font=(FONT_FAMILY, 9),
                          bg=c["card"], fg=c["fg_muted"])
        status.pack(side="right", anchor="n")

        name = tk.Label(card, text=app["name"], font=(FONT_FAMILY, 15, "bold"),
                        bg=c["card"], fg=c["fg"], anchor="w")
        name.pack(fill="x", pady=(10, 4))
        desc = tk.Label(card, text=app["desc"], font=(FONT_FAMILY, 9),
                        bg=c["card"], fg=c["fg_muted"], justify="left", anchor="w")
        desc.pack(fill="x")

        bottom = tk.Frame(card, bg=c["card"])
        bottom.pack(fill="x", side="bottom", pady=(12, 0))
        btn = ttk.Button(bottom, text="▶ 打开", style="Accent.TButton",
                         command=lambda a=app: self.launch(a))
        btn.pack(side="right")
        close_btn = ttk.Button(bottom, text="■ 关闭", style="Ghost.TButton",
                               command=lambda a=app: self.close_app(a))
        # 初始不显示；应用运行中时由 _sync_close_btn 放到「唤回窗口」左侧

        # 整卡可点：文字/图标点击都视为打开
        for w in (card, top, icon, name, desc, bottom):
            w.bind("<Button-1>", lambda _e, a=app: self.launch(a))
        for w in (card, top, icon, name, desc, bottom, status, btn):
            w.bind("<Enter>", lambda _e, a=app["id"]: self._hover(a, True), add="+")
            w.bind("<Leave>", lambda _e, a=app["id"]: self._hover(a, False), add="+")

        self.cards[app["id"]] = {
            "frame": card, "status": status, "btn": btn,
            "close_btn": close_btn, "close_shown": False, "hover": False,
        }

    def _hover(self, app_id, on):
        card = self.cards.get(app_id)
        if not card or card["hover"] == on:
            return
        card["hover"] = on
        self._paint_card(app_id)

    def _paint_card(self, app_id):
        c = self.theme.colors
        card = self.cards.get(app_id)
        if not card:
            return
        running = app_session.is_running(app_id)
        color = c["accent"] if (running or card["hover"]) else c["border"]
        card["frame"].configure(highlightbackground=color, highlightcolor=color)

    def _build_footer(self):
        c = self.theme.colors
        bar = tk.Frame(self.root, bg=c["bg"], padx=30, pady=12)
        bar.pack(fill="x", side="bottom")
        self.tip_var = tk.StringVar(value=DEFAULT_TIP)
        tk.Label(bar, textvariable=self.tip_var, font=(FONT_FAMILY, 9),
                 bg=c["bg"], fg=c["fg_muted"], anchor="w").pack(side="left")
        self.mem_lbl = tk.Label(bar, text="", font=(FONT_FAMILY, 9),
                                bg=c["bg"], fg=c["fg_muted"])
        self.mem_lbl.pack(side="right")

    def _rebuild_ui(self):
        for child in self.root.winfo_children():
            child.destroy()
        self._build_ui()

    # ------------------------------------------------------------- launch
    def _spawn(self, app_id):
        if is_frozen():
            args = [sys.executable, "--app", app_id]
        else:
            py = sys.executable
            cand = os.path.join(os.path.dirname(py), "pythonw.exe")
            if os.path.exists(cand):
                py = cand
            args = [py, os.path.join(paths.exe_dir(), "main.py"), "--app", app_id]
        kw = {"cwd": paths.exe_dir()}
        if os.name == "nt":
            kw["creationflags"] = CREATE_NO_WINDOW
        try:
            return subprocess.Popen(args, **kw)
        except Exception:
            kw.pop("creationflags", None)
            try:
                return subprocess.Popen(args, **kw)
            except Exception:
                return None

    def _state_of(self, app_id):
        if app_session.is_running(app_id):
            return "running"
        if app_id in self.launching:
            return "starting"
        return "stopped"

    def launch(self, app):
        app_id = app["id"]
        if app_session.is_running(app_id):
            if app_session.request_show(app_id):
                self.set_tip("已唤出「%s」" % app["name"])
            else:
                self.set_tip("「%s」已在运行，窗口暂未就绪" % app["name"])
            return
        if app_id in self.launching:
            self.set_tip("「%s」正在启动中…" % app["name"])
            return
        proc = self._spawn(app_id)
        if proc is None:
            self.set_tip("启动「%s」失败" % app["name"])
            return
        self.procs[app_id] = proc
        self.launching[app_id] = time.time()
        self.set_tip("正在启动「%s」…" % app["name"])
        self._refresh_card(app_id)
        # 子进程独立占用内存；启动完成后回收启动中心自身工作集
        self.root.after(1200, mem.trim_working_set)

    def _sync_close_btn(self, card, visible):
        """运行中显示「关闭」按钮，其余状态隐藏。"""
        if card.get("close_shown") == visible:
            return
        card["close_shown"] = visible
        try:
            if visible:
                card["close_btn"].pack(side="right", padx=(0, 6))
            else:
                card["close_btn"].pack_forget()
        except Exception:
            pass

    def close_app(self, app):
        """请求已运行的应用走自己的关闭流程（等同点击它的窗口关闭按钮）。"""
        app_id = app["id"] if isinstance(app, dict) else app
        name = next((a["name"] for a in APPS if a["id"] == app_id), app_id)
        if not app_session.is_running(app_id):
            self.set_tip("「%s」当前未运行" % name)
            self._refresh_card(app_id)
            return
        if app_session.request_close(app_id, wait_ready=True):
            self.set_tip("已请求关闭「%s」" % name)
        else:
            self.set_tip("「%s」窗口尚未就绪，请稍后再试" % name)
        # 关闭是异步的：稍后再刷新状态，不等下一次轮询
        self.root.after(400, lambda: self._refresh_card(app_id))
        self.root.after(1500, lambda: self._refresh_card(app_id))

    def _refresh_card(self, app_id):
        app = next((a for a in APPS if a["id"] == app_id), None)
        card = self.cards.get(app_id)
        if not app or not card:
            return
        c = self.theme.colors
        state = self._state_of(app_id)
        if state == "running":
            text, color, btn_text = "● 运行中", c["ok"], "唤回窗口"
        elif state == "starting":
            text, color, btn_text = "● 启动中…", c["warn"], "启动中…"
        else:
            text, color, btn_text = "○ 未运行", c["fg_muted"], "▶ 打开"
        key = (state, c["card"], c["ok"], c["warn"], c["fg_muted"])
        if card.get("state") == key:
            return
        card["state"] = key
        card["status"].configure(text=text, fg=color, bg=c["card"])
        card["btn"].configure(text=btn_text)
        self._sync_close_btn(card, state == "running")
        self._paint_card(app_id)

    def _report_launch_failure(self, app_id, returncode):
        """子进程刚启动就退出时，展示错误日志里的关键原因，避免静默失败。"""
        name = next((a["name"] for a in APPS if a["id"] == app_id), app_id)
        detail = ""
        try:
            path = logs.log_path()
            if os.path.exists(path) and time.time() - os.path.getmtime(path) < 30:
                with open(path, "r", encoding="utf-8", errors="replace") as f:
                    blocks = [b.strip() for b in f.read().strip().split("\n\n") if b.strip()]
                if blocks:
                    lines = [ln for ln in blocks[-1].splitlines() if ln.strip()]
                    detail = "\n".join(lines[-8:])
        except Exception:
            pass
        if "PyQt5" in detail or "PyQtWebEngine" in detail:
            hint = "缺少浏览器依赖，请执行：pip install -r requirements.txt"
        else:
            hint = "详情见 .data/logs/error.log"
        self.set_tip("「%s」启动失败：%s" % (name, hint))
        try:
            messagebox.showerror(
                "启动失败",
                "「%s」启动失败（退出码 %s）\n%s\n%s" % (name, returncode, hint, detail),
                parent=self.root,
            )
        except Exception:
            pass

    def _poll(self):
        self._tick += 1
        now = time.time()
        # 启动中的条目：一旦会话出现（启动完成）或子进程退出或超时，就结束启动中状态
        for app_id in list(self.launching):
            proc = self.procs.get(app_id)
            exited = proc is not None and proc.poll() is not None
            elapsed = now - self.launching[app_id]
            if app_session.is_running(app_id) or exited or elapsed > 15:
                self.launching.pop(app_id, None)
                if exited and not app_session.is_running(app_id) and elapsed <= 8:
                    self._report_launch_failure(app_id, proc.returncode)
        for app_id in list(self.procs):
            proc = self.procs.get(app_id)
            if proc is not None and proc.poll() is not None:
                self.procs.pop(app_id, None)
        for app in APPS:
            self._refresh_card(app["id"])
        if self._tick % 6 == 0:
            mb = _self_memory_mb()
            self.mem_lbl.configure(text=("启动中心占用 %.0f MB" % mb) if mb else "")
        # 最小化时降频轮询，减少无谓唤醒
        try:
            delay = 2000 if self.root.state() == "iconic" else 700
        except Exception:
            delay = 700
        self.root.after(delay, self._poll)

    def _on_session_event(self, kind, data):
        if kind == "show":
            app_session.bring_tk_window(self.root)
        elif kind == "close":
            self.on_close()

    def set_tip(self, text):
        self.tip_var.set(text)
        if self._tip_job:
            try:
                self.root.after_cancel(self._tip_job)
            except Exception:
                pass
        self._tip_job = self.root.after(5000, self._reset_tip)

    def _reset_tip(self):
        self._tip_job = None
        self.tip_var.set(DEFAULT_TIP)

    def toggle_theme(self):
        self.theme.toggle()
        self.cfg["theme"] = self.theme.name
        wt_config.save_config(self.cfg)
        self._rebuild_ui()

    def on_close(self):
        try:
            w, h = self.root.winfo_width(), self.root.winfo_height()
            if w >= 1120 and h >= 660:
                self.cfg["hub_window"] = {"width": w, "height": h}
                wt_config.save_config(self.cfg)
        except Exception:
            pass
        try:
            self.root.destroy()
        except Exception:
            pass


def main():
    session = app_session.AppSession("hub")
    if not session.acquire():
        return 0
    session.start()
    app = HubApp(session)
    try:
        app.root.mainloop()
    finally:
        session.stop()
    return 0


if __name__ == "__main__":
    sys.exit(main())
