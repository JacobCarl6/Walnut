# -*- coding: utf-8 -*-
"""公共控件库：工具窗口基类 + 可复用组件

BaseToolWindow 让每个工具脚本只需实现 build() 即可获得：
统一主题 / 顶部标题栏（含主题切换、返回工具箱）/ 内容区 / 状态栏（含忙碌指示）/
异步任务执行能力。
"""

import os
import queue
import threading
import tkinter as tk
from tkinter import ttk, filedialog

from core import app_session, config, logs, mem, paths
from core.theme import ThemeManager, BASE_FONT, BOLD_FONT, TITLE_FONT, SMALL_FONT

def center_window(win, width=None, height=None):
    win.update_idletasks()
    if width and height:
        win.geometry("%dx%d" % (width, height))
    w = win.winfo_width()
    h = win.winfo_height()
    x = (win.winfo_screenwidth() - w) // 2
    y = (win.winfo_screenheight() - h) // 3
    win.geometry("+%d+%d" % (max(x, 0), max(y, 0)))

def fade_in(root, step=0.06, delay=16):
    """窗口淡入"""
    try:
        root.attributes("-alpha", 0.0)
    except tk.TclError:
        return

    def _step(alpha=0.0):
        alpha += step
        if alpha >= 1.0:
            root.attributes("-alpha", 1.0)
            return
        root.attributes("-alpha", alpha)
        root.after(delay, lambda: _step(alpha))

    root.after(60, _step)

class ScrollableFrame(ttk.Frame):
    """带垂直滚动条的容器，内部为 self.body"""

    def __init__(self, master, theme=None, **kw):
        super().__init__(master, **kw)
        self.theme = theme
        self.canvas = tk.Canvas(self, highlightthickness=0, borderwidth=0)
        self.vsb = ttk.Scrollbar(self, orient="vertical", command=self.canvas.yview)
        self.body = ttk.Frame(self.canvas)

        self._win_id = self.canvas.create_window((0, 0), window=self.body, anchor="nw")
        self.canvas.configure(yscrollcommand=self.vsb.set)

        self.canvas.pack(side="left", fill="both", expand=True)
        self.vsb.pack(side="right", fill="y")

        self.body.bind("<Configure>", self._on_body)
        self.canvas.bind("<Configure>", self._on_canvas)
        self.canvas.bind("<Enter>", self._bind_wheel)
        self.canvas.bind("<Leave>", self._unbind_wheel)
        if theme is not None:
            theme.register(self.canvas, "canvas")

    def _on_body(self, _e=None):
        self.canvas.configure(scrollregion=self.canvas.bbox("all"))

    def _on_canvas(self, event):
        self.canvas.itemconfigure(self._win_id, width=event.width)

    def _bind_wheel(self, _e=None):
        self.canvas.bind_all("<MouseWheel>", self._on_wheel)

    def _unbind_wheel(self, _e=None):
        self.canvas.unbind_all("<MouseWheel>")

    def _on_wheel(self, event):
        try:
            self.canvas.yview_scroll(int(-1 * (event.delta / 120)), "units")
        except Exception:
            pass

class RoundedPanel(tk.Canvas):
    """圆角矩形画布容器（主题感知）"""

    def __init__(self, master, theme=None, bg=None, corner_radius=10, **kw):
        self._theme = theme
        self._bg = bg or (theme.colors["panel"] if theme else "#FFFFFF")
        super().__init__(master, bg=self._bg, highlightthickness=0, **kw)
        self.corner_radius = corner_radius
        self.bind("<Configure>", self._on_configure)
        if theme is not None:
            theme.register(self, "canvas")

    def _on_configure(self, event=None):
        if self._theme is not None:
            self._bg = self._theme.colors["bg"] if self._bg is None else self._bg
        self.update_idletasks()
        w, h = self.winfo_width(), self.winfo_height()
        if w > 1 and h > 1:
            self._draw(w, h)

    def _draw(self, w, h):
        self.delete("all")
        r = self.corner_radius
        pts = [r, 0, w - r, 0, w, r, w, h - r, w - r, h, r, h, 0, h - r, 0, r]
        self.create_polygon(pts, fill=self._bg, outline="", smooth=True)

