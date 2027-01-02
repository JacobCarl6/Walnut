# -*- coding: utf-8 -*-
"""磁盘清理

扫描常见系统/浏览器缓存与临时目录，勾选后清理（默认删除到回收站，可恢复）。
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import ctypes
import fnmatch
import tkinter as tk
from tkinter import ttk, messagebox

from core.widgets import BaseToolWindow, make_tree, standalone, LogPanel
from core.utils import format_size
from core.winapi import delete_to_recycle

SHERB_NOCONFIRMATION = 0x00000001
SHERB_NOPROGRESSUI = 0x00000002
SHERB_NOSOUND = 0x00000004

def empty_recycle_bin():
    try:
        fn = ctypes.windll.shell32.SHEmptyRecycleBinW
        fn.argtypes = [ctypes.c_void_p, ctypes.c_wchar_p, ctypes.c_uint32]
        return fn(None, None,
                  SHERB_NOCONFIRMATION | SHERB_NOPROGRESSUI | SHERB_NOSOUND) == 0
    except Exception:
        return False

def clean_items():
    return [
        {"name": "用户临时文件", "path": "%TEMP%", "pattern": "*",
         "desc": "当前用户的临时目录"},
        {"name": "系统临时文件", "path": r"C:\Windows\Temp", "pattern": "*",
         "desc": "系统级临时目录"},
        {"name": "Windows 预读取", "path": r"C:\Windows\Prefetch", "pattern": "*.pf",
         "desc": "Prefetch 缓存，可安全清理"},
        {"name": "Windows 更新缓存", "path": r"C:\Windows\SoftwareDistribution\Download",
         "pattern": "*", "desc": "已下载的更新安装包"},
        {"name": "缩略图缓存", "path": r"%LOCALAPPDATA%\Microsoft\Windows\Explorer",
         "pattern": "thumbcache_*.db", "desc": "资源管理器缩略图缓存"},
        {"name": "传递优化缓存",
         "path": r"C:\Windows\ServiceProfiles\NetworkService\AppData\Local"
                 r"\Microsoft\Windows\DeliveryOptimization",
         "pattern": "*", "desc": "Windows 更新分发缓存"},
        {"name": "应用崩溃转储", "path": "%LOCALAPPDATA%\\CrashDumps", "pattern": "*",
         "desc": "应用程序崩溃转储文件"},
        {"name": "Chrome 浏览器缓存",
         "path": r"%LOCALAPPDATA%\Google\Chrome\User Data\Default\Cache",
         "pattern": "*", "desc": "Chrome 缓存（建议先关闭浏览器）"},
        {"name": "Edge 浏览器缓存",
         "path": r"%LOCALAPPDATA%\Microsoft\Edge\User Data\Default\Cache",
         "pattern": "*", "desc": "Edge 缓存（建议先关闭浏览器）"},
        {"name": "回收站", "path": "__recycle__", "pattern": "*",
         "desc": "清空回收站（不可恢复）"},
    ]

class DiskCleanWindow(BaseToolWindow):
    TOOL_ID = "disk_clean"
    TITLE = "磁盘清理"
    SUBTITLE = "扫描并清理系统缓存、临时文件与浏览器缓存"
    GEOMETRY = "1000x700"
    MINSIZE = (840, 560)

    def build(self):
        self.cancel_flag = False
        self.sizes = {}
        self._stat = {"scanned": 0, "done": True}
        self.checked = set()

        bar = ttk.Frame(self.body)
        bar.pack(fill="x", pady=(0, 8))
        self.scan_btn = ttk.Button(bar, text="🔍 扫描可清理项", style="Accent.TButton",
                                   command=self.scan)
        self.scan_btn.pack(side="left", padx=2)
        self.stop_btn = ttk.Button(bar, text="⏹ 停止", state="disabled",
                                   command=lambda: setattr(self, "cancel_flag", True))
        self.stop_btn.pack(side="left", padx=2)
        ttk.Button(bar, text="全选", command=lambda: self.set_all(True)).pack(side="left", padx=2)
        ttk.Button(bar, text="全不选", command=lambda: self.set_all(False)).pack(side="left", padx=2)
        ttk.Button(bar, text="📂 打开目录", command=self.open_dir).pack(side="left", padx=2)

        ttk.Label(bar, text="清理方式：", style="Muted.TLabel").pack(side="left", padx=(16, 4))
        self.mode_var = tk.StringVar(value="删除到回收站")
        ttk.Combobox(bar, textvariable=self.mode_var,
                     values=["删除到回收站", "永久删除"], state="readonly",
                     width=14).pack(side="left")
        ttk.Button(bar, text="🧹 清理勾选项", style="Accent.TButton",
                   command=self.clean).pack(side="left", padx=(8, 0))

        cols = ("mark", "name", "size", "count", "path")
        heads = ("选择", "项目", "可释放", "文件数", "路径")
        widths = (60, 160, 110, 80, 400)
        frame, self.tree = make_tree(self.body, cols, heads, widths)
        frame.pack(fill="both", expand=True)
        self.tree.bind("<Double-1>", self.toggle_item)

        self.scan_progress = ttk.Progressbar(self.body, mode="indeterminate")
        self.scan_progress.pack(fill="x", pady=(8, 4))
        self.summary_var = tk.StringVar(value="点击「扫描可清理项」开始")
        ttk.Label(self.body, textvariable=self.summary_var,
                  style="Muted.TLabel").pack(anchor="w")
        self.log = LogPanel(self.body, theme=self.theme, height=7)
        self.log.pack(fill="both", expand=True, pady=(8, 0))

        self.render()

    def render(self):
        self.tree.delete(*self.tree.get_children())
        for i, item in enumerate(clean_items()):
            path = self.expand(item["path"])
            size, count = self.sizes.get(item["name"], (None, None))
            self.tree.insert("", "end", iid=str(i), values=(
                "☑" if i in self.checked else "☐",
                item["name"],
                format_size(size) if size else ("—" if size is None else "0 B"),
                "" if count is None else str(count),
                path))
            self.tree.item(str(i), tags=(item["desc"],))

    @staticmethod
    def expand(path):
        if path == "__recycle__":
            return "(系统回收站)"
        return os.path.expandvars(path)

    def toggle_item(self, _e=None):
        sel = self.tree.selection()
        if not sel:
            return
        iid = sel[0]
        if iid in self.checked:
            self.checked.discard(iid)
        else:
            self.checked.add(iid)
        vals = list(self.tree.item(iid, "values"))
        vals[0] = "☑" if iid in self.checked else "☐"
        self.tree.item(iid, values=vals)

    def set_all(self, on):
        for i in range(len(clean_items())):
            iid = str(i)
            if on:
                self.checked.add(iid)
            else:
                self.checked.discard(iid)
        self.render()

    def scan(self):
        self.cancel_flag = False
        self._stat = {"scanned": 0, "done": False}
        self.scan_btn.configure(state="disabled")
        self.stop_btn.configure(state="normal")
        self.poll()
        self.run_async(self._scan_worker, on_done=self._scan_done,
                       busy_text="正在扫描可清理项…")

    def _scan_worker(self):
        result = {}
        for item in clean_items():
            if self.cancel_flag:
                break
            name = item["name"]
            if item["path"] == "__recycle__":
                result[name] = (None, None)
                continue
            path = os.path.expandvars(item["path"])
            if not os.path.isdir(path):
                result[name] = (0, 0)
                continue
            total, count = 0, 0
            pattern = item.get("pattern", "*")
            try:
                for entry in os.scandir(path):
                    if self.cancel_flag:
                        break
                    if pattern != "*" and not fnmatch.fnmatch(entry.name.lower(),
                                                              pattern.lower()):
                        continue
                    try:
                        if entry.is_dir(follow_symlinks=False):
                            for dp, _dn, fn in os.walk(entry.path, onerror=lambda e: None):
                                for f in fn:
                                    try:
                                        total += os.path.getsize(os.path.join(dp, f))
                                    except OSError:
                                        pass
                                    count += 1
                        else:
                            total += entry.stat(follow_symlinks=False).st_size
                            count += 1
                    except OSError:
                        continue
            except OSError:
                pass
            result[name] = (total, count)
            self._stat["scanned"] += 1
        return result

    def _scan_done(self, result):
        self._stat["done"] = True
        self.scan_btn.configure(state="normal")
        self.stop_btn.configure(state="disabled")
        self.sizes = result or {}
        self.render()
        total = sum(v[0] for v in self.sizes.values() if v[0])
        self.summary_var.set("扫描完成，预计可释放 %s" % format_size(total))
        self.log.log("扫描完成，预计可释放 %s" % format_size(total), "ok")
        self.set_status("扫描完成", "ok")

    def poll(self):
        if self._stat.get("done"):
            return
        self.set_status("已扫描 %d / %d 项…" % (self._stat.get("scanned", 0),
                                             len(clean_items())))
        self.root.after(200, self.poll)

    def clean(self):
        if not self.checked:
            messagebox.showinfo("提示", "请先勾选要清理的项目")
            return
        items = clean_items()
        selected = [items[int(i)] for i in sorted(self.checked)]
        names = "\n".join("· " + i["name"] + ("" if i["path"] == "__recycle__"
                                              else "  (%s)" % format_size(
                                                  self.sizes.get(i["name"], (0, 0))[0] or 0))
                          for i in selected)
        mode = self.mode_var.get()
        if "回收站" in mode:
            tip = "将删除以下项目中的文件到回收站：\n%s\n\n继续？" % names
        else:
            tip = "将**永久删除**以下项目中的文件：\n%s\n\n此操作不可恢复，继续？" % names
        if not messagebox.askyesno("确认清理", tip):
            return

        freed = 0
        for item in selected:
            if item["path"] == "__recycle__":
                if empty_recycle_bin():
                    self.log.log("回收站已清空", "ok")
                else:
                    self.log.log("回收站清空失败（可能已为空或权限不足）", "warn")
                continue

            path = os.path.expandvars(item["path"])
            if not os.path.isdir(path):
                continue
            pattern = item.get("pattern", "*")
            targets = []
            try:
                for entry in os.scandir(path):
                    if pattern != "*" and not fnmatch.fnmatch(entry.name.lower(),
                                                              pattern.lower()):
                        continue
                    targets.append(entry.path)
            except OSError as exc:
                self.log.log("%s 读取失败：%s" % (item["name"], exc), "error")
                continue

            size_before = self.sizes.get(item["name"], (0, 0))[0] or 0
            done, fail = 0, 0
            if "回收站" in mode:
                chunk = 100
                for i in range(0, len(targets), chunk):
                    if delete_to_recycle(targets[i:i + chunk]):
                        done += len(targets[i:i + chunk])
                    else:
                        fail += len(targets[i:i + chunk])
            else:
                for t in targets:
                    try:
                        if os.path.isdir(t):
                            import shutil
                            shutil.rmtree(t, ignore_errors=True)
                        else:
                            os.remove(t)
                        done += 1
                    except Exception:
                        fail += 1
            if done:
                freed += size_before
            self.log.log("%s：处理 %d 项，失败 %d 项，释放约 %s"
                         % (item["name"], done, fail, format_size(size_before)),
                         "ok" if not fail else "warn")

        self.set_status("清理完成，释放约 %s" % format_size(freed), "ok")
        self.log.log("清理完成，累计释放约 %s" % format_size(freed), "ok")
        self.checked = set()
        self.scan()

    def open_dir(self):
        sel = self.tree.selection()
        if not sel:
            return
        item = clean_items()[int(sel[0])]
        if item["path"] == "__recycle__":
            try:
                os.startfile("shell:RecycleBinFolder")
            except Exception:
                pass
            return
        path = os.path.expandvars(item["path"])
        if os.path.isdir(path):
            try:
                os.startfile(path)
            except Exception:
                pass
        else:
            messagebox.showinfo("提示", "目录不存在：%s" % path)

def main():
    standalone(DiskCleanWindow)

if __name__ == "__main__":
    main()
