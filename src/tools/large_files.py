# -*- coding: utf-8 -*-
"""大文件扫描

扫描目录找出占用空间最大的文件，并按扩展名统计空间占用分布。
支持打开所在位置、删除到回收站、批量移动。
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import csv
import shutil
import tkinter as tk
from tkinter import ttk, messagebox, filedialog

from core.widgets import BaseToolWindow, make_tree, standalone, PathRow
from core.utils import format_size, format_time, iter_files, parse_size
from core.winapi import delete_to_recycle
from core.launcher import open_in_explorer

class LargeFilesWindow(BaseToolWindow):
    TOOL_ID = "large_files"
    TITLE = "大文件扫描"
    SUBTITLE = "快速定位磁盘空间占用大户"
    GEOMETRY = "1060x680"
    MINSIZE = (860, 540)

    def build(self):
        self.cancel_flag = False
        self.rows = []
        self._stat = {"files": 0, "done": True}

        top = ttk.LabelFrame(self.body, text="扫描设置", padding=12)
        top.pack(fill="x", pady=(0, 10))
        self.dir_var = tk.StringVar()
        PathRow(top, label="目录：", variable=self.dir_var,
                button_text="选择…").pack(fill="x")
        opts = ttk.Frame(top)
        opts.pack(fill="x", pady=(8, 0))
        ttk.Label(opts, text="最小大小：", style="Muted.TLabel").pack(side="left")
        self.min_var = tk.StringVar(value="50MB")
        ttk.Entry(opts, textvariable=self.min_var, width=8).pack(side="left", padx=(0, 12))
        ttk.Label(opts, text="显示前：", style="Muted.TLabel").pack(side="left")
        self.top_var = tk.IntVar(value=200)
        ttk.Spinbox(opts, from_=20, to=5000, increment=20, width=6,
                    textvariable=self.top_var).pack(side="left")
        ttk.Label(opts, text="个", style="Muted.TLabel").pack(side="left", padx=(4, 12))
        ttk.Label(opts, text="扩展名：", style="Muted.TLabel").pack(side="left")
        self.ext_var = tk.StringVar()
        ttk.Entry(opts, textvariable=self.ext_var, width=16).pack(side="left")
        ttk.Label(opts, text="（留空=全部）", style="Muted.TLabel").pack(side="left")

        bar = ttk.Frame(self.body)
        bar.pack(fill="x", pady=(0, 8))
        self.scan_btn = ttk.Button(bar, text="🔍 开始扫描", style="Accent.TButton",
                                   command=self.start_scan)
        self.scan_btn.pack(side="left", padx=2)
        self.stop_btn = ttk.Button(bar, text="⏹ 停止", command=lambda: setattr(
            self, "cancel_flag", True), state="disabled")
        self.stop_btn.pack(side="left", padx=2)
        ttk.Button(bar, text="📂 打开位置", command=self.open_location).pack(side="left", padx=2)
        ttk.Button(bar, text="➡ 移动到…", command=self.move_selected).pack(side="left", padx=2)
        ttk.Button(bar, text="🗑 删除到回收站", command=self.delete_selected).pack(side="left", padx=2)
        ttk.Button(bar, text="导出…", command=self.export).pack(side="left", padx=2)

        pane = ttk.PanedWindow(self.body, orient="horizontal")
        pane.pack(fill="both", expand=True)

        left = ttk.Frame(pane, padding=(0, 0, 10, 0))
        pane.add(left, weight=3)
        cols = ("size", "path", "mtime")
        heads = ("大小", "路径", "修改时间")
        widths = (100, 520, 150)
        frame, self.tree = make_tree(left, cols, heads, widths)
        frame.pack(fill="both", expand=True)
        self.tree.bind("<Double-1>", lambda e: self.open_location())

        right = ttk.Frame(pane, padding=(10, 0, 0, 0))
        pane.add(right, weight=1)
        ttk.Label(right, text="按类型统计", style="Header.TLabel").pack(anchor="w")
        cols2 = ("ext", "count", "total")
        heads2 = ("类型", "数量", "合计")
        widths2 = (70, 60, 90)
        frame2, self.type_tree = make_tree(right, cols2, heads2, widths2)
        frame2.pack(fill="both", expand=True, pady=(6, 0))

        self.progress_bar = ttk.Progressbar(self.body, mode="indeterminate")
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
            min_size = parse_size(self.min_var.get() or "0")
        except Exception as exc:
            messagebox.showerror("错误", str(exc))
            return
        exts = None
        raw = self.ext_var.get().strip()
        if raw:
            exts = set(("." + e.strip().lower().lstrip(".")) for e in raw.split(",") if e.strip())

        self.cancel_flag = False
        self._stat = {"files": 0, "done": False}
        self.scan_btn.configure(state="disabled")
        self.stop_btn.configure(state="normal")
        self.poll_stat()
        topn = int(self.top_var.get())
        self.run_async(lambda: self._worker(root_dir, min_size, exts, topn),
                       on_done=self._done, busy_text="正在扫描大文件…")

    def _worker(self, root_dir, min_size, exts, topn):
        rows = []
        ext_stat = {}
        count = 0
        for p in iter_files(root_dir, exts=exts, min_size=min_size):
            if self.cancel_flag:
                break
            count += 1
            if count % 50 == 0:
                self._stat["files"] = count
            try:
                sz = os.path.getsize(p)
                mt = os.path.getmtime(p)
            except OSError:
                continue
            rows.append((sz, p, mt))
            ext = os.path.splitext(p)[1].lower() or "(无扩展名)"
            rec = ext_stat.setdefault(ext, [0, 0])
            rec[0] += 1
            rec[1] += sz
        rows.sort(reverse=True)
        return rows[:topn], ext_stat, count

    def _done(self, payload):
        self._stat["done"] = True
        self.scan_btn.configure(state="normal")
        self.stop_btn.configure(state="disabled")
        rows, ext_stat, count = payload
        self.rows = rows
        self.tree.delete(*self.tree.get_children())
        for sz, p, mt in rows:
            self.tree.insert("", "end", values=(format_size(sz), p, format_time(mt)))
        self.type_tree.delete(*self.type_tree.get_children())
        for ext, (n, total) in sorted(ext_stat.items(), key=lambda kv: -kv[1][1])[:30]:
            self.type_tree.insert("", "end", values=(ext, n, format_size(total)))
        total_all = sum(r[0] for r in rows)
        self.summary_var.set("扫描 %d 个文件，命中 %d 个，合计 %s"
                             % (count, len(rows), format_size(total_all)))
        self.set_status("扫描完成", "ok")

    def poll_stat(self):
        if self._stat.get("done"):
            return
        self.set_status("已扫描 %d 个文件…" % self._stat.get("files", 0))
        self.root.after(200, self.poll_stat)

    def _selected_paths(self):
        out = []
        for iid in self.tree.selection():
            vals = self.tree.item(iid, "values")
            if len(vals) >= 2:
                out.append(vals[1])
        return out

    def open_location(self):
        paths = self._selected_paths()
        for p in paths[:5]:
            open_in_explorer(p)
        if not paths:
            messagebox.showinfo("提示", "请先选中文件")

    def delete_selected(self):
        paths = self._selected_paths()
        if not paths:
            messagebox.showinfo("提示", "请先选中文件")
            return
        total = 0
        for p in paths:
            try:
                total += os.path.getsize(p)
            except OSError:
                pass
        if not messagebox.askyesno("确认", "将把选中的 %d 个文件删除到回收站（%s），继续？"
                                   % (len(paths), format_size(total))):
            return
        if delete_to_recycle(paths):
            self.set_status("已删除 %d 个文件" % len(paths), "ok")
            self.start_scan()
        else:
            messagebox.showerror("错误", "删除失败，文件可能被占用")

    def move_selected(self):
        paths = self._selected_paths()
        if not paths:
            messagebox.showinfo("提示", "请先选中文件")
            return
        dst = filedialog.askdirectory(title="移动到…")
        if not dst:
            return
        ok, fail = 0, 0
        for p in paths:
            try:
                shutil.move(p, os.path.join(dst, os.path.basename(p)))  # 支持跨盘移动
                ok += 1
            except Exception:
                fail += 1
        self.set_status("已移动 %d 个，失败 %d 个" % (ok, fail), "ok" if not fail else "warn")

    def export(self):
        if not self.rows:
            messagebox.showinfo("提示", "还没有扫描结果")
            return
        path = filedialog.asksaveasfilename(defaultextension=".csv",
                                            filetypes=[("CSV", "*.csv")],
                                            initialfile="大文件清单.csv")
        if not path:
            return
        try:
            with open(path, "w", newline="", encoding="utf-8-sig") as f:
                w = csv.writer(f)
                w.writerow(["大小(字节)", "可读大小", "路径", "修改时间"])
                for sz, p, mt in self.rows:
                    w.writerow([sz, format_size(sz), p, format_time(mt)])
            self.set_status("已导出 %s" % path, "ok")
        except Exception as exc:
            messagebox.showerror("错误", "导出失败：%s" % exc)

def main():
    standalone(LargeFilesWindow)

if __name__ == "__main__":
    main()
