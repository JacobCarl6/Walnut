import tkinter as tk
from tkinter import ttk, messagebox
import subprocess
import time
import threading
from datetime import datetime
import sys
import ctypes
import platform
import os
import traceback

from core import app_session, logs, mem

class RoundedFrame(tk.Canvas):
    def __init__(self, master=None, bg="#F8F9FA", fg="#212529", corner_radius=8, **kwargs):
        super().__init__(master, bg=bg, highlightthickness=0, **kwargs)
        self.corner_radius = corner_radius
        self.bg = bg
        self.fg = fg
        self.bind("<Configure>", self._on_configure)
    def _on_configure(self, event=None):
        self.update_idletasks()
        width = self.winfo_width()
        height = self.winfo_height()
        if width > 1 and height > 1:
            self._draw_rounded_rectangle(width, height)
    def _draw_rounded_rectangle(self, width, height):
        self.delete("all")
        self.create_rounded_rectangle(0, 0, width, height, self.corner_radius, fill=self.bg, outline="")
    def create_rounded_rectangle(self, x1, y1, x2, y2, radius, **kwargs):
        points = [
            x1+radius, y1,
            x2-radius, y1,
            x2, y1+radius,
            x2, y2-radius,
            x2-radius, y2,
            x1+radius, y2,
            x1, y2-radius,
            x1, y1+radius
        ]
        return self.create_polygon(points, **kwargs)