class LogPanel(ttk.Frame):
    """带滚动条的只读日志区"""

    def __init__(self, master, theme=None, height=6, **kw):
        super().__init__(master, **kw)
        self.theme = theme
        self.text = tk.Text(self, height=height, wrap="word", relief="flat")
        vsb = ttk.Scrollbar(self, orient="vertical", command=self.text.yview)
        self.text.configure(yscrollcommand=vsb.set)
        self.text.pack(side="left", fill="both", expand=True)
        vsb.pack(side="right", fill="y")
        if theme is not None:
            theme.register(self.text, "text")
        self.text.configure(state="disabled")

    def log(self, msg, level="info"):
        self.text.configure(state="normal")
        prefix = {"info": "", "ok": "[√] ", "warn": "[!] ", "error": "[×] "}.get(level, "")
        self.text.insert("end", prefix + msg + "\n")
        self.text.see("end")
        self.text.configure(state="disabled")

    def clear(self):
        self.text.configure(state="normal")
        self.text.delete("1.0", "end")
        self.text.configure(state="disabled")

class PathRow(ttk.Frame):
    """标签 + 输入框 + 浏览按钮"""

    def __init__(self, master, label="", variable=None, mode="dir",
                 button_text="浏览…", **kw):
        super().__init__(master, **kw)
        self.mode = mode
        self.var = variable if variable is not None else tk.StringVar()
        if label:
            ttk.Label(self, text=label).pack(side="left", padx=(0, 8))
        self.entry = ttk.Entry(self, textvariable=self.var)
        self.entry.pack(side="left", fill="x", expand=True, padx=(0, 8))
        ttk.Button(self, text=button_text, command=self.browse).pack(side="left")

    def browse(self):
        cur = self.var.get() or ""
        if self.mode == "dir":
            p = filedialog.askdirectory(initialdir=cur if os.path.isdir(cur) else None)
        elif self.mode == "save":
            p = filedialog.asksaveasfilename(initialdir=os.path.dirname(cur) or None)
        else:
            p = filedialog.askopenfilename(initialdir=cur if os.path.isdir(cur) else None)
        if p:
            self.var.set(p)
        return p

def make_tree(parent, columns, headings=None, widths=None, height=None,
              show="headings", selectmode="extended"):
    """创建带滚动条的 Treeview，返回 (frame, tree)"""
    frame = ttk.Frame(parent)
    tree = ttk.Treeview(frame, columns=columns, show=show, selectmode=selectmode)
    headings = headings or columns
    widths = widths or [120] * len(columns)
    for col, head, w in zip(columns, headings, widths):
        anchor = "w"
        if col in ("size", "内存", "大小", "pid", "PID", "数量"):
            anchor = "e"
        tree.heading(col, text=head, anchor="w")
        tree.column(col, width=w, anchor=anchor,
                    stretch=(col in (columns[-1], "path", "路径", "command", "命令", "标题")))
    vsb = ttk.Scrollbar(frame, orient="vertical", command=tree.yview)
    hsb = ttk.Scrollbar(frame, orient="horizontal", command=tree.xview)
    tree.configure(yscrollcommand=vsb.set, xscrollcommand=hsb.set)
    tree.grid(row=0, column=0, sticky="nsew")
    vsb.grid(row=0, column=1, sticky="ns")
    hsb.grid(row=1, column=0, sticky="ew")
    frame.rowconfigure(0, weight=1)
    frame.columnconfigure(0, weight=1)
    if height:
        frame.configure(height=height)
    return frame, tree

