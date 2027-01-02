# -*- coding: utf-8 -*-
"""统一主题管理器（纯标准库 / ttk）

设计要点：
1. 所有界面统一使用**默认 ttk 风格名**（TFrame / TLabel / TButton ...），
   切换主题时只需重新配置这些风格，无需递归遍历组件。
2. 额外定义少量语义化风格（Card.TFrame / Muted.TLabel / Accent.TButton ...），
   同样在切换主题时一并重配。
3. tkinter 原生控件（Canvas / Text / Listbox）无法用 ttk 风格控制，
   通过 register() 注册，切换主题时同步刷新其颜色。
"""

import tkinter as tk
from tkinter import ttk

FONT_FAMILY = "Microsoft YaHei UI"
BASE_FONT = (FONT_FAMILY, 10)
BOLD_FONT = (FONT_FAMILY, 10, "bold")
HEADER_FONT = (FONT_FAMILY, 11, "bold")
TITLE_FONT = (FONT_FAMILY, 16, "bold")
SMALL_FONT = (FONT_FAMILY, 9)
MONO_FONT = ("Consolas", 10)
ICON_FONT = (FONT_FAMILY, 26)

PALETTES = {
    "light": {
        "bg": "#F5F6F8",
        "panel": "#FFFFFF",
        "panel_alt": "#EFF1F4",
        "card": "#FFFFFF",
        "card_hover": "#E8F2FC",
        "border": "#DDE1E6",
        "fg": "#1F2328",
        "fg_muted": "#6B7280",
        "accent": "#0B6BCB",
        "accent_fg": "#FFFFFF",
        "accent_soft": "#E8F2FC",
        "field_bg": "#FFFFFF",
        "field_fg": "#1F2328",
        "select_bg": "#0B6BCB",
        "select_fg": "#FFFFFF",
        "danger": "#C92A2A",
        "danger_fg": "#FFFFFF",
        "ok": "#1E7B34",
        "warn": "#9A6700",
        "btn_bg": "#E9ECEF",
        "btn_active": "#DEE2E6",
        "btn_pressed": "#CED4DA",
    },
    "dark": {
        "bg": "#1B1B1D",
        "panel": "#242427",
        "panel_alt": "#2C2C31",
        "card": "#242427",
        "card_hover": "#2F333A",
        "border": "#3A3A40",
        "fg": "#E6E6E6",
        "fg_muted": "#9AA0A6",
        "accent": "#3EA6FF",
        "accent_fg": "#101010",
        "accent_soft": "#22303E",
        "field_bg": "#2C2C31",
        "field_fg": "#E6E6E6",
        "select_bg": "#3EA6FF",
        "select_fg": "#101010",
        "danger": "#FF6B6B",
        "danger_fg": "#101010",
        "ok": "#5DD48A",
        "warn": "#FFC96B",
        "btn_bg": "#34343A",
        "btn_active": "#404047",
        "btn_pressed": "#4C4C55",
    },
}