class CustomShutdownTimer:
    def __init__(self, root):
        self.root = root
        self.root.title("关机助手")
        self.root.geometry("880x680")
        self.root.resizable(True, True)
        self.root.minsize(880, 680)
        self.style = ttk.Style()
        self.default_font = ('Segoe UI', 11)
        self.header_font = ('Segoe UI', 12, 'bold')
        self.title_font = ('Segoe UI', 15, 'bold')
        self.shutdown_timer = None
        self.is_timer_running = False
        self.total_seconds = 0
        self.current_action = "shutdown"
        self.theme_var = tk.StringVar(value="dark")
        self.init_themes()
        self.create_widgets()
        self.apply_theme("dark")
        self.check_existing_shutdown()
        self.root.protocol("WM_DELETE_WINDOW", self.on_closing)
    def init_themes(self):
        self.style.configure("Light.TFrame", background="#F8F9FA", padding=5)
        self.style.configure("Light.TLabel", font=self.default_font, foreground="#212529", background="#F8F9FA", padding=2)
        self.style.configure("Light.Header.TLabel", font=self.header_font, foreground="#495057", background="#F8F9FA", padding=2)
        self.style.configure("Light.TRadiobutton", font=self.default_font, foreground="#212529", background="#F8F9FA", padding=5)
        self.style.map("Light.TRadiobutton", foreground=[("selected", "#0078D4")], background=[("selected", "#E3F2FD")])
        self.style.configure("Light.TButton", font=self.default_font, foreground="#212529", background="#E9ECEF", padding=(10, 5), borderwidth=0, relief="flat")
        self.style.map("Light.TButton", background=[("active", "#DEE2E6"), ("pressed", "#CED4DA"), ("hover", "#DEE2E6")])
        self.style.configure("Light.TEntry", font=self.default_font, foreground="#212529", fieldbackground="#FFFFFF", background="#FFFFFF", padding=5, relief="flat", borderwidth=1, focusthickness=2, focuscolor="#0078D4")
        self.style.configure("Light.TLabelframe", font=self.default_font, foreground="#495057", background="#F8F9FA", padding=12, relief="flat")
        self.style.configure("Light.TLabelframe.Label", font=self.default_font, foreground="#495057", background="#F8F9FA")
        self.style.configure("Light.TCombobox", font=self.default_font, foreground="#212529", fieldbackground="#FFFFFF", background="#F8F9FA", padding=5, borderwidth=1)
        self.style.map("Light.TCombobox", fieldbackground=[("readonly", "#FFFFFF"), ("hover", "#F8F9FA")], foreground=[("readonly", "#212529")], background=[("hover", "#E9ECEF")])
        self.style.configure("Dark.TFrame", background="#1E1E1E", padding=5)
        self.style.configure("Dark.TLabel", font=self.default_font, foreground="#E1E1E1", background="#1E1E1E", padding=2)
        self.style.configure("Dark.Header.TLabel", font=self.header_font, foreground="#FFFFFF", background="#1E1E1E", padding=2)
        self.style.configure("Dark.TRadiobutton", font=self.default_font, foreground="#E1E1E1", background="#1E1E1E", padding=5)
        self.style.map("Dark.TRadiobutton", foreground=[("selected", "#00BFFF")], background=[("selected", "#2A2A2A")])
        self.style.configure("Dark.BlackText.TLabel", font=self.default_font, foreground="#E1E1E1", background="#1E1E1E", padding=2)
        self.style.configure("Dark.BlackText.TButton", font=self.default_font, foreground="#000000", background="#E1E1E1", padding=(8, 4))
        self.style.map("Dark.BlackText.TButton", background=[("active", "#CCCCCC"), ("pressed", "#B8B8B8")])
        self.style.configure("Dark.TButton", font=self.default_font, foreground="#E1E1E1", background="#333333", padding=(10, 5), borderwidth=0, relief="flat")
        self.style.map("Dark.TButton", background=[("active", "#444444"), ("pressed", "#555555"), ("hover", "#444444")])
        self.style.configure("Dark.TEntry", font=self.default_font, foreground="#212529", fieldbackground="#FFFFFF", background="#FFFFFF", padding=5, relief="flat", borderwidth=1, focusthickness=2, focuscolor="#00BFFF")
        self.style.map("Dark.TEntry", fieldbackground=[("readonly", "#FFFFFF")], background=[("readonly", "#FFFFFF")])
        self.style.configure("Dark.TLabelframe", font=self.default_font, foreground="#E1E1E1", background="#252525", padding=12, relief="flat")
        self.style.configure("Dark.TLabelframe.Label", font=self.default_font, foreground="#E1E1E1", background="#252525")
        self.style.configure("Dark.TCombobox", font=self.default_font, foreground="#E1E1E1", fieldbackground="#333333", background="#333333", padding=5, borderwidth=1)
        self.style.map("Dark.TCombobox", fieldbackground=[("readonly", "#333333"), ("disabled", "#333333"), ("hover", "#444444")], background=[("readonly", "#333333"), ("disabled", "#333333"), ("hover", "#444444")], foreground=[("readonly", "#E1E1E1"), ("disabled", "#999999")])
        self.style.configure("Tools.Light.TButton", font=self.default_font, foreground="#212529", background="#E9ECEF", padding=(10, 5), width=28, borderwidth=0, relief="flat")
        self.style.map("Tools.Light.TButton", background=[("active", "#DEE2E6"), ("pressed", "#CED4DA"), ("hover", "#DEE2E6")])
        self.style.configure("Start.Light.TButton", font=self.default_font, foreground="#000000", background="#E9ECEF", padding=10, width=20, borderwidth=0, relief="flat")
        self.style.map("Start.Light.TButton", background=[("active", "#DEE2E6"), ("pressed", "#CED4DA"), ("hover", "#DEE2E6")])
        self.style.configure("Cancel.Light.TButton", font=self.default_font, foreground="#212529", background="#E9ECEF", padding=10, width=20, borderwidth=0, relief="flat")
        self.style.map("Cancel.Light.TButton", background=[("active", "#DEE2E6"), ("pressed", "#CED4DA"), ("hover", "#DEE2E6")])
        self.style.configure("Tools.Dark.TButton", font=self.default_font, foreground="#000000", background="#E1E1E1", padding=(10, 5), width=28, borderwidth=0, relief="flat")
        self.style.map("Tools.Dark.TButton", background=[("active", "#CCCCCC"), ("pressed", "#B8B8B8"), ("hover", "#CCCCCC")])
        self.style.configure("Start.Dark.TButton", font=self.default_font, foreground="#000000", background="#FFFFFF", padding=10, width=20, borderwidth=0, relief="flat")
        self.style.map("Start.Dark.TButton", background=[("active", "#E0E0E0"), ("pressed", "#D0D0D0"), ("hover", "#E0E0E0")])
        self.style.configure("Cancel.Dark.TButton", font=self.default_font, foreground="#000000", background="#E1E1E1", padding=10, width=20, borderwidth=0, relief="flat")
        self.style.map("Cancel.Dark.TButton", background=[("active", "#CCCCCC"), ("pressed", "#B8B8B8"), ("hover", "#CCCCCC")])
    def apply_theme(self, theme):
        try:
            bg_color = "#F8F9FA" if theme == "light" else "#1E1E1E"
            self.root.configure(bg=bg_color)
            if hasattr(self, 'main_frame'):
                if hasattr(self.main_frame, 'bg'):
                    self.main_frame.bg = bg_color
                    self.main_frame._draw_rounded_rectangle(self.main_frame.winfo_width(), self.main_frame.winfo_height())
                def update_widget_background(widget):
                    try:
                        if isinstance(widget, ttk.Frame):
                            widget.configure(style=f"{theme.capitalize()}.TFrame")
                        elif isinstance(widget, ttk.LabelFrame):
                            widget.configure(style=f"{theme.capitalize()}.TLabelframe")
                            for child in widget.winfo_children():
                                if isinstance(child, ttk.Label) and child.winfo_parent().endswith('labelframe'):
                                    child.configure(style=f"{theme.capitalize()}.TLabelframe.Label")
                        elif isinstance(widget, ttk.Label):
                            if hasattr(widget, 'style') and "Header" in str(widget.cget('style')):
                                widget.configure(style=f"{theme.capitalize()}.Header.TLabel")
                            else:
                                if widget.winfo_parent().endswith('labelframe'):
                                    widget.configure(style=f"{theme.capitalize()}.TLabelframe.Label")
                                else:
                                    widget.configure(style=f"{theme.capitalize()}.TLabel")
                        elif isinstance(widget, ttk.Button):
                            text = widget.cget('text')
                            if theme == "dark" and any(char in text for char in ['▲', '▼']):
                                widget.configure(style="Dark.BlackText.TButton")
                            elif any(keyword in text for keyword in ['激活保持唤醒', '立即关闭屏幕', '系统电源选项']):
                                widget.configure(style=f"Tools.{theme.capitalize()}.TButton")
                            elif any(keyword in text for keyword in ['启动计划', '取消计划']):
                                btn_type = 'Start' if '启动计划' in text else 'Cancel'
                                widget.configure(style=f"{btn_type}.{theme.capitalize()}.TButton")
                            else:
                                widget.configure(style=f"{theme.capitalize()}.TButton")
                        elif isinstance(widget, ttk.Entry):
                            widget.configure(style=f"{theme.capitalize()}.TEntry")
                        elif isinstance(widget, ttk.Combobox):
                            widget.configure(style=f"{theme.capitalize()}.TCombobox")
                        elif isinstance(widget, ttk.Radiobutton):
                            widget.configure(style=f"{theme.capitalize()}.TRadiobutton")
                        for child in widget.winfo_children():
                            update_widget_background(child)
                    except Exception as e:
                        print(f"更新组件 {widget} 时出错: {e}")
                for child in self.main_frame.winfo_children():
                    update_widget_background(child)
                if theme == "dark":
                    if hasattr(self, 'hour_label'):
                        self.hour_label.configure(style="Dark.TLabel")
                    if hasattr(self, 'minute_label'):
                        self.minute_label.configure(style="Dark.TLabel")
                    if hasattr(self, 'second_label'):
                        self.second_label.configure(style="Dark.TLabel")
                    if hasattr(self, 'specific_hour_label'):
                        self.specific_hour_label.configure(style="Dark.TLabel")
                    if hasattr(self, 'specific_minute_label'):
                        self.specific_minute_label.configure(style="Dark.TLabel")
                else:
                    if hasattr(self, 'hour_label'):
                        self.hour_label.configure(style="Light.TLabel")
                    if hasattr(self, 'minute_label'):
                        self.minute_label.configure(style="Light.TLabel")
                    if hasattr(self, 'second_label'):
                        self.second_label.configure(style="Light.TLabel")
                    if hasattr(self, 'specific_hour_label'):
                        self.specific_hour_label.configure(style="Light.TLabel")
                    if hasattr(self, 'specific_minute_label'):
                        self.specific_minute_label.configure(style="Light.TLabel")
                self.main_frame.update_idletasks()
                self.root.update_idletasks()
        except Exception as e:
            print(f"应用主题时出错: {e}")
            traceback.print_exc()
    def change_theme(self):
        current_theme = self.theme_var.get()
        self.apply_theme(current_theme)
    def create_widgets(self):
        current_theme = self.theme_var.get()
        bg_color = "#F8F9FA" if current_theme == "light" else "#1E1E1E"
        self.main_frame = RoundedFrame(self.root, bg=bg_color, corner_radius=12, width=800, height=580)
        self.main_frame.pack(fill="both", expand=True, padx=20, pady=20)
        self.root.bind("<Configure>", self.on_resize)
        content_frame = ttk.Frame(self.main_frame, style=f"{current_theme.capitalize()}.TFrame")
        content_frame.pack(fill="both", expand=True, padx=20, pady=20)
        self.title_label = ttk.Label(content_frame, text="自定义关机助手", font=self.title_font, style=f"{current_theme.capitalize()}.Header.TLabel")
        self.title_label.pack(anchor="w", pady=(0, 20))
        self.mode_header = ttk.Label(content_frame, text="设置选项", style=f"{current_theme.capitalize()}.Header.TLabel")
        self.mode_header.pack(anchor="w", pady=(0, 10))
        self.mode_frame = ttk.Frame(content_frame, style=f"{current_theme.capitalize()}.TFrame")
        self.mode_frame.pack(fill="x", pady=(0, 15), ipady=8)
        ttk.Label(self.mode_frame, text="模式：", style=f"{current_theme.capitalize()}.TLabel").pack(side="left", padx=(10, 5))
        self.mode_var = tk.StringVar(value="countdown")
        self.countdown_radio = ttk.Radiobutton(self.mode_frame, text="倒计时模式", variable=self.mode_var, value="countdown", command=self.on_mode_change, style=f"{current_theme.capitalize()}.TRadiobutton")
        self.countdown_radio.pack(side="left", padx=(0, 30))
        self.specific_time_radio = ttk.Radiobutton(self.mode_frame, text="指定时间模式", variable=self.mode_var, value="specific_time", command=self.on_mode_change, style=f"{current_theme.capitalize()}.TRadiobutton")
        self.specific_time_radio.pack(side="left", padx=(0, 30))
        action_frame = ttk.Frame(self.mode_frame, style=f"{current_theme.capitalize()}.TFrame")
        action_frame.pack(side="left", padx=10)
        ttk.Label(action_frame, text="操作类型:", style=f"{current_theme.capitalize()}.TLabel").pack(side="left", padx=(0, 5))
        self.action_var = tk.StringVar(value="shutdown")
        self.shutdown_radio = ttk.Radiobutton(action_frame, text="关机", variable=self.action_var, value="shutdown", style=f"{current_theme.capitalize()}.TRadiobutton")
        self.shutdown_radio.pack(side="left", padx=(0, 15))
        self.restart_radio = ttk.Radiobutton(action_frame, text="重启", variable=self.action_var, value="restart", style=f"{current_theme.capitalize()}.TRadiobutton")
        self.restart_radio.pack(side="left")
        theme_frame = ttk.Frame(self.mode_frame, style=f"{current_theme.capitalize()}.TFrame")
        theme_frame.pack(side="left", padx=10)
        ttk.Label(theme_frame, text="主题:", style=f"{current_theme.capitalize()}.TLabel").pack(side="left", padx=(0, 5))
        self.light_radio = ttk.Radiobutton(theme_frame, text="浅色", variable=self.theme_var, value="light", command=self.change_theme, style=f"{current_theme.capitalize()}.TRadiobutton")
        self.light_radio.pack(side="left", padx=(0, 15))
        self.dark_radio = ttk.Radiobutton(theme_frame, text="深色", variable=self.theme_var, value="dark", command=self.change_theme, style=f"{current_theme.capitalize()}.TRadiobutton")
        self.dark_radio.pack(side="left")
        self.countdown_frame = ttk.LabelFrame(content_frame, text="倒计时设置", style=f"{current_theme.capitalize()}.TLabelframe")
        self.countdown_frame.pack(fill="x", pady=(0, 15), ipady=12)
        time_frame = ttk.Frame(self.countdown_frame, style=f"{current_theme.capitalize()}.TFrame")
        time_frame.pack(padx=15, pady=15)
        self.hour_label = ttk.Label(time_frame, text="小时:", style=f"{current_theme.capitalize()}.TLabel")
        self.hour_label.grid(row=0, column=0, padx=(0, 5), sticky="e")
        self.hour_var = tk.StringVar(value="0")
        hour_frame = ttk.Frame(time_frame, style=f"{current_theme.capitalize()}.TFrame")
        hour_frame.grid(row=0, column=1, padx=(0, 25))
        vcmd = (self.root.register(self.validate_time_input), '%P')
        self.hour_entry = ttk.Entry(hour_frame, textvariable=self.hour_var, width=6, font=self.default_font, justify="center", validate="key", validatecommand=vcmd, style=f"{current_theme.capitalize()}.TEntry")
        self.hour_entry.pack(side="left")
        hour_buttons = ttk.Frame(hour_frame, style=f"{current_theme.capitalize()}.TFrame")
        hour_buttons.pack(side="left", padx=3)
        ttk.Button(hour_buttons, text="▲", command=lambda: self.adjust_time("hour", 1), width=1, style=f"{current_theme.capitalize()}.TButton").pack(side="top", pady=1)
        ttk.Button(hour_buttons, text="▼", command=lambda: self.adjust_time("hour", -1), width=1, style=f"{current_theme.capitalize()}.TButton").pack(side="bottom", pady=1)
        self.minute_label = ttk.Label(time_frame, text="分钟:", style=f"{current_theme.capitalize()}.TLabel")
        self.minute_label.grid(row=0, column=2, padx=(0, 5), sticky="e")
        self.minute_var = tk.StringVar(value="30")
        minute_frame = ttk.Frame(time_frame, style=f"{current_theme.capitalize()}.TFrame")
        minute_frame.grid(row=0, column=3, padx=(0, 25))
        self.minute_entry = ttk.Entry(minute_frame, textvariable=self.minute_var, width=6, font=self.default_font, justify="center", validate="key", validatecommand=vcmd, style=f"{current_theme.capitalize()}.TEntry")
        self.minute_entry.pack(side="left")
        minute_buttons = ttk.Frame(minute_frame, style=f"{current_theme.capitalize()}.TFrame")
        minute_buttons.pack(side="left", padx=3)
        ttk.Button(minute_buttons, text="▲", command=lambda: self.adjust_time("minute", 1), width=1, style=f"{current_theme.capitalize()}.TButton").pack(side="top", pady=1)
        ttk.Button(minute_buttons, text="▼", command=lambda: self.adjust_time("minute", -1), width=1, style=f"{current_theme.capitalize()}.TButton").pack(side="bottom", pady=1)
        self.second_label = ttk.Label(time_frame, text="秒:", style=f"{current_theme.capitalize()}.TLabel")
        self.second_label.grid(row=0, column=4, padx=(0, 5), sticky="e")
        self.second_var = tk.StringVar(value="0")
        second_frame = ttk.Frame(time_frame, style=f"{current_theme.capitalize()}.TFrame")
        second_frame.grid(row=0, column=5)
        self.second_entry = ttk.Entry(second_frame, textvariable=self.second_var, width=6, font=self.default_font, justify="center", validate="key", validatecommand=vcmd, style=f"{current_theme.capitalize()}.TEntry")
        self.second_entry.pack(side="left")
        second_buttons = ttk.Frame(second_frame, style=f"{current_theme.capitalize()}.TFrame")
        second_buttons.pack(side="left", padx=3)
        ttk.Button(second_buttons, text="▲", command=lambda: self.adjust_time("second", 1), width=1, style=f"{current_theme.capitalize()}.TButton").pack(side="top", pady=1)
        ttk.Button(second_buttons, text="▼", command=lambda: self.adjust_time("second", -1), width=1, style=f"{current_theme.capitalize()}.TButton").pack(side="bottom", pady=1)
        self.specific_time_frame = ttk.LabelFrame(content_frame, text="指定时间设置（今日）", style=f"{current_theme.capitalize()}.TLabelframe")
        specific_time_content = ttk.Frame(self.specific_time_frame, style=f"{current_theme.capitalize()}.TFrame")
        specific_time_content.pack(padx=15, pady=15)
        self.specific_hour_label = ttk.Label(specific_time_content, text="小时:", style=f"{current_theme.capitalize()}.TLabel")
        self.specific_hour_label.grid(row=0, column=0, padx=(0, 5), sticky="e")
        self.specific_hour = tk.StringVar(value="22")
        hour_values = [str(i).zfill(2) for i in range(24)]
        self.hour_combobox = ttk.Combobox(specific_time_content, textvariable=self.specific_hour, values=hour_values, width=6, font=self.default_font, justify="center", state="readonly", style=f"{current_theme.capitalize()}.TCombobox")
        self.hour_combobox.grid(row=0, column=1, padx=(0, 25))
        self.specific_minute_label = ttk.Label(specific_time_content, text="分钟:", style=f"{current_theme.capitalize()}.TLabel")
        self.specific_minute_label.grid(row=0, column=2, padx=(0, 5), sticky="e")
        self.specific_minute = tk.StringVar(value="00")
        minute_values = [str(i).zfill(2) for i in range(60)]
        self.minute_combobox = ttk.Combobox(specific_time_content, textvariable=self.specific_minute, values=minute_values, width=6, font=self.default_font, justify="center", state="readonly", style=f"{current_theme.capitalize()}.TCombobox")
        self.minute_combobox.grid(row=0, column=3)
        self.tools_frame = ttk.LabelFrame(content_frame, text="附加工具", style=f"{current_theme.capitalize()}.TLabelframe")
        self.tools_frame.pack(fill="x", pady=(0, 15), ipady=12)
        tools_buttons_frame = ttk.Frame(self.tools_frame, style=f"{current_theme.capitalize()}.TFrame")
        tools_buttons_frame.pack(padx=15, pady=15, fill="x")
        tools_buttons_frame.columnconfigure(0, weight=1)
        tools_buttons_frame.columnconfigure(1, weight=1)
        tools_buttons_frame.columnconfigure(2, weight=1)
        self.keep_awake_btn = ttk.Button(tools_buttons_frame, text="🔋 激活保持唤醒（接通电源时）", command=self.prevent_sleep, style=f"Tools.{current_theme.capitalize()}.TButton")
        self.keep_awake_btn.grid(row=0, column=0, padx=5, pady=5, sticky="ew")
        self.screen_off_btn = ttk.Button(tools_buttons_frame, text="💤 立即关闭屏幕", command=self.turn_off_screen, style=f"Tools.{current_theme.capitalize()}.TButton")
        self.screen_off_btn.grid(row=0, column=1, padx=5, pady=5, sticky="ew")
        self.power_options_btn = ttk.Button(tools_buttons_frame, text="⚙️ 系统电源选项", command=self.open_power_options, style=f"Tools.{current_theme.capitalize()}.TButton")
        self.power_options_btn.grid(row=0, column=2, padx=5, pady=5, sticky="ew")
        self.action_buttons_frame = ttk.Frame(content_frame, style=f"{current_theme.capitalize()}.TFrame")
        self.action_buttons_frame.pack(fill="x", pady=(0, 15))
        self.action_buttons_frame.columnconfigure(0, weight=1)
        self.action_buttons_frame.columnconfigure(1, weight=1)
        self.action_buttons_frame.columnconfigure(2, weight=1)
        self.start_button = ttk.Button(self.action_buttons_frame, text="▶️ 启动计划", command=self.start_shutdown_timer, style=f"Start.{current_theme.capitalize()}.TButton")
        self.start_button.grid(row=0, column=1, padx=10, pady=5, sticky="ew")
        self.cancel_button = ttk.Button(self.action_buttons_frame, text="⏹️ 取消计划", command=self.cancel_shutdown_timer, style=f"Cancel.{current_theme.capitalize()}.TButton")
        self.cancel_button.grid(row=0, column=2, padx=10, pady=5, sticky="ew")
        self.status_var = tk.StringVar(value="状态: 待命")
        self.status_label = ttk.Label(content_frame, textvariable=self.status_var, font=("Segoe UI", 10, "bold"), style=f"{current_theme.capitalize()}.Header.TLabel")
        self.status_label.pack(anchor="w", pady=(5, 0))
        self.specific_time_frame.pack_forget()
    def validate_time_input(self, new_value):
        if not new_value:
            return True
        try:
            value = int(new_value)
            return 0 <= value <= 999
        except ValueError:
            return False
    def on_mode_change(self):
        if self.mode_var.get() == "countdown":
            self.countdown_frame.pack(fill="x", pady=(0, 15), ipady=10)
            self.specific_time_frame.pack_forget()
        else:
            self.countdown_frame.pack_forget()
            self.specific_time_frame.pack(fill="x", pady=(0, 15), ipady=10)
    def adjust_time(self, unit, delta):
        try:
            if unit == "hour":
                current = int(self.hour_var.get() if self.hour_var.get() else "0")
                new_value = max(0, min(99, current + delta))
                self.hour_var.set(str(new_value))
            elif unit == "minute":
                current = int(self.minute_var.get() if self.minute_var.get() else "0")
                new_value = max(0, min(59, current + delta))
                self.minute_var.set(str(new_value))
            elif unit == "second":
                current = int(self.second_var.get() if self.second_var.get() else "0")
                new_value = max(0, min(59, current + delta))
                self.second_var.set(str(new_value))
        except ValueError:
            pass
    def start_shutdown_timer(self):
        try:
            action = self.action_var.get()
            action_param = "/s" if action == "shutdown" else "/r"
            action_text = "关机" if action == "shutdown" else "重启"
            if self.mode_var.get() == "countdown":
                hours = int(self.hour_var.get() if self.hour_var.get() else "0")
                minutes = int(self.minute_var.get() if self.minute_var.get() else "0")
                seconds = int(self.second_var.get() if self.second_var.get() else "0")
                self.total_seconds = hours * 3600 + minutes * 60 + seconds
                if self.total_seconds <= 0:
                    messagebox.showerror("错误", f"请设置有效的倒计时时间")
                    return
                res = subprocess.run(["shutdown", action_param, "/t", str(self.total_seconds)],
                                     stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                     text=True, encoding="mbcs", errors="replace")
                if res.returncode != 0:
                    messagebox.showerror("错误", "设置计划失败：%s" % (
                        (res.stderr or "").strip() or ("返回码 %d" % res.returncode)))
                    return
                shutdown_time_str = f"{hours}小时 {minutes}分钟 {seconds}秒"
            else:
                target_hour = int(self.specific_hour.get())
                target_minute = int(self.specific_minute.get())
                now = datetime.now()
                if now.hour > target_hour or (now.hour == target_hour and now.minute >= target_minute):
                    self.total_seconds = ((24 - now.hour) * 3600 + (60 - now.minute) * 60 - now.second) + (target_hour * 3600 + target_minute * 60)
                else:
                    self.total_seconds = ((target_hour - now.hour) * 3600 + (target_minute - now.minute) * 60 - now.second)
                if self.total_seconds <= 0:
                    messagebox.showerror("错误", "目标时间无效")
                    return
                res = subprocess.run(["shutdown", action_param, "/t", str(self.total_seconds)],
                                     stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                     text=True, encoding="mbcs", errors="replace")
                if res.returncode != 0:
                    messagebox.showerror("错误", "设置计划失败：%s" % (
                        (res.stderr or "").strip() or ("返回码 %d" % res.returncode)))
                    return
                shutdown_time_str = f"{target_hour}:{str(target_minute).zfill(2)}"
            self.status_var.set(f"状态: 等待{action_text} ({shutdown_time_str})")
            self.is_timer_running = True
            self.current_action = action
            self.start_button.config(state="disabled")
            messagebox.showinfo("成功", f"{action_text}计划已设置，将在指定时间执行。")
        except ValueError as e:
            messagebox.showerror("错误", f"输入无效: {str(e)}")
        except Exception as e:
            messagebox.showerror("错误", f"启动失败: {str(e)}")
    def cancel_shutdown_timer(self):
        try:
            result = subprocess.run(["shutdown", "/a"], stderr=subprocess.PIPE, stdout=subprocess.PIPE,
                           text=True, encoding="mbcs", errors="replace")
            err = result.stderr or ""
            if (result.returncode != 0
                    or "没有任何进行中的关机过程" in err
                    or "没有活动的关机或登录注销计划" in err):
                self.status_var.set("状态: 待命")
                self.is_timer_running = False
                self.current_action = "shutdown"
                self.start_button.config(state="normal")
                messagebox.showinfo("信息", "没有活动的计划")
            else:
                self.status_var.set("状态: 待命")
                self.is_timer_running = False
                self.current_action = "shutdown"
                self.start_button.config(state="normal")
                messagebox.showinfo("成功", "计划已取消")
        except Exception as e:
            messagebox.showinfo("信息", "没有活动的计划")
            self.status_var.set("状态: 待命")
            self.is_timer_running = False
            self.current_action = "shutdown"
            self.start_button.config(state="normal")
    def prevent_sleep(self):
        try:
            subprocess.run(["powercfg", "/change", "/standby-timeout-ac", "0"], check=True)
            subprocess.run(["powercfg", "/change", "/hibernate-timeout-ac", "0"], check=True)
            subprocess.run(["powercfg", "/change", "/monitor-timeout-ac", "0"], check=True)
            messagebox.showinfo("成功", "已激活保持唤醒模式，系统将不会自动休眠。")
        except Exception as e:
            messagebox.showerror("错误", f"无法激活保持唤醒: {str(e)}")
    def turn_off_screen(self):
        try:
            if platform.system() == "Windows":
                user32 = ctypes.WinDLL('user32')
                user32.SendMessageW(0xFFFF, 0x0112, 0xF170, 2)
            else:
                raise OSError("此功能仅支持Windows系统")
        except Exception as e:
            try:
                powershell_command = "Add-Type -TypeDefinition @\""
                powershell_command += "using System; using System.Runtime.InteropServices; public class ScreenControl {"
                powershell_command += "[DllImport(\"user32.dll\")] public static extern int SendMessage(int hWnd, int hMsg, int wParam, int lParam);"
                powershell_command += "public static void TurnOff() { SendMessage(-1, 0x0112, 0xF170, 2); } }\"@; [ScreenControl]::TurnOff()"
                subprocess.run(["powershell", "-Command", powershell_command], check=True)
            except Exception as inner_e:
                messagebox.showerror("错误", f"无法关闭屏幕: {str(inner_e)}")
    def open_power_options(self):
        methods = [["powercfg.cpl"], ["rundll32.exe", "shell32.dll,Control_RunDLL", "powercfg.cpl"]]
        for method in methods:
            try:
                subprocess.run(method, check=True)
                return
            except:
                continue
        messagebox.showerror("错误", "无法打开电源选项")
    def check_existing_shutdown(self):
        try:
            result = subprocess.run(["shutdown", "/a"], stderr=subprocess.PIPE, stdout=subprocess.PIPE,
                           text=True, encoding="mbcs", errors="replace")
            if "没有任何进行中的关机过程" in (result.stderr or "") or "因为没有任何进行中的关机过程" in (result.stderr or ""):
                self.status_var.set("状态: 待命")
                self.is_timer_running = False
                self.start_button.config(state="normal")
            else:
                self.status_var.set("状态: 存在活动计划")
                self.is_timer_running = True
                self.start_button.config(state="disabled")
        except Exception as e:
            print(f"检查关机计划时出错: {e}")
            self.status_var.set("状态: 待命")
            self.is_timer_running = False
            self.start_button.config(state="normal")
    def on_resize(self, event=None):
        if hasattr(self, 'main_frame'):
            self.main_frame._draw_rounded_rectangle(self.main_frame.winfo_width(), self.main_frame.winfo_height())
    def on_closing(self):
        if self.is_timer_running:
            action_text = "重启" if self.current_action == "restart" else "关机"
            if messagebox.askyesno("确认关闭", f"{action_text}计划正在运行中，确定要关闭程序吗？"):
                self.root.destroy()
        else:
            self.root.destroy()
