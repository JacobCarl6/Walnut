# -*- coding: utf-8 -*-
"""重复文件查找

按「大小 → 摘要」两级比对找出完全重复的文件，
支持保留一份、其余移动到隔离区或删除到回收站（可撤销到回收站）。
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import csv
import hashlib
import shutil
import tkinter as tk
from datetime import datetime
from tkinter import ttk, messagebox, filedialog

from core import config
from core.widgets import BaseToolWindow, make_tree, standalone, PathRow
from core.utils import format_size, iter_files
from core.winapi import delete_to_recycle

ACTIONS = ["移动到隔离区（安全）", "删除到回收站"]

def partial_hash(path, block=65536):
    """快速模式：头尾各 64KB 摘要 + 文件大小，速度快但存在极小误判概率"""
    h = hashlib.md5()
    try:
        size = os.path.getsize(path)
    except OSError:
        return None
    h.update(str(size).encode())
    try:
        with open(path, "rb") as f:
            h.update(f.read(block))
            if size > block * 2:
                f.seek(-block, os.SEEK_END)
                h.update(f.read(block))
    except OSError:
        return None
    return h.hexdigest()

class DupFinderWindow(BaseToolWindow):
    TOOL_ID = "dup_finder"
    TITLE = "重复文件查找"
    SUBTITLE = "大小 + 摘要双重比对，安全清理冗余副本"
    GEOMETRY = "1060x660"
    MINSIZE = (860, 520)

    def build(self):
        self.cancel_flag = False
        self.dupes = {}
        self.checked = set()
        self._stat = {"files": 0, "done": True}

        top = ttk.LabelFrame(self.body, text="扫描设置", padding=12)
        top.pack(fill="x", pady=(0, 10))
        self.dir_var = tk.StringVar()
        PathRow(top, label="目录：", variable=self.dir_var,
                button_text="选择…").pack(fill="x")

        opts = ttk.Frame(top)
        opts.pack(fill="x", pady=(8, 0))
        ttk.Label(opts, text="最小大小：", style="Muted.TLabel").pack(side="left")
        self.min_var = tk.StringVar(value="1MB")
        ttk.Entry(opts, textvariable=self.min_var, width=8).pack(side="left", padx=(0, 12))
        ttk.Label(opts, text="扩展名过滤：", style="Muted.TLabel").pack(side="left")
        self.ext_var = tk.StringVar()
        ttk.Entry(opts, textvariable=self.ext_var, width=16).pack(side="left", padx=(0, 12))
        ttk.Label(opts, text="（留空=全部，如 .jpg,.png）",
                  style="Muted.TLabel").pack(side="left")
        self.quick_var = tk.BooleanVar(value=True)
        ttk.Checkbutton(opts, text="快速模式", variable=self.quick_var).pack(side="right")

        bar = ttk.Frame(self.body)
        bar.pack(fill="x", pady=(0, 8))
        self.scan_btn = ttk.Button(bar, text="🔍 开始扫描", style="Accent.TButton",
                                   command=self.start_scan)
        self.scan_btn.pack(side="left", padx=2)
        self.stop_btn = ttk.Button(bar, text="⏹ 停止", command=self.stop_scan,
                                   state="disabled")
        self.stop_btn.pack(side="left", padx=2)
        ttk.Button(bar, text="反选重复项", command=self.invert_selection).pack(side="left", padx=2)
        ttk.Button(bar, text="全不选", command=lambda: self.set_all(False)).pack(side="left", padx=2)
        ttk.Button(bar, text="导出清单…", command=self.export).pack(side="left", padx=2)

        ttk.Label(bar, text="处理方式：", style="Muted.TLabel").pack(side="left", padx=(16, 4))
        self.action_var = tk.StringVar(value=ACTIONS[0])
        ttk.Combobox(bar, textvariable=self.action_var, values=ACTIONS,
                     state="readonly", width=18).pack(side="left")
        ttk.Button(bar, text="▶ 处理勾选项", style="Accent.TButton",
                   command=self.process).pack(side="left", padx=(8, 0))

        cols = ("mark", "name", "size", "path")
        heads = ("选择", "文件", "大小", "路径")
        widths = (60, 260, 100, 420)
        frame, self.tree = make_tree(self.body, cols, heads, widths, show="tree headings")
        frame.pack(fill="both", expand=True)
        self.tree.column("#0", width=230, stretch=False)
        self.tree.heading("#0", text="重复分组")
        self.tree.bind("<Double-1>", self.toggle_item)
        self.tree.bind("<space>", self.toggle_item)

        self.progress_bar = ttk.Progressbar(self.body, mode="determinate", maximum=100)
        self.progress_bar.pack(fill="x", pady=(8, 0))
        self.summary_var = tk.StringVar(value="尚未扫描")
        ttk.Label(self.body, textvariable=self.summary_var,
                  style="Muted.TLabel").pack(anchor="w", pady=(4, 0))

    def start_scan(self):
        root_dir = self.dir_var.get().strip()
        if not root_dir or not os.path.isdir(root_dir):
            messagebox.showinfo("提示", "请先选择一个有效目录")
            return
        try:
            from core.utils import parse_size
            min_size = parse_size(self.min_var.get() or "0")
        except Exception:
            messagebox.showerror("错误", "最小大小格式不正确，例如 1MB / 500KB")
            return
        exts = None
        raw = self.ext_var.get().strip()
        if raw:
            exts = set()
            for e in raw.split(","):
                e = e.strip().lower()
                if not e.startswith("."):
                    e = "." + e
                exts.add(e)

        self.cancel_flag = False
        self._stat = {"files": 0, "done": False}
        self.scan_btn.configure(state="disabled")
        self.stop_btn.configure(state="normal")
        self.progress_bar["value"] = 0
        self.poll_stat()

        quick = self.quick_var.get()
        self.run_async(lambda: self._scan_worker(root_dir, min_size, exts, quick),
                       on_done=self._scan_done, busy_text="正在扫描重复文件…")

    def stop_scan(self):
        self.cancel_flag = True
        self.set_status("正在停止…")

    def _scan_worker(self, root_dir, min_size, exts, quick):
        by_size = {}
        count = 0
        for p in iter_files(root_dir, exts=exts, min_size=min_size):
            if self.cancel_flag:
                break
            count += 1
            self._stat["files"] = count
            try:
                sz = os.path.getsize(p)
            except OSError:
                continue
            by_size.setdefault(sz, []).append(p)

        from core.utils import file_digest
        dupes = {}
        for sz, paths in by_size.items():
            if self.cancel_flag:
                break
            if len(paths) < 2:
                continue
            by_hash = {}
            for p in paths:
                if self.cancel_flag:
                    break
                try:
                    h = partial_hash(p) if quick else file_digest(p, "md5")
                except Exception:
                    continue
                if h:
                    by_hash.setdefault(h, []).append(p)
            for h, ps in by_hash.items():
                if len(ps) > 1:
                    dupes[h] = (sz, ps)
        return dupes

    def _scan_done(self, dupes):
        self._stat["done"] = True
        self.scan_btn.configure(state="normal")
        self.stop_btn.configure(state="disabled")
        self.progress_bar["value"] = 100
        self.dupes = dupes or {}
        self.render()
        total_files = sum(len(ps) for _sz, ps in self.dupes.values())
        waste = sum(sz * (len(ps) - 1) for sz, ps in self.dupes.values())
        self.summary_var.set("发现 %d 组重复 / %d 个文件，可释放约 %s"
                             % (len(self.dupes), total_files, format_size(waste)))
        self.set_status("扫描完成", "ok")

    def poll_stat(self):
        if self._stat.get("done"):
            return
        self.set_status("已扫描 %d 个文件…" % self._stat.get("files", 0))
        self.progress_bar["value"] = min(95, (self._stat.get("files", 0) % 1000) / 10.0)
        self.root.after(200, self.poll_stat)

    def render(self):
        self.tree.delete(*self.tree.get_children())
        self.checked = set()
        for h, (sz, paths) in sorted(self.dupes.items(),
                                     key=lambda kv: -kv[1][0] * (len(kv[1][1]) - 1)):
            group_iid = h
            self.tree.insert("", "end", iid=group_iid, text="%s · %d 个" % (h[:12], len(paths)),
                             values=("", "", format_size(sz), ""))
            for i, p in enumerate(paths):
                iid = "%s|%d" % (h, i)
                if i > 0:
                    self.checked.add(iid)
                self.tree.insert(group_iid, "end", iid=iid, text="",
                                 values=(self._mark(iid), os.path.basename(p),
                                         format_size(sz), os.path.dirname(p)))
        for gid in self.dupes:
            self.tree.item(gid, open=True)

    def _mark(self, iid):
        return "☑" if iid in self.checked else "☐"

    def toggle_item(self, _e=None):
        sel = self.tree.selection()
        if not sel:
            return
        iid = sel[0]
        if "|" not in iid:
            children = self.tree.get_children(iid)
            all_on = all(c in self.checked for c in children)
            for c in children:
                if all_on:
                    self.checked.discard(c)
                else:
                    self.checked.add(c)
            for c in children:
                vals = list(self.tree.item(c, "values"))
                vals[0] = self._mark(c)
                self.tree.item(c, values=vals)
            return
        if iid in self.checked:
            self.checked.discard(iid)
        else:
            self.checked.add(iid)
        vals = list(self.tree.item(iid, "values"))
        vals[0] = self._mark(iid)
        self.tree.item(iid, values=vals)

    def invert_selection(self):
        for gid in self.dupes:
            for c in self.tree.get_children(gid):
                if c in self.checked:
                    self.checked.discard(c)
                else:
                    self.checked.add(c)
                vals = list(self.tree.item(c, "values"))
                vals[0] = self._mark(c)
                self.tree.item(c, values=vals)

    def set_all(self, on):
        for gid in self.dupes:
            for c in self.tree.get_children(gid):
                if on:
                    self.checked.add(c)
                else:
                    self.checked.discard(c)
                vals = list(self.tree.item(c, "values"))
                vals[0] = self._mark(c)
                self.tree.item(c, values=vals)

    def _checked_paths(self):
        paths = []
        for iid in self.checked:
            if "|" not in iid:
                continue
            h, idx = iid.split("|")
            ps = self.dupes.get(h, (0, []))[1]
            i = int(idx)
            if i < len(ps):
                paths.append(ps[i])
        return paths

    def process(self):
        paths = self._checked_paths()
        if not paths:
            messagebox.showinfo("提示", "请先在结果中勾选要处理的文件")
            return
        total = 0
        for p in paths:
            try:
                total += os.path.getsize(p)
            except OSError:
                pass
        action = self.action_var.get()
        tip = ("将把 %d 个文件移动到隔离区（可手动恢复），释放约 %s。\n继续？"
               % (len(paths), format_size(total))) if ACTIONS[0] in action else \
              ("将把 %d 个文件删除到回收站，释放约 %s。\n继续？"
               % (len(paths), format_size(total)))
        if not messagebox.askyesno("确认处理", tip):
            return

        ok, fail = 0, []
        if ACTIONS[0] in action:
            qdir = config.data_dir(os.path.join("quarantine",
                                                datetime.now().strftime("%Y%m%d_%H%M%S")))
            for p in paths:
                try:
                    base = os.path.basename(p)
                    dst = os.path.join(qdir, base)
                    n = 1
                    while os.path.exists(dst):
                        stem, ext = os.path.splitext(base)
                        dst = os.path.join(qdir, "%s_%d%s" % (stem, n, ext))
                        n += 1
                    shutil.move(p, dst)  # shutil.move 支持跨盘（os.rename 跨盘会失败）
                    ok += 1
                except Exception as exc:
                    fail.append((p, str(exc)))
            self.set_status("已移动 %d 个到：%s" % (ok, qdir), "ok")
            messagebox.showinfo("完成", "已移动 %d 个文件\n隔离区：%s" % (ok, qdir))
        else:
            if delete_to_recycle(paths):
                ok = len(paths)
            else:
                fail = [(p, "删除失败") for p in paths]
            self.set_status("已删除 %d 个到回收站" % ok, "ok")
            messagebox.showinfo("完成", "已删除 %d 个文件到回收站" % ok)

        if fail:
            messagebox.showwarning("部分失败", "\n".join("%s - %s" % (os.path.basename(s), e)
                                                     for s, e in fail[:6]))
        self.render()

    def export(self):
        if not self.dupes:
            messagebox.showinfo("提示", "还没有扫描结果")
            return
        path = filedialog.asksaveasfilename(defaultextension=".csv",
                                            filetypes=[("CSV", "*.csv")],
                                            initialfile="重复文件清单.csv")
        if not path:
            return
        try:
            with open(path, "w", newline="", encoding="utf-8-sig") as f:
                w = csv.writer(f)
                w.writerow(["分组", "大小", "文件数", "路径"])
                for h, (sz, ps) in self.dupes.items():
                    for p in ps:
                        w.writerow([h, sz, len(ps), p])
            self.set_status("已导出 %s" % path, "ok")
        except Exception as exc:
            messagebox.showerror("错误", "导出失败：%s" % exc)

def main():
    standalone(DupFinderWindow)

if __name__ == "__main__":
    main()