class BaseToolWindow:
    """所有工具窗口的基类

    子类实现 build() 向 self.body 中填充内容即可。
    """

    TOOL_ID = ""
    TITLE = "工具"
    SUBTITLE = ""
    GEOMETRY = "960x640"
    MINSIZE = (760, 520)

    def __init__(self, root=None, theme=None):
        self.own_root = root is None
        self.root = root if root is not None else tk.Tk()
        logs.install_tk(self.root, "tool")
        self.cfg = config.load_config()
        self.theme = ThemeManager(self.root, theme or self.cfg.get("theme", "dark"))

        self.root.title(self.TITLE)
        self.root.geometry(self.GEOMETRY)
        self.root.minsize(*self.MINSIZE)
        self.root.protocol("WM_DELETE_WINDOW", self.on_close)

        self._build_header()
        self.body = ttk.Frame(self.root, padding=(16, 10))
        self.body.pack(fill="both", expand=True)
        self._build_statusbar()
        self._busy_count = 0
        self._session = None

        self.build()

        center_window(self.root)
        fade_in(self.root)
        mem.attach_tk(self.root, 1500)

    def _build_header(self):
        head = ttk.Frame(self.root, padding=(16, 12, 16, 10))
        head.pack(fill="x")
        left = ttk.Frame(head)
        left.pack(side="left", fill="x", expand=True)
        ttk.Label(left, text=self.TITLE, style="Title.TLabel").pack(anchor="w")
        if self.SUBTITLE:
            ttk.Label(left, text=self.SUBTITLE, style="Muted.TLabel").pack(anchor="w", pady=(2, 0))

        right = ttk.Frame(head)
        right.pack(side="right")
        self.home_btn = ttk.Button(right, text="🏠 工具箱", style="Toolbar.TButton",
                                   command=self.open_launcher)
        self.home_btn.pack(side="left", padx=(0, 8))
        self.theme_btn = ttk.Button(right, text="", style="Toolbar.TButton",
                                    command=self.toggle_theme)
        self.theme_btn.pack(side="left")
        self._sync_theme_btn()
        ttk.Separator(self.root, orient="horizontal").pack(fill="x")

    def _sync_theme_btn(self):
        self.theme_btn.configure(text="☀️ 浅色" if self.theme.name == "dark" else "🌙 深色")

    def toggle_theme(self):
        self.theme.toggle()
        self._sync_theme_btn()
        self.cfg["theme"] = self.theme.name
        config.save_config(self.cfg)
        self.on_theme_changed()

    def on_theme_changed(self):
        """子类可重写以处理主题切换后的自定义着色"""
        pass

    def open_launcher(self):
        from core.launcher import launch_launcher
        launch_launcher(paths.project_root())

    def _build_statusbar(self):
        bar = ttk.Frame(self.root, padding=(16, 6))
        bar.pack(fill="x", side="bottom")
        ttk.Separator(bar, orient="horizontal").pack(fill="x", pady=(0, 6))
        self.status_var = tk.StringVar(value="就绪")
        self.status_label = ttk.Label(bar, textvariable=self.status_var, style="Muted.TLabel")
        self.status_label.pack(side="left")
        self.progress = ttk.Progressbar(bar, mode="indeterminate", length=110)
        self.progress.pack(side="right")

    def set_status(self, text, kind="info"):
        self.status_var.set(text)
        style = {"info": "Muted.TLabel", "ok": "Ok.TLabel",
                 "warn": "Danger.TLabel", "error": "Danger.TLabel"}.get(kind, "Muted.TLabel")
        try:
            self.status_label.configure(style=style)
        except Exception:
            pass

    def run_async(self, func, on_done=None, on_error=None, busy_text="处理中…"):
        """在工作线程执行 func，结果经队列回到主线程回调（不在工作线程里直接调 Tk）"""
        self._busy(True, busy_text)
        box = queue.Queue()

        def worker():
            try:
                result = func()
            except Exception as exc:  # noqa: BLE001
                box.put((None, exc))
            else:
                box.put((result, None))

        def poll():
            try:
                result, exc = box.get_nowait()
            except queue.Empty:
                try:
                    self.root.after(30, poll)
                except Exception:
                    pass
                return
            self._finish(result, exc, on_done, on_error)

        threading.Thread(target=worker, daemon=True).start()
        self.root.after(30, poll)

    def _finish(self, result, exc, on_done, on_error):
        self._busy(False)
        if exc is not None:
            self.set_status("出错：%s" % exc, "error")
            if on_error:
                on_error(exc)
            return
        if on_done:
            on_done(result)

    def _busy(self, on, text=None):
        self._busy_count = max(0, self._busy_count + (1 if on else -1))
        if self._busy_count > 0:
            if text:
                self.set_status(text)
            self.progress.start(12)
        else:
            self.progress.stop()

    def build(self):
        raise NotImplementedError

    def bring_to_front(self):
        app_session.bring_tk_window(self.root)

    def attach_session(self, session):
        self._session = session
        session.tkit(self.root, on_show=self.bring_to_front, on_close=self.on_close)

    def on_close(self):
        self.root.destroy()

    def run(self):
        self.root.mainloop()

def standalone(tool_cls, *args, **kwargs):
    """工具脚本的 main 入口：单实例（同一工具只开一个），可被唤回 / 请求关闭"""
    tid = getattr(tool_cls, "TOOL_ID", "") or tool_cls.__name__
    sid = app_session.tool_sid(tid)
    session = app_session.AppSession(sid)
    if not session.acquire():
        return
    session.start()
    app = tool_cls(*args, **kwargs)
    app.attach_session(session)
    app.run()
