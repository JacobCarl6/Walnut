# -*- coding: utf-8 -*-
"""文件哈希校验

支持 MD5 / SHA1 / SHA256 / SHA512 / CRC32，分块读取大文件不卡顿，
可粘贴官方校验值自动比对。
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import csv
import tkinter as tk
from tkinter import ttk, messagebox, filedialog

from core.widgets import BaseToolWindow, make_tree, standalone
from core.utils import format_size, file_digest, crc32_of

ALGOS = ["MD5", "SHA1", "SHA256", "SHA512", "CRC32"]

class FileHashWindow(BaseToolWindow):
    TOOL_ID = "file_hash"
    TITLE = "文件哈希校验"
    SUBTITLE = "校验下载文件完整性，支持与官方校验值比对"
    GEOMETRY = "1000x620"
    MINSIZE = (820, 480)

    def build(self):
        self.files = []

        bar = ttk.Frame(self.body)
        bar.pack(fill="x", pady=(0, 8))
        ttk.Button(bar, text="➕ 添加文件", command=self.add_files).pack(side="left", padx=2)
        ttk.Button(bar, text="📁 添加文件夹", command=self.add_folder).pack(side="left", padx=2)
        ttk.Button(bar, text="移除选中", command=self.remove_selected).pack(side="left", padx=2)
        ttk.Button(bar, text="清空", command=self.clear_files).pack(side="left", padx=2)
        ttk.Label(bar, text="算法：", style="Muted.TLabel").pack(side="left", padx=(16, 4))
        self.algo_var = tk.StringVar(value="SHA256")
        ttk.Combobox(bar, textvariable=self.algo_var, values=ALGOS,
                     state="readonly", width=10).pack(side="left")
        ttk.Button(bar, text="▶ 开始计算", style="Accent.TButton",
                   command=self.calc).pack(side="left", padx=(10, 0))

        check = ttk.Frame(self.body)
        check.pack(fill="x", pady=(0, 8))
        ttk.Label(check, text="期望校验值：").pack(side="left")
        self.expect_var = tk.StringVar()
        ttk.Entry(check, textvariable=self.expect_var, width=52,
                  font=("Consolas", 10)).pack(side="left", padx=(4, 8))
        ttk.Button(check, text="比对选中", command=self.compare).pack(side="left")

        cols = ("file", "size", "algo", "digest", "status")
        heads = ("文件", "大小", "算法", "摘要", "校验结果")
        widths = (240, 90, 70, 340, 110)
        frame, self.tree = make_tree(self.body, cols, heads, widths)
        frame.pack(fill="both", expand=True)
        self.tree.bind("<Double-1>", lambda e: self.copy_digest())

        bottom = ttk.Frame(self.body)
        bottom.pack(fill="x", pady=(10, 0))
        ttk.Button(bottom, text="📋 复制摘要", command=self.copy_digest).pack(side="left", padx=2)
        ttk.Button(bottom, text="导出…", command=self.export).pack(side="left", padx=2)
        ttk.Label(bottom, text="提示：双击行可复制摘要",
                  style="Muted.TLabel").pack(side="left", padx=(12, 0))

        self.progress_bar = ttk.Progressbar(self.body, mode="determinate", maximum=100)
        self.progress_bar.pack(fill="x", pady=(8, 0))

    def add_files(self):
        paths = filedialog.askopenfilenames(title="选择文件")
        self._add(paths)

    def add_folder(self):
        d = filedialog.askdirectory(title="选择文件夹")
        if not d:
            return
        paths = []
        for dp, _dn, fn in os.walk(d):
            paths.extend(os.path.join(dp, f) for f in fn)
        self._add(paths)

    def _add(self, paths):
        for p in paths:
            if p not in self.files:
                self.files.append(p)
        self.refresh()
        self.set_status("共 %d 个文件" % len(self.files))

    def remove_selected(self):
        # 从后往前删，避免索引随 pop 漂移导致删错条目
        idxs = sorted({self.tree.index(iid) for iid in self.tree.selection()}, reverse=True)
        for idx in idxs:
            if 0 <= idx < len(self.files):
                self.files.pop(idx)
        self.refresh()

    def clear_files(self):
        self.files = []
        self.refresh()

    def refresh(self):
        self.tree.delete(*self.tree.get_children())
        for p in self.files:
            try:
                sz = format_size(os.path.getsize(p))
            except OSError:
                sz = "-"
            self.tree.insert("", "end", values=(os.path.basename(p), sz, "-", "", ""))

    def calc(self):
        if not self.files:
            messagebox.showinfo("提示", "请先添加文件")
            return
        algo = self.algo_var.get()
        files = list(self.files)
        self.progress_bar["value"] = 0
        self.run_async(lambda: self._calc_worker(files, algo),
                       on_done=self._calc_done, busy_text="正在计算摘要…")

    def _calc_worker(self, files, algo):
        out = []
        for p in files:
            try:
                if algo == "CRC32":
                    digest = crc32_of(p)
                else:
                    digest = file_digest(p, algo.lower())
            except Exception as exc:
                digest = "错误：%s" % exc
            out.append((p, digest))
        return out

    def _calc_done(self, results):
        self.progress_bar["value"] = 100
        algo = self.algo_var.get()
        self.tree.delete(*self.tree.get_children())
        for p, digest in results:
            try:
                sz = format_size(os.path.getsize(p))
            except OSError:
                sz = "-"
            self.tree.insert("", "end", values=(os.path.basename(p), sz, algo, digest, ""))
        self.set_status("计算完成，共 %d 个" % len(results), "ok")

    def _row_values(self, iid):
        return self.tree.item(iid, "values")

    def copy_digest(self):
        sel = self.tree.selection()
        if not sel:
            return
        vals = self._row_values(sel[0])
        digest = vals[3] if len(vals) > 3 else ""
        if not digest:
            return
        self.root.clipboard_clear()
        self.root.clipboard_append(digest)
        self.set_status("摘要已复制", "ok")

    def compare(self):
        expect = self.expect_var.get().strip().replace(" ", "").lower()
        if not expect:
            messagebox.showinfo("提示", "请先粘贴期望的校验值")
            return
        sel = self.tree.selection()
        if not sel:
            messagebox.showinfo("提示", "请先选中要比对的行")
            return
        ok = 0
        for iid in sel:
            vals = list(self._row_values(iid))
            got = (vals[3] if len(vals) > 3 else "").strip().lower()
            if not got:
                vals[4] = "未计算"
            elif got == expect:
                vals[4] = "✓ 一致"
                ok += 1
            else:
                vals[4] = "✗ 不一致"
            self.tree.item(iid, values=vals)
        self.set_status("比对完成：%d 个一致" % ok, "ok" if ok else "warn")

    def export(self):
        rows = [self._row_values(i) for i in self.tree.get_children()]
        if not rows:
            messagebox.showinfo("提示", "没有可导出的内容")
            return
        path = filedialog.asksaveasfilename(defaultextension=".csv",
                                            filetypes=[("CSV", "*.csv")],
                                            initialfile="哈希校验.csv")
        if not path:
            return
        try:
            with open(path, "w", newline="", encoding="utf-8-sig") as f:
                w = csv.writer(f)
                w.writerow(["文件", "大小", "算法", "摘要", "校验结果"])
                w.writerows(rows)
            self.set_status("已导出 %s" % path, "ok")
        except Exception as exc:
            messagebox.showerror("错误", "导出失败：%s" % exc)

def main():
    standalone(FileHashWindow)

if __name__ == "__main__":
    main()