class ThemeManager:
    """主题管理器：持有当前主题名、调色板，并负责配置 ttk 风格。"""

    def __init__(self, root, theme="dark"):
        self.root = root
        self.name = theme if theme in PALETTES else "dark"
        self.style = ttk.Style()
        self._native = []
        self._callbacks = []
        self.setup()

    @property
    def colors(self):
        return PALETTES[self.name]

    def register(self, widget, kind):
        """注册原生 tk 控件，kind ∈ {canvas, text, listbox, menu}"""
        self._native.append((widget, kind))
        self._paint_native()
        return widget

    def on_change(self, callback):
        self._callbacks.append(callback)

    def setup(self):
        try:
            self.style.theme_use("clam")
        except tk.TclError:
            pass
        self.apply()

    def set_theme(self, name):
        if name not in PALETTES or name == self.name:
            return
        self.name = name
        self.apply()

    def toggle(self):
        self.set_theme("light" if self.name == "dark" else "dark")
        return self.name

    def apply(self):
        c = self.colors
        s = self.style

        self.root.configure(bg=c["bg"])

        s.configure("TFrame", background=c["bg"])
        s.configure("Panel.TFrame", background=c["panel"])
        s.configure("Card.TFrame", background=c["card"], relief="solid",
                    borderwidth=1, bordercolor=c["border"])
        s.configure("Card.Active.TFrame", background=c["card"], relief="solid",
                    borderwidth=1, bordercolor=c["accent"])
        s.configure("TLabelframe", background=c["panel"], bordercolor=c["border"],
                    lightcolor=c["panel"], darkcolor=c["panel"], relief="solid", borderwidth=1)
        s.configure("TLabelframe.Label", background=c["panel"], foreground=c["fg"],
                    font=BOLD_FONT)

        s.configure("TLabel", background=c["bg"], foreground=c["fg"], font=BASE_FONT)
        s.configure("Panel.TLabel", background=c["panel"], foreground=c["fg"], font=BASE_FONT)
        s.configure("Muted.TLabel", background=c["bg"], foreground=c["fg_muted"], font=SMALL_FONT)
        s.configure("Panel.Muted.TLabel", background=c["panel"],
                    foreground=c["fg_muted"], font=SMALL_FONT)
        s.configure("Header.TLabel", background=c["bg"], foreground=c["fg"], font=HEADER_FONT)
        s.configure("Title.TLabel", background=c["bg"], foreground=c["fg"], font=TITLE_FONT)
        s.configure("Accent.TLabel", background=c["bg"], foreground=c["accent"], font=BOLD_FONT)
        s.configure("Ok.TLabel", background=c["bg"], foreground=c["ok"], font=BASE_FONT)
        s.configure("Danger.TLabel", background=c["bg"], foreground=c["danger"], font=BASE_FONT)
        s.configure("Tag.TLabel", background=c["accent_soft"], foreground=c["accent"],
                    font=SMALL_FONT, padding=(6, 2))
        s.configure("Mono.TLabel", background=c["bg"], foreground=c["fg"], font=MONO_FONT)

        s.configure("TButton", background=c["btn_bg"], foreground=c["fg"], font=BASE_FONT,
                    borderwidth=0, relief="flat", padding=(12, 6), focuscolor=c["border"])
        s.map("TButton",
              background=[("active", c["btn_active"]), ("pressed", c["btn_pressed"]),
                          ("disabled", c["panel_alt"])],
              foreground=[("disabled", c["fg_muted"])])
        s.configure("Accent.TButton", background=c["accent"], foreground=c["accent_fg"],
                    font=BOLD_FONT, borderwidth=0, relief="flat", padding=(12, 6))
        s.map("Accent.TButton",
              background=[("active", c["accent"]), ("pressed", c["btn_pressed"])],
              relief=[("pressed", "flat")])
        s.configure("Danger.TButton", background=c["danger"], foreground=c["danger_fg"],
                    font=BOLD_FONT, borderwidth=0, relief="flat", padding=(12, 6))
        s.map("Danger.TButton", background=[("active", c["danger"]), ("pressed", c["btn_pressed"])])
        s.configure("Ghost.TButton", background=c["bg"], foreground=c["fg_muted"],
                    font=SMALL_FONT, borderwidth=0, relief="flat", padding=(6, 2))
        s.map("Ghost.TButton", background=[("active", c["panel_alt"])],
              foreground=[("active", c["accent"])])
        s.configure("Panel.Ghost.TButton", background=c["panel"], foreground=c["fg_muted"],
                    font=SMALL_FONT, borderwidth=0, relief="flat", padding=(6, 2))
        s.map("Panel.Ghost.TButton", background=[("active", c["panel_alt"])],
              foreground=[("active", c["accent"])])
        s.configure("Icon.TButton", background=c["bg"], foreground=c["fg"],
                    font=(FONT_FAMILY, 13), borderwidth=0, relief="flat", padding=(8, 4))
        s.map("Icon.TButton", background=[("active", c["panel_alt"])])
        s.configure("Toolbar.TButton", background=c["panel"], foreground=c["fg"],
                    font=BASE_FONT, borderwidth=0, relief="flat", padding=(10, 6))
        s.map("Toolbar.TButton", background=[("active", c["panel_alt"]),
                                             ("pressed", c["border"])])
        s.configure("Toolbar.Selected.TButton", background=c["accent_soft"],
                    foreground=c["accent"], font=BOLD_FONT, borderwidth=0,
                    relief="flat", padding=(10, 6))
        s.map("Toolbar.Selected.TButton", background=[("active", c["accent_soft"])])
        s.configure("Card.TButton", background=c["card"], foreground=c["fg"],
                    font=BASE_FONT, borderwidth=0, relief="flat", padding=(10, 12))
        s.map("Card.TButton", background=[("active", c["card_hover"]),
                                          ("pressed", c["card_hover"])])
        s.configure("Card.Selected.TButton", background=c["accent_soft"],
                    foreground=c["accent"], font=BOLD_FONT, borderwidth=0,
                    relief="flat", padding=(10, 12))
        s.map("Card.Selected.TButton", background=[("active", c["accent_soft"])])

        s.configure("TEntry", fieldbackground=c["field_bg"], foreground=c["field_fg"],
                    background=c["field_bg"], font=BASE_FONT, padding=(8, 5),
                    bordercolor=c["border"], lightcolor=c["border"], darkcolor=c["border"],
                    relief="solid", borderwidth=1, insertwidth=2)
        s.map("TEntry", bordercolor=[("focus", c["accent"]), ("hover", c["accent"])],
              lightcolor=[("focus", c["accent"])], darkcolor=[("focus", c["accent"])])
        s.configure("Mono.TEntry", fieldbackground=c["field_bg"], foreground=c["field_fg"],
                    font=MONO_FONT, padding=(8, 5))

        s.configure("TCombobox", fieldbackground=c["field_bg"], background=c["field_bg"],
                    foreground=c["field_fg"], font=BASE_FONT, padding=(8, 5),
                    bordercolor=c["border"], lightcolor=c["border"], darkcolor=c["border"],
                    relief="solid", borderwidth=1, arrowsize=14)
        s.map("TCombobox", fieldbackground=[("readonly", c["field_bg"]), ("disabled", c["panel_alt"])],
              foreground=[("readonly", c["field_fg"]), ("disabled", c["fg_muted"])],
              background=[("readonly", c["field_bg"]), ("disabled", c["panel_alt"])],
              bordercolor=[("focus", c["accent"])],
              arrowcolor=[("disabled", c["fg_muted"])])

        s.configure("TCheckbutton", background=c["bg"], foreground=c["fg"], font=BASE_FONT,
                    indicatorcolor=c["field_bg"], indicatorbackground=c["field_bg"],
                    borderwidth=0, padding=(6, 4), focuscolor=c["bg"])
        s.map("TCheckbutton",
              background=[("active", c["bg"])],
              foreground=[("disabled", c["fg_muted"])],
              indicatorcolor=[("selected", c["accent"]), ("active", c["accent"])])
        s.configure("Panel.TCheckbutton", background=c["panel"], foreground=c["fg"],
                    font=BASE_FONT, indicatorcolor=c["field_bg"],
                    borderwidth=0, padding=(6, 4), focuscolor=c["panel"])
        s.map("Panel.TCheckbutton",
              background=[("active", c["panel"])],
              indicatorcolor=[("selected", c["accent"]), ("active", c["accent"])])

        s.configure("TRadiobutton", background=c["bg"], foreground=c["fg"], font=BASE_FONT,
                    indicatorcolor=c["field_bg"], indicatorbackground=c["field_bg"],
                    borderwidth=0, padding=(6, 4), focuscolor=c["bg"])
        s.map("TRadiobutton",
              background=[("active", c["bg"])],
              indicatorcolor=[("selected", c["accent"]), ("active", c["accent"])])
        s.configure("Panel.TRadiobutton", background=c["panel"], foreground=c["fg"],
                    font=BASE_FONT, indicatorcolor=c["field_bg"],
                    borderwidth=0, padding=(6, 4), focuscolor=c["panel"])
        s.map("Panel.TRadiobutton",
              background=[("active", c["panel"])],
              indicatorcolor=[("selected", c["accent"]), ("active", c["accent"])])

        s.configure("Treeview", background=c["panel"], foreground=c["fg"],
                    fieldbackground=c["panel"], bordercolor=c["border"],
                    lightcolor=c["border"], darkcolor=c["border"],
                    font=BASE_FONT, rowheight=26, borderwidth=1, relief="solid")
        s.map("Treeview", background=[("selected", c["select_bg"])],
              foreground=[("selected", c["select_fg"])])
        s.configure("Treeview.Heading", background=c["panel_alt"], foreground=c["fg"],
                    font=BOLD_FONT, relief="flat", borderwidth=0, padding=(6, 5))
        s.map("Treeview.Heading", background=[("active", c["border"])])

        s.configure("TProgressbar", background=c["accent"], troughcolor=c["panel_alt"],
                    bordercolor=c["panel_alt"], lightcolor=c["accent"],
                    darkcolor=c["accent"], thickness=8)
        s.configure("Horizontal.TProgressbar", background=c["accent"])
        s.configure("TScrollbar", background=c["panel_alt"], troughcolor=c["bg"],
                    bordercolor=c["bg"], arrowcolor=c["fg_muted"],
                    lightcolor=c["panel_alt"], darkcolor=c["panel_alt"], borderwidth=0)
        s.map("TScrollbar", background=[("active", c["border"]), ("pressed", c["border"])])
        s.configure("TSeparator", background=c["border"])
        s.configure("TPanedwindow", background=c["bg"])

        s.configure("TNotebook", background=c["bg"], borderwidth=0, tabmargins=(0, 2, 0, 0))
        s.configure("TNotebook.Tab", background=c["panel_alt"], foreground=c["fg_muted"],
                    font=BASE_FONT, padding=(14, 6), borderwidth=0)
        s.map("TNotebook.Tab",
              background=[("selected", c["panel"]), ("active", c["border"])],
              foreground=[("selected", c["accent"]), ("active", c["fg"])])

        self._paint_native()

        for cb in list(self._callbacks):
            try:
                cb(self.name)
            except Exception:
                pass

    def _paint_native(self):
        c = self.colors
        alive = []
        for widget, kind in self._native:
            try:
                if not widget.winfo_exists():
                    continue
                if kind == "canvas":
                    widget.configure(bg=c["bg"], highlightthickness=0)
                elif kind == "text":
                    widget.configure(bg=c["panel"], fg=c["fg"], insertbackground=c["accent"],
                                     selectbackground=c["select_bg"],
                                     selectforeground=c["select_fg"],
                                     highlightbackground=c["border"],
                                     highlightcolor=c["border"], relief="flat",
                                     borderwidth=1, font=BASE_FONT)
                elif kind == "listbox":
                    widget.configure(bg=c["panel"], fg=c["fg"],
                                     selectbackground=c["select_bg"],
                                     selectforeground=c["select_fg"],
                                     highlightbackground=c["border"],
                                     highlightcolor=c["border"], relief="flat",
                                     borderwidth=1, font=BASE_FONT)
                elif kind == "menu":
                    widget.configure(bg=c["panel"], fg=c["fg"],
                                     activebackground=c["accent_soft"],
                                     activeforeground=c["accent"])
                alive.append((widget, kind))
            except Exception:
                continue
        self._native = alive

def setup_root(root, theme="dark", title="", geometry="", minsize=None):
    """便捷入口：创建根窗口并返回 ThemeManager。"""
    if title:
        root.title(title)
    if geometry:
        root.geometry(geometry)
    if minsize:
        root.minsize(*minsize)
    return ThemeManager(root, theme)
