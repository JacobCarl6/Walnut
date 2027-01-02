# -*- coding: utf-8 -*-
"""番茄钟 / 定时提醒

专注 - 短休 - 长休循环，可自定义时长，结束提示音，按日统计专注次数。
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import time
import tkinter as tk
import winsound
from datetime import datetime
from tkinter import ttk, messagebox

from core import config
from core.widgets import BaseToolWindow, standalone

STATS_FILE = "pomodoro_stats.json"
MODES = [("专注", "focus"), ("短休", "short"), ("长休", "long")]
MODE_LABEL = dict((k, t) for t, k in MODES)

class PomodoroWindow(BaseToolWindow):
    TOOL_ID = "pomodoro"
    TITLE = "番茄钟"
    SUBTITLE = "专注计时 · 定时提醒 · 按日统计"
    GEOMETRY = "760x560"
    MINSIZE = (620, 460)

    def build(self):
        self.cfg_data = config.load_json("pomodoro.json", {
            "focus": 25, "short": 5, "long": 15,
            "long_every": 4, "auto": True, "sound": True,
        })
        self.stats = config.load_json(STATS_FILE, {})

        self.mode = "focus"
        self.running = False
        self.remaining = int(self.cfg_data["focus"]) * 60
        self.deadline = None
        self.round_done = 0

        top = ttk.Frame(self.body)
        top.pack(fill="x", pady=(10, 6))
        self.mode_label = ttk.Label(top, text="专注", style="Header.TLabel")
        self.mode_label.pack(anchor="center")

        self.time_label = tk.Label(self.body, text="25:00",
                                   font=("Segoe UI", 62, "bold"))
        self.time_label.pack(pady=(4, 2))
        self.round_label = ttk.Label(self.body, text="", style="Muted.TLabel")
        self.round_label.pack()
        self._paint_timer()

        self.timer_progress = ttk.Progressbar(self.body, mode="determinate",
                                              length=420, maximum=100)
        self.timer_progress.pack(pady=(14, 6))
        self.timer_progress["value"] = 100

        ctrl = ttk.Frame(self.body)
        ctrl.pack(pady=10)
        self.start_btn = ttk.Button(ctrl, text="▶ 开始", width=12,
                                    style="Accent.TButton", command=self.toggle)
        self.start_btn.pack(side="left", padx=5)
        ttk.Button(ctrl, text="⏭ 跳过", width=10, command=self.skip).pack(side="left", padx=5)
        ttk.Button(ctrl, text="↺ 重置", width=10, command=self.reset).pack(side="left", padx=5)

        mode_bar = ttk.Frame(self.body)
        mode_bar.pack(pady=(6, 12))
        self.mode_var = tk.StringVar(value="focus")
        for text, key in MODES:
            ttk.Radiobutton(mode_bar, text=text, value=key, variable=self.mode_var,
                            command=self.switch_mode).pack(side="left", padx=10)

        box = ttk.LabelFrame(self.body, text="设置", padding=12)
        box.pack(fill="x", pady=(4, 8))
        grid = ttk.Frame(box)
        grid.pack(fill="x")
        self.spin = {}
        for i, (label, key) in enumerate([("专注(分钟)", "focus"), ("短休(分钟)", "short"),
                                          ("长休(分钟)", "long"), ("每N轮长休", "long_every")]):
            ttk.Label(grid, text=label).grid(row=0, column=i * 2, padx=(0, 6))
            v = tk.IntVar(value=int(self.cfg_data.get(key, 25)))
            sp = ttk.Spinbox(grid, from_=1, to=180, width=5, textvariable=v,
                             command=self.save_cfg)
            sp.grid(row=0, column=i * 2 + 1, padx=(0, 14))
            v.trace_add("write", lambda *_a: self.save_cfg())
            self.spin[key] = v

        opts = ttk.Frame(box)
        opts.pack(fill="x", pady=(10, 0))
        self.auto_var = tk.BooleanVar(value=bool(self.cfg_data.get("auto", True)))
        self.sound_var = tk.BooleanVar(value=bool(self.cfg_data.get("sound", True)))
        ttk.Checkbutton(opts, text="自动进入下一阶段", variable=self.auto_var,
                        command=self.save_cfg).pack(side="left", padx=(0, 16))
        ttk.Checkbutton(opts, text="结束提示音", variable=self.sound_var,
                        command=self.save_cfg).pack(side="left")

        stat = ttk.LabelFrame(self.body, text="今日统计", padding=12)
        stat.pack(fill="x")
        self.stat_var = tk.StringVar()
        ttk.Label(stat, textvariable=self.stat_var).pack(anchor="w")
        self.update_stats()

        self.tick()

    def _paint_timer(self):
        c = self.theme.colors
        self.time_label.configure(fg=c["accent"], bg=c["bg"])

    def on_theme_changed(self):
        self._paint_timer()

    def save_cfg(self):
        for key, var in self.spin.items():
            try:
                self.cfg_data[key] = int(var.get())
            except Exception:
                pass
        self.cfg_data["auto"] = self.auto_var.get()
        self.cfg_data["sound"] = self.sound_var.get()
        config.save_json("pomodoro.json", self.cfg_data)

    def duration(self, mode=None):
        mode = mode or self.mode
        key = {"focus": "focus", "short": "short", "long": "long"}.get(mode, "focus")
        try:
            return max(1, int(self.cfg_data.get(key, 25))) * 60
        except Exception:
            return 25 * 60

    def switch_mode(self):
        self.mode = self.mode_var.get()
        self.running = False
        self.start_btn.configure(text="▶ 开始")
        self.remaining = self.duration()
        self.deadline = None
        self.mode_label.configure(text=MODE_LABEL.get(self.mode, "专注"))
        self.render()

    def toggle(self):
        if self.running:
            self.running = False
            self.start_btn.configure(text="▶ 继续")
            self.set_status("已暂停")
            self.remaining = max(0, int(self.deadline - self._now()))
            self.deadline = None
        else:
            self.running = True
            self.start_btn.configure(text="⏸ 暂停")
            self.deadline = self._now() + self.remaining
            self.set_status("计时中…", "ok")

    @staticmethod
    def _now():
        return time.monotonic()

    def reset(self):
        self.running = False
        self.start_btn.configure(text="▶ 开始")
        self.remaining = self.duration()
        self.deadline = None
        self.render()
        self.set_status("已重置")

    def skip(self):
        self.complete(manual=True)

    def complete(self, manual=False):
        was_focus = self.mode == "focus"
        if was_focus and not manual:
            self.round_done += 1
            self._record()

        if self.sound_var.get():
            try:
                for freq in (880, 1100, 1320):
                    winsound.Beep(freq, 240)
            except Exception:
                self.root.bell()

        tip = "专注完成，休息一下吧！" if was_focus else "休息结束，继续专注！"
        self.set_status(tip, "ok")

        if not self.auto_var.get():
            self.running = False
            self.start_btn.configure(text="▶ 开始")
            self.remaining = self.duration()
            self.deadline = None
            self.render()
            messagebox.showinfo("番茄钟", tip)
            return

        every = max(1, int(self.cfg_data.get("long_every", 4)))
        if was_focus:
            nxt = "long" if self.round_done % every == 0 else "short"
        else:
            nxt = "focus"
        self.mode = nxt
        self.mode_var.set(nxt)
        self.mode_label.configure(text=MODE_LABEL[nxt])
        self.remaining = self.duration(nxt)
        if self.running:
            self.deadline = self._now() + self.remaining
        self.render()
        self.update_round()
        messagebox.showinfo("番茄钟", "%s\n即将开始：%s" % (tip, self.mode_label.cget("text")))

    def tick(self):
        if self.running and self.deadline is not None:
            left = int(self.deadline - self._now())
            if left <= 0:
                self.remaining = 0
                self.render()
                self.complete()
            else:
                if left != self.remaining:
                    self.remaining = left
                    self.render()
        self.root.after(200, self.tick)

    def render(self):
        total = self.duration()
        m, s = divmod(max(0, self.remaining), 60)
        self.time_label.configure(text="%02d:%02d" % (m, s))
        pct = (self.remaining / total * 100) if total else 0
        self.timer_progress["value"] = max(0, min(100, pct))
        self.update_round()

    def update_round(self):
        self.round_label.configure(text="本轮已完成专注：%d 个" % self.round_done)

    def _record(self):
        today = datetime.now().strftime("%Y-%m-%d")
        rec = self.stats.setdefault(today, {"count": 0, "minutes": 0})
        rec["count"] += 1
        rec["minutes"] += int(self.cfg_data.get("focus", 25))
        config.save_json(STATS_FILE, self.stats)
        self.update_stats()

    def update_stats(self):
        today = datetime.now().strftime("%Y-%m-%d")
        rec = self.stats.get(today, {"count": 0, "minutes": 0})
        total = sum(v.get("count", 0) for v in self.stats.values())
        self.stat_var.set("今日：%d 个番茄 · %d 分钟      累计：%d 个番茄"
                          % (rec.get("count", 0), rec.get("minutes", 0), total))

def main():
    standalone(PomodoroWindow)

if __name__ == "__main__":
    main()
