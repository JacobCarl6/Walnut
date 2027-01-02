# -*- coding: utf-8 -*-
"""批量重命名

支持查找替换、前后缀、自动编号、大小写转换、扩展名替换、首尾删字，
带实时预览与一键撤销。
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import re
import tkinter as tk
from tkinter import ttk, messagebox, filedialog

from core.widgets import BaseToolWindow, make_tree, standalone
from core.utils import safe_filename, format_time

CASE_OPTIONS = ["不变", "全小写", "全大写", "首字母大写"]
SORT_OPTIONS = ["名称", "修改时间", "大小"]

class BatchRenameWindow(BaseToolWindow):
    TOOL_ID = "batch_rename"
    TITLE = "批量重命名"
    SUBTITLE = "查找替换 · 前后缀 · 自动编号 · 大小写 · 一键撤销"
    GEOMETRY = "1080x660"
    MINSIZE = (880, 560)

    def build(self):
        self.files = []
        self.undo_stack = []

        pane = ttk.PanedWindow(self.body, orient="horizontal")
        pane.pack(fill="both", expand=True)

        left = ttk.Frame(pane, padding=(0, 0, 10, 0))
        pane.add(left, weight=3)
        tbar = ttk.Frame(left)
        tbar.pack(fill="x", pady=(0, 8))
        ttk.Button(tbar, text="➕ 添加文件", command=self.add_files).pack(side="left", padx=2)
        ttk.Button(tbar, text="📁 添加文件夹", command=self.add_folder).pack(side="left", padx=2)
        ttk.Button(tbar, text="移除选中", command=self.remove_selected).pack(side="left", padx=2)
        ttk.Button(tbar, text="清空", command=self.clear_files).pack(side="left", padx=2)

        sbar = ttk.Frame(left)
        sbar.pack(fill="x", pady=(0, 6))
        ttk.Label(sbar, text="排序：", style="Muted.TLabel").pack(side="left")
        self.sort_var = tk.StringVar(value="名称")
        cb = ttk.Combobox(sbar, textvariable=self.sort_var, values=SORT_OPTIONS,
                          state="readonly", width=8)
        cb.pack(side="left", padx=(0, 8))
        cb.bind("<<ComboboxSelected>>", lambda e: self.sort_files())
        self.desc_var = tk.BooleanVar(value=False)
        ttk.Checkbutton(sbar, text="降序", variable=self.desc_var,
                        command=self.sort_files).pack(side="left")

        cols = ("old", "new", "status")
        heads = ("原文件名", "新文件名", "状态")
        widths = (300, 300, 100)
        frame, self.tree = make_tree(left, cols, heads, widths)
        frame.pack(fill="both", expand=True)

        right = ttk.Frame(pane, padding=(10, 0, 0, 0))
        pane.add(right, weight=2)
        box = ttk.LabelFrame(right, text="重命名规则（自上而下依次应用）", padding=10)
        box.pack(fill="both", expand=True)
        self._build_rules(box)

        bottom = ttk.Frame(right)
        bottom.pack(fill="x", pady=(10, 0))
        ttk.Button(bottom, text="↩ 撤销上次", command=self.undo).pack(side="left")
        ttk.Button(bottom, text="▶ 执行重命名", style="Accent.TButton",
                   command=self.apply).pack(side="right")

    def _build_rules(self, box):
        """每行结构： [标签] [主控件] [可选附加控件]"""
        self.find_var = tk.StringVar()
        self.rep_var = tk.StringVar()
        self.case_sens_var = tk.BooleanVar(value=False)
        self.prefix_var = tk.StringVar()
        self.suffix_var = tk.StringVar()
        self.num_enable = tk.BooleanVar(value=False)
        self.num_start = tk.IntVar(value=1)
        self.num_width = tk.IntVar(value=3)
        self.num_pos = tk.StringVar(value="后缀")
        self.num_sep = tk.StringVar(value="_")
        self.case_combo = tk.StringVar(value="不变")
        self.ext_var = tk.StringVar()
        self.del_head = tk.IntVar(value=0)
        self.del_tail = tk.IntVar(value=0)

        def row(label, factory, extra=None):
            f = ttk.Frame(box)
            f.pack(fill="x", pady=4)
            ttk.Label(f, text=label, width=10).pack(side="left")
            widget = factory(f)
            widget.pack(side="left", fill="x", expand=True)
            if extra:
                extra(f)
            return widget

        row("查找", lambda m: ttk.Entry(m, textvariable=self.find_var),
            lambda m: ttk.Checkbutton(m, text="区分大小写",
                                      variable=self.case_sens_var).pack(side="left", padx=(8, 0)))
        row("替换为", lambda m: ttk.Entry(m, textvariable=self.rep_var))

        ttk.Separator(box, orient="horizontal").pack(fill="x", pady=8)

        row("添加前缀", lambda m: ttk.Entry(m, textvariable=self.prefix_var))
        row("添加后缀", lambda m: ttk.Entry(m, textvariable=self.suffix_var))

        ttk.Separator(box, orient="horizontal").pack(fill="x", pady=8)

        row("自动编号", lambda m: ttk.Checkbutton(m, text="启用自动编号",
                                                variable=self.num_enable),
            None)
        f2 = ttk.Frame(box)
        f2.pack(fill="x", pady=4)
        ttk.Label(f2, text="", width=10).pack(side="left")
        ttk.Label(f2, text="起始").pack(side="left")
        ttk.Spinbox(f2, from_=0, to=99999, width=6,
                    textvariable=self.num_start).pack(side="left", padx=(4, 12))
        ttk.Label(f2, text="位数").pack(side="left")
        ttk.Spinbox(f2, from_=1, to=8, width=4,
                    textvariable=self.num_width).pack(side="left", padx=(4, 12))
        ttk.Label(f2, text="位置").pack(side="left")
        ttk.Combobox(f2, textvariable=self.num_pos, values=["后缀", "前缀"],
                     state="readonly", width=6).pack(side="left", padx=(4, 12))
        ttk.Label(f2, text="分隔符").pack(side="left")
        ttk.Entry(f2, textvariable=self.num_sep, width=6).pack(side="left", padx=(4, 0))

        ttk.Separator(box, orient="horizontal").pack(fill="x", pady=8)

        row("大小写", lambda m: ttk.Combobox(m, textvariable=self.case_combo,
                                          values=CASE_OPTIONS, state="readonly"))
        row("扩展名", lambda m: ttk.Entry(m, textvariable=self.ext_var))
        ttk.Label(box, text="留空表示不修改；填写时不需要带点",
                  style="Muted.TLabel").pack(anchor="w")

        f3 = ttk.Frame(box)
        f3.pack(fill="x", pady=(8, 4))
        ttk.Label(f3, text="删除首部", width=10).pack(side="left")
        ttk.Spinbox(f3, from_=0, to=200, width=6,
                    textvariable=self.del_head).pack(side="left")
        ttk.Label(f3, text="删除尾部").pack(side="left", padx=(12, 4))
        ttk.Spinbox(f3, from_=0, to=200, width=6,
                    textvariable=self.del_tail).pack(side="left")

        ttk.Button(box, text="🔄 刷新预览", command=self.update_preview).pack(fill="x", pady=(12, 0))

        for var in (self.find_var, self.rep_var, self.prefix_var, self.suffix_var,
                    self.ext_var, self.num_sep, self.case_combo):
            try:
                var.trace_add("write", lambda *_a: self.update_preview())
            except Exception:
                pass
        for var in (self.num_enable, self.case_sens_var, self.num_start,
                    self.num_width, self.del_head, self.del_tail):
            try:
                var.trace_add("write", lambda *_a: self.update_preview())
            except Exception:
                pass

    def add_files(self):
        paths = filedialog.askopenfilenames(title="选择文件")
        self._add(paths)

    def add_folder(self):
        d = filedialog.askdirectory(title="选择文件夹")
        if not d:
            return
        recursive = messagebox.askyesno("扫描方式", "是否包含子文件夹中的文件？")
        paths = []
        if recursive:
            for dp, _dn, fn in os.walk(d):
                paths.extend(os.path.join(dp, f) for f in fn)
        else:
            paths = [os.path.join(d, f) for f in os.listdir(d)
                     if os.path.isfile(os.path.join(d, f))]
        self._add(paths)

    def _add(self, paths):
        added = 0
        for p in paths:
            if p not in self.files:
                self.files.append(p)
                added += 1
        self.sort_files()
        self.set_status("已添加 %d 个文件，共 %d 个" % (added, len(self.files)))

    def remove_selected(self):
        # 从后往前删，避免索引随 pop 漂移导致删错条目
        idxs = sorted({self.tree.index(iid) for iid in self.tree.selection()}, reverse=True)
        for idx in idxs:
            if 0 <= idx < len(self.files):
                self.files.pop(idx)
        self.sort_files()

    def clear_files(self):
        self.files = []
        self.sort_files()

    def sort_files(self):
        key = self.sort_var.get()
        if key == "修改时间":
            self.files.sort(key=lambda p: os.path.getmtime(p) if os.path.exists(p) else 0)
        elif key == "大小":
            self.files.sort(key=lambda p: os.path.getsize(p) if os.path.exists(p) else 0)
        else:
            self.files.sort(key=lambda p: os.path.basename(p).lower())
        if self.desc_var.get():
            self.files.reverse()
        self.update_preview()

    def compute_name(self, path, idx):
        name = os.path.basename(path)
        base, ext = os.path.splitext(name)

        if self.ext_var.get().strip():
            ext = "." + self.ext_var.get().strip().lstrip(".")

        head = max(0, int(self.del_head.get() or 0))
        tail = max(0, int(self.del_tail.get() or 0))
        if head:
            base = base[head:]
        if tail:
            base = base[:-tail] if tail < len(base) else ""

        find = self.find_var.get()
        if find:
            rep = self.rep_var.get()
            if self.case_sens_var.get():
                base = base.replace(find, rep)
            else:
                # 用函数式替换，保证替换串按字面写入（含反斜杠时不会被当成反向引用）
                base = re.sub(re.escape(find), lambda _m: rep, base, flags=re.IGNORECASE)

        case = self.case_combo.get()
        if case == "全小写":
            base = base.lower()
        elif case == "全大写":
            base = base.upper()
        elif case == "首字母大写":
            base = base[:1].upper() + base[1:].lower()

        base = self.prefix_var.get() + base + self.suffix_var.get()

        if self.num_enable.get():
            try:
                start = int(self.num_start.get())
                width = max(1, int(self.num_width.get()))
            except Exception:
                start, width = 1, 3
            num = str(start + idx).zfill(width)
            sep = self.num_sep.get()
            base = (num + sep + base) if self.num_pos.get() == "前缀" else (base + sep + num)

        return safe_filename(base + ext)

    def update_preview(self):
        self.tree.delete(*self.tree.get_children())
        seen = {}
        for i, p in enumerate(self.files):
            try:
                new = self.compute_name(p, i)
                old = os.path.basename(p)
                if new == old:
                    status = "无变化"
                elif new in seen:
                    status = "冲突"
                else:
                    seen[new] = True
                    status = "待改名"
            except Exception as exc:
                new, status = "", "错误:%s" % exc
            self.tree.insert("", "end", values=(os.path.basename(p), new, status))
        self.set_status("共 %d 个文件，预览已生成" % len(self.files))

    def apply(self):
        if not self.files:
            messagebox.showinfo("提示", "请先添加文件")
            return
        pairs = []
        for i, p in enumerate(self.files):
            new = self.compute_name(p, i)
            old = os.path.basename(p)
            if new and new != old:
                pairs.append((p, os.path.join(os.path.dirname(p), new)))
        if not pairs:
            messagebox.showinfo("提示", "没有需要修改的名称")
            return
        miss = [d for _s, d in pairs if os.path.exists(d)]
        if miss:
            messagebox.showerror("冲突", "以下目标名已存在，请调整规则：\n" +
                                 "\n".join(os.path.basename(m) for m in miss[:8]))
            return
        if not messagebox.askyesno("确认", "将重命名 %d 个文件，确定执行？" % len(pairs)):
            return

        done = []
        failed = []
        for src, dst in pairs:
            try:
                os.rename(src, dst)
                done.append((dst, src))
            except Exception as exc:
                failed.append((src, str(exc)))
        if done:
            self.undo_stack.append(done)
            self.files = [d for d, _s in done] + \
                         [s for s, _e in failed]
            self.sort_files()
        msg = "完成 %d 个" % len(done)
        if failed:
            msg += "\n失败 %d 个：\n" % len(failed)
            msg += "\n".join("%s - %s" % (os.path.basename(s), e) for s, e in failed[:5])
            messagebox.showwarning("执行结果", msg)
        else:
            self.set_status("已重命名 %d 个文件" % len(done), "ok")
            messagebox.showinfo("完成", msg)

    def undo(self):
        if not self.undo_stack:
            messagebox.showinfo("提示", "没有可撤销的操作")
            return
        done = self.undo_stack.pop()
        failed = 0
        for new, old in done:
            try:
                os.rename(new, old)
            except Exception:
                failed += 1
        self.files = [old for _n, old in done]
        self.sort_files()
        self.set_status("已撤销 %d 个，失败 %d 个" % (len(done) - failed, failed),
                        "ok" if not failed else "warn")

def main():
    standalone(BatchRenameWindow)

if __name__ == "__main__":
    main()