def handle_exception(exc_type, exc_value, exc_traceback):
    if issubclass(exc_type, KeyboardInterrupt):
        sys.__excepthook__(exc_type, exc_value, exc_traceback)
        return
    try:
        logs.log_error("shutdown", (exc_type, exc_value, exc_traceback))
    except Exception:
        pass
    error_msg = f"{exc_type.__name__}: {exc_value}\n{''.join(traceback.format_tb(exc_traceback))}"
    print("全局异常捕获:", error_msg)
    try:
        import tkinter as tk
        root = tk.Tk()
        root.title("致命错误")
        root.geometry("600x400")
        text = tk.Text(root, wrap=tk.WORD, padx=10, pady=10)
        text.pack(fill=tk.BOTH, expand=True)
        text.insert(tk.END, error_msg)
        button = tk.Button(root, text="关闭", command=root.destroy)
        button.pack(pady=10)
        root.mainloop()
    except:
        pass
sys.excepthook = handle_exception
def main():
    session = app_session.AppSession("shutdown")
    if not session.acquire():
        return 0
    session.start()
    root = tk.Tk()
    logs.install_tk(root, "shutdown")
    root.attributes('-alpha', 0.0)
    app = CustomShutdownTimer(root)
    session.tkit(root, on_show=lambda: app_session.bring_tk_window(root),
                 on_close=app.on_closing)
    mem.attach_tk(root, 1500)
    def fade_in():
        try:
            alpha = root.attributes('-alpha')
            if alpha < 1.0:
                alpha = min(1.0, alpha + 0.05)
                root.attributes('-alpha', alpha)
                root.after(30, fade_in)
            else:
                root.attributes('-alpha', 1.0)
        except tk.TclError:
            # 窗口在淡入过程中被关闭
            pass
    root.after(100, fade_in)
    try:
        root.mainloop()
    finally:
        session.stop()
if __name__ == "__main__":
    main()