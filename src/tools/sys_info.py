# -*- coding: utf-8 -*-
"""系统信息监控

静态硬件/系统信息 + 实时 CPU / 内存 / 电池 / 磁盘占用，含 CPU 占用曲线。
全部基于标准库与 Win32 API，无需 psutil。
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import ctypes
import platform
import queue
import shutil
import socket
import string
import threading
import tkinter as tk
import winreg
from tkinter import ttk, messagebox

from core.widgets import BaseToolWindow, make_tree, standalone
from core.utils import format_size, uptime_seconds, format_duration
from core import winapi

REFRESH_MS = 2000
HISTORY = 60

def reg_value(root, path, name):
    try:
        with winreg.OpenKey(root, path) as k:
            return winreg.QueryValueEx(k, name)[0]
    except Exception:
        return None

def cpu_name():
    return (reg_value(winreg.HKEY_LOCAL_MACHINE,
                      r"HARDWARE\DESCRIPTION\System\CentralProcessor\0",
                      "ProcessorNameString") or platform.processor() or "-").strip()

def windows_version():
    path = r"SOFTWARE\Microsoft\Windows NT\CurrentVersion"
    product = reg_value(winreg.HKEY_LOCAL_MACHINE, path, "ProductName") or platform.system()
    build = reg_value(winreg.HKEY_LOCAL_MACHINE, path, "CurrentBuildNumber") or ""
    ubr = reg_value(winreg.HKEY_LOCAL_MACHINE, path, "UBR") or 0
    display = reg_value(winreg.HKEY_LOCAL_MACHINE, path, "DisplayVersion") or ""
    ver = platform.version()
    txt = "%s %s" % (product, display if display else ver)
    if build:
        txt += " (Build %s.%s)" % (build, ubr)
    return txt

def logical_drives():
    try:
        bitmask = ctypes.windll.kernel32.GetLogicalDrives()
        return [letter + ":\\" for i, letter in enumerate(string.ascii_uppercase)
                if bitmask & (1 << i)]
    except Exception:
        return []

class SysInfoWindow(BaseToolWindow):
    TOOL_ID = "sys_info"
    TITLE = "系统信息监控"
    SUBTITLE = "硬件 · 系统 · 实时占用 · 磁盘空间"
    GEOMETRY = "960x680"
    MINSIZE = (800, 560)

    def build(self):
        self.cpu_history = []
        self.alive = True

        info = ttk.LabelFrame(self.body, text="系统概览", padding=12)
        info.pack(fill="x", pady=(0, 10))
        self.info_vars = {}
        grid = ttk.Frame(info)
        grid.pack(fill="x")
        fields = [
            ("计算机名", socket.gethostname()),
            ("当前用户", os.environ.get("USERNAME", "-")),
            ("操作系统", windows_version()),
            ("处理器", cpu_name()),
            ("核心 / 线程", "%d 核" % (os.cpu_count() or 1)),
            ("内存总量", format_size(winapi.memory_status()[0])),
            ("本机 IP", self._local_ip()),
            ("开机时长", format_duration(uptime_seconds())),
        ]
        for i, (label, value) in enumerate(fields):
            r, c = divmod(i, 2)
            ttk.Label(grid, text=label + "：", style="Muted.TLabel",
                      width=12).grid(row=r, column=c * 2, sticky="w", pady=2)
            v = tk.StringVar(value=value)
            self.info_vars[label] = v
            ttk.Label(grid, textvariable=v).grid(row=r, column=c * 2 + 1, sticky="w", pady=2)
            grid.columnconfigure(c * 2 + 1, weight=1, minsize=220)

        rt = ttk.LabelFrame(self.body, text="实时占用", padding=12)
        rt.pack(fill="x", pady=(0, 10))
        head = ttk.Frame(rt)
        head.pack(fill="x")

        self.cpu_var = tk.StringVar(value="--%")
        self.mem_var = tk.StringVar(value="--%")
        self.bat_var = tk.StringVar(value="--")
        for label, var in [("CPU", self.cpu_var), ("内存", self.mem_var),
                           ("电池", self.bat_var)]:
            cell = ttk.Frame(head)
            cell.pack(side="left", padx=(0, 28))
            ttk.Label(cell, text=label, style="Muted.TLabel").pack(anchor="w")
            ttk.Label(cell, textvariable=var, style="Header.TLabel").pack(anchor="w")

        self.canvas = tk.Canvas(rt, height=66, highlightthickness=0)
        self.canvas.pack(fill="x", pady=(10, 0))
        self.theme.register(self.canvas, "canvas")
        self.canvas.bind("<Configure>", lambda e: self.draw_chart())

        disk = ttk.LabelFrame(self.body, text="磁盘空间", padding=12)
        disk.pack(fill="both", expand=True)
        cols = ("drive", "total", "used", "free", "pct")
        heads = ("盘符", "总容量", "已用", "可用", "使用率")
        widths = (80, 120, 120, 120, 100)
        frame, self.disk_tree = make_tree(disk, cols, heads, widths)
        frame.pack(fill="both", expand=True)

        btns = ttk.Frame(self.body)
        btns.pack(fill="x", pady=(10, 0))
        ttk.Button(btns, text="🔄 立即刷新", command=lambda: self.sample(True)).pack(side="left", padx=2)
        ttk.Button(btns, text="📋 复制系统摘要", command=self.copy_summary).pack(side="left", padx=2)
        ttk.Button(btns, text="🖥 系统属性", command=lambda: self.run_cmd("sysdm.cpl")).pack(side="left", padx=2)
        ttk.Button(btns, text="🔧 设备管理器",
                   command=lambda: self.run_cmd("devmgmt.msc")).pack(side="left", padx=2)
        ttk.Button(btns, text="📊 资源监视器",
                   command=lambda: self.run_cmd("resmon.exe")).pack(side="left", padx=2)

        self.refresh_disks()
        self.sample(True)

    @staticmethod
    def _local_ip():
        try:
            return socket.gethostbyname(socket.gethostname())
        except Exception:
            try:
                s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
                s.connect(("8.8.8.8", 80))
                ip = s.getsockname()[0]
                s.close()
                return ip
            except Exception:
                return "-"

    @staticmethod
    def run_cmd(cmd):
        try:
            os.startfile(cmd)
        except Exception:
            try:
                import subprocess
                subprocess.Popen(cmd, shell=True)
            except Exception:
                pass

    def refresh_disks(self):
        self.disk_tree.delete(*self.disk_tree.get_children())
        for d in logical_drives():
            try:
                usage = shutil.disk_usage(d)
            except Exception:
                continue
            pct = (usage.used / usage.total * 100) if usage.total else 0
            self.disk_tree.insert("", "end", values=(
                d, format_size(usage.total), format_size(usage.used),
                format_size(usage.free), "%.1f%%" % pct))

    def sample(self, force_disk=False):
        if not self.alive:
            return
        box = queue.Queue()

        def worker():
            try:
                box.put((winapi.cpu_percent(), winapi.memory_status(), winapi.power_status()))
            except Exception:
                pass

        def poll():
            if not self.alive:
                return
            try:
                cpu, mem, pwr = box.get_nowait()
            except queue.Empty:
                try:
                    self.root.after(30, poll)
                except Exception:
                    pass
                return
            self._apply(cpu, mem, pwr)

        threading.Thread(target=worker, daemon=True).start()
        self.root.after(30, poll)
        if force_disk:
            self.refresh_disks()
        self.root.after(REFRESH_MS, lambda: self.sample())

    def _apply(self, cpu, mem, pwr):
        total_mem, avail_mem, load = mem
        if cpu is None:
            cpu = 0.0
        self.cpu_var.set("%.1f%%" % cpu)
        used = total_mem - avail_mem
        self.mem_var.set("%.1f%%  (%s / %s)" % (load, format_size(used), format_size(total_mem)))
        if pwr and pwr.get("percent", 255) != 255:
            state = "接通电源" if pwr.get("ac") else "使用电池"
            life = pwr.get("life", 0)
            life_txt = "未知" if life in (0, 4294967295) else format_duration(life)
            self.bat_var.set("%d%% · %s · 剩余 %s" % (pwr["percent"], state, life_txt))
        else:
            self.bat_var.set("无电池（台式机）" if pwr and pwr.get("ac") else "--")

        self.cpu_history.append(cpu)
        if len(self.cpu_history) > HISTORY:
            self.cpu_history = self.cpu_history[-HISTORY:]
        self.draw_chart()
        self.set_status("每 %d 秒自动刷新" % (REFRESH_MS // 1000))

    def draw_chart(self):
        c = self.theme.colors
        w = self.canvas.winfo_width() or 600
        h = self.canvas.winfo_height() or 66
        self.canvas.delete("all")
        self.canvas.configure(bg=c["bg"])
        self.canvas.create_line(0, h - 1, w, h - 1, fill=c["border"])
        if len(self.cpu_history) < 2:
            return
        step = w / float(HISTORY - 1)
        pts = []
        for i, v in enumerate(self.cpu_history):
            x = i * step
            y = h - 4 - (max(0.0, min(100.0, v)) / 100.0) * (h - 12)
            pts.append((x, y))
        poly = list(pts) + [(pts[-1][0], h - 1), (pts[0][0], h - 1)]
        self.canvas.create_polygon(poly, fill=c["accent_soft"], outline="")
        for i in range(1, len(pts)):
            self.canvas.create_line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1],
                                    fill=c["accent"], width=2)
        self.canvas.create_text(4, 6, anchor="nw", text="CPU %d%%"
                                % self.cpu_history[-1], fill=c["fg_muted"])

    def copy_summary(self):
        lines = ["%s：%s" % (k, v.get()) for k, v in self.info_vars.items()]
        lines.append("CPU 占用：%s" % self.cpu_var.get())
        lines.append("内存占用：%s" % self.mem_var.get())
        lines.append("电池：%s" % self.bat_var.get())
        lines.append("磁盘：")
        for iid in self.disk_tree.get_children():
            vals = self.disk_tree.item(iid, "values")
            lines.append("  %s 总%s 已用%s 可用%s (%s)" % tuple(vals))
        self.root.clipboard_clear()
        self.root.clipboard_append("\n".join(lines))
        self.set_status("系统摘要已复制到剪贴板", "ok")

    def on_close(self):
        self.alive = False
        self.root.destroy()

def main():
    standalone(SysInfoWindow)

if __name__ == "__main__":
    main()
